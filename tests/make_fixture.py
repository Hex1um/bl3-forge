#!/usr/bin/env python3
"""生成用于交叉验证的合成 BL3 存档（非真实游戏存档）。"""
from __future__ import annotations

import json
import lzma
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REFS = ROOT.parent
CLI = REFS / "bl3-cli-saveedit"

sys.path.insert(0, str(CLI))
import bl3save  # noqa: E402
from bl3save import OakSave_pb2, OakShared_pb2, datalib  # noqa: E402
from bl3save.bl3save import BL3Save  # noqa: E402


def fstr(value):
    if value is None:
        return struct.pack("<I", 0)
    if value == "":
        return struct.pack("<I", 1)
    data = value.encode("utf-8") + b"\0"
    return struct.pack("<I", len(data)) + data


def make_serial(wrapper, balance, level=30):
    db = wrapper.serial_db
    version = db.max_version
    balance_idx = db.get_part_index("InventoryBalanceData", balance)
    inv_key = wrapper.invkey_db.get(balance)
    invdata_idx = db.get_part_index("InventoryData", "/Game/Gear/Weapons/_Design/A_Data/Weapon_Default.Weapon_Default")
    if not invdata_idx:
        invdata_idx = 1
    manufacturer_idx = db.get_part_index("ManufacturerData", "/Game/Gear/Weapons/_Design/Manufacturers/Atlas/Manufacturer_Atlas.Manufacturer_Atlas")
    if not manufacturer_idx:
        manufacturer_idx = 1

    bits = datalib.ArbitraryBits()
    bits.append_value(128, 8)
    bits.append_value(version, 7)
    bits.append_value(balance_idx, db.get_num_bits("InventoryBalanceData", version))
    bits.append_value(invdata_idx, db.get_num_bits("InventoryData", version))
    bits.append_value(manufacturer_idx, db.get_num_bits("ManufacturerData", version))
    bits.append_value(level, 7)

    part_bits = db.get_num_bits(inv_key, version)
    parts = [i for i in range(1, min(7, len(db.db[inv_key]["assets"]) + 1))]
    bits.append_value(len(parts), 6)
    for idx in parts:
        bits.append_value(idx, part_bits)

    generic_bits = db.get_num_bits("InventoryGenericPartData", version)
    generic = [1]
    bits.append_value(len(generic), 4)
    for idx in generic:
        bits.append_value(idx, generic_bits)

    bits.append_value(0, 8)  # additional data
    bits.append_value(0, 4)  # customs
    bits.append_value(0, 8)  # rerolled (v4)
    data = bits.get_data()
    return datalib.BL3Serial._encrypt_serial(data, 4, 0)


def main():
    wrapper = datalib.DataWrapper()
    db = wrapper.serial_db
    db._initialize()
    balance = next(
        b for b in db.db["InventoryBalanceData"]["assets"]
        if wrapper.invkey_db.get(b) and "Weapon" in b
    )

    save = OakSave_pb2.Character()
    save.save_game_id = 123456
    save.preferred_character_name = "测试角色"
    save.experience_points = bl3save.required_xp_list[29]
    save.mayhem_level = 6
    save.ability_data.ability_points = 7
    save.inventory_category_list.add(base_category_definition_hash=618814354, quantity=12345678)
    save.inventory_category_list.add(base_category_definition_hash=3679636065, quantity=234)
    save.sdu_list.add(sdu_level=5, sdu_data_path="/Game/Pickups/SDU/SDU_Backpack.SDU_Backpack")
    serial = make_serial(wrapper, balance)
    save.inventory_items.add(item_serial_number=serial, pickup_order_index=0, flags=0, weapon_skin_path="")

    protobuf = save.SerializeToString()
    encrypted = bytearray(protobuf)
    for i in range(len(encrypted)):
        b = BL3Save._prefix_magic[i] if i < 32 else encrypted[i - 32]
        b ^= BL3Save._xor_magic[i % 32]
        encrypted[i] ^= b

    header = b"GVAS"
    header += struct.pack("<I", 2)          # sg version
    header += struct.pack("<I", 522)        # package version
    header += struct.pack("<HHH", 4, 27, 2)
    header += struct.pack("<I", 0)
    header += fstr("++UE4+Release-4.27-CL-0")
    header += struct.pack("<I", 3)
    header += struct.pack("<I", 0)
    header += fstr("OakSave")
    header += struct.pack("<I", len(encrypted))

    out = HERE / "fixture.sav"
    out.write_bytes(header + bytes(encrypted))

    meta = {
        "balance": balance,
        "level": 30,
        "money": 12345678,
        "eridium": 234,
        "name": "测试角色",
        "mayhem": 6,
        "skillPoints": 7,
    }
    (HERE / "fixture.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"生成 {out} ({out.stat().st_size} bytes), balance={balance}")


if __name__ == "__main__":
    main()

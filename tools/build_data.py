#!/usr/bin/env python3
"""生成 bl3-forge 内置配件/名称数据库 js/data.js。

数据来源（请保留出处）：
- apocalyptech/bl3-cli-saveedit: inventoryserialdb.json.xz, balance_name_mapping.json.xz,
  balance_to_inv_key.json.xz, required_xp_list, SDU 映射
- FromDarkHell/BL3SaveEditor: part_name_mapping.json, prefix_name_mapping.json,
  valid_generics.json, valid_part_database.json, fast_travel_to_name.json

用法：
  python tools/build_data.py [参考仓库根目录]

默认参考仓库根目录为本项目的上一级目录（也就是本工作区根目录）。
"""
from __future__ import annotations

import json
import lzma
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REFS = ROOT.parent


def norm_balance(value: str) -> str:
    value = value.lower()
    if "." in value:
        value = value.rsplit(".", 1)[0]
    return value


def read_json(path: Path):
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def read_xz_json(path: Path):
    with lzma.open(path, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def parse_xp_list(init_py: str) -> list[int]:
    match = re.search(r"required_xp_list\s*=\s*\[(.*?)\]", init_py, re.S)
    if not match:
        raise RuntimeError("无法从 __init__.py 解析 required_xp_list")
    return [int(x) for x in re.findall(r"^\s*(\d+)\s*,", match.group(1), re.M)]


def parse_sdu(init_py: str) -> list[dict]:
    obj = re.search(r"sduobj_to_sdu\s*=\s*\{(.*?)\n\s*\}", init_py, re.S).group(1)
    mx = re.search(r"sdu_to_max\s*=\s*\{(.*?)\n\s*\}", init_py, re.S).group(1)
    eng = re.search(r"sdu_to_eng\s*=\s*\{(.*?)\n\s*\}", init_py, re.S).group(1)

    names = {m.group(1): m.group(2) for m in re.finditer(r"SDU_(\w+):\s*'([^']+)'", eng)}
    maxes = {m.group(1): int(m.group(2)) for m in re.finditer(r"SDU_(\w+):\s*(\d+)", mx)}
    out = []
    for match in re.finditer(r"'([^']+)':\s*SDU_(\w+)", obj):
        sdu_path, sdu_key = match.group(1), match.group(2)
        out.append({
            "path": sdu_path,
            "name": names.get(sdu_key, sdu_key.replace("SDU_", "")),
            "max": maxes.get(sdu_key, 10),
        })
    return out


def main() -> None:
    refs = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_REFS
    cli = refs / "bl3-cli-saveedit"
    editor = refs / "BL3SaveEditor"

    if not cli.exists() or not editor.exists():
        raise SystemExit(
            f"找不到参考仓库：\n  {cli}\n  {editor}\n"
            "请先把两个仓库 clone 到该目录，或把根目录作为第一个参数传入。"
        )

    res = cli / "bl3save" / "resources"
    mappings = editor / "BL3Tools" / "GameData" / "Items" / "Mappings"

    serial_db = read_xz_json(res / "inventoryserialdb.json.xz")
    balance_name_raw = read_xz_json(res / "balance_name_mapping.json.xz")
    balance_invkey_raw = read_xz_json(res / "balance_to_inv_key.json.xz")

    part_name = read_json(mappings / "part_name_mapping.json")
    prefix_name = read_json(mappings / "prefix_name_mapping.json")
    valid_parts = read_json(mappings / "valid_part_database.json")
    valid_generics_raw = read_json(mappings / "valid_generics.json")
    fast_travel = read_json(editor / "BL3Tools" / "GameData" / "Mappings" / "fast_travel_to_name.json")

    init_py = (cli / "bl3save" / "__init__.py").read_text(encoding="utf-8")

    ammo_obj = re.search(r"ammoobj_to_ammo\s*=\s*\{(.*?)\n\s*\}", init_py, re.S).group(1)
    ammo_max = re.search(r"ammo_to_max\s*=\s*\{(.*?)\n\s*\}", init_py, re.S).group(1)
    ammo_map = {m.group(1): m.group(2) for m in re.finditer(r"'(/Game/[^']+)':\s*AMMO_(\w+)", ammo_obj)}
    ammo_maxes = {m.group(1): int(m.group(2)) for m in re.finditer(r"AMMO_(\w+):\s*(\d+)", ammo_max)}

    balance_name = {norm_balance(k): v for k, v in balance_name_raw.items()}
    balance_invkey = {}
    for key, value in balance_invkey_raw.items():
        balance_invkey[key.lower()] = value
        balance_invkey[norm_balance(key)] = value

    valid_generics = {}
    for key, value in valid_generics_raw.items():
        valid_generics[norm_balance(key)] = value

    data = {
        "version": "1.0.0",
        "serialDb": serial_db,
        "balanceName": balance_name,
        "balanceInvKey": balance_invkey,
        "partName": part_name,
        "prefixName": prefix_name,
        "validParts": valid_parts,
        "validGenerics": valid_generics,
        "fastTravel": fast_travel,
        "xp": parse_xp_list(init_py),
        "sdu": parse_sdu(init_py),
        "ammo": [
            {"path": path, "name": name, "max": ammo_maxes.get(name, 999)}
            for path, name in ammo_map.items()
        ],
        "levelStat": "/Game/PlayerCharacters/_Shared/_Design/Stats/Character/Stat_Character_Level.Stat_Character_Level",
        "currencyHash": {"money": 618814354, "eridium": 3679636065},
    }

    out = ROOT / "js" / "data.js"
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    out.write_text("window.BL3DATA=" + payload + ";\n", encoding="utf-8")
    print(f"已生成 {out} ({out.stat().st_size / 1024 / 1024:.2f} MB)")
    print(
        "配件类别",
        len(serial_db),
        "配件条目",
        sum(len(v.get("assets", [])) for v in serial_db.values()),
        "友好名称",
        len(part_name),
    )


if __name__ == "__main__":
    main()

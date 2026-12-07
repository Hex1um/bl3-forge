#!/usr/bin/env python3
"""用 apocalyptech/bl3-cli-saveedit 交叉验证 JS 写出的存档。"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REFS = HERE.parent.parent
sys.path.insert(0, str(REFS / "bl3-cli-saveedit"))

from bl3save.bl3save import BL3Save  # noqa: E402

save = BL3Save(str(HERE / "fixture_edited.sav"))
assert save.get_char_name() == " forge 测试 ", save.get_char_name()
assert save.get_level() == 40, save.get_level()
assert save.save.mayhem_level == 10, save.save.mayhem_level
assert save.save.ability_data.ability_points == 12
assert save.get_money() == 99999999, save.get_money()
assert save.get_eridium() == 777, save.get_eridium()
assert len(save.items) == 1
item = save.items[0]
assert item.level == 40, item.level
assert len(item._parts) == 6, item._parts
print("Python 交叉验证通过：等级/货币/混乱/技能点/物品等级/配件全部一致")
print("配件：")
for part in item._parts:
    print(" -", part)

#!/usr/bin/env python3
"""生成并运行无头浏览器界面冒烟检查（Windows Edge）。"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

INJECT = """
<script>
(async function () {
  try {
    const res = await fetch('tests/fixture.sav');
    const buf = await res.arrayBuffer();
    window.BL3_FORGE_TEST.load(buf, 'fixture.sav');
    await new Promise(r => setTimeout(r, 300));
    try { window.BL3_FORGE_TEST.createRandomLegendary(true); }
    catch (e) { document.title = 'RANDERR|' + (e.stack || e.message).replace(/\\n/g, ' ').slice(0, 700); return; }
    await new Promise(r => setTimeout(r, 300));
    const s = window.BL3_FORGE_TEST.state;
    const first = s.entries[0];
    // 逐个类型生成，检查每个类型都能产出有效物品
    const T = window.BL3_FORGE_TEST;
    const types = ['AR','SR','SG','SM','PS','HW','GRENADE','SHIELD','COM','ARTIFACT'];
    const rarities = ['legendary','epic','rare','uncommon','common'];
    const typeOk = [], typeFail = [];
    for (const t of types) {
      try {
        const info = T.createRandomItem(t, 'auto');
        if (info && info.parts > 0) typeOk.push(t); else typeFail.push(t);
      } catch (e) { typeFail.push(t + ':' + e.message.slice(0,30)); }
    }
    // 逐个稀有度生成（用全类型），检查稀有度筛选不报错
    const rarOk = [], rarFail = [];
    for (const r of rarities) {
      try {
        const info = T.createRandomItem('auto', r);
        if (info && info.parts > 0) rarOk.push(r); else rarFail.push(r);
      } catch (e) { rarFail.push(r + ':' + e.message.slice(0,30)); }
    }
    // 校验译名映射
    const mfrTediore = window.ZH.manufacturerName('/Game/Gear/Weapons/Pistols/Tediore/x');
    const rareUncommon = window.ZH.RARITY.uncommon.label;
    // 校验装备属性面板
    const statPanel = document.querySelector('.stat-panel');
    const statCells = document.querySelectorAll('.stat-cell').length;
    const statOk = !!statPanel && statCells >= 8 && /伤害、射速/.test(statPanel.textContent);
    // 校验 favicon 与品牌图标已更换（不再是参考站的曲线 logo）
    const hasFavicon = !!document.querySelector('link[rel=icon]');
    const brandSvg = document.querySelector('.brand-mark svg path')?.getAttribute('d') || '';
    const newBrand = brandSvg.includes('16 3') && brandSvg.includes('22.5');
    document.title = 'RESULT|' + s.kind + '|' +
      document.getElementById('fName').value + '|' +
      document.getElementById('fLevel').value + '|' +
      s.entries.length + '|' +
      (first && first.parsed ? first.parsed.parts.length : 'NO_PARTS') + '|' +
      (document.querySelector('.gun-preview') ? 'SVG' : 'NOSVG') + '|' +
      document.documentElement.dataset.theme +
      '|TYPE:' + typeOk.length + '/' + types.length +
      '|RAR:' + rarOk.length + '/' + rarities.length +
      '|MFR:' + mfrTediore + '|UC:' + rareUncommon +
      '|STAT:' + (statOk ? 'OK' : 'NO') +
      '|ICON:' + (hasFavicon && newBrand ? 'NEW' : 'OLD') +
      (typeFail.length ? '|TF:' + typeFail.join(',') : '') +
      (rarFail.length ? '|RF:' + rarFail.join(',') : '');
  } catch (e) {
    document.title = 'ERR|' + e.message;
  }
})();
</script>
"""


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check = ROOT / "_browser_check.html"
    check.write_text(html.replace("</body>", INJECT + "\n</body>"), encoding="utf-8")

    if not EDGE.exists():
        print("未找到 Edge，跳过无头浏览器检查")
        return

    cmd = [
        str(EDGE), "--headless=new", "--disable-gpu", "--no-first-run",
        "--allow-file-access-from-files",
        "--user-data-dir=" + str(ROOT / ".edge-smoke"),
        "--virtual-time-budget=6000",
        "--dump-dom", check.as_uri(),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    dom = result.stdout
    title = ""
    for line in dom.splitlines():
        if "<title>" in line:
            title = line.strip()
            break
    print("页面标题:", title)
    ok = ("RESULT|character|测试角色|30|" in dom
          and "|SVG|light|TYPE:10/10|" in dom
          and "|RAR:5/5|" in dom
          and "|MFR:泰迪尔|UC:罕见|" in dom
          and "|STAT:OK|" in dom
          and "|ICON:NEW" in dom)
    print("界面冒烟检查:", "通过" if ok else "失败")
    check.unlink(missing_ok=True)
    if not ok:
        print(result.stderr[-2000:])
        sys.exit(1)


if __name__ == "__main__":
    main()

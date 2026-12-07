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
    document.title = 'RESULT|' + s.kind + '|' +
      document.getElementById('fName').value + '|' +
      document.getElementById('fLevel').value + '|' +
      s.entries.length + '|' +
      (first && first.parsed ? first.parsed.parts.length : 'NO_PARTS') + '|' +
      (document.querySelector('.gun-preview') ? 'SVG' : 'NOSVG') + '|' +
      document.documentElement.dataset.theme;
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
    ok = "RESULT|character|测试角色|30|2|6|SVG|light" in dom
    print("界面冒烟检查:", "通过" if ok else "失败")
    check.unlink(missing_ok=True)
    if not ok:
        print(result.stderr[-2000:])
        sys.exit(1)


if __name__ == "__main__":
    main()

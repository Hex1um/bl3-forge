#!/usr/bin/env python3
"""生成一张界面预览截图，便于人工确认视觉风格。"""
from __future__ import annotations

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
SHOT = ROOT / "tests" / "ui-preview.png"

INJECT = """
<script>
(async function () {
  const res = await fetch('tests/fixture.sav');
  const buf = await res.arrayBuffer();
  window.BL3_FORGE_TEST.load(buf, 'fixture.sav');
  document.querySelector('[data-tab="inventory"]').click();
  await new Promise(r => setTimeout(r, 200));
  const row = document.querySelector('.item-row');
  if (row) row.click();
  await new Promise(r => setTimeout(r, 300));
  document.title = 'DONE';
})();
</script>
"""


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check = ROOT / "_ui_shot.html"
    check.write_text(html.replace("</body>", INJECT + "\n</body>"), encoding="utf-8")
    cmd = [
        str(EDGE), "--headless=new", "--disable-gpu", "--no-first-run",
        "--allow-file-access-from-files", "--hide-scrollbars",
        "--user-data-dir=" + str(ROOT / ".edge-shot"),
        "--window-size=1440,1000", "--virtual-time-budget=6000",
        "--screenshot=" + str(SHOT), check.as_uri(),
    ]
    subprocess.run(cmd, capture_output=True, timeout=90)
    check.unlink(missing_ok=True)
    print(SHOT)


if __name__ == "__main__":
    main()

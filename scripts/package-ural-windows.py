"""Build and validate Ural-1 with a verified Windows html2native kit."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys

kit = Path(sys.argv[1]).resolve()
source = Path(sys.argv[2]).resolve()
work = kit / "build"
work.mkdir(exist_ok=True)
target = os.environ.get("H2N_TARGET", "windows-x86_64")
if target not in ("windows-x86_64", "windows-x86-legacy"):
    raise ValueError("unknown Windows target")
out = Path(
    "build/ural-windows-legacy" if target.endswith("legacy") else "build/ural-windows"
).resolve()
out.mkdir(parents=True, exist_ok=True)
exe = out / f"ural-1-{target}.exe"
shutil.copyfile(source, work / "app.html")
shutil.copyfile("public/ural-1/roundtrip.upt", work / "roundtrip.upt")
shutil.copyfile(kit / "tests/desktop.exe", work / "desktop.exe")
notice = Path("NOTICE.md").read_text(encoding="utf-8")
credits = notice[notice.index("### Ural-1\n") :].split("\n## ", 1)[0]
if "Smolnikov" not in credits:
    raise ValueError("Ural-1 credits missing")
app_notice = work / "application.txt"
app_notice.write_bytes(
    (
        "Ural-1 by ddanila/dac with the ddanila/dac-emulation core\n"
        + Path("LICENSE").read_text(encoding="utf-8")
        + "\n"
        + credits
    ).encode()
)
cli = [sys.executable, kit / "html2native"]
sp.run(
    [
        *cli,
        "build",
        source,
        "--target",
        target,
        "--title",
        "Ural-1",
        "--icon",
        "ural-1",
        "--notices",
        app_notice,
        "-o",
        exe,
    ],
    check=True,
)
info = sp.check_output([*cli, "verify", exe, "--html", source])
exe.with_suffix(".json").write_bytes(info)
runner = [os.environ["WINE"]] if os.getenv("WINE") else []
terms = sp.check_output([*runner, exe, "--licenses"], timeout=45)
if not all(
    t in terms
    for t in (b"Smolnikov", b"Tilefinch Community License", b"Bitstream Vera")
):
    raise ValueError("missing notices")
(out / (exe.stem + "-NOTICES.txt")).write_bytes(terms)
digest = hashlib.sha256(exe.read_bytes()).hexdigest()
(out / (exe.name + ".sha256")).write_bytes(f"{digest}  {exe.name}\n".encode())
shutil.copyfile(exe, work / "ural.exe")
sp.run([sys.executable, "tests/windows.py"], cwd=kit, check=True)

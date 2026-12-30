#!/bin/bash
# Run from the DAC root with an extracted html2native kit and a released HTML.
set -euo pipefail
kit=$(realpath "$1")
input=$(realpath "$2")
out=$PWD/build/ural-linux
mkdir -p "$out" "$kit/build"
cp "$input" "$kit/build/app.html"
cp public/ural-1/roundtrip.upt "$kit/build/"
{
  echo 'Ural-1 standalone HTML from ddanila/dac. Emulator core from ddanila/dac-emulation.'
  cat LICENSE
  sed -n '/^### Ural-1$/,/^## /{ /^## /!p; }' NOTICE.md
} >"$out/application.txt"
grep -q 'Smolnikov' "$out/application.txt"
app=ural-1-linux-x86_64
"$kit/html2native" build "$input" --title Ural-1 --notices "$out/application.txt" -o "$out/$app"
"$kit/html2native" verify "$out/$app" --html "$input" >"$out/$app.json"
"$out/$app" --licenses >"$out/$app-NOTICES.txt"
grep -q 'Tilefinch Community License' "$out/$app-NOTICES.txt"
grep -q 'Smolnikov' "$out/$app-NOTICES.txt"
(cd "$out" && sha256sum "$app" >"$app.sha256")
cd "$kit"
cp "$out/$app" build/ural
python3 tests/verify.py
timeout 180 xvfb-run -a -s '-screen 0 1400x960x24' bash tests/window

#!/usr/bin/env python3
"""Package an already-built DAC for local, network-independent preservation."""
import argparse, hashlib, json, subprocess, zipfile
from html.parser import HTMLParser
from pathlib import Path


class ModuleScripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            attrs = dict(attrs)
            if attrs.get('type') == 'module' and attrs.get('src'):
                self.sources.append(attrs['src'])


root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument('output', type=Path)
a = p.parse_args()
if not (root/'dist/index.html').is_file(): raise SystemExit('Run npm run build first (default DAC_BASE=/).')
dist = root / 'dist'
revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
try:
    info = json.loads((dist / 'build-info.json').read_text())
except (OSError, ValueError):
    raise SystemExit('Missing or invalid build information. Run npm run build first.')
if info.get('revision') != revision:
    raise SystemExit('Build is from another commit. Run npm run build first.')
for page in info['pages']:
    if not (dist / page).is_file():
        raise SystemExit(f'Missing built page {page}. Run npm run build first.')

# Match the Vite fingerprint, including uncommitted sources and copied media.
names = subprocess.check_output([
    'git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
    'src', 'public', *info['pages'], 'package.json', 'package-lock.json', 'vite.config.js'
], cwd=root).split(b'\0')
inputs = hashlib.sha256()
for name in sorted(filter(None, names)):
    source = root / name.decode()
    if not source.is_file():
        raise SystemExit(f'Missing input {source}. Run npm run build first.')
    digest = hashlib.sha256(source.read_bytes()).digest()
    inputs.update(name + b'\0' + digest)
    if name.startswith(b'public/'):
        copy = dist / source.relative_to(root / 'public')
        if not copy.is_file() or hashlib.sha256(copy.read_bytes()).digest() != digest:
            raise SystemExit(f'Stale or missing asset {copy}. Run npm run build first.')
if inputs.hexdigest() != info['inputs']:
    raise SystemExit('Build inputs have changed. Run npm run build first.')

# The offline server mounts dist at /. Check every Vite entry page before
# loading the media or opening the output ZIP.
for page in sorted((root / 'dist').glob('*.html')):
    scripts = ModuleScripts()
    scripts.feed(page.read_text())
    scripts.close()
    if not scripts.sources:
        raise SystemExit(f'{page.name}: missing built module script. Run npm run build first.')
    for src in scripts.sources:
        if not src.startswith('/assets/') or not (root / 'dist' / src[1:]).is_file():
            raise SystemExit(f'{page.name}: invalid local module {src}. Rebuild with DAC_BASE=/.')

entries={'site/'+str(f.relative_to(root/'dist')):f.read_bytes() for f in (root/'dist').rglob('*') if f.is_file()}
entries['LICENSE']= (root/'LICENSE').read_bytes()
entries['README.txt']=b'''DAC preservation package

Requires Python 3. Run: python3 serve.py
Open http://127.0.0.1:8080/ in a browser with WebAssembly and WebGL support.
No Node, build step or remote service is needed. Keep the terminal open.
Third-party comparison photos remain external, optional references; the owner
model, textures, recordings, bundled media and emulator are included.

Run python3 serve.py --verify to verify every packaged file without serving.
Keep this ZIP and your separately exported disks/portable sessions together.
Browser storage is temporary. Use Export disk / Export portable session before
moving computers. States and recording replay require this packaged emulator build.
Older checkpoints remain exportable; disk images can be loaded independently. This archive cannot contain private sessions from your browser.

Original code is MIT; historical firmware/media and imported geometry retain
separate notices under site/media, site/emulator and site/models. Packaging does
not relicense those assets. Source identities are recorded in preservation.json.
'''
entries['serve.py']=b'''#!/usr/bin/env python3
import hashlib, json, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
root=Path(__file__).resolve().parent
manifest=json.loads((root/'preservation.json').read_text())
for name, expected in manifest['sha256'].items():
    path=root/name
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
        raise SystemExit('Integrity check failed: '+name)
print('Integrity check passed.', flush=True)
if '--verify' not in sys.argv:
    print('Open http://127.0.0.1:8080/ ; Ctrl+C to stop.', flush=True)
    try: ThreadingHTTPServer(('127.0.0.1',8080),partial(SimpleHTTPRequestHandler,directory=str(root/'site'))).serve_forever()
    except KeyboardInterrupt: pass
'''
meta={'repository':'https://github.com/ddanila/dac','commit':revision,
      'workingTreeDirty':bool(subprocess.check_output(['git','status','--porcelain'],cwd=root,text=True).strip()),
      'sha256':{name:hashlib.sha256(blob).hexdigest() for name,blob in sorted(entries.items())}}
meta['emulator']=json.loads((root/'dist/emulator/manifest.json').read_text())
meta['model']=json.loads((root/'dist/models/robotron-1715m/source.json').read_text())
entries['preservation.json']=(json.dumps(meta,indent=2)+'\n').encode()
a.output.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(a.output,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
    for name,blob in sorted(entries.items()):
        info=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o644<<16
        archive.writestr(info,blob)
print(a.output, a.output.stat().st_size, 'bytes')

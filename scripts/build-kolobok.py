#!/usr/bin/env python3
"""Build the museum's bootable Kolobok disk from sibling source checkouts.

Needs GNU Make, mtools, the DOS repository's native build tools, and the
Kolobok build prerequisites. The museum's npm install supplies pinned v86.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def run(*args, cwd=None):
    subprocess.run([str(a) for a in args], cwd=cwd, check=True)

def revision(path):
    if subprocess.check_output(['git', 'status', '--porcelain', '--untracked-files=no'], cwd=path).strip():
        raise SystemExit(f'Commit source changes before packaging: {path}')
    return subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=path, text=True).strip()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dos', type=Path, default=ROOT.parent / 'msdos')
    parser.add_argument('--game', type=Path, default=ROOT.parent / 'kolobok')
    args = parser.parse_args()
    dos, game = args.dos.resolve(), args.game.resolve()
    sources = {name: {'repository': f'https://github.com/ddanila/{name}', 'revision': revision(path)}
               for name, path in [('msdos', dos), ('kolobok', game)]}
    sources['dos-game-common'] = {'repository': 'https://github.com/ddanila/dos-game-common',
                                'revision': revision(game / 'vendor/dos-game-common')}
    make = shutil.which('gmake') or shutil.which('make')
    # Force the DOS boot files to be rebuilt; ignored binaries may predate HEAD.
    run(make, '-B', 'MEMORY_PROFILE=baseline', 'minimal-floppy', cwd=dos)
    run(make, cwd=game)
    target = ROOT / 'public/kolobok'
    target.mkdir(parents=True, exist_ok=True)
    # Package a copy so the developer's DOS boot disk is never modified.
    with tempfile.TemporaryDirectory() as temporary:
        temporary = Path(temporary)
        disk = temporary / 'kolobok.img'
        shutil.copyfile(dos / 'out/floppy.img', disk)
        for name in ['KOLOBOK.EXE', 'KOLOBOK.DAT', 'GARDEN.KLV', 'SFOREST.KLV', 'DFOREST.KLV']:
            run('mcopy', '-oi', disk, game / 'build' / name, '::' + name)
        for source, name in [(game / 'LICENSE', 'KOLO-MIT.TXT'), (dos / 'LICENSE', 'DOS-MIT.TXT'), (game / 'README.TXT', 'README.TXT')]:
            run('mcopy', '-oi', disk, source, '::' + name)
        files = {
            'AUTOEXEC.BAT': '@ECHO OFF\r\nKOLOBOK.EXE\r\nECHO Type KOLOBOK to play again.\r\n',
            'CONFIG.SYS': 'FILES=20\r\nBUFFERS=10\r\n',
        }
        for name, content in files.items():
            (temporary / name).write_bytes(content.encode('ascii'))
            run('mcopy', '-oi', disk, temporary / name, '::' + name)
        shutil.copyfile(disk, target / disk.name)
    for path, name in [(dos, 'DOS'), (game, 'Kolobok')]:
        shutil.copyfile(path / 'LICENSE', target / 'licenses' / f'{name}-MIT.txt')
    sources['v86'] = {'repository': 'https://github.com/copy/v86',
                      'revision': '3d290f2fcdde31e41a70374fc87fc6ba19bc6849', 'npm_version': '0.5.494'}
    sources['seabios'] = {'repository': 'https://github.com/coreboot/seabios', 'tag': 'rel-1.16.2',
                         'firmware_source': 'v86/bios at the v86 revision above',
                         'corresponding_source': 'seabios-source.tar.gz', 'configuration': 'seabios.config'}
    opl = ROOT / 'node_modules/v86-opl3/opl3'
    lock = json.loads((ROOT / 'package-lock.json').read_text())
    fork_revision = lock['packages']['node_modules/v86-opl3']['resolved'].rsplit('/', 1)[-1]
    sources['v86-opl3'] = {'repository': 'https://github.com/ddanila/v86',
                           'revision': fork_revision}
    sources['opal'] = {'repository': 'https://github.com/RealBitdancer/opal',
                       'revision': '5903c7e06783927f9568d4d0c27da0834464aa5f',
                       'compiler': 'WASI SDK 34',
                       'wasm_sha256': hashlib.sha256((opl / 'opal.wasm').read_bytes()).hexdigest()}
    shutil.copyfile(opl / 'LICENSE', target / 'licenses/OPL3-MIT.txt')
    shutil.copyfile(opl / 'vendor/opal/LICENSE', target / 'licenses/Opal-MIT.txt')
    hashes = {str(path.relative_to(target)): hashlib.sha256(path.read_bytes()).hexdigest()
              for path in sorted(target.rglob('*')) if path.is_file() and path.name != 'manifest.json'}
    manifest = {'sources': sources, 'dos_memory_profile': 'baseline',
                'launch': 'KOLOBOK.EXE', 'sha256': hashes}
    (target / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Packaged {target / "kolobok.img"}')

if __name__ == '__main__':
    main()

# DAC — Danila’s Archive of Computing

*A museum of computers and the worlds they opened.*

[Open the museum](https://ddanila.github.io/dac/). Rotate a computer, inspect its
underside, press its power button and type on its live emulated screen. The
machines run as pinned [DAC Emulation](https://github.com/ddanila/dac-emulation)
WebAssembly cores in a worker ([build manifest](public/emulator/manifest.json)).

| Exhibit | What to try |
|---|---|
| [Robotron 1715](https://ddanila.github.io/dac/) | Boot TOS/M on a 3D computer and look inside. VJUGA is here too |
| [Juku E5104](https://ddanila.github.io/dac/?machine=juku) | Type TDD for EKDOS, TN0201 for Janet, [boot CP/M Plus 3.1](https://ddanila.github.io/dac/?machine=juku&software=plus) or [inspect the processor board](docs/juku-exhibit-plan.md#look-inside) |
| [Ural-1](https://ddanila.github.io/dac/ural-1.html) | Choose [Smolnikov’s 1957 desk](https://ddanila.github.io/dac/ural-1.html?console=1957), the [book schematic](https://ddanila.github.io/dac/ural-1.html?console=book) or the 1959 console. New here? [Guide 1](https://ddanila.github.io/dac/ural-1.html?deck=guide-add) adds 1 and 2 step by step, and [guide 2](https://ddanila.github.io/dac/ural-1.html?deck=guide-loop) explains a loop. Press Initial start to divide two fractions, or run the [division test from a 1966 film](https://ddanila.github.io/dac/ural-1.html?deck=film). Open [Historical software](https://ddanila.github.io/dac/ural-1.html#software) to run a library routine or translate a program. [Guide and evidence](https://github.com/ddanila/ural-1/blob/main/evidence/devices.md) |
| [Iskra-1256](https://ddanila.github.io/dac/iskra-1256.html) | A Soviet desktop computer with 4 KiB of RAM and a FORTRAN IV and ALGOL 60 trainer. [Guide](docs/iskra-1256.md) |
| [Iskra games](https://ddanila.github.io/dac/iskra-games.html) | New games and films for the same machine |
| [Model 80](https://ddanila.github.io/dac/ps2-model-80.html) | The diskette prompt from an IBM PS/2 BIOS |
| [Kolobok](https://ddanila.github.io/dac/kolobok.html) | A DOS adventure |
| [Analyzer](https://ddanila.github.io/dac/analyzer.html) | The Pico1715 analyzer workbench |
| [Monitor lab](https://ddanila.github.io/dac/monitor.html) | Monitor circuits with electrical probes and a CRT beam |

## Ural-1 offline

[Download Ural-1 v1.0.2](https://github.com/ddanila/dac/releases/download/ural-1-v1.0.2/ural-1.html) and
open the HTML file in a desktop browser. No server or installation is required.
Try Guide 1 to add two numbers, or press Initial start to divide two fractions.
[Release notes and checksum](https://github.com/ddanila/dac/releases/tag/ural-1-v1.0.2)

[Download the Linux x86-64 executable](https://github.com/ddanila/dac/releases/download/ural-1-linux-v1.0.0/ural-1-linux-x86_64)
for X11 or XWayland. Run `chmod +x ural-1-linux-x86_64` and then
`./ural-1-linux-x86_64`. It includes offline HTML v1.0.0 and a modified
Tilefinch engine. The emulator core remains MIT licensed. See the
[Linux checksum and separate license terms](https://github.com/ddanila/dac/releases/tag/ural-1-linux-v1.0.0).

[Download Ural-1 for Windows 10/11 x64](https://github.com/ddanila/dac/releases/download/ural-1-windows-v1.0.3/ural-1-windows-x86_64.exe).
The portable executable includes offline HTML v1.0.1. In either version, select
**1957 · Smolnikov** under Console to see the redrawn brass nameplate.
The executable runs without installation. It is unsigned, so
Windows may warn about the publisher. Compare the output of
`Get-FileHash .\ural-1-windows-x86_64.exe` in PowerShell with the
[Windows SHA-256 checksum and see the license terms](https://github.com/ddanila/dac/releases/tag/ural-1-windows-v1.0.3).
Maintainers can publish a verified build with the manual
[Windows release workflow](.github/workflows/ural-windows.yml).

[Experimental 32-bit Windows download](https://github.com/ddanila/dac/releases/download/ural-1-windows-x86-legacy-v1.0.0-rc.1/ural-1-windows-x86-legacy.exe)
targets Windows XP SP3 and Pentium III PCs with 512 MB RAM. Genuine XP
and physical Pentium III hardware remain unverified. Keep vintage machines
offline. Verify the unsigned executable against the
[prerelease SHA-256 checksum](https://github.com/ddanila/dac/releases/tag/ural-1-windows-x86-legacy-v1.0.0-rc.1).

For [legacy prereleases](.github/workflows/ural-windows-legacy.yml), extract the
pinned kit into a fresh directory. Set `H2N_TARGET=windows-x86-legacy` and
`WINE=wine` in a 32-bit Wine XP environment. Run
`python3 scripts/package-ural-windows.py KIT_DIR ural-1.html` with the published
HTML. Enter the resulting executable checksum from `build/ural-windows-legacy/`
in the workflow along with the release candidate version and HTML version.
The workflow compares the Windows build with the Wine-tested executable before publishing.

The [Linux release workflow](.github/workflows/ural-linux.yml) packages a
published HTML version with [html2native](https://github.com/ddanila/html2native).
Enter a new Linux version and the existing HTML version. To upgrade the
converter, update its version and archive checksum together in the workflow.

To build the single file locally, use Node.js 24 and run `npm ci` followed by
`npm run build:ural-standalone`. You can move
`build/standalone/ural-1.html` anywhere. Only links to the museum,
the original film and external references need internet access.

Run `npx playwright install --with-deps chromium firefox webkit` once, then
`npm run test:ural-standalone` to rebuild and test with networking disabled.
To publish, run [Release Ural-1 standalone](.github/workflows/ural-standalone.yml)
on `main` with an unused version such as `1.0.3`. It publishes the tested file
and SHA-256 checksum under `ural-1-v<version>`. Update the download links in
the DAC and Ural-1 READMEs after verifying the release.

## Robotron documents

[MON004 schematics and service documents](https://ddanila.github.io/dac/docs/mon004/)
collects the located K7222 drawings, board parts lists and manuals, with explicit
revision limits for the owner-identified K7222.25.

[1715W test ROM and host guide · English / Русский](https://ddanila.github.io/dac/docs/robotron-1715w/)
covers the ROM image, serial cable pinout, host setup and RAM tests.

Current behavior and evidence: [Robotron capability matrix](docs/robotron/capabilities.md).

[Monitor circuit lab](monitor.html): replay local KiCad/ngspice experiments with
electrical probes and CRT beam/phosphor views. The initial recordings are
experimental fixtures, not a completed K7222 reconstruction; see the
[monitor lab guide](docs/robotron/monitor-lab.md).

[PSU documentation in German, English and Russian](https://ddanila.github.io/dac/docs/robotron-psu/)
links the original service manual, circuit and board layouts, with source-checked
museum commentary and explicitly unqualified transistor replacement candidates.
See the [scope and maintenance guide](docs/robotron/psu-documentation.md).

Inspection guides cover [controls and debugging](docs/robotron/inspection-workbench.md),
[measurements and evidence](docs/robotron/inspection-workbench.md#measurements), and
[checkpoints and disk comparisons](docs/robotron/inspection-and-checkpoints.md).

Keyboard controller: [what is proved and what is left](docs/robotron/keyboard-controller-plan.md)
and the [maintenance workflow](docs/robotron/keyboard-controller-progress.md).

## Model 80 BIOS animation

[Try the diskette prompt](https://ddanila.github.io/dac/ps2-model-80.html):
original text artwork and glyphs extracted from the 7 October 1987 Model 80
Type 2 BIOS, with pause, frame stepping, replay and F1. The browser replays
four frames; it stops at the boot-retry boundary and does not emulate a full
PS/2. Timing is approximate. See [extraction notes](public/ps2-model-80/README.txt)
and [the reproducible extractor](scripts/extract-ps2-prompt.py).

## Play Kolobok

[Play the DOS adventure](https://ddanila.github.io/dac/kolobok.html) boots the
unmodified [Kolobok](https://github.com/ddanila/kolobok) executable on
[our open DOS system](https://github.com/ddanila/msdos), using pinned v86 and
SeaBIOS. The exhibit has keyboard and touch controls, pause/resume, restart,
and fullscreen. The virtual PC runs the game's 386 instructions and planar VGA;
it does not reproduce 386DX-40 timing. AdLib music plays through the MIT Opal
OPL2/OPL3 extension in [our v86 fork](https://github.com/ddanila/v86/tree/main/opl3).
Music is synthesized from the unmodified game’s register writes on an audio
worklet, alongside the existing PC-speaker effects. `M` toggles music, `S`
toggles effects, and the page has a music volume slider. Sessions are not persisted; the
game's codewords let visitors resume at a level.

All runtime files are served locally. `npm ci` installs the pinned emulator;
Vite packages its JS and Wasm and the commit-pinned OPL3 extension only for the
Kolobok page. The CPU core is the unchanged upstream build; the fork adds an
optional FM device instead of duplicating that binary. The boot disk, BIOS,
licenses, corresponding BIOS source, and revision/hash manifest are retained
under `public/kolobok/`. See [the redistribution notice](public/kolobok/NOTICE.txt).
The floppy is a frozen museum deliverable so deployment needs no DOS toolchain.

To update the game or DOS disk from clean sibling `msdos` and `kolobok` checkouts:

```sh
# Initialize Kolobok's dos-game-common submodule first.
# Requires both repositories' native build prerequisites, GNU Make and mtools.
# macOS: put Homebrew coreutils/libexec/gnubin on PATH for GNU dd.
python3 scripts/build-kolobok.py
npx playwright test tests/kolobok.spec.js --workers=1
DAC_BASE=/dac/ npm run build
```

The builder forces a fresh baseline DOS boot build, compiles the game, and
packages a copy of the DOS floppy with the game and auto-start files. Optional
`--dos` and `--game` arguments select other source checkouts. BIOS updates are
separate: take `bios/seabios.bin`, `bios/vgabios.bin`, and `bios/seabios.config`
from the v86 revision in the manifest, and retain their matching SeaBIOS source
and licenses. Keep the builder's pinned metadata and the notice in sync when
updating dependencies.

The OPL3 extension retains its C source, MIT licenses, rebuild script, and
standalone device/synthesis tests in the fork. Its buffered writes preserve
note-off/note-on edges even when the guest issues them in one browser audio
quantum. `tests/kolobok.spec.js` measures real worklet audio for music toggling,
volume, pause/resume and reboot, in addition to the DOS gameplay checks.
OPL timers use host time with ISA access wait time, rather than cycle-accurate
386 timing. The extension does not participate in v86 snapshot restore or SB16
mixer registers; the exhibit uses a fresh boot and its own music volume control.

## Try locally

Photo originals are stored in Git LFS. Install Git LFS, then run `git lfs pull`
for the complete local exhibit. For a lightweight clone, use
`GIT_LFS_SKIP_SMUDGE=1 git clone <repo-url>` and then
`node scripts/ci-photos.mjs` to fetch runtime/test references only. Deployment
fetches the complete archive; thumbnails and visual test baselines remain in Git.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The default Robotron exhibit boots the **historical S550 ROM and TOS/M 1.0 disk**. This is a tested reference configuration, not a dump of Danila’s exact machine. Wait for `A>`, then try `DIR`. Press **Power on**, then **Screen** to type. Juku and VJUGA have original pixel diagnostics. The small warm-colored switch on the 3D case also controls power. Front/rear/underside buttons provide alternatives to dragging.

`npm run build` produces a static `dist/` site. `DAC_BASE=/dac/ npm run build` builds for a GitHub project-site path. `npm test` runs the focused Chromium checks (install the browser once with `npx playwright install chromium`).

## CI and deployment

Run `DAC_BASE=/dac/ npm run build:pages` to reproduce the Pages site.
The [packer](scripts/pack-iskra.mjs) copies the complete public directory
to `build/pages-public/`. It verifies each Iskra recording against its
source digest. For short keyboard runs it starts a fresh WebAssembly CPU
and compares every contact boundary, instruction and RAM access with the
original. An exact match lets the site ship just the keys, timing, guide,
screen excerpt and verification data. The explorer regenerates the rows
in a worker and verifies their SHA-256 digest before enabling navigation.
Each card identifies a browser replay or saved recording.
After building, run `DAC_BASE=/dac/ node scripts/check-iskra-pages.mjs`
with Playwright Chromium installed to check both replay modes and recovery
from a damaged module.

For long runs, bounded prefixes, special devices and unmatched inputs,
Pages keeps the recorded rows. The packer stores field differences
between visits to each address when that saves space and checks the
decoded result. Recordings that already share identical rows retain
their format. The index retains the original hash as `sourceSha256`
alongside the new download hash. CI checks the tar size before uploading to
[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
Rebuild `public/iskra-1256/trace.wasm` with
[`make browser-trace` in Iskra](https://github.com/ddanila/iskra-1256/blob/04dc1f554a70c069831a073f0623df3aa6c239c4/docs/firmware-audit.md#regenerating-keyboard-traces-in-dac).
Use `npm run build` for the offline preservation package, which requires
byte-for-byte copies of the files in `public/`.

Pushes and pull requests run a bounded, single-worker Chromium smoke suite:
real TOS/M boot and keyboard input, disk export, snapshot compatibility, analyzer,
monitor lab, collection checks, the real-time Iskra programs and typing kits, and
documentation links/ROM integrity. CI also
checks test discovery, scope planning and the production build. The deployment
suite is listed explicitly in `scripts/ci-scope.mjs`; adding a feature does not
automatically add its full test suite to every push.

Daily and default manual runs add media integrity, keyboard routing, disk browsing,
checkpoints, native serial replay and detailed Iskra cassette and firmware paths,
plus focused Linux Firefox/WebKit checks and deeper
analyzer oracles. Two Chromium jobs share the tests, and each browser job has an
eight-minute budget. Scheduled checks
run separately from pushes and do not redeploy the site.

For exhaustive rendering, learning and emulator coverage, run **Museum checks and
Pages** manually with **full_suite** enabled (up to 35 minutes per browser job).
Slow 3D gestures are checked separately from live OS boot/input so software WebGL
does not starve the emulator. Successful runs can serve as the next push's baseline.
Pages publishes on pushes only, after the selected checks pass.

## Historical media

Power off and expand **Load your machine’s media**. Files stay in the browser.
Select a machine to see its supported firmware and disk inputs. The bundled
Robotron reference uses S550/287 and TOS/M; custom media must match the selected
machine profile. See the [media loader](src/historical-media.js) for validation.

Juku offers [stock EKTA floppy and Janet boot, plus automatic C12 network boot](docs/juku-exhibit-plan.md#start-cpm).
The [Juku notices](public/media/juku/NOTICE.txt) cover its media separately.

The bundled Robotron disk is decoded from the original TeleDisk image, avoiding the damaged
`PIP.COM` in the archive's alternative raw image. See
[media conversion instructions](https://github.com/ddanila/dac-emulation/tree/main/machines/robotron1715m#tosm-media-recovery-and-the-pip-failure).
Historical firmware and OS media are excluded from DAC's MIT licence;
redistribution rights have not been established. See the
[media notice](public/media/robotron/NOTICE.txt) and [manifest](src/robotron-media.json).

Disk writes are off by default and affect only a session copy. Reset and power
cycling preserve it; without **Keep this session**, switching media/machines or
closing the tab discards it. **Export session disk** downloads a portable backup.

Snapshots, checkpoints and recording replay require the current emulator build. Older checkpoints remain listable and exportable, including in collection backups; they are not automatically migrated or deleted. Disk images can be loaded independently.

## What is qualified

The [capability matrix](docs/robotron/capabilities.md) owns Robotron behavior and
remaining limits; the [qualification guide](docs/robotron/emulation-qualification.md)
links reproducible checks and source-bound results. Reference-emulator agreement
does not establish specimen timing, wiring or firmware identity.

Juku offers text-aware input by default and a physical keyboard mode for Juku, JUSS and AT profiles. Its keyboard panel exposes modifiers, language and function keys; overlapping contacts and ROM-controlled lock state are preserved. AT repeat uses emulated time. Paste waits for held keys and rejects characters absent from the selected layout. VJUGA has a bounded boot profile. See
[core validation](https://github.com/ddanila/dac-emulation/blob/main/docs/z80-browser-validation.md)
for native/WASM comparisons. Browser checks cover Chromium, Firefox and Playwright
WebKit, not every retail Safari version.

## Models and provenance

Robotron uses a photo-based OpenSCAD reconstruction of Danila’s machine,
maintained in [3d-models](https://github.com/ddanila/3d-models/tree/main/models/robotron-1715m).
Close-up and separated assembly views expose the keyboard, drives, monitor and
underside with source photographs and evidence notes. Documented dimensions,
photo-supported geometry and estimates remain distinct; unseen surfaces and
interior details are not fully verified. Juku has a removable top assembly and a photo-based reconstruction of the processor board. VJUGA uses provisional geometry.
See [asset notes](public/models/README.md) and
[the exhibit brief](exhibits/robotron-1715m/README.md) for provenance and scope.

The museum commits a small versioned WASM distribution in `public/emulator/` rather than depending on a moving download. `manifest.json` records its source commit, ABI/toolchain version and hashes. To intentionally update it, build/package a release in `dac-emulation`, then run:

```sh
node scripts/sync-emulator.mjs ../dac-emulation/dist
# Refresh the functional keyboard release with fresh browser/firmware reports:
python3 scripts/keyboard-controller-release.py --runtime-update \
  --browser-report /path/to/passing-playwright.json \
  --firmware-report /path/to/production-firmware/assessment.json
npm test
npm run build
```

The [runtime release procedure](docs/robotron/keyboard-dive-in.md#implementation-and-verification)
keeps the functional keyboard release bound to the shipped emulator while
preserving its separate CAD and electrical evidence.

Original content is [MIT](LICENSE). Imported code retains the notices in
`public/emulator`; model licences are described in the
[asset guide](public/models/README.md#evidence-and-rights). See
[technical direction](docs/technical-direction.md) for repository boundaries.

## Operating the exhibit

Choose **Type** to keep the live display above the clickable 3D keyboard. **Inspect photo and details** opens the owner photograph for the current view; clicking a manufacturer plate or TEAC board label in **Drive labels** opens its specific photograph and transcription. Escape closes the photo panel.

The historical Robotron preset runs the **S600 keyboard firmware** on a second Z80. Host key press/release and modeled clicks operate a reference switch matrix; serial clocking, firmware modifiers and Caps/SI-SO state feed the running OS. Some printed shifted legends differ from S600. Custom media may supply a 2 KB keyboard ROM; omitting it retains the character adapter.

**Keep this session** provides automatic local disk copies and **Save state / Restore state** for all three machines. Disk copies survive reloads and are separated by media identity; whole-machine states require the same emulator build and write mode. Disk export is a portable backup; **Export state / Import state** moves a complete session between browsers running the same emulator build, original media and write settings. **Discard saved disk** removes the local copy; reload original media to start fresh. Writes remain opt-in. Floppy seek, rotation and byte pacing make boot slower; 4× speed is useful while waiting for `A>`.


**Drive B** accepts a second 800 KB raw image, a supported Robotron DSK, or an empty data disk. Power off to
insert/eject or change protection; copies persist independently. After a reload,
the inserted B disk and its protection are restored when persistence is enabled.
Use `DIR B:` and `PIP B:=A:PIP.COM`. Original files are untouched. Reset or warm-boot
the guest after a disk change, as its OS may cache directory data.

**Printer output** captures completed serial bytes, including control codes, and
exports a `.prn` file. The capture limit is shown in the panel; export and clear when full. Try `PIP LST:=AUTOEXC.SUB`. Printer readiness is adjustable; see the [workbench guide](docs/robotron/inspection-workbench.md#printer-and-controller-limits).

With the case open, spindle, head and load-arm motion follow the emulated drive
state. Optional synthesized sounds follow drive events; reduced motion freezes
rotor display. The translucent disk and estimated arm geometry aid inspection.
See [drive timing and format limits](https://github.com/ddanila/dac-emulation/blob/main/machines/robotron1715m/DRIVE-FIDELITY.md)
for the core's behavior and remaining approximations.

Run `npm run test:cross` for focused Firefox/WebKit checks after
`npx playwright install firefox webkit`. Workflow files own CI browser/platform
selection; the qualification guide owns optional historical application checks.

## Model review and CI

The [canonical model](https://github.com/ddanila/3d-models/tree/main/models/robotron-1715m)
owns geometry, source evidence and mechanical checks. The museum imports pinned
exports; see [model maintenance](MODEL-HISTORY.md) for regeneration and runtime
preservation. Geometry/photo agreement does not establish physical fit or hidden
circuitry. [Keyboard controller reconstruction](docs/robotron/keyboard-controller-plan.md)
adds native electrical geometry with separate evidence limits.

With Vite running, generate owner-photo/render comparisons:

```sh
npm run review:robotron -- http://127.0.0.1:4173 /tmp/dac-review
```

Optional arguments select the Vite URL, output directory and canonical source
checkout. Cameras are manually fitted, not calibrated. Image and structural
baselines detect visible changes and missing components; they do not measure the
specimen. Inspect intentional changes before using `--update`; never update
baselines automatically in CI.

CI selection is owned by [ci-scope.mjs](scripts/ci-scope.mjs), with browser and
platform configuration in [the Pages workflow](.github/workflows/site.yml) and
Playwright configs. [Baseline validation](scripts/ci-baseline.mjs) prevents failed
or cancelled pushes from hiding untested changes. Push checks use `smokeFiles`;
daily/default manual checks use `regressionFiles`. Exhaustive coverage requires
the manual `full_suite` option (including macOS WebKit). Deployment requires the build and selected checks
to pass.
Keep test inventories and duration estimates in their source files. Refresh timings
from a successful push smoke or explicit full run with
`node scripts/refresh-ci-durations.mjs RUN_ID` (requires authenticated `gh`).
Review the resulting JSON diff before committing; this changes placement, not coverage.

## Disk contents explorer

Choose **Explore disk A/B** or click a modeled diskette to inspect files, allocation
and raw sectors. Inspection is read-only; live updates sample the running disk
without pausing the computer. The TOS/M filesystem profile is explicit, not
automatic detection. See the [disk inspection guide](docs/robotron/disk-inspection.md)
for interpretation limits, file export and track overlays.

### Inspecting bytes, files and changes

The [disk inspection guide](docs/robotron/disk-inspection.md) covers byte navigation,
file previews and sampled changes. For comparisons with a retained image, use
[saved baselines](docs/robotron/inspection-and-checkpoints.md#persistent-disk-comparisons).

## Guest serial transfers

The V.24 panel provides a prepared guest disk and XMODEM controls. Mount the disk
writable, run `DACRX NAME.EXT`, then send a file. Follow the
[guest instructions](public/examples/robotron-v24/README.txt) for sending files back
with DACTX and for transfer limits. Receiver/transmitter source is MIT; stock-media
notices still apply. See the [capability matrix](docs/robotron/capabilities.md) for
qualification evidence and remaining serial limitations.

## Classic 1715 workstation

Select **Robotron 1715 + Pico1715** for the source-built CP/M 3 workstation,
with browser controller-model and firmware/FPGA backends, local disk copies
and a debugger. See the [classic workstation guide](docs/robotron/classic-workstation.md).

## Keyboard dive-in

Choose **Keyboard dive-in · key to screen** to follow an isolated reference keypress through the switch matrix, S600 ROM, both Z80s, data/strobe wires, SIO reception and the displayed character. A shared history cursor links registers, annotated code and waveforms. Live capture, stepping, triggers and portable traces are also available. See the [inspection guide](docs/robotron/keyboard-dive-in.md).

## Analyzer workbench

Open [the analyzer](https://ddanila.github.io/dac/analyzer.html) to inspect compact
bus captures or raw waveforms, compare controller activity, and download captures
through the existing Pico1715 USB protocol where Web Serial is available. See the
[workflow, limits and verification](docs/robotron/analyzer-workbench.md).

The [simulation-to-bench investigation workflow](docs/robotron/investigation-workflow.md)
connects classic emulator captures, verified boot profiles and shared capture
assertions to portable CP/M diagnostics and future hardware bring-up.

The **Journey workbench** adds boot, disk operations, character-to-pixel, interrupt and isolated fault journeys. All panels share a captured event; long histories expand only after deterministic replay verification. See the [journey guide](docs/robotron/journeys.md) for scenarios, original diagnostics and model limits.

## Learn and explore

Open **Learn and explore** (`#learn`) for a hands-on WordStar workday, five coached
repair cases, curated causal explanations, component mapping, and the analyzer's
simulation-to-hardware comparison desk. Practice and repair runs use private
machines. See the [learning guide](docs/robotron/learning.md) for controls,
verification, saved work, and evidence limits.

### Juku machine profiles

See the [Juku guide](docs/juku-exhibit-plan.md) for the classroom activity,
CP/M Plus, CP/Mish and EKDOS boot instructions and model evidence.

With power off, choose a Juku hardware profile in the media controls before loading
its firmware and disk. The selector describes the controller, keyboard, firmware
association and qualification level. Selection is explicit; loading a ROM does
not change hardware automatically. Checkpoints and recordings preserve the
profile, and incompatible state restores are rejected. Older recordings without
profile metadata retain the original mainboard/Juku configuration.

Juku accepts raw `.juk` and supported `.imd` images. IMD exports preserve sector
IDs, density, deleted marks and recorded errors in an uncompressed private copy.
See the [core profile contract](https://github.com/ddanila/dac-emulation/blob/main/verification/juku-profiles/README.md)
for supported geometry, hardware evidence and qualification limits. The AT-card
profile passes EKDOS boot and file I/O with an explicitly checksum-corrected
#0043 ROM; the original dump fails startup. The emulator does not repair ROMs
automatically, and the adapter wiring remains inferred from firmware.

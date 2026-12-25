# DAC — Danila’s Archive of Computing

[Play the Iskra-1256](https://ddanila.github.io/dac/iskra-1256.html) in a browser,
or pick one of its [games](https://ddanila.github.io/dac/iskra-games.html).
In the same exhibit, switch to the [programming trainer](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer).
The original П10 and П9 firmware runs FORTRAN IV and ALGOL 60 examples.
Try the [boiler](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&program=boiler),
the [dryer](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&program=dryer)
or the [ALGOL loop](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&program=sum).
The engineering and calibration examples have abbreviated reports.
Dryer gas ratios and humidity remain uncertain. Switching configurations
clears RAM and changes the 007-30 keyboard legends and library.

The [Bad Apple!! video project](https://ddanila.github.io/dac/iskra-1256.html#bad-apple)
plays a silent fan conversion of the film on an experimental Iskra. Original test clips
compare that ROM with stock П7 animation on the same display. The [conversion notes](https://github.com/ddanila/iskra-1256/blob/main/docs/video-feasibility.md)
explain how it fits on one cassette.

[Convert a local clip](https://github.com/ddanila/iskra-1256/blob/main/docs/video-feasibility.md#local-playback-in-dac)
and open the resulting `.iskra-video` file in [Your own video](https://ddanila.github.io/dac/iskra-1256.html#local-video).
It stays in your browser. See [media credits](NOTICE.md).

In [Historical applications](https://ddanila.github.io/dac/iskra-1256.html#literature),
compare the [printed ingot listing](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&program=history-ingot-print)
with the [heating adaptation](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&program=history-ingot-heat).
Press **Restart & run**. The first stops at 0076. The second reaches
90.152 at time 22 with synthetic inputs. The equipment comparison, virtual
instrument timelines and sieve plot leave RAM unchanged. Opening a program
link starts a new session. See the [research notes](https://github.com/ddanila/iskra-1256/blob/main/docs/applied.md)
for assumptions and differences from published values.

The standard exhibit defaults to 4 KiB and supports up to 64 KiB. It runs the guarded П7 reconstruction in a worker. Try
`372*123` with the assignment helper or edit the inputs of a Д14 program.
Open [Real-time П7](https://ddanila.github.io/dac/iskra-1256.html#live-panel)
and choose **Start motion demo**. Press 6 to pass the obstacle and 4 to
move back. The program runs in 4 KiB and reaches the last row without
scrolling. To try your own listing, end the draft with СЧЕТ and choose
**Restart & run draft in real time**. Pause freezes the CPU. ОСТАН sends
a keyboard contact. Reset restarts the firmware. The clock uses
[nominal instruction times](https://github.com/ddanila/iskra-1256/blob/main/docs/functional.md#continuous-execution).

To update this optional module, run `make check-realtime-browser` in a
committed Iskra checkout with WASI configured. Copy its `build/browser/live.json`
to `src/iskra-live.json` and the matching `build/browser/iskra.wasm` to
`public/iskra-1256/live.wasm`. The historical module stays pinned.

Under **Restored software**, try the simulated Искра 015-11 two-channel
capture, Жизнь (8 KiB), Искра-1Ш and Искра-2Ш (printer), analytical chemistry
examples, 99 Bottles or Treasure Island. The titration formulas are experimental
readings of damaged text. See the correction notes for each example.
The 1988 capture subroutine reads two synthetic 512-byte blocks. The museum caller displays nine pairs of raw test codes. Selecting the example enables the device on the next cold start.
In Treasure Island, steer with 1–9 or the arrow keys. The program treats 5 as stationary.
The Memory & cassette section loads logical .tap files and saves programs.
Open the [recovered cassette](https://ddanila.github.io/dac/iskra-1256.html#recovered)
to read the П7 listings and compare the March 1989 entries. **Restart &
print table** clears RAM, selects 64 KiB, mounts the original image and
sends the load and run commands. The printer panel receives the output.
Text downloads preserve the recorded mix of ASCII and Cyrillic. Use the
TAP for replay. Incomplete and numeric records have a reading view only.

To refresh this exhibit, run `make cassette-recovery-test` in the
[research checkout](https://github.com/ddanila/iskra-1256/tree/a0a36600b0d4256b1456b326572b808185f83bda/captures/cassettes/recovered).
From DAC, run `node scripts/import-iskra-cassette.mjs ../iskra-1256`.
The importer checks the pinned catalogue and keeps one image per digest.
The site build and browser need neither the research checkout nor the WAVs.

The printer study exercises device 12 with the partial 1987 mooring transcription.
Download its printout from the printer panel below the keyboard. Open **Source &
correction notes** for the changes and remaining uncertainties. Choose КЛАВ to replay all 214 key codes or
follow the highlighted keys manually. Under **Paste or edit a program**, run
a local keyboard session or a consecutively numbered listing. For example,
paste the following and leave numbered mode off.

```
#2^21=>А00
#ПЕЧАТЬ(А00,)
СЧЕТ
```

The expected result is 2097152.0. In a session, prefix raw hexadecimal
contact sequences with `@`. A trailing ` ~35` schedules ОСТАН after 35
display bytes from the last contact. The separate
[Iskra build](https://github.com/ddanila/iskra-1256#museum-browser-build)
produces the pinned machine files in `public/iskra-1256/`.

In the [research workbench](https://ddanila.github.io/dac/iskra-1256.html#research),
write TRUE to X[1] and X[2] and compare the last digits of A. Each replay
uses an isolated instance of the audit module. The circuit comparison
comes from the recorded keyboard run. In П7 reconstruction, try 225A
to inspect alternatives or 21F8 to see a synthetic condition guard.
[Rebuild the supplement](https://github.com/ddanila/iskra-1256/blob/main/docs/behavior.md#publish-the-supplement)
before replacing the audit module.

[Explore firmware byte coverage](https://ddanila.github.io/dac/iskra-1256.html#rom-audit)
to compare the historical workloads with circuit-checked discoveries.
Replay both П7 jumps to compare НЕ ВЫПОЛНЕН at $1A45 with ВЫПОЛНЕН at $1A3A. Compare ПРОГР 1 with ПРОГР 1 ПЕЧАТЬ to
follow the listing loop. Switch to the trainer to interrupt CHAR mode
and trace the PAUSE diagnostic from its branch to its spelling.
Compare **paper-list-busy** with **paper-list-fault** for the
[015-30 printer interface](https://github.com/ddanila/iskra-1256/blob/main/firmware/printer.md).
The replay reports printer bytes separately from the CRT. ␍ marks a
carriage return and ␊ a line feed. Busy counts specify replies to
polls. In П7, **print-console** redirects the prompt while the
program still writes to the CRT. On the trainer, **input-a-record-next**
shows why typing a second digit after error 0035 produces twelve.
Open **Trainer dictionary** to inspect lookups and replay
END OF FILE with an empty virtual cassette. PR shares its spelling with
PROGRAM. Reading those letters alone cannot prove PR was selected.
Under **Cassette execution**, select **Record and load both programs**.
The П12 model saves 9+3 in ALGOL and FORTRAN. A new machine loads each
recording, then receives DISPLAY. In the [changed checksum replay](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=15AF&recording=p12-checksum#machine-code)
the program still runs after 0145. Open **Trace the transfers** to
compare write protection, missing replies and loss of readiness.
In [the missing final poll](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=1F62&recording=p12-end-poll#machine-code)
use **Device selected at** to find the command that redirected the stop
request to the CRT. Follow **Next command** to see how one lost reply
produces two 0143 messages.
The [trainer block guide](https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-block.md)
explains the controller assumptions and the register gap.
Choose **Compare the same digit after TAPE** to change one bit in
the payload or the checksum. In [the two returns after the payload change](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=2296&recording=p12-wait-cold#machine-code)
use **Previous RET** and **Saved by** to find both pending calls.
The [stack guide](https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-waits.md)
explains why the circuit saves the operand address. In [the RUN recording](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=222E&recording=wait-wrap#machine-code)
use **Replaces** to find the abandoned input field.

Every recording card has a **Link to step**. Follow [the second use
of E](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=13A2&recording=editfield-twice&step=114555#machine-code)
and compare [the second pass through parentheses](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=13A2&recording=editfield-repeat&step=123625#machine-code).
Both execute the same branch. Only the second program reads the E
descriptor again. The [FORMAT guide](https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-format.md)
also explains why [a fixed field can print E+96](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=00BF&recording=wide-160#machine-code).

Under **Compare the short TAP adapter**, compare disconnected TAPE,
empty TAPE and RECORD. Expand the captured zone to inspect the first
readback mismatch.
Each replay runs in its own worker. Both maps pin the same `audit.wasm`,
independently of the historical exhibit. The [research report](https://github.com/ddanila/iskra-1256/blob/main/docs/firmware-audit.md)
explains the evidence limits and how to regenerate the maps.

Open [the bounded GO TO recording](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=3504&bounded=scan-page#machine-code)
and step once. The operand of CALL now executes as PAGE. The byte map
keeps these [bounded dispatches](https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-tags.md)
separate from completed sessions. To compare the [keyboard maps](https://github.com/ddanila/iskra-1256/blob/main/firmware/keyboard.md),
look up the shifted plus sign in **pad-ops**. In П7 try shifted S106
and S107, then compare the operator number and the table lookup.

In [the shared CALL](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=3816&bounded=place-c0#machine-code)
step once to $38B4. A JMP supplies the first byte and an ADD supplies
the second. The destination $2924 starts a sequence of register stores
in a dispatch table. The last step shows why the recording ends before
$292A. Compare [a priority read](https://ddanila.github.io/dac/iskra-1256.html?mode=trainer&firmware=trainer&pc=394D&bounded=place-df#machine-code)
to see a TABLE instruction load zero and continue at the next address.
[The keyboard recipe](https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-position.md)
gives the exact spaces and array bounds.

In the [machine code lab](https://ddanila.github.io/dac/iskra-1256.html#machine-code),
load either stock image and open the symbolic disassembly. The lab marks
instructions seen in completed sessions as `executed`, those seen
only in bounded recordings as `bounded` and other reviewed instructions
as `source`. Compare the trainer operands at $0808 and $0950 with the
[alternate entries](https://github.com/ddanila/iskra-1256/blob/main/firmware/alternate-paths.md)
that execute those same bytes.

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

In progress: [keyboard controller reconstruction and circuit review](docs/robotron/keyboard-controller-progress.md),
following the [synchronization plan](docs/robotron/keyboard-controller-plan.md).

*A museum of computers and the worlds they opened.*

A working browser prototype: rotate a computer, inspect its underside, click its case power button, and type on its live emulated screen. The museum uses pinned [DAC Emulation](https://github.com/ddanila/dac-emulation) WebAssembly cores in a worker.

[Open the public prototype](https://ddanila.github.io/dac/) · [Pinned emulator build](public/emulator/manifest.json)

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
checkpoints and native serial replay, plus focused Linux Firefox/WebKit checks and deeper
analyzer oracles. Each browser job has an eight-minute budget. Scheduled checks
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

The bundled disk is decoded from the original TeleDisk image, avoiding the damaged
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
interior details are not fully verified. Juku and VJUGA use provisional geometry.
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

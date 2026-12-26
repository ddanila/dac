# Juku E5104 · the Estonian classroom computer

[Open exhibit 002](https://ddanila.github.io/dac/?machine=juku). The monitor
and keyboard appear together. **Power on** gives the display keyboard focus.
Click the screen to resume typing after using another control. Escape releases
focus. On touch screens use the boot buttons or expand **Juku keyboard**.

## Start CP/M

Choose **Boot software** while power is off. At the stock RomBios 3.43m
`*` prompt, type one sequence **without pressing Enter**, or press the matching
button. At the operating system's `A>` prompt, type `dir` **and press Enter**.

| Configuration | What to type | What starts |
| --- | --- | --- |
| [Stock EKTA · floppy](https://ddanila.github.io/dac/?machine=juku) | `TD`, then `D` at the disk type question | 52K EKDOS 2.30 from JUKU1.CPM |
| Stock EKTA · Janet | `TN`, then `02` at `N=` and `01` at `S=` | CP/Mish 2.2 from the simulated teacher station |
| [C12 network ROM](https://ddanila.github.io/dac/?machine=juku&software=plus) | Wait for `A>`. Boot is automatic. | CP/M Plus 3.1 with NetDisk v3 |

**Reset** returns the stock ROM to the star prompt. Try the other route.
With C12, Reset restarts the automatic transfer. **4× speed** shortens the
wait. The stock Janet loader may take about half a minute at normal speed.
All supplied disks start write-protected.

### What the machine is doing

**TDD** loads the preserved [JUKU1.CPM](../public/media/juku/JUKU1.CPM)
through the mainboard FD1793. The second D answers the double-sided disk
question. Look for BASIC.COM and PIP.COM. The disk is a period CP/M-compatible
Juku system from the Arti archive. Its use on this particular unit is unknown.

**TN0201** uses the unconfigured [EKTA #0037](../public/media/juku/ekta37.bin)
network defaults. The [Janet notes](https://github.com/ddanila/8080-cosim/blob/c5f8f766183b29f5dbaecdebeee638d71b624d95/docs/ekta37-netbios-notes.md)
explain why preconfigured hardware can accept TN alone. Here N is the highest
station number (02) and S is this computer (01). The teacher station at 02
sends the modern CP/Mish network system over the emulated 8251 at 9,600 baud.
It serves the first side of the CP/Mish floppy as a logical A: volume.
The preserved floppy system and this diskless network BIOS are distinct.

**C12** uses the [CP/M Plus 3.1 Juku port](https://github.com/ddanila/cpm-plus-juku/tree/61b2d5397589e794c0381aa836b7a0da2217e6c8).
The network ROM requests the Fastboot V16 compressed stream at 19,200 baud,
then uses the matching logical A: volume. Try `ver` or `dir`. Both network
hosts run [inside the emulator](https://github.com/ddanila/dac-emulation/blob/8871722aa7ce490acb76734de48a322584c6e840/common/runtime/juku_host.inc).
No external server, serial adapter or station setup is needed. The museum
serves one read-only network drive with a local keyboard and display.

The browser [checks the media](../src/juku-media.json) before loading it.
See the [sources, licences and notices](../public/media/juku/NOTICE.txt).
The preserved ROM and disk have no verified public-domain dedication.
Recordings include the selected firmware, network payloads and disks.

## Other software

[CP/Mish 2.2 · floppy](https://ddanila.github.io/dac/?machine=juku&software=cpm)
uses the same stock ROM. Type `TDD` at `*`. At `A>`, enter `diag cpu` and press
Enter. The expected result is `CPU: PASS`. The [Juku build](https://github.com/ddanila/cpmish/tree/94325a298eab882e9e7310d82afcb2dc93b05cd1/arch/juku)
combines the CP/M command processor and BDOS with Danila's 8080 BIOS.
Build both variants with `make juku.img juku-net-system.bin` at that revision
with submodules initialized.

For local files, power off and expand **Boot media and session disk**.
Select the [hardware profile](../README.md#juku-machine-profiles), matching
16 KiB ROM and raw .juk, .cpm or supported .imd disk. Choose **Use selected
files**. Local media loads without a teacher station.

[Classroom · type JUKU](https://ddanila.github.io/dac/?machine=juku&software=lesson)
runs a [modern DAC exercise](https://github.com/ddanila/dac-emulation/blob/5677157c36e15a5245727d66d2f091ab26df6802/tools/juku_classroom.py).
Enter **JUKU** on the model, your keyboard or the keyboard panel. A mistake
stays in place until corrected. **WELL DONE** means the guest accepted all
four letters. Reset to repeat. The 8080 scans the keyboard through ports
4 and 5 and writes to video RAM.

## Model and evidence

The [assembly and export recipe](https://github.com/ddanila/3d-models/tree/8462122ea3cd3c61ff34c50d61e3853012f98bf8/models/juku)
combine the OpenSCAD shells, feet and keycap with the emulator contact map.
The [keyboard photograph](https://arvutikogu.weebly.com/juku.html) supplies the
E5101 badge and key layout for the Juku shown here. DAC identifies its
emulator as E5104. The [owner photos](https://github.com/ddanila/8080-cosim/tree/c5f8f766183b29f5dbaecdebeee638d71b624d95/ref/photos/juku-pcb-2)
show the processor board and rear connectors. Finish, key travel, wide caps
and socket positions are approximate. The front view of the
[Elektronika МС 6105](https://retro-computer.ru/item/MONITOR_MC6105.html)
frames the live pixels. It is an illustrative Soviet monitor for the period.
The actual monitor paired with this Juku is unknown. Use **Type** or
**Screen** to return from inspection.

## Look inside

Choose **Inside** to remove the keyboard and lid. Click a chip or use
**Locate chip** below the model. Follow D1 (CPU), D15 and D16 (ROM), or
D93 (floppy controller) between **3D assembly**, **Component photo** and
**Solder photo**. The underside is mirrored into the same top-down frame.
Choose **Original close-up** for the selected chip to open the corresponding
full-resolution photograph from the owner's Git LFS archive. **Overview**
replaces the cover. Changing views leaves the guest running.

The [KiCad placements](https://github.com/ddanila/8080-cosim/blob/c5f8f766183b29f5dbaecdebeee638d71b624d95/kicad/juku.kicad_pcb)
locate packages and holes on processor module 7.102.158. The 310 × 266 mm
board uses the [registered owner photographs](https://github.com/ddanila/8080-cosim/tree/c5f8f766183b29f5dbaecdebeee638d71b624d95/docs/photo-registration)
at five pixels per millimetre. D84–D91 form the populated RAM row.
D60–D83 and D17–D22 remain unpopulated. Package profiles, sockets and
mounting height are estimates. Wires and surface markings come from the
photos. Stitching and perspective can shift details by several millimetres.
Use the photos to study the specimen and the model to locate parts.

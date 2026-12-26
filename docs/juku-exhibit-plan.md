# Juku E5104 · the Estonian classroom computer

[Open exhibit 002](https://ddanila.github.io/dac/?machine=juku). The sloped
keyboard is part of the computer. Choose **Keyboard** to read its Latin,
Estonian and Cyrillic legends, **Underneath** to see the case and feet, or
**Rear** to find Reset beside the video connector. Drag the shell to turn it
and scroll to zoom. **Overview** restores the starting view.

## First lesson

Press **Power on**, then **Type** to put the live display above the keys.
Wait for the prompt and enter **JUKU**. Use the model, focus the display and
type on your keyboard, or expand **Juku keyboard** for touch controls.
Release each letter before pressing the next. A mistake appears in the same
slot until you correct it. **WELL DONE** means the guest accepted all four
letters. Press **Reset** to repeat. **Screen** works even if the model fails
to download. Escape releases focus.

This is [modern DAC software](https://github.com/ddanila/dac-emulation/blob/5677157c36e15a5245727d66d2f091ab26df6802/tools/juku_classroom.py).
The 8080 programs the video counters, scans keyboard columns through ports
4 and 5, and writes the letters to video RAM. The browser sends key contacts.
The lamp indicates emulator power. The lesson expects **Mainboard FD1793 /
Juku**. JUSS and AT profiles use their own keyboard panels.

With power off, open **Boot media and session disk**. **Restore DAC diagnostic**
loads the original pixel pattern for display tests and older checkpoints.
**Load classroom ROM** restores the lesson and its default profile.

## Boot CP/Mish from the supplied floppy

[Open the CP/Mish preset](https://ddanila.github.io/dac/?machine=juku&software=cpm)
or choose **EKTA #0037 + CP/Mish 2.2** under **Boot software** with power off.
Choose **Power on**, then **Screen**. At the RomBios 3.43m star prompt, type
`tdd` without Enter. Wait for `A>`. Run `dir` to see the disk directory,
then `diag cpu` to run the guest's 8080 diagnostic. Press Enter after each
of these two commands. The expected result is `CPU: PASS`.

The preset loads a fresh, write-protected [floppy](../public/media/juku/juku.img)
and the [preserved EKTA ROM](../public/media/juku/ekta37.bin). The browser
[checks both files](../src/juku-media.json) before mounting them. See the
[media notices](../public/media/juku/NOTICE.txt) for credits and terms.
The ROM is preserved with its source attribution. Its public-domain status
has not been verified.

The [Juku build](https://github.com/ddanila/cpmish/tree/94325a298eab882e9e7310d82afcb2dc93b05cd1/arch/juku)
combines the CP/M command processor and BDOS with Danila's 8080 BIOS.
Build it with `make juku.img` at that revision with submodules initialized.
The 800 KiB image contains a bootable 386K volume on side 0. Side 1 is blank. The separate CP/M Plus
port expects a network boot host.

## Boot EKDOS from local files

1. Power off. In **Boot media and session disk**, choose **Mainboard FD1793 /
   Juku**, select the supplied 16 KiB EKTA #0037 boot ROM and select the JUKU1.CPM disk.
   Leave **Allow writes** off. Choose **Use selected files**.
2. Power on and open **Screen**. Wait for the RomBios 3.43m star prompt.
   Type `tdd` without Enter. The disk boots 52K EKDOS 2.30.
3. At `A>`, enter `dir` and press Enter. Look for `PIP.COM` and `BASIC.COM`.
   Use **Export session disk** to keep a copy if you later enable writes.

The native runtime and browser both reached this listing with the following
read-only inputs. Bring your own JUKU1.CPM disk. A recording includes the ROM and disk bytes.

| Input and provenance | SHA-256 |
| --- | --- |
| [EKTA #0037](https://github.com/ddanila/8080-cosim/blob/c5f8f766183b29f5dbaecdebeee638d71b624d95/roms/README.md) | `fc44df76b2601ab81745f2512edb7a56bb24dca6419e7173a5bf11cae4c1fc27` |
| [JUKU1.CPM](https://github.com/ddanila/8080-cosim/blob/c5f8f766183b29f5dbaecdebeee638d71b624d95/media/disks/README.md) | `859b627d1439c4137f62b5f977ea7d99202e6874fc48c8b818341a38a0f8cd27` |

For raw .juk and ImageDisk .imd files, select the matching
[hardware profile](../README.md#juku-machine-profiles) before loading.


## Model and evidence

The [assembly and export recipe](https://github.com/ddanila/3d-models/tree/8462122ea3cd3c61ff34c50d61e3853012f98bf8/models/juku)
combine the OpenSCAD shells, feet and keycap with the emulator contact map.
The [keyboard photograph](https://arvutikogu.weebly.com/juku.html) supplies the
E5101 badge and key layout for the Juku shown here. DAC identifies its
emulator as E5104. The [owner photos](https://github.com/ddanila/8080-cosim/tree/c5f8f766183b29f5dbaecdebeee638d71b624d95/ref/photos/juku-pcb-2)
show the processor board and rear connectors. Finish, key travel, wide caps
and socket positions are approximate. The separate
display shows guest pixels without assuming a specific physical monitor.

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

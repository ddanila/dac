IBM PS/2 Model 80: insert-diskette prompt
======================================

Source: Model 80 Type 2 (20 MHz), BIOS date 10/07/87 (7 October 1987).
ROM chips 15F6637 (even) and 15F6639 (odd), 65536 bytes each,
interleaved into the 128 KiB ROM mapped at physical E0000-FFFFF.
The local source was the 86Box ROM archive, machines/ibmps2_m80.
This is not a dump verified against the museum's individual Model 80.

Catalogue and source downloads:
https://ardent-tool.com/firmware/system.html
https://github.com/86Box/roms/tree/master/machines/ibmps2_m80

SHA-256:
15f6637.bin 7d17aeeeaa1f579c02177dc1748fa7ded25fd143344830d7e2bffe727961c09d
15f6639.bin 3ca795bc54f2ddb3de18cabfca433e456456235b9ab9da63c1ab7203d19d117a
interleaved 48d6ac8d6659d02944c4da592a1f283be078aa53dcdc9a1957d58ce268f758d3

Extraction
----------
Run scripts/extract-ps2-prompt.py with Python and unicorn==2.1.4:
  python scripts/extract-ps2-prompt.py /path/to/ibmps2_m80 output.json
Compare output.json byte-for-byte with prompt.json.

The extractor executes original 16-bit code starting at F000:3A81.
It intercepts INT 10h cursor, character, string and rectangle-clear calls,
recording the resulting 80x25 character/attribute cells. It does not redraw
or reinterpret the compressed artwork by hand. Hardware delay and keyboard
helpers are stubbed; this is a bounded extraction, not full PC emulation.

Relevant segment:offset addresses in this exact revision:
  F000:3A81-3AA2  initial layout
  F000:282C-2984  compressed text drawing routine
  F000:40DC      keyboard and blinking F1 indicators
  F000:419C      diskette drive
  F000:4205      diskette
  F000:42BE      upward arrow (character 18h)
  F000:3AA2-3AC2 four arrow rows: 8, 7, 5, 3; column 38 (zero-based)
  F000:3B14      draw arrow, wait, poll keyboard, erase, poll again
  F000:23F4      wait for CX transitions of port 61h bit 4
  F000:3B3A      test for F1 scan code 3Bh
  F000:3AC4      clear display and jump back to bootstrap at F000:3931
  E000:6002      256-glyph 8x16 font; only used glyphs are extracted

prompt.json contains four full text-cell frames, including attributes,
and the used 8x16 glyphs. The display uses a ninth column with the VGA
line-graphics extension for C0h-DFh, and scales 720x400 to 4:3.

Timing and interaction limits
-----------------------------
Each arrow delay passes CX=3500h (13568) to the refresh-bit polling loop.
The browser approximates this as 205 ms per frame, based on approximately
15.085 microseconds per refresh transition. Drawing overhead and the erase
interval are not modeled. Blinking attribute 87h is reproduced with an
approximate 229 ms half-period. Neither timing nor monitor appearance has
been measured against the museum's physical machine.

Reduced-motion visitors start paused. Pausing also freezes blink state.
F1 clears the demo display and stops at the boot-retry boundary. The original
BIOS attempts boot again; if no boot device succeeds, its already-prompted
flag leads to INT 18h (ROM BASIC). This exhibit does not execute that path.

Attribution
-----------
Original ROM artwork and font: IBM Corporation. Extracted historical
material is not covered by the repository's MIT license. No full system ROM
is included. The extraction and browser replay code are museum additions.

# Juku E5104 exhibit plan

Give exhibit 002 a direct entrance and a short classroom activity. A visitor
should be able to open Juku, turn it on, press a key and see what the computer
read. The next step is to try the same key on a reconstructed Juku keyboard.

## What works today

On the museum home page, select **Juku E5104**, press **Power on** and open
**Screen**. The bundled [DAC diagnostic](../public/emulator/demo/juku.bin)
draws a pixel pattern. It demonstrates guest video output. It has no typing
exercise or historical operating system. The case is provisional.

The [worker](../src/emulator.worker.js) already runs Juku as machine kind 0.
Keep the existing profile, media, checkpoint and recording paths. The
[profile evidence](https://github.com/ddanila/dac-emulation/tree/main/verification/juku-profiles)
describes which firmware and controller combinations have been exercised.
See the [operating notes](../README.md#juku-machine-profiles) for local media.

## First release

1. **Make Juku easy to find in DAC.** Link to `./?machine=juku` from the
   museum navigation and exhibit table. In [startup](../src/main.js), select
   kind 0 before the first configuration, following the existing 1715 route.
   Start powered off with `mainboard-juku`. Show Juku loading text, a short
   introduction to its use in Estonian classrooms and instructions matching
   the loaded ROM. Hide Robotron activities and inspection controls. Keep the
   current selector and the default home page. Ship this step independently
   with the pixel diagnostic if needed.

2. **Give the class a first exercise.** In
   [dac-emulation](https://github.com/ddanila/dac-emulation/blob/main/tools/build_demo.py),
   build a small original Juku ROM that displays a prompt and scans the
   default keyboard. Ask visitors to type **JUKU**. Show each decoded letter
   on the guest display, acknowledge the word and let Reset repeat the exercise.
   A held key should count once until released. Offer the existing on-screen
   keyboard for touch users. Label the exercise as modern DAC software and
   limit its instructions to the tested profile. Keep the pixel test available
   for diagnostics and preserve its media identity for replay. Verify the
   key sequence and resulting display in native and WASM runs before updating
   the pinned assets, manifest and hashes in DAC.

3. **Reconstruct the exterior in parallel.** Use the
   [Juku OpenSCAD sources](https://github.com/ddanila/3d-models/tree/main/models/juku)
   for the upper and lower shells, feet and keycap. In `3d-models`, check the
   assembly against photographs, especially key spacing, legends, wide keys,
   badge and ports. Record measurements and assumptions. Export a compact
   web model with named keys and include its source revision and build recipe.
   In [the viewer](../src/scene.js), load it only for Juku. Provide overview,
   keyboard and underside views. Keep a separate live screen and accessible
   power control until the monitor and switch placement are documented.
   Leave the interior closed.

4. **Connect the keys.** Map each verified key to the same contact used by
   [the keyboard panel](../src/juku-keyboard.js). Release on pointer cancel,
   focus loss, power off and machine change. For JUSS and AT layouts use the
   corresponding panel and disable mismatched 3D keys. Keep Screen and the
   exercise usable while the model loads or if the download fails.

## Release checks

- Extend [profile tests](../tests/juku-profiles.spec.js) to cover a fresh
  direct visit under the Pages base path, reload, switching away and back,
  the default Robotron route and `?machine=1715`. Verify that opening Juku
  does not request Robotron reference media.
- Extend [keyboard tests](../tests/juku-keyboard.spec.js) to complete the
  exercise by host keyboard, touch panel and 3D keys. Check the guest display
  after each press, including both U presses. Test Reset, interrupted presses,
  checkpoint restore and replay. Run existing profile and keyboard regressions.
- Compare the exterior with reference photos on desktop and phone. Confirm
  that camera movement leaves execution alone and that a failed model request
  still allows the exercise. Check the production build and documentation.

## Historical follow-up

Offer a separate EKDOS session once a specific ROM and disk pair has been
verified and cleared for distribution. Start with the mainboard FD1793 and
Juku keyboard profile. Record image sources, hashes and permissions, then
verify a cold boot and directory listing from a read-only disk in the browser.
Until then, keep historical media user-supplied. Present any modern CP/M Plus
port separately from the historical classroom software.

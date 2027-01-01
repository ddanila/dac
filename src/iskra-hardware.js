// What a modern program needs that a standard Iskra-1256 does not have. Every place in the
// museum that runs one shows the same words.
const same =
  " The processor, the data RAM, the display and the keyboard are those of the original machine. " +
  "So far this has run only in simulation.";
const needs = {
  rom: [
    "Modified ROM, original processor.",
    "A standard Iskra-1256 cannot run this. Its П7 ROM has to be replaced with the ROM of this program." +
      same,
  ],
  card: [
    "Modified ROM board, original processor.",
    "A standard Iskra-1256 cannot run this. The UnHarvard card has to take the place of its П7 ROM. " +
      "This card adds 8 KiB of program RAM, and nobody has built one yet." +
      same,
  ],
};

// Show in BOX what a program needs, or hide it for the original firmware.
export function showHardware(box, kind) {
  box.hidden = !kind;
  if (!kind || box.dataset.hardware === kind) return;
  box.dataset.hardware = kind;
  box.className = "hardware";
  const title = document.createElement("strong");
  const [name, text] = needs[kind];
  title.textContent = name;
  box.replaceChildren(title, " " + text);
}

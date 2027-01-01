// Keys of a modern keyboard for programs in the lab, as contacts of the Iskra. They go by
// the place of a key, so they work in any layout.
const arrows = { ArrowUp: 8, ArrowLeft: 4, ArrowRight: 6, ArrowDown: 2 };
const ENTER = 81;

const games = {
  "dungeon.fast": {
    keys: {
      ...arrows,
      KeyW: 8,
      KeyS: 2,
      KeyQ: 4,
      KeyE: 6,
      KeyA: 7,
      KeyD: 9,
      Space: ENTER,
      KeyR: 12,
      PageUp: 12,
      KeyF: 11,
      PageDown: 11,
      KeyM: 5,
      KeyX: 0,
    },
    note:
      "Press Run, then click the CRT and press Enter. Walk with W and S or ↑ and ↓, turn with " +
      "← and → or Q and E, step aside with A and D. R and F or Page Up and Page Down look up " +
      "and down. Walk into a door to open it. Space strikes, M shows the map, X waits and 3 puts " +
      "the game off. You can hold a key down.",
  },
};

const game = (files) =>
  Object.entries(games).find(([name]) => Object.hasOwn(files ?? {}, name))?.[1];

export const isGame = (files) => !!game(files);
export const gameNote = (files) => game(files)?.note;

// The contact for a key event, or undefined. NAMES has the contact of each legend. Only a
// game repeats a key that is held down.
export function contact(event, files, names) {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  const own = game(files)?.keys[event.code];
  if (own !== undefined) return own;
  if (event.repeat || event.key === " ") return undefined;
  if (event.key === "Enter") return ENTER;
  return arrows[event.key] ?? names[event.key.toUpperCase()];
}

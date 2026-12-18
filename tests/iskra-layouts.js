import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { liveFields, shortDecimal } from "../src/iskra-decimal.js";

export async function layoutChecks() {
  const {
    instance: { exports: c },
  } = await WebAssembly.instantiate(
    readFileSync("public/iskra-1256/iskra.wasm"),
  );
  c._initialize();
  for (const [mode, contacts, number] of [
    [
      "stock",
      "53 09 0c 03 21 3a 00 00 51 53 c2 2a 3a 00 00 1e 2b 51 4c 51",
      "12",
    ],
    [
      "trainer",
      "e3 51 e0 0f ba 10 51 ba 69 09 0c 03 10 51 d8 ba 2b 51 64 94 94 53",
      "12",
    ],
    [
      "trainer",
      "63 51 5f 0f c7 2a 02 05 07 2b 51 c7 2a 02 05 07 2b 9b 09 0c 03 51 58 07 1e 01 2b c7 2a 02 05 07 2b 51 01 62 b7 08 0a 01 2b 51 5e 51 64 94 94 53",
      "257",
    ],
  ]) {
    const keys = contacts.split(" ").map((x) => parseInt(x, 16));
    assert.equal(c.lab_load_mode(1, mode === "trainer", 0, 0), 0);
    const rom = new Uint8Array(c.memory.buffer, c.lab_rom(), 16384);
    const seen = new Map();
    for (let i = 0; i < 350000; i++) {
      const pc = c.pc();
      if (
        [
          0x17a0, 0x3e84, 0x3959, 0x2156, 0x2564, 0x2351, 0x91d, 0x2c2b,
        ].includes(pc)
      ) {
        const state = new Uint32Array(c.memory.buffer, c.lab_state(), 32);
        const frame = {
          state,
          ram: new Uint8Array(c.memory.buffer, c.lab_ram(), state[15]),
          running: false,
        };
        const field = liveFields(mode, frame, rom);
        if (field && !seen.has(pc)) seen.set(pc, field.text);
        assert.equal(liveFields(mode + "-overlay", frame, rom), undefined);
        assert.equal(
          liveFields(mode, { ...frame, running: true }, rom),
          undefined,
        );
      }
      const result = c.lab_step();
      if (result === 1) {
        if (!keys.length) break;
        assert.ok(c.lab_key(keys.shift()));
      } else assert.ok([0, 2, 7].includes(result), String(result));
    }
    assert.equal(keys.length, 0);
    for (const pc of mode === "stock"
      ? [0x91d, 0x2c2b, 0x17a0]
      : [0x2564, 0x3959, 0x2156])
      assert.ok(seen.has(pc), pc.toString(16));
    assert.ok(
      seen
        .get(number === "257" ? 0x2351 : mode === "stock" ? 0x17a0 : 0x3e84)
        ?.includes(" " + number + " ·"),
      JSON.stringify([...seen]),
    );
  }
  for (const image of ["p7", "trainer"]) {
    const data = JSON.parse(
      readFileSync("public/iskra-1256/" + image + ".json", "utf8"),
    );
    for (const run of Object.values(data.numbers || {})) {
      if (!run.stores) continue;
      const decoded = shortDecimal(
        image,
        run.stores.map((s) => s[3]),
      );
      assert.equal(Number(decoded), Number(run.value));
    }
  }
  assert.equal(
    shortDecimal("trainer", [0x10, 0, 0, 0x40]),
    "0." + "0".repeat(63) + "1",
  );
  assert.equal(shortDecimal("trainer", [0, 0, 0, 0xc0]), "-0");
  assert.equal(shortDecimal("trainer", [0xfa, 0, 0, 1]), undefined);
}

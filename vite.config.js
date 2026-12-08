import {execFileSync} from 'node:child_process';
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { defineConfig } from "vite";
export default defineConfig({
  base: process.env.DAC_BASE || "/",
  define: {
    "import.meta.env.VITE_APP_REVISION":JSON.stringify(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim()),
    "import.meta.env.VITE_EMULATOR_REVISION": JSON.stringify(
      createHash("sha256")
        .update(
          readFileSync(new URL("./public/emulator/dac.wasm", import.meta.url)),
        )
        .digest("hex"),
    ),
    "import.meta.env.VITE_ROBOTRON_MODEL_REVISION": JSON.stringify(
      createHash("sha256")
        .update(
          readFileSync(
            new URL(
              "./public/models/robotron-1715m/model.json",
              import.meta.url,
            ),
          ),
        )
        .digest("hex")
        .slice(0, 16),
    ),
  },
  build: {
    rolldownOptions: {
      input: {museum: "index.html", kolobok: "kolobok.html", analyzer: "analyzer.html", monitor: "monitor.html", faultAtlas: "fault-atlas.html", ps2Model80: "ps2-model-80.html"},
      output: {
        codeSplitting: {
          groups: [{ name: "three", test: /node_modules\/three/ }],
        },
      },
    },
  },
});

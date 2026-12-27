// Copy the locked runtime unchanged for both Vite development and Pages.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
const source = new URL("../node_modules/pyodide/", import.meta.url);
const target = new URL("../public/iskra-1256/python/", import.meta.url);
const version = JSON.parse(
  readFileSync(new URL("package.json", source)),
).version;
const compiler = JSON.parse(
  readFileSync(new URL("../fast/compiler.json", target)),
);
if (version !== compiler.pyodide)
  throw Error("FAST Python runtime version mismatch");
mkdirSync(target, { recursive: true });
for (const name of [
  "pyodide.mjs",
  "pyodide.asm.js",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
])
  copyFileSync(new URL(name, source), new URL(name, target));

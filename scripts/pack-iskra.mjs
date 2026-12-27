import { createHash } from "node:crypto";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { gzipSync, gunzipSync } from "node:zlib";
import { generateTrace, maxSteps, maxWords, TraceMismatch, traceRows } from "../src/iskra-trace.js";
import { expandColumns } from "../src/iskra-columns.js";

const root = "build/pages-public";
const folder = root + "/iskra-1256/";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function columns(steps) {
  const result = [[], []];
  const previous = [];
  let next = 0;
  for (const row of steps) {
    const pc = row[0];
    const last = previous[pc] || [];
    result[0].push(pc - next);
    result[1].push(row.length - last.length);
    for (let field = 1; field < row.length; ++field)
      (result[field + 1] ??= []).push(row[field] - (last[field] ?? 0));
    previous[pc] = row;
    next = row[1];
  }
  return result;
}

const wasm = readFileSync("public/iskra-1256/trace.wasm");
const module = new WebAssembly.Module(wasm);
const wasmHash = digest(wasm);

// Keep device trials, bounded prefixes and long paths as recordings.
// The existing source file is the oracle even for an ordinary keyboard run.
function recipe(metadata, steps, ramKiB) {
  if (!ramKiB || steps.length > maxSteps || metadata.keys.some(([, key]) => !Number.isInteger(key)))
    return null;
  const words = steps.reduce((sum, row) => sum + 1 + row.length, 0);
  if (words > maxWords) return null;
  const replay = { ramKiB, steps: steps.length, words, wasm: wasmHash };
  const path = { ...metadata, replay };
  let output;
  try {
    output = generateTrace(module, path);
  } catch (error) {
    if (error instanceof TraceMismatch) return null;
    throw error;
  }
  const rows = traceRows(output, steps.length);
  for (let i = 0; i < steps.length; ++i) {
    const row = steps[i];
    if (row.length !== rows[i].length) return null;
    for (let j = 0; j < row.length; ++j)
      if (row[j] !== rows[i][j]) return null;
  }
  replay.sha256 = digest(output);
  return gzipSync(JSON.stringify(path));
}

function pack({ file, sha256, ramKiB }) {
  const original = readFileSync(folder + file);
  if (digest(original) !== sha256) throw Error("Source digest mismatch " + file);
  const json = gunzipSync(original);
  // Long recordings already use a dictionary of identical rows. Avoid
  // materializing millions of repeated steps just to encode them again.
  if (json.includes('"rowPool":')) return;
  const { steps, ...metadata } = JSON.parse(json);
  const inputs = recipe(metadata, steps, ramKiB);
  if (inputs) {
    writeFileSync(folder + file, inputs);
    return true;
  }
  const packed = gzipSync(JSON.stringify({ ...metadata, stepColumns: columns(steps) }));
  if (packed.length >= original.length) return;
  const restored = expandColumns(JSON.parse(gunzipSync(packed)));
  if (JSON.stringify(restored) !== JSON.stringify({ ...metadata, steps }))
    throw Error("Recording did not round-trip " + file);
  writeFileSync(folder + file, packed);
}

if (!isMainThread) {
  let generated = 0;
  for (const path of workerData) if (pack(path)) ++generated;
  process.stdout.write("Verified keyboard replays in worker " + generated + "\n");
} else {
  rmSync(root, { force: true, recursive: true });
  await import("./iskra-python.mjs");
  cpSync("public", root, { recursive: true });
  const images = ["p7", "trainer"].map(image => {
    const file = folder + image + ".json";
    return { file, data: JSON.parse(readFileSync(file)) };
  });
  const paths = images.flatMap(({ data }) => {
    const audit = JSON.parse(readFileSync(folder + "roles-" + data.image + ".json"));
    const runs = new Map(audit.discoveries.map(run => [run.id, run]));
    return data.paths.map(({file, sha256, session, prefix}) => {
      const run = runs.get(session);
      const kib = run?.ramKiB ?? 4;
      const simple = !prefix && [4, 8].includes(kib) && !run?.p12 && !run?.adc &&
        !run?.emptyTape && !run?.daro && !run?.printerDisconnected;
      return { file, sha256, ramKiB: simple ? kib : null };
    });
  });
  if (new Set(paths.map(p => p.file)).size !== paths.length ||
      paths.some(p => !/^path-[\w.-]+\.bin$/.test(p.file)))
    throw Error("Expected unique local Iskra recording filenames");
  const count = Math.min(4, availableParallelism());
  await Promise.all(Array.from({ length: count }, (_, n) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: paths.filter((_, i) => i % count === n),
    });
    worker.on("error", reject);
    worker.on("exit", code => code ? reject(Error("Packing failed")) : resolve());
  })));
  let before = 0, after = 0;
  const required = new Set(["path-p7-add.bin", "path-trainer-a-add.bin"]);
  for (const { file, data } of images) {
    for (const path of data.paths) {
      const bytes = readFileSync(folder + path.file);
      if (required.has(path.file) && JSON.parse(gunzipSync(bytes)).replay) required.delete(path.file);
      const hash = digest(bytes);
      if (hash !== path.sha256) {
        path.sourceSha256 = path.sha256;
        path.sha256 = hash;
      }
      before += readFileSync("public/iskra-1256/" + path.file).length;
      after += bytes.length;
    }
    writeFileSync(file, JSON.stringify(data));
  }
  if (required.size) throw Error("Missing browser replay controls " + [...required]);
  console.log("Iskra recordings verified", paths.length, "bytes", before, "->", after);
}

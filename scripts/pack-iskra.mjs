import { createHash } from "node:crypto";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { gzipSync, gunzipSync } from "node:zlib";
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

function pack({ file, sha256 }) {
  const original = readFileSync(folder + file);
  if (digest(original) !== sha256) throw Error("Source digest mismatch " + file);
  const json = gunzipSync(original);
  // Long recordings already use a dictionary of identical rows. Avoid
  // materializing millions of repeated steps just to encode them again.
  if (json.includes('"rowPool":')) return;
  const { steps, ...metadata } = JSON.parse(json);
  const packed = gzipSync(JSON.stringify({ ...metadata, stepColumns: columns(steps) }));
  if (packed.length >= original.length) return;
  const restored = expandColumns(JSON.parse(gunzipSync(packed)));
  if (JSON.stringify(restored) !== JSON.stringify({ ...metadata, steps }))
    throw Error("Recording did not round-trip " + file);
  writeFileSync(folder + file, packed);
}

if (!isMainThread) {
  for (const path of workerData) pack(path);
} else {
  rmSync(root, { force: true, recursive: true });
  cpSync("public", root, { recursive: true });
  const images = ["p7", "trainer"].map(image => {
    const file = folder + image + ".json";
    return { file, data: JSON.parse(readFileSync(file)) };
  });
  const paths = images.flatMap(({ data }) => data.paths);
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
  for (const { file, data } of images) {
    for (const path of data.paths) {
      const bytes = readFileSync(folder + path.file);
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
  console.log("Iskra recordings verified", paths.length, "bytes", before, "->", after);
}

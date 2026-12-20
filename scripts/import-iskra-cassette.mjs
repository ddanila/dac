// Run from DAC after make cassette-recovery-test in the research checkout.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2] || "../iskra-1256";
const revision = "a0a36600b0d4256b1456b326572b808185f83bda";
const archive = "captures/cassettes/recovered/";
const catalog = JSON.parse(execFileSync("git", [
  "-C", root, "show", revision + ":" + archive + "catalog.json",
]));
const dest = "public/iskra-1256/recovered";
const records = new Map();
mkdirSync(dest, {recursive: true});

function add(entry, path, kind) {
  const bytes = readFileSync(join(root, path));
  if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256 ||
      bytes.length !== (entry.zones[1] - entry.zones[0]) * 256)
    throw Error("Source differs from catalogue: " + path);
  const zone = entry.zones[0];
  const id = String(zone).padStart(3, "0");
  if (!records.has(entry.sha256)) {
    const record = {id, kind, sha256: entry.sha256, copies: []};
    records.set(entry.sha256, record);
    if (kind === "fragment" || kind === "numbers") {
      // Only a transcription leaves the research build for incomplete evidence.
      record.fields = [];
      for (let offset = 0; offset < bytes.length; offset += 256) {
        const part = bytes.subarray(offset, offset+256);
        if (part[1] === 0x17) continue;
        const text = part.subarray(part[0] === 1 ? 2 : 1, part.indexOf(0x17)-1);
        record.fields.push(...new TextDecoder("koi8-r").decode(text).split("\x1f"));
      }
    } else {
      record.file = entry.path.split("/").at(-1);
      record.command = entry.replay.command;
      writeFileSync(join(dest, record.file), bytes);
    }
  }
  records.get(entry.sha256).copies.push({zone, status:entry.classification});
}

for (const entry of catalog.files) {
  if (entry.classification === "reconstructed") continue;
  const numeric = entry.classification === "experimental";
  add(entry, (numeric ? "build/cassette-recovery/" : archive) + entry.path,
      numeric ? "numbers" : entry.replay.program_resaved ? "program" : "text");
}
for (const entry of catalog.files.filter(e => e.classification === "reconstructed")) {
  if (!records.has(entry.sha256)) throw Error("Review new reconstruction");
  add(entry, archive + entry.path, "text");
}
add(catalog.fragment, "build/cassette-recovery/fragment.bin", "fragment");
writeFileSync("src/iskra-cassette.json", JSON.stringify({revision, records:[...records.values()]}, null, 2)+"\n");

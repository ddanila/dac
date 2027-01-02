import './scripts/iskra-python.mjs';
import {execFileSync} from 'node:child_process';
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { defineConfig } from "vite";
// Both metadata queries are noninteractive. Avoid creating a blocked stdin pipe.
const gitOptions = { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
const revision = execFileSync("git", ["rev-parse", "HEAD"], gitOptions).trim();
const pages = {ural: "ural-1.html", museum: "index.html", iskra: "iskra-1256.html", iskraSchool: "iskra-school.html", iskraWorkshop: "iskra-workshop.html", iskraGames: "iskra-games.html", kolobok: "kolobok.html", analyzer: "analyzer.html", monitor: "monitor.html", faultAtlas: "fault-atlas.html", ps2Model80: "ps2-model-80.html"};

// Keep the historical measured machine manifest byte-for-byte intact.
const machineBytes = readFileSync(new URL("./public/iskra-1256/machine.json", import.meta.url));
const machineDigest = createHash("sha256").update(machineBytes).digest("hex");
const machine = JSON.parse(machineBytes);
const accuracyBytes = readFileSync(new URL("./public/iskra-1256/accuracy.json", import.meta.url));
const accuracy = JSON.parse(accuracyBytes);
const mismatches = ["research", "core", "hardware", "sha256"].filter(key => accuracy[key] !== machine[key]);
if (accuracy.manifest !== machineDigest) mismatches.push("manifest");
if (mismatches.length)
  throw Error("Iskra accuracy.json does not match machine.json (" + mismatches.join(", ") + "). Publish the measured pair together.");

// The lab and the explorer share the symbol inventory from each source export.
const profiles = JSON.parse(readFileSync(new URL("./src/iskra-flow.json", import.meta.url)));
const stock = {};
const firmware = Object.fromEntries(["p7", "trainer"].map(image => {
  const read = name => JSON.parse(readFileSync(new URL("./public/iskra-1256/" + name + ".json", import.meta.url)));
  const {research, names, sha256, reader, records, paths} = read(image);
  const audit = read("roles-" + image);
  const digest = createHash("sha256").update(Buffer.from(audit.rom, "hex"))
    .update(Buffer.from(Array.from(audit.mask, Number))).digest("hex");
  if (audit.image !== image || audit.revision !== research || digest !== sha256)
    throw Error("Iskra source and byte map disagree for " + image);
  if (image === "trainer") {
    const runs = new Map(audit.discoveries.filter(r => r.p12).map(r => [r.id, r]));
    for (const [id, entry] of Object.entries(audit.p12Blocks)) {
      const block = Buffer.from(entry.hex, "hex");
      if (!runs.has(id) || runs.get(id).p12.loadFrom || entry.hex !== block.toString("hex") ||
          block.length !== 4089 || block.subarray(0, -1).reduce((a,b) => (a+b)&255, 0) !== block.at(-1) ||
          createHash("sha256").update(block).digest("hex") !== entry.sha256)
        throw Error("Invalid Iskra trainer block for " + id);
    }
    for (const [name, run] of runs) {
      if (run.p12.loadFrom && !audit.p12Blocks[run.p12.loadFrom])
        throw Error("Missing Iskra trainer medium for " + name);
      const medium = audit.p12Blocks[run.p12.loadFrom];
      if (medium?.pending) {
        const path = paths.find(p => p.name === name);
        const resume = audit.p12Resumes?.[name];
        if (!resume?.startsWith("<TAPE>") || resume !== path?.example?.keys ||
            path.example.pendingSource !== medium.source ||
            JSON.stringify(path.example.p12) !== JSON.stringify(run.p12))
          throw Error("Iskra suspended program disagrees with " + name);
      }
      if (run.p12.flipBit) {
        const {offset, bit} = run.p12.flipBit;
        if (!run.p12.loadFrom || run.p12.badChecksum || !Number.isInteger(bit) ||
            bit < 0 || bit > 7 || !Number.isInteger(offset) || offset < 0 ||
            offset >= audit.p12Blocks[run.p12.loadFrom].hex.length / 2 - 1)
          throw Error("Invalid Iskra payload change for " + name);
      }
      if (name.startsWith("p12-end-") && !audit.p12Ends[name])
        throw Error("Missing Iskra trainer end-of-write control for " + name);
    }
    for (const [name, fault] of Object.entries(audit.p12Ends)) {
      const control = audit.p12Blocks[fault.source];
      const recording = paths.find(p => p.name === name);
      if (!control || JSON.stringify(runs.get(name)?.p12) !== JSON.stringify(fault.p12) ||
          !Number.isInteger(fault.accepted) || !Number.isInteger(fault.position) ||
          fault.accepted <= 0 || fault.accepted > control.hex.length / 2 ||
          fault.position < 0 || fault.position > fault.accepted ||
          recording?.example?.cursorOutput?.filter(s => s.includes("!0143 ERROR")).length !== fault.messages)
        throw Error("Invalid Iskra trainer end-of-write control for " + name);
    }
    for (const {name, example} of paths) {
      if (example?.p12 && (JSON.stringify(runs.get(name)?.p12) !== JSON.stringify(example.p12) ||
          (example.source && !example.p12.loadFrom && example.source !== audit.p12Blocks[name]?.source)))
        throw Error("Iskra trainer input differs from its recording for " + name);
      if (example?.screenWidth !== undefined &&
          (![32, 64].includes(example.screenWidth) || !Array.isArray(example.output) ||
           example.output.length !== example.screenWidth / 4 ||
           example.output.some(line => typeof line !== "string" || line.length > example.screenWidth)))
        throw Error("Invalid final Iskra screen dimensions for " + name);
      for (const op of example?.cursorOutput ?? []) {
        if (typeof op !== "string" && op.clear !== true &&
            [op.row, op.column].some(n => !Number.isInteger(n) || n < 0 || n > 255))
          throw Error("Invalid Iskra cursor movement for " + name);
      }
    }
  }
  const {starts, retained, bounded: widths} = profiles[image];
  for (const [pc, argument] of Object.entries(reader.conditions || {})) {
    const branch = reader.lines[pc];
    const rows = reader.flags[pc];
    const {writer, bit, dest, points, title, scope, reason} = argument;
    if (!branch?.hits || branch.taken === undefined || rows?.length !== 1 ||
        rows[0][0] !== writer || rows[0][1] !== bit || rows[0][2] !== branch.hits ||
        ![0, 1].includes(bit) || !reader.lines[writer]?.tests ||
        dest !== (bit !== Number(branch.op === "!W1") ? branch.taken : branch.fall) ||
        branch.observed?.length !== 1 || branch.observed[0] !== dest ||
        audit.edges[pc]?.length !== 1 || audit.edges[pc][0] !== dest ||
        !points?.length || points.some(at => !starts[at]) || !title || !scope || !reason)
      throw Error("Iskra caller condition disagrees with " + image + " at " + (+pc).toString(16));
  }
  // Bounded recordings have a checked ROM read and end, but no audit
  // session. Never promote them to completed visits in the live debugger.
  const bounded = paths.filter(p => p.prefix);
  if (bounded.length !== (audit.prefixes?.length || 0) ||
      bounded.some(({name, session, prefix}, index) => {
        const stamp = audit.prefixes[index];
        return name !== stamp.name || session !== name ||
          audit.runs.includes(name) || prefix.step > prefix.end ||
          (prefix.step === prefix.end && prefix.guard !== prefix.target) ||
          (prefix.period !== undefined && (!Number.isInteger(prefix.period) || prefix.period < 1 ||
            !Number.isInteger(prefix.repeatStep) || prefix.repeatStep < 1 ||
            prefix.end !== prefix.repeatStep + 2 * prefix.period)) ||
          (prefix.guard !== undefined &&
            parseInt(audit.rom.slice(2*prefix.guard, 2*prefix.guard+2),16) !== prefix.opcode) ||
          (prefix.table !== undefined &&
            (prefix.target !== prefix.reader+1 || prefix.table !==
              parseInt(audit.rom.slice(2*prefix.slot, 2*prefix.slot+2),16))) ||
          Object.entries(prefix).some(([key, value]) => stamp[key] !== value);
      }) || bounded.reduce((n, p) => n + p.prefix.end, 0) !== (reader.prefixSteps || 0))
    throw Error("Iskra bounded recordings disagree for " + image);
  const extra = new Set();
  const uses = {};
  for (const [pc, evidence] of Object.entries(reader.prefixes || {})) {
    for (const [path, step, role] of evidence) {
      if (!paths[path]?.prefix || !Number.isInteger(step) || step < 1 || step > paths[path].prefix.end ||
          !["instruction", "reader", "table", "operand", "outcome"].includes(role) ||
          (role === "operand" && (starts[reader.origins[pc]] !== 2 || (audit.roles[pc] & 2))) ||
          (role === "outcome" && !reader.prefixOutcomes?.[pc]?.some(([i, n]) => i === path && n === step)))
        throw Error("Invalid bounded recording at " + pc);
      (uses[pc] ??= []).push([paths[path].name, step, role]);
      if (role === "instruction") {
        if (audit.hits[pc] || !starts[pc] || starts[pc] !== widths[pc])
          throw Error("Unexpected bounded instruction at " + pc);
        extra.add(pc);
      }
    }
  }
  for (const [pc, evidence] of Object.entries(reader.prefixOutcomes || {})) {
    const branch = reader.lines[pc];
    for (const [path, step, writer, bit] of evidence) {
      if (branch?.taken === undefined || ![0, 1].includes(bit) ||
          !paths[path]?.prefix || !Number.isInteger(step) || step < 1 || step > paths[path].prefix.end ||
          !reader.prefixes[pc]?.some(([p, n, role]) => p === path && role === "outcome" && n <= step) ||
          (writer !== 16384 && !reader.lines[writer]?.tests) ||
          audit.edges[pc]?.includes(bit !== Number(branch.op === "!W1") ? branch.taken : branch.fall))
        throw Error("Unexpected bounded branch outcome at " + pc);
    }
  }
  if (extra.size !== Object.keys(widths).length ||
      JSON.stringify(uses) !== JSON.stringify(audit.prefixUses || {}))
    throw Error("Iskra byte map and bounded evidence disagree for " + image);
  if (Object.keys(starts).length !== Object.keys(reader.lines).length ||
      Object.keys(starts).some(pc => {
        const sharedCall = reader.lines[pc]?.op === "call" &&
          reader.prefixCalls?.[pc]?.every(target => reader.lines[pc].banks.includes(target)) &&
          audit.hits[+pc + 1] && uses[+pc + 1]?.some(([, , role]) => role === "operand");
        const dual = (audit.roles[pc] === "3" || (audit.roles[pc] === "2" && extra.has(pc))) &&
          (starts[pc] === 1 || (starts[pc] === 2 && (audit.roles[+pc + 1] === "2" || sharedCall) &&
            reader.origins[+pc + 1] === +pc)) &&
          starts[pc - 1] === 2 && reader.origins[pc] === pc - 1;
        // The trainer can fetch a dictionary byte from a retired
        // instruction, even from the text-reading TABLE itself.
        const sharedOpcode = audit.readers[pc]?.length > 0 &&
          ((audit.roles[pc] === "5" && audit.hits[pc] > 0 && reader.lines[pc]?.hits === audit.hits[pc]) ||
           (audit.roles[pc] === "4" && extra.has(pc)));
        return !reader.lines[pc] || ((audit.roles[pc] & 6) && !dual && !sharedOpcode);
      }) ||
      Object.keys(audit.hits).some(pc => !starts[pc] || reader.lines[pc].hits !== audit.hits[pc]))
    throw Error("Iskra reader and listing boundaries disagree for " + image);
  // Keep the reviewed boundaries, but use all audited retirements and calls
  // when distinguishing observed instructions from static interpretations.
  stock[image] = {starts, retained, bounded: widths, roles: Array.from(audit.roles, Number),
    edges: {...audit.edges, ...reader.prefixCalls}};
  const contracts = Object.fromEntries(Object.entries(records)
    .filter(([,record]) => record.contract).map(([pc,record]) => [pc,record.contract]));
  return [image, {research, names, contracts}];
}));

// The classroom examples sit beside the historical measurement baseline.
const literature = JSON.parse(readFileSync(new URL("./src/iskra-literature.json", import.meta.url)));
const auditHash = createHash("sha256").update(readFileSync(new URL("./public/iskra-1256/audit.wasm", import.meta.url))).digest("hex");
const researchData = readFileSync(new URL("./public/iskra-1256/research.json", import.meta.url));
if (JSON.parse(researchData).wasm !== auditHash)
  throw Error("Research workbench requires a matching audit module");
if (literature.wasm !== auditHash || Object.values(firmware).some(bank => bank.research !== literature.research))
  throw Error("Iskra literature and circuit evidence come from different revisions");
const historyIds = new Set();
for (const item of literature.programs) {
  if (historyIds.has(item.id) || !item.contacts.length || !item.lines.length || !item.source || !item.url)
    throw Error("Invalid historical program " + item.id);
  historyIds.add(item.id);
}

function preservationInfo() {
  // Include local changes too: two builds of the same commit can differ.
  const inputs = execFileSync("git", ["ls-files", "-z", "--cached", "--others",
    "--exclude-standard", "--", "src", "public", ...Object.values(pages),
    "package.json", "package-lock.json", "vite.config.js"], gitOptions);
  const hash = createHash("sha256");
  for (const name of inputs.split("\0").filter(Boolean).sort()) {
    hash.update(name).update("\0").update(createHash("sha256").update(readFileSync(name)).digest());
  }
  return {revision, pages: Object.values(pages), inputs: hash.digest("hex")};
}

// Pages uses a generated copy with compact recordings and matching digests.
// The development server and preservation builds use the original exports.
for (const name of readdirSync("public", { recursive: true })) {
  if (name.toLowerCase().endsWith(".iskra-video"))
    throw Error("Keep local Iskra video files outside the public directory");
}
const publicDir = process.env.DAC_PAGES === "1" ? "build/pages-public" : "public";
export default defineConfig({
  publicDir,
  base: process.env.DAC_BASE || "/",
  plugins: [{
    name: "preservation-info",
    apply: "build",
    buildStart() {
      this.emitFile({type: "asset", fileName: "build-info.json",
        source: JSON.stringify(preservationInfo())});
    },
  }],
  define: {
    "import.meta.env.VITE_ISKRA_RESEARCH": JSON.stringify(createHash("sha256")
      .update(researchData).digest("hex")),
    "import.meta.env.VITE_ISKRA_STOCK": JSON.stringify(stock),
    "import.meta.env.VITE_ISKRA_FIRMWARE": JSON.stringify(firmware),
    "import.meta.env.VITE_ISKRA_ROLES": JSON.stringify(
      Object.fromEntries(["p7", "trainer"].map(image => [image, createHash("sha256")
        .update(readFileSync(new URL("./public/iskra-1256/roles-" + image + ".json", import.meta.url)))
        .digest("hex")]))
    ),
    "import.meta.env.VITE_ISKRA_SOURCES": JSON.stringify(
      Object.fromEntries(["p7", "trainer"].map(image => [image, createHash("sha256")
        .update(readFileSync(new URL("./" + publicDir + "/iskra-1256/" + image + ".json", import.meta.url)))
        .digest("hex")]))
    ),
    "import.meta.env.VITE_ISKRA_TRAINER": JSON.stringify(
      createHash("sha256")
        .update(readFileSync(new URL("./public/iskra-1256/trainer-coverage.json", import.meta.url)))
        .digest("hex"),
    ),
    "import.meta.env.VITE_ISKRA_W2": JSON.stringify(
      createHash("sha256")
        .update(readFileSync(new URL("./public/iskra-1256/w2.json", import.meta.url)))
        .digest("hex"),
    ),
    "import.meta.env.VITE_ISKRA_AUDIT": JSON.stringify(
      createHash("sha256")
        .update(readFileSync(new URL("./public/iskra-1256/p7-audit.json", import.meta.url)))
        .digest("hex"),
    ),
    "import.meta.env.VITE_ISKRA_ACCURACY": JSON.stringify(createHash("sha256").update(accuracyBytes).digest("hex")),
    "import.meta.env.VITE_ISKRA_MANIFEST": JSON.stringify(machineDigest),
    "import.meta.env.VITE_APP_REVISION":JSON.stringify(revision),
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
      input: pages,
      output: {
        codeSplitting: {
          groups: [{ name: "three", test: /node_modules\/three/ }],
        },
      },
    },
  },
});

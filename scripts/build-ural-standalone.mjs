import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";

const version = process.env.URAL_VERSION || "dev";
if (!/^(dev|\d+\.\d+\.\d+)$/.test(version)) throw Error("Invalid Ural-1 version");
const revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const read = (path) => readFileSync(path, "utf8");
const root = "public/ural-1/";
const manifest = JSON.parse(read(root + "manifest.json"));
const assets = {};
function embed(path, digest) {
  const bytes = readFileSync(root + path);
  if (digest && createHash("sha256").update(bytes).digest("hex") !== digest)
    throw Error("Manifest mismatch for " + path);
  assets[path] = "data:application/octet-stream;base64," + bytes.toString("base64");
}
for (const [path, digest] of Object.entries(manifest.sha256)) embed(path, digest);
const decks = read("ural-1.html").match(/<select id="deck"[^>]*>(.*?)<\/select>/s)[1];
for (const file of ["ural1.wasm", ...Array.from(decks.matchAll(/value="([^"]+)"/g), m => m[1] + ".upt")])
  if (!manifest.sha256[file]) throw Error("Missing manifest entry for " + file);
embed("software/index.json");
for (const job of JSON.parse(read(root + "software/index.json"))) {
  if (job.live) {
    const path = "software/" + job.id + ".json";
    JSON.parse(read(root + path));
    embed(path);
  }
}

// Substitute only the asset provider. The worker and the UI stay shared.
const { output } = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    modulePreload: false,
    rolldownOptions: { input: "ural-1.html" },
  },
  plugins: [{
    name: "ural-standalone",
    enforce: "pre",
    load(id) {
      if (id !== resolve("src/ural/assets.js")) return;
      return `
        export { default as MachineWorker } from "./worker.js?worker&inline";
        const files = ${JSON.stringify(assets)};
        export function asset(path) {
          if (!Object.hasOwn(files, path)) throw Error("Missing embedded asset " + path);
          return files[path];
        }`;
    },
  }],
});

const js = output.find(f => f.type === "chunk" && f.isEntry);
const css = output.find(f => f.fileName.endsWith(".css"));
const page = output.find(f => f.fileName === "ural-1.html");
if (output.length !== 3 || !page || !css || !js || js.imports.length || js.dynamicImports.length)
  throw Error("Expected one self-contained script, stylesheet and page");
if (/@import|url\(\s*["']?(?!["']|data:|#)/i.test(css.source))
  throw Error("External stylesheet dependency");

const notice = read("NOTICE.md").match(/^### Ural-1\n([\s\S]*?)^## /m)[1].trim();
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const template = page.source
  .replace(/<a href="\.\/">.*?<\/a\s*>/, `<a href="https://ddanila.github.io/dac/">DAC ↗</a>
      <b>Offline · ${version}</b><a href="#credits">Credits</a>`)
  .replace("</main>", () => `<details id="credits"><summary>Offline edition · Sources and licenses</summary>
    <p>DAC ${revision}<br>Ural-1 core ${manifest.core}</p>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${escape(notice + "\n\n" + read("LICENSE"))}</pre>
    </details></main>`)
  .replace("<header>", '<header style="height:auto;min-height:60px;padding-block:10px">')
  .replace("<main>", '<main><small>Offline edition · Museum, source and film links require internet access.</small>')
  .replace(/<script [^>]+><\/script>/, tag => tag.includes(js.fileName) ? "<!--script-->" : tag)
  .replace(/<link [^>]*stylesheet[^>]*>/, tag => tag.includes(css.fileName) ? "<!--style-->" : tag);
if (!template.includes("<!--script-->") || !template.includes("<!--style-->") ||
    !template.includes('href="#credits"') || !template.includes('id="credits"') ||
    /<(script|link|iframe|img|source|audio|video)\b/i.test(template) ||
    /<\/style/i.test(css.source))
  throw Error("Unexpected external resource or changed HTML template");

const html = template
  .replace("<!--script-->", () =>
    `<script type="module">${js.code.replace(/<\/script/gi, "<\\/script")}</script>`)
  .replace("<!--style-->", () => `<style>${css.source}</style>`);
mkdirSync("build/standalone", { recursive: true });
writeFileSync("build/standalone/ural-1.html", html);
console.log("Ural-1", version, Buffer.byteLength(html), "bytes");

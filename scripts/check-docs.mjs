// Check relative links and heading anchors in the Markdown documentation.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"],
  { encoding: "utf8" }).split("\0").filter(name => name && existsSync(name));
const prose = text => text.replace(/^\s*(```+|~~~+)[^]*?^\s*\1\s*$/gm, "");
// GitHub's heading slugs, with a suffix for repeats.
function anchors(text) {
  const seen = {}, all = new Set([...text.matchAll(/\b(?:id|name)="([^"]+)"/g)].map(m => m[1]));
  for (const [, title] of prose(text).matchAll(/^#{1,6}\s+(.*?)\s*#*$/gm)) {
    const slug = title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\-_ ]/gu, "").replaceAll(" ", "-");
    all.add(seen[slug] ? `${slug}-${seen[slug]}` : slug);
    seen[slug] = (seen[slug] ?? 0) + 1;
  }
  return all;
}
const errors = [];
for (const file of files) {
  const text = prose(readFileSync(file, "utf8")).replace(/`[^`\n]*`/g, "");
  const links = [...text.matchAll(/\]\(<?([^)\s>]+)/g), ...text.matchAll(/^\[[^\]]+\]:\s+<?([^\s>]+)/gm)];
  for (const [, href] of links) {
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
    const [path, anchor] = href.split("#");
    const target = path ? normalize(join(dirname(file), decodeURIComponent(path))) : file;
    if (!existsSync(target)) errors.push(`${file}: missing ${href}`);
    else if (anchor && target.endsWith(".md") && !anchors(readFileSync(target, "utf8")).has(decodeURIComponent(anchor)))
      errors.push(`${file}: no heading for ${href}`);
  }
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("checked", files.length, "documents");

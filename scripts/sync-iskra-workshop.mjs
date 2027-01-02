// Copy the tested studies without introducing a build-time repository dependency.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = new URL("../src/iskra-workshop/", import.meta.url);
for (const [machine, files] of [
  ["1256", ["classroom.mjs", "languages.mjs"]],
  [
    "226",
    [
      "applications.mjs",
      "station.mjs",
      "studies.mjs",
      "transistor.mjs",
      "sources/transistor.bas",
    ],
  ],
]) {
  for (const path of files) {
    const source = new URL(
      "../../iskra-" +
        machine +
        "/" +
        (machine === "1256" ? "tools/magazine/" : "") +
        path,
      import.meta.url,
    );
    const dest = new URL(machine + "/" + path.split("/").at(-1), root);
    copyFileSync(source, dest);
    console.log(fileURLToPath(dest));
  }
}

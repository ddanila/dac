// No student text is evaluated as Python. Project data crosses a JSON boundary.
import { expand, wasm } from "./iskra-toolchain.js";

let ready;
async function initialize(base, module) {
  const bundle = await (await fetch(base + "fast/compiler.json")).json();
  const indexURL = base + "python/";
  const { loadPyodide } = await import(
    /* @vite-ignore */ indexURL + "pyodide.mjs"
  );
  const py = await loadPyodide({ indexURL });
  const c = new WebAssembly.Instance(module).exports;
  c._initialize();
  // The files keep their places in the Iskra repository.
  for (const [name, text] of Object.entries(bundle.files)) {
    const path = "/iskra/" + name;
    py.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
    py.FS.writeFile(path, text);
  }
  const backend = (text) => wasm(c, text);
  py.globals.set("asm_json", (text) => {
    const r = backend(text);
    if (r.error) return JSON.stringify(r);
    const symbols = Object.fromEntries(
      r.defs.map((s) => [s.name.toUpperCase(), s.value]),
    );
    return JSON.stringify({
      bytes: r.bytes,
      kind: r.kind,
      starts: r.starts,
      lines: r.lines,
      symbols,
    });
  });
  py.globals.set("libraries_json", JSON.stringify(bundle.libraries));
  const prepare = py.runPython(`
import json
import sys
sys.path.insert(0, "/iskra/tools")
from fast.common import keyboard_source
from fast.native import prepare
libraries=json.loads(libraries_json)
def adapt(data):
    spec,request=json.loads(data)
    try:
        if request:
            lines,origins,names=keyboard_source(request["text"],request["strict"])
            result={"lines":lines,"origins":origins,"names":names}
        else:
            result=prepare(spec,libraries)
        return json.dumps({"result":result})
    except (ValueError,RecursionError) as exc:
        return json.dumps({"error":str(exc)})
adapt
`);
  const build = py.runPython(`
import json
from fast.linker import project
def compile_project(data):
    spec, rows = json.loads(data)
    try:
        return json.dumps(project(spec,rows,lambda s: json.loads(asm_json(s))))
    except ValueError as exc:
        return json.dumps({"error":str(exc)})
compile_project
`);
  return { prepare, build, backend, ticks: bundle.ticks };
}

self.onmessage = async ({ data: { base, module, spec, request, id } }) => {
  try {
    ready ??= initialize(base, module);
    const { prepare, build, backend, ticks } = await ready;
    const adapted = JSON.parse(prepare(JSON.stringify([spec, request])));
    if (adapted.error) throw Error(adapted.error);
    if (request) return postMessage({ id, result: adapted.result });
    spec = adapted.result;
    const roots = Object.keys(spec.files).filter((f) => f.endsWith(".asm"));
    if (spec.entry.endsWith(".asm"))
      roots.unshift(...roots.splice(roots.indexOf(spec.entry), 1));
    const read = (f) =>
      Object.hasOwn(spec.files, f) ? spec.files[f] : undefined;
    const rows = roots.flatMap((f) => expand(f, read, backend).rows);
    const result = JSON.parse(build(JSON.stringify([spec, rows])));
    if (result.error) throw Error(result.error);
    postMessage({ id, result: { ...result, ticks } });
  } catch (e) {
    const loc = e.issue;
    postMessage({
      id,
      // Errors of the file system have no message.
      error: loc
        ? loc.file + ":" + loc.line + ": " + loc.message
        : e.message || String(e),
    });
  }
};

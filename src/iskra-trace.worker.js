import { generateTrace } from "./iskra-trace.js";

self.onmessage = async ({ data: { wasm, path } }) => {
  try {
    const words = generateTrace(await WebAssembly.compile(wasm), path);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", words));
    const hash = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
    if (hash !== path.replay.sha256) throw Error("Generated instructions differ from the recording");
    self.postMessage({ words }, [words.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};

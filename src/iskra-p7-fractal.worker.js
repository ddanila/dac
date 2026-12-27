import keys from "./iskra-mandelbrot-keys.json";

// Separate Wasm instance so a firmware run cannot alter the live lab CPU.
self.onmessage = ({ data: module }) => {
  const c = new WebAssembly.Instance(module).exports;
  c._initialize();
  const data = new Uint8Array(c.memory.buffer, c.lab_source(), 4096);
  const pixels = new Uint8Array(512);
  let ticks = 0;
  for (let i = 0; i < 512; i++) {
    const contacts = [
      ...keys.prefix,
      ...keys.x[i % 32],
      ...keys.y[i >> 5],
      ...keys.suffix,
    ];
    data.set(contacts);
    const elapsed = c.lab_p7_sample(contacts.length);
    const text = new TextDecoder().decode(data.subarray(0, data.indexOf(0)));
    const match = text.match(/^!\s+(\d+)\.000000\s+\d+ CTO/);
    if (!elapsed || !match || +match[1] > 32)
      throw Error("П7 stopped at pixel " + i);
    ticks += elapsed;
    pixels[i] = +match[1];
    if ((i & 15) === 15) postMessage({ count: i + 1, ticks, pixels });
  }
};

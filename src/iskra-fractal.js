// Display the two output pages from the running target. No host fractal math.
export const plotControls = `
<div id="lab-fractal" hidden>
  <canvas id="lab-plot" width="32" height="16" style="width:100%;image-rendering:pixelated" aria-label="Mandelbrot escape counts"></canvas>
  <div id="lab-render-status" role="status"></div>
  <div class="lab-bar">
    <button id="lab-left">←</button><button id="lab-right">→</button>
    <button id="lab-up">↑</button><button id="lab-down">↓</button>
    <button id="lab-zoom">Zoom in</button><button id="lab-home">Full view</button>
    <button id="lab-pixels">Save pixels</button>
    <button id="lab-compare">Run П7</button>
    <button id="lab-p7-save" hidden>Save П7 pixels</button>
    <output id="lab-live"></output>
  </div>
</div>`;

export function explorer(el, template, render, save, module) {
  let worker;
  function stop() {
    worker?.terminate();
    worker = null;
    el("compare").textContent = "Run П7";
  }
  let x = -8000,
    y = -3840,
    dx = 384,
    dy = 512,
    expected = template;
  const actions = {
    left: () => (x -= 4 * dx),
    right: () => (x += 4 * dx),
    up: () => (y -= 2 * dy),
    down: () => (y += 2 * dy),
    zoom: () => {
      x += 8 * dx;
      y += 4 * dy;
      dx /= 2;
      dy /= 2;
    },
    home: () => {
      x = -8000;
      y = -3840;
      dx = 384;
      dy = 512;
    },
  };
  for (const [id, change] of Object.entries(actions))
    el(id).onclick = () => {
      change();
      x = Math.max(-8192, Math.min(x, 4096 - 31 * dx));
      y = Math.max(-4096, Math.min(y, 4096 - 15 * dy));
      expected = template
        .replace("-1.953125", String(x / 4096))
        .replace("-0.9375", String(y / 4096))
        .replace("cr += 0.09375", "cr += " + dx / 4096)
        .replace("ci += 0.125", "ci += " + dy / 4096);
      render(expected);
    };
  return (source, d, ready) => {
    if (source === template && expected !== template) {
      actions.home();
      expected = template;
    }
    el("fractal").hidden = !d?.fast || source !== expected;
    if (
      el("fractal").hidden ||
      source !== template ||
      d.reason !== "Completed"
    ) {
      stop();
      el("live").textContent = "";
      el("p7-save").hidden = true;
    }
    if (el("fractal").hidden) return;
    const pixels = d.ram.slice(256, 768);
    const ctx = el("plot").getContext("2d");
    pixels.forEach((v, i) => {
      ctx.fillStyle = v
        ? "hsl(" + (211 - v * 6) + " 75% " + Math.min(85, 22 + v * 4) + "%)"
        : "#07111e";
      ctx.fillRect(i % 32, i >> 5, 1, 1);
    });
    const done = d.reason === "Completed";
    el("render-status").textContent = done
      ? (d.fast.ticks / 1e7).toFixed(3) +
        " simulated seconds" +
        (source === template
          ? " · Reference runs: assembly 24.336 s, П7 225.593 s"
          : "")
      : d.reason + " · " + d.count.toLocaleString() + " instructions";
    el("compare").hidden = !done || source !== template;
    el("compare").onclick = () => {
      if (worker) {
        stop();
        el("live").textContent = "Cancelled";
        return;
      }
      el("compare").textContent = "Cancel П7";
      el("p7-save").hidden = true;
      el("live").textContent = "Running П7…";
      worker = new Worker(
        new URL("./iskra-p7-fractal.worker.js", import.meta.url),
        { type: "module" },
      );
      worker.onerror = (e) => {
        stop();
        el("live").textContent = e.message;
      };
      worker.onmessage = ({ data: r }) => {
        el("live").textContent =
          r.count + "/512 · " + (r.ticks / 1e7).toFixed(3) + " s";
        if (r.count === 512) {
          stop();
          const diff = r.pixels.filter((v, i) => pixels[i] !== v).length;
          el("live").textContent += " · " + diff + " pixels differ";
          el("p7-save").hidden = false;
          el("p7-save").onclick = () => save("firmware.bin", r.pixels);
        }
      };
      worker.postMessage(module);
    };
    el("pixels").disabled = !done;
    el("pixels").onclick = () => save("escape-counts.bin", pixels);
    for (const id of Object.keys(actions))
      el(id).disabled = !ready || d.running || (id === "zoom" && dx <= 3);
  };
}

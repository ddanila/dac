import { draw } from "./iskra-display.js";

function player(prefix, title, guide) {
  const el = id => document.getElementById(prefix + "-" + id);
  const play = el("play"), pause = el("pause"), stop = el("stop");
  const base = `./iskra-1256/${prefix}/`;
  let first = 0, cpu, info, memory, last, deadline, raf, paused = false;

  async function get(name) {
    const response = await fetch(base + name);
    if (!response.ok) throw Error("Missing " + name);
    return response;
  }
  async function verified(name) {
    const bytes = await (await get(name)).arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== info.sha256[name])
      throw Error("Unexpected " + name);
    return new Uint8Array(bytes);
  }

  function paint() {
    const ptr = cpu.raster();
    draw(el("crt"), memory.subarray(ptr, ptr + 12288), 64);
    const frame = (cpu.count() - first - 1) % info.frames + 1;
    const elapsed = Math.floor((frame - 1) / info.fps);
    const scene = info.scenes?.findLast(item => item.second <= elapsed);
    const time = Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0");
    el("clock").textContent = cpu.count() ? `Frame ${frame} / ${info.frames} · ${cpu.steps().toLocaleString()} instructions` : "";
    if (scene) {
      el("scene").textContent = `${time} / 3:39 · ${scene.name}`;
      el("progress").value = frame;
    }
  }
  function fail(error) {
    cancelAnimationFrame(raf);
    el("status").textContent = "Playback failed · " + error.message;
    play.disabled = false;
    pause.disabled = stop.disabled = true;
    cpu = null;
  }
  function tick(now) {
    try {
      // Limit catch-up after a hidden tab. The guest owns every frame delay.
      deadline += Math.min(100, Math.max(0, now - last)) * 10000;
      last = now;
      while (cpu.ticks() < deadline) {
        const result = cpu.advance(deadline);
        if (result < 0) throw Error("ROM or tape error");
        if (result === 1) {
          if (cpu.count() === 1) {
            play.disabled = pause.disabled = stop.disabled = false;
            play.textContent = "Restart";
            el("status").textContent = `Playing · ${info.fps} fps`;
          }
          paint();
        }
      }
      raf = requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  }

  async function start() {
    cancelAnimationFrame(raf);
    play.disabled = pause.disabled = stop.disabled = true;
    pause.textContent = "Pause";
    paused = false;
    try {
      if (!cpu) {
        el("status").textContent = "Checking player and cassette…";
        info = await (await get("manifest.json")).json();
        const [wasm, rom, tape] = await Promise.all(["player.wasm", "player.rom", "movie.tap"].map(verified));
        const { instance } = await WebAssembly.instantiate(wasm);
        cpu = instance.exports;
        first = 0;
        cpu._initialize();
        memory = new Uint8Array(cpu.memory.buffer);
        memory.set(rom, cpu.rom());
        memory.set(tape, cpu.media());
        if (!cpu.init(64, tape.length)) throw Error("Invalid tape length");
        el("notes").href = `https://github.com/ddanila/iskra-1256/blob/${info.revision}/docs/${guide}.md`;
        el("status").textContent = "Reading cassette…";
      } else {
        hold(78);
        first = cpu.count();
        if (!cpu.tap(0)) throw Error("Keyboard busy");
        // Run through the next poll and complete the restarted first frame.
        if (cpu.advance(cpu.ticks() + 2000000) !== 1) throw Error("Restart failed");
        paint();
        el("status").textContent = `Playing · ${info.fps} fps`;
        play.textContent = "Restart";
        play.disabled = pause.disabled = stop.disabled = false;
      }
      last = performance.now();
      deadline = cpu.ticks();
      raf = requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  }

  // A key pressed during drawing takes effect at the following frame boundary.
  function hold(key) {
    cancelAnimationFrame(raf);
    if (!cpu.tap(key)) throw Error("Keyboard busy");
    const until = cpu.ticks() + 2000000;
    let result;
    do { result = cpu.advance(until); } while (result === 1);
    if (result < 0) throw Error("ROM or tape error");
    paint();
  }

  play.onclick = start;
  pause.onclick = () => {
    try {
      if (paused) {
        if (!cpu.tap(81)) throw Error("Keyboard busy");
        if (cpu.advance(cpu.ticks() + 2000000) !== 1) throw Error("Resume failed");
        paint();
        last = performance.now();
        deadline = cpu.ticks();
        raf = requestAnimationFrame(tick);
      } else hold(81);
      paused = !paused;
      pause.textContent = paused ? "Resume" : "Pause";
      el("status").textContent = paused ? "Paused" : `Playing · ${info.fps} fps`;
    } catch (error) { fail(error); }
  };
  stop.onclick = () => {
    try {
      hold(78);
      el("clock").textContent = "";
      if (info.scenes) {
        el("scene").textContent = "0:00 / 3:39";
        el("progress").value = 0;
      }
      el("status").textContent = "Stopped";
      pause.disabled = stop.disabled = true;
      pause.textContent = "Pause";
      play.textContent = "Play " + title;
    } catch (error) { fail(error); }
  };
}

player("night", "Night Tide", "native-video");
player("orbit", "Orbit", "orbit");

// Scheduling belongs to the worker. The CPU owns the clock and keyboard latch.
export function liveClock(cpu, frame, flushPaper) {
  let paused = false, hidden = false, speed = 1, rebase = true;
  let wake;
  function message(data) {
    if (data.key !== undefined) {
      if (!paused && !hidden) cpu.live_key(data.key);
      return;
    }
    if (data.paused !== undefined) paused = data.paused;
    if (data.hidden !== undefined) hidden = data.hidden;
    if (data.speed !== undefined) speed = data.speed;
    rebase = true;
    wake?.();
  }
  async function run(interrupted) {
    let base, start, deadline, lastDraw = -Infinity, lastStats = -Infinity;
    let writes = -1, width = 0, lastYield = performance.now();
    const previous = new Uint8Array(1024);
    while (!interrupted()) {
      if (rebase) {
        start = performance.now();
        deadline = base = cpu.live_ticks();
        rebase = false;
        lastStats = -Infinity;
      }
      if (paused || hidden) {
        postMessage({ clock: cpu.live_ticks(), paused: true, rate: 0 });
        await new Promise(resolve => { wake = resolve; });
        wake = undefined;
        continue;
      }
      // A missed frame must not turn a background tab into a backlog.
      const now = performance.now();
      if (speed && now - start - (deadline - base) / (10000 * speed) > 100) {
        rebase = true;
        continue;
      }
      // Drain a full printer buffer before moving the deadline again.
      deadline += 50000;
      let status;
      do {
        status = cpu.live_until(deadline);
        if (status === 1) flushPaper();
      } while (status === 1);
      if (status > 1 || status < 0) throw Error("Live CPU stopped at " + cpu.pc().toString(16));
      if (now - lastDraw >= 1000 / 60) {
        if (writes !== cpu.live_writes()) {
          const cells = new Uint8Array(cpu.memory.buffer, cpu.cells(), 1024);
          if (width !== cpu.width() || cells.some((v, i) => previous[i] !== v)) {
            previous.set(cells);
            width = cpu.width();
            frame(false);
          }
          writes = cpu.live_writes();
        }
        flushPaper();
        lastDraw = now;
      }
      if (now - lastStats >= 250) {
        const elapsed = now - start;
        postMessage({ clock: cpu.live_ticks(), paused: false,
          rate: elapsed >= 100 ? (cpu.live_ticks() - base) / 10000 / elapsed : 0 });
        lastStats = now;
      }
      const delay = speed ? start + (deadline - base) / (10000 * speed) - performance.now() : 0;
      // Yield regularly even at maximum speed. Browsers clamp repeated
      // timers, so process several slices per turn when behind.
      if (delay > 0 || performance.now() - now >= 4 || performance.now() - lastYield >= 5) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, delay)));
        lastYield = performance.now();
      }
    }
  }
  return { message, run };
}

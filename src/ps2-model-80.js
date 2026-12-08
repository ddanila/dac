import './ps2-model-80.css';

const canvas = document.querySelector('#screen');
const ctx = canvas.getContext('2d');
const status = document.querySelector('#status');
const play = document.querySelector('#play');
const step = document.querySelector('#step');
const restart = document.querySelector('#restart');
const f1 = document.querySelector('#f1');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
// 0x3500 refresh-bit transitions × approximately 15.085 μs.
const frameMs = 205;
let data, elapsed = 0, last = null, running = !motion.matches, ended = false;
let lastDraw = '';

function draw() {
  const frame = Math.floor(elapsed / frameMs) % 4;
  // VGA blink phase is approximate, not synchronized to a real adapter.
  const blink = Math.floor(elapsed / 229) % 2 === 0;
  const key = `${frame}:${blink}:${ended}`;
  if (key === lastDraw) return;
  lastDraw = key;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 720, 400);
  canvas.dataset.frame = String(frame);
  canvas.dataset.ended = String(ended);
  if (ended) return;
  ctx.fillStyle = '#aaa';
  data.frames[frame].forEach(([char, attr], index) => {
    if ((attr & 128) && !blink) return;
    const glyph = data.glyphs[char];
    const x = (index % 80) * 9, y = Math.floor(index / 80) * 16;
    for (let row = 0; row < 16; row++) {
      const bits = Number.parseInt(glyph.slice(row * 2, row * 2 + 2), 16);
      for (let col = 0; col < 8; col++) if (bits & (128 >> col)) ctx.fillRect(x + col, y + row, 1, 1);
      // VGA line-graphics extension joins CP437 box-drawing characters.
      if (char >= 0xc0 && char <= 0xdf && (bits & 1)) ctx.fillRect(x + 8, y + row, 1, 1);
    }
  });
}
function controls() {
  play.textContent = running ? 'Pause' : 'Play';
  play.disabled = step.disabled = f1.disabled = ended;
  status.textContent = ended
    ? 'F1 received. The BIOS clears the screen and retries boot. Replay to return to the prompt.'
    : running ? 'Waiting for a diskette. Press F1 to retry boot.' : 'Paused. Use Next frame to inspect the four arrow positions.';
}
function tick(now) {
  if (running && !document.hidden && last !== null) elapsed += now - last;
  last = now;
  draw();
  requestAnimationFrame(tick);
}
play.addEventListener('click', () => { running = !running; last = null; controls(); });
step.addEventListener('click', () => {
  running = false; elapsed = (Math.floor(elapsed / frameMs) + 1) * frameMs;
  draw(); controls();
});
restart.addEventListener('click', () => {
  elapsed = 0; ended = false; running = !motion.matches; last = null;
  draw(); controls();
});
function retry() { if (!data || ended) return; ended = true; running = false; draw(); controls(); }
f1.addEventListener('click', retry);
document.addEventListener('keydown', event => { if (event.key === 'F1' && data) { event.preventDefault(); retry(); } });
document.addEventListener('visibilitychange', () => { last = null; });
motion.addEventListener('change', () => { if (motion.matches && data) { running = false; controls(); } });

try {
  const response = await fetch(`${import.meta.env.BASE_URL}ps2-model-80/prompt.json`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  data = await response.json();
  restart.disabled = false;
  controls(); draw(); requestAnimationFrame(tick);
} catch (error) {
  status.textContent = 'The extracted artwork could not be loaded. Reload the page to try again.';
  console.error(error);
}

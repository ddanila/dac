import { V86 } from 'v86';
import wasmPath from 'v86/build/v86.wasm?url';
import { createOpl3Audio } from 'v86-opl3/opl3/browser.js';
import oplWorkletUrl from 'v86-opl3/opl3/worklet.js?url';
import oplWasmUrl from 'v86-opl3/opl3/opal.wasm?url';
import './kolobok.css';

const display = document.querySelector('#display');
const status = document.querySelector('#status');
const start = document.querySelector('#start');
const pause = document.querySelector('#pause');
const restart = document.querySelector('#restart');
const fullscreen = document.querySelector('#fullscreen');
const controls = [...document.querySelectorAll('[data-key]')];
// PC set-1 scancodes for DOS typing as well as gameplay. Tab remains the
// browser focus escape; Ctrl/Alt/Meta shortcuts stay with the browser.
const keys = {
  Escape:[0x01], Backspace:[0x0e], Enter:[0x1c], Space:[0x39],
  Minus:[0x0c], Equal:[0x0d], BracketLeft:[0x1a], BracketRight:[0x1b],
  Semicolon:[0x27], Quote:[0x28], Backquote:[0x29], Backslash:[0x2b],
  Comma:[0x33], Period:[0x34], Slash:[0x35], IntlBackslash:[0x56],
  ShiftLeft:[0x2a], ShiftRight:[0x36], CapsLock:[0x3a],
  ArrowLeft:[0xe0,0x4b], ArrowRight:[0xe0,0x4d],
  ArrowUp:[0xe0,0x48], ArrowDown:[0xe0,0x50],
  Home:[0xe0,0x47], End:[0xe0,0x4f], Insert:[0xe0,0x52], Delete:[0xe0,0x53],
};
for (const [letters, first] of [['QWERTYUIOP',0x10], ['ASDFGHJKL',0x1e], ['ZXCVBNM',0x2c]]) {
  [...letters].forEach((letter, index) => { keys[`Key${letter}`] = [first + index]; });
}
[...'1234567890'].forEach((digit, index) => { keys[`Digit${digit}`] = [0x02 + index]; });
let oplAudio, oplContext;
let emulator, ready = false, paused = false, bootTimer;
const held = new Map();
function key(code, down, source = code) {
  if (!emulator || !ready || paused || !keys[code]) return;
  if (down) {
    if (held.has(source)) return;
    if (![...held.values()].includes(code)) emulator.keyboard_send_scancodes(keys[code]);
    held.set(source, code);
  } else {
    const previous = held.get(source);
    held.delete(source);
    if (previous && ![...held.values()].includes(previous)) {
      const scan = [...keys[previous]];
      scan[scan.length - 1] |= 0x80;
      emulator.keyboard_send_scancodes(scan);
    }
  }
}
function release() {
  for (const [source, code] of held) key(code, false, source);
  controls.forEach(button => button.setAttribute('aria-pressed', 'false'));
}
function setControls(enabled) {
  pause.disabled = restart.disabled = fullscreen.disabled = !enabled;
  controls.forEach(button => { button.disabled = !enabled; });
}
async function fail(message) {
  clearTimeout(bootTimer);
  release();
  ready = false;
  setControls(false);
  start.disabled = false;
  start.textContent = 'Try again';
  status.textContent = message;
  const failed = emulator;
  emulator = undefined;
  await oplAudio?.destroy();
  oplAudio = undefined;
  if (oplContext && oplContext.state !== 'closed') await oplContext.close();
  oplContext = undefined;
  await failed?.destroy();
}
async function boot() {
  start.disabled = true;
  setControls(false);
  release();
  ready = false;
  paused = false;
  pause.textContent = 'Pause';
  clearTimeout(bootTimer);
  await oplAudio?.destroy();
  oplAudio = undefined;
  await emulator?.destroy();
  emulator = undefined;
  status.textContent = 'Loading the virtual PC…';
  try {
    oplContext = new AudioContext({latencyHint:'interactive'});
    await oplContext.resume();
    oplAudio = await createOpl3Audio({context:oplContext, workletUrl:oplWorkletUrl, wasmUrl:oplWasmUrl,
      volume:Number(document.querySelector('#music-volume').value) / 100});
    const asset = name => `${import.meta.env.BASE_URL}kolobok/${name}`;
    const response = await fetch(wasmPath, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error(`Emulator download failed: ${response.status}`);
    const wasm = await WebAssembly.compile(await response.arrayBuffer());
    emulator = new V86({
      wasm_fn: async imports => (await WebAssembly.instantiate(wasm, imports)).exports,
      bios: {url:asset('seabios.bin')},
      vga_bios: {url:asset('vgabios.bin')},
      fda: {url:asset('kolobok.img')},
      boot_order: 0x321,
      memory_size: 16 * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      screen_container: display,
      disable_keyboard: true,
      disable_mouse: true,
      autostart: true,
    });
    emulator.add_listener('download-error', () => void fail('Could not load the PC files. Check your connection and try again.'));
    emulator.add_listener('emulator-ready', () => {
      try { oplAudio.attach(emulator); }
      catch (error) { console.error(error); void fail('The music device could not start. Try again.'); return; }
      ready = true;
      setControls(true);
      status.textContent = 'Booting open DOS…';
      display.focus({preventScroll:true});
    });
    emulator.add_listener('screen-set-size', ([width, height]) => {
      if (width === 320 && height === 200) {
        clearTimeout(bootTimer);
        status.textContent = 'Game running · click the screen to play';
      }
    });
    bootTimer = setTimeout(() => {
      status.textContent = 'Boot is taking longer than expected. You can restart the PC.';
      restart.disabled = false;
    }, 45000);
  } catch (error) {
    console.error(error);
    await fail('The PC or sound system could not start. Check your connection and try again in a browser with WebAssembly and Web Audio support.');
  }
}
start.addEventListener('click', boot);
restart.addEventListener('click', () => {
  if (!ready) return boot();
  release();
  paused = false;
  pause.textContent = 'Pause';
  status.textContent = 'Booting open DOS…';
  oplAudio.reset();
  emulator.restart();
  emulator.run();
  display.focus({preventScroll:true});
});
pause.addEventListener('click', async () => {
  release();
  paused = !paused;
  if (paused) await emulator.stop(); else emulator.run();
  pause.textContent = paused ? 'Resume' : 'Pause';
  status.textContent = paused ? 'Paused' : 'Game running · click the screen to play';
  if (!paused) display.focus({preventScroll:true});
});
fullscreen.addEventListener('click', async () => {
  try { await display.requestFullscreen(); display.focus(); }
  catch { status.textContent = 'Fullscreen is unavailable in this browser.'; }
});
display.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || !keys[event.code]) return;
  event.preventDefault();
  key(event.code, true);
});
display.addEventListener('keyup', event => {
  if (!keys[event.code]) return;
  event.preventDefault();
  key(event.code, false);
});
display.addEventListener('blur', release);
display.addEventListener('pointerdown', () => display.focus({preventScroll:true}));
window.addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
for (const button of controls) {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    key(button.dataset.key, true, event.pointerId);
    button.setAttribute('aria-pressed','true');
  });
  const up = event => {
    key(button.dataset.key, false, event.pointerId);
    button.setAttribute('aria-pressed','false');
  };
  button.addEventListener('pointerup', up);
  button.addEventListener('lostpointercapture', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    key(button.dataset.key, true, button);
    setTimeout(() => key(button.dataset.key, false, button), 100);
  });
}
setControls(false);

document.querySelector('#music-volume').addEventListener('input', event => {
  if (oplAudio) oplAudio.output.gain.value = Number(event.target.value) / 100;
});

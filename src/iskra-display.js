// The shared БОСГИ renderer supplies one five-dot group per byte, MSB left.
// An 8-dot pitch gives 3 blank dots between 5-dot characters (manual §2.2).
export function draw(canvas, raster, cols) {
  const ctx = canvas.getContext("2d");
  const dx = canvas.width / (cols * 8);
  const dy = canvas.height / (raster.length / cols);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#c1ffca";
  for (let n = 0; n < raster.length; ++n) {
    const dots = raster[n];
    if (!dots) continue;
    const x = ((n % cols) * 8 + 1.5) * dx;
    const y = Math.floor(n / cols) * dy;
    for (let i = 0; i < 5; ++i) {
      if (dots & (16 >> i))
        ctx.fillRect(x + i * dx, y, dx * 0.96, dy * 0.9);
    }
  }
}

(() => {
  const canvas = document.querySelector('#asciiCanvas');
  const ctx = canvas.getContext('2d');
  const art = window.ASCII_ART_DATA;
  const ramp = '  .:-~=+*?!7%8@0';
  let running = false;
  let startTime = 0;
  let cells = [];
  let layout = null;

  function hash(x, y) {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function resize() {
    if (!art) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const displayWidth = Math.min(width * .9, 1500);
    const displayHeight = displayWidth * art.sourceHeight / art.sourceWidth;
    const cols = art.cols;
    const rows = art.rows;
    const fontSize = displayWidth / cols / .62;
    const left = (width - displayWidth) / 2;
    const top = Math.max(18, (height - displayHeight) / 2);
    layout = { width, height, cols, rows, fontSize, cellW: displayWidth / cols, cellH: displayHeight / rows, left, top };

    cells = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = (row * cols + col) * 3;
        const red = art.pixels[index];
        const green = art.pixels[index + 1];
        const blue = art.pixels[index + 2];
        const lum = art.lums[row * cols + col] / 255;
        const ink = .2 + .8 * Math.pow(lum, .85);
        const grey = (red + green + blue) / 3;
        const saturation = 1.35;
        const maxChannel = Math.max(red, green, blue, 1);
        const value = 120 + ink * 135;
        const color = `rgb(${Math.min(255, ((grey + (red - grey) * saturation) / maxChannel) * value) | 0},${Math.min(255, ((grey + (green - grey) * saturation) / maxChannel) * value) | 0},${Math.min(255, ((grey + (blue - grey) * saturation) / maxChannel) * value) | 0})`;
        cells.push({ col, row, red, green, blue, ink, color, ch: ramp[Math.round(ink * (ramp.length - 1))], delay: hash(col, row) * 2.2 });
      }
    }
  }

  function frame(now) {
    if (!running || !layout) return;
    const elapsed = (now - startTime) / 1000;
    const reveal = Math.min(1.2, elapsed / 3.8);
    ctx.clearRect(0, 0, layout.width, layout.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${layout.fontSize}px ui-monospace, SFMono-Regular, Consolas, monospace`;

    for (const cell of cells) {
      if (cell.delay > reveal * 2.2) continue;
      const wave = Math.sin(elapsed * 1.4 + cell.col * .07 + cell.row * .09) * .8;
      const alpha = Math.min(1, .35 + reveal * .75) * (cell.ch === ' ' ? .25 : 1);
      ctx.fillStyle = cell.color;
      ctx.globalAlpha = alpha;
      ctx.fillText(cell.ch, layout.left + cell.col * layout.cellW + layout.cellW / 2, layout.top + cell.row * layout.cellH + layout.cellH / 2 + wave);
    }

    requestAnimationFrame(frame);
  }

  function startAsciiArt() {
    if (running || !art) return;
    running = true;
    resize();
    canvas.classList.add('visible');
    startTime = performance.now();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => { if (running) resize(); });
  window.startAsciiArt = startAsciiArt;
})();

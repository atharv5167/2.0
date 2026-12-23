(() => {
  const canvas = document.querySelector('#asciiCanvas');
  const ctx = canvas.getContext('2d');
  const art = window.ASCII_ART_DATA;
  const ramp = '  .:-~=+*?!7%8@0';
  let running = false;
  let completed = false;
  let vanishing = false;
  let startTime = 0;
  let vanishStart = 0;
  let cells = [];
  let layout = null;

  function hash(x, y) {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function smoothstep(edge0, edge1, value) {
    const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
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
    if (vanishing) {
      const vanishSeconds = 2.4;
      const vanishProgress = Math.min(1, (now - vanishStart) / 1000 / vanishSeconds);
      const ease = vanishProgress * vanishProgress;
      ctx.clearRect(0, 0, layout.width, layout.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${layout.fontSize}px ui-monospace, SFMono-Regular, Consolas, monospace`;

      for (let index = 0; index < cells.length; index += 1) {
        const cell = cells[index];
        const targetX = layout.left + cell.col * layout.cellW + layout.cellW / 2;
        const targetY = layout.top + cell.row * layout.cellH + layout.cellH / 2;
        const angle = hash(cell.col, cell.row) * Math.PI * 2;
        const speed = 60 + hash(index, 7) * 260;
        const driftX = Math.cos(angle) * speed * ease;
        const driftY = Math.sin(angle) * speed * ease - 90 * ease;
        const fade = Math.max(0, 1 - smoothstep(cell.delay * .25, .65 + cell.delay * .15, vanishProgress));
        if (fade <= 0.01) continue;
        ctx.fillStyle = cell.color;
        ctx.globalAlpha = fade * (cell.ch === ' ' ? .2 : 1);
        ctx.fillText(cell.ch, targetX + driftX, targetY + driftY);
      }

      if (vanishProgress >= 1) {
        running = false;
        vanishing = false;
        ctx.clearRect(0, 0, layout.width, layout.height);
        canvas.classList.remove('visible');
        window.dispatchEvent(new CustomEvent('ascii-vanish-complete'));
        return;
      }

      requestAnimationFrame(frame);
      return;
    }

    const elapsed = (now - startTime) / 1000;
    const sphereSeconds = 4.8;
    const buildSeconds = 11.5;
    const sphereProgress = smoothstep(0, sphereSeconds, elapsed);
    const buildProgress = smoothstep(sphereSeconds, sphereSeconds + buildSeconds, elapsed);
    const globeProgress = Math.min(1, elapsed / (sphereSeconds + buildSeconds));
    const radius = Math.min(layout.width, layout.height) * (.08 + .13 * sphereProgress);
    const sphereX = layout.width * (.5 + Math.sin(globeProgress * Math.PI * 1.25) * .18);
    const sphereY = layout.height * 1.08 - sphereProgress * layout.height * .3 - buildProgress * layout.height * .32;
    ctx.clearRect(0, 0, layout.width, layout.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${layout.fontSize}px ui-monospace, SFMono-Regular, Consolas, monospace`;

    if (elapsed < sphereSeconds + buildSeconds) {
      const glow = ctx.createRadialGradient(sphereX, sphereY, radius * .1, sphereX, sphereY, radius * 1.35);
      glow.addColorStop(0, 'rgba(255, 116, 38, .16)');
      glow.addColorStop(.55, 'rgba(176, 38, 18, .08)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(sphereX, sphereY, radius * 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let index = 0; index < cells.length; index += 1) {
      const cell = cells[index];
      const theta = index * 2.399963 + hash(cell.col, cell.row, 9) * .8;
      const depth = .56 + .44 * (0.5 + 0.5 * Math.sin(theta * 1.7));
      const globeX = sphereX + Math.cos(theta) * radius * depth;
      const globeY = sphereY + Math.sin(theta) * radius * .68 * depth;
      const launchX = layout.width * (.35 + hash(index, 4) * .3);
      const launchY = layout.height + 60 + hash(index, 5) * 160;
      const risingX = launchX + (globeX - launchX) * sphereProgress;
      const risingY = launchY + (globeY - launchY) * sphereProgress;
      const targetX = layout.left + cell.col * layout.cellW + layout.cellW / 2;
      const targetY = layout.top + cell.row * layout.cellH + layout.cellH / 2;
      const order = ((cell.row / Math.max(1, layout.rows - 1)) * .72 + (cell.col / Math.max(1, layout.cols - 1)) * .28) * .84 + hash(cell.col, cell.row, 3) * .05;
      const claimed = elapsed >= sphereSeconds + buildSeconds ? 1 : smoothstep(order - .12, order + .06, buildProgress);
      const x = risingX + (targetX - risingX) * claimed;
      const y = risingY + (targetY - risingY) * claimed;
      const wave = Math.sin(elapsed * 1.4 + cell.col * .07 + cell.row * .09) * (claimed ? .8 : 1.4);
      const alpha = Math.min(1, .38 + Math.max(sphereProgress, claimed) * .72) * (cell.ch === ' ' ? .2 : 1);
      ctx.fillStyle = cell.color;
      ctx.globalAlpha = alpha;
      ctx.fillText(cell.ch, x, y + wave);
    }

    if (!completed && elapsed >= sphereSeconds + buildSeconds) {
      completed = true;
      window.dispatchEvent(new CustomEvent('ascii-art-complete'));
    }

    requestAnimationFrame(frame);
  }

  function startAsciiArt() {
    if (running || !art) return;
    running = true;
    completed = false;
    vanishing = false;
    resize();
    canvas.classList.add('visible');
    startTime = performance.now();
    requestAnimationFrame(frame);
  }

  function vanishAsciiArt() {
    if (!running || vanishing) return;
    vanishing = true;
    vanishStart = performance.now();
  }

  window.addEventListener('resize', () => { if (running) resize(); });
  window.startAsciiArt = startAsciiArt;
  window.vanishAsciiArt = vanishAsciiArt;
})();

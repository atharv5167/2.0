(() => {
  const canvas = document.querySelector('#wishCanvas');
  const ctx = canvas.getContext('2d');

  const TAU = Math.PI * 2;
  const N_CANDLES = 9;
  const SPARK_COLORS = [
    [255, 208, 110], // gold
    [255, 244, 225], // white
    [255, 170, 150], // rose
    [170, 205, 255], // blue
    [255, 150, 60],  // amber
    [245, 222, 160], // champ
  ];

  let running = false;
  let rafId = 0;
  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let unit = 0;
  let lastTime = 0;

  // Scene state: 'intro' | 'cake' | 'countdown' | 'wish_prompt' | 'wish_made' | 'celebrate'
  let scene = 'intro';
  let sceneTime = 0;
  let totalTime = 0;

  // Interactive wish holding state
  let isHolding = false;
  let holdDuration = 0;
  let readyToRelease = false;

  // Entities
  let stars = [];
  let windParticles = [];
  let smokePuffs = [];
  let sparks = [];
  let confetti = [];
  let fireworks = [];
  let fwTimer = 0;

  function clamp(v, a = 0, b = 1) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smooth(t) {
    const c = clamp(t);
    return c * c * (3 - 2 * c);
  }

  function easeOutCubic(t) {
    const c = clamp(t);
    return 1 - Math.pow(1 - c, 3);
  }

  function easeOutBack(t, s = 1.6) {
    const c = clamp(t) - 1;
    return 1 + c * c * ((s + 1) * c + s);
  }

  function buildStars() {
    stars = [];
    for (let i = 0; i < 110; i += 1) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.4 + Math.random() * 1.25,
        phase: Math.random() * TAU,
        speed: 0.7 + Math.random() * 1.6,
        alpha: 0.12 + Math.random() * 0.35,
      });
    }
  }

  function spawnConfetti(count = 120) {
    confetti = [];
    for (let i = 0; i < count; i += 1) {
      const col = SPARK_COLORS[i % SPARK_COLORS.length];
      confetti.push({
        x: Math.random() * width,
        y: -Math.random() * height,
        vx: (Math.random() - 0.5) * 45,
        vy: 55 + Math.random() * 95,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * TAU,
        vRot: (Math.random() - 0.5) * 6,
        flip: Math.random() * TAU,
        vFlip: 3 + Math.random() * 5,
        col,
      });
    }
  }

  function spawnFirework() {
    const fx = cx + (Math.random() - 0.5) * Math.min(width * 0.72, 620);
    const fy = height * (0.14 + Math.random() * 0.30);
    const col = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
    const count = 48 + Math.floor(Math.random() * 26);
    const ring = [];
    const maxSpeed = unit * (0.14 + Math.random() * 0.11);
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * TAU + (Math.random() - 0.5) * 0.08;
      const spd = maxSpeed * (0.75 + Math.random() * 0.35);
      ring.push({
        x: fx,
        y: fy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.7,
        size: 1.3 + Math.random() * 1.4,
      });
    }
    fireworks.push({ col, particles: ring, age: 0 });
  }

  function spawnBlowOutEffects(candlePositions) {
    for (let i = 0; i < candlePositions.length; i += 1) {
      const [x, y] = candlePositions[i];
      for (let s = 0; s < 10; s += 1) {
        const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.8;
        const spd = 40 + Math.random() * 110;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.6,
          col: SPARK_COLORS[s % 2],
        });
      }
      for (let k = 0; k < 6; k += 1) {
        smokePuffs.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y - Math.random() * 8,
          vx: (Math.random() - 0.5) * 18,
          vy: -(24 + Math.random() * 28),
          r: 4 + Math.random() * 5,
          life: 0,
          maxLife: 1.4 + Math.random() * 0.9,
        });
      }
    }
  }

  function getCandlePositions(cakeY, cakeScale) {
    const positions = [];
    const topY = cakeY - 122 * cakeScale;
    const spread = 88 * cakeScale;
    for (let i = 0; i < N_CANDLES; i += 1) {
      const frac = N_CANDLES === 1 ? 0 : (i / (N_CANDLES - 1)) * 2 - 1;
      const x = cx + frac * spread;
      const arcY = topY + Math.abs(frac) * 5 * cakeScale;
      positions.push([x, arcY]);
    }
    return positions;
  }

  function drawCylinder(x, y, w, h, rx, ry, bodyColors, topColor, ribbon) {
    // Bottom ellipse shadow/base
    ctx.fillStyle = bodyColors[2];
    ctx.beginPath();
    ctx.ellipse(x, y + h, rx, ry, 0, 0, TAU);
    ctx.fill();

    // Cylindrical body with horizontal shading
    const grad = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
    grad.addColorStop(0, bodyColors[2]);
    grad.addColorStop(0.28, bodyColors[0]);
    grad.addColorStop(0.65, bodyColors[1]);
    grad.addColorStop(1, bodyColors[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(x - rx, y, rx * 2, h);

    // Optional navy ribbon band with pearl studs
    if (ribbon) {
      const rh = h * 0.22;
      const ryPos = y + h - rh * 1.15;
      const rGrad = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
      rGrad.addColorStop(0, '#0d1533');
      rGrad.addColorStop(0.3, '#223878');
      rGrad.addColorStop(0.7, '#18285a');
      rGrad.addColorStop(1, '#0b122b');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.moveTo(x - rx, ryPos);
      ctx.ellipse(x, ryPos, rx, ry * 0.78, 0, Math.PI, 0, true);
      ctx.lineTo(x + rx, ryPos + rh);
      ctx.ellipse(x, ryPos + rh, rx, ry * 0.85, 0, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();

      // Pearl studs
      const studCount = 13;
      ctx.fillStyle = 'rgba(246, 237, 217, 0.85)';
      for (let i = 1; i < studCount; i += 1) {
        const ang = (i / studCount) * Math.PI;
        const sx = x - Math.cos(ang) * (rx * 0.94);
        const sy = ryPos + rh * 0.52 + Math.sin(ang) * (ry * 0.8);
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.4, w * 0.008), 0, TAU);
        ctx.fill();
      }
    }

    // Top surface ellipse
    const topGrad = ctx.createRadialGradient(x - rx * 0.25, y - ry * 0.2, 0, x, y, rx * 1.1);
    topGrad.addColorStop(0, topColor[0]);
    topGrad.addColorStop(1, topColor[1]);
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();

    // Scalloped frosting beads around top rim
    const beadCount = Math.max(14, Math.floor(rx / 9));
    for (let i = 0; i <= beadCount; i += 1) {
      const ang = (i / beadCount) * Math.PI;
      const bx = x - Math.cos(ang) * rx;
      const by = y + Math.sin(ang) * ry;
      ctx.fillStyle = i % 2 === 0 ? '#f6edd9' : '#ecdcba';
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.2, rx * 0.042), 0, TAU);
      ctx.fill();
    }
  }

  function drawCake(cakeY, cakeScale, litCount, windStrength, candlesLit) {
    const s = cakeScale;

    // Soft platter shadow
    const shGrad = ctx.createRadialGradient(cx, cakeY + 128 * s, 10, cx, cakeY + 128 * s, 210 * s);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cakeY + 128 * s, 210 * s, 42 * s, 0, 0, TAU);
    ctx.fill();

    // Golden platter
    const platGrad = ctx.createLinearGradient(cx - 195 * s, 0, cx + 195 * s, 0);
    platGrad.addColorStop(0, '#8c6b29');
    platGrad.addColorStop(0.28, '#f0d484');
    platGrad.addColorStop(0.65, '#cfa64e');
    platGrad.addColorStop(1, '#785a20');
    ctx.fillStyle = platGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cakeY + 114 * s, 195 * s, 36 * s, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#e7c773';
    ctx.beginPath();
    ctx.ellipse(cx, cakeY + 109 * s, 188 * s, 32 * s, 0, 0, TAU);
    ctx.fill();

    // Bottom tier
    drawCylinder(
      cx,
      cakeY + 8 * s,
      300 * s,
      96 * s,
      152 * s,
      28 * s,
      ['#f7efe0', '#e3d3b4', '#b8a27c'],
      ['#fffaf0', '#e6d8bc'],
      true
    );

    // Top tier
    drawCylinder(
      cx,
      cakeY - 76 * s,
      220 * s,
      82 * s,
      110 * s,
      21 * s,
      ['#faf3e6', '#e9dac0', '#bfb08f'],
      ['#fffcf5', '#ecdfc6'],
      true
    );

    // Warm candlelight glow on top of cake
    if (candlesLit && litCount > 0) {
      const glowA = Math.min(1, litCount / N_CANDLES) * (0.28 + 0.05 * Math.sin(totalTime * 7));
      const cg = ctx.createRadialGradient(cx, cakeY - 95 * s, 5, cx, cakeY - 95 * s, 180 * s);
      cg.addColorStop(0, `rgba(255, 195, 95, ${glowA})`);
      cg.addColorStop(0.5, `rgba(255, 140, 50, ${glowA * 0.35})`);
      cg.addColorStop(1, 'rgba(255, 100, 20, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cakeY - 95 * s, 180 * s, 0, TAU);
      ctx.fill();
    }

    // Candles
    const positions = getCandlePositions(cakeY, s);
    const candleH = 44 * s;
    const candleW = 7.5 * s;
    for (let i = 0; i < positions.length; i += 1) {
      const [x, baseY] = positions[i];
      const cGrad = ctx.createLinearGradient(x - candleW * 0.5, 0, x + candleW * 0.5, 0);
      cGrad.addColorStop(0, '#c8b693');
      cGrad.addColorStop(0.35, '#fff9ec');
      cGrad.addColorStop(1, '#b5a07a');
      ctx.fillStyle = cGrad;
      ctx.fillRect(x - candleW * 0.5, baseY, candleW, candleH);

      // Diagonal navy stripe accent
      ctx.fillStyle = '#243a7a';
      ctx.fillRect(x - candleW * 0.5, baseY + candleH * 0.28, candleW, 4 * s);
      ctx.fillRect(x - candleW * 0.5, baseY + candleH * 0.62, candleW, 4 * s);

      // Wick
      ctx.strokeStyle = '#2b1e16';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x, baseY - 5 * s);
      ctx.stroke();

      // Flame
      if (candlesLit && i < litCount) {
        const flicker = Math.sin(totalTime * 14 + i * 2.1) * 1.8 * s;
        const lean = windStrength * 14 * s + flicker * 0.5;
        const fy = baseY - 12 * s;
        const fScale = Math.max(0.35, 1 - windStrength * 0.35);

        const halo = ctx.createRadialGradient(x + lean * 0.5, fy, 1, x + lean * 0.5, fy, 26 * s);
        halo.addColorStop(0, 'rgba(255, 215, 110, 0.55)');
        halo.addColorStop(1, 'rgba(255, 130, 30, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x + lean * 0.5, fy, 26 * s, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#ff9d2e';
        ctx.beginPath();
        ctx.ellipse(x + lean * 0.4, fy, 4.5 * s * fScale, 9.5 * s * fScale, lean * 0.04, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.ellipse(x + lean * 0.3, fy + 2 * s, 2.2 * s * fScale, 5.2 * s * fScale, lean * 0.04, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawCenteredText(text, y, font, color, alpha, glowColor = null) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 22;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, cx, y);
    ctx.restore();
  }

  function drawBackground(warmBoost = 0) {
    const bg = ctx.createRadialGradient(cx, cy * 0.85, unit * 0.05, cx, cy, Math.max(width, height) * 0.8);
    if (warmBoost > 0.01) {
      bg.addColorStop(0, `rgba(${Math.round(lerp(16, 42, warmBoost))}, ${Math.round(lerp(28, 30, warmBoost))}, ${Math.round(lerp(66, 54, warmBoost))}, 1)`);
      bg.addColorStop(1, '#040610');
    } else {
      bg.addColorStop(0, '#101c42');
      bg.addColorStop(1, '#040714');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      const tw = 0.45 + 0.55 * Math.sin(totalTime * s.speed + s.phase);
      ctx.fillStyle = `rgba(246, 237, 217, ${s.alpha * tw})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function updateParticles(dt, windActive) {
    if (windActive) {
      if (Math.random() < 0.65) {
        windParticles.push({
          x: -20,
          y: cy - unit * 0.15 + (Math.random() - 0.5) * unit * 0.25,
          vx: 260 + Math.random() * 240,
          vy: (Math.random() - 0.5) * 30,
          len: 18 + Math.random() * 34,
          alpha: 0.22 + Math.random() * 0.25,
        });
      }
    }
    for (let i = windParticles.length - 1; i >= 0; i -= 1) {
      const p = windParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x > width + 60) {
        windParticles.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(236, 208, 140, ${p.alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.len, p.y);
      ctx.stroke();
    }

    for (let i = smokePuffs.length - 1; i >= 0; i -= 1) {
      const sm = smokePuffs[i];
      sm.life += dt;
      if (sm.life >= sm.maxLife) {
        smokePuffs.splice(i, 1);
        continue;
      }
      sm.x += sm.vx * dt + Math.sin(totalTime * 4 + i) * 10 * dt;
      sm.y += sm.vy * dt;
      sm.r += 7 * dt;
      const a = (1 - sm.life / sm.maxLife) * 0.28;
      ctx.fillStyle = `rgba(220, 215, 225, ${a})`;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.r, 0, TAU);
      ctx.fill();
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 120 * dt;
      const a = 1 - sp.life / sp.maxLife;
      ctx.fillStyle = `rgba(${sp.col[0]}, ${sp.col[1]}, ${sp.col[2]}, ${a})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.8, 0, TAU);
      ctx.fill();
    }
  }

  function updateCelebration(dt) {
    fwTimer -= dt;
    if (fwTimer <= 0) {
      spawnFirework();
      fwTimer = 0.75 + Math.random() * 0.9;
    }

    for (let i = fireworks.length - 1; i >= 0; i -= 1) {
      const fw = fireworks[i];
      fw.age += dt;
      let alive = false;
      for (let j = 0; j < fw.particles.length; j += 1) {
        const p = fw.particles[j];
        p.life += dt;
        if (p.life < p.maxLife) {
          alive = true;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 48 * dt;
          const a = Math.pow(1 - p.life / p.maxLife, 1.3);
          ctx.fillStyle = `rgba(${fw.col[0]}, ${fw.col[1]}, ${fw.col[2]}, ${a})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.fill();
        }
      }
      if (!alive) fireworks.splice(i, 1);
    }

    for (let i = 0; i < confetti.length; i += 1) {
      const c = confetti[i];
      c.x += c.vx * dt + Math.sin(totalTime * 2 + i) * 14 * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      c.flip += c.vFlip * dt;
      if (c.y > height + 20) {
        c.y = -15;
        c.x = Math.random() * width;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.cos(c.flip));
      ctx.fillStyle = `rgba(${c.col[0]}, ${c.col[1]}, ${c.col[2]}, 0.85)`;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }
  }

  function advanceTo(nextScene) {
    scene = nextScene;
    sceneTime = 0;
  }

  function triggerWishBlowOut() {
    const cakeScale = Math.min(width, height) / 760;
    const cakeY = cy + 40 * cakeScale;
    spawnBlowOutEffects(getCandlePositions(cakeY, cakeScale));
    isHolding = false;
    readyToRelease = false;
    holdDuration = 0;
    advanceTo('wish_made');
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    totalTime += dt;
    sceneTime += dt;

    const cakeScale = Math.min(width, height) / 760;
    const baseCakeY = cy + 40 * cakeScale;

    let warmBoost = 0;
    if (scene === 'wish_made') warmBoost = smooth(sceneTime / 1.2) * 0.7;
    else if (scene === 'celebrate') warmBoost = 0.85;
    drawBackground(warmBoost);

    if (scene === 'intro') {
      const a1 = smooth(sceneTime / 0.9);
      const a2 = smooth((sceneTime - 0.8) / 0.9);
      const a3 = smooth((sceneTime - 1.6) / 0.9) * (0.65 + 0.35 * Math.sin(totalTime * 3));
      const fadeOut = sceneTime > 3.6 ? 1 - smooth((sceneTime - 3.6) / 0.8) : 1;

      drawCenteredText(
        'MAKE A WISH',
        cy - unit * 0.05,
        `600 ${Math.round(clamp(unit * 0.075, 28, 62))}px "Cormorant Garamond", Georgia, serif`,
        '#e6c878',
        a1 * fadeOut,
        'rgba(214, 178, 96, 0.55)'
      );
      drawCenteredText(
        'an interactive birthday surprise',
        cy + unit * 0.035,
        `italic 500 ${Math.round(clamp(unit * 0.03, 16, 26))}px "Cormorant Garamond", Georgia, serif`,
        '#ecd08c',
        a2 * fadeOut
      );
      drawCenteredText(
        'Click or press ENTER to begin',
        cy + unit * 0.14,
        `400 ${Math.round(clamp(unit * 0.022, 13, 19))}px "Cormorant Garamond", Georgia, serif`,
        '#f6edd9',
        a3 * fadeOut
      );

      if (sceneTime >= 4.4) advanceTo('cake');
    } else if (scene === 'cake') {
      const rise = easeOutBack(sceneTime / 1.4);
      const cakeY = lerp(height + 220 * cakeScale, baseCakeY, rise);
      const litCount = sceneTime > 1.6 ? Math.min(N_CANDLES, Math.floor((sceneTime - 1.6) / 0.32) + 1) : 0;

      drawCake(cakeY, cakeScale, litCount, 0, true);
      const textA = smooth((sceneTime - 0.9) / 0.9) * (sceneTime > 5.2 ? 1 - smooth((sceneTime - 5.2) / 0.7) : 1);
      drawCenteredText(
        'Someone special is celebrating today...',
        cy - unit * 0.27,
        `italic 500 ${Math.round(clamp(unit * 0.034, 17, 28))}px "Cormorant Garamond", Georgia, serif`,
        '#f6edd9',
        textA
      );

      if (sceneTime >= 5.9) advanceTo('countdown');
    } else if (scene === 'countdown') {
      drawCake(baseCakeY, cakeScale, N_CANDLES, 0, true);
      if (sceneTime < 2.4) {
        drawCenteredText(
          'Before we celebrate...',
          cy - unit * 0.29,
          `italic 500 ${Math.round(clamp(unit * 0.032, 16, 26))}px "Cormorant Garamond", Georgia, serif`,
          '#f6edd9',
          smooth(sceneTime / 0.6)
        );
        drawCenteredText(
          'Close your eyes and make a wish.',
          cy - unit * 0.23,
          `italic 500 ${Math.round(clamp(unit * 0.032, 16, 26))}px "Cormorant Garamond", Georgia, serif`,
          '#ecd08c',
          smooth((sceneTime - 0.7) / 0.6)
        );
      } else {
        const cdTime = sceneTime - 2.4;
        const num = 3 - Math.floor(cdTime / 0.95);
        if (num >= 1) {
          const frac = (cdTime % 0.95) / 0.95;
          const numA = Math.sin(frac * Math.PI);
          drawCenteredText(
            String(num),
            cy - unit * 0.26,
            `600 ${Math.round(clamp(unit * 0.095, 42, 78))}px "Cormorant Garamond", Georgia, serif`,
            '#ecd08c',
            numA,
            'rgba(214, 178, 96, 0.5)'
          );
        } else {
          advanceTo('wish_prompt');
        }
      }
    } else if (scene === 'wish_prompt') {
      if (isHolding) {
        holdDuration += dt;
        if (holdDuration >= 1.35) readyToRelease = true;
      }
      const windStrength = isHolding ? clamp(holdDuration / 1.1) : 0;
      drawCake(baseCakeY, cakeScale, N_CANDLES, windStrength, true);
      updateParticles(dt, isHolding);

      let prompt = 'Press and hold SPACE (or click & hold) to make your wish.';
      if (isHolding && !readyToRelease) prompt = 'Keep holding...';
      else if (isHolding && readyToRelease) prompt = 'Now — release!';

      drawCenteredText(
        prompt,
        height - unit * 0.11,
        `italic 500 ${Math.round(clamp(unit * 0.028, 15, 24))}px "Cormorant Garamond", Georgia, serif`,
        '#f6edd9',
        0.92
      );
    } else if (scene === 'wish_made') {
      drawCake(baseCakeY, cakeScale, 0, 0, false);
      updateParticles(dt, false);

      const a1 = smooth(sceneTime / 0.7);
      const a2 = smooth((sceneTime - 0.6) / 0.7);
      drawCenteredText(
        'WISH MADE.',
        cy - unit * 0.28,
        `600 ${Math.round(clamp(unit * 0.068, 28, 56))}px "Cormorant Garamond", Georgia, serif`,
        '#e6c878',
        a1,
        'rgba(214, 178, 96, 0.5)'
      );
      drawCenteredText(
        'Now let the beautiful things begin.',
        cy - unit * 0.21,
        `italic 500 ${Math.round(clamp(unit * 0.028, 15, 24))}px "Cormorant Garamond", Georgia, serif`,
        '#f6edd9',
        a2
      );

      if (sceneTime >= 2.8) {
        spawnConfetti(130);
        spawnFirework();
        fwTimer = 0.6;
        advanceTo('celebrate');
      }
    } else if (scene === 'celebrate') {
      updateCelebration(dt);
      drawCake(baseCakeY, cakeScale, 0, 0, false);
      updateParticles(dt, false);

      const a1 = smooth(sceneTime / 0.8);
      const a2 = smooth((sceneTime - 0.7) / 0.8);
      drawCenteredText(
        'HAPPY BIRTHDAY!',
        baseCakeY + 178 * cakeScale,
        `600 ${Math.round(clamp(unit * 0.064, 26, 54))}px "Cormorant Garamond", Georgia, serif`,
        '#e6c878',
        a1,
        'rgba(214, 178, 96, 0.48)'
      );
      drawCenteredText(
        'May every little wish find its way to you.',
        baseCakeY + 225 * cakeScale,
        `italic 500 ${Math.round(clamp(unit * 0.028, 14, 23))}px "Cormorant Garamond", Georgia, serif`,
        '#f6edd9',
        a2
      );
    }

    rafId = requestAnimationFrame(frame);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = width / 2;
    cy = height / 2;
    unit = Math.min(width, height);
    buildStars();
  }

  function onKeyDown(e) {
    if (!running) return;
    if (e.code === 'Enter' && scene === 'intro') {
      e.preventDefault();
      advanceTo('cake');
    } else if (e.code === 'Space' && scene === 'wish_prompt') {
      e.preventDefault();
      isHolding = true;
    } else if (e.code === 'KeyR' && scene === 'celebrate') {
      startMakeAWish();
    }
  }

  function onKeyUp(e) {
    if (!running) return;
    if (e.code === 'Space' && scene === 'wish_prompt') {
      e.preventDefault();
      if (readyToRelease) triggerWishBlowOut();
      else {
        isHolding = false;
        holdDuration = 0;
      }
    }
  }

  function onPointerDown() {
    if (!running) return;
    if (scene === 'intro') advanceTo('cake');
    else if (scene === 'wish_prompt') isHolding = true;
  }

  function onPointerUp() {
    if (!running) return;
    if (scene === 'wish_prompt') {
      if (readyToRelease) triggerWishBlowOut();
      else {
        isHolding = false;
        holdDuration = 0;
      }
    }
  }

  function startMakeAWish() {
    running = true;
    if (rafId) cancelAnimationFrame(rafId);
    scene = 'intro';
    sceneTime = 0;
    totalTime = 0;
    isHolding = false;
    holdDuration = 0;
    readyToRelease = false;
    windParticles = [];
    smokePuffs = [];
    sparks = [];
    confetti = [];
    fireworks = [];
    resize();
    canvas.classList.add('visible');
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopMakeAWish() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    canvas.classList.remove('visible');
  }

  window.addEventListener('resize', () => { if (running) resize(); });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  window.startMakeAWish = startMakeAWish;
  window.stopMakeAWish = stopMakeAWish;
})();

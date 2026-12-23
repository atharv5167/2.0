(() => {
  const canvas = document.querySelector('#stringCanvas');
  const ctx = canvas.getContext('2d');
  const introEl = document.querySelector('#stringIntro');
  const endingEl = document.querySelector('#stringEnding');
  const clickHintEl = document.querySelector('#stringClickHint');
  const endingLines = endingEl ? Array.from(endingEl.querySelectorAll('.string-line')) : [];

  const TAU = Math.PI * 2;
  const SPEED = 0.6;
  const TRAIL_LEN = 140;
  const ORBIT_T_START = 11.2;
  const MORPH_START = 14.2;
  const MORPH_END = 18.4;
  const CONVERGE_END = 20.6;

  let running = false;
  let rafId = 0;
  let startTime = 0;
  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let unit = 0;
  let heartScale = 0;
  let orbitRadius = 0;
  let yMid = 0;

  let stars = [];
  let physicsSamples = [];
  let trailA = [];
  let trailB = [];
  let sparks = [];
  let burstTriggered = false;
  let isMerged = false;
  let heartTraceA = [];
  let heartTraceB = [];

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function smoothstep(edge0, edge1, v) {
    const t = clamp01((v - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function rawHeartX(t) {
    const s = Math.sin(t);
    return 16 * s * s * s;
  }

  function rawHeartY(t) {
    return 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  }

  function computeYMid() {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < 512; i += 1) {
      const y = rawHeartY((i / 512) * TAU);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return 0.5 * (maxY + minY);
  }

  function heartPoint(t) {
    return [
      rawHeartX(t) * heartScale,
      -(rawHeartY(t) - yMid) * heartScale,
    ];
  }

  function circlePoint(t, radius) {
    return [radius * Math.sin(t), -radius * Math.cos(t)];
  }

  function morphPoint(t, m, radius) {
    const c = circlePoint(t, radius);
    const h = heartPoint(t);
    return [
      c[0] * (1 - m) + h[0] * m,
      c[1] * (1 - m) + h[1] * m,
    ];
  }

  function buildStars() {
    stars = [];
    const count = 90;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.4 + Math.random() * 1.1,
        phase: Math.random() * TAU,
        speed: 0.6 + Math.random() * 1.4,
        baseAlpha: 0.08 + Math.random() * 0.22,
      });
    }
  }

  // Pre-simulate softened inverse-square attraction (AttractionPhysics) at 120Hz
  // so the two orbs sweep inward from opposite corners into the shared circular orbit.
  function buildPhysicsPath() {
    physicsSamples = [];
    const dt = 1 / 120;
    const totalSteps = Math.ceil(ORBIT_T_START / dt) + 2;

    let x = -width * 0.43;
    let y = -height * 0.43;
    const r0 = Math.hypot(x, y);
    const soft = unit * 0.16;
    const G = Math.pow(unit, 3) * 0.36;

    // Tangential initial velocity (clockwise) + gentle inward bias
    const speed0 = Math.sqrt(G / r0) * 0.64;
    const tx = -y / r0;
    const ty = x / r0;
    let vx = tx * speed0 - (x / r0) * speed0 * 0.08;
    let vy = ty * speed0 - (y / r0) * speed0 * 0.08;

    for (let i = 0; i < totalSteps; i += 1) {
      physicsSamples.push([x, y]);
      const r2 = x * x + y * y + soft * soft;
      const inv = 1 / (r2 * Math.sqrt(r2));
      const ax = -G * x * inv - vx * 0.13;
      const ay = -G * y * inv - vy * 0.13;
      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;
    }
  }

  function samplePhysics(elapsed) {
    const idxFloat = clamp01(elapsed / ORBIT_T_START) * (physicsSamples.length - 1);
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(physicsSamples.length - 1, i0 + 1);
    const f = idxFloat - i0;
    const p0 = physicsSamples[i0];
    const p1 = physicsSamples[i1];
    return [
      p0[0] + (p1[0] - p0[0]) * f,
      p0[1] + (p1[1] - p0[1]) * f,
    ];
  }

  function getOrbPositions(elapsed) {
    // Phase angular speed during orbit & morph
    const omega = 1.85;
    const phaseAt = (t) => (t - 8.5) * omega;

    if (elapsed < ORBIT_T_START) {
      const phys = samplePhysics(elapsed);
      // Smoothly blend into circular orbit over the last 3.2 seconds of the approach
      const blend = smoothstep(ORBIT_T_START - 3.2, ORBIT_T_START, elapsed);
      const tPhase = phaseAt(elapsed);
      const orbTarget = circlePoint(tPhase, orbitRadius);
      const ax = phys[0] * (1 - blend) + orbTarget[0] * blend;
      const ay = phys[1] * (1 - blend) + orbTarget[1] * blend;
      return {
        a: [cx + ax, cy + ay],
        b: [cx - ax, cy - ay],
        stringAlpha: smoothstep(7.5, 11.0, elapsed) * 0.28,
      };
    }

    if (elapsed < MORPH_END) {
      const tPhase = phaseAt(elapsed);
      const m = smoothstep(MORPH_START, MORPH_END, elapsed);
      const pA = morphPoint(tPhase, m, orbitRadius);
      const pB = morphPoint(tPhase + Math.PI, m, orbitRadius);
      return {
        a: [cx + pA[0], cy + pA[1]],
        b: [cx + pB[0], cy + pB[1]],
        stringAlpha: 0.28 * (1 - m * 0.55),
        morph: m,
      };
    }

    if (elapsed < CONVERGE_END) {
      const conv = smoothstep(MORPH_END, CONVERGE_END, elapsed);
      const easeConv = conv * conv * (2 - conv);
      const tPhase = phaseAt(MORPH_END) + conv * 1.4;
      const pA = heartPoint(tPhase);
      const pB = heartPoint(tPhase + Math.PI);
      // Pull both orbs straight to the heart center (cx, cy)
      return {
        a: [cx + pA[0] * (1 - easeConv), cy + pA[1] * (1 - easeConv)],
        b: [cx + pB[0] * (1 - easeConv), cy + pB[1] * (1 - easeConv)],
        stringAlpha: 0.15 * (1 - easeConv),
        morph: 1,
      };
    }

    return {
      a: [cx, cy],
      b: [cx, cy],
      stringAlpha: 0,
      morph: 1,
      merged: true,
    };
  }

  function drawGlowOrb(x, y, radius, intensity = 1) {
    const outer = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.8);
    outer.addColorStop(0, `rgba(255, 245, 248, ${0.95 * intensity})`);
    outer.addColorStop(0.14, `rgba(255, 90, 145, ${0.85 * intensity})`);
    outer.addColorStop(0.42, `rgba(215, 18, 78, ${0.38 * intensity})`);
    outer.addColorStop(1, 'rgba(120, 0, 40, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(x, y, radius * 3.8, 0, TAU);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * intensity})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.8, radius * 0.28), 0, TAU);
    ctx.fill();
  }

  function drawTrail(points, alphaScale = 1) {
    if (points.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < points.length; i += 1) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const t = i / (points.length - 1);
      const a = Math.pow(t, 1.9) * alphaScale;

      // Soft crimson outer trail
      ctx.strokeStyle = `rgba(235, 28, 92, ${a * 0.42})`;
      ctx.lineWidth = 1.5 + t * 5.5;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();

      // Bright rose-white core
      ctx.strokeStyle = `rgba(255, 215, 228, ${a * 0.85})`;
      ctx.lineWidth = 0.6 + t * 1.4;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }
  }

  function drawHeartOutline(alpha, pulse) {
    if (alpha <= 0.01) return;
    const steps = 220;
    ctx.save();
    ctx.translate(cx, cy - unit * 0.03);

    // Subtle double-ring echo like in the video
    const scales = [1, 1.035];
    for (let sIdx = 0; sIdx < scales.length; sIdx += 1) {
      const sc = scales[sIdx];
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const t = (i / steps) * TAU;
        const p = heartPoint(t);
        const px = p[0] * sc;
        const py = p[1] * sc;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      ctx.strokeStyle = `rgba(220, 24, 82, ${alpha * (sIdx === 0 ? 0.34 : 0.14) * pulse})`;
      ctx.lineWidth = sIdx === 0 ? 5 : 2.5;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 175, 200, ${alpha * (sIdx === 0 ? 0.55 : 0.25) * pulse})`;
      ctx.lineWidth = sIdx === 0 ? 1.35 : 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  function spawnCollisionBurst() {
    sparks = [];
    for (let i = 0; i < 95; i += 1) {
      const angle = Math.random() * TAU;
      const speed = 40 + Math.random() * (unit * 0.48);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 1.1 + Math.random() * 1.4,
        size: 0.9 + Math.random() * 2.1,
      });
    }
  }

  function drawBurst(burstElapsed, dt) {
    if (burstElapsed < 0) return;

    // Expanding shockwave ring
    if (burstElapsed < 1.9) {
      const p = burstElapsed / 1.9;
      const ringR = unit * 0.55 * Math.pow(p, 0.65);
      const ringA = Math.max(0, 1 - p) * 0.55;
      ctx.strokeStyle = `rgba(255, 200, 220, ${ringA})`;
      ctx.lineWidth = 2.5 * (1 - p * 0.7);
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, TAU);
      ctx.stroke();
    }

    // Starburst light rays
    if (burstElapsed < 2.2) {
      const p = burstElapsed / 2.2;
      const rayAlpha = Math.sin(Math.min(1, p * 3.5) * Math.PI * 0.5) * Math.pow(1 - p, 1.5);
      const rayLen = unit * (0.36 + p * 0.25);
      const rayCount = 14;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < rayCount; i += 1) {
        const ang = (i / rayCount) * TAU + 0.12;
        const grad = ctx.createLinearGradient(0, 0, Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
        grad.addColorStop(0, `rgba(255, 240, 245, ${rayAlpha * 0.65})`);
        grad.addColorStop(0.35, `rgba(255, 80, 135, ${rayAlpha * 0.28})`);
        grad.addColorStop(1, 'rgba(255, 40, 95, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Initial white-hot flash
    if (burstElapsed < 1.2) {
      const flashA = Math.pow(1 - burstElapsed / 1.2, 2.2);
      const flashR = unit * (0.14 + (burstElapsed / 1.2) * 0.18);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
      g.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
      g.addColorStop(0.35, `rgba(255, 160, 195, ${flashA * 0.7})`);
      g.addColorStop(1, 'rgba(255, 30, 90, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, flashR, 0, TAU);
      ctx.fill();
    }

    // Radial sparks
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      const a = Math.pow(1 - s.life / s.maxLife, 1.4);
      ctx.fillStyle = `rgba(255, 185, 210, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, TAU);
      ctx.fill();
    }
  }

  function updateOverlays(elapsed) {
    if (introEl) {
      const showIntro = elapsed >= 0.6 && elapsed <= 4.3;
      introEl.classList.toggle('visible', showIntro);
    }
    if (endingEl) {
      const showEnding = elapsed >= CONVERGE_END + 1.0;
      endingEl.classList.toggle('visible', showEnding);
      if (endingLines[0]) endingLines[0].classList.toggle('visible', elapsed >= CONVERGE_END + 1.1);
      if (endingLines[1]) endingLines[1].classList.toggle('visible', elapsed >= CONVERGE_END + 1.8);
      if (endingLines[2]) endingLines[2].classList.toggle('visible', elapsed >= CONVERGE_END + 2.7);
    }
    if (clickHintEl) {
      clickHintEl.classList.toggle('visible', isMerged);
    }
  }

  let lastFrameTime = 0;

  function frame(now) {
    if (!running) return;
    const elapsed = ((now - startTime) / 1000) * SPEED;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000)) * SPEED;
    lastFrameTime = now;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    // Subtle twinkling background stars
    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase);
      ctx.fillStyle = `rgba(255, 225, 235, ${s.baseAlpha * (0.4 + 0.6 * twinkle)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }

    const pos = getOrbPositions(elapsed);

    if (!pos.merged) {
      trailA.push(pos.a);
      trailB.push(pos.b);
      if (trailA.length > TRAIL_LEN) trailA.shift();
      if (trailB.length > TRAIL_LEN) trailB.shift();

      // Delicate "invisible string" connecting the two orbs
      if (pos.stringAlpha > 0.01) {
        const strGrad = ctx.createLinearGradient(pos.a[0], pos.a[1], pos.b[0], pos.b[1]);
        strGrad.addColorStop(0, `rgba(255, 130, 175, ${pos.stringAlpha})`);
        strGrad.addColorStop(0.5, `rgba(255, 210, 228, ${pos.stringAlpha * 0.5})`);
        strGrad.addColorStop(1, `rgba(255, 130, 175, ${pos.stringAlpha})`);
        ctx.strokeStyle = strGrad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pos.a[0], pos.a[1]);
        ctx.lineTo(pos.b[0], pos.b[1]);
        ctx.stroke();
      }

      // Fade in the persistent heart outline as morph finishes
      if (elapsed >= MORPH_START + 1.5) {
        const hAlpha = smoothstep(MORPH_START + 1.5, MORPH_END + 0.5, elapsed) * 0.75;
        drawHeartOutline(hAlpha, 1);
      }

      drawTrail(trailA, 1);
      drawTrail(trailB, 1);
      drawGlowOrb(pos.a[0], pos.a[1], Math.max(9, unit * 0.018), 1);
      drawGlowOrb(pos.b[0], pos.b[1], Math.max(9, unit * 0.018), 1);
    } else {
      if (!burstTriggered) {
        burstTriggered = true;
        isMerged = true;
        canvas.classList.add('clickable');
        spawnCollisionBurst();
      }
      const burstElapsed = elapsed - CONVERGE_END;
      const trailFade = Math.max(0, 1 - burstElapsed / 1.4);
      if (trailFade > 0.01) {
        drawTrail(trailA, trailFade);
        drawTrail(trailB, trailFade);
      }

      const fastBeat = Math.pow(0.5 + 0.5 * Math.sin(burstElapsed * 11.5), 2);
      const pulse = 0.85 + 0.22 * fastBeat;
      drawHeartOutline(0.95, pulse);
      drawBurst(burstElapsed, dt);

      // Single unified fast-beating pink orb at the heart center
      const coreScale = Math.max(12, unit * 0.025) * (0.82 + 0.34 * fastBeat);
      drawGlowOrb(cx, cy, coreScale, 1);
    }

    updateOverlays(elapsed);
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
    heartScale = unit * 0.0155;
    orbitRadius = unit * 0.21;
    yMid = computeYMid();
    buildStars();
    buildPhysicsPath();
  }

  function startInvisibleString() {
    if (running) return;
    running = true;
    burstTriggered = false;
    isMerged = false;
    canvas.classList.remove('clickable');
    trailA = [];
    trailB = [];
    sparks = [];
    heartTraceA = [];
    heartTraceB = [];
    resize();
    canvas.classList.add('visible');
    startTime = performance.now();
    lastFrameTime = startTime;
    rafId = requestAnimationFrame(frame);
  }

  function stopInvisibleString() {
    running = false;
    isMerged = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    canvas.classList.remove('visible', 'clickable');
    if (introEl) introEl.classList.remove('visible');
    if (endingEl) endingEl.classList.remove('visible');
    if (clickHintEl) clickHintEl.classList.remove('visible');
    endingLines.forEach((line) => line.classList.remove('visible'));
  }

  canvas.addEventListener('click', (event) => {
    if (!running || !isMerged) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const hitRadius = Math.max(75, unit * 0.15);
    if (Math.hypot(x - cx, y - cy) <= hitRadius) {
      stopInvisibleString();
      window.dispatchEvent(new CustomEvent('invisible-string-beat-clicked'));
    }
  });

  window.addEventListener('resize', () => {
    if (running) resize();
  });

  window.startInvisibleString = startInvisibleString;
  window.stopInvisibleString = stopInvisibleString;
})();

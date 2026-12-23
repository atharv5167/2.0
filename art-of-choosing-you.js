(() => {
  const canvas = document.querySelector('#choosingCanvas');
  const ctx = canvas.getContext('2d');

  const TAU = Math.PI * 2;
  const MAZE_N = 27; // odd size, center = 13
  const HALF = (MAZE_N - 1) / 2;

  const OBSIDIAN = [4, 3, 6];
  const GOLD = [188, 140, 62];
  const GOLD_DEEP = [74, 49, 24];
  const CHAMPAGNE = [255, 228, 182];
  const RUBY = [255, 28, 72];

  // Timeline (seconds)
  const T_SEARCH = 5.5;
  const T_PULL = 14.5;
  const T_DECIDE = 18.0;
  const T_DOOR = 22.5;
  const T_ENTER = 27.5;
  const T_ROOM = 30.0;
  const T_DONE = 38.5;

  let running = false;
  let rafId = 0;
  let startTime = 0;
  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let unit = 0;

  let walls = [];
  let pathPoints = [];
  let corridorWalls = [];
  let stars = [];

  function clamp(v, lo = 0, hi = 1) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function ease(v) {
    const t = clamp(v);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function smoothStep(edge0, edge1, v) {
    const t = clamp((v - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  // Deterministic PRNG so the maze & search path are consistent
  function makeRng(seed = 14) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function buildMazeAndPath() {
    const rng = makeRng(14);
    const openEdges = new Set();
    const edgeKey = (a, b) => {
      const k1 = `${a[0]},${a[1]}`;
      const k2 = `${b[0]},${b[1]}`;
      return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
    };

    const neighbours = (i, j) => {
      const out = [];
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < dirs.length; d += 1) {
        const ni = i + dirs[d][0];
        const nj = j + dirs[d][1];
        if (ni >= 0 && ni < MAZE_N && nj >= 0 && nj < MAZE_N) out.push([ni, nj]);
      }
      return out;
    };

    // Growing tree maze generation
    const seen = new Set([`${HALF},${HALF}`]);
    const stack = [[HALF, HALF]];
    while (stack.length > 0) {
      const idx = rng() < 0.82 ? stack.length - 1 : Math.floor(rng() * stack.length);
      const cur = stack[idx];
      const opts = neighbours(cur[0], cur[1]).filter((n) => !seen.has(`${n[0]},${n[1]}`));
      if (opts.length === 0) {
        stack.splice(idx, 1);
        continue;
      }
      const nxt = opts[Math.floor(rng() * opts.length)];
      openEdges.add(edgeKey(cur, nxt));
      seen.add(`${nxt[0]},${nxt[1]}`);
      stack.push(nxt);
    }

    // Build 3D wall segments
    walls = [];
    corridorWalls = [];
    const addWall = (x, z, angle, isCentralPathWall = false) => {
      const h = 0.72 + 0.16 * rng() + (rng() < 0.045 ? 0.55 : 0);
      const w = { x, z, angle, h, isCentralPathWall };
      walls.push(w);
      if (isCentralPathWall) corridorWalls.push(w);
    };

    for (let i = 0; i < MAZE_N; i += 1) {
      for (let j = 0; j < MAZE_N; j += 1) {
        const x = i - HALF;
        const z = j - HALF;

        if (i + 1 < MAZE_N) {
          const closed = !openEdges.has(edgeKey([i, j], [i + 1, j]));
          if (closed) {
            // Keep central aisle (x=0, z<0) clearable during T_DECIDE
            const inAisle = (i === HALF || i + 1 === HALF) && j <= HALF;
            addWall(x + 0.5, z, Math.PI / 2, inAisle);
          }
        }
        if (j + 1 < MAZE_N) {
          const closed = !openEdges.has(edgeKey([i, j], [i, j + 1]));
          if (closed) {
            const inAisle = i === HALF && j < HALF;
            addWall(x, z + 0.5, 0, inAisle);
          }
        }
      }
    }

    // Outer perimeter walls (leave doorway gap at x=0, z = -HALF - 0.5)
    for (let k = 0; k < MAZE_N; k += 1) {
      const pos = k - HALF;
      addWall(-HALF - 0.5, pos, Math.PI / 2, false);
      addWall(HALF + 0.5, pos, Math.PI / 2, false);
      addWall(pos, HALF + 0.5, 0, false);
      if (k !== HALF) addWall(pos, -HALF - 0.5, 0, false);
    }

    // Plan ruby search path: explore several dead-ends/corridors around center and return to center
    pathPoints = [[0, 0]];
    let cur = [HALF, HALF];
    const visited = new Set([`${HALF},${HALF}`]);
    const exploreSteps = 34;
    const backtrackStack = [[HALF, HALF]];

    for (let s = 0; s < exploreSteps; s += 1) {
      const nbs = neighbours(cur[0], cur[1]).filter(
        (n) => openEdges.has(edgeKey(cur, n)) && !visited.has(`${n[0]},${n[1]}`)
      );
      if (nbs.length > 0) {
        const nxt = nbs[Math.floor(rng() * nbs.length)];
        visited.add(`${nxt[0]},${nxt[1]}`);
        backtrackStack.push(nxt);
        cur = nxt;
        pathPoints.push([cur[0] - HALF, cur[1] - HALF]);
      } else if (backtrackStack.length > 1) {
        backtrackStack.pop();
        cur = backtrackStack[backtrackStack.length - 1];
        pathPoints.push([cur[0] - HALF, cur[1] - HALF]);
      }
    }
    // Return smoothly to center (0, 0)
    while (backtrackStack.length > 1) {
      backtrackStack.pop();
      cur = backtrackStack[backtrackStack.length - 1];
      pathPoints.push([cur[0] - HALF, cur[1] - HALF]);
    }
    pathPoints.push([0, 0]);
  }

  function buildStars() {
    stars = [];
    for (let i = 0; i < 85; i += 1) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.4 + Math.random() * 1.1,
        phase: Math.random() * TAU,
        alpha: 0.08 + Math.random() * 0.2,
      });
    }
  }

  function samplePath(progress) {
    const t = clamp(progress) * (pathPoints.length - 1);
    const i0 = Math.floor(t);
    const i1 = Math.min(pathPoints.length - 1, i0 + 1);
    const f = t - i0;
    return [
      lerp(pathPoints[i0][0], pathPoints[i1][0], f),
      lerp(pathPoints[i0][1], pathPoints[i1][1], f),
    ];
  }

  function createCamera(pos, target, fovDeg = 50) {
    const fx = target[0] - pos[0];
    const fy = target[1] - pos[1];
    const fz = target[2] - pos[2];
    const fLen = Math.hypot(fx, fy, fz) || 1;
    const forward = [fx / fLen, fy / fLen, fz / fLen];

    // World up = (0, 1, 0)
    let rx = forward[1] * 0 - forward[2] * 1;
    let ry = forward[2] * 0 - forward[0] * 0;
    let rz = forward[0] * 1 - forward[1] * 0;
    // Actually right = normalize(cross(forward, [0,1,0])) = [-fz, 0, fx]
    rx = -forward[2];
    ry = 0;
    rz = forward[0];
    const rLen = Math.hypot(rx, ry, rz) || 1;
    const right = [rx / rLen, ry / rLen, rz / rLen];

    // up = cross(right, forward)
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];

    const focal = (height * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
    return { pos, forward, right, up, focal };
  }

  function project(cam, p) {
    const dx = p[0] - cam.pos[0];
    const dy = p[1] - cam.pos[1];
    const dz = p[2] - cam.pos[2];
    const cz = dx * cam.forward[0] + dy * cam.forward[1] + dz * cam.forward[2];
    if (cz <= 0.15) return null;
    const cxp = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const cyp = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    const scale = cam.focal / cz;
    return [cx + cxp * scale, cy - cyp * scale, cz];
  }

  function shadeColor(wx, wz, sweepPos, sweepActive, rubyPos, rubyStrength, doorGlow, isTop) {
    let r = GOLD_DEEP[0] * (isTop ? 1.15 : 0.72);
    let g = GOLD_DEEP[1] * (isTop ? 1.15 : 0.72);
    let b = GOLD_DEEP[2] * (isTop ? 1.15 : 0.72);

    // Distance fade at far edges
    const edgeDist = Math.hypot(wx, wz);
    const ambientFade = clamp(1 - (edgeDist - 10) / 14, 0.25, 1);
    r *= ambientFade;
    g *= ambientFade;
    b *= ambientFade;

    if (sweepActive > 0.01) {
      const diag = (wx + wz) * 0.707;
      const dSweep = Math.abs(diag - sweepPos);
      const sw = Math.exp(-(dSweep * dSweep) / 14) * sweepActive;
      r += (GOLD[0] - r) * sw * 0.9 + CHAMPAGNE[0] * sw * 0.28;
      g += (GOLD[1] - g) * sw * 0.9 + CHAMPAGNE[1] * sw * 0.28;
      b += (GOLD[2] - b) * sw * 0.9 + CHAMPAGNE[2] * sw * 0.28;
    }

    if (rubyStrength > 0.01) {
      const dr = Math.hypot(wx - rubyPos[0], wz - rubyPos[1]);
      const rl = (1 / (1 + dr * dr * 0.19)) * rubyStrength;
      r += RUBY[0] * rl * 1.15;
      g += RUBY[1] * rl * 0.85;
      b += RUBY[2] * rl * 0.95;
    }

    if (doorGlow > 0.01) {
      const dd = Math.hypot(wx, wz + HALF + 0.5);
      const dl = Math.exp(-(dd * dd) / 28) * doorGlow;
      r += CHAMPAGNE[0] * dl * 0.85;
      g += CHAMPAGNE[1] * dl * 0.85;
      b += CHAMPAGNE[2] * dl * 0.85;
    }

    return `rgb(${Math.min(255, r | 0)},${Math.min(255, g | 0)},${Math.min(255, b | 0)})`;
  }

  function drawQuad(p0, p1, p2, p3, fillStyle) {
    if (!p0 || !p1 || !p2 || !p3) return;
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.closePath();
    ctx.fill();
  }

  function drawMazeScene(elapsed) {
    // Determine camera & lighting state across phases
    let camPos;
    let camTarget;
    let sweepActive = 0;
    let sweepPos = 0;
    let rubyPos = [0, 0];
    let rubyStrength = 0;
    let aisleDrop = 0;
    let doorOpen = 0;
    let doorGlow = 0;
    let mazeReveal = ease(elapsed / 2.2);

    if (elapsed < T_SEARCH) {
      const p = ease(elapsed / T_SEARCH);
      camPos = [lerp(-14, -7, p), lerp(21, 11.5, p), lerp(16, 8.5, p)];
      camTarget = [0, 0, 0];
      sweepActive = Math.sin(clamp(elapsed / T_SEARCH) * Math.PI);
      sweepPos = lerp(-18, 18, elapsed / T_SEARCH);
      rubyPos = [0, 0];
      rubyStrength = smoothStep(T_SEARCH - 1.2, T_SEARCH, elapsed);
    } else if (elapsed < T_PULL) {
      const p = (elapsed - T_SEARCH) / (T_PULL - T_SEARCH);
      rubyPos = samplePath(p);
      rubyStrength = 1;
      camPos = [rubyPos[0] - 4.2, 8.2, rubyPos[1] + 5.6];
      camTarget = [rubyPos[0], 0.3, rubyPos[1]];
      sweepActive = 0.25;
      sweepPos = -3;
    } else if (elapsed < T_DECIDE) {
      const p = ease((elapsed - T_PULL) / (T_DECIDE - T_PULL));
      rubyPos = [0, 0];
      rubyStrength = 1;
      camPos = [lerp(-4.2, 0, p), lerp(8.2, 19.5, p), lerp(5.6, 14.5, p)];
      camTarget = [0, 0, lerp(0, -3.5, p)];
      sweepActive = 0.45 * p;
      sweepPos = lerp(-10, 8, p);
    } else if (elapsed < T_DOOR) {
      const p = ease((elapsed - T_DECIDE) / (T_DOOR - T_DECIDE));
      aisleDrop = ease((elapsed - T_DECIDE) / 2.0);
      rubyPos = [0, lerp(0, -HALF + 2.5, p)];
      rubyStrength = 1;
      camPos = [0, lerp(19.5, 4.2, p), lerp(14.5, 3.8, p)];
      camTarget = [0, lerp(0, 1.1, p), lerp(-3.5, -HALF - 1, p)];
      doorGlow = 0.45 * p;
    } else {
      const p = ease((elapsed - T_DOOR) / (T_ENTER - T_DOOR));
      aisleDrop = 1;
      rubyPos = [0, lerp(-HALF + 2.5, -HALF - 0.3, p)];
      rubyStrength = 1 - p * 0.4;
      camPos = [0, lerp(4.2, 1.45, p), lerp(3.8, -HALF + 2.2, p)];
      camTarget = [0, 1.25, -HALF - 2.5];
      doorOpen = ease((elapsed - T_DOOR - 0.6) / 2.8);
      doorGlow = 0.45 + 0.9 * doorOpen;
    }

    const cam = createCamera(camPos, camTarget, 50);

    // Sort walls back-to-front
    const sorted = [];
    for (let i = 0; i < walls.length; i += 1) {
      const w = walls[i];
      if (w.isCentralPathWall && aisleDrop >= 0.98) continue;
      const dx = w.x - cam.pos[0];
      const dz = w.z - cam.pos[2];
      const distSq = dx * dx + dz * dz;
      if (distSq > 950) continue;
      sorted.push({ w, distSq });
    }
    sorted.sort((a, b) => b.distSq - a.distSq);

    const halfLen = 0.54;
    const halfTh = 0.085;

    for (let i = 0; i < sorted.length; i += 1) {
      const { w } = sorted[i];
      const hScale = w.isCentralPathWall ? 1 - aisleDrop : mazeReveal;
      const h = w.h * hScale;
      if (h <= 0.02) continue;

      const isVert = w.angle > 0.5;
      const sx = isVert ? halfTh : halfLen;
      const sz = isVert ? halfLen : halfTh;

      const x0 = w.x - sx;
      const x1 = w.x + sx;
      const z0 = w.z - sz;
      const z1 = w.z + sz;

      const b00 = project(cam, [x0, 0, z0]);
      const b10 = project(cam, [x1, 0, z0]);
      const b11 = project(cam, [x1, 0, z1]);
      const b01 = project(cam, [x0, 0, z1]);

      const t00 = project(cam, [x0, h, z0]);
      const t10 = project(cam, [x1, h, z0]);
      const t11 = project(cam, [x1, h, z1]);
      const t01 = project(cam, [x0, h, z1]);

      const sideColor = shadeColor(w.x, w.z, sweepPos, sweepActive, rubyPos, rubyStrength, doorGlow, false);
      const topColor = shadeColor(w.x, w.z, sweepPos, sweepActive, rubyPos, rubyStrength, doorGlow, true);

      // Draw visible side faces
      if (cam.pos[2] > z1) drawQuad(b01, b11, t11, t01, sideColor);
      else if (cam.pos[2] < z0) drawQuad(b10, b00, t00, t10, sideColor);

      if (cam.pos[0] > x1) drawQuad(b11, b10, t10, t11, sideColor);
      else if (cam.pos[0] < x0) drawQuad(b00, b01, t01, t00, sideColor);

      // Top face
      drawQuad(t00, t10, t11, t01, topColor);
    }

    // Draw the Golden Doorway at (0, 0, -HALF - 0.5)
    const doorZ = -HALF - 0.5;
    const doorH = 2.45;
    const doorW = 0.95;
    const frameTh = 0.16;

    // Glowing portal behind the doors
    if (doorOpen > 0.01) {
      const pBL = project(cam, [-doorW, 0, doorZ - 0.1]);
      const pBR = project(cam, [doorW, 0, doorZ - 0.1]);
      const pTR = project(cam, [doorW, doorH, doorZ - 0.1]);
      const pTL = project(cam, [-doorW, doorH, doorZ - 0.1]);
      drawQuad(pBL, pBR, pTR, pTL, `rgba(255, 228, 182, ${0.45 + 0.55 * doorOpen})`);
    }

    // Door frame pillars & lintel
    const frameCol = `rgb(${GOLD[0]},${GOLD[1]},${GOLD[2]})`;
    const drawBox = (bx0, bx1, by0, by1, bz0, bz1, col) => {
      const a0 = project(cam, [bx0, by0, bz1]);
      const a1 = project(cam, [bx1, by0, bz1]);
      const a2 = project(cam, [bx1, by1, bz1]);
      const a3 = project(cam, [bx0, by1, bz1]);
      drawQuad(a0, a1, a2, a3, col);
    };
    drawBox(-doorW - frameTh, -doorW, 0, doorH + frameTh, doorZ - 0.1, doorZ + 0.1, frameCol);
    drawBox(doorW, doorW + frameTh, 0, doorH + frameTh, doorZ - 0.1, doorZ + 0.1, frameCol);
    drawBox(-doorW - frameTh, doorW + frameTh, doorH, doorH + frameTh, doorZ - 0.1, doorZ + 0.1, '#ecc878');

    // Swinging double doors
    const swingAng = doorOpen * (Math.PI * 0.48);
    const leafW = doorW * 0.96;
    const lx1 = -doorW + Math.cos(swingAng) * leafW;
    const lz1 = doorZ - Math.sin(swingAng) * leafW;
    const rx1 = doorW - Math.cos(swingAng) * leafW;
    const rz1 = doorZ - Math.sin(swingAng) * leafW;

    const l0 = project(cam, [-doorW, 0, doorZ]);
    const l1 = project(cam, [lx1, 0, lz1]);
    const l2 = project(cam, [lx1, doorH, lz1]);
    const l3 = project(cam, [-doorW, doorH, doorZ]);
    drawQuad(l0, l1, l2, l3, '#9a702e');

    const r0 = project(cam, [doorW, 0, doorZ]);
    const r1 = project(cam, [rx1, 0, rz1]);
    const r2 = project(cam, [rx1, doorH, rz1]);
    const r3 = project(cam, [doorW, doorH, doorZ]);
    drawQuad(r0, r1, r2, r3, '#9a702e');

    // Draw Ruby Orb
    if (rubyStrength > 0.01) {
      const rp = project(cam, [rubyPos[0], 0.42, rubyPos[1]]);
      if (rp) {
        const orbR = clamp((cam.focal / rp[2]) * 0.36, 6, 36);
        const g = ctx.createRadialGradient(rp[0], rp[1], 0, rp[0], rp[1], orbR * 3.4);
        g.addColorStop(0, `rgba(255, 240, 245, ${rubyStrength})`);
        g.addColorStop(0.2, `rgba(255, 45, 95, ${0.88 * rubyStrength})`);
        g.addColorStop(0.55, `rgba(220, 12, 60, ${0.35 * rubyStrength})`);
        g.addColorStop(1, 'rgba(140, 0, 35, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(rp[0], rp[1], orbR * 3.4, 0, TAU);
        ctx.fill();
      }
    }

    // Golden-champagne bloom as we enter the doorway
    if (elapsed >= T_ENTER - 1.2) {
      const bloom = ease((elapsed - (T_ENTER - 1.2)) / 1.4);
      ctx.fillStyle = `rgba(255, 228, 182, ${bloom})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function drawSanctuary(roomElapsed) {
    // Dark obsidian background
    ctx.fillStyle = `rgb(${OBSIDIAN[0]}, ${OBSIDIAN[1]}, ${OBSIDIAN[2]})`;
    ctx.fillRect(0, 0, width, height);

    // Grand vaulted colonnade receding into perspective
    const archCount = 9;
    const horizonY = cy * 1.04;
    for (let i = archCount; i >= 1; i -= 1) {
      const depth = i / archCount;
      const w = width * (0.14 + (1 - depth) * 0.72);
      const h = height * (0.16 + (1 - depth) * 0.68);
      const x = cx - w * 0.5;
      const y = horizonY - h * 0.68;
      const alpha = 0.08 + (1 - depth) * 0.22;

      ctx.strokeStyle = `rgba(188, 140, 62, ${alpha})`;
      ctx.lineWidth = Math.max(1.2, (1 - depth) * 3.2);
      ctx.beginPath();
      ctx.moveTo(x, horizonY + h * 0.35);
      ctx.lineTo(x, y + w * 0.35);
      ctx.arc(cx, y + w * 0.35, w * 0.5, Math.PI, 0, false);
      ctx.lineTo(x + w, horizonY + h * 0.35);
      ctx.stroke();

      // Subtle pillar fill
      ctx.fillStyle = `rgba(74, 49, 24, ${alpha * 0.35})`;
      ctx.fillRect(x - 10 * (1 - depth), y + w * 0.35, 10 * (1 - depth), h * 0.75);
      ctx.fillRect(x + w, y + w * 0.35, 10 * (1 - depth), h * 0.75);
    }

    // Stepped golden altar at center
    const altarY = horizonY + unit * 0.05;
    const steps = [
      { w: unit * 0.14, h: unit * 0.032, y: altarY },
      { w: unit * 0.22, h: unit * 0.035, y: altarY + unit * 0.032 },
      { w: unit * 0.32, h: unit * 0.04, y: altarY + unit * 0.067 },
    ];
    for (let i = 0; i < steps.length; i += 1) {
      const st = steps[i];
      const g = ctx.createLinearGradient(cx - st.w * 0.5, 0, cx + st.w * 0.5, 0);
      g.addColorStop(0, '#362310');
      g.addColorStop(0.5, '#b8883c');
      g.addColorStop(1, '#362310');
      ctx.fillStyle = g;
      ctx.fillRect(cx - st.w * 0.5, st.y, st.w, st.h);
    }

    // Radiant golden orb above altar
    const orbY = altarY - unit * 0.055;
    const pulse = 0.94 + 0.06 * Math.sin(roomElapsed * 2.4);
    const orbR = unit * 0.16 * pulse;
    const glow = ctx.createRadialGradient(cx, orbY, 0, cx, orbY, orbR * 2.2);
    glow.addColorStop(0, 'rgba(255, 250, 232, 0.98)');
    glow.addColorStop(0.18, 'rgba(255, 212, 125, 0.85)');
    glow.addColorStop(0.45, 'rgba(220, 120, 40, 0.35)');
    glow.addColorStop(1, 'rgba(188, 140, 62, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, orbY, orbR * 2.2, 0, TAU);
    ctx.fill();

    // Dissolve champagne bloom from door transition
    if (roomElapsed < 1.5) {
      const bloomFade = 1 - ease(roomElapsed / 1.5);
      ctx.fillStyle = `rgba(255, 228, 182, ${bloomFade})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Three sequential serif lines
    const lines = [
      { text: 'IN A WORLD OF INFINITE CHOICES.', start: 1.2, y: height * 0.22 },
      { text: 'MY FAVOURITE DECISION...', start: 2.6, y: height * 0.295 },
      { text: 'WAS ALWAYS YOU.', start: 4.1, y: height * 0.375 },
    ];
    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      if (roomElapsed < l.start) continue;
      const a = ease((roomElapsed - l.start) / 1.1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `500 ${Math.round(clamp(unit * 0.036, 16, 30))}px "Cormorant Garamond", Georgia, serif`;
      ctx.shadowColor = 'rgba(255, 210, 130, 0.45)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffe4b6';
      ctx.fillText(l.text, cx, l.y);
      ctx.restore();
    }
  }

  function frame(now) {
    if (!running) return;
    const elapsed = (now - startTime) / 1000;

    if (elapsed < T_ROOM) {
      ctx.fillStyle = `rgb(${OBSIDIAN[0]}, ${OBSIDIAN[1]}, ${OBSIDIAN[2]})`;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        const tw = 0.5 + 0.5 * Math.sin(elapsed * 1.4 + s.phase);
        ctx.fillStyle = `rgba(255, 228, 182, ${s.alpha * tw})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
      drawMazeScene(elapsed);
    } else {
      drawSanctuary(elapsed - T_ROOM);
    }

    // Fade out into the Make A Wish cake animation at T_DONE
    if (elapsed >= T_DONE - 1.2) {
      const fade = ease((elapsed - (T_DONE - 1.2)) / 1.2);
      ctx.fillStyle = `rgba(4, 7, 20, ${fade})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (elapsed >= T_DONE) {
      stopArtOfChoosingYou();
      window.dispatchEvent(new CustomEvent('choosing-you-complete'));
      return;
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

  function startArtOfChoosingYou() {
    if (running) return;
    running = true;
    buildMazeAndPath();
    resize();
    canvas.classList.add('visible');
    startTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopArtOfChoosingYou() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    canvas.classList.remove('visible');
  }

  window.addEventListener('resize', () => { if (running) resize(); });
  window.startArtOfChoosingYou = startArtOfChoosingYou;
  window.stopArtOfChoosingYou = stopArtOfChoosingYou;
})();

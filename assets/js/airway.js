/* =========================================================================
   Hero canvas — lungs as a breathing 3D point cloud.
   Anterior view (as in an anatomy atlas): the patient's RIGHT lung is on the
   viewer's LEFT (side = -1), the LEFT lung on the viewer's right (side = +1).
   - Right lung: wider and shorter (liver below), 3 lobes (oblique + horizontal fissure)
   - Left lung: narrower and longer, 2 lobes, cardiac notch + lingula; heart space between
   - Right main bronchus short, wide, steep; left main bronchus longer, narrower, flatter
   - Lobar bronchi (R: upper, middle, lower · L: upper, lingular, lower), then branching
   - Breathing: on inhalation the diaphragm descends and the lungs widen while air
     travels down to the alveoli; on exhalation it travels back up and out
   - The cursor gently pushes nearby points away
   ========================================================================= */
window.Airway = { mount(canvas) {
  if (!canvas) return () => {};
  let alive = true;
  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const helper = document.createElement("canvas").getContext("2d");

  const RADIUS = 60, PUSH = 16;   // small, local: points just slip away from the cursor tip
  const INK = "11,11,12";
  const LEVELS = 6; // depth shading buckets
  const AIR = "rgba(214,120,110,0.7)"; // oxygen / blood tracers: soft red, not black

  let W = 0, H = 0, DPR = 1;
  let U = 0, CX = 0, TY = 0, MIDY = 0, T = 0, carina = { x: 0, y: 0 };
  let lungs = [], leaves = [];
  // point buffers
  let N = 0, PX, PY, PZ, PS, PA, PD; // x, y, z, size, base alpha, appear delay (0..1)
  let particles = [];
  let growStart = null, running = false, visible = true;
  const m = { x: -9999, y: -9999, sx: -9999, sy: -9999, k: 0, inside: false, nx: 0, yaw: 0 };

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // unit coordinates: x relative to the midline, y from the top; both × U
  function lungPath(side) {
    const P = (x, y) => [CX + side * x * U, TY + y * U];
    const p = new Path2D();
    const cv = (a, b, c, d, e, f) => p.bezierCurveTo(...P(a, b), ...P(c, d), ...P(e, f));
    if (side < 0) {
      // right lung: broad, shorter, dome-shaped diaphragm surface
      p.moveTo(...P(0.115, 0.10));
      cv(0.12, 0.03, 0.19, -0.005, 0.245, 0.02);          // apex
      cv(0.36, 0.09, 0.45, 0.36, 0.475, 0.62);             // lateral (costal) surface
      cv(0.49, 0.74, 0.49, 0.82, 0.475, 0.865);            // costophrenic angle
      cv(0.40, 0.79, 0.25, 0.73, 0.115, 0.795);            // diaphragmatic dome
      cv(0.085, 0.62, 0.085, 0.36, 0.115, 0.10);           // mediastinal border
    } else {
      // left lung: narrower, longer, cardiac notch and lingula
      p.moveTo(...P(0.12, 0.11));
      cv(0.125, 0.04, 0.185, 0.005, 0.235, 0.03);         // apex
      cv(0.335, 0.11, 0.41, 0.40, 0.435, 0.66);           // lateral surface
      cv(0.45, 0.79, 0.45, 0.88, 0.43, 0.925);            // costophrenic angle
      cv(0.36, 0.885, 0.27, 0.865, 0.195, 0.905);         // diaphragmatic surface → lingula tip
      cv(0.155, 0.83, 0.245, 0.75, 0.205, 0.625);         // cardiac notch
      cv(0.13, 0.57, 0.10, 0.38, 0.12, 0.11);             // mediastinal border
    }
    p.closePath();
    return p;
  }
  const inLung = (x, y) => lungs.some(l => helper.isPointInPath(l, x, y));
  // half-thickness of the lung volume at (x, y): ellipsoid-ish profile per lung
  function depthAt(x, y) {
    const side = x < CX ? -1 : 1;
    const lx = CX + side * U * (side < 0 ? 0.29 : 0.275), ly = TY + U * (side < 0 ? 0.43 : 0.47);
    const dx = (x - lx) / (U * (side < 0 ? 0.23 : 0.2)), dy = (y - ly) / (U * (side < 0 ? 0.44 : 0.48));
    return T * Math.sqrt(Math.max(0.04, 1 - dx * dx - dy * dy));
  }

  function build() {
    const rand = rng(5);
    const mobile = W < 760;
    const centered = canvas.dataset.layout === "center";
    // CSS decides the layout: absolute canvas = side-by-side hero, otherwise its own band
    const stacked = getComputedStyle(canvas).position !== "absolute";
    if (centered) {
      U = Math.min(W * (mobile ? 0.95 : 0.62), H * 0.94);
      CX = W * 0.5;
      TY = (H - U * 0.98) * 0.5;
    } else {
      // büyük akciğer, sağda, arka planda (yazı solda üstünde durur)
      U = stacked ? Math.min(W * 0.9, H * 0.8) : Math.min(W * 0.6, H * 0.84);
      CX = stacked ? W * 0.5 : W * 0.7;
      TY = stacked ? U * 0.15 : (H - U) * 0.5 + U * 0.15;
    }
    MIDY = TY + U * 0.5;
    T = U * 0.2;
    lungs = [lungPath(-1), lungPath(1)];

    const pts = []; // [x, y, z, size, alpha, delay]
    const add = (x, y, z, s, a, d) => pts.push(x, y, z, s, a, d);

    /* ---- lung volume: jittered grid → even, calm spacing (no clumps or holes) ---- */
    const g = U / (mobile ? 70 : 100);
    for (let y = TY; y < TY + U; y += g) {
      for (let x = CX - U * 0.52; x < CX + U * 0.52; x += g) {
        const px = x + rand() * g, py = y + rand() * g;
        if (!inLung(px, py)) continue;
        const h = depthAt(px, py);
        // front + back surfaces carry the shape; a lighter haze fills the inside
        const surf = rand() < 0.7;
        const z = surf ? (rand() < 0.5 ? -h : h) * (0.92 + rand() * 0.08) : (rand() * 2 - 1) * h * 0.85;
        // fade towards the base so the lungs feel lit from above
        const lit = 1 - Math.max(0, (py - TY) / U - 0.55) * 0.6;
        add(px, py, z, surf ? 1.1 + rand() * 0.5 : 0.85 + rand() * 0.35, (surf ? 0.58 : 0.34) * lit + rand() * 0.14, 0.25 + rand() * 0.6);
      }
    }

    /* ---- lobe fissures (right lung: oblique + horizontal, left lung: oblique) ---- */
    const fissure = (side, a, b, c, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / n, u = 1 - t;
        const fx = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], fy = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1];
        const x = CX + side * fx * U + (rand() - 0.5) * 2, y = TY + fy * U + (rand() - 0.5) * 2;
        if (!inLung(x, y)) continue;
        const h = depthAt(x, y);
        add(x, y, h * 0.3, 1.3, 0.8, 0.45 + t * 0.3);   // shallow, so it stays inside the outline as the lungs turn
      }
    };
    const fn = mobile ? 90 : 150;
    // right oblique: from high on the lateral (costal) border down to the base, near the front-medial corner
    const rOb = [[0.445, 0.25], [0.29, 0.47], [0.175, 0.785]];
    fissure(-1, ...rOb, fn);
    // right horizontal: starts ON the oblique fissure and runs slightly downward to the medial border,
    // cutting off the middle lobe (wedge between the two fissures, front-medial-lower)
    const qb = (t, i) => (1 - t) * (1 - t) * rOb[0][i] + 2 * (1 - t) * t * rOb[1][i] + t * t * rOb[2][i];
    const hx = qb(0.3, 0), hy = qb(0.3, 1);
    fissure(-1, [hx, hy], [0.25, hy + 0.06], [0.1, 0.53], fn * 0.5);
    // left oblique: lateral border high up → base just lateral to the lingula (2 lobes, no horizontal fissure)
    fissure(1, [0.40, 0.26], [0.31, 0.56], [0.205, 0.88], fn);
    // pleural outline: denser points along the lung edges
    lungs.forEach(path => {
      for (let i = 0; i < (mobile ? 700 : 1200); i++) {
        const x = CX + (rand() - 0.5) * U * 1.05, y = TY + rand() * U;
        if (!helper.isPointInPath(path, x, y)) continue;
        // keep only points close to the edge
        let edge = false;
        for (const [ox, oy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) if (!helper.isPointInPath(path, x + ox, y + oy)) { edge = true; break; }
        if (edge) add(x, y, (rand() * 2 - 1) * depthAt(x, y) * 0.3, 1.3 + rand() * 0.5, 0.85, 0.2 + rand() * 0.5);
      }
    });

    /* ---- airway tree ---- */
    leaves = [];
    const segs = [];
    const tw = U * 0.055;
    carina = { x: CX, y: TY + U * 0.27 };
    const trachea = { x1: CX, y1: TY - U * 0.13, z1: 0, x2: carina.x, y2: carina.y, z2: 0, w: tw, depth: 0, parent: null };
    // right main bronchus: short, wide, steep (~25–35°) · left: longer, narrower, flatter (~45–55°)
    const rMain = { x1: CX, y1: carina.y, z1: 0, x2: CX - U * 0.075, y2: TY + U * 0.37, z2: -T * 0.05, w: tw * 0.82, depth: 1, parent: trachea };
    const lMain = { x1: CX, y1: carina.y, z1: 0, x2: CX + U * 0.145, y2: TY + U * 0.385, z2: T * 0.05, w: tw * 0.66, depth: 1, parent: trachea };
    const mains = [rMain, lMain];
    segs.push(trachea, rMain, lMain);
    const maxDepth = mobile ? 7 : 9;          // each level ~doubles the branch count
    function grow(parent, ax, ay, len, w, depth, hub) {
      if (depth > maxDepth || len < 3) { leaves.push(parent); return; }
      const spread = 0.34 + rand() * 0.32, majorLeft = rand() < 0.5;
      let kids = 0;
      for (const side of [-1, 1]) {
        const major = (side < 0) === majorLeft;
        const ang = Math.atan2(ax, ay) + side * spread * (major ? 0.55 : 1.25) + (rand() - 0.5) * 0.2;
        let vx = Math.sin(ang), vy = Math.cos(ang);
        const ox = parent.x2 - hub.x, oy = parent.y2 - hub.y, ol = Math.hypot(ox, oy) || 1;
        vx = vx * 0.8 + (ox / ol) * 0.2; vy = vy * 0.8 + (oy / ol) * 0.2;
        let vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
        const l = len * (major ? 0.86 : 0.7) * (0.9 + rand() * 0.2);
        let ex = parent.x2 + vx * l, ey = parent.y2 + vy * l;
        if (!inLung(ex, ey)) {
          vx = vx * 0.4 + ax * 0.6; vy = vy * 0.4 + ay * 0.6; vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
          ex = parent.x2 + vx * l * 0.7; ey = parent.y2 + vy * l * 0.7;
          if (!inLung(ex, ey)) continue;
        }
        const lim = depthAt(ex, ey) * 0.8;
        const ez = Math.max(-lim, Math.min(lim, parent.z2 + (rand() - 0.5) * l * 0.9));
        const s = { x1: parent.x2, y1: parent.y2, z1: parent.z2, x2: ex, y2: ey, z2: ez, w: Math.max(0.5, w * (major ? 0.82 : 0.62)), depth, parent };
        segs.push(s); kids++;
        grow(s, vx, vy, l, s.w, depth + 1, hub);
      }
      if (!kids) leaves.push(parent);
    }
    // lobar bronchi: [parent, direction (screen x, y), length, width, z drift]
    const lobar = (parent, dx, dy, len, w, dz) => {
      const l = Math.hypot(dx, dy); dx /= l; dy /= l;
      const s = { x1: parent.x2, y1: parent.y2, z1: parent.z2, x2: parent.x2 + dx * len, y2: parent.y2 + dy * len, z2: parent.z2 + dz, w, depth: 2, parent };
      segs.push(s);
      return { s, dx, dy };
    };
    const go = ({ s, dx, dy }, len, spread) => grow(s, dx, dy, len, s.w, 3, { x: s.x1 - dx * U * spread, y: s.y1 - dy * U * spread });
    // right lung: upper lobe bronchus leaves almost at once; intermediate bronchus → middle + lower
    const rUpper = lobar(rMain, -0.75, -0.66, U * 0.05, rMain.w * 0.62, -T * 0.05);
    const rInter = lobar(rMain, -0.12, 1, U * 0.07, rMain.w * 0.78, 0);
    const rMiddle = lobar(rInter.s, -0.82, 0.57, U * 0.05, rMain.w * 0.5, T * 0.12);
    const rLower = lobar(rInter.s, -0.18, 1, U * 0.07, rMain.w * 0.66, -T * 0.06);
    go(rUpper, U * 0.075, 0.12); go(rMiddle, U * 0.07, 0.1); go(rLower, U * 0.1, 0.12);
    // left lung: upper division, lingula, lower lobe
    const lUpper = lobar(lMain, 0.55, -0.83, U * 0.055, lMain.w * 0.68, -T * 0.04);
    const lLing = lobar(lMain, 0.62, 0.78, U * 0.06, lMain.w * 0.5, T * 0.14);
    const lLower = lobar(lMain, 0.2, 1, U * 0.08, lMain.w * 0.72, -T * 0.06);
    go(lUpper, U * 0.075, 0.12); go(lLing, U * 0.06, 0.1); go(lLower, U * 0.1, 0.12);

    // sample every segment as a tubular shell of points
    segs.forEach(s => {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const ring = s.depth <= 1;                       // trachea / main bronchi: C-shaped cartilage rings
      const step = ring ? Math.max(2.2, s.w * 0.28) : Math.max(1.8, 2.6 - s.w * 0.1);
      const around = Math.max(1, Math.round(s.w / (ring ? 1.5 : 2.2)));
      const delay = 0.02 + (s.depth / (maxDepth + 1)) * 0.55;
      const fine = Math.max(0.45, 1 - s.depth * 0.06);   // finer branches fade a little
      for (let d = 0; d <= len; d += step) {
        const t = d / len, cx = s.x1 + dx * t, cy = s.y1 + dy * t, cz = s.z1 + (s.z2 - s.z1) * t;
        const isRing = ring && Math.floor(d / (s.w * 0.55)) % 2 === 0;
        const k = around === 1 ? 1 : around + (isRing ? 2 : 0);
        for (let j = 0; j < k; j++) {
          const phi = k === 1 ? 0 : (j / k) * Math.PI * 2 + rand() * 0.3;
          const r = s.w * 0.5;
          add(cx + nx * Math.cos(phi) * r, cy + ny * Math.cos(phi) * r, cz + Math.sin(phi) * r,
            ring ? 1.5 : 1.25, (isRing ? 0.9 : 0.7) * fine, delay + rand() * 0.04);
        }
      }
    });

    // alveolar clusters at terminal bronchioles
    leaves.forEach(s => {
      for (let i = 0; i < 5; i++) {
        const a = rand() * Math.PI * 2, b = rand() * Math.PI, d = 2 + rand() * 4.5;
        add(s.x2 + Math.cos(a) * Math.sin(b) * d, s.y2 + Math.sin(a) * Math.sin(b) * d, s.z2 + Math.cos(b) * d,
          1.1 + rand() * 0.6, 0.45, 0.7 + rand() * 0.25);
      }
    });

    N = pts.length / 6;
    PX = new Float32Array(N); PY = new Float32Array(N); PZ = new Float32Array(N);
    PS = new Float32Array(N); PA = new Float32Array(N); PD = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      PX[i] = pts[i * 6]; PY[i] = pts[i * 6 + 1]; PZ[i] = pts[i * 6 + 2];
      PS[i] = pts[i * 6 + 3]; PA[i] = pts[i * 6 + 4]; PD[i] = pts[i * 6 + 5];
    }

    const count = reduced ? 0 : mobile ? 50 : 110;
    // preallocated draw buffers (no per-frame garbage)
    bucketBuf = Array.from({ length: LEVELS }, () => new Float32Array(N * 3));
    particles = Array.from({ length: count }, spawn);
  }

  // an air tracer follows one route trachea → terminal bronchiole
  function spawn() {
    const path = [];
    for (let s = leaves[(Math.random() * leaves.length) | 0]; s; s = s.parent) path.push(s);
    path.reverse();
    const cum = [0];
    for (const s of path) cum.push(cum[cum.length - 1] + Math.hypot(s.x2 - s.x1, s.y2 - s.y1, s.z2 - s.z1));
    // lag: tracers enter one after another; reach: how deep this one gets
    return { path, cum, lag: Math.random() * 1.4, reach: 0.6 + Math.random() * 0.4 };
  }

  // breathing cycle (5 s): inhale 2 s, exhale 3 s → lung volume 0…1, smooth
  const CYCLE = 5, INHALE = 2;
  function volume(t) {
    const c = t % CYCLE;
    return c < INHALE ? (1 - Math.cos(Math.PI * c / INHALE)) / 2 : (1 + Math.cos(Math.PI * (c - INHALE) / (CYCLE - INHALE))) / 2;
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
  }

  // world (x, y, z) → screen, with breathing, yaw rotation, perspective and mouse push
  let V = 0, COS = 1, SIN = 0, PERSP = 1;
  const o = { x: 0, y: 0, z: 0, f: 1, n: 0 };
  function project(x, y, z) {
    // inhalation: the diaphragm pulls the bases down, the chest widens a little
    if (y > carina.y) y += (y - carina.y) * 0.055 * V;
    x = CX + (x - CX) * (1 + 0.03 * V); z *= 1 + 0.03 * V;
    const rx = x - CX;
    const X = rx * COS + z * SIN, Z = -rx * SIN + z * COS;
    const f = PERSP / (PERSP - Z);
    let sx = CX + X * f, sy = MIDY + (y - MIDY) * f, n = 0;
    if (m.k > 0.001) {
      const dx = sx - m.sx, dy = sy - m.sy, d2 = dx * dx + dy * dy;
      if (d2 < RADIUS * RADIUS) {
        const d = Math.sqrt(d2) || 0.01;
        n = 1 - d / RADIUS;
        const push = n * n * PUSH * m.k;
        sx += (dx / d) * push; sy += (dy / d) * push;
        n *= m.k;
      }
    }
    o.x = sx; o.y = sy; o.z = Z; o.f = f; o.n = n;
    return o;
  }

  let bucketBuf = [];
  const bucketLen = new Int32Array(LEVELS);
  const fills = Array.from({ length: LEVELS }, (_, b) => `rgba(${INK},${((b + 0.8) / LEVELS).toFixed(3)})`);

  // adaptive frame rate: if frames are slow, draw every other frame (≈30 fps)
  let lastNow = 0, avg = 16, skip = false, odd = false, lastCycle = -1;
  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    const dt = lastNow ? now - lastNow : 16; lastNow = now;
    avg = avg * 0.95 + Math.min(dt, 100) * 0.05;
    if (avg > 24) skip = true; else if (avg < 15) skip = false;
    odd = !odd;
    if (skip && odd) return;
    if (growStart === null) growStart = now;
    const t = now / 1000;
    const grow = reduced ? 1 : Math.min(1, (now - growStart) / 3200);
    V = reduced ? 0 : volume(t);
    const cycle = Math.floor(t / CYCLE);

    // fast, snappy follow (was 0.15 / 0.06 / 0.04)
    m.sx += (m.x - m.sx) * 0.45; m.sy += (m.y - m.sy) * 0.45;
    m.k += ((m.inside ? 1 : 0) - m.k) * 0.2;
    const targetYaw = reduced ? 0 : Math.sin(t * 0.18) * 0.1;   // calm sway
    m.yaw += (targetYaw - m.yaw) * 0.12;
    COS = Math.cos(m.yaw); SIN = Math.sin(m.yaw);
    PERSP = U * 2.4;

    bucketLen.fill(0);
    for (let i = 0; i < N; i++) {
      const appear = (grow - PD[i]) / 0.18;
      if (appear <= 0) continue;
      const p = project(PX[i], PY[i], PZ[i]);
      const depth = Math.max(-1, Math.min(1, p.z / T));           // -1 back … 1 front
      const a = PA[i] * (0.45 + 0.55 * (depth + 1) / 2) * Math.min(1, appear);
      // near points are larger, far points smaller
      const size = PS[i] * p.f * (1.05 + 0.45 * (depth + 1) / 2);
      const lvl = Math.min(LEVELS - 1, Math.max(0, Math.floor(a * LEVELS)));
      const buf = bucketBuf[lvl]; let k = bucketLen[lvl];
      buf[k] = p.x - size / 2; buf[k + 1] = p.y - size / 2; buf[k + 2] = size;
      bucketLen[lvl] = k + 3;
    }

    ctx.clearRect(0, 0, W, H);
    // one path + one fill per shade level is far cheaper than one draw call per point
    for (let b = 0; b < LEVELS; b++) {
      const buf = bucketBuf[b], len = bucketLen[b]; if (!len) continue;
      ctx.beginPath();
      for (let j = 0; j < len; j += 3) ctx.rect(buf[j], buf[j + 1], buf[j + 2], buf[j + 2]);
      ctx.fillStyle = fills[b]; ctx.fill();
    }

    // air: tracers travel down to the alveoli while inhaling, back up and out while exhaling
    if (grow > 0.6 && particles.length) {
      if (cycle !== lastCycle) { lastCycle = cycle; particles = particles.map(spawn); }   // fresh air each breath
      ctx.beginPath();
      for (const q of particles) {
        const prog = V * (1 + q.lag) - q.lag;          // <0: still outside the body
        if (prog <= 0) continue;
        const total = q.cum[q.cum.length - 1], d = prog * q.reach * total;
        let k = 0; while (k < q.path.length - 1 && q.cum[k + 1] < d) k++;
        const s = q.path[k], f = Math.min(1, (d - q.cum[k]) / ((q.cum[k + 1] - q.cum[k]) || 1));
        const p = project(s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f, s.z1 + (s.z2 - s.z1) * f);
        ctx.rect(p.x - 1.4, p.y - 1.4, 2.8, 2.8);
      }
      ctx.fillStyle = AIR; ctx.fill();
    }
  }

  const hero = canvas.parentElement;
  const onMove = e => {
    const r = canvas.getBoundingClientRect();
    m.x = e.clientX - r.left; m.y = e.clientY - r.top;
    if (!m.inside) { m.sx = m.x; m.sy = m.y; }
    m.inside = true;
    m.nx = (e.clientX - r.left) / r.width * 2 - 1;
  };
  const onLeave = () => (m.inside = false);
  hero.addEventListener("pointermove", onMove);
  hero.addEventListener("pointerleave", onLeave);

  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(canvas);
  let rt;
  const onResize = () => { clearTimeout(rt); rt = setTimeout(resize, 150); };
  addEventListener("resize", onResize);

  resize();
  running = true; growStart = null;
  requestAnimationFrame(frame);

  // unmount (called when navigating away)
  return () => {
    alive = false;
    io.disconnect();
    removeEventListener("resize", onResize);
    hero.removeEventListener("pointermove", onMove);
    hero.removeEventListener("pointerleave", onLeave);
  };
} };

/* =========================================================================
   Hero canvas — lungs as a breathing 3D point cloud.
   - Lung volume (right: 3 lobes, left: 2 lobes + cardiac notch) sampled as points
   - Trachea + bronchial tree sampled as tubular point shells, alveolar point clusters
   - Slow 3D sway; the mouse turns the cloud and pushes nearby points away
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
    p.moveTo(...P(0.10, 0.12));
    cv(0.15, 0.01, 0.27, 0.03, 0.32, 0.16);
    cv(0.42, 0.36, 0.50, 0.62, 0.48, 0.86);
    cv(0.47, 0.95, 0.40, 0.985, 0.32, 0.945);
    if (side < 0) {
      cv(0.24, 0.885, 0.14, 0.865, 0.07, 0.90);
      cv(0.05, 0.70, 0.06, 0.40, 0.10, 0.12);
    } else {
      cv(0.27, 0.91, 0.21, 0.89, 0.165, 0.90);
      cv(0.13, 0.82, 0.24, 0.74, 0.15, 0.62);
      cv(0.10, 0.55, 0.065, 0.42, 0.10, 0.12);
    }
    p.closePath();
    return p;
  }
  const inLung = (x, y) => lungs.some(l => helper.isPointInPath(l, x, y));
  // half-thickness of the lung volume at (x, y): ellipsoid-ish profile per lung
  function depthAt(x, y) {
    const side = x < CX ? -1 : 1;
    const lx = CX + side * U * 0.27, ly = TY + U * 0.53;
    const dx = (x - lx) / (U * 0.24), dy = (y - ly) / (U * 0.47);
    return T * Math.sqrt(Math.max(0.04, 1 - dx * dx - dy * dy));
  }

  function build() {
    const rand = rng(5);
    const mobile = W < 760;
    const centered = canvas.dataset.layout === "center";
    if (centered) {
      U = Math.min(W * (mobile ? 0.95 : 0.62), H * 0.94);
      CX = W * 0.5;
      TY = (H - U * 0.98) * 0.5;
    } else {
      // büyük akciğer, sağda, arka planda (yazı solda üstünde durur)
      U = mobile ? Math.min(W * 1.05, H * 0.6) : Math.min(W * 0.6, H * 0.88);
      CX = mobile ? W * 0.5 : W * 0.7;
      TY = mobile ? H * 0.06 : (H - U) * 0.5 + U * 0.1;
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
        add(x, y, (rand() < 0.5 ? -h : h) * 0.96, 1.3, 0.85, 0.45 + t * 0.3);
      }
    };
    const fn = mobile ? 90 : 150;
    fissure(-1, [0.42, 0.27], [0.33, 0.55], [0.21, 0.88], fn);
    fissure(-1, [0.355, 0.53], [0.42, 0.50], [0.475, 0.52], fn * 0.4);
    fissure(1, [0.40, 0.25], [0.32, 0.55], [0.24, 0.90], fn);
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
    const tw = U * 0.06;
    carina = { x: CX, y: TY + U * 0.30 };
    const trachea = { x1: CX, y1: TY - U * 0.07, z1: 0, x2: carina.x, y2: carina.y, z2: 0, w: tw, depth: 0, parent: null };
    const hil = [{ x: CX - U * 0.14, y: TY + U * 0.42 }, { x: CX + U * 0.17, y: TY + U * 0.40 }];
    const mains = hil.map((h, i) => ({ x1: carina.x, y1: carina.y, z1: 0, x2: h.x, y2: h.y, z2: (i ? 1 : -1) * T * 0.08, w: tw * 0.78, depth: 1, parent: trachea }));
    segs.push(trachea, ...mains);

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
    mains.forEach((s, i) => {
      const dx = s.x2 - s.x1, l = Math.hypot(dx, s.y2 - s.y1);
      grow(s, (i ? 1 : -1) * 0.35, -0.94, U * 0.07, s.w * 0.75, 2, { x: s.x2, y: s.y2 + U * 0.1 });
      grow(s, dx / l * 0.4, 0.92, U * 0.12, s.w * 0.95, 2, { x: s.x2, y: s.y2 - U * 0.05 });
    });

    // sample every segment as a tubular shell of points
    segs.forEach(s => {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const ring = s.depth <= 1;                       // trachea / main bronchi: cartilage rings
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

    const count = reduced ? 0 : mobile ? 40 : 90;
    // preallocated draw buffers (no per-frame garbage)
    bucketBuf = Array.from({ length: LEVELS }, () => new Float32Array(N * 3));
    particles = Array.from({ length: count }, () => spawn(true));
  }

  function spawn(randomStart) {
    const path = [];
    for (let s = leaves[(Math.random() * leaves.length) | 0]; s; s = s.parent) path.push(s);
    path.reverse();
    return { path, t: randomStart ? Math.random() * path.length : 0, speed: 0.02 + Math.random() * 0.025 };
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
  }

  // world (x, y, z) → screen, with breathing, yaw rotation, perspective and mouse push
  let S = 1, COS = 1, SIN = 0, PERSP = 1;
  const o = { x: 0, y: 0, z: 0, f: 1, n: 0 };
  function project(x, y, z) {
    x = carina.x + (x - carina.x) * S; y = carina.y + (y - carina.y) * S; z *= S;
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
  let lastNow = 0, avg = 16, skip = false, odd = false;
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
    const breath = Math.sin((t / 5) * Math.PI * 2);

    // fast, snappy follow (was 0.15 / 0.06 / 0.04)
    m.sx += (m.x - m.sx) * 0.45; m.sy += (m.y - m.sy) * 0.45;
    m.k += ((m.inside ? 1 : 0) - m.k) * 0.2;
    const targetYaw = reduced ? 0 : Math.sin(t * 0.18) * 0.22;
    m.yaw += (targetYaw - m.yaw) * 0.12;
    COS = Math.cos(m.yaw); SIN = Math.sin(m.yaw);
    S = 1 + breath * 0.022;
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

    // inhaled air: brighter points travelling down the airways
    if (grow > 0.6) {
      const flow = (0.45 + (breath + 1) * 0.6) * (skip ? 2 : 1);   // keep speed when running at 30 fps
      ctx.beginPath();
      for (let i = 0; i < particles.length; i++) {
        let q = particles[i];
        q.t += q.speed * flow;
        if (q.t >= q.path.length) particles[i] = q = spawn(false);
        const s = q.path[Math.floor(q.t)]; if (!s) continue;
        const f = q.t - Math.floor(q.t);
        const p = project(s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f, s.z1 + (s.z2 - s.z1) * f);
        ctx.rect(p.x - 1.4, p.y - 1.4, 2.8, 2.8);
      }
      ctx.fillStyle = fills[LEVELS - 1]; ctx.fill();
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

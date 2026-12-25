/* Peony Christmas card: every dot position is a pure function of scroll progress. */
(function () {
  'use strict';

  /* ---------- helpers ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function ease(t) { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function ramp(stops, t) {
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
        return [mix(a[1][0], b[1][0], k), mix(a[1][1], b[1][1], k), mix(a[1][2], b[1][2], k)];
      }
    }
    return stops[stops.length - 1][1];
  }

  var SNOW = hex('#fbfdff'), BLUSH = hex('#ffeef0'), PINK = hex('#f3a6cf'), HOT = hex('#ee70b4'),
      DEEP = hex('#b01c68'), ICE = hex('#c4e0f0');
  var PALETTE = {
    hot:   [[0, DEEP], [0.16, DEEP], [0.44, HOT], [0.78, PINK], [1, BLUSH]],
    mid:   [[0, DEEP], [0.09, DEEP], [0.27, HOT], [0.54, PINK], [0.92, BLUSH], [1, BLUSH]],
    blush: [[0, DEEP], [0.04, DEEP], [0.16, HOT], [0.40, PINK], [0.76, BLUSH], [0.93, BLUSH], [1, SNOW]]
  };
  var LEAF = [[0, hex('#2f6b45')], [0.45, hex('#4f9455')], [0.8, hex('#86bd6a')], [1, hex('#bfe08e')]];

  /* ---------- arrangement, in bouquet units (about 580 x 760) ---------- */
  var BLOOMS = [ // x, y, radius, depth, palette, opening order
    { x: -166, y: -270, r: 104, z: -30, c: 'hot', o: 5 },
    { x: -216, y: -146, r: 80, z: 0, c: 'hot', o: 8 },
    { x: -70, y: -184, r: 84, z: 50, c: 'hot', o: 1 },
    { x: 106, y: -318, r: 100, z: -70, c: 'blush', o: 9 },
    { x: 18, y: -270, r: 72, z: -20, c: 'mid', o: 6 },
    { x: 112, y: -214, r: 86, z: 30, c: 'blush', o: 3 },
    { x: 38, y: -70, r: 112, z: 100, c: 'blush', o: 0 },
    { x: 222, y: -160, r: 92, z: -10, c: 'mid', o: 7 },
    { x: 172, y: -52, r: 90, z: 40, c: 'mid', o: 4 },
    { x: -114, y: -38, r: 92, z: 40, c: 'blush', o: 2 }
  ];
  var VASE = { l: -84, r: 84, top: 78, bot: 352, water: 150, ry: 11 };
  var BOX = { x0: -300, x1: 318, y0: -422, y1: 368 };
  var GW = BOX.x1 - BOX.x0, GH = BOX.y1 - BOX.y0;

  /* ---------- small z-buffer rasteriser ---------- */
  function makeBuffer() {
    var n = GW * GH;
    return { z: new Float32Array(n).fill(-1e9), id: new Int32Array(n), u: new Float32Array(n), v: new Float32Array(n), n: new Float32Array(n) };
  }
  function tri(B, a, b, c, id, light) {
    var ax = a[0] - BOX.x0, ay = a[1] - BOX.y0, bx = b[0] - BOX.x0, by = b[1] - BOX.y0, cx = c[0] - BOX.x0, cy = c[1] - BOX.y0;
    var d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-6) return;
    var x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(GW - 1, Math.floor(Math.max(ax, bx, cx)));
    var y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(GH - 1, Math.floor(Math.max(ay, by, cy)));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var l0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      var l1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      var l2 = 1 - l0 - l1;
      if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
      var z = l0 * a[2] + l1 * b[2] + l2 * c[2], i = y * GW + x;
      if (z > B.z[i]) {
        B.z[i] = z; B.id[i] = id;
        B.u[i] = l0 * a[3] + l1 * b[3] + l2 * c[3];
        B.v[i] = l0 * a[4] + l1 * b[4] + l2 * c[4];
        B.n[i] = light;
      }
    }
  }
  function mesh(B, pts, nu, nv, id, both) {
    for (var j = 0; j < nv - 1; j++) for (var i = 0; i < nu - 1; i++) {
      var a = pts[j * nu + i], b = pts[j * nu + i + 1], c = pts[(j + 1) * nu + i], d = pts[(j + 1) * nu + i + 1];
      var ex = d[0] - a[0], ey = d[1] - a[1], ez = d[2] - a[2], fx = c[0] - b[0], fy = c[1] - b[1], fz = c[2] - b[2];
      var nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = Math.hypot(nx, ny, nz) || 1;
      var s = nz < 0 ? -1 / l : 1 / l;
      var lam = clamp((nx * -0.38 + ny * -0.62 + nz * 0.68) * s, 0, 1);
      tri(B, a, b, c, id, lam); tri(B, b, d, c, id, lam);
    }
  }

  /* ---------- one peony: 5 rings of cupped, ruffled petals wrapped into a ball ---------- */
  // count, shell radius, tip latitude (deg), half width (rad), ruffle, flare
  var RINGS = [
    [5, 0.97, 4, 0.92, 0.060, 0.13],
    [5, 0.94, 30, 0.88, 0.055, 0.04],
    [6, 0.84, 49, 0.78, 0.070, 0.04],
    [6, 0.68, 62, 0.78, 0.100, 0.08],
    [5, 0.45, 74, 0.92, 0.150, 0.14],
    [3, 0.36, 96, 1.10, 0.120, 0.05] // the tight heart, counted with the fifth ring
  ];
  function bloom(B, k, b) {
    var R = rng(977 + k * 131), out = Math.hypot(b.x, b.y + 190) || 1;
    var tilt = 0.30 + 0.34 * Math.min(1, out / 200);
    var ax = (b.x / out) * tilt, ay = ((b.y + 190) / out) * tilt * 0.8 - 0.16;
    var L = Math.hypot(ax, ay, 1), Z = [ax / L, ay / L, 1 / L];
    var X = [Z[2], 0, -Z[0]], xl = Math.hypot(X[0], X[2]); X = [X[0] / xl, 0, X[2] / xl];
    var Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
    var NU = 25, NV = 21, p = 0, twist = R() * 6.28;
    for (var r = 0; r < 6; r++) {
      var g = RINGS[r];
      for (var i = 0; i < g[0]; i++, p++) {
        var phi = twist + r * 0.47 + (i + (R() - 0.5) * 0.34) / g[0] * 6.2832;
        var tip = (g[2] + (R() - 0.5) * (8 + r * 5)) * Math.PI / 180;
        var W = g[3] * (0.9 + R() * 0.25), sh = g[1] * (0.97 + R() * 0.06) + (i % 2 ? 0.022 : -0.012);
        var f1 = 3 + R() * 2.5, f2 = 7 + R() * 4, q1 = R() * 6.28, q2 = R() * 6.28, notch = R() * 0.10, skew = (R() - 0.5) * 0.25;
        var pts = [];
        for (var jv = 0; jv < NV; jv++) for (var iu = 0; iu < NU; iu++) {
          var u = iu / (NU - 1) * 2 - 1, v = jv / (NV - 1);
          var au = Math.abs(u);
          var ruf = Math.sin(u * f1 + q1) * 0.6 + Math.sin(u * f2 + q2) * 0.4;
          var edge = 1 - 0.30 * Math.pow(au, 3.2) - notch * Math.exp(-u * u * 40) + ruf * g[4] * 0.55 + skew * u * 0.4;
          var lat = mix(-1.35, tip, v * edge);
          var wide = W * (0.35 + 0.65 * Math.sin(Math.min(1, v * 1.25) * Math.PI / 2));
          var az = phi + u * wide + ruf * g[4] * 0.25 * v;
          var rad = sh * (1 + g[5] * Math.pow(v, 5) + ruf * g[4] * Math.pow(v, 3) * 0.7 - 0.045 * u * u * (1 - v) + 0.035 * u * u * v);
          var cr = Math.cos(lat) * rad, px = Math.cos(az) * cr, py = Math.sin(az) * cr, pz = Math.sin(lat) * rad * 0.94;
          pts.push([
            b.x + b.r * (X[0] * px + Y[0] * py + Z[0] * pz),
            b.y + b.r * (X[1] * px + Y[1] * py + Z[1] * pz),
            b.z + b.r * (X[2] * px + Y[2] * py + Z[2] * pz), u, v
          ]);
        }
        mesh(B, pts, NU, NV, 1 + k * 64 + p, true);
      }
    }
    b.ringOf = function (q) { var s = 0; for (var r = 0; r < 5; r++) { s += RINGS[r][0]; if (q < s) return r; } return 4; };
  }

  /* ---------- stems and leaves ---------- */
  function stemCurve(b, k) {
    var nk = clamp(b.x * 0.26, -58, 58) + ((k * 37) % 11 - 5) * 3;
    var bx = clamp(-b.x * 0.32 + ((k * 53) % 13 - 6) * 7, -68, 68), by = 338 - ((k * 29) % 7) * 3;
    var P = [b.x, b.y + b.r * 0.3], N = [nk, 84], E = [bx, by];
    var T = [(E[0] - P[0]) * 0.42, 190];
    return function (t) {
      var A = P, C = N, m0, m1, s, h;
      if (t < 0.42) { s = t / 0.42; m0 = [-b.x * 0.15, 150]; m1 = T; }
      else { s = (t - 0.42) / 0.58; A = N; C = E; m0 = T; m1 = [(E[0] - N[0]) * 1.0, 250]; }
      h = s * s;
      var s3 = h * s, a = 2 * s3 - 3 * h + 1, c = s3 - 2 * h + s, d = -2 * s3 + 3 * h, e = s3 - h;
      return [a * A[0] + c * m0[0] + d * C[0] + e * m1[0], a * A[1] + c * m0[1] + d * C[1] + e * m1[1]];
    };
  }
  var LEAVES = [ // base, control, tip, half width, depth
    [[-20, 92], [-62, 40], [-138, 92], 17, -120],
    [[-10, 70], [-30, 20], [-52, 74], 17, -60],
    [[22, 96], [64, 40], [112, 112], 21, 20],
    [[34, 88], [86, 24], [150, 66], 19, -40],
    [[4, 82], [10, 40], [20, 100], 15, -50],
    [[44, 82], [78, 96], [62, 196], 21, 130],
    [[-36, 80], [-84, 26], [-168, 48], 15, -130],
    [[-40, -100], [-150, -90], [-172, -76], 18, -140],
    [[130, -130], [150, -120], [176, -132], 20, -140],
    [[96, 70], [150, 30], [206, 50], 15, -130]
  ];
  function leaf(B, k, l) {
    var NU = 9, NV = 26, pts = [];
    for (var j = 0; j < NV; j++) {
      var t = j / (NV - 1), m = 1 - t;
      var x = m * m * l[0][0] + 2 * m * t * l[1][0] + t * t * l[2][0], y = m * m * l[0][1] + 2 * m * t * l[1][1] + t * t * l[2][1];
      var dx = 2 * m * (l[1][0] - l[0][0]) + 2 * t * (l[2][0] - l[1][0]), dy = 2 * m * (l[1][1] - l[0][1]) + 2 * t * (l[2][1] - l[1][1]), dl = Math.hypot(dx, dy) || 1;
      var w = l[3] * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85);
      for (var i = 0; i < NU; i++) { var u = i / (NU - 1) * 2 - 1; pts.push([x - dy / dl * w * u, y + dx / dl * w * u, l[4], u, t]); }
    }
    mesh(B, pts, NU, NV, 2000 + k);
  }

  /* ---------- turn the picture into evenly spaced dots ---------- */
  var cachedBuffer = null;
  function scene() {
    if (cachedBuffer) return cachedBuffer;
    var B = makeBuffer(), k;
    for (k = 0; k < BLOOMS.length; k++) bloom(B, k, BLOOMS[k]);
    for (k = 0; k < LEAVES.length; k++) leaf(B, k, LEAVES[k]);
    var curves = BLOOMS.map(function (b, i) { return stemCurve(b, i); });
    curves.forEach(function (c, i) {
      var pts = [], n = 60;
      for (var j = 0; j < n; j++) {
        var t = j / (n - 1), p = c(t), q = c(Math.min(1, t + 0.01)), o = c(Math.max(0, t - 0.01));
        var dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
        for (var s = -1; s <= 1; s += 2) pts.push([p[0] - dy / l * 7 * s, p[1] + dx / l * 7 * s, -100 + ((i * 7) % 10) * 8, s, t]);
      }
      mesh(B, pts, 2, n, 3000 + i);
    });
    // visible v range of each petal, so every petal runs from a dark base to a bright rim
    var lo = {}, hi = {}, area = 0, i, id;
    for (i = 0; i < B.id.length; i++) {
      id = B.id[i]; if (!id || id >= 2000) continue; area++;
      var key = id * 8 + Math.min(7, Math.floor((B.u[i] + 1) * 4)), v = B.v[i];
      if (!(lo[key] < v)) lo[key] = v; if (!(hi[key] > v)) hi[key] = v;
    }
    cachedBuffer = { B: B, lo: lo, hi: hi, curves: curves, area: area };
    return cachedBuffer;
  }

  function petalShade(S, gx, gy) {
    var B = S.B, i = gy * GW + gx, id = B.id[i], u = B.u[i], v = B.v[i];
    var key = id * 8 + Math.min(7, Math.floor((u + 1) * 4));
    var lo = S.lo[key], hi = Math.max(S.hi[key], lo + 0.12);
    var vv = clamp((v - lo) / (hi - lo), 0, 1);
    vv = mix(vv, v, 0.25);
    // creases: anything tucked close behind a nearer petal gets dark
    var occ = 0, z = B.z[i];
    for (var a = 0; a < 8; a++) for (var q = 3; q <= 9; q += 3) {
      var x = gx + Math.round(Math.cos(a * 0.785) * q), y = gy + Math.round(Math.sin(a * 0.785) * q);
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      var j = y * GW + x;
      if (B.id[j] && B.id[j] !== id && B.z[j] > z + 1.5) occ += (12 - q) / 9 * Math.min(1, (B.z[j] - z) / 9);
    }
    occ = Math.min(1, Math.max(0, occ - 0.9) / 5.6);
    // a soft shadow where one bloom sits behind another, and round-ball shading across each bloom
    var kb = (id - 1) >> 6, gap = 0, b = BLOOMS[kb];
    for (a = 0; a < 12; a++) for (q = 5; q <= 17; q += 6) {
      x = gx + Math.round(Math.cos(a * 0.5236) * q); y = gy + Math.round(Math.sin(a * 0.5236) * q);
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      j = B.id[y * GW + x]; if (j && j < 2000 && ((j - 1) >> 6) !== kb && BLOOMS[(j - 1) >> 6].z > b.z) gap += (22 - q) / 17;
    }
    gap = Math.min(1, gap / 9);
    var bx = (gx + BOX.x0 - b.x) / b.r, by = (gy + BOX.y0 - b.y) / b.r, ball = 0.06 - 0.17 * (bx * 0.45 + by * 0.75) - 0.16 * Math.pow(Math.min(1.1, bx * bx + by * by), 2);
    var rim = smooth(0.62, 1, vv);
    var s = 0.24 + 0.46 * vv + 0.20 * rim + 0.26 * (B.n[i] - 0.40) - 0.46 * occ - 0.38 * gap + ball;
    s += 0.035 * Math.sin(u * 17 + id);
    return clamp(s, 0, 1);
  }

  function build(spacingUnits) {
    var S = scene(), B = S.B, R = rng(20261225), out = [], h = spacingUnits, per = BLOOMS.map(function () { return []; });
    var row = 0, i, k;
    for (var y = BOX.y0; y < BOX.y1; y += h * 0.866, row++) for (var x = BOX.x0 + (row % 2) * h / 2; x < BOX.x1; x += h) {
      var px = x + (R() - 0.5) * h * 0.42, py = y + (R() - 0.5) * h * 0.42;
      var gx = Math.round(px - BOX.x0), gy = Math.round(py - BOX.y0);
      if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
      i = gy * GW + gx; var id = B.id[i];
      if (!id || id >= 3000) continue;
      if (id >= 2000) {
        var u = B.u[i], t = B.v[i], s = 0.62 - 0.35 * Math.abs(u) + (u < 0 ? 0.12 : -0.16) + (Math.abs(u) < 0.16 ? 0.35 : 0) + 0.06 * Math.sin((t * 9 - Math.abs(u) * 2) * 6.28);
        s = clamp(s, 0, 1);
        out.push([px, py, 2, 0.35 + 0.5 * t + R() * 0.1, 0, 0, 0, 0, 0, 0, 0, 0, R(), R(), R(), R()].concat(ramp(LEAF, s), 0.62 + 0.30 * s));
      } else {
        k = (id - 1) >> 6; var b = BLOOMS[k], sh = 0, m = 0, q = Math.max(1, Math.round(h * 0.34));
        for (var e = 0; e < 5; e++) {
          var ex = clamp(gx + [0, q, -q, 0, 0][e], 0, GW - 1), ey = clamp(gy + [0, 0, 0, q, -q][e], 0, GH - 1);
          if (B.id[ey * GW + ex] === id) { sh += petalShade(S, ex, ey); m++; }
        }
        sh /= m;
        per[k].push({ x: px, y: py, s: sh, ring: b.ringOf((id - 1) & 63) });
      }
    }
    // snowballs: same dots, spread over a sphere, matched row by row so they slide a short way into the petals
    var order = BLOOMS.map(function (b, i) { return i; }).sort(function (a, b) { return BLOOMS[a].z - BLOOMS[b].z; });
    order.forEach(function (k) {
      var b = BLOOMS[k], list = per[k], n = list.length, sp = [];
      var full = 0.9069 * 4 * b.r * b.r / (h * h);
      var br = b.r * 0.76 * clamp(Math.sqrt(n / full) * 1.08, 0.74, 1);
      for (i = 0; i < n; i++) {
        var zz = 1 - 2 * (i + 0.5) / n, ph = i * 2.399963, rr = Math.sqrt(1 - zz * zz);
        // packed snow, not a golf ball: loosened spacing and a slightly lumpy surface
        var jx = (R() - 0.5) * 0.085, jy = (R() - 0.5) * 0.085, X = Math.cos(ph) * rr + jx, Y0 = zz + jy, Q = Math.sin(ph) * rr + (R() - 0.5) * 0.085;
        var ln = Math.hypot(X, Y0, Q) || 1, lump = (1 + 0.022 * Math.sin(X * 5 + k) + 0.022 * Math.sin(Y0 * 6 + k * 2) + 0.02 * Math.sin(Q * 7) + (R() - 0.5) * 0.05 + (R() < 0.03 ? 0.05 * R() : 0)) / ln;
        sp.push([X * lump, Y0 * lump, Q * lump]);
      }
      var rows = Math.max(1, Math.round(Math.sqrt(n)));
      function grid(arr, fx, fy) {
        arr.sort(function (p, q) { return fy(p) - fy(q); });
        var res = [], w = Math.ceil(n / rows);
        for (var c = 0; c < n; c += w) res = res.concat(arr.slice(c, c + w).sort(function (p, q) { return fx(p) - fx(q); }));
        return res;
      }
      list = grid(list, function (p) { return p.x; }, function (p) { return p.y; });
      sp = grid(sp, function (p) { return p[0]; }, function (p) { return p[1]; });
      for (i = 0; i < n; i++) {
        var d = list[i], c = ramp(PALETTE[b.c], d.s);
        out.push([d.x, d.y, 1, b.o, b.x, b.y, br, 0.55 + b.o * 0.0266, sp[i][0], sp[i][1], sp[i][2], d.ring / 4 * 0.8 + R() * 0.2,
          R(), R(), R(), R(), c[0], c[1], c[2], 0.66 + 0.36 * Math.pow(d.s, 0.8)]);
      }
    });
    // stems: rows of dots that follow each stem
    S.curves.forEach(function (c, k) {
      var L = 0, prev = c(0), t, n = 240, j;
      for (j = 1; j <= n; j++) { var q = c(j / n); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
      var m = Math.round(L / h), rowsS = Math.max(2, Math.round(11 / h)), g = 11 / rowsS;
      for (j = 0; j < m; j++) for (var w = 0; w < rowsS; w++) {
        t = (j + (w % 2) * 0.5) / m; if (t > 1) continue;
        var p = c(t), a = c(Math.max(0, t - 0.01)), e = c(Math.min(1, t + 0.01)), dl = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
        var off = (w - (rowsS - 1) / 2) * g, X = p[0] - (e[1] - a[1]) / dl * off + (R() - 0.5) * 0.7, Y = p[1] + (e[0] - a[0]) / dl * off + (R() - 0.5) * 0.7;
        var gi = Math.round(Y - BOX.y0) * GW + Math.round(X - BOX.x0);
        if (S.B.id[gi] !== 3000 + k) continue;
        var s = clamp(0.62 + off / 11 * 0.75 + (R() - 0.5) * 0.12 - (Y > VASE.water ? 0.08 : 0), 0, 1);
        out.push([X, Y, 2, (1 - t) * 0.62, 0, 0, 0, 0, 0, 0, 0, 0, R(), R(), R(), R()].concat(ramp(LEAF, s), 0.62 + 0.26 * s));
      }
    });
    // glass
    function glass(x, y, t, s) { out.push([x + (R() - 0.5) * 0.5, y + (R() - 0.5) * 0.5, 3, t, 0, 0, 0, 0, 0, 0, 0, 0, R(), R(), R(), R(), ICE[0], ICE[1], ICE[2], s]); }
    var step = h * 1.28, V = VASE, a;
    for (y = V.top; y <= V.bot; y += step) { var tt = (V.bot - y) / (V.bot - V.top) * 0.8; glass(V.l, y, tt, 0.82); glass(V.r, y, tt, 0.82); }
    function ring(yc, ry, rx, t, s, from, to) {
      var n = Math.round((to - from) / 6.2832 * Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))) / step), q = [], ac = 0, j, N = 720, pr = null, tot = 0;
      for (j = 0; j <= N; j++) { a = from + (to - from) * j / N; var P = [Math.cos(a) * rx, yc + Math.sin(a) * ry]; if (pr) tot += Math.hypot(P[0] - pr[0], P[1] - pr[1]); q.push([P[0], P[1], tot]); pr = P; }
      for (j = 0; j <= N; j++) if (q[j][2] >= ac) { glass(q[j][0], q[j][1], t + 0.12 * Math.abs(q[j][0]) / rx, s); ac += tot / n; }
    }
    ring(V.top, V.ry, 84, 0.85, 0.85, 0, 6.28);
    ring(V.bot, V.ry, 84, 0, 0.9, 0, Math.PI);
    ring(V.bot - 9, V.ry - 1, 80, 0.02, 0.6, 0.1, Math.PI - 0.1);
    ring(V.water, V.ry - 2, 82, 0.5, 0.72, 0, 6.28);
    for (y = V.top + 34; y < V.bot - 40; y += step * 1.5) glass(V.r - 11, y, 0.9, 0.5);

    var data = new Float32Array(out.length * 20);
    for (i = 0; i < out.length; i++) data.set(out[i], i * 20);
    return { data: data, count: out.length };
  }

  /* ---------- shaders ---------- */
  var FRAG = 'precision mediump float;varying vec3 vC;varying float vS;varying float vA;void main(){float d=length(gl_PointCoord-.5)*(vS+2.);float a=1.-smoothstep(vS*.5-.6,vS*.5+.6,d);if(a<.01)discard;a*=vA;gl_FragColor=vec4(vC*a,a);}';
  var VERT = [
    'precision highp float;',
    'attribute vec4 a0,a1,a2,a3,a4;',
    'uniform vec2 uView,uOrigin,uMouse,uEmit,uEmitSpan;uniform float uP,uT,uS,uDot,uDpr,uLift,uPush;',
    'varying vec3 vC;varying float vS;varying float vA;',
    'float es(float t){t=clamp(t,0.,1.);return t*t*t*(t*(6.*t-15.)+10.);}',
    'vec2 rot(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}',
    'void main(){',
    ' vec2 pos;vec3 col=a4.rgb;float size=a4.a;float settle=smoothstep(.88,1.,uP);vA=1.;',
    ' if(a0.z<1.5){',
    '  float x=(uP-a1.w)/.11;',
    '  float g=clamp((uP-(.14+a3.x*.19+fract(a0.w*.37)*.02))/.145,0.,1.);float e=mix(1.-(1.-g)*(1.-g),es(g),.62);',
    '  float swell=1.+.13*sin(3.14159*clamp(x/.5,0.,1.));',
    '  float an=(uP-a1.w)*13.+sin(uT*.35+a0.w)*.22*(1.-smoothstep(0.,.3,x));',
    '  vec3 q=a2.xyz;q.xz=rot(q.xz,an);',
    '  vec2 off=q.xy*a1.z*swell;',
    '  float o=es((x-.22-a2.w*.38)/.40);',
    '  vec2 tg=a0.xy-a1.xy;',
    '  vec2 w=mix(off,tg,o);w=rot(w,sin(3.14159*o)*(.32+.4*a3.y))*(1.+.14*sin(3.14159*o));',
    '  vec2 ball=uOrigin+(a1.xy+w)*uS;ball.y+=sin(uT*.6+a0.w*1.7)*3.*(1.-smoothstep(-.2,.4,x));',
    '  vec2 st=uEmit+vec2(cos(a3.y*6.283),sin(a3.y*6.283))*sqrt(a3.w)*(.35+.65*a3.z)*uEmitSpan*.5;',
    '  float side=a3.z>.5?1.:-1.;',
    '  vec2 c1=st+vec2(side*(.08+.20*a3.w)*uView.x*.6,-(.10+.30*a3.y)*uView.y);',
    '  vec2 c2=ball+vec2(-side*(.05+.13*a3.x)*uView.x*.7,(.12+.22*a3.z)*uView.y);',
    '  float m=1.-e;pos=m*m*m*st+3.*m*m*e*c1+3.*m*e*e*c2+e*e*e*ball;',
    '  pos+=vec2(sin(g*9.+a3.w*6.3),cos(g*8.+a3.y*6.3))*sin(3.14159*g)*14.;',
    '  float l=dot(q,vec3(-.42,-.62,.66));',
    '  vec3 snow=mix(vec3(.50,.66,.82),vec3(.985,.995,1.),smoothstep(-.35,.5,l));',
    '  snow=mix(vec3(.97,.985,1.),snow,smoothstep(.6,1.,g));',
    '  float bs=mix(.62,1.06,smoothstep(-.3,.7,l))*mix(1.,smoothstep(-.12,.16,q.z),smoothstep(.75,1.,g));',
    '  float fly=mix(.75+.5*a3.w,1.,e);',
    '  size=mix(bs*fly,size,smoothstep(0.,.75,o))*smoothstep(0.,.16,g);',
    '  col=mix(snow,a4.rgb,smoothstep(.12,.9,o));',
    ' }else{',
    '  float t0=a0.z<2.5?.40:.47;float g=es((uP-t0-a0.w*(a0.z<2.5?.19:.13))/.05);',
    '  vec2 d=vec2(sin(a3.x*6.3)*10.,16.+8.*a3.y);d=rot(d,(1.-g)*1.4);',
    '  pos=uOrigin+(a0.xy+d*(1.-g))*uS;size*=g;',
    ' }',
    ' float up=clamp((uOrigin.y+80.*uS-pos.y)/(480.*uS),0.,1.);',
    ' pos.x+=settle*up*up*sin(uT*.75+pos.x*.004)*7.*uS;',
    ' pos.y+=settle*up*sin(uT*.6+pos.x*.012)*1.6*uS;',
    ' vec2 md=pos-uMouse;float dist=length(md)+.001;float f=exp(-dist*dist/(2.*66.*66.))*uPush;',
    ' pos+=rot(md/dist,.45)*f*min(1.,dist/34.)*(11.+9.*a3.x);',
    ' pos.y-=uLift;',
    ' vS=size*uDot*uDpr;vC=col;',
    ' gl_Position=vec4(pos.x/uView.x*2.-1.,1.-pos.y/uView.y*2.,0.,1.);',
    ' if(size<.03)gl_Position=vec4(3.,3.,0.,1.);',
    ' gl_PointSize=vS+2.;}'
  ].join('\n');
  // snowfall and the fallen petals share one tiny program
  var SNOWV = [
    'precision highp float;attribute vec4 b0,b1;uniform vec2 uView;uniform float uT,uDpr,uDense,uFloor;uniform vec4 uHole;uniform vec3 uTint;',
    'varying vec3 vC;varying float vS;varying float vA;',
    'void main(){vec2 pos;float size=b0.z;vA=1.;',
    ' if(b0.w<.5){',
    '  float sp=.018+.03*b1.x;float y=fract(b0.y+uT*sp);',
    '  pos=vec2(fract(b0.x+.02*sin(uT*.35*(.5+b1.y)+b1.z*6.3))*uView.x,y*(uView.y+30.)-15.);',
    '  size*=step(b1.w,uDense);',
    '  vec2 c=abs(pos-uHole.xy)-uHole.zw;float out_=max(c.x,c.y);size*=smoothstep(2.,26.,out_);',
    '  vC=mix(uTint,vec3(1.),.35+.65*b1.x);',
    ' }else{pos=vec2(b0.x*uView.x,uFloor-b0.y);vC=b1.rgb;}',
    ' vS=size*uDpr;gl_Position=vec4(pos.x/uView.x*2.-1.,1.-pos.y/uView.y*2.,0.,1.);',
    ' if(size<.05)gl_Position=vec4(3.,3.,0.,1.);gl_PointSize=vS+2.;}'
  ].join('\n');

  function program(gl, v, f, names) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) {
      var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    });
    names.forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
    gl.linkProgram(p);
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }

  function flakes(vw) {
    var R = rng(7), a = [], i;
    for (i = 0; i < 260; i++) a.push(R(), R(), 1.8 + Math.pow(R(), 2.2) * 4, 0, R(), R(), R(), i / 260);
    var n = 260, x = -0.02;
    // fallen petals: little cupped drifts of pink dots along the floor
    while (x < 1.02) {
      var len = 17 + R() * 13, wid = len * (0.62 + R() * 0.2), rot = (R() - 0.5) * 1.1 + (R() < 0.5 ? 3.14 : 0), flat = 0.42 + R() * 0.25;
      var pal = PALETTE[['hot', 'mid', 'blush', 'mid'][Math.floor(R() * 4)]], lift = R() < 0.3 ? 5 + 8 * R() : 0, c = Math.cos(rot), s = Math.sin(rot), row = 0, g = 3.9;
      // a rose-petal outline: narrow base, broad notched tip, lying at a slight tilt
      for (var ly = -wid; ly <= wid; ly += g * 0.87 / flat, row++) for (var lx = -len + (row % 2) * g / 2; lx <= len; lx += g) {
        var t = (lx / len + 1) / 2, half = wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.82)), 0.75) * (t > 0.93 && Math.abs(ly) < wid * 0.16 ? 0 : 1);
        if (Math.abs(ly) > half) continue;
        var sag = 0.012 * lx * lx, X = lx * c * 0.95 - ly * s * 0.4, Y = lift + wid * flat + 1 + ly * flat + lx * s * 0.45 + sag * 0.6;
        if (Y < 2) continue;
        var col = ramp(pal, clamp(0.16 + 0.62 * t + 0.16 * (ly / wid) + (R() - 0.5) * 0.12, 0, 1));
        a.push(x + (X + (R() - 0.5) * 0.9) / vw, Y + (R() - 0.5) * 0.9, 2.5 + 0.9 * t, 1, col[0], col[1], col[2], 0); n++;
      }
      x += (len * (R() < 0.35 ? 0.9 : 2.3) + Math.pow(R(), 2.4) * 210) / vw;
    }
    for (i = 0; i < Math.min(90, vw / 12); i++) { var q = ramp(PALETTE.mid, 0.3 + R() * 0.65); a.push(R(), 2 + R() * R() * 22, 2.6 + R(), 1, q[0], q[1], q[2], 0); n++; }
    return { data: new Float32Array(a), count: n };
  }

  /* ---------- mounting ---------- */
  function mount(root, opt) {
    opt = opt || {};
    var $ = function (n) { return root.querySelector('[data-' + n + ']'); };
    var canvas = $('dots'), still = typeof opt.progress === 'number';
    var el = { track: $('track'), pin: $('pin'), card: $('card'), cover: $('cover'), shade: $('shade'), sky: $('sky'), open: $('cue-open'), title: $('title'), gap: $('gap'), more: $('cue-more'), msg: $('message'), col: $('column') };
    var gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: still });
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    var reduced = mq.matches, vw = 0, vh = 0, dpr = 1, L = {}, main, snow, dots, fl, buf, fbuf;
    var p = still ? opt.progress : 0, time = still ? 11.3 : 0, last = 0, raf = 0, dead = false, visible = true, dirty = true;
    var mouse = { x: -999, y: -999, tx: -999, ty: -999, push: 0, want: 0 };

    function setup() {
      main = program(gl, VERT, FRAG, ['a0', 'a1', 'a2', 'a3', 'a4']);
      snow = program(gl, SNOWV, FRAG, ['b0', 'b1']);
      buf = gl.createBuffer(); fbuf = gl.createBuffer();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    }
    function layout() {
      var w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
      var rebuilt = Math.abs(w - vw) > 1 || Math.abs(h - vh) > 90 || !dots;
      if (el.track) el.track.style.height = (reduced ? 1 : 8.6) * h + 'px'; // 7 screens, a 0.6 screen hold, and the pinned screen itself
      vw = w; vh = h; dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (still) dpr = 2;
      canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
      if (rebuilt) {
        var S = Math.min(vh * 0.885 / 790, (vw - 16) / 600);
        // about 12,000-18,000 dots on large screens, fewer on phones
        var phone = vw < 700, area = scene().area * S * S / 0.866, want = phone ? 8600 : clamp(area / (3.55 * 3.55), 10800, 14800);
        var gap = Math.max(phone ? 2.75 : 3.0, Math.sqrt(area / want));
        L = { S: S, gap: gap, dot: gap };
        dots = build(gap / S); fl = flakes(vw);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, dots.data, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, fbuf); gl.bufferData(gl.ARRAY_BUFFER, fl.data, gl.STATIC_DRAW);
        root.setAttribute('data-dot-count', dots.count);
      }
      var tall = 790 * L.S; // bouquet height on screen
      L.ox = vw / 2 - 6 * L.S;
      var below = vw < 700 && vh - tall > 190; // phones: the title sits under the vase instead of either side of it
      L.oy = Math.max(12, (vh - (below ? 150 : 58) - tall) / 2) + 422 * L.S;
      L.ch = Math.min(vh * 0.70, vw * 0.76 * 1.4); L.cw = L.ch * 5 / 7;
      if (el.card) { el.card.style.width = L.cw + 'px'; el.card.style.height = L.ch + 'px'; }
      if (el.title) {
        var half = 84 * L.S, room = vw / 2 - half - Math.max(22, vw * 0.035) - 12, fs = below ? Math.min(60, vw * 0.135) : Math.min(92, room / 4.25);
        el.title.style.fontSize = fs + 'px';
        el.title.style.justifyContent = 'center';
        el.title.style.top = (below ? L.oy + 368 * L.S + 22 + fs * 0.6 : L.oy + 236 * L.S) + 'px';
        el.title.firstElementChild.style.flex = el.title.lastElementChild.style.flex = below ? '0 0 auto' : '1 1 0';
        el.gap.style.width = (below ? fs * 0.24 : half * 2 + Math.max(44, vw * 0.07)) + 'px';
      }
      dirty = true;
    }

    function dom(P) {
      if (el.card) {
        var o = ease((P - 0.02) / 0.22), z = ease((P - 0.13) / 0.27);
        var Z = Math.max(vw / L.cw, vh / L.ch) * 1.22, sc = Math.exp(Math.log(Z) * z);
        var shift = (vw > L.cw * 2.1 ? 0.5 : 0.16) * L.cw * o * (1 - z) , cy = -vh * 0.035 * (1 - z);
        el.card.style.transform = 'translate(-50%,-50%) translate(' + shift.toFixed(2) + 'px,' + cy.toFixed(2) + 'px) scale(' + sc.toFixed(4) + ')';
        el.cover.style.transform = 'rotateY(' + (-168 * o).toFixed(2) + 'deg)';
        el.shade.style.opacity = (0.42 * (1 - o)).toFixed(3);
        var inside = P >= 0.401;
        el.card.style.visibility = el.sky.style.visibility = inside ? 'hidden' : 'visible';
        L.ex = vw / 2 + shift; L.ey = vh / 2 + cy + L.ch * mix(0.24, 0.20, z) * Math.min(sc, 1.9);
        L.sx = L.cw * 0.66 * Math.min(sc, 1.9); L.sy = L.ch * 0.20 * Math.min(sc, 1.5);
      } else { L.ex = vw / 2; L.ey = vh * 0.7; L.sx = vw * 0.4; L.sy = vh * 0.3; }
      if (el.open) el.open.style.opacity = 1 - smooth(0.01, 0.05, P);
      if (el.title) el.title.style.opacity = smooth(0.92, 0.985, P);
      if (el.more) el.more.style.opacity = smooth(0.96, 1, P);
    }

    function render(P, lift, floor, hole) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      var i;
      gl.useProgram(snow.p); gl.bindBuffer(gl.ARRAY_BUFFER, fbuf);
      for (i = 0; i < 5; i++) gl.disableVertexAttribArray(i);
      for (i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
      gl.uniform2f(snow.u.uView, vw, vh); gl.uniform1f(snow.u.uT, time); gl.uniform1f(snow.u.uDpr, dpr);
      var few = clamp(vw / 1100, 0.4, 1);
      gl.uniform1f(snow.u.uDense, few * mix(1, 0.34, smooth(0.2, 0.42, P)));
      gl.uniform4f(snow.u.uHole, hole[0], hole[1], hole[2], hole[3]);
      gl.uniform3f(snow.u.uTint, 0.72, 0.84, 0.95); gl.uniform1f(snow.u.uFloor, floor);
      gl.drawArrays(gl.POINTS, 0, 260);
      if (floor > -40 && floor < vh + 60) gl.drawArrays(gl.POINTS, 260, fl.count - 260);
      if (opt.noBouquet || lift > vh || P < 0.135) return; // bouquet paused while it is off screen
      gl.useProgram(main.p); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 80, i * 16); }
      var u = main.u;
      gl.uniform2f(u.uView, vw, vh); gl.uniform2f(u.uOrigin, L.ox, L.oy); gl.uniform2f(u.uMouse, mouse.x, mouse.y + lift);
      gl.uniform2f(u.uEmit, L.ex, L.ey); gl.uniform2f(u.uEmitSpan, L.sx, L.sy);
      gl.uniform1f(u.uP, P); gl.uniform1f(u.uT, time); gl.uniform1f(u.uS, L.S); gl.uniform1f(u.uDot, L.dot);
      gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uLift, lift); gl.uniform1f(u.uPush, mouse.push);
      gl.drawArrays(gl.POINTS, 0, dots.count);
    }

    function frame(now) {
      raf = 0; if (dead) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      if (!vw) layout();
      if (vw && !gl.isContextLost()) {
        var top = still ? 0 : root.scrollTop, span = 7 * vh, target = still ? opt.progress : reduced ? 1 : clamp(top / span, 0, 1);
        if (still || reduced) p = target; else { p += (target - p) * (1 - Math.exp(-dt * 8)); if (Math.abs(target - p) < 0.00004) p = target; }
        if (!still && !reduced) time += dt;
        var k = 1 - Math.exp(-dt * 7);
        mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k; mouse.push += (mouse.want - mouse.push) * (1 - Math.exp(-dt * 4));
        var hold = reduced ? 0 : span + 0.6 * vh, lift = still ? 0 : Math.max(0, top - hold), floor = -999, hole = [-9999, -9999, 1, 1];
        if ((el.open && p < 0.05) || (el.more && p > 0.9)) hole = [vw / 2, vh - 38 - lift, 118, 26];
        if (el.msg) {
          var mt = still ? 0 : el.msg.offsetTop - top;
          floor = mt + el.msg.offsetHeight;
          if (still || lift > vh * 0.12) hole = [el.col.offsetLeft + el.col.offsetWidth / 2, mt + el.col.offsetTop + el.col.offsetHeight / 2, el.col.offsetWidth / 2 + 4, el.col.offsetHeight / 2 + 10];
        }
        dom(p);
        if (el.pin) { el.pin.style.transform = lift ? 'translateY(' + -lift + 'px)' : 'none'; el.pin.style.visibility = lift > vh ? 'hidden' : 'visible'; }
        render(p, lift, floor, hole); dirty = false;
      }
      if (!still && !reduced && visible && !document.hidden) ask();
    }
    function ask() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function mode() {
      reduced = mq.matches; root.setAttribute('data-reduced', reduced ? 'yes' : 'no');
      layout(); ask();
    }
    function move(e) {
      if (e.pointerType === 'touch') return;
      var r = root.getBoundingClientRect(), s = r.width / vw || 1; mouse.tx = (e.clientX - r.left) / s; mouse.ty = (e.clientY - r.top) / s;
      if (mouse.push < 0.02) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
      mouse.want = 1;
    }
    function leave() { mouse.want = 0; }

    setup(); mode();
    var ro = new ResizeObserver(function () { layout(); ask(); }); ro.observe(root); if (el.msg) ro.observe(el.msg);
    mq.addEventListener('change', mode);
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { setup(); dots = null; layout(); ask(); });
    if (!still) {
      root.addEventListener('scroll', ask, { passive: true });
      root.addEventListener('pointermove', move); root.addEventListener('pointerleave', leave);
      document.addEventListener('visibilitychange', ask);
      new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; if (visible) ask(); }).observe(root);
    }
    return { refresh: function () { layout(); ask(); }, progress: function () { return p; }, destroy: function () { dead = true; ro.disconnect(); mq.removeEventListener('change', mode); document.removeEventListener('visibilitychange', ask); } };
  }

  window.PeonyCard = { mount: mount };
})();

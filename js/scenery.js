"use strict";
/* =====================================================================
 6c. CENÁRIO 3D — árvores, rochas, cactos, prédios, arquibancadas,
     cercas de proteção, placas, pneus e pórtico de largada.
     Tudo é montado como sólidos (tronco de pirâmide) que giram com a
     pista, recebem luz do sol e névoa, e são ordenados de longe → perto.
 ===================================================================== */
const _tmp27 = { pts: new Float64Array(27) };
const _win = new Float64Array(12);
let _winBudget = 0;

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function setFrame(x, y, z, yaw) {
  _cs.x = x;
  _cs.y = y;
  _cs.z = z;
  _cs.ch = Math.cos(yaw);
  _cs.sn = Math.sin(yaw);
}
// tronco de pirâmide vertical: base a0×b0, topo a1×b1 (meias-dimensões),
// centrado em (lx, lz) no quadro local; y0 = altura da base; h = altura
function addTier(lx, lz, y0, a0, b0, a1, b1, h, rgb, gloss, W, fogF, bottom) {
  const t = _tmp27;
  const xs = [-1, 1, 1, -1],
    zs = [-1, -1, 1, 1];
  for (let k = 0; k < 4; k++) {
    l2w(t, k, lx + xs[k] * a0, y0, lz + zs[k] * b0);
    l2w(t, k + 4, lx + xs[k] * a1, y0 + h, lz + zs[k] * b1);
  }
  l2w(t, 8, lx, y0 + h / 2, lz);
  const rx = t.pts[24],
    ry = t.pts[25],
    rz = t.pts[26];
  for (let q = 0; q < (bottom ? 6 : 5); q++) {
    const idx = TIER_FACES[q];
    const f = newFace(4);
    for (let k = 0; k < 4; k++) {
      f.pts[k * 3] = t.pts[idx[k] * 3];
      f.pts[k * 3 + 1] = t.pts[idx[k] * 3 + 1];
      f.pts[k * 3 + 2] = t.pts[idx[k] * 3 + 2];
    }
    if (!shadeFace(f, rgb, gloss, rx, ry, rz, W, fogF, 0, false)) _nf--;
  }
}
const TIER_FACES = [
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
  [4, 5, 6, 7],
  [0, 3, 2, 1],
];
// quad solto no quadro local, com normal voltada para longe de (rx,ry,rz)
function addQuadL(p, rgb, gloss, ref, W, fogF) {
  const f = newFace(4);
  for (let k = 0; k < 4; k++) l2w(f, k, p[k][0], p[k][1], p[k][2]);
  l2w(_tmp27, 8, ref[0], ref[1], ref[2]);
  if (!shadeFace(f, rgb, gloss, _tmp27.pts[24], _tmp27.pts[25], _tmp27.pts[26], W, fogF, 0, false)) _nf--;
}
function flushFaces(start) {
  const list = _faces.slice(start, _nf);
  list.sort((a, b) => b.d - a.d);
  for (const f of list) fillPoly3(f.pts, f.n, `rgb(${f.r},${f.g},${f.b})`);
  _nf = start;
}
function lwPt(lx, ly, lz) {
  return [
    _cs.x + lz * _cs.ch + lx * _cs.sn,
    _cs.y + ly,
    _cs.z + lz * _cs.sn - lx * _cs.ch,
  ];
}
function setYaw(yaw) {
  _cs.ch = Math.cos(yaw);
  _cs.sn = Math.sin(yaw);
}

/* ---------- árvores e vegetação ---------- */
function drawTree(it, W, fog, d, sc) {
  const h = it.size,
    v = it.v;
  const start = _nf;
  const near = d < 180;
  const yaw = it.v * TAU;
  setFrame(it.wx, it.wy, it.wz, yaw);
  if (sc === "mountain") {
    // conífera: tiers decrescentes
    if (near) addTier(0, 0, 0, h * 0.04, h * 0.04, h * 0.035, h * 0.035, h * 0.2, [70, 50, 34], 0, W, fog);
    const g = [26 + v * 12, 66 + v * 18, 46 + v * 8];
    const n = near ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const a0 = h * (0.3 - t * 0.17);
      const snow = v > 0.82 && k >= n - 2;
      addTier(0, 0, h * (0.14 + t * 0.6), a0, a0, a0 * 0.3, a0 * 0.3, h * (0.34 - t * 0.04), snow ? [232, 238, 242] : g, 0, W, fog);
      if (k === 0) setYaw(yaw + 0.785);
      else setYaw(yaw + (k % 2) * 0.785);
    }
  } else if (sc === "coast") {
    // palmeira: tronco fino + folhas em leque
    addTier(0, 0, 0, h * 0.035, h * 0.035, h * 0.022, h * 0.022, h * 0.88, [150, 126, 90], 0, W, fog);
    flushFaces(start);
    const top = lwPt(0, h * 0.88, 0);
    const nF = near ? 7 : 5;
    for (let k = 0; k < nF; k++) {
      const a = (k / nF) * TAU + v * 3;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const tip = [top[0] + ca * h * 0.5, top[1] - h * 0.18, top[2] + sa * h * 0.5];
      const mid = [top[0] + ca * h * 0.25, top[1] + h * 0.03, top[2] + sa * h * 0.25];
      const px = -sa * h * 0.07,
        pz = ca * h * 0.07;
      _win[0] = top[0];
      _win[1] = top[1];
      _win[2] = top[2];
      _win[3] = mid[0] + px;
      _win[4] = mid[1];
      _win[5] = mid[2] + pz;
      _win[6] = tip[0];
      _win[7] = tip[1];
      _win[8] = tip[2];
      _win[9] = mid[0] - px;
      _win[10] = mid[1];
      _win[11] = mid[2] - pz;
      const sh = 0.75 + 0.35 * Math.abs(Math.cos(a - 2.4)) * W.sun;
      fillPoly3(_win, 4, fogMix((38 + v * 20) * sh, (116 + v * 26) * sh, 48 * sh, fog));
    }
    return;
  } else if (v > 0.8 && sc === "forest") {
    // choupo alto e estreito
    if (near) addTier(0, 0, 0, h * 0.03, h * 0.03, h * 0.025, h * 0.025, h * 0.25, [86, 70, 52], 0, W, fog);
    const g = [58 + v * 16, 98 + v * 22, 44];
    addTier(0, 0, h * 0.2, h * 0.16, h * 0.16, h * 0.13, h * 0.13, h * 0.35, g, 0, W, fog);
    addTier(0, 0, h * 0.5, h * 0.13, h * 0.13, h * 0.03, h * 0.03, h * 0.5, g, 0, W, fog);
  } else if (v > 0.62 && sc === "forest") {
    // bétula: tronco claro e copa leve, mais alta e irregular
    addTier(0, 0, 0, h * 0.035, h * 0.035, h * 0.03, h * 0.03, h * 0.6, [226, 223, 214], 0.1, W, fog);
    const g = [96 + v * 24, 150 + v * 20, 62];
    addTier(0, 0, h * 0.35, h * 0.26, h * 0.22, h * 0.2, h * 0.18, h * 0.3, g, 0, W, fog);
    setYaw(yaw + 0.6);
    addTier(h * 0.03, 0, h * 0.58, h * 0.2, h * 0.18, h * 0.06, h * 0.06, h * 0.4, [g[0] + 8, g[1] + 10, g[2]], 0, W, fog);
  } else if (v > 0.42 && (sc === "forest" || sc === "urban")) {
    // árvore de outono: copa laranja, vermelha ou amarela
    const pick = hash01(it.s * 0.37);
    const g = pick < 0.4 ? [212, 118, 34] : pick < 0.7 ? [188, 58, 40] : [222, 176, 44];
    addTier(0, 0, 0, h * 0.06, h * 0.06, h * 0.045, h * 0.045, h * 0.4, [76, 56, 40], 0, W, fog);
    addTier(0, 0, h * 0.26, h * 0.34, h * 0.34, h * 0.3, h * 0.3, h * 0.26, g, 0, W, fog);
    if (near) {
      setYaw(yaw + 0.785);
      addTier(0, 0, h * 0.48, h * 0.28, h * 0.28, h * 0.17, h * 0.17, h * 0.26, [g[0] - 14, g[1] - 10, g[2]], 0, W, fog);
      setYaw(yaw);
    }
    addTier(0, 0, h * 0.68, h * 0.16, h * 0.16, h * 0.04, h * 0.04, h * 0.26, [g[0] + 8, g[1] + 10, g[2]], 0, W, fog);
  } else {
    // árvore de copa redonda
    if (near || d < 260) addTier(0, 0, 0, h * 0.06, h * 0.06, h * 0.045, h * 0.045, h * 0.4, [80, 58, 40], 0, W, fog);
    const g = [44 + v * 22, 92 + v * 28, 40 + v * 10];
    addTier(0, 0, h * 0.26, h * 0.34, h * 0.34, h * 0.3, h * 0.3, h * 0.26, g, 0, W, fog);
    if (near) {
      setYaw(yaw + 0.785);
      addTier(0, 0, h * 0.48, h * 0.28, h * 0.28, h * 0.17, h * 0.17, h * 0.26, [g[0] + 6, g[1] + 8, g[2]], 0, W, fog);
      setYaw(yaw);
    }
    addTier(0, 0, h * 0.68, h * 0.16, h * 0.16, h * 0.04, h * 0.04, h * 0.26, [g[0] + 10, g[1] + 14, g[2]], 0, W, fog);
  }
  flushFaces(start);
}

function drawRock(it, W, fog) {
  const s = it.size,
    v = it.v;
  const start = _nf;
  const desert = GAME.track.def.scenery === "desert";
  const base = desert ? [176, 140, 100] : [124, 122, 116];
  const c = [base[0] * (0.85 + v * 0.3), base[1] * (0.85 + v * 0.3), base[2] * (0.85 + v * 0.3)];
  setFrame(it.wx, it.wy, it.wz, v * TAU);
  addTier(0, 0, -0.1, s, s * 0.8, s * 0.7, s * 0.6, s * 0.55, c, 0.1, W, fog);
  setYaw(v * TAU + 0.9);
  addTier(s * 0.05, 0, s * 0.45, s * 0.6, s * 0.5, s * 0.3, s * 0.3, s * 0.45, [c[0] * 1.06, c[1] * 1.06, c[2] * 1.04], 0.1, W, fog);
  flushFaces(start);
}

// arbusto baixo; no deserto é seco, no resto verde
function drawBush(it, W, fog, sc) {
  const h = it.size,
    v = it.v;
  const c =
    sc === "desert"
      ? [150 + v * 30, 128 + v * 20, 78]
      : sc === "mountain"
        ? [70 + v * 20, 84 + v * 20, 54]
        : [52 + v * 22, 100 + v * 26, 46];
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, v * TAU);
  addTier(0, 0, 0, h * 0.8, h * 0.7, h * 0.55, h * 0.5, h * 0.55, c, 0, W, fog);
  setYaw(v * TAU + 0.8);
  addTier(h * 0.1, 0, h * 0.45, h * 0.5, h * 0.45, h * 0.15, h * 0.15, h * 0.4, [c[0] * 1.08, c[1] * 1.08, c[2]], 0, W, fog);
  flushFaces(start);
}
// duna: tronco largo e baixo, visto ao fundo
function drawDune(it, W, fog) {
  const s = it.size,
    v = it.v;
  const c = [212 * (0.92 + v * 0.14), 182 * (0.92 + v * 0.14), 132 * (0.92 + v * 0.1)];
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, -0.2, s * 0.9, s * 1.6, s * 0.3, s * 0.8, s * 0.2, c, 0, W, fog);
  flushFaces(start);
}

function drawCactus(it, W, fog) {
  const h = it.size;
  const start = _nf;
  const c = [66, 112, 62];
  setFrame(it.wx, it.wy, it.wz, it.v * TAU);
  addTier(0, 0, 0, h * 0.1, h * 0.1, h * 0.09, h * 0.09, h * 0.94, c, 0.05, W, fog);
  addTier(0, 0, h * 0.94, h * 0.09, h * 0.09, h * 0.04, h * 0.04, h * 0.06, c, 0.05, W, fog);
  addTier(h * 0.2, 0, h * 0.36, h * 0.17, h * 0.06, h * 0.17, h * 0.06, h * 0.1, c, 0.05, W, fog);
  addTier(h * 0.33, 0, h * 0.36, h * 0.06, h * 0.06, h * 0.05, h * 0.05, h * 0.36, c, 0.05, W, fog);
  addTier(-h * 0.17, 0, h * 0.56, h * 0.14, h * 0.055, h * 0.14, h * 0.055, h * 0.09, c, 0.05, W, fog);
  addTier(-h * 0.29, 0, h * 0.56, h * 0.055, h * 0.055, h * 0.045, h * 0.045, h * 0.28, c, 0.05, W, fog);
  flushFaces(start);
}

/* ---------- prédios ---------- */
const BUILD_PAL = {
  urban: [[96, 116, 138], [132, 128, 120], [88, 96, 110], [148, 140, 128], [70, 82, 96]],
  coast: [[232, 228, 218], [214, 200, 178], [196, 214, 226], [226, 190, 168], [240, 240, 236]],
};
function drawBuilding(it, W, fog, d, sc) {
  const pal = BUILD_PAL[sc] || BUILD_PAL.urban;
  const c = pal[Math.floor(it.v * pal.length) % pal.length];
  const kv = hash01(it.v * 53.7 + it.s);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  if (kv < 0.18) {
    // armazém baixo e largo com telhado de dentes de serra
    const Wd = it.size * 1.6,
      D = it.size * 0.9,
      H = clamp(it.size * 0.3, 6, 12);
    addTier(0, 0, 0, D / 2, Wd / 2, D / 2, Wd / 2, H, [c[0] * 0.9, c[1] * 0.9, c[2] * 0.95], 0.1, W, fog);
    for (let k = 0; k < 4; k++) {
      const z = -Wd / 2 + (Wd / 4) * (k + 0.5);
      addTier(0, z, H, D * 0.5, Wd / 8, D * 0.5, Wd / 14, H * 0.28, [120, 126, 134], 0.1, W, fog);
    }
    flushFaces(start);
    return;
  }
  if (kv < 0.38) {
    // torre escalonada
    const Wd = it.size * 0.95,
      D = it.size * 0.75;
    const H1 = clamp(it.size * (0.7 + it.v), 12, 40),
      H2 = H1 * 0.7;
    addTier(0, 0, 0, D / 2, Wd / 2, D / 2, Wd / 2, H1, c, 0.2, W, fog);
    addTier(0, 0, H1, D * 0.34, Wd * 0.34, D * 0.34, Wd * 0.34, H2, [c[0] * 0.92, c[1] * 0.92, c[2] * 0.95], 0.2, W, fog);
    addTier(0, 0, H1 + H2, D * 0.2, Wd * 0.2, D * 0.05, Wd * 0.05, H2 * 0.5, [180, 182, 188], 0.2, W, fog);
    flushFaces(start);
    if (d < 170 && _winBudget > 0) buildingWindows(it, D, Wd, H1, W, fog, d);
    return;
  }
  const Wd = it.size * 0.9,
    D = it.size * 0.7;
  const H = clamp(it.size * (1 + 1.4 * it.v), 16, 95);
  if (kv < 0.55) {
    // torre de vidro espelhado
    const glass = [70 + it.v * 40, 112 + it.v * 30, 142 + it.v * 20];
    addTier(0, 0, 0, D / 2, Wd / 2, D / 2, Wd / 2, H * 1.1, glass, 0.85, W, fog);
    addTier(0, 0, H * 1.1, D * 0.45, Wd * 0.45, D * 0.45, Wd * 0.45, 2.4, [64, 70, 80], 0.2, W, fog);
    flushFaces(start);
    return;
  }
  addTier(0, 0, 0, D / 2, Wd / 2, D / 2, Wd / 2, H, c, 0.2, W, fog);
  addTier(0, 0, H, D * 0.38, Wd * 0.34, D * 0.38, Wd * 0.34, Math.max(2, H * 0.05), [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78], 0, W, fog);
  if (it.v > 0.6) addTier(D * 0.1, 0, H, 0.35, 0.35, 0.2, 0.2, H * 0.14, [160, 160, 166], 0, W, fog);
  flushFaces(start);
  if (d < 170 && _winBudget > 0) buildingWindows(it, D, Wd, H, W, fog, d);
}
// janelas nas faces voltadas para a câmera
function buildingWindows(it, D, Wd, H, W, fog, d) {
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  // faces: [normal lx, normal lz, origem lx, origem lz, tangente lx, tangente lz, largura]
  const faces = [
    [-1, 0, -D / 2, -Wd / 2, 0, 1, Wd],
    [1, 0, D / 2, -Wd / 2, 0, 1, Wd],
    [0, -1, -D / 2, -Wd / 2, 1, 0, D],
    [0, 1, -D / 2, Wd / 2, 1, 0, D],
  ];
  const cell = d > 90 ? 6.4 : 3.4;
  const rows = Math.min(16, Math.floor((H - 3) / cell));
  for (let fi = 0; fi < 4; fi++) {
    const F = faces[fi];
    const cxl = F[2] + F[4] * F[6] * 0.5,
      czl = F[3] + F[5] * F[6] * 0.5;
    const cw = lwPt(cxl, H / 2, czl);
    const nxw = F[1] * _cs.ch + F[0] * _cs.sn,
      nzw = F[1] * _cs.sn - F[0] * _cs.ch;
    if ((CAM.x - cw[0]) * nxw + (CAM.z - cw[2]) * nzw <= 0) continue;
    const cols = Math.max(2, Math.floor(F[6] / cell));
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        if (_winBudget-- <= 0) return;
        const hv = hash01(it.v * 997 + r * 31 + k * 17 + fi * 7);
        if (hv < 0.12) continue;
        const u0 = ((k + 0.2) / cols) * F[6],
          u1 = ((k + 0.8) / cols) * F[6];
        const y0 = 2 + r * cell,
          y1 = y0 + cell * 0.55;
        const o = 0.07;
        const A = lwPt(F[2] + F[4] * u0 + F[0] * o, y0, F[3] + F[5] * u0 + F[1] * o),
          B = lwPt(F[2] + F[4] * u1 + F[0] * o, y0, F[3] + F[5] * u1 + F[1] * o);
        _win[0] = A[0];
        _win[1] = A[1];
        _win[2] = A[2];
        _win[3] = B[0];
        _win[4] = B[1];
        _win[5] = B[2];
        _win[6] = B[0];
        _win[7] = y1 + _cs.y;
        _win[8] = B[2];
        _win[9] = A[0];
        _win[10] = y1 + _cs.y;
        _win[11] = A[2];
        const lit = hv > 0.82 && W.sun < 0.9;
        const col = lit
          ? fogMix(255, 226, 150, fog)
          : fogMix(34 + it.v * 20 + W.sun * 26, 50 + it.v * 20 + W.sun * 30, 72 + it.v * 22 + W.sun * 36, fog);
        fillPoly3(_win, 4, col);
      }
    }
  }
}

/* ---------- arquibancadas ---------- */
const SEAT_COLS = [
  [200, 36, 36],
  [38, 76, 180],
  [226, 226, 230],
  [236, 190, 30],
  [30, 140, 90],
];
function drawStand(it, W, fog, dist) {
  const T = GAME.track;
  const side = Math.sign(it.off);
  const len = it.size;
  const p0 = T.point(it.s, it.off),
    p1 = T.point(it.s + len, it.off);
  const yaw = Math.atan2(p1.z - p0.z, p1.x - p0.x);
  const mx = (p0.x + p1.x) / 2,
    mz = (p0.z + p1.z) / 2,
    my = (p0.y + p1.y) / 2;
  const STEPS = 6,
    STEP_H = 0.95,
    STEP_D = 2.0,
    U0 = -7;
  const Hs = STEPS * STEP_H + 0.4;
  const far = dist > 230;
  const chunkL = far ? len : 34;
  const nCh = Math.max(1, Math.round(len / chunkL));
  const cl = len / nCh;
  const start = _nf;
  setFrame(mx, my, mz, yaw);
  const hv = it.v;
  for (let c = 0; c < nCh; c++) {
    const z0 = -len / 2 + c * cl,
      z1 = z0 + cl,
      zm = (z0 + z1) / 2;
    // distância do trecho até a câmera para pular trechos muito longe
    const wc = lwPt(side * 0, 2, zm);
    const dc = Math.hypot(wc[0] - CAM.x, wc[2] - CAM.z);
    const fogC = fogAt(dc, GAME.weather.fog);
    if (fogC > 0.97) continue;
    const seat = SEAT_COLS[Math.floor(hash01(hv * 91 + c * 7) * SEAT_COLS.length)];
    for (let k = 0; k < STEPS; k++) {
      const u = U0 + k * STEP_D;
      const y0 = k === 0 ? 0 : k * STEP_H;
      const y1 = (k + 1) * STEP_H;
      // degrau (face vertical voltada para a pista)
      addQuadL(
        [[side * u, y0, z0], [side * u, y0, z1], [side * u, y1, z1], [side * u, y1, z0]],
        [150, 150, 158], 0, [side * (u + 1), (y0 + y1) / 2, zm], W, fogC,
      );
      // assento (topo)
      const ue = k === STEPS - 1 ? 7 : u + STEP_D;
      addQuadL(
        [[side * u, y1, z0], [side * ue, y1, z0], [side * ue, y1, z1], [side * u, y1, z1]],
        seat, 0, [side * (u + ue) / 2, y1 - 0.5, zm], W, fogC,
      );
    }
    // teto e fachada
    addTier(side * 3.4, zm, Hs + 3.3, 5.2, cl / 2, 5.2, cl / 2, 0.5, [214, 218, 226], 0.3, W, fogC, true);
    addTier(side * 6.9, z0, 0, 0.22, 0.22, 0.22, 0.22, Hs + 3.3, [104, 108, 118], 0, W, fogC);
    // mureta de proteção com publicidade
    addTier(side * -6.8, zm, 0, 0.1, cl / 2, 0.1, cl / 2, 1.15, SEAT_COLS[(c + 2) % SEAT_COLS.length], 0, W, fogC);
  }
  // parede do fundo
  addTier(side * 7.2, 0, 0, 0.2, len / 2, 0.2, len / 2, Hs + 3.3, [92, 98, 110], 0, W, fog);
  flushFaces(start);
  // público: pontinhos coloridos nos assentos quando perto
  if (dist < 150 && _mirY === null) {
    const rnd = mulberry32((it.s * 31) | 0);
    const dens = dist < 70 ? 1.0 : 1.9;
    for (let k = 0; k < STEPS; k++) {
      const u = U0 + k * STEP_D;
      const y = (k + 1) * STEP_H + 0.55;
      for (let z = -len / 2; z < len / 2; z += dens) {
        const zz = z + rnd() * dens;
        const uu = u + 0.5 + rnd() * 1.1;
        const w = lwPt(side * uu, y, zz);
        if (!projectPoint(w[0], w[1], w[2])) continue;
        if (_pv.x < -10 || _pv.x > VW + 10) continue;
        const sz = Math.max(1.5, (0.5 * _f) / _pv.z);
        const col = rnd();
        ctx.fillStyle =
          col < 0.3 ? "rgb(210,60,52)" : col < 0.5 ? "rgb(240,236,228)" : col < 0.7 ? "rgb(60,96,190)" : col < 0.85 ? "rgb(232,196,60)" : "rgb(48,48,56)";
        ctx.globalAlpha = 0.9 * (1 - fogAt(_pv.z, GAME.weather.fog));
        ctx.fillRect(_pv.x - sz / 2, _pv.y - sz, sz, sz * 1.4);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/* ---------- placas, pneus, marcos, cercas ---------- */
const BOARD_PAL = [[20, 24, 32], [180, 30, 40], [240, 240, 240], [20, 90, 160], [240, 190, 20]];
function drawBoard(it, W, fog, d) {
  const w = it.size,
    h = w * 0.3;
  const c = BOARD_PAL[Math.floor(it.v * BOARD_PAL.length) % BOARD_PAL.length];
  const side = Math.sign(it.off);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  // placa fina em dois suportes, face voltada para a pista
  addTier(0, 0, 0.4, 0.05, w / 2, 0.05, w / 2, h, c, 0.15, W, fog);
  addTier(0, -w * 0.4, 0, 0.06, 0.06, 0.06, 0.06, 0.45, [70, 72, 78], 0, W, fog);
  addTier(0, w * 0.4, 0, 0.06, 0.06, 0.06, 0.06, 0.45, [70, 72, 78], 0, W, fog);
  flushFaces(start);
  if (d < 110 && it.text) {
    // texto sobre a face (transformação afim): origem no canto superior-esquerdo visto da pista
    const o = -side * 0.07; // face voltada para a pista (interior)
    // o eixo lateral + aparece à direita na tela: o canto esquerdo visto da pista é o da frente
    const A = lwPt(o, 0.4 + h, (w / 2) * side),
      B = lwPt(o, 0.4 + h, (w / 2) * -side),
      Dp = lwPt(o, 0.4, (w / 2) * side);
    const nxw = -side * _cs.sn,
      nzw = side * _cs.ch;
    // só desenha se a câmera enxerga a face (normal aponta para a pista)
    if ((CAM.x - A[0]) * nxw + (CAM.z - A[2]) * nzw <= 0) return;
    if (!projectPoint(A[0], A[1], A[2])) return;
    const ax = _pv.x,
      ay = _pv.y;
    if (!projectPoint(B[0], B[1], B[2])) return;
    const bx = _pv.x,
      by = _pv.y;
    if (!projectPoint(Dp[0], Dp[1], Dp[2])) return;
    const dx = _pv.x,
      dy = _pv.y;
    const TW = 100,
      TH = 30;
    ctx.save();
    ctx.transform((bx - ax) / TW, (by - ay) / TW, (dx - ax) / TH, (dy - ay) / TH, ax, ay);
    ctx.font = '800 22px "Segoe UI",sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fogMix(255 - c[0] * 0.8, 255 - c[1] * 0.8, 255 - c[2] * 0.8, fog);
    let fs = 22;
    while (fs > 8 && ctx.measureText(it.text).width > TW * 0.92) {
      fs -= 2;
      ctx.font = `800 ${fs}px "Segoe UI",sans-serif`;
    }
    ctx.fillText(it.text, TW / 2, TH / 2 + 1);
    ctx.restore();
  }
}
function drawTires(it, W, fog) {
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  const red = hash01(it.v * 50) > 0.5;
  for (let t = 0; t < 3; t++)
    addTier(0, 0, t * 0.34, 0.55 - t * 0.03, 0.55 - t * 0.03, 0.52 - t * 0.03, 0.52 - t * 0.03, 0.33, t === 1 && red ? [190, 36, 36] : [26, 26, 29], 0.1, W, fog);
  flushFaces(start);
}
function drawMarker(it, W, fog) {
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 0.1, 0.1, 0.08, 0.08, 1.4, [232, 232, 232], 0.2, W, fog);
  addTier(0, 0, 1.4, 0.11, 0.11, 0.11, 0.11, 0.35, [210, 40, 40], 0.2, W, fog);
  flushFaces(start);
}
// cerca de proteção: postes + tela translúcida
function drawFence(it, W, fog) {
  const T = GAME.track;
  const p1 = T.point(it.s + 12, it.off);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 0.09, 0.09, 0.09, 0.09, 4.4, [70, 74, 82], 0, W, fog);
  flushFaces(start);
  _win[0] = it.wx;
  _win[1] = it.wy + 1.2;
  _win[2] = it.wz;
  _win[3] = p1.x;
  _win[4] = p1.y + 1.2;
  _win[5] = p1.z;
  _win[6] = p1.x;
  _win[7] = p1.y + 4.3;
  _win[8] = p1.z;
  _win[9] = it.wx;
  _win[10] = it.wy + 4.3;
  _win[11] = it.wz;
  fillPoly3(_win, 4, `rgba(46,52,60,${0.3 * (1 - fog)})`);
}

/* ---------- pórtico de largada ---------- */
function drawGantry(W, fog) {
  const T = GAME.track;
  const halfW = T.halfW;
  const p0 = T.point(0, 0);
  const yaw = T.theta[T.idxAt(0)];
  const h = 8.5;
  const span = halfW + 2.4;
  const start = _nf;
  setFrame(p0.x, p0.y, p0.z, yaw);
  addTier(-span, 0, 0, 0.5, 0.5, 0.42, 0.42, h, [48, 50, 58], 0.2, W, fog);
  addTier(span, 0, 0, 0.5, 0.5, 0.42, 0.42, h, [48, 50, 58], 0.2, W, fog);
  addTier(0, 0, h, span, 0.65, span, 0.65, 1.8, [26, 28, 34], 0.3, W, fog, true);
  // faixa superior com cor da equipe
  addTier(0, 0, h + 1.8, span * 0.97, 0.3, span * 0.97, 0.3, 0.35, [200, 30, 36], 0.4, W, fog);
  flushFaces(start);
  // luzes de largada (5 pares) na face de aproximação
  const lights = GAME.clock.lights;
  const gridPhase =
    GAME.state === "grid" || (GAME.state === "paused" && GAME.prevState === "grid");
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5;
    const w = lwPt(lerp(-halfW * 0.8, halfW * 0.8, u), h + 0.9, -0.7);
    const on = gridPhase && i < lights;
    if (!projectPoint(w[0], w[1], w[2])) continue;
    const rr = clamp((0.45 * _f) / _pv.z, 2, 14);
    ctx.beginPath();
    ctx.arc(_pv.x, _pv.y, rr, 0, TAU);
    ctx.fillStyle = on ? "rgb(255,40,34)" : "rgb(50,16,16)";
    ctx.fill();
    if (on) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const gr = ctx.createRadialGradient(_pv.x, _pv.y, rr * 0.3, _pv.x, _pv.y, rr * 3.4);
      gr.addColorStop(0, "rgba(255,70,50,0.7)");
      gr.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(_pv.x - rr * 3.4, _pv.y - rr * 3.4, rr * 6.8, rr * 6.8);
      ctx.restore();
    }
  }
}

/* ---------- objetos de variedade ---------- */
const FLAG_PAL = [[210, 36, 40], [240, 240, 242], [30, 76, 170], [238, 190, 30], [30, 130, 84]];
// bandeira ondulando num mastro alto
function drawFlag(it, W, fog) {
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 0.06, 0.06, 0.04, 0.04, 7.5, [210, 212, 218], 0.3, W, fog);
  flushFaces(start);
  const c = FLAG_PAL[Math.floor(it.v * FLAG_PAL.length) % FLAG_PAL.length];
  const c2 = FLAG_PAL[(Math.floor(it.v * FLAG_PAL.length) + 2) % FLAG_PAL.length];
  const t = performance.now() / 1000 + it.s;
  const wy = Math.sin(t * 3) * 0.22,
    wx = Math.sin(t * 2.3) * 0.35;
  const L0 = 0.05,
    L1 = 3.3;
  const pts = [
    lwPt(0, 7.4, L0), lwPt(wx, 7.4 + wy, L1), lwPt(wx, 6.55 + wy, L1), lwPt(0, 6.55, L0),
    lwPt(0, 6.55, L0), lwPt(wx, 6.55 + wy, L1), lwPt(wx, 5.7 + wy, L1), lwPt(0, 5.7, L0),
  ];
  const sh = 0.82 + 0.18 * Math.sin(t * 3 + 1);
  for (let q = 0; q < 2; q++) {
    for (let k = 0; k < 4; k++) {
      _win[k * 3] = pts[q * 4 + k][0];
      _win[k * 3 + 1] = pts[q * 4 + k][1];
      _win[k * 3 + 2] = pts[q * 4 + k][2];
    }
    const col = q ? c2 : c;
    fillPoly3(_win, 4, fogMix(col[0] * sh, col[1] * sh, col[2] * sh, fog));
  }
}
// poste de luz urbano (acende em tempo fechado)
function drawLamp(it, W, fog) {
  const side = Math.sign(it.off);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 0.09, 0.09, 0.06, 0.06, 9, [78, 82, 90], 0.2, W, fog);
  addTier(-side * 0.9, 0, 9, 0.9, 0.05, 0.9, 0.05, 0.12, [78, 82, 90], 0.2, W, fog);
  addTier(-side * 1.7, 0, 8.85, 0.28, 0.14, 0.28, 0.14, 0.14, [240, 238, 214], 0, W, fog);
  flushFaces(start);
  if (W.sun < 0.6 && _mirY === null) {
    const w = lwPt(-side * 1.7, 8.8, 0);
    if (projectPoint(w[0], w[1], w[2])) {
      const rr = clamp((1.6 * _f) / _pv.z, 3, 40);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const gr = ctx.createRadialGradient(_pv.x, _pv.y, 0, _pv.x, _pv.y, rr);
      gr.addColorStop(0, `rgba(255,236,170,${0.5 * (1 - fog)})`);
      gr.addColorStop(1, "rgba(255,220,140,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(_pv.x - rr, _pv.y - rr, rr * 2, rr * 2);
      ctx.restore();
    }
  }
}
function drawHay(it, W, fog) {
  const start = _nf;
  const c = [196 + it.v * 30, 164 + it.v * 20, 76];
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, -0.65, 0, 0.55, 0.6, 0.55, 0.6, 0.6, c, 0, W, fog);
  addTier(0, 0.65, 0, 0.55, 0.6, 0.55, 0.6, 0.6, c, 0, W, fog);
  addTier(0, 0, 0.6, 0.5, 0.6, 0.5, 0.6, 0.55, [c[0] * 0.95, c[1] * 0.95, c[2]], 0, W, fog);
  flushFaces(start);
}
// casa: telhado de duas águas (campo), terraço (deserto), casinha azul (litoral)
function drawHouse(it, W, fog, d, sc) {
  const w = it.size,
    dp = w * 0.7,
    h = w * 0.42;
  const wall = sc === "desert" ? [200, 156, 110] : sc === "coast" ? [240, 238, 232] : [228, 212, 178];
  const roof = sc === "coast" ? [40, 98, 170] : [178, 78, 50];
  const side = Math.sign(it.off);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw + (it.v - 0.5) * 0.5);
  addTier(0, 0, 0, dp / 2, w / 2, dp / 2, w / 2, h, wall, 0.1, W, fog);
  if (sc === "desert") {
    addTier(0, 0, h, dp / 2 + 0.2, w / 2 + 0.2, dp / 2 + 0.2, w / 2 + 0.2, 0.35, [168, 128, 90], 0, W, fog);
    addTier(dp * 0.2, -w * 0.25, h, 0.9, 0.9, 0.9, 0.9, 1.4, wall, 0.1, W, fog);
  } else {
    addTier(0, 0, h, dp / 2 + 0.5, w / 2 + 0.5, 0.15, w / 2 + 0.15, h * 0.6, roof, 0.2, W, fog);
    addTier(dp * 0.15, w * 0.2, h, 0.35, 0.35, 0.3, 0.3, h * 0.55, [150, 120, 100], 0, W, fog);
  }
  flushFaces(start);
  if (d < 140) {
    // porta e janelas na fachada voltada para a pista
    const fx = -side * (dp / 2 + 0.06);
    const spots = [[-w * 0.28, 1.0, 1.1], [w * 0.28, 1.0, 1.1], [0, 0, 1.0]];
    for (let k = 0; k < 3; k++) {
      const z = spots[k][0],
        y0 = k === 2 ? 0 : h * 0.4,
        y1 = k === 2 ? h * 0.62 : h * 0.75,
        hw = k === 2 ? 0.45 : 0.5;
      const P = [lwPt(fx, y0, z - hw), lwPt(fx, y0, z + hw), lwPt(fx, y1, z + hw), lwPt(fx, y1, z - hw)];
      for (let q = 0; q < 4; q++) {
        _win[q * 3] = P[q][0];
        _win[q * 3 + 1] = P[q][1];
        _win[q * 3 + 2] = P[q][2];
      }
      fillPoly3(_win, 4, k === 2 ? fogMix(94, 62, 44, fog) : fogMix(52 + W.sun * 40, 66 + W.sun * 40, 86 + W.sun * 40, fog));
    }
  }
}
// moinho com velas girando
function drawWindmill(it, W, fog) {
  const side = Math.sign(it.off);
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 2.4, 2.4, 1.5, 1.5, 14, [228, 222, 206], 0.05, W, fog);
  addTier(0, 0, 14, 1.7, 1.7, 0.4, 0.4, 2.2, [112, 72, 52], 0, W, fog);
  flushFaces(start);
  const lx = -side * 1.9;
  const rot = performance.now() / 1000 * 0.7 + it.v * 6;
  const sh = 0.8 + 0.2 * W.sun;
  for (let k = 0; k < 4; k++) {
    const ang = rot + (k * Math.PI) / 2;
    const dz = Math.cos(ang),
      dy = Math.sin(ang);
    const nz = -dy,
      ny = dz;
    const r0 = 1.2,
      r1 = 9.5;
    const P = [
      lwPt(lx, 14.8 + dy * r0 + ny * 0.2, dz * r0 + nz * 0.2),
      lwPt(lx, 14.8 + dy * r1 + ny * 0.2, dz * r1 + nz * 0.2),
      lwPt(lx, 14.8 + dy * r1 - ny * 1.0, dz * r1 - nz * 1.0),
      lwPt(lx, 14.8 + dy * r0 - ny * 0.5, dz * r0 - nz * 0.5),
    ];
    for (let q = 0; q < 4; q++) {
      _win[q * 3] = P[q][0];
      _win[q * 3 + 1] = P[q][1];
      _win[q * 3 + 2] = P[q][2];
    }
    fillPoly3(_win, 4, fogMix(238 * sh, 232 * sh, 214 * sh, fog));
  }
}
// tenda de hospitalidade (perto das arquibancadas)
function drawTent(it, W, fog) {
  const c = SEAT_COLS[Math.floor(it.v * SEAT_COLS.length) % SEAT_COLS.length];
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 3, 4.5, 3, 4.5, 2.4, [238, 238, 240], 0.1, W, fog);
  addTier(0, 0, 2.4, 3.4, 4.9, 0.2, 4.9, 1.7, c, 0.3, W, fog);
  flushFaces(start);
}
function drawUmbrella(it, W, fog) {
  const pal = [[220, 50, 50], [250, 200, 40], [40, 120, 210], [240, 130, 40], [250, 250, 250]];
  const c = pal[Math.floor(it.v * pal.length) % pal.length];
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  addTier(0, 0, 0, 0.04, 0.04, 0.04, 0.04, 2.3, [220, 220, 220], 0, W, fog);
  addTier(0, 0, 2.0, 1.25, 1.25, 0.1, 0.1, 0.45, c, 0.2, W, fog);
  setYaw(it.yaw + 0.785);
  addTier(0, 0, 2.0, 1.1, 1.1, 0.1, 0.1, 0.42, [c[0] * 0.92, c[1] * 0.92, c[2] * 0.92], 0.2, W, fog);
  flushFaces(start);
}
function drawLighthouse(it, W, fog) {
  const H = it.size;
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  for (let k = 0; k < 4; k++) {
    const a0 = H * 0.07 * (1 - k * 0.13),
      a1 = H * 0.07 * (1 - (k + 1) * 0.13);
    addTier(0, 0, k * H * 0.2, a0, a0, a1, a1, H * 0.2, k % 2 ? [208, 40, 40] : [240, 240, 238], 0.15, W, fog);
  }
  addTier(0, 0, H * 0.8, H * 0.05, H * 0.05, H * 0.05, H * 0.05, H * 0.03, [40, 42, 48], 0, W, fog);
  addTier(0, 0, H * 0.83, H * 0.035, H * 0.035, H * 0.035, H * 0.035, H * 0.06, [252, 240, 170], 0, W, fog);
  addTier(0, 0, H * 0.89, H * 0.05, H * 0.05, H * 0.005, H * 0.005, H * 0.07, [208, 40, 40], 0.2, W, fog);
  flushFaces(start);
}
function drawFlowers(it, W, fog, d) {
  if (d > 220) return;
  const s = it.size;
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.v * TAU);
  addTier(0, 0, 0, s * 0.9, s * 0.8, s * 0.8, s * 0.7, s * 0.18, [58, 112, 50], 0, W, fog);
  const pal = [[220, 50, 70], [250, 210, 50], [170, 90, 220], [250, 250, 250], [240, 130, 40]];
  const c = pal[Math.floor(it.v * 97) % pal.length];
  for (let k = 0; k < 6; k++) {
    const hx = hash01(it.v * 31 + k) - 0.5,
      hz = hash01(it.v * 17 + k * 3) - 0.5;
    addTier(hx * s * 1.2, hz * s * 1.1, s * 0.17, s * 0.14, s * 0.14, s * 0.11, s * 0.11, s * 0.14, c, 0, W, fog);
  }
  flushFaces(start);
}
function drawDeadTree(it, W, fog) {
  const h = it.size;
  const c = [112, 96, 82];
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.v * TAU);
  addTier(0, 0, 0, h * 0.05, h * 0.05, h * 0.02, h * 0.02, h * 0.85, c, 0, W, fog);
  addTier(h * 0.16, 0, h * 0.45, h * 0.025, h * 0.025, h * 0.015, h * 0.015, h * 0.35, c, 0, W, fog);
  addTier(-h * 0.14, h * 0.04, h * 0.55, h * 0.02, h * 0.02, h * 0.012, h * 0.012, h * 0.3, c, 0, W, fog);
  addTier(h * 0.05, -h * 0.1, h * 0.7, h * 0.018, h * 0.018, h * 0.01, h * 0.01, h * 0.25, c, 0, W, fog);
  flushFaces(start);
}
function drawAgave(it, W, fog) {
  const s = it.size;
  setFrame(it.wx, it.wy, it.wz, it.v * TAU);
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + it.v;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const px = -sa * s * 0.1,
      pz = ca * s * 0.1;
    const base = lwPt(0, 0.05, 0),
      tip = lwPt(ca * s * 0.7, s * 0.55, sa * s * 0.7),
      mid = lwPt(ca * s * 0.3, s * 0.2, sa * s * 0.3);
    _win[0] = base[0];
    _win[1] = base[1];
    _win[2] = base[2];
    _win[3] = mid[0] + px;
    _win[4] = mid[1];
    _win[5] = mid[2] + pz;
    _win[6] = tip[0];
    _win[7] = tip[1];
    _win[8] = tip[2];
    _win[9] = mid[0] - px;
    _win[10] = mid[1];
    _win[11] = mid[2] - pz;
    const sh = 0.75 + 0.25 * Math.abs(Math.cos(a - 2.4)) * W.sun;
    fillPoly3(_win, 4, fogMix(94 * sh, 142 * sh, 120 * sh, fog));
  }
}

/* ---------- pit lane ---------- */
// garagem de equipe: a face de entrada fica sobre o item (lx = 0) e o prédio
// se estende para longe da pista; o box pintado fica do lado da pista
function drawGarage(it, W, fog, d) {
  const t = TEAMS[it.team];
  const pri = hexToRgb(t.pri),
    sec = hexToRgb(t.sec);
  const w = it.size,
    D = 9,
    H = 4.6;
  const toLane = -Math.sign(it.off); // sentido do eixo lateral que aponta para a pista
  const start = _nf;
  setFrame(it.wx, it.wy, it.wz, it.yaw);
  // corpo e teto
  addTier(-toLane * (D / 2), 0, 0, D / 2, w / 2, D / 2, w / 2, H, [188, 190, 196], 0.1, W, fog);
  addTier(-toLane * (D / 2), 0, H, D / 2 + 0.3, w / 2 + 0.3, D / 2 + 0.3, w / 2 + 0.3, 0.35, [96, 98, 106], 0.1, W, fog);
  // porta (abertura escura) e viga frontal com a cor da equipe
  addTier(toLane * 0.06, 0, 0, 0.05, w * 0.44, 0.05, w * 0.44, H - 1.5, [24, 26, 30], 0, W, fog);
  addTier(toLane * 0.5, 0, H - 1.4, 0.9, w / 2, 0.9, w / 2, 1.4, pri, 0.35, W, fog);
  addTier(toLane * 0.5, 0, H - 1.55, 0.92, w / 2, 0.92, w / 2, 0.15, sec, 0.2, W, fog);
  // pilhas de pneus ao lado da porta
  for (const e of [-1, 1])
    addTier(toLane * 1.4, e * (w / 2 - 1.1), 0, 0.55, 0.55, 0.5, 0.5, 1.3, [26, 26, 29], 0, W, fog);
  // área do box: contorno pintado na pista, na cor da equipe
  const bx = toLane * 5.4,
    bz = 3.4,
    ba = 2.8;
  addTier(bx, -bz, 0, ba, 0.09, ba, 0.09, 0.02, pri, 0, W, fog);
  addTier(bx, bz, 0, ba, 0.09, ba, 0.09, 0.02, pri, 0, W, fog);
  addTier(bx - ba, 0, 0, 0.09, bz, 0.09, bz, 0.02, pri, 0, W, fog);
  addTier(bx + ba, 0, 0, 0.09, bz, 0.09, bz, 0.02, pri, 0, W, fog);
  flushFaces(start);
  if (d < 90) {
    // sigla da equipe sobre a viga, voltada para a pista
    const P = [lwPt(toLane * 1.42, H - 0.1, -w * 0.22), lwPt(toLane * 1.42, H - 0.1, w * 0.22), lwPt(toLane * 1.42, H - 1.3, -w * 0.22)];
    const nxw = toLane * _cs.sn,
      nzw = -toLane * _cs.ch;
    if ((CAM.x - P[0][0]) * nxw + (CAM.z - P[0][2]) * nzw <= 0) return;
    // o canto esquerdo visto da pista depende do lado dos boxes
    const flip = toLane < 0;
    const A = flip ? P[1] : P[0];
    const B = flip ? P[0] : P[1];
    const Dp = flip ? lwPt(toLane * 1.42, H - 1.3, w * 0.22) : P[2];
    if (!projectPoint(A[0], A[1], A[2])) return;
    const ax = _pv.x,
      ay = _pv.y;
    if (!projectPoint(B[0], B[1], B[2])) return;
    const bx = _pv.x,
      by = _pv.y;
    if (!projectPoint(Dp[0], Dp[1], Dp[2])) return;
    const dx = _pv.x,
      dy = _pv.y;
    const TW = 80,
      TH = 40;
    ctx.save();
    ctx.transform((bx - ax) / TW, (by - ay) / TW, (dx - ax) / TH, (dy - ay) / TH, ax, ay);
    ctx.font = '800 26px "Segoe UI",sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fogMix(sec[0], sec[1], sec[2], fog);
    ctx.fillText(t.short, TW / 2, TH / 2 + 1);
    ctx.restore();
  }
}

/* ---------- laço principal do cenário ---------- */
const _visItems = [];
// sombra projetada no chão (cápsula: base + base deslocada na direção oposta ao sol)
const _shPts = new Float64Array(3 * 14);
const SHADOW_DEF = {
  tree: [0.3, 1.0], bush: [0.5, 0.5], rock: [0.5, 0.4], cactus: [0.12, 1.0], building: [0.4, 0.9],
  house: [0.4, 0.9], lamp: [0.06, 1.0], lighthouse: [0.12, 1.0], windmill: [0.25, 0.9], deadtree: [0.15, 0.9],
  tent: [0.5, 0.5], hay: [0.5, 0.5], flag: [0.04, 1.0],
};
function drawShadow(it, W, fog, d) {
  const def = SHADOW_DEF[it.type];
  if (!def || W.sun < 0.15 || d > 240 || fog > 0.9) return;
  let h = it.size || 3;
  if (it.type === "lamp") h = 9;
  if (it.type === "flag") h = 12;
  const r = Math.max(0.12, h * def[0]);
  const len = Math.min(60, h * def[1] * 1.9);
  const hl = Math.hypot(SUN_X, SUN_Z) || 1;
  const dx = -SUN_X / hl,
    dz = -SUN_Z / hl;
  const y = it.wy + 0.04;
  const n = 14;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const cx = Math.cos(a) * r,
      cz = Math.sin(a) * r * 0.8;
    const fwd = cx * dx + cz * dz > 0 ? len : 0;
    _shPts[k * 3] = it.wx + cx + dx * fwd;
    _shPts[k * 3 + 1] = y;
    _shPts[k * 3 + 2] = it.wz + cz + dz * fwd;
  }
  fillPoly3(_shPts, n, `rgba(0,0,0,${(0.36 * W.sun * (1 - fog)).toFixed(3)})`);
}
// reflexos do cenário no asfalto molhado: itens espelhados no plano da pista, recortados à área da pista
const MIRROR_TYPES = { tree: 1, building: 1, house: 1, lighthouse: 1, windmill: 1, lamp: 1, stand: 1, tent: 1, flag: 1, umbrella: 1 };
function drawSceneryReflections(W, camS) {
  const T = GAME.track;
  const halfW = T.halfW;
  const i0 = T.idxAt(camS);
  const M = T.M;
  // contorno da pista (até ~150 m) em tela
  const left = [],
    right = [];
  for (let k = -2; k < 75; k++) {
    const i = (((i0 + k) % M) + M) % M;
    const th = T.theta[i],
      sn = Math.sin(th),
      cs = Math.cos(th);
    if (!projectPoint(T.px[i] + sn * halfW, T.py[i], T.pz[i] - cs * halfW)) continue;
    const lx = _pv.x,
      ly = _pv.y;
    if (!projectPoint(T.px[i] - sn * halfW, T.py[i], T.pz[i] + cs * halfW)) continue;
    left.push(lx, ly);
    right.push(_pv.x, _pv.y);
  }
  if (left.length < 8) return;
  ctx.save();
  ctx.beginPath();
  for (let q = 0; q < left.length; q += 2) q ? ctx.lineTo(left[q], left[q + 1]) : ctx.moveTo(left[q], left[q + 1]);
  for (let q = right.length - 2; q >= 0; q -= 2) ctx.lineTo(right[q], right[q + 1]);
  ctx.closePath();
  ctx.clip();
  for (const it of _visItems) {
    if (!MIRROR_TYPES[it.type] || it._d > 140 || Math.abs(it.off) > halfW + 60) continue;
    const fog = fogAt(it._d, W.fog);
    if (fog > 0.8) continue;
    _mirY = it.wy;
    _mirA = 0.34 * Math.min(1, W.rain) * (1 - fog);
    const d = it._d,
      sc = T.def.scenery;
    switch (it.type) {
      case "tree": drawTree(it, W, fog, d, sc); break;
      case "building": drawBuilding(it, W, fog, d, sc); break;
      case "stand": drawStand(it, W, fog, d); break;
      case "flag": drawFlag(it, W, fog); break;
      case "lamp": drawLamp(it, W, fog); break;
      case "house": drawHouse(it, W, fog, d, sc); break;
      case "windmill": drawWindmill(it, W, fog); break;
      case "tent": drawTent(it, W, fog); break;
      case "umbrella": drawUmbrella(it, W, fog); break;
      case "lighthouse": drawLighthouse(it, W, fog); break;
    }
    _mirY = null;
  }
  _mirY = null;
  ctx.restore();
}
function drawSceneryItems(W, camS) {
  const T = GAME.track;
  const L = T.L;
  const sc = T.def.scenery;
  const behind = 40,
    ahead = TUNE.drawDist;
  _visItems.length = 0;
  _winBudget = 1500;
  for (const it of T.scenery) {
    if (it.wx === undefined) {
      const p = T.point(it.s, it.off);
      it.wx = p.x;
      it.wy = p.y;
      it.wz = p.z;
      it.yaw = T.theta[T.idxAt(it.s)];
    }
    // arquibancadas são longas: ainda contam enquanto o fim estiver à frente
    const len = it.type === "stand" ? it.size : 0;
    let rel = it.s - camS;
    if (rel < -behind - len) rel += L;
    if (rel > ahead || rel + len < -behind) continue;
    const d = it.type === "gantry" ? Math.abs(rel) : Math.hypot(it.wx - CAM.x, it.wz - CAM.z);
    if (d > ahead + 20) continue;
    it._d = d;
    _visItems.push(it);
  }
  _visItems.sort((a, b) => b._d - a._d);
  ctx.save();
  if (W.rain > 0) drawSceneryReflections(W, camS);
  for (const it of _visItems) {
    const d = it._d;
    const fog = fogAt(d, W.fog);
    if (fog > 0.985) continue;
    // descarta o que está atrás/fora do campo de visão (exceto estruturas longas)
    if (it.type !== "stand" && it.type !== "gantry" && d > 25) {
      if (!projectPoint(it.wx, it.wy + Math.min(it.size || 2, 8) * 0.5, it.wz)) continue;
      const m = ((it.size || 4) * _f) / _pv.z + 40;
      if (_pv.x < -m || _pv.x > VW + m) continue;
    }
    drawShadow(it, W, fog, d);
    switch (it.type) {
      case "tree": drawTree(it, W, fog, d, sc); break;
      case "rock": drawRock(it, W, fog); break;
      case "cactus": drawCactus(it, W, fog); break;
      case "bush": drawBush(it, W, fog, sc); break;
      case "dune": drawDune(it, W, fog); break;
      case "building": drawBuilding(it, W, fog, d, sc); break;
      case "stand": drawStand(it, W, fog, d); break;
      case "board": drawBoard(it, W, fog, d); break;
      case "tires": drawTires(it, W, fog); break;
      case "marker": drawMarker(it, W, fog); break;
      case "fence": drawFence(it, W, fog); break;
      case "gantry": drawGantry(W, fog); break;
      case "garage": drawGarage(it, W, fog, d); break;
      case "flag": drawFlag(it, W, fog); break;
      case "lamp": drawLamp(it, W, fog); break;
      case "hay": drawHay(it, W, fog); break;
      case "house": drawHouse(it, W, fog, d, sc); break;
      case "windmill": drawWindmill(it, W, fog); break;
      case "tent": drawTent(it, W, fog); break;
      case "umbrella": drawUmbrella(it, W, fog); break;
      case "lighthouse": drawLighthouse(it, W, fog); break;
      case "flowers": drawFlowers(it, W, fog, d); break;
      case "deadtree": drawDeadTree(it, W, fog); break;
      case "agave": drawAgave(it, W, fog); break;
    }
  }
  ctx.restore();
}

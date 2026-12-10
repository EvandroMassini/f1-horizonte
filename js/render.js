"use strict";
/* =====================================================================
 6. RENDERIZADOR — projeção 3D em Canvas 2D, céu, pista, cenário, carros
 ===================================================================== */
const cv = $("cv"),
  ctx = cv.getContext("2d", { alpha: false });
let VW = 0,
  VH = 0,
  DPR = 1,
  SCX = 0,
  SCY = 0; // tamanho da cena (CSS px) e offset
const CAM = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 74 };
let _sy = 0,
  _cy = 1,
  _sp = 0,
  _cp = 1,
  _f = 500,
  _cx = 0,
  _cys = 0;

function resize() {
  const W = innerWidth,
    H = innerHeight;
  // barras superior/inferior: mantém proporção 16:9 da cena
  const sceneH = Math.min(H, Math.round((W * 9) / 16));
  // fator de escala da interface HTML (menu, pausa, resultados): referência 1280×720
  document.documentElement.style.setProperty("--ui", String(Math.max(1, Math.min(3, W / 1280, H / 720)).toFixed(3)));
  VW = W;
  VH = sceneH;
  DPR = Math.min(devicePixelRatio || 1, VW * VH > 2600000 ? 1.5 : 2);
  cv.style.width = W + "px";
  cv.style.height = sceneH + "px";
  cv.style.left = "0px";
  cv.style.top = Math.round((H - sceneH) / 2) + "px";
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(sceneH * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  _cx = W / 2;
  _cys = sceneH / 2;
}
addEventListener("resize", resize);

/* ---------- projeção ---------- */
function camTrig() {
  _sy = Math.sin(CAM.yaw);
  _cy = Math.cos(CAM.yaw);
  _sp = Math.sin(CAM.pitch);
  _cp = Math.cos(CAM.pitch);
  _f = VH / 2 / Math.tan((CAM.fov * Math.PI) / 360);
}
// projeta ponto do mundo → [sx, sy, vz]; retorna false se atrás do near
const _pv = { x: 0, y: 0, z: 0 };
function projectPoint(x, y, z) {
  const dx = x - CAM.x,
    dy = y - CAM.y,
    dz = z - CAM.z;
  const vx = dx * _cy - dz * _sy;
  let vz = dx * _sy + dz * _cy;
  const vy = dy;
  const vy2 = vy * _cp - vz * _sp;
  const vz2 = vz * _cp + vy * _sp;
  if (vz2 < 0.22) return false;
  _pv.x = _cx + (vx * _f) / vz2;
  _pv.y = _cys - (vy2 * _f) / vz2;
  _pv.z = vz2;
  return true;
}
// scratch para polígonos
const PX = new Float64Array(16),
  PY = new Float64Array(16),
  PZ = new Float64Array(16);
const CXs = new Float64Array(24),
  CYs = new Float64Array(24),
  CZs = new Float64Array(24),
  OXs = new Float64Array(24),
  OYs = new Float64Array(24),
  OZs = new Float64Array(24);
// modo espelho (reflexos no molhado): reflete y no plano _mirY e usa alfa _mirA
let _mirY = null,
  _mirA = 1;
function fillPoly3(pts, n, style) {
  // pts: Float64Array [x,y,z]*n — transforma, recorta near, preenche
  let m = 0;
  for (let i = 0; i < n; i++) {
    const dx = pts[i * 3] - CAM.x,
      dy = (_mirY === null ? pts[i * 3 + 1] : 2 * _mirY - pts[i * 3 + 1]) - CAM.y,
      dz = pts[i * 3 + 2] - CAM.z;
    const vx = dx * _cy - dz * _sy;
    const vz = dx * _sy + dz * _cy;
    const vy2 = dy * _cp - vz * _sp;
    const vz2 = vz * _cp + dy * _sp;
    if (m < 20) {
      CXs[m] = vx;
      CYs[m] = vy2;
      CZs[m] = vz2;
      m++;
    }
  }
  if (m < 3) return;
  // recorte contra o plano_near (Sutherland–Hodgman 3D→2D)
  const NEAR = 0.3;
  let on = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const zi = CZs[i],
      zj = CZs[j];
    const inI = zi >= NEAR,
      inJ = zj >= NEAR;
    if (inI) {
      if (on < 20) {
        OXs[on] = CXs[i];
        OYs[on] = CYs[i];
        OZs[on] = zi;
        on++;
      }
    }
    if (inI !== inJ) {
      const t = (NEAR - zi) / (zj - zi);
      if (on < 21) {
        OXs[on] = CXs[i] + (CXs[j] - CXs[i]) * t;
        OYs[on] = CYs[i] + (CYs[j] - CYs[i]) * t;
        OZs[on] = NEAR;
        on++;
      }
    }
  }
  if (on < 3) return;
  ctx.beginPath();
  for (let i = 0; i < on; i++) {
    const sx = _cx + (OXs[i] * _f) / OZs[i];
    const sy = _cys - (OYs[i] * _f) / OZs[i];
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fillStyle = style;
  if (_mirY !== null) {
    ctx.globalAlpha = _mirA;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else ctx.fill();
}
const _quad = new Float64Array(12);
function quad3(x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4, style) {
  _quad[0] = x1;
  _quad[1] = y1;
  _quad[2] = z1;
  _quad[3] = x2;
  _quad[4] = y2;
  _quad[5] = z2;
  _quad[6] = x3;
  _quad[7] = y3;
  _quad[8] = z3;
  _quad[9] = x4;
  _quad[10] = y4;
  _quad[11] = z4;
  fillPoly3(_quad, 4, style);
}

/* ---------- cores / névoa ---------- */
let FOGC = [0, 0, 0];
function fogMix(r, g, b, f) {
  if (f <= 0.004) return `rgb(${r | 0},${g | 0},${b | 0})`;
  const iv = 1 - f;
  return `rgb(${(r * iv + FOGC[0] * f) | 0},${(g * iv + FOGC[1] * f) | 0},${(b * iv + FOGC[2] * f) | 0})`;
}
function fogAt(dist, k) {
  return 1 - Math.exp(-dist * k);
}
function shadeCol(rgb, mul) {
  return [rgb[0] * mul, rgb[1] * mul, rgb[2] * mul];
}

/* ---------- céu, sol, nuvens, cristas distante ---------- */
const clouds = [];
(function initClouds() {
  const rnd = mulberry32(4242);
  for (let i = 0; i < 26; i++) {
    const puffs = [];
    const n = 4 + Math.floor(rnd() * 5);
    for (let p = 0; p < n; p++)
      puffs.push({
        dx: (rnd() - 0.5) * 2.4,
        dy: (rnd() - 0.5) * 0.5,
        r: 0.5 + rnd() * 0.9,
      });
    clouds.push({
      az: rnd() * TAU,
      el: 0.06 + rnd() * 0.5,
      sc: 0.5 + rnd() * 1.6,
      puffs,
      spd: 0.0004 + rnd() * 0.001,
    });
  }
})();
let ridgeA = 0,
  ridgeB = 0;
function makeRidges(seed) {
  const rnd = mulberry32(seed);
  ridgeA = rnd();
  ridgeB = rnd();
}
function ridgeHeight(az, layer) {
  // silhueta procedural determinística
  const s = layer ? ridgeB : ridgeA;
  let h = 0;
  h +=
    Math.sin(az * 3 + s * 40) * 0.5 +
    Math.sin(az * 7 + s * 90) * 0.3 +
    Math.sin(az * 13 + s * 21) * 0.2;
  return 0.5 + 0.5 * h;
}
function drawSky(W, t) {
  const horizonY = _cys + Math.tan(CAM.pitch) * _f;
  // gradiente céu
  const top = W.skyTop,
    hor = W.skyHor;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(2, horizonY));
  g.addColorStop(0, `rgb(${top[0]},${top[1]},${top[2]})`);
  g.addColorStop(0.55, `rgb(${(top[0] * 0.4 + hor[0] * 0.6) | 0},${(top[1] * 0.4 + hor[1] * 0.6) | 0},${(top[2] * 0.4 + hor[2] * 0.6) | 0})`);
  g.addColorStop(1, `rgb(${hor[0]},${hor[1]},${hor[2]})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, Math.max(0, horizonY + 1));
  SUN_SCR.a = 0;
  // sol
  if (W.sun > 0.05) {
    const sunAz = 2.4,
      sunEl = 0.16 + W.sun * 0.1;
    const sx = _cx + Math.tan(wrapAngle(sunAz - CAM.yaw)) * _f;
    const sy = horizonY - sunEl * _f * 2.2;
    if (sx > -400 && sx < VW + 400) {
      SUN_SCR.x = sx;
      SUN_SCR.y = sy;
      SUN_SCR.a = W.sun;
      const rad = 240 * (0.6 + W.haze);
      const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
      const a = 0.55 * W.sun;
      gg.addColorStop(0, `rgba(255,250,230,${a})`);
      gg.addColorStop(0.25, `rgba(255,240,200,${a * 0.5})`);
      gg.addColorStop(1, "rgba(255,240,200,0)");
      ctx.fillStyle = gg;
      ctx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
      ctx.beginPath();
      ctx.arc(sx, sy, 26 + W.sun * 10, 0, TAU);
      ctx.fillStyle = `rgba(255,252,240,${0.9 * W.sun})`;
      ctx.fill();
    }
  }
  // nuvens
  const cloudAmt = Math.max(W.cloud, 0.5 * W.sun);
  if (cloudAmt > 0.02) {
    ctx.save();
    for (const c of clouds) {
      c.az += c.spd * 0.016;
      const rel = wrapAngle(c.az - CAM.yaw);
      if (Math.abs(rel) > 1.5) continue;
      const sx = _cx + Math.tan(rel) * _f;
      const sy = horizonY - c.el * _f * (1.4 - Math.abs(rel) * 0.4);
      const base = 60 * c.sc * (VH / 540);
      const dark = c.el < 0.16 ? W.cloudDark : 0;
      const alpha = cloudAmt * (0.5 + c.el);
      for (const p of c.puffs) {
        const px = sx + p.dx * base,
          py = sy + p.dy * base * 0.5,
          pr = p.r * base * 0.8;
        const gg = ctx.createRadialGradient(
          px,
          py - pr * 0.2,
          pr * 0.1,
          px,
          py,
          pr,
        );
        const lv = 235 - dark * 150;
        gg.addColorStop(
          0,
          `rgba(${lv},${lv},${Math.min(255, lv + 8)},${alpha * 0.75})`,
        );
        gg.addColorStop(1, `rgba(${lv - 30},${lv - 30},${lv - 24},0)`);
        ctx.fillStyle = gg;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
    ctx.restore();
  }
  // crinasdistantes (2 camadas) + terreno base
  const groundCol = fogMix(
    GAME.track.def.scenery === "desert"
      ? 168
      : GAME.track.def.scenery === "coast"
        ? 96
        : 74,
    GAME.track.def.scenery === "desert"
      ? 148
      : GAME.track.def.scenery === "coast"
        ? 116
        : 96,
    GAME.track.def.scenery === "desert"
      ? 108
      : GAME.track.def.scenery === "coast"
        ? 132
        : 62,
    0.55,
  );
  ctx.fillStyle = groundCol;
  ctx.fillRect(0, horizonY, VW, VH - horizonY);
  for (let layer = 0; layer < 2; layer++) {
    const amp =
      (layer ? 26 : 52) *
      (VH / 540) *
      (GAME.track.def.scenery === "mountain"
        ? 2.2
        : GAME.track.def.scenery === "urban"
          ? 0.5
          : 1);
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const az =
        CAM.yaw -
        (CAM.fov * Math.PI) / 360 +
        (u * CAM.fov * Math.PI) / 180;
      const h = ridgeHeight(az, layer) * amp;
      ctx.lineTo(u * VW, horizonY - h);
    }
    ctx.lineTo(VW, horizonY + 2);
    ctx.closePath();
    const base = layer ? [96, 108, 120] : [70, 84, 96];
    ctx.fillStyle = fogMix(
      base[0],
      base[1],
      base[2],
      layer ? 0.5 : 0.3,
    );
    ctx.fill();
  }
}

/* ---------- pista ---------- */
const SEG_SHADE = new Map();
function segShades(track) {
  if (!SEG_SHADE.has(track.def.id)) {
    const rnd = mulberry32(track.def.id.length * 31 + 7);
    const arr = new Float32Array(track.M);
    for (let i = 0; i < track.M; i++) arr[i] = 0.94 + rnd() * 0.12;
    SEG_SHADE.set(track.def.id, arr);
  }
  return SEG_SHADE.get(track.def.id);
}
const SCENERY_COL = {
  forest: {
    grass: [58, 96, 44],
    grass2: [46, 82, 36],
    barrier: [190, 190, 196],
  },
  mountain: {
    grass: [86, 96, 62],
    grass2: [74, 84, 54],
    barrier: [150, 150, 150],
  },
  urban: {
    grass: [92, 92, 96],
    grass2: [80, 80, 86],
    barrier: [120, 122, 128],
  },
  coast: {
    grass: [150, 138, 108],
    grass2: [130, 120, 96],
    barrier: [220, 224, 228],
  },
  desert: {
    grass: [178, 152, 108],
    grass2: [162, 138, 96],
    barrier: [200, 196, 186],
  },
};
// faixa entre dois offsets laterais (esquerda +) do segmento i ao j
// inclinação lateral do piso (m por m): sutil, e usada também pela câmera e pelos carros
function bankAt(T, i) {
  return clamp(T.kappa[i] * 1.5, -0.04, 0.04);
}
function stripQuad(T, i, j, u0i, u1i, u0j, u1j, lift, style) {
  const th = T.theta[i],
    th2 = T.theta[j];
  const tx = Math.cos(th),
    tz = Math.sin(th),
    tx2 = Math.cos(th2),
    tz2 = Math.sin(th2);
  const bank = bankAt(T, i);
  const y0 = T.py[i] + lift,
    y1 = T.py[j] + lift;
  quad3(
    T.px[i] + tz * u0i, y0 - bank * u0i, T.pz[i] - tx * u0i,
    T.px[i] + tz * u1i, y0 - bank * u1i, T.pz[i] - tx * u1i,
    T.px[j] + tz2 * u1j, y1 - bank * u1j, T.pz[j] - tx2 * u1j,
    T.px[j] + tz2 * u0j, y1 - bank * u0j, T.pz[j] - tx2 * u0j,
    style,
  );
}
function drawTrack(W, camS, camIdx) {
  const T = GAME.track;
  const shades = segShades(T);
  const SC = SCENERY_COL[T.def.scenery];
  const wet = W.rain > 0;
  const halfW = T.halfW,
    kerbW = TUNE.kerbW;
  const ds = T.ds,
    M = T.M,
    L = T.L;
  const drawN = Math.min(M, Math.round(TUNE.drawDist / ds));
  const startI = camIdx;
  // faixa de segmentoa desenhar: de trás para frente
  // asfalto mais escuro que a grama, para a pista se destacar mesmo em cenários densos
  const roadBase = wet ? [40, 42, 48] : [58, 60, 66];
  for (let k = drawN; k >= -6; k--) {
    const i = (((startI + k) % M) + M) % M;
    const j = (i + 1) % M;
    const s0 = i * ds,
      s1 = (k === drawN - 1 ? i + 1 : i + 1) * ds;
    const d0 = (k + 6) * ds; // distância aprox da câmera
    const fog = fogAt(Math.max(0, d0), W.fog);
    const sh = shades[i];
    // geometria
    const th = T.theta[i],
      th2 = T.theta[j];
    const bank = bankAt(T, i);
    const y0 = T.py[i],
      y1 = T.py[j];
    const tx = Math.cos(th),
      tz = Math.sin(th),
      tx2 = Math.cos(th2),
      tz2 = Math.sin(th2);
    const xL0 = T.px[i] + tz * halfW,
      zL0 = T.pz[i] - tx * halfW;
    const xR0 = T.px[i] - tz * halfW,
      zR0 = T.pz[i] + tx * halfW;
    const xL1 = T.px[j] + tz2 * halfW,
      zL1 = T.pz[j] - tx2 * halfW;
    const xR1 = T.px[j] - tz2 * halfW,
      zR1 = T.pz[j] + tx2 * halfW;
    const yL0 = y0 - bank * halfW,
      yR0 = y0 + bank * halfW;
    const yL1 = y1 - bank * halfW,
      yR1 = y1 + bank * halfW;
    // grama/lateral (bem mais larga)
    const gExt = T.barrierOff + 46;
    const mow = Math.floor(i / 7) & 1 ? 1.07 : 0.93; // listras de corte
    const gcol = fogMix(
      SC.grass[0] * sh * mow,
      SC.grass[1] * sh * mow,
      SC.grass[2] * sh * mow,
      fog,
    );
    quad3(
        T.px[i] + tz * gExt,
        y0 - 0.08,
        T.pz[i] - tx * gExt,
        T.px[i] - tz * gExt,
        y0 - 0.08,
        T.pz[i] + tx * gExt,
        T.px[j] - tz2 * gExt,
        y1 - 0.08,
        T.pz[j] + tx2 * gExt,
        T.px[j] + tz2 * gExt,
        y1 - 0.08,
        T.pz[j] - tx2 * gExt,
        gcol,
      );
    // barreira externa (muro/armco) nas duas laterais
    const bcol = fogMix(
      SC.barrier[0] * sh,
      SC.barrier[1] * sh,
      SC.barrier[2] * sh,
      fog,
    );
    const bH = 1.15;
    const bo = T.barrierOff;
    // muro do lado dos boxes se afasta na zona do pit lane
    const boR0 = T.barrierAt(s0, -1),
      boR1 = T.barrierAt(s1, -1);
    quad3(
        T.px[i] + tz * bo,
        y0,
        T.pz[i] - tx * bo,
        T.px[i] + tz * bo,
        y0 + bH,
        T.pz[i] - tx * bo,
        T.px[j] + tz2 * bo,
        y1 + bH,
        T.pz[j] - tx2 * bo,
        T.px[j] + tz2 * bo,
        y1,
        T.pz[j] - tx2 * bo,
        bcol,
      );
    quad3(
        T.px[i] - tz * boR0,
        y0,
        T.pz[i] + tx * boR0,
        T.px[i] - tz * boR0,
        y0 + bH,
        T.pz[i] + tx * boR0,
        T.px[j] - tz2 * boR1,
        y1 + bH,
        T.pz[j] + tx2 * boR1,
        T.px[j] - tz2 * boR1,
        y1,
        T.pz[j] + tx2 * boR1,
        fogMix(
          SC.barrier[0] * sh * 0.8,
          SC.barrier[1] * sh * 0.8,
          SC.barrier[2] * sh * 0.85,
          fog,
        ),
      );
    // grama mosqueada: manchas claras/escuras em faixas laterais, para dar textura e escala
    if (d0 < 240) {
      const w0 = halfW + kerbW + 3.2;
      for (let band = 0; band < 3; band++) {
        const hb = hashFence(Math.floor(i / 5) * 3 + band + 11.3);
        if (hb < 0.45) continue;
        const a = w0 + band * 5.5,
          b = Math.min(a + 5.5, bo - 0.3);
        if (b <= a) continue;
        const col = hb > 0.78 ? `rgba(0,0,0,${0.08 * (1 - fog)})` : `rgba(255,250,190,${0.05 * (1 - fog)})`;
        stripQuad(T, i, j, a, b, a, b, -0.06, col);
        const hb2 = hashFence(Math.floor(i / 5) * 3 + band + 41.9);
        if (hb2 > 0.5 && T.pitTaper(s0) < 0.01) stripQuad(T, i, j, -b, -a, -b, -a, -0.06, hb2 > 0.8 ? `rgba(0,0,0,${0.08 * (1 - fog)})` : `rgba(255,250,190,${0.05 * (1 - fog)})`);
      }
    }
    // faixa de grama batida/gasta junto à zebra (run-off)
    if (d0 < 500) {
      // grama batida: mistura grama com terra clara
      const wc = fogMix(
        (SC.grass[0] * 0.65 + 150 * 0.35) * sh * 1.04,
        (SC.grass[1] * 0.65 + 138 * 0.35) * sh * 1.04,
        (SC.grass[2] * 0.65 + 104 * 0.35) * sh * 1.04,
        fog,
      );
      const w0 = halfW + kerbW,
        w1 = Math.min(bo - 0.3, w0 + 3.2);
      stripQuad(T, i, j, w0, w1, w0, w1, -0.05, wc);
      if (T.pitTaper(s0) < 0.01 && T.pitTaper(s1) < 0.01) stripQuad(T, i, j, -w1, -w0, -w1, -w0, -0.05, wc);
    }
    // asfalto
    let rmul = sh * (Math.floor(i / 13) & 1 ? 1.045 : 0.975); // juntas do asfalto
    if (wet) rmul *= 0.82;
    const road = fogMix(
      roadBase[0] * rmul,
      roadBase[1] * rmul,
      roadBase[2] * rmul,
      fog,
    );
    quad3(
        xL0,
        yL0,
        zL0,
        xR0,
        yR0,
        zR0,
        xR1,
        yR1,
        zR1,
        xL1,
        yL1,
        zL1,
        road,
      );
    // detalhes do asfalto: remendos, linha de borracha, manchas de frenagem (só perto)
    if (d0 < 340) {
      const fa = 1 - fog * 0.85;
      const hp = hashFence(Math.floor(i / 9) + 3.7);
      if (hp > 0.7) {
        // remendo de asfalto, mais escuro ou mais claro, em toda a largura
        stripQuad(T, i, j, -halfW, halfW, -halfW, halfW, 0.008, hp > 0.88 ? `rgba(0,0,0,${0.09 * fa})` : `rgba(255,255,255,${0.035 * fa})`);
      }
      // linha de borracha: faixa larga e tênue + núcleo mais escuro, seguindo a linha de corrida
      const lo0 = T.lineOff[i],
        lo1 = T.lineOff[j];
      const wk = wet ? 0.5 : 1;
      stripQuad(T, i, j, lo0 - 1.7, lo0 + 1.7, lo1 - 1.7, lo1 + 1.7, 0.01, `rgba(8,8,10,${0.07 * wk * fa})`);
      stripQuad(T, i, j, lo0 - 0.75, lo0 + 0.75, lo1 - 0.75, lo1 + 0.75, 0.011, `rgba(8,8,10,${0.1 * wk * fa})`);
      // marcas de pneu nas laterais da linha (duas trilhas)
      if (hashFence(i * 0.37) > 0.45) {
        stripQuad(T, i, j, lo0 - 1.15, lo0 - 0.95, lo1 - 1.15, lo1 - 0.95, 0.012, `rgba(6,6,8,${0.12 * wk * fa})`);
        stripQuad(T, i, j, lo0 + 0.95, lo0 + 1.15, lo1 + 0.95, lo1 + 1.15, 0.012, `rgba(6,6,8,${0.12 * wk * fa})`);
      }
    }
    // pista de boxes: asfalto à direita, com linha amarela tracejada e borda branca
    const lw0 = T.pitLaneW(s0),
      lw1 = T.pitLaneW(s1);
    const inLane = lw0 > 0.01 || lw1 > 0.01;
    if (inLane) {
      const lm = rmul * 0.93;
      stripQuad(T, i, j, -halfW - lw0, -halfW, -halfW - lw1, -halfW, 0.006, fogMix(roadBase[0] * lm, roadBase[1] * lm, roadBase[2] * lm, fog));
      if (d0 < 420) {
        const fa = 1 - fog * 0.85;
        stripQuad(T, i, j, -halfW - lw0 - 0.05, -halfW - lw0 + 0.25, -halfW - lw1 - 0.05, -halfW - lw1 + 0.25, 0.016, `rgba(238,238,238,${0.9 * fa})`);
        if ((Math.floor(s0 / 6) & 1) === 0) {
          const f = 0.42;
          stripQuad(T, i, j, -halfW - lw0 * f - 0.1, -halfW - lw0 * f + 0.1, -halfW - lw1 * f - 0.1, -halfW - lw1 * f + 0.1, 0.016, `rgba(246,200,40,${0.9 * fa})`);
        }
      }
    }
    if (d0 < 420) {
      const fa = 1 - fog * 0.85;
      // linhas laterais brancas
      const lc = `rgba(238,238,238,${0.92 * fa})`;
      stripQuad(T, i, j, halfW - 0.62, halfW - 0.18, halfW - 0.62, halfW - 0.18, 0.016, lc);
      stripQuad(T, i, j, -halfW + 0.18, -halfW + 0.62, -halfW + 0.18, -halfW + 0.62, 0.016, lc);
      // reflexo do céu no molhado
      if (wet) {
        // reflexo de Fresnel: o asfalto molhado espelha mais o céu quanto mais rasante o ângulo (longe)
        const fres = 0.1 + 0.36 * clamp(d0 / 160, 0, 1);
        stripQuad(T, i, j, -halfW * 0.92, halfW * 0.92, -halfW * 0.92, halfW * 0.92, 0.02, `rgba(${FOGC[0]},${FOGC[1]},${FOGC[2]},${fres * fa * Math.min(1, W.rain)})`);
        // poças: manchas espelhadas mais claras, em posições estáveis
        const hq = hashFence(Math.floor(i / 6) + 91.7);
        if (hq > 0.62) {
          const c0 = (hashFence(Math.floor(i / 6) + 7.3) - 0.5) * (halfW * 1.3),
            w0 = 0.9 + hq * 1.8;
          stripQuad(T, i, j, c0 - w0, c0 + w0, c0 - w0, c0 + w0, 0.022, `rgba(${Math.min(255, FOGC[0] + 25)},${Math.min(255, FOGC[1] + 25)},${Math.min(255, FOGC[2] + 30)},${(0.3 + 0.2 * clamp(d0 / 120, 0, 1)) * fa})`);
        }
      }
    }
    // zebras (bordas) alternando vermelhao/branco
    if (d0 < 260) {
      const kerbOn = (Math.floor(i / 2) & 1) === 0; // 4 m: múltiplo exato dos segmentos
      const kc = kerbOn ? [200, 30, 30] : [230, 230, 230];
      const kcol = fogMix(kc[0], kc[1], kc[2], fog);
      const kw = kerbW;
      quad3(
        xL0,
        yL0,
        zL0,
        T.px[i] + tz * (halfW + kw),
        y0 - bank * (halfW + kw),
        T.pz[i] - tx * (halfW + kw),
        T.px[j] + tz2 * (halfW + kw),
        y1 - bank * (halfW + kw),
        T.pz[j] - tx2 * (halfW + kw),
        xL1,
        yL1,
        zL1,
        kcol,
      );
      if (!inLane)
      quad3(
        xR0,
        yR0,
        zR0,
        T.px[j] - tz2 * (halfW + kw),
        y1 + bank * (halfW + kw),
        T.pz[j] + tx2 * (halfW + kw),
        T.px[i] - tz * (halfW + kw),
        y0 + bank * (halfW + kw),
        T.pz[i] + tx * (halfW + kw),
        xR1,
        yR1,
        zR1,
        kcol,
      );
    }
    // linha de partida / quadriculada
    const sMod = ((s0 % L) + L) % L;
    if (sMod < 4 || sMod > L - 0.01) {
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const u0 = -halfW + (c / cols) * halfW * 2,
          u1 = -halfW + ((c + 1) / cols) * halfW * 2;
        const on = ((c + Math.floor(sMod / 2)) & 1) === 0;
        const cc = on ? "rgb(235,235,235)" : "rgb(18,18,18)";
        quad3(
          T.px[i] + tz * u0,
          y0 + 0.02,
          T.pz[i] - tx * u0,
          T.px[i] + tz * u1,
          y0 + 0.02,
          T.pz[i] - tx * u1,
          T.px[j] + tz2 * u1,
          y1 + 0.02,
          T.pz[j] - tx2 * u1,
          T.px[j] + tz2 * u0,
          y1 + 0.02,
          T.pz[j] - tx2 * u0,
          fogMix(on ? 235 : 18, on ? 235 : 18, on ? 235 : 18, fog),
        );
      }
    }
  }
}

// mundo → tela (helper para textos/janelas)
function W2SCR(x, y, z) {
  if (!projectPoint(x, y, z)) return null;
  return [_pv.x, _pv.y];
}
function distanceToCam(x, y, z) {
  return Math.hypot(x - CAM.x, y - CAM.y, z - CAM.z);
}

/* ---------- carros ---------- */
// Modelo low-poly de F1 montado com "prismas" (loft retangular ao longo de z).
// Eixos locais: x = lateral (esquerda +), y = cima, z = frente.
const CAR_COL = {
  k: [30, 31, 36], // fibra de carbono
  g: [128, 132, 140], // metal / aro
  t: [24, 24, 27], // pneu
};
const PRIMS = [];
// c: cor (p,s,k,g,l=led), z0..z1, centro x0..x1, meia-largura w0..w1,
// base/topo em cada ponta; mir: espelha em x; fine: só em detalhe alto/médio
function prim(c, z0, z1, x0, x1, w0, w1, b0, t0, b1, t1, mir, fine) {
  PRIMS.push({ c, z0, z1, x0, x1, w0, w1, b0, t0, b1, t1, mir: !!mir, fine: !!fine });
}
// assoalho, difusor e monocoque
prim("k", -2.1, 2.2, 0, 0, 0.74, 0.74, 0.07, 0.13, 0.07, 0.13);
prim("k", -2.35, -1.6, 0, 0, 0.5, 0.6, 0.12, 0.28, 0.07, 0.14);
prim("p", -0.7, 1.7, 0, 0, 0.4, 0.27, 0.13, 0.55, 0.13, 0.42);
// nariz e faixa central
prim("p", 1.7, 3.0, 0, 0, 0.27, 0.1, 0.13, 0.42, 0.14, 0.27);
prim("s", 1.9, 2.95, 0, 0, 0.07, 0.045, 0.385, 0.408, 0.268, 0.286);
// pontões e entradas de ar
prim("p", -1.55, 0.55, 0.52, 0.6, 0.2, 0.23, 0.14, 0.36, 0.14, 0.52, true);
prim("k", 0.55, 0.6, 0.6, 0.6, 0.19, 0.19, 0.2, 0.47, 0.2, 0.47, true, true);
// cobertura do motor, airbox e nadadeira
prim("p", -2.15, -0.7, 0, 0, 0.1, 0.2, 0.3, 0.46, 0.3, 0.56);
prim("p", -0.95, -0.35, 0, 0, 0.15, 0.17, 0.5, 0.82, 0.54, 0.95);
prim("k", -0.352, -0.34, 0, 0, 0.12, 0.12, 0.7, 0.9, 0.7, 0.9, false, true);
prim("s", -2.1, -0.95, 0, 0, 0.012, 0.012, 0.4, 0.5, 0.5, 0.8, false, true);
// cockpit e halo
prim("k", -0.05, 0.55, 0, 0, 0.17, 0.2, 0.5, 0.53, 0.47, 0.5);
prim("k", 0.58, 0.64, 0, 0, 0.028, 0.028, 0.47, 0.76, 0.47, 0.78, false, true);
prim("k", -0.15, 0.62, 0.2, 0, 0.02, 0.025, 0.64, 0.68, 0.75, 0.79, true, true);
// asa dianteira
prim("s", 2.75, 3.1, 0, 0, 0.92, 0.92, 0.08, 0.11, 0.08, 0.115);
prim("k", 2.6, 2.78, 0, 0, 0.85, 0.85, 0.15, 0.17, 0.17, 0.19, false, true);
prim("p", 2.62, 3.12, 0.93, 0.93, 0.012, 0.012, 0.06, 0.26, 0.06, 0.3, true);
// asa traseira
prim("s", -2.52, -2.18, 0, 0, 0.8, 0.8, 0.84, 0.88, 0.82, 0.9);
prim("k", -2.45, -2.2, 0, 0, 0.8, 0.8, 0.97, 0.99, 0.95, 1.03);
prim("p", -2.55, -2.1, 0.82, 0.82, 0.012, 0.012, 0.3, 1.02, 0.3, 1.05, true);
prim("k", -2.3, -2.2, 0, 0, 0.025, 0.025, 0.4, 0.85, 0.4, 0.85);
prim("k", -2.4, -2.0, 0, 0, 0.55, 0.55, 0.3, 0.33, 0.3, 0.35, false, true);
prim("l", -2.312, -2.3, 0, 0, 0.05, 0.05, 0.5, 0.62, 0.5, 0.62);
// braços de suspensão
prim("k", 1.65, 1.75, 0.55, 0.55, 0.3, 0.3, 0.26, 0.3, 0.26, 0.3, true, true);
prim("k", -1.65, -1.55, 0.55, 0.55, 0.3, 0.3, 0.28, 0.32, 0.28, 0.32, true, true);
const WHEEL_DEF = [
  { x: 0.9, z: 1.75, r: 0.34, hw: 0.17 },
  { x: -0.9, z: 1.75, r: 0.34, hw: 0.17 },
  { x: 0.9, z: -1.6, r: 0.36, hw: 0.23 },
  { x: -0.9, z: -1.6, r: 0.36, hw: 0.23 },
];
const FACE_IDX = [
  [0, 1, 5, 4],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
  [4, 5, 7, 6],
  [0, 1, 3, 2],
];
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// pool de faces (evita alocar a cada quadro)
const _faces = [];
let _nf = 0;
function newFace(n) {
  let f = _faces[_nf];
  if (!f) {
    f = _faces[_nf] = {
      pts: new Float64Array(54),
      n: 0, kind: 0, r: 0, g: 0, b: 0, d: 0, rad: 0,
    };
  }
  _nf++;
  f.n = n;
  f.kind = 0;
  return f;
}
const c8 = new Float64Array(24);
const _cs = { x: 0, z: 0, ch: 1, sn: 0, y: 0 };
function l2w(f, k, lx, ly, lz) {
  f.pts[k * 3] = _cs.x + lz * _cs.ch + lx * _cs.sn;
  f.pts[k * 3 + 1] = _cs.y + ly;
  f.pts[k * 3 + 2] = _cs.z + lz * _cs.sn - lx * _cs.ch;
}
// luz fixa (sol)
const SUN_EL = 0.55,
  SUN_AZ = 2.4;
const SUN_X = Math.cos(SUN_EL) * Math.sin(SUN_AZ),
  SUN_Y = Math.sin(SUN_EL),
  SUN_Z = Math.cos(SUN_EL) * Math.cos(SUN_AZ);
// calcula normal, cull de faces traseiras e cor; retorna false se descartada
function shadeFace(f, rgb, gloss, rx, ry, rz, W, fogF, bias, emissive) {
  const p = f.pts;
  const ax = p[3] - p[0],
    ay = p[4] - p[1],
    az = p[5] - p[2];
  const bx = p[6] - p[0],
    by = p[7] - p[1],
    bz = p[8] - p[2];
  let nx = ay * bz - az * by,
    ny = az * bx - ax * bz,
    nz = ax * by - ay * bx;
  const nl = Math.hypot(nx, ny, nz);
  if (nl < 1e-9) return false;
  nx /= nl;
  ny /= nl;
  nz /= nl;
  let cx = 0,
    cy = 0,
    cz = 0;
  for (let i = 0; i < f.n; i++) {
    cx += p[i * 3];
    cy += p[i * 3 + 1];
    cz += p[i * 3 + 2];
  }
  cx /= f.n;
  cy /= f.n;
  cz /= f.n;
  if (nx * (cx - rx) + ny * (cy - ry) + nz * (cz - rz) < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  let vx = CAM.x - cx,
    vy = CAM.y - cy,
    vz = CAM.z - cz;
  const dist = Math.hypot(vx, vy, vz) || 1;
  vx /= dist;
  vy /= dist;
  vz /= dist;
  if (nx * vx + ny * vy + nz * vz <= 0.01) return false;
  let r, g, b;
  if (emissive) {
    r = rgb[0];
    g = rgb[1];
    b = rgb[2];
  } else {
    const dif = Math.max(0, nx * SUN_X + ny * SUN_Y + nz * SUN_Z);
    const bright = 0.34 + 0.2 * W.sun + (0.42 + 0.33 * W.sun) * dif + 0.12 * Math.max(0, ny);
    r = rgb[0] * bright;
    g = rgb[1] * bright;
    b = rgb[2] * bright;
    if (gloss > 0) {
      let hx = SUN_X + vx,
        hy = SUN_Y + vy,
        hz = SUN_Z + vz;
      const hl = Math.hypot(hx, hy, hz) || 1;
      const sp = (nx * hx + ny * hy + nz * hz) / hl;
      if (sp > 0) {
        const s2 = sp * sp,
          s4 = s2 * s2,
          s8 = s4 * s4,
          s32 = s8 * s8 * s8 * s8;
        const k = s32 * gloss * (0.2 + 0.55 * W.sun) * 255;
        r += k;
        g += k;
        b += k;
      }
    }
  }
  const iv = 1 - fogF;
  f.r = clamp(r * iv + FOGC[0] * fogF, 0, 255) | 0;
  f.g = clamp(g * iv + FOGC[1] * fogF, 0, 255) | 0;
  f.b = clamp(b * iv + FOGC[2] * fogF, 0, 255) | 0;
  f.d = dist * dist - bias;
  return true;
}

const _rfPts = new Float64Array(3 * 8);
function drawCar(car, W, isPlayerCar) {
  const T = GAME.track;
  const team = TEAMS[car.team];
  const pri = hexToRgb(team.pri),
    sec = hexToRgb(team.sec);
  const pt = T.point(car.s, car.off);
  pt.y -= bankAt(T, pt.i) * car.off; // acompanha a inclinação do piso
  const dcam = distanceToCam(pt.x, pt.y, pt.z);
  if (dcam > 12 && !projectPoint(pt.x, pt.y + 0.5, pt.z)) return;
  const heading = T.theta[T.idxAt(car.s)] + car.psi;
  _cs.ch = Math.cos(heading);
  _cs.sn = Math.sin(heading);
  _cs.x = pt.x;
  _cs.y = pt.y;
  _cs.z = pt.z;
  const detail = dcam < 70 ? 2 : dcam < 200 ? 1 : 0;
  const fogF = fogAt(dcam, W.fog);
  const braking = car.brakeCmd > 0.1 || (car.isPlayer && !GAME.demo && INPUT.brake > 0.1);

  // sombra projetada: contorno do carro deslocado pela direção da luz
  {
    const sx = -SUN_X * 0.5,
      sz = -SUN_Z * 0.5;
    const a = 0.16 + 0.26 * W.sun;
    const sh = newFace(8);
    const pts = [
      [-0.95, -2.5], [0.95, -2.5], [1.0, 0.0], [0.95, 2.0],
      [0.3, 3.1], [-0.3, 3.1], [-0.95, 2.0], [-1.0, 0.0],
    ];
    for (let k = 0; k < 8; k++) {
      l2w(sh, k, pts[k][0] * 1.08, 0.035, pts[k][1] * 1.04);
      sh.pts[k * 3] += sx;
      sh.pts[k * 3 + 2] += sz;
    }
    fillPoly3(sh.pts, 8, `rgba(0,0,0,${a * (1 - fogF)})`);
    _nf--; // não entra na lista ordenada
  }

  const start = _nf;
  // prismas
  for (const pr of PRIMS) {
    if (pr.fine && detail === 0) continue;
    const col = pr.c === "p" ? pri : pr.c === "s" ? sec : pr.c === "l" ? (braking ? [255, 40, 30] : [120, 14, 12]) : CAR_COL[pr.c];
    const emissive = pr.c === "l";
    const gloss = pr.c === "p" || pr.c === "s" ? 1 : pr.c === "k" ? 0.25 : 0;
    for (let m = 0; m < (pr.mir ? 2 : 1); m++) {
      const sgn = m ? -1 : 1;
      // 8 cantos locais → mundo
      let rx = 0, ry = 0, rz = 0;
      const tmp = newFace(8);
      for (let e = 0; e < 2; e++) {
        const z = e ? pr.z1 : pr.z0,
          xc = (e ? pr.x1 : pr.x0) * sgn,
          w = e ? pr.w1 : pr.w0,
          yb = e ? pr.b1 : pr.b0,
          yt = e ? pr.t1 : pr.t0;
        for (let sx = 0; sx < 2; sx++)
          for (let tp = 0; tp < 2; tp++) {
            const k = e * 4 + sx * 2 + tp;
            l2w(tmp, k, xc + (sx ? w : -w), tp ? yt : yb, z);
          }
      }
      for (let k = 0; k < 8; k++) {
        rx += tmp.pts[k * 3];
        ry += tmp.pts[k * 3 + 1];
        rz += tmp.pts[k * 3 + 2];
      }
      rx /= 8;
      ry /= 8;
      rz /= 8;
      c8.set(tmp.pts.subarray(0, 24));
      _nf--; // descarta o temporário
      for (const fi of FACE_IDX) {
        const f = newFace(4);
        for (let q = 0; q < 4; q++) {
          f.pts[q * 3] = c8[fi[q] * 3];
          f.pts[q * 3 + 1] = c8[fi[q] * 3 + 1];
          f.pts[q * 3 + 2] = c8[fi[q] * 3 + 2];
        }
        if (!shadeFace(f, col, gloss, rx, ry, rz, W, fogF, 0, emissive)) _nf--;
      }
    }
  }

  // rodas
  const seg = detail === 2 ? 16 : detail === 1 ? 10 : 6;
  for (const w of WHEEL_DEF) {
    const side = w.x > 0 ? 1 : -1;
    const xo = w.x + side * w.hw,
      xi = w.x - side * w.hw;
    const cyw = w.r;
    // centro do pneu em mundo (referência para normais)
    const cf = newFace(1);
    l2w(cf, 0, w.x, cyw, w.z);
    const rx = cf.pts[0],
      ry = cf.pts[1],
      rz = cf.pts[2];
    _nf--;
    const ang0 = car.s / w.r;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * TAU,
        a1 = ((k + 1) / seg) * TAU;
      const f = newFace(4);
      l2w(f, 0, xo, cyw + w.r * Math.sin(a0), w.z + w.r * Math.cos(a0));
      l2w(f, 1, xo, cyw + w.r * Math.sin(a1), w.z + w.r * Math.cos(a1));
      l2w(f, 2, xi, cyw + w.r * Math.sin(a1), w.z + w.r * Math.cos(a1));
      l2w(f, 3, xi, cyw + w.r * Math.sin(a0), w.z + w.r * Math.cos(a0));
      if (!shadeFace(f, CAR_COL.t, 0.05, rx, ry, rz, W, fogF, 0, false)) _nf--;
    }
    // face externa do pneu
    const cap = newFace(seg);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU;
      l2w(cap, k, xo, cyw + w.r * Math.sin(a), w.z + w.r * Math.cos(a));
    }
    if (!shadeFace(cap, CAR_COL.t, 0, rx, ry, rz, W, fogF, 0, false)) _nf--;
    if (detail >= 1) {
      const rim = newFace(seg);
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * TAU;
        l2w(rim, k, xo + side * 0.006, cyw + w.r * 0.62 * Math.sin(a), w.z + w.r * 0.62 * Math.cos(a));
      }
      if (!shadeFace(rim, CAR_COL.g, 0.8, rx, ry, rz, W, fogF, 0.4, false)) _nf--;
      else if (detail === 2) {
        // raios girando com o carro
        for (let j = 0; j < 5; j++) {
          const a = ang0 + (j / 5) * TAU;
          const sp = newFace(2);
          l2w(sp, 0, xo + side * 0.012, cyw, w.z);
          l2w(sp, 1, xo + side * 0.012, cyw + w.r * 0.6 * Math.sin(a), w.z + w.r * 0.6 * Math.cos(a));
          sp.kind = 2;
          sp.r = 38;
          sp.g = 38;
          sp.b = 42;
          sp.d = rim.d - 0.5;
          sp.rad = w.r;
        }
      }
    }
  }

  // capacete do piloto
  {
    const h = newFace(1);
    l2w(h, 0, 0, 0.62, 0.12);
    h.kind = 1;
    h.rad = 0.14;
    const dx = CAM.x - h.pts[0],
      dy = CAM.y - h.pts[1],
      dz = CAM.z - h.pts[2];
    h.d = dx * dx + dy * dy + dz * dz - 0.02;
    const b = 0.5 + 0.35 * W.sun;
    h.r = clamp(sec[0] * b * (1 - fogF) + FOGC[0] * fogF, 0, 255) | 0;
    h.g = clamp(sec[1] * b * (1 - fogF) + FOGC[1] * fogF, 0, 255) | 0;
    h.b = clamp(sec[2] * b * (1 - fogF) + FOGC[2] * fogF, 0, 255) | 0;
  }

  // ordena (longe → perto) e desenha
  const list = _faces.slice(start, _nf);
  list.sort((a, b) => b.d - a.d);
  // reflexo no asfalto molhado: faces espelhadas no plano da pista, desenhadas antes do carro
  if (W.rain > 0 && detail > 0 && dcam < 140) {
    const gy = pt.y;
    const ra = 0.3 * Math.min(1, W.rain) * (1 - fogF);
    for (let q = list.length - 1; q >= 0; q--) {
      const f = list[q];
      if (f.kind !== 0 || f.n > 8) continue;
      for (let k = 0; k < f.n; k++) {
        _rfPts[k * 3] = f.pts[k * 3];
        _rfPts[k * 3 + 1] = 2 * gy - f.pts[k * 3 + 1] - 0.03;
        _rfPts[k * 3 + 2] = f.pts[k * 3 + 2];
      }
      fillPoly3(_rfPts, f.n, `rgba(${f.r * 0.8 | 0},${f.g * 0.8 | 0},${f.b * 0.85 | 0},${ra.toFixed(3)})`);
    }
  }
  for (const f of list) {
    if (f.kind === 0) {
      fillPoly3(f.pts, f.n, `rgb(${f.r},${f.g},${f.b})`);
    } else if (f.kind === 1) {
      if (!projectPoint(f.pts[0], f.pts[1], f.pts[2])) continue;
      const rr = (f.rad * _f) / _pv.z;
      const gr = ctx.createRadialGradient(_pv.x - rr * 0.35, _pv.y - rr * 0.35, rr * 0.1, _pv.x, _pv.y, rr);
      gr.addColorStop(0, `rgb(${Math.min(255, f.r + 70)},${Math.min(255, f.g + 70)},${Math.min(255, f.b + 70)})`);
      gr.addColorStop(1, `rgb(${f.r * 0.55 | 0},${f.g * 0.55 | 0},${f.b * 0.55 | 0})`);
      ctx.beginPath();
      ctx.arc(_pv.x, _pv.y, Math.max(0.8, rr), 0, TAU);
      ctx.fillStyle = gr;
      ctx.fill();
      // viseira
      ctx.beginPath();
      ctx.ellipse(_pv.x, _pv.y - rr * 0.1, rr * 0.8, rr * 0.3, 0, 0, TAU);
      ctx.fillStyle = "rgba(10,12,18,0.82)";
      ctx.fill();
    } else {
      if (!projectPoint(f.pts[0], f.pts[1], f.pts[2])) continue;
      const x0 = _pv.x,
        y0 = _pv.y,
        z0 = _pv.z;
      if (!projectPoint(f.pts[3], f.pts[4], f.pts[5])) continue;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(_pv.x, _pv.y);
      ctx.strokeStyle = `rgb(${f.r},${f.g},${f.b})`;
      ctx.lineWidth = Math.max(1, (0.035 * _f) / z0);
      ctx.stroke();
    }
  }
  _nf = start;

  // luz traseira (brilho aditivo) vista por trás; luz de chuva sempre acesa
  {
    const led = newFace(1);
    l2w(led, 0, 0, 0.56, -2.35);
    const lx = led.pts[0],
      ly = led.pts[1],
      lz = led.pts[2];
    _nf--;
    const fwdx = _cs.ch,
      fwdz = _cs.sn;
    const behind = (CAM.x - pt.x) * fwdx + (CAM.z - pt.z) * fwdz < 0;
    if (behind && projectPoint(lx, ly, lz)) {
      const rainy = W.rain > 0 || W.fog > 0.006;
      const a = braking ? 1 : rainy ? 0.7 : 0.25;
      const rr = Math.min(34, Math.max(1.2, (0.07 * _f) / _pv.z) * (braking ? 3.2 : rainy ? 2.2 : 1.4));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const gr = ctx.createRadialGradient(_pv.x, _pv.y, 0, _pv.x, _pv.y, rr);
      gr.addColorStop(0, `rgba(255,70,50,${a * (1 - fogF * 0.6)})`);
      gr.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(_pv.x - rr, _pv.y - rr, rr * 2, rr * 2);
      ctx.restore();
    }
  }
}

/* ---------- pneus dianteiros do carro do jogador ---------- */
// Em primeira pessoa o piloto vê os pneus dianteiros dos dois lados, abaixo do halo.
// São desenhados em 3D (com esterçamento) com o mesmo sistema de faces do carro.
function drawPlayerFront(W) {
  const car = GAME.player,
    T = GAME.track;
  if (!car || !T) return;
  // quadro preso à câmera (o piloto vê os pneus sempre no mesmo lugar, mesmo em curva)
  const heading = Math.PI / 2 - CAM.yaw;
  _cs.ch = Math.cos(heading);
  _cs.sn = Math.sin(heading);
  _cs.x = CAM.x;
  _cs.y = CAM.y - TUNE.eyeH;
  _cs.z = CAM.z;
  const delta = clamp(car.steer, -1, 1) * 0.34; // ângulo das rodas (rad); + = direita
  const cD = Math.cos(delta),
    sD = Math.sin(delta);
  const start = _nf;
  const SEG = 22;
  const tyre = [20, 20, 23]; // pneu todo preto
  for (const w of WHEEL_DEF) {
    if (w.z < 0) continue; // só as dianteiras
    const side = w.x > 0 ? 1 : -1;
    // em primeira pessoa o pneu é menor e mais afastado do eixo, para não cobrir a pista
    // só o topo do pneu aparece, ao lado do cockpit (o resto fica atrás da carenagem lateral)
    const r = w.r * 0.82,
      hw = w.hw * 0.95,
      cy = 0.27 - r,
      wx = side * 1.1,
      wz = 1.3;
    // ponto na roda: ax = ao longo do eixo, ry/rz = plano de rolagem (já esterçado)
    const wp = (f, k, ax, ry, rz) =>
      l2w(f, k, wx + ax * cD + rz * sD, cy + ry, wz - ax * sD + rz * cD);
    const cf = newFace(1);
    wp(cf, 0, 0, 0, 0);
    const rx = cf.pts[0],
      ry0 = cf.pts[1],
      rz0 = cf.pts[2];
    _nf--;
    // banda de rodagem
    for (let k = 0; k < SEG; k++) {
      const a0 = (k / SEG) * TAU,
        a1 = ((k + 1) / SEG) * TAU;
      const f = newFace(4);
      wp(f, 0, hw, r * Math.sin(a0), r * Math.cos(a0));
      wp(f, 1, hw, r * Math.sin(a1), r * Math.cos(a1));
      wp(f, 2, -hw, r * Math.sin(a1), r * Math.cos(a1));
      wp(f, 3, -hw, r * Math.sin(a0), r * Math.cos(a0));
      const shade = 0.8 + 0.2 * Math.sin(k * 2.1); // desgaste/trama do pneu
      if (!shadeFace(f, [tyre[0] * shade, tyre[1] * shade, tyre[2] * shade], 0.05, rx, ry0, rz0, W, 0, 0, false)) _nf--;
    }
    // flancos (interno e externo): borracha, faixa vermelha e aro
    for (const sgn of [-1, 1]) {
      const ax = hw * sgn;
      const disc = (rad, rgb, gloss, lift) => {
        const f = newFace(SEG);
        for (let k = 0; k < SEG; k++) {
          const a = (k / SEG) * TAU;
          wp(f, k, ax + sgn * lift, rad * Math.sin(a), rad * Math.cos(a));
        }
        if (!shadeFace(f, rgb, gloss, rx, ry0, rz0, W, 0, 0, false)) _nf--;
        return f;
      };
      disc(r, tyre, 0.05, 0);
      disc(r * 0.82, [22, 22, 25], 0.05, 0.004);
      disc(r * 0.6, [30, 31, 35], 0.25, 0.008);
      disc(r * 0.28, [20, 21, 24], 0.2, 0.012);
      // raios girando com o carro (só no flanco que fica voltado ao piloto ou o oposto, culling decide)
      const ang0 = car.s / r;
      for (let j = 0; j < 5; j++) {
        const a = ang0 + (j / 5) * TAU,
          ca = Math.cos(a),
          sa = Math.sin(a);
        const f = newFace(4);
        const hwid = r * 0.07;
        const p = (k, rad, off) => wp(f, k, ax + sgn * 0.02, rad * sa + off * ca, rad * ca - off * sa);
        p(0, r * 0.3, -hwid);
        p(1, r * 0.3, hwid);
        p(2, r * 0.58, hwid);
        p(3, r * 0.58, -hwid);
        if (!shadeFace(f, [16, 16, 19], 0.2, rx, ry0, rz0, W, 0, 0, false)) _nf--;
      }
    }
  }
  const list = _faces.slice(start, _nf);
  list.sort((a, b) => b.d - a.d);
  for (const f of list) fillPoly3(f.pts, f.n, `rgb(${f.r},${f.g},${f.b})`);
  _nf = start;
}

/* ---------- chuva na tela ---------- */
const rainDrops = [];
function updateRainScreen(dt, W, speed) {
  const target = Math.round(W.rain * 240);
  while (rainDrops.length < target)
    rainDrops.push({
      x: Math.random() * VW,
      y: Math.random() * VH,
      v: 900 + Math.random() * 900,
      l: 8 + Math.random() * 22,
    });
  while (rainDrops.length > target) rainDrops.pop();
  const slant = 0.18 + speed / 400;
  ctx.save();
  ctx.strokeStyle = "rgba(200,214,230,0.34)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of rainDrops) {
    d.y += d.v * dt * (0.6 + speed / 120);
    d.x += d.v * dt * slant * 0.4;
    if (d.y > VH) {
      d.y = -20;
      d.x = Math.random() * VW;
    }
    if (d.x > VW) d.x -= VW;
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + d.l * slant, d.y + d.l);
  }
  ctx.stroke();
  ctx.restore();
}


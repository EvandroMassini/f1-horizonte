"use strict";
/* =====================================================================
 6b. EFEITOS VISUAIS — partículas (fumaça, poeira, borrifo, faíscas)
     e pós-processamento (desfoque de velocidade, vinheta, brilho do sol,
     tom de cor por clima)
 ===================================================================== */
const FX_MAX = 700;
const parts = [];
const SUN_SCR = { x: 0, y: 0, a: 0 };

// sprites macios pré-renderizados (evitam criar gradientes a cada partícula)
function makePuff(r, g, b) {
  const s = 64,
    c = document.createElement("canvas");
  c.width = c.height = s;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.45, `rgba(${r},${g},${b},0.55)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, s, s);
  return c;
}
const PUFF = [
  makePuff(238, 238, 240), // 0 fumaça de pneu
  makePuff(205, 218, 232), // 1 borrifo de chuva
  makePuff(176, 156, 118), // 2 poeira
];

function fxEmit(x, y, z, vx, vy, vz, life, r, grow, spr, a0, grav) {
  if (parts.length >= FX_MAX) return;
  parts.push({ x, y, z, vx, vy, vz, life, t: 0, r, grow, spr, a0, grav });
}

// faíscas (sprite -1): chamadas na batida com muro/carro
function spawnSparks(car, n) {
  const T = GAME.track;
  const pt = T.point(car.s, car.off);
  const h = T.theta[T.idxAt(car.s)] + car.psi;
  const fx = Math.cos(h),
    fz = Math.sin(h);
  for (let k = 0; k < n; k++) {
    const sp = 4 + Math.random() * 14;
    fxEmit(
      pt.x + (Math.random() - 0.5) * 1.2,
      pt.y + 0.1 + Math.random() * 0.4,
      pt.z + (Math.random() - 0.5) * 1.2,
      fx * car.v * 0.35 + (Math.random() - 0.5) * sp,
      2 + Math.random() * 7,
      fz * car.v * 0.35 + (Math.random() - 0.5) * sp,
      0.35 + Math.random() * 0.5,
      0.05,
      0,
      -1,
      1,
      16,
    );
  }
}

// emissão contínua por carro (taxa por segundo, com acumulador)
function fxEmitCar(car, W, dt) {
  if (dt <= 0) return;
  const T = GAME.track;
  const pt = T.point(car.s, car.off);
  if (distanceToCam(pt.x, pt.y, pt.z) > 160) return;
  const h = T.theta[T.idxAt(car.s)] + car.psi;
  const ch = Math.cos(h),
    sn = Math.sin(h);
  const v = car.v;
  const wheelPos = (lx) => [pt.x - 1.6 * ch + lx * sn, pt.z - 1.6 * sn - lx * ch];
  car._fx = car._fx || { spray: 0, smoke: 0, dust: 0 };
  const F = car._fx;
  if (W.rain > 0 && v > 15) {
    F.spray += dt * clamp((v - 15) * 1.6, 0, 90) * W.rain;
    while (F.spray >= 1) {
      F.spray--;
      const p = wheelPos(Math.random() < 0.5 ? 0.9 : -0.9);
      fxEmit(
        p[0] + (Math.random() - 0.5) * 0.5,
        pt.y + 0.2,
        p[1] + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 2 - ch * v * 0.1,
        1 + Math.random() * 2,
        (Math.random() - 0.5) * 2 - sn * v * 0.1,
        0.55 + Math.random() * 0.45,
        0.5 + Math.random() * 0.5,
        2.4,
        1,
        0.3,
        -2,
      );
    }
  }
  if (car.slip > 0.85 && v > 8 && !car.offTrack) { // só derrapagem de verdade, não frenagem normal
    F.smoke += dt * 60 * clamp(car.slip, 0, 1.5);
    while (F.smoke >= 1) {
      F.smoke--;
      const p = wheelPos(Math.random() < 0.5 ? 0.9 : -0.9);
      fxEmit(
        p[0],
        pt.y + 0.15,
        p[1],
        (Math.random() - 0.5) * 1.5,
        0.6 + Math.random() * 0.8,
        (Math.random() - 0.5) * 1.5,
        1 + Math.random() * 0.6,
        0.35,
        2.8,
        0,
        W.rain > 0 ? 0.22 : 0.34,
        0,
      );
    }
  }
  if (car.offTrack && v > 10) {
    F.dust += dt * v * 1.6;
    while (F.dust >= 1) {
      F.dust--;
      const p = wheelPos(Math.random() < 0.5 ? 0.9 : -0.9);
      fxEmit(
        p[0] + (Math.random() - 0.5) * 0.6,
        pt.y + 0.1,
        p[1] + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 3 - ch * v * 0.08,
        1 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3 - sn * v * 0.08,
        0.8 + Math.random() * 0.6,
        0.5,
        3.2,
        W.rain > 0 ? 1 : 2,
        0.36,
        -1,
      );
    }
  }
}

function fxUpdate(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t > p.life) {
      parts[i] = parts[parts.length - 1];
      parts.pop();
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= p.grav * dt;
    if (p.spr >= 0) {
      p.vx *= 1 - 1.2 * dt;
      p.vz *= 1 - 1.2 * dt;
      if (p.vy < 0.2 && p.grav < 0) p.vy = 0.2; // fumaça sobe devagar
    } else if (p.y < 0.03) {
      p.y = 0.03;
      p.vy *= -0.3;
    }
  }
}

function fxDraw(W) {
  ctx.save();
  // fumaça/poeira/borrifo: de longe para perto não é crítico (alpha baixo)
  for (const p of parts) {
    if (p.spr < 0) continue;
    if (!projectPoint(p.x, p.y, p.z)) continue;
    const k = 1 - p.t / p.life;
    // some perto da câmera: nuvens enormes junto ao carro da frente causavam o "piscar"
    const near = clamp((_pv.z - 2) / 8, 0, 1);
    const a = p.a0 * k * k * near * (1 - fogAt(_pv.z, W.fog) * 0.8);
    if (a <= 0.01) continue;
    const rr = ((p.r + p.grow * p.t) * _f) / _pv.z;
    if (rr < 0.6) continue;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(PUFF[p.spr], _pv.x - rr, _pv.y - rr, rr * 2, rr * 2);
  }
  // faíscas: riscos aditivos
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const p of parts) {
    if (p.spr >= 0) continue;
    if (!projectPoint(p.x, p.y, p.z)) continue;
    const x1 = _pv.x,
      y1 = _pv.y,
      z1 = _pv.z;
    if (!projectPoint(p.x - p.vx * 0.04, p.y - p.vy * 0.04, p.z - p.vz * 0.04)) continue;
    const k = 1 - p.t / p.life;
    ctx.strokeStyle = `rgba(255,${(170 + 70 * k) | 0},${(60 + 80 * k) | 0},${k})`;
    ctx.lineWidth = Math.max(1, (0.07 * _f) / z1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(_pv.x, _pv.y);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- pós-processamento ---------- */
// desfoque radial: redesenha a cena ampliada com pouca opacidade
function fxMotionBlur(speed) {
  if (speed < 40) return;
  const a = clamp((speed - 40) / 90, 0, 0.17);
  const sc = 1.012 + speed * 0.00016;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(_cx, _cys);
  ctx.scale(sc, sc);
  ctx.translate(-_cx, -_cys);
  ctx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, VW, VH);
  ctx.restore();
}

let _vigG = null,
  _vigKey = "";
const WEATHER_TINT = {
  sun: [255, 220, 160, 0.035],
  cloud: [150, 162, 180, 0.05],
  rain: [48, 60, 84, 0.14],
  fog: [225, 230, 236, 0.07],
  heat: [255, 168, 64, 0.1],
  cold: [128, 176, 255, 0.08],
};
// bloom: reduz a cena, mantém só o que é claro e soma de volta ampliada (brilho difuso)
let _bloomCv = null,
  _bloomCtx = null;
function fxBloom(W) {
  const bw = Math.max(64, cv.width >> 3),
    bh = Math.max(36, cv.height >> 3);
  if (!_bloomCv) {
    _bloomCv = document.createElement("canvas");
    _bloomCtx = _bloomCv.getContext("2d");
  }
  if (_bloomCv.width !== bw || _bloomCv.height !== bh) {
    _bloomCv.width = bw;
    _bloomCv.height = bh;
  }
  _bloomCtx.globalCompositeOperation = "copy";
  _bloomCtx.filter = "brightness(0.7) contrast(2.1)";
  _bloomCtx.imageSmoothingQuality = "high";
  _bloomCtx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, bw, bh);
  _bloomCtx.filter = "none";
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.22 * (0.35 + 0.65 * W.sun) * (1 - W.fog * 8);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(_bloomCv, 0, 0, bw, bh, 0, 0, VW, VH);
  ctx.restore();
}
function fxPost(W, focus) {
  const speed = focus ? focus.v : 0;
  fxBloom(W);
  // tom de cor do clima
  const tint = WEATHER_TINT[W.id];
  if (tint) {
    ctx.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${tint[3]})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  // brilho do sol (aditivo) quando está no campo de visão
  if (SUN_SCR.a > 0) {
    const prox = clamp(1 - Math.abs(SUN_SCR.x - _cx) / (VW * 0.55), 0, 1);
    if (prox > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rad = VH * 1.0;
      const gr = ctx.createRadialGradient(SUN_SCR.x, SUN_SCR.y, 0, SUN_SCR.x, SUN_SCR.y, rad);
      const a = 0.2 * SUN_SCR.a * prox;
      gr.addColorStop(0, `rgba(255,244,214,${a})`);
      gr.addColorStop(1, "rgba(255,230,180,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(SUN_SCR.x - rad, SUN_SCR.y - rad, rad * 2, rad * 2);
      ctx.restore();
    }
  }
  // vinheta (mais forte em alta velocidade e em impactos)
  const key = VW + "x" + VH;
  if (_vigKey !== key) {
    _vigKey = key;
    _vigG = ctx.createRadialGradient(_cx, _cys, VH * 0.35, _cx, _cys, Math.hypot(VW, VH) * 0.58);
    _vigG.addColorStop(0, "rgba(0,0,0,0)");
    _vigG.addColorStop(1, "rgba(0,0,0,0.62)");
  }
  ctx.globalAlpha = clamp(0.7 + speed / 160, 0.7, 1);
  ctx.fillStyle = _vigG;
  ctx.fillRect(0, 0, VW, VH);
  ctx.globalAlpha = 1;
  if (GAME.shake > 0.3) {
    const a = clamp((GAME.shake - 0.3) * 0.5, 0, 0.35);
    const gr = ctx.createRadialGradient(_cx, _cys, VH * 0.4, _cx, _cys, Math.hypot(VW, VH) * 0.55);
    gr.addColorStop(0, "rgba(255,0,0,0)");
    gr.addColorStop(1, `rgba(255,20,20,${a})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, VW, VH);
  }
}

"use strict";
/* =====================================================================
   7. CÂMERA, COCKPIT, HUD, MINIMAPA
   ===================================================================== */
const MAPS = new Map();
function miniMap(track) {
  if (!MAPS.has(track.def.id)) {
    const { minX, minZ, spanX, spanZ } = track.mini;
    const pad = 0.1;
    const sc =
      Math.min(1 - 2 * pad, 1 - 2 * pad) / Math.max(spanX, spanZ);
    const pts = [];
    for (let m = 0; m < track.M; m += 2) {
      pts.push([
        pad +
          (((((track.px[m] - minX) * sc) / Math.max(spanX, spanZ)) *
            Math.max(spanX, spanZ)) /
            Math.max(spanX, spanZ)) *
            (spanX >= spanZ ? 1 : spanX / spanZ) *
            0 +
          pad +
          ((track.px[m] - minX) / Math.max(spanX, spanZ)) *
            (1 - 2 * pad),
        pad +
          ((track.pz[m] - minZ) / Math.max(spanX, spanZ)) *
            (1 - 2 * pad),
      ]);
    }
    MAPS.set(track.def.id, pts);
  }
  return MAPS.get(track.def.id);
}
function outlinePoints(def) {
  // silhueta rápida para os cartões do menu
  const N = 480;
  const xs = new Float64Array(N),
    zs = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    let r = def.R0;
    for (const [k, a, p] of def.harm) r *= 1 + a * Math.cos(k * th + p);
    xs[i] = Math.cos(th) * r;
    zs[i] = Math.sin(th) * r;
  }
  for (const [a0, a1] of def.straights || []) {
    const i0 = Math.round(a0 * N) % N,
      i1 = Math.round(a1 * N) % N;
    const cnt = (i1 - i0 + N) % N;
    for (let k = 0; k <= cnt; k++) {
      const idx = (i0 + k) % N,
        u = k / cnt;
      xs[idx] = lerp(xs[i0], xs[i1], u);
      zs[idx] = lerp(zs[i0], zs[i1], u);
    }
  }
  let minX = 1e9,
    maxX = -1e9,
    minZ = 1e9,
    maxZ = -1e9;
  for (let i = 0; i < N; i++) {
    minX = Math.min(minX, xs[i]);
    maxX = Math.max(maxX, xs[i]);
    minZ = Math.min(minZ, zs[i]);
    maxZ = Math.max(maxZ, zs[i]);
  }
  const sc = 0.82 / Math.max(maxX - minX, maxZ - minZ);
  const pts = [];
  for (let i = 0; i < N; i += 2)
    pts.push([
      0.5 + (xs[i] - (minX + maxX) / 2) * sc,
      0.5 + (zs[i] - (minZ + maxZ) / 2) * sc,
    ]);
  return pts;
}

/* ---------- câmera ---------- */
let bumpT = 0;
function updateCamera(dt, now) {
  const T = GAME.track;
  if (!T) return;
  bumpT += dt;
  if (GAME.state === "menu" || GAME.cam.mode === "chase") {
    const cars = GAME.cars;
    if (!cars.length) return;
    const c = cars[GAME.attractCar % cars.length];
    const i = T.idxAt(c.s);
    const pt = T.point(c.s - 11, c.off * 0.55);
    const bump = Math.sin(bumpT * 21) * 0.02 * (c.v / 90);
    CAM.x = pt.x;
    CAM.z = pt.z;
    CAM.y = pt.y - bankAt(T, i) * c.off * 0.55 + 3.15 + bump;
    CAM.yaw = Math.PI / 2 - T.theta[i] + c.psi * 0.5;
    CAM.pitch = -0.13;
    CAM.roll = clamp(c.v * c.v * T.kappa[i] * 0.0006, -0.035, 0.035);
    CAM.fov = 68;
    return;
  }
  // primeira pessoa
  const p = GAME.player;
  if (!p) return;
  const i = T.idxAt(p.s);
  const pt = T.point(p.s, p.off);
  const speedF = p.v / 92;
  const rumble =
    (p.offTrack ? 0.5 : 0) +
    (!p.inPit && Math.abs(p.off) > T.halfW - 1.4 &&
    Math.abs(p.off) < T.halfW + TUNE.kerbW
      ? 0.22
      : 0);
  const bump =
    (Math.sin(bumpT * 23.7) * 0.5 +
      Math.sin(bumpT * 41.3 + 1.7) * 0.5) *
    (0.012 + speedF * 0.05 + rumble * 0.3);
  CAM.x = pt.x;
  CAM.z = pt.z;
  CAM.y = pt.y - bankAt(T, i) * p.off + TUNE.eyeH + bump;
  CAM.yaw = Math.PI / 2 - T.theta[i] + p.psi * 0.85;
  const slope =
    (T.py[(i + 8) % T.M] - T.py[(i - 2 + T.M) % T.M]) / (10 * T.ds);
  const dive = (p.isPlayer && !GAME.demo ? INPUT.brake : 0) * 0.02;
  CAM.pitch = Math.atan(slope) * 0.65 - dive;
  CAM.roll = clamp(p.v * p.v * T.kappa[i] * 0.0011, -0.055, 0.055);
  CAM.fov = 72 + speedF * 13;
}

/* ---------- gotas no "visor" ---------- */
const visorDrops = [];
function updateVisor(dt, W) {
  const target = Math.round(W.drops * 9);
  while (visorDrops.length < target)
    visorDrops.push({
      x: Math.random(),
      y: Math.random() * 0.7,
      v: 0.02 + Math.random() * 0.05,
      r: 1.5 + Math.random() * 3.5,
      trail: 0,
    });
  while (visorDrops.length > target) visorDrops.pop();
  for (const d of visorDrops) {
    d.y += d.v * dt * (1 + d.trail);
    d.trail = Math.min(6, d.trail + dt * 2);
    if (d.y > 1.05) {
      d.y = -0.05;
      d.x = Math.random();
      d.trail = 0;
    }
  }
}
function drawVisor(W) {
  if (!visorDrops.length) return;
  ctx.save();
  for (const d of visorDrops) {
    const x = d.x * VW,
      y = d.y * VH;
    const g = ctx.createRadialGradient(
      x - d.r * 0.3,
      y - d.r * 0.3,
      0,
      x,
      y,
      d.r * 2.2,
    );
    g.addColorStop(0, "rgba(255,255,255,0.20)");
    g.addColorStop(0.5, "rgba(210,225,240,0.10)");
    g.addColorStop(1, "rgba(210,225,240,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, d.r * 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- cockpit em primeira pessoa ---------- */
function drawCockpit(W) {
  if (GAME.state === "menu" || !GAME.player) return;
  const p = GAME.player;
  const team = TEAMS[p.team];
  const steer = clamp(p.isPlayer ? (GAME.demo ? p.steer : INPUT.steerTarget) : 0, -1, 1);
  const bounce =
    Math.sin(bumpT * 23.7) *
    (1 + GAME.shake * 3) *
    (0.6 + (p.v / 92) * 2.2);
  const cx = VW / 2 - steer * 16 * (VH / 720);
  const by = VH + bounce * 0.6;
  ctx.save();
  // carenagem do cockpit: baixa nas laterais (onde aparece o topo dos pneus) e sobe até o centro
  const pri = hexToRgb(team.pri);
  const sec = hexToRgb(team.sec);
  const topC = by - VH * 0.3,
    topE = by - VH * 0.1;
  const bodyP = (dy) => {
    ctx.beginPath();
    ctx.moveTo(0, by + 6);
    ctx.lineTo(0, topE + dy);
    ctx.quadraticCurveTo(cx - VW * 0.3, topE - VH * 0.03 + dy, cx, topC + dy);
    ctx.quadraticCurveTo(cx + VW * 0.3, topE - VH * 0.03 + dy, VW, topE + dy);
    ctx.lineTo(VW, by + 6);
    ctx.closePath();
  };
  bodyP(0);
  const bgr = ctx.createLinearGradient(0, topC, 0, by);
  bgr.addColorStop(0, `rgb(${(pri[0] * 0.75) | 0},${(pri[1] * 0.75) | 0},${(pri[2] * 0.75) | 0})`);
  bgr.addColorStop(1, `rgb(${(pri[0] * 0.25) | 0},${(pri[1] * 0.25) | 0},${(pri[2] * 0.25) | 0})`);
  ctx.fillStyle = bgr;
  ctx.fill();
  // abertura escura do cockpit (borda interna deslocada para baixo, só na parte central)
  ctx.save();
  bodyP(0);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(cx - VW * 0.2, topC - 4, VW * 0.4, VH);
  ctx.clip();
  bodyP(VH * 0.03);
  const ig = ctx.createLinearGradient(0, topC, 0, by);
  ig.addColorStop(0, "#15171c");
  ig.addColorStop(1, "#08090b");
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.restore();
  // filete de luz na borda superior e listra da cor secundária
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.moveTo(0, topE);
  ctx.quadraticCurveTo(cx - VW * 0.3, topE - VH * 0.03, cx, topC);
  ctx.quadraticCurveTo(cx + VW * 0.3, topE - VH * 0.03, VW, topE);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = `rgba(${sec[0]},${sec[1]},${sec[2]},0.9)`;
  ctx.beginPath();
  ctx.moveTo(0, topE + 14);
  ctx.quadraticCurveTo(cx - VW * 0.3, topE - VH * 0.03 + 14, cx, topC + 14);
  ctx.quadraticCurveTo(cx + VW * 0.3, topE - VH * 0.03 + 14, VW, topE + 14);
  ctx.stroke();
  // volante: fibra de carbono, empunhaduras, display LCD, botões e seletores
  ctx.save();
  // o volante acompanha o tamanho da janela (referência: 720 px de altura)
  const ku = VH / 720;
  ctx.translate(cx, by - 108 * ku);
  ctx.rotate(steer * 0.16);
  ctx.scale(1.4 * ku, 1.4 * ku);
  const rpmF = AUDIO.rpmFrac();
  const WW = 190, // meia-largura
    HH = 62; // meia-altura
  // corpo (silhueta com recorte inferior)
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-WW + 30, -HH);
    ctx.lineTo(WW - 30, -HH);
    ctx.quadraticCurveTo(WW + 2, -HH, WW, -HH + 34);
    ctx.lineTo(WW - 8, HH - 6);
    ctx.quadraticCurveTo(WW - 14, HH + 10, WW - 44, HH + 8);
    ctx.lineTo(-WW + 44, HH + 8);
    ctx.quadraticCurveTo(-WW + 14, HH + 10, -WW + 8, HH - 6);
    ctx.lineTo(-WW, -HH + 34);
    ctx.quadraticCurveTo(-WW - 2, -HH, -WW + 30, -HH);
    ctx.closePath();
  };
  bodyPath();
  const bg = ctx.createLinearGradient(0, -HH, 0, HH);
  bg.addColorStop(0, "#2b2f37");
  bg.addColorStop(0.5, "#181a20");
  bg.addColorStop(1, "#0b0c0f");
  ctx.fillStyle = bg;
  ctx.fill();
  // trama de fibra de carbono (diagonais finas recortadas no corpo)
  ctx.save();
  bodyPath();
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -WW - HH * 2; x < WW + HH * 2; x += 6) {
    ctx.moveTo(x, -HH);
    ctx.lineTo(x + HH * 2, HH + 10);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  for (let x = -WW - HH * 2; x < WW + HH * 2; x += 6) {
    ctx.moveTo(x + 3, -HH);
    ctx.lineTo(x + 3 - HH * 2, HH + 10);
  }
  ctx.stroke();
  // reflexo suave no topo
  const sh = ctx.createLinearGradient(0, -HH, 0, -HH + 28);
  sh.addColorStop(0, "rgba(255,255,255,0.14)");
  sh.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sh;
  ctx.fillRect(-WW, -HH, WW * 2, 28);
  ctx.restore();
  // contorno
  bodyPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.9)";
  ctx.stroke();
  bodyPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();
  // empunhaduras de borracha com filete da cor da equipe
  for (const sg of [-1, 1]) {
    ctx.save();
    ctx.translate(sg * (WW - 22), 8);
    const gg = ctx.createLinearGradient(-22, 0, 22, 0);
    gg.addColorStop(0, sg < 0 ? "#0a0a0c" : "#16171b");
    gg.addColorStop(0.5, "#202228");
    gg.addColorStop(1, sg < 0 ? "#16171b" : "#0a0a0c");
    ctx.fillStyle = gg;
    roundRect(-22, -48, 44, 104, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    for (let y = -40; y < 50; y += 5) {
      ctx.beginPath();
      ctx.moveTo(-18, y);
      ctx.lineTo(18, y + 3);
      ctx.stroke();
    }
    ctx.fillStyle = `rgb(${sec[0]},${sec[1]},${sec[2]})`;
    roundRect(-sg * 18 - 2, -40, 4, 86, 2);
    ctx.fill();
    ctx.restore();
  }
  // LEDs de rotação (arco no topo)
  const nLed = 15;
  for (let i = 0; i < nLed; i++) {
    const u = i / (nLed - 1);
    const on = rpmF * nLed > i;
    const lx = -128 + u * 256,
      ly = -HH + 10 - Math.sin(u * Math.PI) * 5;
    let col = "rgba(34,40,36,0.95)";
    let glow = null;
    if (on) {
      glow = u < 0.5 ? "0,230,120" : u < 0.8 ? "255,60,40" : "90,150,255";
      col = `rgb(${glow})`;
      if (rpmF > 0.97 && ((bumpT * 12) | 0) % 2 === 0) col = "rgb(170,210,255)";
    }
    if (glow) {
      ctx.fillStyle = `rgba(${glow},0.25)`;
      ctx.beginPath();
      ctx.arc(lx, ly, 9, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // display LCD central
  const DX = -88,
    DY = -42,
    DW = 176,
    DH = 92;
  ctx.fillStyle = "#050607";
  roundRect(DX - 4, DY - 4, DW + 8, DH + 8, 12);
  ctx.fill();
  const lg = ctx.createLinearGradient(0, DY, 0, DY + DH);
  lg.addColorStop(0, "#0d1a2a");
  lg.addColorStop(1, "#07101a");
  ctx.fillStyle = lg;
  roundRect(DX, DY, DW, DH, 9);
  ctx.fill();
  ctx.save();
  roundRect(DX, DY, DW, DH, 9);
  ctx.clip();
  const lap = GAME.state === "race" ? Math.max(1, Math.min(p.lap, GAME.cfg.laps)) : 1;
  const kmh = Math.round(p.v * 3.6);
  const live = GAME.state === "race" && p.v > 1;
  // marcha (grande)
  ctx.textAlign = "center";
  ctx.fillStyle = live ? "#ffd200" : "#6b7280";
  ctx.font = "900 italic 52px 'Segoe UI',sans-serif";
  ctx.fillText(p.v < 0.5 ? "N" : String(AUDIO.gear + 1), DX + 38, DY + 56);
  // velocidade
  ctx.fillStyle = "#e8f1ff";
  ctx.font = "800 italic 25px 'Segoe UI',sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(kmh), DX + DW - 36, DY + 55);
  ctx.fillStyle = "#6f8aa8";
  ctx.font = "700 9px 'Segoe UI',sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("KM/H", DX + DW - 32, DY + 55);
  // posição e volta
  ctx.fillStyle = "#6f8aa8";
  ctx.font = "700 8px 'Segoe UI',sans-serif";
  ctx.fillText("POS", DX + 84, DY + 14);
  ctx.fillText("VOLTA", DX + 126, DY + 14);
  ctx.fillStyle = "#e8f1ff";
  ctx.font = "800 14px 'Segoe UI',sans-serif";
  ctx.fillText("P" + (p.pos || 1), DX + 84, DY + 27);
  ctx.fillText(`${lap}/${GAME.cfg.laps}`, DX + 126, DY + 27);
  // tempo da volta e melhor volta
  const curLap = GAME.state === "race" ? GAME.clock.raceT - p.lapStartMs : 0;
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 13px 'Consolas','Segoe UI',monospace";
  ctx.textAlign = "left";
  ctx.fillText(fmtTime(curLap), DX + 8, DY + 73);
  ctx.fillStyle = p.bestLap != null ? "#4ade80" : "#6f8aa8";
  ctx.font = "700 10px 'Consolas','Segoe UI',monospace";
  ctx.textAlign = "right";
  ctx.fillText("B " + fmtTime(p.bestLap), DX + DW - 8, DY + 73);
  // barra de rotação
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  roundRect(DX + 8, DY + DH - 9, DW - 16, 4, 2);
  ctx.fill();
  ctx.fillStyle = rpmF > 0.93 ? "#ff3030" : rpmF > 0.8 ? "#ffd200" : "#22c55e";
  roundRect(DX + 8, DY + DH - 9, (DW - 16) * clamp(rpmF, 0, 1), 4, 2);
  ctx.fill();
  // brilho diagonal do vidro
  const gl = ctx.createLinearGradient(DX, DY, DX + DW, DY + DH);
  gl.addColorStop(0, "rgba(255,255,255,0.10)");
  gl.addColorStop(0.35, "rgba(255,255,255,0)");
  ctx.fillStyle = gl;
  ctx.fillRect(DX, DY, DW, DH);
  ctx.restore();
  // botões coloridos e seletores rotativos, dos dois lados do display
  const btns = [
    ["#e10600", "BRK", -1, -30],
    ["#ffd200", "DIFF", -1, -4],
    ["#00d2be", "MIX", -1, 22],
    ["#3a7bd5", "DRS", 1, -30],
    ["#22c55e", "ERS", 1, -4],
    ["#f97316", "OT", 1, 22],
  ];
  ctx.textAlign = "center";
  for (const [col, lbl, sg, y] of btns) {
    const bx = sg * 118;
    ctx.fillStyle = "#050607";
    ctx.beginPath();
    ctx.arc(bx, y, 10.5, 0, TAU);
    ctx.fill();
    const bgl = ctx.createRadialGradient(bx - 3, y - 3, 1, bx, y, 9);
    bgl.addColorStop(0, "#ffffff");
    bgl.addColorStop(0.25, col);
    bgl.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, y, 8.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = bgl;
    ctx.beginPath();
    ctx.arc(bx, y, 8.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "700 7px 'Segoe UI',sans-serif";
    ctx.fillText(lbl, bx, y + 19);
  }
  // seletores rotativos inferiores
  for (const sg of [-1, 1]) {
    const kx = sg * 60,
      ky = 53;
    const kg = ctx.createRadialGradient(kx - 3, ky - 3, 1, kx, ky, 11);
    kg.addColorStop(0, "#5a606b");
    kg.addColorStop(1, "#14161a");
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(kx, ky, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    const ka = -1.57 + sg * 0.7 + steer * 0.2;
    ctx.lineTo(kx + Math.cos(ka) * 8, ky + Math.sin(ka) * 8);
    ctx.stroke();
  }
  // logotipo da equipe
  ctx.fillStyle = `rgba(${sec[0]},${sec[1]},${sec[2]},0.9)`;
  ctx.font = "800 italic 9px 'Segoe UI',sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(team.short, 0, 58);
  ctx.restore();
  ctx.restore();
  // vinheta de visor
  const vg = ctx.createRadialGradient(
    VW / 2,
    VH * 0.55,
    VH * 0.34,
    VW / 2,
    VH * 0.55,
    VH * 0.95,
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VW, VH);
  drawVisor(W);
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------- HUD ---------- */
function hudPanel(x, y, w, h, r, alpha) {
  ctx.fillStyle = `rgba(8,10,15,${alpha ?? 0.55})`;
  roundRect(x, y, w, h, r ?? 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r ?? 10);
  ctx.stroke();
}
function drawHUD(W) {
  if (GAME.state === "menu") return;
  const p = GAME.player;
  if (!p) return;
  const T = GAME.track;
  ctx.save();
  // o HUD é desenhado num quadro virtual de 720 px de altura e escalado para a janela
  const hudK = VH / 720,
    realVW = VW,
    realVH = VH;
  ctx.scale(hudK, hudK);
  VW = realVW / hudK;
  VH = 720;
  ctx.textBaseline = "alphabetic";
  // ---- superior centro: volta + posição + luzes
  const lapNow = Math.max(1, Math.min(p.lap, GAME.cfg.laps));
  ctx.textAlign = "center";
  hudPanel(VW / 2 - 150, 10, 300, 54, 12, 0.5);
  ctx.fillStyle = "#9aa4b2";
  ctx.font = "600 11px 'Segoe UI',sans-serif";
  ctx.fillText("VOLTA", VW / 2 - 96, 32);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 900 30px 'Segoe UI',sans-serif";
  ctx.fillText(`${lapNow}/${GAME.cfg.laps}`, VW / 2 - 96, 58);
  const team = TEAMS[p.team];
  ctx.fillStyle = team.pri;
  roundRect(VW / 2 + 34, 20, 74, 34, 8);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "italic 900 22px 'Segoe UI',sans-serif";
  ctx.fillText("P" + p.pos, VW / 2 + 71, 45);
  // luzes de largada
  if (
    GAME.state === "grid" ||
    (GAME.state === "race" && GAME.clock.raceT < 900)
  ) {
    const lit = GAME.state === "race" ? 0 : GAME.clock.lights;
    for (let i = 0; i < 5; i++) {
      const x = VW / 2 - 100 + i * 50;
      ctx.beginPath();
      ctx.arc(x, 84, 11, 0, TAU);
      ctx.fillStyle = i < lit ? "#ff2020" : "rgba(30,32,38,0.9)";
      ctx.fill();
      if (i < lit) {
        ctx.beginPath();
        ctx.arc(x, 84, 16, 0, TAU);
        ctx.fillStyle = "rgba(255,30,30,0.22)";
        ctx.fill();
      }
    }
  }
  // aviso fora da pista
  if (Math.abs(p.off) > T.halfW && !p.inPit && p.v > 6) {
    ctx.fillStyle = ((bumpT * 4) | 0) % 2 ? "#ff5040" : "#ffb020";
    ctx.font = "italic 800 15px 'Segoe UI',sans-serif";
    ctx.fillText("FORA DA PISTA", VW / 2, 116);
  }
  // ---- superior esquerda: pista/clima/aderência
  ctx.textAlign = "left";
  hudPanel(12, 10, 252, 64, 12, 0.5);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 800 15px 'Segoe UI',sans-serif";
  ctx.fillText(T.def.name.toUpperCase(), 24, 32);
  ctx.fillStyle = "#9aa4b2";
  ctx.font = "600 11px 'Segoe UI',sans-serif";
  ctx.fillText(`${W.icon} ${W.name} · ${W.temp}`, 24, 50);
  // barra de aderência
  const grip = clamp((W.mu - 0.5) / 0.55, 0, 1);
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  roundRect(24, 58, 180, 7, 3);
  ctx.fill();
  ctx.fillStyle =
    grip > 0.75 ? "#22c55e" : grip > 0.5 ? "#eab308" : "#ef4444";
  roundRect(24, 58, 180 * grip, 7, 3);
  ctx.fill();
  ctx.fillStyle = "#9aa4b2";
  ctx.font = "600 9px 'Segoe UI',sans-serif";
  ctx.fillText("ADERÊNCIA", 210, 65);
  // ---- superior direita: cronometro
  ctx.textAlign = "right";
  hudPanel(VW - 244, 10, 232, 64, 12, 0.5);
  const cur =
    GAME.state === "race" ? GAME.clock.raceT - p.lapStartMs : 0;
  ctx.fillStyle = "#fff";
  ctx.font = "italic 800 24px 'Segoe UI',sans-serif";
  ctx.fillText(
    fmtTime(GAME.state === "race" ? GAME.clock.raceT : 0),
    VW - 24,
    36,
  );
  ctx.font = "600 11px 'Segoe UI',sans-serif";
  ctx.fillStyle = "#9aa4b2";
  ctx.fillText("VOLTA " + fmtTime(cur), VW - 24, 54);
  ctx.fillStyle = p.bestLap != null ? "#22c55e" : "#9aa4b2";
  ctx.fillText("MELHOR " + fmtTime(p.bestLap), VW - 120, 54);
  // ---- direita: classificação compacta
  const rows = GAME.cars
    .filter((c) => c !== p)
    .sort((a, b) => a.pos - b.pos)
    .slice(0, 4);
  let ry = 92;
  ctx.textAlign = "left";
  for (const c of rows) {
    const t = TEAMS[c.team];
    hudPanel(VW - 196, ry, 184, 24, 7, 0.42);
    ctx.fillStyle = t.pri;
    roundRect(VW - 190, ry + 6, 12, 12, 3);
    ctx.fill();
    ctx.fillStyle = "#dfe5ec";
    ctx.font = "600 11px 'Segoe UI',sans-serif";
    const gap = (c.s - p.s) / Math.max(24, (c.v + p.v) / 2);
    ctx.fillText(`P${c.pos} ${t.short}`, VW - 172, ry + 16);
    ctx.textAlign = "right";
    ctx.fillStyle = "#9aa4b2";
    ctx.fillText(fmtGap(gap * 1000), VW - 18, ry + 16);
    ctx.textAlign = "left";
    ry += 28;
  }
  // linha do jogador
  {
    const t = team;
    hudPanel(VW - 196, ry, 184, 26, 7, 0.6);
    ctx.fillStyle = t.pri;
    roundRect(VW - 190, ry + 6, 12, 14, 3);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "italic 800 12px 'Segoe UI',sans-serif";
    ctx.fillText(`P${p.pos} VOCÊ`, VW - 172, ry + 17);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffd200";
    const ahead = GAME.cars.find((c) => c.pos === p.pos - 1);
    ctx.fillText(
      ahead
        ? fmtGap(
            ((ahead.s - p.s) / Math.max(24, (ahead.v + p.v) / 2)) *
              1000,
          )
        : "LÍDER",
      VW - 18,
      ry + 17,
    );
    ctx.textAlign = "left";
  }
  // ---- inferior esquerda: minimapa
  const mm = miniMap(T);
  const mX = 14,
    mY = VH - 168,
    mW = 176,
    mH = 154;
  hudPanel(mX, mY, mW, mH, 12, 0.5);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < mm.length; i++) {
    const x = mX + 10 + mm[i][0] * (mW - 20),
      y = mY + 10 + mm[i][1] * (mH - 20);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 7;
  ctx.stroke();
  // linha de partida
  const si = T.idxAt(0);
  const sx =
    mX +
    10 +
    ((T.px[si] - T.mini.minX) / Math.max(T.mini.spanX, T.mini.spanZ)) *
      (mW - 20);
  const sy =
    mY +
    10 +
    ((T.pz[si] - T.mini.minZ) / Math.max(T.mini.spanX, T.mini.spanZ)) *
      (mH - 20);
  ctx.fillStyle = "#fff";
  ctx.fillRect(sx - 3, sy - 3, 6, 6);
  // carros
  for (const c of GAME.cars) {
    const ci = T.idxAt(c.s);
    const x =
      mX +
      10 +
      ((T.px[ci] - T.mini.minX) /
        Math.max(T.mini.spanX, T.mini.spanZ)) *
        (mW - 20);
    const y =
      mY +
      10 +
      ((T.pz[ci] - T.mini.minZ) /
        Math.max(T.mini.spanX, T.mini.spanZ)) *
        (mH - 20);
    ctx.beginPath();
    ctx.arc(x, y, c.isPlayer ? 5 : 3.4, 0, TAU);
    ctx.fillStyle = TEAMS[c.team].pri;
    ctx.fill();
    if (c.isPlayer) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.restore();
  // ---- inferior direita: velocidade + marcha
  ctx.textAlign = "right";
  const kmh = Math.round(p.v * 3.6);
  hudPanel(VW - 218, VH - 96, 206, 82, 12, 0.5);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 900 52px 'Segoe UI',sans-serif";
  ctx.fillText(String(kmh), VW - 84, VH - 34);
  ctx.fillStyle = "#9aa4b2";
  ctx.font = "600 12px 'Segoe UI',sans-serif";
  ctx.fillText("km/h", VW - 24, VH - 34);
  const gear = AUDIO.gear;
  ctx.fillStyle =
    GAME.state === "race" && p.v > 1 ? "#ffd200" : "#3a3f48";
  ctx.font = "italic 900 44px 'Segoe UI',sans-serif";
  ctx.fillText(p.v < 0.5 ? "N" : String(gear + 1), VW - 196, VH - 36);
  // barra de rotação fina
  const rpmF = AUDIO.rpmFrac();
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  roundRect(VW - 206, VH - 22, 190, 5, 2);
  ctx.fill();
  ctx.fillStyle =
    rpmF > 0.93 ? "#ff3030" : rpmF > 0.8 ? "#ffd200" : "#22c55e";
  roundRect(VW - 206, VH - 22, 190 * clamp(rpmF, 0, 1), 5, 2);
  ctx.fill();
  // limitador de velocidade ativo na pista de boxes
  if (p.inPit) {
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 160);
    ctx.fillStyle = `rgba(246,200,40,${pulse})`;
    roundRect(VW - 218, VH - 128, 206, 26, 8);
    ctx.fill();
    ctx.fillStyle = "#14161a";
    ctx.textAlign = "center";
    ctx.font = "800 14px 'Segoe UI',sans-serif";
    ctx.fillText("PIT LIMITER · 80 km/h", VW - 115, VH - 110);
  }
  // aviso do modo demonstração
  if (GAME.demo) {
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 380);
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8,10,14,0.62)";
    roundRect(VW / 2 - 250, 176, 500, 44, 22);
    ctx.fill();
    ctx.fillStyle = `rgba(255,210,0,${pulse})`;
    ctx.font = "800 15px 'Segoe UI',sans-serif";
    ctx.fillText("MODO DEMONSTRAÇÃO", VW / 2, 194);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px 'Segoe UI',sans-serif";
    ctx.fillText("Pressione qualquer tecla ou clique para voltar ao menu", VW / 2, 211);
  }
  VW = realVW;
  VH = realVH;
  ctx.restore();
}


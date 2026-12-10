"use strict";
/* =====================================================================
 2. CONSTRUÇÃO DE PISTA — spline radial, curvatura, linha de corrida
 ===================================================================== */
function buildTrack(def) {
  const N = 2160; // amostras densas iniciais
  const rnd = mulberry32(def.id.length * 7919 + def.R0);
  // --- geometria radial densa ---
  let xs = new Float64Array(N),
    zs = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / N,
      th = t * TAU;
    let r = def.R0;
    for (const [k, a, p] of def.harm) r *= 1 + a * Math.cos(k * th + p);
    xs[i] = Math.cos(th) * r;
    zs[i] = Math.sin(th) * r;
  }
  // retores: substitui arco por corda reta
  for (const [a0, a1] of def.straights || []) {
    const i0 = Math.round(a0 * N) % N,
      i1 = Math.round(a1 * N) % N;
    const x0 = xs[i0],
      z0 = zs[i0],
      x1 = xs[i1],
      z1 = zs[i1];
    const cnt = (i1 - i0 + N) % N;
    for (let k = 0; k <= cnt; k++) {
      const idx = (i0 + k) % N,
        u = k / cnt;
      xs[idx] = lerp(x0, x1, u);
      zs[idx] = lerp(z0, z1, u);
    }
  }
  // canelecas: ondulação radial-controlada dentro de janelas
  for (const [a0, a1, amp, cycles] of def.chicanes || []) {
    const i0 = Math.round(a0 * N),
      i1 = Math.round(a1 * N);
    const cnt = i1 - i0;
    for (let k = 0; k <= cnt; k++) {
      const idx = (i0 + k) % N,
        u = k / cnt;
      const th = (idx / N) * TAU;
      let r = def.R0;
      for (const [kk, a, p] of def.harm)
        r *= 1 + a * Math.cos(kk * th + p);
      const ripple =
        1 +
        amp *
          Math.sin(cycles * Math.PI * u) *
          Math.sin(Math.PI * u) *
          2.2;
      xs[idx] = Math.cos(th) * r * ripple;
      zs[idx] = Math.sin(th) * r * ripple;
    }
  }
  // elevação harmônica
  const elevAt = (th) => {
    let h = 0;
    for (const [k, a, p] of def.elev) h += a * Math.cos(k * th + p);
    return h;
  };
  // --- remerar para passo uniforme ds ---
  const cum = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    cum[i + 1] = cum[i] + Math.hypot(xs[j] - xs[i], zs[j] - zs[i]);
  }
  const L = cum[N];
  const M = Math.max(256, Math.round(L / TUNE.ds));
  const ds = L / M;
  const px = new Float64Array(M),
    pz = new Float64Array(M),
    py = new Float64Array(M);
  const theta = new Float64Array(M),
    kappa = new Float64Array(M);
  let seg = 0;
  for (let m = 0; m < M; m++) {
    const target = m * ds;
    while (seg < N - 1 && cum[seg + 1] < target) seg++;
    const u =
      (target - cum[seg]) / Math.max(1e-9, cum[seg + 1] - cum[seg]);
    const a = seg,
      b = (seg + 1) % N;
    px[m] = lerp(xs[a], xs[b], u);
    pz[m] = lerp(zs[a], zs[b], u);
    const th = (m / M) * TAU;
    py[m] = elevAt(th);
  }
  // tangentes (direção da corda, diferenças centrais circulares)
  for (let m = 0; m < M; m++) {
    const a = (m - 1 + M) % M,
      b = (m + 1) % M;
    const dx = px[b] - px[a],
      dz = pz[b] - pz[a];
    theta[m] = Math.atan2(dz, dx);
  }
  // curvatura κ = dθ/ds (diferença central circular) — exige theta completo
  for (let m = 0; m < M; m++) {
    const a = (m - 1 + M) % M,
      b = (m + 1) % M;
    kappa[m] = wrapAngle(theta[b] - theta[a]) / (2 * ds);
  }
  // suavização circular da curvatura + limite de raio mínimo
  const kS = new Float64Array(M);
  const W = 5;
  for (let m = 0; m < M; m++) {
    let s = 0;
    for (let d = -W; d <= W; d++) s += kappa[(m + d + M) % M];
    kS[m] = s / (2 * W + 1);
  }
  const KMIN = 1 / 22; // raio mínimo ~22 m
  for (let m = 0; m < M; m++) {
    let k = kS[m];
    if (k > KMIN) k = KMIN + (k - KMIN) * 0.35;
    if (k < -KMIN) k = -KMIN + (k + KMIN) * 0.35;
    kappa[m] = k;
  }
  // --- linha de corrida: minimiza curvatura do traçado (relaxamento) ---
  const halfW = def.width / 2;
  const offMax = halfW + TUNE.kerbW * 0.6;
  const off = new Float64Array(M); // deslocamento lateral da linha
  const pathX = new Float64Array(M),
    pathZ = new Float64Array(M);
  // linha de corrida analítica: encosta na borda interna da curva e
  // volta ao centro nas retas (suavizado circularmente)
  const kRef = 1 / 40; // raio ~40 m = borda interna plena
  const offRaw = new Float64Array(M);
  for (let m = 0; m < M; m++) {
    const k = Math.abs(kappa[m]);
    const f = Math.min(1, k / kRef);
    offRaw[m] = -Math.sign(kappa[m]) * offMax * f * f * (3 - 2 * f);
  }
  const tmpLine = new Float64Array(M);
  for (let pass = 0; pass < 6; pass++) {
    for (let m = 0; m < M; m++) {
      let sum = 0,
        wsum = 0;
      for (let d = -4; d <= 4; d++) {
        const w = 5 - Math.abs(d);
        sum += offRaw[(m + d + M) % M] * w;
        wsum += w;
      }
      tmpLine[m] = sum / wsum;
    }
    offRaw.set(tmpLine);
  }
  for (let m = 0; m < M; m++)
    off[m] = clamp(offRaw[m], -offMax, offMax);
  // reconstrói path final com off convergido
  for (let m = 0; m < M; m++) {
    const tx = Math.cos(theta[m]),
      tz = Math.sin(theta[m]);
    pathX[m] = px[m] + tz * off[m];
    pathZ[m] = pz[m] - tx * off[m];
  }
  // barreira: distância lateral do limite (pareda/grama)
  const barrierOff = def.scenery === "coast" ? halfW + 2.2 : halfW + 11;
  // pit lane: faixa extra à direita da reta de largada (s = 0), afunilando nas pontas
  const PIT = { side: -1, pre: 230, post: 250, tap: 60, laneW: 11 };
  function pitTaper(s) {
    const m = ((s % L) + L) % L;
    const u = m > L / 2 ? m - L : m;
    if (u < -PIT.pre || u > PIT.post) return 0;
    const a = Math.min((u + PIT.pre) / PIT.tap, (PIT.post - u) / PIT.tap, 1);
    return a * a * (3 - 2 * a);
  }
  // --- cenário procedural ---
  const scenery = placeScenery(def, {
    pit: PIT,
    pitTaper,
    px,
    pz,
    py,
    theta,
    kappa,
    M,
    ds,
    L,
    halfW,
    barrierOff,
    rnd,
    idxAt(s) {
      return ((Math.floor(s / ds) % M) + M) % M;
    },
  });
  // --- minimapa normalizado ---
  let minX = 1e9,
    maxX = -1e9,
    minZ = 1e9,
    maxZ = -1e9;
  for (let m = 0; m < M; m++) {
    if (px[m] < minX) minX = px[m];
    if (px[m] > maxX) maxX = px[m];
    if (pz[m] < minZ) minZ = pz[m];
    if (pz[m] > maxZ) maxZ = pz[m];
  }
  const pad = 60,
    spanX = maxX - minX || 1,
    spanZ = maxZ - minZ || 1;
  const scale = Math.min(
    (((1 - (2 * pad) / 118) / spanX) * 100) / 100,
    1,
  ); // placeholder
  const mini = { minX, minZ, spanX, spanZ };
  // contagem de curvas (mudanças de sinal relevantes)
  let corners = 0,
    prevSign = 0;
  for (let m = 0; m < M; m++) {
    const k = kappa[m];
    if (Math.abs(k) > 1 / 220) {
      const s = k > 0 ? 1 : -1;
      if (prevSign !== 0 && s !== prevSign) corners++;
      prevSign = s;
    }
  }
  const track = {
    def,
    M,
    ds,
    L,
    px,
    pz,
    py,
    theta,
    kappa,
    lineOff: off,
    pathX,
    pathZ,
    halfW,
    barrierOff,
    pit: PIT,
    pitTaper,
    // largura da pista de boxes (0 fora da zona) e distância ao muro de cada lado
    pitLaneW(s) {
      return PIT.laneW * pitTaper(s);
    },
    barrierAt(s, sgn) {
      // do lado dos boxes o muro fica logo atrás da pista de boxes (as garagens ficam atrás dele)
      return sgn === PIT.side
        ? Math.max(barrierOff, halfW + PIT.laneW * pitTaper(s) + 0.4)
        : barrierOff;
    },
    scenery,
    mini,
    corners: Math.max(corners, 4),
    idxAt(s) {
      return ((Math.floor(s / ds) % M) + M) % M;
    },
    sAt(i) {
      return (((i % M) + M) % M) * ds;
    },
    // posição no mundo a partir de (s, off lateral positivo = esquerda)
    point(s, offL) {
      const i = this.idxAt(s);
      const tx = Math.cos(this.theta[i]),
        tz = Math.sin(this.theta[i]);
      return {
        x: this.px[i] + tz * offL,
        z: this.pz[i] - tx * offL,
        y: this.py[i],
        i,
        tx,
        tz,
      };
    },
    // interpolação suave de curvatura à frente (lookahead por distância)
    lookKappa(i, distM) {
      const j = (i + Math.round(distM / this.ds)) % M;
      return this.kappa[j];
    },
  };
  return track;
}

/* Cenário: árvores, prédios, muros de pneus, banners, arquibancadas, balizas */
function hashFence(n) {
  const x = Math.sin(n * 127.1 + 17.3) * 43758.5453;
  return x - Math.floor(x);
}
function placeScenery(def, T) {
  const { M, ds, L, halfW, barrierOff, rnd, theta, kappa } = T;
  const items = []; // {type, s(m), off(m), size, v(variação), side}
  const standZones = [];
  // zonas de arquibancada: retas longas
  {
    let run = 0;
    for (let m = 0; m < M * 2; m++) {
      const i = m % M;
      if (Math.abs(kappa[i]) < 1 / 400) run += ds;
      else {
        if (run > 260)
          standZones.push({ s0: (m - run / ds) * ds, s1: m * ds });
        run = 0;
      }
    }
    if (run > 260) standZones.push({ s0: M * ds - run, s1: M * ds });
  }
  const sponsorTexts = [
    "HORIZONTE",
    "GOMMA",
    "APEX F1",
    "TURBO",
    "V-MAX",
    "GRID",
    "PODIUM",
    "AEROLUX",
    "LAP TIME",
    "PIT WALL",
    "SCUDERIA",
    "NOVA OIL",
  ];
  // arquibancadas
  for (const z of standZones) {
    const len = z.s1 - z.s0;
    const n = Math.max(1, Math.floor(len / 420));
    for (let k = 0; k < n; k++) {
      const s0 = z.s0 + (len / n) * k + 30;
      const side = Math.floor(s0 / 700) % 2 === 0 ? 1 : -1;
      // a varredura passa duas vezes pela mesma reta: ignora a repetida
      if (items.some((o) => o.type === "stand" && Math.abs(o.s - (s0 % L)) < 5)) continue;
      // a arquibancada é um bloco reto: divide em segmentos curtos que seguem a curvatura
      // (desvio reto máx. ≈1,5 m), senão em curvas suaves o fim dela invade a pista
      const total = Math.min(340, len / n - 40);
      let u = 0,
        first = true;
      while (u < total - 4) {
        let lp = Math.min(total - u, 340);
        for (;;) {
          let kmax = 0;
          for (let q = 0; q <= lp; q += ds * 2) kmax = Math.max(kmax, Math.abs(kappa[T.idxAt((s0 + u + q) % L)]));
          if (lp <= 24 || (kmax * lp * lp) / 2 <= 1.5) break;
          lp = Math.max(24, lp * 0.8);
        }
        items.push({
          type: "stand",
          s: (s0 + u) % L,
          off: side * (barrierOff + 9),
          size: Math.min(lp, total - u),
          v: rnd(),
          first,
          total,
        });
        u += lp;
        first = false;
      }
    }
  }
  // vegetação / cidade / deserto ao longo de todo o traçado, em duas camadas:
  // faixa próxima da pista (densa) e fundo mais afastado
  const sc = def.scenery;
  const urban = sc === "urban" || sc === "coast";
  for (const far of [false, true]) {
    let s = rnd() * 12;
    while (s < L - 10) {
      const r = rnd();
      const side = rnd() < 0.5 ? 1 : -1;
      let type = null,
        off = 0,
        size = 1;
      const o = barrierOff;
      if (urban) {
        if (!far) {
          if (r < 0.3) {
            type = "building";
            off = side * (o + 16 + rnd() * 40);
            size = 14 + rnd() * 26;
          } else if (r < 0.75) {
            type = "tree";
            off = side * (o + 7 + rnd() * 14);
            size = 6 + rnd() * 5;
          } else if (r < 0.88) {
            type = "bush";
            off = side * (o + 6 + rnd() * 10);
            size = 0.9 + rnd() * 0.8;
          }
        } else if (r < 0.6) {
          type = "building";
          off = side * (o + 60 + rnd() * 120);
          size = 20 + rnd() * 34;
        }
      } else if (sc === "desert") {
        if (!far) {
          if (r < 0.26) {
            type = "cactus";
            off = side * (o + 9 + rnd() * 60);
            size = 3 + rnd() * 4;
          } else if (r < 0.4) {
            type = "rock";
            off = side * (o + 8 + rnd() * 70);
            size = 2 + rnd() * 7;
          } else if (r < 0.85) {
            type = "bush";
            off = side * (o + 7 + rnd() * 50);
            size = 0.7 + rnd() * 1.1;
          }
        } else if (r < 0.4) {
          type = "dune";
          off = side * (o + 50 + rnd() * 140);
          size = 22 + rnd() * 40;
        } else if (r < 0.65) {
          type = "rock";
          off = side * (o + 50 + rnd() * 140);
          size = 6 + rnd() * 12;
        } else if (r < 0.85) {
          type = "cactus";
          off = side * (o + 40 + rnd() * 120);
          size = 4 + rnd() * 5;
        }
      } else if (sc === "mountain") {
        if (!far) {
          if (r < 0.62) {
            type = "tree";
            off = side * (o + 7 + rnd() * 70);
            size = 6 + rnd() * 9;
          } else if (r < 0.8) {
            type = "rock";
            off = side * (o + 6 + rnd() * 60);
            size = 3 + rnd() * 9;
          } else if (r < 0.92) {
            type = "bush";
            off = side * (o + 6 + rnd() * 30);
            size = 0.8 + rnd();
          }
        } else if (r < 0.8) {
          type = "tree";
          off = side * (o + 50 + rnd() * 130);
          size = 10 + rnd() * 14;
        } else {
          type = "rock";
          off = side * (o + 50 + rnd() * 120);
          size = 8 + rnd() * 16;
        }
      } else {
        // floresta
        if (!far) {
          if (r < 0.7) {
            type = "tree";
            off = side * (o + 6 + rnd() * 80);
            size = 6 + rnd() * 10;
          } else if (r < 0.8) {
            type = "rock";
            off = side * (o + 6 + rnd() * 40);
            size = 2 + rnd() * 4;
          } else if (r < 0.94) {
            type = "bush";
            off = side * (o + 6 + rnd() * 25);
            size = 0.9 + rnd() * 1.1;
          }
        } else if (r < 0.88) {
          type = "tree";
          off = side * (o + 50 + rnd() * 130);
          size = 9 + rnd() * 10;
        }
      }
      if (type) items.push({ type, s, off, size, v: rnd() });
      s += far ? 3 + rnd() * 5 : 2.2 + rnd() * 3.6;
    }
  }
  // elementos especiais para dar variedade ao cenário
  {
    const o = barrierOff;
    // bandeiras ao longo da pista
    for (let sm = 25; sm < L - 10; sm += 60)
      items.push({ type: "flag", s: sm, off: (rnd() < 0.5 ? 1 : -1) * (o + 1.3), size: 8, v: rnd() });
    // postes de luz na cidade/litoral
    if (urban)
      for (let sm = 10; sm < L - 10; sm += 34)
        for (const side of [1, -1])
          items.push({ type: "lamp", s: sm, off: side * (o + 0.9), size: 9, v: rnd() });
    // tendas de hospitalidade atrás das arquibancadas
    for (const st of items.filter((i) => i.type === "stand" && i.first))
      for (let k = 0; k < 3; k++)
        items.push({
          type: "tent",
          s: (st.s + rnd() * st.total) % L,
          off: Math.sign(st.off) * (o + 30 + rnd() * 12),
          size: 5,
          v: rnd(),
        });
    // farol único no litoral
    if (sc === "coast")
      items.push({ type: "lighthouse", s: rnd() * L, off: (rnd() < 0.5 ? 1 : -1) * (o + 140), size: 38, v: rnd() });
    // espalhados por região
    let ss = rnd() * 20;
    while (ss < L - 10) {
      const r = rnd();
      const side = rnd() < 0.5 ? 1 : -1;
      const add = (type, a, b, size) =>
        items.push({ type, s: ss, off: side * (o + a + rnd() * b), size, v: rnd() });
      if (sc === "forest") {
        if (r < 0.3) add("flowers", 6, 26, 0.8 + rnd() * 0.8);
        else if (r < 0.35) add("house", 55, 100, 7 + rnd() * 4);
        else if (r < 0.37) add("windmill", 60, 80, 14);
        else if (r < 0.5) add("hay", 7, 23, 2);
      } else if (sc === "mountain") {
        if (r < 0.2) add("flowers", 6, 26, 0.8 + rnd() * 0.7);
        else if (r < 0.26) add("house", 55, 100, 7 + rnd() * 4);
        else if (r < 0.4) add("hay", 7, 23, 2);
      } else if (sc === "desert") {
        if (r < 0.35) add("deadtree", 8, 82, 3.5 + rnd() * 3);
        else if (r < 0.7) add("agave", 7, 53, 1.2 + rnd() * 1.2);
        else if (r < 0.75) add("house", 60, 90, 8 + rnd() * 3);
      } else if (sc === "coast") {
        if (r < 0.4) add("umbrella", 6, 25, 2.5);
        else if (r < 0.46) add("house", 40, 70, 7 + rnd() * 3);
        else if (r < 0.55) add("flowers", 6, 16, 0.8 + rnd() * 0.6);
      }
      ss += 10 + rnd() * 16;
    }
  }
  // pneus e banners na linha da barreira em curvas
  for (let m = 0; m < M; m += Math.round(30 / ds)) {
    const i = m % M;
    if (Math.abs(kappa[i]) > 1 / 120) {
      const side = kappa[i] > 0 ? -1 : 1; // parte externa da curva
      if (rnd() < 0.75)
        items.push({
          type: "tires",
          s: (m * ds) % L,
          off: side * (barrierOff + 0.6),
          size: 1,
          v: rnd(),
        });
    }
  }
  for (let sm = 60; sm < L; sm += 240) {
    const i = T.idxAt(sm);
    const side = rnd() < 0.5 ? 1 : -1;
    items.push({
      type: "board",
      s: sm % L,
      off: side * (barrierOff + 1.4),
      size: 12 + rnd() * 8,
      v: rnd(),
      text: sponsorTexts[Math.floor(rnd() * sponsorTexts.length)],
    });
  }
  // cercas de proteção em trechos alternados (postes a cada 12 m)
  for (let sm = 0; sm < L - 12; sm += 12) {
    if (hashFence(Math.floor(sm / 132) + def.id.length * 7) > 0.45) continue;
    for (const side of [1, -1]) {
      if (def.scenery === "coast") continue; // muralhas: sem cerca
      items.push({
        type: "fence",
        s: sm,
        off: side * (barrierOff + 0.3),
        size: 4,
        v: 0,
      });
    }
  }
  // mastros de baliza a cada 500 m (marcadores)
  for (let sm = 0; sm < L; sm += 500)
    items.push({
      type: "marker",
      s: sm % L,
      off: barrierOff + 2.5,
      size: 1,
      v: rnd(),
    });
  // guindaste de partida (portão) em s=0
  items.push({ type: "gantry", s: 0, off: 0, size: 1, v: 0 });
  // pit lane: libera o lado dos boxes e põe garagens, placas e cones
  const pit = T.pit;
  const inZone = (s) => T.pitTaper(s) > 0 || T.pitTaper(s + 20) > 0 || T.pitTaper(s - 20) > 0;
  for (let k = items.length - 1; k >= 0; k--) {
    const it = items[k];
    if (it.type !== "gantry" && Math.sign(it.off) === pit.side && inZone(it.s)) items.splice(k, 1);
  }
  const GAR = 22,
    gStart = -pit.pre + pit.tap + 6,
    gEnd = pit.post - pit.tap - 6;
  let gk = 0;
  for (let u = gStart + GAR / 2; u < gEnd - GAR / 2; u += GAR, gk++) {
    items.push({
      type: "garage",
      s: (u + L) % L,
      off: pit.side * (halfW + pit.laneW + 0.6),
      size: GAR - 1.6,
      team: Math.floor(gk / 2) % TEAMS.length,
      v: rnd(),
    });
  }
  // placas de entrada/saída e limite de velocidade
  for (const [u, text] of [
    [-pit.pre + pit.tap * 0.5, "PIT LANE  80"],
    [pit.post - pit.tap * 0.5, "PIT EXIT"],
  ])
    items.push({
      type: "board",
      s: (u + L) % L,
      off: pit.side * (halfW + pit.laneW * T.pitTaper(u) + 1.2),
      size: 9,
      v: 0.5,
      text,
    });
  // remove o que ficou perto de outro trecho da pista (ex.: traçado que volta junto de si mesmo)
  const ptAt = (s, off) => {
    const i = T.idxAt(s);
    return { x: T.px[i] + Math.sin(theta[i]) * off, z: T.pz[i] - Math.cos(theta[i]) * off };
  };
  const nearLimit = barrierOff + 3;
  const SKIP = { gantry: 1, garage: 1, board: 1, lamp: 1, flag: 1, tires: 1, marker: 1 };
  const clash = (x, z, s) => {
    for (let i = 0; i < M; i += 2) {
      let dS = Math.abs(i * ds - s);
      dS = Math.min(dS, L - dS);
      if (dS < 120) continue;
      const dx = T.px[i] - x,
        dz = T.pz[i] - z;
      if (dx * dx + dz * dz < nearLimit * nearLimit) return true;
    }
    return false;
  };
  for (let k = items.length - 1; k >= 0; k--) {
    const it = items[k];
    if (SKIP[it.type]) continue;
    const a = ptAt(it.s, it.off);
    let bad = clash(a.x, a.z, it.s);
    if (!bad && it.type === "stand") {
      const m = ptAt((it.s + it.size) % L, it.off);
      bad = clash(m.x, m.z, (it.s + it.size) % L);
    }
    if (bad) items.splice(k, 1);
  }
  items.sort((a, b) => a.s - b.s);
  return items;
}


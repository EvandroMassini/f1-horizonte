"use strict";
/* =====================================================================
 5. SIMULAÇÃO — física, IA, corrida
 ===================================================================== */
const trackCache = new Map();
function getTrack(id) {
  if (!trackCache.has(id))
    trackCache.set(
      id,
      buildTrack(CIRCUIT_DEFS.find((c) => c.id === id)),
    );
  return trackCache.get(id);
}
const AI_NUMS = [
  44, 77, 3, 31, 5, 27, 18, 55, 8, 20, 10, 23, 63, 94, 21, 2, 14, 50, 6,
  11,
];

const GAME = {
  state: "menu", // menu | grid | race | finished | paused
  prevState: "menu",
  track: null,
  weather: WEATHERS[0],
  diff: DIFFS[1],
  cars: [],
  player: null,
  demo: false, // modo demonstração: um robô pilota o carro do jogador
  onDemoEnd: null,
  cfg: {
    circuit: "rosso",
    team: 0,
    laps: 5,
    opp: 7,
    diff: 1,
    weather: 0,
  },
  clock: { raceT: 0, goT: 0, gridT: 0, lightsOut: 0, lights: 0 },
  shake: 0,
  flash: 0,
  thunderT: 0,
  results: null,
  cam: {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    fov: 74,
    mode: "fp",
  },
  attractCar: 0,
  attractT: 0,
  fps: 60,
  frameMs: 16,

  /* ---------- construção da grelha ---------- */
  makeCar(opts) {
    return Object.assign(
      {
        isPlayer: false,
        team: 0,
        num: 0,
        name: "",
        s: 0,
        off: 0,
        v: 0,
        psi: 0,
        dOff: 0,
        steer: 0,
        throttle: 0,
        brake: 0,
        lap: 0,
        crossedStart: false,
        lapStartMs: 0,
        bestLap: null,
        lastLap: null,
        lapTimes: [],
        finished: false,
        finishMs: 0,
        pos: 1,
        launchAt: 0,
        ai: null,
        slip: 0,
        offTrack: false,
        wheelSpin: 0,
        hitCD: 0,
        kerbT: 0,
      },
      opts,
    );
  },
  buildGrid() {
    const T = this.track,
      cfg = this.cfg;
    this.cars = [];
    const n = cfg.opp;
    const teamPool = TEAMS.map((t, i) => i).filter(
      (i) => i !== cfg.team,
    );
    // embaralha equipes da IA
    const rnd = mulberry32(Date.now() & 0xffff);
    for (let i = teamPool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [teamPool[i], teamPool[j]] = [teamPool[j], teamPool[i]];
    }
    const nums = AI_NUMS.slice();
    for (let i = 0; i < n; i++) {
      const slot = i; // 0 = pole
      const team = teamPool[i % teamPool.length];
      const car = this.makeCar({
        team,
        num: nums[i % nums.length],
        name: TEAMS[team].short + " #" + nums[i % nums.length],
        s: T.L - 14 - slot * 8.5,
        off: slot % 2 === 0 ? -3.1 : 3.1,
        ai: this.makeAI(i, team),
      });
      this.cars.push(car);
    }
    const player = this.makeCar({
      isPlayer: true,
      team: cfg.team,
      num: 1,
      name: "VOCÊ",
      s: T.L - 14 - n * 8.5,
      off: n % 2 === 0 ? -3.1 : 3.1,
    });
    this.cars.push(player);
    this.player = player;
    this.sortOrder();
  },
  makeAI(seed, team) {
    const d = this.diff;
    const rnd = mulberry32(seed * 7919 + 13);
    return {
      seed,
      team,
      skill: d.skill + (rnd() - 0.5) * 0.05,
      speed: d.speed * (0.99 + rnd() * 0.02),
      react: d.react * (0.7 + rnd() * 0.8),
      noise: d.noise,
      band: d.band,
      targetOff: 0,
      avoidOff: 0,
      avoidT: 0,
      mistakeT: 0,
      liftT: 0,
      rnd,
      launchDelay: 0,
      personality: rnd(),
    };
  },

  /* ---------- ciclo de corrida ---------- */
  startRace(cfg) {
    this.cfg = cfg;
    this.track = getTrack(cfg.circuit);
    this.weather = WEATHERS[cfg.weather];
    this.diff = DIFFS[cfg.diff];
    this.buildGrid();
    this.demo = !!cfg.demo;
    if (this.demo) this.player.ai = this.makeAI(11, cfg.team);
    this.clock.raceT = 0;
    this.clock.lights = 0;
    this.clock.gridT = performance.now();
    this.clock.lightsOut =
      this.clock.gridT + 5000 + 1200 + Math.random() * 2200;
    this.state = "grid";
    this.results = null;
    this.shake = 0;
    this.flash = 0;
    $("menu").classList.add("hidden");
    $("pauseOv").classList.add("hidden");
    $("resOv").classList.add("hidden");
    document.body.classList.remove("menuOpen");
    AUDIO.init();
    toast(
      this.track.def.name +
        " — " +
        this.weather.name +
        " — " +
        cfg.laps +
        " voltas",
    );
  },
  go() {
    this.state = "race";
    this.clock.goT = performance.now();
    this.clock.raceT = 0;
    for (const c of this.cars) {
      c.lapStartMs = 0;
      c.crossedStart = false;
      c.lap = 0;
      if (c.ai)
        c.launchAt =
          this.clock.goT + c.ai.react * 1000 + c.ai.rnd() * 220;
    }
    AUDIO.go();
    this.flash = 1;
  },
  togglePause() {
    if (this.state === "race" || this.state === "grid") {
      this.prevState = this.state;
      this.state = "paused";
      $("pauseInfo").textContent =
        this.track.def.name +
        " · Volta " +
        Math.max(1, Math.min(this.player.lap, this.cfg.laps)) +
        "/" +
        this.cfg.laps +
        " · Posição P" +
        this.player.pos;
      $("pauseOv").classList.remove("hidden");
    } else if (this.state === "paused") {
      this.hidePause();
    }
  },
  hidePause() {
    $("pauseOv").classList.add("hidden");
    this.state = this.prevState;
    if (this.state === "grid")
      this.clock.gridT =
        performance.now() - (this.clock.lightsOut - this.clock.gridT); // mantém sequência
  },
  finishPlayer() {
    const p = this.player;
    p.finished = true;
    p.finishMs = this.clock.raceT;
    this.state = "finished";
    AUDIO.finish();
    // na demonstração não há tela de resultados nem recorde: encadeia outra demo
    if (this.demo) setTimeout(() => this.demo && this.onDemoEnd && this.onDemoEnd(), 3500);
    else setTimeout(() => this.showResults(), 1400);
  },
  showResults() {
    const order = this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
    });
    const leader = order[0];
    // divisor comum para estimar o gap dos não finished: velocidade
    // média do líder — mantém os gaps monótonos com a posição
    const vRef = Math.max(
      20,
      leader.finished
        ? leader.s / Math.max(1, leader.finishMs / 1000)
        : 30,
    );
    const rows = order
      .map((c, i) => {
        const t = TEAMS[c.team];
        const timeStr = c.finished
          ? fmtTime(c.finishMs)
          : i === 0
            ? ""
            : "+ " + ((leader.s - c.s) / vRef).toFixed(1) + "s";
        return `<tr class="${c.isPlayer ? "me" : ""}">
      <td>${i + 1}</td>
      <td><span class="dot" style="background:${t.pri}"></span>${c.isPlayer ? "VOCÊ" : c.name}</td>
      <td>${c.bestLap != null ? fmtTime(c.bestLap) : "—"}</td>
      <td>${timeStr}</td></tr>`;
      })
      .join("");
    $("resTable").innerHTML =
      "<tr><th>POS</th><th>PILOTO</th><th>MELHOR VOLTA</th><th>TEMPO / GAP</th></tr>" +
      rows;
    const pPos = order.indexOf(this.player) + 1;
    $("resTitle").textContent =
      pPos === 1 ? "🏆 VITÓRIA!" : "RESULTADO FINAL — P" + pPos;
    $("resSub").textContent =
      this.track.def.name +
      " · " +
      this.cfg.laps +
      " voltas · " +
      this.weather.name;
    // recorde
    const key = "f1h.best." + this.track.def.id;
    let rec = null;
    try {
      rec = localStorage.getItem(key);
    } catch (e) {}
    const isNew =
      this.player.bestLap != null &&
      (rec == null || this.player.bestLap < +rec);
    if (isNew) {
      try {
        localStorage.setItem(
          key,
          String(Math.floor(this.player.bestLap)),
        );
      } catch (e) {}
    }
    $("newRecord").classList.toggle("hidden", !isNew);
    $("resOv").classList.remove("hidden");
  },

  /* ---------- ordem / posições ---------- */
  sortOrder() {
    this.cars.sort((a, b) => b.s - a.s);
    for (let i = 0; i < this.cars.length; i++) this.cars[i].pos = i + 1;
  },

  /* ---------- passo da física ---------- */
  stepCar(car, dt) {
    const T = this.track,
      W = this.weather;
    const i = T.idxAt(car.s);
    const kap = T.kappa[i];
    const halfW = T.halfW;
    // superfície
    const absOff = Math.abs(car.off);
    // pista de boxes (à direita, perto da linha de largada): é asfalto até o fim dela
    const laneW = car.off < 0 ? T.pitLaneW(car.s) : 0;
    const inPitLane = laneW > 0.5 && absOff > halfW - 0.5 && absOff <= halfW + laneW;
    const onGrass = absOff > halfW + TUNE.kerbW * 0.4 && !inPitLane;
    car.inPit = inPitLane;
    car.offTrack = onGrass;
    const surfMu = onGrass ? TUNE.grassMu : 1;
    const mu = W.mu * surfMu;
    const g = 9.81;
    const df = 1 + TUNE.downforce * car.v * car.v;
    const maxLat = mu * g * df * (car.ai ? car.ai.skill : 1.0);
    // direção suavizada
    const steerRateMax =
      TUNE.steerBase *
      Math.pow(TUNE.steerV0 / (car.v + TUNE.steerV0), 0.85) *
      (0.55 + 0.45 * mu);
    // integração de ψ (referencial da pista)
    const human = car.isPlayer && !this.demo;
    const steerCmd = human
      ? INPUT.steerTarget
      : car.steerCmd || 0;
    car.steer +=
      clamp(steerCmd - car.steer, -1, 1) * clamp(dt * 10, 0, 1);
    const steerRate = car.steer * steerRateMax;
    let dpsi = steerRate - car.v * kap;
    // auto-alinhamento
    const align =
      TUNE.alignK *
      (0.3 + 0.7 * clamp(car.v / 30, 0, 1)) *
      (INPUT.handbrake && car.isPlayer ? 0.25 : 1);
    dpsi -= car.psi * align;
    car.psi += dpsi * dt;
    car.psi = clamp(car.psi, -1.2, 1.2);
    // lateral
    const dOff = car.v * Math.sin(car.psi);
    car.dOff = dOff;
    car.off += dOff * dt;
    // barreira
    // o muro encosta no corpo do carro (meia largura + folga), não no centro
    const bOff = T.barrierAt(car.s, car.off < 0 ? -1 : 1) - TUNE.carHalfW;
    if (Math.abs(car.off) > bOff) {
      const impact =
        Math.abs(car.v) * Math.abs(Math.sin(car.psi || 0.001));
      car.off = Math.sign(car.off) * bOff;
      if (car.v > 8) {
        spawnSparks(car, Math.min(40, 8 + impact));
        car.v *= 0.84;
        car.psi *= -0.35;
        if (car.isPlayer) {
          this.shake = Math.min(1.4, this.shake + impact / 60);
          AUDIO.crash(clamp(impact / 40, 0.2, 1));
        }
      } else car.v *= 0.97;
      car.hitCD = 0.4;
    }
    // longitudinal
    const v = car.v;
    const tractionCap =
      mu * g * TUNE.tractionMu * df * 0.9 + (onGrass ? 0 : 2);
    const engineA = Math.min(
      tractionCap,
      1050000 / (800 * Math.max(18, v)),
    );
    let a = 0;
    const thr = human ? INPUT.throttle : car.throttleCmd || 0;
    const brk = human
      ? INPUT.brake + (INPUT.handbrake ? 0.6 : 0)
      : car.brakeCmd || 0;
    if (this.state === "grid") {
      a = 0;
      car.v = 0;
    } else {
      a = thr * engineA * (car.finished ? 0.2 : 1);
      a -= brk * Math.min(42, mu * g * TUNE.brakeG * df);
      a -= (v * v) / TUNE.dragK; // arrasto
      if (onGrass) a -= v * TUNE.grassDrag * 0.35; // grama
      if (!inPitLane && absOff > halfW && absOff < halfW + TUNE.kerbW) a -= v * 0.012; // kyb
      // scrub de subesterço: curvatura exigida > grip
      const latReq = v * v * Math.abs(kap);
      if (latReq > maxLat) {
        const excess = latReq - maxLat;
        a -= excess * TUNE.scrubK;
        car.slip = clamp(excess / (maxLat + 1), 0, 2);
      } else car.slip *= Math.pow(0.02, dt);
      if (brk > 0.8 && v > 2) car.slip = Math.max(car.slip, 0.7); // travada
      car.v = Math.max(0, v + a * dt);
      // limitador de velocidade nos boxes (80 km/h), só para o jogador
      if (car.isPlayer && inPitLane && car.v > TUNE.pitLimit)
        car.v -= (car.v - TUNE.pitLimit) * clamp(dt * 3, 0, 1);
    }
    car.s += car.v * dt;
    // voltas
    const lapNow = Math.floor(car.s / T.L);
    if (lapNow > car.lap) {
      car.lap = lapNow;
      if (!car.crossedStart) {
        car.crossedStart = true;
      } else {
        const t = this.clock.raceT;
        car.lastLap = t - car.lapStartMs;
        car.lapStartMs = t;
        car.lapTimes.push(car.lastLap);
        if (car.bestLap == null || car.lastLap < car.bestLap)
          car.bestLap = car.lastLap;
        if (car.isPlayer) {
          AUDIO.lap();
          if (car.lapTimes.length >= this.cfg.laps) this.finishPlayer();
        } else if (
          !car.finished &&
          car.lapTimes.length >= this.cfg.laps
        ) {
          car.finished = true;
          car.finishMs = this.clock.raceT;
        }
      }
    }
    car.hitCD = Math.max(0, car.hitCD - dt);
    // kyb tremor
    if (
      !onGrass &&
      !inPitLane &&
      absOff > halfW - 0.2 &&
      absOff < halfW + TUNE.kerbW &&
      car.v > 10
    ) {
      car.kerbT += dt * car.v;
      if (car.isPlayer && car.kerbT > 26) {
        car.kerbT = 0;
        this.shake = Math.min(1, this.shake + 0.12);
        AUDIO.kerb();
      }
    }
  },

  /* ---------- IA ---------- */
  aiThink(car, dt) {
    const T = this.track,
      ai = car.ai;
    if (!ai) return;
    if (this.state === "grid") {
      car.throttleCmd = 0;
      car.brakeCmd = 0;
      car.steerCmd = 0;
      return;
    }
    if (this.state === "menu") {
      /* atrai: usa mesma lógica */
    }
    const now = performance.now();
    if (this.state === "race" && now < car.launchAt) {
      car.throttleCmd = 0;
      car.brakeCmd = 0;
      car.steerCmd = 0;
      return;
    }
    if (car.finished) {
      car.throttleCmd = 0;
      car.brakeCmd = 0.4;
      car.steerCmd = clamp(
        (T.lineOff[T.idxAt(car.s)] - car.off) * 0.05,
        -0.4,
        0.4,
      );
      return;
    }
    const i = T.idxAt(car.s);
    const mu = this.weather.mu;
    const g = 9.81;
    const df = 1 + TUNE.downforce * car.v * car.v;
    const maxLat = mu * g * df * ai.skill;
    // velocidade-alvo: varre curvatura à frente e calcula a mais rápida possível
    let vTarget = TUNE.topSpeed * ai.speed * (1 - ai.band * 0.5);
    const aBrake = Math.min(38, mu * g * TUNE.brakeG * 0.82);
    const scanSteps = 26,
      scanDist = 150;
    for (let k = 1; k <= scanSteps; k++) {
      const d = (k * scanDist) / scanSteps;
      const kk = Math.abs(T.kappa[T.idxAt(car.s + d)]);
      if (kk > 1e-4) {
        const vCorner = Math.sqrt(maxLat / kk);
        const vAllow = Math.sqrt(vCorner * vCorner + 2 * aBrake * d);
        if (vAllow < vTarget) vTarget = vAllow;
      }
    }
    // erro de marcha / engasgo
    if (ai.mistakeT > now) vTarget *= 0.86;
    else if (ai.rnd() < ai.noise * dt * 0.12)
      ai.mistakeT = now + 600 + ai.rnd() * 900;
    let thr = 1,
      brk = 0;
    if (car.v > vTarget * 1.015) {
      brk = clamp((car.v - vTarget) / 8, 0.15, 1);
      thr = 0;
    } else if (car.v > vTarget) thr = 0.4;
    // direção: linha de corrida + lookahead + desvio
    const look = 14 + car.v * 0.42;
    let targetOff = T.lineOff[T.idxAt(car.s + look)];
    // evitar carros
    ai.avoidT = Math.max(0, ai.avoidT - dt);
    let blocked = false;
    for (const o of this.cars) {
      if (o === car) continue;
      let ds = o.s - car.s;
      if (ds > -2 && ds < 34 && Math.abs(o.off - car.off) < 2.6) {
        blocked = true;
        if (ai.avoidT < now - 2000) {
          // escolhe lado livre
          const left = T.lineOff[T.idxAt(car.s + 20)];
          ai.avoidOff = (o.off > 0 ? -1 : 1) * (2.2 + ai.rnd() * 1.6);
          ai.avoidT = now;
        }
        if (
          ds < 16 &&
          Math.abs(o.off - (targetOff + ai.avoidOff)) < 2.2
        ) {
          thr = Math.min(thr, 0.55);
          brk = Math.max(brk, 0.25);
        }
      }
    }
    if (now > ai.avoidT) ai.avoidOff *= Math.pow(0.3, dt);
    targetOff = clamp(
      targetOff + ai.avoidOff,
      -T.halfW - 0.4,
      T.halfW + 0.4,
    );
    const err = targetOff - car.off;
    const ff = clamp(
      (car.v * T.kappa[i] * 0.9) /
        Math.max(
          0.2,
          TUNE.steerBase *
            Math.pow(TUNE.steerV0 / (car.v + TUNE.steerV0), 0.85),
        ),
      -1,
      1,
    );
    let steer =
      ff * 0.85 + clamp(err * 0.055 - car.dOff * 0.028, -0.7, 0.7);
    steer += (ai.rnd() - 0.5) * ai.noise * 0.16;
    car.steerCmd = clamp(steer, -1, 1);
    car.throttleCmd = thr;
    car.brakeCmd = brk;
  },

  /* ---------- colisões carro-a-carro ---------- */
  carCollisions(dt) {
    const cars = this.cars;
    for (let a = 0; a < cars.length; a++) {
      for (let b = a + 1; b < cars.length; b++) {
        const A = cars[a],
          B = cars[b];
        const ds = B.s - A.s;
        if (Math.abs(ds) > TUNE.carLen + 0.6) continue;
        const dOff = B.off - A.off;
        const minOff = TUNE.carW + 0.25;
        if (Math.abs(dOff) >= minOff) continue;
        // separa lateralmente
        const push =
          (minOff - Math.abs(dOff)) * 0.5 * (dOff >= 0 ? 1 : -1);
        A.off -= push;
        B.off += push;
        // perda de velocidade do traseiro
        const rear = ds > 0 ? A : B,
          front = ds > 0 ? B : A;
        rear.v *= 0.985;
        front.v *= 0.997;
        rear.psi *= 0.6;
        front.psi *= 0.8;
        if (
          (A.isPlayer || B.isPlayer) &&
          A.hitCD <= 0 &&
          B.hitCD <= 0
        ) {
          const imp = Math.abs(A.v - B.v);
          this.shake = Math.min(1.2, this.shake + 0.25 + imp / 80);
          AUDIO.crash(clamp(imp / 30 + 0.2, 0.2, 0.8));
          A.hitCD = B.hitCD = 0.5;
        }
      }
    }
  },

  /* ---------- relógio de chuva/raios ---------- */
  weatherTick(dt) {
    const W = this.weather;
    if (W.rain > 0) {
      this.thunderT -= dt;
      if (this.thunderT <= 0) {
        this.thunderT = 4 + Math.random() * 14;
        this.flash = Math.min(1, this.flash + 0.7);
        AUDIO.thunder();
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  },
};


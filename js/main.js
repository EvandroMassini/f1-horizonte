"use strict";
/* =====================================================================
   8. PARTE 5 — UI do menu, modo atração, loop principal, bootstrap
   ===================================================================== */

/* ---------- toast ---------- */
let toastTimer = 0;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* ---------- modo atração: jogo rodando como fundo ---------- */
function attractFocus() {
  const cars = GAME.cars;
  return cars.length ? cars[GAME.attractCar % cars.length] : null;
}
function setupAttract() {
  GAME.track = getTrack(GAME.cfg.circuit);
  GAME.weather = WEATHERS[GAME.cfg.weather];
  GAME.diff = DIFFS[GAME.cfg.diff];
  GAME.buildGrid();
  // buildGrid sempre inclui o carro do jogador por último: atração é só IA
  if (GAME.player) {
    GAME.cars.pop();
    GAME.player = null;
  }
  if (!GAME.cars.length) {
    // adversários = 0: um "fantasma" de IA dá alvo à câmera de fundo
    GAME.cars.push(
      GAME.makeCar({
        team: GAME.cfg.team,
        num: 1,
        name: "GHOST",
        s: 80,
        off: 0,
        ai: GAME.makeAI(1, GAME.cfg.team),
      }),
    );
  }
  GAME.attractCar = 0;
  GAME.attractT = 0;
  GAME.shake = 0;
  GAME.flash = 0;
}
function backToMenu() {
  GAME.state = "menu";
  GAME.prevState = "menu";
  GAME.results = null;
  GAME.clock.raceT = 0;
  GAME.clock.lights = 0;
  $("pauseOv").classList.add("hidden");
  $("resOv").classList.add("hidden");
  $("menu").classList.remove("hidden");
  document.body.classList.add("menuOpen");
  setupAttract();
  refreshBestLabels();
}
GAME.startFromMenu = function () {
  this.startRace({ ...this.cfg });
};

/* ---------- UI do menu ---------- */
function drawSilhouette(cvs, def) {
  const c2 = cvs.getContext("2d");
  const w = cvs.width,
    h = cvs.height;
  c2.clearRect(0, 0, w, h);
  const pts = outlinePoints(def);
  if (!pts.length) return;
  c2.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * w,
      y = pts[i][1] * h;
    if (i === 0) c2.moveTo(x, y);
    else c2.lineTo(x, y);
  }
  c2.closePath();
  c2.fillStyle = "rgba(255,255,255,0.06)";
  c2.fill();
  c2.lineWidth = 3;
  c2.strokeStyle = "rgba(255,255,255,0.7)";
  c2.stroke();
}
function refreshBestLabels() {
  for (const el of document.querySelectorAll(".cbest")) {
    let v = null;
    try {
      v = localStorage.getItem("f1h.best." + el.dataset.best);
    } catch (e) {}
    el.textContent =
      v != null && isFinite(+v)
        ? "Recorde: " + fmtTime(+v)
        : "Sem recorde";
  }
}
function selectCircuit(id) {
  if (GAME.cfg.circuit === id) return;
  GAME.cfg.circuit = id;
  for (const card of $("circuitList").children)
    card.classList.toggle("sel", card.dataset.id === id);
  const def = CIRCUIT_DEFS.find((c) => c.id === id);
  if (def) {
    $("rngLaps").value = String(def.laps);
    GAME.cfg.laps = def.laps;
    $("valLaps").textContent = String(def.laps);
  }
  setupAttract(); // fundo acompanha a pista selecionada
}
function selectTeam(i) {
  GAME.cfg.team = i;
  const kids = $("teamGrid").children;
  for (let j = 0; j < kids.length; j++)
    kids[j].classList.toggle("sel", j === i);
}
function buildSeg(container, items, selIdx, onPick) {
  container.innerHTML = "";
  items.forEach((it, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = it.icon ? it.icon + " " + it.name : it.name;
    if (i === selIdx) b.classList.add("sel");
    b.addEventListener("click", () => {
      for (const el of container.children) el.classList.remove("sel");
      b.classList.add("sel");
      onPick(i);
    });
    container.appendChild(b);
  });
}
function buildMenuUI() {
  // cartões de circuito
  const list = $("circuitList");
  list.innerHTML = "";
  for (const def of CIRCUIT_DEFS) {
    const card = document.createElement("div");
    card.className = "circuitCard";
    card.dataset.id = def.id;
    if (def.id === GAME.cfg.circuit) card.classList.add("sel");
    const cvs = document.createElement("canvas");
    cvs.width = 236;
    cvs.height = 140;
    drawSilhouette(cvs, def);
    const info = document.createElement("div");
    const nm = document.createElement("div");
    nm.className = "cname";
    nm.textContent = def.name;
    const meta = document.createElement("div");
    meta.className = "cmeta";
    meta.textContent = def.place + " — " + def.desc;
    const best = document.createElement("div");
    best.className = "cbest";
    best.dataset.best = def.id;
    info.append(nm, meta, best);
    card.append(cvs, info);
    card.addEventListener("click", () => selectCircuit(def.id));
    list.appendChild(card);
  }
  refreshBestLabels();
  // equipes
  const tg = $("teamGrid");
  tg.innerHTML = "";
  TEAMS.forEach((t, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "teamBtn";
    b.style.setProperty("--tc", t.pri);
    if (i === GAME.cfg.team) b.classList.add("sel");
    const chip = document.createElement("span");
    chip.className = "chip";
    const c1 = document.createElement("i");
    c1.style.background = t.pri;
    const c2 = document.createElement("i");
    c2.style.background = t.sec;
    chip.append(c1, c2);
    const nm = document.createElement("span");
    nm.className = "tname";
    nm.textContent = t.name;
    b.append(chip, nm);
    b.addEventListener("click", () => selectTeam(i));
    tg.appendChild(b);
  });
  // sliders
  const rl = $("rngLaps"),
    ro = $("rngOpp");
  rl.value = String(GAME.cfg.laps);
  ro.value = String(GAME.cfg.opp);
  $("valLaps").textContent = rl.value;
  $("valOpp").textContent = ro.value;
  rl.addEventListener("input", () => {
    GAME.cfg.laps = +rl.value;
    $("valLaps").textContent = rl.value;
  });
  ro.addEventListener("input", () => {
    GAME.cfg.opp = +ro.value;
    $("valOpp").textContent = ro.value;
  });
  // dificuldade / clima
  buildSeg($("segDiff"), DIFFS, GAME.cfg.diff, (i) => {
    GAME.cfg.diff = i;
    GAME.diff = DIFFS[i];
  });
  buildSeg($("segWeather"), WEATHERS, GAME.cfg.weather, (i) => {
    GAME.cfg.weather = i;
    GAME.weather = WEATHERS[i]; // fundo ao vivo
  });
  // botões
  $("btnStart").addEventListener("click", () => GAME.startFromMenu());
  $("btnResume").addEventListener("click", () => GAME.togglePause());
  $("btnRestart").addEventListener("click", () => {
    GAME.hidePause();
    GAME.startRace({ ...GAME.cfg });
  });
  $("btnToMenu").addEventListener("click", backToMenu);
  $("btnAgain").addEventListener("click", () => {
    $("resOv").classList.add("hidden");
    GAME.startRace({ ...GAME.cfg });
  });
  $("btnResMenu").addEventListener("click", backToMenu);
}

/* ---------- física em passo fixo ---------- */
function stepPhysics(h) {
  const G = GAME;
  for (const c of G.cars) {
    if (c.ai) G.aiThink(c, h);
    G.stepCar(c, h);
  }
  G.carCollisions(h);
  G.weatherTick(h);
  if (G.state === "race" || G.state === "finished")
    G.clock.raceT += h * 1000;
  if (G.state === "grid") {
    const el = performance.now() - G.clock.gridT;
    const lights = clamp(Math.floor(el / 1000), 0, 5);
    if (lights > G.clock.lights) AUDIO.light(lights);
    G.clock.lights = lights;
    if (performance.now() >= G.clock.lightsOut) G.go();
  }
}

/* ---------- áudio do quadro ---------- */
function audioFrame(dt) {
  if (!AUDIO.ready()) return;
  AUDIO.music(GAME.state === "menu");
  const W = GAME.weather;
  const paused = GAME.state === "paused";
  const menu = GAME.state === "menu";
  const src = menu ? attractFocus() : GAME.player;
  if (!src) {
    AUDIO.update(dt, {
      speed: 0,
      throttle: 0,
      slip: 0,
      offTrack: false,
      rain: W.rain,
      wet: 0,
      paused,
      menu,
    });
    return;
  }
  const T = GAME.track;
  const L = T.L;
  // adversários relativos à fonte ouvida (distância à frente e lateral)
  const others = [];
  GAME.cars.forEach((c, i) => {
    if (c === src) return;
    let d = (c.s - src.s) % L;
    if (d > L / 2) d -= L;
    else if (d < -L / 2) d += L;
    others.push({
      id: i,
      ahead: d,
      lat: c.off - src.off,
      v: c.v,
      thr: c.throttleCmd || 0,
    });
  });
  // torcida: cresce perto da linha de largada (arquibancadas)
  const sMod = ((src.s % L) + L) % L;
  const dStart = Math.min(sMod, L - sMod);
  const human = src.isPlayer && !GAME.demo;
  const thr = human ? INPUT.throttle : src.throttleCmd || 0;
  AUDIO.update(dt, {
    speed: src.v,
    throttle: thr,
    brake: human ? INPUT.brake : src.brakeCmd || 0,
    slip: src.slip || 0,
    offTrack: !!src.offTrack,
    rain: W.rain,
    wet: W.rain > 0 ? 1 : 0,
    crowd: clamp(1 - dStart / 320, 0, 1),
    others,
    paused,
    menu,
  });
}

/* ---------- render do quadro ---------- */
function render(now, dt) {
  const W = GAME.weather;
  FOGC = W.fogCol; // névoa usa a cor do clima (evita escurecer)
  const T = GAME.track;
  const focus = GAME.state === "menu" ? attractFocus() : GAME.player;
  ctx.save();
  if (GAME.shake > 0.02) {
    const s = GAME.shake * 9;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(W, now);
  let camS = 0;
  if (T)
    camS = focus
      ? Math.max(0, focus.s - (GAME.state === "menu" ? 11 : 0))
      : 0;
  const camIdx = T ? T.idxAt(camS) : 0;
  drawTrack(W, camS, camIdx);
  drawSceneryItems(W, camS);
  // carros: longe → perto (em FP o próprio é 2D via cockpit)
  if (T && GAME.cars.length) {
    const fp = GAME.state !== "menu";
    const order = GAME.cars.slice().sort((a, b) => {
      const pa = T.point(a.s, a.off),
        pb = T.point(b.s, b.off);
      return (
        distanceToCam(pb.x, pb.y, pb.z) -
        distanceToCam(pa.x, pa.y, pa.z)
      );
    });
    for (const c of order) {
      if (fp && c.isPlayer) continue;
      drawCar(c, W, c.isPlayer);
    }
    if (fp && GAME.player && GAME.cam.mode !== "chase") drawPlayerFront(W);
  }
  for (const c of GAME.cars) fxEmitCar(c, W, dt);
  fxUpdate(dt);
  fxDraw(W);
  if (focus && GAME.state !== "menu") fxMotionBlur(focus.v);
  updateRainScreen(dt, W, focus ? focus.v : 0);
  if (GAME.state !== "menu") {
    updateVisor(dt, W);
    drawVisor(W);
  }
  drawCockpit(W);
  ctx.restore();
  fxPost(W, focus);
  drawHUD(W);
  if (GAME.flash > 0.01) {
    ctx.fillStyle =
      "rgba(255,255,255," + Math.min(0.75, GAME.flash * 0.5) + ")";
    ctx.fillRect(0, 0, VW, VH);
  }
}

/* ---------- loop principal ---------- */
let _lastNow = 0,
  _physAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!_lastNow) _lastNow = now;
  let dt = (now - _lastNow) / 1000;
  _lastNow = now;
  if (!(dt > 0)) dt = 1 / 240;
  if (dt > 0.25) dt = 0.25; // aba em segundo plano: evita espiral
  GAME.frameMs = dt * 1000;
  INPUT.poll();
  const st = GAME.state;
  const simDt = st === "paused" ? 0 : dt;
  if (simDt > 0) {
    _physAcc += simDt;
    const h = 1 / 120;
    let n = 0;
    while (_physAcc >= h && n < 12) {
      stepPhysics(h);
      _physAcc -= h;
      n++;
    }
    if (n >= 12) _physAcc = 0;
  }
  if (GAME.state === "race") GAME.sortOrder();
  if (st === "menu" && !document.hidden && now - _lastAct > DEMO_IDLE_MS) startDemo();
  if (st === "menu") {
    GAME.attractT += simDt;
    if (GAME.attractT > 7) {
      GAME.attractT = 0;
      if (GAME.cars.length)
        GAME.attractCar = (GAME.attractCar + 1) % GAME.cars.length;
    }
  }
  updateCamera(simDt, now);
  camTrig();
  render(now, simDt);
  audioFrame(simDt);
}

/* ---------- bootstrap ---------- */
window.__F1 = { GAME, CAM, INPUT, getTrack, TUNE, projectPoint, W2SCR };
resize();
INPUT.init();
// navegadores só liberam o som após um gesto do usuário (clique ou tecla)
for (const ev of ["pointerdown", "keydown"])
  addEventListener(ev, () => AUDIO.init(), { capture: true });

/* ---------- modo demonstração (robô pilota após inatividade no menu) ---------- */
const DEMO_IDLE_MS = 20000;
let _lastAct = performance.now(),
  _demoSaved = null,
  _swallowUntil = 0,
  _lastPtr = [0, 0];
function startDemo() {
  if (!_demoSaved) _demoSaved = { ...GAME.cfg };
  _lastAct = performance.now();
  const others = CIRCUIT_DEFS.filter((c) => c.id !== GAME.track.def.id);
  const def = others[Math.floor(Math.random() * others.length)];
  GAME.onDemoEnd = startDemo;
  GAME.startRace({
    ..._demoSaved,
    circuit: def.id,
    weather: Math.floor(Math.random() * WEATHERS.length),
    laps: 2,
    opp: Math.max(5, _demoSaved.opp),
    diff: 2,
    team: Math.floor(Math.random() * TEAMS.length),
    demo: true,
  });
}
function exitDemo() {
  GAME.demo = false;
  GAME.onDemoEnd = null;
  GAME.cfg = _demoSaved || GAME.cfg;
  _demoSaved = null;
  backToMenu();
  _lastAct = performance.now();
  _swallowUntil = performance.now() + 500; // o clique que saiu da demo não aciona o menu
}
for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"])
  addEventListener(
    ev,
    (e) => {
      _lastAct = performance.now();
      if (GAME.demo) {
        e.stopPropagation();
        e.preventDefault();
        exitDemo();
      }
    },
    { capture: true, passive: false },
  );
addEventListener(
  "pointermove",
  (e) => {
    if (Math.abs(e.clientX - _lastPtr[0]) + Math.abs(e.clientY - _lastPtr[1]) > 6) _lastAct = performance.now();
    _lastPtr = [e.clientX, e.clientY];
  },
  { capture: true },
);
for (const ev of ["click", "pointerup", "mouseup", "keyup"])
  addEventListener(
    ev,
    (e) => {
      if (performance.now() < _swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    { capture: true },
  );
buildMenuUI();
setupAttract();
requestAnimationFrame(frame);

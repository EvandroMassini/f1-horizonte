"use strict";
/* =====================================================================
 3. ÁUDIO PROCEDURAL (WebAudio)
    - motor V6 híbrido (ondas ricas em harmônicos, ressonâncias de escape,
      turbo, MGU-K, estouros ao tirar o pé e golpe de troca de marcha)
    - adversários em 3D (pan, distância, efeito Doppler, abafamento)
    - pneus, grama/cascalho, zebras, freios, vento, chuva, trovão,
      torcida, batidas, semáforo, volta e bandeirada
    - reverb por convolução gerado proceduralmente
    - música do menu: batida eletrônica sintetizada (126 BPM, Lá menor)
 ===================================================================== */
const AUDIO = (() => {
  let ctx = null,
    started = false,
    muted = false;
  let master, comp, simBus, dryBus, reverbSend, reverb, musicBus, musicEcho, echoIn;
  let whiteBuf = null,
    brownBuf = null;
  const eng = {},
    tire = {},
    gravel = {},
    wind = {},
    rainN = {},
    brake = {},
    crowd = {};
  let lastGear = 0,
    shiftDip = 0,
    lastFrac = 0,
    rpmS = 4500,
    prevThr = 0,
    popLeft = 0,
    popT = 0,
    dropT = 0,
    rainAcc = 0,
    windBuffet = 0;
  const OPP_VOICES = 4;
  let opp = [];
  const passCD = new Map();

  /* ---------- utilidades ---------- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  function makeBuffers() {
    const sr = ctx.sampleRate,
      len = sr * 3;
    whiteBuf = ctx.createBuffer(1, len, sr);
    brownBuf = ctx.createBuffer(1, len, sr);
    const w = whiteBuf.getChannelData(0),
      b = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      last = (last + 0.02 * x) / 1.02;
      b[i] = last * 3.5;
    }
  }
  function makeIR(sec, decay) {
    const sr = ctx.sampleRate,
      len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // ruído com decaimento exponencial e brilho que cai com o tempo
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (0.35 + 0.65 * (1 - t));
      }
    }
    return buf;
  }
  function shaperCurve(k) {
    const n = 2048,
      c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return c;
  }
  // onda com muitos harmônicos: "grito" de um V6 de alta rotação
  function engineWave(tilt, boost) {
    const N = 48,
      re = new Float32Array(N),
      im = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      let a = 1 / Math.pow(n, tilt);
      if (n === 2 || n === 3) a *= boost; // corpo
      if (n % 3 === 0) a *= 1.25; // 3 pulsos por volta
      im[n] = a;
    }
    return ctx.createPeriodicWave(re, im);
  }
  function loopSrc(buf) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = rnd(0, 1);
    s.start(0, rnd(0, 2));
    return s;
  }
  const setP = (param, v, t = 0.06) => {
    if (ctx) param.setTargetAtTime(v, ctx.currentTime, t);
  };
  function chain(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  }
  function send(node, amt) {
    const g = ctx.createGain();
    g.gain.value = amt;
    node.connect(g);
    g.connect(reverbSend);
  }
  // envelope simples attack/decay num ganho
  function burst(g, t, peak, a, d) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function noiseHit(t, buf, type, freq, q, peak, a, d, dest) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    burst(g, t, peak, a, d);
    s.connect(f);
    f.connect(g);
    g.connect(dest || simBus);
    s.start(t, rnd(0, 2));
    s.stop(t + a + d + 0.05);
    return { f, g };
  }
  function toneHit(t, type, f0, f1, peak, a, d, dest) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    const g = ctx.createGain();
    burst(g, t, peak, a, d);
    o.connect(g);
    g.connect(dest || simBus);
    o.start(t);
    o.stop(t + a + d + 0.05);
    return g;
  }

  /* ---------- construção do grafo ---------- */
  function init() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      return;
    }
    started = true;
    makeBuffers();

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 14;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);

    simBus = ctx.createGain(); // tudo o que silencia na pausa
    dryBus = ctx.createGain();
    simBus.connect(dryBus);
    dryBus.connect(master);
    reverb = ctx.createConvolver();
    reverb.buffer = makeIR(2.4, 3.2);
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 1;
    const rvOut = ctx.createGain();
    rvOut.gain.value = 0.22;
    reverbSend.connect(reverb);
    reverb.connect(rvOut);
    rvOut.connect(master);
    send(simBus, 0.12);

    buildEngine();
    buildAmbient();
    buildOpponents();
    buildMusic();
  }

  /* ---------- música do menu ---------- */
  const BPM = 126,
    STEP = 60 / BPM / 4;
  const CHORDS = [
    { root: 33, notes: [57, 60, 64] }, // Am
    { root: 29, notes: [53, 57, 60] }, // F
    { root: 36, notes: [55, 60, 64] }, // C
    { root: 31, notes: [55, 59, 62] }, // G
  ];
  const ARP = [0, 1, 2, 3, 2, 1, 2, 4, 0, 1, 2, 5, 4, 3, 2, 1];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let wantMusic = false,
    musicTimer = null,
    musicStep = 0,
    musicNext = 0;

  function buildMusic() {
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
    send(musicBus, 0.3);
    // eco de colcheia pontuada para o arpejo
    echoIn = ctx.createGain();
    echoIn.gain.value = 0.55;
    musicEcho = ctx.createDelay(1);
    echoIn.connect(musicEcho);
    musicEcho.delayTime.value = STEP * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2600;
    musicEcho.connect(lp);
    lp.connect(fb);
    fb.connect(musicEcho);
    lp.connect(musicBus);
  }
  function musicNote(t, type, f, peak, a, d, cutoff, dest, q) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const fl = ctx.createBiquadFilter();
    fl.type = "lowpass";
    fl.frequency.setValueAtTime(cutoff * 2.4, t);
    fl.frequency.exponentialRampToValueAtTime(cutoff, t + a + d * 0.6);
    fl.Q.value = q || 2;
    const g = ctx.createGain();
    burst(g, t, peak, a, d);
    o.connect(fl);
    fl.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + a + d + 0.05);
  }
  function scheduleStep(n, t) {
    const bar = Math.floor(n / 16),
      st = n % 16;
    const ch = CHORDS[bar % 4];
    const phrase = Math.floor(bar / 4); // frase de 4 compassos
    const intro = bar < 2;
    const brk = bar % 8 === 7; // pausa de bumbo antes de cada 8 compassos
    // bumbo
    if (!brk && !intro && st % 4 === 0) {
      toneHit(t, "sine", 160, 42, 0.95, 0.002, 0.3, musicBus);
      noiseHit(t, whiteBuf, "lowpass", 900, 0.5, 0.18, 0.001, 0.03, musicBus);
    }
    // palma + eco
    if (!intro && (st === 4 || st === 12)) {
      noiseHit(t, whiteBuf, "bandpass", 1900, 0.9, 0.5, 0.002, 0.16, musicBus);
      noiseHit(t, whiteBuf, "bandpass", 1900, 0.9, 0.2, 0.002, 0.3, reverbSend);
    }
    // chimbais: abertos nos contratempos, fechados fantasmas nas semicolcheias
    if (st % 4 === 2) noiseHit(t, whiteBuf, "highpass", 7500, 0.7, 0.2, 0.002, 0.09, musicBus);
    else if (st % 2 === 1 && !intro) noiseHit(t, whiteBuf, "highpass", 8500, 0.7, 0.06, 0.001, 0.025, musicBus);
    // baixo: contratempo + saltos de oitava
    if (!brk && !intro) {
      const rf = mtof(ch.root);
      if (st % 4 === 2) musicNote(t, "sawtooth", rf, 0.42, 0.005, STEP * 3.2, 260, musicBus, 4);
      else if (st === 7 || st === 15) musicNote(t, "sawtooth", rf * 2, 0.26, 0.005, STEP * 1.6, 380, musicBus, 4);
      else if (st === 0 || st === 8) musicNote(t, "square", rf, 0.2, 0.005, STEP * 1.4, 200, musicBus, 2);
    }
    // arpejo (cresce a cada frase)
    const pool = [...ch.notes, ch.notes[0] + 12, ch.notes[1] + 12, ch.notes[2] + 12];
    const acc = st % 4 === 0 ? 1 : 0.62;
    const lvl = (intro ? 0.5 : 0.7 + Math.min(0.3, phrase * 0.1)) * acc;
    musicNote(t, "sawtooth", mtof(pool[ARP[st]] + (phrase % 2 ? 12 : 0)), 0.16 * lvl, 0.003, STEP * 2.2, 2200, musicBus, 5);
    // envia o arpejo também ao eco
    musicNote(t, "sawtooth", mtof(pool[ARP[st]] + (phrase % 2 ? 12 : 0)), 0.09 * lvl, 0.003, STEP * 2.2, 2200, echoIn, 5);
    // pad: um acorde por compasso
    if (st === 0) {
      for (const m of ch.notes) {
        for (const det of [-6, 6]) {
          const o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = mtof(m - 12);
          o.detune.value = det;
          const fl = ctx.createBiquadFilter();
          fl.type = "lowpass";
          fl.frequency.value = brk ? 1400 : 800;
          const g = ctx.createGain();
          const dur = STEP * 16;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.045, t + dur * 0.35);
          g.gain.linearRampToValueAtTime(0.0001, t + dur);
          o.connect(fl);
          fl.connect(g);
          g.connect(musicBus);
          o.start(t);
          o.stop(t + dur + 0.05);
        }
      }
    }
    // sirene de transição antes da pausa
    if (brk && st === 0) toneHit(t, "sawtooth", 220, 1760, 0.07, STEP * 12, STEP * 3, musicBus);
  }
  function musicTick() {
    if (!ctx || ctx.state !== "running") return;
    if (musicNext < ctx.currentTime) musicNext = ctx.currentTime + 0.06;
    while (musicNext < ctx.currentTime + 0.25) {
      scheduleStep(musicStep++, musicNext);
      musicNext += STEP;
    }
  }
  function music(on) {
    if (on === wantMusic) return;
    wantMusic = on;
    if (!ctx) return;
    setP(musicBus.gain, on ? 1 : 0, on ? 0.35 : 0.4);
    if (on && !musicTimer) {
      musicStep = 0;
      musicNext = 0;
      musicTimer = setInterval(musicTick, 40);
    } else if (!on) {
      // deixa a música sumir antes de parar o agendador
      setTimeout(() => {
        if (!wantMusic && musicTimer) {
          clearInterval(musicTimer);
          musicTimer = null;
        }
      }, 2500);
    }
  }

  function buildEngine() {
    eng.waveA = engineWave(0.85, 1.6);
    eng.waveB = engineWave(1.1, 2.2);
    eng.gain = ctx.createGain();
    eng.gain.gain.value = 0;
    eng.shape = ctx.createWaveShaper();
    eng.shape.curve = shaperCurve(4);
    eng.shape.oversample = "2x";
    // ressonâncias do escape: seguem a rotação
    eng.res1 = ctx.createBiquadFilter();
    eng.res1.type = "peaking";
    eng.res1.Q.value = 2.2;
    eng.res1.gain.value = 9;
    eng.res2 = ctx.createBiquadFilter();
    eng.res2.type = "peaking";
    eng.res2.Q.value = 3;
    eng.res2.gain.value = 7;
    eng.lp = ctx.createBiquadFilter();
    eng.lp.type = "lowpass";
    eng.lp.Q.value = 0.7;
    eng.hp = ctx.createBiquadFilter();
    eng.hp.type = "highpass";
    eng.hp.frequency.value = 70;
    chain(eng.gain, eng.shape, eng.res1, eng.res2, eng.lp, eng.hp, simBus);
    eng.oscA = ctx.createOscillator();
    eng.oscA.setPeriodicWave(eng.waveA);
    eng.oscB = ctx.createOscillator();
    eng.oscB.setPeriodicWave(eng.waveA);
    eng.oscC = ctx.createOscillator(); // metade da frequência: desbalanceio do V6
    eng.oscC.setPeriodicWave(eng.waveB);
    eng.gA = ctx.createGain();
    eng.gA.gain.value = 0.46;
    eng.gB = ctx.createGain();
    eng.gB.gain.value = 0.34;
    eng.gC = ctx.createGain();
    eng.gC.gain.value = 0.22;
    eng.oscA.connect(eng.gA).connect(eng.gain);
    eng.oscB.connect(eng.gB).connect(eng.gain);
    eng.oscC.connect(eng.gC).connect(eng.gain);
    // tremolo da combustão (pulsos)
    eng.lfo = ctx.createOscillator();
    eng.lfo.frequency.value = 40;
    eng.lfoG = ctx.createGain();
    eng.lfoG.gain.value = 0.06;
    eng.lfo.connect(eng.lfoG).connect(eng.gain.gain);
    // ar de admissão
    eng.noise = loopSrc(whiteBuf);
    eng.bp = ctx.createBiquadFilter();
    eng.bp.type = "bandpass";
    eng.bp.Q.value = 0.9;
    eng.gNoise = ctx.createGain();
    eng.gNoise.gain.value = 0;
    chain(eng.noise, eng.bp, eng.gNoise, simBus);
    // turbo (assobio) e MGU-K (zumbido elétrico)
    eng.turbo = ctx.createOscillator();
    eng.turbo.type = "sine";
    eng.gTurbo = ctx.createGain();
    eng.gTurbo.gain.value = 0;
    eng.turbo.connect(eng.gTurbo).connect(simBus);
    eng.mgu = ctx.createOscillator();
    eng.mgu.type = "triangle";
    eng.gMgu = ctx.createGain();
    eng.gMgu.gain.value = 0;
    eng.mgu.connect(eng.gMgu).connect(simBus);
    [eng.oscA, eng.oscB, eng.oscC, eng.lfo, eng.turbo, eng.mgu].forEach((o) =>
      o.start(),
    );
  }

  function buildAmbient() {
    // pneus: guincho
    tire.n1 = loopSrc(whiteBuf);
    tire.bp1 = ctx.createBiquadFilter();
    tire.bp1.type = "bandpass";
    tire.bp1.Q.value = 7;
    tire.bp2 = ctx.createBiquadFilter();
    tire.bp2.type = "bandpass";
    tire.bp2.Q.value = 5;
    tire.gain = ctx.createGain();
    tire.gain.gain.value = 0;
    tire.n1.connect(tire.bp1).connect(tire.gain);
    tire.n1.connect(tire.bp2).connect(tire.gain);
    tire.gain.connect(simBus);
    tire.lfo = ctx.createOscillator();
    tire.lfo.frequency.value = 9;
    tire.lfoG = ctx.createGain();
    tire.lfoG.gain.value = 140;
    tire.lfo.connect(tire.lfoG);
    tire.lfoG.connect(tire.bp1.frequency);
    tire.lfoG.connect(tire.bp2.frequency);
    tire.lfo.start();

    // grama / cascalho
    gravel.n = loopSrc(brownBuf);
    gravel.lp = ctx.createBiquadFilter();
    gravel.lp.type = "lowpass";
    gravel.lp.frequency.value = 700;
    gravel.n2 = loopSrc(whiteBuf);
    gravel.hp = ctx.createBiquadFilter();
    gravel.hp.type = "highpass";
    gravel.hp.frequency.value = 3000;
    gravel.g2 = ctx.createGain();
    gravel.g2.gain.value = 0.25;
    gravel.gain = ctx.createGain();
    gravel.gain.gain.value = 0;
    gravel.n.connect(gravel.lp).connect(gravel.gain);
    gravel.n2.connect(gravel.hp).connect(gravel.g2).connect(gravel.gain);
    gravel.gain.connect(simBus);
    gravel.lfo = ctx.createOscillator();
    gravel.lfo.frequency.value = 23;
    gravel.lfoG = ctx.createGain();
    gravel.lfoG.gain.value = 0.35;
    gravel.lfo.connect(gravel.lfoG).connect(gravel.gain.gain);
    gravel.lfo.start();

    // vento
    wind.n = loopSrc(whiteBuf);
    wind.bp = ctx.createBiquadFilter();
    wind.bp.type = "bandpass";
    wind.bp.Q.value = 0.6;
    wind.gain = ctx.createGain();
    wind.gain.gain.value = 0;
    wind.n.connect(wind.bp).connect(wind.gain).connect(simBus);
    wind.lo = loopSrc(brownBuf);
    wind.gLo = ctx.createGain();
    wind.gLo.gain.value = 0;
    wind.lo.connect(wind.gLo).connect(simBus);

    // chuva
    rainN.n = loopSrc(whiteBuf);
    rainN.hp = ctx.createBiquadFilter();
    rainN.hp.type = "highpass";
    rainN.hp.frequency.value = 3200;
    rainN.gain = ctx.createGain();
    rainN.gain.gain.value = 0;
    rainN.n.connect(rainN.hp).connect(rainN.gain).connect(simBus);
    send(rainN.gain, 0.5);

    // freios: chiado de disco
    brake.n = loopSrc(whiteBuf);
    brake.hp = ctx.createBiquadFilter();
    brake.hp.type = "bandpass";
    brake.hp.frequency.value = 4200;
    brake.hp.Q.value = 1.4;
    brake.gain = ctx.createGain();
    brake.gain.gain.value = 0;
    brake.n.connect(brake.hp).connect(brake.gain).connect(simBus);

    // torcida
    crowd.n = loopSrc(whiteBuf);
    crowd.bp = ctx.createBiquadFilter();
    crowd.bp.type = "bandpass";
    crowd.bp.frequency.value = 900;
    crowd.bp.Q.value = 0.5;
    crowd.gain = ctx.createGain();
    crowd.gain.gain.value = 0;
    crowd.lfo = ctx.createOscillator();
    crowd.lfo.frequency.value = 0.35;
    crowd.lfoG = ctx.createGain();
    crowd.lfoG.gain.value = 260;
    crowd.lfo.connect(crowd.lfoG).connect(crowd.bp.frequency);
    crowd.lfo.start();
    crowd.n.connect(crowd.bp).connect(crowd.gain).connect(simBus);
    send(crowd.gain, 0.6);
  }

  // voz de adversário: dois serrilhados + passa-baixa + panner 3D
  function buildOpponents() {
    opp = [];
    for (let i = 0; i < OPP_VOICES; i++) {
      const v = { id: null, rpm: 8000 };
      v.o1 = ctx.createOscillator();
      v.o1.setPeriodicWave(eng.waveA);
      v.o2 = ctx.createOscillator();
      v.o2.setPeriodicWave(eng.waveA);
      v.o3 = ctx.createOscillator();
      v.o3.setPeriodicWave(eng.waveB);
      v.gMix = ctx.createGain();
      v.gMix.gain.value = 0.4;
      v.lp = ctx.createBiquadFilter();
      v.lp.type = "lowpass";
      v.lp.frequency.value = 3000;
      v.lp.Q.value = 0.8;
      v.shape = ctx.createWaveShaper();
      v.shape.curve = shaperCurve(3);
      v.gain = ctx.createGain();
      v.gain.gain.value = 0;
      v.pan = ctx.createPanner();
      v.pan.panningModel = "equalpower";
      v.pan.distanceModel = "inverse";
      v.pan.refDistance = 7;
      v.pan.rolloffFactor = 1.35;
      v.pan.maxDistance = 400;
      v.o1.connect(v.gMix);
      v.o2.connect(v.gMix);
      v.o3.connect(v.gMix);
      chain(v.gMix, v.shape, v.lp, v.gain, v.pan);
      v.pan.connect(simBus);
      send(v.pan, 0.35);
      v.o1.start();
      v.o2.start();
      v.o3.start();
      opp.push(v);
    }
  }

  /* ---------- marchas e rotação ---------- */
  const GEAR_SPEEDS = [0, 19, 31.5, 44, 56, 67.5, 77.5, 86, 200];
  function gearOf(v) {
    for (let g = 0; g < 8; g++) if (v < GEAR_SPEEDS[g + 1]) return g;
    return 7;
  }
  function rpmOf(v, thr) {
    const g = gearOf(v);
    const lo = GEAR_SPEEDS[g],
      hi = GEAR_SPEEDS[g + 1];
    const frac = clamp((v - lo) / Math.max(1, hi - lo), 0, 1);
    let rpm = 5200 + frac * (13200 - 5200);
    if (g === 0) {
      // embreagem patinando na largada: acelerar sem sair do lugar sobe a rotação
      const slip = clamp(1 - v / 14, 0, 1);
      rpm = Math.max(rpm, 4200 + thr * slip * 6200);
    }
    return { rpm, frac, g };
  }

  /* ---------- atualização por quadro ---------- */
  function setPos(p, x, y, z) {
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else p.setPosition(x, y, z);
  }
  function update(dt, st) {
    if (!ctx || !started) return;
    if (st.paused) {
      setP(simBus.gain, 0, 0.05);
      return;
    }
    setP(simBus.gain, st.menu ? 0.12 : 1, 0.08); // no menu a música manda
    const v = st.speed,
      thr = st.throttle;
    const r = rpmOf(v, thr);
    const g = r.g,
      frac = r.frac;
    lastFrac = clamp((r.rpm - 4200) / (13200 - 4200), 0, 1);
    // troca de marcha: golpe de torque + queda momentânea de rotação
    if (g !== lastGear) {
      if (v > 3) {
        shiftDip = 1;
        const t = ctx.currentTime;
        if (g > lastGear) {
          // sobe: "tum" de corte de ignição
          toneHit(t, "sine", 120, 55, 0.22, 0.004, 0.09);
          noiseHit(t, whiteBuf, "bandpass", 1800, 2, 0.07, 0.002, 0.05);
        } else {
          // desce: pipoco do blip automático
          noiseHit(t, whiteBuf, "bandpass", rnd(300, 650), 1.5, 0.2, 0.004, 0.11);
          rpmS = Math.max(rpmS, r.rpm + 900);
        }
      }
      lastGear = g;
    }
    shiftDip = Math.max(0, shiftDip - dt * 7);
    // rotação suavizada: sobe rápido com o acelerador, cai mais devagar
    const target = r.rpm - shiftDip * 1300;
    const k = target > rpmS ? 16 : 9;
    rpmS += (target - rpmS) * Math.min(1, dt * k);
    const rpm = clamp(rpmS, 3600, 13800);
    const f = (rpm / 60) * 3;
    const t = ctx.currentTime;
    // vibrato leve do motor
    const wob = 1 + Math.sin(t * 17) * 0.0018;
    setP(eng.oscA.frequency, f * wob, 0.025);
    setP(eng.oscB.frequency, f * 1.006 + 0.8, 0.025);
    setP(eng.oscC.frequency, f * 0.5, 0.025);
    setP(eng.lfo.frequency, f * 0.5, 0.05);
    const rp = (rpm - 4200) / 9000;
    setP(eng.res1.frequency, 380 + rp * 900, 0.05);
    setP(eng.res2.frequency, 1300 + rp * 2600, 0.05);
    setP(eng.lp.frequency, 900 + rp * 3200 + thr * 2800, 0.05);
    const load = 0.28 + 0.72 * thr;
    const vol = (0.07 + load * 0.2) * (1 - shiftDip * 0.7) * (0.8 + rp * 0.35);
    setP(eng.gain.gain, vol, 0.035);
    setP(eng.gNoise.gain, 0.012 + thr * 0.05 * (0.4 + rp), 0.05);
    setP(eng.bp.frequency, 1500 + rp * 3500, 0.06);
    setP(eng.turbo.frequency, 2800 + rp * 5200 + thr * 600, 0.05);
    setP(eng.gTurbo.gain, thr * rp * 0.006 * (1 - st.wet * 0.4), 0.06);
    setP(eng.mgu.frequency, 900 + v * 26, 0.08);
    setP(eng.gMgu.gain, thr * clamp(v / 60, 0, 1) * 0.008, 0.08);

    // tirou o pé em alta rotação: sopro do turbo + estouros do escape
    if (prevThr > 0.6 && thr < 0.15 && rpm > 8500 && v > 25) {
      popLeft = 4 + Math.floor(Math.random() * 7);
      popT = 0;
      noiseHit(t, whiteBuf, "bandpass", 3200, 1.2, 0.045, 0.01, 0.35); // flutter do turbo
      toneHit(t, "sine", 6200, 2400, 0.008, 0.01, 0.4);
    }
    prevThr = thr;
    if (popLeft > 0) {
      popT -= dt;
      if (popT <= 0) {
        popT = rnd(0.03, 0.11);
        popLeft--;
        const pk = rnd(0.12, 0.3);
        noiseHit(t, whiteBuf, "bandpass", rnd(400, 1500), 1.3, pk, 0.002, rnd(0.025, 0.07));
        toneHit(t, "triangle", rnd(120, 190), 60, pk * 0.5, 0.002, 0.05);
      }
    }

    // pneus
    const slip = st.slip || 0;
    setP(tire.bp1.frequency, 1100 + Math.min(1, slip) * 1500 + v * 6, 0.05);
    setP(tire.bp2.frequency, 1700 + Math.min(1, slip) * 1900 + v * 8, 0.05);
    setP(
      tire.gain.gain,
      clamp((slip - 0.08) * 0.22, 0, 0.24) * (v > 4 ? 1 : 0) * (st.wet ? 0.7 : 1),
      0.05,
    );
    // grama/cascalho
    setP(gravel.gain.gain, st.offTrack ? clamp(v / 50, 0, 1) * 0.5 : 0, 0.08);
    setP(gravel.lp.frequency, 380 + v * 9, 0.08);
    // freios
    setP(brake.gain.gain, (st.brake || 0) * clamp((v - 8) / 60, 0, 1) * 0.045, 0.06);
    // vento (rajadas variam devagar)
    windBuffet += dt * (1.5 + v * 0.03);
    const buf = 0.82 + Math.sin(windBuffet) * 0.12 + Math.sin(windBuffet * 2.7) * 0.06;
    const vv = (v / 92) * (v / 92);
    setP(wind.bp.frequency, 350 + v * 22, 0.1);
    setP(wind.gain.gain, vv * 0.2 * buf, 0.1);
    setP(wind.gLo.gain, vv * 0.22 * buf, 0.1);
    // chuva: chiado contínuo + pingos no capacete
    const rain = st.rain || 0;
    setP(rainN.gain.gain, rain * 0.07 + rain * clamp(v / 90, 0, 1) * 0.04, 0.2);
    setP(rainN.hp.frequency, 2600 + v * 18, 0.2);
    if (rain > 0) {
      rainAcc += dt * rain * (35 + v * 0.8);
      while (rainAcc > 1) {
        rainAcc--;
        noiseHit(t + rnd(0, 0.03), whiteBuf, "bandpass", rnd(2500, 6500), 3, rnd(0.015, 0.05), 0.001, rnd(0.008, 0.02));
      }
    }
    // torcida perto da reta principal
    setP(crowd.gain.gain, (st.crowd || 0) * 0.05 * (1 - rain * 0.5), 0.4);

    updateOpponents(st, t);
  }

  function updateOpponents(st, t) {
    const list = st.others || [];
    // escolhe os mais próximos
    const near = list
      .filter((o) => Math.abs(o.ahead) < 260)
      .sort((a, b) => Math.abs(a.ahead) - Math.abs(b.ahead))
      .slice(0, OPP_VOICES);
    const used = new Set();
    // mantém a voz já ligada ao mesmo carro
    for (const o of near) {
      let voice = opp.find((x) => x.id === o.id);
      if (!voice) voice = opp.find((x) => x.id === null);
      if (!voice) continue;
      voice.id = o.id;
      used.add(voice);
      const r = rpmOf(o.v, o.thr);
      voice.rpm += (r.rpm - voice.rpm) * 0.2;
      const f = (voice.rpm / 60) * 3;
      // Doppler (exagerado para ser perceptível): aproximação = agudo
      const closing = Math.sign(o.ahead) * (st.speed - o.v);
      const dop = clamp(1 + (closing / 343) * 4, 0.82, 1.22);
      setP(voice.o1.frequency, f * dop, 0.05);
      setP(voice.o2.frequency, f * dop * 1.007 + 0.6, 0.05);
      setP(voice.o3.frequency, f * dop * 0.5, 0.05);
      const behind = o.ahead < 0;
      setP(voice.lp.frequency, behind ? 1500 : 3600, 0.15);
      setP(voice.gain.gain, 0.2 * (0.45 + 0.55 * o.thr), 0.08);
      setPos(voice.pan, o.lat, 0, -o.ahead);
      // passagem ao lado: "fiuuu"
      const cd = passCD.get(o.id) || 0;
      if (cd > 0) passCD.set(o.id, cd - 1);
      else if (Math.abs(o.ahead) < 7 && Math.abs(o.lat) < 6 && Math.abs(st.speed - o.v) > 6) {
        passCD.set(o.id, 120);
        const side = clamp(o.lat / 6, -1, 1);
        const sp = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (sp) {
          sp.pan.value = side;
          sp.connect(simBus);
        }
        const n = noiseHit(t, whiteBuf, "bandpass", 700, 1.2, 0.2, 0.05, 0.4, sp || simBus);
        n.f.frequency.setValueAtTime(1800, t);
        n.f.frequency.exponentialRampToValueAtTime(400, t + 0.45);
      }
    }
    for (const v of opp) {
      if (!used.has(v)) {
        v.id = null;
        setP(v.gain.gain, 0, 0.1);
      }
    }
  }

  /* ---------- eventos pontuais ---------- */
  // zebra: vibração grave curta
  function kerb() {
    if (!ctx) return;
    const t = ctx.currentTime;
    toneHit(t, "square", rnd(58, 78), 40, 0.1, 0.004, 0.09);
    noiseHit(t, brownBuf, "lowpass", 420, 0.8, 0.16, 0.004, 0.09);
  }
  function crash(intensity) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const it = clamp(intensity, 0.1, 1);
    toneHit(t, "sine", 150, 32, 0.6 * it, 0.003, 0.35); // baque
    const cr = noiseHit(t, whiteBuf, "lowpass", 3200, 0.8, 0.5 * it, 0.002, 0.3);
    cr.f.frequency.exponentialRampToValueAtTime(180, t + 0.3);
    // metal/carbono: ressonâncias estridentes
    for (let i = 0; i < 3; i++) {
      toneHit(
        t + i * 0.012,
        "triangle",
        rnd(900, 2600),
        rnd(500, 1400),
        0.09 * it,
        0.002,
        rnd(0.12, 0.35),
      );
    }
    // estilhaços caindo
    for (let i = 0; i < 6 + it * 8; i++) {
      noiseHit(
        t + 0.06 + Math.random() * 0.5,
        whiteBuf,
        "bandpass",
        rnd(2500, 7000),
        4,
        rnd(0.02, 0.07) * it,
        0.001,
        rnd(0.01, 0.03),
      );
    }
  }
  function thunder() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.3 + Math.random() * 1.6;
    // estalo inicial
    noiseHit(t, whiteBuf, "highpass", 1500, 0.7, 0.18, 0.003, 0.12, reverbSend);
    // rumor longo, com reverberação
    const n = noiseHit(t + 0.05, brownBuf, "lowpass", 380, 0.8, 0.45, 0.25, 2.6, reverbSend);
    n.f.frequency.exponentialRampToValueAtTime(60, t + 3);
    const d = noiseHit(t + 0.05, brownBuf, "lowpass", 380, 0.8, 0.3, 0.25, 2.6);
    d.f.frequency.exponentialRampToValueAtTime(60, t + 3);
  }
  function beep(freq, dur, vol, type) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type || "square";
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = freq * 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.setValueAtTime(vol, t + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, t + dur);
    chain(o, lp, g, simBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  // semáforo de largada: n = 1..5 luzes acesas
  function light(n) {
    if (!ctx) return;
    beep(740 + n * 40, 0.18, 0.2, "sine");
  }
  function go() {
    if (!ctx) return;
    beep(1480, 0.55, 0.26, "square");
    // a torcida acorda na largada
    const t = ctx.currentTime;
    noiseHit(t, whiteBuf, "bandpass", 1100, 0.6, 0.12, 0.3, 2.4);
  }
  function lap() {
    if (!ctx) return;
    const t = ctx.currentTime;
    toneHit(t, "sine", 988, 988, 0.12, 0.005, 0.18);
    toneHit(t + 0.11, "sine", 1319, 1319, 0.12, 0.005, 0.28);
  }
  function finish() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      toneHit(t + i * 0.13, "triangle", f, f, 0.15, 0.01, 0.5);
    });
    noiseHit(t, whiteBuf, "bandpass", 1200, 0.5, 0.2, 0.6, 3.5); // torcida vibrando
  }
  function setMuted(m) {
    muted = m;
    if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.05);
  }
  return {
    init,
    update,
    kerb,
    crash,
    beep,
    light,
    go,
    lap,
    finish,
    thunder,
    setMuted,
    music,
    isMuted: () => muted,
    ready: () => !!ctx,
    get gear() {
      return lastGear;
    },
    rpmFrac: () => lastFrac,
  };
})();

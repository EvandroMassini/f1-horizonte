"use strict";
/* =====================================================================
 1. CONFIGURAÇÃO — equipes, climas, pistas
 ===================================================================== */
const TEAMS = [
  {
    id: "rossa",
    name: "Scuderia Crimson",
    short: "RSC",
    pri: "#d40000",
    sec: "#ffffff",
    acc: "#ffd200",
  },
  {
    id: "silver",
    name: "Silver Storm",
    short: "SVS",
    pri: "#c8ccd2",
    sec: "#00d2be",
    acc: "#00d2be",
  },
  {
    id: "papaya",
    name: "Papaya Flash",
    short: "PPF",
    pri: "#ff8000",
    sec: "#151515",
    acc: "#00ffae",
  },
  {
    id: "emerald",
    name: "Emerald Arrow",
    short: "EMA",
    pri: "#007a5e",
    sec: "#ffffff",
    acc: "#00e08f",
  },
  {
    id: "azure",
    name: "Azure Racing",
    short: "AZR",
    pri: "#00a9e0",
    sec: "#ffcf00",
    acc: "#ff2ec4",
  },
  {
    id: "navy",
    name: "Navy Force",
    short: "NVF",
    pri: "#0b2064",
    sec: "#e60029",
    acc: "#ffcc00",
  },
  {
    id: "noir",
    name: "Noir Grand Prix",
    short: "NGP",
    pri: "#16181d",
    sec: "#d4af37",
    acc: "#d4af37",
  },
  {
    id: "rose",
    name: "Rosso Pink",
    short: "RSP",
    pri: "#f584ad",
    sec: "#111111",
    acc: "#ffffff",
  },
];

const WEATHERS = [
  {
    id: "sun",
    name: "Sol",
    icon: "☀️",
    mu: 1.0,
    fog: 0.0016,
    fogCol: [168, 196, 224],
    skyTop: [28, 86, 190],
    skyHor: [196, 222, 248],
    sun: 1,
    cloud: 0.12,
    cloudDark: 0,
    rain: 0,
    drops: 0,
    haze: 0.1,
    temp: "Quente",
  },
  {
    id: "cloud",
    name: "Nublado",
    icon: "☁️",
    mu: 0.97,
    fog: 0.003,
    fogCol: [150, 158, 168],
    skyTop: [92, 102, 116],
    skyHor: [178, 186, 196],
    sun: 0.25,
    cloud: 0.75,
    cloudDark: 0.35,
    rain: 0,
    drops: 0,
    haze: 0.22,
    temp: "Agradável",
  },
  {
    id: "rain",
    name: "Chuva",
    icon: "🌧️",
    mu: 0.64,
    fog: 0.0052,
    fogCol: [116, 126, 138],
    skyTop: [52, 58, 70],
    skyHor: [128, 136, 148],
    sun: 0,
    cloud: 0.95,
    cloudDark: 0.75,
    rain: 1,
    drops: 1,
    haze: 0.35,
    temp: "Frio",
  },
  {
    id: "fog",
    name: "Neblina",
    icon: "🌫️",
    mu: 0.88,
    fog: 0.019,
    fogCol: [188, 192, 196],
    skyTop: [158, 164, 172],
    skyHor: [206, 210, 214],
    sun: 0.1,
    cloud: 0.4,
    cloudDark: 0.1,
    rain: 0,
    drops: 0.15,
    haze: 0.8,
    temp: "Ameno",
  },
  {
    id: "heat",
    name: "Calor",
    icon: "🔥",
    mu: 0.96,
    fog: 0.0026,
    fogCol: [214, 196, 168],
    skyTop: [64, 110, 196],
    skyHor: [236, 214, 178],
    sun: 1,
    cloud: 0.06,
    cloudDark: 0,
    rain: 0,
    drops: 0,
    haze: 0.5,
    temp: "Extremo",
  },
  {
    id: "cold",
    name: "Frio",
    icon: "❄️",
    mu: 0.9,
    fog: 0.0042,
    fogCol: [176, 192, 206],
    skyTop: [70, 96, 140],
    skyHor: [198, 214, 228],
    sun: 0.5,
    cloud: 0.5,
    cloudDark: 0.2,
    rain: 0,
    drops: 0,
    haze: 0.18,
    temp: "Gelo",
  },
];

/* Definições de pistas: harmônicas radiais (k, amplitude, fase) + retores/canelecas.
 r(θ) = R0 * Π (1 + a·cos(kθ+φ))  → laço fechado suave e sem auto-interseção. */
const CIRCUIT_DEFS = [
  {
    id: "rosso",
    name: "Autódromo Rosso",
    place: "Itália · Velocidade",
    scenery: "forest",
    desc: "Retoles longas e curvas velozes — teste o DRS da alma.",
    R0: 620,
    harm: [
      [2, 0.16, 0.6],
      [3, 0.07, 2.1],
      [5, 0.045, 0.3],
    ],
    elev: [
      [1, 6, 0.4],
      [2, 3, 1.2],
    ],
    width: 15,
    straights: [
      [0.05, 0.3],
      [0.55, 0.62],
    ],
    chicanes: [[0.4, 0.5, 0.05, 2]],
    laps: 5,
  },
  {
    id: "serra",
    name: "Serra da Lua",
    place: "Serra · Altitude",
    scenery: "mountain",
    desc: "Subidas, descidas e curvas encadeadas para desafiar os pneus.",
    R0: 560,
    harm: [
      [2, 0.2, 1.1],
      [3, 0.1, 0.2],
      [4, 0.06, 2.6],
      [6, 0.03, 0.9],
    ],
    elev: [
      [1, 26, 0.3],
      [2, 14, 1.7],
      [3, 6, 0.2],
    ],
    width: 13,
    straights: [[0.2, 0.3]],
    chicanes: [
      [0.62, 0.72, 0.06, 2],
      [0.85, 0.93, 0.045, 2],
    ],
    laps: 5,
  },
  {
    id: "costa",
    name: "Circuito Costa Azul",
    place: "Litoral · Urbano",
    scenery: "coast",
    desc: "Muralhas a centímetros, rua e mar — precisão absoluta.",
    R0: 480,
    harm: [
      [2, 0.24, 0.2],
      [3, 0.12, 1.4],
      [5, 0.06, 0.7],
      [7, 0.03, 2.2],
    ],
    elev: [[1, 4, 1.0]],
    width: 12,
    straights: [[0.7, 0.85]],
    chicanes: [
      [0.1, 0.22, 0.07, 3],
      [0.4, 0.52, 0.06, 2],
      [0.9, 0.99, 0.05, 2],
    ],
    laps: 5,
  },
  {
    id: "olivar",
    name: "Parque do Olivar",
    place: "Campo · Floresta",
    scenery: "forest",
    desc: "Traçado sinuoso entre oliveiras — feito para quem curte ritmo.",
    R0: 540,
    harm: [
      [2, 0.1, 2.4],
      [3, 0.13, 0.8],
      [4, 0.08, 1.9],
      [5, 0.05, 0.4],
      [7, 0.025, 1.1],
    ],
    elev: [
      [2, 8, 0.6],
      [1, 4, 2.0],
    ],
    width: 13,
    straights: [[0.45, 0.55]],
    chicanes: [
      [0.05, 0.15, 0.05, 2],
      [0.3, 0.4, 0.055, 2],
      [0.62, 0.74, 0.05, 2],
      [0.85, 0.95, 0.04, 2],
    ],
    laps: 5,
  },
  {
    id: "dunas",
    name: "GP das Dunas",
    place: "Deserto · Calor",
    scenery: "desert",
    desc: "Retas de areia e curvas amplas sob sol a pino.",
    R0: 700,
    harm: [
      [2, 0.22, 1.9],
      [3, 0.05, 0.5],
      [4, 0.035, 2.8],
    ],
    elev: [
      [1, 8, 1.1],
      [2, 4, 0.4],
    ],
    width: 15,
    straights: [
      [0.02, 0.28],
      [0.52, 0.66],
    ],
    chicanes: [[0.38, 0.46, 0.04, 2]],
    laps: 5,
  },
];

const DIFFS = [
  {
    id: "easy",
    name: "Fácil",
    skill: 0.855,
    speed: 0.965,
    react: 0.42,
    noise: 0.55,
    band: 0.03,
  },
  {
    id: "normal",
    name: "Normal",
    skill: 0.935,
    speed: 1.0,
    react: 0.26,
    noise: 0.28,
    band: 0.015,
  },
  {
    id: "hard",
    name: "Difícil",
    skill: 0.992,
    speed: 1.03,
    react: 0.16,
    noise: 0.1,
    band: 0.005,
  },
];

/* Ajustes finos de física (alvo: ~330 km/h de ponta, voltas 1:20–2:10) */
const TUNE = {
  ds: 2.0, // resolução da central (m)
  drawDist: 380, // distância de desenho (m)
  eyeH: 0.62, // altura dos olhos (m)
  topSpeed: 92, // m/s (~331 km/h)
  tractionMu: 1.06, // multiplicador de tração em reta
  dragK: 620, // a_drag = v²/K
  brakeG: 1.55, // desaceleração de freio em g
  steerBase: 3.4, // taxa máxima de direção (rad/s) a v=0
  steerV0: 16, // decaimento de direção com velocidade
  alignK: 2.2, // auto-alinhamento do carro
  scrubK: 0.055, // perda de velocidade por subesterço
  downforce: 0.000075, // grip extra: *(1 + downforce*v²)
  grassMu: 0.52,
  grassDrag: 0.9,
  kerbW: 1.15,
  pitLimit: 22.2, // limitador nos boxes: 80 km/h
  carLen: 5.2,
  carHalfW: 1.15, // meia largura + folga até o muro
  carW: 1.9,
};


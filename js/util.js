"use strict";
/* =====================================================================
 0. UTILITIES
 ===================================================================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrapAngle = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return "--:--.---";
  const m = Math.floor(ms / 60000),
    s = Math.floor((ms % 60000) / 1000),
    f = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, "0")}.${String(f).padStart(3, "0")}`;
}
function fmtGap(ms) {
  if (ms == null || !isFinite(ms)) return "--";
  const s = ms / 1000;
  return (s >= 0 ? "+" : "") + s.toFixed(3);
}
const $ = (id) => document.getElementById(id);


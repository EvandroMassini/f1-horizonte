"use strict";
/* =====================================================================
 4. ENTRADA — teclado + gamepad
 ===================================================================== */
const INPUT = {
  keys: {},
  steerTarget: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  gpIndex: -1,
  gpSteer: 0,
  gpThr: 0,
  gpBrk: 0,
  init() {
    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      INPUT.keys[k] = true;
      if (
        [
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          " ",
        ].includes(k)
      )
        e.preventDefault();
      if (k === "escape" || k === "p") GAME.togglePause();
      if (k === "m") {
        AUDIO.setMuted(!AUDIO.isMuted());
        toast(AUDIO.isMuted() ? "SOM MUDO" : "SOM LIGADO");
      }
      if (k === "r" && GAME.state === "paused") {
        GAME.hidePause();
        GAME.startRace(GAME.cfg);
      }
      if (k === "enter" && GAME.state === "menu") GAME.startFromMenu();
    });
    addEventListener("keyup", (e) => {
      INPUT.keys[e.key.toLowerCase()] = false;
    });
    addEventListener("blur", () => {
      INPUT.keys = {};
    });
    addEventListener("gamepadconnected", (e) => {
      INPUT.gpIndex = e.gamepad.index;
      toast("CONTROLE CONECTADO");
    });
    addEventListener("gamepaddisconnected", () => {
      INPUT.gpIndex = -1;
    });
  },
  poll() {
    const K = INPUT.keys;
    let thr = K["w"] || K["arrowup"] ? 1 : 0;
    let brk = K["s"] || K["arrowdown"] ? 1 : 0;
    let steer =
      (K["a"] || K["arrowleft"] ? -1 : 0) +
      (K["d"] || K["arrowright"] ? 1 : 0);
    INPUT.handbrake = !!K[" "];
    const gp =
      INPUT.gpIndex >= 0 && navigator.getGamepads
        ? navigator.getGamepads()[INPUT.gpIndex]
        : null;
    if (gp) {
      const ax = gp.axes[0] || 0;
      if (Math.abs(ax) > 0.12) steer = ax;
      const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
      const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
      if (rt > 0.05) thr = Math.max(thr, rt);
      if (lt > 0.05) brk = Math.max(brk, lt);
      if (gp.buttons[0] && gp.buttons[0].pressed)
        INPUT.handbrake = true;
    }
    INPUT.throttle = thr;
    INPUT.brake = brk;
    INPUT.steerTarget = clamp(steer, -1, 1);
  },
};


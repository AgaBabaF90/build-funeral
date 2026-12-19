"use strict";
(() => {
  // src/core/scene.ts
  var STAGE_W = 64;
  var STAGE_H = 36;
  var GROUND = 27;
  var HOLE_X0 = 24;
  var HOLE_X1 = 41;
  var COFFIN_X = 25;
  var COFFIN_TOP_UP = 20;
  var COFFIN_TOP_DOWN = 28;
  var OFFICIANT_X = 9;
  var TOMB_X = 45;
  function timeline(kind, theme) {
    if (kind === "funeral") {
      return {
        durationMs: 4200,
        cardAt: 3e3,
        sounds: [{ at: 1400, sound: "bell" }],
        captions: [{ from: 1400, to: 2700, text: theme.captions.bellCaption }]
      };
    }
    return {
      durationMs: 2200,
      cardAt: 900,
      sounds: [
        { at: 700, sound: "pop" },
        { at: 950, sound: "voice" }
      ],
      captions: [{ from: 700, to: 1400, text: theme.captions.popCaption }]
    };
  }
  var STARS = [
    [14, 2],
    [21, 6],
    [30, 3],
    [38, 8],
    [44, 2],
    [49, 11],
    [3, 12],
    [26, 12],
    [35, 15],
    [61, 7],
    [17, 17],
    [8, 20]
  ];
  var lerp = (a, b, p) => a + (b - a) * p;
  var progress = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  var ease = (p) => p * p * (3 - 2 * p);
  function composeFrame(theme, kind, tMs) {
    const px = new Array(STAGE_W * STAGE_H);
    const set = (x, y, k) => {
      if (x >= 0 && y >= 0 && x < STAGE_W && y < STAGE_H && k !== ".") px[y * STAGE_W + x] = k;
    };
    const blit = (s, x0, y0, maxY = STAGE_H) => {
      for (let y = 0; y < s.length; y++) {
        if (y0 + y >= maxY) break;
        const row = s[y];
        for (let x = 0; x < row.length; x++) set(Math.round(x0) + x, Math.round(y0) + y, row[x]);
      }
    };
    const sp = theme.sprites;
    const t = Math.max(0, tMs);
    const flash = kind === "resurrection" && t >= 700 && t < 820;
    const dawn = kind === "resurrection" && t >= 820;
    const bands = dawn ? theme.skyDawn : theme.skyNight;
    for (let y = 0; y < GROUND; y++) {
      const band = bands[Math.min(bands.length - 1, Math.floor(y / GROUND * bands.length))];
      for (let x = 0; x < STAGE_W; x++) px[y * STAGE_W + x] = flash ? "L" : band;
    }
    if (!dawn && !flash) {
      for (const [x, y] of STARS) {
        const twinkle = Math.floor(t / 400 + x) % 5 !== 0;
        if (twinkle) set(x, y, "*");
      }
      blit(sp.moon, 4, 3);
    }
    for (let y = GROUND; y < STAGE_H; y++) {
      for (let x = 0; x < STAGE_W; x++) {
        let k = y === GROUND ? "g" : y === GROUND + 1 ? "G" : (x * 7 + y * 3) % 5 === 0 ? "D" : "d";
        if (x >= HOLE_X0 && x <= HOLE_X1 && y < STAGE_H - 1) k = x === HOLE_X0 || x === HOLE_X1 ? "D" : "h";
        px[y * STAGE_W + x] = k;
      }
    }
    for (let i = 0; i < 6; i++) {
      for (let y = GROUND - Math.min(i, 5 - i) - 1; y < GROUND; y++) set(17 + i, y, i % 2 ? "d" : "D");
    }
    for (let y = 2; y < GROUND; y++) set(60, y, "W");
    for (let x = 51; x <= 60; x++) set(x, 2, "W");
    const tolling = kind === "funeral" && t >= 1400 && t < 2300 && Math.floor((t - 1400) / 130) % 2 === 0;
    blit(tolling ? sp.bellSwing : sp.bell, 52, 3);
    if (kind === "funeral") {
      const p = ease(progress(t, 2700, 3300));
      if (p > 0) blit(sp.tombstone, TOMB_X, lerp(GROUND, GROUND - sp.tombstone.length, p), GROUND);
    } else {
      blit(sp.tombstone, TOMB_X, GROUND - sp.tombstone.length);
    }
    const lidH = sp.coffinLid.length;
    if (kind === "funeral") {
      const top = lerp(COFFIN_TOP_UP, COFFIN_TOP_DOWN, ease(progress(t, 1700, 2900)));
      blit(sp.coffinLid, COFFIN_X, top);
      blit(sp.coffinBody, COFFIN_X, top + lidH);
    } else {
      const shaking = t < 700;
      const dx = shaking ? (Math.floor(t / 50) % 2 ? 1 : -1) * (t > 150 ? 1 : 0) : 0;
      const dy = shaking && t > 400 ? -(Math.floor(t / 70) % 2) : 0;
      if (t >= 700 && t < 1300) {
        const len = Math.round(lerp(2, 9, progress(t, 700, 1e3)));
        const cx = COFFIN_X + 8;
        const cy = COFFIN_TOP_DOWN + lidH;
        for (let i = 1; i <= len; i++) {
          set(cx, cy - i, "L");
          set(cx - i, cy - i, "L");
          set(cx + i, cy - i, "L");
          set(cx - i * 2, cy - i, "L");
          set(cx + i * 2, cy - i, "L");
        }
      }
      if (t >= 750) {
        const ry = lerp(COFFIN_TOP_DOWN + lidH, COFFIN_TOP_DOWN - 3, ease(progress(t, 750, 1e3)));
        const wave = t > 1e3 && Math.floor(t / 180) % 2 === 0 ? 1 : 0;
        blit(sp.riser, COFFIN_X + 6 + wave, ry);
      }
      blit(sp.coffinBody, COFFIN_X + dx, COFFIN_TOP_DOWN + lidH + dy);
      if (t < 700) {
        blit(sp.coffinLid, COFFIN_X + dx, COFFIN_TOP_DOWN + dy * 2);
      } else {
        const p = progress(t, 700, 1250);
        const arc = Math.sin(p * Math.PI) * 6;
        blit(sp.coffinLid, COFFIN_X + p * 46, COFFIN_TOP_DOWN - p * 40 - arc);
      }
    }
    const feetTop = GROUND - sp.officiantStand.length;
    if (kind === "funeral") {
      const walking = t < 1300;
      const x = walking ? lerp(-11, OFFICIANT_X, progress(t, 0, 1300)) : OFFICIANT_X;
      const bob = walking && Math.floor(t / 160) % 2 === 0;
      const s = walking ? bob ? sp.officiantWalkA : sp.officiantWalkB : sp.officiantStand;
      blit(s, x, feetTop + (walking && bob ? -1 : 0));
    } else {
      const startled = t >= 700 && t < 950;
      const talking = t >= 950;
      blit(talking ? sp.officiantTalk : sp.officiantStand, OFFICIANT_X + (startled ? -2 : 0), feetTop - (startled ? 2 : 0));
    }
    return { width: STAGE_W, height: STAGE_H, pixels: px };
  }
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }

  // src/core/controller.ts
  function failureLine(failures) {
    return `${failures} consecutive failure${failures === 1 ? "" : "s"}`;
  }

  // src/core/sound.ts
  var BELL = {
    base: 196,
    // G3
    seconds: 3.2,
    partials: [
      { ratio: 0.5, gain: 0.35, decay: 2.8 },
      // hum
      { ratio: 1, gain: 0.6, decay: 2.2 },
      // prime
      { ratio: 1.19, gain: 0.35, decay: 1.6 },
      // minor third: the "sad" one
      { ratio: 1.5, gain: 0.25, decay: 1.3 },
      { ratio: 2, gain: 0.3, decay: 1 },
      { ratio: 2.74, gain: 0.15, decay: 0.6 },
      { ratio: 3.76, gain: 0.08, decay: 0.35 }
    ]
  };
  var POP = { seconds: 0.5, from: 220, to: 880 };

  // src/core/themes/priest.ts
  var priestTheme = {
    id: "priest",
    name: "The Priest",
    free: true,
    palette: {
      // sky
      "1": "#07060f",
      "2": "#0d0b1d",
      "3": "#15122c",
      "4": "#1d1a3d",
      "5": "#2b4d8f",
      "6": "#4f78b8",
      "7": "#e98a5d",
      "8": "#f6c177",
      "*": "#cfd3ff",
      // star
      m: "#f3efd2",
      // moon
      n: "#c9c3a0",
      // moon shade
      // ground
      g: "#2f6b3a",
      G: "#1f4a28",
      d: "#5a3a22",
      D: "#3b2414",
      h: "#0a0604",
      // coffin
      w: "#9a6331",
      W: "#5e3a1a",
      c: "#e8c547",
      // officiant
      b: "#1b1b26",
      B: "#3a3a55",
      s: "#f1c27d",
      S: "#c98f55",
      e: "#111111",
      C: "#f5f5f5",
      p: "#a8323a",
      y: "#e8c547",
      Y: "#a88a22",
      // stone
      r: "#8a8f99",
      R: "#5c616b",
      // risen
      z: "#9bd37a",
      Z: "#5f9a48",
      L: "#fff6c2"
    },
    skyNight: ["1", "1", "2", "2", "3", "3", "4"],
    skyDawn: ["5", "5", "6", "6", "7", "8", "8"],
    sprites: {
      officiantWalkA: [
        "...bbbb...",
        "..bbbbbb..",
        "..ssssss..",
        "..sesses..",
        "..ssssss..",
        "...SssS...",
        "..bbCCbb..",
        ".bbbbbbbb.",
        ".bBbbbbbb.",
        ".bBbbbbppy",
        ".sBbbbbpps",
        "..Bbbbbb..",
        "..Bbbbbb..",
        "..bbbbbb..",
        "..bb..bb..",
        ".bb....bb."
      ],
      officiantWalkB: [
        "...bbbb...",
        "..bbbbbb..",
        "..ssssss..",
        "..sesses..",
        "..ssssss..",
        "...SssS...",
        "..bbCCbb..",
        ".bbbbbbbb.",
        ".bBbbbbbb.",
        ".bBbbbbppy",
        ".sBbbbbpps",
        "..Bbbbbb..",
        "..Bbbbbb..",
        "..bbbbbb..",
        "...bbbb...",
        "...bbbb..."
      ],
      officiantStand: [
        "...bbbb...",
        "..bbbbbb..",
        "..ssssss..",
        "..sSssSs..",
        "..ssssss..",
        "...SssS...",
        "..bbCCbb..",
        ".bbbbbbbb.",
        ".bBbbbbbb.",
        ".bBbbppyb.",
        ".sBbbppss.",
        "..Bbbbbb..",
        "..Bbbbbb..",
        "..bbbbbb..",
        "..bbbbbb..",
        "..bb..bb.."
      ],
      officiantTalk: [
        "...bbbb...",
        "..bbbbbb..",
        "..ssssss..",
        "..eseese..",
        "..ssssss..",
        "...seeS...",
        "..bbCCbb..",
        "s.bbbbbb.s",
        "sbbbbbbbbs",
        ".bBbbbbbb.",
        "..Bbbbbb..",
        "..Bbbbbb..",
        "..Bbbbbb..",
        "..bbbbbb..",
        "..bbbbbb..",
        "..bb..bb.."
      ],
      coffinBody: [
        "WwwwwwwwwwwwwwwW",
        "WwwwwwwcwwwwwwwW",
        "WwwwwwcccwwwwwwW",
        "WwwwwwwcwwwwwwwW",
        ".WWWWWWWWWWWWWW."
      ],
      coffinLid: [".WWWWWWWWWWWWWW.", "WwwwwwwwwwwwwwwW"],
      riser: ["z.z.z", "zzzzz", ".zzz.", ".zZz.", ".zZz."],
      bell: ["...Y...", "..yyy..", ".yyyyy.", ".yyyyy.", ".yyyyy.", "yyyyyyy", "...D..."],
      bellSwing: ["....Y..", "...yyy.", "..yyyyy", "..yyyyy", ".yyyyy.", "yyyyyy.", "..D...."],
      tombstone: [
        "..rrrr..",
        ".rrrrrr.",
        "rrrRRrrR",
        "rrRRRRrR",
        "rrrRRrrR",
        "rrrRRrrR",
        "rrrrrrrR",
        "rrrrrrrR",
        "RRRRRRRR"
      ],
      moon: [".mmm.", "mmmmn", "mmmnn", "mmmmn", ".mmm."]
    },
    captions: {
      funeralTitle: "RIP",
      resurrectionLine: "Oh shit, it\u2019s alive.",
      bellCaption: "[ bell tolls ]",
      popCaption: "[ coffin lid pops ]",
      fictionalLastWords: [
        "works on my machine",
        "it was just a semicolon",
        "tell CI I loved it",
        "just one more dependency",
        "I was this close to green"
      ]
    }
  };
  var registry = /* @__PURE__ */ new Map([[priestTheme.id, priestTheme]]);
  function getTheme(id) {
    return id && registry.get(id) || priestTheme;
  }

  // src/core/themes/validate.ts
  var SPRITES = [
    "officiantWalkA",
    "officiantWalkB",
    "officiantStand",
    "officiantTalk",
    "coffinBody",
    "coffinLid",
    "riser",
    "bell",
    "bellSwing",
    "tombstone",
    "moon"
  ];
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
  function fail(msg) {
    throw new Error(`invalid theme: ${msg}`);
  }
  var shortText = (v, what, max = 80) => typeof v === "string" && v.length > 0 && v.length <= max && !/[\u0000-\u001f]/.test(v) ? v : fail(what);
  function validateTheme(raw) {
    const t = raw;
    if (!t || typeof t !== "object") fail("not an object");
    const id = typeof t.id === "string" && ID.test(t.id) ? t.id : fail("id");
    const palette = t.palette && typeof t.palette === "object" ? t.palette : fail("palette");
    const keys = Object.keys(palette);
    if (keys.length === 0 || keys.length > 64) fail("palette size");
    for (const k of keys) if (k.length !== 1 || k === "." || !HEX.test(palette[k])) fail(`palette entry ${k}`);
    const sky = (v, what) => {
      if (!Array.isArray(v) || v.length < 1 || v.length > 27 || v.some((k) => !keys.includes(k))) fail(what);
      return v;
    };
    const spritesIn = t.sprites ?? fail("sprites");
    const sprites = {};
    for (const name of SPRITES) {
      const s = spritesIn[name];
      if (!Array.isArray(s) || s.length < 1 || s.length > 24) fail(`sprite ${name}`);
      for (const row of s) {
        if (typeof row !== "string" || row.length < 1 || row.length > 24) fail(`sprite ${name} row`);
        for (const ch of row) if (ch !== "." && !keys.includes(ch)) fail(`sprite ${name} uses unknown color ${ch}`);
      }
      sprites[name] = [...s];
    }
    const c = t.captions ?? fail("captions");
    const fictional = Array.isArray(c.fictionalLastWords) && c.fictionalLastWords.length <= 50 ? c.fictionalLastWords.map((w) => shortText(w, "fictional last words")) : fail("fictionalLastWords");
    return {
      id,
      name: shortText(t.name, "name", 60),
      free: t.free === true,
      palette: { ...palette },
      skyNight: sky(t.skyNight, "skyNight"),
      skyDawn: sky(t.skyDawn, "skyDawn"),
      sprites,
      captions: {
        funeralTitle: shortText(c.funeralTitle, "funeralTitle", 12),
        resurrectionLine: shortText(c.resurrectionLine, "resurrectionLine", 40),
        bellCaption: shortText(c.bellCaption, "bellCaption", 40),
        popCaption: shortText(c.popCaption, "popCaption", 40),
        fictionalLastWords: fictional
      }
    };
  }

  // src/webview/main.ts
  var host = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : void 0;
  var $ = (id) => document.getElementById(id);
  var canvas = $("stage");
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  var ctx = canvas.getContext("2d");
  var image = ctx.createImageData(STAGE_W, STAGE_H);
  var card = $("card");
  var caption = $("caption");
  var runId = 0;
  var audio;
  function draw(theme, kind, t, rgb) {
    const frame = composeFrame(theme, kind, t);
    for (let i = 0; i < frame.pixels.length; i++) {
      const c = rgb.get(frame.pixels[i]) ?? [255, 0, 255];
      image.data[i * 4] = c[0];
      image.data[i * 4 + 1] = c[1];
      image.data[i * 4 + 2] = c[2];
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }
  function fillCard(scene, theme) {
    const funeral = scene.kind === "funeral";
    card.className = `card ${scene.kind}`;
    $("title").textContent = funeral ? theme.captions.funeralTitle : "";
    $("name").textContent = funeral ? scene.taskName : theme.captions.resurrectionLine;
    $("line1").textContent = funeral ? failureLine(scene.failures) : `${scene.taskName} passed`;
    $("line2").textContent = funeral ? scene.lastWords : "";
    $("preview").hidden = !scene.preview;
  }
  function ensureAudio() {
    try {
      audio ?? (audio = new AudioContext());
      if (audio.state === "suspended") void audio.resume();
      return audio;
    } catch {
      return void 0;
    }
  }
  function bell(ac) {
    const now = ac.currentTime;
    const master = ac.createGain();
    master.gain.value = 0.18;
    master.connect(ac.destination);
    for (const p of BELL.partials) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.frequency.value = BELL.base * p.ratio;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 4e-3);
      g.gain.setTargetAtTime(0, now + 4e-3, p.decay / 3);
      osc.connect(g).connect(master);
      osc.start(now);
      osc.stop(now + BELL.seconds);
    }
  }
  function pop(ac) {
    const now = ac.currentTime;
    const len = Math.floor(ac.sampleRate * 0.08);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 5));
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const ng = ac.createGain();
    ng.gain.value = 0.5;
    noise.connect(ng).connect(ac.destination);
    noise.start(now);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.frequency.setValueAtTime(POP.from, now);
    osc.frequency.exponentialRampToValueAtTime(POP.to, now + 0.35);
    g.gain.setValueAtTime(0.25, now);
    g.gain.setTargetAtTime(0, now, 0.18 / 3);
    osc.connect(g).connect(ac.destination);
    osc.start(now);
    osc.stop(now + POP.seconds);
  }
  function speak(text) {
    try {
      if (!("speechSynthesis" in window)) return;
      const u = new SpeechSynthesisUtterance(text.replace(/[’‘]/g, "'"));
      u.rate = 1.05;
      speechSynthesis.speak(u);
    } catch {
    }
  }
  function play(msg) {
    const id = ++runId;
    let theme = getTheme(msg.theme);
    if (msg.themeData) {
      try {
        theme = validateTheme(msg.themeData);
      } catch {
      }
    }
    const rgb = new Map(Object.entries(theme.palette).map(([k, hex]) => [k, hexToRgb(hex)]));
    const tl = timeline(msg.scene.kind, theme);
    const reduced = msg.reducedMotion === "on" || msg.reducedMotion === "auto" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.body.classList.toggle("reduced", reduced);
    card.classList.remove("shown");
    caption.textContent = "";
    fillCard(msg.scene, theme);
    const ac = msg.mute ? void 0 : ensureAudio();
    const fire = (sound) => {
      if (sound === "voice") {
        if (msg.voice && !msg.mute) speak(theme.captions.resurrectionLine);
      } else if (ac) {
        if (sound === "bell") bell(ac);
        else pop(ac);
      }
    };
    host?.postMessage({ type: "played", kind: msg.scene.kind, audio: msg.mute ? "muted" : ac ? ac.state : "unavailable", reduced });
    if (reduced) {
      draw(theme, msg.scene.kind, tl.durationMs, rgb);
      caption.textContent = tl.captions.map((c) => c.text).join("  ");
      card.classList.add("shown");
      tl.sounds.forEach((s) => fire(s.sound));
      return;
    }
    const start = performance.now();
    const pending = [...tl.sounds];
    const tick = () => {
      if (id !== runId) return;
      const t = Math.min(performance.now() - start, tl.durationMs);
      draw(theme, msg.scene.kind, t, rgb);
      caption.textContent = tl.captions.find((c) => t >= c.from && t < c.to)?.text ?? "";
      if (t >= tl.cardAt) card.classList.add("shown");
      while (pending.length && pending[0].at <= t) fire(pending.shift().sound);
      if (t < tl.durationMs) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.addEventListener("message", (e) => {
    if (e.data?.type === "play") play(e.data);
  });
  $("dismiss").addEventListener("click", () => host ? host.postMessage({ type: "dismiss" }) : window.close());
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") host ? host.postMessage({ type: "dismiss" }) : window.close();
  });
  var embedded = document.getElementById("scene-data");
  if (embedded?.textContent) {
    play(JSON.parse(embedded.textContent));
  } else {
    host?.postMessage({ type: "ready" });
  }
})();

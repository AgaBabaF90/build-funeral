#!/usr/bin/env node
"use strict";

// src/cli/app.ts
var import_node_child_process3 = require("node:child_process");
var import_node_path6 = require("node:path");

// src/core/controller.ts
var FuneralController = class {
  tracker;
  presenter;
  isWatched;
  options;
  constructor(tracker, presenter, isWatched, options) {
    this.tracker = tracker;
    this.presenter = presenter;
    this.isWatched = isWatched;
    this.options = options;
  }
  /** Feed a real finished task. Returns the scene that was shown, if any. */
  onTaskEnded(task, exitCode) {
    if (!this.isWatched(task.key)) return void 0;
    const result = this.tracker.record(task.key, exitCode);
    if (result.outcome === "none") return void 0;
    const scene = {
      kind: result.outcome,
      taskName: task.name,
      failures: result.failures,
      exitCode: exitCode ?? void 0,
      lastWords: this.lastWordsFor(exitCode ?? void 0),
      preview: false
    };
    this.presenter.show(scene);
    return scene;
  }
  /** Demo scenes. Never touch the tracker. */
  preview(kind) {
    const scene = {
      kind,
      taskName: "npm run build",
      failures: kind === "funeral" ? this.tracker.threshold : 0,
      exitCode: kind === "funeral" ? 1 : 0,
      lastWords: this.lastWordsFor(1),
      preview: true
    };
    this.presenter.show(scene);
    return scene;
  }
  lastWordsFor(exitCode) {
    const mode = this.options.lastWords?.() ?? "exitCode";
    const captions = this.options.theme.captions.fictionalLastWords;
    if (mode === "fictional" && captions.length > 0) {
      const r = this.options.random?.() ?? Math.random();
      return `Last words \u2014 \u201C${captions[Math.floor(r * captions.length) % captions.length]}\u201D`;
    }
    return exitCode === void 0 ? "Last words \u2014 none recorded" : `Last words \u2014 exit code ${exitCode}`;
  }
};
function failureLine(failures) {
  return `${failures} consecutive failure${failures === 1 ? "" : "s"}`;
}

// src/core/streaks.ts
var StreakTracker = class {
  streaks = /* @__PURE__ */ new Map();
  thresholdValue;
  constructor(threshold = 3, initial) {
    this.thresholdValue = clampThreshold(threshold);
    if (initial) {
      for (const [key, s] of Object.entries(initial)) {
        if (s && Number.isFinite(s.failures) && s.failures > 0) {
          this.streaks.set(key, { failures: Math.floor(s.failures), buried: !!s.buried });
        }
      }
    }
  }
  get threshold() {
    return this.thresholdValue;
  }
  set threshold(value) {
    this.thresholdValue = clampThreshold(value);
  }
  /**
   * Record one finished run.
   * - exit code 0 clears the streak; resurrection only if it had a funeral.
   * - nonzero adds a failure; funeral exactly once when the threshold is reached.
   * - undefined/null (killed, unknown) leaves the streak untouched.
   */
  record(key, exitCode) {
    const current = this.streaks.get(key) ?? { failures: 0, buried: false };
    if (exitCode === void 0 || exitCode === null || !Number.isFinite(exitCode)) {
      return { outcome: "none", failures: current.failures };
    }
    if (exitCode === 0) {
      this.streaks.delete(key);
      return { outcome: current.buried ? "resurrection" : "none", failures: 0 };
    }
    const next = { failures: current.failures + 1, buried: current.buried };
    let outcome = "none";
    if (!next.buried && next.failures >= this.thresholdValue) {
      next.buried = true;
      outcome = "funeral";
    }
    this.streaks.set(key, next);
    return { outcome, failures: next.failures };
  }
  get(key) {
    const s = this.streaks.get(key);
    return s ? { ...s } : { failures: 0, buried: false };
  }
  /** Clear all streaks, or only those whose key passes the filter. */
  reset(filter) {
    if (!filter) {
      this.streaks.clear();
      return;
    }
    for (const key of [...this.streaks.keys()]) {
      if (filter(key)) this.streaks.delete(key);
    }
  }
  hasActiveStreaks() {
    return this.streaks.size > 0;
  }
  toJSON() {
    return Object.fromEntries([...this.streaks].map(([k, v]) => [k, { ...v }]));
  }
};
function clampThreshold(value) {
  if (!Number.isFinite(value)) return 3;
  return Math.max(1, Math.floor(value));
}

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
function registerTheme(theme) {
  registry.set(theme.id, theme);
}
function listThemes() {
  return [...registry.values()];
}
function getTheme(id) {
  return id && registry.get(id) || priestTheme;
}

// src/cli/hooks.ts
var sq = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
function hookScript(shell, invoke, marker) {
  const run = invoke.map(sq).join(" ");
  const m = sq(marker);
  switch (shell) {
    case "zsh":
      return `# Build Funeral shell hook (zsh)
__bf_preexec() { __bf_cmd="$1"; }
__bf_precmd() {
  local __bf_code=$?
  if [[ -n "$__bf_cmd" ]]; then
    local __bf_c="$__bf_cmd"; __bf_cmd=""
    if (( __bf_code != 0 )) || [[ -e ${m} ]]; then
      ${run} hook "$__bf_code" "$__bf_c"
    fi
  fi
  return $__bf_code
}
autoload -Uz add-zsh-hook
add-zsh-hook preexec __bf_preexec
add-zsh-hook precmd __bf_precmd
`;
    case "bash":
      return `# Build Funeral shell hook (bash)
__bf_armed=1
__bf_preexec() {
  [[ -n "$COMP_LINE" || -z "$__bf_armed" ]] && return
  [[ "$BASH_COMMAND" == __bf_* ]] && return
  __bf_armed=""
  __bf_cmd=$(HISTTIMEFORMAT= builtin history 1 | sed 's/^ *[0-9]* *//')
}
__bf_precmd() {
  local __bf_code=$?
  if [[ -n "$__bf_cmd" ]]; then
    local __bf_c="$__bf_cmd"; __bf_cmd=""
    if (( __bf_code != 0 )) || [[ -e ${m} ]]; then
      ${run} hook "$__bf_code" "$__bf_c"
    fi
  fi
  __bf_armed=1
  return $__bf_code
}
if declare -p preexec_functions >/dev/null 2>&1; then
  preexec_functions+=(__bf_preexec_bp); __bf_preexec_bp() { __bf_cmd="$1"; __bf_armed=""; }
  precmd_functions+=(__bf_precmd)
else
  trap '__bf_preexec' DEBUG
  PROMPT_COMMAND="__bf_precmd\${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
fi
`;
    case "fish":
      return `# Build Funeral shell hook (fish)
function __bf_postexec --on-event fish_postexec
  set -l __bf_code $status
  if test $__bf_code -ne 0; or test -e ${m}
    ${run} hook $__bf_code "$argv[1]"
  end
end
`;
    default:
      throw new Error(`Unsupported shell "${shell}". Use zsh, bash or fish, or wrap commands: funeral -- <cmd>`);
  }
}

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

// src/cli/audio.ts
var import_node_child_process = require("node:child_process");
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");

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
function synthBell(sampleRate = 22050) {
  const n = Math.floor(BELL.seconds * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 4e-3);
    let v = 0;
    for (const p of BELL.partials) v += p.gain * Math.exp(-t / (p.decay / 3)) * Math.sin(2 * Math.PI * BELL.base * p.ratio * t);
    out[i] = v * attack * 0.6;
  }
  return out;
}
function synthPop(sampleRate = 22050) {
  const n = Math.floor(POP.seconds * sampleRate);
  const out = new Float32Array(n);
  let seed = 7;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    seed = seed * 1103515245 + 12345 & 2147483647;
    const noise = seed / 2147483647 * 2 - 1;
    const f = POP.from * Math.pow(POP.to / POP.from, Math.min(1, t / 0.35));
    phase += 2 * Math.PI * f / sampleRate;
    out[i] = noise * Math.exp(-t / 0.02) * 0.7 + Math.sin(phase) * Math.exp(-t / 0.18) * 0.35;
  }
  return out;
}
function toWav(samples, sampleRate = 22050) {
  const data = samples.length * 2;
  const buf = new ArrayBuffer(44 + data);
  const v = new DataView(buf);
  const str2 = (o, s) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str2(0, "RIFF");
  v.setUint32(4, 36 + data, true);
  str2(8, "WAVE");
  str2(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str2(36, "data");
  v.setUint32(40, data, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(buf);
}

// src/cli/store.ts
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var import_node_path = require("node:path");
var DEFAULT_WATCH = [
  "npm run build",
  "npm test",
  "npm run test",
  "pnpm build",
  "pnpm test",
  "yarn build",
  "yarn test",
  "bun run build",
  "bun test",
  "make",
  "cargo build",
  "cargo test",
  "go build",
  "go test",
  "tsc",
  "npx tsc",
  "pytest",
  "mvn",
  "gradle",
  "./gradlew",
  "pnpm run build",
  "pnpm run test",
  "yarn run build",
  "yarn run test",
  "npm run lint",
  "npm run typecheck",
  "npx vitest",
  "npx jest",
  "npx next build",
  "npx vite build",
  "npx playwright test",
  "python -m pytest",
  "python3 -m pytest",
  "uv run pytest",
  "poetry run pytest",
  "dotnet build",
  "dotnet test",
  "swift build",
  "xcodebuild",
  "cmake --build",
  "mix test",
  "zig build"
];
var DEFAULT_CONFIG = {
  threshold: 3,
  mute: false,
  voice: false,
  reducedMotion: false,
  lastWords: "exitCode",
  theme: "priest",
  watch: DEFAULT_WATCH
};
function paths() {
  const override = process.env.BUILD_FUNERAL_HOME;
  const home = (0, import_node_os.homedir)();
  const config = override ?? (process.platform === "win32" ? (0, import_node_path.join)(process.env.APPDATA ?? (0, import_node_path.join)(home, "AppData", "Roaming"), "build-funeral") : (0, import_node_path.join)(process.env.XDG_CONFIG_HOME ?? (0, import_node_path.join)(home, ".config"), "build-funeral"));
  const state = override ?? (process.platform === "win32" ? (0, import_node_path.join)(process.env.LOCALAPPDATA ?? (0, import_node_path.join)(home, "AppData", "Local"), "build-funeral") : (0, import_node_path.join)(process.env.XDG_STATE_HOME ?? (0, import_node_path.join)(home, ".local", "state"), "build-funeral"));
  return {
    configFile: (0, import_node_path.join)(config, "config.json"),
    stateFile: (0, import_node_path.join)(state, "state.json"),
    /** Exists while any streak is open; lets the shell hook skip Node on ordinary successes. */
    marker: (0, import_node_path.join)(state, "active"),
    cacheDir: state
  };
}
function readJson(file) {
  try {
    return JSON.parse((0, import_node_fs.readFileSync)(file, "utf8"));
  } catch {
    return void 0;
  }
}
function writeJsonAtomic(file, value) {
  (0, import_node_fs.mkdirSync)((0, import_node_path.join)(file, ".."), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  (0, import_node_fs.writeFileSync)(tmp, JSON.stringify(value, null, 2) + "\n");
  (0, import_node_fs.renameSync)(tmp, file);
}
function loadConfig() {
  const raw = readJson(paths().configFile) ?? {};
  return { ...DEFAULT_CONFIG, ...raw, watch: Array.isArray(raw.watch) ? raw.watch : DEFAULT_WATCH };
}
function saveConfig(cfg) {
  writeJsonAtomic(paths().configFile, cfg);
}
function loadStreaks() {
  return readJson(paths().stateFile)?.streaks ?? {};
}
function saveStreaks(streaks) {
  const p = paths();
  writeJsonAtomic(p.stateFile, { version: 1, streaks });
  if (Object.keys(streaks).length > 0) (0, import_node_fs.writeFileSync)(p.marker, "");
  else if ((0, import_node_fs.existsSync)(p.marker)) (0, import_node_fs.rmSync)(p.marker);
}
function normalizeCommand(cmd) {
  let s = cmd.trim().replace(/\s+/g, " ");
  for (; ; ) {
    const m = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)|time|command|noglob)\s+/.exec(s);
    if (!m) break;
    s = s.slice(m[0].length);
  }
  return s;
}
function matchWatched(cmd, patterns) {
  const normalized = patterns.map(normalizeCommand).filter((p) => p.length > 0).sort((a, b) => b.length - a.length);
  for (const chain of cmd.split(/&&|\|\||;|\n/)) {
    const stages = chain.split(/(?<!\|)\|(?!\|)/);
    for (let i = 0; i < stages.length; i++) {
      const seg = normalizeCommand(stages[i].replace(/\s\d?>&\d|\s\d?>>?\s*\S+|\s<\s*\S+/g, " "));
      const hit = normalized.find((q) => seg === q || seg.startsWith(q + " "));
      if (hit) return { pattern: hit, segment: seg, piped: i < stages.length - 1 };
    }
  }
  return void 0;
}
function streakKey(cwd, cmd) {
  return `${cwd}|${normalizeCommand(cmd)}`;
}

// src/cli/audio.ts
function which(cmd) {
  for (const dir of (process.env.PATH ?? "").split(import_node_path2.delimiter)) {
    const p = (0, import_node_path2.join)(dir, cmd);
    if (dir && (0, import_node_fs2.existsSync)(p)) return p;
  }
  return void 0;
}
function wavFile(name) {
  const file = (0, import_node_path2.join)(paths().cacheDir, `${name}-v1.wav`);
  if (!(0, import_node_fs2.existsSync)(file)) {
    (0, import_node_fs2.mkdirSync)(paths().cacheDir, { recursive: true });
    (0, import_node_fs2.writeFileSync)(file, toWav(name === "bell" ? synthBell() : synthPop()));
  }
  return file;
}
function fire(cmd, args) {
  try {
    const child = (0, import_node_child_process.spawn)(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}
function playWav(file) {
  if (process.platform === "darwin") return fire("afplay", [file]);
  if (process.platform === "win32") {
    return fire("powershell", ["-NoProfile", "-Command", `(New-Object Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`]);
  }
  for (const player of ["paplay", "pw-play", "aplay"]) {
    const p = which(player);
    if (p) return fire(p, player === "aplay" ? ["-q", file] : [file]);
  }
  return false;
}
function speak(text) {
  const t = text.replace(/[’‘]/g, "'");
  if (process.platform === "darwin") return fire("say", [t]);
  if (process.platform === "win32") {
    return fire("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak('${t.replace(/'/g, "''")}')`]);
  }
  for (const tts of ["espeak-ng", "espeak", "spd-say"]) {
    const p = which(tts);
    if (p) return fire(p, [t]);
  }
  return false;
}
function playCue(cue, theme, out) {
  try {
    const ok = cue === "voice" ? speak(theme.captions.resurrectionLine) : playWav(wavFile(cue));
    if (!ok && cue === "bell") out.write("\x07");
  } catch {
    if (cue === "bell") out.write("\x07");
  }
}

// src/cli/render.ts
var ESC = "\x1B[";
var FPS = 15;
function plain(text) {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
}
function colorMode(out, env = process.env, force = false) {
  if ("NO_COLOR" in env || env.TERM === "dumb") return "none";
  if (!out.isTTY && !force) return "none";
  const ct = (env.COLORTERM ?? "").toLowerCase();
  const tp = env.TERM_PROGRAM ?? "";
  if (ct === "truecolor" || ct === "24bit" || /iTerm|WezTerm|vscode|ghostty|Hyper|WarpTerminal|kitty|zed/i.test(tp) || env.WT_SESSION) return "truecolor";
  return "256";
}
function rgbTo256([r, g, b]) {
  if (r === g && g === b) return r < 8 ? 16 : r > 248 ? 231 : Math.round((r - 8) / 247 * 24) + 232;
  const q = (v) => Math.round(v / 255 * 5);
  return 16 + 36 * q(r) + 6 * q(g) + q(b);
}
function sgr(mode, layer, hex) {
  const rgb = hexToRgb(hex);
  return mode === "truecolor" ? `${ESC}${layer};2;${rgb[0]};${rgb[1]};${rgb[2]}m` : `${ESC}${layer};5;${rgbTo256(rgb)}m`;
}
function frameToAnsi(theme, pixels, mode, indent = "  ") {
  const lines = [];
  for (let y = 0; y < STAGE_H; y += 2) {
    let line = indent;
    let lastFg = "";
    let lastBg = "";
    for (let x = 0; x < STAGE_W; x++) {
      const top = theme.palette[pixels[y * STAGE_W + x]];
      const bottom = theme.palette[pixels[(y + 1) * STAGE_W + x]] ?? top;
      if (top !== lastFg) {
        line += sgr(mode, 38, top);
        lastFg = top;
      }
      if (bottom !== lastBg) {
        line += sgr(mode, 48, bottom);
        lastBg = bottom;
      }
      line += "\u2580";
    }
    lines.push(line + `${ESC}0m`);
  }
  return lines;
}
function cardLines(scene, theme, maxWidth) {
  const name = plain(scene.taskName);
  const rows = scene.kind === "funeral" ? [`${theme.captions.funeralTitle}  ${name}`, failureLine(scene.failures), plain(scene.lastWords)] : [theme.captions.resurrectionLine, `${name} passed`];
  const inner = Math.min(Math.max(...rows.map((r) => r.length)) + 4, Math.max(20, maxWidth - 6));
  const fit2 = (r) => (r.length > inner - 4 ? r.slice(0, inner - 5) + "\u2026" : r).padEnd(inner - 4);
  return [
    `  \u256D${"\u2500".repeat(inner)}\u256E`,
    ...rows.map((r, i) => `  \u2502  ${i === 0 ? `${ESC}1m${fit2(r)}${ESC}22m` : fit2(r)}  \u2502`),
    `  \u2570${"\u2500".repeat(inner)}\u256F`
  ];
}
function plainCard(scene, theme) {
  const name = plain(scene.taskName);
  return scene.kind === "funeral" ? `
  \u26B0  ${theme.captions.funeralTitle} ${name}
     ${failureLine(scene.failures)}
     ${plain(scene.lastWords)}

` : `
  \u271D  ${theme.captions.resurrectionLine}
     ${name} passed

`;
}
async function renderScene(scene, o) {
  const { out, theme } = o;
  const mode = colorMode(out, process.env, o.force);
  const tl = timeline(scene.kind, theme);
  const cols = out.columns ?? 80;
  const sounds = tl.sounds.filter((c) => c.sound === "voice" ? o.voice && !o.mute : !o.mute);
  const timers = sounds.map((c) => setTimeout(() => playCue(c.sound, theme, out), o.reducedMotion || mode === "none" ? 0 : c.at));
  if (mode === "none" || cols < STAGE_W + 4) {
    out.write(plainCard(scene, theme));
    if (!o.mute && mode === "none") out.write("\x07");
    await new Promise((r) => setTimeout(r, sounds.length ? 300 : 0));
    timers.forEach(clearTimeout);
    return;
  }
  const height = STAGE_H / 2 + 1;
  const paint = (t, first) => {
    const frame = composeFrame(theme, scene.kind, t);
    const caption = tl.captions.find((c) => t >= c.from && t < c.to)?.text ?? "";
    const lines = frameToAnsi(theme, frame.pixels, mode);
    lines.push(`  ${ESC}2m${caption.padEnd(STAGE_W)}${ESC}0m`);
    out.write((first ? "" : `${ESC}${height}A\r`) + lines.map((l) => `${l}${ESC}K`).join("\n") + "\n");
  };
  const restore = () => out.write(`${ESC}?25h${ESC}0m`);
  const onSig = () => {
    restore();
    process.exit(130);
  };
  process.once("SIGINT", onSig);
  out.write(`
${ESC}?25l`);
  try {
    if (o.reducedMotion) {
      paint(tl.durationMs, true);
    } else {
      const start = Date.now();
      paint(0, true);
      await new Promise((resolve2) => {
        const iv = setInterval(() => {
          const t = Date.now() - start;
          paint(Math.min(t, tl.durationMs), false);
          if (t >= tl.durationMs) {
            clearInterval(iv);
            resolve2();
          }
        }, 1e3 / FPS);
      });
    }
    out.write(cardLines(scene, theme, cols).join("\n") + "\n");
    if (scene.kind === "funeral" && !scene.preview) out.write(`  ${ESC}2mshare it: funeral gif --name "${plain(scene.taskName).replace(/"/g, "")}"${ESC}0m
`);
    out.write("\n");
  } finally {
    restore();
    process.removeListener("SIGINT", onSig);
  }
}

// src/cli/agent.ts
var import_node_fs3 = require("node:fs");
var import_node_os2 = require("node:os");
var import_node_path3 = require("node:path");
var obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : void 0;
var str = (v) => typeof v === "string" && v.length > 0 ? v : void 0;
var CODE_KEYS = ["exit_code", "exitCode", "exit_status", "exitStatus", "returncode", "returnCode", "status_code"];
function explicitCode(...sources) {
  for (const s of sources) {
    if (!s) continue;
    for (const k of CODE_KEYS) {
      const v = s[k];
      if (typeof v === "number" && Number.isInteger(v)) return v;
      if (typeof v === "string" && /^-?\d+$/.test(v)) return Number(v);
    }
  }
  return void 0;
}
function codeInText(...texts) {
  for (const t of texts) {
    const m = t && /(?:^|\n)\s*(?:Exit code|exit code|Exit status|exited with code)[:\s]+(-?\d+)/.exec(t);
    if (m) return Number(m[1]);
  }
  return void 0;
}
function parseAgentPayload(agent, raw) {
  let p;
  try {
    p = obj(JSON.parse(raw)) ?? {};
  } catch {
    return void 0;
  }
  const event = str(p.hook_event_name) ?? str(p.hookEventName) ?? str(p.event) ?? "";
  const toolInput = obj(p.tool_input) ?? obj(p.toolInput) ?? obj(p.toolArgs) ?? obj(p.input);
  const toolArgs = typeof p.toolArgs === "string" ? (() => {
    try {
      return obj(JSON.parse(p.toolArgs));
    } catch {
      return void 0;
    }
  })() : void 0;
  const response = obj(p.tool_response) ?? obj(p.toolResponse) ?? obj(p.toolResult) ?? obj(p.result) ?? obj(p.output);
  const command = str(toolInput?.command) ?? str(toolArgs?.command) ?? str(toolInput?.cmd) ?? str(p.command) ?? str(p.command_line);
  if (!command) return void 0;
  const cwd = str(p.cwd) ?? str(toolInput?.cwd) ?? str(p.working_directory);
  const errorText = str(p.error) ?? str(response?.error) ?? str(obj(p.error)?.message);
  const interrupted = p.is_interrupt === true || response?.interrupted === true;
  if (interrupted) return { command, exitCode: void 0, cwd };
  const explicit = explicitCode(p, response);
  if (explicit !== void 0) return { command, exitCode: explicit, cwd };
  const fromText = codeInText(errorText, str(response?.llmContent), str(response?.textResultForLlm), str(response?.output));
  const failureEvent = /failure|error|failed/i.test(event);
  if (failureEvent) return { command, exitCode: fromText ?? 1, cwd };
  if (fromText !== void 0) return { command, exitCode: fromText, cwd };
  if (errorText) return { command, exitCode: 1, cwd };
  const successEvent = /^posttooluse$/i.test(event) && (agent === "claude" || agent === "copilot");
  return { command, exitCode: successEvent ? 0 : void 0, cwd };
}
function readStdin() {
  return new Promise((resolve2) => {
    if (process.stdin.isTTY) return resolve2("");
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => data += c);
    process.stdin.on("end", () => resolve2(data));
    process.stdin.on("error", () => resolve2(data));
  });
}
var AGENTS = ["claude", "codex", "gemini", "cursor", "copilot", "windsurf"];
function mergeJsonFile(file, mutate) {
  let j = {};
  if ((0, import_node_fs3.existsSync)(file)) {
    const text = (0, import_node_fs3.readFileSync)(file, "utf8");
    try {
      j = obj(JSON.parse(text)) ?? {};
    } catch {
      throw new Error(`${file} is not plain JSON, so it was left alone. Add the hook by hand (see README).`);
    }
    (0, import_node_fs3.copyFileSync)(file, `${file}.bak-build-funeral`);
  }
  mutate(j);
  (0, import_node_fs3.mkdirSync)((0, import_node_path3.dirname)(file), { recursive: true });
  (0, import_node_fs3.writeFileSync)(file, JSON.stringify(j, null, 2) + "\n");
  return file;
}
function addHook(list, entry) {
  const arr = Array.isArray(list) ? list : [];
  const key = JSON.stringify(entry);
  return arr.some((e) => JSON.stringify(e) === key) ? arr : [...arr, entry];
}
function installAgent(agent, invoke) {
  const q = (s) => /^[\w./-]+$/.test(s) ? s : `"${s.replace(/(["\\$`])/g, "\\$1")}"`;
  const cmd = (name) => [...invoke.map(q), "agent", name].join(" ");
  const home = (0, import_node_os2.homedir)();
  switch (agent) {
    case "claude": {
      const file = mergeJsonFile((0, import_node_path3.join)(home, ".claude", "settings.json"), (j) => {
        const hooks = obj(j.hooks) ?? {};
        const h = { matcher: "Bash", hooks: [{ type: "command", command: cmd("claude"), timeout: 10 }] };
        hooks.PostToolUse = addHook(hooks.PostToolUse, h);
        hooks.PostToolUseFailure = addHook(hooks.PostToolUseFailure, h);
        j.hooks = hooks;
      });
      return { file, note: "Easier: install the Claude Code plugin instead (see README). Restart Claude Code to load hooks." };
    }
    case "codex": {
      const file = mergeJsonFile((0, import_node_path3.join)(process.env.CODEX_HOME ?? (0, import_node_path3.join)(home, ".codex"), "hooks.json"), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.PostToolUse = addHook(hooks.PostToolUse, { matcher: "Bash", hooks: [{ type: "command", command: cmd("codex") }] });
        j.hooks = hooks;
      });
      return { file, note: "Experimental. In Codex, run /hooks and trust the new hook." };
    }
    case "gemini": {
      const file = mergeJsonFile((0, import_node_path3.join)(home, ".gemini", "settings.json"), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.AfterTool = addHook(hooks.AfterTool, { matcher: "run_shell_command", hooks: [{ type: "command", command: cmd("gemini") }] });
        j.hooks = hooks;
      });
      return { file, note: "Experimental." };
    }
    case "cursor": {
      const file = mergeJsonFile((0, import_node_path3.join)(home, ".cursor", "hooks.json"), (j) => {
        j.version ??= 1;
        const hooks = obj(j.hooks) ?? {};
        hooks.afterShellExecution = addHook(hooks.afterShellExecution, { command: cmd("cursor") });
        j.hooks = hooks;
      });
      return { file, note: "Experimental. The Build Funeral VS Code extension also works in Cursor." };
    }
    case "copilot": {
      const file = mergeJsonFile((0, import_node_path3.join)(home, ".copilot", "hooks", "build-funeral.json"), (j) => {
        j.version ??= 1;
        const hooks = obj(j.hooks) ?? {};
        const h = { type: "command", matcher: "bash", bash: cmd("copilot") };
        hooks.postToolUse = addHook(hooks.postToolUse, h);
        hooks.postToolUseFailure = addHook(hooks.postToolUseFailure, h);
        j.hooks = hooks;
      });
      return { file, note: "Experimental (Copilot CLI)." };
    }
    case "windsurf": {
      const file = mergeJsonFile((0, import_node_path3.join)(home, ".codeium", "windsurf", "hooks.json"), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.post_run_command = addHook(hooks.post_run_command, { command: cmd("windsurf") });
        j.hooks = hooks;
      });
      return { file, note: "Experimental. Check the path against Windsurf\u2019s hooks docs." };
    }
    default:
      throw new Error(`Unknown agent "${agent}". Supported: ${AGENTS.join(", ")}`);
  }
}

// src/cli/window.ts
var import_node_child_process2 = require("node:child_process");
var import_node_fs4 = require("node:fs");
var import_node_path4 = require("node:path");
var import_node_url = require("node:url");
var scriptSafe = (s) => s.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
function stageHtml(scene, theme, reducedMotion) {
  const data = JSON.stringify({
    type: "play",
    scene,
    theme: theme.id,
    themeData: theme,
    mute: true,
    voice: false,
    reducedMotion: reducedMotion ? "on" : "auto"
  }).replace(/</g, "\\u003c");
  const title = scene.kind === "funeral" ? "Build Funeral \u2014 RIP" : "Build Funeral \u2014 it\u2019s alive";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${':root {\n  --bg: #07060f;\n  --ink: #f5f1e6;\n  --gold: #e8c547;\n  --muted: #9a98b8;\n  --stone: #2a2840;\n  color-scheme: dark;\n}\n* { box-sizing: border-box; }\nhtml, body { margin: 0; height: 100%; background: var(--bg); color: var(--ink); }\nbody {\n  font-family: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace;\n  display: flex; flex-direction: column; align-items: center; justify-content: center;\n  gap: 14px; padding: 18px; overflow: hidden;\n}\n#stage {\n  width: min(100%, 860px, calc((100vh - 230px) * 64 / 36));\n  aspect-ratio: 64 / 36; height: auto;\n  image-rendering: pixelated; image-rendering: crisp-edges;\n  border: 4px solid #000; box-shadow: 0 0 0 4px var(--stone);\n}\n.caption {\n  min-height: 1.4em; color: var(--muted); font-size: clamp(13px, 2.6vw, 18px);\n  letter-spacing: 0.08em; text-align: center;\n}\n.card {\n  width: min(100%, 860px); text-align: center; padding: 14px 18px 16px;\n  background: #13111f; border: 4px solid var(--stone); box-shadow: 4px 4px 0 #000;\n  opacity: 0; transform: translateY(-10px); transition: opacity 260ms ease, transform 260ms steps(4);\n}\n.card.shown { opacity: 1; transform: none; }\n.card.resurrection { border-color: var(--gold); }\n.title { font-size: clamp(16px, 3.4vw, 26px); color: var(--gold); letter-spacing: 0.4em; font-weight: 700; }\n.title:empty { display: none; }\n.name {\n  font-size: clamp(26px, 7.2vw, 62px); font-weight: 800; line-height: 1.1; margin: 6px 0 8px;\n  overflow-wrap: anywhere; text-shadow: 3px 3px 0 #000;\n}\n.card.resurrection .name { color: var(--gold); }\n.line { font-size: clamp(14px, 3vw, 22px); color: var(--ink); opacity: 0.9; }\n.line:empty { display: none; }\n.preview { font-size: 12px; color: var(--muted); margin-top: 8px; letter-spacing: 0.2em; }\n#dismiss {\n  position: fixed; top: 10px; right: 10px; font: inherit; font-size: 12px; color: var(--muted);\n  background: transparent; border: 2px solid var(--stone); padding: 4px 8px; cursor: pointer;\n}\n#dismiss:hover, #dismiss:focus-visible { color: var(--ink); border-color: var(--muted); }\nbody.reduced .card { transition: none; transform: none; }\n@media (prefers-reduced-motion: reduce) { .card { transition: none; transform: none; } }\n@media (max-aspect-ratio: 3/4) { #stage { width: 100%; } }\n'}</style></head>
<body>
<button id="dismiss" type="button" title="Close (Esc)">close \u2715</button>
<canvas id="stage" role="img" aria-label="Pixel-art funeral scene"></canvas>
<div id="caption" class="caption" aria-live="polite"></div>
<section id="card" class="card" aria-live="polite">
  <div id="title" class="title"></div><div id="name" class="name"></div>
  <div id="line1" class="line"></div><div id="line2" class="line"></div>
  <div id="preview" class="preview" hidden>PREVIEW</div>
</section>
<script type="application/json" id="scene-data">${data}</script>
<script>${scriptSafe('"use strict";\n(() => {\n  // src/core/scene.ts\n  var STAGE_W = 64;\n  var STAGE_H = 36;\n  var GROUND = 27;\n  var HOLE_X0 = 24;\n  var HOLE_X1 = 41;\n  var COFFIN_X = 25;\n  var COFFIN_TOP_UP = 20;\n  var COFFIN_TOP_DOWN = 28;\n  var OFFICIANT_X = 9;\n  var TOMB_X = 45;\n  function timeline(kind, theme) {\n    if (kind === "funeral") {\n      return {\n        durationMs: 4200,\n        cardAt: 3e3,\n        sounds: [{ at: 1400, sound: "bell" }],\n        captions: [{ from: 1400, to: 2700, text: theme.captions.bellCaption }]\n      };\n    }\n    return {\n      durationMs: 2200,\n      cardAt: 900,\n      sounds: [\n        { at: 700, sound: "pop" },\n        { at: 950, sound: "voice" }\n      ],\n      captions: [{ from: 700, to: 1400, text: theme.captions.popCaption }]\n    };\n  }\n  var STARS = [\n    [14, 2],\n    [21, 6],\n    [30, 3],\n    [38, 8],\n    [44, 2],\n    [49, 11],\n    [3, 12],\n    [26, 12],\n    [35, 15],\n    [61, 7],\n    [17, 17],\n    [8, 20]\n  ];\n  var lerp = (a, b, p) => a + (b - a) * p;\n  var progress = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));\n  var ease = (p) => p * p * (3 - 2 * p);\n  function composeFrame(theme, kind, tMs) {\n    const px = new Array(STAGE_W * STAGE_H);\n    const set = (x, y, k) => {\n      if (x >= 0 && y >= 0 && x < STAGE_W && y < STAGE_H && k !== ".") px[y * STAGE_W + x] = k;\n    };\n    const blit = (s, x0, y0, maxY = STAGE_H) => {\n      for (let y = 0; y < s.length; y++) {\n        if (y0 + y >= maxY) break;\n        const row = s[y];\n        for (let x = 0; x < row.length; x++) set(Math.round(x0) + x, Math.round(y0) + y, row[x]);\n      }\n    };\n    const sp = theme.sprites;\n    const t = Math.max(0, tMs);\n    const flash = kind === "resurrection" && t >= 700 && t < 820;\n    const dawn = kind === "resurrection" && t >= 820;\n    const bands = dawn ? theme.skyDawn : theme.skyNight;\n    for (let y = 0; y < GROUND; y++) {\n      const band = bands[Math.min(bands.length - 1, Math.floor(y / GROUND * bands.length))];\n      for (let x = 0; x < STAGE_W; x++) px[y * STAGE_W + x] = flash ? "L" : band;\n    }\n    if (!dawn && !flash) {\n      for (const [x, y] of STARS) {\n        const twinkle = Math.floor(t / 400 + x) % 5 !== 0;\n        if (twinkle) set(x, y, "*");\n      }\n      blit(sp.moon, 4, 3);\n    }\n    for (let y = GROUND; y < STAGE_H; y++) {\n      for (let x = 0; x < STAGE_W; x++) {\n        let k = y === GROUND ? "g" : y === GROUND + 1 ? "G" : (x * 7 + y * 3) % 5 === 0 ? "D" : "d";\n        if (x >= HOLE_X0 && x <= HOLE_X1 && y < STAGE_H - 1) k = x === HOLE_X0 || x === HOLE_X1 ? "D" : "h";\n        px[y * STAGE_W + x] = k;\n      }\n    }\n    for (let i = 0; i < 6; i++) {\n      for (let y = GROUND - Math.min(i, 5 - i) - 1; y < GROUND; y++) set(17 + i, y, i % 2 ? "d" : "D");\n    }\n    for (let y = 2; y < GROUND; y++) set(60, y, "W");\n    for (let x = 51; x <= 60; x++) set(x, 2, "W");\n    const tolling = kind === "funeral" && t >= 1400 && t < 2300 && Math.floor((t - 1400) / 130) % 2 === 0;\n    blit(tolling ? sp.bellSwing : sp.bell, 52, 3);\n    if (kind === "funeral") {\n      const p = ease(progress(t, 2700, 3300));\n      if (p > 0) blit(sp.tombstone, TOMB_X, lerp(GROUND, GROUND - sp.tombstone.length, p), GROUND);\n    } else {\n      blit(sp.tombstone, TOMB_X, GROUND - sp.tombstone.length);\n    }\n    const lidH = sp.coffinLid.length;\n    if (kind === "funeral") {\n      const top = lerp(COFFIN_TOP_UP, COFFIN_TOP_DOWN, ease(progress(t, 1700, 2900)));\n      blit(sp.coffinLid, COFFIN_X, top);\n      blit(sp.coffinBody, COFFIN_X, top + lidH);\n    } else {\n      const shaking = t < 700;\n      const dx = shaking ? (Math.floor(t / 50) % 2 ? 1 : -1) * (t > 150 ? 1 : 0) : 0;\n      const dy = shaking && t > 400 ? -(Math.floor(t / 70) % 2) : 0;\n      if (t >= 700 && t < 1300) {\n        const len = Math.round(lerp(2, 9, progress(t, 700, 1e3)));\n        const cx = COFFIN_X + 8;\n        const cy = COFFIN_TOP_DOWN + lidH;\n        for (let i = 1; i <= len; i++) {\n          set(cx, cy - i, "L");\n          set(cx - i, cy - i, "L");\n          set(cx + i, cy - i, "L");\n          set(cx - i * 2, cy - i, "L");\n          set(cx + i * 2, cy - i, "L");\n        }\n      }\n      if (t >= 750) {\n        const ry = lerp(COFFIN_TOP_DOWN + lidH, COFFIN_TOP_DOWN - 3, ease(progress(t, 750, 1e3)));\n        const wave = t > 1e3 && Math.floor(t / 180) % 2 === 0 ? 1 : 0;\n        blit(sp.riser, COFFIN_X + 6 + wave, ry);\n      }\n      blit(sp.coffinBody, COFFIN_X + dx, COFFIN_TOP_DOWN + lidH + dy);\n      if (t < 700) {\n        blit(sp.coffinLid, COFFIN_X + dx, COFFIN_TOP_DOWN + dy * 2);\n      } else {\n        const p = progress(t, 700, 1250);\n        const arc = Math.sin(p * Math.PI) * 6;\n        blit(sp.coffinLid, COFFIN_X + p * 46, COFFIN_TOP_DOWN - p * 40 - arc);\n      }\n    }\n    const feetTop = GROUND - sp.officiantStand.length;\n    if (kind === "funeral") {\n      const walking = t < 1300;\n      const x = walking ? lerp(-11, OFFICIANT_X, progress(t, 0, 1300)) : OFFICIANT_X;\n      const bob = walking && Math.floor(t / 160) % 2 === 0;\n      const s = walking ? bob ? sp.officiantWalkA : sp.officiantWalkB : sp.officiantStand;\n      blit(s, x, feetTop + (walking && bob ? -1 : 0));\n    } else {\n      const startled = t >= 700 && t < 950;\n      const talking = t >= 950;\n      blit(talking ? sp.officiantTalk : sp.officiantStand, OFFICIANT_X + (startled ? -2 : 0), feetTop - (startled ? 2 : 0));\n    }\n    return { width: STAGE_W, height: STAGE_H, pixels: px };\n  }\n  function hexToRgb(hex) {\n    const n = parseInt(hex.slice(1), 16);\n    return [n >> 16 & 255, n >> 8 & 255, n & 255];\n  }\n\n  // src/core/controller.ts\n  function failureLine(failures) {\n    return `${failures} consecutive failure${failures === 1 ? "" : "s"}`;\n  }\n\n  // src/core/sound.ts\n  var BELL = {\n    base: 196,\n    // G3\n    seconds: 3.2,\n    partials: [\n      { ratio: 0.5, gain: 0.35, decay: 2.8 },\n      // hum\n      { ratio: 1, gain: 0.6, decay: 2.2 },\n      // prime\n      { ratio: 1.19, gain: 0.35, decay: 1.6 },\n      // minor third: the "sad" one\n      { ratio: 1.5, gain: 0.25, decay: 1.3 },\n      { ratio: 2, gain: 0.3, decay: 1 },\n      { ratio: 2.74, gain: 0.15, decay: 0.6 },\n      { ratio: 3.76, gain: 0.08, decay: 0.35 }\n    ]\n  };\n  var POP = { seconds: 0.5, from: 220, to: 880 };\n\n  // src/core/themes/priest.ts\n  var priestTheme = {\n    id: "priest",\n    name: "The Priest",\n    free: true,\n    palette: {\n      // sky\n      "1": "#07060f",\n      "2": "#0d0b1d",\n      "3": "#15122c",\n      "4": "#1d1a3d",\n      "5": "#2b4d8f",\n      "6": "#4f78b8",\n      "7": "#e98a5d",\n      "8": "#f6c177",\n      "*": "#cfd3ff",\n      // star\n      m: "#f3efd2",\n      // moon\n      n: "#c9c3a0",\n      // moon shade\n      // ground\n      g: "#2f6b3a",\n      G: "#1f4a28",\n      d: "#5a3a22",\n      D: "#3b2414",\n      h: "#0a0604",\n      // coffin\n      w: "#9a6331",\n      W: "#5e3a1a",\n      c: "#e8c547",\n      // officiant\n      b: "#1b1b26",\n      B: "#3a3a55",\n      s: "#f1c27d",\n      S: "#c98f55",\n      e: "#111111",\n      C: "#f5f5f5",\n      p: "#a8323a",\n      y: "#e8c547",\n      Y: "#a88a22",\n      // stone\n      r: "#8a8f99",\n      R: "#5c616b",\n      // risen\n      z: "#9bd37a",\n      Z: "#5f9a48",\n      L: "#fff6c2"\n    },\n    skyNight: ["1", "1", "2", "2", "3", "3", "4"],\n    skyDawn: ["5", "5", "6", "6", "7", "8", "8"],\n    sprites: {\n      officiantWalkA: [\n        "...bbbb...",\n        "..bbbbbb..",\n        "..ssssss..",\n        "..sesses..",\n        "..ssssss..",\n        "...SssS...",\n        "..bbCCbb..",\n        ".bbbbbbbb.",\n        ".bBbbbbbb.",\n        ".bBbbbbppy",\n        ".sBbbbbpps",\n        "..Bbbbbb..",\n        "..Bbbbbb..",\n        "..bbbbbb..",\n        "..bb..bb..",\n        ".bb....bb."\n      ],\n      officiantWalkB: [\n        "...bbbb...",\n        "..bbbbbb..",\n        "..ssssss..",\n        "..sesses..",\n        "..ssssss..",\n        "...SssS...",\n        "..bbCCbb..",\n        ".bbbbbbbb.",\n        ".bBbbbbbb.",\n        ".bBbbbbppy",\n        ".sBbbbbpps",\n        "..Bbbbbb..",\n        "..Bbbbbb..",\n        "..bbbbbb..",\n        "...bbbb...",\n        "...bbbb..."\n      ],\n      officiantStand: [\n        "...bbbb...",\n        "..bbbbbb..",\n        "..ssssss..",\n        "..sSssSs..",\n        "..ssssss..",\n        "...SssS...",\n        "..bbCCbb..",\n        ".bbbbbbbb.",\n        ".bBbbbbbb.",\n        ".bBbbppyb.",\n        ".sBbbppss.",\n        "..Bbbbbb..",\n        "..Bbbbbb..",\n        "..bbbbbb..",\n        "..bbbbbb..",\n        "..bb..bb.."\n      ],\n      officiantTalk: [\n        "...bbbb...",\n        "..bbbbbb..",\n        "..ssssss..",\n        "..eseese..",\n        "..ssssss..",\n        "...seeS...",\n        "..bbCCbb..",\n        "s.bbbbbb.s",\n        "sbbbbbbbbs",\n        ".bBbbbbbb.",\n        "..Bbbbbb..",\n        "..Bbbbbb..",\n        "..Bbbbbb..",\n        "..bbbbbb..",\n        "..bbbbbb..",\n        "..bb..bb.."\n      ],\n      coffinBody: [\n        "WwwwwwwwwwwwwwwW",\n        "WwwwwwwcwwwwwwwW",\n        "WwwwwwcccwwwwwwW",\n        "WwwwwwwcwwwwwwwW",\n        ".WWWWWWWWWWWWWW."\n      ],\n      coffinLid: [".WWWWWWWWWWWWWW.", "WwwwwwwwwwwwwwwW"],\n      riser: ["z.z.z", "zzzzz", ".zzz.", ".zZz.", ".zZz."],\n      bell: ["...Y...", "..yyy..", ".yyyyy.", ".yyyyy.", ".yyyyy.", "yyyyyyy", "...D..."],\n      bellSwing: ["....Y..", "...yyy.", "..yyyyy", "..yyyyy", ".yyyyy.", "yyyyyy.", "..D...."],\n      tombstone: [\n        "..rrrr..",\n        ".rrrrrr.",\n        "rrrRRrrR",\n        "rrRRRRrR",\n        "rrrRRrrR",\n        "rrrRRrrR",\n        "rrrrrrrR",\n        "rrrrrrrR",\n        "RRRRRRRR"\n      ],\n      moon: [".mmm.", "mmmmn", "mmmnn", "mmmmn", ".mmm."]\n    },\n    captions: {\n      funeralTitle: "RIP",\n      resurrectionLine: "Oh shit, it\\u2019s alive.",\n      bellCaption: "[ bell tolls ]",\n      popCaption: "[ coffin lid pops ]",\n      fictionalLastWords: [\n        "works on my machine",\n        "it was just a semicolon",\n        "tell CI I loved it",\n        "just one more dependency",\n        "I was this close to green"\n      ]\n    }\n  };\n  var registry = /* @__PURE__ */ new Map([[priestTheme.id, priestTheme]]);\n  function getTheme(id) {\n    return id && registry.get(id) || priestTheme;\n  }\n\n  // src/core/themes/validate.ts\n  var SPRITES = [\n    "officiantWalkA",\n    "officiantWalkB",\n    "officiantStand",\n    "officiantTalk",\n    "coffinBody",\n    "coffinLid",\n    "riser",\n    "bell",\n    "bellSwing",\n    "tombstone",\n    "moon"\n  ];\n  var HEX = /^#[0-9a-fA-F]{6}$/;\n  var ID = /^[a-z0-9][a-z0-9-]{0,40}$/;\n  function fail(msg) {\n    throw new Error(`invalid theme: ${msg}`);\n  }\n  var shortText = (v, what, max = 80) => typeof v === "string" && v.length > 0 && v.length <= max && !/[\\u0000-\\u001f]/.test(v) ? v : fail(what);\n  function validateTheme(raw) {\n    const t = raw;\n    if (!t || typeof t !== "object") fail("not an object");\n    const id = typeof t.id === "string" && ID.test(t.id) ? t.id : fail("id");\n    const palette = t.palette && typeof t.palette === "object" ? t.palette : fail("palette");\n    const keys = Object.keys(palette);\n    if (keys.length === 0 || keys.length > 64) fail("palette size");\n    for (const k of keys) if (k.length !== 1 || k === "." || !HEX.test(palette[k])) fail(`palette entry ${k}`);\n    const sky = (v, what) => {\n      if (!Array.isArray(v) || v.length < 1 || v.length > 27 || v.some((k) => !keys.includes(k))) fail(what);\n      return v;\n    };\n    const spritesIn = t.sprites ?? fail("sprites");\n    const sprites = {};\n    for (const name of SPRITES) {\n      const s = spritesIn[name];\n      if (!Array.isArray(s) || s.length < 1 || s.length > 24) fail(`sprite ${name}`);\n      for (const row of s) {\n        if (typeof row !== "string" || row.length < 1 || row.length > 24) fail(`sprite ${name} row`);\n        for (const ch of row) if (ch !== "." && !keys.includes(ch)) fail(`sprite ${name} uses unknown color ${ch}`);\n      }\n      sprites[name] = [...s];\n    }\n    const c = t.captions ?? fail("captions");\n    const fictional = Array.isArray(c.fictionalLastWords) && c.fictionalLastWords.length <= 50 ? c.fictionalLastWords.map((w) => shortText(w, "fictional last words")) : fail("fictionalLastWords");\n    return {\n      id,\n      name: shortText(t.name, "name", 60),\n      free: t.free === true,\n      palette: { ...palette },\n      skyNight: sky(t.skyNight, "skyNight"),\n      skyDawn: sky(t.skyDawn, "skyDawn"),\n      sprites,\n      captions: {\n        funeralTitle: shortText(c.funeralTitle, "funeralTitle", 12),\n        resurrectionLine: shortText(c.resurrectionLine, "resurrectionLine", 40),\n        bellCaption: shortText(c.bellCaption, "bellCaption", 40),\n        popCaption: shortText(c.popCaption, "popCaption", 40),\n        fictionalLastWords: fictional\n      }\n    };\n  }\n\n  // src/webview/main.ts\n  var host = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : void 0;\n  var $ = (id) => document.getElementById(id);\n  var canvas = $("stage");\n  canvas.width = STAGE_W;\n  canvas.height = STAGE_H;\n  var ctx = canvas.getContext("2d");\n  var image = ctx.createImageData(STAGE_W, STAGE_H);\n  var card = $("card");\n  var caption = $("caption");\n  var runId = 0;\n  var audio;\n  function draw(theme, kind, t, rgb) {\n    const frame = composeFrame(theme, kind, t);\n    for (let i = 0; i < frame.pixels.length; i++) {\n      const c = rgb.get(frame.pixels[i]) ?? [255, 0, 255];\n      image.data[i * 4] = c[0];\n      image.data[i * 4 + 1] = c[1];\n      image.data[i * 4 + 2] = c[2];\n      image.data[i * 4 + 3] = 255;\n    }\n    ctx.putImageData(image, 0, 0);\n  }\n  function fillCard(scene, theme) {\n    const funeral = scene.kind === "funeral";\n    card.className = `card ${scene.kind}`;\n    $("title").textContent = funeral ? theme.captions.funeralTitle : "";\n    $("name").textContent = funeral ? scene.taskName : theme.captions.resurrectionLine;\n    $("line1").textContent = funeral ? failureLine(scene.failures) : `${scene.taskName} passed`;\n    $("line2").textContent = funeral ? scene.lastWords : "";\n    $("preview").hidden = !scene.preview;\n  }\n  function ensureAudio() {\n    try {\n      audio ?? (audio = new AudioContext());\n      if (audio.state === "suspended") void audio.resume();\n      return audio;\n    } catch {\n      return void 0;\n    }\n  }\n  function bell(ac) {\n    const now = ac.currentTime;\n    const master = ac.createGain();\n    master.gain.value = 0.18;\n    master.connect(ac.destination);\n    for (const p of BELL.partials) {\n      const osc = ac.createOscillator();\n      const g = ac.createGain();\n      osc.frequency.value = BELL.base * p.ratio;\n      g.gain.setValueAtTime(0, now);\n      g.gain.linearRampToValueAtTime(p.gain, now + 4e-3);\n      g.gain.setTargetAtTime(0, now + 4e-3, p.decay / 3);\n      osc.connect(g).connect(master);\n      osc.start(now);\n      osc.stop(now + BELL.seconds);\n    }\n  }\n  function pop(ac) {\n    const now = ac.currentTime;\n    const len = Math.floor(ac.sampleRate * 0.08);\n    const buf = ac.createBuffer(1, len, ac.sampleRate);\n    const d = buf.getChannelData(0);\n    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 5));\n    const noise = ac.createBufferSource();\n    noise.buffer = buf;\n    const ng = ac.createGain();\n    ng.gain.value = 0.5;\n    noise.connect(ng).connect(ac.destination);\n    noise.start(now);\n    const osc = ac.createOscillator();\n    const g = ac.createGain();\n    osc.frequency.setValueAtTime(POP.from, now);\n    osc.frequency.exponentialRampToValueAtTime(POP.to, now + 0.35);\n    g.gain.setValueAtTime(0.25, now);\n    g.gain.setTargetAtTime(0, now, 0.18 / 3);\n    osc.connect(g).connect(ac.destination);\n    osc.start(now);\n    osc.stop(now + POP.seconds);\n  }\n  function speak(text) {\n    try {\n      if (!("speechSynthesis" in window)) return;\n      const u = new SpeechSynthesisUtterance(text.replace(/[\u2019\u2018]/g, "\'"));\n      u.rate = 1.05;\n      speechSynthesis.speak(u);\n    } catch {\n    }\n  }\n  function play(msg) {\n    const id = ++runId;\n    let theme = getTheme(msg.theme);\n    if (msg.themeData) {\n      try {\n        theme = validateTheme(msg.themeData);\n      } catch {\n      }\n    }\n    const rgb = new Map(Object.entries(theme.palette).map(([k, hex]) => [k, hexToRgb(hex)]));\n    const tl = timeline(msg.scene.kind, theme);\n    const reduced = msg.reducedMotion === "on" || msg.reducedMotion === "auto" && matchMedia("(prefers-reduced-motion: reduce)").matches;\n    document.body.classList.toggle("reduced", reduced);\n    card.classList.remove("shown");\n    caption.textContent = "";\n    fillCard(msg.scene, theme);\n    const ac = msg.mute ? void 0 : ensureAudio();\n    const fire = (sound) => {\n      if (sound === "voice") {\n        if (msg.voice && !msg.mute) speak(theme.captions.resurrectionLine);\n      } else if (ac) {\n        if (sound === "bell") bell(ac);\n        else pop(ac);\n      }\n    };\n    host?.postMessage({ type: "played", kind: msg.scene.kind, audio: msg.mute ? "muted" : ac ? ac.state : "unavailable", reduced });\n    if (reduced) {\n      draw(theme, msg.scene.kind, tl.durationMs, rgb);\n      caption.textContent = tl.captions.map((c) => c.text).join("  ");\n      card.classList.add("shown");\n      tl.sounds.forEach((s) => fire(s.sound));\n      return;\n    }\n    const start = performance.now();\n    const pending = [...tl.sounds];\n    const tick = () => {\n      if (id !== runId) return;\n      const t = Math.min(performance.now() - start, tl.durationMs);\n      draw(theme, msg.scene.kind, t, rgb);\n      caption.textContent = tl.captions.find((c) => t >= c.from && t < c.to)?.text ?? "";\n      if (t >= tl.cardAt) card.classList.add("shown");\n      while (pending.length && pending[0].at <= t) fire(pending.shift().sound);\n      if (t < tl.durationMs) requestAnimationFrame(tick);\n    };\n    requestAnimationFrame(tick);\n  }\n  window.addEventListener("message", (e) => {\n    if (e.data?.type === "play") play(e.data);\n  });\n  $("dismiss").addEventListener("click", () => host ? host.postMessage({ type: "dismiss" }) : window.close());\n  window.addEventListener("keydown", (e) => {\n    if (e.key === "Escape") host ? host.postMessage({ type: "dismiss" }) : window.close();\n  });\n  var embedded = document.getElementById("scene-data");\n  if (embedded?.textContent) {\n    play(JSON.parse(embedded.textContent));\n  } else {\n    host?.postMessage({ type: "ready" });\n  }\n})();\n')}</script>
</body></html>`;
}
var APP_BROWSERS = {
  darwin: ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium", "Arc"],
  linux: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"]
};
function detached(cmd, args) {
  const child = (0, import_node_child_process2.spawn)(cmd, args, { stdio: "ignore", detached: true });
  child.on("error", () => {
  });
  child.unref();
}
function onPath(cmd) {
  return (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":").some((d) => d && (0, import_node_fs4.existsSync)((0, import_node_path4.join)(d, cmd)));
}
function openWindow(file) {
  const url = (0, import_node_url.pathToFileURL)(file).href;
  const size = "--window-size=900,780";
  if (process.platform === "darwin") {
    const app = APP_BROWSERS.darwin.find((a) => (0, import_node_fs4.existsSync)(`/Applications/${a}.app`));
    if (app) detached("open", ["-na", app, "--args", `--app=${url}`, size]);
    else detached("open", [file]);
  } else if (process.platform === "win32") {
    detached("cmd", ["/c", "start", '""', `"${file}"`]);
  } else {
    const bin = APP_BROWSERS.linux.find(onPath);
    if (bin) detached(bin, [`--app=${url}`, size]);
    else detached("xdg-open", [file]);
  }
}
function showWindow(scene, theme, o) {
  (0, import_node_fs4.mkdirSync)(paths().cacheDir, { recursive: true });
  const file = (0, import_node_path4.join)(paths().cacheDir, `stage-${scene.kind}.html`);
  (0, import_node_fs4.writeFileSync)(file, stageHtml(scene, theme, o.reducedMotion));
  if (o.open !== false) openWindow(file);
  if (!o.mute) {
    const lag = 700;
    for (const cue of timeline(scene.kind, theme).sounds) {
      if (cue.sound === "voice" && !o.voice) continue;
      detached(o.selfInvoke[0], [...o.selfInvoke.slice(1), "_sfx", cue.sound, String(o.reducedMotion ? lag : cue.at + lag)]);
    }
  }
  return file;
}

// src/cli/pack.ts
var import_node_crypto = require("node:crypto");
var import_node_fs5 = require("node:fs");
var import_node_path5 = require("node:path");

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

// src/cli/pack.ts
var OFFICIAL_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAaYhFkvGX4G2KkX7uANjNq8CfgvnQhGOkg+QoxkoRdyw=
-----END PUBLIC KEY-----`;
var FORMAT = "build-funeral-pack";
function readPack(text, publicKeyPem = OFFICIAL_KEY) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("not a Build Funeral theme pack");
  }
  if (file?.format !== FORMAT || file.version !== 1 || typeof file.payload !== "string" || typeof file.signature !== "string") {
    throw new Error("not a Build Funeral theme pack");
  }
  const ok = (0, import_node_crypto.verify)(null, Buffer.from(file.payload), (0, import_node_crypto.createPublicKey)(publicKeyPem), Buffer.from(file.signature, "base64"));
  if (!ok) throw new Error("this pack is not an official Build Funeral pack (signature check failed)");
  const p = JSON.parse(file.payload);
  if (typeof p.id !== "string" || typeof p.name !== "string" || !Array.isArray(p.themes) || p.themes.length === 0) {
    throw new Error("pack is empty or malformed");
  }
  return { id: p.id, name: p.name, version: String(p.version ?? "1"), themes: p.themes.map(validateTheme) };
}
function themesDir() {
  return (0, import_node_path5.join)(paths().configFile, "..", "themes");
}
function installPack(file) {
  const pack = readPack((0, import_node_fs5.readFileSync)(file, "utf8"));
  (0, import_node_fs5.mkdirSync)(themesDir(), { recursive: true });
  (0, import_node_fs5.copyFileSync)(file, (0, import_node_path5.join)(themesDir(), `${pack.id}.bfpack`));
  pack.themes.forEach(registerTheme);
  return pack;
}
function removePack(id) {
  const f = (0, import_node_path5.join)(themesDir(), `${(0, import_node_path5.basename)(id)}.bfpack`);
  if (!(0, import_node_fs5.existsSync)(f)) return false;
  (0, import_node_fs5.rmSync)(f);
  return true;
}
function loadInstalledPacks() {
  const dir = themesDir();
  if (!(0, import_node_fs5.existsSync)(dir)) return [];
  const packs = [];
  for (const f of (0, import_node_fs5.readdirSync)(dir)) {
    if (!f.endsWith(".bfpack")) continue;
    try {
      const pack = readPack((0, import_node_fs5.readFileSync)((0, import_node_path5.join)(dir, f), "utf8"));
      pack.themes.forEach(registerTheme);
      packs.push(pack);
    } catch {
    }
  }
  return packs;
}

// src/core/font.ts
var G = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  " ": "00000 00000 00000 00000 00000 00000 00000",
  "-": "00000 00000 00000 11111 00000 00000 00000",
  ".": "00000 00000 00000 00000 00000 01100 01100",
  ",": "00000 00000 00000 00000 01100 00100 01000",
  "'": "00100 00100 01000 00000 00000 00000 00000",
  '"': "01010 01010 00000 00000 00000 00000 00000",
  ":": "00000 01100 01100 00000 01100 01100 00000",
  "!": "00100 00100 00100 00100 00100 00000 00100",
  "?": "01110 10001 00001 00010 00100 00000 00100",
  "/": "00001 00010 00010 00100 01000 01000 10000",
  "_": "00000 00000 00000 00000 00000 00000 11111",
  "(": "00010 00100 01000 01000 01000 00100 00010",
  ")": "01000 00100 00010 00010 00010 00100 01000",
  "=": "00000 00000 11111 00000 11111 00000 00000",
  "+": "00000 00100 00100 11111 00100 00100 00000",
  "*": "00000 10101 01110 11111 01110 10101 00000",
  "@": "01110 10001 10111 10101 10111 10000 01110",
  "#": "01010 11111 01010 01010 01010 11111 01010",
  "&": "01100 10010 10100 01000 10101 10010 01101",
  ">": "01000 00100 00010 00001 00010 00100 01000",
  "<": "00010 00100 01000 10000 01000 00100 00010"
};
var GLYPH_W = 5;
var GLYPH_H = 7;
function glyph(ch) {
  const c = ch.toUpperCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, "-");
  return (G[c] ?? G["?"]).split(" ");
}
function textWidth(text) {
  return text.length === 0 ? 0 : text.length * (GLYPH_W + 1) - 1;
}

// src/core/gif.ts
var ByteWriter = class {
  chunks = [];
  byte(b) {
    this.chunks.push(b & 255);
  }
  word(w) {
    this.byte(w);
    this.byte(w >> 8);
  }
  bytes(bs) {
    for (let i = 0; i < bs.length; i++) this.chunks.push(bs[i]);
  }
  str(s) {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i));
  }
  result() {
    return Uint8Array.from(this.chunks);
  }
};
function lzwEncode(indices, minCodeSize) {
  const out = [];
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let maxCode = (1 << codeSize) - 1;
  let next = eoi + 1;
  let clearFlag = false;
  let acc = 0;
  let bits = 0;
  const dict = /* @__PURE__ */ new Map();
  const emit = (code) => {
    acc |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(acc & 255);
      acc >>>= 8;
      bits -= 8;
    }
    if (next > maxCode || clearFlag) {
      if (clearFlag) {
        codeSize = minCodeSize + 1;
        maxCode = (1 << codeSize) - 1;
        clearFlag = false;
      } else {
        codeSize++;
        maxCode = codeSize === 12 ? 4096 : (1 << codeSize) - 1;
      }
    }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const found = dict.get(key);
    if (found !== void 0) {
      prefix = found;
      continue;
    }
    emit(prefix);
    prefix = k;
    if (next < 4096) {
      dict.set(key, next++);
    } else {
      dict.clear();
      next = eoi + 1;
      clearFlag = true;
      emit(clear);
    }
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(acc & 255);
  return Uint8Array.from(out);
}
function encodeGif(width, height, palette, frames) {
  let sizeBits = 1;
  while (1 << sizeBits + 1 < palette.length) sizeBits++;
  const tableSize = 1 << sizeBits + 1;
  const minCodeSize = Math.max(2, sizeBits + 1);
  const w = new ByteWriter();
  w.str("GIF89a");
  w.word(width);
  w.word(height);
  w.byte(128 | 7 << 4 | sizeBits);
  w.byte(0);
  w.byte(0);
  for (let i = 0; i < tableSize; i++) w.bytes(palette[i] ?? [0, 0, 0]);
  w.bytes([33, 255, 11]);
  w.str("NETSCAPE2.0");
  w.bytes([3, 1, 0, 0, 0]);
  for (const f of frames) {
    w.bytes([33, 249, 4, 4]);
    w.word(Math.max(2, Math.round(f.delayMs / 10)));
    w.bytes([0, 0]);
    w.byte(44);
    w.word(0);
    w.word(0);
    w.word(width);
    w.word(height);
    w.byte(0);
    w.byte(minCodeSize);
    const data = lzwEncode(f.indices, minCodeSize);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      w.byte(n);
      w.bytes(data.subarray(i, i + n));
    }
    w.byte(0);
  }
  w.byte(59);
  return w.result();
}

// src/core/sharegif.ts
var SCALE = 6;
var PAD = 8;
var TEXT_H = 124;
var STEP_MS = 80;
var EXTRA = { __bg: "#07060f", __card: "#13111f", __ink: "#f5f1e6", __gold: "#e8c547", __muted: "#9a98b8" };
function renderShareGif(theme, scenes, holdMs = 2200) {
  const colors = { ...theme.palette, ...EXTRA };
  const keys = Object.keys(colors);
  const index = new Map(keys.map((k, i) => [k, i]));
  const palette = keys.map((k) => hexToRgb(colors[k]));
  const W = STAGE_W * SCALE;
  const H = STAGE_H * SCALE + TEXT_H;
  const frames = [];
  for (const scene of scenes) {
    const tl = timeline(scene.kind, theme);
    for (let t = 0; t <= tl.durationMs; t += STEP_MS) {
      const buf = new Uint8Array(W * H).fill(index.get("__bg"));
      const f = composeFrame(theme, scene.kind, t);
      for (let y = 0; y < STAGE_H * SCALE; y++) {
        const row = Math.floor(y / SCALE) * STAGE_W;
        for (let x = 0; x < W; x++) buf[y * W + x] = index.get(f.pixels[row + Math.floor(x / SCALE)]);
      }
      const caption = tl.captions.find((c) => t >= c.from && t < c.to)?.text;
      if (t >= tl.cardAt) drawCard(buf, W, STAGE_H * SCALE, scene, theme, index);
      else if (caption) drawLines(buf, W, STAGE_H * SCALE + 46, [[caption.replace(/[[\]]/g, "").trim(), 2, "__muted"]], index);
      const last = t + STEP_MS > tl.durationMs;
      frames.push({ indices: buf, delayMs: last ? holdMs : STEP_MS });
    }
  }
  return encodeGif(W, H, palette, frames);
}
function fit(text, scale, maxW) {
  const maxChars = Math.floor((maxW + scale) / ((GLYPH_W + 1) * scale));
  return text.length > maxChars ? text.slice(0, Math.max(1, maxChars - 1)) + "." : text;
}
function bigScale(text, maxW) {
  return textWidth(text) * 3 <= maxW ? 3 : 2;
}
function drawCard(buf, W, top, scene, theme, index) {
  const card = index.get("__card");
  for (let y = top + 8; y < top + TEXT_H - 6; y++) for (let x = PAD; x < W - PAD; x++) buf[y * W + x] = card;
  const name = scene.taskName.toUpperCase();
  const maxW = W - PAD * 3;
  const nameScale = bigScale(name, maxW);
  const lines = scene.kind === "funeral" ? [
    [theme.captions.funeralTitle, 2, "__gold"],
    [fit(name, nameScale, maxW), nameScale, "__ink"],
    [fit(failureLine(scene.failures), 2, maxW), 2, "__ink"],
    [fit(scene.lastWords, 2, maxW), 2, "__muted"]
  ] : [
    [fit(theme.captions.resurrectionLine, bigScale(theme.captions.resurrectionLine, maxW), maxW), bigScale(theme.captions.resurrectionLine, maxW), "__gold"],
    [fit(`${scene.taskName} passed`, 2, maxW), 2, "__ink"]
  ];
  drawLines(buf, W, top + 18, lines, index);
}
function drawLines(buf, W, top, lines, index) {
  let y = top;
  for (const [text, s, color] of lines) {
    const c = index.get(color);
    let x = Math.floor((W - textWidth(text) * s) / 2);
    for (const ch of text) {
      const g = glyph(ch);
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (g[gy][gx] !== "1") continue;
          for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
            const px = x + gx * s + dx;
            const py = y + gy * s + dy;
            if (px >= 0 && px < W && py >= 0) buf[py * W + px] = c;
          }
        }
      }
      x += (GLYPH_W + 1) * s;
    }
    y += GLYPH_H * s + 7;
  }
}

// src/cli/app.ts
var import_node_fs6 = require("node:fs");
var import_node_path7 = require("node:path");
var import_node_fs7 = require("node:fs");
var import_node_path8 = require("node:path");
var VERSION = true ? "0.2.0" : "dev";
var HELP = `Build Funeral ${VERSION}: a tiny funeral when your build fails ${"3"} times in a row.

  funeral -- <command\u2026>        run a command and watch it (any editor, any terminal)
  funeral install <agent>      watch an AI agent's commands: ${AGENTS.join(", ")}
  funeral agent <agent>        (used by agent hooks) read a hook payload on stdin
  funeral init <zsh|bash|fish> print a shell hook that watches build commands automatically
  funeral setup                show how to install the hook for your shell
  funeral preview [funeral|resurrection] [--window]
  funeral gif [funeral|resurrection] [--name "npm test"] [-o out.gif]
                               export a shareable GIF (both scenes by default)
  funeral theme                list themes (official packs show up here once added)
  funeral theme add <file.bfpack> | use <id> | remove <pack-id>
  funeral watch <prefix>       watch commands starting with <prefix> (hook mode)
  funeral unwatch <prefix>
  funeral list                 watched prefixes and open streaks
  funeral threshold <n>        failures before the funeral (default 3, min 1)
  funeral mute | unmute
  funeral voice <on|off>       let the priest say his line with the system voice
  funeral motion <on|off>      off = reduced motion (final frame only)
  funeral reset                clear streaks

Exit codes pass through unchanged. Ctrl-C (130) and SIGTERM (143) don't count.
Enjoying it? Buy the priest a coffee: https://ko-fi.com/agababa`;
var INTERRUPTED = /* @__PURE__ */ new Set([130, 143]);
var selfInvoke = () => [process.execPath, process.argv[1]];
async function present(scene, cfg, display = "terminal") {
  const forced = process.env.BUILD_FUNERAL_DISPLAY;
  if ((forced ?? display) === "window") {
    showWindow(scene, getTheme(cfg.theme), {
      mute: cfg.mute,
      voice: cfg.voice,
      reducedMotion: cfg.reducedMotion,
      selfInvoke: selfInvoke(),
      open: process.env.BUILD_FUNERAL_NO_OPEN !== "1"
    });
    return;
  }
  await renderScene(scene, {
    out: process.stderr,
    theme: getTheme(cfg.theme),
    mute: cfg.mute,
    voice: cfg.voice,
    reducedMotion: cfg.reducedMotion || process.env.BUILD_FUNERAL_REDUCED_MOTION === "1",
    force: process.env.BUILD_FUNERAL_FORCE_TTY === "1"
  });
}
function recordOutcome(cmd, exitCode, cfg = loadConfig(), cwd = process.cwd(), match) {
  const tracker = new StreakTracker(cfg.threshold, loadStreaks());
  let scene;
  const controller = new FuneralController(tracker, { show: (s) => {
    scene = s;
  } }, () => true, {
    theme: getTheme(cfg.theme),
    lastWords: () => cfg.lastWords
  });
  let code = exitCode != null && INTERRUPTED.has(exitCode) ? void 0 : exitCode;
  if (match?.piped && code === 0) code = void 0;
  const identity = match ? { key: streakKey(cwd, match.pattern), name: match.segment } : { key: streakKey(cwd, cmd), name: normalizeCommand(cmd) };
  controller.onTaskEnded(identity, code);
  saveStreaks(tracker.toJSON());
  return scene;
}
function runWrapped(argv) {
  const useShell = argv.length === 1 && /\s/.test(argv[0]);
  const child = useShell ? (0, import_node_child_process3.spawn)(argv[0], { stdio: "inherit", shell: true }) : (0, import_node_child_process3.spawn)(argv[0], argv.slice(1), { stdio: "inherit", shell: process.platform === "win32" });
  const ignore = () => {
  };
  process.on("SIGINT", ignore);
  return new Promise((resolve2) => {
    child.on("error", (err) => {
      process.stderr.write(`funeral: ${err.message}
`);
      resolve2({ code: 127, signal: null });
    });
    child.on("exit", (code, signal) => {
      process.removeListener("SIGINT", ignore);
      resolve2({ code, signal });
    });
  });
}
var SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15 };
async function main(args) {
  const [cmd, ...rest] = args;
  loadInstalledPacks();
  const cfg = loadConfig();
  const themeFlag = rest.indexOf("--theme");
  if (themeFlag >= 0 && rest[themeFlag + 1]) cfg.theme = rest[themeFlag + 1];
  const save = (patch, msg) => {
    saveConfig({ ...cfg, ...patch });
    console.log(msg);
    return 0;
  };
  switch (cmd) {
    case void 0:
    case "-h":
    case "--help":
    case "help":
      console.log(HELP);
      return 0;
    case "-v":
    case "--version":
      console.log(VERSION);
      return 0;
    case "init": {
      const shell = rest[0] ?? (0, import_node_path6.basename)(process.env.SHELL ?? "zsh");
      process.stdout.write(hookScript(shell, [process.execPath, process.argv[1]], paths().marker));
      return 0;
    }
    case "setup": {
      const shell = (0, import_node_path6.basename)(process.env.SHELL ?? "zsh");
      const rc = shell === "fish" ? "~/.config/fish/config.fish" : shell === "bash" ? "~/.bashrc" : "~/.zshrc";
      const line = shell === "fish" ? "funeral init fish | source" : `eval "$(funeral init ${shell})"`;
      console.log(`Add this line to ${rc}, then open a new terminal:

  ${line}

Watched prefixes: funeral list. Try it now: funeral preview`);
      return 0;
    }
    case "hook": {
      const [codeArg, ...words] = rest;
      const line = words.join(" ");
      const match = line ? matchWatched(line, cfg.watch) : void 0;
      if (!match) return 0;
      const n = Number(codeArg);
      const scene = recordOutcome(line, Number.isInteger(n) ? n : void 0, cfg, process.cwd(), match);
      if (scene) await present(scene, cfg);
      return 0;
    }
    case "preview": {
      const kind = rest.includes("resurrection") || rest.includes("res") ? "resurrection" : "funeral";
      const c = new FuneralController(new StreakTracker(cfg.threshold), { show: () => {
      } }, () => true, { theme: getTheme(cfg.theme), lastWords: () => cfg.lastWords });
      await present(c.preview(kind), cfg, rest.includes("--window") ? "window" : "terminal");
      return 0;
    }
    case "gif": {
      const flag = (f) => {
        const i = rest.indexOf(f);
        return i >= 0 ? rest[i + 1] : void 0;
      };
      const name = flag("--name") ?? "npm run build";
      const out = (0, import_node_path7.resolve)(flag("-o") ?? flag("--out") ?? "build-funeral.gif");
      const theme = getTheme(cfg.theme);
      const c = new FuneralController(new StreakTracker(cfg.threshold), { show: () => {
      } }, () => true, { theme, lastWords: () => cfg.lastWords });
      const pick = (k) => ({ ...c.preview(k), taskName: name, preview: false });
      const kinds = rest.includes("funeral") ? ["funeral"] : rest.includes("resurrection") ? ["resurrection"] : ["funeral", "resurrection"];
      (0, import_node_fs6.writeFileSync)(out, renderShareGif(theme, kinds.map(pick)));
      console.log(`Saved ${out}`);
      return 0;
    }
    case "agent": {
      const agent = rest[0] ?? "claude";
      try {
        const raw = await readStdin();
        if (rest.includes("--log") || process.env.BUILD_FUNERAL_LOG === "1") {
          (0, import_node_fs7.mkdirSync)(paths().cacheDir, { recursive: true });
          (0, import_node_fs7.appendFileSync)((0, import_node_path8.join)(paths().cacheDir, `agent-${agent}.log`), raw.trim() + "\n");
        }
        const ev = parseAgentPayload(agent, raw);
        const match = ev ? matchWatched(ev.command, cfg.watch) : void 0;
        if (!ev || !match) return 0;
        const scene = recordOutcome(ev.command, ev.exitCode, cfg, ev.cwd ?? process.cwd(), match);
        if (!scene) return 0;
        await present(scene, cfg, "window");
        if (agent === "claude") {
          const theme = getTheme(cfg.theme);
          const msg = scene.kind === "funeral" ? `\u26B0\uFE0F  ${theme.captions.funeralTitle} ${scene.taskName} \xB7 ${scene.failures} consecutive failures \xB7 ${scene.lastWords}` : `\u271D\uFE0F  ${theme.captions.resurrectionLine} ${scene.taskName} passed.`;
          process.stdout.write(JSON.stringify({ systemMessage: msg }) + "\n");
        }
      } catch {
      }
      return 0;
    }
    case "install": {
      if (!rest[0]) {
        console.error(`usage: funeral install <${AGENTS.join("|")}>`);
        return 2;
      }
      const { file, note } = installAgent(rest[0], selfInvoke());
      console.log(`Hooked ${rest[0]} \u2192 ${file}
${note}
Try it: funeral preview --window`);
      return 0;
    }
    case "_sfx": {
      const cue = rest[0] === "pop" ? "pop" : rest[0] === "voice" ? "voice" : "bell";
      await new Promise((r) => setTimeout(r, Math.max(0, Number(rest[1]) || 0)));
      playCue(cue, getTheme(cfg.theme), process.stderr);
      return 0;
    }
    case "theme":
    case "themes": {
      const [sub, arg] = rest;
      if (sub === "add" || sub === "install") {
        if (!arg) {
          console.error("usage: funeral theme add <file.bfpack>");
          return 2;
        }
        try {
          const pack = installPack(arg);
          console.log(`Installed ${pack.name}: ${pack.themes.map((t) => t.id).join(", ")}
Use one: funeral theme use ${pack.themes[0].id}`);
          return 0;
        } catch (e) {
          console.error(`funeral: ${e.message}`);
          return 1;
        }
      }
      if (sub === "use") {
        const t = listThemes().find((x) => x.id === arg);
        if (!t) {
          console.error(`No theme "${arg}". Installed: ${listThemes().map((x) => x.id).join(", ")}`);
          return 1;
        }
        return save({ theme: t.id }, `Now using ${t.name}. Try: funeral preview`);
      }
      if (sub === "remove") {
        if (!arg || !removePack(arg)) {
          console.error(`No installed pack "${arg}".`);
          return 1;
        }
        if (!listThemes().some((t) => t.id === cfg.theme)) saveConfig({ ...cfg, theme: "priest" });
        console.log(`Removed ${arg}.`);
        return 0;
      }
      for (const t of listThemes()) console.log(`${t.id === getTheme(cfg.theme).id ? "\u25CF" : "\u25CB"} ${t.id.padEnd(18)} ${t.name}`);
      return 0;
    }
    case "watch":
      if (!rest.length) {
        console.error("usage: funeral watch <command prefix>");
        return 2;
      }
      return save({ watch: [.../* @__PURE__ */ new Set([...cfg.watch, rest.join(" ")])] }, `Watching: ${rest.join(" ")}`);
    case "unwatch":
      return save({ watch: cfg.watch.filter((w) => w !== rest.join(" ")) }, `Stopped watching: ${rest.join(" ")}`);
    case "list": {
      console.log(`Threshold ${cfg.threshold} \xB7 ${cfg.mute ? "muted" : "sound on"} \xB7 voice ${cfg.voice ? "on" : "off"}`);
      console.log(`
Watched by the shell hook:
  ${cfg.watch.join("\n  ")}`);
      const open = Object.entries(loadStreaks());
      console.log(open.length ? `
Open streaks:
${open.map(([k, s]) => `  ${s.buried ? "\u26B0 " : "  "}${s.failures}\xD7 ${k}`).join("\n")}` : "\nNo open streaks. Everything is alive.");
      return 0;
    }
    case "threshold": {
      const n = Math.floor(Number(rest[0]));
      if (!Number.isFinite(n) || n < 1) {
        console.error("threshold must be a whole number \u2265 1");
        return 2;
      }
      return save({ threshold: n }, `Funeral after ${n} consecutive failure${n === 1 ? "" : "s"}.`);
    }
    case "mute":
      return save({ mute: true }, "Muted. Captions still show.");
    case "unmute":
      return save({ mute: false }, "Sound on.");
    case "voice":
      return save({ voice: rest[0] !== "off" }, `Voice ${rest[0] !== "off" ? "on" : "off"}.`);
    case "motion":
      return save({ reducedMotion: rest[0] === "off" }, `Motion ${rest[0] === "off" ? "reduced" : "on"}.`);
    case "reset":
      saveStreaks({});
      console.log("All streaks cleared.");
      return 0;
    default: {
      const argv = cmd === "--" ? rest : args;
      if (!argv.length) {
        console.error("usage: funeral -- <command\u2026>");
        return 2;
      }
      const { code, signal } = await runWrapped(argv);
      const scene = recordOutcome(argv.join(" "), signal ? void 0 : code, cfg);
      if (scene) await present(scene, cfg);
      return code ?? 128 + (signal ? SIGNALS[signal] ?? 1 : 1);
    }
  }
}

// src/cli/bin.ts
main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`funeral: ${err?.message ?? err}
`);
    process.exit(1);
  }
);

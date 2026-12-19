/**
 * The cutscene page. Runs in two hosts:
 *  - a VS Code webview (messages from the extension), and
 *  - a standalone window the CLI opens for AI-agent hooks (scene embedded as JSON).
 * Everything user-supplied goes in via textContent, never innerHTML.
 */
import { composeFrame, hexToRgb, STAGE_H, STAGE_W, timeline, type Timeline } from '../core/scene.ts';
import { failureLine, type SceneRequest } from '../core/controller.ts';
import { BELL, POP } from '../core/sound.ts';
import { getTheme } from '../core/themes/priest.ts';
import type { Theme } from '../core/themes/theme.ts';
import { validateTheme } from '../core/themes/validate.ts';

export interface PlayMessage {
  type: 'play';
  scene: SceneRequest;
  theme: string;
  /** Full theme data for themes the page doesn't bundle (official packs). */
  themeData?: unknown;
  mute: boolean;
  voice: boolean;
  reducedMotion: 'on' | 'off' | 'auto';
}

interface VsCodeApi { postMessage(msg: unknown): void }
declare function acquireVsCodeApi(): VsCodeApi;

const host: VsCodeApi | undefined = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : undefined;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('stage');
canvas.width = STAGE_W;
canvas.height = STAGE_H;
const ctx = canvas.getContext('2d')!;
const image = ctx.createImageData(STAGE_W, STAGE_H);
const card = $('card');
const caption = $('caption');

let runId = 0;
let audio: AudioContext | undefined;

function draw(theme: Theme, kind: SceneRequest['kind'], t: number, rgb: Map<string, [number, number, number]>) {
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

function fillCard(scene: SceneRequest, theme: Theme) {
  const funeral = scene.kind === 'funeral';
  card.className = `card ${scene.kind}`;
  $('title').textContent = funeral ? theme.captions.funeralTitle : '';
  $('name').textContent = funeral ? scene.taskName : theme.captions.resurrectionLine;
  $('line1').textContent = funeral ? failureLine(scene.failures) : `${scene.taskName} passed`;
  $('line2').textContent = funeral ? scene.lastWords : '';
  $('preview').hidden = !scene.preview;
}

function ensureAudio(): AudioContext | undefined {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    return audio;
  } catch {
    return undefined;
  }
}

function bell(ac: AudioContext) {
  const now = ac.currentTime;
  const master = ac.createGain();
  master.gain.value = 0.18;
  master.connect(ac.destination);
  for (const p of BELL.partials) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.frequency.value = BELL.base * p.ratio;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(p.gain, now + 0.004);
    g.gain.setTargetAtTime(0, now + 0.004, p.decay / 3);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + BELL.seconds);
  }
}

function pop(ac: AudioContext) {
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

function speak(text: string) {
  try {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[’‘]/g, "'"));
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {
    /* optional */
  }
}

function play(msg: PlayMessage) {
  const id = ++runId;
  let theme = getTheme(msg.theme);
  if (msg.themeData) {
    try { theme = validateTheme(msg.themeData); } catch { /* fall back to the built-in */ }
  }
  const rgb = new Map(Object.entries(theme.palette).map(([k, hex]) => [k, hexToRgb(hex)] as const));
  const tl: Timeline = timeline(msg.scene.kind, theme);
  const reduced = msg.reducedMotion === 'on'
    || (msg.reducedMotion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  document.body.classList.toggle('reduced', reduced);
  card.classList.remove('shown');
  caption.textContent = '';
  fillCard(msg.scene, theme);

  const ac = msg.mute ? undefined : ensureAudio();
  const fire = (sound: string) => {
    if (sound === 'voice') {
      if (msg.voice && !msg.mute) speak(theme.captions.resurrectionLine);
    } else if (ac) {
      if (sound === 'bell') bell(ac);
      else pop(ac);
    }
  };
  host?.postMessage({ type: 'played', kind: msg.scene.kind, audio: msg.mute ? 'muted' : ac ? ac.state : 'unavailable', reduced });

  if (reduced) {
    draw(theme, msg.scene.kind, tl.durationMs, rgb);
    caption.textContent = tl.captions.map((c) => c.text).join('  ');
    card.classList.add('shown');
    tl.sounds.forEach((s) => fire(s.sound));
    return;
  }

  const start = performance.now();
  const pending = [...tl.sounds];
  const tick = () => {
    if (id !== runId) return;
    const t = Math.min(performance.now() - start, tl.durationMs);
    draw(theme, msg.scene.kind, t, rgb);
    caption.textContent = tl.captions.find((c) => t >= c.from && t < c.to)?.text ?? '';
    if (t >= tl.cardAt) card.classList.add('shown');
    while (pending.length && pending[0].at <= t) fire(pending.shift()!.sound);
    if (t < tl.durationMs) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

window.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'play') play(e.data as PlayMessage);
});
$('dismiss').addEventListener('click', () => (host ? host.postMessage({ type: 'dismiss' }) : window.close()));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') host ? host.postMessage({ type: 'dismiss' }) : window.close();
});

const embedded = document.getElementById('scene-data');
if (embedded?.textContent) {
  play(JSON.parse(embedded.textContent) as PlayMessage);
} else {
  host?.postMessage({ type: 'ready' });
}

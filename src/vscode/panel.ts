import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import type { SceneRequest } from '../core/controller.ts';
import { timeline } from '../core/scene.ts';
import { getTheme } from '../core/themes/priest.ts';
import { playCue } from '../cli/audio.ts';

export interface PanelSettings {
  theme: string;
  mute: boolean;
  voice: boolean;
  reducedMotion: 'on' | 'off' | 'auto';
}

export interface PlayReport {
  kind: string;
  /** 'muted', or the AudioContext state: 'running' means audio was allowed to play. */
  audio: string;
  reduced: boolean;
}

/** One reusable editor panel. Opens beside the editor without stealing focus. */
export class FuneralPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private ready = false;
  private pending: unknown | undefined;
  readonly reports: PlayReport[] = [];
  /** Sound cues actually fired, in order (for tests and debugging). */
  readonly cues: string[] = [];
  private timers: ReturnType<typeof setTimeout>[] = [];
  private readonly extensionUri: vscode.Uri;
  private readonly settings: () => PanelSettings;

  constructor(extensionUri: vscode.Uri, settings: () => PanelSettings) {
    this.extensionUri = extensionUri;
    this.settings = settings;
  }

  get visible(): boolean {
    return !!this.panel?.visible;
  }

  show(scene: SceneRequest) {
    const settings = this.settings();
    // Webviews may not start audio without a click in the panel, so the
    // webview stays silent and the extension host plays the sound natively.
    const message = { type: 'play', scene, ...settings, themeData: getTheme(settings.theme), mute: true, voice: false, nativeAudio: !settings.mute };
    const fresh = !this.panel;
    if (!this.panel) {
      const media = vscode.Uri.joinPath(this.extensionUri, 'media');
      this.panel = vscode.window.createWebviewPanel(
        'buildFuneral',
        scene.kind === 'funeral' ? `RIP ${scene.taskName}` : 'It’s alive',
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: true },
      );
      this.panel.iconPath = vscode.Uri.joinPath(media, 'icon.png');
      this.ready = false;
      this.panel.webview.html = this.html(this.panel.webview, media);
      this.panel.webview.onDidReceiveMessage((m: { type: string } & Partial<PlayReport>) => {
        if (m.type === 'ready') {
          this.ready = true;
          if (this.pending) void this.panel?.webview.postMessage(this.pending);
          this.pending = undefined;
        } else if (m.type === 'dismiss') {
          this.panel?.dispose();
        } else if (m.type === 'played') {
          this.reports.push({ kind: String(m.kind), audio: String(m.audio), reduced: !!m.reduced });
        }
      });
      this.panel.onDidDispose(() => {
        this.panel = undefined;
        this.ready = false;
      });
    } else {
      this.panel.title = scene.kind === 'funeral' ? `RIP ${scene.taskName}` : 'It’s alive';
      this.panel.reveal(undefined, true);
    }
    if (this.ready) void this.panel.webview.postMessage(message);
    else this.pending = message;
    this.scheduleSound(scene, settings, fresh ? 350 : 60);
  }

  private scheduleSound(scene: SceneRequest, s: PanelSettings, lag: number) {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (s.mute) return;
    const theme = getTheme(s.theme);
    const sink = { write: () => true } as unknown as NodeJS.WriteStream;
    for (const cue of timeline(scene.kind, theme).sounds) {
      if (cue.sound === 'voice' && !s.voice) continue;
      const at = s.reducedMotion === 'on' ? lag : cue.at + lag;
      this.timers.push(setTimeout(() => { this.cues.push(cue.sound); playCue(cue.sound, theme, sink); }, at));
    }
  }

  private html(webview: vscode.Webview, media: vscode.Uri): string {
    const nonce = randomBytes(16).toString('base64');
    const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'style.css'));
    const js = webview.asWebviewUri(vscode.Uri.joinPath(media, 'main.js'));
    const csp = [
      "default-src 'none'",
      `img-src ${webview.cspSource}`,
      `style-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}'`,
      `media-src ${webview.cspSource}`,
    ].join('; ');
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}"><title>Build Funeral</title></head>
<body>
<button id="dismiss" type="button" title="Dismiss (Esc)">dismiss ✕</button>
<canvas id="stage" role="img" aria-label="Pixel-art funeral scene"></canvas>
<div id="caption" class="caption" aria-live="polite"></div>
<section id="card" class="card" aria-live="polite">
  <div id="title" class="title"></div><div id="name" class="name"></div>
  <div id="line1" class="line"></div><div id="line2" class="line"></div>
  <div id="preview" class="preview" hidden>PREVIEW</div>
</section>
<script nonce="${nonce}" src="${js}"></script>
</body></html>`;
  }

  dispose() {
    this.timers.forEach(clearTimeout);
    this.panel?.dispose();
  }
}

# ⚰️ Build Funeral

When the same build fails **three times in a row**, a pixel-art priest walks in, the bell tolls, the coffin goes into the grave:

    RIP npm run build
    3 consecutive failures
    Last words — exit code 1

![Funeral](docs/frames/funeral-4200.png)

When it finally passes, the coffin bursts open and the priest says: **“Oh shit, it’s alive.”**

![Resurrection](docs/frames/resurrection-1000.png)

It works wherever builds fail:

| Where | How | Status |
|---|---|---|
| **Claude Code** | plugin: hooks on every Bash command Claude runs | ✅ verified hook format |
| **VS Code, Cursor, Windsurf, VSCodium** | extension: tasks + integrated-terminal commands (including agent mode) | ✅ tested in VS Code 1.151 |
| **Any terminal**: zsh, bash, fish (Neovim, Helix, Emacs, Zed, JetBrains, Warp…) | `funeral` CLI with a shell hook, or `funeral -- <cmd>` | ✅ |
| **Codex, Gemini CLI, Cursor agent, Copilot CLI, Windsurf** | `funeral install <agent>` | 🧪 experimental |

Everything runs offline. Funerals never read your code or your build output, only the command and its exit code.

---

## 1. Install

### Claude Code (easiest: two lines, no npm needed)

```
/plugin marketplace add AgaBabaF90/build-funeral
/plugin install build-funeral@build-funeral
```

Restart Claude Code, then type `/build-funeral:preview` to see the joke. From then on, when Claude fails the same build or test 3 times in a row, a little funeral window pops up, the bell rings, and Claude Code shows the epitaph. When Claude fixes it, you get the resurrection. *Requires Node 18+ on your PATH.*

### VS Code / Cursor (`.vsix`)

Download `build-funeral-0.1.0.vsix` from [Releases](https://github.com/AgaBabaF90/build-funeral/releases), then `Extensions` view → `…` menu → **Install from VSIX…**. Or from a terminal:

```bash
code --install-extension build-funeral-0.1.0.vsix
```

(`cursor --install-extension …` works the same way.)

### Terminal, any editor

```bash
npm install -g https://github.com/AgaBabaF90/build-funeral/releases/download/v0.1.0/build-funeral-0.1.0.tgz
```

```bash
funeral setup
```

`funeral setup` prints the one line to add to your `~/.zshrc`, `~/.bashrc` or fish config, for example `eval "$(funeral init zsh)"`. Or skip the hook and wrap any command: `funeral -- npm run build`.

### Other AI agents (experimental)

```bash
funeral install codex      # or: gemini, cursor, copilot, windsurf, claude
```

This adds a hook to that agent's config file and keeps a `.bak-build-funeral` backup. These agents don't document an exit-code field in their hook payloads, so Build Funeral only counts failures it can see for certain and ignores anything ambiguous. To capture real payloads and help make it exact, use `BUILD_FUNERAL_LOG=1`; they land in the state folder as `agent-<name>.log`.

## 2. Choose what to watch

- **VS Code:** run **Build Funeral: Choose Watched Tasks** and pick one or more tasks. The choice is saved per workspace. Build and test commands typed in the integrated terminal are watched automatically (setting `buildFuneral.terminalCommands`).
- **Terminal and agents:** common build and test commands are watched out of the box (`npm run build`, `npm test`, `npx vitest`, `cargo test`, `pytest`, `make`, `go test`…). Use `funeral list` to see them, and `funeral watch "./scripts/ci.sh"` to add your own. Agent-style commands work too: `cd app && npm run build 2>&1 | tail -20` counts as `npm run build`.

## 3. Demo: funeral to resurrection in 10 seconds

Open the `demo/` folder.

- **VS Code:** choose the watched task **Demo Build**. Run it three times (⇧⌘B or *Tasks: Run Build Task*) to get the funeral. Run **Demo: Fix the build**, then **Demo Build** once more: it's alive. **Always Fails** (exit 1) and **Always Passes** (exit 0) are there too.
- **Terminal:** `funeral -- npm run build` three times, then `npm run fix`, then `funeral -- npm run build`. Use `npm run break` to start over.
- **Just look:** use **Build Funeral: Preview Funeral** or **Preview Resurrection** in VS Code, or `funeral preview [resurrection] [--window]` in a terminal. Previews never touch real counters.

## 4. How it decides

- Each task, command or folder has its own streak. Two folders with a task named `build` don't share one.
- A nonzero exit is a failure. Exactly one funeral plays when a streak reaches the threshold (default 3, minimum 1). Failures keep counting after that, but the funeral doesn't replay.
- A success clears the streak. The resurrection plays only if that streak had a funeral. Another task succeeding has no effect.
- Unknown exits have no effect: an undefined exit code, Ctrl-C (130) or SIGTERM (143), a signal kill, or a piped command that "succeeded" (`npm test | tail` exits 0 even when the tests failed).
- VS Code keeps counters for the session. The CLI keeps them in its state file, because every command is a new process.

**Event sources:** VS Code `tasks.onDidEndTaskProcess` and `window.onDidEndTerminalShellExecution`. Claude Code `PostToolUse` and `PostToolUseFailure` on `Bash`. Shell `preexec`/`precmd` hooks (zsh, bash) and `fish_postexec`. The `funeral --` wrapper uses its child's exit status.

### Settings

| VS Code (`buildFuneral.*`) | CLI | Default |
|---|---|---|
| `threshold` | `funeral threshold 3` | 3 |
| `mute` / **Toggle Mute** command | `funeral mute` / `unmute` | sound on |
| `voice` (system TTS says the line) | `funeral voice on` | off |
| `reducedMotion` (`auto` follows `workbench.reduceMotion` and the OS) | `funeral motion off` | auto |
| `lastWords`: `exitCode` or `fictional` | `"lastWords"` in config.json | exitCode |
| `watchTerminalCommands`, `terminalCommands` | `funeral watch` / `unwatch` | on, built-in list |
| **Reset Counters** command | `funeral reset` | |

Captions always show (`[ bell tolls ]`, the epitaph, the priest's line), so the joke still lands with sound off. The CLI keeps its config in `~/.config/build-funeral/` and its state in `~/.local/state/build-funeral/` (`%APPDATA%` and `%LOCALAPPDATA%` on Windows). Set `BUILD_FUNERAL_HOME` to use a different folder.

## 5. Develop and test

```bash
npm install
```

```bash
npm run build
```

```bash
npm test
```

```bash
npm run test:vscode
```

```bash
npm run package
```

```bash
npm run package:cli
```

- `npm run build` bundles the extension, the webview, the CLI and the plugin.
- `npm test` runs the unit and CLI tests: streak rules, agent parsing, shell hooks, and end-to-end wrapper and hook runs.
- `npm run test:vscode` runs the real VS Code end-to-end test on the demo workspace.
- `npm run package` produces `dist/build-funeral-0.1.0.vsix`, and `npm run package:cli` produces `dist/build-funeral-0.1.0.tgz`.
- `npm run frames` exports key frames as PNG to `docs/frames/`.

```
src/core/       streak rules, scene choreography, synthesized sounds, themes   (no editor APIs)
src/cli/        terminal renderer, shell hooks, agent hooks, popup window
src/vscode/     extension + webview panel
src/webview/    the cutscene page (used by VS Code and by the popup window)
plugins/        Claude Code plugin (marketplace manifest in .claude-plugin/)
demo/           demo workspace
```

## 6. Adding characters, captions and sounds

- **Characters:** copy `src/core/themes/priest.ts` to a new file, redraw the same named sprites (rows of palette letters, `.` is transparent), change the palette, and register the theme in `themes`. The choreography in `src/core/scene.ts` places the sprites, so a grim reaper, a wizard or a cat only needs new art. Every renderer (VS Code, the popup window, the terminal) picks it up.
- **Captions:** use `captions` in the theme: title, the resurrection line, sound captions, and the fictional last words.
- **Sounds:** they are synthesized in `src/core/sound.ts`, with partials for the bell and a chirp for the pop. To use recorded audio instead, add files to `media/` and play them from `src/cli/audio.ts`. Document the license in `ASSETS.md`.
- The priest theme is free (`free: true`). Themes are plain data, so paid packs can ship as extra theme files later. See `LAUNCH.md`.

MIT licensed. See `ASSETS.md` for art and sound provenance.

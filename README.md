<div align="center">

# ⚰️ Build Funeral

**When your build fails three times in a row, it gets a funeral.<br>When it finally passes, it comes back from the dead.**

[![CI](https://github.com/AgaBabaF90/build-funeral/actions/workflows/ci.yml/badge.svg)](https://github.com/AgaBabaF90/build-funeral/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/AgaBabaF90/build-funeral?color=e8c547)](https://github.com/AgaBabaF90/build-funeral/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Works offline](https://img.shields.io/badge/network-none-2f6b3a)
[![Support on Ko-fi](https://img.shields.io/badge/Ko--fi-support%20the%20priest-ff5e5b?logo=kofi&logoColor=white)](https://ko-fi.com/agababa)

**Claude Code** · **VS Code** · **Cursor** · **Windsurf** · **any terminal** · **AI coding agents**

<img src="docs/demo.gif" alt="A pixel-art priest holds a funeral for npm run build, then the coffin bursts open: Oh shit, it's alive." width="576">

</div>

When the same build or test fails three times in a row, a pixel-art priest walks in, the bell tolls, the coffin goes into the ground, and you get:

```
RIP npm run build
3 consecutive failures
Last words — exit code 1
```

When it finally passes, the coffin bursts open and the priest says **"Oh shit, it's alive."**

It's most useful when **an AI agent is doing the building**. If Claude Code, Cursor or Codex fails the same build three times, you'll know it's stuck, without reading a single log.

## Try it in 5 seconds

No install needed, just Node 18+:

```bash
npx --allow-git=all github:AgaBabaF90/build-funeral preview
```

```bash
npx --allow-git=all github:AgaBabaF90/build-funeral preview resurrection --window
```

<sub>npm 12+ blocks installs from GitHub unless you pass `--allow-git=all`. Older npm ignores the flag.</sub>

## Install

<table>
<tr><td width="200"><b>🤖 Claude Code</b><br><sub>recommended</sub></td><td>

Run these inside Claude Code:

```
/plugin marketplace add AgaBabaF90/build-funeral
/plugin install build-funeral@build-funeral
```

Then type `/build-funeral:preview` to see it. Whenever Claude fails the same build or test 3 times, a funeral window pops up and Claude Code shows the epitaph. *Needs Node 18+.*

</td></tr>
<tr><td><b>🧩 VS Code · Cursor · Windsurf</b></td><td>

Download **[build-funeral.vsix](https://github.com/AgaBabaF90/build-funeral/releases/latest/download/build-funeral.vsix)**, then open Extensions → `…` → **Install from VSIX…**

Run **Build Funeral: Choose Watched Tasks** to pick your build. Build and test commands in the integrated terminal (including the ones AI agents run there) are watched automatically.

</td></tr>
<tr><td><b>⌨️ Any terminal</b><br><sub>Neovim, JetBrains, Zed, Emacs, Warp…</sub></td><td>

```bash
npm install -g --allow-git=all github:AgaBabaF90/build-funeral
```

```bash
funeral setup
```

`funeral setup` prints one line for your `~/.zshrc`, `~/.bashrc` or fish config. After that, failing builds get buried automatically. You can also wrap any single command: `funeral -- make`.

</td></tr>
<tr><td><b>🧪 Codex · Gemini CLI · Cursor agent · Copilot CLI · Windsurf</b><br><sub>experimental</sub></td><td>

```bash
funeral install codex
```

Replace `codex` with `gemini`, `cursor`, `copilot` or `windsurf`. This adds a hook to that agent's config and keeps a backup. These agents don't document exit codes in their hooks yet, so Build Funeral counts only failures it can be sure about. [Help make them exact →](CONTRIBUTING.md#adding-an-agent-integration)

</td></tr>
</table>

## Add it to your team's repo

**Claude Code.** Commit this to your project's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "build-funeral": { "source": { "source": "github", "repo": "AgaBabaF90/build-funeral" } }
  },
  "enabledPlugins": { "build-funeral@build-funeral": true }
}
```

Each teammate then runs this once in the repo, after trusting the folder:

```bash
claude plugin install build-funeral@build-funeral --scope project
```

## Share your funeral

```bash
funeral gif --name "npm test"
```

This saves `build-funeral.gif`, the full funeral and resurrection with your command on the tombstone card, ready for Slack, Discord or a PR comment.

## Theme packs

The priest is free, forever. More funerals come as **official theme packs**, which plug into every version: Claude Code, VS Code, Cursor and the terminal.

<table><tr><td width="400"><img src="docs/reaper-pack.gif" alt="The Grim Reaper holds a funeral for npm run build" width="384"></td><td>

**💀 Grim Reaper Pack: coming soon**

- **The Grim Reaper:** red eyes, scythe, blood moon. *"Fine. Keep your build."*
- **Neon Reaper:** full synthwave. *"Respawned. Lame."*
- **Intern Reaper:** first day on the job, scythe too big. *"Uh oh. Don't tell my manager."*

</td></tr></table>

Install a pack you bought:

- **Terminal or Claude Code:** `funeral theme add grim-reaper-pack.bfpack`, then `funeral theme use reaper`. In Claude Code you can also type `/build-funeral:theme`.
- **VS Code or Cursor:** run **Build Funeral: Install Theme Pack…**, then **Build Funeral: Choose Theme**.

Packs are digitally signed. Only official packs load, and installing one in the terminal also installs it for Claude Code and VS Code.

## How it decides

- **Three failures in a row** (nonzero exit) of the same command or task in the same folder trigger **one** funeral. Failures 4, 5 and 6 don't replay it.
- **A pass** clears the streak. **The resurrection plays only if there was a funeral.**
- Another command passing doesn't save the dead one, and two folders with the same task are tracked separately.
- **Unknown outcomes are ignored**: Ctrl-C, killed processes, missing exit codes, and piped commands like `npm test | tail`, which "pass" even when the tests failed.
- It understands commands the way AI agents write them, so `cd app && CI=1 npm run build 2>&1 | tail -20` counts as `npm run build`.

## Settings

| | VS Code (`buildFuneral.*`) | Terminal |
|---|---|---|
| Failures before the funeral (min 1) | `threshold` | `funeral threshold 3` |
| Sound | `mute`, or **Toggle Mute** | `funeral mute` / `unmute` |
| Priest speaks with your system voice | `voice` | `funeral voice on` |
| Reduced motion | `reducedMotion` (follows OS by default) | `funeral motion off` |
| Real exit code or a fictional "last words" | `lastWords` | `config.json` |
| Watched terminal commands | `terminalCommands` | `funeral watch` / `unwatch` / `list` |
| Clear all streaks | **Reset Counters** | `funeral reset` |

Captions are always on (`[ bell tolls ]`, the epitaph, the priest's line), so the joke still works with sound off. Run `funeral --help` for everything else.

## Privacy

- **No network, no telemetry, no accounts.** Everything, including the sounds, is generated on your machine.
- Build Funeral sees only a command's text and its exit code. It never reads your source code or build output.
- Task names are always shown as plain text. The webview uses a strict content security policy.

## FAQ

<details><summary><b>Does the shell hook slow down my terminal?</b></summary>

No. After a successful command, the hook checks for one small file and returns. Node starts only after a failure, or while a streak is open.
</details>

<details><summary><b>Windows?</b></summary>

The VS Code extension, the Claude Code plugin, `funeral -- <cmd>`, `npm` script wrapping and `funeral gif` work on Windows. The automatic shell hook is for zsh, bash and fish (macOS, Linux, WSL).
</details>

<details><summary><b>Can I change the threshold to 1, for maximum drama?</b></summary>

Yes: `funeral threshold 1`, or set `buildFuneral.threshold` to 1.
</details>

<details><summary><b>I want a viking funeral / a cat / my company mascot.</b></summary>

Suggest it with the [theme idea template](https://github.com/AgaBabaF90/build-funeral/issues/new?template=theme_idea.yml). The most-requested ideas become the next official packs.
</details>

## Support

Build Funeral is free. If it made you laugh or caught a stuck AI agent, you can [**buy the priest a coffee on Ko-fi ☕**](https://ko-fi.com/agababa). It keeps the funerals coming.

## Contributing

Bug reports, theme ideas and agent integrations are welcome. Setup, architecture and testing are covered in **[CONTRIBUTING.md](CONTRIBUTING.md)**, and there's a demo workspace in [`demo/`](demo/README.md) that takes you from funeral to resurrection in 10 seconds.

## License

The code and the free priest theme are [MIT](LICENSE). Official theme packs are sold separately and aren't covered by the MIT license. All art and sounds are original: see [ASSETS.md](ASSETS.md).

# Contributing

Thanks for wanting to help bury more builds. Bug reports, new themes and agent integrations are all welcome.

## Setup

You need Node 24 to run the tests (they use Node's built-in TypeScript support). The shipped CLI runs on Node 18 and later.

```bash
git clone https://github.com/AgaBabaF90/build-funeral.git
cd build-funeral
npm install
npm run check
```

| Script | What it does |
|---|---|
| `npm run build` | Bundles the extension, webview, CLI and Claude Code plugin with esbuild |
| `npm run check` | Typecheck + all unit and CLI tests |
| `npm run test:vscode` | End-to-end test in a real VS Code window, using the demo workspace |
| `npm run package` | Builds `dist/build-funeral-<version>.vsix` |
| `npm run package:cli` | Builds `dist/build-funeral-<version>.tgz` |
| `npm run gif` | Regenerates `docs/demo.gif` |
| `npm run frames` | Exports key frames as PNG to `docs/frames/` |

To try your changes:
- **Terminal:** `node cli/dist/funeral.js preview`
- **VS Code:** press F5 with this folder open, or run `npm run test:vscode`
- **Claude Code:** `claude --plugin-dir ./plugins/build-funeral`

## How it fits together

```
src/core/        pure logic, shared by every frontend (no editor APIs, no I/O)
  streaks.ts       the rules: count, bury once, resurrect once
  controller.ts    turns task outcomes into scenes
  scene.ts         the cutscene as a function of time → palette pixels
  themes/          art, palette and captions (data only)
  sound.ts         synthesized bell and pop
  gif.ts, font.ts, sharegif.ts   shareable GIF export
src/cli/         the `funeral` command: shell hooks, agent hooks, terminal renderer, popup window
src/vscode/      the VS Code extension and its webview panel
src/webview/     the cutscene page (VS Code panel and popup window both use it)
plugins/         the Claude Code plugin; bin/funeral.js is a build output, committed so installs need no npm
```

Every renderer calls `composeFrame(theme, kind, t)` and paints the palette keys it gets back. That's why the terminal, VS Code, the popup and the GIF all match.

## Adding a theme

1. Copy `src/core/themes/priest.ts` to `src/core/themes/<name>.ts`.
2. Redraw the sprites. Each one is an array of strings, each character is a palette key, and `.` is transparent. Keep roughly the same sizes, because `scene.ts` places sprites by fixed coordinates.
3. Change `palette`, the sky bands and `captions`.
4. Register the theme in `themes`, add its id to the `buildFuneral.theme` enum in `package.json`, and run `npm run frames` to look at the result.
5. Art must be your own work, or come with a license that allows redistribution. Add a row for it in [ASSETS.md](ASSETS.md).

## Adding an agent integration

Agent payloads are parsed in `src/cli/agent.ts`, and `installAgent()` writes the hook config. The main rule: **never guess a success.** If a payload doesn't clearly carry an exit code or a documented success or failure event, return `exitCode: undefined`, which doesn't change the streak. Add a test with a real payload. You can capture real payloads with `BUILD_FUNERAL_LOG=1`.

## Pull requests

- Keep changes focused, and add or update tests.
- Run `npm run check` before pushing. CI runs the same checks on Linux and macOS.
- If you change anything in `src/`, run `npm run build` and commit the updated `plugins/build-funeral/bin/funeral.js`. CI fails if it's stale.

## Releasing (maintainers)

1. Bump `version` in `package.json`, `cli/package.json` and `plugins/build-funeral/.claude-plugin/plugin.json`.
2. Add a section to `CHANGELOG.md`.
3. Commit, then run `git tag vX.Y.Z && git push --tags`. The Release workflow tests, packages and publishes the GitHub release.

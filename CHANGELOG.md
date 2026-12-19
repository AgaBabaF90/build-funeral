# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-19

### Added
- **Official theme packs.** Signed `.bfpack` files add new funerals to every frontend. Only packs signed by the publisher load.
- `funeral theme`, `theme add`, `theme use` and `theme remove`; VS Code commands **Choose Theme** and **Install Theme Pack…**; the Claude Code `/build-funeral:theme` command.
- `--theme <id>` for `preview` and `gif`.

### Changed
- Themes are now official-only; the repository no longer accepts theme art.

## [0.1.0] - 2026-12-19

### Added
- The priest theme: walk-in, bell, coffin lowering, tombstone, and a resurrection with flying lid and dawn sky.
- **Claude Code plugin**: watches every Bash command Claude runs (`PostToolUse` / `PostToolUseFailure`), pops a funeral window and shows the epitaph in Claude Code.
- **VS Code / Cursor extension**: watched tasks, integrated-terminal commands (including AI agent mode), previews, mute, reduced motion.
- **`funeral` CLI**: zsh/bash/fish hooks, `funeral -- <cmd>` wrapper, terminal pixel-art renderer, popup window, synthesized bell.
- `funeral gif` to export a shareable animated GIF.
- Experimental hooks for Codex, Gemini CLI, Cursor agent, Copilot CLI and Windsurf (`funeral install <agent>`).
- Demo workspace with a build you can break and fix.

[0.2.0]: https://github.com/AgaBabaF90/build-funeral/releases/tag/v0.2.0
[0.1.0]: https://github.com/AgaBabaF90/build-funeral/releases/tag/v0.1.0

# Build Funeral demo

**VS Code / Cursor:** open this folder, run *Build Funeral: Choose Watched Tasks*, and pick **Demo Build**.
Run it three times (*Tasks: Run Build Task*, ⇧⌘B). Then run **Demo: Fix the build** and run **Demo Build** once more.

**Terminal (any editor):**

    funeral -- npm run build   # ×3 → funeral
    npm run fix
    funeral -- npm run build   # → it's alive

**AI agent:** with the Claude Code plugin installed, ask Claude: *"run npm run build three times, then run npm run fix, then build again."*

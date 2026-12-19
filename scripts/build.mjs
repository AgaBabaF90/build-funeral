import { build } from 'esbuild';
import { chmodSync, copyFileSync, mkdirSync, readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const common = { bundle: true, minify: false, sourcemap: false, logLevel: 'info', define: { __VERSION__: JSON.stringify(version) } };

await build({ ...common, entryPoints: ['src/webview/main.ts'], outfile: 'media/main.js', platform: 'browser', format: 'iife', target: 'es2020' });
const stage = { __STAGE_JS__: JSON.stringify(readFileSync('media/main.js', 'utf8')), __STAGE_CSS__: JSON.stringify(readFileSync('media/style.css', 'utf8')) };

await Promise.all([
  build({ ...common, entryPoints: ['src/vscode/extension.ts'], outfile: 'dist/extension.js', platform: 'node', format: 'cjs', target: 'node18', external: ['vscode'] }),
  build({ ...common, entryPoints: ['src/cli/bin.ts'], outfile: 'cli/dist/funeral.js', platform: 'node', format: 'cjs', target: 'node18', define: { ...common.define, ...stage }, banner: { js: '#!/usr/bin/env node' } }),
]);
chmodSync('cli/dist/funeral.js', 0o755);
// The Claude Code plugin ships its own copy, so installing it needs no npm.
mkdirSync('plugins/build-funeral/bin', { recursive: true });
copyFileSync('cli/dist/funeral.js', 'plugins/build-funeral/bin/funeral.js');
chmodSync('plugins/build-funeral/bin/funeral.js', 0o755);
for (const f of ['README.md', 'LICENSE']) { try { copyFileSync(f, `cli/${f}`); } catch {} }

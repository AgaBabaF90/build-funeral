import { runTests } from '@vscode/test-electron';
import { cpSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve('.');
const work = mkdtempSync(join(tmpdir(), 'bf-vscode-'));
cpSync(join(root, 'demo'), join(work, 'demo'), { recursive: true });
const mac = '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
await runTests({
  ...(process.env.VSCODE_PATH || existsSync(mac) ? { vscodeExecutablePath: process.env.VSCODE_PATH ?? mac } : {}),
  extensionDevelopmentPath: root,
  extensionTestsPath: join(root, 'test', 'vscode', 'suite.cjs'),
  extensionTestsEnv: { BUILD_FUNERAL_TEST: '1' },
  launchArgs: [join(work, 'demo'), '--disable-extensions', '--user-data-dir', join(work, 'profile'), '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust'],
});

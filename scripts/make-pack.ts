// Maintainers only: builds a signed .bfpack from private theme source, plus shop preview GIFs.
//   node scripts/make-pack.ts <source.mjs> [out-dir]
// Signing key: $BUILD_FUNERAL_SIGNING_KEY or ~/BuildFuneral-Private/signing-key.pem
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { signPack, readPack } from '../src/cli/pack.ts';
import { validateTheme } from '../src/core/themes/validate.ts';
import { renderShareGif } from '../src/core/sharegif.ts';

const [src, outArg] = process.argv.slice(2);
if (!src) throw new Error('usage: node scripts/make-pack.ts <source.mjs> [out-dir]');
const pack = (await import(pathToFileURL(resolve(src)).href)).default;
pack.themes.forEach(validateTheme);
const key = readFileSync(process.env.BUILD_FUNERAL_SIGNING_KEY ?? join(homedir(), 'BuildFuneral-Private', 'signing-key.pem'), 'utf8');
const out = resolve(outArg ?? join(homedir(), 'BuildFuneral-Private', 'dist'));
mkdirSync(out, { recursive: true });
const text = signPack(pack, key);
const verified = readPack(text); // round-trip with the public key baked into the app
const file = join(out, `${pack.id}.bfpack`);
writeFileSync(file, text);
console.log(`signed ${file} (${verified.themes.length} themes)`);
for (const t of verified.themes) {
  const base = { taskName: 'npm run build', preview: false };
  const gif = renderShareGif(t, [
    { ...base, kind: 'funeral', failures: 3, exitCode: 1, lastWords: 'Last words — exit code 1' },
    { ...base, kind: 'resurrection', failures: 0, exitCode: 0, lastWords: '' },
  ]);
  writeFileSync(join(out, `preview-${t.id}.gif`), gif);
  console.log(`  preview-${t.id}.gif`);
}

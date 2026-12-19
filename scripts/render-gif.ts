// Builds the README demo GIF: funeral, then resurrection. Run: npm run gif
import { writeFileSync, mkdirSync } from 'node:fs';
import { renderShareGif } from '../src/core/sharegif.ts';
import { priestTheme } from '../src/core/themes/priest.ts';

mkdirSync('docs', { recursive: true });
const base = { taskName: 'npm run build', preview: false };
const gif = renderShareGif(priestTheme, [
  { ...base, kind: 'funeral', failures: 3, exitCode: 1, lastWords: 'Last words — exit code 1' },
  { ...base, kind: 'resurrection', failures: 0, exitCode: 0, lastWords: '' },
]);
writeFileSync('docs/demo.gif', gif);
console.log(`docs/demo.gif ${(gif.length / 1024).toFixed(0)} KB`);

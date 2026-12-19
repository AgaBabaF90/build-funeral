// A fake build whose result you control: `node toggle.js fail` / `node toggle.js pass`.
const fs = require('fs');
const path = require('path');
const mode = fs.readFileSync(path.join(__dirname, 'build-mode.txt'), 'utf8').trim();
if (mode === 'fail') {
  console.error('✖ src/app.ts:42  Unexpected token. Did someone delete a semicolon?');
  process.exit(1);
}
console.log('✔ built in 0.4s');

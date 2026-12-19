const fs = require('fs');
const path = require('path');
const mode = process.argv[2] === 'pass' ? 'pass' : 'fail';
fs.writeFileSync(path.join(__dirname, 'build-mode.txt'), mode + '\n');
console.log(mode === 'pass' ? 'Build fixed. Run it again.' : 'Build broken. Run it three times.');

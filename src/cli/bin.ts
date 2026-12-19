import { main } from './app.ts';

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => { process.stderr.write(`funeral: ${err?.message ?? err}\n`); process.exit(1); },
);

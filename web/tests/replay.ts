// Plays a logged match again and explains every Power change. Usage: npm run replay -- <path to a match log> [card id]
// It only matches the original while the rules are the same as when the log was written.
import { readFileSync } from 'node:fs';
import { Game } from '../src/engine/game';
import { board, Tracer } from '../src/engine/trace';
import type { Step } from '../src/net/table';

const [path, only] = process.argv.slice(2);
if (!path) { console.error('Give the path to a match log.'); process.exit(1); }
const lines = readFileSync(path, 'utf8').split('\n').map((l) => l.replace(/^\d\d:\d\d:\d\d\.\d+ /, '').trimEnd());
const steps = lines.filter((l) => l.startsWith('replay ')).map((l) => JSON.parse(l.slice(7)) as Step);
let g: Game | undefined;
const trace = new Tracer(0), said: string[] = [];
const tell = () => { for (const e of g!.takeEvents()) said.push(...trace.lines(e)); said.push(...board(g!)); };
for (const s of steps) {
  if ('start' in s) g = Game.create(s.start, true);
  else if ('turn' in s) g!.resolve(s.turn);
  else if ('raise' in s) g!.raise(s.raise);
  else g!.retreat(s.retreat);
  tell();
}
console.log((only ? said.filter((l) => l.includes(only)) : said).join('\n'));
const then = lines.filter((l) => /^ {0,3}\d+ \w+|^ +power /.test(l)), now = said.filter((l) => /^ {0,3}\d+ \w+|^ +power /.test(l));
const off = then.findIndex((l, i) => l !== now[i]);
console.log(off < 0 && then.length === now.length ? `\nSame as the log: ${then.length} lines.` : `\nDiffers from the log at line ${off}:\n  log    ${then[off]}\n  replay ${now[off]}`);
console.log(`${said.filter((l) => l.includes('WARN')).length} warnings.`);

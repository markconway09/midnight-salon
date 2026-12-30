// Fetches the game's symbols from game-icons.net, where people draw them, and writes them with their makers' names to web/src/ui/glyphs.json.
// Usage: node icons.mjs. To change a symbol, change its line: our name, then the artist and the icon as they are in https://github.com/game-icons/icons, and how far to turn it, if at all.
import fs from 'node:fs/promises';
const FROM = `unveil quoting/card-play
display delapouite/mona-lisa
hour lorc/ringing-bell
touch lorc/pointing
commission lorc/scroll-unfurled
start delapouite/sunrise
sketch lorc/quill-ink
banish various-artists/infinity
gather lorc/hunting-horn
stone delapouite/ionic-column
plain delapouite/square
repaint delapouite/paint-brush
distort delapouite/vertical-flip
dream lorc/moon
tarot lorc/crystal-ball
change lorc/duality-mask
cross delapouite/up-card
doom lorc/cracked-glass
duel lorc/crossed-swords
veil lorc/hidden
pinned delapouite/pin
shut delapouite/closed-doors
door delapouite/exit-door
undo delapouite/anticlockwise-rotation
gear lorc/cog
lantern lorc/lantern-flame
note delapouite/musical-notes
next delapouite/next-button
bury skoll/trench-spade 180
exhume skoll/raise-zombie
drink sbed/water-drop
log lorc/open-book
arrow delapouite/plain-arrow
lock lorc/padlock
check delapouite/check-mark
frozen lorc/snowflake-1
sun lorc/sun`.split('\n').map((l) => l.split(' '));
const glyphs = {};
await Promise.all(FROM.map(async ([name, from, turn]) => {
  const r = await fetch(`https://raw.githubusercontent.com/game-icons/icons/master/${from}.svg`);
  if (!r.ok) throw new Error(`${from}: ${r.status}`);
  // The first path is the black square behind it.
  const d = [...(await r.text()).matchAll(/<path[^>]*? d="([^"]+)"/g)].map((m) => m[1]).filter((p) => !/^M0 0h512v512H0z$/i.test(p));
  if (!d.length) throw new Error(`${from}: nothing in it`);
  glyphs[name] = { from, d: d.join(''), ...(turn && { turn: Number(turn) }) };
}));
await fs.writeFile(new URL('../web/src/ui/glyphs.json', import.meta.url), JSON.stringify(Object.fromEntries(FROM.map(([n]) => [n, glyphs[n]])), null, 1) + '\n');
// Three that the stylesheet needs as files.
for (const [name, colour] of [['arrow', '#dcb263'], ['check', '#ffd777'], ['veil', '#f1dfae']]) await fs.writeFile(new URL(`../web/public/ui/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="${colour}" d="${glyphs[name].d}"/></svg>\n`);
console.log(FROM.length, 'symbols by', [...new Set(FROM.map(([, f]) => f.split('/')[0]))].join(', '));

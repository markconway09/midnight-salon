// The shadows of the visitors in your museum. Each is the outline of somebody who stands in one of the game's paintings, traced by eye,
// with everybody's head at the same size, soft at the edges and black, so the game only has to move them about.
// Run: node tools/shades.mjs
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const out = new URL('../web/public/ui/shades/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
mkdirSync(out, { recursive: true });

/** The outline, how tall the head is without its hat, and where the figure is cut off below. A second outline is a hole. The numbers are pixels in a painting 600 wide. */
const SHADES = {
  // Friedrich, Wanderer above the Sea of Fog: a man seen from behind, one hand on his hip.
  wanderer: { head: 112, cut: 725, line: '215,90 250,75 290,75 318,95 327,125 318,160 310,185 330,215 375,245 400,270 415,320 440,370 462,430 455,480 430,520 400,550 385,560 392,640 402,725 90,725 95,640 105,560 108,480 110,430 125,350 135,290 165,262 205,235 230,205 225,180 205,160 195,125', hole: '360,395 388,440 370,488 346,440' },
  // Sargent, Madame X: a lady with her hair up, looking aside.
  lady: { head: 140, cut: 800, line: '235,90 265,85 290,100 320,110 330,140 335,165 350,185 340,200 335,222 305,222 303,245 345,250 375,280 385,330 400,400 418,480 425,560 428,620 460,645 430,650 432,800 220,800 222,720 215,600 225,510 250,450 205,400 195,440 170,510 160,560 180,590 160,600 132,575 128,520 140,440 165,370 165,300 190,275 245,258 255,230 240,205 225,190 215,150 220,110' },
  // Sargent, Dr Pozzi at Home: a man in a long coat.
  doctor: { head: 146, cut: 790, line: '270,90 300,78 340,82 368,100 365,140 362,170 358,200 385,212 395,232 450,255 490,270 500,300 525,360 555,410 568,440 560,520 545,580 520,625 490,648 465,640 470,700 480,790 172,790 190,700 215,600 215,520 175,520 145,480 140,440 165,380 185,330 205,290 250,268 272,250 275,220 268,195 255,180 250,140 252,110' },
  // Daumier, The Print Collector: a gentleman in a top hat.
  hat: { head: 140, cut: 800, line: '163,30 278,30 272,138 304,150 298,164 285,168 292,205 330,222 372,246 405,290 430,350 448,430 455,500 445,560 420,620 408,700 405,800 148,800 130,700 120,600 118,500 108,400 110,330 125,270 158,250 150,232 144,205 148,166 134,162 126,150 160,138' },
  // Goya, Manuel Osorio: a child.
  child: { head: 178, cut: 700, line: '240,60 280,52 320,65 345,95 360,140 380,170 365,195 330,200 335,215 370,235 385,270 420,310 436,345 425,375 440,420 455,450 440,490 390,500 380,520 375,580 365,700 190,700 185,560 190,480 205,420 210,340 170,370 120,395 90,420 62,405 65,385 110,360 160,310 200,265 205,235 235,215 215,195 207,160 212,110' },
  // Hals, The Laughing Cavalier: a big hat and a ruff.
  cavalier: { head: 205, cut: 800, line: '120,90 150,60 200,40 290,30 340,42 400,75 430,95 455,100 450,125 420,175 395,215 390,250 385,285 350,292 400,305 450,318 490,340 480,365 520,385 550,420 560,480 572,560 580,650 582,800 50,800 58,700 72,640 85,580 75,500 95,450 130,410 180,365 205,345 180,335 130,310 95,270 75,220 78,170 95,130' },
  // Bouguereau, The Goose Girl: a young woman with a shawl and a plait.
  girl: { head: 192, cut: 800, line: '240,95 290,78 340,90 375,110 385,150 358,165 358,200 355,235 340,262 318,270 320,290 355,330 380,380 382,430 378,500 400,520 440,550 470,545 490,580 478,600 445,610 458,660 465,800 180,800 185,740 160,742 135,725 165,690 205,650 230,620 200,625 185,560 180,480 178,420 170,350 200,310 215,280 205,230 205,160 215,120' },
  // Manet, The Ragpicker: an old man with a battered hat and a stick.
  old: { head: 178, cut: 780, line: '335,65 370,50 410,58 428,85 432,150 437,175 428,190 400,190 395,215 405,245 425,300 430,350 470,390 495,405 500,350 522,340 520,400 532,430 525,465 508,470 500,640 495,780 480,780 495,480 450,495 420,470 425,560 432,640 430,780 120,780 115,640 95,600 40,630 45,500 60,380 75,250 110,220 180,190 220,160 255,175 265,160 300,170 275,125 275,98 325,105' },
  // Seurat, A Sunday on La Grande Jatte: a lady in a bustle, without her parasol.
  bustle: { head: 128, cut: 800, line: '140,110 165,90 205,95 240,92 250,130 255,158 272,165 255,178 245,205 240,240 262,265 275,310 280,380 272,450 262,505 310,510 370,550 410,610 428,700 435,800 170,800 160,700 155,600 152,520 145,450 125,390 125,350 145,310 180,275 185,262 150,255 130,235 118,215 125,190 125,170 118,160 138,150' },
};
/** Everybody's head, the height of every picture and the softness of the edges, in pixels. */
const HEAD = 70, TALL = 470, SOFT = 5.5, ROOM = 20;

for (const [name, { head, cut, line, hole }] of Object.entries(SHADES)) {
  const k = HEAD / head, at = (s) => s.split(' ').map((p) => p.split(',').map(Number)), all = at(line);
  const left = Math.min(...all.map(([x]) => x)), right = Math.max(...all.map(([x]) => x)), top = Math.min(...all.map(([, y]) => y));
  const wide = Math.round((right - left) * k + 2 * ROOM), place = ([x, y]) => [(x - left) * k + ROOM, (y - top) * k + ROOM];
  // Round the corners a little: a curve through the middle of every side. Whatever is cut off goes on straight down.
  const path = (s) => { const p = at(s).map(place), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map((n) => n.toFixed(1)).join(' '); return `M${mid(p.at(-1), p[0])}${p.map((q, i) => `Q${q.map((n) => n.toFixed(1)).join(' ')} ${mid(q, p[(i + 1) % p.length])}`).join('')}Z`; };
  const foot = all.filter(([, y]) => y === cut).map((p) => place(p)[0]).sort((a, b) => a - b), end = (cut - top) * k + ROOM - 12, legs = [];
  for (let i = 0; i < foot.length; i += 2) legs.push(`<rect x="${foot[i].toFixed(1)}" y="${end.toFixed(1)}" width="${(foot[i + 1] - foot[i]).toFixed(1)}" height="${TALL}"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${TALL}"><path fill-rule="evenodd" d="${path(line)}${hole ? path(hole) : ''}"/>${legs.join('')}</svg>`;
  // Blurred on a taller sheet, or the bottom edge would fade away.
  const dark = await sharp(Buffer.from(svg.replace(`height="${TALL}">`, `height="${TALL + 60}">`))).ensureAlpha().extractChannel(3).blur(SOFT).extract({ left: 0, top: 0, width: wide, height: TALL }).raw().toBuffer();
  const { size } = await sharp({ create: { width: wide, height: TALL, channels: 3, background: '#05030a' } }).joinChannel(dark, { raw: { width: wide, height: TALL, channels: 1 } }).webp({ quality: 60, alphaQuality: 70 }).toFile(`${out}${name}.webp`);
  console.log(name, `${wide}x${TALL}`, `${(size / 1024).toFixed(1)} KB`);
}

// Cuts the walls a match is played on out of photographs of real rooms. Usage: node walls.mjs <folder with the originals> [names]
// Nothing is drawn, and the light is left alone: the stylesheet lights each wall by candle, and by day in the last hour.
// The originals and where they come from are in the README, under Art. Their names here:
// gilded: panelling from the Hôtel de Varengeville. blue-salon: panelling from the Palais Paar. painted-flowers: panelling from Marmion. carved-oak: panelling from Great Yarmouth. entrance-hall: Poly Haven's old_hall, all the way round.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const src = process.argv[2], only = process.argv.slice(3), out = decodeURIComponent(new URL('../web/public/ui/walls/', import.meta.url).pathname.slice(1));
mkdirSync(out, { recursive: true });

const pixels = async (name) => { const { data: d, info } = await sharp(`${src}/${name}.jpg`).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d, w: info.width, h: info.height }; };
/** A new picture of w by h, where every pixel looks up its own place in the photograph. `round` is for one that goes all the way round. */
function lookUp({ d, w: W, h: H }, w, h, where, round = false) {
  const to = Buffer.alloc(w * h * 3), wrap = (x) => (round ? ((x % W) + W) % W : Math.max(0, Math.min(W - 1, x))), stay = (y) => Math.max(0, Math.min(H - 1, y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = where((x + 0.5) / w, (y + 0.5) / h), a = Math.floor(X - 0.5), b = Math.floor(Y - 0.5), u = X - 0.5 - a, v = Y - 0.5 - b;
    for (let c = 0; c < 3; c++) {
      const at = (i, j) => d[(stay(j) * W + wrap(i)) * 3 + c];
      to[(y * w + x) * 3 + c] = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v + 0.5;
    }
  }
  return sharp(to, { raw: { width: w, height: h, channels: 3 } });
}
const crop = (name, left, top, width, height) => sharp(`${src}/${name}.jpg`).extract({ left, top, width, height }).removeAlpha().toColourspace('srgb');

const WALLS = {
  // One bay of the panelling for each room, cut so that its middle is the middle of the picture.
  gilded: () => crop('gilded', 161, 0, 1060, 2000).resize(848, 1600),
  'painted-flowers': () => crop('painted-flowers', 0, 0, 1454, 2910).resize(800, 1600),
  // This wall was photographed at an angle, with a corner on its right. Its left half is turned to face you, and the game mirrors it for the other half.
  'blue-salon': async () => { const p = await pixels('blue-salon'), k = p.h / 720; return lookUp(p, 900, 1682, (x, y) => {
    const X = x * 0.783, Y = -0.13 + y * 1.4635, z = 650 / 364 - X * 0.3765, tall = 650 / z;
    return [k * (264 + 650 * (-0.7253 + X * 0.9263) / z), k * (400 + tall * (Y - 0.7335))];
  }); },
  // A dark wall, so it gets a little more light than the photographer gave it.
  'carved-oak': () => crop('carved-oak', 720, 450, 3280, 1951).resize(2600, 1546).modulate({ brightness: 1.3 }),
  // The way you'd see it standing in the middle, looking a little up.
  'entrance-hall': async () => { const p = await pixels('entrance-hall'), wide = Math.tan((104 * Math.PI) / 360), top = 0.92, tall = 1.8, yaw = (270 * Math.PI) / 180; return lookUp(p, 2560, 1800, (x, y) => {
    const X = (2 * x - 1) * wide, Y = top - y * tall, l = Math.hypot(X, Y, 1), a = X * Math.cos(yaw) + Math.sin(yaw), b = Math.cos(yaw) - X * Math.sin(yaw);
    return [p.w * (Math.atan2(a, b) / (2 * Math.PI) + 0.5), p.h * (0.5 - Math.asin(Y / l) / Math.PI)];
  }, true); },
};
/** How far down the small picture of each is taken from: 0 is the top and 1 the bottom. */
const UP = { gilded: 0.03, 'painted-flowers': 0.92, 'blue-salon': 0.28, 'carved-oak': 0.75, 'entrance-hall': 0.05 };
for (const [name, make] of Object.entries(WALLS)) if (!only.length || only.includes(name)) {
  const { data, info } = await (await make()).raw().toBuffer({ resolveWithObject: true }), raw = { raw: { width: info.width, height: info.height, channels: 3 } };
  const { size } = await sharp(data, raw).webp({ quality: 80 }).toFile(`${out}${name}.webp`);
  // The prize cabinet shows a small picture of each: the part you'd see behind one room.
  const wide = Math.min(info.width, Math.round(info.height * 1.6)), high = Math.round(wide / 1.6);
  await sharp(data, raw).extract({ left: Math.round((info.width - wide) / 2), top: Math.round((info.height - high) * UP[name]), width: wide, height: high }).resize(264, 165).webp({ quality: 80 }).toFile(`${out}${name}-small.webp`);
  console.log(name, `${info.width} x ${info.height}`, `${Math.round(size / 1024)} KB`);
}

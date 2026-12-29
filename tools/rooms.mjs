// Turns paintings of rooms into the rooms behind the game's menus, at night. Usage: node rooms.mjs <folder with the originals>
// Nothing is drawn: each picture is cropped, and its light turned down once here, so the game never has to dim it.
// All from Wikimedia Commons, all public domain. The file names there are in the README, under Art.
// play: Willem van Haecht, Cabinet with Anthony van Dyck's Mystic Marriage of St Catherine, c. 1630.
// library: Stanisław Żukowski, Old Library, 1916. draft: Antoine Watteau, Gersaint's Shop Sign, 1720-21.
// studio: Johannes Vermeer, The Art of Painting, c. 1666-68. compendium: Christian Wilhelm Ernst Dietrich, A Picture Cabinet, 1742.
// The halls of your museum. One for each city, in order. hall-0: Adolph Menzel, The Balcony Room, 1845. hall-1: Frans Francken the Younger, The Cabinet of a Collector, 1619.
// hall-2: Adriaan de Lelie, The Art Gallery of Josephus Augustinus Brentano, c. 1790-99. hall-3: Francesco Maestosi, The Sala dell'Iliade in the Pitti Palace, c. 1870.
// hall-4: Giuseppe Gabrielli, The National Gallery, Interior of Room 32, 1886. hall-5: Giovanni Paolo Panini, Picture Gallery with Views of Modern Rome, 1757.
import { existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
const src = process.argv[2], only = process.argv.slice(3), out = new URL('../web/public/ui/rooms/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
mkdirSync(out, { recursive: true });

/** left, top and width, in parts of the painting, and how light the room is on average, out of 255. The height follows from the shape of a window. A fifth number turns sunshine into moonlight. */
const ROOMS = {
  library: [0.01, 0.12, 0.98, 32, 0.85], draft: [0.055, 0.035, 0.825, 31], studio: [0.01, 0.33, 0.98, 27], compendium: [0.015, 0.17, 0.97, 28],
  // Your museum is open, so its lamps are lit: its visitors throw shadows on the wall.
  'hall-0': [0.01, 0.3, 0.98, 80], 'hall-1': [0.005, 0.03, 0.99, 58], 'hall-2': [0.008, 0.15, 0.984, 64], 'hall-3': [0.01, 0.1, 0.98, 64], 'hall-4': [0.005, 0.19, 0.99, 62], 'hall-5': [0.005, 0.08, 0.99, 64],
};
const WIDE = 2200, TALL = Math.round(WIDE / 1.6), find = (n) => ['jpg', 'png'].map((x) => `${src}/${n}.${x}`).find(existsSync);

async function room(name, [x, y, w, light, moon = 0]) {
  const { width: W, height: H } = await sharp(find(name)).metadata(), width = Math.round(w * W), height = Math.min(Math.round(width / 1.6), H - Math.round(y * H));
  const cut = sharp(find(name)).extract({ left: Math.round(x * W), top: Math.round(y * H), width, height }).removeAlpha().toColourspace('srgb');
  const { data: d } = await cut.clone().resize(WIDE, TALL, { fit: 'cover' }).raw().toBuffer({ resolveWithObject: true });
  // The dark parts go further down than the light ones, the way a room looks by candlelight, and lean a little to blue.
  const bend = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 1.35);
  let sum = 0;
  for (let i = 0; i < d.length; i += 3) sum += 0.3 * bend[d[i]] + 0.59 * bend[d[i + 1]] + 0.11 * bend[d[i + 2]];
  const k = light / (sum / (d.length / 3)), tint = [1.06, 0.98, 0.84], dusk = [3, 3, 9];
  for (let i = 0; i < d.length; i += 3) {
    const l = 0.3 * bend[d[i]] + 0.59 * bend[d[i + 1]] + 0.11 * bend[d[i + 2]], shade = 1 - l;
    const m = moon * Math.min(1, l * 3.2) ** 0.7, pale = [0.6, 0.84, 1.3], green = Math.max(0, bend[d[i + 1]] - bend[d[i]]) * moon;
    for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, k * tint[c] * ((0.86 * bend[d[i + c]] + 0.14 * l) * (1 - m) + l * pale[c] * m) * (1 - Math.min(0.6, green * 1.6)) + dusk[c] * shade);
  }
  const { size } = await sharp(d, { raw: { width: WIDE, height: TALL, channels: 3 } }).webp({ quality: 74 }).toFile(`${out}${name}.webp`);
  // Your museum shows a small picture of each hall, with the lights on.
  if (name.startsWith('hall')) await cut.clone().resize(264, 165, { fit: 'cover' }).modulate({ brightness: 0.82 }).webp({ quality: 78 }).toFile(`${out}${name}-small.webp`);
  console.log(name, `${Math.round(size / 1024)} KB`);
}
/** Play is walked through like the main menu, so it keeps its light, and the lamps show it as it was painted. */
async function play() { const { size } = await sharp(find('play')).resize({ width: 2400 }).removeAlpha().webp({ quality: 78 }).toFile(`${out}play.webp`); console.log('play', `${Math.round(size / 1024)} KB`); }

for (const [name, how] of Object.entries(ROOMS)) if ((!only.length || only.includes(name)) && find(name)) await room(name, how);
if (!only.length || only.includes('play')) await play();

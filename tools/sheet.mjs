// Contact sheets of the finished crops, for eyeballing. Usage: node sheet.mjs <output folder> [id ...]
import fs from 'node:fs/promises';
import sharp from 'sharp';
const [out, ...only] = process.argv.slice(2), dir = '../web/public/art/';
const all = (await fs.readdir(dir)).map((f) => f.slice(0, -5)).filter((id) => !only.length || only.includes(id));
const make = async (ids, name, W, H, C) => {
  const comps = (await Promise.all(ids.map(async (id, k) => { const left = (k % C) * W, top = Math.floor(k / C) * (H + 16);
    return [{ input: Buffer.from(`<svg width="${W}" height="16"><rect width="100%" height="100%" fill="#ffe600"/><text x="2" y="12" font-family="Arial" font-size="11" font-weight="bold">${id}</text></svg>`), left, top }, { input: await sharp(`${dir}${id}.webp`).resize(W - 2, H).toBuffer(), left, top: top + 16 }]; }))).flat();
  await sharp({ create: { width: C * W, height: Math.ceil(ids.length / C) * (H + 16), channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 82 }).toFile(`${out}/${name}.jpg`);
};
const cards = all.filter((i) => !i.startsWith('room.')), rooms = all.filter((i) => i.startsWith('room.'));
await Promise.all([...Array.from({ length: Math.ceil(cards.length / 40) }, (_, i) => make(cards.slice(i * 40, i * 40 + 40), `crop-${i}`, 180, 240, 10)), rooms.length ? make(rooms, 'crop-rooms', 300, 200, 6) : null]);

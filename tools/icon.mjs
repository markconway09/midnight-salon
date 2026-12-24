// Turns web/public/icon.png, the watch cut out by ui-art.mjs, into launcher/icon.ico (one 256 px PNG entry, which Windows scales down).
import fs from 'node:fs/promises';
import sharp from 'sharp';
const png = await sharp('../web/public/icon.png').resize(256, 256).png().toBuffer();
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
await fs.writeFile('../launcher/icon.ico', Buffer.concat([head, png]));

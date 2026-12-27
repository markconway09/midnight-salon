// Small covers for the bookcase: the painting of whoever plays each ready-made deck, taken from web/src/ui/rivals.ts.
// The case shows dozens at once, and the full pictures would each take a moment to appear.
// Usage: node covers.mjs
import sharp from 'sharp';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const web = fileURLToPath(new URL('../web/', import.meta.url)), out = `${web}public/ui/covers/`;
const who = (await readFile(`${web}src/ui/rivals.ts`, 'utf8')).match(/const WHO[^]*?\n};/)[0];
const faces = new Set([...who.matchAll(/, '([a-z0-9-]+)'\],/g)].map((m) => m[1]));
await mkdir(out, { recursive: true });
for (const f of await readdir(out)) if (!faces.has(f.replace('.webp', ''))) await rm(out + f);
await Promise.all([...faces].map((id) => sharp(`${web}public/art/${id}.webp`).resize(210, 280).webp({ quality: 80 }).toFile(`${out}${id}.webp`)));
console.log(`${faces.size} covers`);

// Builds web/public/art from art.txt. Originals are cached in the folder given as the first argument, so reruns only
// fetch what is missing. The artworks are in the public domain. Usage: node art-fetch.mjs <cache folder> [id ...]
// With ids, it only fetches and crops those, and leaves every other picture and its credit as they are.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const [out, ...only] = process.argv.slice(2), art = new URL('../web/public/art/', import.meta.url), t0 = Date.now();
const UA = { 'User-Agent': 'art-fetch-script/1.0 (public domain art lookup)', 'AIC-User-Agent': 'art-fetch-script/1.0' };
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), late = () => Date.now() - t0 > 30_000;
const read = async (f, d) => JSON.parse(await fs.readFile(f, 'utf8').catch(() => d));
await fs.mkdir(`${out}/full`, { recursive: true }); await fs.mkdir(art, { recursive: true });
const found = await read(`${out}/found.json`, '{}'), sources = await read(`${out}/sources.json`, '{}');
const rows = (await fs.readFile(new URL('./art.txt', import.meta.url), 'utf8')).split(/\r?\n/).filter((l) => l && l[0] !== '#' && (!only.length || only.includes(l.split('|')[0]))).map((l) => {
  const parts = l.split('|'); const [title, artist, year, crop] = parts.slice(-4); const src = parts.slice(1, -4).join('|');
  return { id: parts[0], names: src === '=' ? [found[parts[0]]?.file.replace(/_/g, ' ')] : src.split('||').map((s) => s.trim()), title, artist, year, crop: crop.split(',').filter((n) => n !== 'arch').map(Number), arch: crop.endsWith(',arch') };
});
async function get(url) {
  for (let i = 0; i < 3 && !late(); i++) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (r?.ok) return r;
    if (r?.status === 404) return null;
    if (i === 2) console.log('gave up', r?.status ?? 'timeout', url.slice(0, 110));
    await nap(Math.min(6000, Number(r?.headers.get('retry-after') ?? 0) * 1000 || 1500 * (i + 1)));
  }
  return null;
}
// 1. Where does each picture live, and under what licence?
const todo = rows.filter((r) => !sources[r.id]), info = {}, wide = (r) => r.crop[3] ?? 1280;
for (const width of new Set(todo.map(wide))) {
  const files = [...new Set(todo.filter((r) => wide(r) === width).flatMap((r) => r.names).filter((n) => n && !/^(met|aic):/.test(n)))];
  for (let i = 0; i < files.length; i += 50) {
    const j = await (await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, titles: files.slice(i, i + 50).map((f) => 'File:' + f).join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: width, iiextmetadatafilter: 'LicenseShortName' })))?.json();
    for (const p of j?.query?.pages ?? []) if (p.imageinfo) { const x = p.imageinfo[0]; info[p.title.slice(5)] = { url: x.width > width ? x.thumburl : x.url, width: x.width, page: x.descriptionurl, licence: x.extmetadata?.LicenseShortName?.value, exact: width !== 1280 }; }
  }
}
// Scans narrower than 1280 px have no thumbnail at that size: ask for the next size down, which is throttled far less.
const small = Object.entries(info).filter(([, x]) => !x.exact && x.width <= 1280 && x.width > 500);
for (const size of [500, 960]) {
  const names = small.filter(([, x]) => x.width > size).map(([n]) => 'File:' + n).slice(0, 50);
  if (!names.length) continue;
  const j = await (await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, titles: names.join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: size })))?.json();
  for (const p of j?.query?.pages ?? []) if (p.imageinfo?.[0].thumburl) info[p.title.slice(5)].url = p.imageinfo[0].thumburl;
}
for (const r of rows) {
  if (sources[r.id]) continue;
  for (const n of r.names) {
    if (!n) continue;
    if (n.startsWith('met:')) { const o = await (await get('https://collectionapi.metmuseum.org/public/collection/v1/objects/' + n.slice(4)))?.json(); if (o?.isPublicDomain && o.primaryImage) sources[r.id] = { url: o.primaryImage, page: o.objectURL, licence: 'CC0' }; }
    else if (n.startsWith('aic:')) { const o = (await (await get(`https://api.artic.edu/api/v1/artworks/${n.slice(4)}?fields=image_id,is_public_domain`))?.json())?.data; if (o?.is_public_domain) sources[r.id] = { url: `https://www.artic.edu/iiif/2/${o.image_id}/full/1686,/0/default.jpg`, page: `https://www.artic.edu/artworks/${n.slice(4)}`, licence: 'CC0' }; }
    else if (info[n]) sources[r.id] = info[n];
    if (sources[r.id]) break;
  }
}
await fs.writeFile(`${out}/sources.json`, JSON.stringify(sources, null, 1));
// 2. Fetch what isn't cached yet.
const cached = new Set(await fs.readdir(`${out}/full`)), jobs = rows.filter((r) => sources[r.id] && !cached.has(r.id)), bad = [];
await Promise.all([0, 1, 2].map(async () => { while (jobs.length && !late()) { const r = jobs.shift(); const x = await get(sources[r.id].url); if (x) { await fs.writeFile(`${out}/full/${r.id}`, Buffer.from(await x.arrayBuffer())); cached.add(r.id); } else bad.push(r.id); } }));
// 3. Crop: 3:4 for cards, 3:2 for rooms, 1:2 for tarot cards.
const credits = only.length ? await read(new URL('../web/src/art-credits.json', import.meta.url), '{}') : {};
await Promise.all(rows.filter((r) => cached.has(r.id)).map(async (r) => {
  const room = r.id.startsWith('room.'), tarot = r.id.startsWith('tarot.'), ratio = room ? 2 / 3 : tarot ? 2 : 4 / 3, scan = sharp(`${out}/full/${r.id}`, { limitInputPixels: 2e8 });
  const { width: W, height: H } = await scan.metadata(), R = W * .497;
  // A painting with a round top: the empty paper outside it is made as dark as the painting.
  const img = r.arch ? sharp(await scan.composite([{ input: Buffer.from(`<svg width="${W}" height="${H}"><path fill="#0e0a08" d="M0 0H${W}V${W / 2}H${W / 2 + R}A${R} ${R} 0 0 0 ${W / 2 - R} ${W / 2}H0Z"/></svg>`) }]).png().toBuffer()) : scan;
  let w = r.crop[2] * W, h = w * ratio; if (h > H) { h = H; w = h / ratio; }
  const left = Math.min(r.crop[0] * W, W - w), top = Math.min(r.crop[1] * H, H - h);
  const box = { left: Math.floor(left), top: Math.floor(top), width: Math.floor(w), height: Math.floor(h) };
  const size = room ? [960, 640] : tarot ? [360, 720] : [600, 800];
  credits[r.id] = { title: r.title, artist: r.artist, year: r.year, licence: sources[r.id].licence, source: sources[r.id].page };
  await sharp(await img.extract(box).resize(...size, { fit: 'cover' }).toColourspace('srgb').webp({ quality: 84 }).toBuffer()).toFile(new URL(`${r.id}.webp`, art).pathname.slice(1).replace(/%20/g, ' '));
  if (box.width < 380) console.log('small crop', r.id, box.width);
}));
await fs.writeFile(new URL('../web/src/art-credits.json', import.meta.url), JSON.stringify(Object.fromEntries(Object.entries(credits).sort()), null, 1));
console.log(`${rows.filter((r) => cached.has(r.id)).length}/${rows.length} ready in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log('no source:', rows.filter((r) => !sources[r.id]).map((r) => r.id).join(' '), '| failed:', bad.join(' '), '| still queued:', jobs.length);
console.log('licences:', [...new Set(rows.map((r) => credits[r.id]?.licence))].join(', '));

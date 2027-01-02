import { h } from '../dom';
import { picture, type Pt } from './stage';

// A card on the table, drawn as a picture, so an animation can do anything with it. It's drawn just as it hangs there: with the look you gave it, its badges and its Power.

export interface Shot { cv: HTMLCanvasElement; over: Pt; keep: number[]; art: number[] }
type Box = [number, number, number, number];
const url = (css: string) => [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
/** Where something lies on the card, whichever way the card is turned right now. */
function inside(el: HTMLElement, root: HTMLElement): Box {
  let x = 0, y = 0; for (let e: HTMLElement | null = el; e && e !== root; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; if (e !== el) { x += e.clientLeft; y += e.clientTop; } }
  return [x + root.clientLeft, y + root.clientTop, el.offsetWidth, el.offsetHeight];
}
const has = (i: HTMLImageElement | HTMLCanvasElement) => (i instanceof HTMLImageElement ? i.complete && i.naturalWidth > 0 : i.width > 0);
/** Draw a picture so that it covers a box, as the stylesheet would. Says where the whole of it would be. */
function cover(p: CanvasRenderingContext2D, im: HTMLImageElement, [x, y, w, tall]: Box, fit: string, top = 0.5): Box {
  const s = Math.max(w / im.naturalWidth, tall / im.naturalHeight), [iw, ih] = fit === 'cover' ? [im.naturalWidth * s, im.naturalHeight * s] : [w, tall], at: Box = [x + (w - iw) / 2, y + (tall - ih) * top, iw, ih];
  p.drawImage(im, ...at); return at;
}
/** The four sides of a frame, mitred at the corners. */
function frame(p: CanvasRenderingContext2D, [x, y, w, tall]: Box, e: number, tones: string[]): void {
  const X = x + w, Y = y + tall, sides: Pt[][] = [[[x, y], [X, y], [X - e, y + e], [x + e, y + e]], [[X, y], [X, Y], [X - e, Y - e], [X - e, y + e]], [[X, Y], [x, Y], [x + e, Y - e], [X - e, Y - e]], [[x, Y], [x, y], [x + e, y + e], [x + e, Y - e]]];
  // Underneath, the same colours without corners, so no light shows through where two sides meet.
  sides.forEach((s, i) => { p.fillStyle = tones[i]; p.beginPath(); s.forEach(([a, b]) => p.lineTo(a, b)); p.closePath(); p.fill(); p.strokeStyle = tones[i]; p.lineWidth = 0.4; p.stroke(); });
}
const edges = (s: CSSStyleDeclaration) => [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor];
/** Words, in the middle of their box, on as many lines as they need. */
function words(p: CanvasRenderingContext2D, text: string, [x, y, w, tall]: Box, s: CSSStyleDeclaration): void {
  const size = parseFloat(s.fontSize), line = parseFloat(s.lineHeight) || size * 1.1, pad = [parseFloat(s.paddingTop) || 0, parseFloat(s.paddingBottom) || 0, parseFloat(s.paddingLeft) || 0, parseFloat(s.paddingRight) || 0];
  p.font = `${s.fontWeight} ${size}px ${s.fontFamily}`; p.fillStyle = s.color; p.textAlign = 'center'; p.textBaseline = 'alphabetic';
  const room = w - pad[2] - pad[3], rows: string[] = ['']; for (const part of text.split(' ')) { const now = rows[rows.length - 1], next = now ? `${now} ${part}` : part; if (now && p.measureText(next).width > room + 1) rows.push(part); else rows[rows.length - 1] = next; }
  const m = p.measureText('H'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent, cy = y + pad[0] + (tall - pad[0] - pad[1]) / 2;
  rows.forEach((r, i) => p.fillText(r, x + pad[2] + room / 2, cy + (i - (rows.length - 1) / 2) * line + (up - down) / 2));
}
/** A plate on the card, such as its Power or a badge, with whatever is on it. */
function plate(p: CanvasRenderingContext2D, el: HTMLElement, root: HTMLElement): void {
  if (!el.offsetWidth || !el.offsetHeight) return;
  const s = getComputedStyle(el), b = inside(el, root), [x, y, w, tall] = b, e = parseFloat(s.borderTopWidth) || 0;
  p.save(); p.globalAlpha *= parseFloat(s.opacity);
  const r = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((v) => Math.min(w / 2, tall / 2, v.endsWith('%') ? (parseFloat(v) / 100) * w : parseFloat(v) || 0));
  const shape = (k = 0) => { p.beginPath(); p.roundRect(x + k, y + k, w - 2 * k, tall - 2 * k, r.map((v) => Math.max(0, v - k))); };
  if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') { p.fillStyle = s.backgroundColor; shape(); p.fill(); }
  const pics = s.backgroundImage === 'none' ? [] : url(s.backgroundImage).map(picture).filter(has);
  if (pics.length) { p.save(); shape(); p.clip(); p.drawImage(pics[pics.length - 1], x, y, w, tall); if (el.matches('.up, .down')) { p.fillStyle = el.matches('.up') ? '#70dd99c8' : '#f48c71c8'; p.fillRect(x, y, w, tall); } p.restore(); }
  if (e && s.borderTopStyle !== 'none') { if (parseFloat(s.borderBottomWidth)) { p.strokeStyle = s.borderTopColor; p.lineWidth = e; shape(e / 2); p.stroke(); } else { p.fillStyle = s.borderTopColor; p.fillRect(x, y, w, e); } }
  if (el.matches('.medal')) { shape(e); p.clip(); }
  for (const c of el.childNodes) {
    if (c instanceof Text) { if (c.data.trim()) words(p, c.data.trim(), b, s); continue; }
    if (c instanceof HTMLImageElement) { if (has(c)) cover(p, c, inside(c, root), 'cover', 0.22); continue; }
    if (!(c instanceof HTMLElement)) continue;
    const svg = c.matches('.icon') ? c.querySelector('path') : null;
    if (!svg) { if (!c.matches('.sheen')) plate(p, c, root); continue; }
    const [ix, iy, iw] = inside(c, root); p.save(); p.translate(ix, iy); p.scale(iw / 512, iw / 512); const turned = svg.getAttribute('transform')?.match(/rotate\((-?[\d.]+)/); if (turned) { p.translate(256, 256); p.rotate((parseFloat(turned[1]) * Math.PI) / 180); p.translate(-256, -256); } p.fillStyle = getComputedStyle(c).color; p.fill(new Path2D(svg.getAttribute('d')!)); p.restore();
  }
  if (el.matches('.badge.off')) { p.translate(x + w / 2, y + tall / 2); p.rotate(-Math.PI / 4); const th = Math.max(2, 0.16 * parseFloat(s.fontSize)); p.fillStyle = '#2b0d0d'; p.fillRect(-w * 0.59 - 1, -th / 2 - 1, w * 1.18 + 2, th + 2); p.fillStyle = '#ff5b3e'; p.fillRect(-w * 0.59, -th / 2, w * 1.18, th); }
  p.restore();
}

/** Take a picture of one side of a card. `k` is how many pixels there are to a pixel of the page. */
export function shoot(side: HTMLElement, k: number): Shot | null {
  const w = side.offsetWidth, tall = side.offsetHeight; if (!w || !tall) return null;
  const s = getComputedStyle(side), alive = side.matches('.alive'), more = alive ? Math.round(w * (side.matches('.deep') ? 0.18 : 0.13)) : 0;
  const cv = h('canvas'); cv.width = Math.round((w + 2 * more) * k); cv.height = Math.round((tall + 2 * more) * k);
  const p = cv.getContext('2d')!; p.scale(cv.width / (w + 2 * more), cv.height / (tall + 2 * more)); p.translate(more, more); p.imageSmoothingQuality = 'high';
  const e = side.matches('.rimmed') ? 0 : parseFloat(s.borderTopWidth) || 0, all: Box = [0, 0, w, tall], shot: Shot = { cv, over: [more / w, more / tall], keep: [9, 9, 10, 10], art: [e / w, e / tall, 1 - (2 * e) / w, 1 - (2 * e) / tall] };
  const rounded = (k2 = 0, r = alive ? w * 0.11 : parseFloat(s.borderTopLeftRadius) || 0) => { p.beginPath(); p.roundRect(k2, k2, w - 2 * k2, tall - 2 * k2, Math.max(0, r - k2)); };
  if (side.matches('.back')) {
    const im = url(s.backgroundImage).map(picture).find(has); p.save(); rounded(); p.clip(); p.fillStyle = '#3a1420'; p.fillRect(...all); if (im) p.drawImage(im, ...all); frame(p, all, parseFloat(s.borderTopWidth) || 0, edges(s));
    p.restore(); return shot;
  }
  const paper = side.matches('.paper'), band = ((parseFloat(s.getPropertyValue('--band')) || 0) * w) / 100;
  /** Everything that moves on a card is a canvas of its own. It's caught as it is now. */
  const skin = (el: HTMLElement) => { const o = getComputedStyle(el); p.save(); p.globalAlpha = parseFloat(o.opacity); if (o.filter !== 'none') p.filter = o.filter; for (const c of el.querySelectorAll('canvas')) if (has(c) && c.offsetWidth) { const q = getComputedStyle(c); if (q.filter !== 'none') p.filter = q.filter; p.drawImage(c, ...inside(c, side)); } p.restore(); };
  p.save(); if (!alive) { rounded(); p.clip(); }
  if (paper && !alive) {
    // A loose page, with one corner folded over.
    const u = w / 100, g = p.createLinearGradient(w, tall, w - 30 * u, tall - 30 * u), at = (n: number) => (n * u) / (30 * u * Math.SQRT2), rare = side.matches('.unique');
    for (const [n, c] of rare ? [[7, '#8f7fa300'], [7.3, '#8f7fa3'], [10.5, '#d8cfe4'], [11, '#cfd592']] as const : [[7, '#a58c5f00'], [7.3, '#a58c5f'], [10.5, '#cdb98d'], [11, '#e6d8b6']] as const) g.addColorStop(at(n), c);
    p.fillStyle = g; p.fillRect(...all);
  } else if (!side.matches('.rimmed') || !alive) { p.fillStyle = s.backgroundColor === 'rgba(0, 0, 0, 0)' ? '#180e16' : s.backgroundColor; p.fillRect(...all); }
  let first = true;
  for (const el of side.children) {
    if (!(el instanceof HTMLElement)) continue;
    if (el instanceof HTMLImageElement) {
      const q = getComputedStyle(el), omen = el.matches('.omen'), b = inside(el, side), z = first && !side.matches('.rimmed') && !paper && el.closest('.leaf') ? 1.07 : 1;
      if (!omen && first) for (const under of side.querySelectorAll<HTMLElement>(':scope > .under, :scope > .sheen')) skin(under);
      p.save(); if (q.filter !== 'none') p.filter = q.filter;
      if (omen) { p.translate(b[0] + b[2] / 2, b[1] + b[3] / 2); p.rotate((parseFloat(q.rotate) || 0) * (Math.PI / 180)); p.translate(-b[2] / 2, -b[3] / 2); p.beginPath(); p.roundRect(0, 0, b[2], b[3], w * 0.025); p.save(); p.clip(); if (has(el)) cover(p, el, [0, 0, b[2], b[3]], 'cover'); p.restore(); p.strokeStyle = '#f0d798'; p.lineWidth = w * 0.01; p.stroke(); p.restore(); continue; }
      if (alive) { rounded(band); p.clip(); if (paper) { p.fillStyle = '#e6d8b6'; p.fillRect(...all); } } else if (e) { p.beginPath(); p.rect(e, e, w - 2 * e, tall - 2 * e); p.clip(); }
      if (q.mixBlendMode !== 'normal') p.globalCompositeOperation = q.mixBlendMode as GlobalCompositeOperation;
      const big: Box = [b[0] - (b[2] * (z - 1)) / 2, b[1] - (b[3] * (z - 1)) / 2, b[2] * z, b[3] * z];
      if (paper) { p.beginPath(); p.rect(...big); p.clip(); }
      const im = has(el) ? el : picture(el.src);
      if (has(im)) { const a = cover(p, im, big, q.objectFit, parseFloat(q.objectPosition.split(' ')[1]) / 100 || 0.5); if (first) shot.art = [a[0] / w, a[1] / tall, a[2] / w, a[3] / tall]; } else { p.fillStyle = '#263a78'; p.fillRect(...big); }
      p.restore(); first = false;
      if (side.matches('.dreaming')) { const g = p.createLinearGradient(0, 0, 0, tall); g.addColorStop(0, '#2c1f7a9c'); g.addColorStop(0.55, '#4a35a855'); g.addColorStop(1, '#4a35a800'); p.fillStyle = g; p.fillRect(e, e, w - 2 * e, tall - 2 * e); }
    } else if (el.matches('.under, .sheen')) continue;
    else if (el.matches('.rim:not(.live)')) { const im = url(getComputedStyle(el).backgroundImage).map(picture).find(has); if (im) { p.save(); p.globalAlpha = parseFloat(getComputedStyle(el).opacity); p.drawImage(im, ...all); p.restore(); } }
    else if (el.matches('.gloss')) {
      const b = inside(el, side);
      if (el.matches('.f-gold') && el.offsetWidth) { const g = p.createLinearGradient(b[0], b[1], b[0] + b[2], b[1] + b[3] * 0.45); [[0, '#a8650d'], [0.22, '#e9b14a'], [0.3, '#fff0b4'], [0.38, '#e0a02f'], [0.62, '#b06c10'], [0.85, '#f6cd72'], [1, '#c27d18']].forEach(([n, c]) => g.addColorStop(n as number, c as string)); p.save(); p.globalCompositeOperation = 'overlay'; p.fillStyle = g; p.fillRect(...b); p.restore(); }
      const im = el.matches('.f-cracks') ? url(getComputedStyle(el).backgroundImage).map(picture).find(has) : undefined; if (im) { const iw = b[2] * 0.78, ih = (iw * im.naturalHeight) / im.naturalWidth; p.save(); p.beginPath(); p.rect(...b); p.clip(); for (let x = b[0] + (b[2] - iw) / 2 - iw; x < b[0] + b[2]; x += iw) for (let y = b[1] + (b[3] - ih) / 2 - ih; y < b[1] + b[3]; y += ih) p.drawImage(im, x, y, iw, ih); p.restore(); }
    } else if (el.matches('.motes, .live, .over') || el.querySelector(':scope > canvas')) skin(el);
  }
  if (e) frame(p, all, e, edges(s));
  if (side.matches('.stone')) { p.fillStyle = '#9a968e30'; p.fillRect(...all); p.fillStyle = '#5551'; for (let y = 0; y < tall; y += 13) for (let x = 0; x < w; x += 11) { p.beginPath(); p.arc(x + 2.4, y + 3.9, 2, 0, 7); p.fill(); } }
  p.restore();
  // Plates lie on top of everything, and stay readable through ice.
  const ice = side.closest('.iced') ? picture('./ui/acts/ferns.webp') : null, iced = () => { if (ice && has(ice)) { p.save(); rounded(); p.clip(); p.drawImage(ice, ...all); p.restore(); } }, power = side.querySelector<HTMLElement>(':scope > .power'), plates = [...side.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.matches('.cost, .name, .badges, .pencil') && el.offsetWidth > 0);
  const title = plates.find((x) => x.matches('.name')), rare = title?.querySelector<HTMLElement>('.sheen');
  for (const el of plates) {
    if (el === title && rare) { const b = inside(el, side); p.save(); p.beginPath(); p.roundRect(...b, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0); p.clip(); const g = p.createLinearGradient(b[0], 0, b[0] + b[2], 0); ['#f3b7c6', '#f0c49c', '#cfd592', '#9fdcc0', '#a3cdf4', '#d3bdf0'].forEach((c, i) => g.addColorStop(i / 5, c)); p.fillStyle = g; p.fillRect(...b); skin(rare); p.restore(); }
    plate(p, el, side);
  }
  iced();
  if (power?.offsetWidth) { const s2 = getComputedStyle(power); p.save(); if (s2.filter !== 'none') p.filter = s2.filter; plate(p, power, side); p.restore(); const [x, y, pw, ph] = inside(power, side); shot.keep = [x / w, y / tall, (x + pw) / w, (y + ph) / tall]; }
  return shot;
}

/** Take a picture of the sign of a room: its frame, its picture, its name and its rule. Its scores hang in front and aren't on it. */
export function shootSign(el: HTMLElement, k: number): Shot | null {
  const w = el.offsetWidth, tall = el.offsetHeight; if (!w || !tall) return null;
  const cv = h('canvas'), s = getComputedStyle(el), e = parseFloat(s.borderTopWidth) || 0, r = el.getBoundingClientRect(); cv.width = Math.round(w * k); cv.height = Math.round(tall * k);
  const p = cv.getContext('2d')!; p.scale(cv.width / w, cv.height / tall); p.imageSmoothingQuality = 'high'; p.fillStyle = '#180e16'; p.fillRect(0, 0, w, tall);
  const im = url(s.backgroundImage).map(picture).find(has), iw = w - 2 * e, ih = tall - 2 * e;
  if (im) { p.save(); p.beginPath(); p.rect(e, e, iw, ih); p.clip(); cover(p, im, [e, e, iw, ih], 'cover', 0.38); p.restore(); }
  const sign = el.querySelector<HTMLElement>('.plate');
  if (sign?.offsetWidth) {
    const q = getComputedStyle(sign), b = sign.getBoundingClientRect(); p.fillStyle = q.backgroundColor; p.fillRect(b.left - r.left, b.top - r.top, b.width, b.height);
    const walk = document.createTreeWalker(sign, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const o = getComputedStyle(n.parentElement!); p.font = `${o.fontWeight} ${o.fontSize} ${o.fontFamily}`; p.textBaseline = 'alphabetic'; p.textAlign = 'left'; const m = p.measureText('H');
      for (const part of n.data.matchAll(/\S+/g)) { range.setStart(n, part.index); range.setEnd(n, part.index + part[0].length); const a = range.getBoundingClientRect(); if (!a.width) continue; const y = a.top - r.top + a.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2; p.shadowColor = '#000'; p.shadowBlur = 5 * k; p.fillStyle = '#000'; p.fillText(part[0], a.left - r.left, y); p.fillStyle = o.color; p.fillText(part[0], a.left - r.left, y); p.shadowBlur = 0; }
    }
  }
  // The frame is cut from a photograph, in nine pieces.
  const f = url(s.borderImageSource).map(picture).find(has), cut = s.borderImageSlice.split(' ').map(parseFloat).filter((v) => v > 0);
  if (f && cut.length) { const [t, rt = t, bt = t, l = rt] = cut, W = f.naturalWidth, H = f.naturalHeight, X = [[0, l, 0, e], [l, W - l - rt, e, iw], [W - rt, rt, w - e, e]], Y = [[0, t, 0, e], [t, H - t - bt, e, ih], [H - bt, bt, tall - e, e]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) p.drawImage(f, X[i][0], Y[j][0], X[i][1], Y[j][1], X[i][2], Y[j][2], X[i][3], Y[j][3]); }
  else frame(p, [0, 0, w, tall], e, edges(s));
  return { cv, over: [0, 0], keep: [9, 9, 10, 10], art: [e / w, e / tall, iw / w, ih / tall] };
}

/** Take a picture of a plate by itself, such as a score on a sign. */
export function shootPlate(el: HTMLElement, k: number): Shot | null {
  const w = el.offsetWidth, tall = el.offsetHeight; if (!w || !tall) return null; const cv = h('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(tall * k); const p = cv.getContext('2d')!; p.scale(cv.width / w, cv.height / tall); const root = el.offsetParent as HTMLElement, [x, y] = inside(el, root); p.translate(-x, -y);
  plate(p, el, root); return { cv, over: [0, 0], keep: [9, 9, 10, 10], art: [0, 0, 1, 1] };
}
/** Only the Power of a card, with another number on it. */
export function shootPower(side: HTMLElement, text: string, k: number): HTMLCanvasElement | null {
  const el = side.querySelector<HTMLElement>(':scope > .power'); if (!el?.offsetWidth) return null; const was = [...el.childNodes], [x, y, w, tall] = inside(el, side), cv = h('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(tall * k);
  const p = cv.getContext('2d')!; p.scale(k, k); p.translate(-x, -y); el.style.width = `${w}px`; el.replaceChildren(text); plate(p, el, side); el.replaceChildren(...was); el.style.width = ''; return cv;
}

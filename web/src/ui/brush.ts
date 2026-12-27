import { artUrl } from './card';
import { calm, h } from './dom';
import { BRUSHES } from './prizes';
import { sound } from './sound';
import { store } from './store';

// The paintbrushes are pointers you can win, and the only ones that do something: hold the left button and they paint. The paint dries up and is gone a moment later.
// Nothing here is a made-up colour. Every stroke is loaded with paint from one picture by a painter who laid it on thick, a row of its pixels for each hair of the brush.

const held = () => BRUSHES[store.museum.table.pointer];
/** How wide the brush is on screen, how many hairs it has, and how long the paint stays once you let go. */
const WIDE = 30, HAIRS = 44, STAYS = 1300, FADES = 1100;
/** The brush only paints where a click wouldn't do anything else. */
const TAKEN = 'button, a, input, select, textarea, label, summary, .card, [role=button], [role=tab], .kw';

interface Jar { px: Uint8ClampedArray; w: number; h: number }
const jars = new Map<string, Jar>(), asked = new Set<string>();
/** Fetch the paint, so the first stroke doesn't have to wait for it. */
export function openJars(): void {
  for (const id of held()?.jars ?? []) {
    if (asked.has(id)) continue;
    asked.add(id);
    const i = new Image(); i.src = artUrl(id);
    i.decode().then(() => {
      const cv = h('canvas'), c = cv.getContext('2d', { willReadFrequently: true })!;
      cv.width = i.naturalWidth; cv.height = i.naturalHeight; c.drawImage(i, 0, 0);
      jars.set(id, { px: c.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height });
    }).catch(() => asked.delete(id));
  }
}

/** A hair of the brush: where it sits, how thick and light its paint is, how soon it runs dry, how late it touches down, and the colour it carries now. */
interface Hair { at: number; thick: number; light: number; dry: number; row: number; late: number; ink: [number, number, number] | null }
/** Where in the picture the brush is dipped: somewhere, or the reddest of a few places. */
function dip(jar: Jar, tries: number): [number, number] {
  let best: [number, number] = [0, 0], most = -Infinity;
  for (let i = 0; i < tries; i++) {
    const at: [number, number] = [Math.random() * jar.w, Math.random() * (jar.h - HAIRS)]; let sum = 0;
    for (let y = 2; y < HAIRS; y += 6) for (let x = 0; x < 80; x += 10) { const j = (Math.floor(at[1] + y) * jar.w + Math.floor(at[0] + x) % jar.w) * 4; sum += jar.px[j] * 1.2 - (jar.px[j + 1] + jar.px[j + 2]) / 2; }
    if (sum > most) { most = sum; best = at; }
  }
  return best;
}
/** One stroke, painted a little further each time the mouse moves. */
function stroke(x0: number, y0: number): { to(x: number, y: number): void; lift(): void } | null {
  const { jars: ids, red } = held() ?? { jars: [] as string[] }, open = ids.flatMap((id) => jars.get(id) ?? []), jar = open[Math.floor(Math.random() * open.length)];
  if (!jar) return null;
  const k = Math.min(2, devicePixelRatio), cv = h('canvas.paint', { 'aria-hidden': 'true' }), c = cv.getContext('2d')!;
  cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k); c.scale(k, k); c.lineCap = 'round';
  // An open window lies over the rest of the page, so the paint has to go on the window.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(cv);
  const from = dip(jar, red ? 60 : 1), hairs: Hair[] = Array.from({ length: HAIRS }, (_, i) => {
    const at = (i / (HAIRS - 1)) * 2 - 1 + (Math.random() - 0.5) * 0.12;
    return { at, thick: 0.8 + Math.random() ** 2 * 2.6, light: 0.76 + Math.random() * 0.46, dry: Math.random() * (1.15 - 0.6 * Math.abs(at)), row: Math.floor(from[1] + i), late: Math.random() * 16 * (0.4 + Math.abs(at)), ink: null };
  });
  // Paint hairs in a random order, so they lie over each other like on canvas.
  hairs.sort(() => Math.random() - 0.5);
  let x = x0, y = y0, nx = 0, ny = 0, gone = 0, was = 0, moved = false;
  const line = (q: Hair, ax: number, ay: number, bx: number, by: number, thick: number) => {
    c.strokeStyle = `rgb(${q.ink!.map((v) => v * q.light).join(' ')})`; c.lineWidth = thick;
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
  };
  const paint = (tx: number, ty: number) => {
    const d = Math.hypot(tx - x, ty - y), ux = (tx - x) / d, uy = (ty - y) / d;
    if (!moved) { nx = -uy; ny = ux; }
    // The brush turns into its new direction, not at once.
    const t = Math.min(1, d / 14), mx = nx + (-uy - nx) * t, my = ny + (ux - ny) * t, m = Math.hypot(mx, my) || 1, qx = mx / m, qy = my / m;
    gone += d;
    // It touches down on its tip, and flattens as you press on.
    const wide = (WIDE / 2) * Math.min(1, 0.4 + gone / 60) * (1 + 0.07 * Math.sin(gone * 0.021 + from[0]) + 0.05 * Math.sin(gone * 0.057));
    for (const q of hairs) {
      // The longer the stroke, the more hairs run dry, and then they only catch now and then.
      const worn = Math.min(0.85, 0.06 + gone / 1100);
      if (gone < q.late || (q.dry < worn && Math.sin(gone * (0.03 + q.dry * 0.05) + q.row * 2.4) < 0.45)) continue;
      const u = Math.floor(from[0] + gone * 0.22 + q.late * 3) % (2 * jar.w), i = (q.row * jar.w + (u < jar.w ? u : 2 * jar.w - 1 - u)) * 4;
      // Colours run into each other along the hair.
      q.ink = q.ink ? [0, 1, 2].map((j) => q.ink![j] + (jar.px[i + j] - q.ink![j]) * 0.22) as Hair['ink'] : [jar.px[i], jar.px[i + 1], jar.px[i + 2]];
      line(q, x + nx * q.at * (was || wide), y + ny * q.at * (was || wide), tx + qx * q.at * wide, ty + qy * q.at * wide, q.thick);
    }
    x = tx; y = ty; nx = qx; ny = qy; was = wide;
    if (!moved) { moved = true; sound.daub(); }
  };
  return {
    // In short steps, so a quick flick of the mouse still bends like a brush.
    to(tx, ty) {
      const d = Math.hypot(tx - x, ty - y), n = Math.ceil(d / 7), ax = x, ay = y;
      if (d >= 3) for (let i = 1; i <= n; i++) paint(ax + ((tx - ax) * i) / n, ay + ((ty - ay) * i) / n);
    },
    lift() {
      // A click without moving leaves a dab.
      if (!moved) for (let i = 1; i < 6; i++) paint(x0 + i * 2.4, y0 + i * 3);
      // The hairs leave the canvas one by one, not all along one line.
      for (const q of hairs) if (q.ink && gone >= q.late) {
        const on = Math.random() * 15 * (1.1 - Math.abs(q.at)), ax = x + nx * q.at * was, ay = y + ny * q.at * was;
        line(q, ax, ay, ax + ny * on, ay - nx * on, q.thick * 0.8);
      }
      const end = cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm.matches ? 1 : FADES, delay: STAYS, easing: 'ease-in', fill: 'forwards' });
      end.onfinish = () => cv.remove();
    },
  };
}

/** Listen for the brushes. They only paint while one of them is the pointer you've chosen. */
export function takeUpBrush(): void {
  openJars();
  document.addEventListener('pointerdown', (e) => {
    if (!held() || e.pointerType !== 'mouse' || e.button || (e.target as Element).closest(TAKEN)) return;
    openJars();
    const s = stroke(e.clientX, e.clientY);
    if (!s) return;
    const move = (ev: PointerEvent) => { const all = ev.getCoalescedEvents(); for (const p of all.length ? all : [ev]) s.to(p.clientX, p.clientY); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('blur', up); s.lift(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  });
}

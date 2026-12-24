import { calm, h } from './dom';

// How cards move. A card element holds a "leaf" with a front and, while it turns over, a reverse side.
// The card itself travels across the screen; the leaf tilts and flips. Keeping the two apart lets a card do both at once.

const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));
const middle = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;

const trips = new WeakMap<HTMLElement, Animation>();
/** Drop any trip in progress, so the card can be measured where it really belongs. */
export function settle(el: HTMLElement): void { trips.get(el)?.cancel(); trips.delete(el); }

/** Fly a card from where it was to where it is now, lifting off the table on the way. */
export function travel(el: HTMLElement, leaf: HTMLElement, from: DOMRect, ms: number, delay = 0, swing = true): void {
  const to = el.getBoundingClientRect();
  if (calm.matches || !to.width || !from.width) return;
  const [x0, y0] = middle(from), [x1, y1] = middle(to), dx = x0 - x1, dy = y0 - y1, k = from.width / to.width, far = Math.hypot(dx, dy);
  if (far < 2 && Math.abs(k - 1) < 0.02) return;
  const lift = Math.min(1, far / 160), up = Math.min(46, far * 0.16);
  const trip = el.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${k})`, zIndex: 30 },
    { transform: `translate(${dx * 0.42}px,${dy * 0.42 - up}px) scale(${(k * 0.42 + 0.58) * (1 + 0.14 * lift)})`, zIndex: 30, offset: 0.45 },
    { transform: 'translate(0px,0px) scale(1)', zIndex: 30 },
  ], { duration: ms, delay, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'backwards' });
  trips.set(el, trip);
  if (swing && lift > 0.3) leaf.animate([
    { transform: 'rotateY(0deg) rotateX(0deg) rotateZ(0deg)' },
    { transform: `rotateY(${clamp(-dx / 14, 26)}deg) rotateX(${clamp(dy / 14, 22)}deg) rotateZ(${clamp(-dx / 50, 7)}deg)`, offset: 0.4 },
    { transform: `rotateY(${clamp(dx / 50, 6)}deg) rotateX(${clamp(-dy / 50, 6)}deg) rotateZ(0deg)`, offset: 0.86 },
    { transform: 'rotateY(0deg) rotateX(0deg) rotateZ(0deg)' },
  ], { duration: ms, delay, easing: 'ease-in-out' });
}

/** Turn a card over: it starts on the side it used to show and ends on its front. */
export function turn(leaf: HTMLElement, was: HTMLElement, ms: number, delay = 0): void {
  if (calm.matches) return;
  leaf.querySelector(':scope > .reverse')?.remove();
  was.classList.add('reverse');
  leaf.append(was);
  const a = leaf.animate([
    { transform: 'rotateY(180deg) scale(1)' }, { transform: 'rotateY(90deg) scale(1.1)' }, { transform: 'rotateY(0deg) scale(1)' },
  ], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' });
  a.onfinish = a.oncancel = () => was.remove();
}

/** A card touching down: a small press into the wall. */
export function land(leaf: HTMLElement): void {
  if (!calm.matches) leaf.animate([{ transform: 'scale(1.07)' }, { transform: 'scale(.95)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
}

/** A new picture being painted: strokes run back and forth down a bare canvas until it's covered. */
export function paintIn(leaf: HTMLElement, ms: number): void {
  if (calm.matches) return;
  const rows = 6, linen = h('span.linen', null, ...Array.from({ length: rows }, () => h('i')));
  leaf.append(linen);
  [...linen.children].forEach((row, i) => {
    const a = row.animate([{ transform: 'scaleX(1.04) skewX(0deg)' }, { transform: 'scaleX(0) skewX(-30deg)' }],
      { duration: (ms / rows) * 1.7, delay: ms * 0.12 + (i * ms * 0.78) / rows, easing: 'ease-in-out', fill: 'both' });
    (row as HTMLElement).style.transformOrigin = i % 2 ? '0 50%' : '100% 50%';
    if (i === rows - 1) a.onfinish = () => linen.remove();
  });
}

/** A card pulled out of shape like warm wax, while its Cost and Power slide past each other into the other's place. */
export function bend(leaf: HTMLElement, ms: number): void {
  if (calm.matches) return;
  leaf.animate([
    { transform: 'none' }, { transform: 'scale(1.12,.86) skewX(-9deg)', offset: 0.22 }, { transform: 'scale(.84,1.2) skewX(11deg) rotate(2deg)', offset: 0.5 },
    { transform: 'scale(1.06,.95) skewX(-4deg)', offset: 0.76 }, { transform: 'none' },
  ], { duration: ms, easing: 'ease-in-out' });
  const [a, b] = ['.cost', '.power'].map((k) => leaf.querySelector<HTMLElement>(`.face ${k}`));
  if (!a || !b) return;
  const dx = b.offsetLeft + b.offsetWidth / 2 - a.offsetLeft - a.offsetWidth / 2, dy = b.offsetTop + b.offsetHeight / 2 - a.offsetTop - a.offsetHeight / 2;
  for (const [el, s] of [[a, 1], [b, -1]] as const) el.animate([
    { translate: `${dx * s}px ${dy * s}px`, scale: '1' }, { translate: `${dx * s}px ${dy * s}px`, scale: '1.35', offset: 0.2 },
    { translate: `${(dx * s) / 2}px ${(dy * s) / 2 + 14 * s}px`, scale: '1.45', offset: 0.5 }, { translate: '0px 0px', scale: '1.35', offset: 0.8 }, { translate: '0px 0px', scale: '1' },
  ], { duration: ms, easing: 'ease-in-out' });
}

/** A copy of a card that can fly on after the real one has left the game. */
export function ghost(root: HTMLElement, rect: DOMRect, size: number, front: HTMLElement): { el: HTMLElement; leaf: HTMLElement; start: string } {
  const leaf = h('span.leaf', null, front), el = h('div.card.ghost', { style: `--cw:${size}px` }, leaf);
  const [x, y] = middle(rect);
  el.style.left = `${x - size / 2}px`; el.style.top = `${y - (size * 2) / 3}px`;
  root.append(el);
  return { el, leaf, start: `translate(0px,0px) scale(${rect.width / size}) rotate(0deg)` };
}

/** A discarded card: held up for a moment, then crumpled and thrown on the pile. */
export function toss(g: ReturnType<typeof ghost>, show: [number, number], pile: DOMRect, ms: number): Promise<void> {
  const r = g.el.getBoundingClientRect(), [px, py] = middle(pile), [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
  const sx = show[0] - x, sy = show[1] - y;
  if (calm.matches) { g.el.remove(); return Promise.resolve(); }
  g.leaf.animate([
    { transform: 'rotateX(0deg) rotateY(0deg) skewX(0deg)', offset: 0 }, { transform: 'rotateX(0deg) rotateY(0deg) skewX(0deg)', offset: 0.55 },
    { transform: 'rotateX(38deg) rotateY(-32deg) skewX(14deg)', offset: 0.72 }, { transform: 'rotateX(12deg) rotateY(150deg) skewX(-8deg)', offset: 1 },
  ], { duration: ms, fill: 'forwards' });
  return finished(g.el.animate([
    { transform: g.start, filter: 'none', easing: 'cubic-bezier(.2,.8,.2,1)' },
    { transform: `translate(${sx}px,${sy}px) scale(1.12) rotate(-2deg)`, filter: 'none', offset: 0.3 },
    { transform: `translate(${sx}px,${sy - 6}px) scale(1.12) rotate(-3deg)`, filter: 'none', offset: 0.58, easing: 'cubic-bezier(.5,0,.8,.6)' },
    { transform: `translate(${px - x}px,${py - y}px) scale(${pile.width / r.width}) rotate(26deg)`, filter: 'grayscale(1) brightness(.6)' },
  ], { duration: ms, fill: 'forwards' }), g.el);
}

/** A chosen card: it lifts, then slides into the drawer that was waiting for it. */
export function stow(g: ReturnType<typeof ghost>, to: DOMRect, ms: number): Promise<void> {
  const r = g.el.getBoundingClientRect(), [px, py] = middle(to), dx = px - r.left - r.width / 2, dy = py - r.top - r.height / 2;
  if (calm.matches) { g.el.remove(); return Promise.resolve(); }
  return finished(g.el.animate([
    { transform: g.start, opacity: 1, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { transform: 'translate(0px,-26px) scale(1.1) rotate(-2deg)', opacity: 1, offset: 0.34, easing: 'cubic-bezier(.6,0,.5,1)' },
    { transform: `translate(${dx}px,${dy}px) scale(${Math.max(0.16, (to.height / r.height) * 1.5)}) rotate(5deg)`, opacity: 0.25 },
  ], { duration: ms, fill: 'forwards' }), g.el);
}

/** A used Sketch: the sheet lifts off the wall, rolls itself up and slides into the portfolio for good. */
export function roll(g: ReturnType<typeof ghost>, pile: DOMRect, ms: number): Promise<void> {
  const r = g.el.getBoundingClientRect(), [px, py] = middle(pile), dx = px - r.left - r.width / 2, dy = py - r.top - r.height / 2;
  if (calm.matches) { g.el.remove(); return Promise.resolve(); }
  g.leaf.animate([
    { transform: 'scaleX(1) skewY(0deg)', filter: 'none', offset: 0 }, { transform: 'scaleX(1.02) skewY(-3deg)', filter: 'none', offset: 0.22, easing: 'cubic-bezier(.6,0,.4,1)' },
    { transform: 'scaleX(.16) skewY(0deg)', filter: 'sepia(.5) brightness(.85)', offset: 0.62 }, { transform: 'scaleX(.16) skewY(0deg)', filter: 'sepia(.6) brightness(.75)', offset: 1 },
  ], { duration: ms, fill: 'forwards' });
  return finished(g.el.animate([
    { transform: g.start }, { transform: 'translate(0px,-22px) scale(1.1) rotate(-3deg)', offset: 0.24 },
    { transform: 'translate(0px,-26px) scale(1.05) rotate(9deg)', offset: 0.62, easing: 'cubic-bezier(.5,0,.6,1)' },
    { transform: `translate(${dx}px,${dy}px) scale(${(pile.height / r.height) * 0.9}) rotate(38deg)` },
  ], { duration: ms, fill: 'forwards' }), g.el);
}

const finished = (a: Animation, el: HTMLElement) => new Promise<void>((done) => { a.onfinish = a.oncancel = () => { el.remove(); done(); }; });

/** A destroyed card: slashed from corner to corner, then its paint flakes off and blows away to the pile. */
export function flake(root: HTMLElement, rect: DOMRect, art: HTMLImageElement | null, pile: DOMRect, ms: number): Promise<void> {
  if (calm.matches) return Promise.resolve();
  const dpr = Math.min(2, devicePixelRatio), cv = h('canvas.flakes'), c = cv.getContext('2d')!, W = rect.width, H = rect.height;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  root.append(cv);
  // The painting as it hung, frame and all.
  const pic = document.createElement('canvas'), p = pic.getContext('2d')!, edge = W * 0.032;
  pic.width = Math.ceil(W * dpr); pic.height = Math.ceil(H * dpr);
  p.scale(dpr, dpr);
  p.fillStyle = '#dcb263'; p.fillRect(0, 0, W, H);
  if (art?.naturalWidth) {
    const w = W - 2 * edge, t = H - 2 * edge, k = Math.max(w / art.naturalWidth, t / art.naturalHeight), sw = w / k, sh = t / k;
    p.drawImage(art, (art.naturalWidth - sw) / 2, (art.naturalHeight - sh) / 2, sw, sh, edge, edge, w, t);
  } else { p.fillStyle = '#263a78'; p.fillRect(edge, edge, W - 2 * edge, H - 2 * edge); }
  const cols = 13, rows = 17, bw = W / cols, bh = H / rows, [tx, ty] = middle(pile);
  const bits = Array.from({ length: cols * rows }, (_, i) => {
    const u = (i % cols + 0.5) / cols, v = (Math.floor(i / cols) + 0.5) / rows, off = (u + v - 1) / 1.4; // distance from the slash
    return { u, v, wait: 0.16 + Math.abs(off) * 0.34 + Math.random() * 0.08, vx: (Math.sign(off) || 1) * (20 + Math.random() * 60) + (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 70, spin: (Math.random() - 0.5) * 9 };
  });
  const t0 = performance.now();
  return new Promise((done) => {
    const draw = (now: number) => {
      const t = (now - t0) / ms;
      if (t >= 1 || !cv.isConnected) { cv.remove(); done(); return; }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, innerWidth, innerHeight);
      for (const b of bits) {
        const s = Math.max(0, Math.min(1, (t - b.wait) / (1 - b.wait))), pull = s ** 3, x0 = rect.left + b.u * W, y0 = rect.top + b.v * H;
        const x = (x0 + b.vx * s) * (1 - pull) + tx * pull, y = (y0 + b.vy * s + 120 * s * s) * (1 - pull) + ty * pull, k = 1 - 0.72 * s;
        c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
        c.rotate(b.spin * s); c.scale(k, s ? k * Math.cos(b.spin * s * 2) : k);
        c.globalAlpha = s > 0.85 ? (1 - s) / 0.15 : 1;
        c.drawImage(pic, (b.u * W - bw / 2) * dpr, (b.v * H - bh / 2) * dpr, bw * dpr, bh * dpr, -bw / 2 - 0.4, -bh / 2 - 0.4, bw + 0.8, bh + 0.8);
      }
      c.globalAlpha = 1;
      if (t < 0.26) { // the slash
        const a = Math.min(1, t / 0.12);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.lineCap = 'round'; c.lineWidth = 5 * (1 - Math.max(0, t - 0.12) / 0.14); c.strokeStyle = '#fff6dc';
        c.beginPath(); c.moveTo(rect.right + 10, rect.top - 10); c.lineTo(rect.right + 10 - (W + 20) * a, rect.top - 10 + (H + 20) * a); c.stroke();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
}

// ---- in the hand --------------------------------------------------------------------------------------

/** Lean a card towards the pointer. The picture and the numbers shift by different amounts, which gives it depth. */
function pose(el: HTMLElement, leaf: HTMLElement, x: number, y: number, z = 0, skew = 0): void {
  leaf.style.transform = `rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg) skewX(${skew}deg)`;
  el.style.setProperty('--px', (y / 24).toFixed(3)); el.style.setProperty('--py', (-x / 24).toFixed(3));
}
function relax(el: HTMLElement, leaf: HTMLElement): void { leaf.style.transform = ''; el.style.removeProperty('--px'); el.style.removeProperty('--py'); }

/** Tilt under the mouse. */
export function tilt(el: HTMLElement, leaf: HTMLElement): void {
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm.matches || el.classList.contains('dragging')) return;
    const r = el.getBoundingClientRect();
    pose(el, leaf, -((e.clientY - r.top) / r.height - 0.5) * 20, ((e.clientX - r.left) / r.width - 0.5) * 26);
  });
  el.addEventListener('pointerleave', () => { if (!el.classList.contains('dragging')) relax(el, leaf); });
}

/**
 * Carry a card on a spring. It trails behind the pointer, leans into the direction it's going,
 * and keeps swinging a little after you stop, so it feels like something held by one corner.
 */
export function carry(el: HTMLElement, leaf: HTMLElement): { to(dx: number, dy: number): void; drop(): void } {
  let tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, ax = 0, ay = 0, wx = 0, wy = 0, last = performance.now(), frame = 0;
  const step = (now: number) => {
    const still = calm.matches, n = 4, dt = Math.min(0.034, (now - last) / 1000) / n;
    last = now;
    for (let i = 0; i < n; i++) {
      vx += ((tx - x) * 620 - vx * 40) * dt; vy += ((ty - y) * 620 - vy * 40) * dt;
      x += vx * dt; y += vy * dt;
      // The lean chases the speed on a looser spring, which is what makes it swing.
      wx += ((clamp(-vy / 26, 34) - ax) * 170 - wx * 13) * dt; wy += ((clamp(vx / 26, 38) - ay) * 170 - wy * 13) * dt;
      ax += wx * dt; ay += wy * dt;
    }
    if (still) { x = tx; y = ty; ax = ay = 0; }
    el.style.transform = `translate(${x}px,${y}px) scale(1.16)`;
    pose(el, leaf, ax, ay, ay * 0.3, clamp(-ay * 0.22, 8));
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return { to: (dx, dy) => { tx = dx; ty = dy; }, drop: () => { cancelAnimationFrame(frame); el.style.transform = ''; relax(el, leaf); } };
}

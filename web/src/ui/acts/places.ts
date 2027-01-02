import { last, rest } from './moves';
import { type Act, become, type Copy, crumbs, dust, gap, hit, jolt, later, line, of, orb, put, quake, type Scene, shine, smash, sparks, timed, WARM, wave } from './scene';
import { bump, CH, clamp, CW, dice, in2, mix, out3, type Pt, seg, smooth, span, type Tone } from './stage';

// What rooms do. It all starts at the sign, and hits everything it concerns at once.
// `me` is only a spot in the middle of the sign. The sign itself leans out of the wall while it happens.

const COLD: Tone = [0.62, 0.8, 1];
/** Where the sign is, when there is one. */
const spot = (s: Scene): Copy => s.sign ?? s.me;
/** The sign leans out, and its painting lights up. */
export function lean(s: Scene, a = 0, b = 1.3, much = 0.07, tone = WARM): void { const c = s.sign; if (!c) return; const k = bump(s.t, a, a + 0.22, b); c.scl *= 1 + much * k; c.glow = Math.max(c.glow, 0.9 * k); c.halo = tone; c.lit = Math.max(c.lit, 0.22 * k); if (k > 0) c.z = Math.max(c.z, 26); }
const dist = (c: Copy, d: Copy) => Math.hypot(c.hx - d.hx, c.hy - d.hy);

/** The painted crater erupts, and the lava wells out of the sign and runs both ways. Every card burns from the side it reaches first. */
const erupt: Act = {
  main: 'destroy', also: 'buff cost',
  plan(s) { const gone = of(s, 'gone'); timed(gone, 0.85, gap(gone.length, 0.05, 0.3)); const end = later(s, gone, 1.9); s.free = Math.max(2.05, s.hits.length > gone.length ? end + 0.4 : 0); s.end = Math.max(3.3, end + 0.9); },
  run(s) {
    const { t } = s, c = spot(s), gone = of(s, 'gone'), hot = bump(t, 0, 0.5, 3.2), [l, top, r, b] = s.room, half = Math.max(b - c.hy, c.hy - top), front = (half + 40) * seg(t, 0.3, 1.5) ** 0.9, end = -260 + (half + 460) * seg(t, 1.5, 2.95) ** 1.3; lean(s, 0, 1.1, 0.05); c.z = 26; if (hot > 0) { c.mode = 16; c.p = 0.9 * hot; } jolt(s, c, 0.05, 2, 0.9); s.dim = 1 - 0.3 * hot; s.over(1, () => s.fill([0.5, 0.1, 0.02], 0.12 * hot)); rest(s, gone);
    const src: Pt = [c.hx - 0.14 * c.w, c.hy - 0.2 * c.h];
    s.over(28, () => { orb(s, src[0], src[1], 190, [1, 0.42, 0.1], bump(t, 0.05, 0.25, 0.95)); for (let i = 0; i < 30; i++) { const p = (n: number) => dice(i, n, 141), t0 = 0.08 + 0.5 * p(1), f = (t - t0) / (0.62 + 0.2 * p(2)); if (f <= 0 || f >= 1) continue; const vx = (p(3) - 0.5) * 760, up = 560 + 300 * p(4), at = (g: number): Pt => [src[0] + vx * g, src[1] - up * (1 - (1 - g) ** 2) + 260 * g * g], pts = Array.from({ length: 12 }, (_, j) => at(Math.max(0, f - 0.22 + 0.02 * j))), q = at(f); s.band(pts, (u) => (3 + 9 * p(5)) * u + 0.5, { style: 3, tone: [1.3, 0.5, 0.1], alpha: 1 - f ** 3 }); orb(s, q[0], q[1], 9 + 15 * p(5), [1, 0.74, 0.32], 1 - f ** 3); } });
    if (t > 0.3 && t < 3.3) s.over(24, () => s.lava({ at: [c.hx, c.hy], wide: (r - l) / 2 + 6, well: [0.42 * c.w, 0.42 * c.h], front, end, dry: seg(t, 1.8, 2.95) * 1.05, cold: smooth(seg(t, 1.8, 2.9)), seed: 0.31, alpha: 1 - seg(t, 3, 3.25) }));
    gone.forEach((h, i) => { const x = h.c, edge = Math.abs(x.hy - c.hy) - x.h / 2, t0 = 0.3 + 1.2 * clamp((edge + 20 + 90 * dice(i, 4)) / (half + 40)) ** (1 / 0.9); x.face = x.old; if (t > t0) { x.mode = 15; x.q = 1; x.at = [0.3 + 0.4 * dice(i, 5), x.hy < c.hy ? 1 : 0]; x.seed = dice(i, 7); x.p = seg(t, t0, t0 + 0.95); x.lit = 0.2 * bump(t, t0, t0 + 0.4, t0 + 1.2); if (x.p >= 1) x.gone = true; } sparks(s, x.hx, x.hy, 26, t0 + 0.1, 1.2, { key: i }); }); sparks(s, src[0], src[1], 70, 0.1, 1.1, { w: 80, h: 30, rise: 330, key: 12 }); quake(s, 0.15, 7);
  },
};

/** The sign shakes, and blocks of its own painted city come down on the card, which breaks under them. */
const collapse: Act = {
  main: 'destroy', also: 'buff cost',
  plan(s) { const gone = of(s, 'gone'), t = timed(gone, 0.84, gap(gone.length, 0.18, 0.6)), end = later(s, gone, t + 0.7); s.free = Math.max(t + 0.85, s.hits.length > gone.length ? end + 0.4 : 0); s.end = Math.max(t + 1.45, end + 0.9); },
  run(s) {
    const { t } = s, c = spot(s), gone = of(s, 'gone'), end = last(gone), q = bump(t, 0.05, 0.5, end + 0.4), tex = s.pic(s.me.id === 'room.falling-city' ? 'city' : s.me.id); lean(s, 0, end + 0.7, 0.05); c.x += 5 * Math.sin(t * 71) * q; c.rot += 0.008 * Math.sin(t * 57) * q; s.dim = 1 - 0.25 * bump(t, 0, 0.6, s.end); rest(s, gone);
    gone.forEach((h, j) => {
      const x = h.c, t1 = h.at, m = Math.max(0.6, x.w / CW); x.face = x.old; if (t < t1) { x.y += 2.6 * Math.sin(t * 66 + x.hx) * q; x.rot += 0.005 * Math.sin(t * 49 + x.hy + x.hx) * q; }
      s.over(28, () => { for (let i = 0; i < 22; i++) { const p = (n: number) => dice(i, n, j + 90), at = t1 + 0.16 * (p(1) - 0.35), f = seg(t, at - 0.42, at); if (f <= 0 || t > at + 0.02) continue; const w = (62 + 96 * p(2) ** 1.4) * m, a = 0.1 + 0.6 * p(3), b = 0.1 + 0.6 * p(4), z: Pt = [x.hx + (p(5) - 0.5) * CW * 0.95, x.hy + (p(6) - 0.6) * CH * 0.8]; s.bit(tex, z[0] + 40 * (p(7) - 0.5) * (1 - f), mix(x.hy - 520 - 200 * p(8), z[1], f ** 1.7), w, w * 0.8, { rag: 1, rot: f * 3 * (p(9) - 0.5), cut: [a, b, a + 0.16, b + 0.34], tint: [1.15, 1.05, 0.95], seed: p(10), alpha: Math.min(1, f * 8) }); } });
      smash(s, x, t1 + 0.02, [0.5, 0.3], [j % 2 ? 0.3 : -0.3, 0.5], 6 + j); crumbs(s, { x: x.hx, y: x.hy, w: x.w, h: x.h }, 46, tex, t1, { from: [0, 0.1], spread: [1, 0.5], side: 210, fall: 320, up: 110, size: 36, cut: true, key: 20 + j, tint: [0.95, 0.88, 0.8] }); dust(s, x.hx, x.hy + 90 * m, 16, t1, { wide: 330, size: 210, much: 0.42, key: 30 + j }); quake(s, t1, 14);
    });
  },
};

/** The sea in the sign breaks out of it to both sides and takes every card along. */
const swell: Act = {
  main: 'move', also: 'buff cost resist',
  plan(s) { const go = of(s, 'go', 'come'), c = spot(s); go.forEach((h) => { h.go = 0.5 + Math.abs(h.c.was.x - c.hx) / 900; }); const first = go.length ? Math.min(...go.map((h) => h.go!)) : 0.5; timed(go, first, 0.01); go.forEach((h) => { h.go = Math.max(h.go!, h.at); }); const t = Math.max(first, ...go.map((h) => h.go!)), end = later(s, go, t + 1); s.free = Math.max(t + 1, s.hits.length > go.length ? end + 0.4 : 0); s.end = Math.max(2.75, t + 1.3, end + 0.8); },
  run(s) {
    const { t } = s, c = spot(s), go = of(s, 'go', 'come'), [, top, , b] = s.room; lean(s, 0, 2, 0.05); c.mode = 2; c.p = bump(t, 0, 0.4, 2.6); s.dim = 1 - 0.2 * bump(t, 0, 0.6, 2.7); rest(s, go);
    go.forEach((h, i) => { const x = h.c, t0 = h.go!, wet = seg(t, t0 - 0.3, t0), k = seg(t, t0, t0 + 1), e = smooth(k), ride = Math.sin(e * Math.PI), dir = Math.sign(x.to.x - x.was.x) || 1; put(x, h.done ? e : 0); if (k < 1 && wet > 0) { x.mode = 2; x.p = Math.max(smooth(wet) * (1 - k), ride); } x.y += -26 * Math.sin(wet * 2.4) * (1 - k) - 60 * ride + 16 * Math.sin(t * 7 + i * 1.7) * ride; x.rot += dir * (0.06 * Math.sin(t * 6 + i) * wet * (1 - k) + 0.3 * ride); if (k > 0 && k < 1) x.z = 31; else if (k >= 1) jolt(s, x, t0 + 1, 4, 0.25); });
    const rows = [(top + Math.min(top + 300, c.hy)) / 2, (b + Math.max(b - 300, c.hy)) / 2], far = [-c.hx - 120, s.W - c.hx + 120], water = (to: number, y: number, much: number, key: number): Pt[] => Array.from({ length: 60 }, (_, j): Pt => { const u = j / 59; const x = to * u; return [c.hx + x, c.hy + (y - c.hy) * (1 - (1 - Math.min(1, Math.abs(x) / 300)) ** 2.4) + much * Math.sin(Math.abs(x) * 0.008 - t * 7 + key) * Math.min(1, Math.abs(x) / 300)]; }), head = seg(t, 0.14, 1.05) ** 0.8, tail = in2(seg(t, 1.45, 2.6));
    for (const to of far) for (const [y, z, w, cut] of [[rows[0], 6, 175, [0.02, 0.98]], [c.hy, 6, 150, [0.02, 0.98]], [rows[1], 6, 185, [0.02, 0.98]], [rows[0] + 150, 27, 70, [0.5, 0.98]], [rows[1] + 130, 27, 88, [0.5, 0.98]], [c.hy + 110, 27, 74, [0.5, 0.98]]] as [number, number, number, Pt][]) s.over(z, () => s.band(water(to, y, 15, y + to), (u) => 60 + (w - 40) * Math.min(1, (u * Math.abs(to)) / 260) * (1 + 0.12 * Math.sin(u * 14 - t * 6)), { style: 8, tex: s.pic('ninth'), cut, head, tail, seed: y / 1400 + (to > 0 ? 0.2 : -0.2), tone: [0.55, 0.75, 0.7] }));
    s.over(33, () => { for (let i = 0; i < 190; i++) { const p = (n: number) => dice(i, n, 95), t0 = 0.3 + p(1) * 1.3, f = (t - t0) / 0.65; if (f <= 0 || f >= 1) continue; const d = i % 2 ? 1 : -1, w = 4 + 15 * p(2) ** 2; s.bit(s.pic('linen'), c.hx + d * (1100 * seg(t0, 0.32, 1.9) ** 1.1 * (0.7 + 0.3 * p(3)) + 160 * f), mix(top - 20, b + 20, p(4)) - 80 * Math.sin(f * Math.PI) * p(5), w, w, { rag: 1, tint: [0.95, 0.97, 0.9], alpha: 0.8 * (1 - f), seed: p(6) }); } });
  },
};

/** Light falls from the sign onto the card and reads it from top to bottom. The copy slides out of the sign and takes on its colours on the way. */
const trace: Act = {
  main: 'give summon', also: 'buff cost',
  plan(s) { const come = of(s, 'come'), t = timed(come, 0.78, gap(come.length, 0.25, 0.7)), end = later(s, come, t + 1.5); s.free = Math.max(t + 1, s.hits.length > come.length ? end + 0.4 : 0); s.end = Math.max(t + 1.95, end + 0.8); },
  run(s) {
    const { t } = s, c = spot(s), come = of(s, 'come'); lean(s, 0, last(come) + 0.7); rest(s, come);
    come.forEach((h, i) => {
      const x = h.c, g = h.from, d = h.at - 0.78, on = bump(t, d + 0.08, d + 0.25, d + 0.95), read = smooth(seg(t, d + 0.15, d + 0.75));
      if (g) { shine(g, on); s.over(27, () => { const y = g.hy - g.h / 2 + g.h * read, side = Math.sign(g.hy - c.hy), pts: Pt[] = [[g.hx - g.w * 0.5, y], [g.hx, y], [g.hx + g.w * 0.5, y]]; for (const v of [-0.5, 0, 0.5]) s.band(line([c.hx + v * 0.35 * c.w, c.hy + side * 0.1 * c.h], [g.hx + v * g.w * 0.9, y], 12), (u) => 8 + 42 * u * Math.max(0.5, g.w / CW), { style: 6, tone: [0.55, 0.42, 0.2], alpha: 0.55 * on, seed: v }); s.band(pts, 20, { style: 3, tone: [0.5, 0.38, 0.18], alpha: on }); s.band(pts, 3.5, { style: 3, tone: [1, 0.9, 0.65], alpha: on }); }); }
      const go = seg(t, h.at, h.at + 0.82), e = smooth(go); if (!h.done || go <= 0) { x.gone = true; return; }
      x.free = true; x.face = x.now; x.w = CW * x.to.b; x.h = CH * x.to.b; x.x = mix(c.hx, x.to.x, e); x.y = mix(c.hy, x.to.y, e) - 70 * Math.sin(e * Math.PI); x.scl *= mix(0.3, 1, out3(go)); x.rot = x.to.r * e + 0.22 * Math.sin(e * Math.PI) * (i % 2 ? -1 : 1); x.z = go < 0.18 ? 25 : 30; x.alpha *= seg(go, 0, 0.1); x.mode = 17; x.q = seg(t, h.at + 0.67, h.at + 1.47); if (x.q >= 1) x.mode = 0; if (go >= 1) jolt(s, x, h.at + 0.82, 4, 0.25); shine(x, bump(t, h.at + 1.37, h.at + 1.52, h.at + 1.95));
    });
  },
};

/** Snow blows out of the village over both sides, and ice grows over every picture at once. */
const snowed: Act = {
  main: 'frost', also: 'buff',
  plan(s) { const ice = s.hits.filter((h) => h.e.t === 'frost'), t = timed(ice, 0.85, gap(ice.length, 0.05, 0.25)), end = later(s, ice, t + 0.9); s.free = Math.max(t + 0.75, s.hits.length > ice.length ? end + 0.4 : 0); s.end = Math.max(t + 1.7, end + 0.8); },
  run(s) {
    const { t } = s, c = spot(s), ice = s.hits.filter((h) => h.e.t === 'frost'), all = ice.length > 1, sides = [...new Set(ice.map((h) => Math.sign(h.c.hy - c.hy) || 1))], [l, , r] = s.room; lean(s, 0, 1.6, 0.07, COLD); s.dim = 1 - 0.2 * bump(t, 0, 0.5, s.end); rest(s, ice);
    for (const h of ice) { const x = h.c, t0 = h.at - 0.45; if (h.done) become(s, x, h.at + 1, h.at + 1.55); if (t > t0 && t < h.at + 1.55) { x.mode = 7; x.p = out3(seg(t, t0, t0 + 1.7)) * 0.84; x.seed = 0.2 + 0.6 * dice(x.uid, 3); } shine(x, 0.5 * bump(t, h.at, h.at + 0.15, h.at + 0.8), COLD); }
    s.over(30, () => { for (let i = 0; i < (all ? 130 : 70); i++) { const p = (n: number) => dice(i, n, 97), t0 = 0.05 + p(1) * (all ? 1.2 : 0.8), f = (t - t0) / (1.1 + p(2) * 0.6); if (f <= 0 || f >= 1) continue; const u = out3(f), side = sides[i % sides.length], x = mix(c.hx + (p(3) - 0.5) * 0.7 * c.w, all ? mix(l - 60, r + 60, p(4)) : ice[0].c.hx + (p(4) - 0.5) * 420, u) + 26 * Math.sin(t * 3 + i), y = mix(c.hy, c.hy + side * (0.3 * c.h + 420 * p(5)), u), w = 9 + 28 * p(6) ** 2.2, n = i % 7; s.bit(s.pic('flakes'), x, y, w, w, { cut: [n / 7, 0, (n + 1) / 7, 1], rot: t * (p(7) - 0.5) * 3 + i, alpha: Math.sin(f * Math.PI) ** 0.6 }); } });
  },
};

/** Mist rolls out of the churchyard, and the lost card comes out of the sign, still covered in earth. */
const graveyard: Act = {
  main: 'exhume summon', also: 'buff cost',
  plan(s) { const up = of(s, 'come', 'go'), t = timed(up, 0.4, gap(up.length, 0.28, 0.9)), end = later(s, up, t + 1.5); s.free = Math.max(t + 1.35, s.hits.length > up.length ? end + 0.4 : 0); s.end = Math.max(t + 2.3, end + 0.8); },
  run(s) {
    const { t } = s, c = spot(s), up = of(s, 'come', 'go'); lean(s, 0, last(up) + 1.3, 0.07, COLD); s.dim = 1 - 0.3 * bump(t, 0, 0.6, s.end); rest(s, up);
    up.forEach((h, n) => {
      const x = h.c, d = h.at - 0.4, z: Pt = h.done ? [x.to.x, x.to.y] : h.aim, side = Math.sign(z[1] - c.hy) || 1, m = Math.max(0.5, x.to.b), rise = smooth(seg(t, d + 0.4, d + 1.25));
      for (let i = 0; i < 7; i++) { const head = out3(seg(t, d + 0.05 + i * 0.05, d + 0.95 + i * 0.05)), v = (i - 3) / 3; s.over(i % 2 ? 31 : 8, () => s.band(wave([c.hx + v * 0.3 * c.w, c.hy + side * 0.1 * c.h], [z[0] + v * 250, z[1] + side * (40 + 60 * (i % 2))], v * 0.3 * side, 36, 18, t * 0.7, i), (u) => 12 + 62 * u, { style: 5, tone: [0.36, 0.42, 0.48], head, alpha: 0.6 * bump(t, d + 0.05, d + 0.7, d + 2.5), seed: i * 0.19 })); }
      if (!h.done || rise <= 0) x.gone = true;
      else { x.free = true; x.face = x.now; x.w = CW * x.to.b; x.h = CH * x.to.b; x.x = mix(c.hx, x.to.x, rise); x.y = mix(c.hy, x.to.y, rise); x.rot = x.to.r; x.alpha *= seg(t, d + 0.4, d + 0.55); x.scl *= mix(0.34, 1, out3(seg(t, d + 0.4, d + 1.25))); if (t < d + 2.1) { x.mode = 13; x.p = span(t, d + 1.05, d + 2.1); x.seed = 0.35 + 0.1 * n; } x.rot += 0.05 * Math.sin(t * 23) * (1 - seg(t, d + 0.6, d + 1.4)); x.shade = 0.4 * (1 - seg(t, d + 0.7, d + 1.3)); x.z = rise < 1 ? 29 : 13; shine(x, bump(t, d + 2.1, d + 2.22, d + 2.8)); }
      s.over(33, () => { for (let i = 0; i < 80; i++) { const p = (k: number) => dice(i, k, 98 + n), t0 = d + 0.35 + p(1) * 1.35, f = (t - t0) / (0.55 + 0.3 * p(3)); if (f <= 0 || f >= 1) continue; const w = (5 + 20 * p(4) ** 2.4) * m, e = smooth(seg(t0, d + 0.4, d + 1.25)); s.bit(s.pic('gravedigger'), mix(c.hx, z[0], e) + (p(5) - 0.5) * CW * m * mix(0.6, 1.05, e) + (p(6) - 0.5) * 90 * f, mix(c.hy, z[1] + (p(2) - 0.5) * CH * 0.9 * m, e) - 26 * f + 300 * f * f, w, w * (0.6 + 0.4 * p(7)), { rag: 1, rot: f * 8 * (p(8) - 0.5), cut: [0.35 + 0.3 * p(9), 0.55 + 0.25 * p(10), 0.45 + 0.3 * p(9), 0.65 + 0.25 * p(10)], tint: [1.5, 0.95, 0.6], alpha: Math.min(1, f * 10) * (1 - f ** 4), seed: p(11) }); } });
    });
  },
};

/** A drop falls into the pond, the rings run out over the wall, and the water rises in the card as they pass. */
const ripples: Act = {
  main: 'buff', near: true,
  plan(s) { const c = spot(s); let t = 0; for (const h of s.hits) if (h.kind !== 'note') h.at = t = Math.max(t, 0.25 + dist(h.c, c) / 620); s.free = t + 0.5; s.end = t + 1.2; },
  run(s) {
    const { t } = s, c = spot(s), R = [0, 1, 2, 3, 4].map((i) => Math.max(0, (t - 0.18 - i * 0.18) * 620)), src: Pt = [c.hx, c.hy], off = 1 - seg(t, s.end - 0.4, s.end); lean(s, 0, 1.5); c.mode = 2; c.p = 0.8 * bump(t, 0.1, 0.4, 1.9); s.over(28, () => s.rings(src, R, [0.5, 0.8, 0.6], 0.34 * off)); s.over(7, () => orb(s, c.hx, c.hy, 620, [0.05, 0.12, 0.08], bump(t, 0.1, 0.7, s.end)));
    const mine = s.hits.filter((h) => h.kind !== 'note').map((h) => h.c); for (const x of s.near) if (!mine.includes(x)) { x.mode = 12; x.rings = R; x.src = src; x.tone = [0.45, 0.8, 0.55].map((v) => v * off); }
    for (const h of s.hits) { if (h.kind === 'note') continue; const x = h.c; if (t > h.at - 0.45 && t < h.at + 0.8) { x.mode = 2; x.p = 0.9 * bump(t, h.at - 0.45, h.at - 0.05, h.at + 0.8); } x.scl *= 1 + 0.05 * bump(t, h.at - 0.45, h.at, h.at + 0.6); hit(s, h); }
  },
};

export const PLACES: Record<string, Act> = { erupt, collapse, swell, trace, snowed, graveyard, ripples };

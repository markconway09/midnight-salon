import { flames, leap } from './power';
import { type Act, also, become, type Copy, crumbs, dust, flip, gap, type Hit, hit, home, jolt, journey, later, lift, of, orb, parted, put, quake, type Scene, shine, size, slash, smash, sparks, stir, timed, WARM, wave } from './scene';
import { bow, bump, CH, clamp, CW, dice, in2, mix, out3, type Pt, seg, smooth, span } from './stage';

// Animations for cards that destroy, discard, move or bring cards, and for those that change what something is.

export const rest = (s: Scene, done: Hit[]) => { for (const h of s.hits) if (!done.includes(h)) also(s, h); };
export const last = (hits: Hit[]) => Math.max(0, ...hits.map((h) => h.at));
/** The way from one card to another, as a direction of length 1. */
const way = (a: Copy, b: Copy): Pt => { const x = b.hx - a.hx, y = b.hy - a.hy, l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const frameOf = (c: Copy) => ({ x: c.hx, y: c.hy, w: c.w, h: c.h });
/** Where the teeth go in, one bite after the other. */
const TEETH = [[-0.02, 0.1, 0.3], [0.02, 0.62, 0.34], [0.42, 0.02, 0.33], [0.44, 0.98, 0.36], [0.4, 0.52, 0.36], [0.96, 0.28, 0.36], [0.98, 0.86, 0.4], [0.72, 0.55, 0.5]];

export const MOVES: Record<string, Act> = {
  blade: {
    main: 'destroy', also: 'buff summon give cost',
    plan(s) { const gone = of(s, 'gone'), t = timed(gone, 0.5, gap(gone.length, 0.28, 1)); const end = later(s, gone, t + 0.75); s.free = Math.max(t + 0.95, end + (end > t + 0.5 ? 0.5 : 0)); s.end = Math.max(t + 1.6, end + 1.1); },
    run(s) {
      const g = s.me, gone = of(s, 'gone'); lift(s, g, 0, 0.9);
      for (const h of gone) { slash(s, h.c, h.at - 0.08); h.c.face = h.c.old; parted(s, h.c, h.at - 0.08); }
      for (const h of s.hits) { if (h.kind === 'gone') continue; if (h.kind === 'come' && gone.length) { const c = gone[gone.length - 1].c; h.c.was = { x: c.hx, y: c.hy, b: 0.6 * c.to.b, r: 0 }; } if (h.kind === 'power' && !h.self && !h.good) { slash(s, h.c, h.at - 0.05); jolt(s, h.c, h.at, 9); hit(s, h); } else also(s, h); }
    },
  },
  bite: {
    main: 'destroy', also: 'buff progress cost',
    plan(s) { const gone = of(s, 'gone'), b = pace(gone); timed(gone, 0.4 + 7 * b + 0.05, 7 * b + 0.42); const t = last(gone); later(s, gone, t + 0.18); const end = Math.max(t, last(s.hits)); s.free = end + 0.45; s.end = end + 0.95; },
    run(s) {
      const g = s.me, gone = of(s, 'gone'), b = pace(gone); lift(s, g, 0, s.end - 0.4); g.z = 22; let [x, y] = [0, 0];
      gone.forEach((h, n) => {
        const c = h.c, t0 = h.at - 7 * b - 0.05, dir = c.hx >= g.hx ? 1 : -1, m = size(c), close = Math.abs(c.hx - g.hx) < 1.5 * g.w && Math.abs(c.hy - g.hy) < 0.5 * g.h, to: Pt = close ? [0, 0] : [c.hx - dir * (0.5 * c.w + 0.42 * g.w) - g.hx, c.hy - g.hy], k = smooth(seg(s.t, t0 - 0.34, t0 - 0.02)); x = mix(x, to[0], k); y = mix(y, to[1], k);
        if (s.t < t0 - 0.35 || s.t > h.at + 1) { if (s.t > h.at + 0.06) c.gone = true; return; }
        c.face = c.old; c.mode = 14; c.seed = 0.2; const pull = span(s.t, t0 - 0.3, t0); c.x -= pull * 46 * m * dir; c.rot -= 0.05 * pull * dir;
        c.bites = TEETH.flatMap(([u, v, r], i) => [dir > 0 ? u : 1 - u, v, s.t > t0 + i * b ? r * (0.9 + 0.1 * out3(seg(s.t, t0 + i * b, t0 + i * b + 0.08))) : 0, i * 1.3]);
        for (let i = 0; i < 8; i++) { const a = s.t - t0 - i * b; if (a > -0.07 && a < 0.14) { const j = bump(a, -0.07, 0.015, 0.14); g.x += 26 * j * dir; g.rot += 0.035 * j * dir; g.scl *= 1 + 0.035 * j; } jolt(s, c, t0 + i * b, 7, 0.16); } if (s.t > t0 + 7 * b + 0.06) c.gone = true;
        s.over(33, () => { for (let i = 0; i < 48; i++) { const p = (k2: number) => dice(i, k2, n), q = i % 8, f = (s.t - t0 - q * b - p(1) * 0.04) / (0.45 + 0.35 * p(2)); if (f <= 0 || f >= 1) continue; const w = (5 + 12 * p(3)) * m, u = dir > 0 ? TEETH[q][0] : 1 - TEETH[q][0], x0 = c.hx - 46 * m * dir + (u - 0.5) * c.w, y0 = c.hy + (TEETH[q][1] - 0.5) * c.h; s.bit(s.pic(c.id), x0 + ((p(4) - 0.5) * 50 + (p(5) - 0.62) * 200 * f * dir) * m, y0 + ((p(6) - 0.5) * 60 - 60 * f + 330 * f * f) * m, w, w * 0.7, { rag: 1, rot: f * 10 * (p(7) - 0.5), cut: [p(8) * 0.85, p(9) * 0.85, p(8) * 0.85 + 0.1, p(9) * 0.85 + 0.1], alpha: 1 - f ** 3, seed: p(10) }); } });
      });
      const back = gone.length ? 1 - smooth(seg(s.t, last(gone) + 0.1, last(gone) + 0.5)) : 0; g.x += x * back; g.y += y * back;
      for (const h of s.hits) { if (h.kind === 'gone') continue; if (!h.self || h.kind !== 'power') { also(s, h); continue; } const a = h.at - 0.13; if (s.t > a && s.t < a + 0.85) { g.mode = 5; g.p = seg(s.t, a, a + 0.85); g.at = [0.45, 0.3]; g.tone = [0.9, 0.3, 0.08]; } hit(s, h); }
    },
  },
  /** One blow. With one target the card charges into it, with several it slams down where it hangs. */
  smash: {
    main: 'destroy', also: 'buff progress cost',
    plan(s) { const gone = of(s, 'gone'); timed(gone, 0.58, gap(gone.length, 0.03, 0.2)); const end = later(s, gone, last(gone) + 0.62); s.free = Math.max(last(gone) + 0.85, end > last(gone) + 0.5 ? end + 0.4 : 0); s.end = Math.max(last(gone) + 1.2, end + 0.95); },
    run(s) {
      const g = s.me, gone = of(s, 'gone'), T = 0.56, one = gone.length === 1 && !gone[0].self && !g.ghost; rest(s, gone);
      if (one) {
        const c = gone[0].c, [ux, uy] = way(g, c), far = Math.hypot(c.hx - g.hx, c.hy - g.hy), reach = Math.max(0, far - Math.abs(ux) * 0.57 * CW - Math.abs(uy) * 0.57 * CH), wind = smooth(seg(s.t, 0.06, 0.4)), go = in2(seg(s.t, 0.42, T)), back = smooth(seg(s.t, T + 0.1, T + 0.6)), k = go * (1 - back), w = wind * (1 - go);
        g.x += ux * (reach * k - 52 * w); g.y += uy * (reach * k - 52 * w) - 10 * w; g.rot += (ux >= 0 ? 1 : -1) * (0.13 * k - 0.09 * w); g.scl *= 1 + 0.1 * Math.max(w, k); if (w > 0 || k > 0) { g.z = s.t < T ? 30 : 26; g.lit = 0.15; } if (s.t > T && s.t < T + 0.07) g.x += 4 * Math.sin(s.t * 300);
        quake(s, T, 9); s.over(40, () => s.fill([1, 0.9, 0.75], s.t > T ? 0.1 * (1 - seg(s.t, T, T + 0.09)) : 0, true)); smash(s, c, T, [0.5 - 0.28 * ux, 0.5 - 0.25 * uy], [1.5 * ux, 1.2 * uy - 0.3], 3);
      } else {
        const rise = smooth(seg(s.t, 0.05, 0.4)), down = in2(seg(s.t, 0.44, T)), k = rise * (1 - down), sq = bump(s.t, T, T + 0.04, T + 0.3); g.scl *= (1 + 0.3 * k) * (1 - 0.07 * sq); g.y -= 46 * k; g.rot += -0.07 * k; if (k > 0) { g.z = 30; g.lit = 0.2 * k; } if (s.t > T) shine(g, 1 - seg(s.t, T, T + 0.5));
        quake(s, T, 13); dust(s, g.hx, g.hy + 0.45 * g.h, 14, T, { wide: 330, size: 190, much: 0.34 }); s.over(40, () => s.fill([1, 0.9, 0.75], s.t > T ? 0.13 * (1 - seg(s.t, T, T + 0.09)) : 0, true));
        gone.forEach((h, i) => { const [ux, uy] = way(g, h.c); smash(s, h.c, h.at, [0.5 - 0.1 * ux + 0.12 * (dice(i, 2) - 0.5), 0.6 + 0.12 * (dice(i, 3) - 0.5)], [0.5 * ux, 0.3 * uy - 0.5], i + 1); });
      }
    },
  },
  fire: {
    main: 'destroy', also: 'buff cost give draw progress',
    plan(s) { const gone = of(s, 'gone'); timed(gone, 0.62, gap(gone.length, 0.18, 0.6)); const end = later(s, gone, last(gone) + 1.2); s.free = Math.max(last(gone) + 1.15, end > last(gone) + 1 ? end + 0.45 : 0); s.end = Math.max(last(gone) + 1.9, end + 1); },
    run(s) {
      const g = s.me, gone = of(s, 'gone'), hot = bump(s.t, 0, 0.4, s.end), others = s.hits.filter((h) => h.kind === 'power' || h.kind === 'state'); s.dim = 1 - 0.25 * hot; flames(s, g, others, 0.42);
      gone.forEach((h, n) => { const c = h.c, t0 = h.at - 0.02; if (!h.self) leap(s, g, c, t0 - 0.42, n); c.face = c.old; if (s.t <= t0) return; c.mode = 15; c.q = 1; c.at = h.self ? [0.5, 1] : [c.hx >= g.hx ? 0 : 1, 0.5]; c.p = seg(s.t, t0, t0 + 1.4); c.lit = 0.2 * bump(s.t, t0, t0 + 0.4, t0 + 1.2); if (c.p >= 1) c.gone = true; sparks(s, c.hx, c.hy, 70, t0 + 0.15, 1.5, { w: c.w, h: c.h, key: n, m: Math.max(0.5, size(c)) }); });
      sparks(s, g.hx, g.hy - 0.3 * g.h, 20, 0.1, 1.8, { h: 60, key: 5 }); rest(s, [...gone, ...others]);
    },
  },
  /** The painting comes loose at one corner, swings, and drops. First it's lifted out of the hand, so you see which one. */
  nail: {
    main: 'discard', also: 'buff give cost progress draw',
    plan(s) { const gone = of(s, 'gone'); timed(gone, 0.1, gap(gone.length, 0.32, 1)); const end = later(s, gone, last(gone) + 1.3); s.free = Math.max(last(gone) + 1.45, end > last(gone) + 1 ? end + 0.45 : 0); s.end = Math.max(last(gone) + 2.1, end + 1); },
    run(s) {
      const g = s.me, gone = of(s, 'gone'); lift(s, g, 0, 1.1); rest(s, gone);
      gone.forEach((h, i) => {
        const c = h.c, t0 = h.at - 0.05, up = smooth(seg(s.t, t0, t0 + 0.38)), low = c.to.y > s.H / 2, b = Math.max(1.02, c.to.b), spread = c.to.b < 0.6 ? (i - (gone.length - 1) / 2) * 1.1 * CW : 0, x0 = mix(c.to.x, clamp(c.to.x + spread, CW * 0.7, s.W - CW * 0.7), up), y0 = mix(c.to.y, c.to.y + (low ? -1 : 1) * (c.to.b < 0.6 ? 0.95 : 0.78) * CH * b, up); c.free = true; c.face = c.turns ? c.now : c.old; flip(c, seg(s.t, t0 + 0.06, t0 + 0.34));
        const size2 = mix(c.to.b, b, up); c.w = CW * size2; c.h = CH * size2; c.x = x0; c.y = y0; c.rot = mix(c.to.r, 0, up); c.z = 28 + i * 0.1; const t = s.t - t0 - 0.46;
        if (t > 0) { const hang = 0.644 * (1 - Math.exp(-t * 3) * Math.cos(t * 9)), fall = Math.max(0, t - 0.72), px = -c.w / 2 + 12, py = -c.h / 2 + 12, a = hang + fall * 1.6, ca = Math.cos(a), sa = Math.sin(a); c.x = x0 + px - (px * ca - py * sa) + fall * 30; c.y = y0 + py - (px * sa + py * ca) + 1500 * fall * fall; c.rot = a; c.shade = 0.3 * seg(fall, 0, 0.4); c.alpha *= 1 - seg(fall, 0.45, 0.8); if (fall >= 0.8 || c.y > s.H + 260) c.gone = true; }
        crumbs(s, { x: x0, y: y0, w: c.w, h: c.h }, 16, s.pic('linen'), t0 + 1.14, { from: [-0.44, -0.46], spread: [0.12, 0.06], side: 40, fall: 260, size: 8, tint: [0.8, 0.75, 0.66], up: 10, key: i });
      });
    },
  },
  /** Dug up, the other way round: the card comes off the deck, earth covers it, and it sinks. */
  buried: {
    main: 'bury', also: 'buff give cost',
    plan(s) { const gone = of(s, 'gone'); timed(gone, 0.14, gap(gone.length, 0.5, 1.5)); const end = later(s, gone, last(gone) + 1.5); s.free = Math.max(last(gone) + 1.75, end > last(gone) + 1 ? end + 0.45 : 0); s.end = Math.max(last(gone) + 2.5, end + 1); },
    run(s) {
      const gone = of(s, 'gone'); lift(s, s.me, 0, 1.2); rest(s, gone);
      gone.forEach((h, i) => {
        const c = h.c, d = h.at - 0.12; if (!h.done) { c.gone = true; return; } const k = smooth(seg(s.t, d + 0.12, d + 0.75)), low = c.to.y > s.H / 2, left = c.to.x < s.W / 2, x1 = c.to.x + (left ? 1 : -1) * CW * (1.35 + i * 1.08), y1 = c.to.y + (low ? -1 : 1) * CH * 0.72; c.free = true; c.face = c.now;
        const b = mix(c.to.b, 1, k); c.w = CW * b; c.h = CH * b; c.x = mix(c.to.x, x1, k); c.y = mix(c.to.y, y1, k) - 90 * Math.sin(k * Math.PI); flip(c, seg(s.t, d + 0.2, d + 0.6)); c.z = 27; const cover = seg(s.t, d + 0.85, d + 1.8), sink = in2(seg(s.t, d + 1.75, d + 2.6)); if (s.t > d + 0.8) { c.mode = 13; c.p = 1 - cover; c.seed = 0.35; }
        c.y += 330 * sink; c.rot = 0.05 * Math.sin(s.t * 20) * bump(s.t, d + 0.85, d + 1.2, d + 1.9); c.shade = 0.5 * sink; c.alpha *= 1 - seg(sink, 0.6, 1);
        s.over(33, () => { for (let j = 0; j < 80; j++) { const p = (n: number) => dice(j, n, 9 + i), t0 = d + 0.78 + p(1) * 0.95, f = (s.t - t0) / 0.42; if (f <= 0 || f >= 1) continue; const w = 6 + 22 * p(2) ** 2.2, y2 = y1 + CH * (0.45 - 0.85 * seg(t0, d + 0.78, d + 1.75) + 0.2 * (p(3) - 0.5)); s.bit(s.pic('gravedigger'), x1 + (p(4) - 0.5) * CW * 1.05 + (p(5) - 0.5) * 160 * (1 - f), mix(y1 - 330, y2, f ** 1.4), w, w * 0.75, { rag: 1, rot: f * 6 * (p(6) - 0.5), cut: [0.35 + 0.3 * p(7), 0.55 + 0.25 * p(8), 0.45 + 0.3 * p(7), 0.65 + 0.25 * p(8)], tint: [1.4, 0.9, 0.58], alpha: Math.min(1, f * 6, (1 - f) * 7), seed: p(9) }); } });
      });
    },
  },

  /** Hokusai's wave rolls through the room, and whoever moves is carried off on it. */
  water: {
    main: 'move summon return', also: 'buff cost', near: true,
    plan(s) { const go = of(s, 'go', 'come'); go.forEach((h) => { h.go = passes(s, h.kind === 'come' ? h.aim[0] : h.c.hx) + 0.05; }); const first = Math.min(...go.map((h) => h.go!)); timed(go, first, 0.03); go.forEach((h) => { h.go = Math.max(h.go!, h.at); }); const t = Math.max(...go.map((h) => h.go!)), end = later(s, go, t + 0.95); s.free = Math.max(t + 0.95, end > t + 0.9 ? end + 0.45 : 0); s.end = Math.max(2.75, t + 1.25, end > t + 0.9 ? end + 1 : 0); },
    run(s) {
      const g = s.me, [L, , R] = s.room, cy = (s.room[1] + s.room[3]) / 2, big = clamp((s.room[3] - s.room[1]) / 640, 0.9, 1.6), crest = crestAt(s, s.t), high = bump(s.t, 0.2, 0.8, 2.75), go = of(s, 'go', 'come'); lift(s, g, 0, 2.4); g.mode = 2; g.p = bump(s.t, 0, 0.4, 2.6); g.z = 35; if (g.p <= 0) g.mode = 0;
      for (const c of s.near) if (c !== g && !go.some((h) => h.c === c)) { const k = Math.exp(-(((c.hx - crest) / 330) ** 2)) * high; c.mode = 2; c.p = 0.8 * k; c.y -= 26 * k; c.rot += 0.07 * Math.sin(s.t * 7 + c.hx) * k; }
      go.forEach((h, i) => {
        const c = h.c; if (h.kind === 'come' && !h.done) { c.gone = true; return; } const t0 = h.go!, up = h.kind === 'come' ? 0 : clamp((420 - (c.was.x - crest)) / 420), k = seg(s.t, t0, t0 + 0.9), e = smooth(k), ride = Math.sin(e * Math.PI); c.free = true; if (h.done) put(c, e); flip(c, seg(k, 0.15, 0.85));
        const wet = k < 1 ? smooth(up) * (1 - smooth(seg(k, 0.6, 1))) : 0; if (wet > 0 || k > 0) { c.mode = 2; c.p = Math.max(wet, ride); } if (k >= 1) c.mode = 0; c.y -= 44 * Math.sin(Math.min(1, up) * Math.PI * 0.8) * high * (1 - k) + 60 * ride; c.y += 20 * Math.sin(s.t * 6 + i * 1.7) * ride; c.rot += 0.1 * Math.sin(s.t * 7 + i) * up * (1 - k) + ride * (0.28 + 0.2 * dice(i, 2)) * (i % 2 ? 1 : -1); if (k > 0 && k < 1) c.z = 31;
        if (h.kind === 'come') c.alpha *= seg(k, 0, 0.12); shine(c, bump(s.t, t0 + 0.85, t0 + 0.97, t0 + 1.25));
      });
      s.dim = 1 - 0.2 * high; const bob = (n: number) => Math.sin(s.t * 3.4 + n) * 9, side = (x: number) => clamp((x - L + 520) / 300) * clamp((R + 640 - x) / 300);
      s.over(5, () => { for (let i = 0; i < 3; i++) { const x = crest - (150 + i * 470) * big; s.bit(s.pic('wave'), x, cy - 50 * big + bob(i) + (1 - high) * 640 * big, 700 * big, 747 * big, { tint: [0.86, 0.9, 0.95], rag: -0.1, seed: i * 0.37, alpha: side(x) * Math.min(1, high * 3) }); } });
      // The near waves stand on the lower edge of the window, however tall that is.
      const top = cy + 158 * big, near = Math.max(384 * big, (s.H + 30 - top)) / 384; s.over(30, () => { for (let i = 0; i < 6; i++) { const x = crest - 130 * big - i * 330 * near; s.bit(s.pic('front'), x, top + 192 * near + bob(i + 2) + (1 - high) * 460 * near, 640 * near, 384 * near, { rag: -0.16, seed: 0.2 + i * 0.29, alpha: side(x) * Math.min(1, high * 3) }); } });
      rest(s, go);
    },
  },
  /** The card heels over and sails across, with its own painted sea behind it. */
  wake: {
    main: 'move summon return give steal', also: 'buff cost progress',
    plan(s) { const go = of(s, 'go', 'come'); timed(go, 0.1, gap(go.length, 0.28, 0.9)); const t = last(go) + 1.55, end = later(s, go, t); s.free = Math.max(t, end > t - 0.1 && s.hits.length > go.length ? end + 0.45 : 0); s.end = Math.max(t + 0.95, end + 0.95); },
    run(s) {
      const g = s.me, go = of(s, 'go', 'come'); lift(s, g, 0, 0.5); rest(s, go);
      go.forEach((h, n) => {
        const c = h.c, d = h.at - 0.1; if (!h.done) { if (h.kind === 'come') c.gone = true; return; }
        const k = smooth(seg(s.t, d + 0.25, d + 1.55)), sail = Math.sin(k * Math.PI), dx = c.to.x - c.was.x, dir = dx < 0 ? -1 : 1, lift2 = Math.min(84, Math.abs(dx) * 0.15 + 20), path = (u: number): Pt => [mix(c.was.x, c.to.x, u), mix(c.was.y, c.to.y, clamp(u)) - lift2 * Math.sin(clamp(u) * Math.PI)];
        put(c, k); flip(c, seg(k, 0.15, 0.85)); [c.x, c.y] = path(k); c.y += 7 * Math.sin(s.t * 6) * sail; c.rot += (-0.09 * sail + 0.035 * Math.sin(s.t * 4.6) * sail) * dir; c.p = 0.75 * bump(s.t, d + 0.1, d + 0.5, d + 1.9); if (c.p > 0) c.mode = 2; if (k < 1) c.z = 26; if (h.kind === 'come') c.alpha *= seg(k, 0, 0.05);
        const long = 0.28 * Math.min(1, 900 / (Math.abs(dx) + 1)) + 0.08, water = (dy: number, m: number, much: number, key: number) => Array.from({ length: 60 }, (_, i): Pt => { const u = mix(-long, 1 + long, i / 59), [x, y] = path(u), v = (i / 59) * Math.max(1, Math.abs(dx) / 700); return [x + (Math.abs(dx) < 60 ? (i / 59 - 0.5) * 500 : 0), y + dy + much * Math.sin(v * m - s.t * 5 + key) + 5 * Math.sin(v * 31 - s.t * 8)]; }), head = smooth(seg(s.t, d + 0.08, d + 0.95)), tail = in2(seg(s.t, d + 1.2, d + 2.2));
        if (head > 0 && tail < 1) { s.over(9, () => s.band(water(96, 11, 9, n), (u) => 52 + 22 * Math.sin(u * 9 - s.t * 3), { style: 8, tex: s.pic('flying-dutchman'), cut: [0.52, 0.8], head, tail, seed: 0.3, tone: [0.8, 0.95, 1] })); s.over(27, () => s.band(water(142, 8, 10, n + 2), (u) => 34 + 12 * Math.sin(u * 12 - s.t * 4), { style: 8, tex: s.pic('flying-dutchman'), cut: [0.74, 0.97], head, tail, seed: 0.7, tone: [0.8, 0.95, 1] })); }
        s.over(33, () => { for (let i = 0; i < 40; i++) { const p = (q: number) => dice(i, q, 8 + n), t0 = d + 0.35 + p(1) * 1.05, f = (s.t - t0) / 0.6; if (f <= 0 || f >= 1) continue; const [px, py] = path(smooth(seg(t0, d + 0.25, d + 1.55))), w = 5 + 9 * p(2); s.bit(s.pic('linen'), px + (CW * 0.42 - 120 * f * p(3)) * dir, py + CH * (0.2 + 0.3 * p(4)) - 70 * Math.sin(f * Math.PI) * p(5), w, w, { rag: 1, tint: [0.95, 0.97, 0.9], alpha: 0.8 * (1 - f), seed: p(6) }); } });
      });
    },
  },
  /** Painted wind takes hold of a canvas, tears it off the wall and hangs it up somewhere else. */
  wind: {
    main: 'move summon return', also: 'buff cost progress', near: true, early: true,
    plan(s) { let t = 0; for (const h of s.hits) { const go = h.kind === 'go' || h.kind === 'come'; h.at = t = t ? t + (go ? 0.34 : 0.3) : go ? 0.72 : 0.75; } const go = last(of(s, 'go', 'come')); s.free = Math.max(go + 0.8, t + 0.4); s.end = Math.max(go + 1.25, t + 0.95); },
    run(s) {
      const g = s.me, go = of(s, 'go', 'come'), blow = bump(s.t, 0.1, 0.6, s.end - 0.1); lift(s, g, 0, 1.2); rest(s, go);
      for (const c of s.near) if (c !== g && !s.hits.some((h) => h.c === c)) { c.mode = 3; c.p = 0.32 * blow; c.rot += 0.012 * Math.sin(s.t * 17 + c.hx) * blow; }
      go.forEach((h, n) => {
        const c = h.c, z: Pt = h.done ? [c.to.x, c.to.y] : h.aim, a: Pt = [c.was.x, c.was.y], dir = z[0] >= a[0] ? 1 : -1, many = Math.round(Math.max(7, 15 / go.length));
        const lane = (i: number) => { const p = (q: number) => dice(i, q, n), t0 = h.at - 0.62 + p(1) * 0.75, k = seg(s.t, t0, t0 + 1.05); if (k <= 0 || k >= 1) return; const from: Pt = h.self ? [a[0] - dir * (260 + 180 * p(7)), a[1] + (p(3) - 0.5) * 420] : home(g, 0.12 * dir, -0.2), mid: Pt = h.self ? [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2 - 90 + (p(3) - 0.5) * 380] : [a[0] - 40 * dir + 90 * p(6), a[1] - 60 + (p(3) - 0.5) * 360], far = Math.max(h.self ? Math.abs(z[0] - a[0]) + 260 : 760, 500), end: Pt = [a[0] + dir * far, mix(a[1], z[1], 0.6) - 160 + p(2) * 380]; const m = 46, pts = Array.from({ length: m + 1 }, (_, j): Pt => { const u = j / m; return [(1 - u) ** 2 * from[0] + 2 * u * (1 - u) * mid[0] + u * u * end[0], (1 - u) ** 2 * from[1] + 2 * u * (1 - u) * mid[1] + u * u * end[1] + Math.sin(u * 7 + i + s.t * 5) * 13 * u]; }); s.band(pts, (u) => 10 + (34 + 40 * p(4)) * u ** 0.7, { style: 4, tex: s.pic('wind'), tone: [0.98, 0.95, 0.84], head: Math.min(1, k * 1.9), tail: Math.max(0, k * 1.75 - 0.75), alpha: 1, seed: i + n }); };
        s.over(8, () => { for (let i = 0; i < many / 2; i++) lane(i); }); s.over(32, () => { for (let i = Math.ceil(many / 2); i < many; i++) lane(i); });
        if (h.kind === 'come' && !h.done) { c.gone = true; return; } const k = seg(s.t, h.at, h.at + 0.78), e = smooth(k), arch = Math.sin(e * Math.PI), loose = bump(s.t, h.at - 0.6, h.at, h.at + 1.05); if (h.done) put(c, e); else c.free = true; flip(c, seg(k, 0.15, 0.85)); if (loose > 0) c.mode = 3; c.p = 1.15 * loose; if (k < 1) c.z = 25; c.rot += 0.05 * Math.sin(s.t * 19) * loose * (1 - k) + dir * 0.6 * arch; c.x += 8 * loose * dir * (1 - k); c.y -= Math.min(140, 40 + Math.abs(z[0] - a[0]) * 0.16) * arch + 24 * Math.sin(e * 9) * arch; c.sx *= 1 - 0.35 * Math.abs(Math.sin(e * 6.28)) * arch; if (h.kind === 'come') c.alpha *= seg(k, 0, 0.12);
      });
    },
  },
  /** The canvas gathers in folds like a curtain and is taken to a hand, where it opens again. */
  taken: {
    main: 'return move', also: 'buff cost give draw',
    plan(s) { const go = of(s, 'go', 'come'); timed(go, 0.72, gap(go.length, 0.18, 0.6)); const end = later(s, go, last(go) + 0.85); s.free = Math.max(last(go) + 0.75, s.hits.length > go.length ? end + 0.45 : 0); s.end = Math.max(last(go) + 1, s.hits.length > go.length ? end + 1 : 0); },
    run(s) {
      const go = of(s, 'go', 'come'); lift(s, s.me, 0, 1.3); rest(s, go); folded(s, go);
    },
  },
  /** Only the horse: heaved across in three pulls, with its two painted wheels really turning. */
  haul: {
    main: 'steal', also: 'buff',
    plan(s) { const go = of(s, 'go', 'come'); timed(go, 0.08, 0.05); const end = later(s, go, 2.35); s.free = Math.max(2.3, s.hits.length > go.length ? end + 0.45 : 0); s.end = Math.max(3, end + 0.95); },
    run(s) {
      const go = of(s, 'go'), pulls = [[0.2, 0.78], [0.9, 1.46], [1.58, 2.2]], k = pulls.reduce((v, [a, b]) => v + (0.76 * smooth(seg(s.t, a, b))) / 3 + (0.24 * out3(seg(s.t, a, b))) / 3, 0), way2 = bump(s.t, 0.12, 0.5, 2.5), end = 2.2; rest(s, go);
      go.forEach((h) => {
        const g = h.c, a: Pt = [g.was.x, g.was.y], z: Pt = [g.to.x, g.to.y], far = Math.hypot(z[0] - a[0], z[1] - a[1]), where = (u: number): Pt => [mix(a[0], z[0], u ** 0.9), mix(a[1], z[1], u)]; if (h.done) put(g, k); else g.free = true; if (h.done) [g.x, g.y] = where(k); g.scl *= 1 + 0.1 * way2; g.z = 30; g.lit = 0.1 * way2; if (s.t < 2.3) { g.mode = 33; g.p = (k * far) / 17; }
        pulls.forEach(([b, e], i) => { const t = s.t - b; if (t > 0) g.rot += -0.085 * Math.exp(-t * 4.2) * Math.sin(t * 11) * (i === 2 ? 1.1 : 1); const on = bump(s.t, b, (b + e) / 2, e); g.y += 3.4 * Math.sin(s.t * 46) * on; g.rot += 0.008 * Math.sin(s.t * 39) * on; const p = where((i + 0.15) / 3), q = where((i + 0.7) / 3); dust(s, p[0] - 30, p[1] + CH * 0.5, 12, b + 0.06, { back: 60, wide: 150, key: i }); dust(s, q[0] - 20, q[1] + CH * 0.5, 12, b + 0.3, { back: 60, wide: 150, key: i + 5 }); });
        if (s.t > end) { const t = s.t - end, q = Math.exp(-t * 7); g.sy *= 1 - 0.05 * q * Math.cos(t * 30); shine(g, bump(s.t, end, end + 0.12, end + 0.7)); } quake(s, end, 7); dust(s, z[0], z[1] + CH * 0.46, 14, end, { wide: 250, size: 150, key: 11 });
      });
    },
  },

  /** The new card pushes through the canvas that makes it, still wet, and hangs itself up. */
  cards: {
    main: 'give draw summon', also: 'buff cost progress sense',
    plan(s) { const come = of(s, 'come', 'go'); timed(come, 0.5, gap(come.length, 0.24, 1)); const end = later(s, come, last(come) + 0.95); s.free = Math.max(last(come) + 0.85, s.hits.length > come.length ? end + 0.45 : 0); s.end = Math.max(last(come) + 1.65, s.hits.length > come.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, come = of(s, 'come', 'go'), L = last(come); lift(s, g, 0, L + 0.7); rest(s, come);
      if (!g.ghost) { let p = 0; for (const h of come) p = Math.max(p, s.t < h.at + 0.06 ? smooth(seg(s.t, h.at - 0.42, h.at + 0.04)) : 1 - smooth(seg(s.t, h.at + 0.06, h.at + 0.29))); g.mode = 28; g.at = [0.56, 0.62]; g.p = p; g.q = bump(s.t, 0.44, 0.64, L + 1.1); if (s.t > L + 1.1) g.mode = 0; }
      come.forEach((h, i) => {
        const c = h.c; if (h.kind === 'go') { journey(s, h); return; } if (!h.done) { c.gone = true; return; }
        // What's drawn comes off the deck, so only something new comes out of the picture.
        if (!made(s, h)) { const k = journey(s, h, 0.66, 110); shine(c, k >= 1 ? bump(s.t, h.at + 0.62, h.at + 0.74, h.at + 1.3) : 0); return; }
        const k = seg(s.t, h.at, h.at + 0.79), go = smooth(k); put(c, go); c.face = c.now; c.x = mix(c.was.x + 0.06 * CW, c.to.x, go); c.y = mix(c.was.y + 0.12 * CH, c.to.y, go) - Math.min(130, 50 + Math.abs(c.to.x - c.was.x) * 0.2) * Math.sin(go * Math.PI); const b = c.to.b * mix(0.2, 1, out3(k)) * (c.to.b < 0.5 ? 1 + 1.6 * Math.sin(go * Math.PI) : 1); c.w = CW * b; c.h = CH * b; c.rot = c.to.r * go - 0.35 * (1 - go) + 0.12 * Math.sin(go * Math.PI);
        c.q = 0.48 * (1 - span(s.t, h.at + 0.04, h.at + 0.94)); if (c.q > 0) { c.mode = 34; c.p = 0; c.tone = WARM; } if (s.t < h.at + 1) c.z = 30 + i * 0.1; if (!g.ghost) crumbs(s, frameOf(g), 24, s.pic(g.id), h.at, { from: [0.06, 0.12], spread: [0.2, 0.16], side: 90, fall: 190, size: 11, cut: true, long: 0.6, key: i });
        if (s.t > h.at + 0.79) { jolt(s, c, h.at + 0.79, 4, 0.25); shine(c, bump(s.t, h.at + 0.79, h.at + 0.94, h.at + 1.6)); }
      });
    },
  },
  /** Pressed like an engraver's plate: a print in brown ink comes off, crosses over, and takes on its colours. */
  print: {
    main: 'give summon', also: 'buff cost transform reprint',
    plan(s) { const come = of(s, 'come', 'go'); timed(come, 0.38, gap(come.length, 0.34, 1)); const end = later(s, come, last(come) + 1.4); s.free = Math.max(last(come) + 1.35, s.hits.length > come.length ? end + 0.45 : 0); s.end = Math.max(last(come) + 2.4, s.hits.length > come.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, come = of(s, 'come', 'go'); lift(s, g, 0, 1); rest(s, come);
      come.forEach((h, i) => {
        const c = h.c, d = h.at - 0.38, press = bump(s.t, d + 0.18, d + 0.36, d + 0.56), o = h.from ?? (made(s, h) ? g : null), by = o ?? g; by.scl *= 1 - 0.07 * press; by.shade = Math.max(by.shade, 0.35 * press); if (h.kind === 'go') { journey(s, h); return; } if (!h.done) { c.gone = true; return; }
        const peel = out3(seg(s.t, d + 0.38, d + 0.75)), go = smooth(seg(s.t, d + 0.7, d + 1.4)), arch = Math.sin(go * Math.PI), from: Pt = o ? [o.hx, o.hy] : [c.was.x, c.was.y]; c.free = true; c.face = c.now; c.x = mix(from[0] + 34 * peel, c.to.x, go); c.y = mix(from[1] - 46 * peel, c.to.y, go) - 95 * arch; const b = mix(o ? o.to.b : c.was.b, c.to.b, go); c.w = CW * b; c.h = CH * b; c.scl *= 1 + 0.06 * peel * (1 - go) + 0.05 * arch; c.rot = c.to.r * go + 0.1 * peel * (1 - go) - 0.06 * arch; c.skew = [0, 0.1 * peel * (1 - go)]; c.z = 30 + i * 0.1; c.q = seg(s.t, d + 1.35, d + 2.2); if (c.q < 1) c.mode = 17; jolt(s, c, d + 1.4, 4, 0.25); shine(c, bump(s.t, d + 2.1, d + 2.25, d + 2.75));
      });
    },
  },
  /** Stones fall so hard that the whole wall shakes. */
  rubble: {
    main: 'summon give stow', also: 'buff cost progress move',
    plan(s) { const come = of(s, 'come', 'go'); timed(come, 0.28, gap(come.length, 0.2, 0.9)); const end = later(s, come, last(come) + 0.9); s.free = Math.max(last(come) + 0.95, s.hits.length > come.length ? end + 0.45 : 0); s.end = Math.max(last(come) + 1.5, s.hits.length > come.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, come = of(s, 'come', 'go'); lift(s, g, 0, 0.8); g.rot += 0.03 * Math.sin(s.t * 31) * bump(s.t, 0.05, 0.25, 0.6); rest(s, come);
      come.forEach((h, i) => {
        const c = h.c, t1 = h.at + 0.34; if (!h.done) { if (h.kind === 'come') c.gone = true; return; } const k = seg(s.t, h.at, t1); c.free = true; c.face = c.now; const b = c.to.b; c.w = CW * b; c.h = CH * b; c.x = c.to.x; c.y = mix(Math.max(-260, c.to.y - 1100), c.to.y, in2(k)); c.rot = c.to.r + 0.3 * (1 - k) * (i % 2 ? -1 : 1); c.z = 28; c.alpha *= seg(k, 0, 0.2); const sq = bump(s.t, t1, t1 + 0.05, t1 + 0.22); c.sy *= 1 - 0.07 * sq; c.sx *= 1 + 0.04 * sq; quake(s, t1, 11 * Math.max(0.6, b)); if (!c.el) c.alpha *= 1 - seg(s.t, t1 + 0.3, t1 + 0.6);
        const spot = { x: c.to.x, y: c.to.y, w: c.w, h: c.h }; crumbs(s, spot, 44, s.pic('rubble'), t1 - 0.04, { from: [0, 0.42], spread: [1.1, 0.1], side: 190, fall: 230, up: 120, size: 34, cut: true, key: i, tint: [0.9, 0.85, 0.82] });
        s.over(32, () => { const f = seg(s.t, t1, t1 + 0.9); if (f <= 0 || f >= 1) return; for (let j = 0; j < 9; j++) { const p = (n: number) => dice(j, n, i), w = (90 + 170 * out3(f)) * Math.max(0.5, b); s.bit(s.pic('linen'), spot.x + (p(1) - 0.5) * c.w * (1.1 + f), spot.y + c.h * 0.44 - 40 * f * p(2), w, w * 0.5, { rag: 1, tint: [0.6, 0.54, 0.48], alpha: 0.42 * (1 - f) ** 1.5, seed: p(3) }); } });
      });
    },
  },
  /** Pushed up from below, still covered in earth, which falls off. */
  earth: {
    main: 'exhume summon give buff', also: 'cost progress draw move candles',
    plan(s) { const up = dug(s); timed(up, 0.25, gap(up.length, 0.28, 1)); up.forEach((h) => { if (h.kind === 'power') h.at += 0.85; }); const end = later(s, up, last(up) + 1.5); s.free = Math.max(last(up) + (up[0]?.kind === 'power' ? 0.5 : 1.45), s.hits.length > up.length ? end + 0.45 : 0); s.end = Math.max(last(up) + (up[0]?.kind === 'power' ? 1.1 : 2.4), s.hits.length > up.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, up = dug(s); if (!up.some((h) => h.c === g)) lift(s, g, 0, 1.3); rest(s, up);
      up.forEach((h, n) => {
        const c = h.c, d = h.kind === 'power' ? h.at - 1.1 : h.at - 0.25; if (h.kind !== 'power' && !h.done) { c.gone = true; return; } const m = Math.max(0.5, c.to.b);
        if (h.kind === 'power') { if (s.t < d + 1.9) { c.mode = 13; c.p = mix(0.28, 1, span(s.t, d + 0.5, d + 1.75)); c.p = Math.max(c.p, 1 - span(s.t, d, d + 0.45)); c.seed = 0.35; } c.rot += 0.03 * Math.sin(s.t * 23) * bump(s.t, d + 0.2, d + 0.6, d + 1.3); hit(s, h); }
        else { const rise = out3(seg(s.t, d + 0.25, d + 1.15)); c.free = true; c.face = c.now; c.w = CW * c.to.b; c.h = CH * c.to.b; c.x = c.to.x; c.y = c.to.y + (1 - rise) * 190 * m; c.scl *= 0.86 + 0.14 * rise; c.alpha *= seg(s.t, d + 0.25, d + 0.45); if (s.t < d + 2) { c.mode = 13; c.p = span(s.t, d + 0.85, d + 2); c.seed = 0.35 + n * 0.11; } c.rot = c.to.r + 0.05 * Math.sin(s.t * 23) * (1 - seg(s.t, d + 0.4, d + 1.25)); c.shade = 0.45 * (1 - seg(s.t, d + 0.5, d + 1.1)); if (s.t < d + 2) c.z = 25; shine(c, bump(s.t, d + 2, d + 2.12, d + 2.6)); }
        s.over(33, () => { for (let i = 0; i < 70; i++) { const p = (q: number) => dice(i, q, n), v = p(1), t0 = d + 0.42 + v * 1.2 + p(2) * 0.22, f = (s.t - t0) / (0.55 + 0.3 * p(3)); if (f <= 0 || f >= 1) continue; const w = (5 + 20 * p(4) ** 2.4) * m; s.bit(s.pic('gravedigger'), c.to.x + (p(5) - 0.5) * c.w * 1.08 + (p(6) - 0.5) * 90 * f, c.y + (v - 0.5) * c.h * 0.95 + (300 * f * f - 34 * f) * m, w, w * (0.6 + 0.4 * p(7)), { rag: 1, rot: f * 8 * (p(8) - 0.5), cut: [0.35 + 0.3 * p(9), 0.55 + 0.25 * p(10), 0.45 + 0.3 * p(9), 0.65 + 0.25 * p(10)], tint: [1.5, 0.95, 0.6], alpha: Math.min(1, f * 10) * (1 - f ** 4), seed: p(11) }); } });
      });
    },
  },
  /** Embers drift to where the card comes back, and the burning runs backwards until the painting is whole. */
  ashes: {
    main: 'exhume give summon return', also: 'buff cost',
    plan(s) { const back = of(s, 'come', 'go'); back.forEach((h, i) => { h.at = (h.kind === 'go' ? 0.95 : 0.3) + i * gap(back.length, 0.22, 0.7); }); const t = last(back) + (back.some((h) => h.kind === 'go') ? 1.35 : 1.75), end = later(s, back, t); s.free = Math.max(t, s.hits.length > back.length ? end + 0.45 : 0); s.end = Math.max(t + 0.7, s.hits.length > back.length ? end + 1 : 0); },
    run(s) {
      const back = of(s, 'come', 'go'); s.dim = 1 - 0.25 * bump(s.t, 0, 0.5, s.end); if (!back.some((h) => h.c === s.me)) lift(s, s.me, 0, 1); rest(s, back);
      back.forEach((h, n) => {
        const c = h.c, go = h.kind === 'go', t0 = go ? h.at - 0.5 : h.at - 0.15, born = go ? h.at + 0.2 : h.at + 0.55, a: Pt = h.self || !made(s, h) ? (go || !c.was.x ? [c.was.x, c.was.y] : [c.was.x, c.was.y]) : [s.me.hx, s.me.hy], m = Math.max(0.55, c.to.b);
        const z: Pt = h.done ? [c.to.x, c.to.y] : h.aim;
        if (go && s.t < h.at) { c.mode = 15; c.q = 1; c.face = c.old; c.at = [0.35, 1]; c.p = seg(s.t, 0.05, h.at - 0.03); if (c.p >= 1) c.gone = true; sparks(s, a[0], a[1], 50, 0.15, 0.9, { key: n }); }
        else if (!h.done || s.t < born) { c.gone = true; c.free = true; }
        else { c.free = true; c.face = c.now; c.x = c.to.x; c.y = c.to.y; c.rot = c.to.r; c.w = CW * c.to.b; c.h = CH * c.to.b; c.p = 1 - seg(s.t, born, born + 1.15); if (c.p > 0) { c.mode = 15; c.at = [0.5, 0]; c.z = 25; } c.lit = 0.5 * bump(s.t, born + 0.1, born + 1.05, born + 1.7); }
        s.over(34, () => { for (let i = 0; i < 90; i++) { const p = (q: number) => dice(i, q, 11 + n), t1 = t0 + p(1) * 0.7, f = (s.t - t1) / (0.85 + 0.3 * p(2)); if (f <= 0 || f >= 1) continue; const u = smooth(f), x = mix(a[0] + (p(3) - 0.5) * CW * Math.min(1, c.was.b), z[0] + (p(4) - 0.5) * CW * 0.9 * m, u) + 20 * Math.sin(f * 7 + i), y = mix(a[1] + (p(5) - 0.5) * CH * Math.min(1, c.was.b), z[1] + (p(6) - 0.5) * CH * 0.9 * m, u) - (110 + 120 * p(7)) * Math.sin(u * Math.PI), q = i % 13, w = 16 + 24 * p(8); s.bit(s.pic('embers'), x, y, w, w, { cut: [q / 13, 0, (q + 1) / 13, 1], alpha: Math.sin(f * Math.PI) ** 0.5, add: 0.8 }); } });
      });
    },
  },

  /** Vapour rises, the painting is stirred as if it were still wet, and settles as another one. */
  spell: {
    main: 'transform dream stow summon give', also: 'cost move buff progress sketch',
    plan(s) { const turn = of(s, 'turn'), t = timed(turn, 0.5, gap(turn.length, 0.22, 0.8)), end = later(s, turn, turn.length ? t + 0.6 : 0.6); s.free = Math.max(turn.length ? t + 1.75 : 0, end + 0.7); s.end = Math.max(turn.length ? t + 2.35 : 0, end + 1.2); },
    run(s) {
      const g = s.me, tone = [0.2, 0.56, 0.42]; lift(s, g, 0, 1.6);
      s.hits.forEach((h, n) => {
        if (h.kind === 'note') return; const c = h.c, d = h.at - 0.5, dir = c.hx >= g.hx ? 1 : -1, show = bump(s.t, d + 0.1, d + 0.8, d + 2);
        if (h.kind === 'turn' || h.kind === 'come') for (let i = 0; i < (s.hits.length > 3 ? 2 : 4); i++) { const a = h.self ? home(c, (i - 1.5) * 0.24, 0.42) : home(g, 0.3 * dir, c.hy < g.hy ? -0.42 : 0.3), z: Pt = h.self ? home(c, (1.5 - i) * 0.3, -0.72) : h.kind === 'come' ? (h.done ? [c.to.x, c.to.y] : h.aim) : home(c, 0, 0.12), head = out3(seg(s.t, d + 0.08 + i * 0.08, d + 0.85 + i * 0.08)); if (head <= 0) continue; const pts = bow([a[0] + (i - 1) * 5, a[1]], [z[0] + (i - 1.5) * 46, z[1] + (i % 2) * 40], [0.34, 0.12, -0.1, -0.3][i] * dir, 40).map(([x, y], j): Pt => [x + 13 * Math.sin(j * 0.3 + s.t * 3 + i * 2) * (j / 40), y]); s.over(i % 2 ? 31 : 9, () => s.band(pts, (u) => 9 + 62 * u * Math.max(0.5, size(c)), { style: 5, tone, head, alpha: show, seed: i * 0.23 + n * 0.1 })); }
        if (h.kind === 'turn') { if (h.done) { stir(s, c, h.at + 0.03, h.at + 1.72, tone); shine(c, bump(s.t, h.at + 1.57, h.at + 1.72, h.at + 2.3)); } } else also(s, h);
      });
    },
  },
  /** The same for the sign of a room, which turns out to be somewhere else. */
  room: {
    main: 'open', also: 'buff cost progress call',
    plan(s) { const signs = of(s, 'place'), t = timed(signs, 0.5, gap(signs.length, 0.3, 0.7)), end = later(s, signs, t + 1.7); s.free = Math.max(t + 1.85, s.hits.length > signs.length ? end + 0.45 : 0); s.end = Math.max(t + 2.5, s.hits.length > signs.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, tone = [0.24, 0.6, 0.3], signs = of(s, 'place'); lift(s, g, 0, 1.6); rest(s, signs); const w = bump(s.t, 0.8, 1.6, 2.8); s.over(1, () => s.fill([0.05, 0.16, 0.24], 0.4 * w));
      signs.forEach((h, n) => {
        const c = h.c, d = h.at - 0.5, dir = c.hx >= g.hx ? 1 : -1; for (let i = 0; i < 4; i++) { const head = out3(seg(s.t, d + 0.08 + i * 0.07, d + 0.7 + i * 0.07)); if (head > 0) s.over(i % 2 ? 31 : 12, () => s.band(wave(home(g, 0.25 * dir, c.hy < g.hy ? -0.36 : 0.36), [c.hx + (i - 1.5) * 74, c.hy + 10], [0.5, 0.3, -0.3, -0.5][i] * Math.min(1, 300 / (Math.abs(c.hx - g.hx) + 1)), 36, 12, s.t, i + n), (u) => 8 + 44 * u, { style: 5, tone, head, alpha: 0.7 * bump(s.t, d + 0.08, d + 0.6, d + 1.9), seed: i * 0.23 })); }
        c.z = 14; if (h.done) { stir(s, c, h.at + 0.02, h.at + 1.8, tone); if (c.mode === 11) c.scl *= 1 + 0.1 * c.q; shine(c, bump(s.t, h.at + 1.65, h.at + 1.8, h.at + 2.5)); }
      });
    },
  },
  /** A hand of light goes round the card like a clock, and it's fresh again behind it. Then it does its own thing once more. */
  once: {
    main: 'promise ready sketch seventh', also: 'buff cost progress candles', calls: 'tick touch unveil sketch start',
    plan(s) { timed(s.hits, 0.95, gap(s.hits.length, 0.2, 0.6)); const t = last(s.hits), call = s.hits.some((h) => h.kind === 'call'); s.free = call ? t + 0.05 : t + 0.5; s.end = t + 0.75; },
    run(s) { const g = s.me; lift(s, g, 0, 1.1); for (const h of s.hits) { const c = h.c, d = h.at - 0.95; if (h.kind === 'note') continue; if (h.kind === 'power' || h.kind === 'place' || c.ghost) { also(s, h); continue; } c.q = span(s.t, d + 0.03, d + 0.25); c.p = smooth(seg(s.t, d + 0.15, d + 0.95)); if (s.t < d + 0.95) c.mode = 21; else shine(c, 1 - seg(s.t, d + 0.95, d + 1.6)); } },
  },
  /** A ring of light closes round the room. What it forbids bounces off. */
  circle: {
    main: 'room blocked move', also: 'buff cost progress resist',
    plan(s) { const quick = s.hits.every((h) => h.e.t === 'blocked' || h.e.t === 'resist'), t = timed(s.hits, quick ? 0.5 : 1.15, gap(s.hits.length, 0.16, 0.5)); s.free = t + (quick ? 0.75 : of(s, 'go').length ? 0.85 : 0.5); s.end = t + (quick ? 1.15 : 1.5); },
    run(s) {
      const g = s.me, first = s.hits[0].at, draw = smooth(seg(s.t, first * 0.1, first)), fade = 1 - span(s.t, s.end - 0.45, s.end), beat = Math.max(...s.hits.map((h) => bump(s.t, h.at, h.at + 0.06, h.at + 0.55))), [l, t, r, b] = s.hits.find((h) => h.box)?.box ?? s.room, cx = (l + r) / 2, cy = (t + b) / 2, rx = (r - l) / 2 + 26, ry = (b - t) / 2 + 22, f = (v: number) => Math.sign(v) * Math.abs(v) ** 0.36; lift(s, g, 0, first + 0.2);
      const ring = Array.from({ length: 161 }, (_, i): Pt => { const a = Math.PI / 2 + (i / 160) * Math.PI * 2; return [cx + f(Math.cos(a)) * rx, cy + f(Math.sin(a)) * ry]; });
      s.over(6, () => { s.band(ring, 30 + 26 * beat, { style: 3, tone: [0.42, 0.24, 0.09], head: draw, alpha: fade }); s.band(ring, 9, { style: 5, tone: [0.95, 0.8, 0.5], head: draw * 0.97 + 0.03, alpha: 0.7 * fade, seed: 0.4 }); });
      s.over(9, () => { s.band(ring, 3.4 + 3 * beat, { style: 3, tone: [1.3, 1, 0.62], head: draw, alpha: fade }); if (draw < 1 && draw > 0) { const [x, y] = ring[Math.floor(draw * 160)]; orb(s, x, y, 58, [1, 0.72, 0.36]); orb(s, x, y, 20, [1, 0.95, 0.8]); } });
      for (const h of s.hits) { const c = h.c; if (h.kind === 'go' || h.kind === 'come') { journey(s, h, 0.7, 120); continue; } if (h.e.t === 'blocked' || h.e.t === 'resist') { if (!h.self && !c.ghost) { const k = bump(s.t, h.at - 0.14, h.at, h.at + 0.5), off = way({ ...c, hx: cx, hy: cy }, c); c.x += off[0] * 26 * k; c.y += off[1] * 26 * k; c.rot += 0.09 * k * (off[0] >= 0 ? 1 : -1); hit(s, h, [1, 0.5, 0.4]); } continue; } if (h.kind !== 'place' && h.kind !== 'note') also(s, h); }
    },
  },
  /** The light on a painting shrinks to a point and is gone. */
  snuff: {
    main: 'snuff veil stone candles promise', also: 'buff cost progress',
    plan(s) { const t = timed(s.hits, 1.15, gap(s.hits.length, 0.14, 0.6)); s.free = t + 0.55; s.end = t + 1.55; },
    run(s) {
      const g = s.me; lift(s, g, 0, 0.9); g.mode = 16; g.p = 1 - span(s.t, 0.35, 0.7); if (g.p <= 0) g.mode = 0; s.dim = 1 - 0.35 * bump(s.t, 0.2, 0.9, s.end);
      s.hits.forEach((h, n) => {
        const c = h.c, d = h.at - 1.15; if (h.kind === 'note') return; if (h.kind === 'power' || h.e.t === 'cost') { also(s, h); return; }
        if (h.kind === 'place') s.over(33, () => orb(s, c.hx, c.hy, 190 * (1 - 0.8 * seg(s.t, d + 0.35, d + 1.2)), [0.7, 0.4, 0.14], 1 - seg(s.t, d + 1, d + 1.25)));
        else if (!h.self) { const k = seg(s.t, d + 0.35, d + 1.2); if (h.done) become(s, c, h.at + 0.55, h.at + 1.3, 0.1); if (s.t < h.at + 1.3) { c.mode = 26; c.at = [0.5, 0.4]; c.p = k ** 0.8; } shine(c, 0.8 * (1 - seg(s.t, d + 0.2, d + 0.5))); }
        else shine(c, bump(s.t, h.at - 0.1, h.at + 0.05, h.at + 0.8));
        for (let i = 0; i < 2; i++) { const head = seg(s.t, d + 1.1 + i * 0.1, d + 2), m = Math.max(0.5, c.ghost ? 0.7 : size(c)), pts = Array.from({ length: 34 }, (_, j): Pt => { const u = j / 33; return [c.hx + ((i - 0.5) * 10 + 26 * Math.sin(u * 7 - s.t * 3 + i * 2) * u) * m, c.hy - (30 + 190 * u) * m]; }); if (head > 0) s.over(31, () => s.band(pts, (u) => (5 + 24 * u) * m, { style: 5, tone: [0.6, 0.62, 0.68], head, alpha: 0.75 * bump(s.t, d + 1.1, d + 1.45, d + 2.6), seed: i * 0.4 + n * 0.1 })); }
      });
    },
  },
  /** A cold look falls on the painting and it hardens from there. */
  stone: {
    main: 'stone', also: 'buff cost progress',
    plan(s) { const hard = of(s, 'state'), t = timed(hard, 1.45, gap(hard.length, 0.16, 0.6)), end = later(s, hard, t + 0.45); s.free = Math.max(t + 0.65, s.hits.length > hard.length ? end + 0.45 : 0); s.end = Math.max(t + 1.35, s.hits.length > hard.length ? end + 1 : 0); },
    run(s) {
      const g = s.me, hard = of(s, 'state'), look = bump(s.t, 0.1, 0.45, 1.8); lift(s, g, 0, 1.7); s.dim = 1 - 0.35 * look; rest(s, hard);
      hard.forEach((h, n) => {
        const c = h.c, d = h.at - 1.45, a = home(g, 0, -0.06), z = home(c, 0, 0.1), m = Math.max(0.5, size(c)); if (!h.self) s.over(28, () => s.band([a, [mix(a[0], z[0], 0.5), mix(a[1], z[1], 0.5)], z], (u) => 5 + 105 * u * m, { style: 6, tone: [0.55, 0.66, 0.5], alpha: 0.62 * bump(s.t, d + 0.1, d + 0.45, d + 1.7), head: 1 }));
        const k = seg(s.t, d + 0.45, d + 1.5); if (h.done) become(s, c, h.at + 0.6, h.at + 1.2); if (k > 0 && s.t < h.at + 1.2) { c.mode = 6; c.p = smooth(k) * 1.02; c.at = [0.5, 0.62]; c.seed = 0.2 + 0.5 * (n % 2); } jolt(s, c, d + 0.5, 2.2, 1); const fall = seg(s.t, h.at + 0.02, h.at + 0.16); c.y += 7 * m * (s.t > h.at ? Math.sin(fall * Math.PI) : 0);
        s.over(33, () => { for (let i = 0; i < 26; i++) { const t0 = d + 0.7 + dice(i, 1, n) * 1, f = (s.t - t0) / 0.75; if (f <= 0 || f >= 1) continue; const w = (3 + 9 * dice(i, 2, n) ** 2) * m; s.bit(s.pic('linen'), c.hx + (dice(i, 3, n) - 0.5) * c.w * 0.95 + (dice(i, 6, n) - 0.5) * 26 * f, c.hy + (dice(i, 4, n) - 0.2) * c.h * 0.6 + 170 * m * f * f, w, w, { rag: 1, rot: f * 6 * (dice(i, 5, n) - 0.5), tint: [0.62, 0.6, 0.56], alpha: 1 - f ** 3, seed: dice(i, 7, n) }); } });
      });
    },
  },
  /** Snow drifts over, and ferns of ice grow in from the edges. They stay. */
  frost: {
    main: 'frost', also: 'buff',
    plan(s) { const t = timed(s.hits, 1.15, gap(s.hits.length, 0.14, 0.6)); s.free = t + 0.7; s.end = t + 1.6; },
    run(s) {
      const g = s.me, [x0, , x1] = s.hits.reduce((b, h) => [Math.min(b[0], h.c.hx), 0, Math.max(b[2], h.c.hx)], [1e9, 0, -1e9]), cy = s.hits.reduce((v, h) => v + h.c.hy, 0) / s.hits.length, mid = (x0 + x1) / 2, wide = x1 - x0 + 420; lift(s, g, 0, 1.4); s.dim = 1 - 0.2 * bump(s.t, 0, 0.5, s.end);
      s.hits.forEach((h, i) => { const c = h.c, t0 = h.at - 0.7; if (h.e.t !== 'frost') { also(s, h); return; } if (h.done) become(s, c, h.at + 0.95, h.at + 1.5); if (s.t > t0 && s.t < h.at + 1.5) { c.mode = 7; c.p = out3(seg(s.t, t0, t0 + 1.65)) * 0.84; c.seed = 0.2; } shine(c, 0.5 * bump(s.t, h.at, h.at + 0.15, h.at + 0.8), [0.62, 0.8, 1]); void i; });
      s.over(30, () => { for (let i = 0; i < 64; i++) { const p = (n: number) => dice(i, n), t0 = 0.05 + p(1), f = (s.t - t0) / (1.1 + p(2) * 0.6); if (f <= 0 || f >= 1) continue; const u = out3(f), x = mix(g.hx + (p(3) - 0.5) * 120, mid + (p(4) - 0.5) * wide, u) + 26 * Math.sin(s.t * 3 + i), y = mix(g.hy - 60, cy + (p(5) - 0.5) * 320, u), w = 10 + 30 * p(6) ** 2.2, n = i % 7; s.bit(s.pic('flakes'), x, y, w, w, { cut: [n / 7, 0, (n + 1) / 7, 1], rot: s.t * (p(7) - 0.5) * 3 + i, alpha: Math.sin(f * Math.PI) ** 0.6 }); } });
    },
  },
};

/** Each canvas gathers in folds from half a second before its time, and is then on its way. */
export function folded(s: Scene, go: Hit[]): void {
  go.forEach((h, i) => { const c = h.c, t0 = h.at - 0.57, k = smooth(seg(s.t, t0, t0 + 0.55)), run = seg(s.t, h.at, h.at + 0.72), open = smooth(seg(run, 0.62, 1)), f = k * (1 - open), e = in2(run) * (1 - run) + smooth(run) * run; if (h.done) put(c, e); else c.free = true; if (c.turns && run < 0.62) c.face = c.old; if (f > 0) c.mode = 25; c.p = f; c.sx *= 1 - 0.72 * f; c.sy *= 1 + 0.03 * f; c.rot += 0.05 * Math.sin(k * 5) * (1 - k) + (i % 2 ? -1 : 1) * 0.4 * Math.sin(run * Math.PI); c.y -= 22 * k * (1 - run); if (run < 1) c.z = 24; shine(c, bump(s.t, h.at + 0.62, h.at + 0.74, h.at + 1)); });
}
const pace = (gone: Hit[]) => (gone.length > 1 ? 0.11 : 0.19);
/** Something new, made on the spot, rather than drawn or fetched from somewhere. */
const made = (s: Scene, h: Hit) => Math.hypot(h.c.was.x - s.me.hx, h.c.was.y - s.me.hy) < 8;
const dug = (s: Scene) => { const come = of(s, 'come', 'go'); return come.length ? come : s.hits.filter((h) => h.self && h.kind === 'power'); };
/** Where the crest of the wave is, and when it gets to a place. */
const ends = (s: Scene): Pt => [s.room[0] - 420, s.room[2] + 550], crestAt = (s: Scene, t: number) => { const [a, b] = ends(s); return mix(a, b, seg(t, 0.3, 2.35) ** 1.12); }, passes = (s: Scene, x: number) => { const [a, b] = ends(s); return 0.3 + 2.05 * clamp((x + 20 - a) / (b - a)) ** (1 / 1.12); };


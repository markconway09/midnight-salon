import { type Act, also, bareOf, type Copy, crumbs, gap, type Hit, hit, home, jolt, journey, later, lift, lightning, of, orb, type Scene, shine, size, sparks, timed, tongues, WARM, wave } from './scene';
import { bow, bump, CH, clamp, CW, dice, in2, mix, out3, type Pt, seg, smooth, span } from './stage';

// Animations for cards that give Power or take it. Each is a function of time, just as the player saw it in the drafts, but for as many targets as there are, wherever they hang.

const powers = (s: Scene) => of(s, 'power', 'state', 'turn'), ends = (s: Scene, t: number, tail = 1) => { s.free = t + 0.45; s.end = t + tail; };
/** Everything that isn't the heart of the animation follows after it. */
const rest = (s: Scene, done: Hit[]) => { for (const h of s.hits) if (!done.includes(h)) also(s, h); };
const PALE = [0.62, 0.74, 0.86], INK = [[0.8, 0.34, 0.35], [0.92, 0.87, 0.73], [0.8, 0.34, 0.35], [0.6, 0.74, 0.73], [0.86, 0.42, 0.4]];
const NONE = Array<number>(31).fill(0);

/** What a card gives to others is painted on, and what it gives to itself comes from within. */
const STROKES: Act = {
  main: 'buff cost',
  plan(s) { const [me, them] = [s.hits.filter((h) => h.self), s.hits.filter((h) => !h.self && h.kind !== 'note')], t = timed(them, 0.32, gap(them.length, 0.2, 0.9)); me.forEach((h) => { h.at = them.length ? t + 0.35 : 0.65; }); ends(s, Math.max(...s.hits.map((h) => h.at)), 0.95); },
  run(s) { lift(s, s.me, 0, s.end - 0.75); rest(s, []); },
};

export const POWER: Record<string, Act> = {
  /** A stroke of the card's own paint to each target. */
  paint: STROKES,
  /** Its own colours well up inside it, or drain away. */
  self: STROKES,
  storm: {
    main: 'buff',
    plan(s) { ends(s, later(s, timedList(s, 0.48, 0.24, 1), 1.9), 1.35); },
    run(s) {
      const g = s.me, hits = powers(s), dark = bump(s.t, 0, 0.3, s.end); lift(s, g, 0, s.end - 0.8); s.dim = 1 - 0.62 * dark; g.lit += 0.3 * dark;
      hits.forEach((h, i) => {
        const c = h.c, t0 = h.at - 0.06, t = s.t - t0; c.shade = 0.45 * dark; if (t < 0) return; c.mode = 1; c.p = seg(t, 0, 0.95); c.at = [0.5, 1]; c.seed = i % 2 ? 0.7 : 0.2; c.shade *= 1 - seg(t, 0.1, 0.6); jolt(s, c, t0, 12, 0.35); hit(s, h);
        const on = t < 0.07 ? 1 : t < 0.11 ? 0.15 : t < 0.2 ? 0.95 : Math.max(0, 1 - (t - 0.2) / 0.2); s.over(40, () => { s.fill([0.45, 0.55, 0.8], (t < 0.12 ? 0.17 : 0) * on, true); lightning(s, home(g, 0, -0.42), home(c, 0, c.hy < g.hy ? 0.42 : -0.3), Math.floor(s.t * 22) + i * 40, on, 3); });
      });
    },
  },
  roses: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 1.4, gap(s.hits.length, 0.2, 0.6)), 1.6); },
    run(s) {
      lift(s, s.me, 0, 1.2); const many = Math.round(Math.max(90, 210 / s.hits.length));
      for (const h of s.hits) {
        const c = h.c, d = h.at - 1.4, load = span(s.t, d + 0.7, d + 1.5) * (1 - span(s.t, d + 2.2, d + 2.5)), m = size(c); c.y += 26 * m * load; c.rot += 0.035 * load; c.shade = 0.25 * load; hit(s, h);
        s.over(32, () => { for (let i = 0; i < many; i++) { const p = (k: number) => dice(i, k, 6), t0 = d + 0.1 + p(1) * 0.95, f = seg(s.t, t0, t0 + 0.62 + 0.2 * p(2)), away = seg(s.t, d + 2.15 + p(3) * 0.2, d + 2.75 + p(3) * 0.2); if (f <= 0 || away >= 1) continue; const lie = p(4) ** 1.7, x = c.hx + (p(5) - 0.5) * c.w * (1.12 - 0.35 * lie), y1 = c.hy + c.h * (0.53 - 0.5 * lie) + 26 * m * load, y = mix(Math.max(-70, c.hy - 560) - 90 * p(6), y1, f ** 1.5) + 520 * away ** 2, w = (17 + 17 * p(7)) * Math.max(0.5, m), n = i % 6, rock = Math.sin((f < 1 ? s.t * 6 : 3) + i), r = 0.75 + 0.5 * p(8); s.bit(s.pic('petals'), x + 30 * Math.sin(f * 5 + i) * (1 - f) + (p(9) - 0.5) * 130 * away, y, w, w * (0.5 + 0.5 * Math.abs(rock)), { cut: [n / 6, 0, (n + 1) / 6, 1], rot: i + rock * (1 - f) + away * 3, tint: [1.1 * r, 0.62 * r, 0.7 * r], alpha: Math.min(1, f * 8) * (1 - away ** 2) }); } });
      }
    },
  },
  writing: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 1.4, gap(s.hits.length, 0.06, 0.2)), 1.4); },
    run(s) {
      const g = s.me, k = bump(s.t, 0.1, 0.5, s.end - 0.2); lift(s, g, 0, 1.7); s.dim = 1 - 0.55 * k;
      for (const h of s.hits) { const c = h.c; if (s.t > 0.3) { c.mode = 27; c.raw = bareOf(s.pic('writing-on-the-wall')); c.bites = [0.56, 0.035, 0.82, 0.235, ...Array<number>(28).fill(0)]; c.p = seg(s.t, 0.35, 1.35); c.q = span(s.t, 1.85, 2.7); if (s.t > 2.7) c.mode = 0; } hit(s, h); }
    },
  },
  run: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 0.95, gap(s.hits.length, 0.14, 0.5)), 1.85); },
    run(s) {
      const g = s.me; lift(s, g, 0, 1.2);
      s.hits.forEach((h, k) => {
        const c = h.c, d = h.at - 0.95; if (h.kind === 'note') return;
        if (!h.self) for (let i = 0; i < 3; i++) { const head = out3(seg(s.t, d + 0.12 + i * 0.06, d + 0.5 + i * 0.06)), tail = in2(seg(s.t, d + 0.42 + i * 0.05, d + 0.78 + i * 0.05)); if (head > 0 && tail < 1) s.over(31, () => s.band(wave(home(g, 0.05, -0.2), home(c, (i - 1) * 0.22, -0.4), [0.1, 0.03, -0.06][i], 40, 5, s.t, i + k), (u) => 10 + [34, 50, 30][i] * u * Math.max(0.4, size(c)), { style: 5, tone: [0.42, 0.17, 0.46], head, tail, alpha: 0.85 * (1 - seg(s.t, d + 0.6, d + 0.95)), seed: i * 0.3 })); }
        if (s.t > d + 0.55 && s.t < d + 2.75) { c.mode = 22; c.p = out3(seg(s.t, d + 0.55, d + 1.75)); c.q = span(s.t, d + 2.1, d + 2.75); c.tone = h.good ? [0.4, 0.85, 0.5] : [0.7, 0.3, 0.82]; c.seed = 0.3 + k * 0.17; }
        crumbs(s, { x: c.hx, y: c.hy, w: c.w, h: c.h }, 26, s.pic('linen'), d + 0.55, { from: [0, -0.38], spread: [0.7, 0.1], side: 70, fall: 160, size: 9, tint: [0.62, 0.2, 0.7], long: 0.55, key: k }); jolt(s, c, d + 0.55, 5, 0.35); hit(s, h);
      });
    },
  },
  night: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 1.05, gap(s.hits.length, 0.08, 0.4)), 1.65); },
    run(s) {
      const g = s.me, k = bump(s.t, 0.1, 1, s.end - 0.1), few = s.hits.length > 4 ? 2 : 3; lift(s, g, 0, 1.6); s.dim = 1 - 0.55 * k;
      s.hits.forEach((h, i) => {
        const c = h.c, d = h.at - 1.05, m = Math.max(0.4, size(c));
        if (!h.self) for (let j = 0; j < few; j++) { const head = out3(seg(s.t, 0.1 + j * 0.07, 0.95 + j * 0.07)); s.over(8 + (j === 1 ? 23 : 0), () => s.band(wave(home(g, ((i % 3) - 1) * 0.2, -0.25), home(c, (j - 1) * 0.28, 0.15), (j - 1) * 0.22 + ((i % 3) - 1) * 0.1, 40, 16, s.t, i * 3 + j), (u) => 10 + 58 * u * m, { style: 5, tone: [0.045, 0.03, 0.085], head, alpha: 1.25 * bump(s.t, 0.1, 0.6, 1.9), seed: i * 0.3 + j * 0.17 })); }
        if (s.t > 0.5) { c.mode = 23; c.p = bump(s.t, 0.5 + d, 1.35 + d, 2.6 + d); c.seed = [0.2, 0.5, 0.8][i % 3]; } hit(s, h);
      });
    },
  },
  /** The colour is drunk out of one painting and flushes the other. */
  drink: {
    main: 'buff discard', also: 'return cost give',
    plan(s) {
      let t = 0, n = 0; const away = s.hits[0].kind === 'go' ? 0.45 : 0, drunk = s.hits.filter((h) => drained(h)).length, each = gap(drunk, 0.4, 1.2);
      for (const h of s.hits) { if (h.kind === 'go') h.at = t || 0.1; else if (drained(h)) h.at = Math.max(t + 0.04, away + 0.75 + each * n++); else h.at = n ? t + (h.self ? 0.35 : 0.2) : 0.5 + away; t = h.at; }
      ends(s, t, 1.35);
    },
    run(s) {
      const g = s.me; lift(s, g, 0, s.end - 0.5); const flush: number[] = [];
      for (const h of s.hits) if (h.kind === 'go') journey(s, h, 0.5); else if (!h.self && !drained(h)) also(s, h); else if (h.self) { flush.push(h.at); hit(s, h); }
      s.hits.filter(drained).forEach((h, n) => {
        const c = h.c, d = h.at - 0.75, side = c.hx <= g.hx ? 1 : -1, near = c.ghost ? [0, 0] : [0.1 * side, c.hy < g.hy ? 0.3 : -0.2], a = home(c, near[0], near[1]), z: Pt = [g.x - 0.08 * side * g.w, g.y + (c.hy < g.hy ? -0.16 : 0.1) * g.h], m = Math.max(0.5, size(c));
        c.mode = 4; c.at = [0.5 + near[0], 0.5 + near[1]]; c.p = out3(seg(s.t, d + 0.15, d + 1.35)); c.q = span(s.t, d + 1.7, d + 2.1); c.scl *= 1 - 0.03 * bump(s.t, d + 0.2, d + 0.9, d + 1.6); if (s.t <= d + 0.15) c.mode = 0; jolt(s, c, d + 0.4, 3, 0.9);
        // Whatever is drunk up altogether fades, and is gone.
        if (h.kind === 'gone') { c.face = c.old; c.q = 0; const out = smooth(seg(s.t, d + 1.25, d + 1.8)); c.alpha *= 1 - out; c.y += 60 * out * m; c.rot += 0.12 * out; } else hit(s, h);
        for (let i = 0; i < 4; i++) { const head = out3(seg(s.t, d + 0.18 + i * 0.07, d + 0.72 + i * 0.07)), tail = in2(seg(s.t, d + 1 + i * 0.06, d + 1.5 + i * 0.06)); if (head > 0 && tail < 1) { const pts = bow([a[0] + (i - 1.5) * 17 * m, a[1] + (i % 2) * 12 * m], z, [0.3, 0.12, -0.08, -0.24][i] * side, 44).map(([x, y], j): Pt => [x + 7 * Math.sin(j * 0.33 + s.t * 5 + i * 2) * Math.sin((j / 44) * Math.PI), y + 4 * Math.cos(j * 0.4 + i + s.t * 4)]); s.over(30, () => s.band(pts, (u) => [9, 14, 12, 7][i] * (0.55 + 0.45 * Math.sin(u * Math.PI) ** 0.5), { style: 2, tone: [0.78, 0.03, 0.05], head, tail, seed: i * 0.31 + n * 0.17 })); } }
        flush.push(h.at + 0.35);
      });
      const from = flush.length ? Math.min(...flush) - 0.38 : 9; if (s.t > from && s.t < from + 0.98) { g.mode = 5; g.p = seg(s.t, from, from + 0.98); g.at = [0.42, 0.34]; g.tone = [0.95, 0.06, 0.05]; }
    },
  },
  /** The Tiger: one leap, over the enemy it hits and down where it belongs now. */
  claws: {
    main: 'buff', also: 'move',
    plan(s) { const go = s.hits.find((h) => h.kind === 'go'), hits = powers(s); if (go) go.at = 0.12; const t = timed(hits, 0.72, gap(hits.length, 0.35, 0.7)); ends(s, t, 1.75); },
    run(s) {
      const g = s.me, hits = powers(s), go = s.hits.find((h) => h.kind === 'go'); g.free = true; g.z = 26; const crouch = bump(s.t, 0, 0.13, 0.24), stops: [number, number, number][] = [[0.14, g.was.x, g.was.y]];
      hits.forEach((h) => { const side = h.c.hx >= stops[stops.length - 1][1] ? 1 : -1; stops.push([h.at - 0.1, h.c.hx - 40 * side, h.c.hy + 0.41 * h.c.h * (g.was.y >= h.c.hy ? 1 : -1)]); }); const last = stops[stops.length - 1][0] + 0.16; stops.push([last + 0.5, g.to.x, g.to.y]);
      [g.x, g.y] = go && !go.done ? [g.was.x, g.was.y] : [g.to.x, g.to.y]; let k = 0;
      for (let i = 1; i < stops.length; i++) { const [t0, x0, y0] = stops[i - 1], [t1, x1, y1] = stops[i], a = i === stops.length - 1 ? last : t0; if (s.t < a || (s.t >= t1 && i < stops.length - 1)) { if (s.t >= t1 || i > 1) continue; [g.x, g.y] = [x0, y0]; continue; } const u = seg(s.t, a, t1), e = i < stops.length - 1 ? in2(u) : smooth(u); g.x = mix(x0, x1, e); g.y = mix(y0, y1, e) - Math.min(150, 30 + Math.abs(x1 - x0) * 0.14) * Math.sin(u * Math.PI); k = i < stops.length - 1 ? Math.max(0.25, u) : 1 - u; }
      if (hits.length === 0 && go) { const u = seg(s.t, 0.14, 0.7); g.x = mix(g.was.x, g.to.x, smooth(u)); g.y = mix(g.was.y, g.to.y, smooth(u)) - 90 * Math.sin(u * Math.PI); }
      const b = mix(g.was.b, g.to.b, seg(s.t, 0.2, 0.9)); g.w = CW * b; g.h = CH * b; g.y += crouch * 12; g.sy *= 1 - 0.06 * crouch; g.rot = mix(g.was.r, g.to.r, seg(s.t, 0.2, 0.9)) - 0.28 * Math.sin(k * 2.6); g.scl *= 1 + 0.2 * k; g.lit = 0.25 * k;
      hits.forEach((h, n) => {
        const c = h.c, d = h.at - 0.62; if (s.t > d + 0.5 && s.t < d + 2.2) { c.mode = 9; c.p = seg(s.t, d + 0.5, d + 0.72); c.q = (1 - span(s.t, d + 1.55, d + 2.2)) * (1 + 0.12 * Math.sin(seg(s.t, d + 0.62, d + 0.9) * Math.PI)); c.seed = 0.3; } jolt(s, c, d + 0.54, 15, 0.45); hit(s, h); if (s.t > d + 0.54) { const r = 1 - seg(s.t, d + 0.54, d + 0.95); c.y -= 12 * r; c.rot += 0.07 * r; }
        crumbs(s, { x: c.hx, y: c.hy, w: c.w, h: c.h }, 18, s.pic(c.id), d + 0.54, { spread: [0.42, 0.52], side: 150, fall: 230, up: 60, size: 11, cut: true, key: n });
      });
    },
  },
  /** One thread, from the one who ties to each card in turn. */
  thread: {
    main: 'buff steal move', also: 'return summon give cost',
    plan(s) { const n = s.hits.length, each = gap(n, 0.42, 1.2), tug = 0.36 + each * Math.max(0, n - 1) + 0.5; timed(s.hits, tug + 0.1, gap(n, 0.1, 0.4)); ends(s, s.hits[n - 1].at + (of(s, 'go', 'come').length ? 0.35 : 0), 1.15); },
    run(s) {
      const g = s.me, n = s.hits.length, each = gap(n, 0.42, 1.2), T = 0.36 + each * Math.max(0, n - 1) + 0.44, tone = [1, 0.8, 0.36]; lift(s, g, 0, T + 0.4);
      const slack = 1 - out3(seg(s.t, T, T + 0.25)), gone = 1 - seg(s.t, T + 0.75, T + 1.15);
      /** Where a thread comes to a card: at the side it comes from. */
      const edge = (c: Copy, x: Pt): Pt => { const dx = x[0] - c.x, dy = x[1] - c.y; return Math.abs(dx) > Math.abs(dy) * 0.5 ? [c.x + Math.sign(dx) * c.w * 0.5, c.y - 0.3 * c.h * (Math.abs(dy) > c.h ? -Math.sign(dy) : 1)] : [c.x + 0.2 * c.w, c.y + Math.sign(dy) * c.h * 0.5]; };
      const sew = (p: Pt, q: Pt, t0: number, sag: number) => { const pts = bow(p, q, 0, 40, -sag * slack).map(([x, y], i): Pt => [x, y + Math.sin(i * 0.45 + s.t * 9) * 5 * slack * Math.sin((i / 40) * Math.PI)]); s.over(31, () => { const head = out3(seg(s.t, t0, t0 + 0.3)); if (head <= 0) return; s.band(pts.map(([x, y]): Pt => [x + 2, y + 5]), 3.4, { style: 1, tone: [0.03, 0.02, 0.02], head, alpha: 0.5 * gone }); s.band(pts, 2.5, { style: 1, tone, head, alpha: gone }); }); };
      const own = s.hits.filter((h) => h.self).length === n; for (const h of s.hits) if (h.kind === 'go' || h.kind === 'come') journey(s, h, 0.7, 20);
      let prev: Copy = g;
      s.hits.forEach((h, i) => {
        const c = h.c, t0 = 0.36 + i * each; if (h.kind === 'come' && !h.done) return; if (!h.self || !own) { const a: Pt = prev === g ? [g.x + (c.x >= g.x ? 0.22 : -0.22) * g.w, g.y - 0.22 * g.h] : edge(prev, [c.x, c.y]); sew(a, edge(c, a), i ? t0 - 0.24 : 0.12, 60); } if (!h.self) prev = c;
        const m = 26, k = seg(s.t, t0, t0 + 0.45) * m, tug = bump(s.t, T, T + 0.12, T + 0.5), z = size(c), dir = Math.sign(g.hx - c.hx) || 1; if (!h.self) { c.x += 9 * tug * dir; c.rot += 0.02 * tug * dir; } if (h.kind === 'power' || h.kind === 'state') hit(s, h);
        if (k > 0 && gone > 0) s.over(32, () => { for (let j = 0; j < Math.min(m, k); j++) { const u = j / m, w = c.w - 13 * z, tall = c.h - 13 * z, d = u * 2 * (w + tall), [x, y, r] = d < w ? [d, 0, 0] : d < w + tall ? [w, d - w, Math.PI / 2] : d < 2 * w + tall ? [2 * w + tall - d, tall, 0] : [0, 2 * (w + tall) - d, Math.PI / 2], ox = x - w / 2, oy = y - tall / 2, cr = Math.cos(c.rot), sr = Math.sin(c.rot), px = c.x + ox * cr - oy * sr, py = c.y + ox * sr + oy * cr, l = 10 * z * Math.min(1, k - j), ca = Math.cos(r + 0.22 + c.rot), sa = Math.sin(r + 0.22 + c.rot); s.band([[px - ca * l, py - sa * l + 3], [px + ca * l, py + sa * l + 3]], 3.4, { style: 1, tone: [0.03, 0.02, 0.02], alpha: 0.5 * gone }); s.band([[px - ca * l, py - sa * l], [px + ca * l, py + sa * l]], 2.7, { style: 1, tone, alpha: gone }); } });
      });
    },
  },
  /** Rings of sound. Everything they pass ripples, and what they do happens as they arrive. */
  music: {
    main: 'buff return move summon give draw', also: 'cost', calls: 'touch unveil distort sketch tick', near: true,
    plan(s) { let t = 0; for (const h of s.hits) { const far = Math.hypot(h.c.hx - s.me.hx, h.c.hy - s.me.hy); h.at = t = h.self ? Math.max(t, 0.45) : Math.max(t + (t ? 0.1 : 0), 0.15 + far / loud(s)); } const moves = of(s, 'go', 'come').length, call = s.hits.some((h) => h.kind === 'call'); ends(s, t + (moves ? 0.3 : 0), call ? 1.1 : moves ? 1.3 : 1.5); if (call) s.free = t + 0.2; },
    run(s) {
      const g = s.me, src = home(g, 0.05, 0.05), v = loud(s), R = [0, 1, 2, 3, 4].map((i) => Math.max(0, (s.t - 0.1 - i * 0.26) * v)), on = 1 - seg(s.t, s.end - 0.4, s.end); lift(s, g, 0, 1.5); g.rot += 0.025 * Math.sin(s.t * 12.1) * (1 - seg(s.t, 1.3, 1.6)); g.scl *= 1 + 0.02 * Math.max(0, Math.sin(((s.t - 0.1) / 0.26) * Math.PI * 2)) * (s.t < 1.4 ? 1 : 0);
      for (const h of s.hits) if (h.kind === 'go' || h.kind === 'come') journey(s, h); else if (h.kind === 'call') { shine(h.c, bump(s.t, h.at, h.at + 0.15, h.at + 0.8)); } else if (h.kind !== 'note') hit(s, h);
      for (const c of [...s.near, ...s.hits.map((h) => h.c)]) if (c !== g && !c.ghost) { c.mode = 12; c.rings = R; c.src = src; c.tone = WARM.map((x) => x * on); }
      s.over(29, () => s.rings(src, R, [1, 0.86, 0.55], 0.5 * on));
    },
  },
  gold: {
    main: 'buff cost', also: 'give draw',
    plan(s) { const t = timed(powers(s), 1.1, gap(powers(s).length, 0.12, 0.5)); ends(s, later(s, powers(s), t + 0.2), 1.45); },
    run(s) {
      const g = s.me, hits = powers(s), many = Math.round(Math.max(22, 60 / Math.max(1, hits.length))); lift(s, g, 0, 1.1); rest(s, hits);
      hits.forEach((h, k) => {
        const c = h.c, d = h.at - 1.1, m = Math.max(0.5, size(c)); if (s.t < d + 2.5) { c.mode = 10; c.p = seg(s.t, d + 0.4, d + 1.15); c.q = seg(s.t, d + 1.75, d + 2.5); c.at = [g.hx <= c.hx ? 0 : 1, 0.3]; c.seed = 0.1 + k * 0.13; } hit(s, h);
        s.over(30, () => {
          for (let i = 0; i < many; i++) { const p = (n: number) => dice(i, n, k), t0 = d + 0.08 + p(1) * 0.55, f = (s.t - t0) / (0.5 + p(2) * 0.25); if (f <= 0 || f >= 1) continue; const u = smooth(f), a = home(g, 0.1 + (p(3) - 0.5) * 0.5, (p(4) - 0.5) * 0.6), z = home(c, (p(5) - 0.5) * 0.95, (p(6) - 0.5) * 0.95), w = (9 + 17 * p(7)) * m, x = mix(a[0], z[0], u), y = mix(a[1], z[1], u) - Math.sin(u * Math.PI) * (90 + 130 * p(8)), tip = Math.cos(s.t * (7 + 6 * p(9)) + i); s.bit(s.pic('brass'), x, y, w, w * Math.max(0.16, Math.abs(tip)), { rag: 1, rot: i + s.t * 2 * (p(10) - 0.5), tint: [1.25 + 0.7 * Math.max(0, tip) ** 6, 1.1 + 0.6 * Math.max(0, tip) ** 6, 0.8 + 0.5 * Math.max(0, tip) ** 6], alpha: Math.min(1, f * 8, (1 - f) * 8), seed: p(11) }); }
          for (let i = 0; i < 26; i++) { const p = (n: number) => dice(i, n, 4 + k), f = (s.t - d - 1.8 - p(1) * 0.5) / 0.7; if (f <= 0 || f >= 1) continue; const w = (7 + 10 * p(2)) * m; s.bit(s.pic('brass'), c.hx + (p(3) - 0.5) * c.w + 20 * Math.sin(f * 5 + i), c.hy + (p(4) - 0.5) * c.h + 110 * f * f, w, w * (0.3 + 0.6 * Math.abs(Math.cos(f * 8 + i))), { rag: 1, tint: [1.3, 1.12, 0.8], alpha: 1 - f, seed: p(5) }); }
        });
      });
    },
  },
  flight: {
    main: 'buff cost', also: 'give draw candles',
    plan(s) { const t = timed(powers(s), 1.05, gap(powers(s).length, 0.12, 0.5)); ends(s, later(s, powers(s), t + 0.2), 1.35); },
    run(s) {
      const g = s.me, hits = powers(s), many = Math.round(Math.max(30, 74 / Math.max(1, hits.length))); lift(s, g, 0, 1); rest(s, hits);
      hits.forEach((h, k) => {
        const c = h.c, d = h.at - 1.05, m = Math.max(0.55, size(c)); hit(s, h);
        const fly = (front: boolean) => { for (let i = 0; i < many; i++) { const p = (n: number) => dice(i, n, k), t0 = d + 0.05 + p(1) * 0.5, f = (s.t - t0) / (1.5 + p(2) * 0.45); if (f <= 0 || f >= 1) continue; const a = home(g, (p(3) - 0.5) * 0.8, (p(4) - 0.5) * 0.8), go = h.self ? 1 : smooth(Math.min(1, f / 0.5)), round = smooth(seg(f, h.self ? 0 : 0.34, 1)), ang = 2.9 + (p(12) - 0.5) * 2.4 + round * (4.2 + p(5) * 2.2), rx = c.w * (0.5 + 0.34 * p(6)) * (1 - 0.25 * round), ry = c.h * (0.42 + 0.3 * p(7)) * (1 - 0.2 * round), ox = c.hx + Math.cos(ang) * rx, oy = c.hy + Math.sin(ang) * ry * 0.85 + 60 * m * round ** 3; if (Math.sin(ang) > -0.15 !== front) continue; const x = mix(a[0], ox, go), y = mix(a[1], oy, go) - Math.sin(go * Math.PI) * (70 + 110 * p(8)), w = (14 + 19 * p(9)) * m, n = i % 6, rock = Math.sin(s.t * (4 + 4 * p(10)) + i); s.bit(s.pic('petals'), x, y, w, w * (0.35 + 0.65 * Math.abs(rock)), { cut: [n / 6, 0, (n + 1) / 6, 1], rot: i + rock * 0.9 + s.t, alpha: Math.min(1, f * 9, (1 - f) * 5), tint: front ? [1, 1, 1] : [0.75, 0.72, 0.74] }); } };
        s.over(9, () => fly(false)); s.over(31, () => fly(true));
      });
    },
  },
  mirror: {
    main: 'buff', also: 'cost give summon',
    plan(s) { const t = timed(powers(s), 1.1, gap(powers(s).length, 0.16, 0.5)); ends(s, later(s, powers(s), t + 0.2), 1.45); },
    run(s) { const hits = powers(s); lift(s, s.me, 0, 1); rest(s, hits); hits.forEach((h) => { const c = h.c, d = h.at - 1.1; c.p = out3(seg(s.t, d, d + 0.8)) * (1 - smooth(seg(s.t, d + 1.85, d + 2.4))); if (c.p > 0) c.mode = 18; hit(s, h); }); },
  },
  measure: {
    main: 'buff progress cost', also: 'move summon destroy',
    plan(s) { const t = timed(powers(s), 1.5, gap(powers(s).length, 0.04, 0.2)); ends(s, later(s, powers(s), t + 0.2), 1.4); },
    run(s) { const hits = powers(s); lift(s, s.me, 0, 1.6); rest(s, hits); hits.forEach((h) => { const c = h.c, d = h.at - 1.5; if (s.t < d + 2.7) { c.mode = 19; c.p = seg(s.t, d + 0.2, d + 1.4); c.q = span(s.t, d + 1.95, d + 2.7); } hit(s, h, h.e.t === 'progress' ? WARM : undefined); }); },
  },
  restore: {
    main: 'buff mend', also: 'cost',
    plan(s) { const t = timed(powers(s), 1.55, gap(powers(s).length, 0.12, 0.5)); ends(s, later(s, powers(s), t + 0.2), 1.15); },
    run(s) { const hits = powers(s); lift(s, s.me, 0, 1.1); rest(s, hits); hits.forEach((h) => { const c = h.c, d = h.at - 1.55; c.face = h.e.t === 'mend' && !h.done ? c.now : c.face; if (s.t < d + 1.9) { c.mode = 24; c.q = span(s.t, d, d + 0.35) * (1 - seg(s.t, d + 1.7, d + 1.9)); c.p = seg(s.t, d + 0.45, d + 1.55) * 1.02; } hit(s, h, h.e.t === 'mend' ? WARM : undefined); if (s.t > d + 1.55) c.lit = 0.3 * bump(s.t, d + 1.55, d + 1.75, d + 2.5); }); },
  },
  /** The paintings are cut into rings that spin while the numbers roll. */
  wheel: {
    main: 'buff reprint', also: 'cost',
    plan(s) { const t = timed(powers(s), 1.3, gap(powers(s).length, 0.32, 1)); ends(s, later(s, powers(s), t + 0.2), 0.95); },
    run(s) {
      const hits = powers(s); lift(s, s.me, 0, 0.8); rest(s, hits);
      hits.forEach((h, i) => { const c = h.c, stop = h.at, k = seg(s.t, 0.12, stop); if (s.t < stop + 0.35) { c.mode = 20; c.p = bump(s.t, 0.1, 0.3, stop + 0.35); c.q = 9.4 * (1 - out3(k)) * smooth(seg(s.t, 0.1, 0.3)); } if (s.t > 0.2 && s.t < stop) s.roll(c, Math.floor(dice(i, Math.floor(26 * out3(k))) * 9)); hit(s, h, h.e.t === 'reprint' ? WARM : undefined); jolt(s, c, stop, 3, 0.2); });
    },
  },
  /** Pale smoke from the lost pile goes into whoever grows from what's gone. */
  souls: {
    main: 'buff', also: 'cost give summon',
    plan(s) { const t = timed(powers(s), 1.25, gap(powers(s).length, 0.14, 0.6)); ends(s, later(s, powers(s), t + 0.2), 1.35); },
    run(s) {
      const g = s.me, hits = powers(s), each = Math.max(3, Math.round(6 / Math.max(1, hits.length))); lift(s, g, 0.2, 1.7); s.dim = 1 - 0.35 * bump(s.t, 0, 0.5, s.end - 0.1); rest(s, hits);
      hits.forEach((h, n) => {
        const c = h.c, d = h.at - 1.25, pile = c.ghost && Math.hypot(c.hx - s.lost[0], c.hy - s.lost[1]) < 60, a: Pt = pile ? home(g) : s.lost, far = Math.hypot(c.hx - a[0], c.hy - a[1]), lean = Math.min(0.62, 420 / (far + 1)) * (c.hx >= a[0] ? -1 : 1);
        for (let i = 0; i < each; i++) { const t0 = d + 0.08 + i * 0.09, head = smooth(seg(s.t, t0, t0 + 0.75)), tail = smooth(seg(s.t, t0 + 0.7, t0 + 1.35)); if (head <= 0 || tail >= 1) continue; const pts = wave([a[0] + (i - 2.5) * 13, a[1] - (pile ? 0 : 40)], home(c, ((i % 3) - 1) * 0.2, -0.1 + (i % 2) * 0.2), lean * (1 - i * 0.16), 46, 20, s.t, i + n); s.over(31, () => { s.band(pts, (u) => 16 + 26 * Math.sin(u * 3), { style: 5, tone: PALE, head, tail, seed: i * 0.21, alpha: 0.95 }); s.band(pts, 9, { style: 3, tone: [0.2, 0.28, 0.36], head, tail }); }); }
        if (s.t > d + 0.75 && s.t < d + 1.9) { c.mode = 5; c.p = seg(s.t, d + 0.75, d + 1.9); c.at = [0.4, 0.5]; c.tone = PALE; } hit(s, h);
      });
    },
  },
  /** Arbo's riders stream out and into whatever they gather for. */
  hunt: {
    main: 'buff give summon', also: 'cost draw',
    plan(s) { ends(s, timed(s.hits, 1.05, gap(s.hits.length, 0.18, 0.5)), 1.5); },
    run(s) {
      const g = s.me, k = bump(s.t, 0.05, 0.6, 2.3); lift(s, g, 0, 1.3); s.dim = 1 - 0.45 * k; const seen = new Set<Copy>();
      for (const h of s.hits) {
        const c = h.c, d = h.at - 1.15, z: Pt = h.kind === 'come' && !h.done ? h.aim : [c.to.x, c.to.y];
        if (!seen.has(c) && !h.self && h.kind !== 'note') {
          seen.add(c); const head = smooth(seg(s.t, d + 0.1, d + 1.05)), tail = smooth(seg(s.t, d + 0.75, d + 1.6)), far = Math.hypot(z[0] - g.hx, z[1] - g.hy), up = clamp(far * 0.38, 90, 300) * (Math.min(z[1], g.hy) > 380 ? 1 : 0.45), pts = Array.from({ length: 60 }, (_, i): Pt => { const u = i / 59; return [mix(g.hx - 10, z[0], u) + (Math.abs(z[0] - g.hx) < 120 ? 90 * Math.sin(u * Math.PI) : 0), mix(g.hy - 30, z[1] - 20, u) - Math.sin(u * Math.PI) * up + 10 * Math.sin(u * 14 - s.t * 9)]; });
          if (head > 0 && tail < 1) s.over(31, () => { s.band(pts, (u) => 50 + 50 * Math.sin(u * Math.PI), { style: 5, tone: [0.1, 0.11, 0.15], head, tail, alpha: 0.9 }); s.band(pts, (u) => 34 + 62 * Math.sin(u * Math.PI) ** 0.8, { style: 8, tex: s.pic('wild-hunt'), cut: [0.14, 0.78], head, tail, seed: 0.4, tone: [1, 0.7, 0.4] }); });
        }
        if (h.kind === 'come' || h.kind === 'go') { if (h.kind === 'come') { c.free = true; if (!h.done) { c.gone = true; continue; } const e = out3(seg(s.t, h.at, h.at + 0.5)); [c.x, c.y] = [c.to.x, c.to.y]; c.rot = c.to.r; c.w = CW * c.to.b; c.h = CH * c.to.b; c.alpha *= seg(s.t, h.at, h.at + 0.2); c.scl *= mix(0.7, 1, e); c.z = 30; shine(c, bump(s.t, h.at, h.at + 0.2, h.at + 0.9)); } else journey(s, h); continue; }
        if (s.t > d + 0.95 && s.t < d + 2) { c.mode = 5; c.p = seg(s.t, d + 0.95, d + 2); c.at = [0, 0.3]; c.tone = [1, 0.62, 0.3]; } jolt(s, c, d + 1.05, 8, 0.5); if (h.kind !== 'note') hit(s, h);
      }
    },
  },
  /** The painted flames round Kidōmaru lick out over his frame. */
  aura: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 1.2, gap(s.hits.length, 0.2, 0.4)), 1.9); },
    run(s) {
      const g = s.me, m = size(g), on = span(s.t, 0.05, 0.6) * (1 - span(s.t, 2.35, 3)), flare = bump(s.t, 1.12, 1.3, 2.3), much = on * (0.74 + 0.42 * flare); lift(s, g, 0, 2.5); g.z = 20; s.dim = 1 - 0.42 * on; if (s.t < 1.15) g.x += 1.6 * Math.sin(s.t * 77) * seg(s.t, 0.5, 1.1);
      if (s.t > 1.1 && s.t < 2.2) { g.mode = 5; g.p = seg(s.t, 1.1, 2.2); g.at = [0.5, 0.42]; g.tone = [0.5, 0.12, 0.08]; } g.lit *= 0.35; jolt(s, g, 1.15, 7, 0.4); s.hits.forEach((h) => (h.self ? hit(s, h) : also(s, h)));
      s.over(5, () => orb(s, g.x, g.y - 20 * m, 330 * m, [0.5, 0.13, 0.09], 0.8 * much)); if (much <= 0.02) return;
      const tongues = Array.from({ length: 44 }, (_, i) => { const p = (k: number) => dice(i, k, 51), side = i % 2 ? 1 : -1, v = (Math.floor(i / 2) + 0.5 * p(1)) / 22, top = v > 0.68, e = top ? (v - 0.68) / 0.32 : v / 0.68, x = top ? side * g.w * (0.5 - 0.5 * e) : side * g.w * 0.47, y = top ? -g.h * 0.46 : g.h * (0.46 - 0.92 * e), a0 = top ? -Math.PI / 2 + side * 0.75 * (1 - e) : (side > 0 ? -0.62 : Math.PI + 0.62) - side * 0.35 * e; return { i, p, side, x, y, a0, long: ((top ? 118 : 104) + 84 * p(2)) * m, wide: (15 + 14 * p(3)) * m, ink: INK[i % 5 === 3 ? 3 : Math.floor(p(4) * 5)], back: p(5) < 0.55 }; }).sort((a, b) => Number(b.back) - Number(a.back) || b.long - a.long);
      for (const q of tongues) {
        const { i, p, side } = q, L = q.long * much * (q.back ? 1.28 : 0.88) * (1 + 0.2 * Math.sin(s.t * (5 + 3 * p(6)) + i)), n = 24, pts: Pt[] = [[g.x + q.x, g.y + q.y]]; let [x, y] = pts[0];
        for (let j = 1; j <= n; j++) { const u = j / n, a = q.a0 + side * (0.95 * Math.sin(u * 5.2 - s.t * 6.5 + i * 2.4) * Math.sqrt(u) + (p(7) < 0.5 ? -1.5 : 1.1) * u ** 4); x += (Math.cos(a) * L) / n; y += (Math.sin(a) * L) / n - 0.6 * u * much; pts.push([x, y]); }
        s.over(q.back ? 7 : 8, () => s.band(pts, (u) => q.wide * (0.62 + 0.38 * much) * (1 - u) ** 0.55 * (1 + 0.3 * Math.sin(u * 8 - s.t * 7 + i)) + 0.6, { style: 9, tone: q.back ? q.ink.map((v) => v * 0.8) : q.ink, seed: p(8), alpha: Math.min(1, much * 3) }));
      }
    },
  },
  /** The sun comes up behind Hiroshige's roofs, and its light falls out of the frame. The night is mostly inside the picture. */
  sunrise: {
    main: 'buff',
    plan(s) { ends(s, timed(s.hits, 1.75, gap(s.hits.length, 0.2, 0.4)), 1.45); },
    run(s) {
      const g = s.me, m = size(g), [ax, ay, aw, ah] = g.now.art, night = span(s.t, 0, 0.4) * (1 - span(s.t, 2.5, 3.1)), up = out3(seg(s.t, 0.42, 1.95)) * 0.7 + 0.3 * smooth(seg(s.t, 0.42, 1.95)), on = span(s.t, 0.4, 0.8) * (1 - span(s.t, 2.4, 3.1)); g.z = 20; g.scl *= 1 + 0.06 * bump(s.t, 0.1, 1, 2.8); if (s.t < 3.1) { g.mode = 29; g.at = [0.537, 0.186]; g.p = up; g.q = night; g.bites = [on, ...NONE]; } s.dim = mix(1, 0.84 + 0.16 * smooth(up), night); s.over(1, () => s.fill([0.035, 0.07, 0.2], 0.1 * night * (1 - smooth(up)))); s.hits.forEach((h) => (h.self ? hit(s, h) : also(s, h)));
      const x = g.x + (ax + 0.537 * aw - 0.5) * g.w * g.scl, y = g.y + (ay + mix(0.477, 0.186, up) * ah - 0.5) * g.h * g.scl;
      s.over(8, () => { orb(s, x, y, 470 * m, [0.4, 0.15, 0.04], on * (0.35 + 0.6 * up)); orb(s, x, y, 230 * m, [0.3, 0.14, 0.04], on * up); for (let i = 0; i < 19; i++) { const p = (k: number) => dice(i, k, 61), a = -Math.PI / 2 + ((i - 9) / 9) * 1.62 + 0.05 * Math.sin(s.t * 0.9 + i) + 0.05 * (p(1) - 0.5), L = (430 + 330 * p(2)) * (0.25 + 0.75 * up) * m; s.band(Array.from({ length: 14 }, (_, j): Pt => [x + (Math.cos(a) * L * j) / 13, y + (Math.sin(a) * L * j) / 13]), (u) => (5 + (20 + 34 * p(3)) * u) * m, { style: 6, tone: [0.8, 0.4, 0.14], cut: [1, 1], alpha: on * (0.14 + 0.24 * up) * (0.5 + 0.7 * p(4)), seed: p(5) }); } });
      s.over(32, () => orb(s, x, y, 120 * m, [0.5, 0.22, 0.07], 0.55 * on * up));
    },
  },
  /** Vermeer's own pearl swells, and a drop of its light falls to each card. */
  pearl: {
    main: 'buff',
    plan(s) { let t = 0; const each = gap(s.hits.length, 0.2, 1); s.hits.forEach((h, i) => { h.at = t = Math.max(t, drop(i, each)[1] + 0.12); }); ends(s, t, 1.4); },
    run(s) {
      const g = s.me, [ax, ay, aw, ah] = g.now.art, last = s.hits[s.hits.length - 1].at, out = Math.max(2.1, last + 0.45), dark = span(s.t, 0, 0.5) * (1 - span(s.t, out + 0.35, out + 1)), swell = span(s.t, 0.2, 0.85) * (1 - span(s.t, out, out + 0.6)), each = gap(s.hits.length, 0.2, 1); g.z = 24; g.scl *= 1 + 0.13 * dark; g.raw = bareOf(s.pic('pearl')); g.at = [ax + 0.652 * aw, ay + 0.5581 * ah]; g.q = dark; if (dark > 0) g.mode = 32;
      g.p = swell * (1 + 0.1 * Math.sin(s.t * 5) - s.hits.reduce((v, _, i) => v + 0.22 * bump(s.t, drop(i, each)[0] - 0.03, drop(i, each)[0] + 0.07, drop(i, each)[0] + 0.32), 0) * (s.hits.length > 3 ? 0.5 : 1)); s.dim = 1 - 0.72 * dark;
      const src: Pt = [g.x + (g.at[0] - 0.5) * g.w * g.scl, g.y + (g.at[1] - 0.5) * g.h * g.scl], pearly = (k: number) => [0.86 + 0.14 * Math.cos(k), 0.88 + 0.12 * Math.cos(k + 2.1), 0.9 + 0.1 * Math.cos(k + 4.2)];
      s.over(32, () => { orb(s, ...src, 150, [0.1, 0.115, 0.15], 0.8 * swell); const gl = bump(s.t, 0.6, 0.85, 1.25); for (const [dx, dy, l] of [[1, 0, 84], [0, 1, 64]]) s.band([[src[0] - dx * l * gl - 7, src[1] - dy * l * gl - 9], [src[0] - 7, src[1] - 9], [src[0] + dx * l * gl - 7, src[1] + dy * l * gl - 9]], (u) => 3.2 * Math.sin(u * Math.PI) + 0.2, { style: 3, tone: [0.9, 0.95, 1.1], alpha: gl }); });
      s.hits.forEach((h, i) => {
        if (h.kind === 'note') return; const c = h.c, [t0, t1] = drop(i, each), k = seg(s.t, t0, t1), z = home(c, -0.12, -0.16); c.shade = Math.max(c.shade, 0.55 * dark * (1 - span(s.t, t1 - 0.1, t1 + 0.45))); c.z = Math.max(c.z, 21);
        if (k > 0 && k < 1) { const pts = bow(src, z, (0.34 - (i % 4) * 0.08) * (z[0] >= src[0] ? 1 : -1), 50), at = smooth(k), p = pts[Math.round(at * 50)], tint = pearly(s.t * 7 + i); s.over(36, () => { s.band(pts, (u) => 15 * u + 1, { style: 3, tone: [0.45, 0.5, 0.62], head: at, tail: Math.max(0, at - 0.34) }); orb(s, p[0], p[1], 74, tint.map((v) => v * 0.42)); orb(s, p[0], p[1], 24, tint); orb(s, p[0] - 3, p[1] - 4, 11, [1, 1, 1]); }); }
        if (s.t > t1 && s.t < t1 + 1.3 && !h.self) { c.mode = 31; c.at = [0.38, 0.34]; c.p = seg(s.t, t1, t1 + 1.3); } hit(s, h);
      });
    },
  },
  /** The painted lights float over to the candles, or to the cards they make cheaper. */
  candle: {
    main: 'candles buff cost', also: 'give draw',
    plan(s) { let t = 0; const each = gap(s.hits.length, 0.16, 0.6); s.hits.forEach((h, i) => { h.at = t = Math.max(t, (h.self ? 0.7 : 1.35) + i * each); }); ends(s, t, 1.35); },
    run(s) {
      const g = s.me, on = bump(s.t, 0, 0.55, s.end - 0.1); lift(s, g, 0, 1.4); g.mode = 16; g.p = 1.5 * on; if (on <= 0) g.mode = 0; g.z = 22; s.dim = 1 - 0.35 * on;
      s.hits.forEach((h, n) => {
        if (h.kind === 'note') return; if (h.self) { hit(s, h); return; } if (h.kind === 'come' || h.kind === 'go') { journey(s, h); return; }
        // What's taken comes off the other side's candles first.
        const c = h.c, many = h.kind === 'place' ? Math.min(4, Math.max(1, Math.abs(h.e.n ?? 1))) : 1, back = h.kind === 'place' && !h.good, d = h.at - 1.35;
        for (let i = 0; i < many; i++) { const k = seg(s.t, d + 0.45 + i * 0.1, d + 1.35 + i * 0.1); if (k <= 0 || k >= 1) continue; const a = home(g, (i + n) % 2 ? 0.3 : 0.04, (i + n) % 2 ? 0.02 : -0.06), z: Pt = [c.hx + (many > 1 ? (i - (many - 1) / 2) * 30 : 0), c.hy], pts = bow(back ? z : a, back ? a : z, (0.3 + (i % 3) * 0.1) * (z[0] >= a[0] ? 1 : -1) * (z[1] > a[1] ? 0.7 : 1), 50), at = smooth(k), p = pts[Math.round(at * 50)], r = 30 + 6 * Math.sin(s.t * 9 + i); s.over(36, () => { s.band(pts, (u) => 16 * u, { style: 3, tone: [0.7, 0.36, 0.1], head: at, tail: Math.max(0, at - 0.3) }); orb(s, p[0], p[1], r * 2.4, [0.75, 0.38, 0.13]); orb(s, p[0], p[1], r * 0.9, [1, 0.82, 0.5]); }); }
        const t = s.t - h.at; if (h.kind === 'place') { if (t > 0) s.over(33, () => orb(s, c.hx, c.hy, 150, back ? [0.35, 0.16, 0.1] : [0.75, 0.42, 0.14], Math.max(0, 1 - t / 0.9) * (1 + 0.2 * Math.sin(s.t * 23)))); return; }
        if (t > 0 && t < 1.2) { c.mode = 16; c.p = bump(t, 0, 0.25, 1.2); c.face = c.now; } hit(s, h);
      });
    },
  },
  /** Used when a card of fire gives what it took. */
  flare: {
    main: 'buff cost', also: 'give',
    plan(s) { let t = 0; const each = gap(s.hits.length, 0.14, 0.6); s.hits.forEach((h, i) => { h.at = t = Math.max(t, 0.6 + i * each); }); ends(s, t, 1.1); },
    run(s) { flames(s, s.me, s.hits.filter((h) => h.kind === 'power' || h.kind === 'state'), 0.42); rest(s, s.hits.filter((h) => h.kind === 'power' || h.kind === 'state')); },
  },
};

/** Fire jumps from a card's own painted flames to others, or flushes the card itself. */
export function flames(s: Scene, g: Copy, hits: Hit[], long: number): void {
  const hot = bump(s.t, 0, 0.3, s.end - 0.1); lift(s, g, 0, s.end - 0.8); if (hot > 0 && !g.mode) { g.mode = 16; g.p = 1.25 * hot; } g.z = Math.max(g.z, 22);
  hits.forEach((h, n) => {
    const c = h.c; if (h.self) { if (s.t > h.at - 0.1 && s.t < h.at + 0.8) { g.mode = 5; g.p = seg(s.t, h.at - 0.1, h.at + 0.8); g.at = [0.7, 0.4]; g.tone = [1, 0.45, 0.1]; } } else leap(s, g, c, h.at - long, n); hit(s, h); sparks(s, c.hx, c.hy, 14, h.at - 0.05, 0.6, { w: c.w, h: c.h, key: n, m: Math.max(0.5, size(c)) });
  });
}
/** Fire from one card to another, out of the upper half of the first. */
export function leap(s: Scene, g: Copy, c: Copy, t0: number, key: number): void { const side = c.hx >= g.hx ? 1 : -1; tongues(s, home(g, 0.06 * side, -0.34), home(c, -0.2 * side, -0.02), t0, key, Math.max(0.5, size(c))); }
const drained = (h: Hit) => !h.self && ((h.kind === 'power' && !h.good) || h.kind === 'gone');
/** When a drop of light leaves the pearl, and when it arrives. */
const drop = (i: number, each: number): [number, number] => { const t0 = 0.98 + i * each; return [t0, t0 + 0.5 + Math.min(0.3, i * 0.06)]; };
/** How fast the sound travels: to the far end of the room, or of the house, in about a second. */
const loud = (s: Scene) => Math.max(640, Math.max(...s.hits.map((h) => Math.hypot(h.c.hx - s.me.hx, h.c.hy - s.me.hy))) / 0.9);
function timedList(s: Scene, from: number, most: number, all: number): Hit[] { const hits = powers(s); timed(hits, from, gap(hits.length, most, all)); return hits; }

import { folded, last, rest } from './moves';
import { POWER } from './power';
import { type Act, also, crumbs, dust, gap, type Hit, inside, jolt, later, lift, line, of, orb, piece, put, quake, type Scene, shine, smash, sparks, timed, WARM, wave } from './scene';
import { bow, bump, CH, clamp, CW, dice, in2, mix, out3, type Pt, seg, smooth, span, type Tone } from './stage';

// Animations that only one card has, because of what there is to see in its painting.

const MOON: Tone = [0.62, 0.78, 1], SILK: Tone = [0.93, 0.96, 1], COLD: Tone = [0.62, 0.8, 1];

// ---- the rhinoceros --------------------------------------------------------------------------------
const START = 0.45, OUT = 1.42, IN = 1.62, HOME = 2.12;
/** Its way: up through everything, off the screen, and back in from the other side to where it hung. On the other side of the table it's the other way round. */
function charge(s: Scene) {
  const g = s.me, go = of(s, 'go'), x = go.reduce((n, h) => n + h.c.was.x, 0) / Math.max(1, go.length), y = go.reduce((n, h) => n + h.c.was.y, 0) / Math.max(1, go.length), up = y <= g.to.y ? -1 : 1, away = up < 0 ? -340 : s.H + 340, from = up < 0 ? s.H + 260 : -260;
  const all = Math.abs(away - g.to.y), when = (to: number) => START + (OUT - START) * clamp((Math.abs(to - g.to.y) - 265) / all) ** (1 / 1.5), blow = when(y);
  const at = (t: number): Pt => (t < (OUT + IN) / 2 ? [mix(g.to.x, x, smooth(seg(t, START, blow))) + 60 * bump(t, blow, blow + 0.16, blow + 0.4) - 50 * bump(t, START + 0.1, blow - 0.05, blow + 0.1), mix(g.to.y, away, seg(t, START, OUT) ** 1.5)] : [g.to.x, mix(from, g.to.y, out3(seg(t, IN, HOME)))]);
  return { go, x, y, up, blow, at };
}
const stampede: Act = {
  main: 'move', also: 'buff cost resist', near: true,
  plan(s) { const { go, x, blow } = charge(s); go.forEach((h) => { h.at = blow; h.go = blow + Math.min(0.24, Math.abs(h.c.was.x - x) / 1100); }); const end = later(s, go, HOME + 0.1); s.free = Math.max(HOME + 0.12, s.hits.length > go.length ? end + 0.4 : 0); s.end = Math.max(HOME + 0.75, end + 0.9); },
  run(s) {
    const g = s.me, { t } = s, { go, up, blow, at } = charge(s), low = bump(t, 0, 0.28, 0.5), on = span(t, 0.1, START) * (1 - span(t, HOME - 0.15, HOME + 0.25)), going = t > START && t < HOME; rest(s, go);
    g.z = t < HOME + 0.3 ? 40 : 20; g.lit = 0.12 * on; g.scl *= 1 + 0.24 * on; g.y -= 24 * low * up; g.rot += 0.028 * Math.sin(t * 33) * low; g.sy *= 1 - 0.05 * low;
    if (going) { const [x, y] = at(t), x2 = at(t + 0.03)[0]; g.x = x; g.y = y + 11 * Math.abs(Math.sin((t - START) * 12.5)); g.rot += 0.05 * Math.sin((t - START) * 25) - up * (t < OUT ? clamp((x2 - x) / 60, -0.2, 0.2) : 0); }
    go.forEach((h, i) => {
      const c = h.c, t0 = h.go!, k = seg(t, t0, t0 + 0.95), e = 1 - (1 - k) ** 2.2, dir = Math.sign(c.to.x - c.was.x) || 1, arch = Math.sin(k * Math.PI); put(c, h.done ? e : 0);
      // The ones in the middle are pushed along for a moment before they fly.
      if (t > blow - 0.12 && k <= 0) c.rot += 0.05 * Math.sin(t * 60) * seg(t, blow - 0.12, blow);
      if (k <= 0) return; c.y += up * (90 + 70 * dice(i, 2)) * arch; c.rot += dir * Math.PI * 2 * (1 + Math.floor(dice(i, 5) * 1.6)) * smooth(k); c.scl *= 1 + 0.16 * arch; if (k < 1) c.z = 32; else jolt(s, c, t0 + 0.95, 6, 0.3); shine(c, 1 - seg(t, t0, t0 + 0.4)); quake(s, t0, 9);
    });
    const shiver = going ? bump(t, START, blow, HOME) : 0; for (const c of s.near) { c.y += 3.6 * Math.sin(t * 62 + c.hx) * shiver; c.rot += 0.006 * Math.sin(t * 51 + c.hx) * shiver; } quake(s, HOME, 12);
    dust(s, g.to.x, g.to.y - up * 0.42 * CH, 8, 0.08, { wide: 260, size: 120, much: 0.35, key: 90 });
    for (let i = 0; i < 28; i++) { const t0 = START + i * 0.034, [x, y] = at(t0); dust(s, x, y - up * 150, 3, t0, { wide: 210, size: 170, much: 0.38, key: i }); }
    for (let i = 0; i < 9; i++) { const t0 = IN + 0.03 + i * 0.05, [x, y] = at(t0); dust(s, x, y - up * 160, 3, t0, { wide: 260, size: 170, much: 0.36, key: 40 + i }); } dust(s, g.to.x, g.to.y + 0.44 * CH, 14, HOME, { wide: 330, size: 190, much: 0.36, key: 77 });
  },
};

// ---- Artemis ----------------------------------------------------------------------------------------
const arrow: Act = {
  main: 'give summon', also: 'buff cost', near: true,
  plan(s) { const come = of(s, 'come'); timed(come, 0.98, gap(come.length, 0.3, 0.6)); const end = later(s, come, last(come) + 1.3); s.free = Math.max(last(come) + 1, end + 0.3); s.end = end + 1; },
  run(s) {
    const g = s.me, { t } = s, come = of(s, 'come'), loose = 0.58, there = 0.72, k = bump(t, 0, 0.4, 2.6), pull = span(t, 0.1, 0.5); lift(s, g, 0, 1); g.scl *= 1 + 0.05 * bump(t, 0, 0.4, 0.9); s.dim = 1 - 0.34 * k; for (const y of s.near) y.shade = 0.2 * k; rest(s, come);
    come.forEach((h, n) => {
      const c = h.c, x = h.from, a = inside(g, 0.86, 0.61), z: Pt = x ? [x.hx, x.hy + 0.1 * x.h] : [g.hx + 200, g.hy < s.H / 2 ? s.H - 60 : 60], far = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, d: Pt = [(z[0] - a[0]) / far, (z[1] - a[1]) / far], side: Pt = [-d[1], d[0]], m = x ? Math.max(0.5, x.w / CW) : 0.6;
      const fly = seg(t, loose, there), after = t - there, L = 150, tip: Pt = t < loose ? [a[0] + d[0] * (62 - 44 * pull), a[1] + d[1] * (62 - 44 * pull)] : [mix(a[0], z[0], fly), mix(a[1], z[1], fly)], q = after > 0 ? 9 * Math.exp(-after * 6) * Math.sin(after * 70) : 0, tail: Pt = [tip[0] - d[0] * L * pull + side[0] * q, tip[1] - d[1] * L * pull + side[1] * q], on = span(t, 0.08, 0.3) * (1 - span(t, 1.15, 1.6));
      s.over(41, () => {
        if (n === 0) { const top = inside(g, 0.985, 0.42), low = inside(g, 0.72, 0.86), hum = t > loose ? 7 * Math.exp(-(t - loose) * 7) * Math.sin((t - loose) * 90) : 0, nock: Pt = t < loose ? [a[0] - d[0] * 52 * pull, a[1] - d[1] * 52 * pull] : [(top[0] + low[0]) / 2 + hum, (top[1] + low[1]) / 2 + hum], st = bump(t, 0.05, 0.3, 1.1); for (const w of [5, 1.5]) s.band([top, nock, low], w, { style: 3, tone: w > 2 ? [0.2, 0.3, 0.45] : [0.9, 1, 1.15], alpha: st }); const [mx, my] = inside(g, 0.67, 0.13); orb(s, mx, my, 120, [0.3, 0.4, 0.5], 0.8 * k); }
        if (fly > 0) s.band(line(a, z, 30), (u) => 2 + 15 * u, { style: 3, tone: [0.4, 0.55, 0.8], head: fly, tail: Math.max(0, fly - 0.5), alpha: 1 - seg(t, there, there + 0.35) });
        s.band(line(tail, tip, 12), (u) => 9 + 5 * u, { style: 3, tone: [0.3, 0.42, 0.62], alpha: on }); s.band(line(tail, tip, 12), (u) => (u < 0.2 ? 5.5 * (1 - u * 2.5) + 1 : u > 0.86 ? (6 * (1 - u)) / 0.14 : 2), { style: 3, tone: [1.1, 1.25, 1.4], alpha: on }); if (after < 0) orb(s, tip[0], tip[1], 26, MOON, on);
      });
      if (after > 0) { const r = seg(after, 0, 0.5); if (x) { shine(x, 1 - seg(after, 0.3, 1.3), COLD); x.y -= 20 * m * Math.exp(-after * 7) * Math.cos(after * 9); jolt(s, x, there, 10, 0.35); } s.over(42, () => { s.fill([0.6, 0.75, 1], 0.1 * (1 - seg(after, 0, 0.1)), true); orb(s, z[0], z[1], (60 + 200 * out3(r)) * m, MOON, 0.7 * (1 - r)); }); crumbs(s, { x: z[0], y: z[1], w: CW * m, h: CH * m }, 22, s.pic('linen'), there, { spread: [0.1, 0.1], side: 150, fall: 150, up: 60, size: 9, tint: [1.1, 1.3, 1.6], long: 0.5, z: 42 }); }
      // The copy comes off at the very spot the arrow hit.
      const d0 = h.at, go = seg(t, d0, d0 + 0.77), e = smooth(go); if (!h.done || go <= 0) { c.gone = true; return; } const arc = (u: number): Pt => [mix(z[0], c.to.x, u) + 60 * Math.sin(u * Math.PI), mix(z[1], c.to.y, u)]; c.free = true; c.face = c.now; [c.x, c.y] = arc(e); c.w = CW * c.to.b; c.h = CH * c.to.b; c.scl *= mix(0.16, 1, out3(go)); c.rot = c.to.r - 0.5 * (1 - e); c.z = 43; c.mode = 17; c.q = seg(t, d0 + 0.67, d0 + 1.37); if (c.q >= 1) c.mode = 0;
      s.over(40, () => s.band(Array.from({ length: 40 }, (_, i) => arc(i / 39)), (u) => 8 + 34 * u, { style: 3, tone: [0.24, 0.32, 0.46], head: e, tail: Math.max(0, e - 0.5), alpha: 1 - span(t, d0 + 0.62, d0 + 1.02) })); if (go >= 1) jolt(s, c, d0 + 0.77, 4, 0.25);
    });
  },
};

// ---- Joshua -----------------------------------------------------------------------------------------
const sunstop: Act = {
  main: 'still', also: 'buff cost', near: true,
  plan(s) { const stop = s.hits.filter((h) => h.e.t === 'still'); timed(stop, 1.35, 0); const end = later(s, stop, 2.1); s.free = Math.max(2.3, s.hits.length > stop.length ? end + 0.4 : 0); s.end = Math.max(3.4, end + 0.9); },
  run(s) {
    const g = s.me, { t } = s, on = span(t, 0, 0.35) * (1 - span(t, 2.75, 3.35)), pop = (span(t, 0.35, 0.95) + 0.12 * bump(t, 0.8, 1, 1.3)) * (1 - span(t, 2.45, 3.05)), u = 1 - (1 - seg(t, 0, 1.25)) ** 2.1, x = mix(Math.max(-60, g.hx - 1100), Math.min(s.W - 190, g.hx + 330), u), y = mix(0.3 * s.H, 0.07 * s.H, Math.sin(u * 1.9) / 0.95), held = span(t, 1.22, 1.5); lift(s, g, 0, 2.6); s.dim = 1 - 0.24 * on; rest(s, s.hits.filter((h) => h.e.t === 'still'));
    for (const c of s.near) { c.lit = 0.34 * on * Math.exp(-(((c.hx - x) / 300) ** 2)); c.shade = 0.1 * on; }
    s.over(7, () => { orb(s, x, y, 460, [0.34, 0.22, 0.08], on); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.6 * u, L = 260 + 250 * held * (0.6 + 0.6 * dice(i, 3)); s.band(line([x, y], [x + Math.cos(a) * L, y + Math.sin(a) * L], 10), (v) => 3 + 30 * v, { style: 6, tone: [0.7, 0.45, 0.16], cut: [1, 1], alpha: on * (0.16 + 0.34 * held), seed: dice(i, 4) }); } });
    s.over(37, () => { orb(s, x, y, 150, [0.55, 0.38, 0.16], on); orb(s, x, y, 58, [1, 0.9, 0.66], on); });
    if (pop > 0.005 && !g.ghost) { const o = { k: 1 + 0.155 * pop, pivot: [0.5, 0.97], rot: 0.028 * pop, dx: 7 * pop, dy: -3 * pop }; s.over(24, () => { piece(s, g, s.pic('shadow'), [0, 0, 1, 1], { ...o, dx: -6 * pop, dy: 12 * pop, alpha: 0.7 * Math.min(1, pop * 2) }); piece(s, g, s.pic('joshua'), [0, 0, 1, 1], { ...o, tint: [1 + 0.12 * held * on, 1 + 0.08 * held * on, 1] }); }); }
  },
};

// ---- Cerberus ---------------------------------------------------------------------------------------
const leap: Act = {
  main: 'blocked', also: 'buff cost', then: 'banish',
  plan(s) { const no = s.hits.filter((h) => h.e.t === 'blocked'), each = gap(no.length, 0.62, 2); timed(no, 0.66, each); for (const h of of(s, 'gone')) h.at = (no.find((x) => x.c === h.c)?.at ?? 0.66) + 0.06; const end = later(s, [...no, ...of(s, 'gone')], last(s.hits) + 0.8); s.free = last(s.hits) + 0.95; s.end = Math.max(s.free, end) + 0.65; },
  run(s) {
    const g = s.me, { t } = s, no = s.hits.filter((h) => h.e.t === 'blocked'), Z: Pt = [g.hx, g.hy], low = bump(t, 0.02, 0.24, 0.36), end = last(no), arc = (p: Pt, q: Pt, k: number, up: number): Pt => [mix(p[0], q[0], k), mix(p[1], q[1], k) - up * Math.sin(k * Math.PI)]; let p = Z, was = Z;
    no.forEach((h, i) => { const c = h.c, dir = c.hx >= was[0] ? 1 : -1, A: Pt = [c.hx - 26 * dir, c.hy + (g.hy >= c.hy ? 84 : -60)], k = seg(t, h.at - 0.32, h.at - 0.02); if (k > 0) { p = arc(was, A, smooth(k), 60 + 40 * i); g.rot += -0.15 * dir * Math.sin(smooth(k) * Math.PI) * (k < 1 ? 1 : 0); } const q = t - h.at + 0.02; if (q > -0.12 && q < 0.36) g.rot += -dir * (0.24 * bump(q, -0.12, 0.02, 0.12) - 0.15 * bump(q, 0.06, 0.16, 0.36)); was = A; smash(s, c, h.at, [0.5 - 0.1 * dir, 0.74], [0.75 * dir, -0.75], 4 + i); quake(s, h.at, 9); });
    const back = seg(t, end + 0.34, end + 0.78); if (back > 0) p = arc(was, Z, smooth(back), 60); const out = span(t, 0.3, 0.5) * (1 - span(t, end + 0.45, end + 0.82));
    [g.x, g.y] = [p[0], p[1] + 18 * low]; g.sy *= 1 - 0.07 * low; g.scl *= 1 + 0.2 * out; if (t < end + 1.1) g.z = 40; g.lit = 0.2 * out; quake(s, end + 0.78, 6); dust(s, Z[0], Z[1] + CH * 0.46, 9, end + 0.78, { wide: 250, size: 130, much: 0.3 }); const q = t - end - 0.78; if (q > 0) g.sy *= 1 - 0.05 * Math.exp(-q * 8) * Math.cos(q * 28);
    for (const h of s.hits) if (h.kind === 'power' || h.e.t === 'cost') also(s, h);
  },
};

// ---- the ground spider ------------------------------------------------------------------------------
const web: Act = {
  main: 'steal move', also: 'buff cost resist',
  plan(s) { const go = of(s, 'go', 'come'), t = timed(go, 0.62, gap(go.length, 0.2, 0.6)), end = later(s, go, t + 0.9); s.free = Math.max(t + 0.85, end > t + 0.9 ? end + 0.4 : 0); s.end = Math.max(t + 1.5, end + 0.4); },
  run(s) {
    const g = s.me, { t } = s, go = of(s, 'go', 'come'); lift(s, g, 0, last(go) + 0.7); rest(s, go);
    go.forEach((h) => {
      const c = h.c, d = h.at - 0.62, tug = bump(t, d + 0.08, d + 0.2, d + 1), fall = seg(t, h.at, h.at + 0.56), pull = in2(fall), at: Pt = [c.was.x, c.was.y], dir = Math.sign(g.hx - c.was.x) || 1, [l, top, r, b] = s.bays.find(([x0, , x1]) => at[0] >= x0 - 20 && at[0] <= x1 + 20) ?? s.room, mid = (top + b) / 2, row = at[1] < mid ? [top, top + 300] : [b - 300, b];
      const net = (z: number, al: number) => s.over(z, () => s.bit(s.pic('web'), (l + r) / 2 + 2.5 * Math.sin(t * 41) * tug, (row[0] + row[1]) / 2 + 3 * Math.sin(t * 36) * tug, 1.15 * (row[1] - row[0]), 1.08 * (r - l), { rot: 1.5708, alpha: al * bump(t, d - 0.1, d + 0.2, d + 1.9) })); net(3, 0.7); net(12, 0.16);
      put(c, h.done ? pull : 0); c.y += 9 * bump(t, d + 0.24, d + 0.34, d + 0.44); if (fall > 0 && fall < 1) { c.rot += 0.07 * Math.sin(fall * 9) * (1 - fall) * dir; c.z = 24; } if (t > d + 0.14 && fall < 1) c.z = 24; if (fall >= 1) { jolt(s, c, h.at + 0.56, 6, 0.3); shine(c, bump(t, h.at + 0.56, h.at + 0.7, h.at + 1.3)); }
      const gone = 1 - span(t, h.at + 0.8, h.at + 1.2), slack = 1 - span(t, d + 0.2, d + 0.32), m = Math.max(0.5, c.w / CW), strand = (pts: Pt[], head: number, w = 1.9) => { s.band(pts.map(([x, y]): Pt => [x + 2, y + 4]), w + 0.8, { style: 1, tone: [0.02, 0.02, 0.03], head, alpha: 0.45 * gone }); s.band(pts, w, { style: 1, tone: SILK, head, alpha: gone }); s.band(pts, w * 1.7, { style: 3, tone: [0.62, 0.65, 0.7], head, alpha: gone }); };
      if (gone > 0) s.over(33, () => {
        for (let i = 0; i < 6; i++) { const head = out3(seg(t, d + i * 0.022, d + 0.16 + i * 0.022)); if (head <= 0) continue; const a = inside(g, i % 2 ? 0.73 : 0.2, i % 2 ? 0.25 : 0.36), z = inside(c, [0.06, 0.94, 0.3, 0.7, 0.05, 0.95][i], [0.2, 0.12, 0.03, 0.96, 0.75, 0.6][i]), pts = bow(a, z, [0.06, -0.05, 0.1, 0.02, -0.08, 0.04][i], 40).map(([x, y], j): Pt => [x, y + (22 + 9 * Math.sin(j * 0.4 + t * 10 + i)) * slack * Math.sin((j / 40) * Math.PI)]); strand(pts, head); }
        if (t > d + 0.14) for (let i = 0; i < 9; i++) { const head = out3(seg(t, d + 0.14 + i * 0.02, d + 0.3 + i * 0.02)), v = 0.1 + i * 0.1, w = 0.07 * Math.sin(i * 2.4); strand(line(inside(c, -0.03, v + w), inside(c, 1.03, v - w), 8), head, 1.5 * m); }
      });
    });
  },
};

// ---- Pandora ----------------------------------------------------------------------------------------
const box: Act = {
  main: 'safe', also: 'buff cost', near: true,
  plan(s) { const safe = s.hits.filter((h) => h.e.t === 'safe'); timed(safe, 1.5, 0); const end = later(s, safe, 2.2); s.free = Math.max(2.45, s.hits.length > safe.length ? end + 0.4 : 0); s.end = Math.max(3.05, end + 0.9); },
  run(s) {
    const g = s.me, { t } = s, on = span(t, 0, 0.4) * (1 - span(t, 2.5, 3)), open = smooth(seg(t, 0.42, 1)) + 0.1 * bump(t, 0.85, 1, 1.25), shut = in2(seg(t, 2.05, 2.31)), much = open * (1 - shut), low = g.hy < s.H / 2 ? 1 : -1, [l, , r] = s.room; lift(s, g, 0, 2.5); rest(s, s.hits.filter((h) => h.e.t === 'safe'));
    g.scl *= 1 + 0.34 * on; g.y += 30 * on * low; g.z = 30; g.rot += 0.013 * Math.sin(t * 64) * bump(t, 0.08, 0.3, 0.5); s.dim = 1 - 0.38 * on; for (const c of s.near) c.shade = 0.26 * on * (1 - span(t, 1.5, 1.9)); if (t > 2.31) jolt(s, g, 2.31, 5, 0.25);
    const R = [0, 0.2125, 0.5, 0.4125], hinge = [0.0173, 0.331], mouth = inside(g, 0.2, 0.325), still = t > 0.42 && t < 2.33 && !g.ghost, lit = inside(g, 0.2, 0.343);
    s.over(31, () => { if (still) { piece(s, g, s.pic('rocks'), R, { alpha: Math.min(1, open * 7) }); orb(s, lit[0], lit[1], 62 * g.scl, [1, 0.72, 0.3], 0.9 * much); orb(s, lit[0], lit[1], 30 * g.scl, [1, 0.92, 0.7], much); } });
    s.over(32, () => {
      for (let i = 0; i < 9; i++) { const p = (n: number) => dice(i, n, 71), head = out3(seg(t, 0.55 + i * 0.05, 1.35 + i * 0.05)), side = (i - 4) / 4, pts = wave(mouth, [mouth[0] + side * 520 + 70, mouth[1] - 330 - 130 * p(1) + 190 * Math.abs(side)], side * 0.22, 44, 26, t * 0.8, i); s.band(pts, (u) => 7 + 62 * u, { style: 5, tone: [0.05, 0.035, 0.08], head, alpha: 1.05 * bump(t, 0.55, 1.1, 2.4), seed: p(2) }); }
      for (let i = 0; i < 15; i++) { const p = (n: number) => dice(i, n, 72), a = -Math.PI / 2 + ((i - 7) / 7) * 1.15 + 0.12 + 0.05 * Math.sin(t * 2 + i), L = (300 + 260 * p(1)) * much; s.band(line(mouth, [mouth[0] + Math.cos(a) * L, mouth[1] + Math.sin(a) * L], 12), (u) => 5 + (16 + 30 * p(2)) * u, { style: 6, tone: [0.95, 0.6, 0.22], cut: [1, 1], alpha: much * (0.3 + 0.3 * p(3)), seed: p(4) }); }
    });
    s.over(33, () => { if (still) piece(s, g, s.pic('lid'), R, { pivot: hinge, rot: -1.02 * much, tint: [1 + 0.25 * much, 1 + 0.15 * much, 1] }); });
    // The Sketches fly out of it, and into the sign, where they're played one after the other.
    const cy = (s.room[1] + s.room[3]) / 2; s.loose.forEach((c, i) => { const n = s.loose.length, x = mix(l, r, (i + 1) / (n + 1)), y = mix(g.hy, cy, 0.95), t0 = 0.82 + i * 0.18, k = seg(t, t0, t0 + 0.62), e = smooth(k), away = in2(seg(t, 2.05 + i * 0.06, 2.45 + i * 0.06)); if (k <= 0 || away >= 1) return; s.extra.push({ ...c, face: c.now, gone: false, x: mix(mouth[0], x, e), y: mix(mouth[1], y, e) - 120 * Math.sin(e * Math.PI) - 60 * away, scl: mix(0.05, 0.62, out3(k)) * (1 - 0.6 * away), alpha: 1 - away, rot: (i - (n - 1) / 2) * 0.5 * (1 - e) + (1 - e) * 2.2 * (i % 2 ? 1 : -1), z: 38, glow: bump(t, t0, t0 + 0.65, t0 + 1.5), halo: WARM, lit: 0.5 * (1 - e) }); });
    if (t > 1.5) for (const c of [g, ...s.near.filter((x) => (x.hy < cy) === (g.hy < cy))]) shine(c, bump(t, 1.5, 1.75, 2.9));
  },
};

// ---- the three baskets --------------------------------------------------------------------------------
const heavy = (h: Hit) => h.c.id === 'basket-monsters';
const baskets: Act = {
  main: 'summon', also: 'buff cost',
  plan(s) { const come = of(s, 'come'); let t = 0.36; come.forEach((h) => { h.at = t; t += heavy(h) ? 0.44 : 0.15; }); const end = later(s, come, last(come) + 0.9); s.free = Math.max(last(come) + 0.85, s.hits.length > come.length ? end + 0.4 : 0); s.end = Math.max(last(come) + 1.9, end + 0.9); },
  run(s) {
    const g = s.me, { t } = s, come = of(s, 'come'); lift(s, g, 0, 0.8); g.rot += 0.012 * Math.sin(t * 40) * bump(t, 0.05, 0.2, 0.5); rest(s, come);
    come.forEach((h, i) => {
      const c = h.c, q0 = t - h.at; if (!h.done || q0 <= 0) { c.gone = true; return; } c.free = true; c.face = c.now; c.w = CW * c.to.b; c.h = CH * c.to.b; c.x = c.to.x; c.y = c.to.y; c.rot = c.to.r;
      if (heavy(h)) { const hitAt = h.at + 0.3, q = t - hitAt; c.y = mix(Math.min(-280, c.to.y - 900), c.to.y, seg(t, h.at, hitAt) ** 2.4); c.z = 34; if (q > 0) { c.rot += 0.075 * Math.exp(-q * 2.1) * Math.sin(q * 8.5); c.sy *= 1 - 0.07 * Math.exp(-q * 9) * Math.cos(q * 26); } quake(s, hitAt, 17); dust(s, c.to.x, c.to.y + c.h * 0.46, 15, hitAt, { wide: 320, size: 190, much: 0.4 }); return; }
      const k = seg(t, h.at, h.at + 0.62); c.x += 15 * Math.sin(q0 * 5) * Math.exp(-q0 * 1.7); c.y = mix(c.to.y - 420, c.to.y, smooth(k)); c.alpha *= seg(k, 0, 0.25); c.rot += 0.15 * Math.sin(q0 * 5.6 + i) * Math.exp(-q0 * 1.5); c.z = k < 1 ? 33 : 11;
    });
  },
};
/** The heavy one is chosen: its lid flies open, and the light ones go up like straw. */
const hatch: Act = {
  main: 'destroy promise buff', also: 'cost progress', near: true,
  plan(s) { if (s.hits.every((h) => h.kind === 'power' || h.kind === 'note')) { POWER.paint.plan(s); return; } const gone = of(s, 'gone'); timed(gone, 0.55, gap(gone.length, 0.12, 0.3)); const end = later(s, gone, 1.3); s.free = Math.max(1.35, end + 0.35); s.end = Math.max(2.05, end + 0.9); },
  run(s) {
    if (s.hits.every((h) => h.kind === 'power' || h.kind === 'note')) { POWER.paint.run(s); return; } const a = s.me, { t } = s, gone = of(s, 'gone'), swell = t < 0.4 ? smooth(seg(t, 0.05, 0.38)) : 1 - smooth(seg(t, 0.4, 0.65)), q = bump(t, 0.38, 0.52, 1.3); rest(s, gone);
    a.mode = 28; a.at = [0.2, 0.66]; a.p = swell; a.q = q; a.z = 30; a.scl *= 1 + 0.1 * swell; a.rot += 0.03 * Math.sin(t * 55) * bump(t, 0.05, 0.35, 0.5); if (a.p <= 0 && a.q <= 0) a.mode = 0;
    if (t > 0.38) { const src = inside(a, 0.2, 0.62); s.over(34, () => { s.fill([0.75, 1, 0.7], 0.08 * (1 - seg(t, 0.38, 0.5)), true); for (let i = 0; i < 10; i++) { const r = (n: number) => dice(i, n, 81), head = out3(seg(t, 0.38 + i * 0.02, 1.05 + i * 0.02)), an = -2.9 + i * 0.38, far = 300 + 130 * r(1), pts = wave(src, [src[0] + Math.cos(an) * far * 1.15, src[1] + Math.sin(an) * far * 0.7 + 40], (r(2) - 0.5) * 0.5, 40, 24, t, i); s.band(pts, (u) => 8 + 58 * u, { style: 5, tone: i % 3 ? [0.1, 0.24, 0.15] : [0.05, 0.07, 0.1], head, tail: in2(seg(t, 0.95, 1.6)) * 0.95, alpha: 0.95 * bump(t, 0.38, 0.6, 1.75), seed: r(3) }); } }); crumbs(s, { x: src[0], y: src[1], w: a.w, h: a.h }, 46, s.pic('basket-monsters'), 0.38, { from: [0, 0], spread: [0.2, 0.1], side: 230, fall: 330, up: 170, size: 20, cut: true, key: 9, long: 0.7 }); quake(s, 0.38, 10); }
    gone.forEach((h, i) => { const c = h.c, b = h.at - 0.05; c.face = c.old; if (t > b) { c.mode = 15; c.q = 1; c.at = [0.5, 1]; c.seed = 0.2 + 0.3 * i; c.p = seg(t, b, b + 0.9); if (c.p >= 1) c.gone = true; c.lit = 0.2; c.alpha = 1; } sparks(s, c.hx, c.hy, 26, b, 0.9, { w: c.w, h: c.h, rise: 110, key: 3 + i }); });
  },
};

// ---- Oniji ------------------------------------------------------------------------------------------
/** A mie: the clappers go faster and faster, he jerks into his pose, and on the call the whole stage trembles. */
const kabuki: Act = {
  main: 'return', also: 'cost buff progress', near: true,
  plan(s) { const go = of(s, 'go', 'come'); timed(go, 2, gap(go.length, 0.14, 0.5)); const end = later(s, go, last(go) + 0.75); s.free = Math.max(last(go) + 0.85, s.hits.length > go.length ? end + 0.4 : 0); s.end = Math.max(last(go) + 1.3, end + 0.8); },
  run(s) {
    const g = s.me, { t } = s, go = of(s, 'go', 'come'), B = [0.12, 0.38, 0.59, 0.75, 0.87, 0.96], i = B.filter((b) => t > b).length, kick = i ? Math.exp(-(t - B[i - 1]) * 15) : 0, pose = out3(seg(t, 1.02, 1.14)) * (1 - span(t, 2.15, 2.6)), pre = 1 - seg(t, 1.02, 1.14), dark = span(t, 0, 0.4) * (1 - span(t, 2.3, 2.9)); lift(s, g, 0, 2.3); s.dim = 1 - 0.45 * dark; rest(s, go); folded(s, go);
    for (const c of [...s.near, ...go.map((h) => h.c)]) c.shade = Math.max(c.shade, 0.24 * dark * (1 - span(t, 1.6, 2)));
    g.rot += pre * (i ? (i % 2 ? -0.045 : 0.045) * (1 - 0.6 * kick) : 0) - 0.105 * pose + 0.005 * Math.sin(t * 74) * pose; g.scl *= 1 + 0.035 * (i / 6) * pre + 0.05 * kick * pre + 0.4 * pose + 0.12 * bump(t, 1.02, 1.12, 1.35); g.y += (g.hy < s.H / 2 ? 52 : -52) * pose; g.z = 36; g.lit = 0.18 * pose;
    s.over(5, () => { for (let j = 0; j < 20; j++) { const a = (j / 20) * 6.283 + 0.08 * (t - 1), L = 1000; s.band(line([g.x, g.y], [g.x + Math.cos(a) * L, g.y + Math.sin(a) * L], 14), (u) => 8 + 120 * u, { style: 6, tone: j % 2 ? [0.62, 0.1, 0.07] : [0.55, 0.44, 0.28], cut: [0.35, 1], alpha: 0.72 * pose, seed: dice(j, 5) }); } });
    if (t > 1.08 && t < 3) { const R = [0, 1, 2, 3, 4].map((j) => Math.max(0, (t - 1.08 - j * 0.13) * 900)), src: Pt = [g.x, g.y], k = [1, 0.7, 0.5]; for (const c of s.near) { c.mode = 12; c.rings = R; c.src = src; c.tone = k; } for (const h of go) if (t < h.at - 0.58) { h.c.mode = 12; h.c.rings = R; h.c.src = src; h.c.tone = k; } s.over(29, () => s.rings(src, R, [1, 0.72, 0.5], 0.38)); quake(s, 1.08, 6); }
  },
};

export const UNIQUE: Record<string, Act> = { stampede, arrow, sunstop, leap, web, box, baskets, hatch, kabuki };

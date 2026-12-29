import { calm, h } from './dom';

// Borders that move and don't keep to the card's rectangle. Each is a strip cut from a painting (tools/looks.mjs) and laid along a line around the card.
// The graphics card bends all of them in one go on a hidden sheet, and every card gets its piece of that sheet, so a full table costs about as much as one card.
// The name plate of a unique painting is painted on the same sheet. Everything here is measured on a card of 360 by 480.

type P = [number, number];
const W = 360, H = 480;
export const LIVE = ['ripple', 'serpent', 'dragon', 'cosmos', 'fire'] as const;
export type Live = (typeof LIVE)[number];
export const isLive = (id?: string): id is Live => (LIVE as readonly string[]).includes(id!);

// ---- lines ----------------------------------------------------------------------------------------

/** Once round the edge of a card, clockwise from the top left, `out` beyond its rim and with round corners. */
function edge(out: number, r: number): P[] {
  const x0 = -out, y0 = -out, x1 = W + out, y1 = H + out, p: P[] = [];
  const side = (ax: number, ay: number, bx: number, by: number) => { const n = Math.round(Math.hypot(bx - ax, by - ay) / 2); for (let i = 0; i < n; i++) p.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]); };
  const bend = (cx: number, cy: number, from: number) => { const n = Math.round((r * Math.PI) / 4); for (let i = 0; i < n; i++) { const a = from + ((i / n) * Math.PI) / 2; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  side(x0 + r, y0, x1 - r, y0); bend(x1 - r, y0 + r, -Math.PI / 2); side(x1, y0 + r, x1, y1 - r); bend(x1 - r, y1 - r, 0);
  side(x1 - r, y1, x0 + r, y1); bend(x0 + r, y1 - r, Math.PI / 2); side(x0, y1 - r, x0, y0 + r); bend(x0 + r, y0 + r, Math.PI);
  return p;
}
/** A smooth line through a few points. */
function spline(pts: P[]): P[] {
  const out: P[] = [], at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)) as P); }
  }
  return [...out, pts[pts.length - 1]];
}
interface Line { length: number; at(s: number): { p: P; n: P } }
/** A line you can walk along: where you are after `s`, and which way is across. */
function walk(p: P[]): Line {
  const far = [0];
  for (let i = 1; i < p.length; i++) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const length = far[far.length - 1], spot = (s: number): P => {
    let lo = 0, hi = far.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (far[m] <= s) lo = m; else hi = m; }
    const t = Math.max(0, Math.min(1, (s - far[lo]) / (far[hi] - far[lo] || 1)));
    return [p[lo][0] + (p[hi][0] - p[lo][0]) * t, p[lo][1] + (p[hi][1] - p[lo][1]) * t];
  };
  return { length, at(s) { const [ax, ay] = spot(Math.max(0, s - 5)), [bx, by] = spot(Math.min(length, s + 5)), n = Math.hypot(bx - ax, by - ay) || 1; return { p: spot(s), n: [(ay - by) / n, (bx - ax) / n] }; } };
}

// ---- shapes ---------------------------------------------------------------------------------------

/** Sixteen numbers for every corner of a triangle: two places it sways between with their directions, then picture, half width and part, then distance, reach of the wave, and how it sways. */
class Shape {
  readonly dots: number[] = [];
  readonly order: number[] = [];
  private get n() { return this.dots.length / 16; }
  /** A body along a line that sways from `a` to `b`. `f` runs from 0 to 1 along the part that's drawn. */
  strip(a: Line, b: Line, o: { from?: number; to?: number; part: number; half(f: number): number; reach(s: number): number; u(f: number, s: number): number; sway?: number }): void {
    const { from = 0, to = 1 } = o, steps = Math.max(8, Math.ceil((a.length * Math.abs(to - from)) / 4)), first = this.n;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps, w = from + (to - from) * f, s = a.length * w, x = a.at(s), y = b.at(b.length * w), back = to < from ? -1 : 1;
      for (const v of [0, 1]) this.dots.push(...x.p, x.n[0], x.n[1], ...y.p, y.n[0], y.n[1], o.u(f, s), back > 0 ? v : 1 - v, o.half(f), o.part, s, o.reach(s / a.length), o.sway ?? 0.9, 0);
      if (i) { const k = first + i * 2; this.order.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    }
  }
  /** A flat sheet, for something that finds its own shape while it's painted. */
  sheet([x, y, w, h]: View): void {
    const first = this.n;
    for (const [u, v] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const at = [x + u * w, y + v * h, 0, 1]; this.dots.push(...at, ...at, u, v, 0, 0, 0, 0, 0, 0); }
    this.order.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  /** A whole picture fixed to a point on the line. `turn` is how it's turned at both ends of its sway, and `pin` the place in the picture that's fixed. */
  piece(a: Line, b: Line, at: number, o: { part: number; w: number; h: number; pin: P; turn: [number, number]; flip?: boolean; follow?: boolean; reach(s: number): number; sway: number; phase: number }): void {
    const first = this.n, s = a.length * at, ends = [a, b].map((l, i) => { const x = l.at(l.length * at), base = o.follow ? Math.atan2(-x.n[0], x.n[1]) : 0, t = base + o.turn[i]; return { ...x, c: Math.cos(t), s: Math.sin(t) }; });
    for (const [u, v] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const dx = (u - o.pin[0]) * o.w * (o.flip ? -1 : 1), dy = (v - o.pin[1]) * o.h;
      for (const e of ends) this.dots.push(e.p[0] + dx * e.c - dy * e.s, e.p[1] + dx * e.s + dy * e.c, e.n[0], e.n[1]);
      this.dots.push(u, v, 0, o.part, s, o.reach(at), o.sway, o.phase);
    }
    this.order.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
}
const ease = (x: number) => x * x * (3 - 2 * x), within = (x: number) => Math.max(0, Math.min(1, x));
/** Thin at the tail, full further on. */
const taper = (half: number, tail: number) => (f: number) => half * (f < tail ? 0.12 + 0.88 * ease(f / tail) : 1);
const from = (ring: P[], test: (p: P) => boolean) => ring.findIndex(test);

/** What part of the card's surroundings a picture shows: left, top, width and height. */
export type View = [number, number, number, number];
interface Model { shape: Shape; pics: string[]; wave: number; speed: number; kind: 0 | 1 | 2 | 3 | 4; view: View }

/** The snake: its tail comes off the right side, the body goes all the way round, and the head comes over the top right corner. Lying close, the head rests on the picture. */
function serpent(close: boolean): Model {
  const s = new Shape(), ring = close ? edge(-9, 44) : edge(0, 46), lead = close ? from(ring, ([x, y]) => x >= W - 9 && y > 300) : from(ring, ([x, y]) => x >= W && y > 190), half = close ? 14.5 : 17;
  const line = (nod: number) => {
    const body = [...ring.slice(lead), ...ring.slice(0, from(ring, ([x]) => x > (close ? 262 : 196)))];
    if (close) return walk([...body, ...spline([body[body.length - 1], [W - 60, 9], [W - 25, 24], [W - 10, 58], [W - 9, 104], [W - 15 + nod * 2, 148], [W - 32 + nod * 5, 190], [W - 50 + nod * 8, 226]])]);
    const tail = spline([[W + 40, 92], [W + 62, 112], [W + 56, 146], [W + 20, 166], [W + 2, 186], body[0]]).slice(0, -1);
    return walk([...tail, ...body, ...spline([body[body.length - 1], [W - 88, -6], [W - 48, -30 + nod * 2], [W - 6, -44 + nod * 4], [W + 32 + nod * 3, -30 + nod * 4], [W + 54 + nod * 5, 2 + nod * 4], [W + 60 + nod * 6, 38 + nod * 4], [W + 60 + nod * 7, 64 + nod * 4]])]);
  };
  const a = line(-1), b = line(1), head = 1 - 128 / a.length, reach = (f: number) => (close ? 3.5 : 5.5) * Math.min(1, f * 12, within((head - 0.02 - f) * 9));
  // The body gets a little thinner where the neck begins.
  const body = taper(half, 0.26), thick = (f: number) => body(f) * (1 - 0.2 * ease(within((f - 0.86) / 0.14)));
  s.strip(a, b, { to: head + 0.03, part: 0, half: thick, reach, u: (_, d) => d / 265 });
  s.strip(a, b, { from: 1, to: head, part: 1, half: () => (close ? 21 : 23.5), reach, u: (f) => f });
  return { shape: s, pics: ['serpent-body', 'serpent-head'], wave: (2 * Math.PI) / 150, speed: 1.5, kind: 0, view: close ? [-24, -28, W + 48, H + 60] : [-36, -84, W + 146, H + 124] };
}
/** The dragon: the tail curls out on the right, claws reach out at the sides, and the head rises over the top. Lying close, the claws hold on to the picture. */
function dragon(close: boolean): Model {
  const s = new Shape(), ring = close ? edge(-9, 44) : edge(1, 44), lead = close ? from(ring, ([x, y]) => x >= W - 9 && y > 118) : from(ring, ([x, y]) => x > W && y > 150), half = close ? 15.5 : 19;
  const line = (nod: number) => {
    const body = [...ring.slice(lead), ...ring.slice(0, close ? 20 : 13)], last = body[body.length - 1];
    if (close) return walk([...body, ...spline([last, [106, 12], [130, 23 + nod * 2]])]);
    const tail = spline([[W + 34, 40], [W + 60, 56], [W + 62, 92], [W + 34, 116], [W + 5, 134], body[0]]).slice(0, -1);
    return walk([...tail, ...body, ...spline([last, [98, -8], [128, -28 + nod * 2], [152, -46 + nod * 3.5]])]);
  };
  const a = line(-1), b = line(1), reach = (f: number) => (close ? 3.5 : 5) * Math.min(1, f * 12, within((0.93 - f) * 12)), z = close ? 0.19 : 0.24, claw = { part: 2, w: 378 * z, h: 414 * z, follow: true, reach, sway: 1.3 };
  for (const [at, flip, phase] of (close ? [[0.13, true, 0], [0.66, true, 2], [0.84, false, 4]] : [[0.27, false, 0], [0.62, true, 2], [0.8, false, 4]]) as [number, boolean, number][]) {
    s.piece(a, b, at, { ...claw, flip, phase, pin: [250 / 378, close ? 0 : -6 / 414], turn: close ? [-0.15, -0.05] : [Math.PI + 0.03, Math.PI + 0.17] });
  }
  s.strip(a, b, { part: 0, half: taper(half, 0.22), reach, u: (_, d) => (d * 4.6) / 523 });
  // It was painted looking left. Turned round, the back of the head goes over the end of the neck.
  const wide = close ? 215 : 250;
  s.piece(a, b, 1, { part: 1, w: wide, h: (wide * 486) / 888, pin: [560 / 888, (close ? 270 : 300) / 486], flip: true, turn: close ? [0.03, -0.07] : [0.26, 0.14], reach, sway: 0.9, phase: 0 });
  return { shape: s, pics: ['dragon-body', 'dragon-head', 'dragon-claw'], wave: (2 * Math.PI) / 190, speed: 1.3, kind: 0, view: close ? [-24, -62, W + 48, H + 94] : [-108, -146, W + 222, H + 186] };
}
/** Silk with waves running round it. A whole number of them, and of pictures, so its ends meet. */
function ripple(): Model {
  const s = new Shape(), p = edge(-3, 24), a = walk([...p, p[0]]);
  s.strip(a, a, { part: 0, half: () => 13.5, reach: () => 8, u: (f) => f * 4 });
  return { shape: s, pics: ['ripple'], wave: (12 * 2 * Math.PI) / a.length, speed: 1.7, kind: 1, view: [-28, -28, W + 56, H + 64] };
}
/** The wind and the stars, in every colour, with a light that goes round. */
function cosmos(): Model {
  const s = new Shape(), p = edge(-6, 46), a = walk([...p, p[0]]);
  s.strip(a, a, { part: 0, half: () => 44, reach: () => 0, u: (f) => f });
  return { shape: s, pics: ['cosmos', 'cosmos-stars'], wave: 0, speed: 0, kind: 2, view: [-40, -40, W + 80, H + 80] };
}
/** Flames all round the edge. They climb whichever side they're on, so they stand up from the top and lick over the bottom of the picture. Lying close, they're lower. */
function fire(close: boolean): Model {
  const s = new Shape(), view: View = close ? [-26, -58, W + 52, H + 80] : [-40, -112, W + 80, H + 146];
  s.sheet(view);
  return { shape: s, pics: ['fire', 'fire-sparks'], wave: close ? 46 : 84, speed: close ? 8 : 11, kind: 3, view };
}
/** The name plate of a unique painting, or the whole page of a Sketch: the wind of the cosmos in pale colours, on a flat sheet as large as that. */
function plate(): Model {
  const s = new Shape(), view: View = [0, 0, 1, 1];
  s.sheet(view);
  return { shape: s, pics: ['cosmos'], wave: 0, speed: 0, kind: 4, view };
}
const PLATE = plate();
const MODELS: Record<Live, (close: boolean) => Model> = { serpent, dragon, ripple, cosmos, fire };
const models = new Map<string, Model>();
const modelOf = (id: Live, close: boolean) => { const k = id + (close && (id === 'serpent' || id === 'dragon' || id === 'fire')); if (!models.has(k)) models.set(k, MODELS[id](close)); return models.get(k)!; };
/** The most telling bit of each, for the little pictures in the Studio. */
export const CLOSE_UP: Record<Live, View> = { serpent: [308, -58, 128, 128], dragon: [88, -138, 176, 176], ripple: [-20, -20, 84, 84], cosmos: [-34, -34, 104, 104], fire: [-34, -96, 132, 132] };

// ---- drawing --------------------------------------------------------------------------------------

const BEND = `#version 300 es
in vec4 a, b, c, d;
uniform vec4 view; uniform float t, wave, speed, shadow;
out vec2 uv; out vec2 card; out float part, side, far, neck; out vec2 across;
void main() {
  vec4 q = mix(a, b, .5 + .5 * sin(t * d.z + d.w));
  vec2 n = normalize(q.zw);
  float f = d.x * wave - t * speed, slope = d.y * cos(f) * wave;
  vec2 m = normalize(n - vec2(n.y, -n.x) * slope), p = q.xy + n * d.y * sin(f) + m * (c.y * 2. - 1.) * c.z * (1. + .16 * shadow) + vec2(1., 7.) * shadow;
  uv = c.xy; part = c.w; side = c.y * 2. - 1.; across = m; far = d.x; card = p; neck = part > .5 && c.z > 0. ? c.x : 0.;
  gl_Position = vec4((p - view.xy) / view.zw * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const PAINT = `#version 300 es
precision highp float;
in vec2 uv; in vec2 card; in float part, side, far, neck; in vec2 across;
uniform sampler2D one, two, three; uniform float t, wave, speed, shadow; uniform int kind; uniform vec2 size;
out vec4 ink;
/** How far a point is from the edge of the card. Inside is below zero. */
float rim(vec2 p) { vec2 q = abs(p - vec2(180., 240.)) - vec2(140., 200.); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 40.; }
/** Every colour of the rainbow, this strong and all of them equally light to the eye (OKLCH), so dark letters stand out the same on each. */
vec3 pale(float at, float strong, float light) {
  float a = strong * cos(6.2831853 * at), b = strong * sin(6.2831853 * at);
  vec3 q = vec3(light + .3963377774 * a + .2158037573 * b, light - .1055613458 * a - .0638541728 * b, light - .0894841775 * a - 1.2914855480 * b); q = q * q * q;
  vec3 c = vec3(4.0767416621 * q.x - 3.3077115913 * q.y + .2309699292 * q.z, -1.2684380046 * q.x + 2.6097574011 * q.y - .3413193965 * q.z, -.0041960863 * q.x - .7034186147 * q.y + 1.7076147010 * q.z);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
vec4 pic(float bias) { return part < .5 ? texture(one, uv, bias) : part < 1.5 ? texture(two, uv, bias) : texture(three, uv, bias); }
void main() {
  if (kind == 2) {
    // Two layers of painted wind blow round at different speeds and push the light about.
    float turn = 6.2831853, u = uv.x;
    float wind = texture(one, vec2(u * 4. - t * .035, .5 + side * .3 + .05 * sin(u * turn * 3. + t * .6))).r, gust = texture(one, vec2(u * 2. + t * .022 + .37, .5 - side * .4)).r;
    float mid = side + .09 * sin(u * turn * 5. - t * .9) + .06 * sin(u * turn * 8. + t * .7) + (gust - .5) * .2, off = abs(mid);
    // The rainbow goes round once every twenty seconds, and each brushstroke is a shade of its own.
    vec3 hue = .5 + .5 * cos(turn * (u * 2. - t * .05 + (wind - .5) * .3 + vec3(0., .37, .67)));
    hue = mix(vec3(dot(hue, vec3(.3, .55, .15))), hue, .78) * vec3(1., .86, 1.08);
    float beat = .5 + .5 * sin(t * 1.4), run = pow(.5 + .5 * cos(turn * (u - t * .09)), 12.) + pow(.5 + .5 * cos(turn * (u - t * .09 + .5)), 12.);
    float core = smoothstep(.4, .16, off), halo = pow(max(0., 1. - off), 3.) * (1. - smoothstep(.75, 1., abs(side))), paint = smoothstep(.16, .82, wind * .72 + gust * .4);
    vec4 star = texture(two, card / vec2(130., 173.) + vec2(t * .01, -t * .007));
    float glint = star.a * smoothstep(.8, .2, off) * (.5 + .5 * sin(t * 2.1 + card.x * .11 + card.y * .07));
    vec3 col = mix(vec3(.05, .035, .15), hue * (.95 + .5 * run + .2 * beat), paint) + vec3(.9, .92, 1.) * pow(paint, 6.) * (.16 + .5 * run);
    col = col * core + hue * halo * (.34 + .34 * beat + .6 * run) * (1. - core * .6) + star.rgb * glint * 1.5;
    ink = vec4(col, clamp(max(core * .97, halo * (.32 + .22 * beat)) + glint * .6, 0., 1.));
    return;
  }
  if (kind == 3) {
    // Arcimboldo's brushstrokes climb past in three sizes, and pull the flames apart into tongues.
    vec2 p = card;
    float slow = texture(one, vec2(p.x / 250. + .03 * sin(t * .5), p.y / 420. + t * .23)).r, mid = texture(one, vec2(p.x / 128. + .4, p.y / 230. + t * .47)).r, quick = texture(one, vec2(p.x / 62. + .7, p.y / 120. + t * .83)).r;
    float eat = slow * .42 + mid * .42 + quick * .16, sway = (slow - .5) * 30. + sin(t * 1.9 + p.y * .035 + p.x * .02) * 4.;
    // Whatever burns lies on the edge, below this point. The higher above it, the less is left.
    float was = rim(p) / speed, heat = exp(-was * was);
    for (int i = 1; i < 9; i++) {
      // Between two looks, it's worked out where the edge was, so the flames have no steps in them.
      float d = rim(p + vec2(sway, wave) * float(i) / 8.) / speed; bool across = was * d < 0.;
      float near = across ? 0. : min(abs(was), abs(d)), up = (float(i) - 1. + (across ? was / (was - d) : step(abs(d), abs(was)))) / 8.;
      heat = max(heat, exp(-near * near) * (1. - up * .84)); was = d;
    }
    float glow = heat - eat * 1.02 + .31, body = smoothstep(.1, .34, glow), hot = clamp(glow * 1.08 + (mid - .5) * .34, 0., 1.);
    vec3 col = mix(vec3(.34, .035, .012), vec3(.86, .2, .03), smoothstep(.08, .32, hot));
    col = mix(col, vec3(1., .56, .12), smoothstep(.28, .58, hot)); col = mix(col, vec3(1., .9, .58), smoothstep(.56, .95, hot));
    col *= .82 + .36 * quick;
    // The painted sparks fly up out of it and go out.
    float off = rim(p), above = clamp(1. - max(off, 0.) / (wave * 1.25), 0., 1.) * smoothstep(-14., 6., off);
    vec4 spark = texture(two, vec2(p.x / 300. + .012 * sin(t * 1.3 + p.y * .03), p.y / 400. + t * .2));
    float lit = spark.a * above * (.55 + .45 * sin(t * 5. + p.x * .3 + p.y * .11));
    float away = max(off, 0.) / (wave * .2), haze = exp(-away * away) * smoothstep(-26., 0., off) * .22;
    ink = vec4(col * body + (vec3(1., .3, .06) * haze + spark.rgb * lit) * (1. - body * .7), clamp(body * .96 + haze * .5 + lit * .8, 0., 1.));
    return;
  }
  if (kind == 4) {
    // The same two layers of wind as the cosmos, larger on a whole page. Every brushstroke is a shade of its own, and a light runs along them.
    vec2 p = uv * size; float grow = size.y > 200. ? .48 : 1., x = p.x * grow, mid = (p.y - size.y * .5) * grow;
    float wind = texture(one, vec2(x / 430. - t * .035 * grow, .5 + mid / 210. + .05 * sin(x / 57. + t * .6))).r, gust = texture(one, vec2(x / 760. + t * .022 * grow + .37, .5 - mid / 150.)).r;
    float run = pow(.5 + .5 * cos(6.2831853 * (p.x / 620. - t * .11 + (wind - .5) * .12)), 10.), paint = smoothstep(.12, .85, wind * .72 + gust * .4);
    vec3 col = pale(p.x / 520. + p.y / 900. - t * .055 + (wind - .5) * .2 + (gust - .5) * .08, .104, .85);
    ink = vec4(min(col * (.88 + .19 * paint) + vec3(.13, .125, .12) * run * (.4 + .6 * paint), 1.), 1.);
    return;
  }
  vec4 p = pic(0.);
  float body = 1. - smoothstep(1. - 1.6 * fwidth(side), 1., abs(side));
  bool cloth = part < .5;
  if (shadow > .5) { float a = cloth ? smoothstep(1., .3, abs(side)) : pic(4.).a; ink = vec4(0., 0., 0., a * .5); return; }
  // The end of the neck fades into the body.
  float a = (cloth ? body : p.a) * (1. - smoothstep(.84, 1., neck));
  vec3 col = cloth ? p.rgb : p.rgb / max(p.a, .004);
  if (kind == 1) { float f = sin(far * wave - t * speed + 1.2); col = col * (1. - .5 * max(f, 0.)) + vec3(1., .92, .78) * .17 * pow(max(-f, 0.), 2.); }
  else if (cloth) {
    // A round body with the light above it.
    vec3 n = vec3(across * side, sqrt(max(0., 1. - side * side)));
    float l = dot(n, vec3(-.33, -.7, .633));
    col = col * (.4 + .8 * max(l, 0.)) + .13 * pow(max(l, 0.), 9.);
  }
  ink = vec4(col * a, a);
}`;

interface Drawn { vao: WebGLVertexArrayObject; count: number }
interface Studio { sheet: HTMLCanvasElement; gl: WebGL2RenderingContext; at: Record<string, WebGLUniformLocation | null>; meshes: Map<Model, Drawn>; prints: Map<string, WebGLTexture | null> }
let studio: Studio | null | undefined;

/** The hidden sheet everything is drawn on. Null if this computer can't. */
function open(): Studio | null {
  if (studio !== undefined) return studio;
  const sheet = h('canvas'), gl = sheet.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return (studio = null);
  const prog = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, BEND], [gl.FRAGMENT_SHADER, PAINT]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
  ['a', 'b', 'c', 'd'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error('Moving borders can’t be drawn:', gl.getProgramInfoLog(prog), ...gl.getAttachedShaders(prog)!.map((s) => gl.getShaderInfoLog(s))); return (studio = null); }
  gl.useProgram(prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
  const at = Object.fromEntries(['view', 't', 'wave', 'speed', 'shadow', 'kind', 'size', 'one', 'two', 'three'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(at.one, 0); gl.uniform1i(at.two, 1); gl.uniform1i(at.three, 2);
  // The graphics card can be taken away, for instance when the computer wakes up. Then everything starts again on a new sheet.
  sheet.addEventListener('webglcontextlost', () => { if (studio?.sheet !== sheet) return; studio = undefined; for (const i of shown) i.stale = true; });
  return (studio = { sheet, gl, at, meshes: new Map(), prints: new Map() });
}
/** A picture on the graphics card, or null while it's still on its way. */
function print(s: Studio, name: string): WebGLTexture | null {
  if (s.prints.has(name)) return s.prints.get(name)!;
  s.prints.set(name, null);
  const img = new Image();
  img.src = `./ui/live/${name}.webp`;
  void img.decode().then(() => {
    if (studio !== s) return;
    const { gl } = s, x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const over = /head|claw/.test(name) ? gl.CLAMP_TO_EDGE : /stars|fire/.test(name) ? gl.REPEAT : gl.MIRRORED_REPEAT;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, over); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, over === gl.REPEAT || /^cosmos$/.test(name) ? over : gl.CLAMP_TO_EDGE);
    s.prints.set(name, x);
    for (const i of shown) i.stale = true;
    stir();
  }, () => {});
  return null;
}
function mesh({ gl, meshes }: Studio, m: Model): Drawn {
  const have = meshes.get(m);
  if (have) return have;
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.shape.dots), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.shape.order), gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); }
  const d = { vao, count: m.shape.order.length };
  meshes.set(m, d);
  return d;
}

interface Item { cv: HTMLCanvasElement; c: CanvasRenderingContext2D; id: Live | 'plate'; zoom: boolean; model: Model; view: View; /** How large a name plate is. */ size: P; w: number; h: number; lag: number; stale: boolean; card: HTMLElement | null; listed: boolean; seen: boolean }
const items = new WeakMap<Element, Item>(), shown = new Set<Item>();
/** The most pixels the sheet may have. A wall full of dragons is drawn a little coarser instead of slowing down. */
const MOST = 9e6, WIDE = 4096;

/** Draw these cards' borders as they are at this moment. */
function paint(list: Item[], now: number): void {
  const s = open();
  if (!s) return;
  const { gl, at, sheet } = s, area = list.reduce((n, i) => n + i.w * i.h, 0), k = Math.min(1, Math.sqrt(MOST / Math.max(1, area)));
  // Tall ones first, in rows.
  const cells = list.map((i) => ({ i, w: Math.ceil(i.w * k), h: Math.ceil(i.h * k), x: 0, y: 0 })).sort((a, b) => b.h - a.h), row = Math.min(WIDE, Math.max(cells[0].w, Math.ceil(Math.sqrt(area) * k * 1.3)));
  let x = 0, y = 0, tall = cells[0].h, wide = 0;
  for (const c of cells) { if (x + c.w > row) { x = 0; y += tall; tall = c.h; } c.x = x; c.y = y; x += c.w; wide = Math.max(wide, x); }
  tall += y;
  // Growing the sheet is slow, so it only shrinks when it's far too large.
  if (sheet.width < wide || sheet.height < tall || sheet.width * sheet.height > 3 * wide * tall) { sheet.width = wide; sheet.height = tall; }
  gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
  let last: Model | null = null, count = 0;
  for (const c of cells.slice().sort((a, b) => a.i.id.localeCompare(b.i.id))) {
    const m = c.i.model, pics = m.pics.map((n) => print(s, n));
    if (pics.some((p) => !p)) continue;
    if (m !== last) {
      const d = mesh(s, m);
      gl.bindVertexArray(d.vao); count = d.count; last = m;
      pics.forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, p); });
      gl.uniform1f(at.wave, m.wave); gl.uniform1f(at.speed, m.speed); gl.uniform1i(at.kind, m.kind);
    }
    gl.viewport(c.x, sheet.height - c.y - c.h, c.w, c.h); gl.scissor(c.x, sheet.height - c.y - c.h, c.w, c.h);
    gl.uniform4fv(at.view, c.i.view); gl.uniform2fv(at.size, c.i.size); gl.uniform1f(at.t, calm.matches ? 0 : now / 1000 - c.i.lag);
    for (const shadow of m.kind >= 2 ? [0] : [1, 0]) { gl.uniform1f(at.shadow, shadow); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); }
    c.i.stale = false;
  }
  for (const { i, x, y, w, h: tall } of cells) {
    if (i.cv.width !== i.w || i.cv.height !== i.h) { i.cv.width = i.w; i.cv.height = i.h; i.c.globalCompositeOperation = 'copy'; }
    i.c.drawImage(sheet, x, y, w, tall, 0, 0, i.w, i.h);
  }
}

let frame = 0, before = 0;
/** Cards in a long list keep still until you point at them. */
const resting = (i: Item) => calm.matches || (i.listed && !i.card!.matches(':hover, :focus-visible'));
function tick(now: number): void {
  frame = 0;
  if (!shown.size) return;
  // Fast screens don't need every frame.
  if (now - before < 1000 / 125) { frame = requestAnimationFrame(tick); return; }
  const dt = (now - before) / 1000, go: Item[] = [];
  before = now;
  for (const i of shown) {
    if (!i.cv.isConnected) { shown.delete(i); continue; }
    if (!i.seen) continue;
    // Something that was still picks up where it stopped.
    if (resting(i)) { i.lag += dt; if (!i.stale) continue; }
    go.push(i);
  }
  if (go.length) paint(go, now);
  frame = requestAnimationFrame(tick);
}
function stir(): void { if (!frame && shown.size) { before = performance.now(); frame = requestAnimationFrame(tick); } }

/** Finds out how large a border is, which way it should lie, and when its card comes and goes. It runs before the screen is drawn, so a card never appears without its border. */
const sizes = new ResizeObserver((list) => {
  const fresh: Item[] = [];
  for (const { target, contentRect: r } of list) {
    const i = items.get(target)!, cv = i.cv;
    if (!r.width || !cv.isConnected) { shown.delete(i); continue; }
    i.card = cv.closest<HTMLElement>('.card, .look'); i.listed = !!i.card?.closest('.grid');
    if (i.id !== 'plate') { i.model = modelOf(i.id, !i.zoom && !i.card?.classList.contains('big')); i.view = i.zoom ? CLOSE_UP[i.id] : i.model.view; }
    const flat = i.id === 'plate', [x, y, w, tall] = flat ? [0, 0, r.width, r.height] as View : i.view, k = (flat ? 1 : i.zoom ? r.width / w : r.width / W) * Math.min(2, devicePixelRatio);
    if (flat) { const u = W / (cv.closest<HTMLElement>('.face')?.offsetWidth || r.width); i.size = [r.width * u, r.height * u]; }
    i.w = Math.max(1, Math.round(w * k)); i.h = Math.max(1, Math.round(tall * k)); i.stale = true;
    cv.style.cssText = flat ? 'width:100%;height:100%' : i.zoom ? 'inset:0;width:100%;height:100%' : `left:${(x / W) * 100}%;top:${(y / H) * 100}%;width:${(w / W) * 100}%;height:${(tall / H) * 100}%`;
    if (!shown.has(i)) { shown.add(i); eyes.observe(target); }
    fresh.push(i);
  }
  if (fresh.length) paint(fresh, performance.now());
  stir();
});
const eyes = new IntersectionObserver((list) => { for (const { target, isIntersecting } of list) items.get(target)!.seen = isIntersecting; }, { rootMargin: '80px' });

/** Paint something that moves on a canvas in this element from now on. */
function keep(el: HTMLElement, id: Live | 'plate', model: Model, whose: string, zoom = false): HTMLElement {
  const cv = h('canvas');
  el.append(cv);
  items.set(el, { cv, c: cv.getContext('2d')!, id, zoom, model, view: model.view, size: [W, H], w: 1, h: 1, lag: -([...whose].reduce((n, x) => (n * 31 + x.charCodeAt(0)) % 977, 7) / 9), stale: true, card: null, listed: false, seen: true });
  sizes.observe(el);
  return el;
}
/** The colours that move behind the name of a unique painting. Without a graphics card, the plate keeps the still ones it has from the stylesheet. */
export const sheen = (whose = ''): HTMLElement | null => (open() ? keep(h('span.sheen', { 'aria-hidden': 'true' }), 'plate', PLATE, whose) : null);
/** A moving border for a card, or with `zoom` a close look at its best bit. It goes where the card's rim goes. `whose` keeps two cards with the same border from moving as one. */
export function creature(id: Live, whose = '', zoom = false): HTMLElement {
  // Without a graphics card there's still a golden frame.
  if (!open()) return h('span.rim', { style: 'background-image:url(./ui/rim/shining.webp)', 'aria-hidden': 'true' });
  return keep(h(`span.rim.live.l-${id}` as 'span', { 'aria-hidden': 'true' }), id, modelOf(id, true), whose, zoom);
}
/** A copy of a card as it looks now, with its moving parts standing still. */
export function still(el: Element): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement, from = el.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((cv, i) => { if (from[i].width && from[i].height) cv.getContext('2d')!.drawImage(from[i], 0, 0); });
  return copy;
}
/** Get the pictures and the graphics card ready before the first card that needs them is on screen: the names of borders, and `plate` for a unique painting. */
export function warm(ids: Iterable<string | undefined>): void {
  const all = [...new Set(ids)], need = [...all.filter(isLive).map((id) => modelOf(id, true)), ...(all.includes('plate') ? [PLATE] : [])], s = need.length ? open() : null;
  if (s) for (const m of need) for (const n of m.pics) print(s, n);
}

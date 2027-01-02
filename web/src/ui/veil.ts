import { calm, h } from './dom';
import { able, type Actor, built, Easel, enter, headStart, layer, place, program, type Studio } from './stage';

// The thin cloth over whatever keeps cards face down: a light one over The Veiled Lady for as long as she does it, and a dark one over the whole board in the hour of the Conspirators.
// The cards that stay face down show nothing at all, so nobody can tell a Trap from any other card.

const HANG = `#version 300 es
out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const PAINT = `#version 300 es
precision highp float;
in vec2 uv; uniform vec2 size; uniform float t, gust, drop, dark; out vec4 ink;
/** How far the cloth stands out here. The folds run down from where it hangs, wander a little, and split further down. */
float cloth(vec2 p) {
  float w = p.x * 2.6 + .16 * sin(p.y * 2.3 + t * .5) + .1 * sin(p.y * 4.7 - t * .8 + p.x * 3.) + .3 * sin(p.x * 1.9 + .7);
  return .52 * sin(w * 6.2831853) + .3 * sin(w * 11.3 + 1.7 + .7 * sin(p.y * 1.7 + t * .37)) + .18 * sin(w * 21.1 + .4 + p.y * 1.1);
}
void main() {
  vec2 p = uv * size; float y = uv.y, swing = (.012 + .05 * y * y) * (1. + 2.6 * gust);
  p.x += swing * sin(t * 1.1 + p.x * 1.7 + y * 1.4) + swing * .5 * sin(t * 2.3 - p.x * 3.1 + y * 3.);
  float e = .006, c = cloth(p), dx = (cloth(p + vec2(e, 0.)) - c) / e, dy = (cloth(p + vec2(0., e)) - c) / e;
  vec3 n = normalize(vec3(-dx * .055, -dy * .055, 1.));
  float lit = max(dot(n, normalize(vec3(-.5, -.35, .8))), 0.), steep = 1. - n.z;
  // Where a fold turns away from you, you look through more of it.
  float much = mix(.27, .25, dark) + .66 * steep + .08 * c, low = drop * 1.06 - mix(.12, .095, dark) + .012 * c + .01 * sin(p.x * 5. + t * .9);
  // Her face and the rules of the rooms stay easy to see.
  much *= mix(mix(.7, 1., smoothstep(.34, .0, y) + smoothstep(.5, .8, y)), .62 + .5 * smoothstep(.42, .0, y) + .35 * smoothstep(.3, .5, abs(uv.x - .5)), dark);
  float inside = smoothstep(low + .004, low - .004, y);
  vec3 col = mix(mix(vec3(.5, .47, .6), vec3(1., .97, .9), pow(lit, 1.6)), mix(vec3(.012, .008, .035), vec3(.2, .16, .36), pow(lit, 3.)), dark);
  // A gold thread runs along the hem, with a row of knots above it.
  float up = (low - y) * size.y, scale = mix(1., 1.5, dark), line = smoothstep(.012, .004, abs(up / scale - .022)), knots = smoothstep(.5, .9, sin(p.x * 62. / scale) ) * smoothstep(.014, .005, abs(up / scale - .052)), gold = clamp(line + knots, 0., 1.) * inside;
  float a = clamp(much, 0., .86) * inside;
  col = mix(col, vec3(.98, .78, .4) * (.45 + .75 * lit), gold); a = mix(a, .9, gold * mix(.95, .6, dark));
  ink = vec4(col * a, a);
}`;
interface Kit { prog: WebGLProgram; vao: WebGLVertexArrayObject; at: Record<string, WebGLUniformLocation | null> }
/** Undefined as long as it isn't ready. */
function kit({ gl, extras }: Studio): Kit | null | undefined {
  let k = extras.get('veil') as Kit | WebGLProgram | null | undefined;
  if (k === undefined) extras.set('veil', k = program(gl, HANG, PAINT));
  if (k instanceof WebGLProgram) {
    const prog = k, works = built(gl, prog, 'Veils'); if (works === undefined) return undefined;
    extras.set('veil', k = works ? { prog, vao: gl.createVertexArray()!, at: Object.fromEntries(['size', 't', 'gust', 'drop', 'dark'].map((n) => [n, gl.getUniformLocation(prog, n)])) } : null);
  }
  return k as Kit | null;
}

/** When something last stirred each veil. */
const stirred = new Map<string, number>();
/** It has just kept another card face down, so it moves. */
export const stirVeil = (whose: string): void => { stirred.set(whose, performance.now()); };
const gustOf = (whose: string) => { const s = (performance.now() - (stirred.get(whose) ?? -1e9)) / 1000; return s > 2 ? 0 : Math.min(1, s / 0.18) * (1 - s / 2) ** 2; };

/** Hang a veil in this element. `fallen` says how much of it is down. */
function hang(el: HTMLElement, whose: string, dark: boolean, fallen: () => number): HTMLElement {
  // Without a graphics card there's a plain shade instead.
  if (!able()) { el.classList.add('plain'); return el; }
  let size: [number, number] = [1, 4 / 3];
  const l = layer((c, t) => {
    if (!(c instanceof Easel) || !c.studio) return true;
    if (kit(c.studio) === undefined) return false;
    c.own((s) => {
      const k = kit(s); if (!k) return; const { gl } = s;
      gl.useProgram(k.prog); gl.bindVertexArray(k.vao);
      gl.uniform2fv(k.at.size, size); gl.uniform1f(k.at.t, t % 3600); gl.uniform1f(k.at.gust, gustOf(whose)); gl.uniform1f(k.at.drop, fallen()); gl.uniform1f(k.at.dark, dark ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    return true;
  }), a: Actor = { layers: [l], moves: true, lag: headStart(whose), stale: true, card: null, listed: false, seen: true };
  el.append(l.cv);
  enter(el, a, (r) => {
    // A cloth this thin has no hard edges, so the big one is painted smaller than it's shown.
    const k = dark ? Math.min(1, 760 / Math.max(r.width, r.height)) : Math.min(2, devicePixelRatio);
    size = dark ? [(r.width / r.height) * 1.5, 1.5] : [1, r.height / r.width];
    place(l, r.width * k, r.height * k, [0, 0, 1, 1]);
  });
  return el;
}
/** The veil over a card that keeps others face down. */
export const gauze = (whose: string): HTMLElement => hang(h('span.gauze', { 'aria-hidden': 'true' }), whose, false, () => 1);

/** How long the dark cloth takes to come down over the board. */
const FALL = 1500;
/** The dark one over the board. It comes down when it's made, and `lift` takes it away. */
export function shroud(): { el: HTMLElement; lift(): void } {
  const t0 = performance.now(), ease = (x: number) => 1 - (1 - Math.min(1, x)) ** 3;
  // With less motion it's simply there.
  const el = hang(h('div.shroud', { 'aria-hidden': 'true' }), 'shroud', true, () => (calm.matches ? 1 : ease((performance.now() - t0) / FALL)));
  return { el, lift() { el.classList.add('lifting'); setTimeout(() => el.remove(), 900); } };
}

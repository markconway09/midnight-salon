import { calm, h, sleep } from './dom';
import { sound } from './sound';

/** Where the last link was, so the next screen is reached through it: into a picture, or a step back from the whole room. */
let step: { x: number; y: number; out: boolean; at: number } | null = null;
/** Goes up with every change of screen, so one that has been overtaken knows to stop. */
let visit = 0;

export function watchSteps(): void {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a[href^="#"]');
    if (!a) return;
    const r = (a.querySelector('.frame') ?? a).getBoundingClientRect();
    step = { x: r.left + r.width / 2, y: r.top + r.height / 2, out: a.matches('.way-out'), at: performance.now() };
  }, true);
}

function clear(): void { document.querySelectorAll('.curtain, .leaving').forEach((x) => x.remove()); }

/**
 * Go to another screen. The old one stays for a moment while you walk up to what you chose, or step back from it.
 * It's already moving by the time `build` makes the next one, so a big screen never holds up the first step.
 */
export function walkTo(app: HTMLElement, build: () => HTMLElement): void {
  const me = ++visit;
  clear();
  const old = app.firstElementChild as HTMLElement | null, way = step && performance.now() - step.at < 1500 ? step : null, y = scrollY;
  step = null;
  if (!old || calm.matches || document.hidden) { app.replaceChildren(build()); scrollTo(0, 0); return; }
  old.classList.add('leaving'); old.inert = true;
  old.scrollTop = y; old.style.setProperty('--y', `${y}px`);
  if (way && !way.out) old.style.transformOrigin = `${way.x}px ${way.y}px`;
  const near = way?.out ? 0.93 : way ? 1.7 : 1.03;
  old.animate([{ transform: 'none', opacity: 1 }, { opacity: 0.9, offset: 0.35 }, { transform: `scale(${near})`, opacity: 0 }], { duration: way && !way.out ? 400 : 300, easing: 'cubic-bezier(.25,.3,.6,1)', fill: 'forwards' }).finished
    .then(() => old.remove(), () => old.remove());
  requestAnimationFrame(() => setTimeout(() => {
    if (me !== visit) return;
    const screen = build();
    app.append(screen);
    scrollTo(0, 0);
    // Only faded in: moving it would drag along whatever is fixed to the window.
    screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: way && !way.out ? 60 : 0, easing: 'ease-out', fill: 'backwards' });
  }));
}

const DRAWN = 'translateX(0%) scaleX(1) skewX(0deg)', HALFWAY = (i: number, n: number) => `translateX(0%) scaleX(${n}) skewX(${i ? -3 : 3}deg)`, ASIDE = (i: number) => `translateX(${i ? 103 : -103}%) scaleX(.3) skewX(0deg)`;
/** A curtain closes, the match is set up behind it, and it opens again. `build` gets a promise for that last moment. */
export async function curtainTo(app: HTMLElement, build: (opened: Promise<void>) => HTMLElement): Promise<void> {
  const me = ++visit;
  step = null;
  clear();
  if (calm.matches || document.hidden) { app.replaceChildren(build(Promise.resolve())); scrollTo(0, 0); return; }
  const halves = [h('i'), h('i')], cloth = h('div.curtain', { 'aria-hidden': 'true' }, ...halves);
  document.body.append(cloth);
  sound.curtain();
  halves.forEach((x, i) => x.animate([{ transform: ASIDE(i) }, { transform: HALFWAY(i, 0.7), offset: 0.6 }, { transform: DRAWN }], { duration: 760, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' }));
  await sleep(800);
  if (me !== visit) return;
  let open = () => {};
  app.replaceChildren(build(new Promise((r) => { open = r; })));
  scrollTo(0, 0);
  await sleep(260);
  if (me === visit) {
    sound.curtain();
    halves.forEach((x, i) => x.animate([{ transform: DRAWN }, { transform: HALFWAY(i, 0.6), offset: 0.45 }, { transform: ASIDE(i) }], { duration: 900, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' }));
    await sleep(700);
  }
  open();
  await sleep(240);
  cloth.remove();
}

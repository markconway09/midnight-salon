/**
 * Text that shrinks until it fits. Spanish runs longer than English, and a card or deck may be given a longer name than its place was made for.
 * Names are measured once each with a pen, without touching the page. Longer texts are put on the page first and then made smaller if they don't fit.
 */
const FONT = '400 100px Federo, "Trebuchet MS", sans-serif';
/** The font has to be there before anything is measured with it. */
export const fontReady = (): Promise<unknown> => document.fonts.load(FONT).catch(() => {});

let pen: CanvasRenderingContext2D | null = null;
const measured = new Map<string, number[]>();
/** How wide a name is on one, two and three lines, broken where that makes it narrowest. In ems. */
function widths(text: string): number[] {
  const had = measured.get(text);
  if (had) return had;
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = FONT;
  const words = text.split(' '), wide = (a: number, b: number) => pen!.measureText(words.slice(a, b).join(' ')).width / 100;
  let row = words.map((_, i) => wide(i, words.length));
  const out = [row[0]];
  for (let lines = 2; lines <= 3; lines++) {
    row = row.map((all, i) => { let best = all; for (let j = i + 1; j < words.length; j++) best = Math.min(best, Math.max(wide(i, j), row[j])); return best; });
    out.push(row[0]);
  }
  measured.set(text, out);
  return out;
}

/** Room for a name on the brass at the foot of a card, in ems. Everything on a card grows with it, so this is the same for a big one and a small one. */
const BRASS = 7.1;
/** How much smaller a card's name has to be written: on two lines if that works, or on three small ones. */
export function nameFit(name: string): number {
  const [, two, three] = widths(name);
  return Math.min(1, Math.max(BRASS / two, Math.min(0.78, BRASS / three)));
}

/** How long a name is on one line, in ems. */
export const ems = (name: string): number => widths(name)[0];

/** The biggest a title can be on a label this long and this wide, on one line or two. All in pixels. */
export function spineFit(title: string, long: number, wide: number, most: number): number {
  const [one, two] = widths(title);
  return Math.min(most, Math.max(Math.min(long / one, wide / 1.05), Math.min(long / two, wide / 2.1)));
}

/** Makes a box of text smaller until it's no taller than this. It gets the full size back first, so it can grow again. */
export function shrink(el: HTMLElement, tall: number, least = 0.7): void {
  el.style.zoom = '';
  for (let z = 0.96; z >= least && el.offsetHeight * (Number(el.style.zoom) || 1) > tall; z -= 0.04) el.style.zoom = z.toFixed(2);
}

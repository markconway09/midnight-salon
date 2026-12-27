// What the player reads, in the language they've chosen. The English text in the source is the key, and web/src/es/ holds the Spanish.
// The rules import this too, because a few of them say why a card can't do something. Nothing here may touch the screen.

export type Lang = 'en' | 'es';
export let lang: Lang = 'en';
let words: Readonly<Record<string, string>> = {};
export function speak(l: Lang, dictionary: Readonly<Record<string, string>>): void { lang = l; words = dictionary; }

type Fill = Record<string, string | number>;
/** A text in the player's language, with each {name} filled in. Without a translation it stays English. A #word at the end only tells apart two meanings that English has one word for. */
export function tr(en: string, fill?: Fill): string {
  const s = Object.hasOwn(words, en) ? words[en] : en.replace(/#\w+$/, '');
  return fill ? s.replace(/\{(\w+)\}/g, (all, k: string) => (k in fill ? String(fill[k]) : all)) : s;
}
/** The same for a number of things: {n} is the number. */
export const trn = (n: number, one: string, many: string, fill?: Fill): string => tr(n === 1 ? one : many, { n, ...fill });

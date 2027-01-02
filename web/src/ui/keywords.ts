import { lang, tr } from '../lang';
import { h } from './dom';
import { icon, type IconName } from './icons';

/** Every ability word, with its symbol and what it means in a line. The compendium says more. The English word is its name in the code, whatever language is on screen. */
export const KEYWORDS: Record<string, { mark?: IconName; says: string }> = {
  Unveil: { mark: 'unveil', says: 'Happens once, when the card is turned face up.' },
  'On Display': { mark: 'display', says: 'Works for as long as the card is on the table.' },
  'Hour’s start': { mark: 'start', says: 'Happens at the start of every hour while the card is on the table.' },
  'Hour’s end': { mark: 'hour', says: 'Happens at the end of every hour while the card is on the table.' },
  Touch: { mark: 'touch', says: 'From the hour after you play this card, select it and press Touch. It works once per match.' },
  Trap: { mark: 'trap', says: 'The card stays face down when you play it. From the next hour it turns over and does this, once, when your opponent does what it waits for. If that never happens, it turns over after the last hour and only counts its Power. If another effect puts it on the table face up, it still works.' },
  Commission: { mark: 'commission', says: 'A goal that counts up while the card is on the table. Finish it to get the reward.' },
  Reward: { mark: 'coin', says: 'What you get at the end of the hour in which the Commission is finished, if the card is still on the table.' },
  Gather: { mark: 'gather', says: 'The Wild Hunt joins your hand with that much Power. If you already have one, every copy gains that much instead and can move next hour.' },
  Sketches: { mark: 'sketch', says: 'Played in a room like other cards, but they have no Power and take no space. Each works once and is then banished.' },
  Banished: { mark: 'banish', says: 'Gone for good. Nothing brings the card back.' },
  'No abilities': { mark: 'plain', says: 'A card without rules text. Some cards and a few rooms make these stronger.' },
  Stone: { mark: 'stone', says: 'The card loses its abilities for as long as it’s on the table. It keeps its Power.' },
  Repaint: { mark: 'repaint', says: 'The card becomes a random painting that costs 1 more and uses its new Unveil. Any Power it gained or lost stays.' },
  Distort: { mark: 'distort', says: 'The card’s Cost and Power trade places. Do it again and they go back.' },
  Distorted: { mark: 'distort', says: 'This card’s Cost and Power have traded places.' },
  Duel: { mark: 'duel', says: 'Two cards compare Power and the higher one wins. A card faces the one in the same place on the other side, or the nearest if nobody is there.' },
  Bury: { mark: 'bury', says: 'The top card of your deck goes to your lost pile. It counts as discarded.' },
  Exhume: { mark: 'exhume', says: 'A lost card comes back to the table and uses its Unveil again. It keeps any Power it gained or lost.' },
  Drink: { mark: 'drink', says: 'The card takes that much Power from the strongest enemy card in its room, or from the cards its text names, and keeps it.' },
  'Face down': { mark: 'veil', says: 'Only its owner knows what the card is. It has no Power yet, and nothing can destroy, move or change it, but it counts as a card in its room. It’s turned over at the end of the last hour.' },
  'Raise the stakes': { mark: 'coin', says: 'Press the coins during a match to double what it’s worth. You can do it once.' },
};
/** The same words in the middle of a sentence. */
const PLAIN: [RegExp, string][] = [
  [/Unveils?/, 'Unveil'], [/On Display/, 'On Display'], [/Hour’s start/, 'Hour’s start'], [/Hour’s end/, 'Hour’s end'], [/Touch/, 'Touch'], [/(?<!Bird )Traps?/, 'Trap'], [/Commissions?/, 'Commission'], [/Gather/, 'Gather'],
  [/Sketch(?:es)?/, 'Sketches'], [/[Bb]anished/, 'Banished'], [/(?:with|have) no abilities/, 'No abilities'], [/to stone/, 'Stone'], [/[Rr]epaint(?:s|ed)?/, 'Repaint'], [/[Dd]istorted/, 'Distorted'], [/[Dd]istorts?/, 'Distort'],
  [/raised the stakes/, 'Raise the stakes'], [/[Dd]uel(?:s|led)?/, 'Duel'], [/[Bb]ur(?:y|ies|ied)/, 'Bury'], [/[Ee]xhum(?:ed?|ing)/, 'Exhume'], [/[Dd]rinks?/, 'Drink'], [/face down/, 'Face down'],
];
/** And in Spanish, where a verb can have its object stuck to it. */
const PLAIN_ES: [RegExp, string][] = [
  [/Desvelos?/, 'Unveil'], [/[Ee]n exposición/, 'On Display'], [/[Ii]nicio de hora/, 'Hour’s start'], [/[Ff]in de hora/, 'Hour’s end'], [/Toques?/, 'Touch'], [/Trampas?/, 'Trap'], [/Encargos?/, 'Commission'], [/Recompensa/, 'Reward'],
  [/[Rr]eún(?:e|es|en)|Reunir/, 'Gather'], [/Bocetos?/, 'Sketches'], [/[Dd]esterrad[oa]s?|[Dd]estierr(?:a|as|an)/, 'Banished'], [/sin habilidades/, 'No abilities'], [/[Pp]etrific(?:a|as|an|ar|ad[oa]s?)/, 'Stone'],
  [/[Rr]epint(?:a|as|an|ar|e|ad[oa]s?|arl[oa]s?)|[Rr]epínt(?:al[oa]s?)/, 'Repaint'], [/[Tt]rastocad[oa]s?/, 'Distorted'], [/[Tt]rast(?:oca|ocas|ocan|ocar|oque|ocarl[oa]s?|ócal[oa]s?)/, 'Distort'],
  [/subido la apuesta/, 'Raise the stakes'], [/[Dd]uelos?/, 'Duel'], [/[Ee]ntierr(?:a|as|an)|[Ee]nterr(?:ar|ad[oa]s?)/, 'Bury'], [/[Ee]xhum(?:a|as|an|ar|es?|en|arl[oa]s?|ad[oa]s?)|[Ee]xhúmal[oa]s?/, 'Exhume'], [/Beber|[Bb]eb(?:e|es|en)/, 'Drink'], [/boca abajo/, 'Face down'],
];
interface Words { list: [RegExp, string][]; any: RegExp }
/** Finds any of the words. \b would see the end of one in the middle of "repíntala". */
const wordsOf = (list: [RegExp, string][]): Words => ({ list, any: new RegExp(`(?<!\\p{L})(${list.map(([r]) => r.source).join('|')})(?!\\p{L})`, 'u') });
const EN = wordsOf(PLAIN), ES = wordsOf(PLAIN_ES), now = () => (lang === 'es' ? ES : EN);
const keyOf = (word: string) => now().list.find(([r]) => new RegExp(`^(?:${r.source})$`).test(word))?.[1];
const boldKey = (part: string) => { const k = part.replace(/( \d+)?[:.]?$/, ''); return KEYWORDS[k] ? k : keyOf(k); };

/** Plain text in which every ability word can be hovered. */
export function mentions(text: string): DocumentFragment {
  const f = document.createDocumentFragment();
  text.replaceAll('**', '').split(now().any).forEach((part, i) => f.append(i % 2 ? h('span.kw', { 'data-key': keyOf(part) }, part) : part));
  return f;
}
const markOf = (k: string) => { const { mark } = KEYWORDS[k]; return mark ? icon(mark) : null; };
/** Rules text uses **bold** for ability names, and those get their symbol. */
export function rules(text: string): DocumentFragment {
  const f = document.createDocumentFragment();
  text.split(/\*\*(.+?)\*\*/).forEach((part, i) => {
    if (!(i % 2)) { f.append(mentions(part)); return; }
    const k = boldKey(part);
    f.append(k ? h('b.kw', { 'data-key': k }, markOf(k), part) : h('b', null, part));
  });
  return f;
}
const line = (k: string) => h('p', null, h('b', null, markOf(k), tr(k)), tr(KEYWORDS[k].says));
/** What the ability words in some rules mean, for the enlargement next to a card. The pointer can't reach the words there. */
export function glossary(rulesText: DocumentFragment | HTMLElement): HTMLElement | null {
  const ks = new Set([...rulesText.querySelectorAll<HTMLElement>('[data-key]')].map((x) => x.dataset.key!));
  // The reward explains itself next to its Commission.
  ks.delete('Reward');
  return ks.size ? h('div.glossary', null, ...[...ks].slice(0, 3).map(line)) : null;
}

/** Rest the pointer on an ability word, or tap it, and a small label explains it. */
export function watchKeywords(): void {
  let word: Element | null = null, label: HTMLElement | null = null;
  const hide = () => { label?.remove(); label = word = null; };
  document.addEventListener('pointerover', (e) => {
    const at = (e.target as Element).closest<HTMLElement>('[data-key]');
    if (at === word) return;
    hide();
    if (!at) return;
    word = at;
    // A popover sits on top of everything, open windows included.
    label = h('div.keyword', { popover: 'manual', role: 'tooltip' }, line(at.dataset.key!));
    document.body.append(label);
    label.showPopover?.();
    const [r] = at.getClientRects(), t = label.getBoundingClientRect();
    label.style.left = `${Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2))}px`;
    label.style.top = `${r.top - t.height - 8 > 8 ? r.top - t.height - 8 : r.bottom + 8}px`;
  });
  for (const ev of ['scroll', 'keydown', 'pointerdown']) document.addEventListener(ev, (e) => { if (ev !== 'pointerdown' || (e as PointerEvent).pointerType === 'mouse') hide(); }, true);
  document.documentElement.addEventListener('pointerleave', hide);
}

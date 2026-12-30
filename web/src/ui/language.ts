import { type Lang, speak } from '../lang';
import { AUGMENTS } from '../engine/augments';
import { ARCANA, CARDS, WISHES, reread } from '../engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../engine/decks';
import { ENHANCEMENTS } from '../engine/draft';
import { HOUSE } from '../engine/house';
import { DARK_ROOM, ROOMS } from '../engine/rooms';
import { ARCANA_ES, CARDS_ES, WISHES_ES } from '../es/cards';
import { ARCHETYPES_ES, AUGMENTS_ES, DECKS_ES, ENHANCEMENTS_ES, HOUSE_ES } from '../es/decks';
import { ROOMS_ES } from '../es/rooms';
import { WORDS } from '../es/words';
// Two games check that they play by the same rules by the English texts of the cards, so those have to be read before anything here changes them.
import '../net/protocol';

/** The English text of everything that has been put into another language, to put it back. */
const english = new Map<object, Record<string, string>>();
/** Give a card, room or deck its texts in another language, or its own back. */
function put<T extends object>(thing: T, fields: (keyof T & string)[], texts?: readonly string[]): void {
  const own = english.get(thing) ?? Object.fromEntries(fields.map((f) => [f, thing[f] as string]));
  english.set(thing, own);
  fields.forEach((f, i) => { (thing as Record<string, unknown>)[f] = texts?.[i] ?? own[f]; });
}

/** Put the whole game into a language. Whatever is on screen has to be drawn again after this. */
export function setLanguage(l: Lang): void {
  const es = l === 'es';
  speak(l, es ? WORDS : {});
  for (const c of Object.values(CARDS)) put(c, ['name', 'text'], es ? CARDS_ES[c.id] : undefined);
  for (const r of [...Object.values(ROOMS), DARK_ROOM]) put(r, ['name', 'text'], es ? ROOMS_ES[r.id] : undefined);
  for (const [id, a] of Object.entries(ARCANA)) put(a, ['name', 'text'], es ? ARCANA_ES[id] : undefined);
  for (const [id, w] of Object.entries(WISHES)) put(w, ['name', 'text'], es ? WISHES_ES[id] : undefined);
  for (const d of STARTER_DECKS) put(d, ['name', 'note'], es ? DECKS_ES[d.id] : undefined);
  for (const r of Object.values(HOUSE)) put(r, ['name', 'text'], es ? HOUSE_ES[r.id] : undefined);
  for (const e of Object.values(ENHANCEMENTS)) put(e, ['name', 'text'], es ? ENHANCEMENTS_ES[e.id] : undefined);
  for (const a of Object.values(AUGMENTS)) put(a, ['name', 'text'], es ? AUGMENTS_ES[a.id] : undefined);
  const kinds = Object.keys(ARCHETYPES) as (keyof typeof ARCHETYPES)[];
  put(ARCHETYPES, kinds, es ? kinds.map((k) => ARCHETYPES_ES[k]) : undefined);
  reread();
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

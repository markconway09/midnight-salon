import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, MAX_TAGS, STARTER_DECKS } from '../engine/decks';
import type { Level } from '../engine/bot';
import { type Draft, restore } from '../engine/draft';
import { DECK_SIZE } from '../engine/types';
import { type Museum, newMuseum, restock } from './meta';

export type Pace = 'relaxed' | 'normal' | 'quick';
interface Saved {
  decks: DeckList[];
  /** The deck you'll play, or RANDOM for a different one each match. */
  deck: string;
  draft: Draft | null;
  /** Most wins in one draft. */
  bestDraft: number;
  level: Level;
  pace: Pace;
  /** Show each card up close as it's revealed. */
  zoom: boolean;
  /** Keep the match log open beside the rooms. */
  log: boolean;
  volume: { master: number; music: number; effects: number };
  record: { won: number; lost: number; drawn: number; florins: number };
  museum: Museum;
}

const KEY = 'midnight-salon';
const fresh = (): Saved => ({
  decks: [], deck: 'crowd', draft: null, bestDraft: 0, level: 'critic', pace: 'normal', zoom: true, log: false, volume: { master: 80, music: 55, effects: 80 },
  record: { won: 0, lost: 0, drawn: 0, florins: 0 }, museum: newMuseum(),
});

function load(): Saved {
  const s = fresh();
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved> & { sound?: boolean; fast?: boolean };
    Object.assign(s, old, { volume: { ...s.volume, ...old.volume }, record: { ...s.record, ...old.record }, museum: { ...s.museum, ...old.museum } });
    // Settings from the first version.
    if (!old.volume && old.sound === false) s.volume.master = 0;
    if (!old.pace && old.fast) s.pace = 'quick';
    // Cards may be renamed or removed between versions.
    // Decks from before the bookcase have no archetypes yet.
    s.decks = s.decks.map((d) => ({ ...d, cards: d.cards.filter((id) => CARDS[id] && !CARDS[id].token), tags: [...new Set(d.tags ?? [])].filter((t) => Object.hasOwn(ARCHETYPES, t)).slice(0, MAX_TAGS) }));
    s.draft = restore(s.draft);
    for (const id of Object.keys(s.museum.owned)) if (!CARDS[id]) delete s.museum.owned[id];
  } catch { return withStock(fresh()); }
  s.record.florins = Math.max(0, s.record.florins);
  return withStock(s);
}
function withStock(s: Saved): Saved { restock(s.museum, false); return s; }

export const store = load();
export const save = () => localStorage.setItem(KEY, JSON.stringify(store));

export const isReady = (d: DeckList) => d.cards.length === DECK_SIZE;
export const allDecks = () => [...store.decks, ...STARTER_DECKS];
export const newDeckId = () => 'my-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

export const isMine = (d: DeckList) => store.decks.includes(d);

export const RANDOM = 'random';
let lastDrawn = '';
/** The deck to play now. A random one is never the same twice in a row. */
export function dealDeck(): DeckList {
  if (store.deck !== RANDOM) return findDeck(store.deck);
  const pool = allDecks().filter((d) => isReady(d) && d.id !== lastDrawn), d = pool[Math.floor(Math.random() * pool.length)];
  lastDrawn = d.id;
  return d;
}
export const findDeck = (id: string) => allDecks().find((d) => d.id === id) ?? STARTER_DECKS[0];

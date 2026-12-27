import type { Lang } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, MAX_TAGS, STARTER_DECKS } from '../engine/decks';
import type { Level } from '../engine/bot';
import { type Draft, restore } from '../engine/draft';
import { DECK_SIZE } from '../engine/types';
import { type Bought, keepWorn, type Look, tidy, type Wins } from './looks';
import { closeCollection, type Museum, newMuseum, restock } from './meta';
import { type Order, ORDERS } from './order';
import { isOpen, leadOf, newOnboarding, type Onboarding, readOnboarding } from './path';
import { closeLevels, tidyTable } from './prizes';

export type Pace = 'relaxed' | 'normal' | 'quick';
interface Saved {
  /** How far a new player has come with opening decks, or null when they're all open. */
  onboarding: Onboarding | null;
  decks: DeckList[];
  /** The deck you'll play, or RANDOM for a different one each match. */
  deck: string;
  draft: Draft | null;
  /** Most wins in one draft. */
  bestDraft: number;
  lang: Lang;
  /** How well bots play. */
  level: Level;
  pace: Pace;
  /** Less movement, whatever the system says. */
  calm: boolean;
  /** Archetypes have names out of a museum. Off, which is how it starts, they say what they do. */
  fancy: boolean;
  /** Show each card up close as it's revealed. */
  zoom: boolean;
  /** Play in full screen. */
  full: boolean;
  /** Keep the match log open beside the rooms. */
  log: boolean;
  /** How the deck builder and the compendium lay out their cards. */
  order: Order;
  volume: { master: number; music: number; effects: number };
  record: { won: number; lost: number; drawn: number; florins: number };
  museum: Museum;
  /** Points of mastery for each card, and how you've chosen to show it. */
  wins: Wins;
  looks: Record<string, Look>;
  /** The moving borders you've bought, for each card. */
  bought: Bought;
  /** The online match you're in, so you can go back to it if the game closes: its code, your secret seat and your deck. */
  online: { code: string; key: string; name: string; cards: string[] } | null;
}

const KEY = 'midnight-salon';
const fresh = (): Saved => ({
  onboarding: newOnboarding(), decks: [], deck: 'crowd', draft: null, bestDraft: 0, lang: globalThis.navigator?.language?.startsWith('es') ? 'es' : 'en', level: 'critic', pace: 'normal', calm: false, fancy: false, zoom: true, full: false, log: false, order: 'cheap', volume: { master: 80, music: 55, effects: 80 },
  record: { won: 0, lost: 0, drawn: 0, florins: 0 }, museum: newMuseum(), wins: {}, looks: {}, bought: {}, online: null,
});

function load(): Saved {
  const s = fresh();
  try {
    const saved = localStorage.getItem(KEY), old = JSON.parse(saved ?? '{}') as Partial<Saved> & { sound?: boolean; fast?: boolean };
    Object.assign(s, old, { volume: { ...s.volume, ...old.volume }, record: { ...s.record, ...old.record }, museum: { ...s.museum, ...old.museum, table: { ...s.museum.table, ...old.museum?.table } } });
    // Everything was open from the start before there was an onboarding, and it stays open for whoever played then. Archetypes had their museum names, without asking.
    if (saved && old.onboarding === undefined) { s.onboarding = null; s.fancy = false; } else s.onboarding = readOnboarding(s.onboarding);
    // Settings from the first version.
    if (!old.volume && old.sound === false) s.volume.master = 0;
    if (!old.pace && old.fast) s.pace = 'quick';
    // Cards may be renamed or removed between versions.
    // Decks from before the bookcase have no archetypes yet.
    s.decks = s.decks.map((d) => ({ ...d, cards: d.cards.filter((id) => CARDS[id] && !CARDS[id].token), tags: [...new Set(d.tags ?? [])].filter((t) => Object.hasOwn(ARCHETYPES, t)).slice(0, MAX_TAGS) }));
    s.draft = restore(s.draft);
    if (!ORDERS.some(([o]) => o === s.order)) s.order = 'cheap';
    // Museums used to have levels, and paintings to keep.
    closeLevels(s.museum);
    s.record.florins += closeCollection(s.museum, s.looks, s.wins);
    if (saved && !old.bought) s.bought = keepWorn(s.looks, s.wins);
    tidy(s.looks, s.wins, s.bought);
    tidyTable(s.museum);
  } catch { return withStock(fresh()); }
  s.record.florins = Math.max(0, s.record.florins);
  return withStock(s);
}
function withStock(s: Saved): Saved { restock(s.museum, false, s.wins); return s; }

export const store = load();
export const save = () => localStorage.setItem(KEY, JSON.stringify(store));

export const isReady = (d: DeckList) => d.cards.length === DECK_SIZE;
export const allDecks = () => [...store.decks, ...STARTER_DECKS];
export const newDeckId = () => 'my-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

/** What decks of your own say about themselves. They're saved in English and shown in the player's language. Drafts can't be kept any more, but the decks kept until then still say so. */
export const OWN = 'Your own deck.', KEPT = 'Kept from a draft.';
export const isMine = (d: DeckList) => store.decks.includes(d);

export const RANDOM = 'random';
/** Whether a deck can be played yet. Your own always can. */
export const canPlay = (d: DeckList) => isMine(d) || isOpen(store.onboarding, d);
/** Every deck you can take to a match. */
export const openDecks = () => allDecks().filter((d) => isReady(d) && canPlay(d));
let lastDrawn = '';
/** The deck to play now. A random one is never the same twice in a row. */
export function dealDeck(): DeckList {
  if (store.deck !== RANDOM) { const d = findDeck(store.deck); return canPlay(d) ? d : leadOf(store.onboarding!); }
  const all = openDecks(), pool = all.length > 1 ? all.filter((d) => d.id !== lastDrawn) : all, d = pool[Math.floor(Math.random() * pool.length)];
  lastDrawn = d.id;
  return d;
}
export const findDeck = (id: string) => allDecks().find((d) => d.id === id) ?? STARTER_DECKS[0];

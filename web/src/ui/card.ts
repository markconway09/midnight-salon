import { lang, tr } from '../lang';
import { creditEs } from '../es/art';
import credits from '../art-credits.json';
import { AUGMENTS } from '../engine/augments';
import { ARCANA, CARDS, type CardDef, MAKES, saying, WISHES } from '../engine/cards';
import { decksWith } from '../engine/decks';
import { type RoomDef, ROOMS } from '../engine/rooms';
import type { Card, Clash } from '../engine/types';
import { h, minus, modal, signed } from './dom';
import { nameFit, shrink } from './fit';
import { icon, type IconName } from './icons';
import { glossary, rules } from './keywords';
import { bandOf, deep, isDeep } from './deep';
import { floating } from './float';
import { creature, isLive, sheen } from './live';
import { isSlim, type Look, type Origin, worn } from './looks';
import { sound } from './sound';
import { store } from './store';
import { customise } from './studio';
import { labels } from './tags';

interface Credit { title: string; artist: string; year: string; licence: string; source: string }
/** Where a picture comes from, in the player's language. */
export const credit = (id: string): Credit | undefined => { const c = (credits as Record<string, Credit>)[id]; return c && lang === 'es' ? { ...c, ...creditEs(id, c) } : c; };
export const artUrl = (id: string) => `./art/${encodeURIComponent(id)}.webp`;

export interface Numbers {
  power: number; printed: number; cost: number; printedCost: number; live?: Card;
  /** Where the card comes from, for one that isn't in play any more. A `live` one says so itself. */
  made?: Origin;
  /** A painting at the auction that is a unique one, or isn't. Anywhere else, the name plate is a look like any other. */
  unique?: boolean;
  /** What the Power is made of, one line for each thing that changed it. */
  why?: () => [string, number][];
  /** How far it has got with what it waits for, if that isn't a Commission: “3/5”. */
  count?: string;
  /** The Power it would gain right now, for a card in your hand that counts something. */
  gains?: number;
  /** Your opponent's card has another one in her care. */
  kept?: boolean;
  /** What doesn't work, or is about to happen to it, in the room it's in. */
  off?: Clash[];
  /** How things stand for it, for cards that depend on something you'd otherwise have to work out. */
  outlook?: () => { text: string; good?: boolean } | undefined;
}
/** The look one of your cards wears. A `quiet` one leaves out the border and what floats over the painting. */
export const lookOf = (id: string, from?: Origin): Look => worn(store.looks, id, from);
/** What a card's info window needs, or a window of its own to open instead. In the testing room a card can also be swapped for another one. */
type Info = { def: CardDef; n?: Numbers; open?: () => void; swap?: () => void } | null;
const known = new WeakMap<Element, () => Info>();
/** Say which card an element stands for, so right-clicking it opens that card. */
export const infoFor = (el: Element, get: () => Info): void => { known.set(el, get); };
function infoAt(at: Element): Info {
  const card = at.closest('.card'), own = card && known.get(card);
  if (own) return own();
  for (let el: Element | null = at; el; el = el.parentElement) { const get = known.get(el); if (get) return get(); }
  const f = card?.querySelector('.face');
  return (f && known.get(f)?.()) ?? null;
}
/**
 * Right-click, or a long press on a touch screen, opens a card's info instead of the browser's menu.
 * Anywhere else the right mouse button means `back`. A finger resting on the screen doesn't.
 */
export function watchRightClicks(back: () => void): void {
  document.addEventListener('contextmenu', (e) => {
    const at = e.target as Element;
    // Text boxes keep the usual menu, for pasting.
    if (at.closest('textarea, input:not([type=range], [type=checkbox])')) return;
    e.preventDefault();
    if (document.querySelector('.dragging')) return;
    const x = at.closest('.detail') ? null : infoAt(at);
    hideTip();
    if (!x) { if ((e as PointerEvent).pointerType === 'mouse') back(); return; }
    if (x.open) x.open(); else showCard(x.def, x.n, x.swap);
  });
}
const tone = (now: number, was: number, moreIsGood = true) => (now === was ? '' : (now > was) === moreIsGood ? '.up' : '.down');

export const kindsOf = (d: CardDef): IconName[] => ([['unveil', d.unveil], ['display', d.display], ['start', d.start], ['hour', d.hour], ['touch', d.touch], ['commission', d.commission], ['trap', d.trap]] as const).filter(([, on]) => on).map(([k]) => k);
/** The symbol for each thing a room can do to a card. */
export const CLASH_ICON: Record<Clash['what'], IconName> = { unveil: 'unveil', display: 'display', sketch: 'sketch', pinned: 'pinned', stone: 'stone', change: 'change', back: 'undo', cross: 'cross', doom: 'doom', veil: 'veil', spared: 'lock', duel: 'duel' };
/** Which of those cross out an ability, rather than being something that happens to the card. */
export const strikes = (x: Clash) => ['unveil', 'display', 'sketch'].includes(x.what);

/** The picture of an augment, in a small gilt frame. */
export const medal = (id: string) => h('span.medal', null, h('img', { src: artUrl(AUGMENTS[id].art), alt: '' }));
/** Symbols for a card's abilities. On the table they also show whether a Touch is left, how far a Commission has got, and what the room is stopping. */
function badges(d: CardDef, c?: Card, off: Clash[] = [], count?: string): HTMLElement | null {
  const kinds: IconName[] = c?.stone ? ['stone'] : [...(d.dreams && c?.fused !== d.dreams ? ['dream' as const] : []), ...(d.hushes && c?.mark ? ['stone' as const] : kindsOf(d))], extra = off.filter((x) => !strikes(x) && x.what !== 'veil');
  const augment = c?.stone ? undefined : d.extra;
  if (!kinds.length && !extra.length && !augment) return null;
  const hung = !!c && c.room >= 0;
  return h('span.badges', { 'aria-hidden': 'true' }, ...extra.map((x) => { const b = h('span.badge', null, icon(CLASH_ICON[x.what])); b.classList.add('fate'); return b; }), ...kinds.map((k) => {
    const b = h('span.badge', null, icon(k === 'commission' && c?.done ? 'check' : k));
    b.classList.add(`k-${k}`);
    if (off.some((x) => x.what === k)) b.classList.add('off');
    if (k === 'commission' && hung && !c.done) b.append(h('em', null, `${c.progress}/${d.commission!.goal}`));
    if (k === 'display' && count) b.append(h('em', null, count));
    if (hung && ((k === 'touch' && c.touched) || (k === 'commission' && c.done) || (k === 'trap' && c.revealed && c.armed === undefined))) b.classList.add('spent');
    return b;
  }), augment && h(`span.badge.k-extra${(augment === 'on-tour' && c?.lent) || (augment === 'insured' && c?.claimed) ? '.spent' : ''}` as 'span', null, medal(augment)));
}

/** What lies on the paint: fresh varnish, with light sliding over it now and then, the cracks of old paint, or gold leaf, which shines like varnish does. */
export const gloss = (finish = 'varnish') => h(`span.gloss.f-${finish}` as 'span', { style: phase(), 'aria-hidden': 'true' });
/** Moving looks pick up where they were when a card is drawn again. */
const phase = () => `--phase:${(-performance.now() / 1000).toFixed(2)}s`;

/** The painted face of a card. Size comes from the container's --cw. Your own cards wear the look you gave them or their maker, or the one in `trying`. */
const quietly = ({ border, effect, ...rest }: Look): Look => rest;
export function face(def: CardDef, n?: Numbers, lazy = false, mine = true, trying?: Look | 'quiet'): HTMLElement {
  const v = n ?? { power: def.power, printed: def.power, cost: def.cost, printedCost: def.cost };
  // A Sketch is a loose sheet of paper, not a framed painting, and has no Power to show.
  const gone = !!v.live?.stone, omen = gone ? undefined : def.omen;
  const quiet = trying === 'quiet', look: Look = !mine || gone ? {} : quiet ? quietly(lookOf(def.id, v.made ?? v.live)) : trying ?? lookOf(def.id, v.made ?? v.live), asleep = !!def.dreams && !gone && (v.made ?? v.live)?.fused !== def.dreams, reaches = isDeep(look.border) ? deep(look.border, def.id) : null, alive = isLive(look.border) || !!reaches || isSlim(look.border), rare = mine && !gone && (v.unique ?? look.plate === 'unique'), page = rare && !!def.sketch;
  const el = h(`span.face${asleep ? '.dreaming' : ''}${look.border ? '.rimmed' : ''}${alive ? '.alive' : ''}${reaches ? '.deep' : ''}${look.filter ? `.t-${look.filter}` : ''}${look.finish === 'gold' ? '.t-gold' : ''}${def.sketch ? '.paper' : ''}${page ? '.unique' : ''}${gone ? '.stone' : ''}` as 'span', { 'data-mine': mine && def.id, 'data-quiet': quiet && 'yes', style: isDeep(look.border) && `--band:${bandOf(look.border)}` },
    h('img', { src: artUrl(def.id), alt: '', draggable: 'false', loading: lazy && 'lazy', decoding: lazy && 'async' }),
    reaches?.under ?? null,
    look.effect ? floating(look.effect, def.id) : null,
    look.finish ? gloss(look.finish) : null,
    reaches ? reaches.over : isLive(look.border) ? creature(look.border, def.id) : look.border ? h(`span.rim.r-${look.border}` as 'span', { style: `background-image:url(./ui/rim/${look.border}.webp);${phase()}`, 'aria-hidden': 'true' }) : null,
    omen && h(`img.omen${v.live?.mark === 2 ? '.told' : ''}` as 'img', { src: artUrl('tarot.' + omen), alt: '', draggable: 'false' }),
    def.wishes && !gone && v.live?.wish && h('img.omen.boon', { src: artUrl('wish.' + v.live.wish), alt: '', draggable: 'false' }),
    h(`span.cost${tone(v.cost, v.printedCost, false)}` as 'span', { 'aria-hidden': 'true' }, String(v.cost)),
    def.sketch ? h('span.pencil', { 'aria-hidden': 'true' }, icon('sketch')) : h(`span.power${tone(v.power, v.printed)}` as 'span', { 'aria-hidden': 'true' }, String(v.power).replace('-', '−'), v.gains !== undefined && h(`small.gains${v.gains > 0 ? '.some' : ''}` as 'small', null, `+${v.gains}`)),
    badges(def, v.live, v.off, v.count),
    // The colours move on the name plate of a painting, and over the whole page of a Sketch.
    page ? sheen(def.id) : null,
    h(`span.name${rare && !page ? '.unique' : ''}` as 'span', { style: nameFit(def.name) < 1 && `--fit:${nameFit(def.name).toFixed(3)}` }, rare && !page ? sheen(def.id) : null, def.name));
  infoFor(el, () => ({ def, n }));
  return el;
}

/** Give every one of your copies of a card on screen the look it has now. */
export function redress(id: string): void {
  document.querySelectorAll<HTMLElement>(`.face[data-mine="${id}"]`).forEach((el) => { const x = known.get(el)?.(); if (x) el.replaceWith(face(x.def, x.n, false, true, el.dataset.quiet ? 'quiet' : undefined)); });
}

/** The back of a card. Yours is the one you've chosen, and everybody else's is the plain one. */
export const back = (mine = true) => h(`span.back${mine ? '.chosen' : ''}` as 'span', { 'aria-hidden': 'true' });

function progress(c: Card, d: CardDef): HTMLElement | null {
  if (d.dreams && !c.stone && c.fused === d.dreams) return h('p.state', null, icon('touch'), tr('It has become one with {card}, so it has that card’s abilities.', { card: CARDS[d.dreams].name }));
  if (d.dreams && !c.stone) return h('p.state', null, icon('dream'), tr('Dreaming it’s {card}, so it has that card’s abilities instead of its own.', { card: CARDS[d.dreams].name }));
  if (d.omen && !c.stone) return h('p.state', null, icon('tarot'), c.room < 0 ? tr('A new tarot card turns up every hour, until you play it.') : [tr('Its Unveil hasn’t happened.'), tr('Waiting for the next card.'), tr('This has already come true.')][c.mark]);
  if (c.room < 0) return null;
  if (d.wishes && c.wish && !c.stone) return h('p.state', null, icon('unveil'), rules(tr('The wish: **{wish}**. {text}', { wish: WISHES[c.wish].name, text: WISHES[c.wish].text })));
  if (c.stone) return h('p.state', null, icon('stone'), tr('It has lost its abilities for as long as it’s on the table.'));
  if (c.snuffed && d.display) return h('p.state', null, tr('Put out. Its On Display ability doesn’t work any more.'));
  if (d.hushes && c.revealed) return h('p.state', null, c.mark ? tr('Waiting: the next card you play loses its abilities.') : tr('Its silence has been spent.'));
  if (d.burns && c.mark) return h('p.state', null, icon('doom'), tr('Waiting: the next card you play is destroyed, and this gains its Power.'));
  if (d.pledges && c.mark) return h('p.state', null, tr('Waiting: the next card you play gains +{n} Power.', { n: c.mark }));
  if (d.triples && c.mark) return h('p.state', null, icon('sketch'), tr('Waiting: the next Sketch you play happens in all three rooms.'));
  if (d.touch) return h('p.state', null, c.touched ? tr('Already touched.') : tr('Not touched yet.'));
  if (d.trap && c.revealed) return h('p.state', null, c.armed === undefined ? tr('This Trap has gone off.') : tr('It came face up, but this Trap still works.'));
  if (d.commission) return h('p.state', null, c.done ? tr('Commission finished.') : tr('Progress: {progress} of {goal}.', { progress: c.progress, goal: d.commission.goal }));
  return null;
}

function provenance(id: string): HTMLElement | null {
  const c = credit(id);
  return c ? h('p.credit', null, `${tr('Art:')} `, h('cite', null, c.title), `, ${c.artist}, ${c.year}. ${c.licence.startsWith('CC BY') ? `${tr('Photo: {licence}.', { licence: c.licence })} ` : ''}`,
    h('a', { href: c.source, target: '_blank', rel: 'noreferrer' }, tr('View source'))) : null;
}

export function describe(def: CardDef, n?: Numbers): string {
  const stats = def.sketch ? tr('Sketch. Cost {cost}.', { cost: n?.cost ?? def.cost }) : tr('Cost {cost}, Power {power}.', { cost: n?.cost ?? def.cost, power: n?.power ?? def.power }) + (n?.gains === undefined ? '' : ` ${tr('Would gain +{n} Power right now', { n: n.gains })}.`);
  return [`${def.name}. ${stats}`, n?.unique && tr('A unique painting.'), n?.live?.stone ? tr('It has lost its abilities.') : wordsOf(def).replaceAll('**', ''), ...(n?.off ?? []).map((x) => `${x.text}.`)].filter(Boolean).join(' ');
}

/** What a card says. One with no abilities has a line of flavor there instead, in quotes. */
const said = (def: CardDef): string => (CARDS[def.id]?.plain && !def.dreams && def.text ? tr('“{text}”', { text: def.text }) : def.text);
/** Rules text, with a way to say there isn't any. */
export const textOf = (def: CardDef): Node => {
  const a = AUGMENTS[def.extra ?? ''];
  if (!a) return def.text ? rules(said(def)) : h('i', null, tr('No abilities.'));
  const f = document.createDocumentFragment();
  f.append(rules(said(def)), h('span.extra', null, medal(a.id), h('span', null, h('b', null, `${a.name}.`), ' ', rules(a.text))));
  return f;
};
/** Everything a card says, its augment's line included, as plain text. */
export const wordsOf = (def: CardDef): string => { const a = AUGMENTS[def.extra ?? '']; return [said(def), a && `${a.name}: ${a.text}`].filter(Boolean).join(' '); };
const warnings = (n?: Numbers) => (n?.off ?? []).map((x) => { const p = h('p.state.off', null, icon(CLASH_ICON[x.what]), `${x.text}.`); return p; });

/** How things stand for a card you can still do something about. */
const outlook = (n?: Numbers) => { const x = n?.outlook?.(); return x ? h(`p.state.outlook${x.good ? '.good' : ''}` as 'p', null, icon(x.good ? 'check' : 'arrow'), `${x.text}.`) : null; };

/** The sum behind a card's Power, when it isn't simply what's printed: a line for every change. A long list goes in two columns. */
function sum(n: Numbers): HTMLElement | null {
  const lines = n.why?.() ?? (n.power === n.printed ? [] : [[tr('Printed on the card'), n.printed], [tr('From its match'), n.power - n.printed]] as [string, number][]);
  if (lines.length < 2) return null;
  return h(`div.sum${lines.length > 9 ? '.many' : ''}` as 'div', { role: 'group', 'aria-label': tr('Where this card’s Power comes from') }, h('div', null, h('ul', null, ...lines.map(([what, x], i) => {
    const v = h('b', null, i ? signed(x) : minus(x));
    if (i) v.classList.add(x > 0 ? 'up' : 'down');
    return h('li', null, h('span', null, what), v);
  }))), h('p.total', null, h('span', null, tr('Power now')), h('b', null, minus(n.power))));
}

/** Every tarot card a reader can turn up, with what each one does. */
function spread(def: CardDef): HTMLElement | null {
  if (!def.tarot) return null;
  return h('div.spread', null, ...Object.entries(ARCANA).map(([id, a]) => {
    const row = h('div.arcanum', null, h('img', { src: artUrl('tarot.' + id), alt: '' }), h('p', null, h('b', null, a.name), rules(a.text.replace(/^./, (x) => x.toUpperCase()).replace(/^\*\*(.)/, (x) => x.toUpperCase()))));
    row.classList.toggle('now', id === def.omen);
    return row;
  }), h('p.credit', null, `${tr('Tarot: Visconti-Sforza deck, Bonifacio Bembo, mid 15th century.')} `, h('a', { href: credit('tarot.moon')!.source, target: '_blank', rel: 'noreferrer' }, tr('View source'))));
}

/** Every wish a card can grant. */
function granted(def: CardDef, chosen?: string): HTMLElement | null {
  if (!def.wishes) return null;
  return h('div.spread.boons', null, ...def.wishes.map((id) => {
    const c = credit(`wish.${id}`), row = h('div.arcanum', { title: c && `${c.title}, ${c.artist}, ${c.year}` }, h('img', { src: artUrl('wish.' + id), alt: '' }), h('p', null, h('b', null, WISHES[id].name), rules(WISHES[id].text)));
    row.classList.toggle('now', id === chosen);
    return row;
  }), h('p.credit', null, `${tr('Wishes:')} `, ...def.wishes.flatMap((id, i) => { const c = credit(`wish.${id}`); return c ? [i ? '; ' : '', h('a', { href: c.source, target: '_blank', rel: 'noreferrer' }, h('cite', null, c.title)), `, ${c.artist}, ${c.year}`] : []; })));
}

/** A card that was made during the match has a tag that names the card or the room behind it, and opens its info. */
function origin(maker: string | undefined): HTMLElement | null {
  if (!maker) return null;
  const room = maker.startsWith('room.') ? ROOMS[maker.slice(5)] : undefined, by = room ?? CARDS[maker], open = () => (room ? showRoom(room) : showCard(CARDS[maker]));
  return h('p.made', null, h('b', null, tr('Created')), !by || by.id === 'hidden' ? (maker === 'house' ? tr('by the house rule') : null)
    : h('button.maker', { title: tr('Look at {thing}', { thing: by.name }), onclick: open }, h('img', { src: artUrl(maker), alt: '' }), h('span', null, tr('by {maker}', { maker: by.name }))));
}

/** The cards this one makes or brings along. Each opens its own info. */
function brings(def: CardDef): HTMLElement | null {
  const ids = MAKES[def.dreams ?? def.id];
  return ids ? h('div.brings', null, ...ids.map((id) => h('button.card', { 'aria-label': describe(CARDS[id]), onclick: () => showCard(CARDS[id]) }, face(CARDS[id])))) : null;
}

/** Which ready-made decks have it. A card that only turns up during a match can't be in one. */
function hangsIn(def: CardDef): HTMLElement | null {
  if (def.token) return null;
  const decks = decksWith(def.id);
  return h('p.in-decks', null, decks.length ? `${tr('Ready-made decks')}: ${decks.map((d) => d.name).join(', ')}.` : tr('Not in any ready-made deck.'));
}

/** The button in an info window that puts something else in its place. */
const swapButton = (swap: (() => void) | undefined, shut: () => void) => swap && h('button.primary', { onclick: () => { shut(); swap(); } }, tr('Replace'));

/** A card's Cost, Power and ability symbols, taken off it and set on the edge of its label, so that nothing covers the painting. */
const seals = (el: HTMLElement) => h('div.seals', { 'aria-hidden': 'true' }, ...el.querySelectorAll<HTMLElement>(':scope > :is(.cost, .power, .pencil)'), ...el.querySelectorAll<HTMLElement>(':scope > .badges > .badge'));

export function showCard(def: CardDef, n?: Numbers, swap?: () => void): void {
  const close = h('button.quiet', { onclick: () => d.close() }, tr('Close')), picture = face(def, n), marks = seals(picture);
  // The seals say this already, unless it's a Sketch or costs something else than it used to.
  const known = !def.sketch && (!n || n.cost === n.printedCost);
  picture.querySelector(':scope > .badges')?.remove();
  const d = modal(h(`article.detail${def.tarot ? '.reading' : ''}` as 'article', null,
    h('div.card.big', null, picture),
    h('div.sealed', { style: `--seals:${marks.children.length}` }, marks, h('div.placard', null,
      h('h2', null, def.name),
      h(`p.stats${known ? '.unseen' : ''}` as 'p', null, [def.sketch ? `${tr('Sketch#one')}.` : '', n && n.cost !== n.printedCost ? tr('Cost {cost} instead of {was}', { cost: n.cost, was: n.printedCost }) : tr('Cost {cost}', { cost: n?.cost ?? def.cost })].filter(Boolean).join(' ') + (def.sketch ? '' : `, ${tr('Power {power}', { power: minus(n?.power ?? def.power) })}`)),
      h(`p.rules${n?.live?.stone ? '.struck' : ''}` as 'p', null, textOf(def)),
      def.sketch ? h('p.state', null, icon('banish'), tr('Used once, then banished. It takes no space in a room.')) : null,
      origin((n?.made ?? n?.live)?.maker),
      ...warnings(n), outlook(n),
      n?.live && progress(n.live, def),
      n?.kept ? h('p.state', null, icon('hour'), tr('Has a card in her care. It arrives here at the start of the last hour.')) : null,
      n?.live && n.live.distorts % 2 ? h('p.state', null, icon('distort'), tr('Distorted: its Cost and Power have traded places.')) : null,
      n?.live?.extra === 'on-tour' && n.live.lent ? h('p.state', null, icon('check'), tr('On Tour: it has already been moved once.')) : null,
      n?.live?.extra === 'insured' && n.live.claimed ? h('p.state', null, icon('check'), tr('Insured: it has already come back once.')) : null,
      n?.live?.ice !== undefined ? h('p.state', null, icon('frozen'), tr('Frozen: its Power can’t change, and it can’t move.')) : null,
      n?.live?.risen ? h('p.state', null, icon('exhume'), tr('It has been exhumed.')) : null,
      n && !def.sketch && sum(n),
      brings(def), spread(def), granted(def, n?.live?.wish),
      // A match needs the space for numbers.
      playing() || !labels(def) ? null : h('p.tags', null, labels(def)),
      playing() ? null : hangsIn(def),
      provenance(def.id), h('div.row', null, canCustomise(def, n) ? h('button.primary', { onclick: () => { d.close(); customise(def.id); } }, tr('Customise')) : null, swapButton(swap, () => d.close()), close)))));
}
/** Whether a match is on, of any kind. */
const playing = () => location.hash.endsWith('match');
/** Looks can't be changed then. */
const canCustomise = (def: CardDef, n?: Numbers) => !def.token && !n?.live && !playing();

export function showRoom(def: RoomDef, swap?: () => void): void {
  const close = h('button.quiet', { onclick: () => d.close() }, tr('Close'));
  sound.voice(def.id, 0.8);
  const d = modal(h('article.detail.wide', null,
    h('img.scene', { src: artUrl('room.' + def.id), alt: '' }),
    h('div.placard', null, h('h2', null, def.name), h('p.rules', null, rules(def.text)), provenance('room.' + def.id), h('div.row', null, swapButton(swap, () => d.close()), close))));
}

/** Floating enlargement while the pointer rests on a small card. */
let tip: HTMLElement | null = null;
export function hideTip(): void { tip?.remove(); tip = null; }
export function tipFor(el: HTMLElement, get: () => { def: CardDef; n?: Numbers; quiet?: boolean } | null): void {
  let timer = 0;
  infoFor(el, get);
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    timer = window.setTimeout(() => {
      const x = get();
      if (!x || !el.isConnected) return;
      hideTip();
      const says = h(`p.rules${x.n?.live?.stone ? '.struck' : ''}` as 'p', null, textOf(x.def));
      const card = h('div.card.mid', null, face(x.def, x.n, false, true, x.quiet ? 'quiet' : undefined)), label = h('div.placard', null, h('h3', null, x.def.name), says, ...warnings(x.n), outlook(x.n), glossary(says));
      tip = h('div.tip', { 'aria-hidden': 'true' }, card, label);
      document.body.append(tip);
      shrink(label, innerHeight - card.offsetHeight - 26);
      const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
      const left = r.right + 12 + t.width < innerWidth ? r.right + 12 : r.left - t.width - 12;
      tip.style.left = `${Math.max(8, left)}px`;
      tip.style.top = `${Math.max(8, Math.min(innerHeight - t.height - 8, r.top + r.height / 2 - t.height / 2))}px`;
    }, 320);
  });
  for (const ev of ['pointerleave', 'pointerdown']) el.addEventListener(ev, () => { clearTimeout(timer); hideTip(); });
}

/** What a card says right now: its own rules, or the ones it has borrowed. */
export const defOf = (c: Card): CardDef => saying(c);

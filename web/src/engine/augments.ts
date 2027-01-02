import type { CardDef } from './cards';

/**
 * An augment gives one card an extra line of rules on top of its own, for a whole draft. Those with an ability of a kind
 * cards have too, like an Unveil, are written as `rules`. The match looks for the others by name: see `has` in game.ts.
 */
export interface Augment {
  id: string; name: string; text: string;
  /** The painting it's shown with. */
  art: string;
  /** Whether it does this card any good. It isn't offered for the others. */
  fits(d: CardDef): boolean;
  rules?(d: CardDef): Partial<CardDef>;
  /** It goes on working after the card's Unveil, so a room that takes abilities away takes this one too. */
  lasts?: boolean;
}

const ids = (list: string) => { const all = new Set(list.split(' ')); return (d: CardDef) => all.has(d.id); };
/** Nothing is left for a second Unveil to do, it undoes the first, or it only costs you more. */
const once = ids('blind-caller falling-icarus morning-star red-dragon hungry-lion polyphemus ogre sardanapalus last-judgment carnival-crowd anatomist the-double'
  + ' mammon orrery-master nightmare magic-circle tax-gatherers conspirators candle-snuffer silence card-reader anubis geometer balance pacioli alchemist job masked-lady ballet-master ferryman'
  + ' white-duchess blind-guitarist burial-of-the-sardine joshua trojan-horse izanami-izanagi giant-centipede genie death-and-life amaterasu');
/** Their Unveil makes them another card, which has the augment as well and uses it straight away. Twice over would be hard to follow. */
const shifts = ids('tanuki apprentice');
/** Their Unveil is what you pay for their Power. */
const spoils = ids('broken-pitcher seated-demon');
/** Twice as much of a drawback, or the second time undoes the first. */
const backfires = ids('drowning-dog sleeping-giant bubble-blower straw-manikin flying-dutchman');
const painting = (d: CardDef) => !d.sketch;

export const AUGMENTS: Record<string, Augment> = Object.fromEntries(([
  { id: 'second-coat', name: 'Second Coat', text: 'Its Unveil happens once more.', art: 'painter-at-work', fits: (d) => !!d.unveil && !once(d) && !shifts(d) && !spoils(d) },
  {
    id: 'permanent-exhibition', name: 'Permanent Exhibition', text: 'Its On Display ability counts twice.', art: 'grand-gallery', lasts: true,
    // A rule that’s either on or off can’t count twice. These can: they add something up, or say how often something happens.
    fits: (d) => { const x = d.display; return !!x && !backfires(d) && (!!(x.power || x.mult || x.room || x.times || x.cost || x.grow || x.duel || x.hand || x.drink || x.apes || x.plague) || d.id === 'draughtsman' || d.id === 'priestess-of-fumes'); },
  },
  { id: 'late-hours', name: 'Late Hours', text: 'Its Hour’s end ability happens twice.', art: 'evening-prayer', lasts: true, fits: (d) => !!d.hour && !backfires(d) },
  {
    id: 'grand-opening', name: 'Grand Opening', text: '**Unveil:** +3 Power.', art: 'golden-procession', fits: (d) => painting(d) && !shifts(d) && !d.trap,
    rules: (d) => ({ unveil: (g, c) => { d.unveil?.(g, c); g.glaze(c, () => g.buff(c, 3)); } }),
  },
  { id: 'opening-night', name: 'Opening Night', text: 'This is always in your opening hand.', art: 'curtain-call', fits: (d) => !d.opens && !d.due, rules: () => ({ opens: true }) },
  { id: 'on-tour', name: 'On Tour', text: 'You can move this once per match.', art: 'postman', lasts: true, fits: (d) => painting(d) && !d.mobile && !d.anchored },
  { id: 'insured', name: 'Insured', text: 'The first time this is destroyed or discarded, it returns to your hand with +2 Power.', art: 'merchant', lasts: true, fits: (d) => painting(d) && !d.undying && !d.slips },
  { id: 'candlelight', name: 'Candlelight', text: 'You have +1 candle each hour while you’re winning this room.', art: 'ember-blower', lasts: true, fits: painting },
  { id: 'group-portrait', name: 'Group Portrait', text: '+1 Power for each other card you have here.', art: 'night-watch', lasts: true, fits: painting },
  {
    id: 'red-glaze', name: 'Red Glaze', text: '**Unveil:** **Drink 2**.', art: 'love-and-pain', fits: (d) => painting(d) && !shifts(d) && !d.trap,
    rules: (d) => ({ unveil: (g, c) => { d.unveil?.(g, c); g.glaze(c, () => g.drink(c, 2)); } }),
  },
] satisfies Augment[]).map((a) => [a.id, a]));

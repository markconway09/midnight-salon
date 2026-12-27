/**
 * House rules: one change to the game that holds for both players in every match of a draft. You choose one before your first pick.
 * Each is only numbers and switches. The match reads them where it works out candles, Costs, Power and space, so bots plan with them too.
 */
export interface HouseRule {
  id: string;
  name: string;
  text: string;
  /** The painting it's shown with. */
  art: string;
  /** Extra candles every hour, and in the last hour alone. */
  candles?: number;
  finale?: number;
  /** Extra cards in the opening hand. */
  cards?: number;
  /** Every room is open from the first hour. */
  open?: boolean;
  /** What a match is worth before anyone raises. */
  stake?: number;
  /** Cards that cost this much or more cost 1 less. */
  thrift?: number;
  /** Cards that cost this much or less have +1 Power. */
  small?: number;
  /** Spaces each side has in a room. */
  spaces?: number;
  /** Both players start with a copy of the same random card, which costs this much or more, and 2 less than usual. */
  loan?: number;
}

export const HOUSE: Record<string, HouseRule> = Object.fromEntries(([
  { id: 'candle', name: 'One More Candle', text: 'You both get 1 extra candle every hour.', art: 'ember-blower', candles: 1 },
  { id: 'hands', name: 'Full Hands', text: 'You both start with 2 more cards in hand.', art: 'cardsharp', cards: 2 },
  { id: 'open', name: 'Open House', text: 'All three rooms are open from the first hour.', art: 'grand-gallery', open: true },
  { id: 'stakes', name: 'High Stakes', text: 'Every match starts at 2 florins instead of 1.', art: 'moneylender', stake: 2 },
  { id: 'finale', name: 'Until Dawn', text: 'You both get 3 extra candles in the last hour.', art: 'lantern-girls', finale: 3 },
  { id: 'patron', name: 'A Generous Patron', text: 'Cards that cost 5 or more cost 1 less.', art: 'sun-king', thrift: 5 },
  { id: 'small', name: 'Small Wonders', text: 'Cards that cost 1 or 2 have +1 Power.', art: 'young-hare', small: 2 },
  { id: 'narrow', name: 'Narrow Walls', text: 'Each side only has space for three cards in a room.', art: 'three-musicians', spaces: 3 },
  { id: 'loan', name: 'On Loan', text: 'You both start with a copy of the same random card that costs 5 or more. It costs 2 less.', art: 'picture-dealer', loan: 5 },
] satisfies HouseRule[]).map((r) => [r.id, r]));

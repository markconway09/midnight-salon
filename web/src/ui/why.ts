import { tr } from '../lang';
import { AUGMENTS } from '../engine/augments';
import { CARDS } from '../engine/cards';
import { ENHANCEMENTS } from '../engine/draft';
import { ROOMS } from '../engine/rooms';
import type { Card, Change } from '../engine/types';

/** What was behind one lasting change of a card's Power, in a few words. */
function cause(c: Card, x: Change): string {
  const who = x.by.startsWith('room.') ? ROOMS[x.by.slice(5)]?.name : CARDS[x.by]?.name, self = x.own && x.by === c.def;
  switch (x.how) {
    case 'gift': return ENHANCEMENTS[x.by]?.name ?? tr('Enhanced in the draft');
    case 'extra': return AUGMENTS[c.extra ?? '']?.name ?? tr('Its own ability');
    case 'distort': return who && !self ? tr('Distort: {card}', { card: who }) : tr('Distort');
    case 'kept': return tr('The Power it had before');
    default: return self ? tr('Its own ability') : who ?? tr('Another effect');
  }
}

/** Where a card's lasting Power comes from: what's printed on it, then every single change since, in the order they happened. */
export function reasons(c: Card): [string, number][] {
  const print = c.printed && c.home === null ? c.printed[1] : CARDS[c.def].power, log = c.log ?? [], rest = c.base + c.mod - print - log.reduce((n, x) => n + x.n, 0);
  return [[tr('Printed on the card'), print], ...log.map((x): [string, number] => [cause(c, x), x.n]), ...(rest ? [[tr('Another effect'), rest] as [string, number]] : [])];
}

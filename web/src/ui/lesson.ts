import { tr } from '../lang';
import { CARDS } from '../engine/cards';
import type { Game, Setup } from '../engine/game';
import { ROOMS } from '../engine/rooms';
import type { Intent } from '../engine/types';

// The tutorial match, written out from the first card to the last. The other side does the same every time, and so do you until the last hour.
// Whatever you play in that one, you win. tests/tutorial.test.ts plays all of it, and checks every number the texts below mention.

/** Something on the table the tutor can point at. */
export type Spot = 'rooms' | 'hand' | 'candles' | 'watch' | 'stake' | 'door' | 'lantern' | `room ${number}` | `rule ${number}` | `score ${number}` | `card ${string}`;
/** One thing the tutor says. Without a `task` it's enough to have read it. */
export interface Beat { says: string; at: Spot[]; task?: { play: string; room: number } | 'raise' | 'end' | 'free' }

export const SETUP: Setup = {
  seed: 5, stacked: true, rooms: ['smoking-summit', 'titans-goblet', 'quiet-town'],
  decks: [
    ['wild-strawberries', 'laughing-cavalier', 'lacemaker', 'drinking-horn', 'old-shoes', 'mother-bear', 'great-bouquet', 'wounded-angel', 'philtre-maker', 'sunflowers', 'goose-girl', 'fifer'],
    ['young-hare', 'lemons-and-rose', 'hanging-quince', 'sunflowers', 'monarch-of-the-glen', 'golden-helmet', 'chained-goldfinch', 'lamp-keeper', 'reverend-on-ice', 'pearl', 'old-shoes', 'narcissus'],
  ],
};
/** What the other side plays each hour, and in which room. */
const PART: [card: string, room: number][] = [['young-hare', 0], ['lemons-and-rose', 1], ['hanging-quince', 2], ['sunflowers', 1], ['monarch-of-the-glen', 2], ['golden-helmet', 0]];
export function theirTurn(g: Game): Intent[] {
  const [id, room] = PART[g.s.hour - 1], c = g.player(1).hand.find((x) => x.def === id);
  return c ? [{ type: 'play', uid: c.uid, room }] : [];
}

const card = (id: string) => `**${CARDS[id].name}**`, room = (id: string) => `**${ROOMS[id].name}**`;
/** What the tutor says in each hour while you plan, in order. */
export const beats = (hour: number): Beat[] => ([
  [
    { says: tr('Good evening. I’m the Librarian, and I’ll show you how a night here goes. You and your opponent hang cards in three rooms. After six hours, whoever has more Power in two of the three wins.'), at: ['rooms'] },
    { says: tr('A room opens in each of the first three hours, and every room has a rule that counts for both sides. In {room}, cards that cost 1 have 2 more Power.', { room: room('smoking-summit') }), at: ['rule 0'] },
    { says: tr('These are your cards. The gold coin on a card is what it costs, and the number in the dark square is its Power. You draw one more every hour.'), at: ['hand'] },
    { says: tr('You pay with candles. There’s 1 in the first hour, 2 in the second and so on, up to 6. Whatever you don’t spend is lost when the hour ends.'), at: ['candles'] },
    { says: tr('{card} costs 1, so you can afford it. Drag it into the open room.', { card: card('wild-strawberries') }), at: ['card wild-strawberries', 'room 0'], task: { play: 'wild-strawberries', room: 0 } },
    { says: tr('Your opponent can’t see it yet, and you can still click it to take it back. When you’re happy with your plan, press the watch to end the hour.'), at: ['watch', 'card wild-strawberries'], task: 'end' },
  ],
  [
    { says: tr('Your card has 3 Power, and 2 more from the room. That makes 5 against their 4, so you’re winning this room.'), at: ['score 0', 'card wild-strawberries'] },
    { says: tr('The lantern stands with whoever turns their cards over first. That’s the side winning more rooms, then the one with more Power in total, and if that’s level too, it’s chance. Right now it’s you.'), at: ['lantern'] },
    { says: tr('Most cards can do something. **Unveil** happens once, when the card is turned over. {card} gains 4 Power if you’re winning the room by then, and you are. Hang him here too.', { card: card('laughing-cavalier') }), at: ['card laughing-cavalier', 'room 0'], task: { play: 'laughing-cavalier', room: 0 } },
    { says: tr('Now end the hour.'), at: ['watch'], task: 'end' },
  ],
  [
    { says: tr('He gained his 4 Power. Meanwhile, your opponent has taken the second room. When you want to read a card up close, on either side, right-click it. On a touch screen, press and hold it.'), at: ['card laughing-cavalier', 'room 1'] },
    { says: tr('You have 3 candles, which is enough for two cards. Start with {card}. She’s **On Display**, so for as long as she hangs there, your other cards in the room have 1 more Power.', { card: card('lacemaker') }), at: ['card lacemaker', 'room 1'], task: { play: 'lacemaker', room: 1 } },
    { says: tr('Then {card}, right beside her.', { card: card('old-shoes') }), at: ['card old-shoes', 'room 1'], task: { play: 'old-shoes', room: 1 } },
    { says: tr('That’s all 3 candles spent. End the hour.'), at: ['watch', 'candles'], task: 'end' },
  ],
  [
    { says: tr('You’re winning two rooms now, 10 to 4 and 6 to 4. Each side has space for four cards in a room, so you can’t put everything in the same one.'), at: ['score 0', 'score 1'] },
    { says: tr('**Hour’s end** abilities happen at the end of every hour, so play those cards early. {card} gets a cub each time. Hang her in the third room.', { card: card('mother-bear') }), at: ['card mother-bear', 'room 2'], task: { play: 'mother-bear', room: 2 } },
    { says: tr('There’s 1 candle left and nothing to spend it on. That’s fine. End the hour.'), at: ['watch'], task: 'end' },
  ],
  [
    { says: tr('They’ve taken the second room back and are winning the third as well, so the lantern is theirs. This hour they turn their card over before you do.'), at: ['lantern', 'score 1', 'score 2'] },
    { says: tr('But you’ve kept something. {card} costs 5, and in {room} such cards have 3 more Power. Hang it there.', { card: card('drinking-horn'), room: room('titans-goblet') }), at: ['card drinking-horn', 'room 1'], task: { play: 'drinking-horn', room: 1 } },
    { says: tr('The coins are the stake, which the winner gets from the loser. If you like your chances, raise it: press the coins, and it doubles as soon as the hour ends. There’s no real money on the table tonight.'), at: ['stake'], task: 'raise' },
    { says: tr('When a match looks lost, you can leave through the door. You then lose the stake as it stands, and not what it would have become. Only in an hour you raised in do you have to stay, unless they raise after you. So end the hour.'), at: ['door', 'watch'], task: 'end' },
  ],
  [
    { says: tr('The last hour. As soon as it ends the stake doubles once more. Then the cards are revealed, and every room is counted. If you’ve each won as many rooms, total Power decides.'), at: ['rooms'] },
    { says: tr('These last 6 candles are yours to spend. Play what you like, where you like, and press the watch when you’re done.'), at: ['hand', 'candles', 'watch', 'rooms'], task: 'free' },
  ],
] satisfies Beat[][])[hour - 1] ?? [];
/** What the tutor says while an hour is played out. */
export const watching = (hour: number): string => [
  tr('Both sides lay their cards face down in the rooms, and then turn them over one at a time. Click anywhere if it’s too slow for you.'),
  tr('You go first, so he’s turned over while you’re still ahead.'),
  tr('Your cards are turned over in the order you played them.'),
  tr('Keep an eye on the bear when the hour ends.'),
  tr('They go first this time.'),
  tr('And that’s the night. Let’s see who won.'),
][hour - 1];

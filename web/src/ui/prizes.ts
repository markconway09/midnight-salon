import { type Draft, DRAFT_PAY, GOAL } from '../engine/draft';
import type { Museum } from './meta';

/**
 * What you win in a draft: things for the table you play at, walls to play in front of, card backs and pointers for your mouse. They can't be bought, and which one you get is chance.
 * Halls belong to the cities your museum moves to. They used to be prizes too, and whoever won one then still has it.
 * The pictures are cut from photographs and paintings of the originals by tools/table-art.mjs, tools/rooms.mjs, tools/walls.mjs and tools/ui-art.mjs.
 */
export type Place = 'candle' | 'watch' | 'cloth' | 'wall' | 'hall' | 'back' | 'pointer';
export interface Prize { id: string; place: Place; name: string; made: string; rare?: boolean; does?: string }
export const PRIZES: Prize[] = [
  { id: 'rococo', place: 'candle', name: 'Rococo candlestick', made: 'Gilt metal, about 1740' },
  { id: 'enamel', place: 'candle', name: 'Enamel candlestick', made: 'Painted copper, about 1565' },
  { id: 'gothic', place: 'candle', name: 'Altar candlestick', made: 'Gilded wood, late 1400s' },
  { id: 'rhodonite', place: 'watch', name: 'Diamond clock', made: 'Fabergé, about 1910' },
  { id: 'nephrite', place: 'watch', name: 'Rose clock', made: 'Fabergé, about 1910' },
  { id: 'pomegranate', place: 'cloth', name: 'Pomegranate velvet', made: 'Silk and gold, late 1400s' },
  { id: 'garden', place: 'cloth', name: 'Garden velvet', made: 'Silk and gold, late 1400s' },
  { id: 'discs', place: 'cloth', name: 'Velvet with gold discs', made: 'Silk and gold, late 1200s' },
  { id: 'blue-salon', place: 'wall', name: 'Blue salon', made: 'Vienna, about 1770' },
  { id: 'painted-flowers', place: 'wall', name: 'Painted flowers', made: 'Virginia, 1700s' },
  { id: 'carved-oak', place: 'wall', name: 'Carved oak', made: 'Great Yarmouth, about 1600' },
  { id: 'entrance-hall', place: 'wall', name: 'Old entrance hall', made: 'Photo by Sergej Majboroda' },
  { id: 'back-1', place: 'back', name: 'Green silk', made: 'Woven silk, about 1590' },
  { id: 'back-2', place: 'back', name: 'Crimson silk', made: 'Woven silk, 1500s' },
  { id: 'back-3', place: 'back', name: 'Snakeshead cotton', made: 'William Morris, 1876' },
  { id: 'back-4', place: 'back', name: 'Strawberry Thief', made: 'William Morris, 1883' },
  { id: 'back-5', place: 'back', name: 'Lacquered binding', made: 'Book cover, 1700s' },
  { id: 'back-6', place: 'back', name: 'Peacock wallpaper', made: 'Printed paper, 1896' },
  { id: 'back-7', place: 'back', name: 'Owl wallpaper', made: 'Printed paper, about 1880' },
  { id: 'back-8', place: 'back', name: 'Crescent velvet', made: 'Silk and gold, about 1550' },
  { id: 'back-9', place: 'back', name: 'Dragon silk', made: 'Woven silk, 1800s' },
  { id: 'back-10', place: 'back', name: 'Flying bats', made: 'Paper stencil, about 1800' },
  { id: 'dagger', place: 'pointer', name: 'Dagger', made: 'Steel, about 1650' },
  { id: 'katar', place: 'pointer', name: 'Punch dagger', made: 'Steel and gold, 1700s' },
  { id: 'pin', place: 'pointer', name: 'Ruby-red pin', made: 'Gold and glass, about 500 BC' },
  { id: 'brush', place: 'pointer', name: 'Bamboo paintbrush', made: 'Carved bamboo, about 1600', rare: true, does: 'Hold the left mouse button to paint.' },
  { id: 'moran', place: 'pointer', name: 'Red paintbrush', made: 'Thomas Moran’s own, about 1900', rare: true, does: 'Hold the left mouse button to paint.' },
];
/** The hall of each city, in the order of CITIES in idle.ts. */
export const HALLS: Prize[] = [
  { id: 'hall-0', place: 'hall', name: 'Balcony Room', made: 'Berlin, painted in 1845' },
  { id: 'hall-1', place: 'hall', name: 'Collector’s cabinet', made: 'Antwerp, painted in 1619' },
  { id: 'hall-2', place: 'hall', name: 'Brentano’s gallery', made: 'Amsterdam, about 1795' },
  { id: 'hall-3', place: 'hall', name: 'Pitti Palace', made: 'Florence, about 1870' },
  { id: 'hall-4', place: 'hall', name: 'National Gallery', made: 'London, painted in 1886' },
  { id: 'hall-5', place: 'hall', name: 'Imagined palace', made: 'Rome, painted in 1757' },
];
const ALL = [...PRIZES, ...HALLS];
/** What everybody has before they've won anything. */
const FIRST: Record<Place, [string, string]> = {
  candle: ['candle', 'Brass candlestick'], watch: ['watch', 'Pearl watch'], cloth: ['velvet', 'Plain velvet'], wall: ['gilded', 'Gilded panelling'], hall: ['', ''], back: ['back-0', 'Kennet cotton'], pointer: ['pointer', 'Watch hand'],
};
export const PLACES: [Place, string][] = [['candle', 'Candlestick'], ['watch', 'Clock'], ['cloth', 'Tray cloth'], ['wall', 'Wall'], ['hall', 'Hall'], ['back', 'Card back'], ['pointer', 'Pointer']];
/** How the prizes are laid out in the cabinet, and in the draft without the halls. */
export const SHELVES: [string, Place[]][] = [['Table', ['candle', 'watch', 'cloth']], ['Walls', ['wall']], ['Halls', ['hall']], ['Card backs', ['back']], ['Pointers', ['pointer']]];
/** Paid instead of a prize once you own them all, in florins. */
export const SPARE = 15;

/** Rooted, because the stylesheet resolves these, and in the built game it has a folder of its own. */
export const pictureOf = (place: Place, id: string, city = 0): string => {
  if (place === 'pointer' && !id) return '/ui/pointer-2x.png';
  if (place === 'hall' && !id) id = `hall-${city}`;
  const name = !id ? FIRST[place][0] : ['wall', 'hall', 'back'].includes(place) ? id : `${place}-${id}`;
  return `/ui/${place === 'hall' ? `rooms/${name}-small` : place === 'wall' ? `walls/${name}-small` : name}.webp`;
};
/** The wall behind your matches, in full. The stylesheet knows how wide each one is, by the id in `data-wall`. */
export const wallOf = (m: Museum) => `/ui/walls/${m.table.wall || FIRST.wall[0]}.webp`;
/** The pictures each brush takes its paint from. Van Gogh and Monet for the bamboo one. The other one likes red, and looks for the reddest spot it can reach before it touches down. */
export const BRUSHES: Record<string, { jars: string[]; red?: boolean }> = {
  brush: { jars: ['sunflowers', 'room.starry-village', 'reaper', 'room.almond-orchard', 'postman', 'sower', 'room.lily-pond', 'room.field-of-crows'] },
  moran: { jars: ['collector', 'room.smoking-summit', 'love-and-pain', 'room.erupting-mountain', 'wild-strawberries', 'rose-banquet', 'sisyphus'], red: true },
};
export const isBrush = (pointer: string): boolean => pointer in BRUSHES;
/** Where the tip of each pointer is in its picture, as tools/table-art.mjs prints it. */
const TIPS: Record<string, [number, number]> = { '': [6, 2], dagger: [2, 3], katar: [2, 2], pin: [3, 3], brush: [3, 3], moran: [4, 2] };
/** A pointer for the stylesheet, plain or lit up over something you can use. */
export function pointerOf(id: string, lit: boolean): string {
  const file = `/ui/pointer${id && `-${id}`}${lit ? '-lit' : ''}`, [x, y] = TIPS[id] ?? TIPS[''];
  return `image-set(url('${file}.png') 1x, url('${file}-2x.png') 2x) ${x} ${y}, ${lit ? 'pointer' : 'default'}`;
}
/** The hall your paintings hang in: the city's own, unless you chose another one. */
export const hallNow = (m: Museum) => m.table.hall || `hall-${m.city}`;
export const hallOf = (m: Museum) => `/ui/rooms/${hallNow(m)}.webp`;
/** Everything that could be in one place, starting with what everybody has. There's a hall for every city, so nothing comes before those. */
export const thingsFor = (place: Place): { id: string; name: string; made?: string; rare?: boolean; does?: string }[] => [...(place === 'hall' ? [] : [{ id: '', name: FIRST[place][1] }]), ...ALL.filter((p) => p.place === place)];
export const wonAll = (m: Museum) => PRIZES.every((p) => m.prizes.includes(p.id));
/** How many of the draft's prizes you have. */
export const prizesWon = (m: Museum) => PRIZES.filter((p) => m.prizes.includes(p.id)).length;
/** The halls you can hang your paintings in: the city's own, those of the cities before it, and any you won when they were prizes. */
export const hasHall = (m: Museum, id: string) => m.prizes.includes(id) || HALLS.findIndex((x) => x.id === id) <= m.city;

/** A draft is over: say what it pays in florins, and whether there's a prize to choose. */
export function settleDraft(d: Draft, m: Museum): number {
  if (d.over) return 0;
  d.over = true;
  const won = d.wins >= GOAL;
  d.due = won && !wonAll(m);
  return d.wins * DRAFT_PAY + (won && !d.due ? SPARE : 0);
}
/** A rare prize is this much less likely than another one. */
const RARE = 1 / 3;
/** Draw one of the prizes you don't have yet, by chance, and put it to use at once. */
export function award(m: Museum, rnd = Math.random): Prize | undefined {
  const left = PRIZES.filter((p) => !m.prizes.includes(p.id)), odds = left.map((p) => (p.rare ? RARE : 1));
  let at = rnd() * odds.reduce((a, b) => a + b, 0);
  const p = left.find((_, i) => (at -= odds[i]) < 0) ?? left.at(-1);
  if (p) { m.prizes.push(p.id); m.table[p.place] = p.id; }
  return p;
}
/** Museums used to have levels, one for each of these numbers of paintings, and a level opened a hall and a card back. Those are prizes now, and whatever a museum had opened counts as won. */
const LEVELS = [4, 10, 20, 40, 80];
export function closeLevels(m: Museum & { owned?: object; wall?: number; hall?: number; back?: number }): void {
  if (m.wall === undefined && m.hall === undefined && m.back === undefined) return;
  const n = Object.keys(m.owned ?? {}).length, best = LEVELS.filter((at) => n >= at).length;
  for (let i = 1; i <= best; i++) m.prizes.push(`hall-${i}`, `back-${i}`);
  // Before there were halls, a museum had the colour of its walls, and moves straight into the best hall it has.
  const hall = m.wall === undefined && m.hall !== undefined ? Math.min(m.hall, best) : best, back = Math.min(m.back ?? 0, best);
  m.table.hall = hall > 0 ? `hall-${hall}` : ''; m.table.back = back > 0 ? `back-${back}` : '';
  delete m.wall; delete m.hall; delete m.back;
}
/** Forget prizes that no longer exist, and anything in use that was never won. */
export function tidyTable(m: Museum): void {
  m.prizes = [...new Set(m.prizes)].filter((id) => ALL.some((p) => p.id === id));
  for (const [place] of PLACES) if (m.table[place] && !ALL.some((p) => p.id === m.table[place] && p.place === place && (place === 'hall' ? hasHall(m, p.id) : m.prizes.includes(p.id)))) m.table[place] = '';
}

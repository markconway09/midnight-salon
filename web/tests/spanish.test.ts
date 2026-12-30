import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ARCANA, CARDS, WISHES } from '../src/engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../src/engine/decks';
import { ENHANCEMENTS } from '../src/engine/draft';
import { HOUSE } from '../src/engine/house';
import { DARK_ROOM, ROOMS } from '../src/engine/rooms';
import { ARCANA_ES, CARDS_ES, WISHES_ES } from '../src/es/cards';
import { ARCHETYPES_ES, DECKS_ES, ENHANCEMENTS_ES, HOUSE_ES } from '../src/es/decks';
import { ROOMS_ES } from '../src/es/rooms';
import { WORDS } from '../src/es/words';
import { tr, trn } from '../src/lang';
import { RULES } from '../src/net/protocol';
import { KEYWORDS } from '../src/ui/keywords';
import { setLanguage } from '../src/ui/language';
import { CHOICES, LEVELS, PARTS } from '../src/ui/looks';
import { ORDERS } from '../src/ui/order';
import { CITIES } from '../src/ui/idle';
import { HALLS, PLACES, PRIZES, SHELVES } from '../src/ui/prizes';
import { meetRival, rivalOf } from '../src/ui/rivals';
import { TRACKS } from '../src/ui/sound';
import { tagName, TAGS } from '../src/ui/tags';

// Some of the tables live in files that listen to the page as soon as they load.
vi.hoisted(() => {
  const listen = { addEventListener: () => {}, removeEventListener: () => {} };
  Object.assign(globalThis, listen, { document: { ...listen, documentElement: { lang: '', classList: { toggle: () => {} } } }, matchMedia: () => ({ matches: false, ...listen }), localStorage: { getItem: () => null, setItem: () => {} } });
});
afterEach(() => { setLanguage('en'); });

/** The numbers in a text, in order of size. Words like “two” are left to the translator. */
const numbers = (s: string) => (s.match(/[+−-]?\d+/g) ?? []).sort().join(' ');
const places = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(' ');

/** Every text in the source that gets translated while the game runs. */
function keys(): Map<string, string> {
  const out = new Map<string, string>(), at: Record<string, number[]> = { tr: [0], trn: [1, 2], woven: [0], say: [2] };
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'es' ? [] : files(`${d}/${e.name}`)) : e.name.endsWith('.ts') ? [`${d}/${e.name}`] : []));
  for (const file of files('src')) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?<![\w.$])(trn?|woven|say)\(/g)) {
      let depth = 0, arg = 0;
      for (let i = m.index + m[0].length; i < src.length; i++) {
        const c = src[i];
        if (c === "'") {
          let j = i + 1, s = '';
          for (; src[j] !== "'"; j++) { if (src[j] === '\\') j++; s += src[j]; }
          if (!depth && at[m[1]].includes(arg) && !/[=!]==\s*$/.test(src.slice(0, i))) out.set(s, file);
          i = j;
        } else if (c === '`') { do { i++; if (src[i] === '\\') i += 2; } while (src[i] !== '`'); }
        else if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) { if (!depth--) break; }
        else if (c === ',' && !depth) arg++;
      }
    }
  }
  return out;
}

describe('the Spanish texts', () => {
  it('has every card, room, deck and rule, with the same numbers', () => {
    const wrong: string[] = [];
    const check = (what: string, id: string, en: string[], es?: readonly string[]) => {
      if (!es) { wrong.push(`${what} ${id}: missing`); return; }
      if (!es[0]) wrong.push(`${what} ${id}: no name`);
      en.forEach((t, i) => { if (!t !== !es[i] || numbers(t) !== numbers(es[i] ?? '')) wrong.push(`${what} ${id}: “${t}” / “${es[i]}”`); });
    };
    for (const c of Object.values(CARDS)) check('card', c.id, [c.name, c.text], CARDS_ES[c.id]);
    for (const r of [...Object.values(ROOMS), DARK_ROOM]) check('room', r.id, [r.name, r.text], ROOMS_ES[r.id]);
    for (const [id, a] of Object.entries(ARCANA)) check('tarot', id, [a.name, a.text], ARCANA_ES[id]);
    for (const [id, w] of Object.entries(WISHES)) check('wish', id, [w.name, w.text], WISHES_ES[id]);
    for (const r of Object.values(HOUSE)) check('house rule', r.id, [r.name, r.text], HOUSE_ES[r.id]);
    for (const e of Object.values(ENHANCEMENTS)) check('enhancement', e.id, [e.name, e.text], ENHANCEMENTS_ES[e.id]);
    for (const [k, t] of Object.entries(ARCHETYPES)) check('archetype', k, [t], ARCHETYPES_ES[k] ? [ARCHETYPES_ES[k]] : undefined);
    for (const d of STARTER_DECKS) if (!DECKS_ES[d.id]?.[0] || !DECKS_ES[d.id][1]) wrong.push(`deck ${d.id}: missing`);
    expect(wrong).toEqual([]);
  });

  it('has nothing for things that don’t exist any more, and no name twice', () => {
    expect(Object.keys(CARDS_ES).filter((id) => !CARDS[id])).toEqual([]);
    expect(Object.keys(ROOMS_ES).filter((id) => id !== DARK_ROOM.id && !ROOMS[id])).toEqual([]);
    expect(Object.keys(DECKS_ES).filter((id) => !STARTER_DECKS.some((d) => d.id === id))).toEqual([]);
    const names = Object.values(CARDS).filter((c) => !c.token).map((c) => CARDS_ES[c.id]?.[0]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    const decks = Object.values(DECKS_ES).map(([n]) => n);
    expect(decks.filter((n, i) => decks.indexOf(n) !== i)).toEqual([]);
  });

  it('has every text on the screens, with the same {places}', () => {
    const all = keys(), wrong: string[] = [];
    const tables: [string, string[]][] = [
      ['keywords', Object.entries(KEYWORDS).flatMap(([k, x]) => [k, x.says])],
      ['looks', [...LEVELS.map((l) => l.name), ...Object.values(CHOICES).flat().map((c) => c.name), ...PARTS.flatMap(([, a, b]) => [a, b])]],
      ['prizes', [...[...PRIZES, ...HALLS].flatMap((p) => [p.name, p.made, p.does ?? '']), ...PLACES.map(([, n]) => n), ...SHELVES.map(([n]) => n), 'Brass candlestick', 'Pearl watch', 'Plain velvet', 'Kennet cotton', 'Watch hand']],
      ['cities', CITIES.map((c) => c.name)],
      ['music', Object.values(TRACKS).flatMap((t) => [t.title, t.player ?? ''])],
      ['archetypes', TAGS.map((t) => tagName(t))],
      ['orders', ORDERS.map(([, label]) => label)],
      ['store', ['Your own deck.', 'Kept from a draft.', 'My museum']],
    ];
    for (const [where, texts] of tables) for (const t of texts) if (t) all.set(t, where);
    expect(all.size).toBeGreaterThan(600);
    for (const [en, where] of all) {
      if (!/[A-Za-z]/.test(en)) continue;
      const es = WORDS[en];
      if (es === undefined) wrong.push(`${where}: ${en}`);
      // “1 card” may leave the number out where Spanish has a word for it.
      else if (places(en) !== places(es) && places(en).replace(/\{n\} ?/, '').trim() !== places(es)) wrong.push(`${where}: ${en} / ${es}`);
    }
    expect(wrong).toEqual([]);
  });
});

describe('changing the language', () => {
  it('puts every text into Spanish and back again', () => {
    const before = JSON.stringify([CARDS, ROOMS, ARCANA, WISHES, STARTER_DECKS, HOUSE, ENHANCEMENTS, ARCHETYPES]);
    setLanguage('es');
    expect(CARDS['flea-wraith'].name).toBe(CARDS_ES['flea-wraith'][0]);
    expect(tr('Hour {n}', { n: 3 })).toBe('Hora 3');
    expect(tr('Cost#noun')).toBe('Coste');
    expect(trn(1, '{n} card', '{n} cards')).toBe('1 carta');
    setLanguage('en');
    expect(JSON.stringify([CARDS, ROOMS, ARCANA, WISHES, STARTER_DECKS, HOUSE, ENHANCEMENTS, ARCHETYPES])).toBe(before);
    expect(tr('Cost#noun')).toBe('Cost');
  });
  it('doesn’t change what two games compare before an online match', () => {
    const was = RULES;
    setLanguage('es');
    expect(RULES).toBe(was);
  });
});

describe('the painters you play against', () => {
  it('gives every ready-made deck one of its own, with a portrait from that deck', () => {
    const all = STARTER_DECKS.map((d) => rivalOf(d)!);
    expect(all.every(Boolean)).toBe(true);
    expect(new Set(all.map((r) => r.name)).size).toBe(STARTER_DECKS.length);
    for (const r of all) expect(r.deck.cards, r.name).toContain(r.face);
    // The bookcase shows a small picture of each. A missing one means tools/covers.mjs has to run again.
    expect(readdirSync(new URL('../public/ui/covers/', import.meta.url)).sort()).toEqual(all.map((r) => `${r.face}.webp`).sort());
  });
  it('never brings your own deck, or the same painter twice in a row', () => {
    let last = '';
    for (let i = 0; i < 200; i++) {
      const r = meetRival('embers');
      expect(r.deck.id).not.toBe('embers');
      expect(r.name).not.toBe(last);
      last = r.name;
    }
  });
});

import { CARDS, printedOn } from './cards';
import { Game } from './game';
import { type Card, type Intent, type Side, type State, other } from './types';

export type Level = 'visitor' | 'critic' | 'curator';

const TUNING: Record<Level, { beam: number; depth: number; noise: number; samples: number }> = {
  visitor: { beam: 1, depth: 3, noise: 0.34, samples: 1 },
  critic: { beam: 4, depth: 4, noise: 0.05, samples: 1 },
  curator: { beam: 10, depth: 6, noise: 0, samples: 6 },
};

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** Chance of winning at least two of three rooms, judged from the table as it stands. */
export function winChance(g: Game, side: Side): number {
  const left = Math.max(0, g.dawn - g.s.hour + Number(g.s.still === 'next'));
  const spread = g.s.result ? 0.4 : 1.6 + left * 1.5;
  const totals = g.totals(), ace = g.trump();
  // Cards that stay face down until the end count for what they'll be worth then. Nobody knows what the other side is hiding.
  if (!g.s.result) for (const x of g.s.held) { const c = g.find(x.uid); if (c?.veiled && c.room >= 0) totals[c.room][c.owner] += c.def === 'hidden' ? 5 : g.raw(c); }
  const p = totals.map((t, r) => {
    const claim = g.claim(r);
    return claim === null ? sigmoid((t[side] - t[other(side)] + (ace ? (ace.owner === side ? 0.5 : -0.5) : 0)) / spread) : claim === side ? 1 - 0.02 * left : 0.02 * left;
  });
  const [a, b, c] = p;
  const two = a * b * (1 - c) + a * c * (1 - b) + b * c * (1 - a) + a * b * c;
  const diff = totals.reduce((n, t) => n + t[side] - t[other(side)], 0);
  return two * 0.96 + sigmoid(diff / 12) * 0.04;
}

/** Value of a position once this hour's plan has played out. */
function score(g: Game, side: Side): number {
  const r = g.s.result;
  const chance = winChance(g, side);
  // It can't see what the other side is about to play, and a room that doesn't go by Power can't be lost to it.
  const sure = r ? 0.12 * [0, 1, 2].filter((x) => g.claim(x) === side).length : 0;
  if (r) return sure + (r.winner === side ? 1 + chance * 0.01 : r.winner === null ? 0.45 : chance * 0.3);
  const me = g.player(side), foe = g.player(other(side));
  const left = g.dawn - g.s.hour + 1 + Number(g.s.still === 'next');
  let v = chance;
  // Things that will turn into Power later on.
  v += 0.03 * Math.min(me.candles - g.s.hour, 3) + 0.028 * me.bonus * left + 0.02 * me.finale;
  v += 0.006 * me.hand.length;
  for (const c of me.hand) if (!g.def(c).handStart) v += 0.007 * (g.raw(c) - printedOn(c)[1]) - 0.02 * (c.cost + c.costMod - printedOn(c)[0]);
  // A strong, cheap card that another card made is worth having.
  for (const c of me.hand) if (CARDS[c.def].token) v += 0.007 * Math.max(0, g.raw(c) - g.costOf(c));
  for (const c of g.table(side)) if (g.def(c).hour && c.def !== 'bubble-blower') v += 0.012 * left;
  if (me.hand.some((c) => c.def === 'prima-ballerina')) v += 0.015 * me.stats.returned;
  for (const c of g.table(side)) if (g.def(c).start) v += 0.012 * left;
  if (foe.taxHour === g.turn) v += 0.03;
  if (left > 0) for (const w of me.vows) if (w.what === 'three') v += me.hand.some((c) => g.isSketch(c)) ? 0.03 : 0; else if (w.what !== 'stone' && w.what !== 'burn') v += 0.004 * (Number(w.what) || 3);
  for (const c of g.table(side)) {
    const d = g.def(c);
    if (['puck', 'proteus', 'fifth-seal', 'ground-spider', 'benkei', 'scheherazade'].includes(c.def)) v += 0.01 * left;
    if (d.touch && !c.touched) v += 0.001 * left;
    if (d.commission && !c.done) v += 0.004 * left + (0.04 * c.progress) / d.commission.goal;
  }
  // A card in somebody's care is on its way to the table for nothing.
  if (left > 1) for (const c of me.cradle) v += 0.012 * Math.max(0, g.raw(c));
  // A card that has just moved is what one like this waits for.
  if (left > 0 && g.s.wake?.before && me.hand.some((c) => g.def(c).needsWake)) v += 0.02 + (me.candles >= 5 ? 0.05 : 0);
  // Twice the florins are only worth something to whoever is likely to win them.
  if (me.fortune) v += 0.05 * chance;
  // A good card in the lost pile is worth something while there's still a way to Exhume it.
  const digs = me.hand.filter((c) => g.def(c).digs).length + g.table(side).filter((c) => g.def(c).digs && g.def(c).touch && !c.touched).length;
  if (digs) for (const c of g.graves(side).slice(0, digs)) v += 0.008 * Math.max(0, g.raw(c));
  // The Senses are played for the sake of one card, so they're worth more the more of them there are, as long as that card can still be played.
  const lady = [...me.hand, ...me.deck].find((c) => c.def === 'desire');
  if (lady && left > 0) v += 0.025 * me.senses.length + (me.hand.includes(lady) ? 0.03 + 0.02 * me.senses.length : 0);
  // A Trap that's been laid may still go off, and then it's worth more than its Power.
  if (left > 0) for (const { c } of g.traps()) if (c.owner === side) v += 0.03 + 0.004 * left;
  v += 0.008 * me.calls.filter((x) => x.hour >= g.turn).length;
  for (const room of g.s.rooms) if (room.lock[other(side)] === g.turn) v += 0.03;
  if (left > 0) for (const room of g.s.rooms) if (room.snares.some((x) => x.side !== side)) v += 0.03;
  return v;
}

interface Option { plan: Intent[]; state: Game; value: number }

export interface Decision { intents: Intent[]; raise: boolean; retreat: boolean; chance: number }

/**
 * Plans one hour from a redacted view, so it never sees the other hand, deck or face-down cards.
 * It grows a plan one action at a time, playing each candidate out in a private copy of the rules.
 */
export function decide(view: State, side: Side, level: Level, seed: number): Decision {
  const { beam, depth, noise, samples } = TUNING[level];
  const root = new Game({ ...view, rng: seed >>> 0 }).clone();
  root.shuffle([0]);
  root.s.players[side].deck = root.shuffle(root.s.players[side].deck);

  // Any card that lies face down on the other side since an earlier hour may be a Trap, so walking into that room has to be worth a little more. The Veiled Lady explains some of them.
  const shady = [0, 1, 2].map((r) => root.s.held.filter((x) => { const c = root.find(x.uid); return !!c?.veiled && c.owner === other(side) && c.room === r; }).length * (root.at(r, other(side)).some((c) => root.def(c).display?.veils) ? 0.005 : 0.012));
  const wary = (plan: Intent[]) => (level === 'visitor' ? 0 : plan.reduce((n, i) => n + (i.type === 'play' ? shady[i.room] : 0), 0));

  const judge = (plan: Intent[]): number => {
    let sum = 0;
    for (let k = 0; k < samples; k++) {
      const g = root.clone();
      g.s.rng = (seed + k * 7919) >>> 0;
      g.resolve(side === 0 ? [plan, []] : [[], plan]);
      sum += score(g, side);
    }
    return sum / samples - wary(plan) + (noise ? (root.rnd() - 0.5) * noise : 0);
  };

  const start: Option = { plan: [], state: root, value: judge([]) };
  let best = start;
  // What some cards do depends on which cards come before or after them, so for those the order of the plan matters.
  const ordered = root.s.players[side].hand.some((c) => root.def(c).hushes || root.def(c).pledges || root.def(c).triples || root.def(c).tarot || root.def(c).outlook || root.def(c).display?.veils)
    || root.table(side).some((c) => (root.def(c).pledges || root.def(c).burns) && !root.whyNotTouch(c));
  let frontier = [start];
  for (let d = 0; d < depth && frontier.length; d++) {
    const next: Option[] = [];
    const seen = new Set<string>();
    for (const o of frontier) {
      for (const intent of actions(o.state, side)) {
        const plan = [...o.plan, intent];
        const steps = plan.map((i) => `${i.uid}>${i.type === 'touch' ? 't' : i.room}${i.type === 'play' && i.wish ? i.wish : ''}`);
        const key = (ordered ? steps : steps.sort()).join();
        if (seen.has(key)) continue;
        seen.add(key);
        const state = o.state.clone();
        if (!state.stage(side, intent)) continue;
        next.push({ plan, state, value: judge(plan) });
      }
    }
    next.sort((a, b) => b.value - a.value);
    frontier = next.slice(0, beam);
    // A tiny preference for using candles breaks ties in favour of playing cards.
    if (frontier[0] && frontier[0].value + 0.004 > best.value) best = frontier[0];
  }

  const now = best.plan.length ? best.value : start.value;
  const chance = Math.max(0, Math.min(1, now));
  return { intents: best.plan, chance, ...bet(root, side, level, chance) };
}

function actions(g: Game, side: Side): Intent[] {
  const out: Intent[] = [];
  const seen = new Set<string>();
  for (const c of g.player(side).hand as Card[]) {
    const twin = `${c.def}/${c.dream}/${g.raw(c)}/${g.costOf(c)}`;
    if (seen.has(twin)) continue;
    seen.add(twin);
    for (let r = 0; r < 3; r++) if (!g.whyNotPlay(side, c, r)) {
      const wishes = g.def(c).wishes;
      if (wishes) for (const wish of wishes) out.push({ type: 'play', uid: c.uid, room: r, wish }); else out.push({ type: 'play', uid: c.uid, room: r });
    }
  }
  for (const c of g.table(side)) {
    if (!g.whyNotTouch(c)) out.push({ type: 'touch', uid: c.uid });
    if (!g.canMoveAtAll(c)) continue;
    for (let r = 0; r < 3; r++) if (!g.whyNotMove(c, r)) out.push({ type: 'move', uid: c.uid, room: r });
  }
  return out;
}

function bet(g: Game, side: Side, level: Level, chance: number): { raise: boolean; retreat: boolean } {
  const { hour, stake, pending, players } = g.s;
  const risk = stake * 2 ** pending;
  const nerve = level === 'visitor' ? 0.35 : 0.7;
  const wantsStakes = [...g.player(side).hand, ...g.table(side)].some((c) => c.def === 'insolent-letter' || c.def === 'cardsharp' || c.def === 'medal-man');
  const raise = !players[side].raised && hour >= 2
    && ((hour >= 4 && chance > 0.78 && g.rnd() < nerve) || (hour >= 3 && wantsStakes && chance > 0.5));
  const floor = hour >= g.dawn ? 0.16 : hour >= 4 ? 0.12 : 0;
  const retreat = level !== 'visitor' && !raise && risk >= 2 && chance < floor && g.rnd() < 0.75;
  return { raise, retreat };
}

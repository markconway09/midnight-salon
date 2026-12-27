import { type GameEvent, type Intent, type Side } from '../engine/types';
import { unpack } from './pack';
import { BEAT, type FoeIs, type Guest, type Refusal, RULES, type ToPlayer, type ToServer } from './protocol';

/** What a link passes on: what the server says, with the events ready to play, and how the connection itself is doing. */
export type Heard =
  | { t: 'room'; foe: Guest | null }
  | { t: 'turn'; n: number; opening: boolean; events: GameEvent[] }
  | { t: 'sync'; n: number; events: GameEvent[] }
  | { t: 'aside'; events: GameEvent[] }
  /** Your turn is yours again. */
  | { t: 'back' }
  | { t: 'clock'; left: number | null; foe: FoeIs }
  /** The connection is gone, or it's back. */
  | { t: 'line'; up: boolean }
  /** It's over: the server won't have you, or can't be reached at all. */
  | { t: 'no'; why: Refusal | 'offline' };

/** Who you are to the server. The key is made up for each code, and is all that proves a seat is yours. */
export interface Me { key: string; name: string; deck: string[] }
export const newKey = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');

/** Without an answer for this long, the connection is dead whatever it says. */
const SILENT = 12_000;
const AGAIN = [250, 1000, 2000, 3000];

/**
 * A connection to the match server for one code. It comes back by itself when it drops, asks for what it missed,
 * and sends your turn again if it isn't sure that arrived.
 */
export class Link {
  side: Side = 0;
  foe: Guest | null = null;
  hear: (m: Heard) => void = () => {};
  private ws: WebSocket | null = null;
  private up = false;
  private closed = false;
  private tries = 0;
  private heard = 0;
  private asked = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  /** What the server may not know yet. */
  private mine: { seen: number; turn: { n: number; intents: Intent[] } | null } = { seen: -1, turn: null };

  /** With no code the server makes one up. `have` is -1 for somebody who has only just started the game again. */
  constructor(private server: string, readonly me: Me, public code = '', private have = 0) { this.call(); }

  private call(): void {
    if (this.closed) return;
    let ws: WebSocket;
    try { ws = new WebSocket(`${this.server}/${this.code || 'new'}`); } catch { this.dropped(null); return; }
    this.ws = ws; this.heard = Date.now();
    ws.onopen = () => { this.heard = Date.now(); ws.send(JSON.stringify({ t: 'hello', rules: RULES, ...this.me, have: this.have } satisfies ToServer)); };
    ws.onmessage = (e) => { if (ws === this.ws) { this.heard = Date.now(); if (e.data !== 'pong') this.read(JSON.parse(String(e.data)) as ToPlayer); } };
    ws.onclose = ws.onerror = () => this.dropped(ws);
  }

  private dropped(ws: WebSocket | null): void {
    if (this.closed || ws !== this.ws) return;
    this.ws = null;
    if (this.up) { this.up = false; this.hear({ t: 'line', up: false }); }
    // Without a code there's nothing to come back to, so there's no point in going on for long.
    if (!this.code && this.tries >= 2) { this.end('offline'); return; }
    this.retry = setTimeout(() => this.call(), AGAIN[Math.min(this.tries++, AGAIN.length - 1)]);
  }
  private end(why: Refusal | 'offline'): void { this.close(); this.hear({ t: 'no', why }); }

  private read(m: ToPlayer): void {
    switch (m.t) {
      case 'no': this.end(m.why); return;
      case 'room':
        this.code = m.code; this.side = m.side; this.foe = m.foe; this.tries = 0;
        if (!this.up) {
          this.up = true; this.hear({ t: 'line', up: true });
          if (this.mine.seen === this.have) this.send({ t: 'seen', n: this.have });
          if (this.mine.turn?.n === this.have) this.send({ t: 'turn', ...this.mine.turn });
        }
        this.hear({ t: 'room', foe: m.foe }); return;
      case 'turn': if (m.n > this.have || m.opening) { this.have = m.n; this.hear({ ...m, events: unpack(m.events) }); } return;
      case 'sync': {
        const events = unpack(m.events), missed = m.n !== this.have;
        this.have = m.n;
        this.hear(missed ? { t: 'sync', n: m.n, events } : { t: 'aside', events }); return;
      }
      case 'aside': this.hear({ t: 'aside', events: unpack(m.events) }); return;
      // It may be about an hour that's over by now, when the connection went down in between.
      case 'back': if (m.n === this.have && this.mine.turn) { this.mine.turn = null; this.hear({ t: 'back' }); } return;
      case 'clock': this.hear(m);
    }
  }

  /** Call this about once a second. */
  beat(): void {
    if (this.closed || !this.ws) return;
    const now = Date.now();
    if (now - this.heard > SILENT) { const ws = this.ws; this.dropped(ws); ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null; ws.close(); return; }
    if (this.up && now - this.asked >= BEAT) { this.asked = now; this.raw('ping'); }
  }

  private raw(text: string): boolean { if (this.ws?.readyState !== 1) return false; this.ws.send(text); return true; }
  private send(m: ToServer): boolean { return this.up && this.raw(JSON.stringify(m)); }

  get online(): boolean { return this.up; }
  /** Nothing more will come from this one. */
  get dead(): boolean { return this.closed; }
  ready(deck: string[]): boolean { this.me.deck = deck; return this.send({ t: 'ready', deck }); }
  /** Not ready any more. */
  wait(): boolean { return this.send({ t: 'wait' }); }
  seen(): void { this.mine.seen = this.have; this.send({ t: 'seen', n: this.have }); }
  turn(intents: Intent[]): void { this.mine.turn = { n: this.have, intents }; this.send({ t: 'turn', n: this.have, intents }); }
  /** Ask for your turn back. Until the server agrees it stays sent, so the two of you can never disagree about it. */
  undo(): boolean { return this.mine.turn?.n === this.have && this.send({ t: 'undo', n: this.have }); }
  raise(): boolean { return this.send({ t: 'raise' }); }
  retreat(): boolean { return this.send({ t: 'retreat' }); }
  /** Give the seat up for good. */
  leave(): void { this.send({ t: 'leave' }); this.close(); }
  private close(): void {
    this.closed = true; this.up = false; clearTimeout(this.retry);
    const ws = this.ws; this.ws = null;
    if (ws) { ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null; ws.close(); }
  }
}

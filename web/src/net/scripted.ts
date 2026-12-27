import { Game, type Setup } from '../engine/game';
import type { GameEvent, Intent, Side } from '../engine/types';
import { log } from './backend';
import { redact } from './pack';
import type { Table, Turn } from './table';

/** A match in which the cards come in a fixed order and the other side's turns are written down. */
export class ScriptedTable implements Table {
  readonly side: Side = 0;
  onAside: Table['onAside'] = null;
  private game: Game;
  constructor(setup: Setup, private turn: (g: Game) => Intent[], readonly opponent: string) {
    this.game = Game.create(setup, true);
    log('The tutorial match begins.');
  }
  private take(): GameEvent[] { return redact(this.game.takeEvents(), this.side); }
  async begin(): Promise<GameEvent[]> { return this.take(); }
  async submit({ intents }: Turn): Promise<GameEvent[]> { this.game.resolve([intents, this.turn(this.game)]); return this.take(); }
  async raise(): Promise<GameEvent[]> { this.game.raise(this.side); return this.take(); }
  async retreat(): Promise<GameEvent[]> { this.game.retreat(this.side); return this.take(); }
  close(): void { if (!this.game.s.result) log('The tutorial match was left before its end.'); }
}

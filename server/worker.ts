import { DurableObject } from 'cloudflare:workers';
import { newCode, readCode, readMessage, type ToPlayer } from '../web/src/net/protocol';
import { Referee, type Room } from '../web/src/net/referee';
import type { Side } from '../web/src/engine/types';

// The match server. Everybody with the same code is sent to the same Match, which holds the only copy of the game that knows both hands.
// The rules and the clock are in web/src, shared with the game itself. This file only connects them to Cloudflare.

interface Env { MATCH: DurableObjectNamespace<Match> }

/** Which seat a connection belongs to, once it has said hello. */
interface Tag { side?: Side; since: number }

/** A player who hasn't been heard for this long has lost the connection, even if nobody has said so. */
const SILENT = 16_000;
/** More messages than anyone could send by playing. */
const FLOOD = 60;

export class Match extends DurableObject<Env> {
  private referee: Referee | null = null;
  private counts = new WeakMap<WebSocket, { n: number; since: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answers without waking this object up, which is what keeps a match cheap.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const kept = await ctx.storage.get<string>('room');
      if (kept) this.use(JSON.parse(kept) as Room);
    });
  }

  private use(room: Room): void { this.referee = new Referee(room, (side, m) => { for (const ws of this.at(side)) this.send(ws, m); }); }
  private tag(ws: WebSocket): Tag { return (ws.deserializeAttachment() as Tag | null) ?? { since: 0 }; }
  private at(side: Side): WebSocket[] { return this.ctx.getWebSockets().filter((ws) => this.tag(ws).side === side); }
  private send(ws: WebSocket, m: ToPlayer): void { try { ws.send(JSON.stringify(m)); } catch { /* It has just closed. That's dealt with when it says so. */ } }
  private hangUp(ws: WebSocket, code: number, why: string): void {
    ws.serializeAttachment({ since: 0 } satisfies Tag);
    try { ws.close(code, why); } catch { /* Already closed. */ }
  }

  /** Save what has changed, and be back when the referee wants to look at the clock. */
  private async keep(): Promise<void> {
    const r = this.referee;
    if (!r) return;
    if (r.closed) {
      this.referee = null;
      for (const ws of this.ctx.getWebSockets()) this.hangUp(ws, 1000, 'closed');
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    await Promise.all([this.ctx.storage.put('room', JSON.stringify(r.room)), this.ctx.storage.setAlarm(r.next)]);
  }

  /** Take a code that nobody is using. */
  async open(code: string): Promise<boolean> {
    if (this.referee) return false;
    this.use(Referee.open(code, Date.now()));
    await this.keep();
    return true;
  }

  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ since: Date.now() } satisfies Tag);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const now = Date.now(), count = this.counts.get(ws), m = readMessage(raw);
    if (!count || now - count.since > 10_000) this.counts.set(ws, { n: 1, since: now });
    else if (++count.n > FLOOD) { this.leaving(ws); this.hangUp(ws, 1008, 'too much'); await this.keep(); return; }
    if (!m) return;
    const { side } = this.tag(ws);
    if (m.t === 'hello') {
      if (side !== undefined) return;
      const got = this.referee?.seat(m) ?? 'unknown';
      if (typeof got === 'string') { this.send(ws, { t: 'no', why: got }); this.hangUp(ws, 1000, got); return; }
      // The same player on a new connection. The old one may not have noticed yet that it's dead.
      for (const old of this.at(got)) this.hangUp(old, 1000, 'replaced');
      ws.serializeAttachment({ side: got, since: now } satisfies Tag);
      this.referee!.arrive(got, m.have);
    } else {
      if (side === undefined || !this.referee) return;
      this.referee.hear(side, m);
      if (m.t === 'leave') this.hangUp(ws, 1000, 'left');
    }
    await this.keep();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> { this.leaving(ws); this.hangUp(ws, 1000, 'closed'); await this.keep(); }
  override async webSocketError(ws: WebSocket): Promise<void> { this.leaving(ws); await this.keep(); }
  private leaving(ws: WebSocket): void {
    const { side } = this.tag(ws);
    ws.serializeAttachment({ since: 0 } satisfies Tag);
    if (side !== undefined && !this.at(side).length) this.referee?.gone(side);
  }

  override async alarm(): Promise<void> {
    if (!this.referee) return;
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const { side, since } = this.tag(ws), heard = Math.max(since, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      if (side !== undefined && now - heard > SILENT) { this.leaving(ws); this.hangUp(ws, 1001, 'silent'); }
    }
    this.referee.tick();
    await this.keep();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname.slice(1);
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('This is where Midnight Salon meets for online matches. Open the game to play.\n', { status: path ? 404 : 200 });
    if (path !== 'new') return env.MATCH.getByName(readCode(path) || 'nobody').fetch(request);
    for (let i = 0; i < 6; i++) {
      const code = newCode(), match = env.MATCH.getByName(code);
      if (await match.open(code)) return match.fetch(request);
    }
    return new Response('No code is free', { status: 503 });
  },
};

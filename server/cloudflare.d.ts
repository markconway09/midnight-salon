// The few parts of Cloudflare's own types that worker.ts uses, so checking it doesn't need another package.
declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    fetch?(request: Request): Promise<Response>;
    alarm?(): Promise<void>;
    webSocketMessage?(ws: WebSocket, message: string | ArrayBuffer): Promise<void>;
    webSocketClose?(ws: WebSocket, code: number, reason: string, wasClean: boolean): Promise<void>;
    webSocketError?(ws: WebSocket, error: unknown): Promise<void>;
  }
}
interface WebSocket { serializeAttachment(x: unknown): void; deserializeAttachment(): unknown }
declare class WebSocketPair { 0: WebSocket; 1: WebSocket }
declare class WebSocketRequestResponsePair { constructor(request: string, response: string) }
interface ResponseInit { webSocket?: WebSocket }
interface DurableObjectState {
  storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, x: unknown): Promise<void>; deleteAll(): Promise<void>; setAlarm(at: number): Promise<void>; deleteAlarm(): Promise<void> };
  blockConcurrencyWhile<T>(f: () => Promise<T>): Promise<T>;
  acceptWebSocket(ws: WebSocket): void;
  getWebSockets(): WebSocket[];
  setWebSocketAutoResponse(pair: WebSocketRequestResponsePair): void;
  getWebSocketAutoResponseTimestamp(ws: WebSocket): Date | null;
}
interface DurableObjectNamespace<T> { getByName(name: string): { fetch(request: Request): Promise<Response> } & Pick<T, Exclude<keyof T, 'fetch'>> }

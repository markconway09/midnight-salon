// The technical log. Lines go to whatever is running the game, which keeps them in files:
// the launcher's own window, the launcher's --browser server, or the dev server.

const ipc = (window as unknown as { ipc?: { postMessage(text: string): void } }).ipc;
const two = (n: number, w = 2) => String(n).padStart(w, '0');
const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;

const session = `game-${day(new Date())}`;
let file = session, waiting: string[] = [], timer = 0, deaf = false;

const post = (path: string, body = '') => fetch(`./backend/${path}`, { method: 'POST', headers: { 'X-Salon': '1' }, body, keepalive: body.length < 60000 });

/** Send everything that's waiting. */
export function flush(): void {
  clearTimeout(timer); timer = 0;
  if (!waiting.length) return;
  const text = waiting.join('\n') + '\n', name = file;
  waiting = [];
  if (ipc) ipc.postMessage(`log ${name}\n${text}`);
  else if (!deaf) post(`log/${name}`, text).then((r) => { deaf = !r.ok; }, () => { deaf = true; });
}

export function log(...lines: string[]): void {
  const now = new Date(), stamp = `${clock(now)}.${two(now.getMilliseconds(), 3)} `;
  for (const x of lines) for (const y of x.split('\n')) waiting.push(stamp + y);
  timer ||= window.setTimeout(flush, 400);
}

/** Start a file for a new match. */
export function matchLog(): void {
  const now = new Date();
  flush();
  file = `match-${day(now)}-${clock(now).replaceAll(':', '')}-${two(now.getMilliseconds(), 3)}`;
}
/** Go back to the general log. */
export function sessionLog(): void { if (file !== session) { flush(); file = session; } }

/** Open the folder with the logs in it. Returns where it is, when that's known. */
export async function openLogs(): Promise<string> {
  flush();
  if (ipc) { ipc.postMessage('logs'); return ''; }
  try { const r = await post('open'); return r.ok ? await r.text() : ''; } catch { return ''; }
}

addEventListener('error', (e) => log(`ERROR ${e.message} at ${e.filename}:${e.lineno}:${e.colno}`, ...(e.error?.stack ? [String(e.error.stack)] : [])));
addEventListener('unhandledrejection', (e) => log(`ERROR in a promise: ${String((e.reason as Error)?.stack ?? e.reason)}`));
addEventListener('pagehide', flush);

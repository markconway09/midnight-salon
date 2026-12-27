import { save, store } from './store';

// Full screen. The game's own window does it itself; a browser only does it on request, and only after a click.
const ipc = (window as unknown as { ipc?: { postMessage(text: string): void } }).ipc;

export const isFull = () => (ipc ? store.full : !!document.fullscreenElement);
let heard: (() => void) | null = null;
/** Hear when full screen starts or ends, also by F11 or Escape. */
export function onFull(f: (() => void) | null): void { heard = f; }

export function setFull(on: boolean): void {
  store.full = on; save();
  if (ipc) { ipc.postMessage(on ? 'fullscreen on' : 'fullscreen off'); heard?.(); }
  else if (on) document.documentElement.requestFullscreen?.().catch(() => { store.full = false; save(); heard?.(); });
  else if (document.fullscreenElement) void document.exitFullscreen();
}

/** Start the way it was left. It's off until someone turns it on. */
export function startWindow(): void {
  if (ipc) {
    if (store.full) ipc.postMessage('fullscreen on');
    addEventListener('keydown', (e) => { if (e.key === 'F11') { e.preventDefault(); if (!e.repeat) setFull(!store.full); } });
    return;
  }
  if (store.full) addEventListener('pointerup', () => { if (store.full && !document.fullscreenElement) setFull(true); }, { once: true });
  document.addEventListener('fullscreenchange', () => { store.full = !!document.fullscreenElement; save(); heard?.(); });
}

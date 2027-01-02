import { options } from './options';

/**
 * One step back. Escape, the right mouse button and the arrow beside a screen's name all mean this. A window that's open
 * closes first, and then a panel on the screen itself. After that it's the screen before this one. In the gallery you step back to see all of it, and from there, where there's nowhere further back, to the options.
 * Nothing here ever leaves a match: its screen has no way out to find.
 */
export function stepBack(): boolean {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
  if (open) { open.close(); return true; }
  if (document.querySelector('.curtain')) return false;
  const screen = document.querySelector('#app > :not(.leaving)'), panel = screen?.querySelector<HTMLElement>('.panel > .put-away');
  if (panel) { panel.click(); return true; }
  const out = screen?.querySelector<HTMLAnchorElement>(':scope > .signs > .way-out');
  if (out) out.click(); else if (screen?.matches('.close-by')) location.hash = '#menu'; else if (screen?.matches('.gallery')) options(); else return false;
  return true;
}

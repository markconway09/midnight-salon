import { sound } from './sound';

// What each control sounds like. One listener for the whole page, so a new button only needs a line here if it should sound different.
// A null means the thing already makes its own sound: a card in a match, or anything that opens or shuts a sheet of paper.
const CLICKS: [string, (() => void) | null][] = [
  ['.cubby.lucky', sound.dice], ['.cubby.next', sound.takeBook], ['.cubby:not(.blank), .to-case', null], ['.blank', sound.openBook], ['.book', sound.takeBook], ['.open-desk', sound.openBook], ['.shut-desk', sound.closeBook],
  ['.of-museum, .signed, .to-city', sound.plaque], ['.guest', sound.knock], ['.tag-pick', sound.plaque], ['.chip', sound.token], ['[role=tab]', sound.drawer], ['.segments button', sound.tickTock], ['input[type=checkbox]', sound.toggle],
  ['.look, .promo, .prize, .shelf-of-prizes, .gift, .priced, .box, .do, .nudge button, .tools button, .trait', null], ['summary', sound.leaf],
  ['.match button, .card, .offered, .room-tile, .pile, a, .thing, dialog button, .gear, .deck-panel li button', null],
  ['button.primary', sound.press], ['button', sound.tap],
];
/** Things you might pick up answer a mouse very quietly. */
const HOVERS: [string, () => void][] = [['.rule, .thing', sound.overFrame], ['.book, .cubby', sound.overBook], ['.hand .card, .offered', sound.overCard]];
const WRITING = 'input[type=search], .deck-name, .museum-name, textarea';

/** Every screen is somewhere else in the museum, so each one is reached differently. A match has its curtain. */
const WAYS: Record<string, () => void> = {
  '#menu': sound.shutDoor, '#play': sound.walkIn, '#regular': sound.walkIn, '#online': sound.walkIn, '#decks': sound.walkIn, '#edit': sound.openBook, '#draft': sound.unpack,
  '#museum': sound.steps, '#studio': sound.steps, '#compendium': sound.browse,
};

export function listenToControls(): void {
  const mouse = matchMedia('(hover: hover)');
  let last = 0;
  const seldom = (gap: number, play: () => void) => { const now = performance.now(); if (now - last > gap) { last = now; play(); } };
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest('button, a, summary, input[type=checkbox]');
    if (el) CLICKS.find(([what]) => el.matches(what))?.[1]?.();
  }, true);
  document.addEventListener('pointerover', (e) => {
    if (!mouse.matches || e.pointerType !== 'mouse' || e.buttons) return;
    for (const [what, play] of HOVERS) {
      const el = (e.target as Element).closest(what);
      if (el) { if (!el.contains(e.relatedTarget as Node | null)) seldom(80, play); return; }
    }
  });
  document.addEventListener('input', (e) => {
    const el = e.target as Element;
    if (el.matches(WRITING)) seldom(110, sound.write); else if (el.matches('input[type=range]')) seldom(60, sound.notch); else if (el.matches('select')) sound.drawer();
  });
  addEventListener('hashchange', () => WAYS[location.hash.split('=')[0]]?.());
}

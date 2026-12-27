import glyphs from './glyphs.json';

/** Symbols drawn by the artists of game-icons.net (CC BY 3.0), so controls and abilities can be read at a glance. tools/icons.mjs fetches them. */
export type IconName = keyof typeof glyphs | 'coin';

export function icon(name: IconName): HTMLElement {
  const el = document.createElement('i');
  el.className = `icon i-${name}`;
  el.setAttribute('aria-hidden', 'true');
  // The coin is a photograph of a real florin.
  el.innerHTML = name === 'coin' ? '<img src="./ui/florin.webp" alt="" draggable="false">' : `<svg viewBox="0 0 512 512"><path${'turn' in glyphs[name] ? ` transform="rotate(${glyphs[name].turn} 256 256)"` : ''} d="${glyphs[name].d}"/></svg>`;
  return el;
}

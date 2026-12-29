import fetched from './glyphs.json';

const glyphs = {
  ...fetched,
  // Drawn for this game: a broom, to sweep the table.
  broom: { d: 'M455 27l30 30-198 198-30-30zM238 206l68 68-30 30-68-68zM192 250l70 70c-6 66-42 122-108 164l-28-28 34-52-54 32-26-26 52-54-62 34-28-28C84 296 128 258 192 250z' },
};

/** Symbols drawn by the artists of game-icons.net (CC BY 3.0), so controls and abilities can be read at a glance. tools/icons.mjs fetches them. */
export type IconName = keyof typeof glyphs | 'coin' | 'soldo';

export function icon(name: IconName): HTMLElement {
  const el = document.createElement('i');
  el.className = `icon i-${name}`;
  el.setAttribute('aria-hidden', 'true');
  // The coins are a photograph of a real florin. The soldo is the same one in silver.
  el.innerHTML = name === 'coin' || name === 'soldo' ? `<img src="./ui/${name === 'coin' ? 'florin' : 'soldo'}.webp" alt="" draggable="false">` : `<svg viewBox="0 0 512 512"><path${'turn' in glyphs[name] ? ` transform="rotate(${glyphs[name].turn} 256 256)"` : ''} d="${glyphs[name].d}"/></svg>`;
  return el;
}

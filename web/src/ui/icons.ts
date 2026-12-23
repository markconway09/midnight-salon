/** Small drawn symbols, so controls and abilities can be read at a glance. */
const ICONS = {
  unveil: '<path d="M3 5h18v3c-2 1-2 3-4 3s-2-2-5-2-3 2-5 2-2-2-4-3z" fill="currentColor"/><path d="M6 13v6h12v-6" fill="none" stroke="currentColor" stroke-width="2"/>',
  display: '<path d="M12 2v3M5 5l2 2M19 5l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 9h16v12H4z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8 17l3-4 2 2 1.500-2 2.500 4z" fill="currentColor"/>',
  hour: '<path d="M12 2.500a2 2 0 0 1 2 2c3 .8 4 3.500 4 6.500 0 4 1 5 2 6H4c1-1 2-2 2-6 0-3 1-5.700 4-6.500a2 2 0 0 1 2-2z" fill="currentColor"/><path d="M9.500 19a2.500 2.500 0 0 0 5 0z" fill="currentColor"/>',
  touch: '<path d="M9 11V4.500a1.700 1.700 0 0 1 3.400 0V10l5 1.100c1.500.4 2.300 1.500 2.100 3l-.7 4.400c-.3 2-1.600 3-3.500 3H12c-1.300 0-2.300-.5-3.100-1.500L4.700 15c-.7-.9-.5-1.900.2-2.500.8-.6 1.700-.5 2.500.2z" fill="currentColor"/>',
  commission: '<path d="M6 3h11a2 2 0 0 1 2 2v8.500A5 5 0 0 0 12 20l.3 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="currentColor" opacity=".55"/><path d="M8 8h7M8 12h4" stroke="var(--ink)" stroke-width="1.800"/><circle cx="17" cy="18" r="4.500" fill="currentColor"/>',
  start: '<path d="M6.500 16a5.500 5.500 0 0 1 11 0z" fill="currentColor"/><path d="M2.500 16.500h19M6 20.500h12M12 3.500v4M4 8.500l2.800 2.300M20 8.500l-2.800 2.300" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  sketch: '<path d="M3 21l1.300-5.700L15.200 4.400l4.400 4.400L8.700 19.700z" fill="currentColor"/><path d="M16.700 2.900l1.100-1.100a1.600 1.600 0 0 1 2.300 0l2.100 2.100a1.600 1.600 0 0 1 0 2.300l-1.100 1.100z" fill="currentColor"/><path d="M12 21.300h9.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  banish: '<path d="M3 4.500h18v15.500H3z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M12 12c-1.500-3.500-5.500-3-5.500 0s4 3.500 5.500 0c1.500-3.500 5.500-3 5.500 0s-4 3.500-5.500 0zM12 12l-2.500 5.500M12 12l2.500 5.500" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  gather: '<path d="M4 7.500C5 14.500 9 18.500 14 18.500c4 0 6.500-2.300 6.500-5.300S18.300 8 15.500 8 11 9.800 11 12" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/><path d="M.8 7.800L7.800 5 4.500 12z" fill="currentColor"/>',
  stone: '<path d="M4.500 3h15v3h-15zM6.500 7h2.600v10H6.500zM10.700 7h2.600v10h-2.600zM14.900 7h2.600v10h-2.600zM4.500 18h15v3h-15z" fill="currentColor"/>',
  plain: '<path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="2.600"/>',
  repaint: '<path d="M20.500 2.500c.9.900.7 1.900.1 2.700l-7.800 9.300-3.300-3.300 9.200-8c.6-.6 1.300-1.100 1.800-.7z" fill="currentColor"/><path d="M8.300 12.600l3.200 3.200c.3 3-1.900 5.700-8.500 5.700 1.700-1 1.800-2.500 2-4.500.2-2.300 1.500-3.900 3.300-4.400z" fill="currentColor" opacity=".7"/>',
  // A crescent moon, and a tarot card with a star.
  dream: '<path d="M14.500 2.500a9.700 9.700 0 1 0 7 13.200A8.200 8.200 0 0 1 14.500 2.500z" fill="currentColor"/><path d="M18.800 3.500l.9 2.300 2.300.9-2.300.9-.9 2.300-.9-2.300-2.300-.9 2.300-.9z" fill="currentColor"/>',
  tarot: '<path d="M5.500 2h13v20h-13z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M12 6.500l1.400 4.100 4.100 1.400-4.100 1.400L12 17.500l-1.400-4.100L6.500 12l4.100-1.400z" fill="currentColor"/>',
  change: '<path d="M3.500 6c5.500 2.300 11.500 2.300 17 0 1 7.500-2 12.500-8.500 15C5.500 18.500 2.500 13.500 3.500 6z" fill="currentColor"/><path d="M7 11.500c1.200-1 2.500-1 3.500.2M13.500 11.700c1-1.200 2.300-1.200 3.500-.2M9 16c2 1.200 4 1.200 6 0" fill="none" stroke="var(--ink)" stroke-width="1.700" stroke-linecap="round"/>',
  doom: '<path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M13.500 4L10 10.500l4.500 3L11 20" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/>',
  pinned: '<path d="M7.500 2.500h9l-1.700 6.500 3.700 4.500h-13L9.200 9z" fill="currentColor"/><path d="M12 13.500v8" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  rope: '<path d="M4.500 6.500v13M19.500 6.500v13M2.500 20.500h4M17.500 20.500h4" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><circle cx="4.500" cy="4.500" r="2" fill="currentColor"/><circle cx="19.500" cy="4.500" r="2" fill="currentColor"/><path d="M4.500 8.500c3 7 12 7 15 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  coin: '',
  door: '<path d="M5 2.500h10v19H5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12.500" r="1.300" fill="currentColor"/><path d="M17 12h5m-2.300-3L22.500 12l-2.800 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  undo: '<path d="M8 4L3.500 8.500 8 13M4 8.500h9.500a5.750 5.750 0 0 1 0 11.500H9" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<path d="M12 8.300a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400zm-1.700-6h3.400l.5 2.600 1.900.8 2.200-1.500 2.400 2.400-1.500 2.200.8 1.900 2.600.5v3.400l-2.600.5-.8 1.900 1.500 2.200-2.400 2.400-2.200-1.500-1.900.8-.5 2.600h-3.400l-.5-2.600-1.900-.8-2.200 1.500-2.400-2.400 1.500-2.200-.8-1.900-2.600-.5v-3.400l2.600-.5.8-1.900-1.500-2.200 2.400-2.400 2.200 1.500 1.900-.8z" fill="currentColor" fill-rule="evenodd"/>',
  lantern: '<path d="M9 5a3 3 0 0 1 6 0M7 6.500h10M8 20.500h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 8h8l1.500 10.500h-11z" fill="currentColor"/><path d="M12 10.500c1.200 1.500 1.700 2.300 1.700 3.300a1.700 1.700 0 0 1-3.400 0c0-1 .5-1.800 1.700-3.300z" fill="#ffb648"/>',
  note: '<path d="M9 17.500V5l10-2v12.500" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="6.500" cy="17.500" rx="3" ry="2.400" fill="currentColor"/><ellipse cx="16.500" cy="15.500" rx="3" ry="2.400" fill="currentColor"/>',
  next: '<path d="M5 5l9 7-9 7z" fill="currentColor"/><path d="M17.500 5v14" stroke="currentColor" stroke-width="2.600"/>',
  log: '<path d="M4 4.500h6.500a1.500 1.500 0 0 1 1.500 1.500 1.500 1.500 0 0 1 1.500-1.500H20v14h-6.500a1.500 1.500 0 0 0-1.500 1.500 1.500 1.500 0 0 0-1.500-1.500H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 6v13M6.800 8.500h2.500M6.800 11.500h2.500M14.700 8.500h2.500M14.700 11.500h2.500" stroke="currentColor" stroke-width="1.600" stroke-linecap="round"/>',
  fold: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  up: '<path d="M12 3l7 8h-4v4H9v-4H5zM9 17.500h6V21H9z" fill="currentColor"/>',
  lock: '<path d="M5 10.500h14V21H5z" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  check: '<path d="M4.500 12.500l5 5 10-11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
};
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): HTMLElement {
  const el = document.createElement('i');
  el.className = `icon i-${name}`;
  el.setAttribute('aria-hidden', 'true');
  // The coin is a photograph of a real florin.
  el.innerHTML = name === 'coin' ? '<img src="./ui/florin.webp" alt="" draggable="false">' : `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  return el;
}

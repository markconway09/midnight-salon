import { openLogs } from '../net/backend';
import { h, modal, toast } from './dom';
import { icon } from './icons';
import { applyVolumes, canSkip, music, nowPlaying, onTrack, sound } from './sound';
import { type Pace, save, store } from './store';

const PACES: [Pace, string][] = [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['quick', 'Quick']];

export function options(extra?: HTMLElement | null): void {
  const slider = (key: 'master' | 'music' | 'effects', name: string, after?: () => void) => {
    const out = h('output', null, String(store.volume[key]));
    const input = h('input', {
      type: 'range', min: '0', max: '100', step: '5', value: String(store.volume[key]), 'aria-label': name,
      oninput: () => { store.volume[key] = Number(input.value); out.textContent = input.value; fill(); applyVolumes(); save(); },
      onchange: () => after?.(),
    });
    const fill = () => input.style.setProperty('--at', `${input.value}%`);
    fill();
    return h('label.slide', null, h('span', null, name), input, out);
  };
  const paces = PACES.map(([id, name]) => h('button', {
    role: 'radio', 'aria-checked': String(store.pace === id),
    onclick: () => { store.pace = id; save(); paces.forEach((b, i) => b.setAttribute('aria-checked', String(PACES[i][0] === id))); },
  }, name));
  const zoom = h('input', { type: 'checkbox', checked: store.zoom, onchange: () => { store.zoom = zoom.checked; save(); } });
  const track = h('p.now-playing');
  const showTrack = () => {
    const t = nowPlaying;
    track.replaceChildren(icon('note'), t ? h('span', null, h('b', null, t.title), ` by ${t.composer}${t.player ? `, played by ${t.player}` : ''}. `, h('a', { href: t.source, target: '_blank', rel: 'noreferrer' }, 'Source')) : 'Music starts after your first click.',
      ...(canSkip() ? [h('button.quiet.round', { 'aria-label': 'Next piece', title: 'Next piece', onclick: () => music.next() }, icon('next'))] : []));
  };
  showTrack();
  const off = onTrack(showTrack);
  const d = modal(h('div.placard.ask.options', null, h('h2', null, 'Options'),
    h('h3', null, 'Volume'),
    slider('master', 'Everything', sound.gain), slider('music', 'Music'), slider('effects', 'Sound effects', sound.gain),
    track,
    h('h3', null, 'Match speed'),
    h('div.segments', { role: 'radiogroup', 'aria-label': 'Match speed' }, ...paces),
    h('label.check', null, zoom, h('span', null, 'Show each card up close when it’s revealed')),
    h('p.hint', null, 'During a reveal, click anywhere to skip to the next card.'),
    h('h3', null, 'Something looks wrong?'),
    h('p.hint', null, 'Every match is written to a log file, with the reason for every Power change.'),
    h('button.quiet', { onclick: async () => { const at = await openLogs(); if (at) toast(`Logs are in ${at}`); } }, 'Open the log folder'),
    h('p.credit', null, 'Symbols by Lorc, Delapouite and other artists at ', h('a', { href: 'https://game-icons.net', target: '_blank', rel: 'noreferrer' }, 'game-icons.net'), ' (CC BY 3.0).'),
    h('div.row', null, h('button.primary', { onclick: () => d.close() }, 'Done'), extra)), off);
}

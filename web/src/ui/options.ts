import { type Lang, tr } from '../lang';
import type { Level } from '../engine/bot';
import { openLogs } from '../net/backend';
import { applyCalm, h, modal, toast } from './dom';
import { icon } from './icons';
import { setLanguage } from './language';
import { askSkip, skipTutorial } from './onboard';
import { applyVolumes, canSkip, music, nowPlaying, onTrack, sound } from './sound';
import { type Pace, save, store } from './store';
import { setFancy } from './tags';
import { isFull, onFull, setFull } from './window';

const paces = (): [Pace, string][] => [['relaxed', tr('Relaxed')], ['normal', tr('Normal')], ['quick', tr('Quick')]];
const levels = (): [Level, string][] => [['visitor', tr('Easy')], ['critic', tr('Normal')], ['curator', tr('Hard')]];
/** Each language in its own words, so you can find yours in any of them. */
const LANGUAGES: [Lang, string][] = [['en', 'English'], ['es', 'Español']];
export const levelName = (level: Level): string => levels().find(([l]) => l === level)![1];

/** Something changed that shows up in every text, so the screen behind the options has to be drawn again. */
let redrawn: () => void = () => {};
export function onNewTexts(then: () => void): void { redrawn = then; }

/** A row of buttons of which one is down. */
function choice<T extends string>(label: string, list: [T, string][], now: T, pick: (id: T) => void, disabled = false): HTMLElement {
  const buttons = list.map(([id, name]) => h('button', {
    role: 'radio', 'aria-checked': String(id === now), disabled, onclick: () => { if (id === now) return; now = id; buttons.forEach((b, i) => b.setAttribute('aria-checked', String(list[i][0] === id))); pick(id); },
  }, name));
  return h('div.segments', { role: 'radiogroup', 'aria-label': label }, ...buttons);
}

/** The options. `closed` hears when they've been put away. */
export function options(closed?: () => void): void {
  const playing = location.hash.endsWith('match');
  let track = h('p.now-playing');
  const showTrack = () => {
    const t = nowPlaying, by = t && { composer: tr(t.composer), player: tr(t.player ?? '') };
    track.replaceChildren(icon('note'), t ? h('span', null, h('b', null, tr(t.title)), ` ${t.player ? tr('by {composer}, played by {player}.', by!) : tr('by {composer}.', by!)} `, h('a', { href: t.source, target: '_blank', rel: 'noreferrer' }, tr('Source'))) : tr('Music starts after your first click.'),
      ...(canSkip() ? [h('button.quiet.round', { 'aria-label': tr('Next piece'), title: tr('Next piece'), onclick: () => music.next() }, icon('next'))] : []));
  };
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
  const tick = (text: string, on: boolean, set: (on: boolean) => void) => {
    const box = h('input', { type: 'checkbox', checked: on, onchange: () => { set(box.checked); save(); } });
    return h('label.check', null, box, h('span', null, text));
  };

  /** While you're learning: a way out of the tutorial, and after that a way out of the onboarding. */
  const skip = () => (!store.onboarding ? null : location.hash === '#tutorial-match' ? h('button.quiet', { onclick: () => { d.close(); skipTutorial(); } }, tr('Skip tutorial'))
    : h('button.quiet', { onclick: () => askSkip(() => { if (!playing) redrawn(); d.replaceChildren(sheet()); }) }, tr('Skip onboarding')));

  function sheet(): HTMLElement {
    track = h('p.now-playing'); showTrack();
    const full = h('input', { type: 'checkbox', checked: isFull(), onchange: () => setFull(full.checked) });
    onFull(() => { full.checked = isFull(); });
    return h('div.placard.ask.options', null, h('h2', null, tr('Options')),
      h('section', null,
        h('h3', null, tr('Language')),
        choice(tr('Language'), LANGUAGES, store.lang, (l) => { store.lang = l; save(); setLanguage(l); redrawn(); d.replaceChildren(sheet()); }, playing),
        playing ? h('p.hint', null, tr('You can change the language between matches.')) : null,
        tick(tr('Fancy archetype names'), store.fancy, (on) => { store.fancy = on; setFancy(on); if (!playing) redrawn(); }),
        h('p.hint', null, tr('Turn this on to read “Embers” instead of “Destroy”, for example.')),
        h('h3', null, tr('Bot difficulty')),
        choice(tr('Bot difficulty'), levels(), store.level, (l) => { store.level = l; save(); }),
        playing ? h('p.hint', null, tr('Counts from your next match.')) : null,
        h('h3', null, tr('Match speed')),
        choice(tr('Match speed'), paces(), store.pace, (p) => { store.pace = p; save(); }),
        tick(tr('Show each card up close when it’s revealed'), store.zoom, (on) => { store.zoom = on; }),
        h('p.hint', null, tr('During a reveal, click anywhere to skip to the next card.'))),
      h('section', null,
        h('h3', null, tr('Volume')),
        slider('master', tr('Everything'), sound.gain), slider('music', tr('Music')), slider('effects', tr('Sound effects'), sound.gain),
        track,
        h('h3', null, tr('Screen')),
        h('label.check', null, full, h('span', null, tr('Full screen (F11)'))),
        tick(tr('Reduce motion'), store.calm, (on) => { store.calm = on; applyCalm(); }),
        h('p.hint', null, tr('The room in the menu stays still, and cards and effects move as little as possible.')),
        h('h3', null, tr('Something looks wrong?')),
        h('p.hint', null, tr('Every match is written to a log file, with the reason for every Power change.')),
        h('button.quiet', { onclick: async () => { const at = await openLogs(); if (at) toast(tr('Logs are in {at}', { at })); } }, tr('Open the log folder'))),
      h('div.row', null, h('button.primary', { onclick: () => d.close() }, tr('Done')), skip()),
      h('p.credit', null, `${tr('Symbols by Lorc, Delapouite and other artists at')} `, h('a', { href: 'https://game-icons.net', target: '_blank', rel: 'noreferrer' }, 'game-icons.net'), ' (CC BY 3.0).'));
  }
  const off = onTrack(showTrack), d = modal(sheet(), () => { off(); onFull(null); closed?.(); });
}

import { icon, type IconName } from './icons';
import { type Sheet, sound } from './sound';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Tiny element builder: h('button.primary', { onclick }, 'Play'). */
export function h<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) (el as unknown as Props)[k] = v;
    else if (k === 'style') el.style.cssText = String(v);
    else if (k === 'value') (el as unknown as Props).value = v;
    else if (k === 'checked') (el as unknown as Props).checked = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

export const minus = (n: number) => String(n).replace('-', '−');
export const signed = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
export const iconButton = (name: IconName, label: string, onclick: () => void) => h('button.round', { 'aria-label': label, title: label, onclick }, icon(name));

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const KEYWORDS: Record<string, IconName> = {
  Unveil: 'unveil', 'On Display': 'display', 'Hour’s start': 'start', 'Hour’s end': 'hour', Touch: 'touch', Commission: 'commission', Reward: 'coin',
  Gather: 'gather', Sketches: 'sketch', Banished: 'banish', 'No abilities': 'plain', Stone: 'stone', Repaint: 'repaint', Distort: 'distort', Distorted: 'distort',
};

/** Rules text uses **bold** for ability names. Keywords get their symbol. */
export function rules(text: string): DocumentFragment {
  const f = document.createDocumentFragment();
  text.split(/\*\*(.+?)\*\*/).forEach((part, i) => {
    const mark = i % 2 ? KEYWORDS[part.replace(/( \d+)?[:.]?$/, '')] : undefined;
    f.append(i % 2 ? h('b', null, mark && icon(mark), part) : part);
  });
  return f;
}

const SHEETS: [string, Sheet][] = [['.result', 'silent'], ['.detail.wide', 'room'], ['.detail', 'picture'], ['.showcase', 'cards'], ['.options', 'folio']];

export function modal(content: HTMLElement, onclose?: () => void): HTMLDialogElement {
  const kind = SHEETS.find(([what]) => content.matches(what))?.[1] ?? 'note';
  const d = h('dialog.sheet', null, content);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); sound.closeSheet(kind); onclose?.(); });
  document.body.append(d);
  d.showModal();
  sound.openSheet(kind);
  return d;
}

export function toast(text: string): void {
  document.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

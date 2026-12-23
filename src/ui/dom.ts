import type { Atlas } from './atlas';
type Kid = Node | string | null | undefined | false;
/** h('button.btn.big', { onclick }, ...子节点) */
export function h(sel: `.${string}`, at?: Record<string, unknown> | null, ...kids: Kid[]): HTMLDivElement;
export function h<K extends keyof HTMLElementTagNameMap>(sel: K | `${K}.${string}`, at?: Record<string, unknown> | null, ...kids: Kid[]): HTMLElementTagNameMap[K];
export function h(sel: string, at?: Record<string, unknown> | null, ...kids: Kid[]): HTMLElement {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div') as HTMLElement; if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(at ?? {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'style') e.style.cssText = v as string; else e.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids) if (c || c === '') e.append(c); return e;
}
export const svg = (s: string, cls = ''): HTMLElement => { const e = h('span', { class: 'svg ' + cls, 'aria-hidden': 'true' }); e.innerHTML = s; return e; };
/** 图集里的一格，用百分比定位，宽度随 CSS */
export const pic = (v: string, A: Atlas, n: string, cls = ''): HTMLElement => { const [x, y, w, hh] = A.s[n]; return h('i', { class: 'pic ' + cls, 'aria-hidden': 'true', style: `aspect-ratio:${w}/${hh};background-image:var(--${v});background-size:${(A.w / w) * 100}% ${(A.h / hh) * 100}%;background-position:${(x / (A.w - w)) * 100}% ${(y / (A.h - hh)) * 100}%` }); };
/** 物件小图（icons.webp，12 列） */
export const setIcon = (e: HTMLElement, t: number) => { e.style.backgroundPosition = `${((t % 12) / 11) * 100}% ${(Math.floor(t / 12) / 11) * 100}%`; };
export const icon = (t: number, cls = ''): HTMLElement => { const e = h('i', { class: 'ico ' + cls, 'aria-hidden': 'true' }); setIcon(e, t); return e; };
export const text = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
export const store = { get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } }, set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 隐私模式 */ } } };

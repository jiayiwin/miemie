/** 一个会随时间变的数。照 Web Audio 的规范排一串事，随时能算出 t 时刻是多少。
 *  两处在用：thin.ts 的假节点；nodes.ts 的 grease（真节点缺排程方法时自己补） */

/** 一件排好的事：到 t 时刻跳到 v / 走直线走到 v / 按比例走到 v / 从 t 起慢慢靠向 v（d 是时间常数）/ 从 t 起花 d 秒走完一条曲线 */
export interface Todo { k: 'set' | 'line' | 'curve' | 'expo' | 'near'; t: number; v: number; d: number; a?: ArrayLike<number> }
/** v：from 那一刻是多少；near：从那一刻起正在往哪儿靠，没有就是停着；q：再往后的事 */
export interface Line { q: Todo[]; v: number; from: number; near: Todo | null }

function run(s: Line, t: number, eat: boolean): number {
  let v = s.v, from = s.from, near = s.near, n = 0, out: number | undefined; const now = (x: number) => (near ? near.v + (v - near.v) * Math.exp(-Math.max(0, x - from) / near.d) : v);
  /** 已经走完的事，结果都在这三样里 */ let V = v, F = from, N = near;
  for (const e of s.q) {
    if (e.k === 'line' || e.k === 'expo') {
      const a = now(from); if (t < e.t) { const k = Math.max(0, (t - from) / Math.max(1e-6, e.t - from)); out = e.k === 'line' ? a + (e.v - a) * k : a * e.v > 0 ? a * Math.pow(e.v / a, k) : a; break; } v = e.v; from = e.t; near = null;
    } else {
      if (e.t > t) break; v = now(e.t); from = e.t; near = null; if (e.k === 'set') v = e.v; else if (e.k === 'near') near = e;
      else { const a = e.a!, m = a.length - 1, x = Math.min(1, (t - e.t) / Math.max(1e-6, e.d)) * m, i = Math.min(m - 1, Math.floor(x)); if (t < e.t + e.d) { out = a[i] + (a[i + 1] - a[i]) * (x - i); break; } v = a[m]; from = e.t + e.d; }
    }
    n++; V = v; F = from; N = near;
  }
  if (eat && n) { s.v = V; s.from = F; s.near = N; s.q.splice(0, n); } return out ?? now(t);
}
/** t 时刻是多少 */ export const at = (s: Line, t: number): number => run(s, t, false);
/** 算出来，并把已经走完的事结掉。常驻的总线每几十毫秒就排一件，不结掉会越积越长、越算越慢 */ export const fold = (s: Line, t: number): number => run(s, t, true);
/** 全走完了吗：往后不会再变 */ export const calm = (s: Line, t: number): boolean => !s.q.length && (!s.near || t > s.from + s.near.d * 8);

/** 音色库：配方在 recipes.ts，合成交给 Worker；这里只管收货、装进 AudioBuffer、排先后。
 *  get() 绝不当场合成：还没做好就返回 null，并把这一件提到队首，这一声跳过。 */
import type { F32, Job } from './dsp';
import { Baked, bakeJob, names } from './recipes';
import { sheet } from './nodes';
import BakeWorker from './bake.worker?worker&inline';
export { names, nearest, order } from './recipes';
export type { Pitched } from './recipes';

/** b 波形；env 每 1/20 秒的相对响度，满员时按它挑最轻的让位 */
export interface Tone { b: AudioBuffer; env: F32 }
export class Bank {
  private done = new Map<string, Tone>(); private todo = new Set<string>(); private wait = new Map<string, ((v: Tone) => void)[]>(); private end: (() => void)[] = [];
  private w: Worker | null = null; private dog = 0; private timer = 0; private q: string[] = []; private cur: { n: string; g: Job<Omit<Baked, 'ms'>> } | null = null;
  /** 在哪儿合成的：worker / main（没有 Worker 时分片在主线程做） */ mode: '' | 'worker' | 'main' = ''; /** 累计合成耗时（毫秒） */ cost = 0; /** 占多少兆 */ mem = 0; readonly names = names;
  constructor(readonly sr = 48000) {}
  get left() { return this.todo.size; }
  has(n: string) { return this.done.has(n); }
  get(n: string): Tone | null { const v = this.done.get(n); if (v) return v; this.rush(n); return null; }
  /** 做好了叫我；已经有了就当场叫 */
  when(n: string, f: (v: Tone) => void) { const v = this.done.get(n); if (v) return f(v); const l = this.wait.get(n); if (l) l.push(f); else this.wait.set(n, [f]); this.rush(n); }
  /** 全部做好 */
  get ready(): Promise<void> { return this.todo.size || !this.mode ? new Promise((r) => this.end.push(r)) : Promise.resolve(); }

  /** 开工。list 的顺序就是先后 */
  start(list: string[]) {
    for (const n of list) if (!this.done.has(n)) this.todo.add(n); if (this.mode || !this.todo.size) return; this.mode = 'worker';
    try {
      const w = (this.w = new BakeWorker()); w.onmessage = (e: MessageEvent<Baked | { bad: string; why: string }>) => { const d = e.data; clearTimeout(this.dog); if ('bad' in d) { console.warn('音色没做成：' + d.bad, d.why); this.drop(d.bad); } else this.keep(d); };
      w.onerror = (e) => { e.preventDefault?.(); this.local(); }; w.postMessage({ list: [...this.todo], sr: this.sr }); this.dog = setTimeout(() => this.local(), 4000) as unknown as number;
    } catch { this.local(); }
  }
  /** 退路：Worker 起不来（策略拦截、老浏览器）就在主线程一片一片做，每次不超过 3 毫秒 */
  private local() { if (this.mode === 'main') return; this.mode = 'main'; clearTimeout(this.dog); this.w?.terminate(); this.w = null; this.q = [...this.todo]; if (!this.timer) this.timer = setTimeout(this.step, 0) as unknown as number; }
  private step = () => {
    const t0 = performance.now(); this.timer = 0;
    do { if (!this.cur) { const n = this.q.shift(); if (!n) break; if (!this.todo.has(n)) continue; this.cur = { n, g: bakeJob(n, this.sr) }; } const { n, g } = this.cur; try { const r = g.next(); if (r.done) { this.cur = null; this.keep({ ...r.value, ms: 0 }); } } catch (e) { console.warn('音色没做成：' + n, e); this.cur = null; this.drop(n); } } while (performance.now() - t0 < 2.2);
    this.cost += performance.now() - t0; if (this.cur || this.q.length) this.timer = setTimeout(this.step, 14) as unknown as number;
  };
  private rushed = new Set<string>();
  private rush(n: string) { if (!this.todo.has(n) || this.rushed.has(n)) return; this.rushed.add(n); if (this.w) this.w.postMessage({ up: n }); else if (this.q.includes(n)) this.q = [n, ...this.q.filter((x) => x !== n)]; }
  private keep(d: Baked) {
    if (this.done.has(d.n)) return; this.cost += d.ms; let v: Tone; try { const b = sheet(d.ch, d.sr); v = { b, env: d.env }; } catch { this.drop(d.n); return; }
    this.mem += (d.ch.length * d.ch[0].length * 4) / 1048576; this.done.set(d.n, v); const l = this.wait.get(d.n); this.wait.delete(d.n); this.drop(d.n); if (l) for (const f of l) try { f(v); } catch (e) { console.warn(e); }
  }
  private drop(n: string) { this.todo.delete(n); if (!this.todo.size) { this.w?.terminate(); this.w = null; const l = this.end; this.end = []; for (const f of l) f(); } }
}

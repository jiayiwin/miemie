/** 备货：会突然蹦出来的大字和布片先压好，弹出来就不顿。急件在揭幕前压完，其余趁空闲：空当够压一件才动手。标题页实在等不到空当，隔一阵才硬塞一件；进了对局绝不硬塞 */
export interface Job { /** 已经压过就跳过 */ done?: () => boolean; run: () => void; /** 整张大布，比一个字贵得多，单独估价 */ big?: boolean }
type RIC = (f: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => number;
export class Stock {
  private q: Job[] = []; private hot = 0; private turn = 0; /** 压一件大概几毫秒：[字, 大布]，越压越准 */ private cost = [4, 14]; /** 最快的一回 */ private low = [99, 99]; /** 上一件是什么时候压的 */ private at = 0; /** 对局里 */ busy = false;
  /** 换货单：前 hot 件是急件 */
  set(q: Job[], hot = 0) { this.q = q; this.hot = hot; this.next(); }
  /** 急件都压完了 */
  get ready() { this.skip(); return this.hot <= 0 || !this.q.length; }
  get left() { this.skip(); return this.q.length; }
  private pull() { this.hot--; return this.q.shift(); }
  private skip() { while (this.q[0]?.done?.()) this.pull(); }
  private get kind() { return +!!this.q[0]?.big; }
  private one() { this.skip(); const k = this.kind, j = this.pull(); if (!j) return; const t = performance.now(); j.run(); this.at = performance.now(); const c = this.at - t; this.low[k] = Math.min(this.low[k], c); this.cost[k] += (c - this.cost[k]) * (c > this.cost[k] ? 0.5 : 0.12); this.skip(); }
  /** 压上 ms 毫秒（至少一件），加载页每帧来调 */
  run(ms: number) { const t = performance.now(); do this.one(); while (this.q.length && performance.now() - t + this.cost[this.kind] < ms); }
  /** 等一个空当，告诉 f 还剩几毫秒。Safari 没有空闲回调：等一帧画完，看这一帧还剩多少 */
  private idle(f: (left: () => number) => void) { const r = (window as unknown as { requestIdleCallback?: RIC }).requestIdleCallback; if (r) r.call(window, (d) => f(() => d.timeRemaining()), this.busy ? undefined : { timeout: 260 }); else requestAnimationFrame((t) => setTimeout(() => f(() => t + 15 - performance.now()))); }
  private next() {
    const my = ++this.turn; this.skip(); if (!this.q.length) return;
    this.idle((left) => {
      if (my !== this.turn) return; let n = 0; if (!this.busy && performance.now() - this.at > 260) { this.one(); n++; } while (this.q.length && left() > this.cost[this.kind] + 1.5) { this.one(); n++; }
      // 一直等不到够大的空当，多半是上回估贵了，慢慢往最快的那回靠
      const k = this.kind; if (!n) this.cost[k] = Math.max(Math.min(this.low[k], this.cost[k]), this.cost[k] * 0.97); setTimeout(() => my === this.turn && this.next(), this.busy ? 120 : 16);
    });
  }
}

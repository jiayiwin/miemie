/** 画面转了 90 度时，手指滑列表。浏览器自带的滑动在转过的元素上往哪边走，各家不一样，干脆自己来：跟手，松手带一点惯性。没转的时候不插手 */
import { shift, turn } from '../core/turn';
import type { Env } from './env';
export function swipe(e: HTMLElement, env: Env) {
  let id: number | null = null, x = 0, y = 0, at = 0, pos = 0, v = 0, raf = 0, up = false, caught = false;
  /** 别溜了。回答刚才是不是还在溜 */ const stop = () => { const was = raf !== 0 && Math.abs(v) > 0.05; cancelAnimationFrame(raf); raf = v = 0; return was; };
  const put = () => { if (up) e.scrollTop = pos; else e.scrollLeft = pos; const p = Math.max(0, Math.min(up ? e.scrollHeight - e.clientHeight : e.scrollWidth - e.clientWidth, pos)); if (p !== pos) v = 0; /* 到头了 */ pos = p; };
  const mine = (l: TouchList) => [...l].find((t) => t.identifier === id), grab = (t: TouchList[number]) => { id = t.identifier; x = t.clientX; y = t.clientY; at = performance.now(); v = 0; pos = up ? e.scrollTop : e.scrollLeft; };
  e.addEventListener('touchstart', (ev) => {
    if (turn.on && id !== null && mine(ev.touches)) return; /* 还在溜着就被按住了：这一下是叫它停，不是点中了谁 */ caught = stop(); if (!turn.on) return; up = /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight - e.clientHeight > 2; if (!up && e.scrollWidth - e.clientWidth <= 2) { id = null; return; }
    grab(ev.changedTouches[0]);
  }, { passive: true });
  e.addEventListener('touchmove', (ev) => {
    const t = mine(ev.changedTouches); if (!t || !turn.on) return; const [dx, dy] = shift(t.clientX - x, t.clientY - y), d = -(up ? dy : dx) / env.s, n = performance.now(); v += (d / Math.max(8, n - at) - v) * (1 - Math.exp((at - n) / 24)); /* 停得越久，前面的速度越不算数 */ x = t.clientX; y = t.clientY; at = n; pos += d; put();
  }, { passive: true });
  const end = (ev: TouchEvent) => {
    if (!mine(ev.changedTouches)) return; if (caught && ev.cancelable) ev.preventDefault(); caught = false; /* 还有一根按在这列表上，换它接着滑（targetTouches 只认同一张卡片上的，不够） */ const next = [...ev.touches].find((t) => e.contains(t.target as Node)); if (next) return grab(next); id = null; let last = performance.now(); if (last - at > 90) { v = 0; return; } // 停住了再松手，不甩
    const f = (n: number) => { const dt = Math.min(40, Math.max(0, n - last)); last = n; pos += v * dt; put(); v *= Math.exp(-dt / 330); if (Math.abs(v) > 0.02) raf = requestAnimationFrame(f); else raf = v = 0; }; raf = requestAnimationFrame(f);
  };
  e.addEventListener('touchend', end, { passive: false }); e.addEventListener('touchcancel', end, { passive: true });
  /* 点中了一颗，它自己要滚到正中，别跟它抢 */ e.addEventListener('click', () => { stop(); }, true);
}

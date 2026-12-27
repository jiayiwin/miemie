/** 键盘、鼠标、触屏、手柄 → 一个摇杆 + 一个点火键 */
import { clamp, damp } from './math';
import { part, shift, size, spot } from './turn';
const PADS = ['a', 'b', 'start', 'next', 'prev'] as const;
export type PadKey = (typeof PADS)[number];
export class Input {
  x = 0; y = 0; dash = false; look = 0; pitch = 0; private keys = new Set<string>(); private sx = 0; private sy = 0; private mouse: { x: number; y: number } | null = null; private drag = 0; private gpDash = false; ballX = 0.5; ballY = 0.6; onPause: (() => void) | null = null; onAny: ((k: string) => void) | null = null; onTap: ((x: number, y: number, id: number, finger: boolean) => void) | null = null; enabled = true; device: 'key' | 'touch' | 'pad' = 'key'; private onceDash = false; steer = false;
  constructor(el: HTMLElement) {
    const typing = () => { const a = document.activeElement; return !!a && /INPUT|TEXTAREA/.test(a.tagName); };
    addEventListener('keydown', (e) => { if (typing()) return; const k = e.code; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) { if (!(e.target instanceof HTMLButtonElement)) e.preventDefault(); } if (!e.repeat) { if (k === 'Space' || k === 'ShiftLeft' || k === 'ShiftRight') this.onceDash = true; if (k === 'Escape' || k === 'KeyP') this.onPause?.(); this.onAny?.(k); this.device = 'key'; } this.keys.add(k); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.mouse = null; });
    // 左右键一起按时，只有头一个键有 pointerdown、最后一个键有 pointerup，中间的都混在 pointermove 里，所以按 buttons 算
    const hold = (e: PointerEvent, start: boolean) => { if (!(e.buttons & 1)) this.mouse = null; else if (start || this.mouse) { const [x, y] = spot(e.clientX, e.clientY); this.mouse = { x, y }; } if (!(e.buttons & 2)) this.drag = 0; else if (start) this.drag = 1; }, free = (e: PointerEvent) => { if (e.pointerType !== 'touch') { this.mouse = null; this.drag = 0; } };
    el.addEventListener('pointerdown', (e) => { this.onTap?.(...part(e.clientX, e.clientY), e.pointerId, e.pointerType === 'touch'); if (e.pointerType === 'touch') { this.device = 'touch'; return; } try { el.setPointerCapture(e.pointerId); } catch { /* 指针已经没了 */ } hold(e, true); });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; hold(e, !!this.mouse || !!this.drag); if (this.drag) { const [x, y] = shift(e.movementX, e.movementY); this.look -= x * 0.0045; this.pitch += y * 0.12; } }, { passive: true });
    addEventListener('pointerup', free); addEventListener('pointercancel', free); el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** 嵌在别的页面里时，浏览器可能不让读手柄，读一次抛错就不再读 */
  private pads(): readonly (Gamepad | null)[] { if (this.noPad) return []; try { return navigator.getGamepads?.() ?? []; } catch { this.noPad = true; return []; } } private noPad = false;
  /** 手柄上管界面的几个键。暂停时模拟停了，这里照样要查 */ onPad: ((k: PadKey) => void) | null = null; private pb = 0;
  poll() { const g = this.pads().find(Boolean); if (!g) return; const b = (i: number) => !!g.buttons[i]?.pressed, x = g.axes[0] ?? 0, y = g.axes[1] ?? 0, on = [b(0), b(1), b(9), b(13) || b(15) || Math.max(x, y) > 0.6, b(12) || b(14) || Math.min(x, y) < -0.6]; let n = 0; on.forEach((v, i) => { if (v) n |= 1 << i; }); const d = n & ~this.pb; this.pb = n; PADS.forEach((k, i) => { if (d & (1 << i)) this.onPad?.(k); }); }
  stick(x: number, y: number) { this.sx = x; this.sy = y; this.device = 'touch'; }
  fire() { this.onceDash = true; }
  /** 从暂停里出来：暂停时按过的、还按着的都不算 */ settle() { this.onceDash = false; this.gpDash = true; }
  get touching() { return this.sx !== 0 || this.sy !== 0; }
  update(dt: number) {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); this.look = damp(this.look, 0, 10, dt); this.look += (k('KeyQ', 'KeyQ') - k('KeyE', 'KeyE')) * dt * 9; this.steer = false;
    if (this.mouse) { const [W, H] = size(), m = Math.min(W, H) * 0.24, dx = (this.mouse.x - this.ballX * W) / m, dy = (this.ballY * H - this.mouse.y) / m, l = Math.hypot(dx, dy); if (l > 0.12) { const s = Math.min(1, l) / l; x += dx * s; y += dy * s; this.steer = true; } }
    if (this.sx || this.sy) { x += this.sx; y += this.sy; this.steer = true; }
    for (const g of this.pads()) { if (!g) continue; const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : v); const gx = dz(g.axes[0] ?? 0), gy = dz(g.axes[1] ?? 0); if (gx || gy) { x += gx; y -= gy; this.device = 'pad'; this.steer = true; } this.look -= dz(g.axes[2] ?? 0) * dt * 9; const d = !!(g.buttons[0]?.pressed || g.buttons[7]?.pressed); if (d && !this.gpDash) this.onceDash = true; this.gpDash = d; break; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const s = this.steer ? 18 : 12; this.x = damp(this.x, this.enabled ? x : 0, s, dt); this.y = damp(this.y, this.enabled ? y : 0, s, dt); if (Math.abs(this.x) < 0.01) this.x = 0; if (Math.abs(this.y) < 0.01) this.y = 0; this.dash = this.enabled && this.onceDash; this.onceDash = false; this.pitch = clamp(this.pitch, -8, 26);
  }
}

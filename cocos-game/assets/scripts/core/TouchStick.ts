/** 移动端单指滑动摇杆 + 桌面 WASD 兼容，支持竖屏/横屏动态切换与虚拟摇杆视觉回调 */
import { _decorator, Component, EventKeyboard, EventTouch, input, Input, KeyCode, Vec2 } from 'cc';

const { ccclass } = _decorator;

@ccclass('TouchStick')
export class TouchStick extends Component {
  /** 归一化方向 (-1..1)，给 Sim.inX / Sim.inZ 使用 */
  readonly dir = new Vec2(0, 0);
  /** 仅在 play 模式下响应输入，避免干扰标题/暂停/结算界面 */
  enabledInput = false;
  /** 可选：判断点击位置是否落在 HUD 按钮区域（返回 true 时不启动摇杆） */
  isBlocked: ((uiPos: Vec2) => boolean) | null = null;
  /** 可选：通知 HUD 绘制虚拟摇杆反馈 */
  onVisual: ((active: boolean, ox: number, oy: number, dx: number, dy: number) => void) | null = null;
  onDash: (() => void) | null = null;

  private touchId: number | null = null;
  private origin = new Vec2();
  private keys = new Set<KeyCode>();
  private readonly maxRadius = 72;
  private lastTap = 0;

  onEnable() {
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
  }

  onDisable() {
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    this.reset();
  }

  reset() {
    this.touchId = null;
    this.keys.clear();
    this.dir.set(0, 0);
    this.onVisual?.(false, 0, 0, 0, 0);
  }

  private onTouchStart(e: EventTouch) {
    if (!this.enabledInput) return;
    const p = e.getUILocation();
    if (this.isBlocked?.(p)) return;
    const now = performance.now();
    if (this.touchId === null) {
      this.touchId = e.getID();
      this.origin.set(p);
      this.onVisual?.(true, p.x, p.y, 0, 0);
      if (now - this.lastTap < 280) this.onDash?.();
      this.lastTap = now;
    } else {
      // 双指轻触直接冲刺
      this.onDash?.();
    }
  }

  private onTouchMove(e: EventTouch) {
    if (!this.enabledInput || e.getID() !== this.touchId) return;
    const p = e.getUILocation();
    const dx = p.x - this.origin.x;
    const dy = p.y - this.origin.y;
    const len = Math.hypot(dx, dy);
    if (len < 6) {
      this.dir.set(0, 0);
      this.onVisual?.(true, this.origin.x, this.origin.y, 0, 0);
      return;
    }
    const clamped = Math.min(len, this.maxRadius);
    const nx = dx / len;
    const ny = dy / len;
    const mag = clamped / this.maxRadius;
    // UI 坐标 y 向上，3D 世界向前为 -Z
    this.dir.set(nx * mag, -ny * mag);
    this.onVisual?.(true, this.origin.x, this.origin.y, nx * clamped, ny * clamped);
  }

  private onTouchEnd(e: EventTouch) {
    if (e.getID() !== this.touchId) return;
    this.touchId = null;
    this.dir.set(0, 0);
    this.onVisual?.(false, 0, 0, 0, 0);
  }

  private onKeyDown(e: EventKeyboard) {
    if (!this.enabledInput) return;
    this.keys.add(e.keyCode);
    if (e.keyCode === KeyCode.SPACE) this.onDash?.();
    this.syncKeys();
  }

  private onKeyUp(e: EventKeyboard) {
    this.keys.delete(e.keyCode);
    if (!this.enabledInput) return;
    this.syncKeys();
  }

  private syncKeys() {
    if (this.touchId !== null) return;
    const x = (this.keys.has(KeyCode.KEY_D) || this.keys.has(KeyCode.ARROW_RIGHT) ? 1 : 0) -
              (this.keys.has(KeyCode.KEY_A) || this.keys.has(KeyCode.ARROW_LEFT) ? 1 : 0);
    const z = (this.keys.has(KeyCode.KEY_S) || this.keys.has(KeyCode.ARROW_DOWN) ? 1 : 0) -
              (this.keys.has(KeyCode.KEY_W) || this.keys.has(KeyCode.ARROW_UP) ? 1 : 0);
    const len = Math.hypot(x, z);
    if (len > 0) this.dir.set(x / len, z / len);
    else this.dir.set(0, 0);
  }
}

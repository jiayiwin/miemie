System.register(["cc"], function (_export, _context) {
  "use strict";

  var _cclegacy, __checkObsolete__, __checkObsoleteInNamespace__, _decorator, Component, input, Input, KeyCode, Vec2, _dec, _class, _crd, ccclass, TouchStick;

  return {
    setters: [function (_cc) {
      _cclegacy = _cc.cclegacy;
      __checkObsolete__ = _cc.__checkObsolete__;
      __checkObsoleteInNamespace__ = _cc.__checkObsoleteInNamespace__;
      _decorator = _cc._decorator;
      Component = _cc.Component;
      input = _cc.input;
      Input = _cc.Input;
      KeyCode = _cc.KeyCode;
      Vec2 = _cc.Vec2;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "483bb1hFzFNPoLjx3VHI9SW", "TouchStick", undefined);
      /** 移动端单指滑动摇杆 + 桌面 WASD 兼容，支持竖屏/横屏动态切换与虚拟摇杆视觉回调 */


      __checkObsolete__(['_decorator', 'Component', 'EventKeyboard', 'EventTouch', 'input', 'Input', 'KeyCode', 'Vec2']);

      ({
        ccclass
      } = _decorator);

      _export("TouchStick", TouchStick = (_dec = ccclass('TouchStick'), _dec(_class = class TouchStick extends Component {
        constructor(...args) {
          super(...args);

          /** 归一化方向 (-1..1)，给 Sim.inX / Sim.inZ 使用 */
          this.dir = new Vec2(0, 0);

          /** 仅在 play 模式下响应输入，避免干扰标题/暂停/结算界面 */
          this.enabledInput = false;

          /** 可选：判断点击位置是否落在 HUD 按钮区域（返回 true 时不启动摇杆） */
          this.isBlocked = null;

          /** 可选：通知 HUD 绘制虚拟摇杆反馈 */
          this.onVisual = null;
          this.onDash = null;
          this.touchId = null;
          this.origin = new Vec2();
          this.keys = new Set();
          this.maxRadius = 72;
          this.lastTap = 0;
        }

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
          var _this$onVisual;

          this.touchId = null;
          this.keys.clear();
          this.dir.set(0, 0);
          (_this$onVisual = this.onVisual) == null || _this$onVisual.call(this, false, 0, 0, 0, 0);
        }

        onTouchStart(e) {
          var _this$isBlocked;

          if (!this.enabledInput) return;
          const p = e.getUILocation();
          if ((_this$isBlocked = this.isBlocked) != null && _this$isBlocked.call(this, p)) return;
          const now = performance.now();

          if (this.touchId === null) {
            var _this$onVisual2, _this$onDash;

            this.touchId = e.getID();
            this.origin.set(p);
            (_this$onVisual2 = this.onVisual) == null || _this$onVisual2.call(this, true, p.x, p.y, 0, 0);
            if (now - this.lastTap < 280) (_this$onDash = this.onDash) == null || _this$onDash.call(this);
            this.lastTap = now;
          } else {
            var _this$onDash2;

            // 双指轻触直接冲刺
            (_this$onDash2 = this.onDash) == null || _this$onDash2.call(this);
          }
        }

        onTouchMove(e) {
          var _this$onVisual4;

          if (!this.enabledInput || e.getID() !== this.touchId) return;
          const p = e.getUILocation();
          const dx = p.x - this.origin.x;
          const dy = p.y - this.origin.y;
          const len = Math.hypot(dx, dy);

          if (len < 6) {
            var _this$onVisual3;

            this.dir.set(0, 0);
            (_this$onVisual3 = this.onVisual) == null || _this$onVisual3.call(this, true, this.origin.x, this.origin.y, 0, 0);
            return;
          }

          const clamped = Math.min(len, this.maxRadius);
          const nx = dx / len;
          const ny = dy / len;
          const mag = clamped / this.maxRadius; // UI 坐标 y 向上，3D 世界向前为 -Z

          this.dir.set(nx * mag, -ny * mag);
          (_this$onVisual4 = this.onVisual) == null || _this$onVisual4.call(this, true, this.origin.x, this.origin.y, nx * clamped, ny * clamped);
        }

        onTouchEnd(e) {
          var _this$onVisual5;

          if (e.getID() !== this.touchId) return;
          this.touchId = null;
          this.dir.set(0, 0);
          (_this$onVisual5 = this.onVisual) == null || _this$onVisual5.call(this, false, 0, 0, 0, 0);
        }

        onKeyDown(e) {
          var _this$onDash3;

          if (!this.enabledInput) return;
          this.keys.add(e.keyCode);
          if (e.keyCode === KeyCode.SPACE) (_this$onDash3 = this.onDash) == null || _this$onDash3.call(this);
          this.syncKeys();
        }

        onKeyUp(e) {
          this.keys.delete(e.keyCode);
          if (!this.enabledInput) return;
          this.syncKeys();
        }

        syncKeys() {
          if (this.touchId !== null) return;
          const x = (this.keys.has(KeyCode.KEY_D) || this.keys.has(KeyCode.ARROW_RIGHT) ? 1 : 0) - (this.keys.has(KeyCode.KEY_A) || this.keys.has(KeyCode.ARROW_LEFT) ? 1 : 0);
          const z = (this.keys.has(KeyCode.KEY_S) || this.keys.has(KeyCode.ARROW_DOWN) ? 1 : 0) - (this.keys.has(KeyCode.KEY_W) || this.keys.has(KeyCode.ARROW_UP) ? 1 : 0);
          const len = Math.hypot(x, z);
          if (len > 0) this.dir.set(x / len, z / len);else this.dir.set(0, 0);
        }

      }) || _class));

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=a5eb366fcb24fee0c80bdfd35f4db4d9eecc4c76.js.map
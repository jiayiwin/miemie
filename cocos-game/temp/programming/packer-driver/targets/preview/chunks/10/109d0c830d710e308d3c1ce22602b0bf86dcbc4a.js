System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, __checkObsolete__, __checkObsoleteInNamespace__, BlockInputEvents, Button, Camera, Canvas, Color, director, Graphics, ImageAsset, Label, Node, Sprite, SpriteFrame, Texture2D, UITransform, view, Widget, sizeText, ZONE_NAMES, GameHud, _crd, UI_LAYER, C_RED, C_RED_DARK, C_CREAM, C_GOLD, C_NIGHT, C_INK, C_MASK;

  function _reportPossibleCrUseOfsizeText(extras) {
    _reporterNs.report("sizeText", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfZONE_NAMES(extras) {
    _reporterNs.report("ZONE_NAMES", "../level/catalog", _context.meta, extras);
  }

  _export("GameHud", void 0);

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
      __checkObsolete__ = _cc.__checkObsolete__;
      __checkObsoleteInNamespace__ = _cc.__checkObsoleteInNamespace__;
      BlockInputEvents = _cc.BlockInputEvents;
      Button = _cc.Button;
      Camera = _cc.Camera;
      Canvas = _cc.Canvas;
      Color = _cc.Color;
      director = _cc.director;
      Graphics = _cc.Graphics;
      ImageAsset = _cc.ImageAsset;
      Label = _cc.Label;
      Node = _cc.Node;
      Sprite = _cc.Sprite;
      SpriteFrame = _cc.SpriteFrame;
      Texture2D = _cc.Texture2D;
      UITransform = _cc.UITransform;
      view = _cc.view;
      Widget = _cc.Widget;
    }, function (_unresolved_2) {
      sizeText = _unresolved_2.sizeText;
    }, function (_unresolved_3) {
      ZONE_NAMES = _unresolved_3.ZONE_NAMES;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "a8d428HbWFI5r83wpG6AHin", "GameHud", undefined);
      /**
       * 原生 Cocos 2D 界面系统（标题页 / 游戏中 HUD / 虚拟摇杆 / 播报横幅 / 暂停 / 结算）
       * 全程使用 Cocos 原生 Graphics + Label + Sprite，零 DOM 兼容层、零高频离屏 Canvas 分配。
       */


      __checkObsolete__(['AssetManager', 'BlockInputEvents', 'Button', 'Camera', 'Canvas', 'Color', 'director', 'Graphics', 'ImageAsset', 'Label', 'Node', 'Sprite', 'SpriteFrame', 'Texture2D', 'UITransform', 'Vec2', 'view', 'Widget']);

      _export("UI_LAYER", UI_LAYER = 1 << 25);

      C_RED = new Color(188, 38, 42, 255);
      C_RED_DARK = new Color(138, 22, 28, 255);
      C_CREAM = new Color(252, 243, 224, 255);
      C_GOLD = new Color(246, 198, 78, 255);
      C_NIGHT = new Color(22, 30, 62, 232);
      C_INK = new Color(72, 24, 22, 255);
      C_MASK = new Color(10, 14, 34, 178);

      _export("GameHud", GameHud = class GameHud {
        constructor(fallbackParent, mainCam, cb) {
          var _director$getScene;

          this.canvasNode = void 0;
          this.uiCam = void 0;
          this.titleRoot = void 0;
          this.playRoot = void 0;
          this.pauseRoot = void 0;
          this.resultRoot = void 0;
          this.logoSprite = null;
          this.logoFallbackLabel = null;
          this.muteLabel = null;
          this.startBtnLabel = null;
          this.pauseBtnNode = void 0;
          this.dashBtnNode = void 0;
          // 虚拟摇杆
          this.stickNode = void 0;
          this.stickGfx = void 0;
          // HUD 动态文本与图形
          this.zoneLabel = void 0;
          this.diaLabel = void 0;
          this.sheepBadge = void 0;
          this.sheepLabel = void 0;
          this.clockLabel = void 0;
          this.goalCard = void 0;
          this.goalTitle = void 0;
          this.goalName = void 0;
          this.goalBarGfx = void 0;
          this.comboCard = void 0;
          this.comboLabel = void 0;
          this.dashBtnGfx = void 0;
          this.dashLabel = void 0;
          this.bannerNode = void 0;
          this.bannerTitle = void 0;
          this.bannerSub = void 0;
          this.bannerTimer = 0;
          this.resultTitle = void 0;
          this.resultBody = void 0;
          this.lastSec = -1;
          this.lastDia = '';
          this.lastZone = -1;
          this.lastSheep = -1;
          this.lastCombo = -1;
          this.lastGoalKey = '';
          this.lastChargeKey = '';
          this.cb = cb;
          var sceneRoot = (_director$getScene = director.getScene()) != null ? _director$getScene : fallbackParent;
          var vs = view.getVisibleSize();
          this.canvasNode = new Node('UICanvas');
          this.canvasNode.layer = UI_LAYER;
          this.canvasNode.parent = sceneRoot;
          this.canvasNode.setPosition(vs.width * 0.5, vs.height * 0.5, 0);
          var uiTr = this.canvasNode.addComponent(UITransform);
          uiTr.setContentSize(vs.width, vs.height);
          var canvas = this.canvasNode.addComponent(Canvas);
          canvas.alignCanvasWithScreen = true;
          var uiCamNode = new Node('UICamera');
          uiCamNode.layer = UI_LAYER;
          uiCamNode.parent = this.canvasNode; // 关键：正交相机必须位于 z=+1000 且 near=0, far=2000，否则 z=0 的 2D UI 会被近裁剪面全部裁掉！

          uiCamNode.setPosition(0, 0, 1000);
          this.uiCam = uiCamNode.addComponent(Camera);
          this.uiCam.projection = Camera.ProjectionType.ORTHO;
          this.uiCam.orthoHeight = vs.height * 0.5;
          this.uiCam.near = 0;
          this.uiCam.far = 2000;
          this.uiCam.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
          this.uiCam.visibility = UI_LAYER;
          this.uiCam.priority = 10;
          canvas.cameraComponent = this.uiCam;
          mainCam.visibility &= ~UI_LAYER;
          this.buildPlayHud();
          this.buildStickOverlay();
          this.buildBanner();
          this.buildTitleOverlay();
          this.buildPauseOverlay();
          this.buildResultOverlay();
          this.syncViewport();
          this.setMode('title');
        }
        /** 屏幕尺寸或横竖屏变化时同步 Canvas 与正交相机高度 */


        syncViewport() {
          var vs = view.getVisibleSize();
          this.canvasNode.setPosition(vs.width * 0.5, vs.height * 0.5, 0);
          var tr = this.canvasNode.getComponent(UITransform);
          if (tr) tr.setContentSize(vs.width, vs.height);
          this.uiCam.orthoHeight = vs.height * 0.5;

          for (var w of this.canvasNode.getComponentsInChildren(Widget)) {
            w.updateAlignment();
          }
        }
        /** 判断某个 UI 触点是否落在游玩态的功能按钮上（暂停/冲刺），避免同时触发摇杆 */


        isHudButtonHit(uiPos) {
          if (!this.playRoot.active) return true;

          var hit = n => {
            if (!n || !n.activeInHierarchy) return false;
            var tr = n.getComponent(UITransform);
            return tr ? tr.hitTest(uiPos) : false;
          };

          return hit(this.pauseBtnNode) || hit(this.dashBtnNode);
        }
        /** 更新虚拟摇杆视觉 */


        setStickVisual(active, ox, oy, dx, dy) {
          this.stickNode.active = active;
          if (!active) return;
          var vs = view.getVisibleSize();
          this.stickNode.setPosition(ox - vs.width * 0.5, oy - vs.height * 0.5, 0);
          var g = this.stickGfx;
          g.clear();
          g.fillColor = new Color(252, 243, 224, 42);
          g.circle(0, 0, 72);
          g.fill();
          g.lineWidth = 3;
          g.strokeColor = new Color(246, 198, 78, 170);
          g.circle(0, 0, 72);
          g.stroke();
          g.fillColor = new Color(188, 38, 42, 210);
          g.circle(dx, dy, 28);
          g.fill();
          g.lineWidth = 3;
          g.strokeColor = C_CREAM;
          g.circle(dx, dy, 28);
          g.stroke();
        }
        /** 异步加载官方 Logo 贴图到标题页 */


        bindUiBundle(uiBundle) {
          var applyTex = tex => {
            if (!this.logoSprite) return;
            var sf = new SpriteFrame();
            sf.texture = tex;
            this.logoSprite.spriteFrame = sf;
            if (this.logoFallbackLabel) this.logoFallbackLabel.node.active = false;
          };

          uiBundle.load('logo/texture', Texture2D, (err, tex) => {
            if (!err && tex) {
              applyTex(tex);
              return;
            }

            uiBundle.load('logo', ImageAsset, (err2, img) => {
              if (!err2 && img) {
                var t = new Texture2D();
                t.image = img;
                applyTex(t);
              }
            });
          });
        }

        setReady(ready) {
          if (this.startBtnLabel) {
            this.startBtnLabel.string = ready ? '开始滚年味' : '资源加载中...';
          }
        }

        setMode(mode) {
          this.titleRoot.active = mode === 'title';
          this.playRoot.active = mode === 'play' || mode === 'pause';
          this.pauseRoot.active = mode === 'pause';
          this.resultRoot.active = mode === 'result';
          if (mode !== 'play') this.stickNode.active = false;
        }

        showBanner(title, sub, duration) {
          if (sub === void 0) {
            sub = '';
          }

          if (duration === void 0) {
            duration = 2.6;
          }

          this.bannerTitle.string = title;
          this.bannerSub.string = sub;
          this.bannerNode.active = true;
          this.bannerTimer = duration;
        }

        showResult(r) {
          var d = (_crd && sizeText === void 0 ? (_reportPossibleCrUseOfsizeText({
            error: Error()
          }), sizeText) : sizeText)(r.R * 2);
          var best = (_crd && sizeText === void 0 ? (_reportPossibleCrUseOfsizeText({
            error: Error()
          }), sizeText) : sizeText)(Math.max(r.bestR, r.R) * 2);
          this.resultTitle.string = r.R >= 10 ? '羊气冲天 · 满城欢喜' : r.R >= 1 ? '年味满满 · 滚出院门' : '除夕夜 · 团圆小滚';
          this.resultBody.string = "\u6700\u7EC8\u76F4\u5F84\uFF1A" + d.n + " " + d.u + "\n" + ("\u5386\u53F2\u6700\u5927\uFF1A" + best.n + " " + best.u + "\n") + ("\u7C98\u8D77\u5E74\u5473\uFF1A" + r.picks + " \u4EF6\n") + ("\u6570\u5230\u5C0F\u7F8A\uFF1A" + r.sheep + " \u53EA\n") + ("\u6700\u9AD8\u8FDE\u6EDA\uFF1A" + r.maxCombo + " \u8FDE");
          this.setMode('result');
        }

        update(dt, snap) {
          if (this.bannerTimer > 0) {
            this.bannerTimer -= dt;
            if (this.bannerTimer <= 0) this.bannerNode.active = false;
          }

          if (!snap || !this.playRoot.active) return;

          if (snap.zone !== this.lastZone) {
            var _snap$zone;

            this.lastZone = snap.zone;
            this.zoneLabel.string = (_snap$zone = (_crd && ZONE_NAMES === void 0 ? (_reportPossibleCrUseOfZONE_NAMES({
              error: Error()
            }), ZONE_NAMES) : ZONE_NAMES)[snap.zone]) != null ? _snap$zone : '年夜饭桌';
          }

          var sz = (_crd && sizeText === void 0 ? (_reportPossibleCrUseOfsizeText({
            error: Error()
          }), sizeText) : sizeText)(snap.R * 2);
          var diaStr = sz.n + " " + sz.u;

          if (diaStr !== this.lastDia) {
            this.lastDia = diaStr;
            this.diaLabel.string = diaStr;
          }

          if (snap.sheep !== this.lastSheep) {
            this.lastSheep = snap.sheep;
            this.sheepBadge.active = snap.sheep > 0;
            this.sheepLabel.string = "\u6570\u7F8A " + snap.sheep;
          }

          var sec = Math.max(0, Math.ceil(snap.left));

          if (sec !== this.lastSec) {
            this.lastSec = sec;
            var v = (86400 - sec) % 86400;
            var hh = String(Math.floor(v / 3600)).padStart(2, '0');
            var mm = String(Math.floor(v / 60) % 60).padStart(2, '0');
            var ss = String(v % 60).padStart(2, '0');
            this.clockLabel.string = hh + ":" + mm + ":" + ss;
          }

          if (snap.combo !== this.lastCombo) {
            this.lastCombo = snap.combo;
            this.comboCard.active = snap.combo >= 3;
            if (snap.combo >= 3) this.comboLabel.string = "\u8FDE\u6EDA \xD7" + snap.combo;
          }

          var progStep = Math.min(20, Math.max(0, Math.round(snap.nextProg * 20)));
          var goalKey = snap.nextName + "|" + progStep;

          if (goalKey !== this.lastGoalKey) {
            this.lastGoalKey = goalKey;
            this.goalCard.active = !!snap.nextName;

            if (snap.nextName) {
              var ready = snap.nextProg >= 1;
              this.goalTitle.string = ready ? '现在可以滚走了！' : '下一个大目标';
              this.goalName.string = snap.nextName;
              this.drawProgressBar(this.goalBarGfx, 152, 10, progStep / 20, ready ? C_RED : C_GOLD);
            }
          }

          var chargeStep = snap.charges >= 1 ? 10 : Math.floor(snap.regen * 10);
          var chargeKey = snap.charges + "|" + chargeStep;

          if (chargeKey !== this.lastChargeKey) {
            this.lastChargeKey = chargeKey;
            var ok = snap.charges >= 1;
            this.drawCircleBtn(this.dashBtnGfx, 56, ok ? C_RED : C_NIGHT, ok ? C_GOLD : C_CREAM);
            this.dashLabel.string = ok ? '点火\n冲刺' : "\u56DE\u80FD\n" + chargeStep * 10 + "%";
          }
        }
        /* ==================== 界面搭建 ==================== */


        buildTitleOverlay() {
          this.titleRoot = this.mkFullLayer('TitleOverlay', new Color(16, 22, 54, 118), true); // Logo（未加载前显示标题文字兜底）

          var logoNode = this.mkNode('Logo', this.titleRoot, 460, 210);
          logoNode.setPosition(0, 235, 0);
          this.logoSprite = logoNode.addComponent(Sprite);
          this.logoSprite.sizeMode = Sprite.SizeMode.CUSTOM;
          this.logoFallbackLabel = this.mkLabel('LogoFallback', logoNode, '羊气冲天', 68, C_GOLD, 440, 100); // 副标题

          var sub = this.mkLabel('SubTitle', this.titleRoot, '2027 羊年贺岁 · 除夕滚年味', 28, C_CREAM, 600, 44);
          sub.node.setPosition(0, 96, 0); // 玩法提示卡

          var tipCard = this.mkPatch('TipCard', this.titleRoot, 520, 120, 24, C_NIGHT, C_GOLD, 3);
          tipCard.setPosition(0, -14, 0);
          var tipText = this.mkLabel('TipText', tipCard, '单指滑动滚雪球 · 双击或点右下角点火冲刺\n越滚越大，从年夜饭桌一路滚遍全城', 22, C_CREAM, 480, 86);
          tipText.lineHeight = 34; // 主开始按钮（毛毡红金风格）

          var startBtn = this.mkButton('StartBtn', this.titleRoot, 340, 88, 44, C_RED, C_GOLD, '开始滚年味', 34, C_CREAM, () => {
            this.cb.onStart();
          });
          startBtn.node.setPosition(0, -165, 0);
          this.startBtnLabel = startBtn.label; // 声音开关

          var muteBtn = this.mkButton('MuteBtn', this.titleRoot, 210, 62, 31, C_CREAM, C_RED, '声音：开', 24, C_INK, () => {
            var muted = this.cb.onToggleMute();
            if (this.muteLabel) this.muteLabel.string = muted ? '声音：关' : '声音：开';
          });
          muteBtn.node.setPosition(0, -268, 0);
          this.muteLabel = muteBtn.label;
        }

        buildPlayHud() {
          this.playRoot = this.mkFullLayer('PlayHud', null, false); // 左上：直径 + 区域牌

          var diaCard = this.mkPatch('DiaCard', this.playRoot, 240, 104, 26, C_RED, C_CREAM, 4);
          this.align(diaCard, {
            top: 48,
            left: 26
          });
          this.zoneLabel = this.mkLabel('Zone', diaCard, '年夜饭桌', 20, C_GOLD, 200, 28);
          this.zoneLabel.node.setPosition(0, 24, 0);
          this.diaLabel = this.mkLabel('Dia', diaCard, '5.6 cm', 34, C_CREAM, 210, 44);
          this.diaLabel.node.setPosition(0, -14, 0); // 左上偏下：数羊牌

          this.sheepBadge = this.mkPatch('SheepBadge', this.playRoot, 146, 46, 20, C_CREAM, C_RED, 3);
          this.align(this.sheepBadge, {
            top: 164,
            left: 26
          });
          this.sheepLabel = this.mkLabel('SheepLbl', this.sheepBadge, '数羊 0', 22, C_INK, 128, 32);
          this.sheepBadge.active = false; // 右上：零点倒计时 + 暂停

          var clockCard = this.mkPatch('ClockCard', this.playRoot, 194, 54, 18, C_NIGHT, C_CREAM, 3);
          this.align(clockCard, {
            top: 52,
            right: 102
          });
          this.clockLabel = this.mkLabel('ClockLbl', clockCard, '23:54:00', 26, C_CREAM, 174, 36);
          var pauseBtn = this.mkButton('PauseBtn', this.playRoot, 68, 54, 18, C_CREAM, C_RED, '暂停', 20, C_INK, () => {
            this.cb.onPause(true);
          });
          this.align(pauseBtn.node, {
            top: 52,
            right: 24
          });
          this.pauseBtnNode = pauseBtn.node; // 右上偏下：下一个大目标

          this.goalCard = this.mkPatch('GoalCard', this.playRoot, 194, 92, 20, C_CREAM, C_GOLD, 3);
          this.align(this.goalCard, {
            top: 118,
            right: 24
          });
          this.goalTitle = this.mkLabel('GoalTitle', this.goalCard, '下一个大目标', 16, C_RED_DARK, 170, 22);
          this.goalTitle.node.setPosition(0, 26, 0);
          this.goalName = this.mkLabel('GoalName', this.goalCard, '压岁钱', 24, C_INK, 170, 30);
          this.goalName.node.setPosition(0, 0, 0);
          var barNode = this.mkNode('GoalBar', this.goalCard, 152, 12);
          barNode.setPosition(0, -26, 0);
          this.goalBarGfx = barNode.addComponent(Graphics); // 左下：连滚牌

          this.comboCard = this.mkPatch('ComboCard', this.playRoot, 186, 56, 24, C_GOLD, C_RED, 3);
          this.align(this.comboCard, {
            bottom: 64,
            left: 26
          });
          this.comboLabel = this.mkLabel('ComboLbl', this.comboCard, '连滚 ×3', 26, C_INK, 168, 36);
          this.comboCard.active = false; // 右下：炮仗点火冲刺按钮

          var dashNode = this.mkNode('DashBtn', this.playRoot, 118, 118);
          this.align(dashNode, {
            bottom: 62,
            right: 32
          });
          this.dashBtnGfx = dashNode.addComponent(Graphics);
          this.drawCircleBtn(this.dashBtnGfx, 56, C_RED, C_GOLD);
          this.dashLabel = this.mkLabel('DashLbl', dashNode, '点火\n冲刺', 24, C_CREAM, 96, 62);
          this.dashLabel.lineHeight = 28;
          dashNode.addComponent(Button);
          dashNode.on(Button.EventType.CLICK, () => this.cb.onDash());
          this.dashBtnNode = dashNode;
        }

        buildStickOverlay() {
          this.stickNode = this.mkNode('VirtualStick', this.canvasNode, 160, 160);
          this.stickGfx = this.stickNode.addComponent(Graphics);
          this.stickNode.active = false;
        }

        buildBanner() {
          this.bannerNode = this.mkPatch('Banner', this.canvasNode, 440, 108, 28, C_RED, C_GOLD, 4);
          this.align(this.bannerNode, {
            top: 224,
            hCenter: true
          });
          this.bannerTitle = this.mkLabel('BannerTitle', this.bannerNode, '', 32, C_CREAM, 400, 40);
          this.bannerTitle.node.setPosition(0, 18, 0);
          this.bannerSub = this.mkLabel('BannerSub', this.bannerNode, '', 22, C_GOLD, 400, 30);
          this.bannerSub.node.setPosition(0, -22, 0);
          this.bannerNode.active = false;
        }

        buildPauseOverlay() {
          this.pauseRoot = this.mkFullLayer('PauseOverlay', C_MASK, true);
          var panel = this.mkPatch('PausePanel', this.pauseRoot, 460, 360, 30, C_CREAM, C_RED, 5);
          var title = this.mkLabel('PauseTitle', panel, '歇口气', 38, C_INK, 300, 50);
          title.node.setPosition(0, 114, 0);
          var resume = this.mkButton('ResumeBtn', panel, 280, 72, 36, C_RED, C_GOLD, '继续滚动', 28, C_CREAM, () => {
            this.cb.onPause(false);
          });
          resume.node.setPosition(0, 22, 0);
          var restart = this.mkButton('RestartBtn', panel, 280, 72, 36, C_NIGHT, C_CREAM, '重新开局', 28, C_CREAM, () => {
            this.cb.onRestart();
          });
          restart.node.setPosition(0, -76, 0);
        }

        buildResultOverlay() {
          this.resultRoot = this.mkFullLayer('ResultOverlay', C_MASK, true);
          var panel = this.mkPatch('ResultPanel', this.resultRoot, 520, 520, 32, C_CREAM, C_RED, 5);
          this.resultTitle = this.mkLabel('ResultTitle', panel, '零点钟声响了！', 34, C_RED, 460, 48);
          this.resultTitle.node.setPosition(0, 185, 0);
          this.resultBody = this.mkLabel('ResultBody', panel, '', 26, C_INK, 440, 240);
          this.resultBody.lineHeight = 44;
          this.resultBody.node.setPosition(0, 20, 0);
          var again = this.mkButton('AgainBtn', panel, 300, 80, 40, C_RED, C_GOLD, '再来一局', 32, C_CREAM, () => {
            this.cb.onRestart();
          });
          again.node.setPosition(0, -168, 0);
        }
        /* ==================== 基础控件工具 ==================== */


        mkNode(name, parent, w, h) {
          var n = new Node(name);
          n.layer = UI_LAYER;
          n.parent = parent;
          n.addComponent(UITransform).setContentSize(w, h);
          return n;
        }

        mkFullLayer(name, bg, blockInput) {
          var vs = view.getVisibleSize();
          var n = this.mkNode(name, this.canvasNode, vs.width, vs.height);
          var w = n.addComponent(Widget);
          w.isAlignTop = w.isAlignBottom = w.isAlignLeft = w.isAlignRight = true;
          w.top = w.bottom = w.left = w.right = 0;
          if (blockInput) n.addComponent(BlockInputEvents);

          if (bg) {
            var g = n.addComponent(Graphics);
            g.fillColor = bg;
            g.rect(-2000, -2000, 4000, 4000);
            g.fill();
          }

          return n;
        }

        mkPatch(name, parent, w, h, r, fill, stroke, sw) {
          var n = this.mkNode(name, parent, w, h);
          var g = n.addComponent(Graphics);
          g.fillColor = new Color(10, 12, 24, 96);
          g.roundRect(-w / 2, -h / 2 - 5, w, h, r);
          g.fill();
          g.fillColor = fill;
          g.roundRect(-w / 2, -h / 2, w, h, r);
          g.fill();
          g.lineWidth = sw;
          g.strokeColor = stroke;
          g.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, Math.max(4, r - 4));
          g.stroke();
          return n;
        }

        mkLabel(name, parent, text, size, color, w, h) {
          var n = this.mkNode(name, parent, w, h);
          var lb = n.addComponent(Label);
          lb.string = text;
          lb.fontSize = size;
          lb.lineHeight = Math.round(size * 1.25);
          lb.color = color;
          lb.horizontalAlign = Label.HorizontalAlign.CENTER;
          lb.verticalAlign = Label.VerticalAlign.CENTER;
          lb.overflow = Label.Overflow.SHRINK;
          return lb;
        }

        mkButton(name, parent, w, h, r, fill, stroke, text, fontSize, textColor, onClick) {
          var n = this.mkPatch(name, parent, w, h, r, fill, stroke, 4);
          var label = this.mkLabel(name + "_Lbl", n, text, fontSize, textColor, w - 20, h - 10);
          n.addComponent(Button);
          n.on(Button.EventType.CLICK, onClick);
          return {
            node: n,
            label
          };
        }

        drawCircleBtn(g, radius, fill, stroke) {
          g.clear();
          g.fillColor = new Color(10, 12, 24, 110);
          g.circle(0, -5, radius);
          g.fill();
          g.fillColor = fill;
          g.circle(0, 0, radius);
          g.fill();
          g.lineWidth = 4;
          g.strokeColor = stroke;
          g.circle(0, 0, radius - 5);
          g.stroke();
        }

        drawProgressBar(g, w, h, p, fill) {
          g.clear();
          g.fillColor = new Color(72, 24, 22, 48);
          g.roundRect(-w / 2, -h / 2, w, h, h / 2);
          g.fill();
          var fw = Math.max(h, w * Math.min(1, Math.max(0, p)));

          if (p > 0.001) {
            g.fillColor = fill;
            g.roundRect(-w / 2, -h / 2, fw, h, h / 2);
            g.fill();
          }
        }

        align(n, cfg) {
          var w = n.addComponent(Widget);

          if (cfg.top !== undefined) {
            w.isAlignTop = true;
            w.top = cfg.top;
          }

          if (cfg.bottom !== undefined) {
            w.isAlignBottom = true;
            w.bottom = cfg.bottom;
          }

          if (cfg.left !== undefined) {
            w.isAlignLeft = true;
            w.left = cfg.left;
          }

          if (cfg.right !== undefined) {
            w.isAlignRight = true;
            w.right = cfg.right;
          }

          if (cfg.hCenter) {
            w.isAlignHorizontalCenter = true;
          }
        }

      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=109d0c830d710e308d3c1ce22602b0bf86dcbc4a.js.map
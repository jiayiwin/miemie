/**
 * 原生 Cocos 2D 界面系统（标题页 / 游戏中 HUD / 虚拟摇杆 / 播报横幅 / 暂停 / 结算）
 * 全程使用 Cocos 原生 Graphics + Label + Sprite，零 DOM 兼容层、零高频离屏 Canvas 分配。
 */
import {
  AssetManager,
  BlockInputEvents,
  Button,
  Camera,
  Canvas,
  Color,
  director,
  Graphics,
  ImageAsset,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
  Vec2,
  view,
  Widget,
} from 'cc';
import { sizeText } from '../core/math';
import { ZONE_NAMES } from '../level/catalog';

export const UI_LAYER = 1 << 25;

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onPause: (p: boolean) => void;
  onDash: () => void;
  onToggleMute: () => boolean;
}

export interface HudSnapshot {
  R: number;
  zone: number;
  picks: number;
  sheep: number;
  left: number;
  charges: number;
  regen: number;
  combo: number;
  nextName: string;
  nextProg: number;
}

export interface ResultSnapshot {
  R: number;
  picks: number;
  sheep: number;
  maxCombo: number;
  bestR: number;
}

const C_RED = new Color(188, 38, 42, 255);
const C_RED_DARK = new Color(138, 22, 28, 255);
const C_CREAM = new Color(252, 243, 224, 255);
const C_GOLD = new Color(246, 198, 78, 255);
const C_NIGHT = new Color(22, 30, 62, 232);
const C_INK = new Color(72, 24, 22, 255);
const C_MASK = new Color(10, 14, 34, 178);

export class GameHud {
  readonly canvasNode: Node;
  readonly uiCam: Camera;

  private titleRoot!: Node;
  private playRoot!: Node;
  private pauseRoot!: Node;
  private resultRoot!: Node;
  private logoSprite: Sprite | null = null;
  private logoFallbackLabel: Label | null = null;
  private muteLabel: Label | null = null;
  private startBtnLabel: Label | null = null;
  private pauseBtnNode!: Node;
  private dashBtnNode!: Node;

  // 虚拟摇杆
  private stickNode!: Node;
  private stickGfx!: Graphics;

  // HUD 动态文本与图形
  private zoneLabel!: Label;
  private diaLabel!: Label;
  private sheepBadge!: Node;
  private sheepLabel!: Label;
  private clockLabel!: Label;
  private goalCard!: Node;
  private goalTitle!: Label;
  private goalName!: Label;
  private goalBarGfx!: Graphics;
  private comboCard!: Node;
  private comboLabel!: Label;
  private dashBtnGfx!: Graphics;
  private dashLabel!: Label;
  private bannerNode!: Node;
  private bannerTitle!: Label;
  private bannerSub!: Label;
  private bannerTimer = 0;

  private resultTitle!: Label;
  private resultBody!: Label;

  private lastSec = -1;
  private lastDia = '';
  private lastZone = -1;
  private lastSheep = -1;
  private lastCombo = -1;
  private lastGoalKey = '';
  private lastChargeKey = '';

  constructor(fallbackParent: Node, mainCam: Camera, private cb: HudCallbacks) {
    const sceneRoot = director.getScene() ?? fallbackParent;
    const vs = view.getVisibleSize();

    this.canvasNode = new Node('UICanvas');
    this.canvasNode.layer = UI_LAYER;
    this.canvasNode.parent = sceneRoot;
    this.canvasNode.setPosition(vs.width * 0.5, vs.height * 0.5, 0);
    const uiTr = this.canvasNode.addComponent(UITransform);
    uiTr.setContentSize(vs.width, vs.height);
    const canvas = this.canvasNode.addComponent(Canvas);
    canvas.alignCanvasWithScreen = true;

    const uiCamNode = new Node('UICamera');
    uiCamNode.layer = UI_LAYER;
    uiCamNode.parent = this.canvasNode;
    // 关键：正交相机必须位于 z=+1000 且 near=0, far=2000，否则 z=0 的 2D UI 会被近裁剪面全部裁掉！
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
    const vs = view.getVisibleSize();
    this.canvasNode.setPosition(vs.width * 0.5, vs.height * 0.5, 0);
    const tr = this.canvasNode.getComponent(UITransform);
    if (tr) tr.setContentSize(vs.width, vs.height);
    this.uiCam.orthoHeight = vs.height * 0.5;
    for (const w of this.canvasNode.getComponentsInChildren(Widget)) {
      w.updateAlignment();
    }
  }

  /** 判断某个 UI 触点是否落在游玩态的功能按钮上（暂停/冲刺），避免同时触发摇杆 */
  isHudButtonHit(uiPos: Vec2): boolean {
    if (!this.playRoot.active) return true;
    const hit = (n: Node | undefined) => {
      if (!n || !n.activeInHierarchy) return false;
      const tr = n.getComponent(UITransform);
      return tr ? tr.hitTest(uiPos) : false;
    };
    return hit(this.pauseBtnNode) || hit(this.dashBtnNode);
  }

  /** 更新虚拟摇杆视觉 */
  setStickVisual(active: boolean, ox: number, oy: number, dx: number, dy: number) {
    this.stickNode.active = active;
    if (!active) return;
    const vs = view.getVisibleSize();
    this.stickNode.setPosition(ox - vs.width * 0.5, oy - vs.height * 0.5, 0);
    const g = this.stickGfx;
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
  bindUiBundle(uiBundle: AssetManager.Bundle) {
    const applyTex = (tex: Texture2D) => {
      if (!this.logoSprite) return;
      const sf = new SpriteFrame();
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
          const t = new Texture2D();
          t.image = img;
          applyTex(t);
        }
      });
    });
  }

  setReady(ready: boolean) {
    if (this.startBtnLabel) {
      this.startBtnLabel.string = ready ? '开始滚年味' : '资源加载中...';
    }
  }

  setMode(mode: 'title' | 'play' | 'pause' | 'result') {
    this.titleRoot.active = mode === 'title';
    this.playRoot.active = mode === 'play' || mode === 'pause';
    this.pauseRoot.active = mode === 'pause';
    this.resultRoot.active = mode === 'result';
    if (mode !== 'play') this.stickNode.active = false;
  }

  showBanner(title: string, sub = '', duration = 2.6) {
    this.bannerTitle.string = title;
    this.bannerSub.string = sub;
    this.bannerNode.active = true;
    this.bannerTimer = duration;
  }

  showResult(r: ResultSnapshot) {
    const d = sizeText(r.R * 2);
    const best = sizeText(Math.max(r.bestR, r.R) * 2);
    this.resultTitle.string = r.R >= 10 ? '羊气冲天 · 满城欢喜' : r.R >= 1 ? '年味满满 · 滚出院门' : '除夕夜 · 团圆小滚';
    this.resultBody.string =
      `最终直径：${d.n} ${d.u}\n` +
      `历史最大：${best.n} ${best.u}\n` +
      `粘起年味：${r.picks} 件\n` +
      `数到小羊：${r.sheep} 只\n` +
      `最高连滚：${r.maxCombo} 连`;
    this.setMode('result');
  }

  update(dt: number, snap: HudSnapshot | null) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerNode.active = false;
    }
    if (!snap || !this.playRoot.active) return;

    if (snap.zone !== this.lastZone) {
      this.lastZone = snap.zone;
      this.zoneLabel.string = ZONE_NAMES[snap.zone] ?? '年夜饭桌';
    }

    const sz = sizeText(snap.R * 2);
    const diaStr = `${sz.n} ${sz.u}`;
    if (diaStr !== this.lastDia) {
      this.lastDia = diaStr;
      this.diaLabel.string = diaStr;
    }

    if (snap.sheep !== this.lastSheep) {
      this.lastSheep = snap.sheep;
      this.sheepBadge.active = snap.sheep > 0;
      this.sheepLabel.string = `数羊 ${snap.sheep}`;
    }

    const sec = Math.max(0, Math.ceil(snap.left));
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      const v = (86400 - sec) % 86400;
      const hh = String(Math.floor(v / 3600)).padStart(2, '0');
      const mm = String(Math.floor(v / 60) % 60).padStart(2, '0');
      const ss = String(v % 60).padStart(2, '0');
      this.clockLabel.string = `${hh}:${mm}:${ss}`;
    }

    if (snap.combo !== this.lastCombo) {
      this.lastCombo = snap.combo;
      this.comboCard.active = snap.combo >= 3;
      if (snap.combo >= 3) this.comboLabel.string = `连滚 ×${snap.combo}`;
    }

    const progStep = Math.min(20, Math.max(0, Math.round(snap.nextProg * 20)));
    const goalKey = `${snap.nextName}|${progStep}`;
    if (goalKey !== this.lastGoalKey) {
      this.lastGoalKey = goalKey;
      this.goalCard.active = !!snap.nextName;
      if (snap.nextName) {
        const ready = snap.nextProg >= 1;
        this.goalTitle.string = ready ? '现在可以滚走了！' : '下一个大目标';
        this.goalName.string = snap.nextName;
        this.drawProgressBar(this.goalBarGfx, 152, 10, progStep / 20, ready ? C_RED : C_GOLD);
      }
    }

    const chargeStep = snap.charges >= 1 ? 10 : Math.floor(snap.regen * 10);
    const chargeKey = `${snap.charges}|${chargeStep}`;
    if (chargeKey !== this.lastChargeKey) {
      this.lastChargeKey = chargeKey;
      const ok = snap.charges >= 1;
      this.drawCircleBtn(this.dashBtnGfx, 56, ok ? C_RED : C_NIGHT, ok ? C_GOLD : C_CREAM);
      this.dashLabel.string = ok ? '点火\n冲刺' : `回能\n${chargeStep * 10}%`;
    }
  }

  /* ==================== 界面搭建 ==================== */

  private buildTitleOverlay() {
    this.titleRoot = this.mkFullLayer('TitleOverlay', new Color(16, 22, 54, 118), true);

    // Logo（未加载前显示标题文字兜底）
    const logoNode = this.mkNode('Logo', this.titleRoot, 460, 210);
    logoNode.setPosition(0, 235, 0);
    this.logoSprite = logoNode.addComponent(Sprite);
    this.logoSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.logoFallbackLabel = this.mkLabel('LogoFallback', logoNode, '羊气冲天', 68, C_GOLD, 440, 100);

    // 副标题
    const sub = this.mkLabel('SubTitle', this.titleRoot, '2027 羊年贺岁 · 除夕滚年味', 28, C_CREAM, 600, 44);
    sub.node.setPosition(0, 96, 0);

    // 玩法提示卡
    const tipCard = this.mkPatch('TipCard', this.titleRoot, 520, 120, 24, C_NIGHT, C_GOLD, 3);
    tipCard.setPosition(0, -14, 0);
    const tipText = this.mkLabel(
      'TipText',
      tipCard,
      '单指滑动滚雪球 · 双击或点右下角点火冲刺\n越滚越大，从年夜饭桌一路滚遍全城',
      22,
      C_CREAM,
      480,
      86
    );
    tipText.lineHeight = 34;

    // 主开始按钮（毛毡红金风格）
    const startBtn = this.mkButton('StartBtn', this.titleRoot, 340, 88, 44, C_RED, C_GOLD, '开始滚年味', 34, C_CREAM, () => {
      this.cb.onStart();
    });
    startBtn.node.setPosition(0, -165, 0);
    this.startBtnLabel = startBtn.label;

    // 声音开关
    const muteBtn = this.mkButton('MuteBtn', this.titleRoot, 210, 62, 31, C_CREAM, C_RED, '声音：开', 24, C_INK, () => {
      const muted = this.cb.onToggleMute();
      if (this.muteLabel) this.muteLabel.string = muted ? '声音：关' : '声音：开';
    });
    muteBtn.node.setPosition(0, -268, 0);
    this.muteLabel = muteBtn.label;
  }

  private buildPlayHud() {
    this.playRoot = this.mkFullLayer('PlayHud', null, false);

    // 左上：直径 + 区域牌
    const diaCard = this.mkPatch('DiaCard', this.playRoot, 240, 104, 26, C_RED, C_CREAM, 4);
    this.align(diaCard, { top: 48, left: 26 });
    this.zoneLabel = this.mkLabel('Zone', diaCard, '年夜饭桌', 20, C_GOLD, 200, 28);
    this.zoneLabel.node.setPosition(0, 24, 0);
    this.diaLabel = this.mkLabel('Dia', diaCard, '5.6 cm', 34, C_CREAM, 210, 44);
    this.diaLabel.node.setPosition(0, -14, 0);

    // 左上偏下：数羊牌
    this.sheepBadge = this.mkPatch('SheepBadge', this.playRoot, 146, 46, 20, C_CREAM, C_RED, 3);
    this.align(this.sheepBadge, { top: 164, left: 26 });
    this.sheepLabel = this.mkLabel('SheepLbl', this.sheepBadge, '数羊 0', 22, C_INK, 128, 32);
    this.sheepBadge.active = false;

    // 右上：零点倒计时 + 暂停
    const clockCard = this.mkPatch('ClockCard', this.playRoot, 194, 54, 18, C_NIGHT, C_CREAM, 3);
    this.align(clockCard, { top: 52, right: 102 });
    this.clockLabel = this.mkLabel('ClockLbl', clockCard, '23:54:00', 26, C_CREAM, 174, 36);

    const pauseBtn = this.mkButton('PauseBtn', this.playRoot, 68, 54, 18, C_CREAM, C_RED, '暂停', 20, C_INK, () => {
      this.cb.onPause(true);
    });
    this.align(pauseBtn.node, { top: 52, right: 24 });
    this.pauseBtnNode = pauseBtn.node;

    // 右上偏下：下一个大目标
    this.goalCard = this.mkPatch('GoalCard', this.playRoot, 194, 92, 20, C_CREAM, C_GOLD, 3);
    this.align(this.goalCard, { top: 118, right: 24 });
    this.goalTitle = this.mkLabel('GoalTitle', this.goalCard, '下一个大目标', 16, C_RED_DARK, 170, 22);
    this.goalTitle.node.setPosition(0, 26, 0);
    this.goalName = this.mkLabel('GoalName', this.goalCard, '压岁钱', 24, C_INK, 170, 30);
    this.goalName.node.setPosition(0, 0, 0);
    const barNode = this.mkNode('GoalBar', this.goalCard, 152, 12);
    barNode.setPosition(0, -26, 0);
    this.goalBarGfx = barNode.addComponent(Graphics);

    // 左下：连滚牌
    this.comboCard = this.mkPatch('ComboCard', this.playRoot, 186, 56, 24, C_GOLD, C_RED, 3);
    this.align(this.comboCard, { bottom: 64, left: 26 });
    this.comboLabel = this.mkLabel('ComboLbl', this.comboCard, '连滚 ×3', 26, C_INK, 168, 36);
    this.comboCard.active = false;

    // 右下：炮仗点火冲刺按钮
    const dashNode = this.mkNode('DashBtn', this.playRoot, 118, 118);
    this.align(dashNode, { bottom: 62, right: 32 });
    this.dashBtnGfx = dashNode.addComponent(Graphics);
    this.drawCircleBtn(this.dashBtnGfx, 56, C_RED, C_GOLD);
    this.dashLabel = this.mkLabel('DashLbl', dashNode, '点火\n冲刺', 24, C_CREAM, 96, 62);
    this.dashLabel.lineHeight = 28;
    dashNode.addComponent(Button);
    dashNode.on(Button.EventType.CLICK, () => this.cb.onDash());
    this.dashBtnNode = dashNode;
  }

  private buildStickOverlay() {
    this.stickNode = this.mkNode('VirtualStick', this.canvasNode, 160, 160);
    this.stickGfx = this.stickNode.addComponent(Graphics);
    this.stickNode.active = false;
  }

  private buildBanner() {
    this.bannerNode = this.mkPatch('Banner', this.canvasNode, 440, 108, 28, C_RED, C_GOLD, 4);
    this.align(this.bannerNode, { top: 224, hCenter: true });
    this.bannerTitle = this.mkLabel('BannerTitle', this.bannerNode, '', 32, C_CREAM, 400, 40);
    this.bannerTitle.node.setPosition(0, 18, 0);
    this.bannerSub = this.mkLabel('BannerSub', this.bannerNode, '', 22, C_GOLD, 400, 30);
    this.bannerSub.node.setPosition(0, -22, 0);
    this.bannerNode.active = false;
  }

  private buildPauseOverlay() {
    this.pauseRoot = this.mkFullLayer('PauseOverlay', C_MASK, true);
    const panel = this.mkPatch('PausePanel', this.pauseRoot, 460, 360, 30, C_CREAM, C_RED, 5);
    const title = this.mkLabel('PauseTitle', panel, '歇口气', 38, C_INK, 300, 50);
    title.node.setPosition(0, 114, 0);

    const resume = this.mkButton('ResumeBtn', panel, 280, 72, 36, C_RED, C_GOLD, '继续滚动', 28, C_CREAM, () => {
      this.cb.onPause(false);
    });
    resume.node.setPosition(0, 22, 0);

    const restart = this.mkButton('RestartBtn', panel, 280, 72, 36, C_NIGHT, C_CREAM, '重新开局', 28, C_CREAM, () => {
      this.cb.onRestart();
    });
    restart.node.setPosition(0, -76, 0);
  }

  private buildResultOverlay() {
    this.resultRoot = this.mkFullLayer('ResultOverlay', C_MASK, true);
    const panel = this.mkPatch('ResultPanel', this.resultRoot, 520, 520, 32, C_CREAM, C_RED, 5);
    this.resultTitle = this.mkLabel('ResultTitle', panel, '零点钟声响了！', 34, C_RED, 460, 48);
    this.resultTitle.node.setPosition(0, 185, 0);

    this.resultBody = this.mkLabel('ResultBody', panel, '', 26, C_INK, 440, 240);
    this.resultBody.lineHeight = 44;
    this.resultBody.node.setPosition(0, 20, 0);

    const again = this.mkButton('AgainBtn', panel, 300, 80, 40, C_RED, C_GOLD, '再来一局', 32, C_CREAM, () => {
      this.cb.onRestart();
    });
    again.node.setPosition(0, -168, 0);
  }

  /* ==================== 基础控件工具 ==================== */

  private mkNode(name: string, parent: Node, w: number, h: number): Node {
    const n = new Node(name);
    n.layer = UI_LAYER;
    n.parent = parent;
    n.addComponent(UITransform).setContentSize(w, h);
    return n;
  }

  private mkFullLayer(name: string, bg: Color | null, blockInput: boolean): Node {
    const vs = view.getVisibleSize();
    const n = this.mkNode(name, this.canvasNode, vs.width, vs.height);
    const w = n.addComponent(Widget);
    w.isAlignTop = w.isAlignBottom = w.isAlignLeft = w.isAlignRight = true;
    w.top = w.bottom = w.left = w.right = 0;
    if (blockInput) n.addComponent(BlockInputEvents);
    if (bg) {
      const g = n.addComponent(Graphics);
      g.fillColor = bg;
      g.rect(-2000, -2000, 4000, 4000);
      g.fill();
    }
    return n;
  }

  private mkPatch(name: string, parent: Node, w: number, h: number, r: number, fill: Color, stroke: Color, sw: number): Node {
    const n = this.mkNode(name, parent, w, h);
    const g = n.addComponent(Graphics);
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

  private mkLabel(name: string, parent: Node, text: string, size: number, color: Color, w: number, h: number): Label {
    const n = this.mkNode(name, parent, w, h);
    const lb = n.addComponent(Label);
    lb.string = text;
    lb.fontSize = size;
    lb.lineHeight = Math.round(size * 1.25);
    lb.color = color;
    lb.horizontalAlign = Label.HorizontalAlign.CENTER;
    lb.verticalAlign = Label.VerticalAlign.CENTER;
    lb.overflow = Label.Overflow.SHRINK;
    return lb;
  }

  private mkButton(
    name: string,
    parent: Node,
    w: number,
    h: number,
    r: number,
    fill: Color,
    stroke: Color,
    text: string,
    fontSize: number,
    textColor: Color,
    onClick: () => void
  ): { node: Node; label: Label } {
    const n = this.mkPatch(name, parent, w, h, r, fill, stroke, 4);
    const label = this.mkLabel(`${name}_Lbl`, n, text, fontSize, textColor, w - 20, h - 10);
    n.addComponent(Button);
    n.on(Button.EventType.CLICK, onClick);
    return { node: n, label };
  }

  private drawCircleBtn(g: Graphics, radius: number, fill: Color, stroke: Color) {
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

  private drawProgressBar(g: Graphics, w: number, h: number, p: number, fill: Color) {
    g.clear();
    g.fillColor = new Color(72, 24, 22, 48);
    g.roundRect(-w / 2, -h / 2, w, h, h / 2);
    g.fill();
    const fw = Math.max(h, w * Math.min(1, Math.max(0, p)));
    if (p > 0.001) {
      g.fillColor = fill;
      g.roundRect(-w / 2, -h / 2, fw, h, h / 2);
      g.fill();
    }
  }

  private align(n: Node, cfg: { top?: number; bottom?: number; left?: number; right?: number; hCenter?: boolean }) {
    const w = n.addComponent(Widget);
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
}

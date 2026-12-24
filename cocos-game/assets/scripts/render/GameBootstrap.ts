/**
 * Cocos Creator 3.8.8 完整主控脚本
 * 包含：标题/游玩/暂停/结算完整流程、主角卷毛小羊「小未」、圆桌与旋转转盘、分区域地面、
 * 视距裁剪与 GPU Instancing 道具渲染、动态分区流式 BGM、原生 2D HUD 与竖横屏自适应。
 */
import {
  _decorator,
  assetManager,
  AssetManager,
  AudioClip,
  AudioSource,
  Camera,
  Color,
  Component,
  DirectionalLight,
  EffectAsset,
  instantiate,
  JsonAsset,
  Material,
  MeshRenderer,
  Node,
  Prefab,
  primitives,
  Quat,
  ResolutionPolicy,
  screen,
  Texture2D,
  utils,
  Vec3,
  Vec4,
  view,
} from 'cc';
import { CATALOG, idx, ZONE_NAMES } from '../level/catalog';
import { buildLayout } from '../level/layout';
import { Dims, FL_LIE, TABLE, World } from '../level/world';
import { Sim, TUNE } from '../game/sim';
import { loadSave, putSave } from '../game/save';
import { TouchStick } from '../core/TouchStick';
import { GameHud } from './GameHud';

const { ccclass, property } = _decorator;

interface PropMetaEntry {
  half: [number, number, number];
  page: number;
}

const TRACKS = ['m_table', 'm_yard', 'm_street', 'm_city'] as const;
const GOALS = [
  'coin', 'orange', 'teacup', 'bowl', 'dumplings', 'stool', 'cat', 'grandma',
  'table', 'stonelion', 'plumtree', 'car', 'gate', 'bus', 'shop', 'house',
  'house2', 'train', 'apartment', 'drumtower', 'pagoda', 'citygate', 'ferris', 'tvtower', 'sheep_hill',
];
const COMBO_CALL: Record<number, string> = {
  10: '羊羊得意',
  25: '神采飞羊',
  50: '羊眉吐气',
  100: '羊气冲天',
};
const MILE_CALL: Record<number, [string, string]> = {
  0.05: ['十厘米', '现在有一个大馒头了'],
  0.1: ['二十厘米', '现在有一颗柚子了'],
  0.25: ['半米', '现在有一口铁锅了'],
  0.5: ['一米', '现在有一张八仙桌了'],
  1: ['两米', '院门那么宽了'],
  2.5: ['五米', '两层楼那么高了'],
  5: ['十米', '一棵老槐树那么大'],
  10: ['二十米', '一条街那么宽了'],
  15: ['三十米', '一栋居民楼那么大'],
  25: ['五十米', '一座宝塔那么大'],
  40: ['八十米', '半个体育场那么大'],
  60: ['一百二十米', '一座小山那么大'],
};
const ZONE_SUB = [
  '',
  '桌子底下，年味更大',
  '小心，年兽也来赶集',
  '现在，轮到房子怕你了',
];

@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  @property(EffectAsset)
  public standardEffect: EffectAsset | null = null;

  private mode: 'title' | 'play' | 'pause' | 'result' = 'title';
  private save = loadSave();
  private sim: Sim | null = null;
  private world: World | null = null;
  private dims: Dims = {};
  private stick!: TouchStick;
  private hud!: GameHud;

  private camNode!: Node;
  private cam!: Camera;
  private tableNode!: Node;
  private susanNode!: Node;
  private ballNode!: Node;
  private ballMat!: Material;
  private heroNode!: Node;
  private heroModel: Node | null = null;
  private attachedRoot!: Node;
  private propsRoot!: Node;

  private bgm: AudioSource | null = null;
  private musicBundle: AssetManager.Bundle | null = null;
  private currentTrack = '';
  private muted = false;

  private stageBundle: AssetManager.Bundle | null = null;
  private propNodes = new Map<number, Node>();
  private propUsesFallback = new Set<number>();
  private prefabs = new Map<string, Prefab>();
  private loadingPrefabs = new Set<string>();
  private propPage = new Map<string, number>();
  private pageMats: Material[] = [];
  private fallbackMesh = utils.MeshUtils.createMesh(primitives.box({ width: 1, height: 1, length: 1 }));
  private fallbackMat: Material | null = null;

  private goals: { t: number; need: number }[] = [];
  private goalIdx = 0;

  private acc = 0;
  private titleAngle = 0;
  private camYaw = 0;
  private heroYaw = Math.PI;
  private heroHop = 0;
  private shakeT = 0;
  private camPos = new Vec3();
  private camLook = new Vec3();
  private tmpV = new Vec3();
  private tmpQ = new Quat();
  private invBallQ = new Quat();
  private cullTick = 0;
  private ready = false;
  private tablePropIdx = -1;
  private rotTmp = new Quat();

  private createStdMat(defines?: Record<string, boolean>): Material {
    const mat = new Material();
    const opts: { effectAsset?: EffectAsset; effectName?: string; defines?: Record<string, boolean> } = this.standardEffect
      ? { effectAsset: this.standardEffect }
      : { effectName: 'builtin-standard' };
    if (defines) opts.defines = defines;
    mat.initialize(opts);
    return mat;
  }

  async start() {
    this.setupResponsiveScreen();
    this.stick = this.node.addComponent(TouchStick);
    this.stick.onDash = () => {
      if (this.mode === 'play' && this.sim) this.sim.wantDash = true;
    };

    this.setupSceneObjects();
    this.hud = new GameHud(this.node, this.cam, {
      onStart: () => this.startGame(),
      onRestart: () => this.restartGame(),
      onPause: (p) => this.setPaused(p),
      onDash: () => {
        if (this.mode === 'play' && this.sim) this.sim.wantDash = true;
      },
      onToggleMute: () => {
        this.muted = !this.muted;
        if (this.bgm) this.bgm.volume = this.muted ? 0 : 0.5;
        return this.muted;
      },
    });
    this.stick.isBlocked = (p) => this.hud.isHudButtonHit(p);
    this.stick.onVisual = (active, ox, oy, dx, dy) => this.hud.setStickVisual(active, ox, oy, dx, dy);
    this.hud.setReady(false);

    await this.loadBundlesAndInit();
  }

  private setupResponsiveScreen() {
    const applyPolicy = () => {
      const s = screen.windowSize;
      const landscape = s.width > s.height;
      view.setDesignResolutionSize(
        landscape ? 1334 : 750,
        landscape ? 750 : 1334,
        landscape ? ResolutionPolicy.FIXED_HEIGHT : ResolutionPolicy.FIXED_WIDTH
      );
      if (this.cam) this.cam.fov = landscape ? 46 : 56;
      if (this.hud) this.hud.syncViewport();
    };
    applyPolicy();
    screen.on('window-resize', applyPolicy, this);
    screen.on('orientation-change', applyPolicy, this);
  }

  private setupSceneObjects() {
    // 主相机
    this.camNode = new Node('MainCamera');
    this.camNode.parent = this.node;
    this.cam = this.camNode.addComponent(Camera);
    this.cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    this.cam.clearColor = new Color(18, 26, 68, 255);
    this.cam.near = 0.01;
    this.cam.far = 420;

    // 暖色主光 + 补光
    const lightNode = new Node('MainLight');
    lightNode.parent = this.node;
    lightNode.setRotationFromEuler(-52, 34, 0);
    const dir = lightNode.addComponent(DirectionalLight);
    dir.color = new Color(255, 232, 202, 255);
    dir.illuminance = 2.4;

    const fillLightNode = new Node('FillLight');
    fillLightNode.parent = this.node;
    fillLightNode.setRotationFromEuler(-28, -135, 0);
    const fill = fillLightNode.addComponent(DirectionalLight);
    fill.color = new Color(176, 198, 255, 255);
    fill.illuminance = 0.85;

    this.fallbackMat = this.createStdMat({ USE_INSTANCING: true });
    this.fallbackMat.setProperty('albedo', new Color(224, 198, 168, 255));
    this.fallbackMat.setProperty('roughness', 0.86);
    this.fallbackMat.setProperty('metallic', 0.0);

    // 雪地大地面
    const ground = new Node('GroundSnow');
    ground.parent = this.node;
    ground.setScale(900, 1, 900);
    const gm = ground.addComponent(MeshRenderer);
    gm.mesh = utils.MeshUtils.createMesh(primitives.plane({ width: 1, length: 1 }));
    const gMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    gMat.setProperty('albedo', new Color(188, 198, 222, 255));
    gMat.setProperty('tilingOffset', new Vec4(120, 120, 0, 0));
    gMat.setProperty('roughness', 0.94);
    gm.setMaterial(gMat, 0);
    ground.name = 'GroundSnow';

    // 小院青砖地面
    const yard = new Node('YardBrick');
    yard.parent = this.node;
    yard.setPosition(0, 0.008, 0.2);
    yard.setScale(16, 1, 17.5);
    const ym = yard.addComponent(MeshRenderer);
    ym.mesh = utils.MeshUtils.createMesh(primitives.plane({ width: 1, length: 1 }));
    const yMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    yMat.setProperty('albedo', new Color(172, 162, 166, 255));
    yMat.setProperty('tilingOffset', new Vec4(8, 8, 0, 0));
    yMat.setProperty('roughness', 0.9);
    ym.setMaterial(yMat, 0);

    // 庙会街石板路
    const street = new Node('StreetSlab');
    street.parent = this.node;
    street.setPosition(0, 0.012, 114);
    street.setScale(18.5, 1, 200);
    const sm = street.addComponent(MeshRenderer);
    sm.mesh = utils.MeshUtils.createMesh(primitives.plane({ width: 1, length: 1 }));
    const sMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    sMat.setProperty('albedo', new Color(182, 164, 158, 255));
    sMat.setProperty('tilingOffset', new Vec4(6, 56, 0, 0));
    sMat.setProperty('roughness', 0.9);
    sm.setMaterial(sMat, 0);

    // 年夜饭大圆桌（带红桌布纹理）
    this.tableNode = new Node('TableTop');
    this.tableNode.parent = this.node;
    this.tableNode.setPosition(0, TABLE.y - 0.04, 0);
    const tm = this.tableNode.addComponent(MeshRenderer);
    tm.mesh = utils.MeshUtils.createMesh(primitives.cylinder(TABLE.r, TABLE.r, 0.08, { radialSegments: 48 }));
    const tMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    tMat.setProperty('albedo', new Color(214, 72, 68, 255));
    tMat.setProperty('tilingOffset', new Vec4(3, 3, 0, 0));
    tMat.setProperty('roughness', 0.88);
    tm.setMaterial(tMat, 0);

    // 桌裙
    const skirt = new Node('TableSkirt');
    skirt.parent = this.tableNode;
    skirt.setPosition(0, -TABLE.y * 0.45, 0);
    const skm = skirt.addComponent(MeshRenderer);
    skm.mesh = utils.MeshUtils.createMesh(primitives.cylinder(TABLE.r * 0.94, TABLE.r * 0.98, TABLE.y * 0.9, { radialSegments: 36 }));
    skm.setMaterial(tMat, 0);

    // 桌面中心转盘
    this.susanNode = new Node('LazySusan');
    this.susanNode.parent = this.node;
    this.susanNode.setPosition(0, TABLE.susanY - 0.01, 0);
    const lsm = this.susanNode.addComponent(MeshRenderer);
    lsm.mesh = utils.MeshUtils.createMesh(primitives.cylinder(0.495, 0.495, 0.02, { radialSegments: 40 }));
    const lsMat = this.createStdMat();
    lsMat.setProperty('albedo', new Color(132, 62, 34, 255));
    lsMat.setProperty('roughness', 0.55);
    lsm.setMaterial(lsMat, 0);

    // 毛线球
    this.ballNode = new Node('YarnBall');
    this.ballNode.parent = this.node;
    const bm = this.ballNode.addComponent(MeshRenderer);
    bm.mesh = utils.MeshUtils.createMesh(primitives.sphere(1, { segments: 28 }));
    this.ballMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    this.ballMat.setProperty('albedo', new Color(218, 52, 54, 255));
    this.ballMat.setProperty('tilingOffset', new Vec4(4, 4, 0, 0));
    this.ballMat.setProperty('roughness', 0.92);
    bm.setMaterial(this.ballMat, 0);

    this.attachedRoot = new Node('AttachedProps');
    this.attachedRoot.parent = this.ballNode;

    // 主角卷毛小羊「小未」挂载点（始终站在球顶）
    this.heroNode = new Node('HeroSheep');
    this.heroNode.parent = this.node;

    this.propsRoot = new Node('WorldProps');
    this.propsRoot.parent = this.node;

    // 流式 BGM 播放器
    const bgmNode = new Node('BGM');
    bgmNode.parent = this.node;
    this.bgm = bgmNode.addComponent(AudioSource);
    this.bgm.loop = true;
    this.bgm.volume = 0.5;

    // 暂存材质给贴图加载完成后绑定
    (this as unknown as { envMats: Record<string, Material> }).envMats = {
      snow: gMat,
      brick: yMat,
      slab: sMat,
      cloth: tMat,
      wool: this.ballMat,
    };
  }

  private async loadBundlesAndInit() {
    const loadBundle = (name: string) =>
      new Promise<AssetManager.Bundle>((ok, fail) => {
        assetManager.loadBundle(name, (err, b) => (err ? fail(err) : ok(b)));
      });

    // 并行加载 UI Logo 和音乐分包
    loadBundle('ui')
      .then((ub) => this.hud.bindUiBundle(ub))
      .catch(() => undefined);

    loadBundle('music')
      .then((mb) => {
        this.musicBundle = mb;
        this.playTrack(this.mode === 'title' ? 'm_title' : 'm_table');
      })
      .catch(() => undefined);

    let meta: Record<string, PropMetaEntry> = {};
    try {
      const stage = await loadBundle('stage');
      this.stageBundle = stage;

      const metaAsset = await new Promise<JsonAsset>((ok, fail) => {
        stage.load('props_meta', JsonAsset, (e, a) => (e ? fail(e) : ok(a)));
      });
      meta = (metaAsset.json ?? {}) as Record<string, PropMetaEntry>;
      for (const k in meta) this.propPage.set(k, meta[k].page);

      // 绑定环境材质贴图（雪、砖、石板、红桌布、毛线）
      const envMats = (this as unknown as { envMats: Record<string, Material> }).envMats;
      for (const texName of ['snow', 'brick', 'slab', 'cloth', 'wool']) {
        stage.load(`textures/${texName}/texture`, Texture2D, (err, tex) => {
          if (!err && tex && envMats[texName]) envMats[texName].setProperty('mainTexture', tex);
        });
      }

      // 4 张道具图集共享材质（GPU Instancing）
      for (let p = 0; p < 4; p++) {
        const mat = this.createStdMat({ USE_ALBEDO_MAP: true, USE_INSTANCING: true });
        mat.setProperty('roughness', 0.85);
        mat.setProperty('metallic', 0.0);
        stage.load(`textures/tex${p}/texture`, Texture2D, (err, tex) => {
          if (!err && tex) mat.setProperty('mainTexture', tex);
        });
        this.pageMats[p] = mat;
      }

      // 加载主角小羊「小未」GLB 与贴图
      this.loadHero(stage);

      // 预热桌面首批小道具
      const desktopIds = CATALOG.filter((c) => c.z === 0).slice(0, 36).map((c) => c.id);
      for (const id of desktopIds) this.ensurePrefab(id);
    } catch (e) {
      console.warn('[CocosBootstrap] stage bundle 加载失败：', e);
    }

    for (const c of CATALOG) {
      const h = meta[c.id]?.half ?? [0.05, 0.05, 0.05];
      this.dims[c.id] = { hx: h[0], hy: h[1], hz: h[2] };
    }

    this.resetWorld();
    this.ready = true;
    this.hud.setReady(true);
    this.syncNearbyProps();
  }

  private loadHero(stage: AssetManager.Bundle) {
    const heroMat = this.createStdMat({ USE_ALBEDO_MAP: true });
    heroMat.setProperty('roughness', 0.9);
    heroMat.setProperty('metallic', 0.0);
    stage.load('textures/hero/texture', Texture2D, (err, tex) => {
      if (!err && tex) heroMat.setProperty('mainTexture', tex);
    });
    stage.load('models/hero/hero', Prefab, (err, pf) => {
      if (err || !pf) return;
      const model = instantiate(pf);
      model.parent = this.heroNode;
      for (const mr of model.getComponentsInChildren(MeshRenderer)) {
        mr.setMaterial(heroMat, 0);
      }
      this.heroModel = model;
    });
  }

  private resetWorld() {
    for (const n of this.propNodes.values()) n.destroy();
    this.propNodes.clear();
    this.propUsesFallback.clear();
    this.attachedRoot.removeAllChildren();

    const placements = buildLayout(this.dims);
    this.world = new World(this.dims, placements);
    this.sim = new Sim(this.world);
    this.sim.running = false;
    this.tablePropIdx = -1;
    for (let i = 0; i < this.world.n; i++) {
      if (this.world.T[i] === this.sim.tTable) {
        this.tablePropIdx = i;
        break;
      }
    }
    this.tableNode.active = true;
    this.susanNode.active = true;
    this.stick.enabledInput = false;
    this.stick.reset();

    // 构造大目标阶梯
    this.goals = [];
    for (const id of GOALS) {
      const t = idx(id);
      if (t < 0) continue;
      let maxS = 0;
      for (let i = 0; i < this.world.n; i++) {
        if (this.world.T[i] === t && this.world.S[i] > maxS) maxS = this.world.S[i];
      }
      if (maxS > 0) this.goals.push({ t, need: maxS / TUNE.pick });
    }
    this.goalIdx = 0;
    this.camYaw = 0;
    this.heroYaw = Math.PI;
    this.acc = 0;
  }

  private startGame() {
    if (!this.ready || !this.sim) return;
    this.mode = 'play';
    this.sim.running = true;
    this.stick.reset();
    this.stick.enabledInput = true;
    // 从当前标题相机平滑过渡，避免从 (0,0,0) 地下猛飞上来
    this.camPos.set(this.camNode.position);
    this.hud.setMode('play');
    this.hud.showBanner('年夜饭桌', '滚起年味，越滚越大！', 2.4);
    this.playTrack('m_table');
  }

  private restartGame() {
    this.resetWorld();
    this.syncNearbyProps();
    this.startGame();
  }

  private setPaused(p: boolean) {
    if (this.mode !== 'play' && this.mode !== 'pause') return;
    this.mode = p ? 'pause' : 'play';
    if (this.sim) this.sim.running = !p;
    this.stick.enabledInput = !p;
    if (p) this.stick.reset();
    this.hud.setMode(this.mode);
  }

  private playTrack(name: string) {
    if (!this.musicBundle || !this.bgm || this.currentTrack === name) return;
    this.currentTrack = name;
    this.musicBundle.load(name, AudioClip, (err, clip) => {
      if (!err && clip && this.bgm && this.currentTrack === name) {
        this.bgm.stop();
        this.bgm.clip = clip;
        this.bgm.volume = this.muted ? 0 : 0.5;
        this.bgm.play();
      }
    });
  }

  update(dt: number) {
    if (!this.sim || !this.world) return;
    const clampedDt = Math.min(dt, 0.05);

    if (this.mode === 'title') {
      this.titleAngle += clampedDt * 0.35;
      this.susanNode.setRotationFromEuler(0, (this.titleAngle * 180) / Math.PI * 0.4, 0);
      this.syncTitleCamera(clampedDt);
      if (++this.cullTick % 15 === 0) this.syncNearbyProps();
      this.hud.update(clampedDt, null);
      return;
    }

    if (this.mode === 'play') {
      // 将摇杆输入按相机朝向转到世界 XZ
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const ix = this.stick.dir.x;
      const iz = this.stick.dir.y;
      this.sim.inX = ix * cosY + iz * sinY;
      this.sim.inZ = -ix * sinY + iz * cosY;

      this.acc += clampedDt;
      const STEP = 1 / 120;
      let steps = 0;
      while (this.acc >= STEP && steps < 6) {
        this.sim.step(STEP);
        this.acc -= STEP;
        steps++;
      }

      this.handleEvents();
      this.syncBallHeroCamera(clampedDt);

      if (++this.cullTick % 6 === 0) {
        this.syncNearbyProps();
      }
    }

    // 更新下一个大目标
    while (this.goalIdx < this.goals.length && this.sim.cnt[this.goals[this.goalIdx].t] > 0) {
      this.goalIdx++;
    }
    const g = this.goals[this.goalIdx];
    const nextName = g ? CATALOG[g.t].name : '';
    const nextProg = g ? Math.min(1, this.sim.R / Math.max(g.need, 1e-4)) : 1;

    this.hud.update(clampedDt, {
      R: this.sim.R,
      zone: this.sim.zone,
      picks: this.sim.picks,
      sheep: this.sim.sheep,
      left: this.sim.left,
      charges: this.sim.charges,
      regen: this.sim.regen,
      combo: this.sim.combo,
      nextName,
      nextProg,
    });
  }

  private handleEvents() {
    if (!this.sim || !this.world) return;
    const events = this.sim.drain();
    for (const ev of events) {
      switch (ev.k) {
        case 'pick': {
          const node = this.propNodes.get(ev.i);
          if (node) {
            if (this.attachedRoot.children.length < 56) {
              Quat.invert(this.invBallQ, this.ballNode.rotation);
              const rel = new Vec3(node.position.x - this.sim.x, node.position.y - this.sim.y, node.position.z - this.sim.z);
              Vec3.transformQuat(rel, rel, this.invBallQ);
              const invR = 1 / Math.max(this.sim.R, 1e-4);
              rel.multiplyScalar(invR);
              // 稍微贴紧球面，防止浮空
              const len = rel.length();
              if (len > 1.12) rel.multiplyScalar(1.02 / len);
              Quat.multiply(this.rotTmp, this.invBallQ, node.rotation);
              node.parent = this.attachedRoot;
              node.setPosition(rel);
              node.setRotation(this.rotTmp);
              // 子模型已经乘过 world.SC[i]，这里只需按球半径反缩放
              if (this.propUsesFallback.has(ev.i)) {
                node.setScale(node.scale.x * invR, node.scale.y * invR, node.scale.z * invR);
              } else {
                node.setScale(invR, invR, invR);
              }
            } else {
              node.active = false;
            }
            this.propNodes.delete(ev.i);
          }
          break;
        }
        case 'dash':
          this.shakeT = 0.22;
          this.heroHop = 1.0;
          break;
        case 'combo': {
          const title = COMBO_CALL[ev.n] ?? '羊气冲天';
          this.hud.showBanner(title, `连滚 ${ev.n}`, 1.8);
          break;
        }
        case 'mile': {
          const m = MILE_CALL[ev.r];
          if (m) this.hud.showBanner(m[0], m[1], 2.2);
          break;
        }
        case 'zone': {
          const zn = ZONE_NAMES[ev.z] ?? '新区域';
          this.hud.showBanner(zn, ZONE_SUB[ev.z] ?? '', 2.8);
          this.playTrack(TRACKS[Math.min(3, ev.z)]);
          this.heroHop = 1.0;
          break;
        }
        case 'sheep':
          this.hud.showBanner(`数到第 ${ev.n} 只羊`, CATALOG[ev.t].name, 2.0);
          break;
        case 'nianSee':
          this.hud.showBanner('年兽来了！', '点右下角炮仗吓退它', 2.8);
          break;
        case 'nianStun':
          this.hud.showBanner('吓趴下了！', '它最怕这一声响', 2.4);
          break;
        case 'nianBite':
          this.shakeT = 0.35;
          this.hud.showBanner('被咬了一口', '小了一圈', 2.0);
          break;
        case 'nianCaught':
          this.hud.showBanner('过年啦！', '年兽也滚进来了', 3.0);
          break;
        case 'tableGone':
          this.tableNode.active = false;
          this.susanNode.active = false;
          break;
        case 'end': {
          this.mode = 'result';
          this.stick.enabledInput = false;
          this.stick.reset();
          if (this.sim.R > this.save.best) {
            this.save.best = this.sim.R;
            putSave(this.save);
          }
          this.playTrack('m_finale');
          this.hud.showResult({
            R: this.sim.R,
            picks: this.sim.picks,
            sheep: this.sim.sheep,
            maxCombo: this.sim.maxCombo,
            bestR: this.save.best,
          });
          break;
        }
      }
    }
  }

  private syncTitleCamera(dt: number) {
    const sim = this.sim!;
    this.ballNode.setPosition(sim.x, sim.y, sim.z);
    this.ballNode.setScale(sim.R, sim.R, sim.R);
    this.heroNode.setPosition(sim.x, sim.y + sim.R * 0.96, sim.z);
    const heroScale = Math.max(0.036, sim.R * 1.55);
    this.heroNode.setScale(heroScale, heroScale, heroScale);
    this.heroNode.setRotationFromEuler(0, 180 + Math.sin(this.titleAngle * 1.5) * 14, 0);

    const dist = sim.R * 9.5;
    const tx = sim.x + Math.sin(this.titleAngle) * dist;
    const ty = sim.y + sim.R * 4.4;
    const tz = sim.z + Math.cos(this.titleAngle) * dist;
    this.camNode.setPosition(tx, ty, tz);
    this.camLook.set(sim.x, sim.y + sim.R * 0.75, sim.z);
    this.camNode.lookAt(this.camLook);
    void dt;
  }

  private syncBallHeroCamera(dt: number) {
    const sim = this.sim!;
    this.susanNode.setRotationFromEuler(0, (-sim.susanA * 180) / Math.PI, 0);

    this.ballNode.setPosition(sim.x, sim.y, sim.z);
    this.ballNode.setScale(sim.R, sim.R, sim.R);
    this.tmpQ.set(sim.q[0], sim.q[1], sim.q[2], sim.q[3]);
    this.ballNode.setRotation(this.tmpQ);

    // 主角小羊踩在球顶，随速度朝向旋转 + 小碎步弹跳
    const sp = Math.hypot(sim.vx, sim.vz);
    if (sp > sim.R * 0.35) {
      const targetYaw = Math.atan2(sim.vx, sim.vz);
      let diff = targetYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * (1 - Math.exp(-12 * dt));
    }
    this.heroHop = Math.max(0, this.heroHop - dt * 2.8);
    const bounce =
      (sp > sim.R * 0.2 ? Math.abs(Math.sin(sim.time * 14)) * sim.R * 0.12 : 0) +
      Math.sin(this.heroHop * Math.PI) * sim.R * 0.45;
    const heroScale = Math.max(0.034, sim.R * 1.42);
    this.heroNode.setPosition(sim.x, sim.y + sim.R * 0.96 + bounce, sim.z);
    this.heroNode.setScale(heroScale, heroScale, heroScale);
    this.heroNode.setRotationFromEuler(0, (this.heroYaw * 180) / Math.PI, 0);

    // 相机平滑跟随 + 冲刺/受击轻震屏
    const dist = Math.max(0.28, sim.R * 7.4);
    const height = Math.max(0.19, sim.R * 4.2);
    let shake = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      shake = Math.sin(this.shakeT * 90) * sim.R * 0.25 * (this.shakeT / 0.35);
    }
    const targetX = sim.x + Math.sin(this.camYaw) * dist + shake;
    const targetY = sim.y + height + Math.abs(shake) * 0.5;
    const targetZ = sim.z + Math.cos(this.camYaw) * dist;

    const k = 1 - Math.exp(-8.5 * dt);
    this.camPos.lerp(this.tmpV.set(targetX, targetY, targetZ), k);
    this.camNode.setPosition(this.camPos);
    this.camLook.set(sim.x, sim.y + sim.R * 0.55, sim.z);
    this.camNode.lookAt(this.camLook);
  }

  private syncNearbyProps() {
    const sim = this.sim!;
    const w = this.world!;
    const viewR = Math.max(2.4, sim.R * 28);
    const viewR2 = viewR * viewR;
    let activeCount = 0;

    for (let i = 0; i < w.n; i++) {
      const existing = this.propNodes.get(i);
      // i === tablePropIdx 已由 TableTop / LazySusan 渲染，避免重复叠在桌面上遮挡道具
      if (i === this.tablePropIdx || w.ST[i] !== 1) {
        if (existing) existing.active = false;
        continue;
      }
      const dx = w.X[i] - sim.x;
      const dz = w.Z[i] - sim.z;
      const d2 = dx * dx + dz * dz;
      const visible = d2 <= viewR2 && activeCount < 140;

      if (visible) {
        activeCount++;
        const defId = CATALOG[w.T[i]].id;
        this.ensurePrefab(defId);
        let node = existing;
        if (node && this.propUsesFallback.has(i) && this.prefabs.has(defId)) {
          node.destroy();
          this.propNodes.delete(i);
          this.propUsesFallback.delete(i);
          node = undefined;
        }
        if (!node) {
          node = this.spawnPropNode(i);
          this.propNodes.set(i, node);
        }
        node.active = true;
        // 与原版 Props.bake 完全一致：GLB 几何以中心为原点，需沿自身局部 +Y 抬高 half[1]*sc（躺平物件沿世界 +Y 抬高 half[2]*sc）
        Quat.fromEuler(
          this.rotTmp,
          (w.PIT[i] * 180) / Math.PI,
          (w.YAW[i] * 180) / Math.PI,
          (w.ROL[i] * 180) / Math.PI
        );
        node.setRotation(this.rotTmp);
        const dim = w.dims[w.T[i]];
        const sc = w.SC[i];
        if (w.FL[i] & FL_LIE) {
          node.setPosition(w.X[i], w.Y[i] + dim.hz * sc, w.Z[i]);
        } else {
          this.tmpV.set(0, dim.hy * sc, 0);
          Vec3.transformQuat(this.tmpV, this.tmpV, this.rotTmp);
          node.setPosition(w.X[i] + this.tmpV.x, w.Y[i] + this.tmpV.y, w.Z[i] + this.tmpV.z);
        }
      } else if (existing && existing.active) {
        existing.active = false;
      }
    }
  }

  private ensurePrefab(id: string) {
    if (!this.stageBundle || this.prefabs.has(id) || this.loadingPrefabs.has(id)) return;
    this.loadingPrefabs.add(id);
    this.stageBundle.load(`models/${id}/${id}`, Prefab, (err, pf) => {
      this.loadingPrefabs.delete(id);
      if (!err && pf) {
        this.prefabs.set(id, pf);
      } else {
        this.stageBundle?.load(`models/${id}`, Prefab, (err2, pf2) => {
          if (!err2 && pf2) this.prefabs.set(id, pf2);
        });
      }
    });
  }

  private spawnPropNode(i: number): Node {
    const w = this.world!;
    const def = CATALOG[w.T[i]];
    const pf = this.prefabs.get(def.id);
    const node = new Node(`prop_${def.id}_${i}`);
    node.parent = this.propsRoot;
    const sc = w.SC[i];

    if (pf) {
      const model = instantiate(pf);
      model.parent = node;
      model.setScale(sc, sc, sc);
      const page = this.propPage.get(def.id) ?? 0;
      const mat = this.pageMats[page] ?? this.fallbackMat;
      if (mat) {
        for (const mr of model.getComponentsInChildren(MeshRenderer)) {
          mr.setMaterial(mat, 0);
        }
      }
    } else {
      this.propUsesFallback.add(i);
      const dim = w.dims[w.T[i]];
      const mr = node.addComponent(MeshRenderer);
      mr.mesh = this.fallbackMesh;
      if (this.fallbackMat) mr.setMaterial(this.fallbackMat, 0);
      node.setScale(dim.hx * 2 * sc, dim.hy * 2 * sc, dim.hz * 2 * sc);
    }
    return node;
  }
}

/** 模块之间的约定。各模块只依赖这里和 core/、level/，互相不直接引用。 */
import type * as THREE from 'three';
import type { Snd } from './level/catalog';
export type V3 = [number, number, number];

/* ================= 烟花 ================= */
export type ShellKind =
  | 'peony' | 'chrys' | 'willow' | 'palm' | 'ring' | 'saturn' | 'heart' | 'crackle' | 'strobe' | 'crossette' | 'swarm' | 'thousand' // 传统花型
  | 'shape'   // 物件形状（点云来自 points.json）
  | 'text'    // 文字
  | 'comet'   // 冲刺/发射用的单颗拖尾
  | 'fountain'; // 地面喷花
export interface BurstOpt {
  kind: ShellKind;
  /** 爆点，世界坐标（米） */
  pos: V3;
  /** 展开后的半径（米）。桌面上 0.3，全城上空 60 都要成立：速度、重力、线宽都按它等比缩放 */
  size: number;
  /** 线性 RGB，0~1，1~3 个：主色、副色（变色或花心）、尾色 */
  colors?: V3[];
  /** shape：物件序号（CATALOG 下标，也是 points.json 里的顺序） */
  shape?: number;
  text?: string;
  /** 平面类（shape/text/heart/ring/saturn）朝向：法线水平方位角，默认自动朝镜头 */
  yaw?: number; tilt?: number;
  /** 0~1 细节密度倍率；亮度倍率 */
  density?: number; gain?: number;
  /** 相对现在延后多少秒爆开 */
  delay?: number;
  /** 有它就先从 from 升空，rise 秒后到 pos 爆开 */
  from?: V3; rise?: number;
  seed?: number; silent?: boolean;
}
export interface BoomEvent { kind: ShellKind; pos: V3; size: number; seed: number }
export interface FireworksLike {
  readonly group: THREE.Object3D;
  burst(o: BurstOpt): void;
  update(dt: number, camera: THREE.PerspectiveCamera): void;
  /** 当前最亮的 4 朵，写进全局光照：pos.w = 1/作用半径，col 为线性 HDR 颜色 */
  readonly lights: { pos: THREE.Vector4[]; col: THREE.Vector3[] };
  onBoom?: (e: BoomEvent) => void;
  onRise?: (e: { from: V3; to: V3; rise: number; size: number }) => void;
  /** 提前把字、物件图案的星点表做好，免得当帧硬赶 */ prepare?(o: Pick<BurstOpt, 'kind' | 'text' | 'shape' | 'colors' | 'density'>): void;
  clear(): void;
  readonly alive: number;
  setQuality(q: 0 | 1 | 2): void;
}

/* ================= 声音 ================= */
export type Track = 'title' | 'table' | 'yard' | 'street' | 'city' | 'finale';
export interface AudioLike {
  /** 首次点击时调用；之后可重复调用 */
  unlock(): Promise<void>;
  /** 后台加载一条音乐，已加载则立即返回 */
  preload(t: Track): Promise<void>;
  /** 切歌：当前曲子放到下一个小节线再交叉淡变。null = 停 */
  music(t: Track | null, o?: { fade?: number; now?: boolean; at?: number }): void;
  /** 当前曲子播放到第几秒（终场演出按它对拍） */
  musicTime(): number;
  volume(kind: 'music' | 'sfx', v: number): void;
  suspend(on: boolean): void;
  /** 0~1：压低音乐，并在 t 秒内恢复 */
  duck(amount: number, t: number): void;
  /** 滚起一件东西。combo 从 1 起；rel = 物件尺寸 / 可滚上限（0~1，越大越沉）；pan -1~1 */
  pickup(snd: Snd, combo: number, rel: number, pan: number): void;
  bump(p: number): void; land(p: number): void; lose(n: number): void;
  dash(charge: number): void; nodash(): void; charge(n: number): void;
  /** 撞飞一件：snd 它的材质，rel 个头是球的几倍，p 多重 */ knock(snd: Snd, rel: number, p: number, pan: number): void; /** 两件东西磕在一起，或者飞出去的落了地 */ clack(snd: Snd, p: number, pan: number): void;
  /** 从高处砸下来，n 件跟着震松 */ slam(p: number, n: number): void; /** 滚上鼓面弹起来 */ drum(rel: number, p: number, pan: number): void; /** 风火轮点着 / 灭了；first：这一局头一回 */ fire(on: boolean, first?: boolean): void; /** 粘着的大件转到球底下，咚：什么材质、第几下、是不是最后一下（锵）、多重 */ tock(snd: Snd, n: number, end: boolean, k: number): void; /** 合圈转成陀螺；again：正转着又合了一圈 */ top(again: boolean): void; /** 压一下谁的头顶、蹦过去 */ vault(snd: Snd, h: number, pan: number): void; /** 半空里点了炮仗，往下砸 */ dive(left: number): void; /** 撞松的又碰上，蹿起来往球上落 */ toss(snd: Snd, rel: number, pan: number): void;
  /** 连续滚动声：speed 0~1.5，R 半径（米），surf 0 布 1 砖 2 雪 3 冰 */
  roll(speed: number, R: number, grounded: boolean, surf: number): void;
  baa(kind: 'happy' | 'yelp' | 'small' | 'big', pitch?: number): void;
  /** 醒来的人：哼唧一声 */
  wake(kind: string, pan: number): void;
  nian(e: 'see' | 'bite' | 'stun' | 'fear' | 'caught'): void;
  callout(level: number): void; zone(z: number): void; mile(): void; /** 凑成一句吉祥话 */ bless(): void; /** 圈合上：套住几件；lv 0~3 */ loop(n: number, lv: number): void; first(): void; sheep(n: number): void;
  /** 倒计时每秒一下，left 从 10 到 1；其余整点提示 left=60/30 */
  tick(left: number): void; gong(): void;
  fuse(on: boolean, k?: number): void;
  crackers(n: number, pan: number): void;
  /** 烟花：dist 米（会按音速延迟，封顶 1.4 秒）、size 米 */
  rise(dist: number, size: number, pan: number, dur: number): void;
  boom(kind: ShellKind, dist: number, size: number, pan: number): void;
  ui(s: 'hover' | 'click' | 'open' | 'close' | 'type' | 'card'): void;
}

/* ================= 界面 ================= */
export interface UIHooks {
  start(wish: string): void; skip(): void; pause(on: boolean): void; restart(): void; home(): void;
  /** 不等零点了，现在就点火（暂停面板里用） */ early?(): void;
  /** 进 / 出烟花工坊 */
  free(on: boolean): void;
  /** 工坊：选中花型（ShellKind 或 'shape:物件id'）、改文字、自动连放开关 */
  freeKind(kind: string): void; freeText(text: string): void; freeAuto(on: boolean): void;
  setting(k: 'music' | 'sfx' | 'quality' | 'shake' | 'buzz', v: number): void;
  sound(s: 'hover' | 'click' | 'open' | 'close' | 'type' | 'card'): void;
  /** 试玩版：现在是哪种滚法；next 换下一种 */ roll?(next: boolean): number;
  /** 触摸摇杆（-1~1，y 向上为前）和点火键 */
  stick(x: number, y: number): void; dash(): void;
}
export interface HudState {
  r: number; left: number; zone: number;
  charges: number; regen: number;           // 炮仗数 0~3；regen 0~1
  combo: number; comboLeft: number;         // comboLeft 0~1
  sheep: number; /** 攒了几朵大花 */ knots: number;
  next: { t: number; prog: number; /** 还滚不动，但是绕一圈能套走 */ tie: boolean } | null; // 下一个大目标：物件序号；prog 0~1，1 = 可以滚走了
  guide: number | null;                     // 屏幕方向箭头：弧度，0 = 上，顺时针
  nian: { ang: number; st: string } | null;
  /** 正凑着的那句吉祥话：luck.ts 里第几句、每样料到手几件、是不是今晚宜的；凑几样的那种，lack 是还没到手的头一样 */ luck: { i: number; have: number[]; tonight: boolean; lack: number } | null;
}
export interface ResultData {
  r: number; rank: number; picks: number; kinds: number; kindsAll: number; sheep: number; sheepSeen: boolean[]; persons: number; maxCombo: number; nian: boolean; /** 碰见过年兽（没滚走也算） */ met: boolean;
  dist: number; /** 攒下几朵大花、它们系在路上第几点 */ knots: number; beads: number[]; /** 走过的路（米） */ bestR: number; newBest: boolean; wish: string;
  /** 每 3 个一组：x, z, R */ path: Float32Array;
  /** 滚走的物件：序号和数量，按大小从大到小 */ items: { t: number; n: number }[];
  /** 凑成的吉祥话：前 lines 句写上了天，后面的没写下；missed 是只差一点的那句：[第几句, 差哪样, 差几件] */ luck: { say: number[]; lines: number; tonight: number; fresh: number[]; missed: [number, number, number] | null; /** 就差一样的话，差的是哪件（不是这种就 -1） */ lack: number; /** 下一晚凑哪一句 */ next: number };
}
export type Tone = 'gold' | 'red' | 'cream' | 'blue';
export interface UILike {
  loading(p: number, text?: string): void;
  /** 标题页；seen = 羊册里见过的羊（与 SHEEP_IDS 同序） */
  title(on: boolean, o?: { bestR: number; seen: boolean[]; wish: string; canFree: boolean; /** 凑成过的吉祥话 */ luck: number; /** 今晚宜哪一句、街上什么样 */ tonight: [number, string] }): void;
  caption(text: string | null, dur?: number): void;
  hud(on: boolean): void; frame(s: HudState, dt: number): void;
  /** 第一次滚到的东西：名字 + 俏皮话卡片 */
  first(t: number): void;
  /** hold：停多少毫秒才收，底下那行字长的多给点 */
  callout(text: string, sub: string, tone: Tone, hold?: number): void;
  zone(z: number, name: string, sub: string): void;
  /** 第 n 只羊 */
  sheep(n: number, t: number, isNew: boolean): void;
  tick(n: number): void;
  /** 世界坐标投影好的飘字（屏幕像素） */
  pop(x: number, y: number, text: string, tone: Tone): void;
  skippable(on: boolean, text?: string): void;
  hint(text: string | null): void;
  paused(on: boolean): void;
  result(d: ResultData | null): void;
  free(on: boolean): void;
  flash(a: number): void;
  /** 手柄：确认（按下选中的按钮）、换一颗按钮（1 下一颗，-1 上一颗）、返回。界面用掉了这一下就返回 true */
  press?(): boolean; nav?(d: 1 | -1): boolean; back?(): boolean;
}

/* ================= 主角 ================= */
export type Mood = 'sleep' | 'idle' | 'run' | 'dash' | 'bump' | 'happy' | 'scared' | 'fly' | 'float';
export interface HeroState {
  /** 脚下接触点（球顶），世界坐标 */ x: number; y: number; z: number;
  /** 身高（米） */ h: number;
  /** 面朝方向：0 = +z，π = -z（和物件 yaw 一致） */ yaw: number;
  /** 前倾 / 侧倾（弧度），由外面按加速度算好 */ pitch: number; roll: number;
  /** 0~1.6，相对极速；决定腿的步频（踩在滚球上，腿往后倒着蹬） */ speed: number;
  mood: Mood;
  /** 尾巴上的火星 0~1（冲刺时亮） */ ember: number;
  time: number;
}
export interface HeroLike { readonly group: THREE.Object3D; update(dt: number, s: HeroState): void; /** 阴影 pass 用的深度材质开关 */ shadow(on: boolean): void }

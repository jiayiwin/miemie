/** 游戏主流程：标题 → 开场 → 滚 → 零点 → 结算；外加烟花工坊。模拟、画面、声音、界面都在这里碰头 */
import * as THREE from 'three';
import type { AudioLike, HeroState, HudState, Mood, ResultData, Tone, UIHooks, UILike, V3 } from './contracts';
import { awake } from './core/awake';
import { buzz } from './core/host';
import { Rng, angDiff, clamp, damp, dampAng, easeInOut, lerp, smooth } from './core/math';
import { Input } from './core/input';
import { cut } from './core/text';
import { part } from './core/turn';
import { Finale, NICE } from './fx/finale';
import { Workshop } from './fx/free';
import { Opening } from './fx/opening';
import { C, Show } from './fx/show';
import { Bot } from './game/bot';
import { Fortune, SAY, SAYS, lines } from './game/luck';
import { loadSave, putSave } from './game/save';
import { LOOP, Sim, TUNE, WIND, vmax } from './game/sim';
import { CATALOG, SHEEP_IDS, idx } from './level/catalog';
import { buildLayout } from './level/layout';
import { NIGHT, NIGHTS, tonight, turn, type Night } from './level/nights';
import { LAKE, SQUARE, TABLE, World, YARD } from './level/world';
import { GLYPHS, PT } from './render/particles';
import { Quality, Stage } from './render/stage';

export type Mode = 'boot' | 'title' | 'intro' | 'play' | 'finale' | 'result' | 'free';
export interface SheepRunner { group: THREE.Object3D; start(o: { pos: V3; yaw: number; size: number; dur: number }): void; update(dt: number, cam: THREE.PerspectiveCamera): void; readonly active: boolean; onStep?: (leg: number, pos: V3) => void; onLeap?: (pos: V3) => void }
const DT = 1 / 120, COMBO: Record<number, [string, number]> = { 10: ['羊羊得意', 1], 25: ['神采飞羊', 2], 50: ['羊眉吐气', 3], 100: ['羊气冲天', 4] };
/** 直径到了这些数，拿身边的东西比一比 */
const MILE: [number, string, string][] = [[0.05, '十厘米', '一个大馒头'], [0.1, '二十厘米', '一颗柚子'], [0.25, '半米', '一口铁锅'], [0.5, '一米', '一张八仙桌'], [1, '两米', '院门那么宽'], [2.5, '五米', '两层楼那么高'], [5, '十米', '一棵老槐树'], [10, '二十米', '一条街那么宽'], [15, '三十米', '一栋居民楼'], [25, '五十米', '一座宝塔'], [40, '八十米', '半个体育场'], [60, '一百二十米', '一座小山']];
const ZONES: [string, string][] = [['年夜饭桌', ''], ['小院', '桌子底下，年味更大'], ['庙会街', '小心，年兽也来赶集'], ['全城', '现在，轮到房子怕你了']];
const TRACK = ['table', 'yard', 'street', 'city'] as const;
const GOALS = ['coin', 'orange', 'teacup', 'bowl', 'dumplings', 'stool', 'cat', 'grandma', 'table', 'stonelion', 'plumtree', 'car', 'gate', 'bus', 'shop', 'house', 'house2', 'train', 'apartment', 'drumtower', 'pagoda', 'citygate', 'ferris', 'tvtower', 'sheep_hill'];

export class App {
  st: Stage; sim!: Sim; world!: World; mode: Mode = 'boot'; input: Input; show = new Show(); save = loadSave(); g = new Rng(99); paused = false;
  open = new Opening(this); fin = new Finale(this); ws = new Workshop(this); sheep: SheepRunner | null = null;
  /** 今晚的摆法；凑了哪几句吉祥话 */ night!: Night; luck!: Fortune; /** 调试：指定过哪一晚 */ force: Partial<Night> = {};
  bot: Bot | null = null; frozen = false; private dead = false; private seen = true; speed = 1; t = 0; private last = 0; private acc = 0;
  private pp = { x: 0, y: 0, z: 0 }; private pq = new THREE.Quaternion(); private cq = new THREE.Quaternion(); private iq = new THREE.Quaternion(); private ip = { x: 0, y: 0, z: 0 };
  /** 天上有烟花时光圈收小的倍率 */ private fwK = 1;
  /** 标题和开场里小羊大一号，进游戏慢慢缩回 */ private hk = 1.24;
  /** 导演接管：球的位置、主角状态 */ ballOv: { x: number; y: number; z: number } | null = null; heroOv: Partial<HeroState> | null = null;
  private hs: HeroState = { x: 0, y: 0, z: 0, h: 0.04, yaw: Math.PI, pitch: 0, roll: 0, speed: 0, mood: 'sleep', ember: 0, time: 0 }; private mood: Mood = 'sleep'; private moodT = 0; private foot = 1; private pv = { x: 0, z: 0 }; private hopT = 0; private hopK = 0;
  private slowT = 0; private slowK = 1; private goals: { t: number; need: number }[] = []; private gi = 0; private gHold = 0; private guide: number | null = null; private gT = 0; private lost = 0; private callT = 0; private calls: { t: string; s: string; tone: Tone; p: number }[] = [];
  private zT = 0; private dist = 0; private shed = 0; private nianBob = 0; private quietUntil = 0; private resT = 0; private maxComboSaid = 0; private hintT = 0; private hintN = 0; private audioOn = false; private rollOn = false; private ended = false; qSet: number;
  constructor(canvas: HTMLCanvasElement, public ui: UILike, public au: AudioLike, q: Quality) { this.qSet = q; this.st = new Stage(canvas, q); this.input = new Input(canvas); this.bind(); const fit = () => { this.vw = canvas.clientWidth || innerWidth; this.vh = canvas.clientHeight || innerHeight; this.resized = true; }; fit(); addEventListener('resize', fit); new ResizeObserver(fit).observe(canvas); }
  /** 画布的显示尺寸：变了才读，每帧读会逼浏览器重排 */ private vw = 0; private vh = 0; private resized = false;
  async load(on: (p: number) => void) { await this.st.load(on); this.reset(); }

  /* ================= 界面、输入 ================= */
  readonly hooks: UIHooks = {
    start: (w) => { if (this.mode !== 'title') return; this.save.wish = cut(w || '羊年大吉', 8); putSave(this.save); this.wakeAudio(); this.toIntro(this.save.plays > 0); },
    skip: () => { if (this.mode === 'intro') this.open.skip(); else if (this.mode === 'finale') this.fin.skip(); },
    pause: (on) => this.pause(on), restart: () => { this.pause(false); this.reset(); this.toIntro(true); }, home: () => { this.pause(false); this.toTitle(); },
    early: () => { if (this.mode !== 'play') return; this.pause(false); this.sim.time = TUNE.time; },
    free: (on) => (on ? this.toFree() : this.toTitle()), freeKind: (k) => { this.ws.kind = k; }, freeText: (t) => { this.ws.text = t; this.ws.kind = 'text'; }, freeAuto: (on) => { this.ws.auto = on; this.ws.idle = 9; },
    setting: (k, v) => { if (k === 'music' || k === 'sfx') this.au.volume(k, v); else if (k === 'shake') this.st.rig.shakeOn = v; else if (k === 'buzz') this.buzzOn = v; else { this.st.autoQ = v < 0; this.st.fresh(); this.st.setQuality((v < 0 ? this.qSet : v) as Quality); } },
    sound: (s) => this.au.ui(s), stick: (x, y) => this.input.stick(x, y), dash: () => this.input.fire(),
  };
  private bind() {
    const I = this.input; I.onPause = () => { if (this.mode === 'play') this.pause(!this.paused); else if (this.mode === 'intro' || (this.mode === 'finale' && this.fin.t >= 0)) this.hooks.skip(); }; /* 零点刚过时多半是想按暂停，手慢了，不当跳过 */
    addEventListener('keydown', (e) => { if (e.code === 'KeyP' && this.paused && !e.repeat && !(e.target instanceof HTMLInputElement)) { e.stopImmediatePropagation(); this.pause(false); } }, true); // 暂停面板会拦住按键，这里先接住
    I.onPad = (k) => { this.wakeAudio(); const M = this.mode; if (M === 'play' && k === 'start') return this.pause(!this.paused); const ui = this.ui; if (k === 'next' || k === 'prev') { ui.nav?.(k === 'next' ? 1 : -1); return; } if (k === 'b') { ui.back?.(); return; } /* 零点刚过、结算卡刚弹出，都不接手柄上连着按的那几下 */ if ((M === 'finale' && k === 'start' && this.fin.t < 0) || (M === 'result' && this.resT > -1.2)) return; if (ui.press?.()) return; if (M === 'play') return; if (M === 'free') return this.ws.tap(this.g.range(0.2, 0.8), this.g.range(0.14, 0.42)); if (M === 'title') this.hooks.start(this.save.wish); else if (M === 'intro' || (M === 'finale' && k === 'start')) this.hooks.skip(); else if (M === 'finale') this.fin.tap(this.g.range(0.15, 0.85), this.g.range(0.1, 0.4)); else if (M === 'result' && this.resT <= 0) this.hooks.restart(); };
    I.onAny = (k) => { this.wakeAudio(); if (this.mode === 'intro' && (k === 'Space' || k === 'Enter')) this.open.skip(); };
    let held = -1; /* 按在天上的是哪根手指 */ I.onTap = (x, y, id, finger) => { this.wakeAudio(); if (this.mode === 'play') { /* 右半边屏幕随便点哪儿都算点炮仗，不用低头找按钮 */ if (finger && x > 0.5 && y > 0.22 && !this.paused) I.fire(); return; } if (this.mode === 'intro') this.open.skip(); else if (this.mode === 'finale' || this.mode === 'result') this.fin.tap(x, y); else if (this.mode === 'free') { held = id; this.ws.hold = { x, y }; this.ws.tap(x, y); } };
    addEventListener('pointermove', (e) => { if (this.ws.hold && e.pointerId === held) { const [x, y] = part(e.clientX, e.clientY); this.ws.hold = { x, y }; } }, { passive: true }); for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, (e) => { if (e.pointerId === held) this.ws.hold = null; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'play') this.pause(true); else this.au.suspend(true); } else if (!this.paused) this.au.suspend(false); }); addEventListener('blur', () => { if (this.mode === 'play' && !this.bot) this.pause(true); });
  }
  wakeAudio() { if (this.audioOn) return; this.audioOn = true; void Promise.resolve(this.au.unlock()).then(() => { if (this.mode === 'title' || this.mode === 'intro') this.au.music('title', { fade: 1.5 }); void this.au.preload('table'); void this.au.preload('yard'); }); }
  /** 显卡断线：画面回不来了，游戏和声音都停在这儿 */ halt() { this.dead = this.paused = true; this.au.suspend(true); }
  pause(on: boolean) { if (this.dead || on === this.paused || (on && this.mode !== 'play')) return; this.paused = on; if (!on) this.input.settle(); this.ui.paused(on); this.au.suspend(on); this.au.roll(0, 1, false, 0); }

  /* ================= 换场 ================= */
  reset() {
    const st = this.st; this.night = { ...tonight(this.save.deck, this.save.plays, this.save.salt), ...this.force }; this.world = new World(st.assets.dims, buildLayout(st.assets.dims, this.night)); const s = (this.sim = new Sim(this.world)); this.luck = new Fortune(s, SAY.get(this.night.luck) ?? 0, this.save.sky.slice()); this.nagged = 0; this.fresh = []; st.reset(this.world); st.rig.cut = 0; st.fw?.clear(); this.show.fw = st.fw; this.cq.set(0, 0, 0, 1); this.pq.copy(this.cq); this.pp = { x: s.x, y: s.y, z: s.z }; this.ip = { ...this.pp }; st.rig.snap(s.x, s.y, s.z, s.R, Math.PI); st.bR = s.R; this.hs.yaw = Math.PI; this.ballOv = null; this.heroOv = null; this.fin.on = false; this.acc = 0; this.dist = 0; this.foot = 1; this.calls = []; this.callT = 0; this.owed = 0; this.coda = -1; this.codaBy = 0; this.flip = null; this.rev = false; this.back = 0; this.gi = 0; this.gHold = 0; this.guide = null; this.tgt = null; this.gT = 0; this.lost = 0; this.maxComboSaid = 0; this.met = false; this.ended = false;
    st.ball.mat.uniforms.uTint.value.set(0xd81f28); st.ball.mat2.uniforms.uTint.value.set(0xe02a2e); const w = this.world, best = new Map<number, number>(); for (let i = 0; i < w.n; i++) { if (w.SC[i] > 1.3) continue; /* 当晚特意放大的摆设不算数 */ const t = w.T[i]; const b = best.get(t); if (b === undefined || (CATALOG[t].id === 'sheep_hill' ? w.S[i] < b : w.S[i] > b)) best.set(t, w.S[i]); } /* 门槛按同类里最大的那件算：亮了，眼前哪件都滚得走。山羊有一大一小，只滚得动小的 */ this.goals = GOALS.map((id) => idx(id)).filter((t) => best.has(t)).map((t) => ({ t, need: best.get(t)! / TUNE.pick })).filter((x) => x.need > s.R * 1.1).sort((a, b) => a.need - b.need); /* 不能比出院子的那个尺寸还大 */ this.gateR = Math.min((best.get(idx('kumquat')) ?? 0.5) / TUNE.pick, 0.855);
    const L = st.post.look; Object.assign(L, { bloom: 0.07, exposure: 1, vignette: 0.55, radial: 0, fade: 0, sat: 1.06, flash: 0, bars: 0, grain: 1, aperture: 0.5 }); st.snowAmt = 0.8;
  }
  toTitle() { if (this.mode !== 'title') this.reset(); this.mode = 'title'; this.bot = null; this.ui.hud(false); this.ui.free(false); this.ui.result(null); this.ui.caption(null); this.ui.hint(null); this.ui.skippable(false); this.setMood('sleep', 1e9); this.open.tt = this.g.range(0, 6); this.ui.title(true, { bestR: this.save.bestR, seen: this.save.seen, wish: this.save.wish, canFree: true, luck: this.save.luck, tonight: [this.luck.tonight, NIGHT.get(this.night.luck)?.name ?? ''] }); if (this.audioOn) this.au.music('title', { fade: 1.5 }); }
  toIntro(quick: boolean) { this.mode = 'intro'; this.ui.hint(null); this.ui.title(false); this.ui.result(null); this.ui.free(false); this.ui.hud(false); this.open.start(quick); if (!quick) { this.ui.skippable(true); } else this.au.music('table', { fade: 1 }); void this.au.preload('table'); }
  private toPlay() { this.mode = 'play'; const s = this.sim; s.running = true; this.ui.skippable(false); this.ui.caption(null); this.ui.hud(true); this.setMood('happy', 0.8); this.au.music('table', { fade: 1.2 }); this.hintT = 0; this.hintN = 0; this.quietUntil = this.t + 1.5; /* 换了一晚：报个名。头一回玩的还在学怎么滚，不添乱 */ if (this.save.plays) this.call(NIGHT.get(this.night.luck)!.name, `今晚凑「${SAYS[this.luck.tonight].say}」`, 'gold', 5); }
  private toFinale() { this.mode = 'finale'; this.ended = true; this.luck.update(9); this.calls = []; this.ui.hud(false); this.ui.hint(null); this.au.roll(0, 1, false, 0); this.au.music(null, { fade: 0.8, now: true }); this.au.gong(); this.record(); this.fin.start(); }
  showResult() { this.mode = 'result'; this.resT = 0.9; this.au.music('title', { fade: 3 }); }
  toFree() { this.ui.title(false); this.ui.result(null); this.ui.caption(null); this.ui.skippable(false); this.wakeAudio(); this.reset(); this.mode = 'free'; this.st.ballVis = 0; this.ws.start(); this.ui.free(true); this.au.music('title', { fade: 2 }); this.st.snowAmt = 0.5; }
  private record() { const s = this.sim, S = this.save; this.newBest = s.R > S.bestR * 1.001; S.bestR = Math.max(S.bestR, s.R); S.plays++; SHEEP_IDS.forEach((id, i) => { if (s.cnt[idx(id)]) S.seen[i] = true; }); this.fresh = this.luck.done.filter((i) => !(S.luck & (1 << i))); for (const i of this.luck.done) S.luck = (S.luck | (1 << i)) >>> 0; for (const i of this.luck.sky().slice(0, lines(s.R))) S.sky[i] = (S.sky[i] || 0) + 1; const M = this.luck.missed(); S.deck = turn(S.deck, S.plays, S.salt, M ? SAYS[M[0]].id : ''); /* 只差一点的那句，下一晚就凑它 */ putSave(S); } /** 头一回凑成的 */ private fresh: number[] = []; private newBest = false; private met = false;
  result(): ResultData {
    const s = this.sim, M = this.luck.missed(), p = s.path, path = new Float32Array((p.length / 5) * 3); for (let i = 0, k = 0; i < p.length; i += 5) { path[k++] = p[i]; path[k++] = p[i + 2]; path[k++] = p[i + 3]; } const items = Array.from(s.cnt, (n, t) => ({ t, n })).filter((x) => x.n > 0).sort((a, b) => this.size(b.t) - this.size(a.t));
    return { r: s.R, rank: s.R < 5 ? 0 : s.R < 15 ? 1 : s.R < 30 ? 2 : s.R < 45 ? 3 : 4, picks: s.picks, kinds: items.length, kindsAll: CATALOG.length - 1, sheep: s.sheep, sheepSeen: this.save.seen.slice(), persons: s.persons, maxCombo: s.maxCombo, nian: s.cnt[s.tNian] > 0, met: this.met, knots: s.knots.length, beads: s.knots.map((k) => k.i), dist: this.dist, bestR: this.save.bestR, newBest: this.newBest, wish: this.save.wish, path, items, luck: { say: this.luck.sky(), lines: lines(s.R), tonight: this.luck.tonight, fresh: this.fresh, missed: M, lack: M && M[2] === 1 ? this.luck.lack(M[0]) : -1, next: SAY.get(NIGHTS[this.save.deck[0]].luck) ?? -1 } };
  }
  private size(t: number) { const d = this.world.dims[t]; return d.hx * d.hy * d.hz; }
  sparkSheep(pos: V3, size: number, dur: number) { const c = this.st.rig.cam.position; const S = this.sheep; if (!S) return; S.start({ pos, yaw: Math.atan2(c.x - pos[0], c.z - pos[2]), size, dur }); this.au.baa('big'); S.onStep = (l, p) => { if (l & 1) this.au.crackers(2, this.pan(...p) * 0.8); }; S.onLeap = (p) => this.au.rise(60, 26, this.pan(...p) * 0.8, 1.2); }

  /* ================= 小工具 ================= */
  setMood(m: Mood, t: number) { this.mood = m; this.moodT = t; }
  hop(k: number) { this.hopT = 0.42; this.hopK = k; }
  /** 手机振一下，挨得太近的并成一下 */ private bz(k: 0 | 1 | 2) { if (!this.buzzOn || this.t - this.bzT < 0.09) return; this.bzT = this.t; buzz(k); } private bzT = 0; private buzzOn = 1;
  private slow(t: number, k: number) { this.slowT = Math.max(this.slowT, t); this.slowK = k; }
  private nv = new THREE.Vector3();
  private proj(x: number, y: number, z: number) { return this.nv.set(x, y, z).project(this.st.rig.cam); }
  private pan(x: number, y: number, z: number) { const v = this.proj(x, y, z); return v.z < 1 ? clamp(v.x, -1, 1) : 0; }
  /** 要紧的把不要紧的挤掉。凑成的吉祥话、年兽来了（4 以上）谁也不许挤，排着一个个喊 */
  private call(t: string, s: string, tone: Tone, p: number) { if (this.calls.length && this.calls[this.calls.length - 1].p < p) this.calls = this.calls.filter((c) => c.p >= Math.min(p, 4)); if (this.calls.length < (p < 4 ? 2 : 5)) this.calls.push({ t, s, tone, p }); }
  private glyph(c: string, x: number, y: number, z: number, s: number, col: readonly number[], life = 1.3, vy = 1.1) { this.st.parts.spawn({ x, y, z, vx: this.g.range(-0.3, 0.3) * s, vy: vy * s, vz: 0, life, s0: s * 0.55, s1: s, type: PT.glyph, glyph: Math.max(0, GLYPHS.indexOf(c)), c: col, drag: 0.8 }); }
  /** 机器人快进 n 秒（调试、演示用） */
  warp(sec: number, skill = 0.85) { const b = new Bot(skill, 3), s = this.sim; s.running = true; for (let i = 0; i < sec / DT && !s.ended; i++) { const x = s.x, z = s.z; b.drive(s, DT); s.step(DT); this.dist += Math.hypot(s.x - x, s.z - z); this.luck.update(DT); this.events(true); this.st.props.grow(s.R); } this.pp = { x: s.x, y: s.y, z: s.z }; this.ip = { ...this.pp }; this.cq.fromArray(s.q); this.pq.copy(this.cq); const v = Math.hypot(s.vx, s.vz) > 0.01 ? Math.atan2(s.vx, s.vz) : Math.PI; this.st.rig.snap(s.x, s.y, s.z, s.R, v); this.hs.yaw = v; this.st.bR = s.R; this.st.lamps.all(); for (let i = 0; i < 3; i++) this.st.lamps.update(this.st.r, 1, true); for (const a of this.st.props.att) a.age = 9; this.st.props.rebakeAll(); s.inX = s.inZ = 0; this.gHold = 0; while (this.gi < this.goals.length && this.goals[this.gi].need <= s.R) this.gi++; return s.R; }

  /* ================= 模拟事件 → 画面、声音、界面 ================= */
  private events(quiet = false) {
    const s = this.sim, st = this.st, w = this.world, au = this.au, ui = this.ui, R = s.R, P = st.parts, cam = st.rig.cam, gr = Math.max(0, s.y - s.R);
    for (const e of s.drain()) switch (e.k) {
      case 'pick': {
        this.iq.fromArray(s.q); if (e.i >= 0) { st.props.attach(e.i, s.x, s.y, s.z, s.R, this.iq); st.lamps.touch(e.i); } else st.props.attachRaw(e.t, e.x, e.y, e.z, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.nian.yaw), 0.7, s.x, s.y, s.z, s.R, this.iq); if (quiet) break;
        const rel = clamp(e.s / (R * TUNE.pick), 0, 1), d = CATALOG[e.t], lot = s.reeling > 4; /* 一把拽来几十件，特效挑着放 */ if (!lot || rel > 0.4 || this.g.next() < 0.25) this.fxPick(e.x, e.y, e.z, e.s, e.t, rel); au.pickup(d.snd, e.combo, rel, this.pan(e.x, e.y, e.z)); if (e.first) { ui.first(e.t); if (rel > 0.45) au.first(); } if (!this.codaBy && s.left < 60 && rel > 0.3 && NICE.has(d.id)) this.coda = e.t; if (rel > 0.78) { this.bz(e.s > R * TUNE.pick ? 1 : 0); if (!lot) this.slow(0.05, 0.3); st.rig.kick((0.16 + rel * 0.1) * (lot ? 0.4 : 1)); if (e.s > R * 0.42) this.hop(0.5); } break; }
      case 'loop': {
        if (!e.n) st.rig.cut = s.time; if (quiet || !e.n) break; const lv = e.n >= 30 ? 3 : e.n >= 10 ? 2 : e.n >= LOOP.knot || e.big ? 1 : 0, big = e.big > 0 && e.n < 10, nm = e.t >= 0 ? CATALOG[e.t].name : ''; st.lasso.fire(e.poly, e.ys, R); st.thread.flash(e.from, e.to); au.loop(e.n, lv); const lastly = s.left < 60 && e.t >= 0; if (lastly) { this.coda = e.t; this.codaBy = 1; } this.bz(lv > 1 ? 2 : 1); st.rig.kick(0.16 + lv * 0.1); this.hop(0.5 + lv * 0.2); if (lv) this.setMood('happy', 0.9);
        const q = e.poly, m = Math.max(1, Math.round(q.length / 2 / (12 + lv * 6))); for (let i = 0; i < q.length / 2; i += m) P.spawn({ x: q[i * 2], y: e.ys[i] + R * 0.1, z: q[i * 2 + 1], vy: R * 3, life: 0.5 + this.g.next() * 0.3, s0: R * 0.2, s1: 0, type: PT.glint, c: [4, 2.4, 0.8], drag: 2 });
        if (lv) this.call(big ? '这么大也圈走了' : lv > 2 ? '全进羊圈！' : lv > 1 ? '满满一圈！' : '圈住了！', lastly ? `今晚压轴：${nm}` : big ? `${nm}，平时可滚不动` : `一圈 ${e.n} 件，零点多一朵大花`, lv > 2 ? 'red' : 'gold', 3); if (e.n >= 3) this.hintOnce(7, '线绕成圈，圈里的都归你'); break;
      }
      case 'loopEnd': st.rig.cut = s.time; /* 收完了，镜头归位 */ if (!quiet && this.owed) { this.cheerCombo(this.owed, gr); this.owed = 0; } break;
      case 'tableGone': st.thread.resend(); st.lamps.all(); if (!quiet) { st.rig.kick(0.8); this.slow(0.35, 0.3); this.show.cheer(cam, R, 2, 0); this.hintOnce(2, '连桌端走的不算凑数，得一件件滚'); } break;
      case 'cake': if (!quiet) { this.show.cake([e.x, e.y, e.z], R); au.crackers(14, this.pan(e.x, e.y, e.z)); } break;
      case 'lose': this.iq.fromArray(s.q); st.props.shed(e.n, s.x, s.y, s.z, this.iq, vmax(s.R) * 0.5); if (!quiet) { au.lose(e.n); this.shed += e.n; } break;
      case 'bump': if (quiet) break; if (s.zone < 2 && s.z > YARD.z1 - 1.6 && R < 0.75 && CATALOG[e.t]?.id === 'kumquat') this.hintOnce(4, '金桔守着门，先在院里滚大一点'); st.rig.kick(0.3 + e.p * 0.6); if (e.p > 0.35) this.bz(0); au.bump(e.p); P.burst(7, e.x, e.y, e.z, R * 3.2, { s0: R * 0.12, s1: R * 0.34, life: 0.5, type: PT.puff, c: [0.95, 0.92, 0.88], drag: 3.2 }); if (e.p > 0.45) { this.setMood('bump', 0.55 + e.p * 0.4); if (this.g.next() < 0.5) au.baa('yelp', 1 + this.g.range(-0.1, 0.15)); } break;
      case 'land': if (quiet) break; au.land(e.p); st.rig.kick(e.p * 0.35); if (e.p > 0.2) P.burst(8, s.x, s.y - R * 0.9, s.z, R * 2.6, { s0: R * 0.12, s1: R * 0.36, life: 0.55, type: PT.puff, c: [0.95, 0.93, 0.92], drag: 3, up: 0.12 }); break;
      case 'dash': if (quiet) break; au.dash(s.charges); this.bz(1); this.setMood('dash', TUNE.dashT); st.rig.kick(0.3); P.burst(18, s.x, s.y - R * 0.5, s.z, R * 4.5, { type: PT.spark, s0: R * 0.09, s1: 0, life: 0.5, c: [9, 4.2, 1], g: R * 9, drag: 1.5, up: 0.5 }); P.spawn({ x: s.x, y: s.y - R * 0.955, z: s.z, life: 0.5, s0: R * 0.7, s1: R * 3.6, type: PT.ring, c: [1, 0.9, 0.75] }); break;
      case 'rim': if (!quiet) { st.rig.kick(0.12 + e.p * 0.2); au.bump(0.12 + e.p * 0.16); this.hintOnce(6, '桌沿翻不过去，先在桌上滚大一点'); } break;
      case 'nodash': if (!quiet) { au.nodash(); this.hintOnce(3, '炮仗用完了，等它自己回一支，或者去滚一挂鞭'); } break;
      case 'charge': if (!quiet) au.charge(e.n); break;
      case 'mile': { if (quiet) break; const m = MILE.find((x) => x[0] === e.r); if (m) this.call(m[1], '现在有' + m[2] + '了', 'cream', 1); au.mile(); this.show.cheer(cam, R, 1, gr); break; }
      case 'zone': { void au.preload(TRACK[Math.min(3, e.z + 1)]); if (e.z === 3) void au.preload('finale'); au.music(TRACK[e.z]); if (quiet) break; ui.zone(e.z, ZONES[e.z][0], ZONES[e.z][1]); this.quietUntil = this.t + 2.6; au.zone(e.z); this.bz(1); this.maxComboSaid = 0; this.setMood('happy', 1.5); this.hop(1); this.slow(0.5, 0.35); this.show.cheer(cam, R, 3, gr); break; }
      case 'combo': if (quiet) break; /* 正一把一把拽着：等拽完了，只喊最高的那一声 */ if (s.reeling > 2) this.owed = e.n; else this.cheerCombo(e.n, gr); break;
      case 'comboEnd': break;
      case 'sheep': { if (quiet) break; const i = SHEEP_IDS.indexOf(CATALOG[e.t].id), isNew = i >= 0 && !this.save.seen[i]; if (isNew) { this.save.seen[i] = true; putSave(this.save); } ui.sheep(e.n, e.t, isNew); au.sheep(e.n); au.baa('small', 0.9 + this.g.next() * 0.35); this.glyph('咩', s.x, s.y + R * 2.6, s.z, R * 0.75, [1, 0.95, 0.85]); break; }
      case 'person': if (!quiet) { au.wake(CATALOG[e.t].id, this.pan(e.x, e.y, e.z)); this.glyph('！', e.x, e.y + R * 0.4, e.z, R * 0.7, [1, 0.8, 0.25], 1); } break;
      case 'nianSee': this.met = true; if (!quiet) { au.nian('see'); this.call('年兽来了！', '点一支炮仗，吓趴它', 'red', 4.8); } break;
      case 'nianBite': if (!quiet) { au.nian('bite'); this.bz(2); st.rig.kick(1.1); this.setMood('bump', 1.1); this.slow(0.25, 0.3); if (e.n === 1) { this.call('吓一跳！', '年兽怕响，点一支炮仗', 'red', 3.5); break; } this.call('被咬了一口', '小了一圈', 'red', 3); st.props.shed(7, s.x, s.y, s.z, this.iq.fromArray(s.q), vmax(R) * 0.6); } break;
      case 'nianStun': if (!quiet) { au.nian('stun'); this.call('吓趴下了！', '趁它趴着，绕它一圈', 'gold', 4); const n = s.nian; this.show.burst({ kind: 'crackle', pos: [n.x, n.y + n.s * 2.4, n.z], size: n.s * 3.2, colors: [C.gold, C.white], density: 0.7 }); } break;
      case 'nianFear': if (!quiet) { au.nian('fear'); this.call('它开始怕你了', '追上去，把年兽滚走', 'gold', 4); } break;
      case 'nianCaught': /* 圈里只有它的话，没有“全收完”那一声，镜头在这儿松开 */ if (!s.reeling) st.rig.cut = s.time; if (!quiet) { au.nian('caught'); this.bz(2); this.call('过年啦！', '年兽，滚进来了', 'gold', 6); this.setMood('happy', 2); this.hop(1.4); this.slow(0.7, 0.3); this.show.cheer(cam, R, 4, gr, s.tNian); } break;
      case 'sec': if (quiet) break; if (e.left <= 10) { ui.tick(e.left); au.tick(e.left); } else if (e.left === 60 || e.left === 30) { au.tick(e.left); this.call(e.left === 60 ? '还有一分钟' : '还有三十秒', e.left === 60 ? '最后圈住的，就是今晚压轴' : '还想换压轴，就再圈一个', 'red', 5); } break;
      case 'end': if (!quiet) { this.bz(2); this.toFinale(); } break;
    } void w;
  }
  private fxPick(x: number, y: number, z: number, s: number, t: number, rel: number) { const P = this.st.parts, R = this.sim.R, k = s / R; if (k < 0.05) return; P.burst(k > 0.2 ? 6 : 3, x, y, z, R * 2.2, { s0: s * 0.35, s1: s * 0.9, life: 0.45, type: PT.puff, c: [0.95, 0.92, 0.88], drag: 3, up: 0.35 }); if (rel > 0.42 || CATALOG[t].sheep) P.burst(5, x, y, z, R * 4, { s0: s * 0.22, s1: 0, life: 0.5, type: PT.glint, c: [3, 2, 0.8], drag: 3 }); if (rel > 0.75) P.burst(12, x, y, z, R * 5, { s0: R * 0.055, s1: R * 0.05, life: 1.3, type: PT.paper, g: R * 4.5, drag: 1.8, up: 0.8, cols: [[1, 0.12, 0.1], [1, 0.62, 0.14], [0.95, 0.85, 0.7]] }); }
  /** 趴下的年兽身边一圈金点：绕过的那段亮，没绕的那段淡，快醒了就发红 */
  private ring(x: number, z: number, r: number, left: number) {
    const s = this.sim, P = this.st.parts, g = this.g, on = s.wa === s.wa, done = on ? Math.min(1, Math.abs(s.wind) / WIND) : 0, hot = left < 2.5 && Math.floor(left * 6) % 2 === 0, dot = (a: number, k: number) => P.spawn({ x: x + Math.sin(a) * r, y: r * 0.03 + 0.05, z: z + Math.cos(a) * r, vy: r * 0.12, life: 0.45, s0: r * 0.05 * k, s1: 0, type: PT.glint, c: k > 1 ? [5, 2.9, 0.8] : hot ? [2.6, 0.5, 0.2] : [1.5, 0.95, 0.4], drag: 2 });
    for (let i = 0; i < 2; i++) dot(g.next() * 6.283, 0.8); if (done > 0.02) for (let i = 0; i < 2 + done * 4; i++) dot(s.wa - s.wind * g.next(), 1.7);
  }
  /** 今晚压轴的那件（类型号），-1 是还没有；codaBy：是圈来的，不是碰巧滚到的 */ coda = -1; private codaBy = 0;
  private owed = 0; private cheerCombo(n: number, gr: number) { const c = COMBO[n] ?? (['羊气冲天', 4] as [string, number]); /* 同一片地方，喊过的称号不重复喊 */ if (n <= this.maxComboSaid) { this.au.callout(1); return; } this.maxComboSaid = n; this.call(c[0], `连滚 ${n}`, c[1] > 2 ? 'red' : 'gold', 2); this.au.callout(c[1]); if (c[1] >= 2) { this.setMood('happy', 0.9); this.show.cheer(this.st.rig.cam, this.sim.R, c[1], gr); } }
  private hintOnce(k: number, s: string) { const b = 1 << k; if (this.hintN & b) return; this.hintN |= b; this.ui.hint(s); this.hintT = 4.2; }

  /* ================= 每帧 ================= */
  frame(now: number) { const M = this.mode; awake(!this.dead && !this.paused && (M === 'intro' || M === 'play' || M === 'finale' || M === 'free')); const real = (now - this.last) / 1000 || 0.016; let dt = Math.min(this.mode === 'finale' ? 0.25 : 0.1, real); this.last = now; if (this.dead) return; this.input.poll(); if (this.paused && !this.resized) return; if (this.frozen || this.paused) dt = 1e-5; this.resized = false; if (!this.frozen && !this.paused && this.seen) this.st.adapt(real, this.js); const t = performance.now(); this.tick(dt * this.speed); this.js = (performance.now() - t) / 1000; }
  private js = 0;
  tick(dt0: number) {
    const s = this.sim, st = this.st, rig = st.rig, I = this.input, M = this.mode; let dt = dt0; if (this.slowT > 0) { this.slowT -= dt0; dt *= this.slowK; } this.t += dt; st.resize(this.vw, this.vh, devicePixelRatio || 1); I.enabled = M === 'play'; I.update(dt0);
    if (M === 'play') { if (this.bot) this.bot.drive(s, dt); else { const [x, z] = this.steer(dt0); s.inX = x; s.inZ = z; if (I.dash) s.wantDash = true; if (s.wantDash && Math.hypot(x, z) < 0.15 && Math.hypot(s.vx, s.vz) < 1e-3) [s.inX, s.inZ] = rig.dir(0, 1); /* 站着没动就朝前冲 */ } }
    // 定步长模拟
    this.acc += dt; let n = 0; while (this.acc >= DT && n < 16) { this.pp.x = s.x; this.pp.y = s.y; this.pp.z = s.z; this.pq.copy(this.cq); s.step(DT); if (s.running) this.dist += Math.hypot(s.x - this.pp.x, s.z - this.pp.z); this.cq.fromArray(s.q); this.acc -= DT; n++; this.events(); } if (n === 16) this.acc = 0; const a = this.acc / DT; this.ip.x = lerp(this.pp.x, s.x, a); this.ip.y = lerp(this.pp.y, s.y, a); this.ip.z = lerp(this.pp.z, s.z, a); this.iq.slerpQuaternions(this.pq, this.cq, a);
    const R = s.R, vm = vmax(R), L = st.post.look, mode = this.mode; st.sync(dt, s, this.ballOv ?? this.ip, this.iq);
    // 镜头
    if (mode === 'play' || mode === 'boot') { rig.man = I.look; rig.pitchAdd = I.pitch; const bx = this.bot ? clamp(this.botTurn(), -1, 1) : this.flip ? 0 : I.x; rig.follow(dt, { ...this.ip, R, vx: s.vx, vz: s.vz }, bx, s.dashT > 0 ? 1 : 0, vm, s.path, s.time); L.focus = rig.cam.position.distanceTo(st.bpos); L.aperture = lerp(0.62, 0.1, smooth(0.03, 3, Math.pow(R, 0.6))); this.fwK = damp(this.fwK, (st.fw?.alive ?? 0) > 2 ? 0.35 : 1, 5, dt); L.aperture *= this.fwK; /* 天上有烟花时少虚化一点，不然糊成光斑 */ L.radial = damp(L.radial, s.dashT > 0 ? 0.26 : 0, 8, dt); }
    else if (mode === 'title') this.open.title(dt); else if (mode === 'intro') { this.open.tt += dt; this.open.update(dt); if (this.open.done) { rig.snap(s.x, s.y, s.z, R, Math.PI); this.toPlay(); } } else if (mode === 'finale' || mode === 'result') { this.fin.update(dt); if (mode === 'result' && this.resT > -9) { const r = this.resT; this.resT -= dt; if (r > 0 && this.resT <= 0) this.ui.result(this.result()); } } else if (mode === 'free') this.ws.update(dt);
    if (mode === 'play') this.play(dt); else if (mode === 'title' || mode === 'intro') this.ambient(dt); this.hero(dt); this.nian(dt); if (this.sheep?.active) this.sheep.update(dt, rig.cam);
    st.xray = damp(st.xray, mode === 'title' ? 0 : 1, 3, dt); st.render(dt, s, { moved: this.movers(), hop: s.HOP });
  }
  /** 往回拉住不放：镜头掉个头，球接着朝前滚。松手，或者推到横着，方向就认回平常的 */
  private back = 0; private rev = false; private ease = 1; private flip: { t: number; x: number; z: number; a: number; d: number } | null = null;
  private steer(dt: number): [number, number] {
    const I = this.input, rig = this.st.rig, l = Math.hypot(I.x, I.y), f = this.flip; let x = I.x, y = I.y;
    if (f) { f.t += dt / 0.45; const u = Math.min(1, f.t); rig.yaw = f.a + f.d * easeInOut(u); if (u >= 1) { this.flip = null; this.ease = 0; } return [f.x * l, f.z * l]; }
    if (this.rev && (l < 0.22 || y > -0.03)) this.rev = false;
    if (this.rev) { this.ease = Math.min(1, this.ease + dt * 2.5); x *= this.ease; y = -y; }
    else if (y < -0.55 && Math.abs(x) < -y * 0.6) { if ((this.back += dt) > 0.28) { const [dx, dz] = rig.dir(x, y), q = Math.hypot(dx, dz) || 1; this.flip = { t: 0, x: dx / q, z: dz / q, a: rig.yaw, d: angDiff(rig.yaw, Math.atan2(dx, dz)) }; this.rev = true; this.back = 0; } } else this.back = 0;
    return rig.dir(x, y);
  }
  private hero(dt: number) {
    const s = this.sim, st = this.st, R = st.bR, vm = vmax(s.R), h = this.hs, sp = Math.hypot(s.vx, s.vz), B = st.bpos; this.moodT -= dt;
    // 球顶上粘着东西，小羊就踩在那些东西上
    let top = 0.985; for (const a of st.props.att) { const p = this.nv.copy(a.lp).applyQuaternion(st.bq); if (p.y > 0.86) { const y = (a.d1 * p.y + a.big * 0.5 * Math.min(1, (p.y - 0.86) * 12)) / R; if (y > top) top = y; } } this.foot = damp(this.foot, Math.min(1.42, top), top > this.foot ? 20 : 9, dt);
    if (sp > vm * 0.07 && s.running) h.yaw = dampAng(h.yaw, Math.atan2(s.vx, s.vz), 8, dt); const f = Math.sin(h.yaw), g = Math.cos(h.yaw), ax = (s.vx - this.pv.x) / Math.max(dt, 1e-4) / vm, az = (s.vz - this.pv.z) / Math.max(dt, 1e-4) / vm; this.pv.x = s.vx; this.pv.z = s.vz; const fw = ax * f + az * g, sd = ax * g - az * f; h.pitch = damp(h.pitch, clamp(fw * 0.075 + (sp / vm) * 0.1, -0.35, 0.42), 7, dt); h.roll = damp(h.roll, clamp(-sd * 0.06, -0.35, 0.35), 7, dt);
    this.hopT = Math.max(0, this.hopT - dt); const hp = this.hopT > 0 ? Math.sin((1 - this.hopT / 0.42) * Math.PI) * this.hopK * 0.55 : 0; h.x = B.x; h.z = B.z; this.hk = damp(this.hk, this.mode === 'title' || this.mode === 'intro' ? 1.24 : 1, this.mode === 'title' ? 9 : 1.8, dt); h.h = R * 1.34 * this.hk; h.y = B.y + R * this.foot + hp * R; h.speed = sp / vm; h.time = this.t; h.ember = damp(h.ember, s.dashT > 0 ? 1 : 0, 9, dt);
    h.mood = this.moodT > 0 ? this.mood : s.dashT > 0 ? 'dash' : s.nian.on && s.nian.st === 'chase' && Math.hypot(s.nian.x - s.x, s.nian.z - s.z) < 16 ? 'scared' : sp > vm * 0.12 ? 'run' : 'idle'; const o = this.heroOv; if (this.mode === 'free') { st.hero?.update(dt, { ...h, y: -900 }); return; } st.hero?.update(dt, o ? { ...h, ...o } : h);
    // 冲刺的尾巴
    if (s.dashT > 0 && this.mode === 'play') for (let k = 0; k < 3; k++) { const q = this.g; st.parts.spawn({ x: B.x - f * R * 0.5 + q.range(-0.2, 0.2) * R, y: B.y + R * (this.foot + 0.45), z: B.z - g * R * 0.5 + q.range(-0.2, 0.2) * R, vx: -f * vm * 0.5 + q.range(-1, 1) * R * 2, vy: q.range(0, 2) * R, vz: -g * vm * 0.5 + q.range(-1, 1) * R * 2, life: q.range(0.25, 0.6), s0: R * q.range(0.04, 0.09), s1: 0, g: R * 6, drag: 1.4, type: PT.spark, c: [9, 4.4, 1.1] }); }
  }
  private nian(dt: number) {
    const s = this.sim, n = s.nian, X = this.st.props.extra; X.length = 0; if (!n.on || this.mode === 'finale' || this.mode === 'result') return; const run = clamp(n.sp / 14, 0, 1.6); this.nianBob += dt * (3 + run * 7); if (n.st === 'stun') this.ring(n.x, n.z, s.R + n.s * 1.6, n.t); const b = Math.abs(Math.sin(this.nianBob)), stun = n.st === 'stun' || n.st === 'tied'; X.push({ t: s.tNian, x: n.x, y: stun ? 0 : b * 0.34 * Math.min(1, run + 0.1), z: n.z, yaw: n.yaw + (n.st === 'fear' ? Math.sin(this.t * 31) * 0.05 : 0), pitch: stun ? 0.12 : Math.cos(this.nianBob * 2) * 0.09 * run, roll: stun ? 0.75 : Math.sin(this.nianBob) * 0.06, sc: 0.7, sy: stun ? 0.82 : 1 + b * 0.07 * run, sx: stun ? 1.1 : 1 - b * 0.035 * run }); if (stun && this.g.next() < dt * 3) this.glyph('？', n.x + this.g.range(-1, 1), n.y + 3.2, n.z, 0.9, [1, 0.9, 0.5], 1);
  }
  /** 睡着的人头上冒 Z */
  private ambient(dt: number) { this.zT -= dt; if (this.zT > 0) return; const w = this.world, V = this.st.view.on ? this.st.view : { x: this.sim.x, z: this.sim.z, R: this.sim.R }, far = 3 + V.R * 26; let best = -1, k = 0; for (let i = 0; i < w.n; i++) { if (!w.ST[i] || !CATALOG[w.T[i]].person || w.S[i] < V.R * 0.12) continue; if (Math.hypot(w.X[i] - V.x, w.Z[i] - V.z) > far) continue; k++; if (this.g.next() < 1 / k) best = i; } this.zT = k ? clamp(1.6 / k, 0.22, 1.2) : 1; if (best >= 0) { const s = w.S[best]; this.glyph('Z', w.X[best] + s * 0.2, w.Y[best] + w.H[best] * 1.02, w.Z[best], s * 0.42, [0.8, 0.9, 1.15], 2.2, 0.75); } }

  /* ================= 游玩时的 HUD、提示、声音 ================= */
  private play(dt: number) {
    const s = this.sim, R = s.R, vm = vmax(R), sp = Math.hypot(s.vx, s.vz), I = this.input; this.ambient(dt); if (this.ended) return;
    const surf = s.y - R > 0.6 && Math.hypot(s.x, s.z) < TABLE.r + 0.1 ? 0 : Math.hypot(s.x - LAKE.x, s.z - LAKE.z) < LAKE.r ? 3 : (s.x > YARD.x0 && s.x < YARD.x1 && s.z > YARD.z0 && s.z < YARD.z1) || (Math.abs(s.x) < 9.5 && s.z > 10 && s.z < 214) || Math.hypot(s.x, s.z - SQUARE.z) < SQUARE.r ? 1 : 2; this.au.roll(sp / vm, R, s.grounded, surf);
    // 滚雪的雪尘
    if (surf === 2 && s.grounded && sp > vm * 0.35 && this.g.next() < dt * 26) { const b = this.st.bpos, q = this.g; this.st.parts.spawn({ x: b.x + q.range(-0.5, 0.5) * R, y: Math.max(0, b.y - R * 0.95), z: b.z + q.range(-0.5, 0.5) * R, vx: -s.vx * 0.15 + q.range(-1, 1) * R, vy: R * q.range(0.6, 2), vz: -s.vz * 0.15 + q.range(-1, 1) * R, life: 0.6, s0: R * 0.1, s1: R * 0.34, type: PT.puff, c: [0.95, 0.97, 1.05], drag: 2.4 }); }
    // 吉祥话：凑成了喊一声；差一点点的时候提一句
    for (const i of this.luck.update(dt)) this.bless(i); this.nag();
    // 大字排队出
    this.callT -= dt; if (this.callT <= 0 && this.calls.length && this.t > this.quietUntil) { const c = this.calls.sort((x, y) => y.p - x.p).shift()!; const h = c.p < 4.5 ? 990 : 2100; this.ui.callout(c.t, c.s, c.tone, h); this.callT = h / 1000 + 0.36; }
    // 下一个大目标
    const G = this.goals; if (this.gHold > 0) { this.gHold -= dt; if (this.gHold <= 0) this.gi++; } else { const hit = (k: number) => k < G.length && (R >= G[k].need || s.cnt[G[k].t] > 0); /* 滚得动了，或者已经滚走过 */ while (hit(this.gi)) { if (hit(this.gi + 1)) this.gi++; else { this.gHold = 3; break; } } } const go = G[Math.min(this.gi, G.length - 1)], pn = this.gi > 0 ? G[this.gi - 1].need : TUNE.r0, prog = this.gHold > 0 ? 1 : clamp(Math.log(R / pn) / Math.log(go.need / pn), 0, 0.99);
    // 指路箭头：画面里没什么可滚时才出现（镜头背后的不算数，看不见就等于没有）
    this.gT -= dt; if (this.gT <= 0) { this.gT = 0.4; const w = this.world, C = this.st.rig.cam, ys = Math.sin(this.st.rig.yaw), yc = Math.cos(this.st.rig.yaw), hw = Math.tan((C.fov * Math.PI) / 360) * C.aspect, seen = (x: number, z: number) => { const a = x - C.position.x, b = z - C.position.z, f = a * ys + b * yc; return f > 0 && Math.abs(a * yc - b * ys) < f * hw; }; let bs = 0, b = -1, near = 0; for (let i = 0; i < w.n; i++) { if (!w.ST[i] || w.S[i] > R * TUNE.pick * 0.97 || w.S[i] < R * 0.13 || w.Y[i] > s.y + R * 1.5) continue; const d = Math.hypot(w.X[i] - s.x, w.Z[i] - s.z) / R, v = Math.pow(w.S[i] / R, 1.5) / (d + 5); if (d < 12 && seen(w.X[i], w.Z[i])) near++; if (v > bs) { bs = v; b = i; } } this.lost = near < 3 ? this.lost + 0.4 : 0; this.tgt = b >= 0 && this.lost > 1.6 ? [w.X[b], w.Z[b]] : null; /* 院里滚够了：门在起手的背后，不指就找不着 */ if (R > this.gateR && s.x > YARD.x0 && s.x < YARD.x1 && s.z > YARD.z0 && s.z < YARD.z1 + 1) this.tgt = seen(0, YARD.z1) && Math.hypot(s.x, s.z - YARD.z1) < R * 7 ? null : [0, YARD.z1 + 3]; /* 出了院子还没走到街上，或者走偏了：指回街心。广场宽，放得松些 */ else if (R > 0.6 && R < 5 && (s.z < YARD.z1 + 3.4 || Math.abs(s.x) > (Math.abs(s.z - SQUARE.z) < SQUARE.r ? SQUARE.r : 16))) this.tgt = [0, clamp(s.z + 10, 20, 200)]; }
    this.guide = this.tgt ? this.st.rig.bearing(this.tgt[0] - s.x, this.tgt[1] - s.z) : null;
    const n = s.nian, nd = Math.hypot(n.x - s.x, n.z - s.z), hud: HudState = this.hud; hud.r = R; hud.left = s.left; hud.zone = s.zone; hud.charges = s.charges; hud.regen = s.regen; hud.combo = s.combo; hud.comboLeft = clamp(s.comboT / TUNE.comboGap, 0, 1); hud.sheep = s.sheep; hud.knots = s.knots.length; this.nx.t = go.t; this.nx.prog = prog; this.nx.tie = prog < 1 && R * LOOP.pick >= go.need * TUNE.pick && CATALOG[go.t].id !== 'gate'; hud.next = this.gi < G.length ? this.nx : null; const lk = this.luck; if (lk.aim < 0) hud.luck = null; else { const q = this.lh; q.i = lk.aim; q.have = lk.have[lk.aim]; q.tonight = lk.aim === lk.tonight; q.lack = lk.lack(lk.aim); hud.luck = q; } hud.guide = this.guide; hud.nian = n.on && (n.st === 'chase' || n.st === 'bite') && nd < 60 + R * 3 ? { ang: this.st.rig.bearing(n.x - s.x, n.z - s.z), st: n.st } : null; this.ui.frame(hud, dt);
    // 操作提示：先教滚，再教冲
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.ui.hint(null); } const td = I.device === 'touch'; if (s.time > 0.6 && s.picks < 4) this.hintOnce(0, td ? '推着左下角的毛线球滚。比你小的，都能滚走' : 'W A S D 或按住鼠标滚。比你小的，都能滚走'); else if (s.time > 9 && s.picks > 14) this.hintOnce(1, td ? '右下角点一支炮仗，猛冲一下' : '空格点一支炮仗，猛冲一下'); else if (s.time > 22 && s.picks > 24 && !s.knots.length) this.hintOnce(8, '绕着一堆东西滚一圈，线一合上全归你'); else if (s.time > 45 && s.knots.length && this.nx.tie) this.hintOnce(9, '比你大的也能套：绕它一圈');
  }
  /** 凑成一句 */
  private bless(i: number) {
    const L = this.luck, s = this.sim, S = SAYS[i], n = L.done.indexOf(i) + 1, k = lines(s.R); this.call(S.say, i === L.tonight ? '今晚就等它，零点写上天' : n <= k ? `第 ${n} 句，先揣兜里` : /* 后头凑成更难得的会把它顶下来，所以不许诺 */ k < 4 ? `第 ${n} 句，球再大点才写得下` : `第 ${n} 句，收进羊册`, 'gold', 4.5); this.au.bless(); this.bz(2); this.setMood('happy', 1.4); this.hop(1); this.show.cheer(this.st.rig.cam, s.R, 2, Math.max(0, s.y - s.R));
  }
  /** 哪几句已经提醒过了 */ private nagged = 0; private nagT = 0;
  private nag() {
    const L = this.luck, i = L.aim, s = this.sim; if (i < 0 || this.hintT > 0 || this.t < this.nagT || s.time < 14) return; const S = SAYS[i], P = S.parts, H = L.have[i]; if (P[0].by && P[0].by !== 'kinds') return;
    if (!this.save.plays && !(this.hintN & 1024) && i === L.tonight && L.far01(i) > 0.2 && s.time > 32) { this.hintOnce(10, `${P.map((p) => p.name).join('和')}凑够数，零点天上就写「${S.say}」`); this.nagT = this.t + 14; return; }
    if (this.nagged & (1 << i)) return; let miss = -1; for (let j = 0; j < P.length; j++) if (H[j] < P[j].need) { if (miss >= 0) return; miss = j; } if (miss < 0) return; const n = P[miss].need - H[miss]; if (n > 3 || P[miss].need < 3) return; this.nagged |= 1 << i; this.nagT = this.t + 12; const q = n === 1 ? L.lack(i) : -1; this.ui.hint(`${q < 0 ? `再滚 ${n} ${P[miss].u}${P[miss].name}` : `就差${CATALOG[q].name}了`}，就是「${S.say}」`); this.hintT = 3.4;
  }
  /** 多大才滚得动守门的金桔、出得了院门 */ private gateR = 1; private tgt: [number, number] | null = null; private nx = { t: 0, prog: 0, tie: false }; private hud: HudState = { r: 0, left: 0, zone: 0, charges: 0, regen: 0, combo: 0, comboLeft: 0, sheep: 0, knots: 0, next: this.nx, guide: null, nian: null, luck: null }; private lh = { i: 0, have: [] as number[], tonight: false, lack: -1 };
  private botTurn() { const s = this.sim, r = this.st.rig; if (Math.hypot(s.vx, s.vz) < 1e-4) return 0; return r.bearing(s.vx, s.vz) * 0.9; }
  private mv: number[] = []; private movers() { this.mv.length = 0; const s = this.sim; for (const i of s.critters) this.mv.push(i); for (const i of s.susan) this.mv.push(i); for (const i of s.falling) this.mv.push(i); for (const i of s.landed) this.mv.push(i); s.landed.length = 0; return this.mv; }
  run() { /* 嵌在别的网页里又滚出了视野时，浏览器会故意放慢帧率，别当成显卡慢 */ if (typeof IntersectionObserver === 'function') new IntersectionObserver((e) => { this.seen = e[e.length - 1].isIntersecting; }).observe(this.st.r.domElement); const f = (n: number) => { requestAnimationFrame(f); this.frame(n); }; requestAnimationFrame(f); }
}

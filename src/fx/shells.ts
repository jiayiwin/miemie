/** 花型参数表：每种花的手感、配色、光照曲线。长度以半径为 1，时间以 timeScale(size) 为 1（形状和文字以秒计）。 */
import type { ShellKind, V3 } from '../contracts';
import { KIND, MODE } from './glsl';

/** 时间尺度：0.3 米约 0.9 秒，90 米约 4.2 秒 */
export const timeScale = (size: number) => 0.9 * Math.pow(Math.max(size, 0.03) / 0.3, 0.27);

/** 一层带子。字段顺序就是 uQ 的排布，别改 */
export interface Look {
  drag: number; grav: number; life: number; trail: number;
  /** 芯粗、火花散布（起始 / 随时间）、颗粒感 0~1 */
  core: number; sp0: number; sp1: number; gran: number;
  /** 星头亮度、尾巴亮度、白芯、尾巴偏向尾色 */
  head: number; tail: number; hot: number; ember: number;
  /** 寿命抖动、速度抖动、每半径多少粒火花、火花下坠 */
  jl: number; jv: number; cells: number; sag: number;
  /** 变色时刻、花心占比、花心半径（各花型另有含义）、末段闪灭占比 */
  ct: number; pist: number; pr: number; wink: number;
  /** 开始变暗的年龄、白热时间、花型专用 a b */
  fade: number; white: number; a: number; b: number;
}
const ORDER: (keyof Look)[] = ['drag', 'grav', 'life', 'trail', 'core', 'sp0', 'sp1', 'gran', 'head', 'tail', 'hot', 'ember', 'jl', 'jv', 'cells', 'sag', 'ct', 'pist', 'pr', 'wink', 'fade', 'white', 'a', 'b'];
export const pack = (l: Look) => new Float32Array(ORDER.map((k) => l[k]));
const BASE: Look = { drag: 5, grav: 1.4, life: 1, trail: 0.2, core: 0.0042, sp0: 0, sp1: 0, gran: 0, head: 7, tail: 1.6, hot: 0.8, ember: 0.6, jl: 0.24, jv: 0.08, cells: 40, sag: 0.3, ct: 9, pist: 0, pr: 0.42, wink: 0.25, fade: 0.62, white: 0.035, a: 0, b: 0 };
const L = (o: Partial<Look>): Float32Array => pack({ ...BASE, ...o });

/** 闪点层：模式、每颗星几个、半径、亮度、四个模式参数 */
export interface Glit { n: number; s: Float32Array }
const G = (n: number, ...s: number[]): Glit => ({ n, s: new Float32Array(s) });

export interface Spec {
  k: number; n: number; seg: number; q: Float32Array;
  /** 整朵彻底消失的时刻 */ end: number;
  glit?: Glit;
  /** 光照：爆闪、余辉、余辉时长 */ light: [number, number, number];
  flash: number; smoke: number;
  /** 没给颜色时从这里挑 */ pal: V3[][];
  /** 平面花型默认正对镜头 */ face?: boolean;
  /** 身份就是金色的花：只认金、琥珀、银 */ gilt?: boolean;
}

/* 线性空间的颜料。HDR 过色调映射会变淡，所以这里都取得很纯 */
export const C = {
  red: [1, 0.014, 0.006], rose: [1, 0.014, 0.05], pink: [1, 0.04, 0.16], magenta: [1, 0.012, 0.24], violet: [0.13, 0.014, 1], blue: [0.016, 0.045, 1], ice: [0.1, 0.42, 1], aqua: [0.01, 0.75, 0.5],
  green: [0.012, 1, 0.03], lime: [0.26, 1, 0.012], gold: [1, 0.27, 0.026], amber: [1, 0.14, 0.008], orange: [1, 0.075, 0.004], silver: [0.72, 0.86, 1], cream: [1, 0.66, 0.34], ember: [1, 0.085, 0.006], char: [1, 0.16, 0.012],
} satisfies Record<string, V3>;
const c = C, P = (...a: V3[][]) => a;

export const SPECS: Record<ShellKind, Spec> = {
  // 牡丹：一颗颗饱满的星，尾巴短，常带异色花心，半路变色
  peony: { k: KIND.SPHERE, n: 620, seg: 8, q: L({ drag: 5.2, grav: 1.5, trail: 0.2, core: 0.0052, head: 8, tail: 1.7, gran: 0.18, sp0: 0.002, sp1: 0.01, cells: 60, jv: 0.07, ct: 0.55, pist: 0.24, pr: 0.42, wink: 0.35, fade: 0.6 }), end: 1.4, light: [1, 0.9, 1], flash: 1, smoke: 1,
    pal: P([c.red, c.gold, c.ember], [c.magenta, c.ice, c.violet], [c.green, c.gold, c.lime], [c.blue, c.silver, c.violet], [c.violet, c.pink, c.magenta], [c.gold, c.red, c.ember], [c.aqua, c.magenta, c.blue]) },
  // 菊：拖尾一直画到花瓣末端
  chrys: { k: KIND.SPHERE, n: 460, seg: 14, q: L({ drag: 3.9, grav: 1.25, life: 1.1, trail: 0.62, core: 0.0036, sp0: 0.0015, sp1: 0.022, gran: 0.62, head: 8, tail: 2.1, ember: 0.85, cells: 68, jv: 0.13, sag: 0.35, ct: 0.62, wink: 0.3, fade: 0.66 }), end: 1.95, light: [1, 1, 1.3], flash: 1, smoke: 1.1,
    pal: P([c.gold, c.red, c.char], [c.red, c.green, c.char], [c.pink, c.ice, c.magenta], [c.silver, c.blue, c.ice], [c.amber, c.violet, c.char], [c.lime, c.magenta, c.char]) },
  // 垂柳 / 锦冠：金色碎火花，往下落很久
  willow: { k: KIND.SPHERE, n: 330, seg: 22, q: L({ drag: 2.9, grav: 2.15, life: 1.9, trail: 0.95, core: 0.0026, sp0: 0.003, sp1: 0.022, gran: 0.92, head: 6, tail: 4.2, hot: 0.6, ember: 0.55, jl: 0.34, jv: 0.42, cells: 100, sag: 0.55, wink: 0.2, fade: 0.6 }), end: 3.2, glit: G(900, MODE.GLIT, 1, 0.0032, 11, 0.25, 0.9, 0.06, 0.05), light: [0.8, 0.9, 2.4], flash: 0.8, smoke: 1.1, gilt: true,
    pal: P([[1, 0.34, 0.045], [1, 0.34, 0.045], c.char]) },
  // 棕榈：十来根粗枝，配一根粗树干
  palm: { k: KIND.PALM, n: 117, seg: 18, q: L({ drag: 2.5, grav: 1.95, life: 1.4, trail: 0.85, core: 0.0085, sp0: 0.004, sp1: 0.05, gran: 0.75, head: 9, tail: 4.4, hot: 0.9, ember: 0.6, jl: 0.12, cells: 74, sag: 0.6, wink: 0, fade: 0.6, a: 9 }), end: 2.3, glit: G(420, MODE.GLIT, 1, 0.0035, 9, 0.1, 0.45, 0.06, 0.09), light: [0.9, 0.9, 1.7], flash: 0.9, smoke: 1.1, gilt: true,
    pal: P([c.gold, c.gold, c.ember], [c.gold, c.red, c.ember], [c.amber, c.green, c.ember]) },
  // 环、土星、心：尾巴要短，不然刚炸开的一秒里是一块实心圆盘
  ring: { k: KIND.RING, n: 144, seg: 8, q: L({ drag: 4.6, grav: 1.3, trail: 0.1, core: 0.0068, head: 9, tail: 0.8, jv: 0.015, jl: 0.34, ct: 0.6, wink: 0.2 }), end: 1.4, light: [0.7, 0.6, 1], flash: 0.7, smoke: 0.5, face: true,
    pal: P([c.magenta, c.gold, c.pink], [c.ice, c.silver, c.blue], [c.red, c.gold, c.ember], [c.green, c.gold, c.lime]) },
  saturn: { k: KIND.SATURN, n: 520, seg: 8, q: L({ drag: 4.8, grav: 1.4, trail: 0.2, core: 0.0055, head: 8, tail: 1.7, jv: 0.04, jl: 0.14, pist: 0.3, pr: 0.5, wink: 0.25 }), end: 1.4, light: [0.9, 0.8, 1], flash: 0.9, smoke: 0.8, face: true,
    pal: P([c.violet, c.gold, c.magenta], [c.red, c.silver, c.ember], [c.aqua, c.pink, c.blue], [c.gold, c.ice, c.ember]) },
  heart: { k: KIND.HEART, n: 260, seg: 8, q: L({ drag: 4.4, grav: 0.8, trail: 0.1, core: 0.0072, head: 9, tail: 0.9, jv: 0.012, jl: 0.24, wink: 0.15, fade: 0.7 }), end: 1.4, light: [0.8, 0.7, 1.1], flash: 0.7, smoke: 0.5, face: true,
    pal: P([c.red, c.pink, c.rose], [c.pink, c.red, c.magenta]) },
  // 爆裂菊：花瓣烧到头，噼里啪啦炸成白金碎闪
  crackle: { k: KIND.SPHERE, n: 300, seg: 12, q: L({ drag: 4.2, grav: 1.2, life: 0.78, trail: 0.42, core: 0.0036, sp0: 0.0015, sp1: 0.02, gran: 0.55, head: 7, tail: 1.8, ember: 0.85, jl: 0.62, jv: 0.16, cells: 64, wink: 0, fade: 0.85 }), end: 1.7, glit: G(300 * 17, MODE.CRACK, 17, 0.0036, 15, 0.17, 0.075, 0.095, 0), light: [0.9, 0.8, 1.3], flash: 1, smoke: 1,
    pal: P([c.gold, c.cream, c.char], [c.red, c.cream, c.char], [c.violet, c.silver, c.char]) },
  // 频闪：慢慢飘落，白光此起彼伏
  strobe: { k: KIND.SPHERE, n: 330, seg: 7, q: L({ drag: 3.6, grav: 0.75, life: 1.9, trail: 0.12, core: 0.003, head: 1.1, tail: 0.45, hot: 0.2, jl: 0.3, jv: 0.3, wink: 0, fade: 0.1, white: 0.08 }), end: 2.2, glit: G(330, MODE.STROBE, 1, 0.0082, 34, 0.115, 0.014, 0.16, 0), light: [0.8, 0.7, 1.8], flash: 0.9, smoke: 0.8,
    pal: P([c.red, c.cream, c.ember], [c.gold, c.silver, c.ember], [c.violet, c.silver, c.blue]) },
  // 十字：飞到一半，每颗星再裂成四瓣
  crossette: { k: KIND.CROSS, n: 32 * 5, seg: 14, q: L({ drag: 2.5, grav: 1.1, life: 1.1, trail: 0.34, core: 0.0062, sp0: 0.002, sp1: 0.025, gran: 0.5, head: 6.5, tail: 1.9, ember: 0.7, jv: 0.03, cells: 60, pr: 0.4, wink: 0.1, fade: 0.66, a: 0.4, b: 5.5 }), end: 1.6, glit: G(32, MODE.MINI, 1, 0.03, 5, 0.07, 0, 0, 0), light: [0.8, 0.8, 1.2], flash: 0.8, smoke: 0.7,
    pal: P([c.gold, c.cream, c.char], [c.amber, c.green, c.char], [c.cream, c.magenta, c.char], [c.red, c.gold, c.ember]) },
  // 蜂群：散开后各自乱窜
  swarm: { k: KIND.SWARM, n: 210, seg: 14, q: L({ drag: 4.5, grav: 0.35, life: 1.45, trail: 0.062, core: 0.0056, sp0: 0.001, sp1: 0.05, gran: 0.4, head: 11, tail: 3.4, hot: 1, ember: 0.6, jl: 0.4, cells: 60, sag: 0.4, pr: 0.2, wink: 0.1, fade: 0.8 }), end: 1.95, light: [0.7, 0.8, 1.6], flash: 0.7, smoke: 0.6,
    pal: P([c.silver, c.gold, c.ice], [c.gold, c.cream, c.ember], [c.lime, c.silver, c.green]) },
  // 千轮：几十朵小花先后开满一片
  thousand: { k: KIND.THOU, n: 72 * 32, seg: 6, q: L({ drag: 8.5, grav: 0.55, life: 0.58, trail: 0.13, core: 0.0036, head: 7.5, tail: 1.6, ember: 0.35, jl: 0.3, jv: 0.12, ct: 9, pr: 0.2, wink: 0.3, fade: 0.55, white: 0.02, a: 32, b: 1 }), end: 1.85, glit: G(72, MODE.MINI, 1, 0.03, 5, 0.09, 0, 0, 0), light: [0.6, 1, 1.6], flash: 0.5, smoke: 1,
    pal: P([c.red, c.gold, c.silver], [c.magenta, c.ice, c.gold], [c.gold, c.silver, c.red], [c.aqua, c.pink, c.violet]) },
  // 物件和文字：时间以秒计，炸开成形 → 悬停 → 飘落
  shape: { k: KIND.FORM, n: 2600, seg: 7, q: L({ drag: 5.6, grav: 0.62, life: 1.25, trail: 0.11, core: 0.0078, head: 2.8, tail: 0.9, hot: 0.12, ember: 0.25, ct: 1.7, pr: 0.34, wink: 0, fade: 0.72, white: 0.12, a: 2.55, b: 0.55 }), end: 4.6, glit: G(130, MODE.TWINK, 1, 0.009, 14, 0.7, 0.07, 0.6, 0.6), light: [0.8, 1, 4.2], flash: 0.9, smoke: 0.5, face: true, pal: P([c.cream, c.gold, c.ember]) },
  text: { k: KIND.FORM, n: 3600, seg: 7, q: L({ drag: 5.8, grav: 0.55, life: 1.25, trail: 0.1, core: 0.0056, head: 3.2, tail: 0.9, hot: 0.15, ember: 0.25, ct: 0, pr: 0.34, wink: 0, fade: 0.72, white: 0.12, a: 2.75, b: 0.55 }), end: 4.8, glit: G(150, MODE.TWINK, 1, 0.006, 16, 0.6, 0.07, 0.6, 0.6), light: [0.8, 1, 4.4], flash: 0.9, smoke: 0.4, face: true, pal: P([c.gold, c.red, c.ember]) },
  // 单颗彗尾
  comet: { k: KIND.RISE, n: 16, seg: 26, q: L({ life: 1, trail: 0.5, core: 0.03, sp0: 0.012, sp1: 0.34, gran: 0.8, head: 12, tail: 4, hot: 1, ember: 0.8, jl: 0, cells: 40, sag: 0.35, pr: 1.4, wink: 0, fade: 0.9, white: 0.01 }), end: 1.45, light: [0.2, 0.9, 1.1], flash: 0, smoke: 0, pal: P([c.gold, c.gold, c.ember]) },
  // 地面喷花
  fountain: { k: KIND.FOUNT, n: 1300, seg: 8, q: L({ drag: 1.6, grav: 5.2, life: 1.05, trail: 0.1, core: 0.0024, head: 5, tail: 2, hot: 0.9, ember: 0.8, gran: 0.3, sp0: 0.002, sp1: 0.03, cells: 80, pr: 0.22, wink: 0.35, fade: 0.5, a: 3.1, b: 3 }), end: 4.4, light: [0.4, 0.9, 3.6], flash: 0.35, smoke: 0.7,
    pal: P([c.gold, c.silver, c.ember], [c.gold, c.green, c.ember], [c.amber, c.red, c.ember]) },
};
/** 升空段：带火花尾的弹体。时间以升空时长为 1 */
export const RISER: { n: number; seg: number; q: Float32Array; end: number } = { n: 9, seg: 24, q: L({ life: 0.94, trail: 0.46, core: 0.0095, sp0: 0.004, sp1: 0.085, gran: 0.84, head: 11, tail: 3.4, hot: 1, ember: 0.62, jl: 0, cells: 58, sag: 0.26, pr: 0.55, wink: 0, fade: 0.8, white: 0.004 }), end: 1.46 };
export const TRUNK: typeof RISER = { n: 8, seg: 26, q: L({ life: 1, trail: 2, core: 0.013, sp0: 0.009, sp1: 0.03, gran: 0.78, head: 9, tail: 6, hot: 1, ember: 0.6, jl: 0, cells: 60, sag: 0.12, pr: 0.7, wink: 0, fade: 0.97, white: 0.004 }), end: 3 };

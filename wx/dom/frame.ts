/** 每一帧的后半段：滑动和动画走一步，排好版，把界面盖到三维上面。
 *  三维停着的时候（载入、暂停）屏幕上只剩上一帧，界面要重画就得先垫一层底：暂停垫停住的那一刻，别的时候垫夜色 */
import { every } from '../env';
import { sweep } from './canvas';
import { tick } from './anim';
import { dirt, ops } from './dom';
import { backdrop, leave, seen, target, wipe } from './gpu';
import { look } from './index';
import { coast } from './input';
import { paint, stirred } from './paint';

export interface Still { id: WebGLTexture; w: number; h: number }
/** 停住的画面从哪儿来，没有就给 null */ export const under: { pic: () => Still | null } = { pic: () => null };
/** 底下那层换了，或者屏幕上的东西被系统扔了（切后台回来）：不管脏没脏都重画 */ let again = true; export const redo = () => { again = true; };
/** 一帧里界面花了多久（毫秒），自测看 */ export const cost = { n: 0, ms: 0, max: 0 };

function show(t: number) {
  const a = performance.now(); sweep(); coast(t); tick(t); ops.flush(); look(); ops.flush(); const drew = seen.drawn; seen.drawn = false;
  if (drew || again || stirred()) { if (!drew) { const s = under.pic(); if (s) backdrop(s.id, s.w, s.h); else { target(null); wipe(0.02, 0.027, 0.06, 1); } } again = false; paint(); }
  leave(); const d = performance.now() - a; cost.n++; cost.ms += d; if (d > cost.max) cost.max = d;
}
/** 从这一刻起，每一帧都把界面画上去 */
export const begin = () => { dirt.paint = dirt.any = true; every(show); };

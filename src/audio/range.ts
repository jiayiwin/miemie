/** 有音高音色的烘焙范围独立出来，小游戏只需这张小表，不必带整套配方 */
import { clamp } from '../core/math';

export type Pitched = 'tick' | 'soft' | 'wood' | 'clay' | 'metal' | 'paper' | 'glass' | 'bell' | 'zheng' | 'suona' | 'halo';
/** 每种音色的烘焙音高范围和步长：[最低, 最高, 每几个半音一份]，中间的音用播放速率补 */
export const RANGE: Record<Pitched, [number, number, number]> = { tick: [57, 93, 3], soft: [45, 93, 3], wood: [57, 93, 4], clay: [57, 97, 4], metal: [57, 101, 4], paper: [50, 93, 3], glass: [62, 101, 3], bell: [62, 101, 3], zheng: [45, 93, 3], suona: [67, 88, 3], halo: [62, 86, 6] };
/** 把任意 MIDI 音高钳到最接近的已烘焙音高 */
export const nearest = (p: Pitched, midi: number) => { const [a, b, s] = RANGE[p]; return clamp(a + Math.round((midi - a) / s) * s, a, a + Math.floor((b - a) / s) * s); };

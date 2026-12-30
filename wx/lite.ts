/** 手机上的省法：占地方的东西改小，拿不准的显卡用法绕开。省到什么地步跟着 mode.pic 走；电脑版微信照旧。
 *  搭舞台之前叫 slim()，载入页亮出来之前叫 felted() */
import { KNOCK } from '../src/game/knock';
import { tune } from '../src/render/tune';
import { press, view, type Shape } from '../src/ui/felt';
import { CanvasEl } from './dom/canvas';
import { gl } from './dom/gpu';
import { dense, platform } from './env';
import { mode } from './mode';

/** 每 css 像素画几格，三档画质各多少。out：整块画布，字和按钮按它画，不能糊；in：三维里头，费的是它 */
export const grid = { out: [2, 2.5, 3], in: [1.15, 1.5, 2] };

export function slim() {
  if (mode.pic > 1) return; KNOCK.live = 10; /* 同时在动的少几件，省得每帧都往显卡里送 */
  Object.assign(tune, { cell: 256, shadow: 1024, lamp: 0.5, msaa: 0, dof: false, smooth: true, wide: true, batch: 4 }); grid.out = [1.75, 2, 2]; grid.in = [1.15, 1.5, 1.75];
  if (!mode.pic) { Object.assign(tune, { shadow: 0, mirror: false }); grid.out = [1.5, 1.5, 1.75]; grid.in = [1, 1.15, 1.5]; }
  dense(Math.max(...grid.out)); if (platform === 'android') view.most = mode.pic ? 1.5 : 1.25; /* 毛边本来就是糊的，一格半看不出差别，界面的贴图能少四成 */
}

/** 毛毡先压一小块试试：一块方的，一块照轮廓剪的，读回来看颜色对不对。
 *  有的手机压出来是空的，按钮就只剩一圈针脚、看不见底布：那就整套改用 2D 画，朴素一点，但是看得清 */
export function felted(): boolean {
  if (!press.init()) return false; const N = 24, errs: number[] = [];
  const look = (shape: Shape) => {
    const cv = new CanvasEl(); cv.width = cv.height = N; const c = cv.getContext('2d') as CanvasRenderingContext2D; press.print(c, N, N, 1, [{ shape, felt: 'red', fuzz: 0, wob: 0, sh: [0, 0, 1, 0], sh2: [1, 0] }]); const d = c.getImageData(0, 0, N, N).data; cv.width = cv.height = 0;
    const mid = (12 * N + 12) * 4, far = (N + 1) * 4; for (let e = gl.getError(), i = 0; e && i < 8; e = gl.getError(), i++) errs.push(e); return d[mid + 3] > 200 && d[mid] > 90 && d[mid] > d[mid + 1] * 1.6 && d[far + 3] < 60 ? '' : [...d.slice(mid, mid + 4), '边', d[far + 3]].join(' ');
  };
  let why = look({ k: 'box', x: 4, y: 4, w: 16, h: 16, r: 4 });
  if (!why) { const f = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] = Math.hypot(x + 0.5 - 12, y + 0.5 - 12) - 8; const tex = press.tex(f, N, N); why = look({ k: 'sdf', x: 0, y: 0, w: N, h: N, tex }); press.free(tex); if (why) why = '剪形状的 ' + why; }
  if (why) { press.quit(); console.warn('毛毡压不出来，改用朴素画法：' + why, errs.join(' ')); } return !why;
}

/** 界面的小游戏版：骨架、动画、毛毡全是网页那一套，这里只补微信里不一样的地方 */
import type { UIHooks } from '../../src/contracts';
import { h, text } from '../../src/ui/dom';
import { felt } from '../../src/ui/felt';
import { UI as Web, type UIOpt } from '../../src/ui/ui';
import { hub, win } from '../env';
import { Pick } from './pick';
import './wx.css'; // 要排在 ui.css 后头，盖得住它

/** 《健康游戏忠告》：运营规范 3.2.6 要求进游戏之前全文摆在显眼的地方 */
const LAW = ['抵制不良游戏，拒绝盗版游戏。', '注意自我保护，谨防受骗上当。', '适度游戏益脑，沉迷游戏伤身。', '合理安排时间，享受健康生活。'];
/** 载入页至少亮这么久（毫秒），忠告要来得及看 */
const SHOW = 2600;

export class UI extends Web {
  readonly pick: Pick;
  constructor(root: HTMLElement, hooks: UIHooks, opt: UIOpt) {
    super(root, hooks, opt); const E = this.env, T = this.titleV, q = (e: HTMLElement, s: string) => e.querySelector<HTMLElement>(s)!;
    // 右上角那颗胶囊是微信画上去的，挪不走也盖不住：顶上靠右的东西都往下让，或者往左让
    const dodge = () => { const p = win.pill, s = E.s, b = (p.y + p.h) / s; for (const [k, v] of [['--cap', Math.max(0, b + 6 - win.safe.t / s - 9)], ['--pb', b], ['--pl', (win.w - p.x) / s]] as const) E.box.style.setProperty(k, v.toFixed(1) + 'px'); }; E.onLayout.push(dodge); dodge();
    // 胶囊的位置有时比窗口尺寸晚到：那时版式没变，不会重排，得自己叫一遍
    const at = () => [win.pill.x, win.pill.y, win.pill.h, win.safe.t].join(); let was = at(); hub.addEventListener('resize', () => { const k = at(); if (k === was) return; was = k; for (const f of E.onLayout) f(); });
    this.pick = new Pick(E, this.modals); text(q(T.el, '.cap2 b'), '挑个愿望'); q(T.el, '.left').hidden = true;
    const word = q(this.freeV.el, '.tx1'); text(word.lastElementChild as HTMLElement, '吉祥话'); word.setAttribute('aria-label', '吉祥话');
    text((this.res as unknown as { keep: HTMLElement }).keep.lastElementChild as HTMLElement, '保存、发送');
    // 载入页：游戏标志、忠告全文、适龄提示三样同屏
    const L = this.loadV, logo = h('img', { alt: '羊气冲天' }), age = h('.age', null, h('b', null, '8+'), h('span', null, '适龄提示')); felt(age, { felt: 'cream', r: 11, st: { in: 4, c: 'g', len: 6, gap: 4.2, w: 2.4 }, th: 3, sh: [0, 2, 7, 0.45], seed: 171 });
    const set = () => { const i = E.img.logo; if (i) logo.src = i.src; }; E.onArt.push(set); set(); L.el.append(h('.lgo', null, logo), h('.law', null, age, h('.lw', null, h('b', null, '健康游戏忠告'), ...LAW.map((t) => h('p', null, t)))));
    let from = 0, seen = false; const loadSet = L.set.bind(L), hide = L.hide.bind(L); L.set = (p, say) => { if (!from) from = performance.now(); loadSet(p, say); }; L.hide = (then) => { const rest = seen ? 0 : SHOW - (performance.now() - from); if (rest > 0) setTimeout(() => { seen = true; hide(then); }, rest); else { seen = true; hide(then); } };
  }
}

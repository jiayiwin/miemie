/** 挑一句吉祥话，代替自己打字。微信要求玩家写的字先过服务器审核，这个版本没有服务器，所以只能从写好的里头挑。
 *  做法：标题和工坊里的文本框照旧，点上去不叫键盘，改成打开这张面板；挑中了就当是打进去的 */
import { swipe } from '../../src/ui/swipe';
import type { Env } from '../../src/ui/env';
import { felt, type Patch } from '../../src/ui/felt';
import { h } from '../../src/ui/dom';
import { sheet, type Modals } from '../../src/ui/panels';
import { ops } from '../dom/dom';
import { Event, HTMLInputElement } from '../dom/index';

/** 每句不超过八个字，用到的字标题字体里都有（tools/wxsim/ui_check.mjs 会查） */
export const SAY: [title: string, cols: number, list: string[]][] = [
  ['过年都爱听', 3, ['羊年大吉', '羊气冲天', '喜气羊羊', '三羊开泰', '恭贺新禧', '新年快乐', '平安喜乐', '阖家团圆', '岁岁平安', '万事顺遂', '心想事成', '吉祥如意', '年年有余', '步步高升', '花好月圆', '国泰民安', '福气满满', '好运连连']],
  ['说给家里人', 2, ['爸妈身体健康', '奶奶长命百岁', '爷爷多笑笑', '今年早点回家', '我到家了', '想你们了', '宝贝快快长高', '老婆辛苦了', '老公辛苦了', '饭给我留着']],
  ['说给自己', 2, ['前程似锦', '学业有成', '一次就考过', '工资涨一涨', '早点睡觉', '头发还在', '别太着急', '天天都开心']],
  ['羊说的', 2, ['咩咩咩', '再睡五分钟', '今年别数我了', '草要吃新鲜的']],
];

export class Pick {
  e: HTMLElement; private scr = h('.scr'); private inp: HTMLInputElement | null = null; private all = new Map<string, { b: HTMLButtonElement; p: Patch }>(); private on = ''; private late = 0;
  constructor(private env: Env, private modals: Modals) {
    const s = sheet(env, 'luck', '挑一句吉祥话', () => this.close()); this.e = s.e; s.body.append(this.scr); swipe(this.scr, env); let seed = 300;
    for (const [t, n, list] of SAY) this.scr.append(h('section.gp', null, h('h3', null, t), h(`.gd.n${n}`, { role: 'radiogroup', 'aria-label': t }, ...list.map((w) => { const b = h('button.op', { type: 'button', role: 'radio', 'aria-checked': 'false', onclick: () => this.take(w) }, w); this.all.set(w, { b, p: felt(b, { felt: 'tan', r: 13, st: { in: 4.5, c: 'r', len: 7, gap: 4.6, w: 2.6 }, sh: [0, 2, 6, 0.4], th: 3, seed: seed++ }) }); return b; }))));
    // 文本框一得到焦点就换成开面板。等这一下点按走完再开，不然同一下会点到面板上
    const focus = ops.focus; ops.focus = (e) => { focus(e); if (e instanceof HTMLInputElement && e.type === 'text') void Promise.resolve().then(() => { const i = e as unknown as HTMLInputElement; i.blur(); this.open(i); }); };
  }
  private mark(w: string) { if (w === this.on) return; for (const [k, sel] of [[this.on, false], [w, true]] as const) { const x = this.all.get(k); if (!x) continue; x.b.setAttribute('aria-checked', String(sel)); x.p.set({ felt: sel ? 'red' : 'tan', st: { in: 4.5, c: sel ? 'g' : 'r', len: 7, gap: 4.6, w: 2.6 } }); } this.on = w; }
  open(i: HTMLInputElement) {
    clearTimeout(this.late); this.inp = i; this.mark(i.value); const at = this.all.get(this.on)?.b; this.modals.open(this.e, { esc: () => this.close(), focus: at ?? this.e.querySelector<HTMLElement>('.x')! });
    // 上回挑的那句露在中间
    const box = this.scr.getBoundingClientRect(), r = at?.getBoundingClientRect(); this.scr.scrollTop = r ? this.scr.scrollTop + (r.top + r.height / 2 - box.top - box.height / 2) / this.env.s : 0;
  }
  private take(w: string) { const i = this.inp; if (!i) return; this.env.hooks.sound('click'); this.mark(w); i.value = w; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); clearTimeout(this.late); /* 让人看见点中了哪个，再收 */ this.late = setTimeout(() => this.close(), 160) as unknown as number; }
  private close() { clearTimeout(this.late); this.inp = null; this.modals.close(this.e); }
}

/** 把 src/ui/ui.css 编成一张规则表，给小游戏里的界面引擎用（wx/dom/style.ts）。打包时由 build_wx.mjs 调。
 *  单独跑 node tools/wx_css.mjs 可以看编了多少、丢了哪些 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decls, split } from '../wx/dom/css.ts';

/** 网页才有的：转 90 度、嵌在别的页面里、减弱动画、彩排、鼠标悬停、键盘焦点框 */
const DROP = /:hover|:focus-visible|:focus\b|:has\(|::selection|::-webkit|\.turn\b|\.framed\b|\.calm\b|\.warm\b/;
/** 一段复合选择器 → { t 标签, c 类, a 属性, n 排除, s 第几个, l 最后一个, h 按着 } */
function comp(s) {
  const o = {}; let i = 0, w = 0; const name = () => { const m = /^[\w-]+/.exec(s.slice(i)); i += m[0].length; return m[0]; };
  while (i < s.length) {
    const c = s[i];
    if (c === '*') i++; else if (c === '.') { i++; (o.c ??= []).push(name()); w += 10; }
    else if (c === '[') { const e = s.indexOf(']', i), [k, v] = s.slice(i + 1, e).split('='); (o.a ??= []).push([k, v === undefined ? null : v.replace(/["']/g, '')]); i = e + 1; w += 10; }
    else if (c === ':') {
      i++; const n = name(); let arg = null; if (s[i] === '(') { let d = 0, e = i; do { if (s[e] === '(') d++; if (s[e] === ')') d--; e++; } while (d); arg = s.slice(i + 1, e - 1); i = e; }
      if (n === 'first-child') { o.s = [0, 1]; w += 10; } else if (n === 'last-child') { o.l = 1; w += 10; } else if (n === 'active') { o.h = 1; w += 10; }
      else if (n === 'nth-child') { const m = /^(?:(\d*)n)?\s*\+?\s*(\d+)?$/.exec(arg === 'even' ? '2n' : arg === 'odd' ? '2n+1' : arg); o.s = [m[1] === undefined ? 0 : +(m[1] || 1), +(m[2] ?? 0)]; w += 10; }
      else if (n === 'not') { const [q, z] = comp(arg); (o.n ??= []).push(q); w += z; } else throw new Error('不认识的伪类 ' + s);
    } else { o.t = name(); w += 1; }
  }
  return [o, w];
}
/** 拆成 [复合, 关系, 复合, …]。:where(…) 直接展开，权重算 0 */
function parse(sel) {
  let out = [[]]; const toks = []; let d = 0, a = 0; const s = sel.trim() + ' ';
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (!d && /[\s>+]/.test(c)) { if (i > a) toks.push(s.slice(a, i)); if (/[>+]/.test(c)) toks.push(c); a = i + 1; } }
  for (const t of toks) {
    if (t === '>' || t === '+') { out.forEach((o) => o.push(t)); continue; } const m = /^:where\((.*?)\)(.*)$/.exec(t), body = m && t.startsWith(':where(') ? (() => { let k = 0, e = 6; do { if (t[e] === '(') k++; if (t[e] === ')') k--; e++; } while (k); return [t.slice(7, e - 1), t.slice(e)]; })() : null;
    const alts = body ? split(body[0], ',').map((x) => x.split(/\s+/).map((y, i, l) => ({ q: y + (i === l.length - 1 ? body[1] : ''), zero: true }))) : [[{ q: t, zero: false }]]; out = out.flatMap((o) => alts.map((l) => [...o, ...l]));
  }
  return out.map((o) => { const k = [], r = []; let w = 0; for (const x of o) { if (typeof x === 'string') { r[k.length - 1] = x; continue; } if (k.length && r[k.length - 1] === undefined) r[k.length - 1] = ' '; const [q, z] = comp(x.q); if (!x.zero) w += z; k.push(q); } return { k: k.reverse(), r: r.reverse().join(''), w }; });
}
export function compile(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const rules = [], frames = {}, dropped = []; let i = 0, n = 0;
  while (i < css.length) {
    const o = css.indexOf('{', i); if (o < 0) break; const head = css.slice(i, o).trim(); let d = 1, e = o + 1; while (d) { if (css[e] === '{') d++; if (css[e] === '}') d--; e++; } const body = css.slice(o + 1, e - 1); i = e;
    if (head.startsWith('@keyframes')) { const f = []; for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const p of m[1].split(',')) f.push([p.trim() === 'from' ? 0 : p.trim() === 'to' ? 1 : parseFloat(p) / 100, Object.fromEntries(decls(m[2]))]); frames[head.slice(10).trim()] = f.sort((a, b) => a[0] - b[0]); continue; }
    if (head[0] === '@') { dropped.push(head); continue; }
    const D = split(body, ';').filter(Boolean).flatMap((x) => { const j = x.indexOf(':'), k = x.slice(0, j).trim(); let v = x.slice(j + 1).trim(), hot = 0; if (v.endsWith('!important')) { hot = 1; v = v.slice(0, -10).trim(); } const gen = k === 'content' ? [['content', '""']] : decls(k + ':' + v); return gen.map(([a, b]) => (hot ? [a, b, 1] : [a, b])); });
    for (const sel of split(head, ',')) { if (DROP.test(sel)) { dropped.push(sel); continue; } const p = /::(before|after)$/.exec(sel), bare = p ? sel.slice(0, -p[0].length) || '*' : sel; for (const x of parse(bare)) if (D.length) rules.push({ ...x, w: x.w * 1e4 + n, ...(p ? { p: p[1][0], w: (x.w + 1) * 1e4 + n } : {}), d: D }); n++; }
  }
  // 出现在“祖先 / 前一个兄弟”位置上的类和属性：它们变了才要往下重算
  const anc = new Set(); const walk = (q) => { (q.c ?? []).forEach((c) => anc.add(c)); (q.a ?? []).forEach(([a]) => anc.add('[' + a)); (q.n ?? []).forEach(walk); }; for (const r of rules) r.k.slice(1).forEach(walk);
  return { rules, frames, anc: [...anc], dropped };
}
export const plugin = () => ({ name: 'wx-css', load(id) { if (!id.endsWith('.css')) return null; const { rules, frames, anc } = compile(fs.readFileSync(id, 'utf8')), ds = new Map(), D = []; /* 同一条规则的几个选择器共用一份声明 */ const R = rules.map((r) => { const s = JSON.stringify(r.d); let k = ds.get(s); if (k === undefined) { ds.set(s, (k = D.length)); D.push(r.d); } return { ...r, d: k }; }); return { code: `import { sheet } from ${JSON.stringify(path.resolve('wx/dom/style.ts').replaceAll('\\', '/'))};\nsheet(${JSON.stringify({ rules: R, decls: D, frames, anc })});`, moduleType: 'js', moduleSideEffects: true }; } });
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const r = compile(fs.readFileSync('src/ui/ui.css', 'utf8')), props = {}; for (const x of r.rules) for (const [k] of x.d) props[k] = (props[k] ?? 0) + 1; console.log('规则', r.rules.length, '关键帧', Object.keys(r.frames).length, '丢掉', r.dropped.length); console.log(Object.entries(props).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', ')); if (process.argv.includes('-v')) console.log(r.dropped.join('\n')); }

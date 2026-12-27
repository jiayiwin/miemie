/** 查每一晚的料够不够凑：十八种夜晚 × 每个种子，三十句各要的东西都得多出两成来。改了摆法、物件表，或者哪句要几件，跑一遍。
 *  npx tsx tools/nights.ts          查 nights.ts 里正在用的那些种子，有一处不够就报错退出
 *  npx tsx tools/nights.ts 0 90     从 0～89 号里挑：哪几号能用，不能用的缺什么 */
import { readFileSync } from 'node:fs';
import { SAYS } from '../src/game/luck';
import { CATALOG } from '../src/level/catalog';
import { buildLayout } from '../src/level/layout';
import { FIRST, NIGHTS, SEEDS } from '../src/level/nights';
const dims: any = {}; for (const t of JSON.parse(readFileSync('public/data/props.json', 'utf8')).types) dims[t.id] = { hx: t.half[0], hy: t.half[1], hz: t.half[2] }; for (const c of CATALOG) dims[c.id] ??= dims.car;
const [a, b] = process.argv.slice(2).map(Number), pick = Number.isFinite(b), list = pick ? Array.from({ length: b - a }, (_, i) => (a + i) * 7919 + 101) : [FIRST, ...SEEDS], good: number[] = [], why = new Map<string, number>(); let most = 0, least = 1e9;
for (const seed of list) {
  let ok = true; const nights = seed === FIRST ? NIGHTS.filter((n) => n.luck === 'daji') : NIGHTS; // 头一局的种子只配“大吉大利”那晚
  for (const n of nights) {
    const L = buildLayout(dims, { seed, luck: n.luck }), c = new Uint16Array(CATALOG.length); for (const p of L) c[p.t]++; most = Math.max(most, L.length); least = Math.min(least, L.length);
    for (const S of SAYS) for (const p of S.parts) {
      const gone = p.by === 'kinds' ? p.ids.filter((t) => !c[t]).map((t) => CATALOG[t].name).join('、') : p.by || S.id === 'baiwu' ? '' : p.ids.reduce((v, t) => v + c[t], 0) < p.need * (p.need > 3 ? 1.18 : 1) ? p.name : '';
      if (gone) { ok = false; const k = `「${n.name}」那晚凑不齐「${S.say}」：缺${gone}`; why.set(k, (why.get(k) ?? 0) + 1); }
    }
  }
  if (ok) good.push(seed === FIRST ? -1 : (seed - 101) / 7919);
}
for (const [k, n] of [...why].sort((x, y) => y[1] - x[1]).slice(0, 20)) console.log(`${k}（${n} 个种子）`);
console.log(`查了 ${list.length} 个种子，够凑的 ${good.length} 个；每晚摆 ${least}～${most} 件`); if (pick) console.log('能用的：' + good.join(' ')); else if (good.length < list.length) process.exitCode = 1;

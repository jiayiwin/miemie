/** 命令行里跑机器人看成长曲线：tsx tools/balance.ts [skill] [seeds] */
import { readFileSync } from 'node:fs';
import { buildLayout } from '../src/level/layout';
import { CATALOG } from '../src/level/catalog';
import { World } from '../src/level/world';
import { Sim } from '../src/game/sim';
import { Bot } from '../src/game/bot';
const pack = JSON.parse(readFileSync('public/data/props.json', 'utf8')); const dims: any = {};
for (const t of pack.types) dims[t.id] = { hx: t.half[0], hy: t.half[1], hz: t.half[2] };
for (const c of CATALOG) if (!dims[c.id]) dims[c.id] = dims['car'];
const list = buildLayout(dims); const skill = +(process.argv[2] ?? 0.7), seeds = +(process.argv[3] ?? 1);
const per: Record<number, number> = {}; for (const p of list) per[CATALOG[p.t].zone] = (per[CATALOG[p.t].zone] ?? 0) + 1; console.log('物件', list.length, per);
for (let sd = 1; sd <= seeds; sd++) {
  const s = new Sim(new World(dims, buildLayout(dims))), b = new Bot(skill, sd); s.running = true; const t0 = performance.now(); let next = 0; const row: string[] = []; const zt: number[] = [0, 0, 0, 0]; let nian = '';
  while (!s.ended) { b.drive(s, 1 / 120); s.step(1 / 120); for (const e of s.drain()) { if (e.k === 'zone') zt[e.z] = s.time; if (e.k.startsWith('nian')) nian += e.k.slice(4) + '@' + s.time.toFixed(0) + ' '; } if (s.time >= next) { row.push(`${next}:${s.R < 1 ? s.R.toFixed(3) : s.R.toFixed(1)}/${s.picks}`); next += 30; } }
  console.log(`技 ${skill} 种子${sd} 终 R=${s.R.toFixed(1)} 件=${s.picks} 羊=${s.sheep} 人=${s.persons} 连=${s.maxCombo} 撞=${s.bumps} 冲=${s.dashes} 分区时间 ${zt.map((x) => x.toFixed(0)).join('/')} 用时${((performance.now() - t0) / 1000).toFixed(1)}s\n  ${row.join('  ')}\n  年兽 ${nian}`);
}

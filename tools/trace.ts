import { readFileSync } from 'node:fs';
import { buildLayout } from '../src/level/layout'; import { CATALOG } from '../src/level/catalog'; import { World } from '../src/level/world'; import { Sim, vmax, TUNE } from '../src/game/sim'; import { Bot } from '../src/game/bot';
const pack = JSON.parse(readFileSync('public/data/props.json', 'utf8')); const dims: any = {}; for (const t of pack.types) dims[t.id] = { hx: t.half[0], hy: t.half[1], hz: t.half[2] };
const skill = +process.argv[2], seed = +process.argv[3], a = +process.argv[4], b = +process.argv[5];
const s = new Sim(new World(dims, buildLayout(dims))), bot = new Bot(skill, seed); s.running = true; let nx = a;
while (!s.ended && s.time < b) { bot.drive(s, 1 / 120); s.step(1 / 120); s.drain(); if (s.time >= nx) { nx += (b - a) / 16; const w = s.w, t = bot.target; let blk = ''; for (let i = 0; i < w.n; i++) if (w.ST[i] && !s.canPick(i)) { const d = Math.hypot(w.X[i] - s.x, w.Z[i] - s.z); if (d < w.BR[i] + s.R * 1.05 && w.Y[i] < s.y + s.R) blk += CATALOG[w.T[i]].id + ' '; } let can = 0; for (let i = 0; i < w.n; i++) if (w.ST[i] && s.canPick(i) && w.S[i] > s.R * 0.1) can++;
  console.log(s.time.toFixed(0), 'R', s.R.toFixed(3), 'pos', s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2), 'v/vm', (Math.hypot(s.vx, s.vz) / vmax(s.R)).toFixed(2), 'in', s.inX.toFixed(1), s.inZ.toFixed(1), '目标', t >= 0 ? CATALOG[w.T[t]].id + ' d' + (Math.hypot(w.X[t] - s.x, w.Z[t] - s.z) / s.R).toFixed(1) + 'R y' + w.Y[t].toFixed(1) : '-', '能滚', can, '挡', blk); } }
void TUNE;

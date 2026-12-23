/** 把音色按 src/audio/recipes.ts 的配方烘好，压成几条 MP3，给小游戏用（wx/audio/bank.ts 照着 sfx.json 切开）。
 *  node tools/wx_audio.mjs → build/wx/pkg/sfx*.mp3、sfx.json，约 10 秒。改了配方要重跑 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rolldown } from 'rolldown';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'build/wx/pkg');
const MAX_SEC = 36;
const HEADER_SEC = 0.25;
const GAP_SEC = 0.08;
const pulseTimes = [0.100, 0.150, 0.230];
const groups = [[32000, 1], [32000, 2], [16000, 1], [16000, 2]];
/** 平常的码率，和压坏了要重来的那几件用的码率（镲片这种一上来就炸开的，平常的码率装不下） */
const bitrate = { '32000/1': [64, 128], '32000/2': [112, 256], '16000/1': [40, 80], '16000/2': [64, 128] };

if (!isMainThread) {
  const mod = await import(pathToFileURL(workerData.module).href);
  const out = workerData.names.map((n) => {
    const r = mod.run(mod.bakeJob(n, 32000));
    return { n, sr: r.sr, ch: r.ch.map((c) => new Float32Array(c)), env: new Float32Array(r.env) };
  });
  parentPort.postMessage(out, out.flatMap((r) => [r.env.buffer, ...r.ch.map((c) => c.buffer)]));
} else {
  const moduleFile = await makeBakeModule();
  try {
    fs.mkdirSync(OUT, { recursive: true });
    const mod = await import(pathToFileURL(moduleFile).href);
    const names = mod.order(true).filter((n) => !n.startsWith('ir_'));
    const baked = await bakeAll(names, moduleFile);
    // 压完解回来逐件比：40 毫秒一格，响的那些格子响度差超过 1.2 分贝就算压坏了，换高码率重来。挪走几件，后面的位置都跟着变，得再看一遍
    const byName = new Map(names.map((n, i) => [n, baked[i]])), hard = new Set(); let files, tones, left = [];
    for (let round = 0; round < 7; round++) {
      const { strips, tones: laid } = makeStrips(names, baked, hard); tones = Object.fromEntries(names.map((n) => [n, laid[n]])); // 表里按用到的先后排，小游戏里先解先用到的那几条
      for (const f of fs.readdirSync(OUT)) if (/^sfx\d+\.mp3$/.test(f)) fs.rmSync(path.join(OUT, f));
      files = strips.map((s, i) => ({ f: `sfx${i}.mp3`, sr: s.sr, n: s.ch })); const back = await Promise.all(strips.map(async (s, i) => { const f = path.join(OUT, files[i].f); await encode(s.samples, s.sr, s.ch, bitrate[`${s.sr}/${s.ch}`][+s.hard], f); return decode(f, s.sr, s.ch); }));
      left = names.map((n) => [n, worst(tones[n], byName.get(n), back[tones[n][0]], files[tones[n][0]])]).filter((x) => x[1] > 1.2); const more = left.filter(([n]) => !hard.has(n)); if (!more.length) break; for (const [n] of more) hard.add(n);
    }
    console.log(`平常码率装不下、换高码率的 ${hard.size} 件：` + [...hard].join(' '));
    if (left.length) console.log('高码率还是差一点的：' + left.map(([n, d]) => `${n} ${d.toFixed(1)}dB`).join('，'));
    const json = { strips: files, tones };
    fs.writeFileSync(path.join(OUT, 'sfx.json'), JSON.stringify(json));
    let total = Buffer.byteLength(JSON.stringify(json));
    for (const f of files) { const size = fs.statSync(path.join(OUT, f.f)).size; total += size; console.log(`${f.f}: ${(size / 1048576).toFixed(2)} MB`); }
    console.log(`条数 ${files.length}，总大小 ${(total / 1048576).toFixed(2)} MB`);
  } finally { fs.rmSync(moduleFile, { force: true }); }
}

async function makeBakeModule() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-audio-'));
  const entry = path.join(dir, 'entry.ts');
  fs.writeFileSync(entry, `export { bakeJob, order } from ${JSON.stringify(path.join(ROOT, 'src/audio/recipes.ts'))};\nexport { run } from ${JSON.stringify(path.join(ROOT, 'src/audio/dsp.ts'))};\n`);
  const bundle = await rolldown({ input: entry, platform: 'node', treeshake: true });
  const { output } = await bundle.generate({ format: 'esm', minify: true });
  const file = path.join(dir, 'bake.mjs'); fs.writeFileSync(file, output[0].code); return file;
}

async function bakeAll(names, moduleFile) {
  const count = Math.min(6, Math.max(1, os.availableParallelism?.() ?? 4));
  const chunks = Array.from({ length: Math.min(count, names.length) }, () => []);
  names.forEach((n, i) => chunks[i % chunks.length].push(n));
  const jobs = chunks.filter((x) => x.length).map((list) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { module: moduleFile, names: list } });
    w.once('message', (v) => { resolve(v); void w.terminate(); }); w.once('error', reject);
  }));
  const all = (await Promise.all(jobs)).flat(); const byName = new Map(all.map((x) => [x.n, x])); return names.map((n) => byName.get(n));
}

/** 最响的那些 40 毫秒小格里，响度最多差几分贝 */
function worst([, from, len, mul], b, d, S) {
  let top = 0, off = 0; for (let o = Math.round(-0.01 * S.sr); o < 0.09 * S.sr; o++) { let m = 0; for (const t of pulseTimes) for (let c = 0; c < S.n; c++) m += Math.abs(d[(Math.round(t * S.sr) + o) * S.n + c] ?? 0); if (m > top) { top = m; off = o; } }
  const w = Math.round(0.04 * S.sr), E = []; for (let a = 0; a < len; a += w) { let x = 0, y = 0; for (let i = a; i < Math.min(len, a + w); i++) for (let c = 0; c < S.n; c++) { x += (d[(from + off + i) * S.n + c] * mul) ** 2; y += b.ch[c][i] ** 2; } E.push([x, y]); }
  const loud = Math.max(...E.map((e) => e[1])); return Math.max(0, ...E.filter((e) => e[1] > loud * 0.1).map(([x, y]) => Math.abs(10 * Math.log10((x + 1e-12) / (y + 1e-12)))));
}
function decode(file, sr, ch) { return new Promise((resolve, reject) => { const ff = spawn('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', String(ch), '-ar', String(sr), 'pipe:1']), o = []; ff.stdout.on('data', (x) => o.push(x)); ff.once('error', reject); ff.once('close', (code) => { const b = Buffer.concat(o); code ? reject(new Error('解不回来 ' + file)) : resolve(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))); }); }); }

function makeStrips(names, baked, hard) {
  const strips = []; const tones = {};
  const mine = (g, n, b) => b.sr === g.sr && b.ch.length === g.ch && hard.has(n) === g.hard, order = groups.flatMap(([sr, ch]) => [false, true].map((h) => ({ sr, ch, hard: h }))).map((g) => ({ ...g, first: baked.findIndex((b, i) => mine(g, names[i], b)) })).filter((g) => g.first >= 0).sort((a, b) => a.first - b.first);
  for (const g of order) {
    const list = names.map((n, i) => ({ n, b: baked[i] })).filter((x) => mine(g, x.n, x.b)); let strip = null;
    for (const { n, b } of list) {
      let peak = 0; for (const c of b.ch) for (const v of c) peak = Math.max(peak, Math.abs(v));
      const gain = peak > 0 && peak < 0.25 ? 0.7 / peak : 1, loop = n.startsWith('l_'), pre = loop ? Math.round(0.1 * b.sr) : 0, post = pre, len = b.ch[0].length, gap = Math.round(GAP_SEC * b.sr), need = pre + len + post;
      if (!strip || strip.pos + need + gap > Math.floor(MAX_SEC * b.sr)) { strip = { ...newStrip(g.sr, g.ch), hard: g.hard }; strips.push(strip); }
      const start = strip.pos + pre;
      for (let c = 0; c < g.ch; c++) { const src = b.ch[c], dst = strip.samples[c]; if (loop) for (let i = 0; i < pre; i++) dst[strip.pos + i] = src[len - pre + i] * gain; for (let i = 0; i < len; i++) dst[strip.pos + pre + i] = src[i] * gain; if (loop) for (let i = 0; i < post; i++) dst[strip.pos + pre + len + i] = src[i] * gain; }
      strip.pos += need + gap; const max = Math.max(...b.env, 1e-12); const env = Array.from(b.env, (v) => Math.round(255 * Math.sqrt(v / max)));
      tones[n] = [strips.length - 1, start, len, gain === 1 ? 1 : 1 / gain, env, max];
    }
  }
  for (const s of strips) s.samples = s.samples.map((x) => x.slice(0, s.pos)); return { strips, tones };
}
function newStrip(sr, ch) { const samples = Array.from({ length: ch }, () => new Float32Array(Math.ceil(MAX_SEC * sr))); for (const t of pulseTimes) for (const c of [0, ...(ch > 1 ? [1] : [])]) samples[c][Math.round(t * sr)] = 0.9; return { sr, ch, samples, pos: Math.round(HEADER_SEC * sr) }; }
function encode(samples, sr, ch, kbps, file) { return new Promise((resolve, reject) => { const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'f32le', '-ar', String(sr), '-ac', String(ch), '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', file]); ff.once('error', reject); ff.once('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg 退出码 ${code}`))); const block = Buffer.allocUnsafe(samples[0].length * ch * 4); let o = 0; for (let i = 0; i < samples[0].length; i++) for (let c = 0; c < ch; c++, o += 4) block.writeFloatLE(samples[c][i], o); ff.stdin.end(block); }); }
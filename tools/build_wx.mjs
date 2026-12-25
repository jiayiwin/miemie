/** 打小游戏包：node tools/build_wx.mjs  → dist-wx/，用微信开发者工具打开这个目录。
 *  --ios    真机预览、上传之前加：打开 iPhone 的高性能模式（要先在小游戏后台开通；开着它，开发者工具里的模拟器可能黑屏）
 *  --appid  填自己的 AppID，写一次就记住（存在 wx/appid.txt）
 *  --dev    不压缩，留着自测用的入口；--probe 压缩，也留着；--entry、--out、--wxui 给自测页用 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { rolldown } from 'rolldown';
import { parseAst } from 'rolldown/parseAst';
import { free } from './wxsim/free.mjs';
import { plugin as css } from './wx_css.mjs';
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, entry = opt('entry', 'wx/main.ts'), devui = entry !== 'wx/main.ts';
const ROOT = process.cwd(), OUT = path.resolve(opt('out', 'dist-wx')), SRC = 'public/data/', CACHE = 'build/wx/', dev = process.argv.includes('--dev'), mb = (n) => (n / 1048576).toFixed(2) + ' MB';
fs.mkdirSync(CACHE, { recursive: true });
/** 费时的压缩按内容记着，内容没变就不重做 */
const memo = (tag, input, f) => { const k = CACHE + tag + '-' + crypto.createHash('sha1').update(input).digest('hex').slice(0, 16); if (!fs.existsSync(k)) { fs.writeFileSync(k + '.tmp', f(input)); fs.renameSync(k + '.tmp', k); } return fs.readFileSync(k); };
const br = (b) => memo('br', b, (x) => zlib.brotliCompressSync(x, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: x.length } }));
/** 目录 + 各段字节，读法见 wx/files.ts 的 unpack */
const pack = (head, parts) => { const h = Buffer.from(JSON.stringify({ ...head, parts: parts.map(([k, b]) => [k, b.length]) }), 'utf8'), n = Buffer.alloc(4); const pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32), H = Buffer.concat([h, pad]); n.writeUInt32LE(H.length); return Buffer.concat([n, H, ...parts.map((p) => p[1])]); };
const isB64 = (v) => typeof v === 'string' && v.length > 2000, split = (f) => { const j = JSON.parse(fs.readFileSync(SRC + f, 'utf8')), head = {}, parts = []; for (const k in j) { if (k === 'about') continue; if (isB64(j[k])) parts.push([k, Buffer.from(j[k], 'base64')]); else head[k] = j[k]; } return pack(head, parts); };

const PKG = 'build/wx/pkg/', files = new Map(), take = (re) => { for (const n of fs.readdirSync(PKG)) if (re.test(n)) files.set(n, fs.readFileSync(PKG + n)); };
/** 分包：主包只放载入页和界面用的，一打开就能亮；三维素材下完进标题，声音在后头慢慢下 */
const PACKS = { stage: /^(props\.json|(mesh|points|hero)\.br|(tex\d|glow|cloth|snow|brick|slab|wool|hero|hero\.a|hero\.n)\.jpg|icons\.png)$/, sound: /^sfx/, music: /^m_/ };
/** 自测页只带自己用得着的，也不分包：dev/ui.ts 界面，dev/audio.ts 声音 */
if (entry === 'wx/dev/audio.ts') take(/^(sfx|m_)/); else if (devui) take(/^(ui_|icons|logo|kuaile|wenkai)/); else { take(/./); for (const [a, b] of [['mesh.json', 'mesh.br'], ['points.json', 'points.br'], ['hero.json', 'hero.br']]) files.set(b, br(split(a))); }
const inPack = (n) => (devui ? undefined : Object.keys(PACKS).find((k) => PACKS[k].test(n))), packs = {}; for (const n of files.keys()) { const k = inPack(n); if (k) (packs[k] ??= []).push(n); }

/** 开局量图片上传用的小图：上半半透明的红，下半半透明的绿（wx/dom/canvas.ts 的 probe） */
const probe = () => { const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; }, chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; }, ih = Buffer.from([0, 0, 0, 16, 0, 0, 0, 16, 8, 6, 0, 0, 0]), px = Buffer.concat(Array.from({ length: 16 }, (_, y) => Buffer.from([0, ...Array.from({ length: 16 }, () => (y < 8 ? [255, 0, 0, 128] : [0, 255, 0, 128])).flat()]))); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]); }; files.set('probe.png', probe());

/* 界面自测平时用网页原样的界面，好跟真网页逐个比；--wxui 换成小游戏那一版 */
const swap = { ...(devui && !process.argv.includes('--wxui') ? {} : { 'src/ui/index.ts': 'wx/ui/index.ts', 'src/core/host.ts': 'wx/host.ts' }), 'src/core/turn.ts': 'wx/turn.ts', 'src/core/awake.ts': 'wx/awake.ts', 'src/render/assets.ts': 'wx/assets.ts', 'src/audio/index.ts': 'wx/audio/index.ts', 'src/audio/bank.ts': 'wx/audio/bank.ts', 'src/audio/nodes.ts': 'wx/audio/nodes.ts' }, rel = (p) => path.relative(ROOT, p).replaceAll('\\', '/');
const ENV = path.resolve('wx/env.ts'), FILES = path.resolve('wx/files.ts');
const inject = { window: [ENV, 'window'], self: [ENV, 'window'], globalThis: [ENV, 'window'], document: [ENV, 'document'], navigator: [ENV, 'navigator'], localStorage: [ENV, 'localStorage'], performance: [ENV, 'performance'], requestAnimationFrame: [ENV, 'raf'], cancelAnimationFrame: [ENV, 'caf'], addEventListener: [ENV, 'addEventListener'], removeEventListener: [ENV, 'removeEventListener'], ResizeObserver: [ENV, 'ResizeObserver'], FinalizationRegistry: [ENV, 'FinalizationRegistry'], WeakRef: [ENV, 'WeakRef'], innerWidth: [ENV, 'innerWidth'], innerHeight: [ENV, 'innerHeight'], devicePixelRatio: [ENV, 'devicePixelRatio'], createImageBitmap: [FILES, 'createImageBitmap'] };
/** 界面代码看见的“网页”从 wx/dom 来 */
const DOM = path.resolve('wx/dom/index.ts').replaceAll('\\', '/'), WEB = 'document window self getComputedStyle ResizeObserver FontFace Image Node Element HTMLElement HTMLButtonElement HTMLInputElement HTMLCanvasElement HTMLImageElement Event matchMedia'.split(' ');
if (devui) for (const k of ['location', 'URLSearchParams', 'fetch']) inject[k] = [path.resolve('wx/dev/shim.ts'), k];
for (const k of ['HTMLElement', 'HTMLButtonElement', 'HTMLInputElement', 'getComputedStyle']) inject[k] = [DOM, k];
const b = await rolldown({
  input: entry, platform: 'browser', transform: { target: 'es2018', define: { 'import.meta.env.DEV': 'false', WX_BUILD: '"@@BUILD@@"', WX_DEV: String(dev || process.argv.includes('--probe')), WX_PACKS: JSON.stringify(packs) }, inject }, treeshake: true, logLevel: 'warn',
  plugins: [css(), { name: 'wx-web', transform(code, id) { const r = rel(id); if (!/^(src\/ui|dev)\/.*\.ts$/.test(r)) return null; const use = WEB.filter((k) => new RegExp('\\b' + k + '\\b').test(code)); /* 真网页要先偷偷把每个画面画一遍，免得第一次打开时卡；这里用不着 */ if (r === 'src/ui/ui.ts') { const old = 'E.onArt.push(() => this.rehearse());'; if (!code.includes(old)) throw new Error('ui.ts 里的彩排那句改了样子'); code = code.replace(old, ''); } /* 物件小图标在分包里，晚一步到，载入页不等它 */ if (r === 'src/ui/env.ts' && !devui) { const old = "im('icons.webp').then((i) => put('icons', i))"; if (!code.includes(old)) throw new Error('env.ts 里载入图标的那句改了样子'); code = code.replace(old, 'void ' + old); } return use.length ? { code: `import { ${use.join(', ')} } from ${JSON.stringify(DOM)};` + code, map: null } : null; } }, { name: 'wx-swap', async resolveId(id, from) { if (!from || !id.startsWith('.') || !/^(src|dev)\//.test(rel(from))) return null; const r = await this.resolve(id, from, { skipSelf: true }), to = r && swap[rel(r.id)]; return to ? path.resolve(to) : null; } }],
});
const { output } = await b.generate({ format: 'cjs', minify: !dev, codeSplitting: false, exports: 'none' });
/** 包的编号：同样的代码打出来总是同一个号，黑匣子靠它认“还是不是那一包”（wx/box.ts） */ const build = crypto.createHash('sha1').update(output[0].code).digest('hex').slice(0, 7), code = output[0].code.replaceAll('@@BUILD@@', build);
const loose = free(parseAst(code)); if (loose.bad.length) console.log('！打包后还有没着落的全局名字：', loose.bad.join(' ')); console.log('只在 typeof 里问过的：', loose.asked.join(' '));

fs.mkdirSync(OUT, { recursive: true }); for (const n of fs.readdirSync(OUT)) if (n !== 'project.private.config.json') fs.rmSync(path.join(OUT, n), { recursive: true, force: true }); // 开发者工具自己记的设置留着
const size = {}; const put = (p, d) => { fs.mkdirSync(path.dirname(path.join(OUT, p)), { recursive: true }); fs.writeFileSync(path.join(OUT, p), d); const k = p.split('/')[0]; size[packs[k] ? k : '主包'] = (size[packs[k] ? k : '主包'] ?? 0) + Buffer.byteLength(d); };
put('baang.js', code); put('game.js', "GameGlobal.__raf = requestAnimationFrame; GameGlobal.__caf = cancelAnimationFrame;\nGameGlobal.__WR = typeof WeakRef === 'function' ? WeakRef : null; GameGlobal.__FR = typeof FinalizationRegistry === 'function' ? FinalizationRegistry : null;\nrequire('./baang.js');\n"); for (const [n, d] of files) put((inPack(n) ?? 'data') + '/' + n, d);
for (const k in packs) put(k + '/game.js', '// 这个分包只有素材\n');
const ios = process.argv.includes('--ios'), P = Object.keys(packs); put('game.json', JSON.stringify({ deviceOrientation: 'portrait', /* 电脑微信里给一扇横窗（736×414）。不开 resizable：它让窗口能拖大，可连平板也会跟着转，还多一套大屏的审核要求，要在真机上试过再说 */ desktopDeviceOrientation: 'landscape', showStatusBar: false, ...(P.length ? { subpackages: P.map((n) => ({ name: n, root: n + '/' })), parallelPreloadSubpackages: [{ name: 'stage' }] } : {}), ...(ios ? { iOSHighPerformance: true, 'iOSHighPerformance+': true } : {}) }, null, 2));
if (!devui) {
  const ID = 'wx/appid.txt', given = opt('appid', ''); if (given) { if (!/^wx[0-9a-f]{16}$/.test(given)) throw new Error('AppID 应该是 wx 开头加 16 位数字字母：' + given); fs.writeFileSync(ID, given + '\n'); } const id = fs.existsSync(ID) ? fs.readFileSync(ID, 'utf8').trim() : '';
  put('project.config.json', JSON.stringify({ description: '羊气冲天：2027 羊年贺岁小游戏', compileType: 'game', appid: id || 'touristappid', projectname: 'baang-2027', libVersion: 'latest', setting: { es6: false, postcss: false, minified: false, enhance: false, urlCheck: true, uploadWithSourceMap: false, ignoreUploadUnusedFiles: false }, packOptions: { ignore: [], include: [] }, condition: {} }, null, 2)); if (!id) console.log('还没填 AppID：node tools/build_wx.mjs --appid 你的AppID');
}
const sum = Object.values(size).reduce((x, y) => x + y, 0); console.log('编号', build, '脚本', mb(Buffer.byteLength(code)), Object.entries(size).map(([k, v]) => k + ' ' + mb(v)).join('，'), '合计', mb(sum)); if (!devui && (size['主包'] > 4 * 1048576 || sum > 30 * 1048576)) { console.error('超了：主包最多 4 MB，合计最多 30 MB'); process.exitCode = 1; }

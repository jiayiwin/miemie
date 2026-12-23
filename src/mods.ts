/** 各模块的装配点：界面、声音、烟花、主角 */
import type { App } from './app';
import { FINALE_CUES, FINALE_HITS, GameAudio } from './audio/index';
import type { AudioLike, BoomEvent, HeroLike, UIHooks, UILike, V3 } from './contracts';
import { clamp } from './core/math';
import { Fireworks } from './fx/fireworks';
import { SparkSheep } from './fx/sparksheep';
import { Hero } from './render/hero';
import { getFile } from './render/assets';
import { UI } from './ui/index';
/** 单文件离线版：把内嵌的文件变成 blob 地址 */
const urls = new Map<string, string>(), MIME: Record<string, string> = { webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', mp3: 'audio/mpeg' };
export const asset = (n: string) => { const f = window.__BAANG_FILES?.[n]; if (!f) return './data/' + n; let u = urls.get(n); if (!u) { const s = atob(f), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); urls.set(n, (u = URL.createObjectURL(new Blob([a], { type: MIME[n.split('.').pop()!] ?? 'application/octet-stream' })))); } return u; };
export const makeUI = (root: HTMLElement, hooks: UIHooks): UILike & { ready?: Promise<void> } => new UI(root, hooks, { base: './data/', asset });
export const makeAudio = (): AudioLike => new GameAudio({ fetchFile: (n) => getFile(n) });
export const makeHero = (): Promise<HeroLike> => Hero.load(getFile);
export async function makeFireworks(a: App, q: 0 | 1 | 2): Promise<{ ready: Promise<void> }> {
  const st = a.st, fw = new Fireworks({ pts: st.assets.pts, types: st.assets.pack.types.length, quality: q }), cam = st.rig.cam; const pan = (p: V3) => { const e = cam.matrixWorldInverse.elements, x = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], z = e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]; return clamp(x / (Math.abs(z) + 1e-3), -1, 1) * 0.8; }; const dist = (p: V3) => Math.hypot(p[0] - cam.position.x, p[1] - cam.position.y, p[2] - cam.position.z);
  fw.onBoom = (e: BoomEvent) => a.au.boom(e.kind, dist(e.pos), e.size, pan(e.pos)); fw.onRise = (e) => a.au.rise(dist(e.from), e.size, pan(e.from), e.rise);
  const sheep = new SparkSheep(q); fw.extra.push(sheep.light);
  void getFile('icons.webp').then((b) => createImageBitmap(b)).then((i) => fw.setIcons(i)).catch(() => undefined);
  // 烟花的着色器很大，放在后台编译，标题页不用等它
  const ready = st.precompile([fw.group, sheep.group]).then(() => { st.fw = fw; a.show.fw = fw; st.extras.push(sheep.group); a.sheep = sheep as never; });
  a.fin.setCues({ silence: FINALE_CUES.silence, boom: FINALE_CUES.burst, breath: FINALE_CUES.breath, climax: FINALE_CUES.climax, last: FINALE_CUES.last, end: FINALE_CUES.end }, FINALE_HITS); return { ready };
}

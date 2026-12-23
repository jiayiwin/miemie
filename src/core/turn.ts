/** 横屏。手机真横过来了，版式自己会换（ui/env.ts 的 short 档）；要是方向锁着、或者外面的 App 只肯竖着，
 *  就在页面里把整个画面转 90 度，手机逆时针横过来拿正好是正的。
 *
 *  转过以后，屏幕坐标和画面坐标就不是一回事了：凡是拿手指、鼠标的位置算东西的，都从这里换算，别直接用 clientX、innerWidth。
 *  index.html 的首屏脚本照着 KEY 和 tall() 抄了一份，好让标志一开始就在对的位置；改了这里要跟着改 */
const KEY = 'baang.wide', root = document.documentElement, stage = document.getElementById('stage') ?? document.body;
type Lock = { lock?: (o: string) => Promise<void>; unlock?: () => void };

/** 玩家要横着玩 */ let want = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
/** 正在打字，画面先竖回来 */ let writing = false; let timer = 0;
/** 浏览器真替我们锁成了横的 */ let locked = false; /** 正在进全屏、锁方向，结果出来之前画面先不动 */ let busy = false; /** 正在锁方向，或者刚退出全屏，屏幕还没转完：在这之前别判断手机是横是竖 */ let calm = 0; /** 上回画面转动是什么时候 */ let last = -1e3;
const subs: (() => void)[] = [];
/** 窗口明显是竖的。近似方的面板转了也没好处 */ const tall = () => innerHeight > innerWidth * 1.15;
/** 手机自己躺下了（开着自动旋转） */ const lying = () => { const t = screen.orientation?.type; return t ? t.startsWith('landscape') : Math.abs((window as { orientation?: number }).orientation ?? 0) === 90; };
const choose = (on: boolean) => { want = on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 存不了，这一回有效就行 */ } };

export const turn = { /** 画面正转着 */ on: root.classList.contains('turn') };
/** 转过来、转回去，或者窗口尺寸变了 */ export const onTurn = (f: () => void) => { subs.push(f); };

function apply() {
  if (busy) return;
  // 手机自己会转：以后就跟着它走，不然它竖回来了，画面还横着
  if (want && !locked && !writing && performance.now() > calm && innerWidth > innerHeight * 1.15 && lying()) choose(false);
  const on = want && !writing && tall(); stage.style.width = on ? innerHeight + 'px' : ''; stage.style.height = on ? innerWidth + 'px' : '';
  if (on !== turn.on) { turn.on = on; last = performance.now(); root.classList.toggle('turn', on); stage.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); }
  for (const f of subs) f();
}
addEventListener('resize', apply); document.addEventListener('fullscreenchange', () => { /* 划一下返回、切到别的 App 再回来，全屏和锁都没了：手里还横拿着，换成自己转 */ if (locked && !document.fullscreenElement) { locked = false; calm = performance.now() + 1200; setTimeout(apply, 1300); } apply(); });
apply();

/** 手指是什么时候按的。画面忙的时候消息会晚到，不能拿处理它的时刻当数 */
const when = (e: Event) => Math.min(performance.now(), e.timeStamp || Infinity);
/** 画面正在转，或者刚转过：手指底下已经换了东西，这半秒里的点按不算，不然连点“竖屏”会点进工坊 */
const moving = (t = performance.now()) => busy || t - last < 450;
for (const k of ['touchstart', 'pointerdown', 'mousedown', 'click']) addEventListener(k, (e) => { if (!moving(when(e))) return; e.stopImmediatePropagation(); if (e.cancelable && k !== 'pointerdown') e.preventDefault(); }, { capture: true, passive: false });

/** 限时等：有的内置浏览器既不答应也不拒绝 */
const soon = <T>(p: Promise<T>, ms = 700) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('等太久')), ms))]);

/** 安卓的浏览器能进全屏再锁方向；微信和各种内嵌浏览器说能，实际常常黑屏或者没反应，不试 */ const REAL = /Android/i.test(navigator.userAgent) && !/MicroMessenger|QQ\/|; ?wv\)/i.test(navigator.userAgent);
/** 玩家按了“横屏”或“竖屏”。要在点按里当场调用，全屏只认这一下。
 *  能进全屏再锁成横的，最干净；锁不了（iPhone、套在别的页面里、App 里）就自己转 */
export async function wide(on: boolean): Promise<void> {
  if (moving()) return; last = performance.now(); choose(on); const o = screen.orientation as unknown as Lock | undefined;
  if (on && tall() && REAL && document.fullscreenEnabled && o?.lock) {
    // 锁成的消息可能来得很晚，晚到也要认。转得慢的手机，窗口会先横过来：那是我们叫它转的，不是玩家自己转的
    busy = true; try { await soon(root.requestFullscreen({ navigationUI: 'hide' })); calm = performance.now() + 4000; await soon(o.lock('landscape').then(() => { locked = true; calm = 0; apply(); }, (e) => { calm = 0; throw e; })); for (let i = 0; i < 12 && tall(); i++) await new Promise((f) => setTimeout(f, 50)); } catch { /* 那就自己转 */ } busy = false;
  } else if (!on) {
    if (locked) { locked = false; try { o?.unlock?.(); } catch { /* 本来就没锁 */ } }
    if (document.fullscreenElement) await soon(document.exitFullscreen()).catch(() => undefined);
  }
  apply();
}
/** 按钮上该写什么：wide = 可以横过来；tall = 现在是我们弄横的，可以竖回去；空 = 用不着这颗按钮。
 *  打字时画面先竖着，就写“横屏”：套在别的页面里时，键盘收没收我们不知道，点它就能横回去 */
export const offer = (touch: boolean): 'wide' | 'tall' | '' => (turn.on || locked ? 'tall' : touch && tall() ? 'wide' : '');

/** 屏幕上的一点落在画面的哪儿（CSS 像素，画面左上角是 0,0） */
export function spot(x: number, y: number): [number, number] { const r = stage.getBoundingClientRect(); return turn.on ? [y - r.top, r.right - x] : [x - r.left, y - r.top]; }
/** 画面有多宽、多高 */
export const size = (): [number, number] => (turn.on ? [innerHeight, innerWidth] : [innerWidth, innerHeight]);
/** 屏幕上的一点，换成画面里 0~1 的位置 */
export function part(x: number, y: number): [number, number] { const [a, b] = spot(x, y), [w, h] = size(); return [a / w, b / h]; }
/** 手指在屏幕上挪了这么多，在画面里是往哪边挪 */
export const shift = (dx: number, dy: number): [number, number] => (turn.on ? [dy, -dx] : [dx, dy]);
/** 一点在某个部件上，横着走了几分之几 */
export function along(e: Element, x: number, y: number): number { const r = e.getBoundingClientRect(); return turn.on ? (y - r.top) / (r.height || 1) : (x - r.left) / (r.width || 1); }
/** 量出来的框，在画面里看着有多宽 */
export const widthOf = (r: DOMRect) => (turn.on ? r.height : r.width);

/** 软键盘跟着手机走，总是竖着出来：打字的时候画面先竖回来，写完再横过去。
 *  转回去晚一点，不然写完直接去点按钮，按钮会从手指底下跑掉 */
function write(on: boolean) { clearTimeout(timer); if (on) { writing = true; apply(); } else timer = window.setTimeout(() => { writing = false; scrollTo(0, 0); /* 键盘收了，有的浏览器不把页面放回原位 */ apply(); }, 340); }
/** 接一个输入框（box 是外面那块能点的布条）。画面转着的时候先竖好再聚焦，浏览器才知道该把哪儿让给键盘 */
export function writable(box: HTMLElement, inp: HTMLInputElement) {
  let x = 0, y = 0; box.addEventListener('touchstart', (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', (e) => { const t = e.changedTouches[0]; if (!turn.on || !e.cancelable || Math.hypot(t.clientX - x, t.clientY - y) > 12) return; e.preventDefault(); write(true); inp.focus(); }, { passive: false });
  // 安卓用返回手势收键盘，光标还留在框里：看可见高度弹回来没有，弹回来就当写完了。切到别的 App 也算写完
  const v = window.visualViewport, mine = () => document.activeElement === inp; let low = 0, w = 0; inp.addEventListener('focus', () => { low = v?.height ?? 0; w = v?.width ?? 0; write(true); }); inp.addEventListener('blur', () => write(false));
  v?.addEventListener('resize', () => { if (!mine()) return; if (Math.abs(v.width - w) > 2) { /* 手机转了，重新量 */ w = v.width; low = v.height; } low = Math.min(low, v.height); if (v.height > low + 120) inp.blur(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mine()) inp.blur(); });
}

/** 正在处理的这个 click 是连点的第二下 */ export let twice = false;
/** 手指怎么划都是在玩，不能带着整页滑、回弹、放大。这事全交给样式：html、body 写了 touch-action: none，能滑的列表自己放开一个方向。
 *  别在这儿拦 touchmove 和 gesturechange，原因见 ui/touch.ts。这里只补样式管不到的几样 */
export function guard() {
  // 习惯连点两下的人：头一下已经关了面板、换了画面，第二下还落在老地方，底下却换成了别的按钮。这一下不算。
  // 按下时查一遍，抬起时再查一遍：老按钮淡出要一会儿，常常是手指还没抬它就没了
  const there = (x: number, y: number) => { const e = document.elementFromPoint(x, y); return e?.closest('label') ?? e?.closest('button') ?? e; }; type Tap = { at: number; x: number; y: number; e: Element | null };
  let prev: Tap | null = null, base: Tap | null = null; const gone = () => !!base && there(base.x, base.y) !== base.e; let echo = false;
  addEventListener('pointerdown', (e) => { base = prev && when(e) - prev.at < 500 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36 ? prev : null; echo = gone(); if (echo) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  addEventListener('pointerup', (e) => { if (!echo) prev = { at: when(e), x: e.clientX, y: e.clientY, e: there(e.clientX, e.clientY) }; }, { capture: true, passive: true });
  addEventListener('click', (e) => { twice = !!e.detail && !!base; /* detail 是 0 的是键盘和代码按的 */ if (!twice || !(echo || gone())) return; e.stopImmediatePropagation(); e.preventDefault(); }, true);
  // 从手机左右两边划进画面，苹果浏览器会当成“返回上一页”
  document.getElementById('gl')?.addEventListener('touchstart', (e) => { if (e.cancelable && [...e.changedTouches].some(({ clientX: x }) => Math.min(x, innerWidth - x) < 26)) e.preventDefault(); }, { passive: false });
  // 屏幕上同时有两根手指，浏览器就不发 click 了，哪根先落都一样：替按在按钮上的那根补一下。自己接手指的按钮（暂停）已经拦过默认动作，不会按两回
  const on = new Map<number, { b: HTMLButtonElement; x: number; y: number; two: boolean }>();
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) on.clear(); for (const t of e.changedTouches) { const b = t.target instanceof Element && t.target.closest('button'); if (b) on.set(t.identifier, { b, x: t.clientX, y: t.clientY, two: false }); } if (e.touches.length > 1) for (const p of on.values()) p.two = true;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) { const p = on.get(t.identifier); on.delete(t.identifier); if (!p?.two || !e.cancelable || e.defaultPrevented || p.b.disabled || Math.hypot(t.clientX - p.x, t.clientY - p.y) > 12) continue; e.preventDefault(); p.b.click(); return; }
  }, { passive: false });
}

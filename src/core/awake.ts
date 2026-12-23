/** 放烟花那一分半钟没人碰屏幕，手机会自己变暗、锁屏：玩着、看着的时候请它亮着。
 *  浏览器没这功能，或者外面套着的页面不许，就算了 */
let want = false, lamp: WakeLockSentinel | null = null, asking = false;
async function sync() {
  if (asking || !navigator.wakeLock) return;
  if (want && !lamp && !document.hidden) {
    asking = true; try { const l = (lamp = await navigator.wakeLock.request('screen')); l.addEventListener('release', () => { if (lamp === l) lamp = null; }); } catch { /* 不给就算了 */ } asking = false; if (!want) void sync();
  } else if (!want && lamp) { const l = lamp; lamp = null; await l.release().catch(() => undefined); }
}
export function awake(on: boolean) { if (on !== want) { want = on; void sync(); } }
// 切出去的时候系统会把它收走，回来要重新要一次
document.addEventListener('visibilitychange', () => void sync());

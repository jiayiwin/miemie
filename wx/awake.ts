/** src/core/awake.ts 的小游戏版：玩着、看着的时候别让屏幕自己熄掉。切出去再回来，微信会把这个设置清掉，要重新说一次 */
let want = false; const say = () => { try { wx.setKeepScreenOn({ keepScreenOn: want }); } catch { /* 说不上就算了 */ } };
export function awake(on: boolean) { if (on !== want) { want = on; say(); } }
wx.onShow(() => { if (want) say(); });

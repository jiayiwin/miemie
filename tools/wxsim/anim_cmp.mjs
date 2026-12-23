/** 动画引擎（wx/dom/anim.ts）跟 Chrome 对拍：同一段动画，在同样的时刻比位置和透明度。
 *  先跑 node tools/build_wx.mjs --entry wx/dev/ui.ts --out build/wx/ui --dev */
import fs from 'node:fs';
import { open } from './run.mjs';
const T = setTimeout(() => { console.log('超时'); process.exit(2); }, 55000), g = await open({ root: 'build/wx/ui', size: '390x844', dpr: 1, q: 'bg=0&notch=0&chin=0&still=0' }); await g.p.waitForFunction('window.__sim?.G.w?.READY', null, { timeout: 40000 });
const css = fs.readFileSync('src/ui/ui.css', 'utf8'), kfs = [...css.matchAll(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\}/g)].map((m) => m[0]).join('\n');
const B = 'position:absolute;left:100px;top:80px;width:120px;height:60px', SP = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.16,.9,.3,1)', IN = 'cubic-bezier(.6,0,.9,.4)';
const cases = [
  ['弹出', B, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 320, easing: SP }, null],
  ['冲过头再回来', B + ';transform:translate(-50%,0)', [{ transform: 'translateY(40px) rotate(8deg)' }, { transform: 'none' }], { duration: 400, easing: SP }, null],
  ['四段带位置', B, [{ transform: 'translate(10px,20px) scale(.3) rotate(15deg)', opacity: 0 }, { transform: 'translate(13px,-6px) scale(1.2) rotate(7deg)', opacity: 1, offset: 0.2 }, { transform: 'translate(15px,-20px) scale(1) rotate(4deg)', opacity: 1, offset: 0.7 }, { transform: 'translate(18px,-52px) scale(.9)', opacity: 0 }], { duration: 900, easing: 'ease-out', delay: 100, fill: 'both' }, null],
  ['写法对不上', B, [{ transform: 'translateX(-60px) rotate(-6deg)' }, { transform: 'scale(1.4) translateX(20px)' }], { duration: 500, easing: OUT }, null],
  ['只写结尾', B + ';opacity:.4;transform:rotate(10deg)', [{ opacity: 1, transform: 'rotate(-20deg) scale(.5)' }], { duration: 300, easing: IN, fill: 'forwards' }, null],
  ['三段没写位置', B, [{ transform: 'none' }, { transform: 'translateY(-17px) rotate(-10deg)' }, { transform: 'none' }], { duration: 300, easing: 'ease-in-out' }, null],
  ['百分比', B, [{ transform: 'translateY(120%)' }, { transform: 'translateY(0)' }], { duration: 300, easing: SP, fill: 'backwards', delay: 80 }, null],
  ...['yy-spin 4.5s linear infinite', 'yy-shake .5s linear infinite', 'yy-ok 1s ease-in-out infinite', 'yy-fl .13s steps(2) infinite alternate', 'yy-bob .8s ease-in-out infinite', 'yy-vig .72s ease-in-out infinite alternate', 'yy-sway 6.5s ease-in-out infinite', 'yy-ask .4s ease', 'yy-cd .5s ease-in-out infinite alternate', 'yy-hop .42s ease-in-out infinite alternate'].map((a) => [a, B + ';transform-origin:50% 100%;animation:' + a, null, null, null]),
  ['过渡：旋转带回弹', B + ';transform:rotate(30deg);transition:transform .3s cubic-bezier(.3,1.8,.5,1)', null, null, B + ';transform:rotate(80deg);transition:transform .3s cubic-bezier(.3,1.8,.5,1)'],
  ['过渡：三样一起', B + ';scale:1;rotate:0deg;translate:0 0;transition:scale .15s,rotate .15s,translate .15s', null, null, B + ';scale:.94;rotate:-3deg;translate:0 4px;transition:scale .15s,rotate .15s,translate .15s'],
  ['过渡：淡入', B + ';opacity:0;transition:opacity .22s', null, null, B + ';opacity:1;transition:opacity .22s'],
  ['过渡：从没有到有', B + ';transition:scale .18s cubic-bezier(.3,1.7,.5,1),rotate .18s', null, null, B + ';scale:1.1;rotate:2deg;transition:scale .18s cubic-bezier(.3,1.7,.5,1),rotate .18s'],
];
const real = `(css,kf,o,to,times,kfs)=>{const d=window.document;if(!d.getElementById('kf')){const s=d.createElement('style');s.id='kf';s.textContent=kfs;d.head.append(s)}const e=d.createElement('div');e.style.cssText=css;d.body.append(e);e.getBoundingClientRect();let l;if(kf)l=[e.animate(kf,o)];else if(to!==null){e.style.cssText=to;e.getBoundingClientRect();l=e.getAnimations()}else l=e.getAnimations();for(const a of l)a.pause();const r=times.map(t=>{for(const a of l)a.currentTime=t;const b=e.getBoundingClientRect();return[b.left,b.top,b.width,b.height,+getComputedStyle(e).opacity*100]});e.remove();return r}`;
let bad = 0, n = 0; const times = [0, 7, 33, 60, 90, 121, 150, 199, 240, 299, 333, 420, 505, 640, 777, 905, 1234];
for (const [name, a, kf, o, to] of cases) { const A = await g.p.evaluate(`(${real})(${[a, kf, o, to, times, kfs].map((x) => JSON.stringify(x)).join(',')})`), C = await g.p.evaluate(`__sim.G.pose(${[a, kf, o, to, times].map((x) => JSON.stringify(x)).join(',')})`); let w = 0, at = -1; A.forEach((r, i) => r.forEach((v, j) => { n++; const d = Math.abs(v - C[i][j]); if (d > w) { w = d; at = i; } })); const ok = w < 0.35; if (!ok) bad++; console.log(ok ? '对' : '不对', name.padEnd(24), '最大差', w.toFixed(3), ok ? '' : `在 ${times[at]} 毫秒\n   Chrome ${A[at].map((v) => v.toFixed(2)).join(' ')}\n   这里   ${C[at].map((v) => v.toFixed(2)).join(' ')}`); }
console.log(bad ? `${bad} 段对不上` : `${cases.length} 段动画、${n} 个数全对上`); if (g.errs.length) console.log(g.errs.slice(0, 5).join('\n')); clearTimeout(T); await g.done(); process.exit(bad ? 1 : 0);

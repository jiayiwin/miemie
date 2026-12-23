/** 小图示自测：真 SVG 和 wx/dom/svg.ts 各画一遍，逐像素比。node tools/wxsim/svg_check.mjs → logs/wx/svg_check.png */
import fs from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
const b = await build({ stdin: { contents: "import * as I from './src/ui/icons.ts'; import { parseSvg, drawSvg } from './wx/dom/svg.ts'; globalThis.X = { I, parseSvg, drawSvg };", resolveDir: process.cwd(), sourcefile: 'x.ts' }, bundle: true, format: 'iife', write: false });
const br = await chromium.launch({ channel: 'chrome', headless: true }), page = await br.newPage(); await page.goto('data:text/html,<p>'); await page.addScriptTag({ content: b.outputFiles[0].text });
const { rows, png } = await page.evaluate(async () => {
  const { I, parseSvg, drawSvg } = globalThis.X, all = { ...I.SHELL_SVG, turn: I.TURN_SVG, plane: I.PLANE_SVG, button: I.BUTTON_SVG, pause: I.PAUSE_SVG, close: I.CLOSE_SVG, lock: I.LOCK_SVG }, rows = [], S = 192, names = Object.keys(all), sheet = document.createElement('canvas'); sheet.width = names.length * S; sheet.height = S * 2; const sc = sheet.getContext('2d'); sc.fillStyle = '#223'; sc.fillRect(0, 0, 1e4, 1e4);
  for (const [i, n] of names.entries()) {
    const cv = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, a = cv(), z = cv(), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(all[n].replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" `)); await im.decode(); a.getContext('2d').drawImage(im, 0, 0); drawSvg(z.getContext('2d'), parseSvg(all[n]), S, S); sc.drawImage(a, i * S, 0); sc.drawImage(z, i * S, S);
    const x = a.getContext('2d').getImageData(0, 0, S, S).data, y = z.getContext('2d').getImageData(0, 0, S, S).data; let sum = 0, bad = 0, ink = 0; for (let k = 0; k < x.length; k += 4) { let m = 0; for (let j = 0; j < 4; j++) { const d = Math.abs(x[k + j] - y[k + j]); sum += d; m = Math.max(m, d); } if (m > 48) bad++; if (x[k + 3] > 8) ink++; } rows.push([n, sum / x.length, (bad / S / S) * 100, (ink / S / S) * 100]);
  } return { rows, png: sheet.toDataURL().split(',')[1] };
}); await br.close(); fs.mkdirSync('logs/wx', { recursive: true }); fs.writeFileSync('logs/wx/svg_check.png', Buffer.from(png, 'base64'));
let fail = 0; for (const [n, d, bad, ink] of rows) { const ok = ink > 3 && d <= 2.5 && bad <= 1.5; if (!ok) fail++; console.log(`${ok ? '  ' : '✗ '}${n.padEnd(10)} 平均差 ${d.toFixed(3)}  差得多的 ${bad.toFixed(2)}%  真图有墨 ${ink.toFixed(1)}%`); } console.log(fail ? `${fail} 个没过` : '全过'); process.exit(fail ? 1 : 0);

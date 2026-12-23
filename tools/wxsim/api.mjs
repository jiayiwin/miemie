/** 从官方接口定义里抽出 wx 有哪些接口、各要多高的基础库，给模拟环境核对用。
 *  node tools/wxsim/api.mjs   → tools/wxsim/api.json */
import fs from 'node:fs';
const t = fs.readFileSync('node_modules/minigame-api-typings/types/wx/lib.wx.api.d.ts', 'utf8');
/** 一个接口声明里的成员：名字 → 需要的基础库（没写就是空） */
function members(name) {
  const m = new RegExp(`\\n    interface ${name}(?:<[^>]*>)?(?: extends [\\w, <>]+)? \\{`).exec(t); if (!m) return null; let i = m.index + m[0].length, d = 1, j = i, c = 0;
  // 注释里也有花括号，跳过注释再配对
  while (d > 0) { if (t.startsWith('/*', j)) { j = t.indexOf('*/', j) + 2; continue; } if (t.startsWith('//', j)) { j = t.indexOf('\n', j); continue; } const ch = t[j]; if (ch === '{') d++; else if (ch === '}') d--; j++; if (++c > 4e6) throw new Error('没配上'); }
  const body = t.slice(i, j - 1), out = {}; let doc = '', k = 0, depth = 0;
  while (k < body.length) {
    if (body.startsWith('/*', k)) { const e = body.indexOf('*/', k) + 2; if (depth === 0) doc = body.slice(k, e); k = e; continue; }
    const ch = body[k]; if ('({['.includes(ch)) { depth++; k++; continue; } if (')}]'.includes(ch)) { depth--; k++; continue; }
    if (depth === 0) { const w = /^([A-Za-z_]\w*)(\?)?\s*(<|\(|:)/.exec(body.slice(k, k + 80)), prev = body.slice(Math.max(0, k - 1), k); if (w && /[\s;]/.test(prev || '\n') && /\n\s*(readonly )?$/.test(body.slice(Math.max(0, k - 24), k))) { const v = /需要基础库： `([\d.]+)`/.exec(doc); out[w[1]] ??= v ? v[1] : ''; doc = ''; k += w[1].length; while (k < body.length && body[k] !== '\n' && !'({['.includes(body[k])) k++; continue; } }
    k++;
  }
  return out;
}
const wx = members('Wx'), pick = ['Canvas', 'Image', 'WebAudioContext', 'FileSystemManager', 'InnerAudioContext', 'LoadSubpackageTask', 'Performance', 'UpdateManager', 'Worker', 'AudioBuffer', 'BufferSourceNode', 'AudioParam'];
const r = { version: JSON.parse(fs.readFileSync('node_modules/minigame-api-typings/package.json', 'utf8')).version, wx, on: Object.fromEntries(pick.map((n) => [n, members(n)])) };
fs.writeFileSync('tools/wxsim/api.json', JSON.stringify(r, null, 0) + '\n'); console.log('wx 接口', Object.keys(wx).length, '个'); for (const n of pick) console.log(n, r.on[n] ? Object.keys(r.on[n]).join(' ') : '没有这个定义');

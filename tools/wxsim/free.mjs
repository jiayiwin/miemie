/** 找出一段脚本里没有声明过的名字。打包以后查一遍：剩下的必须是 ES 内建，或者小游戏确实给的那几个 */
const OK = new Set('Object Array Number parseFloat parseInt Infinity NaN undefined Boolean String Symbol Date Promise RegExp Error EvalError RangeError ReferenceError SyntaxError TypeError URIError JSON Math ArrayBuffer Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array Float32Array Float64Array Uint8ClampedArray DataView Map Set WeakMap WeakSet Proxy Reflect decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape isFinite isNaN console arguments wx GameGlobal require module exports setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame'.split(' '));
export function free(ast) {
  const bad = new Set(), asked = new Set(), scopes = [];
  const pat = (n, f) => { if (!n) return; if (n.type === 'Identifier') f(n.name); else if (n.type === 'ObjectPattern') for (const p of n.properties) pat(p.type === 'RestElement' ? p.argument : p.value, f); else if (n.type === 'ArrayPattern') for (const e of n.elements) pat(e, f); else if (n.type === 'AssignmentPattern') pat(n.left, f); else if (n.type === 'RestElement') pat(n.argument, f); };
  const kids = (n) => { const o = []; for (const k in n) { if (k === 'type' || k === 'start' || k === 'end' || k === 'range' || k === 'loc') continue; const v = n[k]; if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') o.push([k, x]); } else if (v && typeof v.type === 'string') o.push([k, v]); } return o; };
  const isF = (n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
  /** var 和函数声明提到函数顶上 */
  const hoist = (n, s) => { for (const [, c] of kids(n)) { if (c.type === 'VariableDeclaration' && c.kind === 'var') for (const d of c.declarations) pat(d.id, (x) => s.add(x)); if (c.type === 'FunctionDeclaration' && c.id) s.add(c.id.name); if (!isF(c)) hoist(c, s); } };
  const block = (l, s) => { for (const c of l) { if (c.type === 'VariableDeclaration' && c.kind !== 'var') for (const d of c.declarations) pat(d.id, (x) => s.add(x)); if ((c.type === 'ClassDeclaration' || c.type === 'FunctionDeclaration') && c.id) s.add(c.id.name); } };
  const has = (x) => scopes.some((s) => s.has(x)), hit = (x, q) => { if (!OK.has(x) && !has(x)) (q ? asked : bad).add(x); };
  const walk = (n, key, parent) => {
    switch (n.type) {
      case 'Identifier': hit(n.name); return;
      case 'UnaryExpression': if (n.operator === 'typeof' && n.argument.type === 'Identifier') { hit(n.argument.name, true); return; } break;
      case 'MemberExpression': walk(n.object); if (n.computed) walk(n.property); return;
      case 'Property': if (n.computed) walk(n.key); walk(n.value); return;
      case 'MethodDefinition': case 'PropertyDefinition': case 'AccessorProperty': if (n.computed) walk(n.key); if (n.value) walk(n.value); return;
      case 'LabeledStatement': walk(n.body); return; case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': return;
    }
    if (isF(n)) { const s = new Set(n.type === 'ArrowFunctionExpression' ? [] : ['arguments']); if (n.type === 'FunctionExpression' && n.id) s.add(n.id.name); for (const p of n.params) pat(p.type === 'TSParameterProperty' ? p.parameter : p, (x) => s.add(x)); hoist(n.body, s); if (n.body.type === 'BlockStatement') block(n.body.body, s); scopes.push(s); for (const p of n.params) walk(p); if (n.body.type === 'BlockStatement') for (const c of n.body.body) walk(c); else walk(n.body); scopes.pop(); return; }
    if (n.type === 'ClassExpression' && n.id) { scopes.push(new Set([n.id.name])); for (const [k, c] of kids(n)) if (k !== 'id') walk(c); scopes.pop(); return; }
    if (n.type === 'CatchClause') { const s = new Set(); pat(n.param, (x) => s.add(x)); scopes.push(s); walk(n.body); scopes.pop(); return; }
    if (n.type === 'BlockStatement' || n.type === 'StaticBlock') { const s = new Set(); block(n.body, s); scopes.push(s); for (const c of n.body) walk(c); scopes.pop(); return; }
    if (n.type === 'SwitchStatement') { walk(n.discriminant); const s = new Set(); for (const c of n.cases) block(c.consequent, s); scopes.push(s); for (const c of n.cases) walk(c); scopes.pop(); return; }
    if (n.type === 'ForStatement' || n.type === 'ForInStatement' || n.type === 'ForOfStatement') { const s = new Set(); block([n.init, n.left].filter(Boolean), s); scopes.push(s); for (const [, c] of kids(n)) walk(c); scopes.pop(); return; }
    void key; void parent; for (const [k, c] of kids(n)) walk(c, k, n);
  };
  const top = new Set(); hoist(ast, top); block(ast.body, top); scopes.push(top); for (const c of ast.body) walk(c); return { bad: [...bad].sort(), asked: [...asked].sort() };
}

// tiny-spreadsheet: make.fun's formula subset with its coercions, errors and cycles (SPEC.md in the kit).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input', O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const E = c => ({ e: c }), X = v => v !== null && typeof v === 'object' && 'e' in v, G = v => v !== null && typeof v === 'object' && 'g' in v;
const V = E('#VALUE!'), NA = E('#N/A'), NM = E('#NUM!'), RF = E('#REF!'), DV = E('#DIV/0!'), CI = E('#CIRC!'), NE = E('#NAME?');
const fin = v => (Number.isFinite(v) ? v : NM), NR = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?%?$/, fl = Math.floor;
const N = v => X(v) ? v : G(v) ? V : v === null ? 0 : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : NR.test(v.trim()) ? parseFloat(v) : V;
const T = v => X(v) ? v : G(v) ? V : v === null ? '' : typeof v === 'string' ? v : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(Number(v.toPrecision(15)));
const B = v => X(v) ? v : G(v) ? V : v === null ? false : typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : v.toLowerCase() === 'true' ? true : v.toLowerCase() === 'false' ? false : V;
const C = (a, b) => {
  if (a === null || b === null) {
    if (a === b) return 0;
    const z = typeof (a === null ? b : a), w = z === 'number' ? 0 : z === 'string' ? '' : false;
    if (a === null) a = w; else b = w;
  }
  const p = typeof a === 'number' ? 0 : typeof a === 'string' ? 1 : 2, q = typeof b === 'number' ? 0 : typeof b === 'string' ? 1 : 2;
  if (p !== q) return p < q ? -1 : 1;
  if (p === 1) { a = a.toLowerCase(); b = b.toLowerCase(); }
  return a < b ? -1 : a > b ? 1 : 0;
};
const K = (v, l, t) => {
  let f = -1;
  for (let k = 0; k < l.length; k++) {
    const x = l[k];
    if (x === null || X(x) || G(x) || typeof x !== typeof v) continue;
    const c = C(x, v);
    if (t === 0) { if (c === 0) return k; }
    else if (t > 0 ? c > 0 : c < 0) break;
    else f = k;
  }
  return f;
};
const D = (y, m, d) => { y -= m <= 2 ? 1 : 0; const e = fl(y / 400), o = y - e * 400; return e * 146097 + o * 365 + fl(o / 4) - fl(o / 100) + fl((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1 - 719468; };
const EP = D(1899, 12, 30);
const TOK = /\s*(?:(\d+(?:\.\d+)?)|("(?:[^"]|"")*")|(\$?[A-Z]\$?\d+(?::\$?[A-Z]\$?\d+)?)(?![\w.(])|([A-Za-z_][\w.]*)|(<>|<=|>=|[-+*/^&=<>%(),]))/y;
const at = s => [s.charCodeAt(0) - 64, +s.slice(1)];
let COL = null;
function parse(src) {
  const ts = [];
  let m, i = 0;
  TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length && (m = TOK.exec(src))) ts.push(m);
  const op = v => ts[i]?.[5] === v;
  const bin = (next, ops) => () => { let a = next(); while (ts[i] && ops.includes(ts[i][5])) a = ['b', ts[i++][5], a, next()]; return a; };
  const prim = () => {
    const t = ts[i++];
    if (t[1]) return ['l', +t[1]];
    if (t[2]) return ['l', t[2].slice(1, -1).replaceAll('""', '"')];
    if (t[3]) {
      const [p, q = p] = t[3].replaceAll('$', '').split(':').map(at);
      const g = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
      if (COL) for (let r = g[1]; r <= g[3]; r++) for (let c = g[0]; c <= g[2]; c++) COL.add(r * 32 + c);
      return ['g', g, p === q];
    }
    if (t[4]) {
      const w = t[4].toUpperCase(), args = [];
      if (!op('(')) return w === 'TRUE' ? ['l', true] : w === 'FALSE' ? ['l', false] : ['w'];
      for (i++; !op(')'); op(',') && i++) args.push(cmp());
      i++;
      return ['f', w, args];
    }
    const e = cmp();
    i++;
    return e;
  };
  const un = () => {
    let a = op('-') || op('+') ? ['n', ts[i++][5], un()] : prim();
    while (op('%')) { i++; a = ['p', a]; }
    return a;
  };
  const cmp = bin(bin(bin(bin(bin(un, ['^']), ['*', '/']), ['+', '-']), ['&']), ['=', '<>', '<', '>', '<=', '>=']);
  return cmp();
}
const fmt = v => X(v) ? v.e : G(v) ? '#VALUE!' : v === null ? '0' : typeof v === 'string' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v);
function W(text) {
  const cells = new Map(), order = [], circ = new Set();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const t = line.indexOf('\t'), ref = line.slice(0, t), s = line.slice(t + 1), [c, r] = at(ref), x = {};
    if (s[0] === '=') { COL = new Set(); x.ast = parse(s.slice(1)); x.refs = COL; COL = null; order.push(ref); }
    else x.v = s[0] === "'" ? s.slice(1) : s === 'TRUE' ? true : s === 'FALSE' ? false : /^-?\d+(\.\d+)?$/.test(s) ? +s : s;
    cells.set(r * 32 + c, x);
  }
  for (const [k, x] of cells) {
    if (!x.ast) continue;
    const seen = new Set(), stack = [...x.refs].filter(j => cells.get(j)?.ast);
    while (stack.length) {
      const j = stack.pop();
      if (j === k) { circ.add(k); break; }
      if (!seen.has(j)) { seen.add(j); for (const q of cells.get(j).refs) if (cells.get(q)?.ast) stack.push(q); }
    }
  }
  const get = (c, r) => {
    const x = cells.get(r * 32 + c);
    if (!x) return null;
    if ('v' in x) return x.v;
    return (x.v = circ.has(r * 32 + c) ? CI : ev(x.ast));
  };
  const rect = n => (n[0] === 'g' ? n[1] : null);
  const all = g => { const out = []; for (let r = g[1]; r <= g[3]; r++) for (let c = g[0]; c <= g[2]; c++) out.push(get(c, r)); return out; };
  const TI = n => { const v = ev(n); if (X(v)) return v; const x = N(v); return X(x) ? x : Math.trunc(x); };
  const scan = (a, f) => {
    for (const n of a) {
      if (rect(n)) { for (const v of all(n[1])) { const r = f(v, 1); if (X(r)) return r; } }
      else { const r = f(ev(n), 0); if (X(r)) return r; }
    }
  };
  const agg = (a, kind) => {
    if (!a.length) return V;
    const nums = [];
    const r = scan(a, (v, isR) => {
      if (X(v)) return v;
      if (isR) { if (typeof v === 'number') nums.push(v); }
      else { const x = N(v); if (X(x)) return x; nums.push(x); }
    });
    if (X(r)) return r;
    if (kind === 1 && !nums.length) return DV;
    if (kind > 1) { if (!nums.length) return 0; let b = nums[0]; for (const x of nums) b = kind === 2 ? Math.min(b, x) : Math.max(b, x); return b; }
    let s = 0;
    for (const x of nums) s += x;
    return kind === 1 ? fin(s / nums.length) : fin(s);
  };
  const countF = a => {
    if (!a.length) return V;
    let n = 0;
    scan(a, (v, isR) => { if (isR ? typeof v === 'number' : !X(v) && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && !X(N(v))))) n++; });
    return n;
  };
  const concatF = a => {
    if (!a.length) return V;
    let s = '';
    const r = scan(a, v => { const t = T(v); if (X(t)) return t; s += t; });
    return X(r) ? r : s;
  };
  const side = (a, left) => {
    if (a.length < 1 || a.length > 2) return V;
    const v = ev(a[0]);
    if (X(v)) return v;
    const t = T(v);
    if (X(t)) return t;
    let n = 1;
    if (a.length === 2) { const k = TI(a[1]); if (X(k)) return k; n = k; }
    if (n < 0) return V;
    return left ? t.slice(0, n) : n ? t.slice(-n) : '';
  };
  const part = (a, k) => {
    if (a.length !== 1) return V;
    const v = ev(a[0]);
    if (X(v)) return v;
    const n = N(v);
    if (X(n)) return n;
    const s = fl(n);
    if (s < 61 || s > 2958465) return NM;
    const d = new Date((s - 25569) * 864e5);
    return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()][k];
  };
  const lk = a => { const v = ev(a[0]); return X(v) ? v : G(v) ? V : v === null ? NA : rect(a[1]) ? v : V; };
  const F = {
    SUM: a => agg(a, 0), AVERAGE: a => agg(a, 1), MIN: a => agg(a, 2), MAX: a => agg(a, 3), COUNT: countF, CONCAT: concatF,
    IF: a => {
      if (a.length < 2 || a.length > 3) return V;
      const c = ev(a[0]);
      if (X(c)) return c;
      const b = B(c);
      return X(b) ? b : b ? ev(a[1]) : a.length === 3 ? ev(a[2]) : false;
    },
    VLOOKUP: a => {
      if (a.length < 3 || a.length > 4) return V;
      const v = lk(a);
      if (X(v)) return v;
      const col = TI(a[2]);
      if (X(col)) return col;
      let ap = true;
      if (a.length === 4) { const b = B(ev(a[3])); if (X(b)) return b; ap = b; }
      const [c1, r1, c2, r2] = a[1][1];
      if (col < 1) return V;
      if (col > c2 - c1 + 1) return RF;
      const l = [];
      for (let r = r1; r <= r2; r++) l.push(get(c1, r));
      const k = K(v, l, ap ? 1 : 0);
      return k < 0 ? NA : get(c1 + col - 1, r1 + k);
    },
    INDEX: a => {
      if (a.length < 2 || a.length > 3) return V;
      const g = rect(a[0]);
      if (!g) return V;
      const x = TI(a[1]);
      if (X(x)) return x;
      let row, col;
      if (a.length === 3) { const y = TI(a[2]); if (X(y)) return y; row = x; col = y; }
      else if (g[1] === g[3] && g[2] > g[0]) { row = 1; col = x; }
      else { row = x; col = 1; }
      if (row < 1 || col < 1) return V;
      if (row > g[3] - g[1] + 1 || col > g[2] - g[0] + 1) return RF;
      return get(g[0] + col - 1, g[1] + row - 1);
    },
    MATCH: a => {
      if (a.length < 2 || a.length > 3) return V;
      const v = lk(a);
      if (X(v)) return v;
      let t = 1;
      if (a.length === 3) { const q = TI(a[2]); if (X(q)) return q; t = Math.sign(q); }
      const g = a[1][1];
      if (g[3] > g[1] && g[2] > g[0]) return NA;
      const k = K(v, all(g), t);
      return k < 0 ? NA : k + 1;
    },
    LEFT: a => side(a, 1), RIGHT: a => side(a, 0),
    LEN: a => { if (a.length !== 1) return V; const v = ev(a[0]); if (X(v)) return v; const t = T(v); return X(t) ? t : t.length; },
    DATE: a => {
      if (a.length !== 3) return V;
      const ys = [];
      for (const n of a) { const k = TI(n); if (X(k)) return k; ys.push(k); }
      if (ys[0] < 1900 || ys[0] > 9999) return NM;
      const t = ys[0] * 12 + ys[1] - 1, yy = fl(t / 12), s = D(yy, t - yy * 12 + 1, 1) + ys[2] - 1 - EP;
      return s < 61 || s > 2958465 ? NM : s;
    },
    YEAR: a => part(a, 0), MONTH: a => part(a, 1), DAY: a => part(a, 2),
  };
  const BO = {
    '&': (a, b) => T(a) + T(b),
    '=': (a, b) => C(a, b) === 0, '<>': (a, b) => C(a, b) !== 0, '<': (a, b) => C(a, b) < 0, '>': (a, b) => C(a, b) > 0, '<=': (a, b) => C(a, b) <= 0, '>=': (a, b) => C(a, b) >= 0,
    '+': (a, b) => fin(a + b), '-': (a, b) => fin(a - b), '*': (a, b) => fin(a * b),
    '/': (a, b) => (b === 0 ? DV : fin(a / b)),
    '^': (a, b) => (a === 0 && b === 0 ? NM : a === 0 && b < 0 ? DV : fin(Math.pow(a, b))),
  };
  function ev(n) {
    const k = n[0];
    if (k === 'l') return n[1];
    if (k === 'w') return NE;
    if (k === 'g') return n[2] ? get(n[1][0], n[1][1]) : { g: n[1] };
    if (k === 'f') return F[n[1]] ? F[n[1]](n[2]) : NE;
    if (k === 'n' || k === 'p') {
      const v = ev(n[k === 'n' ? 2 : 1]);
      if (X(v)) return v;
      if (k === 'n' && n[1] === '+') return v;
      const x = N(v);
      return X(x) ? x : k === 'n' ? -x : x / 100;
    }
    const a = ev(n[2]);
    if (X(a)) return a;
    if (G(a)) return V;
    const b = ev(n[3]);
    if (X(b)) return b;
    if (G(b)) return V;
    const o = n[1];
    if (!'+-*/^'.includes(o)) return BO[o](a, b);
    const x = N(a);
    if (X(x)) return x;
    const y = N(b);
    if (X(y)) return y;
    return BO[o](x, y);
  }
  return order.map(ref => `${ref}\t${fmt(get(at(ref)[0], at(ref)[1]))}\n`).join('');
}
for (const id of readdirSync(I).sort()) { mkdirSync(O + '/' + id, { recursive: true }); writeFileSync(O + '/' + id + '/values.txt', W(readFileSync(I + '/' + id + '/workbook.txt', 'utf8'))); }

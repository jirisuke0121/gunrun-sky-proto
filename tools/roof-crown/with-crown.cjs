// 今ある検査を、案を置いた町でそのまま回す：CROWN=<案> CROWN_PORT=9743 node -r ./tools/roof-crown/with-crown.cjs bench/<名前>-browser.cjs
// 開くページの URL に &crown=<案> を足し、http.server のポートを自分の番号へ替える（ほかの作業の検査とぶつけない）。検査の中身は変えない。
const cp = require('child_process'), base = +process.env.CROWN_PORT || 9743, id = process.env.CROWN || '', ports = new Map(), spawn = cp.spawn;
const map = p => { if (!ports.has(+p)) ports.set(+p, base + ports.size); return ports.get(+p); };
const url = u => typeof u !== 'string' ? u : u.replace(/(127\.0\.0\.1|localhost):(\d+)/, (_, h, p) => h + ':' + (ports.has(+p) ? ports.get(+p) : p));
cp.spawn = (c, a, o) => { const i = Array.isArray(a) ? a.indexOf('http.server') : -1; if (i >= 0) { a = a.slice(); const k = a.findIndex((v, j) => j > i && /^\d+$/.test(v)); a[k] = String(map(a[k])); } return spawn(c, a, o); };
const get = globalThis.fetch; globalThis.fetch = (u, o) => get(url(u), o);
const pw = require('playwright'), type = Object.getPrototypeOf(pw.chromium), launch = type.launch; let done = false;
type.launch = async function (...a) { const b = await launch.apply(this, a); if (!done) { done = true; const c = await b.newContext(), p = await c.newPage(), proto = Object.getPrototypeOf(p), go = proto.goto;
  proto.goto = function (u, o) { let v = url(u); if (id && /(index\.html|\/)(\?|#|$)/.test(v)) v = v.includes('?') ? v.replace('?', `?crown=${id}&`) : v.replace(/(#|$)/, `?crown=${id}$1`); return go.call(this, v, o); }; await c.close(); } return b; };

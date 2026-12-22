// 比較ページ（1 枚の HTML、画像は webp で埋め込み）を作る。
//   FRAMES=shots.cjs の出力フォルダ（<案>.json も同じ所） AUDIT=audit.cjs の出力フォルダ（audit_<案>.json） [MS=ms.json] node tools/town-worlds/page.cjs docs/town-worlds-2026-12-23.html
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..', '..'), F = process.env.FRAMES, A = process.env.AUDIT, out = path.resolve(process.argv[2]);
const last = f => JSON.parse(fs.readFileSync(f, 'utf8').trim().split('\n').pop());
const IDS = ['now', 'sea', 'ruins', 'neon'], NAME = { now: '今', sea: '白い港町', ruins: '密林の遺跡', neon: 'ネオンの空中都市' };
const VIEWS = [['roof', '中央屋上', '開始位置から北西を見る。いちばん長くいる場所。'], ['west', '西の屋根の道', '屋根から屋根へ跳ぶ道。屋根と壁の境目を見る。'], ['mid', '東の渡り板', '細い板と鉄棒。足を踏み外しやすい場所。'], ['south', '南のバルコニー', '階段・手すり・踊り場が重なる場所。'], ['wide', '全景', '町の外から。世界観の違いがいちばん出る。']];
const webp = (id, t, v) => { const o = path.join(F, `${id}_${t}_${v}.webp`); execFileSync('cwebp', ['-quiet', '-q', '74', '-resize', '1120', '0', path.join(F, `${id}_${t}_${v}.png`), '-o', o]); return 'data:image/webp;base64,' + fs.readFileSync(o).toString('base64'); };
const cost = Object.fromEntries(IDS.map(i => [i, last(path.join(F, i + '.json'))])), audit = Object.fromEntries(IDS.map(i => [i, last(path.join(A, `audit_${i}.json`))])), ms = process.env.MS && fs.existsSync(process.env.MS) ? JSON.parse(fs.readFileSync(process.env.MS, 'utf8')) : null;
const TN = { night: '夜', mid: '途中', dawn: '朝' }, keys = Object.keys(audit.now.views), med = v => [...v].sort((a, b) => a - b)[v.length >> 1], sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString('en-US');
// 容量：main との差（足したファイル＋直したファイル）
const files = execFileSync('git', ['diff', '--name-only', 'origin/main', '--', '*.js', 'index.html'], { cwd: root }).toString().trim().split('\n').filter(f => !f.includes('/')), gz = b => zlib.gzipSync(b, { level: 9 }).length;
let raw = 0, zip = 0; for (const f of files) { const n = fs.readFileSync(path.join(root, f)); let o = Buffer.alloc(0); try { o = execFileSync('git', ['show', 'origin/main:' + f], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 }); } catch {} raw += n.length - o.length; zip += gz(n) - (o.length ? gz(o) : 0); }
// 1 案だけ残したとき：town-worlds.js からほかの 2 案の部分を抜いて数える（遠景の関数・飾り・塗り・設定）
const src = fs.readFileSync(path.join(root, 'town-worlds.js'), 'utf8').split('\n'), part = {}; { let zone = '', cur = ''; src.forEach((l, i) => { const f = l.match(/^  function far(Sea|Ruins|Neon)\(/), z = l.match(/^  const (GLSL|DRESS|WORLDS) = \{/), k = l.match(/^    (sea|ruins|neon): /); if (f) { cur = f[1].toLowerCase(); zone = 'far'; } else if (z) { zone = z[1]; cur = ''; } else if (k && zone && zone !== 'far') cur = k[1]; else if (/^  \};/.test(l)) { zone = ''; cur = ''; } part[i] = cur; if (zone === 'far' && /^  \}$/.test(l)) { zone = ''; cur = ''; } }); }
const full = gz(Buffer.from(src.join('\n'))), only = id => zip - full + gz(Buffer.from(src.filter((_, i) => !part[i] || part[i] === id).join('\n'))), onlyRaw = id => raw - Buffer.byteLength(src.filter((_, i) => part[i] && part[i] !== id).join('\n'));
const kb = n => (n / 1024).toFixed(1) + ' KB';
const row = (h, cells, best) => `<tr><th scope="row">${h}</th>${cells.map((c, i) => `<td${best === i ? ' class="b"' : ''}>${c}</td>`).join('')}</tr>`, head = h => `<thead><tr><th scope="col">${h}</th>${IDS.map(i => `<th scope="col">${NAME[i]}</th>`).join('')}</tr></thead>`;
const tri = VIEWS.map(([v, n]) => row(n, IDS.map(i => { const c = cost[i].res['night_' + v], b = cost.now.res['night_' + v]; return `${c.tris.toLocaleString('en-US')}${i === 'now' ? '' : `<small>${sgn(+(100 * (c.tris / b.tris - 1)).toFixed(1))}%</small>`}`; }))).join('');
const calls = VIEWS.map(([v, n]) => row(n, IDS.map(i => { const c = cost[i].res['night_' + v].calls, b = cost.now.res['night_' + v].calls; return `${c}${i === 'now' ? '' : `<small>${sgn(c - b)}</small>`}`; }))).join('');
const msT = ms ? VIEWS.map(([v, n]) => row(n, IDS.map(i => { const c = ms.min[i][v], b = ms.min.now[v]; return `${c.toFixed(2)}${i === 'now' ? '' : `<small>${sgn(+(100 * (c / b - 1)).toFixed(0))}%</small>`}`; }))).join('') : '';
const readT = keys.map(k => { const [t, v] = k.split('_'); return row(`${TN[t]}・${VIEWS.find(x => x[0] === v)[1]}`, IDS.map(i => { const a = audit[i].views[k], n = audit.now.views[k], bad = i !== 'now' && (a.weak > n.weak + 2 || a.edge < n.edge - 1); return `<span${bad ? ' class="bad"' : ''}>${a.edge.toFixed(1)}<small>溶け ${a.weak.toFixed(0)}%</small></span>`; })); }).join('');
const sum = i => ({ edge: med(keys.map(k => audit[i].views[k].edge)), weak: med(keys.map(k => audit[i].views[k].weak)) }), SUM = Object.fromEntries(IDS.map(i => [i, sum(i)]));
const same = IDS.every(i => audit[i].same === audit.now.same), TEXT = JSON.parse(fs.readFileSync(path.join(__dirname, 'page-text.json'), 'utf8'));
const shots = VIEWS.map(([v, n, d]) => `<section class="view"><h3>${n}<span>${d}</span></h3><div class="four">${IDS.map(i => `<figure><button type="button" data-v="${v}" data-i="${i}" aria-label="${n}・${NAME[i]}を大きく見る">${['night', 'dawn'].map(t => `<img class="${t}" alt="${n}・${NAME[i]}・${TN[t]}" width="1120" height="560" src="${webp(i, t, v)}">`).join('')}</button><figcaption>${NAME[i]}</figcaption></figure>`).join('')}</div></section>`).join('');
fs.writeFileSync(out, `<!doctype html>
<html lang="ja" data-time="night"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>旧市街の景観 3案の比較</title>
<style>
:root{--bg:#f4f5f7;--fg:#1b1f27;--sub:#5b6472;--line:#d5d9e0;--card:#fff;--ac:#1f56b3;--bad:#b3382c;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--bg:#14161b;--fg:#e8eaef;--sub:#9aa3b2;--line:#2e333d;--card:#1b1e25;--ac:#8db4ff;--bad:#ff9a8c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.75 "Hiragino Sans","Noto Sans JP",system-ui,sans-serif}
main{max-width:1680px;margin:0 auto;padding:32px clamp(16px,3vw,48px) 80px}h1{font-size:clamp(24px,3vw,34px);line-height:1.35;margin:0 0 8px;text-wrap:balance}h2{font-size:22px;margin:56px 0 12px}h3{font-size:17px;margin:0 0 8px}h3 span{font-weight:400;font-size:14px;color:var(--sub);margin-left:12px}p,li{max-width:46em}.lead{color:var(--sub);margin:0 0 20px}
.bar{position:sticky;top:0;z-index:2;background:var(--bg);padding:10px 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:20px}.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.seg button{font:inherit;padding:8px 22px;min-height:44px;border:0;background:var(--card);color:var(--fg);cursor:pointer}.seg button[aria-pressed=true]{background:var(--ac);color:var(--bg)}.bar small{color:var(--sub)}
.view{margin:0 0 28px}.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}figure{margin:0}figure button{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in;border-radius:4px;overflow:hidden}img{display:block;width:100%;height:auto}figcaption{font-size:14px;padding-top:4px;color:var(--sub)}
html[data-time=night] img.dawn,html[data-time=dawn] img.night{display:none}:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
.worlds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}.worlds h3{margin-bottom:4px}.worlds p{margin:0 0 10px}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:640px;max-width:1080px;font-variant-numeric:tabular-nums}caption{text-align:left;color:var(--sub);font-size:14px;padding-bottom:6px}th,td{padding:8px 12px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}th[scope=row],thead th:first-child{text-align:left;font-weight:500}thead th{font-size:14px;color:var(--sub)}td small{color:var(--sub);margin-left:8px;font-size:13px}.bad,.bad small{color:var(--bad)}
details{margin:12px 0}summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--ac)}code{font-family:ui-monospace,Menlo,monospace;font-size:.92em;overflow-wrap:anywhere}
dialog{border:0;padding:0;background:#000;color:#fff;max-width:100vw;width:min(100vw,1600px)}dialog::backdrop{background:rgba(0,0,0,.85)}dialog img{display:block!important}.dl{display:flex;gap:8px;padding:10px;flex-wrap:wrap;align-items:center}.dl button{font:inherit;min-height:44px;padding:6px 16px;background:#222;color:#fff;border:1px solid #555;border-radius:6px;cursor:pointer}.dl button[aria-pressed=true]{background:#fff;color:#111}.dl span{margin-right:auto;padding-left:6px}
@media(max-width:900px){.four{grid-template-columns:repeat(2,minmax(0,1fr))}.worlds{grid-template-columns:1fr;gap:20px}h3 span{display:block;margin:0}}
</style></head><body><main>
<h1>旧市街の景観 3案の比較</h1><p class="lead">${TEXT.lead}</p>${TEXT.verdict.map(t => `<p>${t}</p>`).join('')}
<h2>同じ5視点で並べる</h2>
<div class="bar"><div class="seg" role="group" aria-label="時間帯"><button type="button" data-t="night" aria-pressed="true">夜（開始）</button><button type="button" data-t="dawn" aria-pressed="false">朝（終わりぎわ）</button></div><small>画像を押すと大きくなり、同じ画角のまま案を切り替えられます。</small></div>
${shots}
<h2>3案の中身</h2><div class="worlds">${['sea', 'ruins', 'neon'].map(i => `<div><h3>${NAME[i]}</h3>${TEXT.worlds[i].map(t => `<p>${t}</p>`).join('')}<p><code>?world=${i}</code></p></div>`).join('')}</div>
<h2>足場の見分けやすさ</h2><p>${TEXT.read}</p>
<div class="wrap"><table>${head('15場面の中央値')}<tbody>${row('縁の色の差（大きいほど見分けやすい）', IDS.map(i => SUM[i].edge.toFixed(1)))}${row('縁が溶けている割合（小さいほどよい）', IDS.map(i => SUM[i].weak.toFixed(1) + '%'))}</tbody></table></div>
<details><summary>15場面すべての数字</summary><div class="wrap"><table><caption>赤は、今より悪い場面（差が1以上小さい、または溶けが2ポイント以上多い）</caption>${head('場面')}<tbody>${readT}</tbody></table></div></details>
<h2>描画負荷</h2><p>${TEXT.cost}</p>
<div class="wrap"><table><caption>三角形の数（夜・スマホ画質）</caption>${head('視点')}<tbody>${tri}</tbody></table></div>
<div class="wrap" style="margin-top:20px"><table><caption>描画命令の回数（夜・スマホ画質）</caption>${head('視点')}<tbody>${calls}</tbody></table></div>
${ms ? `<div class="wrap" style="margin-top:20px"><table><caption>${ms.note}</caption>${head('視点')}<tbody>${msT}</tbody></table></div>` : ''}<p>${TEXT.ms}</p>
<h2>容量</h2><p>${TEXT.size}</p>
<div class="wrap"><table>${head('main との差')}<tbody>${row('この案だけ残したとき（圧縮後）', ['0', ...['sea', 'ruins', 'neon'].map(i => '+' + kb(only(i)))])}${row('この案だけ残したとき（圧縮前）', ['0', ...['sea', 'ruins', 'neon'].map(i => '+' + kb(onlyRaw(i)))])}${row('3案とも入れたまま（圧縮後）', ['0', ...Array(3).fill('+' + kb(zip))])}${row('画像・音・モデルのファイル', ['0', '0', '0', '0'])}</tbody></table></div>
<h2>確かめたこと、まだのこと</h2><ul>${TEXT.checks.map(t => `<li>${t}</li>`).join('')}</ul>
</main><dialog aria-label="拡大"><div class="dl"><span></span>${IDS.map(i => `<button type="button" data-w="${i}">${NAME[i]}</button>`).join('')}<button type="button" data-x>閉じる</button></div><img alt=""></dialog>
<script>
const R=document.documentElement,D=document.querySelector('dialog'),DI=D.querySelector('img'),IDS=${JSON.stringify(IDS)};let cur=null;
const time=t=>{R.dataset.time=t;document.querySelectorAll('[data-t]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t))};
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>time(b.dataset.t));
const show=(v,i)=>{cur=[v,i];const s=document.querySelector('[data-v='+v+'][data-i='+i+'] img.'+R.dataset.time);DI.src=s.src;DI.alt=s.alt;D.querySelector('span').textContent=s.alt;D.querySelectorAll('[data-w]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.w===i))};
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{show(b.dataset.v,b.dataset.i);D.showModal()});
D.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>show(cur[0],b.dataset.w));D.querySelector('[data-x]').onclick=()=>D.close();D.onclick=e=>{if(e.target===D)D.close()};
D.onkeydown=e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k)show(cur[0],IDS[(IDS.indexOf(cur[1])+k+4)%4])};
</script></body></html>`);
console.log(JSON.stringify({ same, SUM, zip, raw, only: ['sea', 'ruins', 'neon'].map(i => [i, only(i), onlyRaw(i)]), bytes: fs.statSync(out).size }));

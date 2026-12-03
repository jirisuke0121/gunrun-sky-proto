// 暁鐘の寺 v6（四天王寺式・屋根は三角の面）の設計書（HTML）を、実測の記録から組み立てる。node tools/temple/make-doc6.cjs
const fs = require('node:fs'), path = require('node:path');
const { MAP: M } = require(path.resolve(__dirname, '../../temple-world.js'));
const W = '/home/claude/work', F = W + '/final15', V = W + '/v5', V6 = W + '/v6', SITE = W + '/site6';
fs.mkdirSync(SITE + '/fig', { recursive: true }); fs.mkdirSync(SITE + '/shot', { recursive: true });
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const traces = J(W + '/temple-traces.json', {}), tr = traces.routes || traces;
const routes = Array.isArray(tr) ? tr : Object.values(tr);
const camp = { n: J(F + '/camp-normal.json', { rows: [] }), h: J(F + '/camp-hard.json', { rows: [] }), e: J(F + '/camp-easy.json', { rows: [] }) };
const arr = J(F + '/arrival-normal.json', { rows: [] }), chase = J(F + '/chase-normal.json', { rows: [] });
const links = J(F + '/links.json', null), gim = J(F + '/gimmicks.json', null);
const surv = x => !x.over || (x.t >= 119.9 && x.life > 0);
const tot = s => s.rows.reduce((a, r) => a + r.runs.length, 0), sv = s => s.rows.reduce((a, r) => a + r.runs.filter(surv).length, 0);
const row = (s, id) => s.rows.find(r => r.id === id);
const rng = a => a.length ? `${Math.min(...a).toFixed(1)}〜${Math.max(...a).toFixed(1)}` : '—';
const campCell = (s, id) => { const r = row(s, id); if (!r) return '—'; const k = r.runs.filter(surv).length; return rng(r.runs.map(x => x.t)) + ' 秒' + (k ? `（<b>${k}/${r.runs.length} 回は2分生存</b>）` : ''); };
const table = (head, rows, cls = '') => `<div class="tscroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
let figNo = 0;
const fig = (f, cap) => { fs.copyFileSync(`${V6}/out/${f}.svg`, `${SITE}/fig/${f}.svg`); const s = fs.readFileSync(`${V6}/out/${f}.svg`, 'utf8'), m = s.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  return `<figure class="fig"><div class="sheet zoomable" tabindex="0" role="button" aria-label="図を拡大・縮小"><img src="fig/${f}.svg" alt="${esc(cap)}" width="${Math.round(m[1])}" height="${Math.round(m[2])}" loading="lazy"></div><figcaption><span class="no">図 ${++figNo}</span>${cap}<span class="hint">タップで拡大</span></figcaption></figure>`; };
const shots = list => `<div class="shots">${list.map(([f, c, w = 1280, h = 720]) => `<figure><img src="shot/${f}.jpg" alt="${esc(c)}" loading="lazy" width="${w}" height="${h}"><figcaption>${c}</figcaption></figure>`).join('')}</div>`;
for (const f of fs.readdirSync(V + '/ref')) fs.copyFileSync(`${V}/ref/${f}`, `${SITE}/shot/${f}`);

const outerLen = M.solids.filter(s => s.tsuiji && s.tsuiji.startsWith('outer')).reduce((a, s) => a + Math.max(s.e1 - s.e0, s.n1 - s.n0), 0);
const innerLen = M.solids.filter(s => s.tsuiji && !s.tsuiji.startsWith('outer')).reduce((a, s) => a + Math.max(s.e1 - s.e0, s.n1 - s.n0), 0);
const okRoutes = routes.filter(r => r.seconds != null).length;
const jumpsOk = links ? links.jumps.reduce((a, j) => a + (j.tries || j.runs || []).filter(x => x.ok).length, 0) : null, jumpsAll = links ? links.jumps.reduce((a, j) => a + (j.tries || j.runs || []).length, 0) : null;
const STARTS = M.starts.map(s => ({ ...s, key: s.id === 'pagoda' ? 'pagoda1' : s.id }));
const sec = id => { const r = (traces.routes ? null : traces[id]) || routes.find(x => x.id === id); return r && r.seconds != null ? r.seconds : '—'; };

const style = fs.readFileSync(V + '/style.html', 'utf8');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>暁鐘の寺 マップ設計書</title>
${style}
</head><body><main>
<header class="title">
  <div><div class="en">Dawn Bell Temple — map design sheet v6</div><h1>暁鐘の寺</h1><p class="lead" style="margin-top:10px">空中回廊 追跡 の3つめのマップ。雲海の上の山寺。南の山門から北へ、中門・金堂・講堂が一直線に並び、回廊が金堂を囲む（四天王寺式）。回廊の東に五重塔、西に鐘楼と池。外周の築地塀の上を一周でき、塀と屋根を跳び移って2分逃げる。</p></div>
  <div class="block"><div><b>図面</b>マップ設計書</div><div><b>版</b>${M.version}</div><div><b>日付</b>2026-12-03</div><div><b>広さ</b>118 × 60 m</div><div><b>状態</b>白箱が実ゲームで動く</div><div><b>箱の数</b>${M.solids.length}</div></div>
</header>
<nav class="toc" aria-label="目次"><a href="#v6">v6 で変えた所</a><a href="#why">なぜ組み直したか</a><a href="#plan">配置</a><a href="#solid">立体と画面</a><a href="#route">走る道</a><a href="#from">絵から入れたもの</a><a href="#chase">追手</a><a href="#tried">試してやめた形</a><a href="#carry">v4 から</a><a href="#look">見た目</a><a href="#open">未決</a></nav>
<section class="kpis" aria-label="実測の要約">
  <div class="kpi"><div class="v">${Math.round(outerLen)}<small>m</small></div><div class="l">外周の築地塀（上を走れる。3.5 m）。ほかに区画をつなぐ塀 ${Math.round(innerLen)} m、回廊の屋根の輪 約 150 m</div></div>
  <div class="kpi"><div class="v">${okRoutes}/${routes.length}<small>本</small></div><div class="l">通しで走れた道（機械の入力で実ゲームを走らせた）${jumpsAll ? `。跳び移りは ${jumpsOk}/${jumpsAll} 回成功` : ''}</div></div>
  <div class="kpi"><div class="v">${sv(camp.n)}/${tot(camp.n)}<small>回</small></div><div class="l">止まって撃つだけで2分生き残れた回数（ノーマル・${camp.n.rows.length} か所）${camp.h.rows.length ? `。ハード ${sv(camp.h)}/${tot(camp.h)}` : ''}</div></div>
  <div class="kpi"><div class="v">${M.gables.length}<small>面</small></div><div class="l">切妻屋根（棟の上を走れる）。見える屋根は三角の面、当たりは段のまま。山門・中門・金堂・講堂・僧房5棟・経蔵・弁天堂。回廊の屋根は平ら</div></div>
</section>
<p>数字はすべて、この白箱を実ゲーム（物理・追跡AI・出現の決まりは今の公開版のまま）で動かして測ったもの。人の操作は機械の入力なので、手応えは未確認（<a href="#open">未決</a>）。v4 までの設計書の内容（屋根と塀の作り方、五重塔、撞木、池まわり）は、形を変えずに使っている部品についてはそのまま有効。</p>

<h2 id="v6"><span class="n">v6</span>屋根を三角に・境内鬼ごっこの資料から入れた物</h2>
<p class="lead">v5 は屋根まで四角い箱で描いていた。このゲームの当たり判定は<b>箱しか扱えない</b>（斜めの面を当たりにできない）。そこで、当たりは測り終えた段のまま残し、<b>見える屋根だけ三角の面</b>に差し替えた。走る・跳ぶの結果は変わらない。</p>
${shots([['shot-v5-overview', '東の上から全体。僧房・金堂・講堂の屋根が三角、五重塔に軒と屋根と相輪'], ['shot-v6-monks', '西僧房の3棟。棟の上を走り、谷 3.6 m を跳ぶ'], ['shot-v6-front', '南の正面の上から。軸に山門・中門・金堂・講堂'], ['shot-v6-east', '五重塔の軒。各層の縁の外へ 0.8 m 張り出して下がる']])}
<ul class="tight">
<li><b>三角になった屋根</b>：切妻 ${M.gables.length} 面（山門の楼・中門・金堂の上・講堂・僧房5棟・経蔵・弁天堂）。五重塔は各層に下がる軒、てっぺんに四角錐の屋根と金の相輪。鐘楼に四角錐の屋根。</li>
<li><b>まだ箱の所</b>：回廊の屋根（当たりも見た目も平ら。棟瓦の線だけ。三角の段にすると走行中に引っかかった）。金堂の下の屋根（平らな台に軒の張り出しだけ）。壁・塀・基壇は箱のまま。</li>
<li><b>本物の斜面にするには</b>：エンジンに斜めの当たりを足す改造が要る。やるかどうかは未決（<a href="#open">未決</a>）。</li>
</ul>
<h3>境内鬼ごっこの資料から入れた物（どれも実ゲームで測った）</h3>
${table(['入れた物', '役目', '実測'], [
  ['石段 5 本 → 石柱の跳び継ぎ（頭 1.2 m 角・1.5／2.6／3.7 m の3本組）。金堂の裏 ×2、北東の庭、中庭 → 東回廊、東僧房', '歩いて上がれる石段を減らす。追手の上り口は残す', `人：${sec('v6-pillar-kondo')} 秒・${sec('v6-pillar-emonk')} 秒で通る。止まって撃つ：金堂の上 ${campCell(camp.n, 'kondo-top')}、東回廊 ${campCell(camp.n, 'ring-e')}、東僧房 ${campCell(camp.n, 'emonk')}`],
  ['石幢（西の中庭。高さ 4.6 m・頭 1.2 m 角）。西の灯籠と入れ替え', '回廊 ↔ 金堂を、高さを落とさず 2.4 m ＋ 2.4 m で渡る片足ぶんの足場。東は灯籠のまま（低いが広い）', `行き ${sec('v5-kondo')} 秒（金堂の棟まで）、戻り ${sec('v6-sekido-back')} 秒。石幢の上で止まって撃つ：${campCell(camp.n, 'sekido')}`],
  ['東の塀の門を 3.0 → 3.9 m に（<b>試して 3.0 m に戻した</b>）', '際どい跳び。塀の上（幅 1.4 m）から助走して跳ぶ', '人：東へ・西へとも 3/3 成功。踏み切りが 0.8 m 早くても縁をつかんで上がれて、際どくならなかった。追手：跳べなくなり、門の東の塀で止まって撃つと 12 回中 1 回が2分生存（3.0 m では 0 回）。得が無いので戻した'],
  ['山門の楼を抜ける道（幅 1.6 m・頭上 2.2 m）', '外周の塀（南）から山門の屋根へ上がり、楼の中を東西にまっすぐ抜ける。楼を回り込む細い縁（0.8 m）を使わずに済む', `外周の塀 → 楼の中 → 石段 → 南東の庭：${sec('v6-gate-tunnel')} 秒。楼の中で止まって撃つ：${campCell(camp.n, 'gate-tunnel')}`],
  ['手水舎（南東の庭。3.0 m）', '庭の地面からよじ登れる台。東僧房の下屋・東の塀（3.5 m）へ跳ぶ。際どい跳びで落ちたときの戻り道', `庭 → 手水舎 → 下屋 → 東僧房（北）の棟：${sec('v6-chozuya')} 秒。手水舎の上で止まって撃つ：${campCell(camp.n, 'chozuya')}`],
], 'fit')}
<p class="note">入れなかった物：<b>御神木（フックで振る枝）</b>。フックは「置いてある」だけで、振って渡れるかを機械で測る手順がまだ無い。測れない物は足さなかった。<b>灯籠渡り</b>（庭を灯籠の頭で渡る列）：頭 1.2 m からは助走が取れず、1 本ごとの間を 1 m 前後に詰める必要があり、庭に 8 本並ぶ。東の塀と外周の塀で同じ区間を渡れるので足さなかった。</p>
<p class="note">測っていて分かったこと：同じ高さの跳びは、立って着地できるのが約 4.3 m。<b>縁をつかんでよじ登る形なら 6 m 届く</b>（西回廊 → 金堂の下の屋根を、石幢を踏まずに直に跳べた）。石幢は「速く・確実に渡る足場」で、踏まなくても渡れる。</p>

<h2 id="why"><span class="n">v5</span>なぜ配置から組み直したか</h2>
<p class="lead">v4 までは「お寺に見えない」。原因は配置だった。①山門から本堂への軸が、鼓楼と塀で見通せない。②東の3分の1が池と塀。③鳥居・拝殿・本殿など神社の言葉が混ざっていた。④外周がただの高い壁だった。ChatGPT に伽藍配置の案を描いてもらい、<b>四天王寺式</b>（山門 → 中門 → 金堂 → 講堂が一直線、回廊が囲む）を元に寸法へ直した。</p>
${shots([['ref5-plan', '元にした絵（ChatGPT）：四天王寺式の配置案。寸法は合っていない（並べ方の参考）', 1400, 716], ['ref5-concept', '絵：外周の築地塀を長く走る案', 1400, 788], ['ref5-levels', '絵：高さの段（山門 0 → 回廊 → 本堂 → 裏山の奥の院）', 1400, 717], ['ref5-horyuji', '絵：法隆寺式の案（まんなかの庭を広く開ける）', 1400, 788]])}

<h2 id="plan"><span class="n">1</span>配置</h2>
${fig('plan', '平面図（上が北）。軸は東経 36。数字は高さ m。青の破線は綱')}
<ul class="tight">
<li><b>軸（南 → 北）</b>：山門（楼 7.0・棟 8.2 m）→ 参道の灯籠 → 中門（棟 6.1）→ 金堂（基壇 1.2、下の屋根 4.6、上 6.2、棟 8.0）→ 北の灯籠 → 講堂（軒 6.2・棟 7.7）。</li>
<li><b>回廊</b>：金堂を囲む 40 × 34 m の輪。屋根 4.6 m（当たりは平ら。見た目は切妻にする）。切り欠き4つ（底 3.4 m）を跳ぶ。くぐる門は中門を入れて7つ。</li>
<li><b>五重塔</b>（回廊の東）：形は v4 のまま。外を回る階段で 4.6／7.6／10.6／13.6 m。東僧房の棟から登廊で三層へ。</li>
<li><b>鐘楼・雲の池・弁天堂</b>（回廊の西）：形は v4 のまま。池の塀、池の渡廊、池の梁、撞木。</li>
<li><b>西僧房</b>（北西）：南北に長い棟が3本。谷 3.6 m を跳び移る。<b>東僧房</b>（東の端）：長い棟が2本、あいだに下屋。</li>
<li><b>経蔵</b>（西の庭）。<b>裏山と奥の院</b>（北東の角）：石垣 2.3 m の3段と百段。奥の院 9.2 m。</li>
<li><b>外周の築地塀</b>：高さ 3.5 m・笠の幅 2 m。一周 約 ${Math.round(outerLen)} m。その外は当たりだけの崖（見た目は木立と雲海）。</li>
<li><b>v6 で足した物</b>：中庭の石幢（西）、金堂の裏・北東の庭・東回廊・東僧房の石柱、山門の楼を抜ける道、南東の庭の手水舎。</li>
</ul>

<h2 id="solid"><span class="n">2</span>立体と画面</h2>
${fig('iso-s', '南の正面の上から。山門・中門・金堂・講堂が奥へ一直線に並ぶ')}
${fig('iso-se', '南東の上から。手前が東僧房、右奥が裏山と奥の院')}
${fs.existsSync(SITE + '/shot/shot-v5-axis.jpg') ? shots([['shot-v5-axis', '山門の上から北。中門・金堂・講堂が軸に並ぶ'], ['shot-v5-overview', '南東の上から全体'], ['shot-v5-gate', '山門の楼の棟から。参道の灯籠 → 中門へ跳ぶ'], ['shot-v5-ring', '西回廊の屋根から金堂。中庭の石幢を踏んで金堂の下の屋根へ'], ['shot-v5-outer', '外周の築地塀の南西の角から。塀の上が道'], ['shot-v5-kondo-top', '金堂の上から東。回廊の向こうに五重塔'], ['shot-v5-wmonk', '西僧房（二）の棟から。谷を跳んで（三）、その先に西回廊'], ['shot-v5-pond', '池の北の塀から。池の渡廊が弁天堂へ続く'], ['shot-v5-pagoda-top', '五重塔の四層から西。回廊と金堂'], ['shot-v5-hill', '奥の院から南西。裏山の段と五重塔']]) : ''}

<h2 id="route"><span class="n">3</span>走る道</h2>
<p class="lead">輪が二重にある。<b>外周の築地塀の輪</b>（3.5 m）と<b>回廊の屋根の輪</b>（4.6 m）。この2つを、区画をつなぐ塀・灯籠・渡廊・建物の屋根が結ぶ。</p>
${fig('routes', '動線図。赤茶＝外周の塀、紺＝回廊の屋根、橙＝つなぐ塀と灯籠と渡廊、緑＝建物の棟、青の破線＝綱')}
${table(['道', '実測'], routes.map(r => [r.name, r.seconds != null ? r.seconds + ' 秒' : '<b>通らない</b>']), 'fit')}
${links ? `<p>跳び移り ${links.jumps.length} 種を、横の位置と踏み切りを変えて ${jumpsAll} 回試し、${jumpsOk} 回成功。よじ登り ${links.climbs.length} 種、階段 ${links.stairs.length} 本、綱 ${links.zips.length} 本${links.zips.every(z => z.ok) ? '（すべて着地）' : `（着地 ${links.zips.filter(z => z.ok).length} 本）`}。</p>` : ''}
${gim ? `<p>撞木：着地 ${gim.bars.filter(b => b.name === '撞木' && b.ok).length}/${gim.bars.filter(b => b.name === '撞木').length}。火薬樽：${gim.barrels.filter(b => b.ok).length}/${gim.barrels.length}。</p>` : ''}

<h2 id="from"><span class="n">4</span>絵から入れたもの</h2>
<ul class="tight">
<li><b>四天王寺式の絵</b>：軸と、金堂を囲む回廊。塔と鐘楼を回廊の左右に置く。僧房を東西の端に長い棟で並べる。</li>
<li><b>コンセプトの絵</b>：外周の築地塀を走る長い道。山門を開始位置の近くに置く。池に橋（池の渡廊）。</li>
<li><b>高さの段の絵</b>：金堂を石の基壇の上に。裏山を角にまとめ、百段で奥の院へ。五重塔 → 奥の院の綱。</li>
<li><b>法隆寺式の絵</b>：庭を開ける。山門の前、中庭、東の前庭、北東の庭は地面のまま残した。</li>
<li><b>絵と変えた所</b>：塔を東、鐘楼と池を西に置いた（絵の左右逆）。測り終えていた五重塔と池まわりの形を、そのまま使うため。講堂の横の経蔵は西の庭へ。絵の建物の数は 118 × 60 m に入らないので、僧房は5棟。</li>
</ul>

<h2 id="chase"><span class="n">5</span>追手</h2>
<h3>開始位置（最初の追手が 4.5〜12 秒で来る場所だけ）</h3>
${table(['開始位置', '最初の追手（ノーマル）', '止まって撃つだけで終了するまで'], STARTS.map(s => { const a = row(arr, s.key); return [s.name + (s.default ? '（既定）' : ''), a ? rng(a.times.filter(x => x != null)) + ' 秒' : '—', campCell(camp.n, s.key)]; }), 'fit')}
<h3>止まって撃つだけで2分生き残れないか（ノーマル）</h3>
<p>${camp.n.rows.length} か所 × 種 ${camp.n.seeds ? String(camp.n.seeds).split(',').length : '—'} 個＝${tot(camp.n)} 回のうち、2分生き残れたのは <b>${sv(camp.n)} 回</b>${sv(camp.n) ? '（' + camp.n.rows.filter(r => r.runs.some(surv)).map(r => `${r.name} ${r.runs.filter(surv).length}/${r.runs.length}`).join('、') + '）' : ''}。${camp.h.rows.length ? `ハード ${sv(camp.h)}/${tot(camp.h)}、` : ''}${camp.e.rows.length ? `イージー ${sv(camp.e)}/${tot(camp.e)}${sv(camp.e) ? '（' + camp.e.rows.filter(r => r.runs.some(surv)).map(r => `${r.name} ${r.runs.filter(surv).length}/${r.runs.length}`).join('、') + '）' : ''}。` : ''}</p>
${table(['場所', '追手1体が届くまで（6方向）', '終了するまで'], camp.n.rows.map(r => { const c = row(chase, r.id), hs = c ? Object.values(c.from).map(v => v.hit) : []; return [r.name, hs.length ? (hs.some(h => h == null) ? `<b>届かない方向 ${hs.filter(h => h == null).length}</b>・` : '') + rng(hs.filter(h => h != null)) + ' 秒' : '—', campCell(camp.n, r.id)]; }), 'fit')}

<p class="note">${camp.n.rows.length} か所すべてを v6 の形で測り直した（ノーマルは種 12 個、ハード・イージーは種 3 個）。ハード・イージーと、東の塀まわり4か所を除くノーマルは、東の塀の門が 3.9 m の時に測った値（門はそのあと 3.0 m に戻した。東の塀・門の東の塀・手水舎・東僧房の下屋のノーマルは戻してから測り直した）。</p>

<h2 id="tried"><span class="n">6</span>試してやめた形・直した形（実測）</h2>
${table(['形', '起きたこと', '直し方'], [
  ['軒廊（金堂 → 講堂を結ぶ柱の上の屋根、幅 2.4 m）', '止まって撃つだけで2分生存 3/6。追手が1体ずつしか来ない', '外して、中庭の北の灯籠（3.6 m）に替えた。北回廊の屋根を講堂の前に通した'],
  ['金堂の上の屋根 8.0 m ＋ 脇の階段2本', '上の屋根 1/6、棟 4/6 が2分生存', '上の屋根を 6.2 m に下げ（下の屋根から 1.6 m）、金堂の裏に石段を4本（庭 → 下の屋根 ×2、下 → 上 ×2）。よじ登りだけだとまだ 1/6・3/6 が生存した'],
  ['経蔵の庇を柱で浮かせる', '経蔵で 6/6 が2分生存（追手が上がれない島）', '庇を地面から立つ下屋（3.5 m）にし、南にも下屋'],
  ['西僧房（三）に下屋なし', '追手が1体も届かない。6/6 が2分生存', '池の北の塀につながる下屋を付けた'],
  ['東回廊の屋根（切り欠きだけ）', '2/6 が2分生存', '中庭から東回廊へ上がる石段を1本'],
  ['回廊の屋根を低い切妻（+0.4 m）にする', '角で屋根どうしがつながる所で、棟の線から 0.9 m 外れて走ると妻の段に引っかかって止まった（跳び移りの検査で 6 か所）', '回廊の屋根は当たりを平らにした。切妻は見た目だけで付ける'],
  ['講堂（軒 6.2 m）へはよじ登り 1.6 m だけ', '講堂の東の台で 6/12 が2分生存', '講堂の両脇に石段（北回廊の屋根 → 軒）、北東の庭 → 北回廊の屋根に石段'],
  ['回廊の北東の切り欠き（角を曲がってすぐ）', '助走 1.6 m で跳ぶ形になり、一周の通し走行が落ちた', '切り欠きをやめて屋根をつないだ（切り欠きは4つ）'],
  ['中門の屋根の端まで切妻', '切り欠きを跳んで来ると妻の段に当たって切り欠きへ落ちた', '東西の端 1 m を平らな帯に'],
  ['石段 9 本（v5）', '歩いて上がれる所が増え、上手さの差が出にくい（境内鬼ごっこの資料の指摘）', '5 本を石柱の跳び継ぎ（3本組）に替えた。替えた場所で2分生存は増えなかった。残る石段は、金堂の下 → 上 ×2、講堂の脇 ×2、山門の東、金堂の正面、百段'],
  ['手水舎を柱の上に浮いた屋根（3.0 m）で作る', '庭から跳んでも屋根の下をくぐるだけで、縁をつかめなかった', '中まで詰まった箱にした（見た目は絵の工程で柱と水盤に）'],
  ['五重塔に登廊なし', '三層で 2/6 が2分生存', '東僧房の棟 → 三層の登廊（v2 で測った形を東から）。さらに東の路地 → 東僧房の軒の石段。<b>四層はまだ 2/12 が2分生存</b>'],
])}

<h2 id="carry"><span class="n">7</span>v4 から持ってきた物・やめた物</h2>
<ul class="tight">
<li><b>そのまま</b>：切妻屋根と築地塀の作り方、五重塔（外を回る階段）、鐘楼・撞木・受け石、雲の池・弁天堂・池の塀・池の渡廊・池の梁、回廊の切り欠きの寸法、灯籠の高さ、測った跳びの距離。</li>
<li><b>やめた</b>：鳥居の連続スイング（神社の物）、鼓楼（軸をふさぐ）、拝殿・石の間・本殿（金堂と講堂に）、僧坊町（西僧房・東僧房に）、東の3分の1を占めた裏山（北東の角に）、塔の院の塀、庫裏の庭、沢の岩、壁走り3か所、苔の斜面、角の櫓。</li>
<li><b>あとで戻せる物</b>：壁走り（外の崖の面を使う）、大太鼓、幟の綱、火薬樽の追加。配置が決まってから入れる。</li>
</ul>

<h2 id="look"><span class="n">8</span>見た目の方針（絵の工程へ）</h2>
<ul class="tight">
<li>雲海の上の山寺。夜明け。外の崖は当たりだけで、見た目は木立と霧と山並み。</li>
<li>瓦＝青みのある濃い灰、塀と壁＝土色に瓦の笠、柱・欄干＝朱、基壇・石垣＝灰の石積み。窓と灯籠に橙の灯り。</li>
<li>屋根：三角の面と五重塔の軒までは白箱に入れた（v6）。反り・瓦の筋・鬼瓦・垂木、回廊と金堂の下の屋根の傾きは、絵の工程で付ける（足場は今の段のまま）。山門は扉と仁王、鐘楼に鐘。</li>
<li>つかめる物（撞木）は黄黒の縞、綱の始点に滑車つきの柱。紅葉と松は足場にならない庭に。</li>
</ul>

<h2 id="open"><span class="n">9</span>未決・未確認</h2>
<ul class="tight">
${(() => { const r = row(camp.n, 'pagoda4'), k = r ? r.runs.filter(surv).length : 0; return k ? `<li><b>五重塔の四層は、止まって撃つと ${r.runs.length} 回中 ${k} 回、2分生き残れる。</b>v4 では 0 回だった。塔が回廊の外（東）に出て、追手の来る道が遠くなった。直っていない。</li>` : `<li>五重塔の四層：v5 では 12 回中 2 回、2分生き残れた。v6 の測り直しでは ${r ? r.runs.length : '—'} 回中 0 回（形は変えていない。石柱に替えた影響か、種のぶれかは切り分けていない）。</li>`; })()}
<li><b>当たり判定は箱だけ。</b>屋根は「見た目は三角・当たりは段」。本物の斜面（段の引っかかりが無い坂）にするには、エンジンに斜めの当たりを足す改造が要る。回廊の屋根を三角にできないのもこのため。やるかどうかは未決。</li>
<li><b>フックは測っていない。</b>フック点 ${M.hooks.length} か所は置いてあるだけで、振って渡れるかの実測が無い。御神木もこの理由で入れていない。</li>
<li><b>人の手応えは未確認。</b>外周の塀（幅 2 m）と区画の塀（1.4 m）を指で走れるか、庭が広すぎないか、iPhone で遊んで確かめる。</li>
<li><b>見た目は屋根だけ三角。</b>壁・塀・基壇・回廊の屋根は箱のまま。「お寺に見えるか」は、1場面（山門の上から軸を見る場面）で絵を作って確かめる。</li>
<li><b>山門の下は閉じた箱。</b>楼の中は抜けられるようにした（v6）。絵のように「山門が開始とゴール」にするなら、門を開けて外の石段を作る。</li>
<li><b>北東の庭はまだ空いている。</b>南東の庭には手水舎を置いた（v6）。置くなら役目（跳ぶ先・受け）のある物だけ。</li>
<li><b>イージーの基準が無い。</b>${camp.e.rows.length ? `イージーは ${sv(camp.e)}/${tot(camp.e)} 回が2分生存。` : ''}</li>
<li><b>図は平面・動線・立体だけ。</b>断面、寸法図、戻り時間の地図は v5・v6 では作り直していない。</li>
<li>マップ選択・ランキング・コミットは未着手。</li>
</ul>
</main>
<script>document.querySelectorAll('.zoomable').forEach(function(el){var t=function(){el.classList.toggle('zoomed');if(el.classList.contains('zoomed')){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;}};el.addEventListener('click',t);el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();t();}});});</script>
</body></html>`;
fs.writeFileSync(SITE + '/index.html', html); console.log('index.html', html.length, 'routes', okRoutes + '/' + routes.length, 'camp', sv(camp.n) + '/' + tot(camp.n));

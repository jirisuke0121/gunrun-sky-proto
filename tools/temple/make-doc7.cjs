// 暁鐘の寺 v7（四天王寺式・屋根は斜面）の設計書（HTML）を、実測の記録から組み立てる。node tools/temple/make-doc7.cjs
const fs = require('node:fs'), path = require('node:path');
const { MAP: M } = require(path.resolve(__dirname, '../../temple-world.js'));
const W = '/home/claude/work', F = W + '/final18', V = W + '/v5', V6 = W + '/v7', SITE = W + '/site7';
fs.mkdirSync(SITE + '/fig', { recursive: true }); fs.mkdirSync(SITE + '/shot', { recursive: true });
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const traces = J(W + '/temple-traces.json', {}), tr = traces.routes || traces;
const routes = Array.isArray(tr) ? tr : Object.values(tr);
const camp = { n: J(F + '/camp-normal.json', { rows: [] }), h: J(F + '/camp-hard.json', { rows: [] }), e: J(F + '/camp-easy.json', { rows: [] }) };
const arr = J(F + '/arrival-normal.json', { rows: [] }), chase = J(F + '/chase-normal.json', { rows: [] });
const links = J(F + '/links.json', null), gim = J(F + '/gimmicks.json', null);
const slope = { gable: J(F + '/slope-gable.json', []), end: J(F + '/slope-end.json', []), ring: J(F + '/slope-ring.json', []) }, hooks = J(F + '/hooks.json', []);
const slopeOk = r => /still/.test(r.id) ? r.moved <= 0.05 : r.moved >= 1.5 && (r.meanSpeed == null || r.meanSpeed >= 4);
const slopeCount = a => `${a.filter(slopeOk).length}/${a.length}`;
const gateW = ['50', '55', '60', '65'].map(w => { const d = J(`${W}/v7/g1/l${w}.json`, null); if (!d) return null; const j = d.jumps.filter(x => x.name.includes('門を直に')); return [(+w / 10).toFixed(1) + ' m', ...j.map(x => `${x.tries.filter(t => t.ok).length}/${x.tries.length}`), j[0].tries.filter(t => t.ok).map(t => t.before).join('・') || '—']; }).filter(Boolean);
const hookRows = hooks.map(h => [h.name, h.reason ? `狙えない（${h.reason === 'occluded' ? '物かげ' : h.reason === 'out_of_range' ? '22 m より遠い' : h.reason}）` : h.land ? `距離 ${h.distance} m → ${h.seconds} 秒で E${h.land[0]}・N${h.land[1]}・高さ ${h.land[2]} m に着地` : '引かれたが着地せず', h.ok ? '○' : h.reason ? '—' : '×']);
const surv = x => !x.over || (x.t >= 119.9 && x.life > 0);
const tot = s => s.rows.reduce((a, r) => a + r.runs.length, 0), sv = s => s.rows.reduce((a, r) => a + r.runs.filter(surv).length, 0);
const row = (s, id) => s.rows.find(r => r.id === id);
const rng = a => a.length ? `${Math.min(...a).toFixed(1)}〜${Math.max(...a).toFixed(1)}` : '—';
const campCell = (s, id) => { const r = row(s, id); if (!r) return '測っていない'; const k = r.runs.filter(surv).length; return rng(r.runs.map(x => x.t)) + ' 秒' + (k ? `（<b>${k}/${r.runs.length} 回は2分生存</b>）` : ''); };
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
  <div><div class="en">Dawn Bell Temple — map design sheet v7</div><h1>暁鐘の寺</h1><p class="lead" style="margin-top:10px">空中回廊 追跡 の3つめのマップ。雲海の上の山寺。南の山門から北へ、中門・金堂・講堂が一直線に並び、回廊が金堂を囲む（四天王寺式）。回廊の東に五重塔、西に鐘楼と池。外周の築地塀の上を一周でき、塀と屋根を跳び移って2分逃げる。</p></div>
  <div class="block"><div><b>図面</b>マップ設計書</div><div><b>版</b>${M.version}</div><div><b>日付</b>2026-12-03</div><div><b>広さ</b>118 × 60 m</div><div><b>状態</b>白箱が実ゲームで動く</div><div><b>箱の数</b>${M.solids.length}</div></div>
</header>
<nav class="toc" aria-label="目次"><a href="#v7">v7 で変えた所</a><a href="#v6">v6</a><a href="#why">なぜ組み直したか</a><a href="#plan">配置</a><a href="#solid">立体と画面</a><a href="#route">走る道</a><a href="#from">絵から入れたもの</a><a href="#chase">追手</a><a href="#tried">試してやめた形</a><a href="#carry">v4 から</a><a href="#look">見た目</a><a href="#open">未決</a></nav>
<section class="kpis" aria-label="実測の要約">
  <div class="kpi"><div class="v">${Math.round(outerLen)}<small>m</small></div><div class="l">外周の築地塀（上を走れる。3.5 m）。ほかに区画をつなぐ塀 ${Math.round(innerLen)} m、回廊の屋根の輪 約 150 m</div></div>
  <div class="kpi"><div class="v">${okRoutes}/${routes.length}<small>本</small></div><div class="l">通しで走れた道（機械の入力で実ゲームを走らせた）${jumpsAll ? `。跳び移りは ${jumpsOk}/${jumpsAll} 回成功` : ''}</div></div>
  <div class="kpi"><div class="v">${sv(camp.n)}/${tot(camp.n)}<small>回</small></div><div class="l">止まって撃つだけで2分生き残れた回数（ノーマル・${camp.n.rows.length} か所）${camp.h.rows.length ? `。ハード ${sv(camp.h)}/${tot(camp.h)}` : ''}</div></div>
  <div class="kpi"><div class="v">${M.gables.length}<small>面</small></div><div class="l">切妻屋根（棟の上を走れる・どの向きにも歩ける斜面）。山門・中門・金堂・講堂・僧房5棟・経蔵・弁天堂。ほかに回廊の屋根のまんなかに棟</div></div>
</section>
<p>数字はすべて、この白箱を実ゲーム（物理・追跡AI・出現の決まりは今の公開版のまま）で動かして測ったもの。人の操作は機械の入力なので、手応えは未確認（<a href="#open">未決</a>）。v4 までの設計書の内容（屋根と塀の作り方、五重塔、撞木、池まわり）は、形を変えずに使っている部品についてはそのまま有効。</p>

<h2 id="v7"><span class="n">v7</span>屋根は斜面として動く・回廊に棟・フックを測った</h2>
<p class="lead"><b>訂正。</b>v6 で「このゲームの当たり判定は箱しか扱えないので、屋根は見た目だけ三角」と書いたのは言い過ぎだった。実ゲームで測ると、段を積んだ切妻屋根は<b>すでに斜面として動いていた</b>。引っかかるのは、妻側（三角の壁の側）から入るときだけだった。</p>
${shots([['shot-v5-axis', '南の上から。回廊の屋根のまんなかに棟が通り、角は 45°で突き合わせ'], ['shot-v7-ring', '西回廊の屋根の上。軒は 4.6 m で平ら、まんなかの棟が 4.9 m'], ['shot-v7-tree', '南東の庭の御神木。枝先がフック点。奥が東僧房（南）'], ['shot-v7-gap', '東の塀の門（6 m）。まんなかに低い石柱（1.9 m）']])}
<h3>斜面として動くか（実ゲームで走らせた）</h3>
${table(['場面', '結果'], [
  ['西僧房（二）の屋根：軒 ↔ 棟を、棟の向きから 15〜90°の 6 通りで上がる・下りる。斜面の中ほどを棟と平行に走る。棟を越える。斜面で 3 秒止まる。その場で 3 回跳ぶ', `${slopeCount(slope.gable.filter(r => r.id !== 'end'))} 通り。速さは落ちず（平均 6 m/秒）、乗り越えの動きも出ず、止まっても滑らない`],
  [`妻側（三角の壁の側）の軒の帯から、屋根へ入る。位置と向きを変えて ${slope.end.filter(r => !/^nend/.test(r.id)).length} 通り`, `直す前は 10 か所のうち 2 か所で立ち止まった（壁が低い所）。直したあと ${slopeCount(slope.end.filter(r => !/^nend/.test(r.id)))} 通りが、歩くか乗り越えるかで止まらずに上がる。段の境目ちょうどの 1 点だけは今も止まる（1 cm ずれれば上がる）`],
  ['下屋（3.5 m）から北の妻側へ', '壁が 2 m 以内の所（軒寄り）は乗り越えて上がる。棟寄りは壁が 2.45 m あり上がれない（手が届かない高さ。屋根の形どおり）'],
  ['回廊の屋根：軒 ↔ 棟を斜めに、棟を走る、棟の横の段を走る、角を斜めに突っ切る、角を越える、止まる', `${slopeCount(slope.ring)} 通り`],
], 'fit')}
<h3>エンジンの直し（お寺のページだけ・3 か所）</h3>
<ul class="tight">
<li><b>段差の上がり方</b>：足もとに高さの違う段が 2 つ以上かかると、調べる順によって「上がれない」になっていた。先に「歩いて上がれる 0.42 m までで一番高い面」へ上げるようにした。</li>
<li><b>乗り越えの判定</b>：上がる先のすぐ隣（5 cm 以内）に 2 cm より高い段があると「上がる先が無い」になっていた。隣の段 20 cm までは許す。</li>
<li><b>乗り越えの下限</b>：屋根の段へ妻側から入るときだけ 0.35 → 0.22 m。歩いて上がれる高さと、乗り越えが効く高さの間に、どちらも効かない帯があった。</li>
<li>ほかに、屋根の段に「同じ屋根の上では乗り越えにしない」印を付けた（stair-walk.js。印の無い他のマップは変わらない）。</li>
</ul>
<p class="note">この直しは temple.html を作るときに入れている（tools/temple/make-page.cjs）。渓谷・旧市街のページには入れていない。同じ直しを入れるかどうかは未決（<a href="#open">未決</a>）。</p>
<h3>回廊の屋根（まんなかに棟）</h3>
<p>軒から 1.35 m は 4.6 m のまま平ら。まんなかに棟（幅 0.7 m・4.9 m）、両わきに低い段 2 つ。角は 45°の突き合わせで、角を曲がっても同じ高さが続く。見た目は、棟へ向かって傾いた面をかぶせた。</p>
<ul class="tight">
<li>棟を半周（南西の角 → 西 → 切り欠き → 北西の角 → 講堂の前）：${sec('v7-ring-lap')} 秒。</li>
<li>止まって撃つ：西の棟 ${campCell(camp.n, 'ring-w')}、南の棟 ${campCell(camp.n, 'ring-s')}、角の棟 ${campCell(camp.n, 'ring-corner')}、中庭側の軒 ${campCell(camp.n, 'ring-w-eave')}。</li>
</ul>
<p><b>軒から斜めにする形は、回廊で 3 通り・金堂の下の屋根で 1 通り作って、どれもやめた。</b>人は走れるが、追手が来なくなった。</p>
${table(['試した形', '起きたこと'], [
  ['軒 0.45 m ＋ 細かい段 4 つ、棟 5.2 m', '南回廊の棟で止まって撃つと 12 回中 5 回、中庭の石幢では 12 回中 12 回が2分生存'],
  ['同じ形で棟を 4.9 m に', '南回廊は 0 回に戻ったが、石幢は 12 回中 12 回のまま（追手が屋根から跳んで来ない）。開始位置「西僧房の棟」への最初の追手が 48 秒かかる回が出た'],
  ['段の途中に平らな踏み面（幅 0.7 m）を入れる', '石幢は 0 回に戻った。講堂への最初の追手が最長 23 秒（基準は 12 秒）'],
  ['金堂の下の屋根も傾ける（裳階）', '人は壁を乗り越えて上の屋根へ速く上がれた。講堂への最初の追手が最長 47 秒'],
], 'fit')}
<p><b>原因（追手の動きの決まり。エンジンのコードで確かめた）</b></p>
<ul class="tight">
<li>追手が屋根から跳ぶ・屋根へ降りるには、追手の経路の点（1 m おき）のまわり半径 0.3 m が<b>同じ高さで平ら</b>でないといけない。細かい段だけの屋根では、跳ぶ道が全部無効になる。</li>
<li>追手が跳べるのは、点どうしの<b>高さの差が 1.0 m まで</b>。軒に近い点を 4.6 m から少しでも上げると、中庭の灯籠（3.6 m）との道が消える。</li>
<li>段の下に平らな台を残すと、0.46 m まで埋もれた点が残り、追手がその点を目指して迷う。台は点を作らない種別に替えた。</li>
</ul>
<p class="note">つまり今の追手の決まりのままでは、「軒は元の高さで平ら・上げるのは屋根のまんなかだけ」しか通らない。切妻の建物（僧房など）が v3 から軒の帯を平らに残しているのと同じ理由だった。回廊と金堂の下の屋根を軒から斜めにするには、追手の跳び方の決まり（エンジン）を変える必要がある。未着手（<a href="#open">未決</a>）。</p>
<p class="note">平らなまま残した屋根：金堂の下の屋根、下屋 5 か所（3.5 m）、山門の下の屋根、五重塔の各層、金堂と講堂の東の平らな台（綱の着地台）、回廊の東の張り出し。</p>
<h3>フック（初めて測った）</h3>
<p>フックは「フック点へ引かれて、手前 1.6 m で離れ、勢いを落として降りる」動き。v6 までは置いただけで、降りる先を測っていなかった。</p>
${table(['立つ場所 → フック点', '結果', ''], hookRows, 'fit')}
<ul class="tight">
<li><b>鐘楼のフック点を 6.1 → 5.0 m に下げた。</b>6.1 m では、西回廊から引かれる途中で頭が鐘楼の屋根（8.0 m）に当たり、勢いが落ちないまま鐘楼を飛び越えて池の渡廊にぶつかっていた。</li>
<li><b>金堂の正面のフック点を 1.3 m 手前（南）へ動かした。</b>元の位置では降りる先が金堂の壁に近すぎて、中庭・中門から引かれると手前の石段へ引き戻されていた。</li>
<li><b>御神木（南東の庭）を入れた。</b>幹は上に乗れない柱。枝先のフック点へ引かれたあと、何も押さなくても東僧房（南）の軒に降りる。回廊の南東の角・東の塀・庭の地面のどこからでも 2 秒前後。追手は地面を回る。</li>
<li>手水舎から御神木へ引かれると、向きが南になって庭に降りる（道にならない）。</li>
<li>狙えない場所：鐘楼は池の南の地面から（塀のかげ）、奥の院は裏山の二段目から（三段目のかげ）、御神木は山門の東の石段から（32 m。届くのは 22 m まで）。</li>
</ul>
<h3>際どい跳び（東の塀の門）</h3>
<p>塀の上（3.5 m・幅 1.4 m）を走って、門を直に跳ぶ。踏み切りの位置を縁の手前 0.05・0.15・0.3・0.45・0.6・0.8 m の 6 通りに変えて測った。</p>
${table(['門の幅', '東へ', '西へ', '届いた踏み切り（縁の手前）'], gateW, 'fit')}
<ul class="tight">
<li>5.5 m までは、どこで踏み切っても向こうの縁をつかんで上がれる。6.5 m は届かない。<b>6.0 m は、縁の手前 0.3 m 以内で踏み切ったときだけ届く</b>。これを採った。</li>
<li>門のまんなかに石柱（1.9 m）。落ちた人の上り口（地面 → 石柱 → 塀：${sec('v7-gate-post')} 秒で東僧房の軒まで）と、追手の道。</li>
<li>止まって撃つ：門の東の塀 ${campCell(camp.n, 'wall-east-e')}、石柱 ${campCell(camp.n, 'gate-post')}、手水舎 ${campCell(camp.n, 'chozuya')}。</li>
</ul>
<h3>灯籠渡り（北東の庭）</h3>
<ul class="tight">
<li>北東の塀（3.5 m）→ 灯籠 2 本（頭 1.2 m 角・3.5 m）→ 外周の塀（北）。間は 3.1〜3.2 m。行き・帰りの 6 区間すべて 3/3、通しで ${sec('v7-toro')} 秒。庭を南北に渡る道はここだけ。</li>
<li>はじめ 3 本を間 2 m で置いたら、<b>1 本飛ばして次の灯籠に着地した</b>。助走が 1 m でも 4 m 跳ぶ（走り出しが速い）。v6 で「頭 1.2 m からは助走が取れないので間を 1 m に詰める必要がある」と書いたのは誤りだった。</li>
<li>止まって撃つ：灯籠（一）${campCell(camp.n, 'toro')}、（二）${campCell(camp.n, 'toro2')}。</li>
<li>塀を走ってきた勢いのまま直角に曲がって跳ぶと、横に 0.9 m ずれて灯籠の端に乗る（機械の走らせ方で確認）。塀の上で向きを変えてから跳ぶ形。</li>
</ul>

<h2 id="v6"><span class="n">v6</span>屋根を三角に・境内鬼ごっこの資料から入れた物</h2>
<p class="lead">v5 は屋根まで四角い箱で描いていた。v6 では、当たりは測り終えた段のまま残し、<b>見える屋根を三角の面</b>に差し替えた。（このとき「当たり判定は箱しか扱えないので斜面は作れない」と書いたが、v7 で訂正した。段の屋根は斜面として動く。）</p>
${shots([['shot-v5-overview', '東の上から全体。僧房・金堂・講堂の屋根が三角、五重塔に軒と屋根と相輪'], ['shot-v6-monks', '西僧房の3棟。棟の上を走り、谷 3.6 m を跳ぶ'], ['shot-v6-front', '南の正面の上から。軸に山門・中門・金堂・講堂'], ['shot-v6-east', '五重塔の軒。各層の縁の外へ 0.8 m 張り出して下がる']])}
<ul class="tight">
<li><b>三角になった屋根</b>：切妻 ${M.gables.length} 面（山門の楼・中門・金堂の上・講堂・僧房5棟・経蔵・弁天堂）。五重塔は各層に下がる軒、てっぺんに四角錐の屋根と金の相輪。鐘楼に四角錐の屋根。</li>
<li>v6 の時点で箱のままだった回廊の屋根と金堂の下の屋根は、v7 で斜面にした。壁・塀・基壇は箱のまま。</li>
</ul>
<h3>境内鬼ごっこの資料から入れた物（どれも実ゲームで測った）</h3>
${table(['入れた物', '役目', '実測'], [
  ['石段 5 本 → 石柱の跳び継ぎ（頭 1.2 m 角・1.5／2.6／3.7 m の3本組）。金堂の裏 ×2、北東の庭、中庭 → 東回廊、東僧房', '歩いて上がれる石段を減らす。追手の上り口は残す', `人：${sec('v6-pillar-kondo')} 秒・${sec('v6-pillar-emonk')} 秒で通る。止まって撃つ：金堂の上 ${campCell(camp.n, 'kondo-top')}、東回廊 ${campCell(camp.n, 'ring-e')}、東僧房 ${campCell(camp.n, 'emonk')}`],
  ['石幢（西の中庭。高さ 4.6 m・頭 1.2 m 角）。西の灯籠と入れ替え', '回廊 ↔ 金堂を、高さを落とさず 2.4 m ＋ 2.4 m で渡る片足ぶんの足場。東は灯籠のまま（低いが広い）', `行き ${sec('v5-kondo')} 秒（金堂の棟まで）、戻り ${sec('v6-sekido-back')} 秒。石幢の上で止まって撃つ：${campCell(camp.n, 'sekido')}`],
  ['東の塀の門を 3.0 → 3.9 m に（<b>試して 3.0 m に戻した</b>。v7 で 6.0 m にした）', '際どい跳び。塀の上（幅 1.4 m）から助走して跳ぶ', '人：東へ・西へとも 3/3 成功。踏み切りが 0.8 m 早くても縁をつかんで上がれて、際どくならなかった。追手：跳べなくなり、門の東の塀で止まって撃つと 12 回中 1 回が2分生存（3.0 m では 0 回）。得が無いので戻した'],
  ['山門の楼を抜ける道（幅 1.6 m・頭上 2.2 m）', '外周の塀（南）から山門の屋根へ上がり、楼の中を東西にまっすぐ抜ける。楼を回り込む細い縁（0.8 m）を使わずに済む', `外周の塀 → 楼の中 → 石段 → 南東の庭：${sec('v6-gate-tunnel')} 秒。楼の中で止まって撃つ：${campCell(camp.n, 'gate-tunnel')}`],
  ['手水舎（南東の庭。3.0 m）', '庭の地面からよじ登れる台。東僧房の下屋・東の塀（3.5 m）へ跳ぶ。際どい跳びで落ちたときの戻り道', `庭 → 手水舎 → 下屋 → 東僧房（北）の棟：${sec('v6-chozuya')} 秒。手水舎の上で止まって撃つ：${campCell(camp.n, 'chozuya')}`],
], 'fit')}
<p class="note">v6 で入れなかった物（どちらも v7 で入れた）：<b>御神木（フックで振る枝）</b>。フックは「置いてある」だけで、振って渡れるかを機械で測る手順がまだ無い。測れない物は足さなかった。<b>灯籠渡り</b>（庭を灯籠の頭で渡る列）：頭 1.2 m からは助走が取れず、1 本ごとの間を 1 m 前後に詰める必要があり、庭に 8 本並ぶ。東の塀と外周の塀で同じ区間を渡れるので足さなかった。</p>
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
<li><b>v7 で足した物</b>：南東の庭の御神木（フック）、北東の庭の灯籠 2 本、東の塀の門の石柱。東の塀の門は 6 m。回廊の屋根のまんなかに棟。</li>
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
${links ? `<p>跳び移り ${links.jumps.length} 種を、横の位置と踏み切りを変えて ${jumpsAll} 回試し、${jumpsOk} 回成功（うち東の塀の門 6 m は、わざと際どくしてあり 12 回中 6 回）。よじ登り ${links.climbs.length} 種、階段 ${links.stairs.length} 本、綱 ${links.zips.length} 本${links.zips.every(z => z.ok) ? '（すべて着地）' : `（着地 ${links.zips.filter(z => z.ok).length} 本）`}。</p>` : ''}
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

<p class="note"><b>v7 は全部を測り直していない。</b>最終の形で「止まって撃つ」を測ったのは、形を変えた所を中心に ${camp.n.rows.length} か所（ノーマル・種 12 個）。全 56 か所の測定は途中で止めた。残りの場所と、ハード・イージーは v7 では測っていない（v6 はノーマル 0/600、ハード 0/150、イージー 24/150）。走る道・跳び移り・フック・開始位置への到着は最終の形で測った。</p>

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
  ['回廊の屋根を軒から斜めにする・金堂の下の屋根を傾ける（v7。4 通り）', '人は走れるが、追手が屋根から跳べなくなる（石幢で 12 回中 12 回が2分生存、講堂への最初の追手が最長 47 秒）', '軒から 1.35 m は平らのまま、まんなかに棟だけ上げた。金堂の下の屋根は平らに戻した'],
  ['東の塀の門の石柱を 2.4 m で置く（v7）', '直に跳んでも、全部この石柱に降りた。踏み切りより 1.5 m 以内の低さの台があると、越えそうな跳びを自動で引き戻す仕組み（着地の助け）が働く', '1.9 m に下げた。直の跳びは引き戻されず、石柱は落ちた人の上り口と追手の道になった'],
  ['東の塀の門を石柱なしの 6 m にする（v7）', '手水舎で止まって撃つと 12 回中 1 回が2分生存', '石柱（1.9 m）を置くと 0 回'],
  ['灯籠渡りを 3 本・間 2 m で置く（v7）', '1 本飛ばして着地する', '2 本・間 3.1〜3.2 m にした'],
  ['鐘楼のフック点 6.1 m（v5〜v6。測っていなかった）', '西回廊から引かれると頭が鐘楼の屋根に当たり、鐘楼を飛び越える', '5.4 m に下げた。西回廊・池の渡廊のどちらからも台に降りる'],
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
<li>屋根：三角の面・五重塔の軒（v6）、回廊のまんなかの棟（v7）までは白箱に入れた。反り・瓦の筋・鬼瓦・垂木、回廊の軒・金堂の下の屋根・下屋・山門の下の屋根の傾きは、絵の工程で見た目だけ付ける（足場は今のまま）。山門は扉と仁王、鐘楼に鐘。御神木は葉と注連縄。</li>
<li>つかめる物（撞木）は黄黒の縞、綱の始点に滑車つきの柱。紅葉と松は足場にならない庭に。</li>
</ul>

<h2 id="open"><span class="n">9</span>未決・未確認</h2>
<ul class="tight">
${(() => { const r = row(camp.n, 'pagoda4'), k = r ? r.runs.filter(surv).length : 0; return k ? `<li><b>五重塔の四層は、止まって撃つと ${r.runs.length} 回中 ${k} 回、2分生き残れる。</b>v5 は 12 回中 2 回、v6 は 0 回だった。直っていない。</li>` : `<li>五重塔の四層：v5 は 12 回中 2 回が2分生存、v6・v7 は ${r ? r.runs.length : '—'} 回中 0 回（塔の形は変えていない。配置を少し変えるだけで 1 回前後は入れ替わる。切り分けていない）。</li>`; })()}
<li><b>エンジンの直し 3 か所は、お寺のページだけ。</b>渓谷・旧市街のページは元のまま。同じ直しを入れると、あちらの段差の上がり方も少し変わる（測っていない）。入れるかどうかは未決。</li>
<li><b>フックは、決めた立ち位置からの 1 回ずつしか測っていない。</b>走りながら・跳びながらのフック、狙いが少しずれたとき、追手に追われながらの使い勝手は未確認。</li>
<li><b>人の手応えは未確認。</b>外周の塀（幅 2 m）と区画の塀（1.4 m）を指で走れるか、庭が広すぎないか、iPhone で遊んで確かめる。</li>
<li><b>壁・塀・基壇は箱のまま。</b>「お寺に見えるか」は、1場面（山門の上から軸を見る場面）で絵を作って確かめる。</li>
<li><b>山門の下は閉じた箱。</b>楼の中は抜けられるようにした（v6）。絵のように「山門が開始とゴール」にするなら、門を開けて外の石段を作る。</li>
<li><b>止まって撃つ測定は、配置を少し変えるだけで結果が 1 回前後ゆれる。</b>西僧房の棟は、同じ形のまま離れた場所の物を変えただけで 12 回中 0 回 ↔ 1 回と入れ替わった。0 回は「起きにくい」であって「起きない」ではない。</li>
<li><b>回廊の軒と金堂の下の屋根は、軒から斜めにできていない。</b>追手の跳び方の決まり（点のまわりが平ら・高さの差 1.0 m まで）を変えれば作れる。エンジン側の追手の部分を直すことになり、渓谷・旧市街の追手にも効く。やるかどうかは未決。</li>
<li><b>開始位置「西僧房（二）の棟」：最初の追手が 12 回中 1 回だけ 45.9 秒かかった</b>（ほかの 11 回は 8.6〜10.3 秒。v6 は最長 10.3 秒）。西僧房の形は変えていない。配置を変えると出たり消えたりする回で、原因は追っていない。</li>
<li><b>際どい跳び（門 6 m）は、機械が決めた位置で踏み切った結果。</b>人の手で「縁の手前 0.3 m 以内」がどれだけ難しいかは未確認。難しすぎれば 5.5 m（どこで踏み切っても届く）に戻す。</li>
<li><b>イージーの基準が無い。</b>${camp.e.rows.length ? `イージーは ${sv(camp.e)}/${tot(camp.e)} 回が2分生存。` : ''}</li>
<li><b>図は平面・動線・立体だけ。</b>断面、寸法図、戻り時間の地図は v5・v6 では作り直していない。</li>
<li>マップ選択・ランキング・コミットは未着手。</li>
</ul>
</main>
<script>document.querySelectorAll('.zoomable').forEach(function(el){var t=function(){el.classList.toggle('zoomed');if(el.classList.contains('zoomed')){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;}};el.addEventListener('click',t);el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();t();}});});</script>
</body></html>`;
fs.writeFileSync(SITE + '/index.html', html); console.log('index.html', html.length, 'routes', okRoutes + '/' + routes.length, 'camp', sv(camp.n) + '/' + tot(camp.n));

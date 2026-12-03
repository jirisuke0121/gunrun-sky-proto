// お寺マップの設計書（1ページの HTML）を、地図データ・実測の結果・図面から組み立てる。
//   node tools/temple/make-doc.cjs  → /home/claude/work/site/index.html と図面一式
const fs = require('node:fs'), path = require('node:path');
const T = require('../../temple-world.js'), M = T.MAP;
const W = '/home/claude/work', F = W + '/final10', OUT = W + '/out', SITE = W + '/site';
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const r1 = v => Math.round(v * 10) / 10;
fs.mkdirSync(SITE + '/fig', { recursive: true }); fs.mkdirSync(SITE + '/shot', { recursive: true });

// ── 実測の結果 ─────────────────────────────────────────
const links = J(F + '/links.json'), gim = J(F + '/gimmicks.json'), traces = J(W + '/temple-traces.json');
const ret = J(OUT + '/return-map.json'), tour = J(OUT + '/tour.json'), cross = (() => { try { return J(OUT + '/cross.json'); } catch { return null; } })();
const load = (t, d) => { try { return J(`${F}/${t}-${d}.json`); } catch { return null; } };
const chase = { n: load('chase', 'normal'), h: load('chase', 'hard') };
const arr = { n: load('arrival', 'normal'), h: load('arrival', 'hard'), e: load('arrival', 'easy') };
const camp = { n: load('camp', 'normal'), h: load('camp', 'hard'), e: load('camp', 'easy') };
const row = (set, id) => set?.rows.find(r => r.id === id);
const span = a => { const v = a.filter(x => x != null); if (!v.length) return '来ない'; const lo = Math.min(...v), hi = Math.max(...v); return (lo === hi ? `${lo}` : `${lo}〜${hi}`) + (v.length < a.length ? '＊' : ''); };
const survived = r => r ? r.runs.filter(x => !x.over || (x.t >= 119.9 && x.life > 0)).length : 0;
const campCell = (set, id) => { const r = row(set, id); if (!r) return '—'; const s = survived(r), t = r.runs.map(x => x.t); return s ? `<b class="bad">${s}/${t.length} が2分</b>` : `${span(t)}`; };
const arrCell = (set, id, limit) => { const r = row(set, id); if (!r) return '—'; const late = r.times.filter(x => x == null || x > limit).length; return `<span class="${late ? 'warn' : ''}">${span(r.times)}</span>`; };
const chaseCell = (set, id) => { const r = row(set, id); if (!r) return '—'; return span(Object.values(r.from).map(x => x.hit)); };
const SPOT_IDS = (camp.n || arr.n).rows.map(r => r.id), nameOf = id => row(camp.n || arr.n, id).name.replace('（比較）', '');
const HIGH = SPOT_IDS.filter(id => !['yard', 'yard-sw', 'pond', 'alley', 'foot'].includes(id));

const jumpTries = links.jumps.reduce((a, j) => a + j.of, 0), jumpOk = links.jumps.reduce((a, j) => a + j.ok, 0);
const mustFail = links.climbs.filter(c => !c.expect), mustPass = links.climbs.filter(c => c.expect);
const bars = {}; for (const b of gim.bars) (bars[b.name] = bars[b.name] || []).push(b);
const barRate = n => `${bars[n].filter(b => b.ok).length}/${bars[n].length}`;
const barrelOk = gim.barrels.filter(b => b.ok).length;
const sec = id => traces[id]?.seconds;
const campAll = set => set ? set.rows.filter(r => HIGH.includes(r.id) || true).flatMap(r => r.runs) : [];
// 種の組ごとの集計（もとの 6 種＝11〜66、新しい 6 種＝201〜206）と、v2 の同じ測定
const NAVN = (() => { try { const t = fs.readFileSync(F + '/nav.txt', 'utf8'); const m = t.match(/(\d{4,5}) nodes/); return m ? +m[1] : null; } catch { return null; } })();
const OLD = [11, 22, 33, 44, 55, 66], bySeeds = (set, seeds) => { const a = set ? set.rows.flatMap(r => r.runs.filter(x => seeds.includes(x.seed))) : []; return { n: a.length, sv: a.filter(x => !x.over || (x.t >= 119.9 && x.life > 0)).length, l60: a.filter(x => x.t >= 60).length }; };
const tryLoad = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const V2A = tryLoad(W + '/final5/camp-normal.json'), V2B = tryLoad(W + '/review/v2.json');
const seedCell = x => x.n ? `${x.sv}/${x.n}<small>（60 秒以上 ${x.l60}）</small>` : '—';
const NEW = camp.n ? [...new Set(camp.n.rows.flatMap(r => r.runs.map(x => x.seed)))].filter(x => !OLD.includes(x)) : [];
const nRuns = campAll(camp.n).length, nSurv = camp.n ? camp.n.rows.reduce((a, r) => a + survived(r), 0) : 0, nLongest = camp.n ? camp.n.rows.map(r => [Math.max(...r.runs.map(x => x.t)), r.name]).sort((a, b) => b[0] - a[0])[0] : [0, ''];
const hRuns = campAll(camp.h).length, hSurv = camp.h ? camp.h.rows.reduce((a, r) => a + survived(r), 0) : 0, hLongest = camp.h ? camp.h.rows.map(r => [Math.max(...r.runs.map(x => x.t)), r.name]).sort((a, b) => b[0] - a[0])[0] : [0, ''];
const otherHard = camp.h ? span(camp.h.rows.filter(r => HIGH.includes(r.id) && !['pagoda3', 'pagoda4'].includes(r.id)).flatMap(r => r.runs.map(x => x.t))) : '—';
const t4 = f => { try { return J(`${W}/results/${f}.json`).rows[0].runs.map(x => x.t); } catch { return []; } };
const t4Ring = [...t4('t4B-n12'), ...(row(camp.n, 'pagoda4')?.runs.map(x => x.t) || [])], t4East = t4('t4A-n12');
const eSafe = camp.e ? camp.e.rows.filter(r => survived(r)).map(r => `${r.name.replace('（比較）', '')} ${survived(r)}/${r.runs.length}`) : [];

// ── 旧市街との比較（tools/temple/compare-maps.cjs の実測）──────────────
const CMP = { old: { size: '130 × 60', nodes: 4132, ground: 1369, high: 2075, plats: 174, big: 39 }, v1: { size: '68 × 60', nodes: 4115, ground: 2106, high: 1650, plats: 39, big: 22 }, v2: (() => { try { return J(W + '/compare-v2.json'); } catch { return { size: '118 × 60', nodes: 6553, ground: 2876, high: 2896, plats: 80, big: 42 }; } })() };
const pct = c => Math.round(c.ground / c.nodes * 100) + '%';
// ── 図面をコピー ───────────────────────────────────────
const FIGS = ['cross', 'cross-height', 'moves', 'dims', 'plan', 'section-a', 'section-b', 'iso-se', 'iso-nw', 'pagoda-tiers', 'profile-torii', 'profile-notch', 'profile-shumoku', 'profile-zips', 'routes', 'tour', 'tour-height', 'return-map', 'roofs', 'profile-gable', 'profile-wall', 'wallroute'];
const SHOTS4 = [['shot-v4-town', '僧坊町（南西の上から）。手前が庫裏の庭と井戸、庭の東の縁に塀。納屋と浴室を外した'], ['shot-v4-garden', '書院の下屋から南。門を跳んで庭の塀を 16 m 走り、渡り板で庫裏の下屋へ'], ['shot-v4-roka', '池の北の門の屋根から南。池の渡廊が弁天堂の棟まで続く。左に鐘楼の石段'], ['shot-v4-rock', '裏山の南西の上から。まんなかの箱が沢の岩。二段目の南（手前）から岩を跳んで北へ渡る']];
const REFS = [['ref-2', '参考の絵（ChatGPT）：全景。雲海の上の山寺、土色の塀、朱の柱、灯り'], ['ref-4', '参考の絵：棟の上を走る目線。奥に五重塔'], ['ref-5', '参考の絵：池を渡る屋根つきの廊下'], ['ref-7', '参考の絵：裏山の岩と石段、滝']];
for (const [f] of REFS) fs.copyFileSync(`${W}/v4/ref/${f}.jpg`, `${SITE}/shot/${f}.jpg`);
for (const f of FIGS) fs.copyFileSync(`${OUT}/${f}.svg`, `${SITE}/fig/${f}.svg`);
const planSvg = fs.readFileSync(`${OUT}/plan.svg`, 'utf8').replace(/<\?xml[^>]*>\s*/, '');
const SHOTS = [['shot-overview', '全景（南東の上から）。左が僧坊町、まんなかが伽藍、右が裏山'], ['shot-lantern', '山門の楼から北。参道の灯籠2つを跳んで鼓楼へ。右に池の塀'], ['shot-wallrun', '経蔵の棟から東。屋根の切れ目 9.4 m を、右の塀を走って渡る'],
  ['shot-pagoda-top', '五重塔の四層から東。綱の先に拝殿、下に鼓楼、奥に鐘楼と裏山'], ['shot-hall', '拝殿の棟から南。綱が鐘楼へ下る'], ['shot-bell', '鐘楼の南西の角から。弁天堂の切妻、手前の右に池の渡廊、奥に池の梁と池の塀'], ['shot-hill', '奥の院から西。綱が拝殿へ、下に苔の斜面と東回廊']].filter(([f]) => fs.existsSync(`${SITE}/shot/${f}.jpg`));
const SHOTS3 = [['shot-roofs', '僧坊町の切妻屋根（南西の上から）。棟が南北に走り、路地をはさんで軒が向かい合う'], ['shot-ridge', '僧坊の棟の上から北。幅 1.2 m の棟が 20 m 続き、その先に講堂の棟'], ['shot-walls', '塔の院の塀（西回廊の切り欠きの上から東）。門を跳んで鼓楼へ'], ['shot-pondwall', '池の塀の上から北。まんなかに池の門、右は雲の池'], ['shot-northwall', '池の塀の北の角から東。池の北の塀の途中から、池の渡廊（赤い柱）が池の上へ出る。奥は鐘楼'], ['shot-start', '僧坊の棟（開始位置の1つ）から東。正面に五重塔、左手前に登廊']].filter(([f]) => fs.existsSync(`${SITE}/shot/${f}.jpg`));
const WALL_LEN = Math.round(M.solids.filter(b => b.tsuiji).reduce((a, b) => a + Math.max(b.e1 - b.e0, b.n1 - b.n0), 0));

// ── 立体ビューア用の箱データ ────────────────────────────
const KINDS = ['ground', 'pond', 'stone', 'wall', 'roof', 'wood', 'post'];
const model = {
  origin: [M.origin.e, M.origin.n], kinds: KINDS,
  boxes: M.solids.map(s => [s.e0, s.e1, s.n0, s.n1, Math.max(s.h0, -2.6), s.h1, KINDS.indexOf(s.kind)].map(v => Math.round(v * 100) / 100)),
  zips: M.zips.map(z => [z.a, z.b]), bars: M.bars.map(b => [b.e, b.n, b.h, b.dE, b.dN, b.width]), barrels: M.barrels.map(b => [b.e, b.n, b.h, ...b.land]),
  pads: M.pads.map(p => [...p.at, ...p.land]), hooks: M.hooks.map(h => h.at), ladders: M.ladders.map(l => [l.e, l.n, l.h0, l.h1, l.dE, l.dN]),
};

const BW = Math.max(...M.solids.map(s => s.e1)) - Math.min(...M.solids.map(s => s.e0)), BN = Math.max(...M.solids.map(s => s.n1)) - Math.min(...M.solids.map(s => s.n0));
// ── 部品 ───────────────────────────────────────────────
let figNo = 0;
const vb = f => { const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(fs.readFileSync(`${OUT}/${f}.svg`, 'utf8')); return m ? `width="${Math.round(m[1])}" height="${Math.round(m[2])}"` : ''; };
const fig = (file, cap, { zoom = true, cls = '' } = {}) => `<figure class="fig ${cls}"><div class="sheet${zoom ? ' zoomable' : ''}"${zoom ? ' tabindex="0" role="button" aria-label="図を拡大・縮小"' : ''}><img src="fig/${file}.svg" alt="${esc(cap)}" ${vb(file)} loading="lazy"></div><figcaption><span class="no">図 ${++figNo}</span>${cap}${zoom ? '<span class="hint">タップで拡大</span>' : ''}</figcaption></figure>`;
const table = (head, rows, cls = '') => `<div class="tscroll"><table class="${cls} c${head.length}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const kpi = (v, unit, label) => `<div class="kpi"><div class="v">${v}<small>${unit}</small></div><div class="l">${label}</div></div>`;

// ── 表 ─────────────────────────────────────────────────
const heightRows = [
  ['−1.8 m', '雲の池の底', '落ちたら 1.8 m をよじ登って戻る（人：3/3 で登れる）。−2 m より深くすると、ゲーム側の「坑には出現させない」決まりにかかる'],
  ['0 m', '庭', '追手がいちばん速く集まる場所。止まると 17 秒前後で終了（ノーマル）'],
  ['3.4 m', '回廊の切り欠きの底（8か所）', '人は庭から届かない（0/5）。追手は 3.6 m まで登れる＝追手の入口。屋根までは残り 1.2 m'],
  ['3.5 m', '鼓楼・弁天堂の軒・塀の上・庇・下屋', '「人は仕掛けでしか乗れない、追手はよじ登ってくる」島の高さ。4.6 m にすると追手が来ない安全な島になった'],
  ['4.6 m', '回廊の屋根と僧坊町・蔵の軒、鐘楼・塔の初層・向拝', '庭から人も追手もよじ登れない。撃ち落とした追手が即死する高さ（4.5 m 以上）'],
  ['5.0 / 6.1 m', '回廊の棟／僧坊町・経蔵・宝蔵の棟', '軒 ＋0.4 m は歩いて越えられる段差。軒 ＋1.5 m は瓦の段 10 段で、まっすぐ 0.5 秒で上がる'],
  ['6.2 m', '石の間', '拝殿・本殿（8.0 m）との差 1.8 m＝人がよじ登れる（4/4）'],
  ['7.0 m', '山門の楼', '回廊の屋根から 2.4 m。1.1 m 以上の助走で登れる（4/5、助走 0.3 m は届かない）'],
  ['7.6 / 10.6 / 13.6 m', '五重塔の二層・三層・四層', '1層 3.0 m。外側を回る階段で上がる'],
  ['8.0 / 9.2 m', '拝殿・本殿の軒／棟', '向拝（4.6 m）から 3.4 m＝登れない。北回廊から石段2本で上がる'],
  ['8.6〜13.4 m', '外周の塀', 'どの足場からも 3.4 m 以上高い。外へ向かって跳ぶ検査で落下 0'],
];
const widthRows = [
  ['3.4 m', '切り欠きの幅', `人は跳べる（${links.jumps.filter(j => j.name.includes('切り欠き')).reduce((a, j) => a + j.ok, 0)}/${links.jumps.filter(j => j.name.includes('切り欠き')).reduce((a, j) => a + j.of, 0)}、${sec('notch')} 秒）。追手は跳べない（経路の点の間が 5 m になる）ので、降りて登り直す`],
  ['3.0 m', '塔の初層↔西回廊', '人も追手も跳ぶ。縁を整数の座標から 0.3 m ずらして置く（経路の点の間がちょうど 4 m になり、追手の跳び移りがつながる）'],
  ['3.0 m', '弁天堂↔南回廊', '人だけが跳ぶ（弁天堂が 1.1 m 低い。上りも下りも 9/9）。追手は南東の庭から弁天堂の 3.5 m をよじ登る'],
  ['2.8 m', '庭→飛び石→踊り場', '人は跳ぶ。追手は池の底へ降りて登り直す'],
  ['2.3 m', '僧坊 ↔ 講堂の棟', '人も追手も跳ぶ。棟の端を 0.35 m ずつ張り出して、経路の点の間を 3 m にした'],
  ['1.4 m', '築地塀の笠の幅', '塀は跳ぶ向きに沿わせる。向きに直角の塀には降りられなかった（走って跳ぶと 4.3 m 以上進む）'],
  ['1.2 m ／ 1.0〜1.3 m', '棟の幅／軒の帯の幅', '棟は走る道、軒の帯は踏み切りと着地。帯の内側の端を整数の座標から外す'],
  ['0.8 m', '池の梁の幅', '細い近道。経路の点（1 m 格子）は整数の列が梁の中に入るように置いた'],
  ['0.13〜0.15 m', '瓦の段の1段', '階段と同じ印を付けて、歩いて上がれる。斜めに走っても速さは落ちない'],
  ['0.29 m 以下', '階段の1段', '段の境目を整数の座標に置かない（置くと、その列に経路の点ができず追手が階段を使えない）'],
];
const traceRows = [
  ['庭 → 鳥居の貫3本 → 経蔵の屋根', sec('torii'), '人だけ'], ['庭 → 山門の東の階段 → 山門の楼', sec('gate-stair'), 'だれでも'], ['庭 → 飛び石 → 石段 → 鐘楼', sec('stones'), '人は跳ぶ'],
  ['庭 → 五重塔の四層（階段4本）', sec('pagoda'), 'だれでも'], ['五重塔 四層 → 綱 → 拝殿', sec('zip-hall'), '人だけ'], ['五重塔 三層 → 綱 → 鼓楼', sec('zip-drum'), '人だけ'],
  ['拝殿 → 綱 → 鐘楼', sec('zip-bell'), '人だけ'], ['鐘楼 → 撞木 → 弁天堂 → 南回廊', sec('shumoku'), '人だけ'], ['五重塔 二層 → 西回廊へ大跳び', sec('pagoda-jump'), '人だけ'],
  ['本殿 → 石の間を跳び越す → 拝殿', sec('hall-trench'), '人は跳ぶ'], ['西回廊 → 僧坊 → 書院の棟（屋根づたい）', sec('wing-hop'), '人は跳ぶ'], ['路地の石段 → 書院の下屋 → 書院', sec('wing-stair'), 'だれでも'], ['山裾 → 石垣を3段よじ登る → 三段目', sec('hill'), '人が速い'],
  ['東回廊 → 渡り廊下 → 裏山の二段目', sec('bridge'), 'だれでも'], ['僧坊の棟 → 登廊 → 五重塔の三層', sec('noboriro'), 'だれでも'], ['庭 → 潜り門 → 僧坊町', sec('gate-west'), 'だれでも'], ['北回廊 → 石段 → 本殿', sec('hall-stair'), 'だれでも'], ['池の底 → はしご → 弁天堂', sec('benten-ladder'), '人が速い'], ['回廊の切り欠き1つ', sec('notch'), '人は跳ぶ'],
].map(([a, b, c]) => [a, `${b} 秒`, c]);
const spotRows = SPOT_IDS.map(id => [nameOf(id) + (HIGH.includes(id) ? '' : '<small>（比較）</small>'), chaseCell(chase.n, id), arrCell(arr.n, id, 12), arrCell(arr.h, id, 12), arrCell(arr.e, id, 16), campCell(camp.n, id), campCell(camp.h, id), campCell(camp.e, id)]);
const startBad = M.starts.map(s => { const id = { pagoda: 'pagoda1' }[s.id] || s.id, r = row(arr.n, id); if (!r) return null; const out = r.times.filter(x => x == null || x < 4.5 || x > 12); return out.length ? `${s.name}（${r.times.length} 回中 ${out.length} 回、${out.map(x => x == null ? '来ない' : x + ' 秒').join('・')}）` : null; }).filter(Boolean);
const startRows = [...M.starts].sort((a, b) => !!b.default - !!a.default).map(s => { const id = { pagoda: 'pagoda1' }[s.id] || s.id, r = row(arr.n, id); const inR = r ? r.times.filter(x => x != null && x >= 4.5 && x <= 12).length : 0;
  return [s.name + (s.default ? ' <b class="tag">既定</b>' : ''), r ? `${span(r.times)} 秒` : '—', r ? `${inR}/${r.times.length}` : '—', campCell(camp.e, id)]; });
const gateArr = row(arr.n, 'gate');

const gimRows = [
  ['7', '鳥居の貫 ×3', '庭の南西 → 経蔵の屋根。高さ 3.0 / 4.2 / 5.4 m、間 4.5 m', `${barRate('鳥居の連続スイング')}（跳ぶ位置 1.6〜3.2 m 手前 × 離す角度 4 通り）`, `${sec('torii')} 秒`],
  ['8', '撞木', '鐘楼の南西の角 → 弁天堂。高さ 7.6 m、雲の池を斜めに越える', `${barRate('撞木')}（失敗は「1.6 m 手前で跳ぶとつかめない」だけ。落ちずに鐘楼に残る）`, `${sec('shumoku')} 秒（南回廊まで）`],
  ['9', '綱：四層 → 拝殿', '13.6 m → 8.0 m', '通る', `${sec('zip-hall')} 秒`], ['10', '綱：三層 → 鼓楼', '10.6 m → 3.5 m', '通る', `${sec('zip-drum')} 秒`], ['11', '綱：拝殿 → 鐘楼', '8.0 m → 4.6 m。雲の池の上を通る', '通る', `${sec('zip-bell')} 秒`],
  ['12', '樽 ×3', '参道 → 鼓楼／鼓楼の西 → 鼓楼／本堂の東 → 拝殿', `${barrelOk}/${gim.barrels.length}（4方向から始動）`, '1.8〜2.2 秒'],
  ['13', '大太鼓', '鼓楼 → 拝殿の屋根（跳ね台）', '<b class="warn">未実装</b>。樽と同じ式の軌跡で、拝殿の縁を越える計算（約 1.1 秒）', '—'],
  ['14', '幟の綱', '北東の庭 → 宝蔵の屋根', '<b class="warn">未実装</b>（rope-stations.js が旧市街専用）', '—'],
  ['6', 'はしご', '池の底 → 弁天堂（5.3 m）', '通る。人 4.2 m/s・追手 1.1 m/s', `${sec('benten-ladder')} 秒`],
  ['16', '壁走り ×5区間', '塀の面を走って屋根の長い切れ目を渡る。南西 9.4 m／北西・北東 6.5 m／僧坊町の西 8 m／裏山の沢 9 m', `両方向 10 本とも通る。走りは 9.3 m/s・最長 1.6 秒（約 14 m）、途中で 1.8 m 浮く。失敗しても切れ目の底（3.4 m）に降りるだけ`, `${sec('wr-south-e')} 秒（9.4 m の切れ目）`],
  ['17', '苔の斜面', '裏山の三段目（6.9 m）→ 山裾 → 東の潜り門 → 庭。長さ 16 m', '通る。すべったまま門をくぐって庭へ出る', `${sec('slope')} 秒（34 m）`],
  ['18', '灯籠の跳び石 ×3', '山門の楼 → 灯籠2つ → 鼓楼／五重塔の初層 → 灯籠 → 鼓楼。笠は 2.4 m 角・高さ 3.6 m', '通る。灯籠と鼓楼の間は戻りも跳べる（1.2 m 角の笠は行き過ぎ・横ずれで落ちた → 2.4 m 角に。4.2 m の笠は追手が来ない島になった → 3.6 m に）', `${sec('lanterns')} 秒／${sec('lantern-pagoda')} 秒`],
  ['19', '綱：奥の院 → 拝殿', '9.2 m → 8.0 m。長さ 43 m、東回廊と北東の庭の上を通る', '通る', `${sec('zip-oku')} 秒`],
  ['◆', 'フック点 ×8', '山門の楼・塔の初層の東・拝殿の正面・鐘楼・弁天堂・宝蔵・僧坊の棟・奥の院（届く距離 22 m）', '置いただけ（free-hook.js の対応が要る）', '—'],
];

const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>暁鐘の寺 マップ設計書</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@600;800&family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap" rel="stylesheet">
<style>
:root{--paper:#f3eee3;--card:#fbf8f1;--ink:#2b2622;--muted:#6f6557;--line:#d6ccb8;--accent:#9a3b28;--human:#0b7d77;--gim:#c2561a;--zomb:#7a4bb0;--bad:#b3261e;--warn:#9a5b00;--sheet:#faf6ee;--chip:#ebe3d2}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--paper:#191613;--card:#23201b;--ink:#efe7d8;--muted:#a99e8c;--line:#3d362d;--accent:#e0836a;--human:#4fc4bd;--gim:#f09a5c;--zomb:#b794e6;--bad:#ff8a80;--warn:#f0b24a;--chip:#2e2a24}}
:root[data-theme="dark"]{--paper:#191613;--card:#23201b;--ink:#efe7d8;--muted:#a99e8c;--line:#3d362d;--accent:#e0836a;--human:#4fc4bd;--gim:#f09a5c;--zomb:#b794e6;--bad:#ff8a80;--warn:#f0b24a;--chip:#2e2a24}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.75 "Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",sans-serif}
main{max-width:980px;margin:0 auto;padding:0 16px 80px}
h1,h2,h3{font-family:"Shippori Mincho","Hiragino Mincho ProN",serif;line-height:1.3;margin:0}
h1{font-size:clamp(38px,9vw,64px);font-weight:800;letter-spacing:.06em}
h2{font-size:26px;font-weight:800;margin:64px 0 6px;padding-top:14px;border-top:2px solid var(--ink);display:flex;gap:12px;align-items:baseline}
h2 .n{font:700 13px/1 "Zen Kaku Gothic New",sans-serif;color:var(--accent);letter-spacing:.12em}
h3{font-size:18px;font-weight:600;margin:30px 0 8px}
p{margin:8px 0}a{color:var(--accent)}
.lead{color:var(--muted);margin:0 0 14px}
header.title{padding:34px 0 8px;display:grid;gap:18px}
.en{font:500 13px/1 "Zen Kaku Gothic New",sans-serif;letter-spacing:.28em;color:var(--accent);text-transform:uppercase;margin-bottom:10px}
.block{display:grid;grid-template-columns:repeat(2,1fr);border:1.5px solid var(--ink);font-size:13.5px}
.block div{padding:7px 10px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.block div:nth-child(2n){border-right:0}.block div:nth-last-child(-n+2){border-bottom:0}
.block b{display:block;font-size:11px;font-weight:500;color:var(--muted);letter-spacing:.08em}
@media(min-width:720px){header.title{grid-template-columns:1fr 340px;align-items:end}}
nav.toc{position:sticky;top:0;z-index:5;background:var(--paper);border-bottom:1px solid var(--line);margin:0 -16px;padding:8px 16px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
nav.toc a{flex:none;font-size:13px;font-weight:500;color:var(--ink);text-decoration:none;background:var(--chip);padding:4px 11px;border-radius:99px}
.kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin:18px 0}
@media(min-width:720px){.kpis{grid-template-columns:repeat(4,1fr)}}
.kpi{background:var(--card);border:1px solid var(--line);padding:12px 14px;border-radius:6px}
.kpi .v{font:800 30px/1.1 "Shippori Mincho",serif;font-variant-numeric:tabular-nums}.kpi .v small{font:500 13px "Zen Kaku Gothic New",sans-serif;margin-left:3px;color:var(--muted)}
.kpi .l{font-size:12.5px;color:var(--muted);line-height:1.45;margin-top:5px}
figure.fig{margin:18px 0}
.sheet{background:var(--sheet);border:1px solid var(--line);border-radius:4px;overflow:auto;-webkit-overflow-scrolling:touch}
.sheet img,.sheet svg{display:block;width:100%;height:auto}
.sheet.zoomable{cursor:zoom-in}.sheet.zoomed{cursor:zoom-out}.sheet.zoomed img,.sheet.zoomed svg{width:260%;max-width:none}
@media(min-width:900px){.sheet.zoomed img,.sheet.zoomed svg{width:170%}}
figcaption{font-size:13px;color:var(--muted);margin-top:6px;line-height:1.55}
figcaption .no{font-weight:700;color:var(--accent);margin-right:8px}figcaption .hint{margin-left:8px;font-size:11.5px;border:1px solid var(--line);border-radius:99px;padding:1px 8px;white-space:nowrap}
.two{display:grid;gap:14px}@media(min-width:760px){.two{grid-template-columns:1fr 1fr}}
.tscroll{overflow-x:auto;margin:10px 0;border:1px solid var(--line);border-radius:6px;background:var(--card)}
table{border-collapse:collapse;width:100%;font-size:13.5px;line-height:1.5;font-variant-numeric:tabular-nums}
th,td{padding:7px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--line)}
thead th{font-size:12px;font-weight:700;color:var(--muted);white-space:nowrap;background:var(--chip)}
tbody th{font-weight:700;white-space:nowrap}tbody tr:last-child>*{border-bottom:0}
table.fit{min-width:0!important}table.fit th,table.fit td{padding:7px 8px;white-space:normal}table.fit tbody th{white-space:normal;font-weight:500}table.c3{min-width:520px}table.c4{min-width:560px}table.c5{min-width:680px}table.c3 td:last-child{min-width:12em}table.num td{white-space:nowrap}table.num tbody th{position:sticky;left:0;background:var(--card)}
td small,th small{color:var(--muted);font-weight:400}
.bad{color:var(--bad)}.warn{color:var(--warn);font-weight:700}.ok{color:var(--human);font-weight:700}
.tag{font-size:11px;background:var(--accent);color:var(--paper);padding:1px 6px;border-radius:3px;font-weight:700}
ul.tight{margin:8px 0;padding-left:1.25em}ul.tight li{margin:3px 0}
.legend{display:grid;grid-template-columns:1fr;gap:2px 18px;font-size:13.5px;margin:10px 0;padding:0;list-style:none}
@media(min-width:640px){.legend{grid-template-columns:1fr 1fr}}
.legend li{display:flex;gap:8px;align-items:baseline}.legend i{flex:none;width:22px;height:22px;border-radius:50%;font:700 12px/22px "Zen Kaku Gothic New",sans-serif;text-align:center;color:#fff;background:#4a4138}.legend i.g{background:#d9601a}
.toggles{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.toggles button,.viewbtn button{font:500 13px/1 "Zen Kaku Gothic New",sans-serif;color:var(--ink);background:var(--chip);border:1px solid var(--line);border-radius:99px;padding:7px 12px;cursor:pointer}
.toggles button[aria-pressed="true"],.viewbtn button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
#plan-sheet.hide-gim .lay-gim,#plan-sheet.hide-lab .lay-lab,#plan-sheet.hide-cut .lay-cut{display:none}
#viewer{position:relative;height:min(70vh,440px);background:var(--sheet);border:1px solid var(--line);border-radius:4px;overflow:hidden;touch-action:none}
#viewer canvas{display:block;width:100%;height:100%}
.viewbtn{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.shots{display:flex;gap:10px;overflow-x:auto;margin:14px -16px;padding:0 16px 6px;scroll-snap-type:x mandatory}
.shots figure{flex:none;width:min(84vw,460px);margin:0;scroll-snap-align:center}.shots img{display:block;width:100%;height:auto;border-radius:4px;border:1px solid var(--line)}
.note{background:var(--card);border-left:4px solid var(--accent);padding:10px 14px;margin:14px 0;font-size:14.5px;border-radius:0 6px 6px 0}
.note b{color:var(--accent)}
.keys{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--muted);margin:6px 0}.keys span::before{content:"";display:inline-block;width:18px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle;background:var(--c)}
ol.steps{list-style:none;padding:0;margin:12px 0;counter-reset:s}
ol.steps>li{counter-increment:s;border:1px solid var(--line);background:var(--card);border-radius:6px;padding:12px 14px 12px 56px;margin:8px 0;position:relative}
ol.steps>li::before{content:counter(s);position:absolute;left:14px;top:10px;font:800 26px/1 "Shippori Mincho",serif;color:var(--accent)}
ol.steps b.t{display:block;font-size:16px}ol.steps .f{font-size:12.5px;color:var(--muted);word-break:break-all}
details{border:1px solid var(--line);border-radius:6px;background:var(--card);margin:10px 0;padding:0 12px}summary{cursor:pointer;padding:10px 0;font-weight:700}
code{font:500 12.5px/1.4 ui-monospace,Menlo,monospace;background:var(--chip);padding:1px 5px;border-radius:3px}
footer{margin-top:60px;font-size:12.5px;color:var(--muted);border-top:1px solid var(--line);padding-top:14px}
</style>
</head>
<body>
<main>
<header class="title">
  <div><div class="en">${esc(M.english)} — map design sheet</div><h1>暁鐘の寺</h1><p class="lead" style="margin-top:10px">空中回廊 追跡 の3つめのマップ。雲海の上の山寺。まんなかに伽藍（回廊・五重塔・本堂・鐘楼）、西に切妻屋根と塀で庭を囲んだ僧坊町、東に岩と沢の裏山と奥の院。瓦の屋根の棟と、塀の上を走り、屋根から屋根へ跳び移って2分逃げる。</p></div>
  <div class="block"><div><b>図面</b>マップ設計書</div><div><b>版</b>${esc(M.version)}</div><div><b>日付</b>2026-12-02</div><div><b>広さ</b>${BW} × ${BN} m</div><div><b>状態</b>白箱が実ゲームで動く</div><div><b>箱の数</b>${M.solids.length}</div></div>
</header>
<nav class="toc" aria-label="目次"><a href="#v4">v4 役目のある屋根</a><a href="#roof">屋根と塀</a><a href="#compare">旧市街と比べる</a><a href="#solid">立体</a><a href="#plan">平面</a><a href="#section">断面と高さ</a><a href="#route">動線</a><a href="#gimmick">仕掛け</a><a href="#pagoda">五重塔</a><a href="#chase">追手</a><a href="#check">基準</a><a href="#change">変更点</a><a href="#look">見た目</a><a href="#steps">実装</a><a href="#handoff">構想図との照合</a><a href="#open">未決</a></nav>

<section class="kpis" aria-label="実測の要約">
  ${kpi(r1(ret.median), '秒', `地面のどこからでも高台へ戻れる時間の中央値（最長 ${r1(ret.max)} 秒、${ret.points} 点）`)}
  ${kpi(`${M.gables.length}`, '面', `切妻屋根（棟の上を走れる）。v2 は 0。上を走れる塀は 4 筋・のべ ${WALL_LEN} m と、池の渡廊 21 m。外形は ${BW}×${BN} m のまま`)}
  ${kpi(`${nSurv}/${nRuns}`, '回', `止まって撃つだけで2分生き残れた回数（ノーマル）。最長は${nLongest[1]}の ${nLongest[0]} 秒`)}
  ${kpi(`${jumpOk}/${jumpTries}`, '本', `跳び移り ${links.jumps.length} 種を、横の位置3 × 踏み切り3通り（塀の上は横1）で試した成功数`)}
</section>
<p>数字はすべて、この白箱を実ゲーム（物理・追跡AI・出現の決まりは今の公開版のまま）で動かして測ったもの。人の操作は機械の入力なので、手応えは未確認（<a href="#open">未決</a>）。</p>

<h2 id="v4"><span class="n">v4</span>屋根と塀に役目を持たせる</h2>
<p class="lead">v3 の設計図を ChatGPT に渡して描いてもらった絵 8 枚を見て、2つ直した。①絵にあって設計に無かった発想を、寸法に直して入れた。②「意味なく屋根が密集している所」をやめた。屋根と塀は、<b>上の道になる／跳ぶ先や受けになる／目印になる</b>のどれかがあるものだけ残す。</p>
<div class="shots">${REFS.map(([f, c]) => `<figure><img src="shot/${f}.jpg" alt="${esc(c)}" loading="lazy" width="1100" height="733"><figcaption>${c}。寸法は図面と合っていない（雰囲気と発想の参考）</figcaption></figure>`).join('')}</div>
<h3>絵から入れた形（実測）</h3>
<ul class="tight">
<li><b>池の渡廊</b>（絵：池を渡る屋根つきの廊下）。屋根の上を走る。下は鐘楼の石段の踊り場と池の底をくぐる。東経 52〜54.2・北緯 17.7〜38.8、高さ 3.5 m、長さ 21 m。北は池の北の門の屋根、南は弁天堂の北の軒につながる。池の北の塀 → 渡廊 → 弁天堂の棟 → 南回廊 <b>${sec('v4-roka')} 秒</b>（別の回は 5.79 秒。最後に南回廊へ 1.1 m 乗り上げる所で差が出る）。渡廊から鐘楼の石段へ飛び降りて鐘楼まで ${sec('v4-roka-bell')} 秒。</li>
<li><b>庫裏の庭と塀</b>（絵：塀で囲った庭と井戸）。納屋・浴室のあった南西の角。塀は東経 -14.5〜-13.3・北緯 12.4〜28.3、高さ 3.5 m。北は門 2.7 m を跳んで書院の下屋、南は渡り板で庫裏の下屋。書院の下屋 → 塀 16 m → 渡り板 → 庫裏の棟 ${sec('v4-garden')} 秒。僧坊町の一周 <b>${sec('v4-town-loop')} 秒</b>。</li>
<li><b>沢の岩</b>（絵：裏山の岩と滝）。東経 82.5〜85.5・北緯 18.7〜22.3、高さ 4.6 m（二段目と同じ）。二段目の南 → 岩 → 北を <b>${sec('v4-rock')} 秒</b>（2.7 m を2回跳ぶ）。これまで二段目は沢を渡れなかった。滝は東の塀の内側に落とす（見た目だけ）。</li>
<li><b>外周の角の櫓 ×4</b>（絵：塀の角の櫓）。3 m 角、塀より 3 m 高い。上には立てない目印。</li>
<li><b>雲海・朱の柱・土色の塀・灯り・つかめる物の黄黒の縞</b>は、<a href="#look">見た目と物語</a>に書いた（絵の工程）。</li>
</ul>
<div class="shots">${SHOTS4.map(([f, c]) => `<figure><img src="shot/${f}.jpg" alt="${esc(c)}" loading="lazy" width="1280" height="720"><figcaption>${c}</figcaption></figure>`).join('')}</div>
<h3>外した屋根・残した屋根</h3>
${table(['もの', '決めたこと', '理由'], [
  ['納屋（平らな屋根 10×11 m）', '外した', '町を埋めるための屋根で、通る理由が「庫裏へ渡る」だけだった。塀と渡り板で同じ道になる'],
  ['浴室と浴室の下屋', '外した', '僧坊から跳び移れたが、その先が納屋しかなかった'],
  ['南の路地の石段（→ 納屋）', '外した', '納屋が無くなった。庭の塀は 3.5 m で、追手は庭からも路地からもよじ登る'],
  ['茶所の下屋', '残した', '外して測ると、壁走り（書院 → 茶所）で行き過ぎたとき茶所の北へ落ちた。行き過ぎの受け'],
  ['庫裏', '残した', '経蔵（鳥居の着地先）と僧坊町をつなぐ。庭の塀の道の終点'],
  ['回廊の屋根の角（南東・北西など）', '残した', '通し検査の道は通っていないが、回廊を一周する輪の一部'],
])}
<p>僧坊町の切妻は 6 棟から 5 棟に、歩ける屋根の面は 約 ${Math.round(9.7 * (11 + 7 + 4))} ㎡ 減った。空いた所は庭（地面）で、屋根の並びにすき間ができる。</p>
<h3>入れなかった絵の発想</h3>
<ul class="tight">
<li><b>五重塔の屋根から屋根へ降りる。</b>上の層から下の層の屋根に降りるには、下の層が 1.5 m 以上広くないと走りながら乗れない（跳びの着地のばらつき）。4層ぶんで基壇が 21 m 角になり、塔が庭をふさぐ。東は大階段と綱、西は登廊、南北は階段が通っていて、張り出しを足せる面も無い。塔は今の「外を回る階段で登り、綱で降りる」のまま。各層の軒は絵の工程で、足場を変えない厚さ（0.3 m ほど）で付ける。これは寸法からの判断で、試作はしていない。</li>
<li><b>大屋根の下の小屋根（拝殿の裳階）。</b>向拝の屋根 4.6 m と拝殿の軒 8.0 m の間に、高さ 6.3 m・奥行 1.4 m・長さ 20 m の小屋根を付けて測った。動きは通った（池の塀から棟まで 3.1 秒）。しかし止まって撃つだけで2分生き残れた（ノーマル 種 12 個：まんなか 8/12、西の端 12/12）。追手は目の前の 1.7 m をよじ登る間に撃たれる。拝殿の西の台も 1/12 → 4/12 に悪くなった。外した。軒の高さの違いは、今ある 3.5 m（塀・下屋・庇）／4.6 m（軒）／6.1 m（棟）／8.0・9.2 m（本堂）のまま。</li>
<li><b>独立して並ぶ鳥居。</b>このマップの鳥居は、貫3本をつかんで渡る仕掛け。門として並べると貫に届かない。</li>
<li><b>池の中にたくさん立つ石柱。</b>向きの変わる跳び石は v2 で試して続かなかった。撞木の受け石2つと飛び石1つだけ。</li>
</ul>
<h3>足した所の、追手の圧（ノーマル・種 12 個）</h3>
${table(['場所', '追手1体が届くまで（6方向）', '止まって撃つだけで終了するまで'], ['roka', 'roka-s', 'wall-garden', 'gully-rock', 'kuri', 'garden'].filter(id => row(camp.n, id)).map(id => [nameOf(id), chaseCell(chase.n, id) + ' 秒', campCell(camp.n, id) + (survived(row(camp.n, id)) ? '' : ' 秒')]), 'fit')}

<h2 id="roof"><span class="n">v3</span>屋根と塀</h2>
<p class="lead">「お寺なのに三角屋根と塀がない」を直した。屋根を切妻にし（v4 の今は ${M.gables.length} 面）、庭に上を走れる塀を3筋通した（塔の院・池・池の北）。跳び移る距離（軒の高さとすき間）は v2 のまま、屋根の上に「棟」という上の道が増えた。</p>
${fig('roofs', '屋根と塀の図。濃い面が切妻屋根（白線が棟、数字は棟の高さ m）、赤茶が上を走る築地塀と門、黄が庇')}
<div class="shots">${SHOTS3.map(([f, c]) => `<figure><img src="shot/${f}.jpg" alt="${esc(c)}" loading="lazy" width="1280" height="720"><figcaption>${c}</figcaption></figure>`).join('')}</div>
<h3>切妻屋根の形</h3>
${fig('profile-gable', '切妻の断面（北緯 39）。軒の帯 → 瓦の段 → 棟。青緑の線は谷跳びの実測の軌跡')}
${table(['部位', '寸法', '理由と実測'], [
  ['軒の帯', '幅 1.0〜1.3 m。高さは v2 の屋根のまま（4.6 m ほか）', '跳ぶ・着く場所。高さを変えていないので、v2 で確かめた跳び移りがそのまま通る'],
  ['瓦の段', '1段の高さ 0.13〜0.15 m、奥行 0.2〜0.3 m（勾配 約 30°）', `滑らない。斜めに走っても速さは落ちない（17 m を ${sec('g-diag')} 秒）。軒から棟まで ${sec('g-up')} 秒`],
  ['棟', '幅 1.2 m の平らな帯。僧坊町・経蔵・宝蔵 6.1 m、拝殿・本殿 9.2 m、回廊 5.0 m、弁天堂 4.5 m', '建物の端から端まで走れる上の道。僧坊の棟は 20 m、拝殿の棟は 23 m'],
  ['妻（三角の壁）', '下屋 3.5 m から棟まで 2.6 m', '人も追手もよじ登れる。僧坊 ↔ 講堂は棟の端を 0.35 m ずつ張り出して、すき間 2.3 m。追手も棟から棟へ跳べる（外すと講堂の棟が安全になる。下の表）'],
  ['平らなまま残した所', '鼓楼・鐘楼・山門の楼・奥の院・下屋・五重塔の縁・拝殿の西 5 m', '鼓楼は太鼓の台、拝殿の西は綱の着地台。山門の楼は奥行 4.4 m で屋根の形にならない。奥の院は低い切妻にすると安全地帯になった（下の表）'],
  ['外周の塀', '8.6 m 以上（そばの棟 ＋3.4 m 以上）', '棟から跳んでも縁に手が届かない'],
])}
<p class="note"><b>なぜ段か</b>　この企画は「屋根を滑る足場」をやらないと決めている。足場は箱だけで作るので、斜めの面は作れない。そこで瓦の列をそのまま低い段にした（階段と同じ「歩いて上がれる」印つき）。見た目を本物の勾配にするのは絵の工程で、当たり判定は段のまま。</p>
<h3>屋根の動き（実測）</h3>
${table(['動き', '秒', '中身'], [
  ['軒 → 棟（まっすぐ）', sec('g-up'), '3.7 m を駆け上がる'], ['屋根を斜めに走る', sec('g-diag'), '17 m。平らな屋根と同じ速さ'], ['屋根の中ほどを棟と平行に走る', sec('g-along'), '18 m'],
  ['棟走り：僧坊 → 講堂', sec('g-ridge'), '棟 19 m → 2.3 m 跳ぶ → 棟 8 m'], ['谷跳び：僧坊の棟 → 書院の棟', sec('g-valley'), '棟 → 軒 → 路地 3.6 m を跳ぶ → 軒 → 棟。帰りも同じ秒数'],
  ['西回廊 → 僧坊 → 書院の棟', sec('wing-hop'), '路地2本を跳び、棟を1つ越える'], ['拝殿の棟', sec('g-hall'), '26 m'], ['壁走り：書院 → 茶所', sec('wr-wing'), '軒の帯から塀へ。中庭 8 m'],
], 'fit')}
<h3>塀の道</h3>
${fig('profile-wall', '塀の道の断面（北緯 22）。西回廊の切り欠き → 塔の院の塀 → 門 → 塀 → 鼓楼。青緑は実測の軌跡')}
${fig('wallroute', '庭の横断（塀の高さ）。西回廊の切り欠きから弁天堂まで、地面に降りない')}
${table(['もの', '位置と寸法', 'つなぐ所', '実測'], [
  ['塔の院の塀', '北緯 22・東経 9〜21 と 24〜29.2。高さ 3.5 m、笠の幅 1.4 m', '西回廊の切り欠き（3.4 m）→ 3 m → 塀 → 門 3 m（五重塔の大階段の正面）→ 塀 → 3.3 m → 鼓楼', `${sec('w-tower')} 秒`],
  ['池の塀', '東経 42・北緯 8〜24.5 と 28.5〜40。高さ 3.5 m', '山門の屋根の北東の角（1.1 m 下）→ 池の門 → 向拝の屋根（1.1 m 上）', `${sec('w-pond-n')} 秒`],
  ['池の門', '屋根 3.7 × 4 m、高さ 3.5 m', '鼓楼と池の塀を1枚の屋根でつなぐ。下は飛び石への通り道', '—'],
  ['池の北の塀', '北緯 39.5・東経 42.6〜52 と 55〜63。高さ 3.5 m', '池の塀の北の端 → 門の屋根（v4。ここから池の渡廊が南へ出る）→ 塀 → 3 m → 東回廊の切り欠き（3.4 m）', `${sec('w-loop')} 秒（鼓楼から鐘楼まで）`],
  ['池の梁', '幅 0.8 m・長さ 7.4 m、高さ 3.5 m', '池の塀 → 弁天堂。池の上の細い近道', `${sec('w-pond')} 秒（鼓楼から）`],
  ['庭の横断', '上の全部', '切り欠き → 塀 → 鼓楼 → 門 → 塀 → 梁 → 弁天堂', `<b>${sec('w-yard')} 秒</b>`],
  ['庇 ×2', '経蔵の東・宝蔵の西。高さ 3.5 m、奥行 1.6 m', '屋根から落ちたときの受け。1.1 m よじ登って屋根へ戻る', '—'],
  ['受け石 ×2', '撞木の下。高さ 0 m', '撞木を早く放しても池の底に落ちない。石づたいに鐘楼の石段へ戻る', `${sec('stone-back')} 秒`],
])}
<p>池のまわりは塀の高さで一周できる：鼓楼 → 池の門 → 池の塀 → 池の北の塀 → 東回廊 → 鐘楼 → 撞木 → 弁天堂 → 池の梁 → 池の塀。3.5 m の面からは、助走が 3.4 m あれば 3 m 先の 4.6 m の屋根へ跳び乗れる（実測 1.3 秒。すき間 2・2.5・3 m とも成功）。</p>
<p>塀の高さ 3.5 m は鼓楼・灯籠と同じ決まり。庭から人は登れず（検査 0/3）、追手は登れる。屋根（4.6 m）から落ちたときに乗れて、山門の屋根と向拝へは 1.1 m よじ登って戻れる。塀は跳ぶ向きに沿わせてある（直角の塀は着地できなかった）。</p>
<h3>試して入れなかった形（v3）</h3>
${table(['試した形', '結果', '決めたこと'], [
  ['跳ぶ向きに直角の塀（書院 → 中庭の塀）', '笠の奥行 1.4 m に降りられず、飛び越した', '塀は跳ぶ向きに沿わせる。中庭の塀はやめた'],
  ['綱で拝殿の棟へ着く', '時速 43 km で瓦の段に当たり、屋根を越えて北へ落ちた', '拝殿の西 5 m を平らな着地台に残した'],
  ['池の塀を岸の際に立てる', '池の底から庭へ上がれなくなった（0/3）', '1.4 m 内側へ。岸の細い道を残した'],
  ['回廊の棟を軒 ＋0.45 m', '角で 0.45 m の段差になり、歩いて越えられない（上限 0.42 m）', '＋0.4 m'],
  ['塔の院の門を東経 16〜19', '五重塔の大階段の正面を塀がふさいだ', '門を大階段の正面（21〜24）へ'],
  ['僧坊町の路地に塀', '幅 3.3 m の路地に入れると、地面の道が 1 m を切る', '入れない。僧坊町は屋根だけ'],
  ['奥の院を低い切妻（棟 ＋0.6 m）', '種 12 個で、止まって撃って 90 秒以上もつ回が 4 回（平らだと 0 回）', '平らのまま'],
  ['講堂の棟へ、僧坊の棟から追手が跳べない', '種 12 個で 60 秒以上が 4 回、中央値 52 秒', '棟の端を 0.35 m 張り出した（0 回・中央値 22 秒）'],
  ['渡り階段（拝殿の着地台 → 五重塔の三層）', '種 12 個で、入れても外しても三層の 60 秒以上は 0〜1 回', '外した。四層 → 拝殿の綱が「ほかに道がない所」でなくなる'],
  ['僧坊の東の石段（路地 → 東の軒）', '種 12 個で差が出ない', '外した。下から登れる所を増やさない'],
  ['軒の出 0.4 m（向かい合う軒のすき間を 2.5 m に）', '種 12 個で差が出ない', '外した。追手も路地を跳べると、人との差（人は跳ぶ・追手は降りて登る）が消える'],
  ['樽を池の北の塀の南に置く', '樽で飛ぶ道（拝殿へ）を塀がふさぐ', '樽を塀の北（東経 53.5・北緯 42.5）へ移した'],
])}

<h2 id="compare"><span class="n">00</span>旧市街と比べる</h2>
<p class="lead">「狭くないか／旧市街のパルクールが入っているか」を、旧市街を同じ物差し（実ゲームの経路の網。1 m 格子の点 ≒ 歩ける面積）で測って確かめ、v2 で直した。</p>
${table(['', '旧市街', '寺 v1', '寺 v2'], [
  ['外形（m）', CMP.old.size.replace(/ /g, ''), CMP.v1.size.replace(/ /g, ''), `<b>${BW}×${BN}</b>`],
  ['歩ける面（㎡）', CMP.old.nodes, CMP.v1.nodes, `<b>${CMP.v2.nodes}</b>`],
  ['平らな地面の割合', pct(CMP.old), `<span class="warn">${pct(CMP.v1)}</span>`, `<b>${pct(CMP.v2)}</b>`],
  ['3 m 以上の足場（㎡）', CMP.old.high, CMP.v1.high, `<b>${CMP.v2.high}</b>`],
  ['足場の数', CMP.old.plats, `<span class="warn">${CMP.v1.plats}</span>`, `<b>${CMP.v2.plats}</b>`],
  ['うち 12㎡ 以上', CMP.old.big, CMP.v1.big, `<b>${CMP.v2.big}</b>`],
], 'fit')}
<p><b>v3</b> は外形と足場の配置を変えていない（屋根の形を切妻にし、庭に塀を足した）。経路の点は ${NAVN ? NAVN.toLocaleString() : '—'} 点（v2 は 6,550。瓦の段と塀の上の分が増えた）。足場の数え方（同じ高さでつながった面を1つと数える）は、切妻だと段ごとに分かれてしまうので v3 では数えていない。</p>
<p>外形と歩ける面は旧市街なみになった。足場の数はまだ半分以下（旧市街は小さな台が多い）。平らな地面は 51% → ${pct(CMP.v2)}。</p>
<h3>旧市街の技が入っているか</h3>
${table(['技', '旧市街', '寺 v1', '寺 v2', '寺での形'], [
  ['壁走り', '5ルート', '<span class="warn">無し</span>', '<b>5区間</b>', '塀を走って屋根の長い切れ目・路地・沢を渡る（実ゲームで10本通過）'],
  ['坂すべり', '東の斜面', '<span class="warn">無し</span>', '<b>1本</b>', '裏山の苔の斜面 → 潜り門 → 庭'],
  ['鉄棒', '12本', '4本', '4本', '鳥居の貫3・撞木1（増やしていない）'],
  ['綱', '2本', '3本', '<b>4本</b>', '奥の院 → 拝殿（43 m）を追加'],
  ['はしご', '10本', '1本', '2本', '講堂の南面を追加'],
  ['フック点', '12', '6', '8', '僧坊の棟・奥の院を追加'],
  ['階段', '25本', '9本', '13本', '僧坊町に石段3本、裏山に百段を追加'],
  ['樽・跳ね台', '3・1', '3・1', '3・1', '大太鼓は未実装'],
  ['細い跳び石', 'あり', '飛び石2', '<b>＋灯籠3</b>', '山門の楼 → 鼓楼、五重塔 → 鼓楼'],
  ['屋根づたいの町', '西の街区', '<span class="warn">無し</span>', '<b>僧坊町</b>', '切妻の主屋（軒 4.6 m・棟 6.1 m）6棟と下屋 3.5 m が、3〜3.6 m の路地をはさんで並ぶ'],
  ['離れた屋根どうしの橋', '少ない', '<span class="warn">無し</span>', '<b>2本</b>', '登廊（僧坊 → 五重塔の三層）と渡り廊下（東回廊 → 裏山）'],
  ['よじ登りで稼ぐ段', '石段3つ', '少ない', '<b>裏山</b>', '2.3 m の石垣3段。人は1段 約1.2秒、追手は 約2.4秒'],
  ['窓破りダイブ・屋内', '窓1・扉5', '<span class="warn">無し</span>', '<span class="warn">無し</span>', '僧坊の障子へ跳び込む案。window-dive.js・indoor-access.js が旧市街専用なので未着手'],
  ['トンネルの打ち上げ', '塔のトンネル', '<span class="warn">無し</span>', '<span class="warn">無し</span>', '入れていない'],
])}
<p class="note"><b>遊び心地で直した点</b>　①回廊は 3.4 m の切り欠き8つの繰り返しだった → 3つを長い切れ目（6.5〜9.4 m）にして、塀を走って渡る。②走るだけの庭が半分だった → 参道に灯籠の跳び石、東西に潜り門4つ。③足場が大きく少なかった → 僧坊町と裏山で ${CMP.v1.plats} → ${CMP.v2.plats}。人の手で遊んだ手応えは未確認（<a href="#open">未決</a>）。</p>

<h2 id="solid"><span class="n">01</span>立体</h2>
<p class="lead">指で回す・2本指で拡大。箱は当たり判定そのまま（${M.solids.length} 個）。</p>
<div class="viewbtn" role="group" aria-label="視点"><button data-view="se" aria-pressed="true">南東から</button><button data-view="nw" aria-pressed="false">北西から</button><button data-view="top" aria-pressed="false">真上</button><button data-view="gate" aria-pressed="false">山門の楼から</button><button id="gimtoggle" aria-pressed="true">仕掛けを表示</button></div>
<div id="viewer" aria-label="お寺マップの立体模型"><noscript>立体表示には JavaScript が要ります。</noscript></div>
<div class="keys"><span style="--c:#d9601a">人だけの仕掛け（綱・貫・樽）</span><span style="--c:#0b7d77">フック点</span><span style="--c:#59606a">瓦の屋根＝立てる面</span><span style="--c:#b98d5e">木の床と階段</span></div>
<div class="two">${fig('iso-se', '立体図（南東の上から）。手前が山門、左奥が五重塔、右が雲の池と鐘楼')}${fig('iso-nw', '立体図（北西の上から）。本殿の背の塀と、五重塔の西面')}</div>
${SHOTS.length ? `<h3>実ゲームの画面（白箱）</h3><div class="shots">${SHOTS.map(([f, c]) => `<figure><img src="shot/${f}.jpg" alt="${esc(c)}" loading="lazy" width="1280" height="720"><figcaption>${c}</figcaption></figure>`).join('')}</div>` : ''}

<h2 id="plan"><span class="n">02</span>平面図</h2>
<p class="lead">北が上。色が濃いほど高い。数字の丸は下の表と対応。</p>
<div class="toggles" role="group" aria-label="図の重ね"><button data-lay="gim" aria-pressed="true">仕掛け</button><button data-lay="lab" aria-pressed="true">名前と高さ</button><button data-lay="cut" aria-pressed="true">断面の線</button></div>
<figure class="fig"><div class="sheet zoomable" id="plan-sheet" tabindex="0" role="button" aria-label="平面図を拡大・縮小">${planSvg}</div><figcaption><span class="no">図 ${++figNo}</span>平面図。外周は塀、その内側を回廊の屋根（軒 4.6 m・棟 5.0 m）が一周する。屋根の薄い色の所が切り欠き（底 3.4 m）<span class="hint">タップで拡大</span></figcaption></figure>
<h3>歩いて上がれる所（だれでも）</h3>
<ul class="legend"><li><i>1</i>五重塔の大階段（庭 → 初層 4.6 m）</li><li><i>2</i>山門の東の階段（庭 → 南回廊）</li><li><i>3</i>鐘楼の石段（庭 → 飛び石 → 踊り場 → 鐘楼）</li><li><i>4</i>本堂の裏の階段（庭 → 北回廊）</li><li><i>5</i>本殿の石段 ×2（北回廊 → 本殿 8.0 m）</li><li><i>6</i>池の底のはしご（→ 弁天堂）</li></ul>
<h3>人だけの仕掛け</h3>
<ul class="legend"><li><i class="g">7</i>鳥居の貫 ×3（庭 → 経蔵の屋根）</li><li><i class="g">8</i>撞木（鐘楼 → 弁天堂）</li><li><i class="g">9</i>綱：四層 → 拝殿</li><li><i class="g">10</i>綱：三層 → 鼓楼</li><li><i class="g">11</i>綱：拝殿 → 鐘楼</li><li><i class="g">12</i>樽 ×3（参道・鼓楼の西 → 鼓楼／本堂の東 → 拝殿）</li><li><i class="g">13</i>大太鼓（鼓楼 → 拝殿。未実装）</li><li><i class="g">14</i>幟の綱（北東の庭 → 宝蔵。未実装）</li><li><i class="g">15</i>二層 → 西回廊の大跳び</li><li><i class="g">16</i>壁走り ×5区間（塀の面）</li><li><i class="g">17</i>苔の斜面（すべり）</li><li><i class="g">18</i>灯籠の跳び石 ×3</li><li><i class="g">19</i>綱：奥の院 → 拝殿</li></ul>
<h3>v2 で足した道（だれでも）</h3>
<ul class="legend"><li><i>20</i>僧坊町の石段 ×2（→ 書院の下屋 3.5 m／→ 茶所 4.6 m）</li><li><i>21</i>百段（山裾 → 裏山の三段目 6.9 m）</li><li><i>22</i>講堂のはしご</li><li><i>23</i>潜り門 ×4（回廊の下を抜ける。西2・東2）</li><li><i>24</i>渡り廊下（東回廊 → 裏山の二段目）</li><li><i>25</i>登廊（僧坊の棟 6.1 m → 五重塔の三層 10.6 m）</li></ul>
<h3>v3 で足した道</h3>
<ul class="legend"><li><i>30</i>塔の院の塀と門（西回廊の切り欠き → 鼓楼）</li><li><i>31</i>池の塀・池の門・池の北の塀（山門の屋根 → 鼓楼 → 向拝 → 東回廊の切り欠き）</li><li><i>32</i>池の梁（池の塀 → 弁天堂、幅 0.8 m）</li><li><i>33</i>庇 ×2（経蔵・宝蔵）</li><li><i>34</i>撞木の受け石 ×2</li></ul>
<h3>v4 で足した道</h3>
<ul class="legend"><li><i>35</i>庫裏の庭の塀と渡り板（書院の下屋 → 庫裏の下屋）</li><li><i>36</i>池の渡廊（池の北の門 → 弁天堂、屋根の上 21 m）</li><li><i>37</i>沢の岩（裏山の二段目で沢を渡る）</li></ul>
<p>地面から屋根へ上がる道は、階段7本（1〜4・20×2・21）、はしご2本、裏山の石垣、人だけの仕掛け（7・12×3・14）。「登れてはいけない所」のよじ登り検査 ${mustFail.length} か所（庭 → 屋根・鼓楼・弁天堂・向拝、屋根 → 塀 など）は、すべて登れなかった。追手だけは、回廊の切れ目の底（3.4 m）と、鼓楼・弁天堂・塀・庇・僧坊町の下屋（3.5 m）へよじ登ってくる。</p>

<h3>寸法</h3>
${fig('dims', '寸法図（単位 m）。外周の数字は回廊の屋根の割り付けで、橙の 3.4 が切り欠き。建物は 東西 × 南北 と上面の高さ。橙の線は人が跳ぶ・振るすき間')}
<h2 id="section"><span class="n">03</span>断面と高さの決まり</h2>
${fig('section-a', '断面 A–A′（西 → 東）。西回廊、五重塔の南面、鼓楼、雲の池と飛び石、鐘楼、東回廊。青緑の線は実測の走り')}
${fig('section-b', '断面 B–B′（南 → 北）。山門の楼、参道の樽、鼓楼と大太鼓、向拝、拝殿・石の間・本殿、背の塀')}
<h3>高さ（なぜその数字か）</h3>
${table(['高さ', '場所', '理由と実測'], heightRows)}
<h3>幅と段</h3>
${table(['寸法', '場所', '理由と実測'], widthRows)}
<p class="note"><b>元になる数字</b>　人：走り 6 m/s（瓦の段の上でも同じ）、平らな跳び 4.3 m、3.5 m の面から助走 3.4 m で 3 m 先の 4.6 m の屋根へ跳び乗れる、助走つきでつかめる高さ 約 3.2 m（3.3 m は届かない）。追手：よじ登り 3.6 m まで、跳び移りは経路の点の間 4.3 m・高さの差 1.2 m まで、撃ち落とされて 4.5 m 落ちると即死。</p>

<h2 id="route"><span class="n">04</span>動線</h2>
${fig('routes', '動線の全体。太い灰色＝屋根の上の道（回廊の一周・僧坊町・裏山の段）、赤茶＝塀の上の道、白丸＝人が跳ぶ切れ目、橙の両矢印＝壁走り、橙の線＝人だけの仕掛け（綱・貫・樽・灯籠・すべり坂）、黒い矢印＝階段、青緑の点線＝よじ登り・人だけの跳び')}
${cross ? `<h3>東西の横断（端から端まで屋根づたい）</h3>
<p>書院の棟 → 僧坊の棟 → 西回廊 → 五重塔の初層 → 灯籠 → 鼓楼 → 池の門 → 池の塀 → 池の北の塀 → 東回廊の切り欠き → 東回廊 → 渡り廊下 → 裏山の三段目。<b>地面に一度も降りない</b>（v2 は鼓楼の先で庭に降りた）。跳び 9 回、${cross.seconds} 秒。</p>
${fig('cross', `東西の横断の実測の軌跡（${cross.seconds} 秒、21/21 点）`)}
${fig('cross-height', '横断の高さの推移。棟の 6.1 m から始まり、庭の上は塀の高さ（3.5 m）を走る。0 m まで降りる所は無い', { zoom: false })}` : ''}
<h3>伽藍の一周（まんなかの建物を1本で）</h3>
<p>庭 → 鳥居 → 経蔵 → 西回廊 → 五重塔を回って四層 → 綱 → 拝殿 → 綱 → 鐘楼 → 撞木 → 弁天堂 → 南回廊 → 山門の楼。途中で庭に降りない。</p>
${fig('tour', `大回りの実測の軌跡（${tour.seconds} 秒）。橙の区間が仕掛けの上`)}
${fig('tour-height', '大回りの高さの推移。塔で 13.6 m まで上がり、綱2本で一気に下る', { zoom: false })}
<h3>区間ごとの秒数</h3>
${table(['区間', '実測', '使えるのは'], traceRows)}
${fig('return-map', `庭と池の底の各点から、いちばん近い上がり口を使って高台へ戻るまでの秒数。濃い緑 3 秒以内、黄緑 5 秒以内、黄 5 秒超。中央値 ${r1(ret.median)} 秒・9割が ${r1(ret.p90)} 秒以内・最長 ${r1(ret.max)} 秒（北東の庭）`)}

<h2 id="gimmick"><span class="n">05</span>仕掛け</h2>
<p class="lead">綱・貫・樽は「ほかに近い道がない所」だけに置いた。横顔の線は実測の軌跡。</p>
${table(['図', '仕掛け', 'どこからどこへ', '成功', '実測'], gimRows)}
${fig('moves', 'v2 で足した技の横顔（実測）。壁走りは塀の面で 1.8 m 浮き、約 14 m 進んで屋根に戻る')}
<div class="two">${fig('profile-torii', '鳥居の貫3本の横顔。跳ぶ → つかむ → 離すを3回で、庭から 4.6 m の屋根へ')}${fig('profile-shumoku', '撞木の横顔。鐘楼で跳んでつかみ、雲の池の上で離して弁天堂へ')}</div>
<div class="two">${fig('profile-zips', '綱3本の横顔。終点の約 2.7 m 先に着地するので、その分手前で止めてある')}${fig('profile-notch', '回廊の切り欠き。人は 3.4 m を跳ぶ。追手は底（3.4 m）へ降りて 1.2 m 登り直す')}</div>

<h2 id="pagoda"><span class="n">06</span>五重塔</h2>
<p class="lead">胴のまわりを回廊が4層。外側の半分が次の層への階段、内側の半分が平らな通路。</p>
${fig('pagoda-tiers', '五重塔の各層の平面。東面の大階段で初層へ、北 → 西 → 南の順に階段で四層まで')}
<ul class="tight">
<li>庭 → 四層：${sec('pagoda')} 秒（階段4本、はしご無し）。追手1体は ${chaseCell(chase.n, 'pagoda4')} 秒で四層まで来る（ノーマル、庭と回廊の4か所から）。</li>
<li>出口：初層は西回廊へ 3.0 m の跳び移り（追手も跳ぶ）。二層は西回廊へ大跳び（人だけ、${sec('pagoda-jump')} 秒）。三層は綱で鼓楼と、登廊で僧坊の棟。四層は綱で拝殿。</li>
<li>屋根（17 m）には立てない。四層の頭上は 3.0 m。</li>
</ul>

<h2 id="chase"><span class="n">07</span>追手</h2>
<p class="lead">3つの検査。①追手1体を庭・回廊から向かわせて届くまで ②通常の出現で最初の追手が触れるまで ③止まって自動で撃つだけで終了するまで（上限 2 分）。</p>
${table(['場所', '①追手1体<small>（ノーマル・秒）</small>', '②最初の追手<small>ノーマル×12</small>', '②ハード<small>×3</small>', '②イージー<small>×3</small>', '③止まって撃つ<small>ノーマル×${camp.n ? camp.n.rows[0].runs.length : 6}</small>', '③ハード<small>×3</small>', '③イージー<small>×3</small>'], spotRows, 'num')}
<ul class="tight">
<li><b>届かない場所は無い</b>：①は全部の場所 × 6方向（庭2・回廊2・僧坊町・山裾）で届いた。</li>
<li><b>${nSurv + hSurv ? 'ノーマル・ハードで2分生き残れる場所（残り）' : 'ノーマル・ハードで2分生き残れる場所は無い'}</b>：ノーマル ${nSurv}/${nRuns}、ハード ${hSurv}/${hRuns}。旧市街でいちばん長い「塔の上の西端」は 66〜118 秒（ノーマル）。</li>
<li><b>イージーは残る</b>：${eSafe.length ? eSafe.join('、') : '無し'}。同じ測り方で、旧市街の開始位置は 31〜72 秒、渓谷は 52〜81 秒で終了する（<a href="#open">未決 2</a>）。</li>
</ul>
<h3>止まって撃つ検査は、種を変えて測り直した</h3>
<p>v2 の「2分生存 0」は、種 11〜66 の6個に合わせて直し続けた結果だった。同じ6個だけで比べると v2 が有利になるので、新しい種6個（201〜206）でも測った。数字は「2分生存の回数／回数」。</p>
${table(['版', '種 11〜66', '種 201〜206'], [
  ['v2（平らな屋根）', V2A ? seedCell(bySeeds(V2A, OLD)) : '—', V2B ? seedCell(bySeeds(V2B, NEW.length ? NEW : [201, 202, 203, 204, 205, 206])) : '—'],
  ['v3（この版。切妻と塀）', seedCell(bySeeds(camp.n, OLD)), seedCell(bySeeds(camp.n, NEW))],
], 'fit')}
<p class="note">v2 の新しい種は、v2 と共通の 31 か所。途中の v3（渡り階段・石段・軒の出を入れていた版）は、新しい種で 0/186、もとの種で 2/252 だった。足した部品が効いているかは、種 12 個で「入れた版」と「外した版」を比べて決めた（<a href="#roof">屋根と塀</a>の「試して入れなかった形」）。</p>
<h3>開始位置</h3>
<p>基準は「最初の追手が 4.5〜12 秒」。ノーマルの乱数12通りで測った。</p>
${table(['開始位置', '最初の追手', '4.5〜12 秒の回', 'イージーで止まって撃つ'], startRows)}
${(() => { const out = ['hall', 'gate', 'sutra'].map(id => { const r = row(arr.n, id); if (!r) return null; const late = r.times.filter(x => x == null || x > 12).length; return `${r.name}（${span(r.times)} 秒、12 回中 ${late} 回が 12 秒超）`; }).filter(Boolean); return `<p>開始位置にしなかった屋根：${out.join('、')}。伽藍の外には1か所ずつ置いた（僧坊の棟・裏山の三段目）。既定は五重塔の初層のまま（v1 から）。切妻の上から始めるなら僧坊の棟が候補：正面に五重塔、北へ 2 m で登廊、東は路地を跳んで西回廊、西は谷跳びで書院、南は棟を 10 m 走って下屋。</p>`; })()}
<h3>出現の決まりから分かった、このマップの作り方</h3>
<ul class="tight">
<li>出現の候補は、自分から水平に 22 m 以上離れた点に出る（実測 21.8〜59 m）。</li>
<li>その点から自分までの追手の道のり（費用）が 60 以下、かつ「直線距離 × 1.6 ＋ 8」以下の点だけが採用される。費用は、歩き＝長さ、よじ登り 3.4 m ＝約 16、はしご＝秒 × 6。</li>
<li>だから、歩いて上がる道が遠回りな高台には通常の出現が来ない。五重塔の四層に立つと候補 276 点すべてが不採用だった（v1 で計測）。</li>
<li>このマップの決まりにした：4.6 m の屋根は近くに階段か切り欠きを置く／島は 3.5 m にして追手がよじ登れるようにする／10 m を超える所は「待ち伏せ」の追手（約 20 秒ごと）だけになると知ったうえで置く。</li>
</ul>

<h2 id="check"><span class="n">08</span>設計の基準と結果</h2>
${table(['基準', '結果', '根拠'], [
  ['その物があると次の行動が広がるか', '<span class="ok">○</span>', 'すべての足場に出口が2つ以上（下の表）。置いただけの飾りは無い'],
  ['下から登れる所は最小限', '<span class="ok">○</span>', `庭 → 屋根は階段4本と人だけの仕掛け6つ（僧坊町は石段3本、裏山は百段と石垣）。塀と庇（3.5 m）は庭から人は登れない。登れてはいけない ${mustFail.length} か所は、助走を変えても登れなかった`],
  ['高台の追手は撃ち落とせる', '<span class="ok">○</span>', '屋根は 4.6 m 以上＝落ちた追手は即死。鼓楼・弁天堂・塀・庇（3.5 m）は落ちても生きる'],
  ['行き止まりを作らない', '<span class="ok">○</span>', '大回り 28/28 点。向拝は拝殿へは戻れない（3.4 m）が、池の塀へ降りられ、塀からは 1.1 m よじ登って戻れる'],
  ['屋根を滑る足場にしない', '<span class="ok">○</span>', '切妻は瓦の段（平らな箱の列）で、滑る面は無い。苔の斜面だけが滑る坂'],
  ['綱・貫は、ほかに道がない所だけ', '<span class="ok">○</span>', '鳥居：経蔵へのほかの道は、塔の階段から西回廊を回る遠回りだけ。綱：歩きだと塔の階段を4本下る。撞木：歩きだと石段を下りて池の底からはしご'],
  ['外へ落ちない', '<span class="ok">○</span>', '外周の塀。屋根・楼・本殿・階段の途中から外へ跳ぶ検査で落下 0'],
  ['開始位置は最初の追手が 4.5〜12 秒', startBad.length ? '<span class="warn">△</span>' : '<span class="ok">○</span>', `${M.starts.length} か所のうち ${M.starts.length - startBad.length} か所が 12 回とも範囲内${startBad.length ? '。外れた回がある：' + startBad.join('、') : ''}。拝殿・山門の楼・経蔵は外した`],
  ['止まって撃つだけで既存より長く持たない', (nSurv ? `<span class="warn">△</span> ノーマル（2分生存 ${nSurv}/${nRuns}）<br>` : '<span class="ok">○</span> ノーマル<br>') + (hSurv ? `<span class="warn">△</span> ハード（${hSurv}/${hRuns}）<br>` : '<span class="ok">○</span> ハード<br>') + '<span class="warn">△</span> イージー', `ノーマル最長 ${nLongest[0]} 秒（${nLongest[1]}）、ハード最長 ${hLongest[0]} 秒（${hLongest[1]}）。旧市街の最長は 118 秒`],
  ['黄・橙は目印だけ', '<span class="ok">○</span>（方針）', '橙は貫・撞木・綱・樽・太鼓の縁だけ。柱と鳥居は赤茶。白箱なので見た目は未着手'],
])}
<h3>各足場の出口</h3>
${table(['足場', '高さ', '出口'], [
  ['山門の楼', '7.0', '南回廊の西・東へ降りる／灯籠へ跳ぶ／庭へ飛び降りる'], ['山門の屋根', '4.6', '石段で庭／池の塀へ降りる（1.1 m 下）／南回廊'], ['経蔵', '軒 4.6・棟 6.1', '西回廊／塀を走って南回廊／庇（3.5 m）／庭'],
  ['五重塔 初層', '4.6', '西回廊へ跳ぶ／大階段で庭／階段で二層／灯籠へ跳ぶ'], ['五重塔 二層', '7.6', '西回廊へ大跳び／階段で初層・三層'], ['五重塔 三層', '10.6', '綱で鼓楼／登廊で僧坊の棟／階段で二層・四層'], ['五重塔 四層', '13.6', '綱で拝殿／階段で三層／飛び降りる'],
  ['拝殿', '軒 8.0・棟 9.2', '綱で鐘楼／石の間を越えて本殿／向拝へ降りる／庭'], ['本殿', '軒 8.0・棟 9.2', '石段2本で北回廊／拝殿'], ['向拝', '4.6', '池の塀へ降りる（1.1 m 下）／庭へ降りる'],
  ['鐘楼', '4.6', '撞木で弁天堂／石段で飛び石・庭／東回廊の北・南'], ['弁天堂', '軒 3.5・棟 4.5', '南回廊へ跳ぶ（1.1 m 上）／池の梁で池の塀／池の渡廊で北の門／池の底／庭'],
  ['鼓楼', '3.5', '池の門から池の塀（北・南）／塔の院の塀へ跳ぶ／灯籠へ跳ぶ／庭へ飛び降りる／大太鼓で拝殿（未実装）'],
  ['塔の院の塀', '3.5', '西回廊の切り欠きへ跳ぶ／門を跳ぶ／鼓楼へ跳ぶ／庭'], ['池の塀', '3.5', '山門の屋根へ登る／池の門／池の梁で弁天堂／向拝へ登る／池の北の塀'], ['池の北の塀', '3.5', '池の塀／門の屋根から池の渡廊／東回廊の切り欠きへ跳ぶ／庭'], ['池の渡廊', '3.5', '北は門の屋根と池の北の塀（東・西）／南は弁天堂／鐘楼の石段へ飛び降りる／池の底'],
  ['宝蔵', '軒 4.6・棟 6.1', '塀を走って北回廊／東回廊／庇（3.5 m）／庭'],
  ['僧坊', '軒 4.6・棟 6.1', '棟を跳んで講堂／登廊で五重塔の三層／西回廊へ跳ぶ／谷跳びで書院／南の下屋から庫裏の下屋へ跳ぶ'], ['書院', '軒 4.6・棟 6.1', '塀を走って茶所／谷跳びで僧坊／下屋から石段／下屋から門を跳んで庭の塀'], ['庫裏の庭の塀', '3.5', '北は門を跳んで書院の下屋／南は渡り板で庫裏の下屋／庭か路地へ降りる'], ['庫裏', '軒 4.6・棟 6.1', '下屋から僧坊の下屋へ跳ぶ／渡り板で庭の塀／下屋から西回廊へ跳ぶ'], ['講堂', '軒 4.6・棟 6.1', '棟を跳んで僧坊／はしご／北の下屋'],
  ['裏山の二段目', '4.6', '渡り廊下で東回廊／石垣を登って三段目／一段目へ降りる／苔の斜面／沢の岩を跳んで南へ'], ['裏山の三段目', '6.9', '塀を走って沢を渡る／百段／苔の斜面／奥の院'], ['奥の院', '9.2', '綱で拝殿／三段目へ降りる'], ['参道の灯籠', '3.6', '次の灯籠・鼓楼へ跳ぶ／庭'],
])}

<h2 id="change"><span class="n">09</span>前の案からの変更</h2>
<h3>v3 → v4（役目のある屋根だけ残す）</h3>
${table(['v3', 'v4', '理由（実測）'], [
  ['僧坊町の南西は納屋・浴室', '庫裏の庭と塀・井戸', `屋根が並ぶだけで通る理由が薄かった。塀の道で町を一周できる（${sec('v4-town-loop')} 秒）`],
  ['池を渡るのは幅 0.8 m の梁だけ', '池の渡廊（屋根 2.2 × 21 m）', `池のまんなかを南北に渡る。北の門 → 弁天堂 → 南回廊 5.8〜${sec('v4-roka')} 秒`],
  ['池の北の塀の門は 3 m を跳ぶ', '門の屋根でつながる', '渡廊の北の入口にした'],
  ['裏山の二段目は沢を渡れない', '沢の岩（2.7 m を2回跳ぶ）', `${sec('v4-rock')} 秒。三段目の壁走りと別の高さの道`],
  ['池の底のはしごは弁天堂の北面のまんなか', '北面の西寄り（東経 51）', '渡廊の屋根が真上に来るため'],
  ['外周は高い壁だけ', '角に櫓 ×4', '向きの目印'],
])}
<h3>v2 → v3（屋根と塀を主役に）</h3>
${table(['v2', 'v3', '理由（実測）'], [
  ['屋根はすべて平ら', `切妻 ${M.gables.length} 面（軒の帯 ＋ 瓦の段 ＋ 棟）`, 'お寺の形に見えなかった。段にすれば滑らず、斜めに走っても速さは同じ'],
  ['僧坊は 4.6 m と高屋根 5.8 m の2段', '1棟の切妻（軒 4.6 m・棟 6.1 m・長さ 20 m）', '棟が町のいちばん長い上の道になる'],
  ['庭は灯籠3つと鼓楼だけ', '塔の院の塀・池の塀・池の門・池の梁', `庭を 3.5 m の高さで横断できる（${sec('w-yard')} 秒）。落ちたときの受けにもなる`],
  ['登廊は僧坊の高屋根（5.8 m）から', '僧坊の棟（6.1 m）から。長さ 14.6 m', '高屋根をやめたので付け替えた'],
  [`開始位置 9 か所`, `${M.starts.length} か所。経蔵を外した`, (() => { const r = row(arr.n, 'sutra'); return r ? `経蔵を切妻にすると、棟の上では最初の追手が ${span(r.times)} 秒（12 回中 ${r.times.filter(x => x == null || x > 12).length} 回が 12 秒超）` : '経蔵の棟は最初の追手が 12 秒を超える回がある'; })()],
  ['外周の塀 8.0 m', '8.6 m（棟の脇は 10〜13.4 m）', '棟（5.0〜9.8 m）から 3.4 m 以上にする'],
  ['拝殿の屋根ぜんぶが綱の着地', '西 5 m だけ平らな着地台', '棟の段に綱の速さで当たると屋根を越えて落ちた'],
  ['撞木を外すと池の底', '受け石2つ（0 m）', '石づたいに鐘楼の石段へ戻ってやり直せる'],
])}
<h3>v1 → v2（旧市街と比べて直した）</h3>
${table(['v1', 'v2', '理由（実測）'], [
  ['外形 68 × 60 m', `${BW} × ${BN} m。西に僧坊町、東に裏山と奥の院`, '旧市街（130 × 60 m）の半分だった'],
  ['回廊の切り欠き 3.4 m × 8', '3.4 m × 5 ＋ 長い切れ目 × 3（塀を走って渡る）', '同じ跳びの繰り返しだった。壁走りは 9.3 m/s で約 14 m 進む'],
  ['外周の塀が回廊のすぐ外', '回廊の西と東は別院に開く。潜り門4つで地面もつながる', '塀の内側だけで完結して、回り道が1本しかなかった'],
  ['庭は何も無い 2,100 ㎡', '参道に灯籠の跳び石3つ（山門の楼・五重塔 → 鼓楼）', `旧市街は 600 ㎡ の屋上でも溝を掘って割っている`],
  ['足場 39', `${CMP.v2.plats}`, '屋根づたいに選べる行き先が少なかった'],
  ['五重塔の三層・四層へは、らせんの階段だけ', '登廊（長さ 11 m の階段橋）で僧坊の高屋根とつなぐ', `通常の追手の出現が届かず待ち伏せだけだった（最初の追手 20〜28 秒、止まって撃つとノーマル最長 120 秒）→ 最初の追手 三層 ${span(row(arr.n, 'pagoda3')?.times || [])} 秒・四層 ${span(row(arr.n, 'pagoda4')?.times || [])} 秒、止まって撃つ 三層 ${span(row(camp.n, 'pagoda3')?.runs.map(x => x.t) || [])} 秒・四層 ${span(row(camp.n, 'pagoda4')?.runs.map(x => x.t) || [])} 秒`],
  ['開始位置 8 か所（伽藍だけ）', `${M.starts.length} か所。拝殿と山門の楼を外し、僧坊の高屋根と裏山の三段目を足した`, '広げたあとの最初の追手の秒数で選び直した'],
  ['塀の高さ 8 m 一律', '足場 ＋ 3.4 m 以上（西 10 m、東 13 m）。壁走りの区間は走る人の頭上にさらに 1.6 m', '5.8 m の屋根の脇の 8 m の塀は越えられた。低い塀は壁走りが途中で切れた'],
])}
<h3>最初の図 → v1</h3>
<p class="lead">11/30 の図（1枚目の平面と断面）を実ゲームで動かして、数字が合わなかった所を直した。</p>
${table(['前の案', '今の形', '変えた理由（実測）'], [
  ['回廊の屋根 4.0 m', '4.6 m', '撃ち落とした追手が即死する 4.5 m 以上にそろえた'],
  ['一周つながった屋根', '8か所の切り欠き（幅 3.4 m・底 3.4 m）', '人は跳べて追手は降りて登り直す＝回廊を走るだけで差がつく。底は追手の入口になる'],
  ['外側は細い縁', '外周の塀（屋根より 3.4 m 高い）', '幅 2 m の縁は外へ跳んだ人を受け止められずライフが減った。2.2 m の手すりは助走で越えられた'],
  ['鳥居の上に飛び乗る', '貫（横木）につかまって3連で振る', `庭から屋根へ ${sec('torii')} 秒。${barRate('鳥居の連続スイング')} で成功`],
  ['撞木は鐘楼の中', '鐘楼の角から弁天堂へ斜めに振る', '進入が鐘楼の柱に当たったので、位置と向きを変えた'],
  ['五重塔は中のはしご', '外側を回る階段（1層 3.0 m）', 'はしごだけだと追手が来ず、四層で2分生き残れた'],
  ['本堂は屋根1枚', '拝殿 8.0 ／石の間 6.2 ／本殿 8.0、北回廊から石段2本', '屋根1枚だと歩いて上がる道がなく、最初の追手まで約 50 秒かかった'],
  ['（無し）', '鼓楼と大太鼓、経蔵、宝蔵、弁天堂', '庭のまんなか・四隅・池に「次の行き先」を置いた'],
  ['鼓楼・弁天堂 4.6 m', '3.5 m', '4.6 m は追手が登れず島になった。弁天堂は最初の追手が 22 秒（ノーマル）・53 秒以上（イージー）→ 3.5 m で ' + span(row(arr.n, 'benten')?.times || []) + ' 秒'],
  ['池は水', '雲の池（深さ 1.8 m の歩ける底）', '水の物理が無い。落ちたらよじ登るか、はしごで弁天堂へ'],
  ['山門は通り抜け', '閉じた門。上が楼（7.0 m）', '外へ出る道を無くした'],
  ['追手は墓地と山門前から', '決めない', '出現はゲーム側の決まり（上の「出現の決まり」）で場所が決まる'],
  ['開始は山門の楼', '五重塔の初層（v1 から変えていない）', '山門の楼は最初の追手が 12 秒を超える回が多い。v3 の初層は ' + span(row(arr.n, 'pagoda1')?.times || []) + ' 秒、僧坊の棟は ' + span(row(arr.n, 'sobo-top')?.times || []) + ' 秒'],
])}

<h3>試して入れなかった形</h3>
${table(['形', '実測', '判断'], [
  ['五重塔をはしごで登る', '四層に通常の追手が1体も来ず、止まって撃つだけで2分生き残れた', '階段に変えた'],
  ['本堂の屋根を1枚にする', '最初の追手まで約 50 秒', '拝殿・石の間・本殿に分け、北回廊から石段を付けた'],
  ['外周を幅 2 m の縁で受ける／2.2 m の手すり', '外へ跳ぶと縁を越えて落下、手すりは助走で越えた', '屋根より 3.4 m 高い塀にした'],
  ['鼓楼・弁天堂を 4.6 m にする', '追手が登れない島になった', '3.5 m にした'],
  ['四層を東の見晴らし台（3 × 12 m）だけに縮める', `止まって撃つ：${span(t4East)} 秒（ノーマル ${t4East.length} 回）。一周の縁のままだと ${span(t4('t4B-n12'))} 秒`, '効かないので一周の縁のまま'],
  ['塔の南に樽（庭 → 初層）', '上の層の縁に頭が当たって届かない。隣に大階段がある', '置かない'],
  ['綱を五重塔から山門の楼へ', '終点の約 2.7 m 先に着地して楼を行き過ぎる', '行き先を鼓楼に変えた'],
  ['山門の楼を開始位置にする', '最初の追手が 12 回中 5 回で 12 秒超', '開始位置から外した'],
])}
<h2 id="look"><span class="n">10</span>見た目と物語</h2>
<ul class="tight">
<li><b>世界</b>：雲海の上の山寺。外周の塀の外は霧と山並みで、塀が高い理由が絵として成り立つ。朝焼けの空は紫 → 桃 → 橙。</li>
<li><b>物語</b>：寺の夜番が、夜明けまでの2分を逃げ切る。30 秒ごとの鐘は鐘楼から鳴らす。鐘楼は東なので、朝日は鐘楼と裏山の向こうから差す。</li>
<li><b>素材</b>（v4：参考の絵に合わせて変えた）：屋根＝青みのある濃い灰の瓦、塀と壁＝土色、柱・鳥居・欄干＝朱、基壇・石垣・石段＝灰の石積み、塔の床と渡り板＝木。</li>
<li><b>灯り</b>：僧坊町の窓と灯籠を橙に光らせる。暗い瓦と土壁の中で、建物のある所と道が分かる。</li>
<li><b>つかめる物の印</b>：鳥居の貫・撞木は黄と黒の縞。綱は始点に滑車つきの柱を立てる。樽・太鼓の縁は橙。黄・橙・縞は「人だけが使える仕掛け」にだけ使う。</li>
<li><b>目印</b>：五重塔（相輪は金）、鐘楼の鐘、鼓楼の大太鼓、裏山の滝、外周の角の櫓。開始直後にどちらを向いているか分かるようにする。</li>
<li><b>紅葉</b>：足場にならない所（外周の外、庭の隅、裏山の岩）にだけ置く。屋根に散った葉は、走る道の上にだけ置いて道しるべにする。</li>
<li><b>屋根の形</b>：切妻は瓦の段で当たりを作ってある（軒の帯・瓦の段・棟）。反り・軒先・鬼瓦は見た目だけ足す。</li>
<li><b>築地塀</b>：土色の壁に瓦の笠。笠の上が道だと分かるように、笠だけ屋根と同じ濃い灰にする。門は柱を赤茶。</li>
<li><b>外周の塀</b>：土色の高い塀に瓦の笠、角に櫓。ところどころに連子窓（縦格子。灯りが漏れる）。当たりは今の箱のまま。</li>
<li><b>雲の池</b>：浅い水に朝焼けが映る見た目（蓮の葉）。底は石敷きで歩ける（当たりは -1.8 m のまま）。池の渡廊は朱の柱に瓦屋根。</li>
<li><b>僧坊町</b>：主屋は土壁と瓦、下屋（3.5 m）は板葺きで色を変える（追手が登ってくる低い屋根だと見て分かるように）。庫裏の庭は砂利と井戸、紅葉を1本。</li>
<li><b>裏山</b>：石垣は野面積みと岩、苔の斜面は緑。沢の東の塀の内側に滝（壁走りは滝の裏を走る）。沢の岩は苔むした自然石。走れる塀（壁走りの5区間）は、旧市街と同じ塗りの帯で示す。</li>
</ul>

<h2 id="steps"><span class="n">11</span>実装の順番</h2>
<ol class="steps">
<li><b class="t">白箱を dev に置いて、実機で走る</b>完了の目安：iPhone で開始 → 2分を1本通せる。<code>tools/temple</code> の検査（跳び移り・仕掛け・軌跡）が全部 ok。<code>size_check.sh</code> が通る。<div class="f">temple-world.js／tools/temple/make-page.cjs → dev/temple.html</div></li>
<li><b class="t">自分で遊んで直す</b>完了の目安：各難易度 10 本。大回りを1回通せる／鳥居と撞木を初見で成功できる／未決 1・2 を決める。<div class="f">temple-world.js の寸法だけを触る</div></li>
<li><b class="t">仕掛けをこのマップに対応させる</b>完了の目安：大太鼓 12/12、幟の綱 10/10、フック6点が使える、開始位置 ${M.starts.length} か所から始まる。<div class="f">jump-pads.js／rope-stations.js／free-hook.js／start-spots.js／wall-jump-spots.js・wallrun-guides.js（壁走りの登録と塗りがこのマップの面を読めるように）</div></li>
<li><b class="t">マップ切替とランキングに載せる</b>完了の目安：ホームで選べる、記録とゴーストがマップ別に残る。Worker の許可リストを先に出す。<div class="f">ranking.js／ranked-rules.js／ghost-replay.js／replay-data.js／foundation-runtime.js／home-focus.js／onboarding.js／tip-usage.js／control-style.js</div></li>
<li><b class="t">見た目を入れる</b>完了の目安：白箱の当たり判定を変えずに、屋根・柱・塀・雲の池・鐘が入る。検査が全部 ok のまま。<div class="f">ink-outline.js／surface-readability.js／wall-readability.js／dawn-clock.js は触らず鐘の位置だけ渡す</div></li>
<li><b class="t">公開</b>main へ反映。メイキング用に、この設計図 → 白箱 → 完成の3段を撮っておく。</li>
</ol>

<h2 id="handoff"><span class="n">11b</span>構想図（技がつながる寺院 A〜F）との照合</h2>
<p class="lead">引き継ぎ資料（地形の優先6項目・寺院の構想図4枚）と、v3 を突き合わせた。上が v3 の見直し、下が v2 の時点で照らした表（そのまま残す）。</p>
<h3>v3 を6項目で見直す（区画ごと。v4 で変わった所は書き足した）</h3>
${table(['区画', '① 技の連鎖', '② 二つの出口', '③ 落ちた先', '④ 縦の道', '⑤ 追手との差', '⑥ 形が読めるか'], [
  ['僧坊町', '○ 棟走り → 谷跳び → 壁走り → 登廊。v4：塀の道で町を一周', '○ どの屋根も棟の南北と軒の東西', '△ 路地（0 m）まで落ちる。戻りは石段2本とはしご', '○ 石段2・はしご1・登廊', '○ 人は路地を跳ぶ、追手は降りて登る（僧坊 ↔ 講堂の棟だけ追手も跳ぶ）', '○ 切妻5棟と庫裏の庭の塀（v4）'],
  ['伽藍の庭', '○ 塀 → 門を跳ぶ → 鼓楼 → 門 → 塀 → 梁', '○ 鼓楼から塀3方向・灯籠・庭', '○ 塀3筋・庇・灯籠（3.5 m）が受け', '○ 階段4・樽3・鳥居', '○ 3.5 m は人は登れず追手は登る', '○ 塀と門'],
  ['回廊', '○ 切り欠きを跳ぶ・塀を走る', '○ 長い切れ目は「走る／底へ降りる」', '○ 切れ目の底 3.4 m', '○ 階段・潜り門', '○ 人は跳ぶ、追手は降りて登る', '△ 低い切妻（棟 ＋0.4 m）。屋根に見えるかは絵しだい'],
  ['五重塔', '○ 階段 → 綱／登廊', '○ 各層に2つ以上', '△ 初層より上は落ちると 0 m', '○ 階段4・登廊', '○ 三層へは階段と登廊の2方向から来る', '△ 縁は平ら（屋根は載せていない）'],
  ['本堂', '○ フック・綱・樽', '○ 綱／石の間／向拝', '○ 向拝・石の間・池の塀', '○ 石段2・樽', '○ 石段は追手も使う。向拝からは登れない', '○ 切妻（拝殿の西 5 m は平ら）'],
  ['雲の池', '○ 撞木 → 弁天堂 → 梁 → 塀。v4：渡廊で南北', '○ 梁／渡廊／南回廊へ跳ぶ／はしご', '○ 受け石・飛び石・池の底', '○ はしご・石段', '○ 弁天堂は追手も登る', '○ 弁天堂は切妻、鐘楼は平ら'],
  ['裏山', '○ すべり坂・塀を走る・綱', '○ すべり坂／百段／石垣を降りる', '○ 1段下の石垣', '○ 百段・石垣・渡り廊下', '○ 石垣は人 1.2 秒・追手 2.4 秒', '△ <b>屋根は奥の院だけ（平ら）、塀は無い</b>。v4 で沢の岩'],
])}
<p class="note"><b>構想図と違う所（v3 でも残る）</b>　①構想図は外周が「上を歩ける低い塀」。この版の外周は 8.6 m 以上の壁（外へ落ちない仕組みを壁で作っている）。上を歩ける外周は回廊の屋根が代わりをしている。②僧坊町と裏山に塀が無い（v3）。<b>v4 で、僧坊町の南西を「塀で囲った庭」に置き換えた</b>（納屋と浴室を外し、路地の西の縁に塀）。裏山には塀を入れていない。③軒の高さが 4.6 m にそろっていて、高さの違う屋根への跳び移りは下屋（3.5 m）との間だけ。④連続壁蹴りは今の動きでは続かない。</p>
<h3>v2 の時点の照合</h3>
<p>寸法は構想図からは取らず、実ゲームの数字で決める。</p>
${table(['資料の項目', '寺 v2 の今', '取り入れ方（地形だけで）'], [
  ['③ 落下先に第二のルート', '<span class="warn">弱い</span>。復帰の層は回廊の切れ目の底（3.4 m）と雲の池だけ。僧坊町の路地・塔の初層↔西回廊・拝殿↔本殿は、外すと 0 m まで落ちる', '<b>庇（ひさし）を 3.5 m に付ける</b>。跳ぶ先の壁に幅 1.2 m。外しても庇に乗り、1.1 m よじ登って続行。3.5 m なら地面から人は登れず（3.2 m 超）、追手は登れる（3.6 m 以下）ので、救済の床にも安全地帯にもならない'],
  ['② 性格の違う二つの出口', '一部あり。長い切れ目（塀を走る 0.9 秒／底へ降りて登る）、山門→鼓楼（灯籠／庭）、塔→拝殿（綱／階段）。<span class="warn">僧坊町は全部同じ 3〜3.6 m の跳び</span>', '庇が付くと「庇に降りて登る（広い・遅い）／屋根へ直接（狭い・速い）」の対が路地ごとにできる。図面の線を 緑＝入門・橙＝中級・紫＝上級・水色＝復帰 に塗り分け、片方しか無い分岐を洗い出す'],
  ['① 異なる技の連鎖', '東西の横断（跳び9回）と伽藍の一周はあるが、跳びが続く区間が長い', '1区画に 壁走り → 角を曲がる → 細い足場 → 綱 を並べる。候補：経蔵 → 南の長い切れ目（壁走り）→ 山門の楼 → 灯籠 → 鼓楼'],
  ['C 屋根の角跳び', '<span class="warn">無し</span>。僧坊町は格子に並び、まっすぐ跳ぶだけ', '僧坊町の列を東西に 2 m ずつずらし、着地してすぐ 90 度曲がる屋根を2か所'],
  ['D 梁への着地', '登廊（幅 1.6 m）・渡り廊下（2.4 m）・渡り板（1.3 m）＝どれも広い', '幅 0.8 m の梁を近道に1〜2本（例：僧坊の高屋根 ↔ 書院）。0.8 m は経路の点（1 m 格子）が乗らないので人だけ。梁の上で止まって撃てないかは検査が要る'],
  ['E フックの離脱（2つの着地点）', '撞木は離す角度で着地が約 3 m 動く（実測）が、着地先は弁天堂1つ', '弁天堂の先に高い小さな足場（4.6 m・2 m 角）を足し、早く離す＝広い弁天堂／遅く離す＝足場から南回廊へ直行'],
  ['A 精密ジャンプ（池の飛び石）', '飛び石2つ（0 m）と灯籠3つ（3.6 m）', '池の杭は斜めに並べると続かなかった（v2 で試して外した）。一直線・2.4 m 角なら置ける'],
  ['F 連続段差', '裏山の石垣 2.3 m × 3 段', '済み'],
  ['B 連続壁蹴り', '<span class="warn">今の動きでは続かない</span>。向かい合う塀（すき間 1.7〜2.4 m）で試すと、壁走り → 蹴りは1回で、反対の壁には付かなかった（最高 2.6 m）', '地形だけでは入らない。入れるなら移動側で「直前の壁と違う面を優先して付く」変更が要る。資料の方針（新しい能力で帳尻を合わせない）に従って保留'],
  ['④ 複数の縦動線', '階段8・はしご2・石垣・登廊・綱4', '済み（v2）'],
  ['⑤ 追手との位置関係を変える', '切れ目（人は跳ぶ・走る／追手は降りて登る）、石垣（人 1.2 秒／追手 2.4 秒）', '済み。庇を足すと追手の入口も増えるので、開始位置と止まって撃つ検査をやり直す'],
  ['⑥ 読める建築形状', '白箱。下屋（3.5 m）の色分けは方針だけ', '庇・下屋＝板葺き、主屋＝瓦、で「落ちても乗れる面」を色で読ませる'],
  ['確認の型（主経路／広い迂回／復帰の3通り）', '検査は主経路だけ', '区画ごとに3通りを走らせて表にする。自動で通ったことと、人が遊んだ手応えは別の列に書く（資料の記録の書式をそのまま使う）'],
])}
<h3>v2 で決めた「入れる順」と、v3 で入れた形</h3>
${table(['入れる順（前の版で決めた）', 'v3 で入れた形', '実測'], [
  ['① 庇（3.5 m の受け）', '経蔵・宝蔵の庇、塔の院の塀、池の塀・池の門', '庭 → 塀・庇は人は登れない（0/3）。塀 → 山門の屋根・向拝、庇 → 軒は 1.1 m よじ登れる'],
  ['② 撞木の2つめの着地', '受け石2つ（撞木の下、0 m）', `受け石 → 飛び石 → 鐘楼の石段の踊り場 ${sec('stone-back')} 秒`],
  ['③ 角跳びの屋根', '池の門（鼓楼から直角に折れて池の塀へ）、池の塀の北の角（直角に折れて池の北の塀へ）、谷跳び（棟 → 軒 → 路地 → 軒 → 棟）', `谷跳び ${sec('g-valley')} 秒`],
  ['④ 幅 0.8 m の梁', '池の梁（池の塀 → 弁天堂、7.4 m）', `鼓楼 → 門 → 塀 → 梁 → 弁天堂 ${sec('w-pond')} 秒`],
  ['B 連続壁蹴り', '入れていない', '今の動きでは続かない（前の版の実測のまま）'],
])}
<p class="note"><b>入れる順</b>　①庇（復帰の層）→ ②撞木の2つめの着地 → ③角跳びの屋根 → ④梁。①だけで ②・③ の項目（分岐・復帰）が同時に埋まる。資料の対象は旧市街（10/25 の版）なので、旧市街へ当てるときは今の版（溝・石段・窓ダイブが入った後）と照らし直す。</p>

<h2 id="open"><span class="n">12</span>未決・未確認</h2>
<ol class="tight">
<li><b>五重塔の上は v2 の登廊で直した（確認だけ）。</b>v1 は三層・四層に通常の追手の出現が届かなかった。登廊を付けた今は、最初の追手が三層 ${span(row(arr.n, 'pagoda3')?.times || [])} 秒・四層 ${span(row(arr.n, 'pagoda4')?.times || [])} 秒。人が遊んで、塔の上が「上がる価値はあるが居座れない」になっているかを見てほしい。</li>
<li><b>イージーの止まって撃つ。</b>${eSafe.length ? eSafe.join('、') + ' が2分生き残った。' : ''}イージーは追手の体力が低く、長い一本道で近づく追手を自動射撃が全部倒す。基準はノーマルとハードで決めてあるので、イージーをどこまで許すかは決めてほしい。</li>
${(() => { const sv = camp.n ? camp.n.rows.filter(r => survived(r)).map(r => `${r.name} ${survived(r)}/${r.runs.length}`) : []; return sv.length ? `<li><b>ノーマルで2分生き残る回が残っている：${sv.join('、')}。</b>場所は種で変わる（上の「種を変えて測り直した」）。追手が1体ずつ同じ側から来る回に、自動射撃が順番に倒してしまう。切妻をぜんぶ平らに戻した版（塀はそのまま）で同じ 12 種を測ると、北回廊は 2分生存 0/12、拝殿の西の台は 0/12（中央値 47 → 30 秒）。拝殿の西の台は、拝殿を切妻にしたことで居座りやすくなっている（追手が幅 1.2〜1.3 m の軒と棟を1列で来る）。候補：台へ北から上がる道を足す／綱の着地を石の間に移して台を無くす。効き目を確かめられた直しは2つ（講堂の棟の張り出し、奥の院を平らに戻す）。渡り階段・石段・軒の出は、種 12 個で比べると差が無かったので外した。残りは率の話になる：基準を「6 種で 0 回」のままにするか、「12 種で何回まで」に決め直すかを決めてほしい。</li>` : ''; })()}
<li><b>切妻の見た目は瓦の段のまま。</b>当たり判定は段で確定。本物の勾配の面を上にかぶせるのは絵の工程（足が段より最大 0.15 m 沈んで見える）。山門の楼・鐘楼・鼓楼・奥の院は平らなまま。</li>
<li><b>塀の上（幅 1.4 m）と池の梁（0.8 m）を指で走れるか。</b>機械の入力では通る。iPhone の操作で落ちやすければ、笠を 1.8 m に広げる。</li>
<li><b>大太鼓と幟の綱は未実装。</b>図の軌跡は樽と同じ式の計算。</li>
<li><b>壁走りは白箱ページだけの仮の配線。</b>渓谷のページは壁走りが練習コース限定なので、白箱では1か所を書き換え、許可する面をこのマップの印に差し替えている。本実装では wall-jump-spots.js をマップ別の登録にする。</li>
<li><b>障子ダイブ・屋内・トンネルは入れていない。</b>旧市街の window-dive.js・indoor-access.js・tower-tunnel.js が座標ごと旧市街専用。入れるなら僧坊（長さ 24 m）の中を東西に抜ける廊下が候補。</li>
<li><b>五重塔は v4 でも形を変えていない。</b>絵のような各層の屋根は、足場としては入れられなかった（<a href="#v4">v4</a>）。見た目の軒だけ付ける。</li>
<li><b>沢の岩は、止まって撃つと長く持つ回がある</b>（ノーマル 12 回の最長 ${row(camp.n, 'gully-rock') ? Math.max(...row(camp.n, 'gully-rock').runs.map(x => x.t)) : '—'} 秒）。2分は超えていない。</li>
<li><b>人の手応えは未確認。</b>検査は機械の入力。鳥居3連のリズム、撞木の離す位置、3.4 m の切り欠きの怖さ、iPhone での見え方。</li>
<li><b>見た目は白箱。</b>軒を足したとき、綱の始点・貫・フック点が屋根に隠れないかは未確認。</li>
<li><b>ランキング。</b>マップの版・Worker の許可リスト・難易度ごとの記録の扱いは未着手。</li>
</ol>

<h2 id="data"><span class="n">13</span>データ</h2>
<details><summary>部位ごとの寸法（東西・南北・上面の高さ）</summary>${(() => { const g = {}; for (const s of M.solids) { const k = s.part || (s.stair ? '階段' : 'その他'); (g[k] = g[k] || []).push(s); } return table(['部位', '箱', '東西 (m)', '南北 (m)', '上面 (m)'], Object.entries(g).map(([k, a]) => [k, a.length, `${r1(Math.min(...a.map(s => s.e0)))}〜${r1(Math.max(...a.map(s => s.e1)))}`, `${r1(Math.min(...a.map(s => s.n0)))}〜${r1(Math.max(...a.map(s => s.n1)))}`, [...new Set(a.map(s => r1(s.h1)))].sort((x, y) => x - y).slice(0, 6).join(' / ') + (new Set(a.map(s => r1(s.h1))).size > 6 ? ' …' : '')]), 'num'); })()}</details>
<details><summary>検査の一覧（${links.jumps.length + links.climbs.length + links.stairs.length + links.zips.length + links.ladders.length} 項目）</summary>${table(['種類', '内容', '結果'], [
  ...links.jumps.map(j => ['跳び移り', j.name, `${j.ok}/${j.of}`]), ...mustPass.map(c => ['よじ登り（登れる）', c.name, `${c.ups}/${c.of}`]), ...mustFail.map(c => ['よじ登り（登れない）', c.name.replace('は登れない', ''), `${c.ups}/${c.of}`]),
  ...links.stairs.map(s => ['階段', s.name, s.ok ? '上がれる' : '×']), ...links.zips.map(z => ['綱', z.name, `${z.seconds} 秒`]), ...links.ladders.map(l => ['はしご', l.name, `${l.seconds} 秒`]),
])}</details>
<p>座標：東 E・北 N・高さ H（m）。ゲームの座標は x = E − 36、y = H、z = 32 − N。地図は <code>temple-world.js</code> の1ファイル。図・表・このページは <code>tools/temple/</code> のスクリプトが地図と実測の結果から作る（寸法を変えたら全部作り直せる）。</p>
<footer>暁鐘の寺 設計書 ${esc(M.version)}／作業用のコピーにあり、リポジトリへはまだ入れていない。</footer>
</main>
<script type="application/json" id="model">${JSON.stringify(model)}</script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
<script>
(function(){
  // 図の拡大・重ねの切替
  document.querySelectorAll('.zoomable').forEach(function(el){
    var toggle=function(){el.classList.toggle('zoomed'); if(el.classList.contains('zoomed')){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;}};
    el.addEventListener('click',toggle); el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
  });
  var plan=document.getElementById('plan-sheet');
  document.querySelectorAll('[data-lay]').forEach(function(b){b.addEventListener('click',function(){var on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);plan.classList.toggle('hide-'+b.dataset.lay,!on);});});
  // 立体ビューア
  var host=document.getElementById('viewer'); if(!window.THREE||!host) return;
  var D=JSON.parse(document.getElementById('model').textContent), T=THREE, OX=D.origin[0], ON=D.origin[1];
  var P=function(e,n,h){return new T.Vector3(e-OX,h,ON-n);};
  var renderer; try{renderer=new T.WebGLRenderer({antialias:true,alpha:true});}catch(e){host.innerHTML='<img src="fig/iso-se.svg" alt="立体図" style="width:100%;height:100%;object-fit:contain">';return;}
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); host.appendChild(renderer.domElement);
  var scene=new T.Scene(), cam=new T.PerspectiveCamera(38,1,0.5,600);
  scene.add(new T.HemisphereLight(0xfffaf0,0x8f8370,0.66)); var sun=new T.DirectionalLight(0xfff2dc,0.42); sun.position.set(40,70,30); scene.add(sun);
  var COL={ground:0xe6dcc6,pond:0xb9cdd8,stone:0xa9a49b,wall:0xece3d1,roof:0x59606a,wood:0xb98d5e,post:0x8f3d2b}, mats={}, unit=new T.BoxGeometry(1,1,1), edgeGeo=new T.EdgesGeometry(unit), edgeMat=new T.LineBasicMaterial({color:0x2b2622,transparent:true,opacity:0.38});
  D.kinds.forEach(function(k){mats[k]=new T.MeshLambertMaterial({color:COL[k]});});
  D.boxes.forEach(function(b){var k=D.kinds[b[6]], w=b[1]-b[0], d=b[3]-b[2], h=b[5]-b[4]; if(h<=0) return;
    var m=new T.Mesh(unit,mats[k]); m.scale.set(w,h,d); m.position.copy(P((b[0]+b[1])/2,(b[2]+b[3])/2,(b[4]+b[5])/2)); scene.add(m);
    if(w*d>1.2||h>1){var l=new T.LineSegments(edgeGeo,edgeMat); l.scale.copy(m.scale); l.position.copy(m.position); scene.add(l);} });
  var gimG=new T.Group(); scene.add(gimG);
  var line=function(a,b,c,dash){var g=new T.BufferGeometry().setFromPoints([a,b]), m=dash?new T.LineDashedMaterial({color:c,dashSize:0.9,gapSize:0.6}):new T.LineBasicMaterial({color:c}), l=new T.Line(g,m); if(dash) l.computeLineDistances(); gimG.add(l); return l;};
  var tube=function(a,b,c,r){var d=new T.Vector3().subVectors(b,a), g=new T.CylinderGeometry(r,r,d.length(),8), m=new T.Mesh(g,new T.MeshBasicMaterial({color:c})); m.position.copy(a).addScaledVector(d,0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()); gimG.add(m);};
  var ball=function(p,c,r){var m=new T.Mesh(new T.SphereGeometry(r,12,10),new T.MeshBasicMaterial({color:c})); m.position.copy(p); gimG.add(m);};
  D.zips.forEach(function(z){tube(P(z[0][0],z[0][1],z[0][2]+2.3),P(z[1][0],z[1][1],z[1][2]+2.3),0xd9601a,0.09); tube(P(z[0][0],z[0][1],z[0][2]),P(z[0][0],z[0][1],z[0][2]+2.3),0x2b2622,0.07); tube(P(z[1][0],z[1][1],z[1][2]),P(z[1][0],z[1][1],z[1][2]+2.3),0x2b2622,0.07);});
  D.bars.forEach(function(b){var px=-b[4], pn=b[3], w=b[5]/2; tube(P(b[0]-px*w,b[1]-pn*w,b[2]),P(b[0]+px*w,b[1]+pn*w,b[2]),0xd9601a,0.11);});
  D.barrels.forEach(function(b){ball(P(b[0],b[1],b[2]+0.5),0xc33b25,0.55); var a=P(b[0],b[1],b[2]+0.5), e=P(b[3],b[4],b[5]), prev=a; for(var i=1;i<=14;i++){var t=i/14, p=a.clone().lerp(e,t); p.y+=Math.sin(Math.PI*t)*2.2; line(prev,p,0xd9601a,false); prev=p;}});
  D.pads.forEach(function(p){ball(P(p[0],p[1],p[2]+0.25),0xf2c230,0.6); var a=P(p[0],p[1],p[2]+0.3), e=P(p[3],p[4],p[5]), prev=a; for(var i=1;i<=18;i++){var t=i/18, q=a.clone().lerp(e,t); q.y+=Math.sin(Math.PI*t)*3.4; line(prev,q,0xd9601a,false); prev=q;}});
  D.hooks.forEach(function(h){var m=new T.Mesh(new T.OctahedronGeometry(0.42),new T.MeshBasicMaterial({color:0x0b7d77})); m.position.copy(P(h[0],h[1],h[2])); gimG.add(m);});
  D.ladders.forEach(function(l){tube(P(l[0]+l[4]*0.15,l[1]+l[5]*0.15,l[2]),P(l[0]+l[4]*0.15,l[1]+l[5]*0.15,l[3]),0x2b2622,0.1);});
  var ctl=new T.OrbitControls(cam,renderer.domElement); ctl.enableDamping=true; ctl.dampingFactor=0.12; ctl.maxPolarAngle=Math.PI*0.495; ctl.minDistance=8; ctl.maxDistance=260; ctl.target.set(0,3,0);
  var VIEWS={se:[[70,64,86],[0,1,1]],nw:[[-70,62,-86],[0,1,-1]],top:[[0.01,150,0.02],[0,0,0]],gate:[[0,9.2,29.5],[-3,5,-12]]};
  var setView=function(k){var v=VIEWS[k], far=(k!=='gate'&&cam.aspect<1.15)?(1.15/cam.aspect):1; far=Math.min(far,1.7); ctl.target.set(v[1][0],v[1][1],v[1][2]); cam.position.set(v[1][0]+(v[0][0]-v[1][0])*far,v[1][1]+(v[0][1]-v[1][1])*far,v[1][2]+(v[0][2]-v[1][2])*far); ctl.update(); need=true;
    document.querySelectorAll('[data-view]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.view===k);});};
  var need=true, size=function(){var w=host.clientWidth,h=host.clientHeight; renderer.setSize(w,h,false); cam.aspect=w/h; cam.fov=38; cam.updateProjectionMatrix(); need=true;};
  ctl.addEventListener('change',function(){need=true;}); window.addEventListener('resize',size);
  document.querySelectorAll('[data-view]').forEach(function(b){b.addEventListener('click',function(){setView(b.dataset.view);});});
  var gt=document.getElementById('gimtoggle'); gt.addEventListener('click',function(){var on=gt.getAttribute('aria-pressed')!=='true'; gt.setAttribute('aria-pressed',on); gimG.visible=on; need=true;});
  size(); setView('se');
  (function loop(){requestAnimationFrame(loop); ctl.update(); if(need){need=false; renderer.render(scene,cam);}})();
})();
</script>
</body>
</html>
`;
fs.writeFileSync(SITE + '/index.html', html);
console.log('index.html', html.length, 'bytes  figs', figNo, ' shots', SHOTS.length, ' easy-safe', eSafe.join(','));

// 特別な技の案内（2026-12-30、docs/TRICK_GUIDE_2026-12-30.md）。既定、?trickGuide=0 で前（RULE：縮む輪の間だけ、世界をゆっくりにする）。
// 本人「特殊なパルクールだし、もっと丁寧に画面表示で案内伝えてあげてもいいのでは？」→ 見解（輪だけでは、何を押すのか・何が起きるのかが分からない）→「はい」。
//   1. 輪のそばに、押す物と、その押しで何をするかを 1 語（Space 踏む）。同じジャンプの押しが、離す・蹴る・踏む・つかむ に変わるのが、分かりにくさの元だった
//   2. 瞬間で決まる技（縮む輪）は、押せる時刻の少し前から世界ごと（追手・時計も）ゆっくり。押す前は「輪が重なったら」、押せる間だけボタンを出す（先に出すと、見てすぐ押した人が早すぎて外れる）
//   3. 外したら、その場で「早い」「遅い」。押さずに落ちた人には「輪が重なったらジャンプ」
//   4. まだ決めていない技の入口に、黄色の輪（綱・荷揚げの持ち手と同じ印。描くのは gap-show.js）
//   1・2・4 は、その技を 1 回決めたら、この端末ではもう出ない（輪だけが残る）。3 はいつも出る。
//   判定・線・点・無敵は変えない。自動では押さない（本人「全自動にならないように注意」）。
// 難易度を問わない。練習・入門・記録の再生では出ない。自動操作のブラウザ（検査・測定）では出ない。確かめるときは ?trickGuide=1。
(root => {
  const RULE = Object.freeze({ slow: .35, lead: .24, cap: 2.4, see: 1.1, miss: 1.1, late: .5, perRun: 3, hold: .12, near: 3.2, far: 26, level: 9, once: 1.2, long: 2, times: 3, blink: .6, rest: .7, nags: 2, route: 2 });   // 倍率・押せる時刻の何秒前からゆっくりにするか（ゲームの秒）・1 回の上限（実時間）・輪が出る秒（gap-show.js の LINE.show）・外した理由を出す秒（実時間）・締め切りの後、遅い押しと言う間（ゲームの秒）・1 ランに出す回数・消える前に残す秒・入口の印の見える距離と高さの差・ふつうの技（move-guide.js）：1 回のゆっくりの長さ（実時間。long は鉄棒）・1 ランの回数・これより短い途切れは同じ 1 回・次の札まで・外した理由を言う回数・道の技の後、黙っている秒
  // 技 → その押しですること。キーは「道:技」。道の中で名前が重ならないので、道の名前は覚える鍵にだけ使う
  const VERB = Object.freeze({
    south: { fuchi: '飛び降りる', bou1: '離す', himo: '綱をつかむ', houri: '離す', kata: '肩を踏む', tobikomi: '飛び込む', tsuri: '綱をつかむ', ageru: '蹴って上へ', tsuna: '綱をつかむ', oriru: '離す' },
    east: { ita: '板に乗る', hane: '羽根をつかむ', oku: '離す' },
    front: { sugi: '木に飛びつく', tobu: '跳ぶ', take: '竹をつかむ', hajiku: '蹴ってはじく', hanasu: '離す', noru: '太鼓に乗る', nori: '転がす', mon: '跳ぶ' },
    line: { dive: '頭から滑る', aerial: '跳ぶ', whirl: '柱をつかむ', bar: '離す', tumble: '宙返り', crane: '離す', leap: '跳ぶ', drop: '飛び降りる', e1: '離す', e2: '離す', e3: '離す', wall: '駆け上がる', kick: '壁を蹴る' },
    ascent: { under: '棒をくぐる', speed: '乗り越える', rope: '離す', catch: '縁をつかむ', tic: '壁を蹴る', rail: '綱をつかむ', grind: '綱に乗る', kong: '跳び越える', kane: '鐘をつかむ', shumoku: '離す', tourou: '灯籠をつかむ', hiza: '滑り込む', kake: '駆け上がる', hari: '離す', hashira: '柱をつかむ', haneki: '木の端に乗る', tobi: '跳ぶ', touritsu: '乗り越える' },
    wall: { wall: '壁を走る', kick: '壁を蹴る', leap: '跳ぶ', land: '離す', bar: '離す', dive: '頭から滑る' },
  });
  // 押した時刻 d（ちょうどからの秒）→ 外した理由。null＝押していない
  const reason = (d, win) => d == null ? 'none' : d < -win ? 'early' : d > win ? 'late' : null;
  const WORD = Object.freeze({ early: '早い', late: '遅い', none: '輪が重なったらジャンプ', green: '緑になったら離す', glow: '光ってからジャンプ' });
  // 今の段：wait＝重なるまで・win＝前後の幅 → 'wait'（まだ）| 'now'（押せる）
  const stage = (wait, win) => wait > win + 1e-6 ? 'wait' : 'now';
  const slows = (q, known) => !!q && q.judged && !known && !q.got && !q.off && q.wait <= q.win + RULE.lead;
  const api = { RULE, VERB, WORD, reason, stage, slows };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const asked = new URLSearchParams(root.location?.search || '').get('trickGuide'), here = !root.SKY_CANYON_MAP || root.SKY_TEMPLE_MAP;
  const on = asked !== '0' && here && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && (asked === '1' || root.navigator?.webdriver !== true);
  const S = root.skyTrickGuide = { ...api, on, known: {}, now: null, shown: null, slow: false, owns: false, last: null, log: {}, marks: () => [] }; if (!on) return;
  const KEY = 'gunrun-trick-guide-v1'; try { S.known = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage unavailable */ }
  const G = () => root.__game, I = () => root.__skyInternals, html = document.documentElement, touch = () => !!root.skyFollowCamera?.touchDevice;
  const ways = () => [['south', root.skySouth], ['east', root.skyLapLine], ['front', root.skyFrontLine]];
  const winOf = R => R.JUST.win[root.skyChallenge?.id] ?? R.JUST.win.hard;

  // 今出ている輪 1 つ：{ key, way, id, at, wait, win, judged, got, off }。judged＝瞬間で決まる技
  function current() {
    const g = I(), c = g.c, feet = () => [c.pos.x, c.pos.y + .1, c.pos.z], held = () => !!root.skySwing?.active || !!root.skyRopeStations?.current?.(), make = (way, id, at, o) => VERB[way][id] && !(VERB[way][id] === '離す' && o?.wait == null && !held()) /* 先に押しておける技でも、「離す」は、つかんでから出す */ ? { key: way + ':' + id, way, id, at, wait: 0, win: 0, judged: false, got: false, off: false, ...o } : null;
    for (const [way, R] of ways()) { const q = R?.active && R.cue?.(); if (q) { const j = R.active.p.just != null; return make(way, q.id, q.at, { wait: q.wait, win: j ? winOf(R) : 0, judged: j, got: q.got, off: q.off, run: R.active, R }); } }
    for (const [way, R] of ways()) { const id = R?.ready && !(R.active?.p.just != null) && R.next?.(); if (id && !(id === 'oriru' && R.active) /* 滑り降りる間はいつでも離せるが、案内は終わりの輪だけ */) return make(way, id, R.ringAt || feet(), { R }); }
    const M = root.skyLineMoves, q = M?.cue?.(); if (q) return q.wait < RULE.see ? make('line', q.id, q.at, { wait: q.wait, got: q.got, off: q.off, R: M }) : null;
    const hands = root.skySwing?.active?.pivot;
    if (M?.ready) { const id = M.next?.(); if (id) return make('line', id, hands || feet(), { R: M }); }
    if (root.skyTownLine?.canDive?.()) return make('line', 'dive', feet(), { R: root.skyTownLine });
    const A = root.skyAscent; if (A?.ready) { const id = A.next?.(); if (id) return make('ascent', id, hands || (root.skyRopeStations?.current?.() ? [c.pos.x, c.pos.y + 2.2, c.pos.z] : feet()), { R: A }); }
    const W = root.skyWallKicks; if (W?.ready) { const n = W.next?.(); if (Array.isArray(n)) return make('wall', n[1], hands || feet(), { R: W, spot: n[0] }); }
    return null;
  }
  // できたか：その技の回数が増えたか
  const sum = o => Object.values(o || {}).reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0);
  const count = (way, id) => { if (way === 'move') return S.more?.count(id) || 0; const T = { south: root.skySouth, east: root.skyLapLine, front: root.skyFrontLine, line: root.skyLineMoves, ascent: root.skyAscent }[way]?.stats; return way === 'wall' ? Object.values(root.skyWallKicks?.stats || {}).reduce((n, o) => n + (o && typeof o === 'object' ? o[id] || 0 : 0), 0) : id === 'dive' ? sum(root.skyTownLine?.stats) + (root.skyTownLine?.dive || root.skyTownLine?.ride ? 1 : 0) : T?.[id] || 0; };
  const seen = new Map();   // このランで出した技 → 始めの回数
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S.known)); } catch { /* 残せなければ、次も出る */ } };
  function learn() { for (const [key, base] of seen) { const [way, id] = key.split(':'), n = count(way, id); if (n < base) seen.set(key, n); else if (n > base) { seen.delete(key); if (!S.known[key]) { S.known[key] = 1; (S.log[key] ||= [0, 0, 0])[1] = 1; save(); } } } }

  // ── 絵 ──
  let box = null, key = null, verb = null, wait = null, word = null, boxAt = null, gone = 0, wordLeft = 0, wordAt = null;
  function build() {
    const css = document.createElement('style'); css.textContent = `
#trickGuide,#trickMiss{position:absolute;left:0;top:0;z-index:23;pointer-events:none;white-space:nowrap;will-change:transform;font:900 clamp(20px,2.9cqw,34px)/1 system-ui,sans-serif;color:#fff;text-shadow:0 2px 10px #04121c,0 0 3px #04121c}
#trickGuide[hidden],#trickMiss[hidden],#trickGuide [hidden]{display:none!important}
#trickGuide{display:flex;align-items:center;gap:.4em}
#trickGuide,#trickMiss{box-sizing:border-box;padding:.26em .5em;border-radius:.5em;background:#07131ca6}
#trickGuide kbd{box-sizing:border-box;padding:.28em .6em;border-radius:.34em;background:#fff;color:#0d2433;font:900 .82em/1 system-ui,sans-serif;text-shadow:none;box-shadow:0 .14em 0 #0009}
#trickGuide[data-hue=green][data-stage=now] kbd{background:#7ef0aa}#trickGuide[data-hue=orange] kbd{background:#ffb24d}#trickGuide[data-hue=red] kbd{background:#ff7a63}
#trickGuide[data-stage=now][data-judged] kbd{background:#7ef0ff;box-shadow:0 .14em 0 #0009,0 0 0 .2em #7ef0ff66}
#trickGuide span{font-size:.72em;opacity:.92}
#trickMiss{color:#fff}
.trick-tell :is(#swingHint,#ropeHint,#wallrunGuide,#blastHint){visibility:hidden}
.sky-ease #trickGuide,.sky-first-night #trickGuide,.fr-say #trickGuide{visibility:hidden}`;
    document.head.append(css); const app = document.getElementById('app') || document.body, make = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; return e; };
    box = make('div', 'trickGuide'); box.hidden = true; box.setAttribute('role', 'status'); key = make('kbd'); verb = make('b'); wait = make('span'); wait.textContent = '輪が重なったら'; box.append(wait, key, verb); word = make('div', 'trickMiss'); word.hidden = true; word.setAttribute('role', 'status'); app.append(box, word);
  }
  // 世界の点 → 画面の点（#app の中の px）。カメラの後ろなら null
  const V = [0, 0, 0]; function project([x, y, z]) {
    const cam = G().debug?.camera, m = cam?.matrixWorldInverse?.elements, p = cam?.projectionMatrix?.elements, app = box.parentElement; if (!m || !p) return null;
    const a = m[0] * x + m[4] * y + m[8] * z + m[12], b = m[1] * x + m[5] * y + m[9] * z + m[13], d = m[2] * x + m[6] * y + m[10] * z + m[14]; if (d > -.2) return null;
    V[0] = (p[0] * a / -d + 1) / 2 * app.clientWidth; V[1] = (1 - p[5] * b / -d) / 2 * app.clientHeight; V[2] = p[5] / -d / 2 * app.clientHeight; return V;   // V[2]：1 m が何 px か
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  // 輪の右どなり（右が切れるなら左）。時計・目標（上の 15%）と道具のボタン（下の 24%）には重ねない
  function place(el, at, gap = .95) {
    const s = project(at); if (!s) return false; const app = el.parentElement, W = app.clientWidth, H = app.clientHeight, w = el.offsetWidth || 160, h = el.offsetHeight || 40, off = clamp(gap * s[2], 34, W * .13); const y = clamp(s[1] - h / 2, H * .16, H * .74 - h);
    let x = s[0] + off; if (x + w > W * (touch() && y + h > H * .5 ? .73 : .97)) x = s[0] - off - w;   // スマホの右下（残弾・射撃・スライド・ジャンプ）に掛かるなら、体の左へ
    el.style.transform = `translate(${clamp(x, W * .03, W * .97 - w).toFixed(1)}px,${y.toFixed(1)}px)`; return true;
  }
  const put = (el, name, v) => { if (el.dataset[name] !== v) el.dataset[name] = v; }, text = (el, v) => { if (el.dataset.src !== v) { el.dataset.src = v; el.textContent = v; } };
  const off = () => { box.hidden = true; S.shown = null; html.classList.remove('trick-tell'); };
  function show(q, dt) {
    if (!q) { if (box && !box.hidden && (gone += dt) > RULE.hold) off(); return; }
    if (!box) build(); gone = 0; const st = q.stage || (q.wait > 0 && (q.judged || q.wait > .25) ? stage(q.wait, q.win) : 'now'), name = q.press ?? (touch() ? 'ジャンプ' : 'Space');
    put(box, 'stage', st); box.toggleAttribute('data-judged', q.judged); put(box, 'hue', q.hue || ''); wait.hidden = st !== 'wait'; text(wait, q.before || '輪が重なったら'); key.hidden = st === 'wait' || !name; if (name) text(key, name); text(verb, q.verb || VERB[q.way][q.id]);
    box.hidden = false; S.shown = q.key; boxAt = q.at; html.classList.add('trick-tell'); if (!place(box, boxAt)) off();
  }
  function say(why, at) { if (!box) build(); S.last = why; wordLeft = RULE.miss; wordAt = at.slice(); text(word, WORD[why]); word.hidden = false; off(); place(word, wordAt, .6); }

  // ── 縮む輪の技を、始まりから見届ける ── w：{ R, run, id, key, just, win, press（ちょうどからの秒）, said }
  let watch = null, pressed = false, spent = 0, prevT = 1e9, used = {};
  let eased = {}, times = 0, held = 0, ended = { key: null, t: -9 }, nags = 0, quiet = -9, route = -9;   // ふつうの技：ゆっくりにした技・その回数・札を出している秒・最後の札・外した理由を言った回数・次の札まで
  const press = () => { pressed = true; };
  root.addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) press(); }, true); document.addEventListener('pointerdown', e => { if (e.target?.closest?.('#tJump')) press(); }, true);
  const body = () => { const c = I().c; return [c.pos.x, c.pos.y + 1.7, c.pos.z]; };
  function follow(q, t) {
    if (q?.judged && q.run !== watch?.run) { pressed = false; /* 今の押しは、前の技の物 */ watch = { R: q.R, run: q.run, id: q.id, key: q.key, just: q.run.p.just, win: q.win, press: null, said: false, ended: null }; }
    const w = watch; if (!w) { pressed = false; return; }
    const same = w.R.active === w.run; if (pressed && (same || w.ended == null)) w.press = w.run.t - w.just;   // 早い押しで、その歩にもう落ち始める技もある（東の風車・寺の竹）
    else if (pressed && w.press == null) w.press = w.win + .01;   // 落ち始めてからの押し＝遅い
    pressed = false;
    if (w.R.active?.id === w.id) { watch = null; return; }   // 決まった
    if (!w.said && same && w.run.missed) { w.said = true; (S.log[w.key] ||= [0, 0, 0])[2]++; say('early', body()); return; }   // 早い：押した瞬間に
    if (!w.said && same && w.run.t > w.just + w.win && w.press != null && w.press > w.win) { w.said = true; (S.log[w.key] ||= [0, 0, 0])[2]++; say('late', body()); return; }
    if (!w.said && same && w.run.p.open != null && w.press == null && w.run.t > w.just + w.win + RULE.late) { w.said = true; (S.log[w.key] ||= [0, 0, 0])[2]++; say('none', body()); return; }   // 肩から滑り落ちた（同じ技の中で転がる）
    if (same) return; w.ended ??= t; const N = w.R.active, fell = N?.p?.open != null || w.run.p.open != null || w.fell; w.fell = fell;   // open：外して転がる技。押さずに済む終わり方（戸板から降りる・太鼓から降りる）では、何も言わない
    if (w.said || !fell) { watch = null; return; }
    if (w.press != null) { w.said = true; (S.log[w.key] ||= [0, 0, 0])[2]++; say(reason(w.press, w.win) || 'late', body()); watch = null; } else if (t - w.ended > RULE.late) { (S.log[w.key] ||= [0, 0, 0])[2]++; say('none', body()); watch = null; }
  }
  const live = () => { const g = G(), i = I(); return !!g && !!i && g.mode === 'play' && !g.GAME.over && !i.z.over && !(root.skyFirstNight && root.skyFirstNight.stage !== 'off') && !root.skyFirstNight?.frozen && !['plane', 'glide'].includes(root.skyParaglider?.phase); };
  function hide() { S.now = S.shown = null; S.slow = S.owns = false; spent = 0; watch = null; pressed = false; wordLeft = 0; if (box) { word.hidden = true; off(); } }
  // 本編の 1 コマごと（時間の倍率を聞かれたとき）。dt は実時間。返り値＝この案内のための倍率
  function step(dt) {
    if (!live()) { if (S.now || box && (!box.hidden || !word.hidden)) hide(); return 1; }
    const t = I().z.t; if (t < prevT - .5) { hide(); seen.clear(); used = {}; S.log = {}; eased = {}; times = 0; ended = { key: null, t: -9 }; nags = 0; quiet = route = -9; S.more?.reset(); } prevT = t;
    const ring = root.skyBite?.locked ? null : current(); let q = ring || (root.skyBite?.locked || watch ? null : S.more?.current(dt)) || null; if (ring || ways().some(w => w[1]?.active) || root.skyLineMoves?.active || root.skyAscent?.active || root.skyWallKicks?.active) route = t; if (q?.way === 'move' && (S.more.aliased(q.id, S.known) || t - route < RULE.route && !['dodge', 'strike'].includes(q.id))) q = null;   // 道の技をつないでいる間は、ふつうの技の札を割り込ませない（かわしだけ別）
    const move = q?.way === 'move', fresh = q && !S.known[q.key]; learn(); follow(ring, t);
    const why = S.more?.watch(S.known); if (why && !(why === 'green' && root.skyStopGuide?.covers('move:bar') && root.skyStopGuide.known['move:bar'] !== undefined) && !ring && nags < RULE.nags) { nags++; say(why, body()); }
    if (wordLeft > 0) { wordLeft -= dt; if (wordLeft <= 0) word.hidden = true; else place(word, wordAt = body(), .6); }
    if (q?.key !== S.now?.key) { if (S.now?.way === 'move') { ended = { key: S.now.key, t }; if (S.slow) eased[S.now.key] = 1; if (!move || q.key !== ended.key) quiet = t + RULE.rest; } const again = move && ended.key === q.key && t - ended.t < RULE.blink; if (!again) { spent = 0; held = 0; } if (fresh && !again) { used[q.key] = (used[q.key] || 0) + 1; (S.log[q.key] ||= [0, 0, 0])[0]++; if (!seen.has(q.key)) seen.set(q.key, count(q.way, q.id)); } } S.now = q;
    const held1 = !!q && !!root.skyStopGuide?.covers(q.key);   // 初めては画面を止めて押してもらう技（stop-guide.js）：横の札とゆっくりは出さない
    const tell = fresh && !held1 && !q.got && !q.off && q.wait < RULE.see && used[q.key] <= RULE.perRun && !(wordLeft > 0 && !q.judged) && (move ? held < (q.hold || 9) && (t >= quiet || q.key === ended.key || urgent(q)) : !root.skyParry?.takes); show(tell ? q : null, dt); if (tell && move) held += dt;
    S.owns = !!tell && q.judged || held1 && q.judged; const easy = !held1 && !!tell && move && q.ease && (q.stage !== 'wait' || q.soon) && !eased[q.key] && spent < (q.rate != null ? RULE.long : RULE.once) && (spent > 0 || times < RULE.times), was = S.slow;
    S.slow = I().c.jumpBuf <= 0 && !held1 && (easy || S.owns && slows(q, false) && spent < RULE.cap); if (easy && S.slow && !spent) times++; if (move && was && !S.slow) eased[q.key] = 1; if (!S.slow) return 1; spent += dt; return easy && q.rate || RULE.slow;
  }
  const urgent = q => ['dodge', 'strike', 'bar', 'rope', 'walljump'].includes(q.id);   // 待たせずに出す（逃すと困る合図・もうつかんでいる物）
  S.step = step; S.current = current;
  // 時間の倍率に重ねる（first-ease.js と同じ。掛け合わせず、遅い方だけ）
  const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
  const mine = dt => { const f = old?.get ? old.get.call(root) : base, k = typeof f === 'function' ? f(dt) : 1; return Math.min(k, step(dt)); };
  Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });

  // ── 入口の印 ── まだ決めていない技の、つかむ物・乗る物の所。今始められて、近い物だけ。綱と荷揚げの持ち手（south-props.js）は、前から同じ黄色の輪がある
  const ENTRY = [['south', 'himo', () => root.skySouth?.LINE?.grab], ['east', 'ita', () => [44.35, 15.1, -13]], ['east', 'hane', () => [57.4, 6.3, -7.1]],
    ['front', 'sugi', () => { const F = root.skyFrontLine; if (!F?.onTree) return null; const p = F.onTree(F.TREE.grab, Math.PI / 2, .22); return [p[0], p[1] + 1.5, p[2]]; }], ['front', 'take', () => { const F = root.skyFrontLine; return F?.tipAt?.(F.BAMBOO.tied); }], ['front', 'noru', () => { const D = root.skyFrontLine?.DRUM; return D && [D.x0, D.r * 2 + .7, D.z]; }]];
  const spots = []; S.marks = () => { spots.length = 0; if (!live() || S.now) return spots; const c = I().c;
    for (const [way, id, at] of ENTRY) { if (S.known[way + ':' + id]) continue; const R = ways().find(w => w[0] === way)[1]; if (!R?.canStart || R.active || !R.canStart(id)) continue; const p = at(); if (!p) continue; const d = Math.hypot(p[0] - c.pos.x, p[2] - c.pos.z); if (d < RULE.near || d > RULE.far || Math.abs(p[1] - c.pos.y) > RULE.level) continue; spots.push([p[0], p[1], p[2], Math.min(1, (RULE.far - d) / 5, (d - RULE.near) / 1.5)]); }
    return spots; };
  // プレイ記録：技ごとに [出た回数, できた, 外した回数]
  const waiting = setInterval(() => { const perf = root.skyPerfTrace; if (typeof perf?.snapshot !== 'function') return; clearInterval(waiting); const was = perf.snapshot.bind(perf); perf.snapshot = () => { const v = was(); return v && typeof v === 'object' && Object.keys(S.log).length ? { ...v, trick: Object.fromEntries(Object.entries(S.log).slice(0, 24)) } : v; }; }, 300);
})(typeof window === 'undefined' ? globalThis : window);

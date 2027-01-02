// 最初の 1 回だけの始まり方（2026-12-28、docs/FIRST_NIGHT_2026-12-28.md）。12/29 から既定（本人「公開」）、?firstNight=0 で前（操作を 1 行ずつ出すだけの直行）。
//   出るのは、初回カードから始めた人だけ（entry-flow.js が arm() を呼ぶ）。途中でやめた人には、次にイージーを始めたとき、もう 1 回だけ。
//   遊んだことのある人・自動操作のブラウザでは何もしない（検査は ?firstNight=1＝必ず出す・?firstNight=auto＝人と同じ決まり）。
// 本人「チュートリアル見直す余地ある？ユーザが馴染むまでの導線見直したい」→「1 だけを試作 URL で」→「はい」。
//   ① 滑空で決まった屋上（中央屋上の北西の角）に降りる → ② 追手なしで、好きな方へ走る（3 秒動かなければ、指・キーの絵）
//   → ③ 後ろから追手が来る。走ったまま、光った所で止める「今、ジャンプ！」 → ④ もう 1 体。今度は止めず、ゆっくりになる間に自分で押す
//   → ⑤ その場から本番の 2 分が始まる（時計と点は 0、ライフは満タンから）。画面は時計・ライフ・ジャンプだけで始め、道具は要る場面で 1 つずつ出す。
// 12/28 その 2（本人「これで十分だと思う？」→「そうして」）：立って赤まで待たせず、走りながら・オレンジでも成功・2 回めは自分で。
// 12/28 その 3（本人「まだ不親切なところあるよね？」→「上記進めて。光る道は不要な気がする」）：光る道をやめた・道具を 1 つずつ・
//   操作の絵・噛まれた理由（早い／遅い／押していない）・覚えられなかった人には本番の最初の 1 回だけもう一度止める。
// 決まり：
//   ・①〜④ の間、ランの時計は進まない（z.t を始めの値に留める）・湧かない・点も体力も減らない。⑤ で本編の開始（br）を今の場所で呼び直すので、
//     本番の 2 分はふつうのランと同じ物（追手の数・速さ・時間割・武器箱）。隠すのは画面の部品だけで、キーはどれも最初から効く。
//   ・かわしの判定・技は本番の物（parry.js・auto-dodge.js）。移動はずっと自分でできる。合図の前のジャンプだけ、追手がそばにいる間は受けない
//     （早押しの後の「合わせられない 1.2 秒」に入れないため）。
(root => {
  const params = new URLSearchParams(location.search);
  const CFG = Object.freeze({
    spot: Object.freeze({ x: -12.6, y: 8, z: -13.1 }), yaw: Math.atan2(-4.8, -7.4),   // 降りる所（北西の角）と、柵へまっすぐの向き
    dropY: 38, pull: 15,                                                    // 滑空を始める高さ・この高さ（足場から）で決まった所へ寄せる
    ran: 16, again: 7,                                                      // これだけ走ったら 1 体め・2 体め（m）
    away: [3.9, 5.8], chase: 8.4, see: .14, glow: .08, slow: .3, swallow: 5,             // 出す距離（m、後ろ）・足の速さ（m/s。イージーの追手は 5.4 までで、走る人 6.0 に追いつかない＝教える間だけ速くする）・合図が出てから押せるまで・合図が途切れても光を続ける秒・2 体めの間の時間の倍率・押しを受けない距離
    demo: 3, idle: 20, rest: 2.2, lost: 7, tries: 3, after: .45,              // 動かない人に操作の絵を出すまで・追手を出すまで（秒）
    ready: 1.3, card: 5.5,                                                     // 本番の始まり：倒し続けている人も、これだけは止めて見せる・説明のカードを読める長さ（秒）
    calm: 8, gap: 6, hold: 5, near: 5 });                                    // 本番で道具を出し始めるまで・次の 1 つまで・1 行を出しておく秒・「囲まれた」の距離（m）
  const TEXT = {
    move: t => t.touch ? '左側をなぞって走る' : t.manual ? 'W で走る・マウスで向きを変える' : 'W で走る・A D で曲がる',
    free: () => '好きな方へ走ってみよう',
    rail: t => t.touch ? '低い柵は「ジャンプ」で越える' : '低い柵は Space で越える',
    push: t => t.touch ? 'いっぱいに倒すと、速く走って跳べる' : 'W を押したまま、縁で Space',
    first: () => '後ろから来た！ 走って逃げろ',
    done: () => 'かわせた！',
    second: () => '次は自分で。頭の上が光ったら、ジャンプ',
    early: () => '早かった。光るまで待って、ジャンプ',
    late: () => 'おしい、少し遅い。光ったら、すぐジャンプ',
    none: () => 'オレンジに光っている間に、ジャンプ',
    third: () => '手足が光った。蹴れる！',
    fourth: () => '光っている。蹴れ！',
    kicked: () => '蹴った！',
    start: () => '本番！ 夜明けまで逃げ切れ',   // すぐ後に、本編の目標のカード（夜明けまで、生き延びろ！）が出る
    // 本番の 1 回め：道具は、要る場面で 1 つずつ
    flash: t => t.touch ? '囲まれた！ 「衝撃玉」で吹き飛ばす' : '囲まれた！ 1 キーの「衝撃玉」で吹き飛ばす',
    rescue: t => t.touch ? '危ない！ 「緊急退避」で高い所へ逃げる' : '危ない！ 3 キーの「緊急退避」で高い所へ逃げる',
    gun: t => t.touch ? '武器を拾った。右のボタンで撃つ' : '武器を拾った。左クリックで撃つ',
    hook: t => t.touch ? '「タップ」の印を押すと、そこへ飛び移る' : '「Q」の印は Q を押すと、そこへ飛び移る',
    line: () => '赤い缶から、さっきの道へ逃げられる',
    jumpgun: t => t.touch ? '「ジャンプ弾」で高く跳べる' : '4 キーの「ジャンプ弾」で高く跳べる',
  };
  const WORDS = ['<i>光った！</i> 今、ジャンプ！', '<i>蹴る！</i> 今、ジャンプ！'];   // 止めた・ゆっくりの画面の言葉（かわし・蹴り）。12/31 ゆっくりの画面も「光ったら」でなく「光った！」：出るのは頭が光っている間だけ
  const asked = params.get('firstNight'), forced = asked === '1', usable0 = !root.SKY_CANYON_MAP && !root.SKY_TEMPLE_MAP && asked !== '0' && (forced || asked === 'auto' || root.navigator?.webdriver !== true);
  // 練習を始めた回数と、本番まで行ったか（端末にだけ残す）
  const STORE = 'gunrun-first-night-v1', MOST = 2;
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  const save = () => { if (forced) return; try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* 残せなければ、次は出ない */ } };
  let on = false;
  let stage = 'off', played = false, frozen = false, slowing = false, live = false, reteach = false;   // off → air → run → chase（1 体め）→ done → run → chase（2 体め）→ done → off（本番。live＝最初の本番の間・reteach＝本番の最初の合図でもう一度止める）
  let clock = 0, slow = 0, turnNo = 1, chaser = null, base = 0, since = 0, tries = 0, okAt = 0, comeAt = 0, again = 0, dueAt = 0, pend = false, litAt = -9, kicks = 0, fire = false, foe = null;
  let waiting = false, goSec = 0, goHeld = false, goKey = false;   // waiting：本番の始まりで、動き出すのを待っている・goSec：待った秒（実時間）・goHeld：待ち始めから倒し続けている
  let ran = 0, still = 0, last = null, pressed = -9, bit = -9, why = 'none', shown1 = null, shownAt = -9, praise = 0, lapSlow = 0, held = null, heldAt = 0, freedAt = -9e9, launch = null, lost = 0;   // held：1 周の間の、止めた画面（first-lap.js の hold）。turnNo 3・4＝1 周の間の蹴り（3＝止めて教える・4＝自分で）
  const open = new Set();
  const api = root.skyFirstNight = { get on() { return on; }, arm, CFG, TEXT, WORDS, get stage() { return stage; }, get turn() { return turnNo; }, get frozen() { return frozen; }, get slowing() { return slowing; }, get live() { return live; }, get waiting() { return waiting; }, get reteach() { return reteach; }, get open() { return [...open]; }, get chaser() { return chaser; },
    get spot() { return on && !played && (forced || stage !== 'off' || (saved.n || 0) < MOST && root.skyChallenge?.id === 'easy') ? CFG.spot : null; },   // 練習から始まる回に、降りる所
    get quiet() { return on && (forced || stage !== 'off' || live); },   // 道の光（easy-help.js）を出さない
    // 記録用（foundation-runtime.js）：練習のどこにいるか。'' ＝練習中でない
    get at() { return stage === 'off' ? '' : stage === 'lap' ? ['fn-lap', root.skyFirstLap?.step, root.skyFirstLap?.step === 'line' ? root.skyFirstLap.part : ''].filter(Boolean).join('-') : `fn-${stage}${turnNo}`; }, log: [] };
  function arm() { if (!usable0) return false; install(); return true; }
  // 押しの受け口は、ページを開いた時点で登録する（中身は install が入れる）。後から足すと、同じキーをほかのファイルが先に受けて順番が変わる：
  //   赤い缶の Q は context-click.js が B に置き換えて送り直すので、PC の人が缶の前で止まったまま進めなくなった（12/29）
  let onInput = null; if (usable0) for (const type of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) root.addEventListener(type, e => onInput?.(e), { capture: true, passive: false });
  if (usable0 && (forced || saved.n && !saved.done && saved.n < MOST)) arm();

  function install() {
  if (on) return; on = true;

  const $ = id => document.getElementById(id), G = () => root.__game, I = () => root.__skyInternals, Y = () => root.skyParry;
  const input = () => ({ touch: !!root.skyFollowCamera?.touchDevice, manual: root.skyFollowCamera?.manualLook !== false });
  const note = (name, more) => api.log.push({ stage: name, turn: turnNo, at: +clock.toFixed(2), ...more });
  const go = next => { stage = next; since = clock; note(next); };
  const mark = (name, yes) => document.documentElement.classList.toggle(name, yes);
  if (forced) mark('sky-first-night', true);   // 機上の一瞬に時計・道具・目標のカードが出ないよう、教え終わるまで付けておく（ホームには、隠す部品は無い）

  // ---------- 言葉と、止めた画面・ゆっくりの画面 ----------
  const css = document.createElement('style');
  css.textContent = `
.sky-first-night :is(#unityScoreHud,.hud-tl,#combatFeedback,#skillDock,#tFire,#ammoBox,#edgePins),
:is(.sky-first-night,.sky-first-run) :is(#unityDifficulty,#unityScoreHud .unity-score,#unityTickAward,#clarityRail,#autoDodgeNote,#autoDodgeGauge,#skyMinimap,#tSlide,#markMark,#toast,#hint,#scorePop,#skillTasks,#nightGoal:not([data-kind=done]),#contextActions,#escapeRouteHint),
.sky-first-run:not(.fr-flash) #tFlash,.sky-first-run:not(.fr-rescue) #tRescue,.sky-first-run:not(.fr-hook) #hookMark,.sky-first-run:not(.fr-gun) :is(#tFire,#ammoBox),.sky-first-run:not(.fr-jumpgun) #tJumpGun{display:none!important}
.fr-say #blastHint{display:none!important}
.fr-now-flash #tFlash,.fr-now-rescue #tRescue,.fr-now-gun #tFire,.fr-now-jumpgun #tJumpGun{outline:4px solid #ffd98a!important;outline-offset:4px;animation:firstNightKey .7s infinite alternate}
#firstNightDemo{position:absolute;z-index:24;pointer-events:none}
#firstNightDemo[hidden]{display:none!important}
#firstNightDemo.touch{inset:0}
.sky-first-demo #stick{opacity:1!important;border-color:#fff!important;box-shadow:0 0 0 5px #ffffff30}
#firstNightDemo.touch svg{position:absolute;left:50%;top:50%;width:54px;height:66px;margin:-6px 0 0 -18px;filter:drop-shadow(0 3px 6px #0009);animation:firstNightDrag 1.6s infinite ease-in-out}
#firstNightDemo.keys{left:50%;bottom:4%;transform:translateX(-50%);display:flex;align-items:flex-end;gap:34px;padding:16px 26px;border-radius:14px;background:#07131cd9}
#firstNightDemo.keys div{display:grid;grid-template-columns:repeat(3,46px);gap:6px}
#firstNightDemo.keys kbd{display:grid;place-items:center;height:42px;border:2px solid #8fa4b3;border-bottom-width:4px;border-radius:8px;background:#0d1a24;color:#c9d6df;font:800 18px/1 system-ui,sans-serif}
#firstNightDemo.keys kbd:first-child{grid-column:2;border-color:#fff;background:#ffd98a;color:#1a1205;animation:firstNightKey .7s infinite alternate}
#firstNightDemo.keys kbd:nth-child(2){grid-column:1}
#firstNightDemo.keys svg{width:58px;height:76px;animation:firstNightLook 1.8s infinite ease-in-out}
@keyframes firstNightDrag{0%,12%{transform:translateY(0)}48%,84%{transform:translateY(-40px)}100%{transform:translateY(0)}}
@keyframes firstNightLook{0%,100%{transform:translateX(-10px)}50%{transform:translateX(10px)}}
#firstNightSay{position:absolute;left:50%;top:max(17%,64px);transform:translateX(-50%);z-index:24;pointer-events:none;max-width:min(88%,600px);padding:10px 20px;border-radius:8px;background:#07131cd9;color:#f3f8fb;font-size:18px;font-weight:700;line-height:1.4;text-align:center;text-wrap:balance}
#firstNightSay[data-kind=done]{background:none;color:#ffe2a8;font-size:34px;font-weight:800;text-shadow:0 2px 10px #1a0f05,0 0 2px #1a0f05}
#firstNightStop{position:absolute;inset:0;z-index:23;pointer-events:none;background:radial-gradient(circle at 50% 56%,#0000 0 24%,#120509b8 62%)}
#firstNightStop b{position:absolute;left:50%;top:max(15%,54px);transform:translateX(-50%);width:max-content;max-width:90%;text-align:center;text-wrap:balance;color:#fff;font-size:clamp(30px,5.2cqw,54px);font-weight:900;line-height:1.2;text-shadow:0 3px 14px #3a0508,0 0 3px #3a0508}
#firstNightStop[data-kind=slow]{background:none}
#firstNightStop b i{font-style:normal;color:var(--cue,#ffa53c)}
#firstNightStop kbd{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);min-width:240px;padding:12px 26px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#0d1a24e6;color:#fff;font:800 24px/1.2 system-ui,sans-serif;text-align:center;animation:firstNightKey .7s infinite alternate}
.sky-first-night-stop #tJump{z-index:25!important;background:#ff7a4a!important;color:#fff!important;border-color:#fff!important;opacity:1!important;box-shadow:0 0 0 6px #ffffff40,0 0 26px #ff7a4a!important;animation:firstNightKey .7s infinite alternate}
#firstNightStop[data-at=low] b{top:auto;bottom:calc(15% + 78px)}
#firstNightStop[data-at=low].bare b{bottom:15%}
.sky-first-tap :is(#hookMark,#blastMark){z-index:25!important;animation:firstNightTap .6s infinite alternate}
@keyframes firstNightTap{from{filter:brightness(1) drop-shadow(0 0 4px #fff)}to{filter:brightness(1.4) drop-shadow(0 0 16px #ffd98a)}}
@keyframes firstNightKey{from{filter:brightness(1)}to{filter:brightness(1.45)}}
@media(prefers-reduced-motion:reduce){#firstNightStop kbd,.sky-first-night-stop #tJump,#firstNightDemo *{animation:none!important}}
#firstNightSay[hidden],#firstNightStop[hidden]{display:none}
.fr-say #alert{top:36%}
.has-pause :is(#firstNightSay,#firstNightStop,#firstNightDemo){visibility:hidden!important}`;
  document.head.append(css);
  let box = null, stop = null, shown = '';
  function ui() {
    if (box) return; const app = $('app') || document.body;
    box = Object.assign(document.createElement('div'), { id: 'firstNightSay', hidden: true }); box.setAttribute('role', 'status');
    stop = Object.assign(document.createElement('div'), { id: 'firstNightStop', hidden: true }); stop.setAttribute('role', 'status'); app.append(box, stop);
  }
  function say(id, text) { if (root.skyControlNudge?.turning && stage !== 'lap') id = text = '';   // 行き止まりの矢印（control-nudge.js）が出ている間は、そちらだけ
    // text：1 周の間の言葉（first-lap.js）
    ui(); const key = text || id; if (shown === key) return; shown = key; box.hidden = !key; mark('fr-say', !!key); box.dataset.kind = id || ''; if (key) box.textContent = text || TEXT[id](input());
  }
  function prompt(kind) {   // 'stop'＝止めた画面・'slow'＝ゆっくり・''＝なし
    ui(); if (stop.dataset.kind === kind && stop.hidden === !kind) return; stop.dataset.kind = kind; stop.hidden = !kind; document.documentElement.classList.toggle('sky-first-night-stop', !!kind);
    if (!kind) return; say(''); stop.dataset.at = ''; stop.classList.remove('bare'); stop.style.setProperty('--cue', Y()?.shown === 'red' ? '#ff6a55' : '#ffa53c');
    stop.innerHTML = `<b>${WORDS[turnNo > 2 ? 1 : 0]}</b>${input().touch ? '' : '<kbd>Space</kbd>'}`;
  }

  // 1 周の間の、止めた画面（first-lap.js）。o：{ key: 'jump'|'mark', at: 'low', text（<i> 可）, draw() }。押すまで時間を止め、その押しをそのまま本編へ渡す
  function hold(o) {
    ui(); held = o; lost = 0; heldAt = performance.now(); frozen = true; foe = null; shown = ''; box.hidden = true; mark('fr-say', false); const t = input(), jump = o.key === 'jump';
    stop.dataset.kind = 'hold'; stop.dataset.at = o.at || ''; stop.hidden = false; stop.classList.toggle('bare', t.touch); stop.style.setProperty('--cue', '#ffc35a'); stop.innerHTML = `<b>${o.text}</b>${t.touch ? '' : `<kbd>${jump ? 'Space' : 'Q'}</kbd>`}`;
    mark('sky-first-night-stop', jump); mark('sky-first-tap', !jump); o.draw?.(); note('stop', { hold: o.name });
  }
  function free() { if (!held) return; held = null; frozen = false; stop.hidden = true; stop.dataset.kind = ''; mark('sky-first-night-stop', false); mark('sky-first-tap', false); }

  // 3 秒動かない人に、操作の絵。スマホ＝スティックの上で指が前へ・PC＝W とマウス
  let demoBox = null;
  function demo(yes) {
    if (!yes) { if (demoBox && !demoBox.hidden) { demoBox.hidden = true; mark('sky-first-demo', false); } return; } if (demoBox && !demoBox.hidden) return; const t = input();
    if (!demoBox) {
      demoBox = Object.assign(document.createElement('div'), { id: 'firstNightDemo', className: t.touch ? 'touch' : 'keys' }); demoBox.setAttribute('aria-hidden', 'true');
      demoBox.innerHTML = t.touch ? '<svg viewBox="0 0 54 66"><path d="M18 34V9a6 6 0 0 1 12 0v18l15 4a6 6 0 0 1 5 7l-3 16a10 10 0 0 1-10 8H25a10 10 0 0 1-8-4L4 42a5 5 0 0 1 7-7z" fill="#fff" stroke="#0d1a24" stroke-width="3" stroke-linejoin="round"/></svg>'
        : '<div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>' + (t.manual ? '<svg viewBox="0 0 58 76"><rect x="6" y="4" width="46" height="68" rx="23" fill="#0d1a24" stroke="#fff" stroke-width="3"/><path d="M29 14v14" stroke="#ffd98a" stroke-width="5" stroke-linecap="round"/></svg>' : '');
      (t.touch && $('stick') || $('app') || document.body).append(demoBox);   // スティックの箱の中に置く（置き場を変えても付いていく）
    }
    demoBox.hidden = false; mark('sky-first-demo', true); note('demo');
  }

  // ---------- 時間（描画は続ける。ゲームの時計 ce ごと止まる・遅くなるので、合図は押すまで同じ長さだけ残る） ----------
  let scaled = false;
  function hookTime() {
    if (scaled) return; scaled = true;
    const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
    const inner = () => old?.get ? old.get.call(root) : base;
    const mine = dt => { if (waiting && root.__game?.mode === 'play') { goSec += dt; return 0; } if (frozen) return 0; const f = inner(), k = typeof f === 'function' ? f(dt) : 1; return slowing ? Math.min(k, CFG.slow) : lapSlow ? Math.min(k, lapSlow) : k; };
    Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  }

  // ---------- 押しの受け方 ----------
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), away = () => chaser ? flat(chaser.pos, G().P.pos) : 99;
  // 今、押せば本番の判定で合う合図が出ているか（合図の追手がこの 1 体で、出てから見える時間がたった）
  const cueAge = () => { const p = Y(), q = p?.cue; return q && !q.hit && (stage === 'off' ? p.wind?.z : p.wind?.z === chaser) ? I().ceRef() - q.start : -1; };
  // 押せば本当に技が出る所か：かわしの行き先があり（本番の選び方にそのまま聞く）、同じジャンプで先につかむ滑車（ジップ）のそばでない
  const fit = z => { const p = G().P.pos; return !!root.skyAutoDodge?.preview?.(z) && !(G().ZIPS || []).some(l => Math.hypot(p.x - l.a[0], p.z - l.a[2]) < 2.5 && l.a[1] - p.y > .6 && l.a[1] - p.y < 3.6); };
  const onMark = e => { const t = e.touches?.[e.touches.length - 1] || e; return ['hookMark', 'blastMark'].some(id => { const r = $(id)?.getBoundingClientRect(); return r?.width > 0 && Math.hypot(t.clientX - r.x - r.width / 2, t.clientY - r.y - r.height / 2) < Math.max(70, r.width); }); };
  const markOn = () => ['hookMark', 'blastMark'].some(id => { const e = $(id), r = e?.checkVisibility() ? e.getBoundingClientRect() : null; return r?.width > 0 && (id !== 'hookMark' || e.classList.contains('on')) && r.x + r.width / 2 > 0 && r.x + r.width / 2 < innerWidth; });
  const isJump = e => e.type === 'keydown' ? e.code === 'Space' : !!e.target?.closest?.('#tJump');
  onInput = e => {
    if (G()?.mode === 'play' && performance.now() - freedAt < 120 && isJump(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // 同じ 1 回のタップの続き（pointerdown → touchstart）
    if (waiting && isJump(e) && goSec > .26) goKey = true;
    if (G()?.mode !== 'play' || stage !== 'chase' && !frozen) return;
    const drop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (held) {
      if (e.target?.closest?.('#firstLapSkip') || e.code === 'Enter') return; const jump = held.key === 'jump', early = performance.now() - heldAt < 260, key = e.type === 'keydown';   // 連打の人にも、止まった画面が見えるだけの間
      if (key && e.repeat) { drop(); return; }
      if (jump ? isJump(e) : key ? e.code === 'KeyQ' || e.code === 'KeyB' : onMark(e)) { if (early) { drop(); return; } const o = held; free(); if (jump) { fire = 'jump'; launch = o.launch || null; freedAt = performance.now(); drop(); } return; }
      if (key ? ['KeyF', 'KeyE', 'KeyQ', 'KeyB', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'].includes(e.code) : isJump(e)) drop();
      return;
    }
    if (frozen) {
      if (isJump(e) && !e.repeat) { frozen = false; prompt(''); fire = true; drop(); return; }   // 止まった画面の押しは、必ず技になる（strikeNow）
      if (e.type === 'keydown' && ['KeyF', 'KeyE', 'KeyQ', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'].includes(e.code)) drop();
      return;
    }
    if (!isJump(e) || away() > CFG.swallow) return;
    if (!e.repeat) { if (again && why === 'none' && clock - bit < .7) { why = 'late'; note('late'); } else if (!again) pressed = clock; }
    const age = cueAge(); if (age >= CFG.see) return;                       // 光っている：本編へ
    if ((age >= 0 || slowing) && !e.repeat) pend = true;                    // 光った直後の早い押し：押せるようになった所で出す
    drop();
  };

  // ---------- 追手 ----------
  const drop = e => { const s = I(); s.ue.remove(e.m.root); e.pool && s.ue.remove(e.pool); };
  const clear = keep => { const s = I(); for (const e of s.Jt) if (e !== keep) drop(e); s.Jt.length = 0; if (keep) s.Jt.push(keep); };
  const heading = () => { const c = G().P, v = Math.hypot(c.vel.x, c.vel.z); return v > 1.5 ? [c.vel.x / v, c.vel.z / v] : [-Math.sin(c.yaw), -Math.cos(c.yaw)]; };
  // 間の床が平らに続いているか（溝・柵をはさむと、蹴る前に追手がよじ登りで止まる）
  const level = (p, dx, dz) => { for (let k = .1; k < 1; k += .1) { const x = p.x + dx * k, z = p.z + dz * k; if (!I().near(x, z, x, z).some(b => b.solid && !b.off && b.maxY > p.y - .3 && b.maxY < p.y + .3 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ)) return false; } return true; };
  // 置く所：同じ高さで見通せる、進む向きの斜め後ろ（カメラの後ろ＝急に現れて見えない）。追いつくと、走者の脇から画面に入ってくる。
  function place(loose, front) {   // loose：近くに良い所が無い（細い道・段の途中）ので、見通しと高さの条件をゆるめる
    const g = G(), s = I(), c = g.P, [fx, fz] = heading(); let best = null, score = -1e9;
    for (const n of g.NAV.nodes) { const dx = n.x - c.pos.x, dz = n.z - c.pos.z, l = Math.hypot(dx, dz); if ((front ? l < 5 || l > 7.6 : l < CFG.away[0] || l > CFG.away[1] * (loose ? 1.6 : 1)) || Math.abs(n.y - c.pos.y) > (loose ? 1.2 : .4) || g.NAV.out[n.id].length < 3) continue;
      if (!loose && s.raycast(c.pos.x, c.pos.y + .3, c.pos.z, dx / l, 0, dz / l, l)) continue; const k = -Math.abs((dx * fx + dz * fz) / l + (front ? -.87 : .84)); if (front && (k < -.3 || !level(c.pos, dx, dz))) continue; if (k > score) { score = k; best = n; } }
    return best;
  }
  function send(loose, front) {
    const s = I(), c = G().P; again = 0; pend = false; slowing = false; litAt = -9; Y()?.forget?.(); base = Y()?.stats?.parries || 0; comeAt = clock; c.invuln = Math.min(c.invuln, s.ceRef() - .01);
    const [fx, fz] = heading(), e = chaser, d = e ? away() : 99, ahead = e && ((e.pos.x - c.pos.x) * fx + (e.pos.z - c.pos.z) * fz) / (d || 1) > -.2;
    if (e && !e.dead && !e.remove && ahead && d < 14 && Math.abs(e.pos.y - c.pos.y) < 1) { clear(e); e.atkCD = 0; return true; }   // 前に見えている追手は、置き直さずにそのまま来る
    const at = place(loose, front); if (!at) return false;
    clear(); chaser = new s.ri(at.x, at.y + .01, at.z); chaser.spawnT = .05; chaser.flank = false; chaser.speedMul = 1; chaser.yaw = Math.atan2(-(c.pos.x - at.x), -(c.pos.z - at.z)); s.Jt.push(chaser); return true;
  }

  // 1 周の間の蹴り（first-lap.js から）。teach：止めて教える・でなければ、ゆっくりになる間に自分で
  function kick(teach) {
    turnNo = teach ? 3 : 4; tries = 0; ran = still = 0; last = null; slowing = false; if (root.skyStrike && !(root.skyStrike.charges > 0)) root.skyStrike.charges = 1;
    if (send(false, true) || send(false)) go('chase'); else { go('run'); dueAt = clock; }
  }
  function toLap(ok) { slowing = frozen = false; prompt(''); say(''); if (chaser) chaser.atkCD = 9; go('lap'); root.skyFirstLap.back(ok); }
  const giveUp = () => { if (turnNo > 2) toLap(false); else release(false); };

  // ---------- 本番へ ----------
  function release(learned) {
    const s = I(), c = G().P, pitch = c.pitch, vel = { x: c.vel.x, z: c.vel.z }, keep = chaser && !chaser.dead && !chaser.remove && s.Jt.includes(chaser) ? chaser : null;
    if (keep) { s.Jt.splice(s.Jt.indexOf(keep), 1); }   // かわした追手は消さずに、本番の最初の 1 体として残す
    played = true; free(); frozen = slowing = false; prompt(''); demo(false); say(''); chaser = null; go('off'); mark('sky-first-night', false); mark1(false); mark('sky-first-run', true);
    saved.done = true; save(); s.z.t = 0; const left = api.log.findLast(l => l.stage === 'lap-skip'); root.skyFoundation?.entry?.(left ? 'fn-skip-' + left.from : 'fn-go');
    s.br({ x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw });
    c.pitch = pitch; c.vel.x = vel.x; c.vel.z = vel.z; s.z.startAt = null; if (root.skyStrike) root.skyStrike.charges = kicks;   // もう一度のときは、いつもの開幕から
    if (keep) { if (s.Jt.length >= root.skyChallenge.initial(5)) drop(s.Jt.pop()); s.Jt.push(keep); }   // 数はイージーの始まりと同じ 3 体
    try { root.skyWeaponDrops?.seedOpening?.(s.Jt.filter(e => !e.dead).map(e => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z }))); } catch { /* 武器箱は 10 秒ごとにも来る */ }
    live = true; reteach = !learned; clock = 0; shown1 = null; shownAt = -9; praise = 0; last = -1; open.clear(); waiting = true; goSec = 0; goHeld = steering(); goKey = false; if (root.skyFirstRunGuide?.state.mission) say('start'); else root.skyFirstRunGuide?.tick?.();   // カードの出る人には、カードだけ
    if (root.skyFirstLap?.done) { open.add('hook'); mark('fr-hook', true); }   // 1 周で覚えた物は、最初から出す
  }

  // 12/31 説明のカードを読む間も時計と追手が動いていた（動かずに読むと、8 秒ほどで噛まれた）：動き出すまで、世界ごと止めて待つ
  const steering = () => { const s = I(), k = s.keys, i = s.inputState; return Math.hypot(i.x || 0, i.y || 0) > .18 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some(q => k[q]); };
  function waitStart() {   // 返り値：まだ待っている
    if (!waiting) return false; const s = I(), sec = goSec, held = steering(); if (!held) goHeld = false;
    if (!(goKey || held && sec > (goHeld ? CFG.ready : .3))) { demo(!held && sec > CFG.ready); say(sec > 1 && !root.skyFirstRunGuide?.visible ? 'start' : ''); /* メニューを開くとカードは消える：戻った時に、止まった画面だけが残らないよう 1 行出す */ for (const e of s.Jt) e.anim?.(0); return true; }
    waiting = false; demo(false); note('go', { sec: +sec.toFixed(1) }); const guide = root.skyFirstRunGuide; setTimeout(() => { if (guide?.kind === 'mission') guide.dismiss(); }, Math.max(1.8, CFG.card - sec) * 1000); return false;
  }

  // ---------- 最初の本番：道具は、要る場面で 1 つずつ（出した物はそのまま残る。キーは最初から効く） ----------
  const usable = id => { const b = $(id); return !!b && !b.hidden && !b.classList.contains('empty') && b.getAttribute('aria-disabled') !== 'true'; };
  const CASES = [
    ['rescue', () => G().P.life <= root.skyChallenge.maxLives(3) / 2 && usable('tRescue'), true],
    ['flash', () => usable('tFlash') && G().zombies.filter(e => !e.dead && !(e.spawnT > 0) && Math.abs(e.pos.y - G().P.pos.y) < 2.5 && flat(e.pos, G().P.pos) < CFG.near).length >= 2, true],
    ['gun', () => { const s = I(); return !!s.U?.gunOn && (s.U.weapon | 0) !== 12; }],
    ['jumpgun', () => usable('tJumpGun')],
    ['hook', () => !!$('hookMark')?.classList.contains('on')],
    ['line', () => { const b = root.skyBlastBarrels?.barrels[1], p = G().P.pos; return !!root.skyFirstLap?.done && !!b?.active && !!root.skyTownLine?.canClimb?.() && Math.abs(p.y - b.y) < 1 && flat(p, b) < 12; }],   // 1 周で通った道は、逃げ道にもなる
  ];
  function show(name) { open.add(name); mark('fr-' + name, true); mark('fr-now-' + name, true); shown1 = name; shownAt = clock; say(name); note('open', { item: name, t: +I().z.t.toFixed(1) }); }
  function endLive() { live = reteach = frozen = false; waiting = false; demo(false); prompt(''); say(''); mark('sky-first-run', false); for (const [name] of CASES) { mark('fr-' + name, false); mark('fr-now-' + name, false); } }
  function liveStep(dt) {
    const g = G(), s = I(), c = g.P, t = s.z.t; if (g.mode === 'pause') return;
    if (g.mode !== 'play' || g.GAME.over || t < last - .5) { endLive(); return; } if (waitStart()) return; last = t; clock += dt; if (root.skyFirstLap?.done) root.skyFirstLap.carry(dt, true);   // 終わった・やり直した：次からは、いつもの画面
    if (frozen) { for (const e of s.Jt) e.anim?.(0); return; }
    // 教える間にかわせなかった人には、最初の合図でもう一度だけ止める
    if (reteach && !root.skyFirstRunGuide?.visible /* 目標のカードと言葉が重なって読めない */ && cueAge() >= CFG.see && fit(Y().wind.z) && c.onGround && ['normal', 'slide'].includes(c.state)) { reteach = false; frozen = true; foe = Y().wind.z; base = Y().stats.parries; praise = clock; note('stop', { cue: Y().shown }); prompt('stop'); return; }
    if (praise) { if (Y().stats.parries > base) { say('done'); if (clock - praise > 1.6) { praise = 0; say(''); } return; } if (clock - praise > 1) praise = 0; }
    const card = root.skyFirstRunGuide?.visible;
    if (shown1) { if (clock - shownAt < CFG.hold && !(clock - shownAt > 1 && !card && !CASES.find(k => k[0] === shown1)[2] && CASES.some(([name, due, urgent]) => urgent && !open.has(name) && due()))) return; mark('fr-now-' + shown1, false); shown1 = null; say(''); }   // 囲まれた・危ないは、急がない 1 行（フックなど）を 1 秒で追い越す
    if (t < 4 && !card && !root.skyFirstRunGuide?.missionRun /* カードが同じことを言った */) { say('start'); return; } say('');
    if (card || !c.onGround && c.state === 'normal') return;
    for (const [name, due, urgent] of CASES) if (!open.has(name) && (urgent ? t > 3 : t > CFG.calm && clock - shownAt > CFG.hold + CFG.gap) && due()) { show(name); return; }
  }

  // ---------- 1 コマごと（本編の Da の始めと終わり） ----------
  // 押しを本番の判定へ渡す。前の押しの連打よけ・空振りの待ちと、合図の 1 コマの途切れで「押したのに出ない」にならないよう、消して構えに入れてから押す
  function press(z) { const p = Y(); p.fresh(); if (z && !(z.atkT > 0)) { z.atkT = .25; z.atkCD = 0; } p.press({}); I().c.jumpBuf = .15; }
  let dodging = false; const mark1 = yes => { if (dodging !== yes) mark('sky-first-dodge', dodging = yes); };   // かわしを教えている間：ボタンは、頭の合図のときだけ光る（touch-controls.css）
  function leave() { root.skyFoundation?.entry?.(api.at); free(); frozen = slowing = false; prompt(''); demo(false); say(''); chaser = null; root.skyFirstLap?.stop(); go('off'); mark('sky-first-night', false); mark1(false); }   // 本番の前にやめた
  function before() {
    const g = G(), s = I(); if (!g || !s) return;
    const fired = fire === 'jump';
    if (fire) { const kind = fire; fire = false; if (g.mode === 'play') { if (kind === 'jump') { const f = launch; launch = null; if (!f?.()) I().c.jumpBuf = .15; } else press(foe); } }
    const flying = ['plane', 'glide'].includes(root.skyParaglider?.phase);
    if (g.mode === 'menu' || g.mode === 'over') { if (stage !== 'off') leave(); return; }
    if (g.mode !== 'play' || played) return;
    if (flying && !['off', 'air'].includes(stage)) leave();   // 練習の途中で「やり直す」
    if (stage === 'off') {
      if (!api.spot) { mark('sky-first-night', false); root.skyFoundation?.beginRound?.(); return; }   // ほかの難易度を選んだ
      if (!flying) { played = true; mark('sky-first-night', false); root.skyFoundation?.beginRound?.(); root.skyEntry?.guide?.(); return; }   // 滑空の無い始まり方：練習なしの、いつものラン
      hookTime(); ui(); mark('sky-first-night', true); turnNo = 1; ran = still = 0; last = null; tries = 0; chaser = null; clock = 0; root.skyEntry?.coach?.stop?.(); kicks = root.skyStrike?.charges || 0; go('air');
      s.seal?.(); saved.n = (saved.n || 0) + 1; save(); root.skyFoundation?.entry?.(api.at);   // 練習の分は、ランの記録に残さない（本番の開始 br で、新しく取り始める）
    }
    if (stage === 'lap') root.skyFirstLap.before(fired);
    if (stage === 'chase' && pend && !frozen && cueAge() >= CFG.see) { pend = false; press(chaser); }
    mark1(['chase', 'done', 'run'].includes(stage) && (turnNo === 2 || stage !== 'run') && turnNo !== 3);
  }
  function after(dt) {
    if (live) { liveStep(dt); return; }
    if (stage === 'off') return; const g = G(), s = I(), c = g.P, z = s.z, full = root.skyChallenge.maxLives(3); if (g.mode !== 'play') return; clock += dt;
    if (stage === 'air') {
      clear(); if (root.skyParaglider.holding()) { if (c.pos.y < CFG.spot.y + CFG.pull) { turn(CFG.yaw, dt * 2.6); c.pitch += (-.34 - c.pitch) * Math.min(1, dt * 2); } return; }   // 降りながら、道の方へ視点を回しておく
      root.skyWeaponDrops?.reset?.(); c.yaw = CFG.yaw; go('run');
    }
    const lap = stage === 'lap' || turnNo > 2;
    if (!lap && root.skyStrike?.charges) root.skyStrike.charges = 0;   // 回し蹴りは本番から。蹴られて飛ぶ体はランの時計で動くので、時計を止めている間に出すと、その追手が固まったままになる
    const bitten = c.life < full; z.t = Math.min(z.t, lap ? root.skyFirstLap.cap : .05); z.spawnT = 3; c.life = full;
    if (lap && root.skyFirstLap.skipping) { free(); if (stage !== 'lap') toLap(false); }
    if (frozen) { held?.draw?.(); if (held?.key === 'mark') { lost = markOn() ? 0 : lost + 1; if (lost > 15) { lost = 0; free(); return; } }   // 印が消えた（カメラが回った）：押す物が無いまま止めておかない
      for (const e of s.Jt) e.anim?.(0); return; }   // 描く前に姿勢を作り直す（しないと、噛みつきの溜めの絵が毎コマ重なって、体が浮き上がる）
    offRail(dt);
    const ground = c.onGround && ['normal', 'slide'].includes(c.state);
    if (stage === 'run') {
      const v = Math.hypot(c.vel.x, c.vel.z), step = last ? flat(c.pos, last) : 0; last = { x: c.pos.x, z: c.pos.z }; if (step < 1) ran += step; still = v < .5 ? still + dt : 0; demo(still > CFG.demo);
      if (turnNo === 1) {
        clear();
        // 倒し方が足りないと、縁で止まって跳ばない（gap-auto.js は倒し切った向きだけを走りと見る）。止まりかけたら、その一言に替える。
        const push = Math.hypot(s.inputState.x || 0, s.inputState.y || 0) > .18 || g.keys.KeyW || g.keys.ArrowUp, low = lowAhead(); slow = push && ground && v < (input().touch ? 4 : 1.2) ? slow + dt : Math.max(0, slow - dt * 2);
        say(low ? 'rail' : slow > .8 ? 'push' : ran < 5 || still > CFG.demo ? 'move' : 'free');
      } else { if (chaser) chaser.atkCD = 9; say(['second', 'third', 'fourth'][turnNo - 2]); }
      const need = turnNo === 1 ? CFG.ran : turnNo === 2 ? CFG.again : 2, waited = clock - since; if (!(ran >= need && waited > (turnNo > 2 ? .3 : CFG.rest) || waited > (turnNo === 1 ? CFG.idle : 9))) { dueAt = clock; return; }
      if (turnNo === 4 && waited > 3) { toLap(false); return; }
      if (ground && (turnNo > 2 && send(false, true) || send(clock - dueAt > 2))) { demo(false); go('chase'); }
      return;
    }
    if (stage === 'chase') {
      if ((Y()?.stats?.parries || 0) > base) { slowing = false; prompt(''); go('done'); say(turnNo > 2 ? 'kicked' : 'done'); box.dataset.kind = 'done'; okAt = 0; return; }
      if (bitten) { why = clock - pressed < 1.6 ? 'early' : 'none'; bit = clock; note('bite', { why }); slowing = false; prompt(''); again = clock + 2.4; tries++; pend = false; litAt = -9; }
      if (again) { chaser.atkCD = 9; say(why); if (clock < again || root.skyBite?.locked || !ground) return; if (turnNo === 4 || tries >= CFG.tries || !send() && !send(true)) giveUp(); return; }
      if (s.Jt.includes(chaser) && (!ground || (chaser.atkT > 0 || cueAge() >= 0) && !fit(chaser))) { if (chaser.atkT > 0) chaser.atkT = 0; chaser.atkCD = Math.max(chaser.atkCD || 0, .3); }   // 跳んでいる間と、押しても技が出ない所（狭い段・滑車のそば）では噛まない
      const age = cueAge(), lit = age >= 0 && ground;
      if (turnNo % 2) { say(turnNo === 1 ? 'first' : 'third'); if (lit && age >= CFG.see) { frozen = true; foe = chaser; note('stop', { cue: Y().shown }); prompt('stop'); return; } }
      else {   // 走者が止まりかけると、合図は 1〜2 コマおきに消えたり出たりする（近づく速さから読むため）。いちど光ったら、離れるまで続きとして見せる
        // 12/31 言葉とボタンの光は、頭の合図と一緒に出して一緒に消す（1〜2 コマの途切れだけつなぐ）。前は合図が消えた後も 0.6 秒光っていて、光ったのを見て押してもただ跳ぶ所があった
        if (lit) litAt = clock; const near = clock - litAt < .6 && away() < 2.8, glow = near && clock - litAt < CFG.glow; if (!near) pend = false;
        slowing = near && !pend; prompt(slowing && glow ? 'slow' : ''); if (!(slowing && glow)) say(turnNo === 2 ? 'second' : 'fourth');   // 早く押した人は、時間を戻して、すぐに技へつなぐ
      }
      if (!s.Jt.includes(chaser) || chaser.dead || clock - comeAt > (turnNo > 2 ? 4 : CFG.lost)) { if (++tries >= CFG.tries || turnNo > 2) giveUp(); else if (!(turnNo > 2 && send(false, true)) && !send()) send(true); }   // 来られない・落ちたら置き直す
      return;
    }
    if (stage === 'done') {   // 技が終わって床に着いたら、次へ
      if (chaser) chaser.atkCD = 9;
      if (root.skyAutoDodge?.flying || root.skyStrike?.move || root.skyStrike?.film) { okAt = 0; return; }
      okAt += dt; if (okAt < CFG.after || !ground) return;   // 跳び続ける人も、着いた 1 コマで先へ進む
      if (turnNo > 2) { toLap(true); return; }
      if (turnNo === 1) { turnNo = 2; tries = 0; ran = still = 0; last = null; go('run'); } else if (root.skyFirstLap) { go('lap'); root.skyFirstLap.start({ input, say: (text, kind) => say(kind, text), slow: k => { lapSlow = k; }, clear, hold, free, kick }); } else { if (chaser) chaser.atkCD = 1; release(true); }
      return;
    }
    if (stage === 'lap') {   // 基本を覚えた後の 1 周（first-lap.js）。かわした追手は、画面から外れたら片づける
      for (const e of s.Jt) e.atkCD = 9; if (chaser) { const f = c.yaw, d = flat(chaser.pos, c.pos); if (d > 12 || (chaser.pos.x - c.pos.x) * -Math.sin(f) + (chaser.pos.z - c.pos.z) * -Math.cos(f) < -1) { clear(); chaser = null; } }
      if (root.skyFirstLap.tick(dt)) { root.skyFirstLap.stop(); clear(); chaser = null; release(true); }
    }
  }
  // 進む先 2.6 m に、跳んで越える低い物があるか（膝の高さでは当たり、胸の高さは空いている）
  function lowAhead() { const c = G().P, [x, z] = heading(), hit = h => !!I().raycast(c.pos.x, c.pos.y + h, c.pos.z, x, 0, z, 2.6); return c.onGround && hit(.4) && !hit(1.5); }
  // 柵の上で止まった人を、押している方へ降ろす（幅 0.5 m では助走が取れず、縁のブレーキで降りられない）
  let railT = 0;
  function offRail(dt) {
    const g = G(), c = g.P, p = c.pos, w = root.skyFollowCamera?.wish || root.skyAutoDodge?.wishNow, on = c.onGround && c.state === 'normal' && Math.abs(p.y - 9) < .05 && p.x < -10.6 && p.z > -3.2 && p.z < -1.9 && w; railT = on && Math.abs(c.vel.z) < 1 ? railT + dt : 0; if (railT < .18) return;
    railT = 0; const n = Math.hypot(w.x, w.z) || 1; c.vel.set(w.x / n * 3, 2.6, w.z / n * 3); c.onGround = false; c.coyote = 0;
  }
  function turn(want, k) { const c = G().P, d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); c.yaw += d * Math.min(1, k); }
  root.skyContextTutorial = { beforeFrame: before, afterFrame: after, freezePlayer: false, worldPaused: false, active: false };   // 本編にある、今は使われていない差し込み口

  // 湧きを止める・イージーで始める
  const attach = setInterval(() => {
    const search = root.skyZombieSearch, select = $('challengeDifficulty'), button = $('bStart'); if (!search?.suppressSpawns || !select || !button) return; clearInterval(attach);
    const old = search.suppressSpawns.bind(search); search.suppressSpawns = () => stage !== 'off' || old();
    const drops = root.skyWeaponDrops, fall = drops?.step?.bind(drops); if (fall) drops.step = dt => stage === 'off' ? fall(dt) : undefined;   // 教える間は、武器箱を落とさない
    const pace = search.speed?.bind(search); search.speed = (e, v) => e === chaser && stage !== 'off' ? stage === 'chase' && !again ? turnNo > 2 ? 6 : CFG.chase : 3 : pace ? pace(e, v) : v;
    if (forced && select.value !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change', { bubbles: true })); }
  }, 100);
  root.skyFirstLapInstall?.();
  }
})(window);

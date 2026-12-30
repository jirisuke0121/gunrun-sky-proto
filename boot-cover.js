// 読み込み中の 1 枚（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 2 章）。<head> の一番最初に読む。
// 前は、約 230 個のファイルが全部走り終わるまで画面が真っ黒だった（M1 の Mac で 3.1 秒、4 Mbps の回線で 7 秒）。入門へ移るときは小さな輪だけ、
// 本番へ移るときは「旧市街」とだけ出て、どこへ向かっているのか分からなかった。どのページも同じ 1 枚にする：絵・行き先・進み具合の棒。
//   ・ホームと初回カード … 題とホームの絵。ホームが組み上がったら（DOMContentLoaded）外す。棒の続きは開始ボタンの中（--sky-load）
//   ・?go=1（入門の後の本番・別のマップ） … 行き先。#homeGoCover。外すのは home-focus.js
//   ・入門（?learn） … 行き先。最初の画面が出たら外れる（guided-intro.js が html.sky-learn-booting を消す）
// 行き先の文字は、出ていくページが訳した物を sessionStorage で渡す（このページの辞書が届く前に出すため）。無ければ題だけ。
// 棒は、本当に終わった物だけを数える（ファイル → 人物 → 銃・ゾンビ・演出 → シェーダー）。戻らない。
(() => {
  const params = new URLSearchParams(location.search), root = document.documentElement, NEXT = 'sky.boot-next';
  const go = params.get('go') === '1' && params.get('mapGo') !== '0', learn = params.has('learn') && /canyon\.html$/.test(location.pathname);
  const plain = window.skyOwnerReplay || ['ownerReplay', 'replay', 'practice'].some(k => params.has(k));   // 再生と練習場は前のまま
  const kind = go ? 'go' : learn ? 'learn' : plain ? '' : 'home', temple = /temple\.html$/.test(location.pathname);
  // 辞書より先に出す物は、題（日本語か、それ以外か）だけ。選び方は i18n.js と同じ
  const code = (() => { let v = params.get('lang'); try { v ||= localStorage.getItem('sky.lang'); } catch {} v = String(v || 'auto').toLowerCase();
    return v !== 'auto' ? v : String((navigator.languages?.length ? navigator.languages : [navigator.language]).find(x => /^(ja|en|th|vi|pt|tr|es)\b/i.test(x)) || 'en').toLowerCase(); })();
  const ja = code.startsWith('ja'), name = ja ? ['空中回廊', '追跡'] : ['Zombie Parkour', 'Escape'];
  const css = `
#skyBoot,#homeGoCover{position:fixed;inset:0;z-index:2147482000;box-sizing:border-box;display:grid;place-content:end start;visibility:visible;overflow:hidden;background:#0a0f16;color:#f6f1e7;font-family:"Hiragino Sans","Noto Sans JP",system-ui,sans-serif;text-align:left;
 padding:max(16px,env(safe-area-inset-top)) max(32px,env(safe-area-inset-right)) max(34px,env(safe-area-inset-bottom)) max(36px,env(safe-area-inset-left));user-select:none;-webkit-user-select:none}
#skyBoot[hidden],#homeGoCover[hidden]{display:none}
.sb-pic{position:absolute;inset:0;background:46% 34%/cover no-repeat}
.sb-pic::after{content:"";position:absolute;inset:0;background:radial-gradient(95% 78% at 0% 100%,#0a0f16f5 0%,#0a0f16d0 30%,#0a0f1666 50%,#0a0f1600 68%),linear-gradient(0deg,#0a0f16c0 0%,#0a0f1600 28%)}
.sb-box{position:relative;display:grid;gap:10px;justify-items:start;max-width:min(620px,86vw)}
.sb-box>*{margin:0}
.sb-box em{padding:3px 12px;border-radius:4px;background:#e8805a;color:#160d08;font-size:13px;font-weight:800;line-height:1.5;font-style:normal;letter-spacing:.06em}
.sb-box b{font-size:clamp(34px,6.2vw,76px);font-weight:900;line-height:1.05;letter-spacing:.05em;color:#fff;text-shadow:0 3px 26px #000b}
.sb-box b span{margin-left:.32em;font-size:.52em;letter-spacing:.14em;color:#ff9f70}
.sb-latin b{font-style:italic;text-transform:uppercase;letter-spacing:0;line-height:.96}.sb-latin b span{display:block;margin:0;font-size:1em;letter-spacing:0}
/* 読み終わって「タップしてスタート」を待つ間（home-focus.js の data-tap）：棒の場所が、ホームの開始ボタンと同じ形のボタンになる */
#homeGoCover[data-tap]{cursor:pointer}#homeGoCover[data-tap] i,#homeGoCover[data-tap] small{display:none}
#homeGoTap{--cut:18px;min-width:min(330px,80vw);min-height:60px;margin-top:6px;padding:10px calc(32px + var(--cut));border:0;background:linear-gradient(180deg,#ffb36b 0%,#f08a3c 100%);color:#1a0e08;font:italic 900 21px/1.3 "Hiragino Sans","Noto Sans JP",system-ui,sans-serif;cursor:pointer;clip-path:polygon(var(--cut) 0,100% 0,calc(100% - var(--cut)) 100%,0 100%)}
#homeGoTap:active{transform:translateY(2px)}
.sb-box p{font-size:clamp(15px,1.75vw,21px);font-weight:700;line-height:1.45;color:#f6f1e7;text-shadow:0 2px 14px #000d}
.sb-box i{display:block;width:min(330px,70vw);height:6px;margin-top:6px;border-radius:3px;background:#ffffff2b;overflow:hidden}
.sb-box u{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#f08a3c,#ffb36b);transform-origin:left center;transform:scaleX(.02);transition:transform .35s ease-out}
.sb-box small{min-height:1.5em;font-size:13px;line-height:1.5;color:#cfd8de;text-shadow:0 1px 8px #000d}
.sb-box [hidden],.sb-box :empty:not(u){display:none}
@media(max-height:520px){.sb-box{gap:6px}.sb-box b{font-size:34px}.sb-box p{font-size:15px}#skyBoot,#homeGoCover{padding-left:max(22px,env(safe-area-inset-left));padding-bottom:max(22px,env(safe-area-inset-bottom))}}
html:not(.sky-learn-booting) #skyBoot[data-kind=learn]{display:none}
@media(prefers-reduced-motion:reduce){.sb-box u{transition:none}}`;
  const style = document.createElement('style'); style.id = 'skyBootStyle'; style.textContent = css; document.head.append(style);
  const read = () => { try { const v = JSON.parse(sessionStorage.getItem(NEXT) || 'null'); sessionStorage.removeItem(NEXT); return v && Date.now() - v.at < 30000 ? v : null; } catch { return null; } };
  const next = go || learn ? read() : null;
  let prevPage = null; try { prevPage = sessionStorage.getItem('sky.prev-page'); sessionStorage.removeItem('sky.prev-page'); } catch {}   // page-release.js：前のページを手放せたか
  // 旧市街の絵は、難易度の場所ごとに 4 枚（12/27、docs/HOME_PLACES_2026-12-27.md）。同じ構図なので、ホームが組み上がったときに絵が飛ばない。
  // 初めての人（難易度の保存が無い）は、初回カードと同じ城の絵。決め方は scenery-option.js の skyHomePlace と同じ（あちらはこの後に読まれる）
  const PLACES = { castle: './assets/lobby/old-town-chase.webp?v=20261227key', sea: './assets/lobby/place-sea.webp?v=20261227key', ruins: './assets/lobby/place-ruins.webp?v=20261227key', stars: './assets/lobby/place-stars.webp?v=20261227key' };
  const savedPlace = () => {
    let look = null, level = null; try { look = localStorage.getItem('gunrun-scenery-v1'); level = localStorage.getItem('gunrun-challenge-difficulty-v1'); } catch {}
    const world = params.get('world') || look;
    if (PLACES[world]) return world;
    if (navigator.webdriver && !params.has('climb') || params.get('climb') === '0' || ['town', 'neon'].includes(world)) return 'castle';
    return { easy: 'sea', normal: 'ruins', extreme: 'stars' }[level] || 'castle';
  };
  const picture = (map, place) => map === 'temple' ? './assets/lobby/post/temple.webp?v=20261227-isles' : PLACES[place] || PLACES[savedPlace()];
  let el = null, value = .02;
  // words: { kicker, title, line, map }。title が無ければゲームの題
  function build(id, words = {}) {
    const box = document.createElement('div'); box.id = id; box.dataset.kind = id === 'skyBoot' ? kind : 'go';
    box.setAttribute('role', 'progressbar'); box.setAttribute('aria-valuemin', '0'); box.setAttribute('aria-valuemax', '100');
    box.innerHTML = '<div class="sb-pic" aria-hidden="true"></div><div class="sb-box' + (ja ? '' : ' sb-latin') + '"><em></em><b></b><p></p><i aria-hidden="true"><u></u></i><small></small></div>';
    box.firstChild.style.backgroundImage = `url('${picture(words.map || (temple ? 'temple' : 'old-town'), words.place)}')`;
    write(box, words); return box;
  }
  function write(box, words) {
    const q = s => box.querySelector(s), title = q('b');
    q('em').textContent = words.kicker || ''; q('p').textContent = words.line || ''; if (words.note !== undefined) q('small').textContent = words.note;
    if (words.title) title.textContent = words.title; else { title.textContent = name[0]; title.append(Object.assign(document.createElement('span'), { textContent: name[1] })); }
  }
  function paint() {
    const text = `scaleX(${value.toFixed(3)})`, percent = String(Math.round(value * 100));
    for (const box of [el, document.getElementById('homeGoCover')]) if (box && box.getAttribute('aria-valuenow') !== percent) { box.setAttribute('aria-valuenow', percent); box.querySelector('u').style.transform = text; }
    for (const id of ['bStart', 'onbStart']) document.getElementById(id)?.style.setProperty('--sky-load', value.toFixed(3));   // ホームと初回カードの開始ボタン（押せるまでは、ボタンの中が棒）
  }
  // ---- 進み具合 ----
  const files = new Set(), parts = { human: 0 }, expected = +(document.currentScript?.dataset.files || 0) || 230;
  const count = event => { const t = event.target, u = t?.src || t?.href; if (u && /\.(js|css)(\?|$)/.test(u)) files.add(u); };
  document.addEventListener('load', count, true);   // window では拾えない（部品の load は window まで届かない）
  function measure() {
    const d = document.body?.dataset || {}, load = window.skyShaderLoad, sound = window.skyCombatFeedbackAssets;
    const human = d.skyHumanLoaded === 'true' ? 1 : parts.human * .8;
    return .5 * Math.min(1, files.size / expected) + .24 * human + .05 * (window.__skyUpgrade?.loaded?.hg ? 1 : 0) + .06 * (d.skyZombieReady === 'true' ? 1 : 0)
      + .03 * (!sound || sound.phase === 'ready' ? (d.skyGameExtensionsReady === 'true' ? 1 : 0) : 0) + .12 * (load ? { wait: 0, build: .4, draw: .9, done: 1 }[load.phase] || 0 : human);
  }
  const early = new Map(), key = url => { try { return new URL(url, document.baseURI).href; } catch { return String(url); } };   // baseURI：確認用のページは srcdoc の枠で開く（location は about:srcdoc）
  // 中身まで読んでおく（読まずに置くと、ブラウザが途中で受け取りを止める）。受け取った量は棒に出す
  async function receive(url) {
    const response = await fetch(url), total = +response.headers?.get?.('content-length') || 0, human = /human-gunrun-animated\.glb/.test(url);
    const parts_ = [], reader = total && response.body?.getReader ? response.body.getReader() : null; let got = 0;
    if (!reader) return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts_.push(value); got += value.length; if (human) parts.human = Math.max(parts.human, Math.min(1, got / total)); }
    return new Response(new Blob(parts_), { status: response.status, headers: response.headers });
  }
  const boot = window.skyBoot = {
    kind, places: PLACES, get value() { return value; }, get el() { return el || document.getElementById('homeGoCover'); }, files,
    // <body> が開いた直後に呼ぶ（index.html・canyon.html・temple.html）
    mount() {
      if (!kind || !document.body || el) return;
      el = build(go ? 'homeGoCover' : 'skyBoot', go || learn ? next || {} : {}); root.append(el); paint();
      // 読み込み中に触った 1 回で、音の許可を取る（ページをまたぐと許可が切れる端末。前は home-focus.js が走ってから受けていた）
      if (go) el.addEventListener('click', event => { if (event.isTrusted) window.skyAudioRecovery?.unlock?.('cover'); });
      if (kind === 'home') { const off = () => boot.hide(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', off, { once: true }); else off(); setTimeout(off, 45000); }
    },
    // 開始ボタンが開くまでに要る大きい素材（人物 2 MB・ゾンビ・銃）。コードを全部頼み終わった所（<body> の終わり）で取りに行く：
    // 前は、人物を頼むのがコードを全部「走らせた」後だった。先頭で頼むと、細い回線ではコードの方が待たされた（測定は設計書の 4 章）。
    // <link rel="preload" as="fetch"> は使わない（受け取る側の条件が少しでも違うと、2 MB を二重に取る）。
    late(urls) { for (const url of urls) if (!early.has(key(url))) { const got = receive(url); got.catch(() => {}); early.set(key(url), got); } },
    // 先に頼んだ物を受け取る（1 回だけ。頼んでいなければ null）。human-view.js・zombie-base.js・zombie-near.js・本体の読み込み
    take(url) { const got = early.get(key(url)); early.delete(key(url)); return got || null; },
    at(v) { value = Math.max(value, Math.min(1, v)); paint(); },
    say(words) { const box = boot.el; if (box) write(box, words); },
    hide() { if (el && el.id === 'skyBoot') { el.remove(); el = null; } },
    // 別のページへ移る直前：いまのページにすぐ行き先を出し（押した手応え）、次のページにも同じ物を出す。文字は訳して渡す
    leave(words) {
      window.skyPageRelease?.arm();   // 12/30 移ったら、このページの町・画像・音をその場で手放す（page-release.js）
      const tr = v => v ? window.skyI18n?.tr?.(v) ?? v : '', out = { kicker: tr(words.kicker), title: tr(words.title), line: tr(words.line), note: tr('読み込み中…'), map: words.map || '', place: words.place || '' };
      try { sessionStorage.setItem(NEXT, JSON.stringify({ ...out, at: Date.now() })); } catch {}
      const old = document.getElementById('homeGoCover'); if (old) { old.remove(); if (el === old) el = null; }
      value = .02; const box = build('homeGoCover', out); root.append(box); paint(); return box;
    },
  };
  // ブラウザの「戻る」で、出ていったときのままのページが戻ってきたら、出ていく 1 枚を外す
  addEventListener('pageshow', event => { if (event.persisted) document.getElementById('homeGoCover')?.remove(); });
  // 実機でどれだけ待たせているか（プレイ記録の diagnostics.perf.load。gpu-caps.js が載せる）：最初に何か出た・コードが走り終わった・押せるようになった ms、
  // シェーダーの待ち、前に開いて覚えていた端末か
  function remember() {
    const seen = name => performance.getEntriesByName(name)[0]?.startTime, nav = performance.getEntriesByType('navigation')[0], core = performance.getEntriesByType('resource').find(e => /\/three-core\.js/.test(e.name)), load = window.skyShaderLoad, ms = v => Number.isFinite(v) ? Math.round(v) : null;
    boot.times = { paint: ms(seen('first-contentful-paint')), code: ms(nav?.domContentLoadedEventEnd), ready: ms(performance.now()), shaders: load?.on ? load.ms : null, late: !!load?.late, cached: core ? core.transferSize === 0 : null, page: kind, prev: prevPage };
  }
  let timer = setInterval(() => {
    if (!document.body) return;
    const ready = window.skyStartReadiness?.ready; if (ready) remember();
    value = Math.max(value, Math.min(kind === 'go' ? .92 : 1, measure())); if (ready && kind !== 'go') value = 1;
    paint(); if (ready) { clearInterval(timer); document.removeEventListener('load', count, true); }
  }, 80);
})();

// Y8 の途中の広告（2026-12-24、docs/Y8_ADS_2026-12-24.md）。提出 zip の index.html にだけ入る（tools/make_release_zip.py）。GitHub 版には無い。
//   出す所：結果画面の「もう一度逃げる」「次は◯◯に挑戦」を押したとき（同じページで次のランが始まるときだけ）
//   出す回：その端末の 4 回目のランから・前の広告から 180 秒以上（Y8 の上限と同じ）。1〜3 回目は SDK を呼ばない
//   出せないとき：待たせない（SDK が無い・準備前はその場で始める。返事が遅ければ 3 秒で始め、後から来た広告は断る）
//   出した後：いきなり始めず、「クリックしてスタート」を 1 回押してもらう（広告を閉じる間に捕まらない・音とマウスの固定の許可が取れる）
(root => {
  const RULE = { firstRun: 4, gap: 180, wait: 3, max: 120 }, KEY = 'gunrun-y8-ads-v1', doc = document;
  const memory = { runs: 0, last: 0 };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { runs: Math.max(memory.runs, v.runs | 0), last: Math.max(memory.last, +v.last || 0) }; } catch { return { ...memory }; } };
  const write = v => { Object.assign(memory, v); try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch {} };
  const sdk = () => { try { return typeof y8Sdk !== 'undefined' && y8Sdk?.showAd ? y8Sdk : null; } catch { return null; } };
  let ready = false, busy = false, pass = false, cover = null, restore = null, log = [];
  const due = () => { const v = read(), since = (Date.now() - v.last) / 1000; return v.runs + 1 >= RULE.firstRun && (since >= RULE.gap || since < 0); };

  // 広告の間はゲームの音を止める。画面に戻ったとき等に audio-recovery.js が鳴らし直すので、その間だけ resume を止めておく。
  function hush() {
    if (restore) return;
    const ctx = root.__skyInternals?.Ut?.ctx, clips = [...doc.querySelectorAll('audio,video')].filter(x => !x.muted);
    for (const x of clips) x.muted = true;
    if (ctx) { ctx.resume = () => Promise.resolve(); ctx.suspend().catch(() => {}); }
    restore = () => { restore = null; for (const x of clips) x.muted = false; if (ctx) { delete ctx.resume; ctx.resume().catch(() => {}); } };
  }
  function showCover() {
    if (cover) return;
    cover = doc.createElement('div'); cover.id = 'y8AdCover'; cover.dataset.state = 'wait';
    cover.style.cssText = 'position:fixed;inset:0;z-index:100000;display:grid;place-items:center;background:rgba(8,12,18,.82);touch-action:none';
    doc.body.append(cover);
  }
  function hideCover() { cover?.remove(); cover = null; }
  // 広告の後の「クリックしてスタート」。訳は i18n.js の辞書にある言葉だけを使う。
  function askStart(go) {
    showCover(); cover.dataset.state = 'tap';
    const button = doc.createElement('button'); button.id = 'y8AdStart'; button.type = 'button';
    button.textContent = matchMedia('(any-pointer: coarse)').matches ? 'タップしてスタート' : 'クリックしてスタート';
    button.style.cssText = 'font:700 20px/1.2 system-ui,sans-serif;padding:18px 34px;border:0;border-radius:12px;background:#f0b060;color:#1a130a;cursor:pointer';
    cover.addEventListener('click', event => { event.stopPropagation(); hideCover(); go(); }, { once: true });
    cover.append(button); button.focus({ preventScroll: true });
  }
  function run(button) {
    const api = sdk(); let state = 'asked', shown = false, timer = 0, slow = 0;
    busy = true;
    const go = () => { busy = false; pass = true; try { button.click(); } finally { pass = false; } };
    const end = why => {
      if (state === 'ended') return; state = 'ended'; clearTimeout(timer); clearTimeout(slow); log.push(why);
      restore?.();
      // 広告が出たか、待つ間に操作の許可が切れたら、押してもらってから始める。
      if (shown || root.navigator.userActivation?.isActive === false) { if (cover) cover.replaceChildren(); askStart(go); } else { hideCover(); go(); }
    };
    slow = setTimeout(() => { if (state === 'asked') showCover(); }, 250);
    timer = setTimeout(() => end('slow'), RULE.wait * 1000);
    const call = {
      type: 'next', name: 'retry',
      beforeAd() {
        if (state === 'ended') throw Error('y8-ads: too late, the run has started');   // SDK は beforeAd の後に広告を出す。ここで止めれば、プレイ中に出ない
        state = 'showing'; shown = true; clearTimeout(timer); timer = setTimeout(() => end('stuck'), RULE.max * 1000);
        hush(); showCover(); write({ ...read(), last: Date.now() });
      },
      afterAd() { if (state !== 'ended') write({ ...read(), last: Date.now() }); },
      adBreakDone(info) { end(info?.breakStatus || 'done'); },
    };
    try { Promise.resolve(api.showAd(call)).catch(() => end('error')); } catch { end('error'); }
  }
  root.skyY8Ads = { RULE, ready() { ready = true; }, get state() { return { ...read(), ready, busy, due: due(), log: [...log] }; } };

  // ページの処理が全部付いた後に付ける：名前を聞く画面（onboarding.js、document の capture）が先に受け、名前が決まった後の押し直しをここで受ける。
  doc.addEventListener('DOMContentLoaded', () => setTimeout(() => {
    const f = root.skyFoundation, begin = f?.beginRound;
    if (!begin) return;
    f.beginRound = function (...args) { const v = read(); write({ ...v, runs: v.runs + 1 }); return begin.apply(this, args); };
    // 「次は◯◯に挑戦」は、難易度を決めてから #unityRetry を押す作り（difficulty-unlock.js）なので、ここだけで両方を受ける。もう一方のマップへ移るときは通らない。
    doc.addEventListener('click', event => {
      const button = event.target.closest?.('#unityRetry');
      if (!button || pass) return;
      if (busy) { event.preventDefault(); event.stopImmediatePropagation(); return; }
      if (!ready || !sdk() || !due() || button.disabled) return;
      event.preventDefault(); event.stopImmediatePropagation(); run(button);
    }, true);
    // 広告を待つ間・広告の間は、R・Space で裏のランが始まらないようにする（「スタート」のボタンの Enter・Space は通す）。
    root.addEventListener('keydown', event => { if (busy && event.target?.id !== 'y8AdStart') { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  }, 0));
})(window);

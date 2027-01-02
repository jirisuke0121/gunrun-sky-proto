// 振り切った瞬間の見返り（2026-12-06）。
// 振り切りの判定（survival-score.js の createTracker）が出たとき、従来の小さな通知（combat-feedback.js）の代わりに：
//   1. 画面の上のほうに大きく「追手を撒いた」。中央はふさがない（top 17%）。
//      2026-12-13：点にならない回数（×N）と COMBO ×n は出さない（本人「点にならないならいらない」）。
//   2. 自動追従カメラのときだけ、カメラを約1.3秒だけ少し引いて上げる（dash-boost.js の camera が読む）。
//      マウス・FPS操作で自分で視点を動かしている人のカメラは動かさない。視線の向きは変えない。
//   BGM が一瞬抜けるのは run-music.js の release（既存）。
// プレイの邪魔をしない決まり：
//   - 操作は止めない。スロー・時間停止なし。点数・判定・ランキングは変えない（見た目だけ）。
//   - 次の追手が近い（水平 nearRadius m 以内・高さ差 nearHeight m 以内）なら大きな演出は出さず、従来の小さな通知だけ。
//   - 動きを減らす設定（prefers-reduced-motion）ではカメラを動かさない。
// `?shakeMoment=0` で従来どおり（小さな通知だけ）。
(() => {
  const off = /[?&]shakeMoment=0(&|$)/.test(location.search);
  const CONFIG = Object.freeze({
    nearRadius: 10, nearHeight: 4,
    duration: 1.4,               // s 文字が出ている長さ
    camDuration: 1.3,            // s カメラが引いて戻るまで
    camRise: .28, camHold: .5,   // s 引く・保つ（残りで戻る）
    pullDistance: 1.2, pullHeight: .6  // m
  });
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const tr = s => window.skyI18n?.tr(s) || s;
  let node = null, shownAt = -1, camAt = -1, camOn = false, raf = 0, shown = 0, skipped = 0;
  const now = () => performance.now() / 1000;

  function ensureNode() {
    if (node) return node;
    const style = document.createElement('style');
    style.textContent = `#shakeMoment{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 17%);transform:translate(-50%,0);z-index:40;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;will-change:transform,opacity}
#shakeMoment[hidden]{display:none}
.has-pause #shakeMoment{visibility:hidden}
#shakeMoment .sm-main{display:flex;align-items:baseline;gap:10px;padding:6px 18px 7px;border-radius:6px;background:linear-gradient(90deg,#162d29cc,#1c302bcc);border-bottom:2px solid #73c9adcc;color:#e9f5dc;font-weight:700;letter-spacing:.04em;white-space:nowrap}
#shakeMoment .sm-label{font-size:22px}
#shakeMoment .sm-count{font-size:34px;color:#ffdfa0;line-height:1}
#shakeMoment .sm-count:empty{display:none}
#shakeMoment .sm-combo{font-size:13px;font-weight:700;color:#99dcc3;letter-spacing:.12em}
#shakeMoment .sm-combo:empty{display:none}
@media (max-height:430px){#shakeMoment .sm-label{font-size:18px}#shakeMoment .sm-count{font-size:28px}}`;
    document.head.appendChild(style);
    node = document.createElement('div');
    node.id = 'shakeMoment'; node.hidden = true; node.setAttribute('aria-live', 'polite');
    node.innerHTML = '<div class="sm-main"><span class="sm-label"></span><b class="sm-count"></b></div><div class="sm-combo"></div>';
    document.body.appendChild(node);
    return node;
  }

  // 次の追手が近いか（演出を出すと次の危険が見えにくくなる場面）。
  function nextChaserNear() {
    const game = window.__skyInternals;
    const p = game?.c?.pos, list = game?.Jt;
    if (!p || !list) return false;
    for (const e of list) {
      if (!e || e.dead || e.remove || !e.pos) continue;
      if (Math.abs(e.pos.y - p.y) > CONFIG.nearHeight) continue;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) <= CONFIG.nearRadius) return true;
    }
    return false;
  }

  // 予告のバナー（⚠ 群れが来る）と同じ場所に出て、予告を隠していた（2027-01-02）。予告が先。道の案内（escape-routes.js）とも重ねない
  const warning = () => !!document.getElementById('alert')?.classList.contains('on') || !!document.getElementById('escapeRouteHint')?.checkVisibility?.();

  function paint() {
    raf = 0;
    if (node && !node.hidden && warning()) node.hidden = true;
    const t = now();
    let busy = false;
    if (node && !node.hidden) {
      const age = t - shownAt;
      if (age >= CONFIG.duration || age < 0) node.hidden = true;
      else {
        busy = true;
        const pop = reduced() ? 1 : age < .14 ? 1.25 - .27 * smooth(age / .14) : age < .24 ? .98 + .02 * smooth((age - .14) / .1) : 1;
        const lift = Math.max(0, age / CONFIG.duration - .75) * -14;
        node.style.opacity = String(Math.min(age / .06, (CONFIG.duration - age) / .25, 1));
        node.style.transform = `translate(-50%,${lift.toFixed(1)}px) scale(${pop.toFixed(3)})`;
      }
    }
    if (camOn) { if (t - camAt >= CONFIG.camDuration) camOn = false; else busy = true; }
    if (busy) raf = requestAnimationFrame(paint);
  }

  // 戻り値：大きな演出を出したら true（呼び出し側は小さな通知を出さない）。
  function show(run) {
    if (off || !run || !(run.escapes > 0)) return false;
    if (document.hidden || nextChaserNear() || warning()) { skipped++; return false; }
    const el = ensureNode();
    el.querySelector('.sm-label').textContent = tr('追手を撒いた');
    el.querySelector('.sm-count').textContent = '';
    el.querySelector('.sm-combo').textContent = '';
    el.hidden = false; shownAt = now(); shown++;
    camOn = !!window.skyFollowCamera?.active && !window.skyFixedCamera?.active && window.skyHumanView?.view !== 'first' && !reduced();
    if (camOn) camAt = shownAt;
    document.body.dataset.skyShakeMoment = JSON.stringify({ shown, skipped, camera: camOn });
    if (!raf) raf = requestAnimationFrame(paint);
    return true;
  }

  // dash-boost.js が毎フレーム読む。{ distance, height }（m）を足す。
  function camera() {
    if (!camOn) return null;
    const age = now() - camAt;
    if (age < 0 || age >= CONFIG.camDuration) return null;
    const back = CONFIG.camDuration - CONFIG.camRise - CONFIG.camHold;
    const k = age < CONFIG.camRise ? smooth(age / CONFIG.camRise)
      : age < CONFIG.camRise + CONFIG.camHold ? 1 : 1 - smooth((age - CONFIG.camRise - CONFIG.camHold) / back);
    return { distance: CONFIG.pullDistance * k, height: CONFIG.pullHeight * k };
  }

  function reset() { camOn = false; if (node) node.hidden = true; }

  window.skyShakeMoment = { show, camera, reset, config: CONFIG, get enabled() { return !off; },
    stats: () => ({ shown, skipped, camera: camOn }) };
})();

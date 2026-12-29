// 押しを覚えておく（12/29、docs/PRESS_KEEP_2026-12-29.md。本人「他にも反応しづらいところあるでしょ」）。
//   体が動けない間の押しは、先行入力の 0.15 秒を過ぎると消えていた。その間の押しを 1 つだけ覚え、動けるようになった瞬間に、本編のいつもの口（jumpBuf・hookPressed）へ渡す。
//   ・climb：よじ登り・乗り越え・決め技の間のジャンプ → 登り切った瞬間に跳ぶ。直前の押しから MASH 秒以内（連打）は数えない。跳んだ先に床が無い・LOW m より下へ落ちるなら跳ばない。
//   ・bite ：噛まれてつかまれている 0.9 秒のうち、振りほどく直前 BITE 秒のジャンプ → 離れた瞬間に跳ぶ（つかまれる長さは同じ）。
//   ・hook ：よじ登りの間に、支点の見えている所をタップ → 登り切ったら掛ける。待ち時間の残り HOOK 秒からのタップ → 待ちが明けたら掛ける。それより早いタップには「あと○秒」を出す。
//   速さ・跳べる高さ・待ち時間は変えない。`?keepPress=0` で前・`?keepPress=climb,bite,hook` で 1 つずつ（rule-flags.js の RULE）。
(function (root) {
  'use strict';
  const KEEP = Object.freeze({ MASH: .35, BITE: .3, HOOK: .5, LOW: 5, LIFE: 1.3 });
  // 覚えてよい押しか（単体の検査と共有）：t＝押した時刻、prev＝その前の押し
  const single = (t, prev) => !(t - prev < KEEP.MASH);
  if (typeof module !== 'undefined' && module.exports) { module.exports = { KEEP, single }; return; }
  const asked = new URLSearchParams(root.location.search).get('keepPress'), ON = asked === '0' ? [] : asked ? asked.split(',') : ['climb', 'bite', 'hook'];
  const has = n => ON.includes(n), I = () => root.__skyInternals, stats = { climb: 0, bite: 0, hookClimb: 0, hookWait: 0, unsafe: 0, mash: 0, early: 0 };
  let buf = 0, last = -9, clock = 0, runT = 0, climb = null, bite = null, hook = null, chip = null, chipUntil = 0;
  // 自分で動きを持つ仕掛け（ぶら下がり・町の道・壁の技・寺の道）は、それぞれが先の押しを扱う
  //   取っ手から登り切る間（ledge.hang）の押しは「登る」つもりの押し：体は自動で登り始めているので、覚えると屋根の上で余計に跳ぶ（12/30、寺の塔の検査で見つかった）
  const owned = () => !!(I()?.c?.ledge?.hang || root.skyLedgeHang?.active?.() || root.skyLineMoves?.active || root.skyWallKicks?.active || root.skyAscent?.active || root.skyAutoDodge?.flying);
  const reset = () => { climb = bite = hook = null; last = -9; buf = 0; };

  // 本編の人の 1 歩の始め（bite-shove.js が押しを捨てる前）に呼ばれる。
  function read(dt) {
    const g = I(), c = g?.c; if (!c) return; if (g.z.t < runT - .5) reset(); runT = g.z.t; clock += dt;
    const pressed = c.jumpBuf > buf + 1e-4; buf = c.jumpBuf;
    if (bite && !root.skyBite?.locked) { const b = bite; bite = null; if (c.state === 'normal' && c.onGround && clock - b.t <= KEEP.BITE + .1) { c.jumpBuf = Math.max(c.jumpBuf, g.U.jumpBuffer || .15); stats.bite++; } }
    if (pressed) {
      const t = clock, one = single(t, last); last = t;
      if (c.state === 'ledge' && !owned()) { if (has('climb')) { if (one) climb = { t }; else stats.mash++; } }
      else climb = null;
      if (has('bite') && root.skyBite?.locked && root.skyBite.left <= KEEP.BITE) bite = { t };
    }
    if (c.state !== 'ledge' && climb && clock - climb.t > .05) climb = null;   // 登り切る前に別の動きに変わった（落ちた・つかまれた）
    if (hook?.wait) { if (clock - hook.t > KEEP.LIFE || c.state !== 'normal' && c.state !== 'wallrun') hook = null; else if (!(c.hookCD > 0)) { const h = hook; hook = null; fire(h); stats.hookWait++; } }
    if (chip && clock > chipUntil && !chip.hidden) chip.hidden = true;
    buf = c.jumpBuf;
  }
  function fire(h) {   // 見えなくなった・遠くなった支点には、本編の W_ が掛けない
    const c = I().c; c.skyHookSource = 'canvas'; c.hookPick = h.anchor; c.hookPressed = true; }

  // 跳んだ先に床があるか：本編のジャンプと同じ速さで、今倒している向きのまま飛んだ先を読む（jump-gun.js の先読み）。
  function safe() {
    const g = I(), c = g.c, J = root.skyJumpGun; if (!J?.reaches) return true; const vy = c.vel.y, y = c.pos.y;
    c.vel.y = g.U.jumpVel; const ok = J.reaches(c.vel.x, c.vel.z, null), at = J.landedAt;
    const grab = !ok && !!root.skyEasyHelp?.grabs && J.reaches(c.vel.x, c.vel.z, root.skyEasyHelp.grabs);   // 床には着かなくても、鉄棒・綱・壁走りの壁・よじ登れる縁に届く
    c.vel.y = vy; if (ok && at >= y - KEEP.LOW || grab) return true;
    if (!c.onGround) return false; const q = root.skyFlowVault?.lookGap?.(true); return !!q && !q.why;   // ふつうには届かなくても、跳び移りの決め技なら届く
  }
  // よじ登り・乗り越え（本編の B_）と決め技（flow-vault.js の land）が終わった歩に呼ばれる。
  function climbed() {
    const g = I(), c = g?.c; if (!c) return;
    if (hook && !hook.wait) { const h = hook; hook = null; if (clock - h.t <= KEEP.LIFE) { fire(h); stats.hookClimb++; climb = null; return; } }
    if (!climb) return; climb = null;
    if (!safe()) { stats.unsafe++; return; }
    c.jumpBuf = Math.max(c.jumpBuf, g.U.jumpBuffer || .15); c.coyote = Math.max(c.coyote, g.U.coyote || .15); buf = c.jumpBuf; stats.climb++;   // 乗り越えは宙で終わるので、猶予も渡す
  }
  // 登っている間のタップ（本編の yd）。anchor：タップした所の支点（無ければ覚えない＝視点を動かすタップで飛ばない）。
  function hookTap(anchor) { if (!has('hook') || !anchor || owned()) return false; hook = { anchor, t: clock }; return true; }
  // 待ち時間の間に掛けようとした（本編の W_）。
  function hookWait(anchor) {
    if (!has('hook') || !anchor) return; const left = I().c.hookCD;
    if (left <= KEEP.HOOK) { hook = { anchor, t: clock, wait: true }; return; }
    stats.early++; show(Math.ceil(left));
  }
  function show(n) {
    if (!chip) {
      const css = document.createElement('style'); css.textContent = '#hookWait{position:fixed;transform:translate(-50%,34px);z-index:27;pointer-events:none;padding:4px 10px;border-radius:7px;background:#16202cd9;color:#fff4d6;font:700 14px system-ui;white-space:nowrap}#hookWait[hidden]{display:none}#hookWait b{margin:0 3px;font-size:17px}'; document.head.appendChild(css);
      chip = document.createElement('div'); chip.id = 'hookWait'; chip.hidden = true; chip.innerHTML = '<span>あと</span><b></b><span>秒</span>'; (document.getElementById('hookMark')?.parentElement || document.body).appendChild(chip);
    }
    const m = document.getElementById('hookMark'), on = m?.classList.contains('on'); chip.style.left = on ? m.style.left : '50%'; chip.style.top = on ? m.style.top : '32%';
    chip.querySelector('b').textContent = String(n); chip.hidden = false; chipUntil = clock + .9;
  }
  root.skyPressKeep = { KEEP, on: ON, stats, read, climbed, hookTap, hookWait, reset, get waiting() { return { climb: !!climb, bite: !!bite, hook: !!hook }; } };
})(typeof window !== 'undefined' ? window : globalThis);

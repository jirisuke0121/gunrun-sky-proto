// 最初のプレイの前に、その端末で滑らかに動く描き方を測って選ぶ（2026-12-24、docs/DEVICE_FPS_2026-12-24.md）。
//   前：初期設定は GPU の名前の表・遊んで重ければ「次の」プレイから 1 段下げる。名前が隠れるブラウザ・表に無い GPU・Android・iPhone は最初の 1 回が
//       重いままで、1 回で帰る人には届かなかった。画素を減らしても速くならない端末（CPU で詰まる PC に多い）を、ぼやけさせてもいた。
//   今：ホームの裏で、本物の町を実プレイと同じくらいの描画命令になる 2 つの向きから数コマ描き、GPU が描き終わるまで待って測る。
//       ① いまの設定 ② 画素を約 1/3 にした物 ③ 影のある設定なら影の描き直しを止めた物。下げると速くなる物だけを、足りる所まで下げる。
//   ホームにいる間だけ・準備ができた直後の 1 回だけ（合計で 0.1〜0.6 秒ほど。1 回の作業は 1 条件ずつ）。結果は端末に 2 週間覚える。
//   プレイ中は変えない・上げない・本人が画質を選んだ端末には触らない（render-quality.js の probeWanted・tune）。自動操作のブラウザでは動かない（?autoQuality=1 で動く）。
//   測った値と選んだ結果はプレイ記録の diagnostics.perf.quality に載る。?probe=0 で測らない。
(() => {
  const now = () => performance.now(), root = window;
  const RULE = Object.freeze({
    target: 15,      // 1 コマの目標（ms）。60 コマ/秒の 16.7 ms に、ばらつきの分だけ手前
    game: 1.1,       // 描画の送り出し（影なし）1 に対する、ゲーム側の計算（追手・人・HUD）の量。どちらも同じ JS なので、比は端末によらずほぼ一定
    overlap: .15,    // 送り出しと GPU の仕事は並んで進むが、完全には重ならない分
    small: .6,       // ② の倍率（画素は 0.36 倍）
    matters: .1,     // 画素のぶんがこの割合より小さい端末では、画素を減らさない
    gain: .07,       // 影を消して、これより速くならないなら残す
    floor: 960 * 540, // PC で画素を減らす下限（スマホ・タブレットは CSS の 1 画素＝1 画素。それでも deep より遅いときだけ 0.75 倍まで）
    deep: 33, slowFrame: 120, enough: 300,   // 1 コマ 120 ms より遅ければ向きは 1 つだけ・1 条件に 300 ms 使ったら切り上げる
  });
  const probe = root.skyQualityProbe = { state: 'wait', rule: RULE, ms: 0, log: {} };
  if (new URLSearchParams(location.search).get('probe') === '0' || /canyon\.html$/.test(location.pathname)) { probe.state = 'off'; return; }

  // 1 コマの見込み：自前の計算（送り出し＋ゲーム）と、GPU が描き終わるまで（送り出しから）の長い方＋重ならない分
  const costOf = (m, game, rule = RULE) => { const cpu = m.cpu + game, gpu = m.all; return Math.max(cpu, gpu) + rule.overlap * Math.min(cpu, gpu); };
  // 測った値から決める（計算だけ。bench/quality-probe.test.cjs）。
  //   m: { base, small, plain?（影の描き直しなし）, px（base の画素数）, pxSmall, mode, shadows, area（窓の CSS 画素）, most（これより大きくならない画素数）, touch }
  //   返す: { mode, pixels（0＝上限なし）, ms（選んだ物の見込み）, was（いまの設定の見込み） }
  function decide(m, rule = RULE) {
    const game = rule.game * (m.plain || m.base).cpu, was = costOf(m.base, game, rule), perPixel = Math.max(0, (m.base.all - m.small.all) / Math.max(1, m.px - m.pxSmall));
    let mode = m.mode, cpu = m.base.cpu, rest = m.base.all - perPixel * m.px;   // rest：画素の数によらない分（形・命令）
    if (m.shadows && m.plain && was > rule.target && costOf(m.plain, game, rule) < was * (1 - rule.gain)) { mode = 'light'; rest = Math.max(0, rest - (m.base.all - m.plain.all)); cpu = m.plain.cpu; }
    const at = px => costOf({ cpu, all: rest + perPixel * px }, game, rule);
    let pixels = 0, floor = m.touch ? m.area : Math.min(rule.floor, m.area); if (m.touch && at(floor) > rule.deep) floor *= .5625;
    if (perPixel * m.px > m.base.all * rule.matters) {
      // GPU の側を、目標か、自前の計算（画素では減らない）と同じ所まで。それより下げても速くならない。
      const goal = Math.max(rule.target / (1 + rule.overlap), cpu + game), fit = (goal - rest) / perPixel;
      if (fit < m.most) { pixels = Math.max(floor, fit); if (pixels < m.px && at(pixels) > at(m.px) * (1 - rule.gain)) pixels = 0; }
    }
    return { mode, pixels: Math.round(pixels), ms: at(pixels ? Math.min(m.px, pixels) : m.px), was };
  }
  probe.decide = decide; probe.costOf = costOf;

  // ---- 測る ----
  const pixel = new Uint8Array(4);
  function poses() {
    const spots = root.SKY_PARAGLIDER?.spots, s = root.skyStartSpots?.byId?.('north-mid') || (spots?.choose ? spots.choose() : null); if (!s) return null;
    return (root.skyStartSpots?.byId ? [0, 2.1] : [0, -2.1]).map(turn => { const yaw = (s.yaw || 0) + turn, fx = -Math.sin(yaw), fz = -Math.cos(yaw); return { eye: [s.x - fx * 3.3, s.y + 1.9, s.z - fz * 3.3], to: [s.x + fx * 8, s.y + .9, s.z + fz * 8] }; });
  }
  // 2 つの向きを、捨てる 1 回（置き場の確保・初めて映る物の用意）＋測る 2 回。短い方を採る（ほかの仕事が割り込んだ回を除く）。
  // shadow：影を描き直すコマにするか。ゲームは影を 1 コマおきに描き直す（enhancements.js）＝60 コマ/秒に届くかは重い方のコマで決まるので、影ありは毎回描き直して測る。
  function shoot(renderer, scene, camera, views, shadow) {
    const gl = renderer.getContext(), began = now(), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); let list = views.map(v => ({ v, cpu: Infinity, all: Infinity }));
    for (let round = 0; round < 3 && !(round === 2 && now() - began > RULE.enough); round++) for (const m of list) {
      camera.position.set(...m.v.eye); camera.lookAt(...m.v.to); camera.updateMatrixWorld(true);
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = shadow; const a = now(); renderer.clear(); renderer.render(scene, camera); const b = now(); wait(); const c = now();
      if (round) { m.cpu = Math.min(m.cpu, b - a); m.all = Math.min(m.all, c - a); } else if (c - a > RULE.slowFrame && list.length > 1 && m === list[0]) { list = [m]; views.length = 1; break; }   // 後の条件も同じ 1 つの向きで比べる
    }
    const mean = k => list.reduce((sum, m) => sum + m[k], 0) / list.length; return { cpu: mean('cpu'), all: mean('all') };
  }
  // カメラ・画素・影の設定を借りて測り、必ず元に戻す。ホームの絵が不透明に覆っていないときは、元の絵も描き直してから返す（途中の絵は一度も映らない）。
  function borrow(job) {
    const g = root.__game, renderer = g.debug.renderer, camera = g.debug.camera, scene = g.debug.scene, shadows = renderer.shadowMap, keep = { p: camera.position.clone(), q: camera.quaternion.clone(), ratio: renderer.getPixelRatio(), auto: shadows.autoUpdate, needs: shadows.needsUpdate };
    try { return job(renderer, scene, camera, keep); } finally {
      camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.updateMatrixWorld(true); shadows.autoUpdate = keep.auto; shadows.needsUpdate = keep.needs;
      if (Math.abs(renderer.getPixelRatio() - keep.ratio) > 1e-6) renderer.setPixelRatio(keep.ratio);
      if (root.skyRenderIdle?.snapshot?.().level !== 2) { renderer.clear(); renderer.render(scene, camera); }
    }
  }
  const home = () => !root.__hold && root.__skyInternals?.modeRef?.() === 'menu' && !document.hidden;
  const ready = () => home() && root.skyStartReadiness?.ready && root.skyRenderQuality?.probeWanted && (!root.skyDrawBatch || !root.skyDrawBatch.enabled || root.skyDrawBatch.passes >= 2) && (root.skyRenderIdle?.snapshot?.().drawn ?? 9) >= 3;
  let views = null, m = null;
  const steps = [
    () => borrow((renderer, scene, camera, keep) => {
      const canvas = renderer.domElement, quality = root.skyRenderQuality; views = poses(); if (!views) return false;
      m = { mode: quality.mode, shadows: renderer.shadowMap.enabled, touch: quality.touch, ratio: keep.ratio, px: canvas.width * canvas.height, area: innerWidth * innerHeight };
      m.most = Math.max(m.px, Math.max(m.area, (screen.width || 0) * (screen.height || 0)) * keep.ratio ** 2);
      m.base = shoot(renderer, scene, camera, views, m.shadows);
      // とても速い端末：いちばん大きい画面で、描く時間が全部画素のぶんだったとしても間に合う → これ以上測らない
      if (m.base.cpu * (1 + RULE.game) < RULE.target * .6 && m.base.all * m.most / m.px < RULE.target * .8) { m.small = m.base; m.pxSmall = m.px; m.quick = true; return 'done'; }
    }),
    () => borrow((renderer, scene, camera, keep) => { const canvas = renderer.domElement; renderer.setPixelRatio(keep.ratio * RULE.small); m.pxSmall = canvas.width * canvas.height; m.small = shoot(renderer, scene, camera, views, m.shadows); }),
    () => m.shadows ? borrow((renderer, scene, camera) => { m.plain = shoot(renderer, scene, camera, views, false); }) : undefined,
  ];
  const r1 = v => Math.round(v * 10) / 10, brief = x => x && [r1(x.cpu), r1(x.all)];
  function finish() {
    const pick = m.quick ? { mode: m.mode, pixels: 0, ms: costOf(m.base, m.base.cpu * RULE.game), was: costOf(m.base, m.base.cpu * RULE.game) } : decide(m);
    probe.pick = pick; probe.log = { base: brief(m.base), small: m.quick ? null : brief(m.small), plain: brief(m.plain), px: m.px, from: m.mode, to: pick.mode, pixels: pick.pixels, was: r1(pick.was), ms: r1(pick.ms), took: Math.round(probe.ms), at: Math.round(now()) };
    probe.state = root.skyRenderQuality.tune({ mode: pick.mode, pixels: pick.pixels }) ? 'done' : 'refused';
  }
  let at = 0;
  function tick() {
    if (probe.state !== 'wait' && probe.state !== 'busy') return;
    if (at === 0 ? !ready() : !home() || !root.skyRenderQuality?.probeWanted) {
      if (at) { at = 0; m = null; probe.state = 'wait'; probe.late = (probe.late || 0) + 1; }   // 途中で始まった：何も変えずにやめ、ホームに戻ったら最初から
      const q = root.skyRenderQuality; if (q?.probed || q && !q.probeWanted && root.__game && root.skyStartReadiness?.ready && home()) { probe.state = 'kept'; return; }
      setTimeout(tick, 120); return;
    }
    probe.state = 'busy'; const began = now(); let end;
    try { end = steps[at++](); } catch (error) { probe.state = 'error'; probe.error = String(error?.message || error).slice(0, 120); return; }
    probe.ms += now() - began;
    if (end === false) { probe.state = 'no view'; return; }
    if (end === 'done' || at >= steps.length) { finish(); return; }
    setTimeout(tick, 30);
  }
  setTimeout(tick, 300);

  // プレイ記録へ：測った値・選んだ設定（gpu-caps.js と同じ道。記録を送る人だけ）
  const trace = root.skyPerfTrace;
  if (trace?.on) { const usual = trace.snapshot; trace.snapshot = () => { const out = usual.call(trace); if (out) { const q = root.skyRenderQuality; out.quality = { mode: q?.mode, auto: q?.automatic, budget: q?.budget || 0, probe: probe.state, ...(probe.log.base ? { log: probe.log } : {}) }; } return out; }; }
})();

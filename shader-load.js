// 読み込み中は町を描かず、シェーダーは裏でまとめて組み立てる（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 3 章）。
//   前：読み込みの間も、覆いの裏で毎コマ約 600 回の描画命令を出していた。初めて映る材質が出るたびに、そのシェーダーが組み上がるまで主スレッドが止まる
//       （初めて開いた端末では M1 の Mac でも 41 本で 1.5 秒。その間は画面も入力も止まる）。
//   今：部品がそろうまで描かない（render-idle.js が hold を見る）。そろったら renderer.compile で一度に頼む。KHR_parallel_shader_compile がある
//       ブラウザは、別のスレッドで並べて組む（同じ M1 で、待ちは 30 ms）。待っている間に、絵も 1 枚ずつ GPU へ送る。全部できたら走者を 1 画素へ描き
//       （姿勢の絵 37 MB が GPU へ送られる。home-warm.js）、1 コマ描いて、開始ボタンを開ける。
//   組む物・描く物は前と同じ＝見た目・遊び・記録は変わらない。?shaderLoad=0 で前。
(() => {
  const params = new URLSearchParams(location.search), LIMIT = 8000;
  const off = params.get('shaderLoad') === '0' || !!window.skyOwnerReplay || params.has('replay');   // 再生のページは、読み込みながら描く前の形のまま
  // phase：wait（部品の読み込み中）→ build（組み立て中）→ draw（最初の 1 コマ）→ done
  const state = window.skyShaderLoad = { on: !off, phase: off ? 'done' : 'wait', programs: 0, textures: 0, ms: 0, late: false, error: null,
    get hold() { return (state.phase === 'wait' || state.phase === 'build') && !window.__hold && window.__skyInternals?.modeRef?.() !== 'play'; } };
  if (off) return;
  let parsed = document.readyState === 'complete', first = false, builtAt = 0, drawn = 0, drawAt = 0, queue = null;
  document.addEventListener('DOMContentLoaded', () => { parsed = true; }, { once: true });   // どのモジュールも走り終わった＝材質の塗り（look-pass.js など）が決まった後
  const scenes = () => { const g = window.__game?.debug, i = window.__skyInternals; return [[g?.scene, g?.camera], [i?.fo, i?.za]].filter(([s, c]) => s && c); };
  const renderer = () => window.__game?.debug?.renderer;
  const build = () => { for (const [scene, camera] of scenes()) renderer().compile(scene, camera); };
  // まだ GPU に無い絵（home-warm.js と同じ見分け方）
  const pending = t => t && t.isTexture && !t.isRenderTargetTexture && !t.isVideoTexture && t.version > 0 && renderer().properties.get(t).__version !== t.version && t.image && t.image.complete !== false;
  function textures() {
    const found = new Set();
    for (const [scene] of scenes()) scene.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) for (const key in m) if (pending(m[key])) found.add(m[key]); });
    return [...found];
  }
  function finish() { state.phase = 'done'; state.ms = Math.round(performance.now() - (builtAt || performance.now())); document.body.dataset.skyShaders = 'done'; window.skyStartReadiness?.sync(); }
  function tick() {
    if (state.phase === 'done') return;
    try {
      const now = performance.now(), ready = window.skyStartReadiness;
      if (window.__skyInternals?.modeRef?.() === 'play') { finish(); return; }          // もう始まっている（検査の道具など）
      if (ready?.state?.phase === 'error') { finish(); return; }
      if (state.phase === 'wait' && parsed && renderer() && document.body.dataset.skyGameExtensionsReady === 'true') {
        if (!first) { first = true; build(); }                                            // 町のぶんを先に頼む（人物を待つ間に組み上がる）
        if (ready?.loaded) { build(); window.skyHomeWarm?.buildSamples?.(); builtAt = now; state.phase = 'build'; queue = textures(); }   // 12/29：分身など、使った時に作る物のシェーダーも一緒に頼む
      } else if (state.phase === 'build') {
        const programs = renderer().info.programs; state.programs = programs.length; state.late = now - builtAt > LIMIT;
        const texture = queue.shift(); if (texture && pending(texture)) { renderer().initTexture(texture); state.textures++; }
        if (state.late || !queue.length && programs.every(p => p.isReady())) { if (!state.late) window.skyHomeWarm?.primeRunner?.(); state.phase = 'draw'; drawn = window.skyRenderIdle?.snapshot().drawn ?? 0; drawAt = now; }
      } else if (state.phase === 'draw' && ((window.skyRenderIdle?.snapshot().drawn ?? 1) > drawn || now - drawAt > 600)) { finish(); return; }
    } catch (error) { state.error = String(error?.message || error).slice(0, 120); finish(); return; }
    setTimeout(tick, state.phase === 'wait' ? 40 : 8);
  }
  setTimeout(tick, 40);
})();

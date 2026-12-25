// 端末の WebGL2 の上限をプレイ記録に載せる（2026-12-06）。
// 人のモデルは姿勢（モーフ）が 256 層で満杯。WebGL2 が全端末で保証するのは MAX_ARRAY_TEXTURE_LAYERS = 256 だけなので、
// 「層を増やせる端末がどれだけあるか」を遊び手の実機で数えてから、増やすかを決める（docs/MORPH_LAYERS_2026-12-06.md）。
// 送り先は diagnostics.perf.gpu（shakeOffs と同じ道。perf-trace.js の snapshot に乗る＝記録を送る人だけ・?perf=0 で止まる）。
// ゲームの動き・ランキングには触らない。
(() => {
  let caps = null;
  function read() {
    if (caps) return caps;
    try {
      const r = window.__game?.debug?.renderer, gl = r?.getContext?.();
      if (!gl) return null;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      let morphs = 0;
      window.__game?.debug?.scene?.getObjectByName?.('Unity challenge human')?.traverse?.(o => {
        if (o.isMesh && o.morphTargetInfluences) morphs = Math.max(morphs, o.morphTargetInfluences.length);
      });
      caps = {
        layers: gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) | 0,
        tex: gl.getParameter(gl.MAX_TEXTURE_SIZE) | 0,
        tex3d: gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) | 0,
        gpu: String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '').slice(0, 80),
        morphs: morphs || null,
        uniforms: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) | 0,
        dodgePoses: document.body.dataset.skyHumanDodgePoses || null,
        mem: navigator.deviceMemory || null,
      };
      return caps;
    } catch { return null; }
  }
  function attach() {
    const perf = window.skyPerfTrace;
    if (!perf || perf.gpuAttached || typeof perf.snapshot !== 'function') return !!perf?.gpuAttached;
    const original = perf.snapshot.bind(perf);
    perf.snapshot = () => { const s = original(); return s && typeof s === 'object' ? { ...s, gpu: read(), load: window.skyBoot?.times || null } : s; };   // load：12/25 読み込みの ms（boot-cover.js の remember）
    perf.gpuAttached = true;
    return true;
  }
  let tries = 0;
  const timer = setInterval(() => { if (attach() || ++tries > 120) clearInterval(timer); }, 500);
  window.skyGpuCaps = { read, attach };
})();

// Shared graphics presets. Game simulation, enemy budgets and scoring are unchanged.
(() => {
  const storage = 'gunrun-render-quality-v1';
  const presets = {
    high: { name: '高精細（従来）', cap: Infinity, shadows: true, shadowSize: null, description: '従来の高精細表示と影を使います。端末と従来の描画設定に応じた倍率です。' },
    // スマホ・タブレットの既定（2026-11-21）。高精細と同じ倍率で、影だけ省く。
    // 実機の連続4周（docs/PERF_HANDOFF_2026-11-21.md）：解像度を下げても重さは変わらず、影を切ると各周2〜3.5ms速く、30fps未満が3〜7%→1〜2%。
    phone: { name: '高精細・影なし（スマホ推奨）', cap: Infinity, shadows: false, shadowSize: null, description: '高精細と同じ細かさで、影だけを省きます。スマホで続けて遊んでも重くなりにくくします。' },
    // 12/21（docs/PC_QUALITY_2026-12-21.md）：内蔵 GPU の PC の初期設定。影を省き（描画命令 −37%）、PC は 1280×720 相当の画素まで、タッチの端末は 1.0 倍まで。
    light: { name: '軽め（影なし）', cap: Infinity, pixels: 1280 * 720, shadows: false, shadowSize: 512, description: '影を省き、大きな画面では3D描画の細かさを少し抑えます。文字と操作はそのままです。' },
    balanced: { name: '標準（1.0倍）', cap: 1, shadows: true, shadowSize: 1024, description: '表示上の1ピクセルを3D描画の1ピクセルとして描き、影を表示します。' },
    performance: { name: '軽量（0.75倍）', cap: .75, shadows: false, shadowSize: 512, description: '3D描画を0.75倍にし、影を省きます。文字と操作はそのままです。' },
    minimum: { name: '最軽量（0.5倍）', cap: .5, shadows: false, shadowSize: 512, description: '3D描画を0.5倍にし、影を省きます。文字と操作はそのままです。' },
  };
  // タッチが主の端末（スマホ・タブレット）は影なしの高精細を既定にする。保存済みの選択はそのまま使う。
  // 12/21：ペンの使える Android（Galaxy の S・A・Tab など）は「細いポインターもある」と答えるので、影ありの高精細になっていた。主のポインターだけで決める。
  const touchFirst = (() => { try { return matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); } catch { return false; } })();
  // 12/23：iPad は最初から「軽め」（1.0 倍）。Y8 の実プレイでは 1 コマの約 7 割が描画待ちで、遅い 4 台はどれも 148〜176 万画素だった。
  // 「重ければ次のプレイから下げる」は、1 回で帰る人に届かない。iPadOS は Mac と名乗るので、タッチの数で見分ける（トラックパッドつきでも同じ）。
  const ipad = (() => { try { const ua = navigator.userAgent; return /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); } catch { return false; } })();
  let deviceDefault = ipad ? 'light' : touchFirst ? 'phone' : 'high';
  let selected = deviceDefault, revision = 0, active = null, internals, game, chosen = false;
  const originalShadowSizes = new WeakMap();
  try { const saved = localStorage.getItem(storage); if (Object.hasOwn(presets, saved)) { selected = saved; chosen = true; } } catch {}
  // ---- 自動で選ぶ（本人が設定で選んだ端末には触らない）----
  // 初期設定は GPU の名前で決め、遊んだ結果が重ければ次のプレイから 1 段下げる（プレイ中は変えない・上げない）。
  // iPhone は対象外（実機の測定で解像度は効かなかった。docs/PERF_HANDOFF_2026-11-21.md）。
  const AUTO = 'gunrun-render-auto-v1';
  const flag = (() => { try { return new URLSearchParams(location.search).get('autoQuality'); } catch { return null; } })();
  const free = () => !chosen && flag !== '0' && (flag === '1' || navigator.webdriver !== true);
  const autoOn = () => free() && !/iPhone|iPod/.test(navigator.userAgent || '');
  // 12/24（docs/DEVICE_FPS_2026-12-24.md）：最初のプレイの前に、ホームの裏で実際の町を数コマ描いて測った結果（quality-probe.js）。影を使うか（mode）と、
  // 使ってよい画素の数（pixels。0＝上限なし）。窓の大きさが変わっても同じ画素数に収まる。GPU の名前で決めた初期設定より下げるだけ・上げない。
  // 名前が隠れるブラウザ・表に無い GPU・Android・iPhone でも効く。解像度を下げても速くならない端末では、下げない（測って分かる）。
  const PROBE = 'gunrun-render-probe-v1', PROBE_DAYS = 14, RANK = { high: 0, phone: 0, light: 1, balanced: 1, performance: 2, minimum: 3 };
  let budget = 0, probed = null;
  // Y8 の実プレイ（12/19〜21、最高設定の平均コマ/秒）：Intel HD 23・UHD 34・Iris 36・Vega 43（55 を超えた人 0）／AMD Radeon Graphics 47・NVIDIA GTX 66。
  function gpuDefault(name) {
    if (ipad) return 'light';
    if (touchFirst) return 'phone';
    const n = String(name || '').replace(/\(TM\)|\(R\)/gi, '');
    if (/SwiftShader|llvmpipe|softpipe|Basic Render/i.test(n)) return 'minimum';
    if (/Intel/i.test(n) && /HD Graphics, or similar/i.test(n)) return 'light';   // Firefox は新しい物もまとめてこう答える
    if (/Intel/i.test(n) && /(^|[^U])HD Graphics/i.test(n)) return 'performance';
    if (/Radeon\s+(HD|R[2-7])\b(?!.*\bRX\b)/i.test(n)) return 'performance';
    if (/Intel/i.test(n) && /UHD Graphics|Iris/i.test(n)) return 'light';
    if (/Vega \d+ Graphics|Radeon 6\d0M/i.test(n)) return 'light';
    return 'high';
  }
  const LOWER = { high: 'light', light: 'performance' };
  // run：そのランの 1 コマの平均（iv＝間隔・cpu＝そのうち自前の計算。ms）。「軽め → 軽量」は画素を減らすだけなので、自前の計算が大半だった端末では
  // ぼやけるだけで速くならない（Y8 の PC では、画素が 3 倍の全画面でも遅くなっていない人がほとんど）＝下げない。描画待ちが 3 割 5 分より多いときだけ下げる。
  // スマホ・iPad の「軽め → 軽量」も、待ちが多いと分かったときだけ。
  const pixelBound = run => run?.iv > 0 && (run.iv - run.cpu) / run.iv > .35;
  function lower(run = null) {
    if (!autoOn()) return false;
    let next = touchFirst && selected === 'phone' ? 'light' : LOWER[selected];
    if (selected === 'light' && (run?.iv > 0 || touchFirst) && !pixelBound(run)) next = null;
    if (!next) return false;
    selected = next; revision++;
    try { localStorage.setItem(AUTO, selected); } catch {}
    sync(); document.dispatchEvent(new CustomEvent('sky-render-quality-change'));
    // 影を消すとシェーダーを組み直すので、次のランの出だしではなく、結果画面の間に済ませる。
    if (typeof setTimeout === 'function') setTimeout(() => { if (!active) apply(); }, 1500);
    return true;
  }
  const stored = () => { try { const r = JSON.parse(localStorage.getItem(PROBE)); return r?.v === 1 && Object.hasOwn(presets, r.mode) && Number.isFinite(r.pixels) && Date.now() - r.at < PROBE_DAYS * 864e5 ? r : null; } catch { return null; } };
  // 測った結果を受け取る（quality-probe.js）。プレイ中は変えない。
  function tune(result) {
    if (!free() || active || !Object.hasOwn(presets, result?.mode)) return false;
    const mode = RANK[result.mode] > RANK[selected] ? result.mode : selected, changed = mode !== selected;
    budget = Math.max(0, Math.round(result.pixels) || 0); selected = mode; probed = { v: 1, at: Date.now(), mode, pixels: budget };
    try { localStorage.setItem(PROBE, JSON.stringify(probed)); } catch {}
    if (changed) revision++;
    apply(); document.dispatchEvent(new CustomEvent('sky-render-quality-change'));
    return true;
  }
  function chooseByDevice() {
    if (free()) { probed = stored(); budget = probed?.pixels || 0; }
    if (!autoOn()) return;
    let kept = null; try { kept = localStorage.getItem(AUTO); } catch {}
    try {
      const gl = game.debug.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      deviceDefault = gpuDefault(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch {}
    selected = Object.hasOwn(presets, kept) ? kept : deviceDefault;
    if (probed && RANK[probed.mode] > RANK[selected]) selected = probed.mode;
  }
  const nativeRatio = () => Math.min(2, devicePixelRatio || 1);
  const nativeScaled = id => presets[id].cap === Infinity; // 高精細と同じ「端末の倍率×従来の描画設定」
  const limit = id => {
    // 自動で「軽量」にした PC は 960×540 相当まで（0.75 倍だけだと、フル HD では「軽め」より画素が多くなる）。本人が選んだ「軽量」は 0.75 倍のまま。
    const pixels = presets[id].pixels || (id === 'performance' && autoOn() ? 960 * 540 : 0);
    const within = n => Math.sqrt(n / Math.max(1, innerWidth * innerHeight)), measured = budget && !chosen ? Math.max(touchFirst ? .75 : .5, within(budget)) : Infinity;
    if (!pixels) return measured;
    return Math.min(measured, touchFirst ? 1 : Math.max(.5, within(pixels)));
  };
  const nextRatio = (scale = 1, native = nativeRatio()) => nativeScaled(selected)
    ? Math.min(limit(selected), Math.max(.25, native * (Number.isFinite(scale) ? scale : 1))) : Math.min(limit(selected), presets[selected].cap);
  const roundRatio = () => nativeScaled(active.mode) ? Math.min(limit(active.mode), Math.max(.25, nativeRatio() * active.scale)) : Math.min(limit(active.mode), presets[active.mode].cap);
  const pixelRatio = (scale = 1, native = nativeRatio()) => active ? roundRatio() : nextRatio(scale, native);
  function sync() {
    document.body.dataset.skyRenderQuality = selected;
    for (const id of ['homeRenderQuality', 'settingsRenderQuality']) {
      const element = document.getElementById(id);
      if (!element) continue;
      element.value = selected;
      const pending = active && (active.mode !== selected || Math.abs(roundRatio() - nextRatio(internals?.U.renderScale)) > .0001);
      document.getElementById(id + 'Description').textContent = presets[selected].description +
        (active ? ` 現在は${roundRatio().toFixed(2).replace(/0$/, '')}倍。` : '') +
        (pending ? ' 変更は次のプレイから適用します。' : '');
    }
  }
  function apply() {
    if (!game) return;
    const renderer = game.debug.renderer, p = presets[active?.mode ?? selected], ratio = pixelRatio(internals.U.renderScale);
    if (Math.abs(renderer.getPixelRatio() - ratio) > .0001) renderer.setPixelRatio(ratio);
    const shaderChange = renderer.shadowMap.enabled !== p.shadows;
    renderer.shadowMap.enabled = p.shadows;
    internals.ue.traverse(node => {
      if (!node.isLight || !node.shadow) return;
      if (!originalShadowSizes.has(node)) originalShadowSizes.set(node, node.shadow.mapSize.clone());
      const original = originalShadowSizes.get(node), width = p.shadowSize ?? original.x, height = p.shadowSize ?? original.y;
      if (node.shadow.mapSize.x === width && node.shadow.mapSize.y === height) return;
      node.shadow.map?.dispose(); node.shadow.map = null;
      node.shadow.mapPass?.dispose(); node.shadow.mapPass = null;
      node.shadow.mapSize.set(width, height); node.shadow.needsUpdate = true;
    });
    renderer.shadowMap.needsUpdate = true;
    if (shaderChange) {
      const materials = new Set();
      for (const scene of [internals.ue, internals.fo]) scene.traverse(node => {
        if (node.material) for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
      });
      for (const material of materials) material.needsUpdate = true;
    }
    sync();
  }
  function select(id) {
    if (!Object.hasOwn(presets, id)) return;
    selected = id; chosen = true;
    revision++;
    try { localStorage.setItem(storage, selected); } catch {}
    if (!active) apply();
    sync();
    document.dispatchEvent(new CustomEvent('sky-render-quality-change'));
  }
  function control(id, labelText) {
    const box = document.createElement('div'); box.className = 'sky-quality-control';
    const label = document.createElement('label'); label.htmlFor = id; label.textContent = labelText;
    const selectElement = document.createElement('select'); selectElement.id = id;
    selectElement.setAttribute('aria-label', labelText); selectElement.setAttribute('aria-describedby', id + 'Description');
    for (const [id, p] of Object.entries(presets)) selectElement.add(new Option(p.name, id));
    const note = document.createElement('p'); note.className = 'note'; note.id = id + 'Description'; note.setAttribute('role', 'status');
    selectElement.addEventListener('change', () => select(selectElement.value));
    box.append(label, selectElement, note); return box;
  }
  window.skyRenderQuality = {
    presets, pixelRatio, apply, select, lower, tune, gpuDefault,
    // quality-probe.js が見る：測ってよいか・もう測ってあるか（前の訪問の結果か、遊んで下げた結果がある）
    get probeWanted() { let kept = null; try { kept = localStorage.getItem(AUTO); } catch {} return free() && !active && !probed && !Object.hasOwn(presets, kept); },
    get probed() { return probed; }, get budget() { return budget; }, get touch() { return touchFirst; },
    get deviceDefault() { return deviceDefault; }, get automatic() { return autoOn(); },
    get mode() { return selected; },
    get revision() { return revision; },
    beginRound() {
      active = { mode: selected, scale: internals?.U.renderScale ?? 1, revision };
      apply(); sync();
    },
    finishRound() {
      if (!active) return;
      active = null;
      // Keep the rendered result/pause screen unchanged; apply at next start.
      sync();
    },
    snapshot() {
      const renderer = game?.debug.renderer;
      return { mode: active?.mode ?? selected, selectedMode: selected, pixelRatio: renderer?.getPixelRatio() ?? pixelRatio(), nativePixelRatio: devicePixelRatio || 1,
        buffer: renderer ? [renderer.domElement.width, renderer.domElement.height] : null, shadows: renderer?.shadowMap.enabled ?? presets[selected].shadows };
    },
    attach(s, g) {
      if (game) return; internals = s; game = g; chooseByDevice();
      const style = document.createElement('style');
      style.textContent = '.sky-quality-control{padding:12px;margin:12px 0;border:1px solid #75684e55;border-radius:10px}.sky-quality-control label{font-weight:700;margin-right:12px}.sky-quality-control select{font:inherit;color:inherit;background:var(--paper,#efe6d0);padding:7px;border:1px solid #75684e77;border-radius:6px}.sky-quality-control .note{margin:8px 0 0;font-size:12px;line-height:1.5}';
      document.head.append(style);
      document.getElementById('challengeDifficulty')?.closest('.challenge-select')?.before(control('homeRenderQuality', '描画品質'));
      document.getElementById('setGrid')?.before(control('settingsRenderQuality', '描画品質（設定）'));
      document.getElementById('bReset')?.addEventListener('click', () => { select(deviceDefault); chosen = false; budget = 0; probed = null; try { localStorage.removeItem(storage); localStorage.removeItem(AUTO); localStorage.removeItem(PROBE); } catch {} window.skyFoundation?.resetQualityCheck(); });
      apply(); sync();
    },
  };
})();

// 暁鐘の寺：環境音と素材の質感（2026-12-04）。このページ（temple.html）だけが読む。旧市街・渓谷には触らない。
// 方針と容量の配分は docs/TEMPLE_DRESS_2026-12-04.md。
//
// (1) 環境音：夜は虫の声、夜明けに近づくと鳥と風へ移る（dawn-clock.js の夜の進み）。雲の池の近くで水音。
//     鐘（撞木・30 秒ごとの鐘）のあとに、長い余韻（うなり）を合成で足す。音声ファイルは 3 本（AAC・合計 0.38 MB）。
//     出口はゲームの音の出口（__skyInternals.Ut.master：音量の設定に従う）。追手が近いときは下げる（うなり声と足音は追手の位置の情報）。
// (2) 質感：瓦・木・苔石の 3 枚（256 px の JPEG・合計 36 KB）を、屋根・柱と板・石と岩に繰り返し貼る。
//     色はマップの色のまま（絵の平均色で割ってから掛ける＝明るさと色合いを変えず、模様だけ足す）。当たり・形は 1 つも変えない。
//     UV を持たない面にも貼れるよう、世界座標から貼る（法線のいちばん大きい軸で投影。屋根は斜面の下る向きに瓦の筋をそろえる）。
//
// ?ambient=0 で環境音なし、?texture=0 で質感なし。素材は、このページを開いて最初の音・最初の描画の準備ができてから読む。
(function () {
  const Q = new URLSearchParams(location.search);
  const TV = new Set((Q.get('tv') || '').split(',').filter(Boolean));
  if (TV.has('plainlook')) return; // 白箱の測定用（temple-world.js と同じ）
  const game = window.__skyInternals, MAP = window.SKY_TEMPLE_MAP;
  if (!game || !MAP) return;
  const BASE = './assets/temple/';
  const api = window.skyTempleDress = { textures: null, ambient: null };

  // ── (2) 質感 ───────────────────────────────────────────────
  // amt：模様の強さ（0 = 単色のまま）。scale：1 m あたりの繰り返し（絵 1 枚が 1/scale m）。roof：斜面の下る向きに筋をそろえる。
  const SETS = {
    roof: { file: 'temple-roof.jpg', amt: 0.85, scale: 1 / 1.6, roof: true },
    wood: { file: 'temple-wood.jpg', amt: 0.7, scale: 1 / 2.2 },
    stone: { file: 'temple-stone.jpg', amt: 0.6, scale: 1 / 3.2 },
  };
  // 当たりの箱（finish の mats）の素材 → 貼る絵。岩（崖）と地面（広い床）は苔石を薄く・大きく（強いと遠目に汚れて見えた）。
  const BY_KIND = { roof: 'roof', wood: 'wood', post: 'wood', stone: 'stone', rock: ['stone', 0.5, 1 / 4.5], ground: ['stone', 0.25, 1 / 6] };
  // 見た目のメッシュ（dressRoofs の temple-dress-<素材>）→ 貼る絵。
  const BY_DRESS = { roof: 'roof', wood: 'wood', post: 'wood', wains: 'wood', stone: 'stone', rockface: ['stone', 0.5, 1 / 4.5] };

  function patchTextures() {
    const G = game.Geom; if (!G || !G.CanvasTexture) return null;
    const out = { patched: 0, loaded: 0 };
    const sets = {};
    const white = document.createElement('canvas'); white.width = white.height = 1; white.getContext('2d').fillStyle = '#fff'; white.getContext('2d').fillRect(0, 0, 1, 1);
    for (const [k, s] of Object.entries(SETS)) {
      const tex = new G.CanvasTexture(white); tex.wrapS = tex.wrapT = 1000; // RepeatWrapping
      sets[k] = { ...s, uniforms: { uTdMap: { value: tex }, uTdAvg: { value: [1, 1, 1] }, uTdOn: { value: 0 } } };
      const img = new Image(); img.decoding = 'async';
      img.onload = () => {
        // 平均色（線形）：模様を「平均で割って掛ける」ので、貼っても面の明るさと色合いは変わらない
        const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
        const d = x.getImageData(0, 0, 16, 16).data, lin = v => Math.pow(v / 255, 2.2), avg = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) avg[j] += lin(d[i + j]);
        const real = new G.CanvasTexture(img); real.wrapS = real.wrapT = 1000; real.needsUpdate = true;
        const u = sets[k].uniforms; u.uTdMap.value = real; u.uTdAvg.value = avg.map(v => Math.max(1e-3, v / 256)); u.uTdOn.value = 1; out.loaded++;
      };
      img.src = BASE + s.file;
    }
    const seen = new Set();
    const patch = (mat, key, amt, scale) => {
      if (!mat || seen.has(mat) || !mat.isMeshStandardMaterial && !mat.isMeshLambertMaterial && !mat.isMeshPhongMaterial) return;
      seen.add(mat); const S = sets[key]; if (!S) return;
      const prev = mat.onBeforeCompile, A = (amt ?? S.amt).toFixed(3), SC = (scale ?? S.scale).toFixed(4), R = S.roof ? 1 : 0;
      mat.onBeforeCompile = (shader, renderer) => {
        if (prev) prev.call(mat, shader, renderer);
        shader.uniforms.uTdMap = S.uniforms.uTdMap; shader.uniforms.uTdAvg = S.uniforms.uTdAvg; shader.uniforms.uTdOn = S.uniforms.uTdOn;
        shader.vertexShader = shader.vertexShader
          .replace('void main() {', 'varying vec3 vTdW; varying vec3 vTdN;\nvoid main() {')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTdW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTdN = normalize(mat3(modelMatrix) * objectNormal);');
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', 'uniform sampler2D uTdMap; uniform vec3 uTdAvg; uniform float uTdOn; varying vec3 vTdW; varying vec3 vTdN;\nvoid main() {')
          .replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 an = abs(vTdN); vec2 tuv;
    if (an.y >= max(an.x, an.z)) tuv = ${R ? '(an.x > an.z) ? vTdW.zx : vTdW.xz' : 'vTdW.xz'}; // 上向きの面。屋根は斜面の下る向き（法線の傾く向き）へ瓦の筋をそろえる
    else if (an.x > an.z) tuv = vec2(vTdW.z, vTdW.y); else tuv = vec2(vTdW.x, vTdW.y); // 横向きの面：木目と石は縦に流れる
    vec3 t = texture2D(uTdMap, tuv * ${SC}).rgb;
    vec3 k = pow(max(t, vec3(1e-4)), vec3(2.2)) / uTdAvg; // 平均で割る（線形）
    diffuseColor.rgb *= mix(vec3(1.0), clamp(k, 0.25, 2.2), ${A} * uTdOn);
  }`);
      };
      const prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + `|templeTex:${key}:${A}:${SC}`;
      mat.needsUpdate = true; out.patched++;
    };
    for (const b of game.jn || []) {
      const rule = BY_KIND[b.templeKind]; if (!rule || !b.mesh) continue;
      const [key, amt, scale] = Array.isArray(rule) ? rule : [rule];
      b.mesh.traverse(o => { if (o.isMesh) patch(o.material, key, amt, scale); });
    }
    game.ue.traverse(o => { const m = /^temple-dress-(.+)$/.exec(o.name || ''), rule = m && BY_DRESS[m[1]]; if (!o.isMesh || !rule) return; const [key, amt, scale] = Array.isArray(rule) ? rule : [rule]; patch(o.material, key, amt, scale); });
    return out;
  }

  // ── (1) 環境音 ─────────────────────────────────────────────
  // 長さは書き出した長さ（AAC の末尾の詰め物を鳴らさないよう、ここまでで折り返す）。gain は書き出し時の音量（RMS 0.06）に掛ける値。
  const BEDS = {
    night: { file: 'temple-night.m4a', len: 10.4, gain: 0.32 }, // 虫の声（夜）
    dawn: { file: 'temple-dawn.m4a', len: 42.7, gain: 0.4 },    // 鳥と風（夜明け）
    water: { file: 'temple-water.m4a', len: 20.0, gain: 0.5 },  // 雲の池の水音（近くだけ）
  };
  function startAmbient() {
    const st = { started: false, beds: {}, tails: 0, level: {} };
    const pond = (MAP.labels || []).find(l => l.text === '雲の池'), pondXZ = pond ? [pond.e - MAP.origin.e, MAP.origin.n - pond.n] : null;
    let ctx = null, bus = null, verb = null, lastBells = -1, lastStrikes = -1, lastTail = 0;
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const decode = async def => { const res = await fetch(BASE + def.file); if (!res.ok) throw new Error(def.file); const ab = await res.arrayBuffer();
      return await new Promise((ok, ng) => { const p = ctx.decodeAudioData(ab, ok, ng); if (p && p.then) p.then(ok, ng); }); };
    // 余韻のための残響（合成した 3.2 秒の減衰ノイズ。ファイルは使わない）
    const makeVerb = () => { const len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      const c = ctx.createConvolver(); c.buffer = ir; const g = ctx.createGain(); g.gain.value = 0.5; c.connect(g); g.connect(bus.out); return c; };
    // 鐘の余韻：近い 2 つの周波数で「うなり」（ゆっくりした揺れ）を作り、8〜10 秒かけて消える。撞いた音そのものは temple-world.js / dawn.js が鳴らす。
    const tail = (k = 1) => { const t = ctx.currentTime + 0.05;
      for (const [f, beat, v0, d] of [[98, 0.7, 0.16, 10], [196.5, 1.1, 0.07, 7], [262, 1.6, 0.035, 5]]) for (const df of [0, beat]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f + df;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v0 * k, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(bus.out); if (verb) g.connect(verb); o.start(t); o.stop(t + d + 0.1); o.onended = () => { o.disconnect(); g.disconnect(); };
      }
      st.tails++; };
    const begin = async () => {
      st.started = true; bus = { out: ctx.createGain() }; bus.out.gain.value = 1; bus.out.connect(window.__skyInternals.Ut.master);
      verb = makeVerb();
      for (const [name, def] of Object.entries(BEDS)) {
        try { const buffer = await decode(def); const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(def.len, buffer.duration);
          g.gain.value = 0; src.connect(g); g.connect(bus.out); src.start(ctx.currentTime + 0.05, Math.random() * def.len * 0.9); st.beds[name] = { src, g, def };
        } catch { /* 音は無くても遊べる */ }
      }
    };
    const game_ = () => window.__game;
    const tick = () => {
      const g = game_(), sky = window.__skyInternals;
      if (!st.started) { const U = sky && sky.Ut; ctx = U && U.ctx; if (ctx && U.master && ctx.state === 'running') begin(); return; }
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // 夜の進み（0 = 深い夜、1 = 朝焼け）。ホーム・練習では dawn-clock.js が 1 を返す
      const clock = window.skyDawnClock, p = clock && clock.progress ? clock.progress() : 1, k = smooth(0.3, 0.85, p);
      // 追手が近いと下げる（10 m 以内で半分）
      let near = 99; const pos = g && g.P && g.P.pos;
      if (pos && sky && sky.Jt) for (const z of sky.Jt) { if (z.dead || z.remove) continue; const d = Math.hypot(z.pos.x - pos.x, z.pos.y - pos.y, z.pos.z - pos.z); if (d < near) near = d; }
      const duck = 1 - 0.55 * (1 - smooth(5, 10, near)), hidden = document.hidden ? 0 : 1;
      let water = 0; if (pos && pondXZ) { const d = Math.hypot(pos.x - pondXZ[0], pos.z - pondXZ[1]); water = 1 - smooth(6, 26, d); }
      const want = { night: (1 - k), dawn: k, water };
      for (const [name, b] of Object.entries(st.beds)) { const v = want[name] * b.def.gain * duck * hidden; st.level[name] = +v.toFixed(3); b.g.gain.setTargetAtTime(v, now, 0.6); }
      // 鐘：撞木で撞いた（効いた）とき・30 秒ごとの鐘のとき
      const bell = window.skyTempleBell, dawn = window.skyDawn && window.skyDawn.state;
      const strikes = bell ? bell.strikes : 0, bells = dawn ? dawn.bells : 0;
      if (lastStrikes >= 0 && strikes > lastStrikes && performance.now() - lastTail > 1500) { tail(1); lastTail = performance.now(); }
      else if (lastBells >= 0 && bells > lastBells && performance.now() - lastTail > 1500) { tail(0.7); lastTail = performance.now(); }
      lastStrikes = strikes; lastBells = bells;
    };
    setInterval(tick, 125);
    return st;
  }

  if (Q.get('texture') !== '0') api.textures = patchTextures();
  if (Q.get('ambient') !== '0') api.ambient = startAmbient();
})();

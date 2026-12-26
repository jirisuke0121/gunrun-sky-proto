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
  // 12/04（SURF）：模様（下の PATTERNS）を足す面は、絵を薄く・細かくして「石の中の粒」にだけ使う（大きく伸ばした絵が雲や雪に見えた）。
  const SURF = !TV.has('oldsurface');
  const LOOK10 = TV.has('look10'); // 12/06 仕上げ（筋塀・池の水・堂の中）の前の見た目
  // 12/14（本人「夜と夜明けの差・崖の石垣をやってほしい。プレイ中の負荷にも気をつけて」。docs/TEMPLE_LOOK_2026-12-14.md。?tv=look14 で前）：
  //   夜の色（NIGHT）：日が昇るまで、寺の面を月明かりの色へ寄せる（青く・少し色を抜く。明るさは同じ＝足場は暗くしない）。崖と、崖の外の木立だけ暗くして影絵にする。
  //   値は dawn-clock.js の夜の進み（0＝いちばん深い夜、rise.p＝日の出）から。日の出の前後（p 0.40〜0.62）で 1 → 0。シェーダーの数値 1 つで、描画・メッシュ・絵は増えない。
  const LOOK14 = !TV.has('look14');
  const nightOf = p => { const t = Math.min(1, Math.max(0, (p - 0.40) / 0.22)); return 1 - t * t * (3 - 2 * t); };
  const NIGHT = { get value() { const c = window.skyDawnClock; return c && c.progress ? nightOf(c.progress()) : 0; } };
  const BY_KIND = SURF ? { roof: ['roof', 0.5], wood: 'wood', post: 'wood', stone: ['stone', 0.35, 1 / 1.6], rock: ['stone', 0.3, 1 / 1.8], ground: null }
    : { roof: 'roof', wood: 'wood', post: 'wood', stone: 'stone', rock: ['stone', 0.5, 1 / 4.5], ground: ['stone', 0.25, 1 / 6] };
  // 見た目のメッシュ（dressRoofs の temple-dress-<素材>）→ 貼る絵。
  const BY_DRESS = SURF ? { roof: ['roof', 0.5], wood: 'wood', post: 'wood', wains: 'wood', deck: 'wood', bark: ['wood', 0.9, 1 / 1.2], stone: ['stone', 0.35, 1 / 1.6], rockface: ['stone', 0.3, 1 / 1.8], ceil: ['wood', 0.55, 1 / 1.6] }
    : { roof: 'roof', wood: 'wood', post: 'wood', wains: 'wood', stone: 'stone', rockface: ['stone', 0.5, 1 / 4.5] };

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


  // ── (3) 面の模様（12/04）：絵を使わず、世界座標からシェーダーで描く（ファイル 0・描画回数は変わらない）。?tv=oldsurface で前。
  //   地面＝玉砂利、白砂＝細かい粒、参道＝石畳、崖・岩＝石垣（野面積み）、石の基壇・石段・灯籠＝切石、白壁＝漆喰のムラ、瓦＝大きな色むら（絵はそのまま）、
  //   鳥居の上の板＝板の継ぎ目、苔＝むら。色は面の色に掛けるだけ（平均はほぼ 1。地面と白砂だけ少し下げる：夜に雪に見えた）。
  //   細かい模様は、画素より細かくなる遠くでは平均の明るさへ溶かす（fwidth。ちらつき・モアレを出さない）。
  const GLSL_LIB = `
    float pgH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float pgN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pgH(i), pgH(i + vec2(1, 0)), f.x), mix(pgH(i + vec2(0, 1)), pgH(i + vec2(1, 1)), f.x), f.y); }
    float pgF(vec2 p) { return 0.5 * pgN(p) + 0.3 * pgN(p * 2.03 + 7.1) + 0.2 * pgN(p * 4.07 + 3.3); }
    // 玉砂利の粒：いちばん近い点までの距離（3×3 のマス）。粒の中ほどは明るく、粒の間は暗い。粒ごとに明るさが違う。
    vec2 pgPebble(vec2 p, float edge) { vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0; float id = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(pgH(i + g), pgH(i + g + 17.3)) * 0.8 + 0.1; float d = length(g + o - f);
        if (d < d1) { d2 = d1; d1 = d; id = pgH(i + g + 3.1); } else if (d < d2) d2 = d; }
      return vec2(smoothstep(0.0, edge, d2 - d1), id); }
    float pgFade(vec2 uv, float lo, float hi) { vec2 w = fwidth(uv); return 1.0 - smoothstep(lo, hi, max(w.x, w.y)); }
    // 石を積んだ面（目地の濃さ・石ごとのむら）。uv は m、rowH は段の高さ、wMin/wVar は石の長さ、jw は目地の幅（m）。
    float pgStones(vec2 uv, float rowH, float wMin, float wVar, float jw, float jointK, float var, float bond) {
      float row = floor(uv.y / rowH), w = wMin + wVar * pgH(vec2(row, 1.7));
      float x = (uv.x + (bond > 0.5 ? mod(row, 2.0) * 0.5 * w : pgH(vec2(row, 9.2)) * 3.0)) / w;
      vec2 f = vec2(fract(x), fract(uv.y / rowH)); vec2 cell = vec2(floor(x), row);
      float d = min(min(f.x, 1.0 - f.x) * w, min(f.y, 1.0 - f.y) * rowH);
      float aa = max(fwidth(uv.x), fwidth(uv.y)) * 1.2, fade = pgFade(uv / rowH, 0.12, 0.45);
      float j = smoothstep(jw, jw + aa, d);
      float tone = 1.0 + var * (pgH(cell + 0.37) - 0.5) * 2.0;
      float relief = 1.0 + 0.07 * smoothstep(0.55, 1.0, f.y) - 0.06 * (1.0 - smoothstep(0.0, 0.35, f.y)); // 石の上の角は明るく、下は影
      float k = mix(jointK, tone * relief, j);
      return mix(1.0 - (1.0 - jointK) * 0.12, k, fade);
    }
    // 12/05 軒裏：下を向く面（屋根の裏・縁の裏・組物の底）を、垂木（30 cm おき）の並ぶ古い木の天井に。夜も黒くつぶれないよう、弱い照り返し（lift）を足す。
    float pgSoffit(vec3 W, vec3 N, inout vec3 col, inout float lift) {
      float down = smoothstep(-0.2, -0.55, N.y); // 早く抜けない（fwidth は分岐の外で）
      float hl = length(N.xz); vec2 dir = hl > 0.12 ? N.xz / hl : vec2(1.0, 0.0);
      float t = dot(W.xz, vec2(-dir.y, dir.x)), f = fract(t / 0.3), d = min(f, 1.0 - f) * 0.3;
      float r = smoothstep(0.05, 0.05 + fwidth(t) * 1.2, d), fade = pgFade(vec2(t / 0.3), 0.15, 0.45);
      float sh = mix(0.82, mix(1.0, 0.6, r), fade) * (0.9 + 0.2 * pgN(W.xz * 1.3 + W.y));
      col = mix(col, vec3(0.17, 0.095, 0.052) * sh, down); lift = max(lift, 0.06 * down); return down;
    }`;
  // 面ごとの模様。W = 世界の位置、N = 面の向き（世界）。k に掛ける値を入れる。
  const PATTERNS = {
    // 玉砂利：7 cm の粒のむら＋3 m のむら。平均 0.9（夜に白い雪原に見えたので少し下げる）。
    gravel: `vec3 an = abs(N); if (!LOOK10 && an.y < 0.5) SHORE_GLSL else { vec2 p = W.xz; float co = pgF(p * 0.33); float ff = pgFade(p * 22.0, 0.3, 0.9); vec2 pb = ff > 0.0 ? pgPebble(p * 22.0, 0.35) : vec2(1.0, 0.5);
      float mid = pgN(p * 2.2); k = 0.72 + 0.16 * co + 0.06 * mid + mix(0.0, (pb.y - 0.5) * 0.24 + (pb.x - 0.7) * 0.3, ff);
      // 12/05：遠くでも残る 10 m ほどのむら（湿った所・踏み固めた所）と、散った落ち葉（茶）。
      k += 0.2 * (pgF(p * 0.09 + 3.0) - 0.5) + 0.08 * (pgF(p * 0.35 + 1.0) - 0.5); vec2 lc = floor(p * 2.5); float lv = step(0.9, pgH(lc + 9.1)); vec2 lo = vec2(pgH(lc + 1.3), pgH(lc + 7.7)) * 0.6 + 0.2;
      vec2 ld = (fract(p * 2.5) - lo) * vec2(1.0, 1.8); float leaf = lv * (1.0 - smoothstep(0.07, 0.11, length(ld))) * pgFade(p * 2.5, 0.25, 0.7);
      tc = mix(vec3(1.0), mix(vec3(0.62, 0.36, 0.22), vec3(0.45, 0.3, 0.2), pgH(lc + 2.2)) / 0.75, leaf); }`,
    // 白砂：細かい粒だけ（砂紋の線は temple-world.js の線のまま）。平均 0.94。
    sand: `vec2 p = W.xz; float fine = pgH(floor(p * 22.0)); float ff = pgFade(p * 22.0, 0.35, 1.1); k = 0.9 + 0.07 * pgF(p * 0.5) + (fine - 0.5) * 0.14 * ff;`,
    // 石畳（参道）：90 × 60 cm の敷石を半分ずらし、目地 3 cm。石ごとに明るさが違う。
    paving: `vec2 p = W.xz; vec2 an = abs(N.xz); k = pgStones(vec2(p.x, p.y), 0.6, 0.9, 0.0, 0.025, 0.55, 0.09, 1.0) * (0.96 + 0.08 * pgN(p * 3.0));`,
    // 石垣：横向きの面は段 55 cm・長さ 0.8〜1.4 m の石、目地 4 cm（濃く）。上向きの面は大きなむらだけ。
    masonry: `vec3 an = abs(N); if (an.y > 0.7) { k = 0.9 + 0.2 * pgF(W.xz * 0.6); } else { vec2 uv = an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y);
      // 野面積み：横長の不揃いな石（約 1.1 × 0.7 m）。石ごとの明るさ、縁は暗く・中ほどは明るい。遠くでは平均へ。
      // 12/05：石を小さく（約 0.8 × 0.5 m）・不揃いに（座標をゆがめて同じ形の繰り返しを崩す）。石ごとに色味（青み・黄み）、下の方の目地に苔。
      vec2 wu = uv + 0.45 * vec2(pgN(uv * 0.55), pgN(uv * 0.55 + 5.3)) + 0.12 * vec2(pgN(uv * 2.1 + 1.7), pgN(uv * 2.1 + 8.1));
      vec2 q = wu / vec2(0.8, 0.5); float fd = pgFade(q, 0.12, 0.4); vec2 st = fd > 0.0 ? pgPebble(q, 0.08) : vec2(1.0, 0.5);
      float tone = 0.78 + 0.4 * st.y; k = mix(0.93, mix(0.42, tone * (0.92 + 0.1 * st.x), st.x), fd) * (0.9 + 0.2 * pgF(uv * 0.3));
      float hue = pgH(vec2(st.y * 91.0, 3.0)); tc = mix(vec3(1.0), mix(vec3(1.04, 1.0, 0.93), vec3(0.94, 0.99, 1.05), hue), fd);
      float mo = (1.0 - st.x) * smoothstep(0.48, 0.75, pgF(uv * 0.45 + 2.0)) * fd; tc = mix(tc, vec3(0.72, 0.9, 0.55), mo * 0.7); }`,
    // 切石：横向きの面は段 45 cm・長さ 1.1 m（半分ずらし）、上向きの面は 90 cm 角の板石。目地は細く薄く。
    ashlar: `vec3 an = abs(N); if (an.y > 0.7) { k = pgStones(W.xz, 0.9, 0.9, 0.0, 0.015, 0.7, 0.06, 1.0); } else { vec2 uv = an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y);
      k = pgStones(uv, 0.45, 1.1, 0.0, 0.018, 0.66, 0.07, 1.0); }`,
    // 漆喰：大きなムラ（±5%）と細かいざらつき。
    plaster: `vec3 an = abs(N); vec2 uv = an.y > 0.7 ? W.xz : (an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y)); k = 0.86 + 0.1 * pgF(uv * vec2(0.35, 0.7)) + 0.04 * (pgN(uv * 5.0) - 0.5) * pgFade(uv * 5.0, 0.3, 1.0); // 12/05：0.94 → 0.86（白壁が光で白く飛び、むらが見えなかった）
      // 12/05：遠目にも分かる変化。縦に流れる雨だれの筋、4〜8 m の黄ばみ、塗り直した跡の少し白い四角。
      if (an.y < 0.7) { float st = pgN(vec2(uv.x * 2.4, uv.y * 0.07 + pgN(uv * 0.4) * 0.6)); float sf = pgFade(vec2(uv.x * 2.4), 0.3, 1.0);
        k -= 0.14 * smoothstep(0.42, 0.72, st) * mix(0.5, 1.0, sf);
        vec2 pc = floor(uv / vec2(2.6, 1.7)); float rp = step(0.86, pgH(pc + 4.2)); vec2 pf = fract(uv / vec2(2.6, 1.7)); rp *= step(0.12, pf.x) * step(pf.x, 0.88) * step(0.15, pf.y) * step(pf.y, 0.85); k += 0.035 * rp; }
      float yel = pgF(uv * 0.13); tc = mix(vec3(1.0), vec3(1.0, 0.95, 0.86), smoothstep(0.45, 0.8, yel));
      PLASTER_AGE`,
    // 本瓦：斜面の下る向きに、丸瓦の明るい筋（30 cm おき）と平瓦の溝、29 cm ごとの段。遠くでは平均へ。
    // 瓦：近くは瓦の絵のまま（絵の方が良く見えた）。4 m ほどの大きな色むら（雨の筋・苔）を足して、同じ柄の繰り返しを目立たなくする。
    tile: `vec2 q = abs(N.y) > 0.3 ? W.xz : vec2(W.x + W.z, W.y); k = 0.9 + 0.16 * pgF(q * 0.25) + 0.05 * pgN(q * vec2(0.6, 2.2));`,
    // 板：鳥居の上の道。板幅 22 cm・継ぎ目 1 cm、板ごとに色が違う。
    planks: `vec3 an = abs(N); if (an.y > 0.7) { vec2 p = W.xz; float b = floor(p.y / 0.22) + floor(p.x / 0.22) * 0.0; vec2 f = fract(p / 0.22);
      float j = smoothstep(0.03, 0.08, min(f.y, 1.0 - f.y)); float fade = pgFade(p / 0.22, 0.18, 0.5); k = mix(0.95, mix(0.55, 0.9 + 0.2 * pgH(vec2(b, 4.1)), j), fade); }`,
    // 苔：濃いむらと、乾いた明るいむら。
    moss: `vec2 p = W.xz; float a = pgF(p * 0.45), b = pgF(p * 2.3 + 5.0), c = pgH(floor(p * 9.0)); float cf = pgFade(p * 9.0, 0.3, 0.9);
      k = mix(0.5, 1.12, smoothstep(0.3, 0.62, a)) * (0.88 + 0.24 * b) * (1.0 + (c - 0.5) * 0.16 * cf);
      if (pgF(p * 0.32 + 7.0) < 0.3) discard; // 12/05：岩の見える穴（苔が一面の緑の板に見えた）`,
  };
  // 12/05：朱の漆（大鳥居）：塗りのむら・剥げて下地の見える所・上面のくすみ。針葉（杉の木立）：枝ぶりの濃淡。ridgeS・woodS は軒裏だけ。
  PATTERNS.lacquer = `vec3 an = abs(N); vec2 uv = an.y > 0.7 ? W.xz : (an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y)); k = 0.86 + 0.16 * pgF(uv * vec2(0.7, 1.6));
      float wear = smoothstep(0.58, 0.85, pgF(uv * 0.9 + 3.0)); tc = mix(vec3(1.0), vec3(1.1, 0.97, 0.9), wear * 0.6); // 色あせは明るく（暗いしみは血に見えた） if (an.y > 0.7) k *= 0.8;`;
  PATTERNS.needles = `k = 0.78 + 0.34 * pgF(vec2(W.x + W.z, W.y) * 1.4) + 0.08 * (pgN(W.xz * 3.0 + W.y) - 0.5);`;
  PATTERNS.ridgeS = PATTERNS.woodS = ``;
  PATTERNS.twist = `float tw = fract((W.x + W.z) * 7.0 + W.y * 9.0); k = 0.72 + 0.4 * smoothstep(0.15, 0.55, tw) * (1.0 - smoothstep(0.7, 0.95, tw));`; // 注連縄のより
  // 12/05：五重塔の木の大階段（古材）：中央の踏まれる帯は明るく暖かく・端は灰色に汚れ、段の上面だけ。pgStair = (横切る軸が z か, 中心, 半幅)
  PATTERNS.stairW = `float ac = pgStair.x > 0.5 ? W.z : W.x, u = abs(ac - pgStair.y) / max(pgStair.z, 0.1), top = smoothstep(0.6, 0.85, N.y);
      float wear = (1.0 - smoothstep(0.2, 0.75, u)) * top; vec2 g = pgStair.x > 0.5 ? W.xz : W.zx;
      k = 0.9 + 0.14 * pgF(vec2(g.x * 0.8, g.y * 9.0)) + 0.16 * wear - 0.14 * top * smoothstep(0.8, 1.0, u);
      tc = mix(vec3(0.94, 0.96, 1.0), vec3(1.06, 1.0, 0.92), wear);`;
  PATTERNS.plain = ``; // 模様なし（朝日の線だけ乗せる面：柱・腰板・幹・葉）
  // 12/06 仕上げ（?tv=look10 で前）：
  //   筋塀（築地塀）：土の色の塀に、上の方の白い定規筋 5 本、笠の下の影、石の足もと（地面 0.4 m まで。池の側は池の底から）、縦の雨だれと土のむら。
  //   色は面の色（0xc9b38e）に掛ける比で書く（白 ≒ 0xece6da、石 ≒ 0x9a9690）。pgTop は塀の上の高さ（材質ごと）。
  PATTERNS.suji = `vec3 an = abs(N); vec2 uv = an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y);
      if (an.y > 0.7) { k = 0.9 + 0.12 * pgF(W.xz * 0.5); } else {
      float y = W.y, dTop = pgTop - y; k = 0.88 + 0.12 * pgF(uv * vec2(0.3, 0.9)) + 0.04 * (pgN(uv * 6.0) - 0.5) * pgFade(uv * 6.0, 0.3, 1.0);
      float st = pgN(vec2(uv.x * 2.2, uv.y * 0.06 + pgN(uv * 0.4) * 0.6)); k -= 0.12 * smoothstep(0.45, 0.75, st) * smoothstep(0.0, 0.8, dTop);
      float aa = fwidth(y) * 1.2, ln = 0.0; for (int i = 0; i < 5; i++) { float c = pgTop - 0.42 - float(i) * 0.19; ln = max(ln, 1.0 - smoothstep(0.028, 0.028 + aa, abs(y - c))); }
      ln *= pgFade(vec2(y * 5.0), 0.25, 0.9) * 0.85 + 0.15; tc = mix(vec3(1.0), vec3(1.42, 1.72, 2.55) * (0.96 + 0.04 * pgN(uv * 3.0)), ln);
      k *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.3, dTop));
      float base = 1.0 - smoothstep(0.38, 0.42 + aa, y); if (base > 0.0) { float s2 = pgStones(uv, 0.4, 0.9, 0.5, 0.02, 0.6, 0.08, 0.0); tc = mix(tc, vec3(0.55, 0.66, 1.01), base); k = mix(k, s2 * (0.92 + 0.1 * pgF(uv)), base); } }`;
  // 池の縁（地面の箱の横の面＝池に面した切り立ち）：玉砂利の模様が縦に流れていた。野面積みの護岸に（石垣と同じ作り。下の方に苔）。
  const SHORE = `{ vec2 uv = an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y);
      vec2 wu = uv + 0.35 * vec2(pgN(uv * 0.7), pgN(uv * 0.7 + 5.3)); vec2 q = wu / vec2(0.62, 0.42); float fd = pgFade(q, 0.12, 0.4); vec2 sp = fd > 0.0 ? pgPebble(q, 0.08) : vec2(1.0, 0.5);
      k = mix(0.8, mix(0.38, (0.72 + 0.36 * sp.y) * (0.92 + 0.1 * sp.x), sp.x), fd) * (0.9 + 0.2 * pgF(uv * 0.3)); tc = vec3(0.86, 0.9, 0.98);
      float mo = (1.0 - sp.x) * (1.0 - smoothstep(-1.5, -0.6, W.y)) * fd; tc = mix(tc, vec3(0.62, 0.82, 0.5), mo * 0.8); }`;
  // 12/06 仕上げ：漆喰を少し落ち着かせる（明るさ ×0.94・ほんのり生成り）。雨だれの筋を濃く、2〜3 m の古びたむらを足す。?tv=look10 で前。
  PATTERNS.plaster = PATTERNS.plaster.replace('PLASTER_AGE', LOOK10 ? '' : `if (an.y < 0.7) { float st2 = pgN(vec2(uv.x * 3.1 + 4.0, uv.y * 0.09 + pgN(uv * 0.5 + 2.0) * 0.7)); k -= 0.08 * smoothstep(0.5, 0.8, st2); }
      k *= 0.91 + 0.07 * (pgF(uv * 0.4 + 9.0) - 0.5) * 2.0; tc *= vec3(1.0, 0.965, 0.9);`);
  PATTERNS.gravel = LOOK10 ? PATTERNS.gravel.replace('if (!LOOK10 && an.y < 0.5) SHORE_GLSL else ', '') : PATTERNS.gravel.replace('if (!LOOK10 && an.y < 0.5) SHORE_GLSL else ', 'if (an.y < 0.5) ' + SHORE + ' else ');
  // 12/14 崖（でこぼこの殻 temple-dress-rockface）：どの視点でも背景を占めるのに、同じ大きさの石が上から下まで一様に並んでいた。高さで 3 つに分ける：
  //   足もと（約 2.7 m まで）＝大きな石の腰巻き石垣／中ほど＝今までの野面積み／上（約 7 m から）＝目地の無い岩肌（横の地層の筋）。境は横に波打たせる。
  //   上は霞んだ青み・全体を少し沈めて、手前の堂と塀より奥に見せる。夜はさらに暗く（影絵）。乱数の計算は前の 10 回 → 7 回、岩肌の所は石の模様（3×3 の探し）を計算しない＝前より軽い。
  PATTERNS.cliff = `vec3 an = abs(N); if (an.y > 0.7) { k = 0.9 + 0.2 * pgF(W.xz * 0.6); } else { vec2 uv = an.x > an.z ? vec2(W.z, W.y) : vec2(W.x, W.y);
      float wob = pgN(vec2(uv.x * 0.22, 3.7)), y1 = 2.5 + 0.5 * wob, y2 = 6.6 + 1.6 * pgN(vec2(uv.x * 0.13, 9.1)), up = smoothstep(y2 - 0.6, y2 + 0.6, uv.y), big = 1.0 - step(y1, uv.y);
      vec2 wu = uv + 0.45 * vec2(pgN(uv * 0.55), pgN(uv * 0.55 + 5.3)); vec2 q = wu / mix(vec2(0.8, 0.5), vec2(1.35, 0.8), big);
      float fd = pgFade(q, 0.12, 0.4) * (1.0 - up); vec2 st = fd > 0.0 ? pgPebble(q, 0.08) : vec2(1.0, 0.5);
      float tone = 0.78 + 0.4 * st.y, stone = mix(0.93, mix(0.42, tone * (0.92 + 0.1 * st.x), st.x), fd);
      float strata = 0.76 + 0.44 * pgN(vec2(uv.x * 0.28, uv.y * 1.9 + 1.6 * wob));
      k = mix(stone, strata, up) * (0.9 + 0.2 * pgN(uv * 0.3)) * 0.93;
      float dl = (uv.y - y1) / 0.13; k *= 1.0 - 0.3 * exp(-dl * dl) * pgFade(vec2(uv.y * 4.0), 0.3, 1.0);   // 腰巻きの上の影の線
      float hue = pgH(vec2(st.y * 91.0, 3.0)); tc = mix(vec3(1.0), mix(vec3(1.04, 1.0, 0.93), vec3(0.94, 0.99, 1.05), hue), fd);
      float mo = (1.0 - st.x) * smoothstep(0.45, 0.7, pgN(uv * 0.45 + 2.0)) * fd; tc = mix(tc, vec3(0.72, 0.9, 0.55), mo * 0.7);
      tc *= mix(vec3(0.95, 0.96, 1.0), vec3(0.98, 1.02, 1.1), up); CLIFF_NIGHT }`.replace('CLIFF_NIGHT', LOOK14 ? 'k *= 1.0 - 0.16 * uPgNight;' : '');
  const NB = MAP.bounds ? [MAP.bounds.e[0] + 2.3 - MAP.origin.e, MAP.bounds.e[1] - 2.3 - MAP.origin.e, MAP.origin.n - (MAP.bounds.n[1] - 2.3), MAP.origin.n - (MAP.bounds.n[0] + 2.3)].map(v => v.toFixed(2)) : null; // 崖の内側の面（世界の x0, x1, z0, z1）
  const NIGHT_GLSL = LOOK14 && NB ? `
    if (uPgNight > 0.001) { float nIn = step(${NB[0]}, W.x) * step(W.x, ${NB[1]}) * step(${NB[2]}, W.z) * step(W.z, ${NB[3]}), nOut = 1.0 - nIn;
      float nl = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); vec3 moon = (vec3(nl) + (diffuseColor.rgb - vec3(nl)) * 0.8) * vec3(0.86, 0.99, 1.30);
      diffuseColor.rgb = mix(diffuseColor.rgb, moon * mix(1.0, 0.72, nOut), uPgNight * mix(0.7, 1.0, nOut)); }` : '';
  // 12/14 その 2 連子窓（temple-world.js の bay() が置く板 1 枚）：12 cm おきの縦格子（幅 6.5 cm）。格子の間は暗い穴にせず、沈んだ緑灰（0.42 倍）。遠くでは平均の明るさへ。
  PATTERNS.renji = `vec3 an = abs(N); float u = an.x > an.z ? W.z : W.x; float f = abs(fract(u / 0.12) - 0.5) * 0.12, aa = fwidth(u) * 1.2, bar = 1.0 - smoothstep(0.0325, 0.0325 + aa, f);
      float fd = pgFade(vec2(u / 0.12), 0.2, 0.55); k = mix(0.73, mix(0.42, 1.0 + 0.1 * (pgH(vec2(floor(u / 0.12), 2.0)) - 0.5), bar), fd); tc = mix(vec3(0.8, 0.86, 0.9), vec3(1.0), mix(1.0, bar, fd));`;
  // 12/14 その 3（本人「6〜11 も同様に進めて」。?tv=look15 で前）：
  //   揺れ（SWAY）：崖の外の木立（杉・竹・紅葉＝崖の上 10.6 m より上だけ）と御神木の葉を風で揺らす、山頂の幟をはためかせる。頂点の計算だけ（画素の計算・描画命令は増えない）。当たりの無い物だけ。
  //   堂の中の朱（INDOOR）：堂の中は明るい環境光（5）で、朱の梁と柱が蛍光の赤に飛んでいた → 部屋の中だけ、少し暗い弁柄へ。
  const L15 = LOOK14 && !TV.has('look15') && MAP.look15 ? MAP.look15 : null;
  const TIME = { get value() { return (performance.now() / 1000) % 1000; } };
  const SWAY_KEYS = { district: 'tree', pine: 'tree', leaf: 'leaf', cloth: 'flag' };
  const SWAY_GLSL = L15 && NB ? {
    tree: `{ float sIn = step(${NB[0]}, transformed.x) * step(transformed.x, ${NB[1]}) * step(${NB[2]}, transformed.z) * step(transformed.z, ${NB[3]});
      float sh = max(0.0, transformed.y - 10.6) * (1.0 - sIn), ph = uPgT * 1.25 + transformed.x * 0.21 + transformed.z * 0.17;
      transformed.x += sin(ph) * 0.02 * sh; transformed.z += cos(ph * 0.83 + 1.7) * 0.015 * sh; }`,
    leaf: `{ float sh = max(0.0, transformed.y - 9.6), ph = uPgT * 1.1 + transformed.x * 0.5 + transformed.z * 0.4; transformed.x += sin(ph) * 0.014 * sh; transformed.z += cos(ph * 0.9 + 1.0) * 0.011 * sh; }`,
    flag: (L15.poles || []).length ? `{ float fd = 99.0; ${L15.poles.map(([x, , z]) => `fd = min(fd, distance(transformed.xz, vec2(${x.toFixed(2)}, ${z.toFixed(2)})));`).join(' ')}
      if (fd < 1.6 && transformed.y > 17.0) { float w = uPgT * 5.2 - fd * 5.0 + transformed.y * 0.9; transformed.x += (sin(w) * 0.16 + sin(w * 0.47 + 1.3) * 0.08) * fd; transformed.y += cos(w) * 0.03 * fd; } }` : '',
  } : null;
  const INDOOR_GLSL = L15 && (L15.indoor || []).length ? `{ float inD = 0.0; ${L15.indoor.map(([e0, e1, n0, n1]) => `inD = max(inD, step(${(e0 - MAP.origin.e).toFixed(2)}, W.x) * step(W.x, ${(e1 - MAP.origin.e).toFixed(2)}) * step(${(MAP.origin.n - n1).toFixed(2)}, W.z) * step(W.z, ${(MAP.origin.n - n0).toFixed(2)}));`).join(' ')}
      if (inD > 0.5) { float il = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = (vec3(il) + (diffuseColor.rgb - vec3(il)) * 0.82) * vec3(0.62, 0.6, 0.6); } }` : '';
  const RED_KEYS = new Set(['post', 'vermil']);
  const SOFFIT = new Set(['tile', 'ridgeS', 'woodS']);
  // 12/05：朝日の線（旧市街の look-pass.js の SUNLIT_GLSL と同じ考え・同じ値）。dawn-clock.js が window.skySunlit を動かす
  //   （線の高さが鐘ごとに下りてくる・太陽を向いた面だけ・色合いをずらすだけで暗くしない）。寺のページは look-pass.js を読まないので、
  //   値は動いていたのに町に何も乗っていなかった。描画・メッシュは増えない。?sunlit=0 で dawn-clock.js が止める。
  const SUNLIT = !TV.has('nosunlit') && `
    if (townSunK > 0.001 || townSweepK > 0.001) {
      vec3 sunN = normalize(cross(dFdx(W), dFdy(W))); vec3 sunTo = normalize(townSunDir);
      float facing = smoothstep(0.0, 0.45, dot(sunN, sunTo));
      float lit = smoothstep(townSunH - 0.35, townSunH + 0.35, W.y) * facing * townSunK;
      float edgeY = W.y - townSunH, rim = exp(-edgeY * edgeY / 0.10) * step(0.3, 1.0 - abs(sunN.y)) * townSunK;
      vec2 across = normalize(sunTo.xz + 1e-5); float d = dot(W.xz, across) - townSweep; float sweep = exp(-d * d / 70.0) * townSweepK * facing;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.25, 1.0, 0.62), clamp(lit, 0.0, 1.0)) * mix(vec3(1.0), vec3(1.30, 1.12, 0.92), clamp(sweep, 0.0, 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.80, 0.56), clamp(rim * 0.55, 0.0, 1.0));
    }`;
  // 12/10：区域ごとの景観（docs/TEMPLE_DISTRICTS_2026-12-10.md）。面の種類ごとに、世界の位置（設計の座標）で色をずらす。材質・メッシュ・描画は増えない。試作＝?districts=1 のときだけ（既定は前の見た目）。
  //   aged（西・北西の僧房＝竹林の荒れ寺）：朱は剥げて灰茶の木地、白壁は雨じみと剥げた土壁・足もとの苔、瓦と石に苔、地面は土と苔と笹の落ち葉。
  //   vivid（中央の伽藍）：朱を鮮やかに。garden（南東の庭）：白砂に砂紋（苔の島のまわりは輪）。grave（北東の裏山）：石と地面に苔、湿った暗い土。
  //   色は絶対値でなく「今の色との混ぜ」で書く（朝日の線・夜の光はそのまま乗る）。暗い面をさらに暗くしない（朱 → 木地は明るくなる側）。
  const DZ = MAP.districts || null;
  const dzLin = hex => { const f = v => Math.pow(v / 255, 2.2).toFixed(4); return `vec3(${f(hex >> 16)}, ${f((hex >> 8) & 255)}, ${f(hex & 255)})`; };
  // 12/10 夜 2（本人「グラデーション的に移り変わりが自然に楽しめたら」）：区域の境の幅を 1.0〜1.5 m → 8〜10 m に広げた（?districtFade=0 で前の幅）。
  //   dzBox は箱の辺を中心に ±f で 0 → 1。帯は区域の外へ伸ばす（区域の中は今までどおり濃い）。箱は temple-world.js の DISTRICTS.fade。
  //   広げただけだと「薄い苔が一面」になるので、下の塗りは強さではなく面積で増やす（しきい値を区域の強さで動かす＝境に近いほど斑点が少ない）。
  const dzBoxes = (list, fade) => list.map(([e0, e1, n0, n1, f]) => `dzBox(dp, vec4(${[e0, e1, n0, n1].map(v => v.toFixed(2)).join(', ')}), ${(f ?? fade).toFixed(2)})`).reduce((a, b) => `max(${a}, ${b})`);
  const DZ_F = (DZ && DZ.fade) || null; // 帯の箱（temple-world.js の DISTRICTS.fade）。無ければ前の幅
  const DZ_LIB = DZ ? `
    float dzBox(vec2 p, vec4 r, float f) { vec2 d = min(p - r.xz, r.yw - p); return smoothstep(-f, f, min(d.x, d.y)); }
    float dzAged(vec2 dp) { return ${DZ_F ? dzBoxes(DZ_F.aged) : dzBoxes(DZ.aged, 1.2)}; }
    float dzVivid(vec2 dp) { return ${DZ_F ? dzBoxes(DZ_F.vivid) : dzBoxes(DZ.vivid, 1.0)}; }
    float dzGrave(vec2 dp) { return ${DZ_F ? dzBoxes(DZ_F.grave) : dzBoxes(DZ.grave, 1.5)}; }
    float dzGarden(vec2 dp) { return ${dzBoxes(DZ.garden, 0.02)}; } // 枯山水は塀で囲まれた庭なので、縁はくっきりのまま
    float dzOn(float z) { return smoothstep(0.0, 0.3, z); } // 斑点（苔・剥がれ）は、出た所でははっきり出す
    float dzIsle(vec2 dp) { float d = 99.0; ${DZ.islands.map(([e, n, r, sy]) => `d = min(d, length((dp - vec2(${e.toFixed(2)}, ${n.toFixed(2)})) * vec2(1.0, ${(1 / sy).toFixed(3)})) - ${r.toFixed(2)});`).join(' ')} return d; }` : '';
  // 12/10 夜（本人「プレイ中重くなってる気がする」）：区域の塗りは、画素ごとに乱数の模様を 10〜15 回計算していた（西の区域で 1 画面の計算が 3〜5 割増）。
  //   模様を 256×256 の絵 1 枚（読み込み時に作る。ファイルなし）に焼いて、画素ごとに 2 回読むだけにした。遠くは絵の縮小版で自然にならされる。
  //   絵の中身：R＝ゆるいむら A、G＝A を 1 画素だけ上へずらした物（剥がれの上の縁の影に使う）、B＝別のむら。値は 0〜1 に均等にならしてある（＝しきい値がそのまま面積の割合）。
  const dzNoiseTex = () => { const G = game.Geom; if (!G || !G.CanvasTexture || typeof document === 'undefined') return null; const N = 256;
    let sd = 20261210; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    const field = () => { const out = new Float32Array(N * N); for (const [p, amp] of [[8, 0.5], [16, 0.3], [32, 0.2]]) { const g = new Float32Array(p * p).map(rnd), c = N / p;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / c, fy = y / c, x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = (x0 + 1) % p, y1 = (y0 + 1) % p; let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
          out[y * N + x] += amp * ((g[y0 * p + x0] * (1 - tx) + g[y0 * p + x1] * tx) * (1 - ty) + (g[y1 * p + x0] * (1 - tx) + g[y1 * p + x1] * tx) * ty); } }
      const order = Array.from(out.keys()).sort((a, b) => out[a] - out[b]); order.forEach((k, r) => { out[k] = r / (N * N - 1); }); return out; };
    const A = field(), B = field(), cv = document.createElement('canvas'); cv.width = cv.height = N; const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; img.data[k] = Math.round(A[y * N + x] * 255); img.data[k + 1] = Math.round(A[((y + 1) % N) * N + x] * 255); img.data[k + 2] = Math.round(B[y * N + x] * 255); img.data[k + 3] = 255; }
    ctx.putImageData(img, 0, 0); const tex = new G.CanvasTexture(cv); tex.wrapS = tex.wrapT = 1000; tex.flipY = false; tex.needsUpdate = true; return tex; };
  const DZ_NOISE = { value: null };
  const DZ_HEAD = `vec2 dp = vec2(W.x + ${MAP.origin.e.toFixed(1)}, ${MAP.origin.n.toFixed(1)} - W.z); vec3 za = abs(N); vec2 zu = za.y > 0.7 ? W.xz : (za.x > za.z ? vec2(W.z, W.y) : vec2(W.x, W.y)); float ag = dzAged(dp);`;
  // 模様の絵を 2 回読む（s0＝大きなむら、s1＝細かいむら。1 m あたりの絵の枚数）。読むのは区域の中の画素だけ（区域の外＝寺の大半では 1 回も読まない）。
  //   分岐の中で読むと、区域の境の画素だけ縮小版の選び方が決まらないが、境では塗りの強さ（ag など）が 0 なので絵に出ない。
  //   傾きを渡す読み方（textureGrad）は試してやめた：ソフト描画で区域の中が 1.5 倍かかった（西 275 → 428 ms）。
  const DZ_TEX = (s0, s1, u = 'zu') => ` vec3 n0 = texture2D(uDzN, ${u} * ${s0}).rgb, n1 = texture2D(uDzN, ${u} * ${s1} + 0.37).rgb;`;
  const ZONES = DZ ? {
    // 朱の柱・鳥居・長押
    red: `{ ${DZ_HEAD} float vv = dzVivid(dp);
      if (ag > 0.001) {${DZ_TEX('0.07', '0.45')} float keep = smoothstep(0.25, 0.9, n0.b), gr = 0.85 + 0.3 * n1.r; vec3 bare = ${dzLin(0x6f675d)} * gr; float lm0 = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        vec3 dull = mix(vec3(lm0) * 1.5, diffuseColor.rgb, 0.45) * 0.9 + bare * 0.35; // 残った朱（くすんだ弁柄）
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(bare, dull, keep * 0.5), ag); }
      if (vv > 0.001) { float lm = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, (vec3(lm) + (diffuseColor.rgb - vec3(lm)) * 1.14) * vec3(1.19, 1.0, 1.02), vv); } }`, // 12/10 夜 3：前は緑も上げていて（×1.07）、朝は橙＝目印の色に寄っていた
    // 白壁・築地塀：漆喰が剥がれて下の土壁と小舞（横の筋）が見える。縁ははっきり・上の縁に影。足もとに苔。（雨だれは元の塗りにあるので足さない）
    plaster: `{ ${DZ_HEAD} float lf = pgFade(vec2(zu.y / 0.11), 0.2, 0.6);
      if (ag > 0.001 && za.y < 0.7) {${DZ_TEX('0.085', '0.47')} vec3 c2 = diffuseColor.rgb * (0.94 + 0.08 * n0.b);
        float pd = 0.16 * (n1.b - 0.5), pn = n0.r + pd, pt = mix(1.14, 0.87, ag), pe = smoothstep(pt, pt + 0.02, pn);
        if (pe > 0.0) { float sh = 1.0 - smoothstep(pt, pt + 0.02, n0.g + pd), lt = abs(fract(zu.y / 0.11 + 0.3 * n1.r) - 0.5), ln = (1.0 - smoothstep(0.36, 0.44, lt)) * lf * (0.35 + 0.65 * n1.g);
          vec3 earth = ${dzLin(0x9d9387)} * (0.88 + 0.24 * n1.r); earth = mix(earth, ${dzLin(0x716a60)}, ln * 0.65) * (1.0 - 0.28 * sh); c2 = mix(c2, earth, pe); }
        else c2 *= 1.0 + 0.1 * smoothstep(pt - 0.03, pt, pn); // 剥がれの縁の漆喰は少し浮いて明るい
        float mh = (0.12 + 0.7 * n0.b + 0.12 * (n1.r - 0.5)) * ag, ms = (1.0 - smoothstep(mh - 0.05, mh + 0.05, W.y)) * step(-0.3, W.y);
        if (ms > 0.0) c2 = mix(c2, ${dzLin(0x66754a)} * (0.8 + 0.4 * n1.b), ms * 0.78);
        diffuseColor.rgb = mix(diffuseColor.rgb, c2, dzOn(ag)); } }`,
    // 瓦：色あせと、まばらで暗い苔だけ。12/10 夜（本人「屋根があったのに地形外した？」）：前は屋根の 6 割に明るい苔を塗っていて、
    //   上から見ると屋根が苔の地面に溶け、屋根が無くなったように見えた。乗れる屋根は、どの区域でも屋根の色と形で読めるようにする。
    roof: `{ ${DZ_HEAD} float zz = max(ag, 0.7 * dzGrave(dp));
      if (zz > 0.001) {${DZ_TEX('0.045', '0.3')} float rt = mix(1.1, 0.84, zz), mo = smoothstep(rt, rt + 0.13, n0.b + 0.14 * (n1.r - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * (0.97 + 0.1 * n1.b), ${dzLin(0x46523a)} * (0.85 + 0.3 * n1.b), mo * 0.45), dzOn(zz)); } }`,
    // 石（切石・石垣・岩）
    stone: `{ ${DZ_HEAD} float zz = max(ag, dzGrave(dp));
      if (zz > 0.001) {${DZ_TEX('0.06', '0.3')} float st = mix(1.06, 0.38, zz), mo = smoothstep(st, st + 0.58, n0.r + 0.1 * (n1.b - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.92, 0.96, 0.88), zz), ${dzLin(0x66754a)} * (0.85 + 0.3 * n1.r), mo * (za.y > 0.7 ? 0.4 : 0.62)), dzOn(zz)); } }`,
    // 素木（板・縁・腰板）
    wood: `{ ${DZ_HEAD}
      if (ag > 0.001) { float lm = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(lm), diffuseColor.rgb, 0.35) * vec3(1.04, 1.03, 1.0), ag * 0.85); } }`,
    // 地面（上を向く面だけ）
    ground: `{ ${DZ_HEAD} float gv = dzGrave(dp), gd = dzGarden(dp);
      float rf = pgFade(vec2(dp.y / 0.26), 0.16, 0.5), ff = pgFade(W.xz * 22.0, 0.35, 1.1), fl = pgFade(W.xz * 3.2, 0.25, 0.7);
      if (za.y > 0.5 && max(ag, max(gv, gd)) > 0.001) {${DZ_TEX('0.045', '0.23', 'W.xz')}
        if (ag > 0.001) { float gt = mix(1.25, 0.44, ag), mz = smoothstep(gt, gt + 0.22, n0.b + 0.36 * (n1.r - 0.5)); vec3 c2 = mix(${dzLin(0x9c8c70)} * (0.88 + 0.24 * n1.b), ${dzLin(0x6f8250)} * (0.78 + 0.4 * n1.g), mz);
          vec2 lc = floor(W.xz * 3.2); if (fl > 0.0 && pgH(lc + 5.3) > mix(1.0, 0.72, ag)) { vec2 lo = vec2(pgH(lc + 1.9), pgH(lc + 8.1)) * 0.6 + 0.2; float la = pgH(lc + 3.7) * 3.1416;
            vec2 ld = fract(W.xz * 3.2) - lo; ld = vec2(ld.x * cos(la) + ld.y * sin(la), (ld.y * cos(la) - ld.x * sin(la)) * 4.5);
            c2 = mix(c2, ${dzLin(0xc4b782)} * (0.85 + 0.3 * pgH(lc + 6.6)), (1.0 - smoothstep(0.1, 0.16, length(ld))) * fl); } // 笹の落ち葉
          diffuseColor.rgb = mix(diffuseColor.rgb, c2, mix(0.72 * ag, 0.82 * dzOn(ag), mz)); }
        if (gv > 0.001) { float vt = mix(1.25, 0.42, gv), mz = smoothstep(vt, vt + 0.22, n0.r + 0.36 * (n1.b - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.94, 0.96, 0.92), gv), ${dzLin(0x74864f)} * (0.82 + 0.36 * n1.r), mz * 0.82), dzOn(gv)); }
        if (gd > 0.001) { float isle = dzIsle(dp), rp = isle < 1.75 ? isle : dp.y, gz = 0.5 - 0.5 * cos(fract(rp / 0.26) * 6.2832), fine = pgH(floor(W.xz * 22.0));
          vec3 sand = ${dzLin(0xcbc5b7)} * (0.89 + 0.05 * n0.b + (gz - 0.5) * 0.2 * rf + (fine - 0.5) * 0.1 * ff);
          float ie = isle + 0.14 * (n1.b - 0.5); sand *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.16, ie)); // 島のきわの砂に影（苔が盛り上がって見える）
          vec3 mosg = ${dzLin(0x647a41)} * (0.86 + 0.3 * n1.r) * (0.84 + 0.32 * smoothstep(-0.05, -1.0, ie)) * (1.0 + (fine - 0.5) * 0.22 * ff);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(mosg, sand, smoothstep(-0.025, 0.025, ie)), gd); } } }`,
  } : {};
  // 面の種類 → 区域の塗り。当たりの箱（templeKind）と、見た目のメッシュ（temple-dress-<素材>）。
  const ZONE_KIND = { post: 'red', wall: 'plaster', roof: 'roof', stone: 'stone', rock: 'stone', wood: 'wood', ground: 'ground' };
  const ZONE_DRESS = { post: 'red', vermil: 'red', wall: 'plaster', roof: 'roof', ridge: 'roof', stone: 'stone', rockface: 'stone', path: 'stone', wood: 'wood', deck: 'wood', wains: 'wood' };
  const PAT_KIND = { ground: 'gravel', rock: 'masonry', stone: 'ashlar', wall: 'plaster', roof: 'tile', wood: 'woodS', post: 'plain' };
  const PAT_DRESS = { sand: 'sand', path: 'paving', rockface: LOOK14 ? 'cliff' : 'masonry', stone: 'ashlar', wall: 'plaster', roof: 'tile', deck: 'planks', moss: 'moss', vermil: 'lacquer', pine: 'needles', ridge: 'ridgeS', wood: 'woodS', rope: 'twist', post: 'plain', wains: 'plain', bark: 'plain', crag: 'plain', leaf: 'plain', maku: 'plain', renji: 'renji', inwall: 'plaster', ceil: 'plain', gilt: 'plain', urushi: 'plain', district: 'plain' };
  function patchPatterns() {
    const out = { patched: 0 }, seen = new Set(); if (DZ && !DZ_NOISE.value) DZ_NOISE.value = dzNoiseTex();
    const patch = (mat, name, zone, key) => { const ZN = (zone && ZONES[zone]) || '', SW = (SWAY_GLSL && key && SWAY_GLSL[SWAY_KEYS[key]]) || '', IND = (INDOOR_GLSL && RED_KEYS.has(key)) ? INDOOR_GLSL : '';
      if (!mat || seen.has(mat) || PATTERNS[name] == null || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) return; seen.add(mat);
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, renderer) => {
        if (prev) prev.call(mat, shader, renderer);
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vPgW; varying vec3 vPgN;\nvoid main() {')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n  ' + SW.replace(/\n\s*/g, ' ') + '\n  vPgW = (modelMatrix * vec4(transformed, 1.0)).xyz; vPgN = normalize(mat3(modelMatrix) * objectNormal);');
        if (SW) { shader.uniforms.uPgT = TIME; shader.vertexShader = 'uniform float uPgT;\n' + shader.vertexShader; }
        if (name === 'stairW') { shader.uniforms.pgStair = { value: mat.userData.pgStair }; shader.fragmentShader = 'uniform vec3 pgStair;\n' + shader.fragmentShader; }
        if (name === 'suji') { shader.uniforms.pgTop = { value: mat.userData.pgTop ?? 3.25 }; shader.fragmentShader = 'uniform float pgTop;\n' + shader.fragmentShader; }
        if (ZN) { shader.uniforms.uDzN = DZ_NOISE; shader.fragmentShader = 'uniform sampler2D uDzN;\n' + shader.fragmentShader; }
        if (NIGHT_GLSL) { shader.uniforms.uPgNight = NIGHT; shader.fragmentShader = 'uniform float uPgNight;\n' + shader.fragmentShader; }
        if (SUNLIT) { const sun = window.skySunlit ||= { height: { value: 999 }, strength: { value: 0 }, sweep: { value: 0 }, sweepK: { value: 0 } };
          shader.uniforms.townSunH = sun.height; shader.uniforms.townSunK = sun.strength; shader.uniforms.townSweep = sun.sweep; shader.uniforms.townSweepK = sun.sweepK;
          shader.uniforms.townSunDir = { get value() { return window.skySunDir || { x: 1, y: 0.3, z: 0, isVector3: true }; } }; }
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vPgW; varying vec3 vPgN;\n' + (SUNLIT ? 'uniform float townSunH, townSunK, townSweep, townSweepK; uniform vec3 townSunDir;\n' : '') + GLSL_LIB + (ZN ? DZ_LIB : '') + '\nvoid main() {')
          .replace('#include <map_fragment>', `#include <map_fragment>\n  { vec3 W = vPgW; vec3 N = normalize(vPgN) * (gl_FrontFacing ? 1.0 : -1.0); float k = 1.0; vec3 tc = vec3(1.0); ${PATTERNS[name]}\n  diffuseColor.rgb *= k * tc; ${ZN} ${IND} ${NIGHT_GLSL} ${SUNLIT || ''} }`);
        if (SOFFIT.has(name)) shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'void main() {\n  float pgLift = 0.0;')
          .replace('#include <color_fragment>', `#include <color_fragment>\n  { vec3 W = vPgW; vec3 N = normalize(vPgN) * (gl_FrontFacing ? 1.0 : -1.0); vec3 c = diffuseColor.rgb; pgSoffit(W, N, c, pgLift); diffuseColor.rgb = c; }`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * pgLift;');
      };
      const prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + `|templePat:${name}${SUNLIT ? ':sun' : ''}${ZN ? ':dz-' + zone : ''}${NIGHT_GLSL ? ':n14' : ''}${SW ? ':sw-' + SWAY_KEYS[key] : ''}${IND ? ':ind' : ''}`;
      mat.needsUpdate = true; out.patched++;
    };
    for (const b of game.jn || []) { const name = b.templeAged ? 'stairW' : b.templeLook || PAT_KIND[b.templeKind]; if (name && b.mesh) b.mesh.traverse(o => { if (o.isMesh) patch(o.material, name, ZONE_KIND[b.templeKind], b.templeKind); }); }
    game.ue.traverse(o => { const m = /^temple-dress-(.+)$/.exec(o.name || ''), name = m && PAT_DRESS[m[1]]; if (o.isMesh && name) patch(o.material, name, ZONE_DRESS[m[1]], m[1]); });
    return out;
  }

  // ── (3b) ジップラインの柱（12/04）：エンジンが立てる黒い柱（0.14 × 2.6 m）を、鳥居・柱と同じ朱にする（夜に黒い棒の十字に見えた）。形・当たりは同じ。
  function zipPosts() {
    const G = game.Geom; let n = 0, mat = null; const v = { x: 0, y: 0, z: 0 };
    game.ue.traverse(o => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || !m.color || m.color.getHex() !== 0x3a3632 || !o.geometry) return;
      const gg = o.geometry; gg.boundingBox || gg.computeBoundingBox(); const b = gg.boundingBox, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
      if (Math.abs(sx - 0.14) > 0.03 || Math.abs(sz - 0.14) > 0.03 || Math.abs(sy - 2.6) > 0.2) return;
      mat = mat || new G.Standard({ color: 0x8a3524, roughness: 0.9 }); o.material = mat; n++; });
    return n;
  }

  // ── (4) 壁の足もとの影（12/04）：壁・石垣・基壇が床に立つ所に、外へ 1 m の柔らかい暗い帯（contact-shadow.js と同じ考え。寺は壁の箱が地面の下から立つので、
  //   床の高さを地図の箱から探す）。1 回の描画。?tv=oldsurface で無し。
  function contactBand() {
    const G = game.Geom, T = window.SKY_TEMPLE; if (!G || !G.BufferGeometry || !T) return null;
    const S = MAP.solids.filter(r => !r.hidden && r.kind !== 'void' && r.kind !== 'pond');
    const CELL = 6, grid = new Map(), key = (i, j) => i * 100003 + j;
    for (const r of S) for (let i = Math.floor(r.e0 / CELL); i <= Math.floor(r.e1 / CELL); i++) for (let j = Math.floor(r.n0 / CELL); j <= Math.floor(r.n1 / CELL); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(r); }
    const near = (e, n) => grid.get(key(Math.floor(e / CELL), Math.floor(n / CELL))) || [];
    const inside = (r, e, n) => e > r.e0 + 1e-3 && e < r.e1 - 1e-3 && n > r.n0 + 1e-3 && n < r.n1 - 1e-3;
    const top = (e, n, lim) => { let h = null; for (const r of near(e, n)) if (inside(r, e, n) && r.h1 <= lim && (h == null || r.h1 > h)) h = r.h1; return h; };
    // 床から 0.5 m より高い物が立っている点は帯を置かない（低い縁石・基壇の縁は越えて置く：帯はその下に隠れるだけ）
    const blocked = (e, n, y, self) => near(e, n).some(r => r !== self && inside(r, e, n) && r.h0 < y + 1.2 && r.h1 > y + 0.5);
    const W = 1.0, STEP = 0.5, pos = [], shade = [];
    const quad = (a, b, c, d, s0 = 1) => { for (const [p, sh] of [[a, s0], [b, s0], [c, 0], [a, s0], [c, 0], [d, 0]]) { pos.push(...T.at(...p)); shade.push(sh); } };
    let runs = 0;
    for (const w of S) {
      if (!['wall', 'stone', 'rock'].includes(w.kind) || w.type === 'mono' || w.gable || w.stair) continue;
      if ((w.e1 - w.e0) * (w.n1 - w.n0) > 700) continue;
      for (const [fixed, sign, lo, hi, fixedIsE] of [[w.e0, -1, w.n0, w.n1, true], [w.e1, 1, w.n0, w.n1, true], [w.n0, -1, w.e0, w.e1, false], [w.n1, 1, w.e0, w.e1, false]]) {
        let start = null, last = null, y0 = null;
        const flush = () => { if (start === null) return; const a = start, b = last + STEP / 2, P = (t, d) => fixedIsE ? [fixed + sign * d, t, y0 + 0.016] : [t, fixed + sign * d, y0 + 0.016];
          quad(P(a, 0), P(b, 0), P(b, W), P(a, W)); runs++;
          // 12/05：壁の足もとの汚れ（壁の面の上、高さ 0.8 m まで。床の帯より薄く）。白壁が床から浮いて見えた。
          const Q = (t, y) => fixedIsE ? [fixed + sign * 0.012, t, y] : [t, fixed + sign * 0.012, y]; quad(Q(a, y0), Q(b, y0), Q(b, y0 + 0.8), Q(a, y0 + 0.8), 0.72);
          start = null; };
        for (let t = lo + STEP / 2; t < hi; t += STEP) {
          const pe = fixedIsE ? fixed + sign * W * 0.5 : t, pn = fixedIsE ? t : fixed + sign * W * 0.5, fe = fixedIsE ? fixed + sign * W : t, fn = fixedIsE ? t : fixed + sign * W;
          const y = top(fe, fn, w.h1 - 1.2); // 床：壁から 1 m 外の面
          const ok = y != null && w.h0 <= y + 0.02 && w.h1 >= y + 1.2 && !blocked(pe, pn, y, w) && !blocked(fe, fn, y, w);
          if (ok && (start === null || Math.abs(y - y0) < 0.01)) { if (start === null) { start = t - STEP / 2; y0 = y; } last = t; }
          else { flush(); if (ok) { start = t - STEP / 2; y0 = y; last = t; } }
        }
        flush();
      }
    }
    if (!pos.length) return null;
    const geo = new G.BufferGeometry(); geo.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); geo.setAttribute('aShade', new G.Float32Attribute(new Float32Array(shade), 1));
    const mat = new G.Basic({ color: 0x241a24, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aShade; varying float vShade;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = aShade;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vShade;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= 0.5 * pow(vShade, 1.6);');
    };
    mat.customProgramCacheKey = () => 'temple-contact-v1';
    const mesh = new G.Mesh(geo, mat); mesh.name = 'temple-contact'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = mesh.receiveShadow = false;
    game.ue.add(mesh);
    return { runs, triangles: pos.length / 9 };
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

  // ── (5) 12/06 雲の池の水（見た目だけ）：池の底（-1.8 m）の上 0.45 m に水面。当たり・道・落下判定は変えない（人と追手は池の中を歩いて渡る＝すねまで水に浸かって見える）。
  //   水面：細かい波（法線を時間で揺らす）、斜めから見るほど空の色を映す（霧の色＝空の地平の色。夜明けで一緒に変わる）、岸ぎわの白い泡の線と浅い所の色、
  //   池に入った人・追手のまわりの波紋。睡蓮の葉と花を岸ぎわに少し。描画 2 回（水面・睡蓮）。?tv=look10 で前（水なし）、?tv=nowater で水だけ外す。
  function pondWater() {
    const G = game.Geom, T = window.SKY_TEMPLE; if (!G || !G.BufferGeometry || !T || TV.has('nowater')) return null;
    const S = MAP.solids, base = S.find(r => r.kind === 'pond'); if (!base) return null;
    const FLOOR = base.h1, HW = FLOOR + 0.45, grounds = S.filter(r => r.kind === 'ground' && r.h0 <= FLOOR + 0.01 && r.h1 > HW);
    const occ = S.filter(r => r !== base && r.kind !== 'void' && r.h0 < HW && r.h1 > HW);
    const inR = (r, e, n) => e > r.e0 && e < r.e1 && n > r.n0 && n < r.n1;
    let col = occ; const water = (e, n) => inR(base, e, n) && !col.some(r => inR(r, e, n)), column = (a, b) => { col = occ.filter(r => r.e1 > a && r.e0 < b); }; // 12/25：遣水で水面が境内じゅうに広がったので、東西の列ごとに、掛かる箱だけを見る（開始前の計算）
    // 池の外枠：地面の箱に覆われていない所
    let E0 = 1e9, E1 = -1e9, N0 = 1e9, N1 = -1e9; const C = 0.5;
    for (let e = base.e0 + C / 2; e < base.e1; e += C) { column(e - 0.01, e + 0.01); for (let n = base.n0 + C / 2; n < base.n1; n += C) if (water(e, n)) { E0 = Math.min(E0, e - C / 2); E1 = Math.max(E1, e + C / 2); N0 = Math.min(N0, n - C / 2); N1 = Math.max(N1, n + C / 2); } }
    if (!(E1 > E0)) return null;
    const near = occ.filter(r => r.e1 > E0 - 3 && r.e0 < E1 + 3 && r.n1 > N0 - 3 && r.n0 < N1 + 3);
    const shore = (e, n) => { let d = 9; for (const r of near) { const dx = Math.max(r.e0 - e, 0, e - r.e1), dn = Math.max(r.n0 - n, 0, n - r.n1); d = Math.min(d, Math.hypot(dx, dn)); } return d; };
    const ke = Math.round((E1 - E0) / C), kn = Math.round((N1 - N0) / C), vid = new Map(), pos = [], sh = [], bl = [], idx = [];
    // 岸の堂（白壁・朱の柱の建物。水面より 2 m 以上高い壁の箱）までの距離：その近くの水面にだけ、朱の映り込みを薄く乗せる
    const blds = S.filter(r => r.kind === 'wall' && !r.hidden && r.h1 > HW + 2 && r.e1 > E0 - 3 && r.e0 < E1 + 3 && r.n1 > N0 - 3 && r.n0 < N1 + 3), bldDist = (e, n) => { let d = 9; for (const r of blds) d = Math.min(d, Math.hypot(Math.max(r.e0 - e, 0, e - r.e1), Math.max(r.n0 - n, 0, n - r.n1))); return d; };
    const v = (i, j) => { const key = i * 10007 + j; if (vid.has(key)) return vid.get(key); const e = E0 + i * C, n = N0 + j * C, [x, y, z] = T.at(e, n, HW); pos.push(x, y, z); sh.push(shore(e, n)); bl.push(bldDist(e, n)); vid.set(key, pos.length / 3 - 1); return pos.length / 3 - 1; };
    let cells = 0;
    for (let i = 0; i < ke; i++) { column(E0 + i * C, E0 + (i + 1) * C); for (let j = 0; j < kn; j++) { const a = E0 + i * C, b = a + C, c = N0 + j * C, d = c + C;
      if (![[(a + b) / 2, (c + d) / 2], [a + 0.02, c + 0.02], [b - 0.02, c + 0.02], [a + 0.02, d - 0.02], [b - 0.02, d - 0.02]].some(([e, n]) => water(e, n))) continue;
      const p00 = v(i, j), p10 = v(i + 1, j), p11 = v(i + 1, j + 1), p01 = v(i, j + 1); idx.push(p00, p10, p11, p00, p11, p01); cells++; } } col = occ;
    const geo = new G.BufferGeometry(); geo.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3));
    const nor = new Float32Array(pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; geo.setAttribute('normal', new G.Float32Attribute(nor, 3));
    geo.setAttribute('aShore', new G.Float32Attribute(new Float32Array(sh), 1)); geo.setAttribute('aBld', new G.Float32Attribute(new Float32Array(bl), 1)); geo.setIndex(idx); geo.computeBoundingSphere?.();
    const mat = new G.Standard({ color: 0x2a4a55, roughness: 0.14, metalness: 0.0 });
    const W15 = !!L15; // 12/14 その 3（8）：水面がベタだった → 空の映り込みを強く、昇る日の照り返し、岸の堂（朱の柱と白壁）の映り込み
    const U = { uTime: { value: 0 }, uRip: { value: new Float32Array(32) }, uSunW: { get value() { return window.skyGlowDir || window.skySunDir || { x: 0, y: 1, z: 0, isVector3: true }; } } };
    mat.onBeforeCompile = sh2 => { Object.assign(sh2.uniforms, U);
      sh2.vertexShader = sh2.vertexShader.replace('void main() {', 'attribute float aShore; attribute float aBld; varying float vShore; varying float vBld; varying vec3 vWW;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vShore = aShore; vBld = aBld; vWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh2.fragmentShader = sh2.fragmentShader.replace('void main() {', 'uniform float uTime; uniform vec4 uRip[8]; uniform vec3 uSunW; varying float vShore; varying float vBld; varying vec3 vWW;\nvoid main() {\n  float wRing = 0.0; vec3 wNrm = vec3(0.0, 1.0, 0.0); vec2 wG = vec2(0.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 p = vWW.xz; float t = uTime; vec2 fw = fwidth(p); float far = 1.0 - smoothstep(0.04, 0.25, max(fw.x, fw.y)); vec2 g = vec2(0.0);
    g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 2.1 + t * 1.2) * 0.045;
    g += vec2(-0.5, 0.87) * cos(dot(p, vec2(-0.5, 0.87)) * 3.9 + t * 1.7) * 0.035 * (0.4 + 0.6 * far);
    g += vec2(0.96, -0.28) * cos(dot(p, vec2(0.96, -0.28)) * 7.3 + t * 2.5) * 0.022 * far;
    g += vec2(-0.2, -0.98) * cos(dot(p, vec2(-0.2, -0.98)) * 11.0 + t * 3.1) * 0.014 * far;
    for (int i = 0; i < 8; i++) { vec4 rp = uRip[i]; if (rp.z <= 0.0) continue; vec2 d = p - rp.xy; float r = length(d) + 1e-3, fall = exp(-r * 1.4) * smoothstep(0.05, 0.3, r);
      g += d / r * sin(r * 13.0 - t * 7.5 + rp.w) * fall * 0.16 * rp.z; wRing = max(wRing, rp.z * fall * smoothstep(0.75, 1.0, sin(r * 13.0 - t * 7.5 + rp.w))); }
    vec3 nW = normalize(vec3(-g.x, 1.0, -g.y)); wNrm = nW; wG = g; normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`)
        .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normal, vd), 0.0, 1.0), 3.0);
    #ifdef USE_FOG
      vec3 sky = fogColor;
    #else
      vec3 sky = vec3(0.62, 0.66, 0.78);
    #endif
    float shallow = 1.0 - smoothstep(0.0, 1.6, vShore);
    outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.2, 1.32, 1.08), shallow * 0.45);
    outgoingLight = mix(outgoingLight, sky * 0.78, clamp(0.06 + 0.5 * fr, 0.0, 0.5));
    ${W15 ? `{ vec3 vW = normalize(cameraPosition - vWW), rW = reflect(-vW, wNrm), sW = normalize(uSunW); float up = smoothstep(-0.02, 0.07, sW.y), sd = max(dot(rW, sW), 0.0);
      outgoingLight += vec3(1.0, 0.86, 0.8) * (pow(sd, 120.0) * 0.8 + pow(sd, 14.0) * 0.1) * up;
      float nr = 1.0 - smoothstep(0.2, 2.6, vBld); if (nr > 0.0) { float wv = 0.55 + 0.45 * sin((vWW.x + vWW.z) * 2.3 + wG.x * 40.0 + wG.y * 40.0);
        outgoingLight = mix(outgoingLight, vec3(0.5, 0.2, 0.16) * (0.45 + 0.55 * dot(sky, vec3(0.33))), nr * nr * wv * (0.16 + 0.22 * fr)); } }` : ''}
    float foam = (1.0 - smoothstep(0.0, 0.16, vShore)) * (0.5 + 0.5 * sin(vShore * 40.0 - uTime * 1.8)) + wRing * 0.8;
    outgoingLight = mix(outgoingLight, sky * 1.05 + vec3(0.05), clamp(foam, 0.0, 1.0) * 0.26); }
  #include <opaque_fragment>`); };
    mat.customProgramCacheKey = () => 'temple-water-v' + (W15 ? 2 : 1);
    const mesh = new G.Mesh(geo, mat); mesh.name = 'temple-pond-water'; mesh.receiveShadow = true; mesh.castShadow = false;
    const ripOf = []; let tPrev = performance.now();
    mesh.onBeforeRender = () => { const now = performance.now(); U.uTime.value = (now / 1000) % 1000;
      // 池に入っている人・追手（足が水面より下）。動いているほど強い波紋。
      const list = [], P = game.c, Z = game.Jt || [];
      for (const a of [P, ...Z]) { if (!a || !a.pos || a.dead) continue; const y = a.pos.y; if ((y > HW - 0.05 && !(a === P && window.skyPondSkim?.active)) || y < FLOOR - 0.5) continue; const e = a.pos.x + MAP.origin.e, n = MAP.origin.n - a.pos.z; if (!water(e, n)) continue;
        const sp = a.vel ? Math.hypot(a.vel.x, a.vel.z) : 0; list.push([a.pos.x, a.pos.z, 0.35 + 0.65 * Math.min(1, sp / 5)]); if (list.length >= 8) break; }
      const R4 = U.uRip.value; for (let i = 0; i < 8; i++) { const q = list[i]; if (q) { R4[i * 4] = q[0]; R4[i * 4 + 1] = q[1]; R4[i * 4 + 2] = q[2]; R4[i * 4 + 3] = i * 1.7; } else R4[i * 4 + 2] = 0; } tPrev = now; };
    game.ue.add(mesh);
    // 睡蓮：岸ぎわ（岸から 0.3〜0.9 m）の 4 か所に葉の群れ（切れ込みのある円）と小さな桃色の花。頂点の色で 1 回の描画。
    const lp = [], ln = [], lc = [], hsh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    const put = (x, y, z, c) => { lp.push(x, y, z); ln.push(0, 1, 0); lc.push(...c); };
    const seeds = []; for (let i = 0; i < 400 && seeds.length < (L15 ? 9 : 5); i++) { const e = E0 + hsh(i, 1) * (E1 - E0), n = N0 + hsh(i, 2) * (N1 - N0), d = shore(e, n); if (water(e, n) && d > 0.35 && d < 0.8 && seeds.every(([a, b]) => Math.hypot(a - e, b - n) > (L15 ? 3.2 : 5))) seeds.push([e, n]); }
    let leaves = 0;
    for (const [se, sn] of seeds) for (let k = 0; k < 9; k++) { const a = hsh(k, se) * 6.283, rr = 0.15 + hsh(k, sn) * 0.75, e = se + Math.cos(a) * rr, n = sn + Math.sin(a) * rr, d = shore(e, n); if (!water(e, n) || d < 0.25 || d > 1.0) continue;
      const R = 0.2 + 0.14 * hsh(k + 3, se), notch = hsh(k, 7) * 6.283, h = HW + 0.012 + 0.003 * k, col = hsh(k, 9) < 0.5 ? [0.22, 0.36, 0.18] : [0.28, 0.42, 0.2], [cx, cy, cz] = T.at(e, n, h);
      for (let m = 0; m < 12; m++) { const a0 = notch + 0.35 + m / 12 * (6.283 - 0.7), a1 = notch + 0.35 + (m + 1) / 12 * (6.283 - 0.7), [x0, , z0] = T.at(e + Math.cos(a0) * R, n + Math.sin(a0) * R, h), [x1, , z1] = T.at(e + Math.cos(a1) * R, n + Math.sin(a1) * R, h);
        put(cx, cy, cz, col); put(x0, cy, z0, col); put(x1, cy, z1, col); }
      leaves++;
      if (hsh(k, 11) < 0.3) { const pink = [0.86, 0.55, 0.62], white = [0.95, 0.88, 0.86]; for (let m = 0; m < 6; m++) { const a0 = m / 6 * 6.283, a1 = a0 + 0.5, r2 = 0.09; const [x0, , z0] = T.at(e + Math.cos(a0) * r2, n + Math.sin(a0) * r2, h), [x1, , z1] = T.at(e + Math.cos(a1) * r2, n + Math.sin(a1) * r2, h);
          put(cx, cy + 0.02, cz, white); put(x0, cy + 0.09, z0, pink); put(x1, cy + 0.09, z1, pink); put(cx, cy + 0.02, cz, white); put(x1, cy + 0.09, z1, pink); put(x0, cy + 0.09, z0, pink); } } }
    if (lp.length) { const g2 = new G.BufferGeometry(); g2.setAttribute('position', new G.Float32Attribute(new Float32Array(lp), 3)); g2.setAttribute('normal', new G.Float32Attribute(new Float32Array(ln), 3)); g2.setAttribute('color', new G.Float32Attribute(new Float32Array(lc), 3));
      const lm = new G.Standard({ vertexColors: true, roughness: 0.8, side: 2 }); const m2 = new G.Mesh(g2, lm); m2.name = 'temple-pond-lotus'; m2.castShadow = m2.receiveShadow = false; game.ue.add(m2); }
    const inWater = pos => !!pos && pos.y < HW - 0.05 && pos.y > FLOOR - 0.5 && water(pos.x + MAP.origin.e, MAP.origin.n - pos.z);
    return { cells, leaves, level: HW, inWater };
  }

  // ── (5b) 12/26 滑滝の水（見た目だけ。docs/TEMPLE_GIMMICKS_2026-12-26.md）：奥の院の石垣から湧いて、三段目の床 → 岩の坂 → （fall：滝口から幕になって落ちる）→ 北東の庭 → 遣水へ落ちる帯。1 メッシュ・不透明・時計で流れる。
  function cascade() {
    const G = game.Geom, T = window.SKY_TEMPLE, K = (MAP.footprint || []).find(f => f.what === '滑滝'); if (!K || !G || !G.BufferGeometry || TV.has('nowater')) return null;
    const line = e => K.h0 + (K.h1 - K.h0) * (e - K.e0) / (K.e1 - K.e0), P = [[K.spring - 0.04, K.h1 + 1.25], [K.spring - 0.06, K.h1 + 0.03], [K.e1, K.h1 + 0.03], [K.e0, line(K.e0) + 0.035], ...(K.fall ? [[K.e0 - 0.2, K.h0 - 0.16], [K.e0 - 0.36, K.h0 - 0.9], [K.e0 - 0.5, 0.2]] : []), [K.e0 - (K.fall ? 0.7 : 0.25), 0.025], [K.out, 0.025], [K.out - 0.12, -0.1], [K.out - 0.2, -1.3]];
    const pos = [], fl = [], idx = []; let s = 0; const m = 6, [n0, n1] = K.flow, cn = (n0 + n1) / 2, hw = (n1 - n0) / 2; const pts = [];
    for (let i = 0; i < P.length; i++) { if (i) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(a[0] - b[0], a[1] - b[1]), k = Math.max(1, Math.round(L / 1.2)); for (let j = 1; j <= k; j++) pts.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, s + L * j / k]); s += L; } else pts.push([...P[0], 0]); }
    for (const [e, h, d] of pts) for (let j = 0; j <= m; j++) { const v = j / m * 2 - 1, wob = 1 + 0.1 * Math.sin(d * 1.3 + (v > 0 ? 1 : 4)), w = (d < 1.3 ? 0.45 : 1) * wob; const [x, y, z] = T.at(e, cn + v * hw * w, h); pos.push(x, y, z); fl.push(d, v); }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    const geo = new G.BufferGeometry(); geo.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); geo.setAttribute('aFlow', new G.Float32Attribute(new Float32Array(fl), 2)); geo.setIndex(idx); geo.computeVertexNormals?.(); geo.computeBoundingSphere?.();
    const U = { uTime: { value: 0 } }, mat = new G.Standard({ color: 0x46565a, roughness: 0.3, side: 2 });
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aFlow; varying vec2 vFlow;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uTime; varying vec2 vFlow;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
  { float d = vFlow.x - uTime * 5.0, v = vFlow.y, f = 0.0;   // 細長い筋が 3 種類の速さで流れ下る
    f += smoothstep(0.55, 1.0, sin(v * 9.0 + sin(d * 0.9) * 0.9) * 0.5 + 0.5) * (0.55 + 0.45 * sin(d * 2.3 + v * 5.0));
    f += smoothstep(0.7, 1.0, sin(v * 17.0 + 2.0 + sin(d * 0.6 + 1.7) * 1.4) * 0.5 + 0.5) * (0.5 + 0.5 * sin(d * 3.7 - v * 9.0)) * 0.7;
    float edge = smoothstep(0.72, 1.0, abs(v)) * (0.6 + 0.4 * sin(d * 4.1 + v * 3.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.76, 0.76), clamp((f * 0.6 + edge * 0.45) * (0.6 + 0.4 * sin(d * 0.8 + sin(v * 4.0) * 1.6)), 0.0, 0.8)); }`); };
    mat.customProgramCacheKey = () => 'temple-cascade-v1';
    const mesh = new G.Mesh(geo, mat); mesh.name = 'temple-cascade'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.onBeforeRender = () => { U.uTime.value = (performance.now() / 1000) % 1000; }; game.ue.add(mesh);
    return { length: s };
  }

  // ── (6) 12/06 池の中の足音（合成・音声ファイルなし）：足が水の中にある間は、足音を水をはねる音に替える。
  //   人：走る足音（Tt.step）→ ちゃぷっ。着地（Tt.land）→ ざぶん（体の声は残す）。追手：足音（Tt.zstep）→ ちゃぷっ（音量・左右・間隔はゲームが渡す値のまま。足音は追手の位置の手がかり）。
  //   ほかのファイル（voice-sfx.js）が後から足音を包んでも、いちばん外側に付け直す。?waterSfx=0 で無し。
  function waterSteps(water) {
    if (!water || !water.inWater || Q.get('waterSfx') === '0') return null;
    const st = { splash: 0, zsplash: 0, land: 0 }, last = new WeakMap(); let mine = {};
    const play = (gain, pan, big) => { const ut = game.Ut, ctx = ut && ut.ctx; if (!ctx || !ut.master || !ut.noise || ctx.state !== 'running') return;
      try { const t = ctx.currentTime, out = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = Math.max(-1, Math.min(1, pan || 0)); out.connect(p); p.connect(ut.master); } else out.connect(ut.master);
        const len = big ? 0.75 : 0.22, r = 0.8 + Math.random() * 0.45;
        const n = ctx.createBufferSource(); n.buffer = ut.noise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime((big ? 900 : 1500) * r, t); bp.frequency.exponentialRampToValueAtTime((big ? 500 : 900) * r, t + len); bp.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(1e-4, t + len);
        n.connect(bp).connect(g).connect(out); n.start(t, Math.random() * Math.max(0, ut.noise.duration - 1)); n.stop(t + len + 0.05);
        const f = ctx.createBufferSource(); f.buffer = ut.noise; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200; const fg = ctx.createGain(); // しぶきの細かい粒
        fg.gain.setValueAtTime(1e-4, t + 0.02); fg.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.04); fg.gain.exponentialRampToValueAtTime(1e-4, t + len * 0.8);
        f.connect(hp).connect(fg).connect(out); f.start(t + 0.02, Math.random() * Math.max(0, ut.noise.duration - 1)); f.stop(t + len);
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime((big ? 170 : 280) * r, t); o.frequency.exponentialRampToValueAtTime((big ? 70 : 120) * r, t + (big ? 0.18 : 0.07)); // ぽちゃっ（低い水の音）
        const og = ctx.createGain(); og.gain.setValueAtTime(1e-4, t); og.gain.exponentialRampToValueAtTime(gain * (big ? 0.9 : 0.5), t + 0.006); og.gain.exponentialRampToValueAtTime(1e-4, t + (big ? 0.25 : 0.09));
        o.connect(og).connect(out); o.start(t); o.stop(t + 0.3); } catch { /* 音は無くても遊べる */ } };
    const install = () => { const T = game.Tt; if (!T) return;
      if (T.step && T.step !== mine.step) { const prev = T.step; mine.step = T.step = function (n, ...a) { if (water.inWater(game.c && game.c.pos)) { st.splash++; return play(0.1 + 0.2 * Math.min(1, n || 0), 0, false); } return prev.call(this, n, ...a); }; }
      if (T.land && T.land !== mine.land) { const prev = T.land; mine.land = T.land = function (n, ...a) { if (water.inWater(game.c && game.c.pos)) { st.land++; play(0.3 + 0.4 * Math.min(1, n || 0), 0, true); } return prev.call(this, n, ...a); }; }
      if (T.zstep && T.zstep !== mine.zstep) { const prev = T.zstep; mine.zstep = T.zstep = function (n, pan, ...a) {
        // 足音を鳴らした追手を探す（足の位相がこの時に半歩進んだ 1 体）
        let who = null; for (const z of game.Jt || []) { if (!z || z.dead || z.stepPh == null) continue; const k = Math.floor(z.stepPh / Math.PI); if (last.get(z) !== k) { last.set(z, k); if (!who) who = z; } }
        if (who && water.inWater(who.pos)) { st.zsplash++; return play(Math.min(0.6, (n || 0) * 1.5), pan, false); } return prev.call(this, n, pan, ...a); }; } };
    install(); setInterval(install, 1000);
    st.splashSkim = () => play(.62, 0, true);
    return st;
  }

  // ── (7) 12/06 屋根の上の足もと：当たりは瓦の「段」（箱の階段）、見た目は斜めの瓦なので、屋根の上で足が瓦に 0.15〜0.2 m 埋まったり浮いたりして見えた。
  //   人と追手の「見た目の体」だけを、足の下に描かれた瓦の面（瓦・棟瓦の上向きの三角形）の高さへ寄せる（±0.3 m まで・なめらかに）。
  //   位置・当たり・カメラ・経路は動かさない（描く直前に体を動かし、描いた後に戻す）。?tv=polish11 で前、?roofFeet=0 で無し。
  function roofFeet() {
    if (TV.has('polish11') || Q.get('roofFeet') === '0') return null;
    const C = 1, cells = new Map(), key = (i, j) => i * 100003 + j; let tris = 0;
    game.ue.updateMatrixWorld(true);
    game.ue.traverse(o => { if (!o.isMesh || !/^temple-dress-(roof|ridge)$/.test(o.name || '')) return; const p = o.geometry.attributes.position, m = o.matrixWorld.elements, idx = o.geometry.index, n3 = idx ? idx.count : p.count;
      const P = i => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
      for (let t = 0; t < n3; t += 3) { const a = P(idx ? idx.getX(t) : t), b = P(idx ? idx.getX(t + 1) : t + 1), c = P(idx ? idx.getX(t + 2) : t + 2);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
        if (Math.abs(ny / l) < 0.35) continue; tris++; const T = [a, b, c];
        for (let i = Math.floor(Math.min(a[0], b[0], c[0]) / C); i <= Math.floor(Math.max(a[0], b[0], c[0]) / C); i++) for (let j = Math.floor(Math.min(a[2], b[2], c[2]) / C); j <= Math.floor(Math.max(a[2], b[2], c[2]) / C); j++) { const k = key(i, j); (cells.get(k) || cells.set(k, []).get(k)).push(T); } } });
    // (x, z) で、y0 ±0.32 m の中にある瓦の面のいちばん高い所
    const heightAt = (x, z, y0) => { const L = cells.get(key(Math.floor(x / C), Math.floor(z / C))); if (!L) return null; let best = null;
      for (const [a, b, c] of L) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
        const w0 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, w1 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue; const y = w0 * a[1] + w1 * b[1] + w2 * c[1]; if (y > y0 - 0.32 && y < y0 + 0.32 && (best == null || y > best)) best = y; }
      return best; };
    const off = new WeakMap(), st = { tris, shifted: 0, maxOff: 0 }; let human = null, last = performance.now(), applied = [];
    const findHuman = () => { if (human && human.parent) return human; human = null; game.ue.traverse(o => { if (!human && o.name === 'Unity challenge human') human = o; }); return human; };
    const scene = game.ue, prevB = scene.onBeforeRender, prevA = scene.onAfterRender;
    scene.onBeforeRender = function (...a) { if (prevB) prevB.apply(this, a);
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; applied = [];
      const list = [[game.c, findHuman()]]; for (const z of game.Jt || []) if (z && z.m && z.m.root && !z.dead) list.push([z, z.m.root]);
      for (const [who, root] of list) { if (!who || !who.pos || !root || !root.visible) continue;
        let want = 0; if (who.onGround) { const y = heightAt(who.pos.x, who.pos.z, who.pos.y); if (y != null) want = Math.max(-0.3, Math.min(0.3, y - who.pos.y)); }
        let cur = off.get(who) || 0; cur += (want - cur) * Math.min(1, dt * 16); if (Math.abs(cur) < 0.004 && want === 0) cur = 0; off.set(who, cur);
        if (cur) { root.position.y += cur; root.updateMatrixWorld(true); applied.push([root, cur]); st.shifted++; st.maxOff = Math.max(st.maxOff, Math.abs(cur)); } } };
    scene.onAfterRender = function (...a) { for (const [root, cur] of applied) root.position.y -= cur; applied = []; if (prevA) prevA.apply(this, a); };
    st.heightAt = heightAt; st.offOf = who => off.get(who) || 0; return st;
  }

  // 12/05：五重塔の木の大階段（3 本）と登廊（東僧房 → 五重塔の三層。ホームの絵でいちばん目立つ木の階段）を古材の灰褐色に（明るい素木で仮設の足場に見えた）。周りの瓦・石より明るいままにして経路として見分けられるように。
  //   流れごとに 1 つの材質（中心線を模様に渡すため）。形・当たりは同じ。
  function agedStairs() {
    const G = game.Geom, flights = new Map(), out = { flights: 0, steps: 0 }; if (!G || !G.Standard) return out;
    for (const b of game.jn || []) { const m = /^(stair-pagoda-[1-9]|noboriro)-\d+$/.exec(b.temple || ''); if (m && b.templeKind === 'wood' && b.mesh) { if (!flights.has(m[1])) flights.set(m[1], []); flights.get(m[1]).push(b); } }
    for (const [, bs] of flights) {
      const zAcross = (bs[0].maxZ - bs[0].minZ) < (bs[0].maxX - bs[0].minX) ? 0 : 1; // 段の奥行きが短い軸 = 上る向き。横切るのは残りの軸
      const lo = Math.max(...bs.map(b => zAcross ? b.minZ : b.minX)), hi = Math.min(...bs.map(b => zAcross ? b.maxZ : b.maxX));
      const mat = new G.Standard({ color: 0x8c7a62, roughness: 0.95 }); mat.userData.pgStair = { x: zAcross, y: (lo + hi) / 2, z: (hi - lo) / 2, isVector3: true };
      for (const b of bs) { b.mesh.traverse(o => { if (o.isMesh) o.material = mat; }); b.templeAged = true; out.steps++; }
      out.flights++;
    }
    return out;
  }
  // 12/05（A6）：白い粒（mood.js の Dust motes）を寺では半分に・床から 3 m より下は消す・夜明けで消す。低い所の白い点が雪やごみに見えた。
  //   mood.js の 1 メッシュのまま（描く数と透明度と頂点の式を足すだけ）。旧市街・渓谷は変えない。?tv=motes で前。
  function thinMotes(tries = 0) {
    const M = window.skyMotes; if (!M || !M.mesh) { if (tries < 600) requestAnimationFrame(() => thinMotes(tries + 1)); return; }
    const mesh = M.mesh, mat = mesh.material, geo = mesh.geometry; geo.setDrawRange(0, Math.floor(M.count / 2) * 6);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r);
      sh.vertexShader = sh.vertexShader.replace('vTwinkle *= smoothstep(30., 8., depth)', 'vTwinkle *= smoothstep(1.5, 3.5, uCam.y + local.y); vTwinkle *= smoothstep(30., 8., depth)'); };
    const pk = mat.customProgramCacheKey && mat.customProgramCacheKey.bind(mat); mat.customProgramCacheKey = () => (pk ? pk() : '') + '|templeMotes'; mat.needsUpdate = true;
    const prevR = mesh.onBeforeRender;
    mesh.onBeforeRender = function (...a) { if (prevR) prevR.apply(this, a); const c = window.skyDawnClock, p = c && c.progress ? c.progress() : 0, k = Math.min(1, Math.max(0, (p - 0.55) / 0.4)); mat.opacity = 1 - k * k * (3 - 2 * k); };
    api.motes = { drawn: Math.floor(M.count / 2) };
  }
  if (SURF && !TV.has('motes')) thinMotes();
  if (SURF) { try { api.stairs = agedStairs(); } catch (e) { console.warn('temple stairs skipped', e); } }
  if (Q.get('texture') !== '0') api.textures = patchTextures();
  if (SURF) { try { api.patterns = patchPatterns(); } catch (e) { console.warn('temple patterns skipped', e); } try { api.contact = contactBand(); } catch (e) { console.warn('temple contact skipped', e); } try { api.zipPosts = zipPosts(); } catch (e) { console.warn('temple zip posts skipped', e); } try { api.cascade = cascade(); } catch (e) { console.warn('temple cascade skipped', e); } if (!LOOK10) try { api.water = pondWater(); api.waterSteps = waterSteps(api.water); } catch (e) { console.warn('temple water skipped', e); } try { api.roofFeet = roofFeet(); } catch (e) { console.warn('temple roof feet skipped', e); } }
  if (Q.get('ambient') !== '0') api.ambient = startAmbient();
  // 12/14：寺の夜の空を深い藍に（旧市街の夜の値は青紫で、ノーマルの開始（p 0.18）では朝焼けと混ざって薄紫に明るく見えた）。夜明けの値（END）は同じ＝着く絵は変わらない。
  //   dawn-clock.js の PRE（このページの中だけの値）を書き換えるだけ。空と霧の色で、光（太陽・環境光・露出）には触らない。?tv=look14 で前。
  //   skyEase 3：空と霧の色だけ、夜の進み p を p³ で進める（色の混ぜは光の量で線形なので、p 0.18 でも朝焼けが 18% 混ざって明るかった）。日の出まで深く、そのあと一気に明ける。
  if (LOOK14 && !TV.has('nodawn')) { let n = 0; const t = setInterval(() => { const c = window.skyDawnClock; if (c && c.pre) { Object.assign(c.pre, { haze: 0x4b5794, skyMid: 0x293268, skyTop: 0x0a1030, skyLow: 0x282d54, skyEase: 3 }); api.nightSky = true; clearInterval(t); } else if (++n > 600) clearInterval(t); }, 100); }
  api.night = LOOK14 ? { of: nightOf, now: () => NIGHT.value } : null;
})();

// 風（見た目と音をひとつの仕組みにする、2026-11-13）。
//   見た目: 画面に貼りついた放射状の縞（CSS）は弱め、代わりに「世界の側を流れる風の筋」を出す。
//           カメラの前方・周辺に細い筋の粒を置き、実際の速度ベクトルの向きに流す（走る＝後ろへ、落下＝上へ、スイング＝弧に沿って）。
//           粒は画面の中央を避け（プレイヤーと足場が見える）、長さ・太さ・間隔はばらつく。1メッシュ・約30粒。
//   音:     突風（ランダム。スイングでは掴んだとき・最下点・離したときに必ず）を、見た目の粒の密度と風音の音量・周波数に同時に流す。
//           風音は3層: 中域の風（既存）＋低域のうなり＋高域の笛（速いときだけ、突風で左右に抜ける）。
//   どちらも速さを変えない。止まっていれば無音・無表示。?windFx=0 で従来どおり。
(() => {
  const sky = window.__skyInternals, game = window.__game;
  if (!sky || !game || window.skyWind) return;
  const params = new URLSearchParams(location.search), enabled = params.get('windFx') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const { c, z } = sky, camera = sky.Se, { Mesh, BufferGeometry, Float32Attribute, Basic, Vector3 } = sky.Geom;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));

  // ---- 風の強さと突風 ----
  const GUST = { attack: .3, decay: 1.1 };
  let level = 0, gust = 0, gustPeak = 0, gustAge = 99, gustPan = 0, gustTimer = 2.5, speedNow = 0;
  let wasRiding = false, lastSign = 0, forced = null, auto = true; // forced: 検査用に突風を固定する。auto: ランダムな突風（検査で切る）
  function triggerGust(power = 1) { gustPeak = clamp(power, .2, 1); gustAge = 0; gustPan = (Math.random() * 2 - 1) * .7; }

  // ---- 見た目: 風の筋（カメラ座標。-z が前、x 右、y 上） ----
  // 2026-12-05 「チープに見える」の直し。前は1本＝塗りつぶしの三角形（先が太く尾が尖る楔）で、
  //   不透明度が一様・縁がくっきり・霧とトーンマップで灰色にくすみ・壁の手前にも重なって（depthTest なし）「画面に貼った破片」に見えた。
  //   今: 1本＝細い帯（四角）。横方向は縁をぼかし（テクスチャ）、尾へ向かって消える（頂点ごとの透明度）。
  //       色は白のまま（霧・トーンマップを受けない）。壁の向こうの筋は隠れる（depthTest あり）＝世界の中を流れて見える。
  //       幅は約3〜5px（540pの画面）。3分の1は短い「ちり」（ほぼ点）で、奥行きの違う粒が流れる。速さで本数と濃さが上がる（走りで薄く数本、滑り・落下・ロープで多く）。
  //   ふつうの走りの画面の水色の縞と体の横の帯（dash-boost.js）も、この筋に置き換えた（DASH 中だけ残す）。
  //   画面の放射状の縞（CSS の #speedlines）は消す（cssScale 0）。?windFx=0 で前の縞に戻る。?windLook=old で前の楔の筋。
  const oldLook = params.get('windLook') === 'old';
  const N = reduced ? 14 : 30, VERTS = oldLook ? 3 : 6;
  const positions = new Float32Array(N * VERTS * 3), geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32Attribute(positions, 3)); geometry.setDrawRange(0, 0);
  let colors = null, material;
  if (oldLook) material = new Basic({ color: 0xe4f2ff, transparent: true, opacity: .45, depthWrite: false, depthTest: false, side: 2 });
  else {
    const uvs = new Float32Array(N * 12); colors = new Float32Array(N * 24).fill(1);
    for (let i = 0; i < N; i++) uvs.set([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1], i * 12); // 頭の左・右、尾の左、尾の左・頭の右・尾の右
    geometry.setAttribute('uv', new Float32Attribute(uvs, 2)); geometry.setAttribute('color', new Float32Attribute(colors, 4));
    const tex = document.createElement('canvas'); tex.width = 16; tex.height = 64; const g2 = tex.getContext('2d'), img = g2.createImageData(16, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 16; x++) {
      const u = (x + .5) / 16 - .5, v = (y + .5) / 64, across = 1 - smooth(.14, .5, Math.abs(u)), along = smooth(0, .06, v), k = (y * 16 + x) * 4; // 尾へ消えるのは頂点の透明度（頭→尾で直線的に0）
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * across * along);
    }
    g2.putImageData(img, 0, 0); const map = new sky.Geom.CanvasTexture(tex); map.flipY = false; map.generateMipmaps = false; map.minFilter = 1006; // 細い帯でミップが平均して消えないように（LinearFilter）
    material = new Basic({ color: 0xffffff, map, vertexColors: true, transparent: true, depthWrite: false, depthTest: true, side: 2, fog: false, toneMapped: false });
  }
  const mesh = new Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 998; mesh.visible = false; mesh.name = 'Wind streaks';
  const particles = Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, z: -5, age: 9, life: 1, size: 1, mote: !oldLook && i % 3 === 2 }));
  const vel = new Vector3(), inverse = camera.quaternion.clone();
  if (enabled) camera.add(mesh);
  const halfHeight = d => d * Math.tan((camera.fov || 70) * Math.PI / 360);
  function spawn(p) {
    // 新しい筋は壁・床に隠れる（depthTest）ので、床に埋まりやすい画面の下半分を減らし（半分を上へ）、少し手前（2.2〜9 m）に出す。
    const d = oldLook ? 2.5 + Math.random() * 10 : 2.2 + Math.random() * 6.8, h = halfHeight(d), w = h * (camera.aspect || 1.78), r = .46 + Math.random() * .8; // 中央を避ける
    let a = Math.random() * Math.PI * 2; if (!oldLook && Math.sin(a) < -.2 && Math.random() < .5) a = -a;
    p.x = Math.cos(a) * r * w; p.y = Math.sin(a) * r * h; p.z = -d; p.age = 0; p.life = .4 + Math.random() * .4; p.size = .6 + Math.random() * .9;
  }
  for (const p of particles) { spawn(p); p.age = Math.random() * p.life; }
  let shown = 0;
  const hide = () => { mesh.visible = false; geometry.setDrawRange(0, 0); shown = 0; };
  function drawParticles(dt, vis) {
    const amount = clamp(vis), active = oldLook ? Math.round(N * smooth(.04, 1, vis)) : (amount < .03 ? 0 : Math.max(Math.round(N * clamp(amount * 1.1)), amount > .12 ? 6 : 0));
    if (!enabled || active === 0 || speedNow < 3) return hide();
    inverse.copy(camera.quaternion); (inverse.invert || inverse.inverse).call(inverse);
    vel.set(c.vel.x, c.vel.y, c.vel.z).applyQuaternion(inverse);
    const s = vel.length(); if (s < 1) return hide();
    const dx = vel.x / s, dy = vel.y / s, dz = vel.z / s, baseLength = oldLook ? clamp(s * .26, 1.6, 6) : clamp(s * .2, 1.2, 4.8);
    const strength = Math.min(1, ((reduced ? .45 : .58) + .35 * amount + .2 * gust));
    let at = 0, ac = 0, count = 0;
    for (let i = 0; i < active; i++) {
      const p = particles[i]; p.age += dt;
      if (p.age >= p.life) spawn(p); else { p.x -= vel.x * dt; p.y -= vel.y * dt; p.z -= vel.z * dt; } // 世界は速度と逆へ流れる
      if (p.z > -.6) { spawn(p); continue; }
      const env = Math.sin(Math.PI * p.age / p.life), dist = Math.hypot(p.x, p.y, p.z);
      // 筋の幅の向き: 速度方向と視線の外積（画面上でほぼ一定の太さ）。
      let px = dy * p.z - dz * p.y, py = dz * p.x - dx * p.z, pz = dx * p.y - dy * p.x; const pl = Math.hypot(px, py, pz) || 1;
      if (oldLook) {
        const len = baseLength * p.size * env, wid = dist * .0065 * (.7 + .5 * p.size) / pl; px *= wid; py *= wid; pz *= wid;
        positions[at++] = p.x + px; positions[at++] = p.y + py; positions[at++] = p.z + pz;
        positions[at++] = p.x - px; positions[at++] = p.y - py; positions[at++] = p.z - pz;
        positions[at++] = p.x + dx * len; positions[at++] = p.y + dy * len; positions[at++] = p.z + dz * len; count++; continue;
      }
      const len = p.mote ? .06 + .05 * p.size + s * .01 : baseLength * p.size * (.55 + .45 * env);
      const wid = dist * (p.mote ? .0065 : .0038) * (.75 + .4 * p.size) / pl, tw = .45; // 尾は頭の半分弱の幅
      const hx = px * wid, hy = py * wid, hz = pz * wid, ex = p.x + dx * len, ey = p.y + dy * len, ez = p.z + dz * len;
      const v = [p.x - hx, p.y - hy, p.z - hz, p.x + hx, p.y + hy, p.z + hz, ex - hx * tw, ey - hy * tw, ez - hz * tw,
        ex - hx * tw, ey - hy * tw, ez - hz * tw, p.x + hx, p.y + hy, p.z + hz, ex + hx * tw, ey + hy * tw, ez + hz * tw];
      positions.set(v, at); at += 18;
      const alpha = strength * env * (p.mote ? .9 : 1) * smooth(.6, 2.4, -p.z); // カメラのすぐ前の粒は薄く（大きく横切る線を目立たせない）
      for (let k = 0; k < 6; k++) { colors[ac + 3] = k === 2 || k === 3 || k === 5 ? 0 : alpha; ac += 4; } // 頭（0,1,4）は濃く、尾（2,3,5）は0
      count++;
    }
    geometry.attributes.position.needsUpdate = true; geometry.setDrawRange(0, at / 3);
    if (oldLook) material.opacity = (reduced ? .3 : .45) + .2 * clamp(vis); else geometry.attributes.color.needsUpdate = true;
    mesh.visible = at > 0; shown = count;
  }

  // ---- 毎フレーム ----
  function frame(dt) {
    const playing = sky.modeRef() === 'play' && !z.over;
    speedNow = playing ? Math.hypot(c.vel.x, c.vel.y * .7, c.vel.z) : 0;
    // スイング: 掴んだとき・最下点・離したときに、決まって突風を起こす（音と筋が同時に強まる）。
    const rope = window.skyRopeSwing, st = rope?.state?.() || null;
    if (st && !wasRiding) { triggerGust(.9); lastSign = Math.sign(st.th); }
    else if (st && Math.sign(st.th) !== lastSign && Math.abs(st.th) > .02) { triggerGust(1); lastSign = Math.sign(st.th); }
    else if (!st && wasRiding) triggerGust(.8);
    wasRiding = !!st;
    const target = playing ? (oldLook ? smooth(5.2, 15, speedNow) : clamp((speedNow - 4.8) / 9)) : 0; // 新: 走り6 m/s≈0.13（薄い筋が6本ほど）、滑り9.5≈0.52、13.8で最大。歩き4.6では出ない
    level = ease(level, target, dt, target > level ? 4 : 2.2);
    gustAge += dt;
    const env = gustAge < GUST.attack ? smooth(0, GUST.attack, gustAge) : Math.exp(-(gustAge - GUST.attack) / GUST.decay);
    gust = forced !== null ? forced : gustPeak * env;
    if (auto && playing && speedNow > 4.5) { // ふだんのランダムな突風（速いほど頻繁）
      gustTimer -= dt;
      if (gustTimer <= 0) { triggerGust(.45 + Math.random() * .55); gustTimer = (2.2 + Math.random() * 3.6) / (1 + level); }
    }
    drawParticles(dt, level + .35 * gust * smooth(4, 10, speedNow));
  }

  // ---- 音: 低域のうなり＋高域の笛を、既存の風（Ut.wind の手前）に足す ----
  let layers = null;
  function ensureLayers(Ut) {
    if (layers || !Ut.ctx || !Ut.wind) return layers;
    const ctx = Ut.ctx, sr = ctx.sampleRate, length = Math.floor(sr * 5), buffer = ctx.createBuffer(1, length, sr), data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; // ピンクノイズ（Paul Kellet）
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1; b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
      b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
    }
    const fade = Math.floor(sr * .4); // ループの継ぎ目を消す（末尾を頭へ重ねる）
    for (let i = 0; i < fade; i++) { const t = i / fade; data[i] = data[i] * t + data[length - fade + i] * (1 - t); }
    const loopEnd = (length - fade) / sr;
    const source = (rate) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopEnd = loopEnd; s.playbackRate.value = rate; return s; };
    const rumble = source(.5), rumbleFilter = ctx.createBiquadFilter(), rumbleGain = ctx.createGain();
    rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 170; rumbleFilter.Q.value = .6; rumbleGain.gain.value = 0;
    rumble.connect(rumbleFilter); rumbleFilter.connect(rumbleGain); rumbleGain.connect(Ut.wind); rumble.start();
    const whistle = source(1.25), whistleFilter = ctx.createBiquadFilter(), whistleGain = ctx.createGain(), pan = ctx.createStereoPanner?.() || null;
    whistleFilter.type = 'bandpass'; whistleFilter.frequency.value = 1800; whistleFilter.Q.value = 5; whistleGain.gain.value = 0;
    whistle.connect(whistleFilter); whistleFilter.connect(whistleGain); if (pan) { whistleGain.connect(pan); pan.connect(Ut.wind); } else whistleGain.connect(Ut.wind); whistle.start(Math.random() * 3);
    layers = { rumbleGain, rumbleFilter, whistleGain, whistleFilter, pan, wander: 0, wanderT: 0 };
    return layers;
  }
  const GAINS = { rumble: .62, whistle: .3 };
  function audio(Ut, speed, air, play) {
    if (!enabled || !Ut.ctx) return;
    const L = ensureLayers(Ut); if (!L) return;
    const t = Ut.ctx.currentTime, e = clamp((speed - 2) / 6, 0, 1.6), fast = smooth(.55, 1.35, e);
    L.wanderT -= 1 / 60; if (L.wanderT <= 0) { L.wander = (Math.random() * 2 - 1) * 260; L.wanderT = .3 + Math.random() * .5; }
    Ut.windF.frequency.setTargetAtTime(240 + e * 620 + gust * 320 + (air ? 220 : 0), t, .2);
    L.rumbleGain.gain.setTargetAtTime(play ? GAINS.rumble * (.9 + .25 * gust) : 0, t, .25);
    L.rumbleFilter.frequency.setTargetAtTime(130 + 90 * clamp(e, 0, 1.2) + 90 * gust, t, .3);
    L.whistleGain.gain.setTargetAtTime(play ? GAINS.whistle * fast * (.2 + .8 * gust) : 0, t, .12);
    L.whistleFilter.frequency.setTargetAtTime(1500 + 900 * clamp(e, 0, 1.4) + 700 * gust + L.wander, t, .15);
    L.pan?.pan.setTargetAtTime(gustPan * gust, t, .2);
  }

  window.skyWind = { frame, audio, triggerGust,
    get gain() { return enabled ? 1 + .12 * gust * smooth(3, 9, speedNow) : 1; }, // cv() の風音量に掛ける
    get cssScale() { return enabled ? (oldLook ? .4 : 0) : 1; },                     // 画面の縞（CSS）の倍率。新しい筋では消す（12/05）
    get state() { return { level, gust, shown, enabled, particles: N, speed: speedNow, layers: !!layers, look: oldLook ? 'old' : 'soft', verts: VERTS }; },
    get nodes() { return layers; }, get mesh() { return mesh; }, get positions() { return positions; }, get colors() { return colors; },
    set randomGusts(v) { auto = !!v; }, set forceGust(v) { forced = v; gust = v ?? gust; }, set level(v) { level = v; } };
  // 12/24：消してある縞（#speedlines。画面の 1.44 倍の面にマスクを掛けた層）は、透明のまま回り続けて毎コマのスタイル計算を起こしていたので、置かない。
  if (enabled && !oldLook) { const lines = document.getElementById('speedlines'); if (lines) lines.style.display = 'none'; }
  document.body.dataset.skyWindReady = 'true';
})();

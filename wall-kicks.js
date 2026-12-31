// 今ある壁を 1 回だけ蹴る道（旧市街・寺、2026-12-28、docs/WALL_KICKS_2026-12-28.md）。同日から既定（本人「公開して」）。?kicks=0 で前（遊びの決まりを変えるので rule-flags.js の RULE）。
// 本人「壁ジャンプしたパルクール他の箇所にもできそうだよね？既に壁がある区間とか工夫できそう」「壁走り蹴りは一回あれば十分」。
//   壁・足場は 1 つも足さない。場所は下の SPOTS の表だけで増やせる：輪が出たらジャンプ → 壁へ飛んで駆け上がる → もう 1 回押すと、壁を 1 回蹴って着く → （続きがあれば）もう 1 回で次の床へ。
//   * 線は先に決めてある（始めの位置だけ、今いる所から）。壁に引っかからない線を tools/wall-kicks/clear.cjs で確かめる。
//   * 前の技の間に押しておけば、着いた瞬間に次が出る。蹴らなければ、壁を離れて下へ落ちる（今までの壁走りと同じ）。
//   * 技の間は噛まれない（line-moves.js と同じ）。同じ場所は AGAIN 秒に 1 回（回り続けるだけで逃げ切れないように。測った数字は設計書）。
//   * どの壁でも走れるようにはしない。大半（地面 → 屋根の近道）は、測って外した（設計書 2 章）。
(root => {
  const PI = Math.PI, TURN = PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), turn = (a, b, t) => a + near(a, b) * t;
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // zone [x0, z0, x1, z1, y]：輪が出る床（2 か所以上なら並べる）。bar：その鉄棒を離したら、床に降りずに壁へ（after：その鉄棒から床に着いたら、向きを問わず続けられる）。
  // land：after の鉄棒を離したら、まっすぐ 1 歩で壁へ向かえる所に着く（まかせると 2 m 行き過ぎて、来た方へ振り返る形になった）。
  // n：壁の外向き。on → off：壁に足が着く点 → 蹴る点（人の足の位置）。kick：着く点・秒・style（front 前へ 1 回転／back 壁を向いたまま後ろへ 1 回転）。
  // fall：蹴らなかったとき、走ってきた向きに流れる速さ（負なら戻る）。
  // foot [x0, z0, x1, z1, 低い床, 高い床]：帯の根もと（12/29、設計書 10 章）。実プレイの押しは、輪の出る床ではなく、見えている帯の根もとに集まっていて、何も出なかった。?kickFoot=0 で前。
  // slide：根もとより先で押した人は、その分だけ先から駆け上がる（m。戻らせない）
  // leap：続き。edge まで走って、to へ飛ぶ。roll：着いてから前転で進む先（dive：縁でふつうに跳ぶだけ＝窓を破る所・丸まる形・着地の前転は、今ある window-dive.js のまま。数字は横の速さ）
  const EVEN = !/[?&]kickEven=0(&|$)/.test(root.location?.search || '');   // 12/31（設計書 15 章）：始め方を、どの壁でもそろえる。?kickEven=0 で前
  const SPOTS = Object.freeze({
    town: {
      // lean：鉄棒からは、離すときにこの向き（壁のある側）へ倒している時だけ壁の技（12/29、設計書 11 章）。まっすぐ・ほかの向きなら、ふつうの鉄棒
      alley: { name: '西の路地', lean: [0, -1], zone: [[-17.6, 13.1, -14.2, 17.7, 4.2], [-16, 11.3, -14.45, 13.1, 4.2]], after: 'oldtown-south-corner-bar', land: [-15.1, 4.2, 16.2], n: [-1, 0], on: [-14.34, 5.3, 10.1], off: [-14.34, 7.1, 7.2], run: .46, foot: [-16.2, 10.6, -14.1, 11.2, 4.1, 4.3] /* 北側（z 11.3〜13）は建物の入口なので、入る人のジャンプは取らない */, kick: { to: [-18, 8.2, 7], T: .72, style: 'front' } /* 棟の上。z 5.5 にはフックの輪が下がっていて、体が重なった */,
        leap: { edge: [-19.3, 7.46, 6.2], to: [-25.6, 6.4, 3.6], T: .84, roll: [-28.1, 6.4, 2.7] } },
      tower: { name: '東の塔の裏', lean: [1, 0], bar: 'oldtown-east-pillar-bar', n: [-1, 0], on: [39.66, 9.1, -8.7], off: [39.66, 11.5, -11.4], run: .44, foot: [37.7, -11.6, 39.9, -9.1, 7.3, 7.5], slide: 1.2, kick: { to: [36.4, 11.4, -19.7], T: 1.04, style: 'front', speed: 3 } /* 北の縁まで 3 m。走ったままだと落ちる */,
        leap: { edge: [31.8, 11.4, -19.5], to: [29.4, 7.4, -19.5], T: .78, roll: [27.3, 7.4, -19.5] } },
      // into：壁へ向かって倒している時だけ（12/29、設計書 9 章）。同じ壁に、横へ走る帯（リング西壁）が重なっていて、同じジャンプでどちらが出るか分からなかった。沿って倒していれば、今までの横走り。flex：帯の始まりより奥から押しても、その分だけ奥から駆け上がる
      window: { name: '窓', into: true, flex: -1.7, zone: [-17, -7.9, -14.25, 2.5, 0], n: [-1, 0], on: [-14.34, 1.4, -5.9], off: [-14.34, 4.5, -8.5], run: .56, grace: .35 /* 走り切ってから蹴れる秒（12/31 からはほかの壁も同じ）。実プレイの蹴り 5 回のうち 2 回が、0.02・0.18 秒遅いだけで出ていなかった（12/30、設計書 13 章） */, fall: -3.4 /* 蹴らなければ、来た方の路地へ落ちる（北へ流すと、z −8 から先の空きへ落ちた） */, kick: { to: [-18.7, 4.2, -12], T: .8, style: 'back' },
        leap: { edge: [-17.75, 4.2, -12], to: [-12, 4, -12], dive: 6.4 } },
      // 奈落の上を横に走り抜ける 3 か所（同日その 2、設計書 8 章）。hump：走る間の弧の高さ。miss：蹴らなければ、ふつうに壁を離れて着く所（奈落には落ちない。速さは落ちる）
      bridge: { again: 90, side: .08, corner: true /* 壁の面より内側から出るほど、出だしは樽から離れ、終わりは角の外を回る */, name: '橋の北の壁', zone: [[12.6, -7.1, 14.32, -4.6, 8], [10.7, -5.6, 12.6, -4.6, 8], [7.4, -5.2, 10.7, -4.6, 8]] /* 床の縁で止まった人（体の中心は縁から 0.3 m 外）まで入れる。北の家・谷も同じ（12/29） */, n: [0, -1], on: [17.9, 9.2, -6.34], off: [23.2, 9.95, -6.34], run: .8, grace: .2, foot: [EVEN ? 13.2 : 14.9 /* 屋上の範囲（x 14.3 まで）との間の 0.6 m では、どちらにも入らず、押すと奈落へ落ちた */, -8.9, 18.9, -6.7, EVEN ? 7.6 : 8.2, 9.5], facing: [18.8, -8.9, 21.3, -6.7, 9.2, 10.1] /* 帯はここにも見えている。坂を上り下りする人のジャンプは取らない＝壁へ倒している・立ち止まっている時だけ */, slide: EVEN ? 3.2 : .9, hump: .3, kick: { to: [26.9, 7.4, -15.2], T: 1.1, style: 'front', speed: 6 }, miss: { to: [24.6, 10.65, -8], T: .5 } },
      north: { again: 90, side: .08, name: '北の家の壁', zone: [21.2, -24.9, 25.6 /* ここより東からだと、線が家の角に掛かる */, -22.45, 0], n: [-1, 0], on: [25.66, 1.2, -19.5], off: [25.66, .9, -14.2], run: .74, least: .5 /* 手前から蹴ると、間の家に当たる */, hump: .45, kick: { to: [17.4, -3.5, -10.4], T: 1.04, style: 'hop', speed: 6 }, miss: { to: [17.9, -2.1, -13.9], T: 1.0 } },
      valley: { again: 90, side: .08, name: '谷の壁', zone: [14.7, -12.2, 18.72, -6.7, -3.5], n: [0, -1], on: [20.3, -2.3, -6.34], off: [27.1, -.5, -6.34], run: .94, foot: [16.4, -9.6, 18.6, -6, -3.6, -3.4], hump: .2, kick: { to: [35.62, 0, -7.7], T: .98, style: 'front', speed: 6, head: [0, 1] /* 着いたら東の広場へ。北へ向けると、後ろのカメラが橋の壁に詰まった */ }, miss: { to: [35, 0, -7.4], T: .95 } },
      // 同じ帯を、東から西へ（12/30、設計書 14 章、?valleyBack=0 で無し）：青緑の帯は東の縁からも見えるのに、逆からは走れず、跳んだ人は必ず奈落へ落ちていた（公開後の実プレイ 13 本のうち 2 本が落ち、1 本はそこで負け）
      valleyBack: { again: 90, side: .08, twin: 'valley', go: [-1, 0, .82] /* 西へ走る・倒す人は、壁から 35° それていても（ここから西へ跳べば必ず奈落。縁に沿って北の角まで流された人も） */, gate: [29.3, -6] /* 南の戸口へ入っていく向きの人には出さない */, name: '谷の壁（西向き）', zone: [28.45, -8.75, 33.2, -6.28 /* 壁に体が付いた人（−6.32）まで。戸口の中は、出だしで戸口の角に掛かる */, 0], n: [0, -1], on: [26.9, -.55, -6.34], off: [20.4, -2.05, -6.34], run: .9, foot: [28.4, -7.5, 29.3 /* ここより東は、南へ抜ける戸口 */, -5.9, -.2, .2], hump: .4, kick: { to: [16, -3.5, -10.6], T: .95, style: 'hop', speed: 6, head: [0, 1] /* 着いたら、広場へ上がる石段へ */ }, miss: { to: [17.6, -3.5, -7.4], T: .6 } },
    },
    temple: {
      cliff: { name: '東の崖', zone: EVEN ? [[49, -18.9, 56.4, -14.75, 4.6], [49, -21.4, 56.4, -18.7, 6.9]] /* 縁で止まった人（縁から 0.3 m 外）まで。旧市街の壁と同じ（12/31） */ : [[49, -18.9, 56.4, -15.2, 4.6], [49, -21.4, 56.4, -19.1, 6.9]], n: [-1, 0], on: [56.56, 5.9, -10.5], off: [56.56, 8.3, -6.8], run: .54, kick: { to: [50.2, 5.35, -4.4], T: .86, style: 'front', speed: 4 },
        leap: { edge: [49.95, 5.5, -1.1], to: [49.95, 5.5, 4], T: .74, roll: [49.95, 5.5, 6.4] } },
    },
  });
  // 谷くぐり（12/29、docs/VALLEY_2026-12-29.md。同日から既定（本人「既定にして」）、?valley=0 で前）：橋の北の壁 → 北の通り → 北の家の壁 → 谷の壁 → 東の町で折り返し → 橋の壁を 2 回登る → 滑り台 → 大飛び。
  //   上の表の 3 か所に続きを足し、新しい壁 2 つを加える。link：着いた後（前の技の間に押しても）続けて出る次の壁。linked：前の技から続けて来た人だけに出す（単独で出すと、地面 → 屋根の近道になる）。
  //   leap.face：着いてから向き直る先（次の壁）。plant：前転せず、足をついて向き直る秒。dive：着いたら、そのまま滑り台へ飛び込める
  const VALLEY = Object.freeze({
    bridge: { zone: [[12.6, -7.1, 14.32, -4.6, 8], [7.4, -5.5, 12.6, -4.6, 8], [7.4, -7, 9.4, -5.5, 8]] /* 樽（11.5, −6.5）の手前の奥側と、東の縁で止まった人（x 14.2）にも出す。前の範囲では、斜めに来た人が間に合わず、縁で止まると何も出なかった */, link: 'north', leap: { edge: [26.8, 7.4, -20.1], to: [21.9, 0, -23.2], T: 1.02, roll: [21.6, 0, -24.1], face: [4.1, 4.6], speed: 1.5 } },   // 着く所は、ジップの柱（24, −24）と外周の壁（x 23 から東）を避けて西へ寄せた（設計の 24.4 では、柱が人の前に立ち、カメラが壁に詰まった）
    north: { link: 'valley', kick: { to: [17.4, -3.5, -10.4], T: 1.04, style: 'hop', speed: 6, head: [.58, .81] } },
    valley: { link: 'bridgeEnd', leap: { edge: [37.6, 0, -1], to: [38.7, 2.72, 2.2], T: .66, plant: .16, face: [-3.36, -4.7], speed: 1 } },
    bridgeEnd: { tower: true, again: 120 /* 東の町で折り返して塔へ戻るのは 1 ランに 1 回。90 秒だと、登る道と交互に回るだけの走者がノーマルで 32 回中 22 回、2 分持った */, linked: true, link: 'bridgeBack', side: .6 /* 頭の上の階段をよけて、外へふくらむ */, name: '橋の東の端の壁', see: [.3, .95], n: [1, 0], on: [35.34, 4.3, -2.5], off: [35.34, 6.7, -5.5], run: .46, zone: [37.4, .9, 39.5, 3.2, 2.5], kick: { to: [38, 7.4, -10], T: .8, style: 'front', speed: 1, head: [-.69, .72] }, miss: { to: [37.4, 0, -4.6], T: .95 } },
    bridgeBack: { again: 120, linked: true, dive: true, name: '橋の北の壁（西向き）', see: [1, .1], n: [0, -1], on: [34.5, 8.8, -6.34], off: [31.5, 11.2, -6.34], run: .46, grace: .2, zone: [36.6, -13.8, 39.2, -9.6, 7.4], kick: { to: [28.6, 11.7, -8], T: .62, style: 'front', speed: 7, head: [-1, 0] }, miss: { to: [35, 0, -7.4], T: 1.1 } },
  });
  // 壁に付いてからの押しは、その場で蹴る（12/31、設計書 15 章、?kickNow=0 で前＝どこで押しても、走り切るまで蹴らなかった）。横へ走る帯（wall-jump-spots.js）は押した瞬間に蹴れるのに、こちらの壁だけ 0.3〜0.9 秒待たされ、
  //   実プレイでは、蹴るまでに 2〜9 回押し直していた。壁に付く前の押しは、今までどおり走り切ってから。
  //   LEAST：壁に付いてから蹴れるまでの秒（跳ぶための連打で、付いた瞬間に離れない）。場所ごとの least：それより手前だと、間の壁に当たる所（tools/wall-kicks/early.cjs）。
  //   FAST・LONG：手前から蹴ると遠いので、その分だけ長く飛ぶ。速さは元の 1.1 倍・秒は元の 1.25 倍まで（超える間は、そこまで走ってから蹴る）
  //   LATE：走り切ってから蹴れる秒。前は窓だけ .35 で、ほかは .2 だった。grace がある所は、それより遅いと壁の角に当たる
  const NOW = !/[?&]kickNow=0(&|$)/.test(root.location?.search || ''), LEAST = .3, FAST = 1.1, LONG = 1.25, LATE = NOW ? .35 : .2;
  const FOOT = !/[?&]kickFoot=0(&|$)/.test(root.location?.search || '');
  // 蹴って着いた後、次に跳び移る縁へ走っている間は、輪を消さない（12/30、設計書 13 章、?kickHold=0 で前＝着いて 0.6 秒で消えた）。縁まで 4.6〜7 m ある所（塔の裏・橋・谷）は 0.6 秒では着かず、
  //   縁で押した人（人はそこで押す）が、ただのジャンプになっていた。実プレイ：蹴って着いた後の押し 11 回のうち 5 回・そのうち 1 回は、着く屋根を飛び越えて奈落へ
  const HOLD = !/[?&]kickHold=0(&|$)/.test(root.location?.search || ''), REACH = 1.6;
  // 着いて止まっている人（指を離している）からは、輪を取り上げない（12/30 夜、docs/VALLEY_2026-12-29.md 8 章、?lineFree=0 で前。つながる道・南回りと同じ切り替え）。本人の実機：橋の壁を蹴って着いた屋根で 0.4 秒止まり、輪が 0.6 秒で消えて、10 秒さまよった
  //   STAY：止まっている間、輪を残す秒。動き出したら、今までの締め切り。HEAD：橋の壁を蹴って着いたら、跳ぶ縁（北）を向く（前は左の階段を向いていて、前へ倒すと階段の屋根へ行ってしまった）
  const FREE = !/[?&]lineFree=0(&|$)/.test(root.location?.search || ''), STAY = 2.5, ASTRAY = FREE ? .5 : .3, HEAD = [-.25, -.97], VIA = [-.845, -.534] /* 先にこちらを向いてから。まっすぐ縁へ向けると、カメラが逆に回って、ジップの柱が人の前を横切った */, RAMP = Object.freeze({ x0: 19, x1: 31, y: 14.4, x: 40, z: -8, grade: .246 });
  // 蹴って着くまでの秒：走り切った所からは表の K.T。手前から蹴ると遠い分だけ長い
  const far = (K, p) => Math.hypot(K.to[0] - p[0], K.to[2] - p[2]), flight = (spot, p) => { const K = spot.kick; return NOW ? Math.max(K.T, far(K, p) / (far(K, spot.off) / K.T * FAST)) : K.T; };
  // 今の所から蹴ってよいか（壁に付いてから t 秒）
  const canKick = (spot, p, t) => NOW && t >= (spot.least || LEAST) && flight(spot, p) <= spot.kick.T * LONG;
  // 技の線：at(t) → [x, y, z]
  function plan(spot, id, from, g = 20, air = false) {
    if (id === 'wall' && spot.slide && FOOT) { const dx = spot.off[0] - spot.on[0], dz = spot.off[2] - spot.on[2], l = Math.hypot(dx, dz) || 1, s = clamp(((from.x - spot.on[0]) * dx + (from.z - spot.on[2]) * dz) / l, 0, spot.slide); if (s > 0) spot = { ...spot, on: [spot.on[0] + dx / l * s, EVEN && s > 1.3 ? mix(spot.on[1], spot.off[1], (s - 1.3) / l) : spot.on[1], spot.on[2] + dz / l * s], run: EVEN && s > 1.3 ? Math.max(.42, spot.run * (1 - s / l)) : spot.run }; }
    const p = [from.x, from.y, from.z], [nx, nz] = spot.n, along = [spot.off[0] - spot.on[0], spot.off[2] - spot.on[2]], al = Math.hypot(...along) || 1, dir = [along[0] / al, along[1] / al], run = Math.atan2(...dir);
    if (id === 'wall') { const side = spot.side ?? .35, inner = spot.corner ? Math.max(0, (spot.on[0] - p[0]) * nx + (spot.on[2] - p[2]) * nz) : 0, d = Math.hypot(spot.on[0] - p[0], spot.on[2] - p[2]), T0 = Math.max(.36, d / 9.2), a = arc(p, spot.on, T0, g), T1 = T0 + spot.run, hold = HOLD ? spot.grace || LATE : .2, T2 = T1 + hold, T = T2 + .46, away = spot.fall ?? 1.2, r = u => [mix(spot.on[0], spot.off[0], u), mix(spot.on[1], spot.off[1], 1 - (1 - u) ** 1.35) + (spot.hump || 0) * 4 * u * (1 - u), mix(spot.on[2], spot.off[2], u)];
      const fly = Math.atan2(spot.on[0] - p[0], spot.on[2] - p[2]), [sa, sn] = spot.see || [.59, .81] /* see：[走る向き, 壁の向き] の混ぜ方。後ろに床・坂がある壁だけ変える */, see = Math.atan2(dir[0] * sa - nx * sn, dir[1] * sa - nz * sn);   // 駆け上がる間は、壁の外の斜め後ろから見る（カメラが壁に入らない）
      return { id, T, T0, T1, T2, stop: spot.miss ? T2 : T, at: t => { if (t < T0) { const q = a(t), u = t / T0, o = spot.zone ? (side - .75 * inner) * 4 * u * (1 - u) + 1.85 * inner * 3.375 * u * u * (1 - u) : 0; q[0] += nx * o; q[2] += nz * o; return q; }   /* 壁ぎわから出ても、戸口の柱に肩が当たらないよう、少し外へふくらむ */ if (t < T1) return r((t - T0) / spot.run); const h = Math.min(hold, t - T1), f = Math.max(0, t - T2); return [spot.off[0] + dir[0] * (.8 * h + away * f) + nx * 2.8 * f, spot.off[1] - 2.2 * h * h - .88 * f - 10 * f * f, spot.off[2] + dir[1] * (.8 * h + away * f) + nz * 2.8 * f]; }   /* 蹴らなければ、壁から離れて 2.5 m 落ちるまで、この線のまま。すぐ放すと、上の縁をつかんで中央屋上へ直に上がれた（12/07 にはしごごと外した近道） */, yaw: t => turn(fly, run, smooth(T0 * .45, T0, t)), look: () => see, out: [nx * 2.8 + dir[0] * away, -10, nz * 2.8 + dir[1] * away] }; }
    if (id === 'land') { const T = Math.max(.45, Math.hypot(spot.land[0] - p[0], spot.land[2] - p[2]) / 8.8), a = arc(p, spot.land, T, g), go = Math.atan2(spot.land[0] - p[0], spot.land[2] - p[2]), to = Math.atan2(spot.on[0] - spot.land[0], spot.on[2] - spot.land[2]);
      return { id, T, at: t => a(Math.min(t, T)), yaw: t => turn(go, to, .45 * smooth(T * .55, T, t)), look: t => t < T * .35 ? null : turn(go, to, .7), land: true, speed: 5, out: [Math.sin(go), Math.cos(go)] }; }
    if (id === 'miss') { const M = spot.miss, a = arc(p, M.to, M.T, g), go = Math.atan2(M.to[0] - p[0], M.to[2] - p[2]); return { id, T: M.T, at: t => a(Math.min(t, M.T)), yaw: t => turn(run, go, smooth(0, .3, t)), look: t => t < M.T * .2 ? null : go, land: true, speed: 1, out: [Math.sin(go), Math.cos(go)] }; }
    if (id === 'kick') { const K = spot.kick, T = flight(spot, p), a = arc(p, K.to, T, g), go = Math.atan2(K.to[0] - p[0], K.to[2] - p[2]), face = Math.atan2(-nx, -nz), next = K.head ? Math.atan2(...K.head) : spot.leap ? Math.atan2(spot.leap.to[0] - spot.leap.edge[0], spot.leap.to[2] - spot.leap.edge[2]) : go, back = K.style === 'back', v = Math.hypot(K.to[0] - p[0], K.to[2] - p[2]) / T;
      return { id, T, back, at: t => a(Math.min(t, T)), yaw: t => back ? turn(run, face, smooth(0, .16, t)) : turn(run, go, smooth(0, .3, t)), look: t => t < T * .1 ? null : K.via && t < T * .5 ? Math.atan2(...K.via) : next, land: true, speed: back ? 0 : K.speed || Math.min(6, v), out: K.speed ? [Math.sin(next), Math.cos(next)] : [Math.sin(go), Math.cos(go)] }; }
    if (id === 'leap' && spot.leap.dive) { const L = spot.leap, r = Math.hypot(L.edge[0] - p[0], L.edge[2] - p[2]), T = Math.max(.06, r / 7), go = Math.atan2(L.to[0] - L.edge[0], L.to[2] - L.edge[2]);
      return { id, T, T0: T, T1: T, dive: true, at: t => [0, 1, 2].map(i => mix(p[i], L.edge[i], Math.min(1, t / T))), yaw: () => go, look: () => go, out: [Math.sin(go) * L.dive, 7.2, Math.cos(go) * L.dive] }; }
    if (id === 'leap') { const L = spot.leap, r = Math.hypot(L.edge[0] - p[0], L.edge[2] - p[2]), T0 = air ? 0 : Math.max(.06, r / 7), fly = air ? L.T * clamp(Math.hypot(L.to[0] - p[0], L.to[2] - p[2]) / Math.hypot(L.to[0] - L.edge[0], L.to[2] - L.edge[2]), .7, 1.1) : L.T /* 縁を出た直後の宙：引き戻さず、そこから */, a = arc(air ? p : L.edge, L.to, fly, g), T1 = T0 + fly, rollT = L.roll ? .42 : L.plant || 0, face = L.face ? Math.atan2(...L.face) : null, go = Math.atan2(L.to[0] - L.edge[0], L.to[2] - L.edge[2]);
      return { id, T: T1 + rollT, T0, T1, at: t => t < T0 ? [mix(p[0], L.edge[0], t / T0), mix(p[1], L.edge[1], t / T0), mix(p[2], L.edge[2], t / T0)] : t < T1 ? a(t - T0) : L.roll ? [mix(L.to[0], L.roll[0], (t - T1) / rollT), L.to[1], mix(L.to[2], L.roll[2], (t - T1) / rollT)] : [...L.to], yaw: face == null ? () => go : t => turn(go, face, smooth(L.roll ? T1 + .2 : T1, T1 + rollT, t)), look: face == null ? () => go : t => t < T1 - .12 ? go : face, land: true, speed: L.speed ?? 6, out: face == null ? [Math.sin(go), Math.cos(go)] : [Math.sin(face), Math.cos(face)] }; }
    return null;
  }
  const REST = new URLSearchParams(root.location?.search || '').get('wallAgain') || 'keep', SOON = 2.5;   // SOON：蹴って着くまで（この間の押しで、元の壁へ戻さない）
  const AGAIN = 45, api = { SPOTS, VALLEY, plan, AGAIN, canKick };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const temple = !!root.SKY_TEMPLE_MAP, q = root.location?.search || '', on = new URLSearchParams(q).get('kicks') !== '0' && !(root.SKY_CANYON_MAP && !temple) && !(temple ? /no(gim|isles|south)/ : /[?&](line|roofs)=0(&|$)/).test(q);   // 前の町・前の寺では出さない
  root.SKY_WALL_KICKS = Object.freeze({ on }); if (!on) return;
  const VALLEY_ON = !temple && new URLSearchParams(q).get('valley') !== '0', BACK = new URLSearchParams(q).get('valleyBack') !== '0', LIST = (() => { const out = { ...SPOTS[temple ? 'temple' : 'town'] }; if (VALLEY_ON) for (const k in VALLEY) out[k] = { ...out[k], ...VALLEY[k] }; if (!BACK) delete out.valleyBack; if (VALLEY_ON && FREE) out.bridge = { ...out.bridge, kick: { ...out.bridge.kick, head: HEAD, via: VIA } }; return out; })(), S = root.skyWallKicks = { ...api, on, list: LIST, valley: VALLEY_ON, active: null, queued: null, ready: false, guarding: false, last: {}, stats: {} };
  for (const k in LIST) S.stats[k] = { land: 0, wall: 0, kick: 0, leap: 0, miss: 0 };
  const I = () => root.__skyInternals, now = () => I()?.z.t ?? 0;
  S.free = FREE; S.loose = false;   // 壁へ倒さずに離した直後：カメラが今の棒の枠の中を通って黒くなるので、すぐ前を描かない（line-moves.js の lens。宙の 0.7 秒だけ）
  let prevT = 0, chain = null, idle = 0, held = null, speedAt = null, finish = null, through = null, into = 0, missed = -99;   // missed：蹴らずに離れた時刻。into：滑り台へ飛び込むまでの歩数。chain：[場所, 前の技]
  // tower：登る道（line-moves.js）と同じ、東の塔へ戻る道。持ち時間 90 秒を分け合う（別々だと、登る道 → 谷くぐりの順に回るだけの走者がノーマルで 36 回中 19 回、2 分持った。設計書 7 章）
  const tower = () => root.skyTownLine?.climb, spent = k => VALLEY_ON && REST !== 'all' && !!LIST[k].tower && now() - (tower()?.top ?? -1e9) < 90;
  const pause = k => REST === '0' || REST !== 'all' && LIST[k].linked ? LIST[k].again || AGAIN : SOON; S.pause = pause;   // 同じ壁は、着いたらまた使える（12/31、本人「同じ壁は使えてもいい」）
  S.barred = k => spent(k) || now() - (S.last[k] ?? -1e9) < pause(k);   // again：3 つ続けて回れる橋・北の家・谷は 90 秒（45 秒だと、一周し続ける走者が技なしより持った）
  // 縁を出た直後（0.3 秒。走るだけの跳びの出始めも）は、床にいるのと同じに受ける：奈落の手前は、輪が出てから縁までが短い
  const lip = c => !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -5 && (c.airT ?? 1) < .3;
  // 壁へ向かって倒しているか（同じ壁に横走りの帯がある所の使い分け）。?wallAim=0 で前（向きを見ない）
  const AIMED = new URLSearchParams(q).get('wallAim') !== '0'; S.aimed = AIMED; S.into = L => { const w = root.skyTownLine?.stick; if (w || !EVEN) return !!w && -(w[0] * L.n[0] + w[1] * L.n[1]) > .6;
    const c = I()?.c; return !!c && Math.hypot(c.vel.x, c.vel.z) < 1.5 && Math.abs((c.pos.x - L.on[0]) * L.n[0] + (c.pos.z - L.on[2]) * L.n[1]) < 1.6 && Math.sin(c.yaw) * L.n[0] + Math.cos(c.yaw) * L.n[1] > .7; };   // 倒していない人は、壁のすぐ前で、壁を向いて立ち止まっていれば駆け上がる（ほかの壁の根もとと同じ。12/31）
  // 鉄棒：壁の側へ倒しているか。?barLean=0 で前（どの向きで離しても壁へ運んだ）
  const LEAN = new URLSearchParams(q).get('barLean') !== '0'; S.leans = (L, d) => { if (!LEAN || !L.lean || root.skyFirstLap?.riding) return true; const w = root.skyTownLine?.stick; if (!w) return false;
    const along = L.lean[0] * d[0] + L.lean[1] * d[1], x = L.lean[0] - d[0] * along, z = L.lean[1] - d[1] * along; return (w[0] * x + w[1] * z) / Math.hypot(x, z) > .35; };   // 棒の振れる向きから、壁の側へ 20° より多く。方角で見ると、棒が壁の側へ傾いている東の塔では、まっすぐ前でも壁へ運んだ
  // 'up'＝今押せば駆け上がる・'along'＝今押せば横へ走る・null＝壁のそばにいない（印の濃さが読む）
  Object.defineProperty(S, 'choice', { get: () => { const c = I()?.c, L = LIST.window; if (!AIMED || !L?.into || !c || S.active) return null; const Z = L.zone; if (c.pos.x < Z[0] - 1.5 || c.pos.x > Z[2] + .5 || c.pos.z < Z[1] - 1 || c.pos.z > Z[3] + 2 || c.pos.y > 2.6 || !root.skyTownLine?.stick && !(EVEN && S.into(L))) return null; return S.into(L) && !S.barred('window') ? 'up' : 'along'; } });
  const wide = (L, Z) => AIMED || !L.into ? Z : [Z[0], -5, Z[2], Z[3], Z[4]];   // 前の範囲
  const from = (L, c) => { if (!AIMED || !L.flex) return L; const d = clamp(c.pos.z - 1 - L.on[2], L.flex, 0); if (d > -.05) return L; const z = L.on[2] + d; return { ...L, on: [L.on[0], L.on[1], z], off: [L.off[0], L.off[1], Math.min(L.off[2], z - 1.3)] }; };
  const zones = L => !L.zone ? [] : Array.isArray(L.zone[0]) ? L.zone : [L.zone];
  const press = () => root.skyGapAuto?.pressing?.();
  // この歩に倒している向き（12/30）。press は「倒し切って 0.1 秒」たつまで読めず、体が壁に付いて滑っている間は壁に沿う速さしか残らない＝戸口へ倒している人を、西へ走る人と読み違えた
  let hold = null; const lead = c => { const m = hold ? Math.hypot(hold.fwdIn, hold.strIn) : 0; return m > .3 ? { x: (-Math.sin(c.yaw) * hold.fwdIn + Math.cos(c.yaw) * hold.strIn) / m, z: (-Math.cos(c.yaw) * hold.fwdIn - Math.sin(c.yaw) * hold.strIn) / m } : press(); };
  const heading = c => { const v = Math.hypot(c.vel.x, c.vel.z); return lead(c) || (v > 2.5 ? { x: c.vel.x / v, z: c.vel.z / v } : null); };   // 倒している向き。倒していなければ走っている向き
  const along = (c, G) => { const w = heading(c); return !!G && !!w && w.x * G[0] + w.z * G[1] > G[2]; };
  // そのまま走ると、壁の戸口（x が G[0] より東・面は z = G[1]）へ入るか（12/30 の見直し：戸口へ走り込む人の押し 217 回のうち 70 回が、谷の向こうへ運ばれていた）
  const enters = (c, G) => { const w = G && heading(c); return !!w && w.z > .02 && c.pos.x + w.x * (G[1] - c.pos.z) / w.z >= G[0]; };
  const toward = (c, p, least) => { const x = p[0] - c.pos.x, z = p[2] - c.pos.z, l = Math.hypot(x, z) || 1, v = Math.hypot(c.vel.x, c.vel.z); if (v > 2.5 && (c.vel.x * x + c.vel.z * z) / l > least * v) return true; const w = EVEN ? lead(c) : press(); return !!w && (w.x * x + w.z * z) / l > .8; };   // 倒している向きも見る（12/29）：床の縁に沿って流されている間は、壁へ倒していても、走っている向きは横になる
  // 跳び移る縁と同じ棚の上にいる（先へ跳んで別の床に降りた人を、縁まで引いて行かない）
  const shelf = (c, E) => Math.abs(c.pos.y - E.edge[1]) < (c.onGround ? 1 : 1.6) && Math.hypot(E.edge[0] - c.pos.x, E.edge[2] - c.pos.z) < 8 && (c.pos.x - E.edge[0]) * (E.to[0] - E.edge[0]) + (c.pos.z - E.edge[2]) * (E.to[2] - E.edge[2]) < 2.2 * Math.hypot(E.to[0] - E.edge[0], E.to[2] - E.edge[2]);
  // 跳び移る方へ動いているか（12/30）。床：倒している向き（倒していなければ走っている向き）が、着く床から 70° より外れている人・縁の点まで 2.2 m より遠くて、そこから離れる向きの人には出さない＝隣の屋根へ行く人・逆へ走る人を引き戻さない。止まっている人には出す。
  //   宙：もう着く床の方（60° 以内）へ飛んでいて、9 m/s より速くならない所だけ（反対の縁から中央屋上へ跳んだ人が、13 m 引き戻されていた）
  const bound = (c, E) => { const at = p => { const x = p[0] - c.pos.x, z = p[2] - c.pos.z, l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l, l }; }, to = at(E.to), v = Math.hypot(c.vel.x, c.vel.z);
    if (!c.onGround) return to.l < 9 * 1.1 * E.T && (v < 1 || c.vel.x * to.x + c.vel.z * to.z > .5 * v);
    const w = press() || (v > 2.5 ? { x: c.vel.x / v, z: c.vel.z / v } : null); const e = at(E.edge), dx = E.to[0] - E.edge[0], dz = E.to[2] - E.edge[2], go = w && w.x * to.x + w.z * to.z > .34; return !w || (e.l < 2.2 ? go || w.x * dx + w.z * dz > .34 * Math.hypot(dx, dz) /* 縁のそば：跳ぶ線の向きに倒していればよい（橋の北の縁は、着く床が斜め横にある） */ : go && w.x * e.x + w.z * e.z > -.17); };
  // 縁までまっすぐ走れるか（柱・壁の角が間にある間は、まだ出さない・間に床の切れ目があれば、もう別の屋根にいる）。縁を出た後の宙からは、着く床まで体が通るか。1 歩に 1 回だけ調べる
  //   床は体の幅で見る：縁に沿って走る人・縁で止まった人は、体の中心が床の外にいる（中心の 1 点で見たら、橋で前へ倒したままの人の輪が 0.27 秒で消えた）。高さは足もとから 1 歩ずつたどる（0.5 m より高い段の先は、別の棚）
  const WIDE = [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3], [.3, .3], [-.3, .3], [.3, -.3], [-.3, -.3]];
  const under = (x, z, h) => { for (const [a, b] of WIDE) { let best = null; for (const y of root.__game.st(x + a, z + b)) if (y < h + .5 && y > h - 1 && !(Math.abs(y - h) >= Math.abs(best - h) && best != null)) best = y; if (best != null) return best; } return null; };
  let seen = { key: '' }; const way = (c, k) => { const key = k + now() + c.onGround; if (seen.key === key) return seen.ok; const g = I(), E = LIST[k].leap.edge, run = c.onGround, p = plan(LIST[k], 'leap', c.pos, g.U.gravity, !run); let ok = true, h = c.pos.y;
    for (let u = .04; ok && u < (run ? p.T0 : p.T1) - .03; u += .05) { const q = p.at(u); if (!run) { ok = g.oe(q[0], q[1] + .06, q[2], .28, 1.1); continue; } if (Math.hypot(E[0] - q[0], E[2] - q[2]) >= .5) { h = under(q[0], q[2], h); ok = h != null; } ok &&= g.oe(q[0], Math.max(c.pos.y, q[1]) + .45, q[2], .24, 1); }
    ok &&= !run || Math.abs(h - E[1]) < .7; seen = { key, ok }; return ok; };
  // 止まっている：倒していなくて、滑ってもいない
  const still = c => FREE && !lead(c) && Math.hypot(c.vel.x, c.vel.z) < 1.5;
  // 続きの壁（link）へ：着いた屋根から足を踏み外した・跳んだ直後の宙からも、壁まで体が通るなら受ける（本人の実機：瓦から落ちながらの押しが 0.8 秒で捨てられていた）
  const falling = c => FREE && !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -9 && (c.airT ?? 1) < .9;
  let went = { key: '' }; const clear = (c, k) => { const key = k + now(); if (went.key === key) return went.ok; const g = I(), p = plan(LIST[k], 'wall', c.pos, g.U.gravity); let ok = true; for (let t = .04; ok && t < p.T0 - .03; t += .04) { const q = p.at(t); ok = g.oe(q[0], q[1] + .06, q[2], .28, 1.5); } went = { key, ok }; return ok; };
  // 滑り台の坂（飛び込みの続き）：坂の上にいて、西か、どこへも倒していない
  const onRamp = c => { const w = heading(c); return FREE && c.onGround && c.state === 'normal' && c.pos.x > RAMP.x0 && c.pos.x < RAMP.x1 && Math.abs(c.pos.z - RAMP.z) < 1.2 && Math.abs(c.pos.y - (RAMP.y - RAMP.grade * (RAMP.x - c.pos.x))) < .6 && (!w || w.x < -.5); };
  // 蹴って着いた後、跳び移る縁か先の床へ向かっている・縁のそばにいる。0.3 秒続けて外れたら、続きを捨てる（一瞬引いて戻した人からは取り上げない。逆へ動いている間の押しは bound が断る）
  let astray = 0, wait = 0; const nearing = c => { if (chain[1] === 'kick' && LIST[chain[0]].dive) return onRamp(c); const E = HOLD && chain[1] === 'kick' && LIST[chain[0]].leap; if (!E || E.dive || !shelf(c, E)) return false; return Math.hypot(E.edge[0] - c.pos.x, E.edge[2] - c.pos.z) < 2.2 || toward(c, E.edge, .75) || toward(c, E.to, .75); };
  // 帯の根もと：壁を向いている・帯の向きへ走っている・ほぼ止まっている、のどれでも。壁から離れる向き・帯と逆へ走っている人には出さない（通り過ぎるだけの人のジャンプを取らない）。
  // 滑っている人の連打も取らない：橋の根もとの坂は、東の塔の滑り台の途中
  const atFoot = (c, L) => {
    const F = L.foot; const box = B => c.pos.x > B[0] && c.pos.z > B[1] && c.pos.x < B[2] && c.pos.z < B[3] && c.pos.y > B[4] && c.pos.y < B[5], late = EVEN && L.facing && box(L.facing);
    if (!FOOT || !F || !c.onGround || c.state !== 'normal' || root.skyTownLine?.flight || root.skyTownLine?.ride || !(late || box(F))) return false;
    const w = lead(c), v = Math.hypot(c.vel.x, c.vel.z), dx = L.off[0] - L.on[0], dz = L.off[2] - L.on[2], l = Math.hypot(dx, dz) || 1, out = (x, z) => x * L.n[0] + z * L.n[1], go = (x, z) => (x * dx + z * dz) / l;
    if (!w && now() - missed < 2.2) return false;   // 蹴らずに降りた直後の、倒していない押し（蹴るのが遅れた人）：そばの壁の技で、来た縁へ連れ戻さない
    if (late) return w ? out(w.x, w.z) < -.7 : v < 1.5;
    return w ? out(w.x, w.z) < -.3 || go(w.x, w.z) > .6 : v < 2.5 || out(c.vel.x, c.vel.z) / v < .3 && go(c.vel.x, c.vel.z) / v > -.6; };   // 倒していない人は、滑っている速さで見る（止まっていれば出す）
  const barOf = k => { const a = root.skySwing?.active, L = LIST[k]; return a && (a.bar.id === L.bar || a.bar.id === L.after) ? a : null; };
  // 次に出せる技 [場所, 技]
  function next(c) {
    const a = S.active; if (a) { const L = LIST[a.k]; return a.id === 'land' ? a.t > .15 ? [a.k, 'wall'] : null : a.id === 'wall' ? a.t > a.p.T0 * .5 && a.t < a.p.T2 ? [a.k, 'kick'] : null : a.id === 'kick' && L.leap && !dead(a.k) && a.t > a.p.T * .4 ? [a.k, 'leap'] : a.id === 'kick' && L.dive && a.t > a.p.T * .4 ? [a.k, 'dive'] : (a.id === 'kick' && a.t > a.p.T * .4 && !L.leap || a.id === 'leap' && a.t > a.p.T1 - .3) && link(a.k) ? [link(a.k), 'wall'] : null; }
    if (c.state !== 'normal' && c.state !== 'swing' && c.state !== 'slide') return null;
    if (chain?.[1] === 'link' && (c.onGround || lip(c) || falling(c) && clear(c, chain[0]))) return [chain[0], 'wall'];   // 続きの壁が先（渡り廊下には、東の塔の裏の帯の根もともある）
    if (chain?.[1] === 'kick' && LIST[chain[0]].dive && onRamp(c)) return [chain[0], 'dive'];
    for (const k in LIST) { const L = LIST[k]; if (S.barred(k) && !(chain && chain[0] === k) || c.state === 'slide' && !L.miss) continue;   // DASH の輪で滑っていても、横に走る壁へは入れる
      if (L.linked) continue;
      const b = barOf(k); if (b) { if (held?.b === b ? !held.lean : !S.leans(L, b.direction)) continue; return b.want ? L.after ? [k, 'wall'] : null : [k, 'bar']; }
      const kicked = chain && chain[0] === k && chain[1] === 'kick'; if (kicked && L.leap && !dead(k) && (HOLD ? (c.onGround || !L.leap.dive && lip(c)) && shelf(c, L.leap) && bound(c, L.leap) && way(c, k) : c.onGround)) return [k, 'leap'];
      if (HOLD && kicked && (REST !== '0' || S.barred(k))) continue;   // 続きの間に休みを外すのは、跳び移りだけ（同じ壁を 3 秒おきに 30 回まで蹴り直せた）
      if (chain && chain[0] === k && chain[1] === 'bar' && L.after && !c.onGround) return [k, 'wall'];
      if (enters(c, L.gate)) continue;
      if (atFoot(c, L)) return [k, 'wall'];
      const e = L.miss && lip(c) ? 1.8 : 0; if (c.onGround || e) for (const Y of zones(L)) { const Z = wide(L, Y); if (c.pos.x > Z[0] - e && c.pos.z > Z[1] - e && c.pos.x < Z[2] + e && c.pos.z < Z[3] + e && Math.abs(c.pos.y - Z[4]) < (e ? 1.1 : .5) && (chain && chain[0] === k && (chain[1] === 'bar' || chain[1] === 'land') || (AIMED && L.into ? S.into(L) : toward(c, L.on, .75) || along(c, L.go)))) return [k, 'wall']; } }
    return null;
  }
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked || root.skyLineMoves?.active || root.skyAscent?.active) return null; if (!S.active && !S.queued && c.onGround && !chain && root.skyParry?.takes) return null; return next(c); };   // かわしの合図は、床にいて何も押していない時だけ先
  // 続きの壁へ（link）。まだ使えない間は出さない
  const dead = k => { const to = LIST[k].link; return !!to && S.barred(to); };   // 先の壁がまだ使えない間は、そこへ行くだけの跳びも出さない
  const link = k => { const to = LIST[k].link; return to && !S.barred(to) ? to : null; };
  S.linked = k => !!chain && (chain[0] === k || LIST[chain[0]].link === k);   // 今つながっている壁か（wall-marks.js：続けて来た人にだけ濃く見せる）
  const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
  const puff = (c, n, v) => I().ur?.(c.pos.x, c.pos.y + .06, c.pos.z, n, 'dust', v, .6);
  // 同じ壁を TWICE 秒のうちにまた使った人：前にその壁から走って行った先へ、遠い追手を先回りさせる（数は増やさない。camp-rush.js の大きい一周と同じ考え。16 章）
  const OPEN = /^(open|both)$/.test(REST), RUSH = /^(rush|both)$/.test(REST), TWICE = 45; let soft = null, onto = {}, track = null, owed = null, streak = 0, lastRep = -1e9; S.crowds = { reps: 0, sent: 0 };
  function crowd(k) { const t = now(); if (t - (S.last[k] ?? -1e9) < TWICE) { streak = t - lastRep < TWICE ? streak + 1 : 1; lastRep = t; S.crowds.reps++; if (RUSH && onto[k]) owed = { q: onto[k], n: Math.min(root.skyChallenge?.id === 'easy' ? 2 : 4, 1 + streak), until: t + 3 }; } track = { k, t: null }; }
  function crowds(c) { const t = now(), R = root.skyCampRush, g = root.__game; if (S.active || !c.onGround) return;
    if (owed) { if (t < owed.until && t < 110 && R?.loopLandings) { const spots = []; for (const s of R.loopLandings(g.NAV.nodes, g.FIELD, owed.q, c.pos)) { if (spots.length >= owed.n) break; if (spots.every(o => Math.hypot(o.n.x - s.n.x, o.n.z - s.n.z) >= 1.5)) spots.push(s); } S.crowds.sent += spots.length ? R.send(g, spots) || 0 : 0; } owed = null; }
    if (track) { track.t ??= t; if (t - track.t > 2.6) { onto[track.k] = { x: c.pos.x, y: c.pos.y, z: c.pos.z }; track = null; } } }
  function begin(k, id, c) {
    const p = plan(id === 'wall' ? from(LIST[k], c) : LIST[k], id, c.pos, I().U.gravity, HOLD && !c.onGround); S.active = { k, id, p, t: 0 }; S.queued = null; S.stats[k][id]++; const chain0 = chain; chain = [k, id]; idle = 0; finish = null; root.skyLandingRoll?.cancel?.();
    if (id === 'wall' || id === 'kick' && chain0?.[0] !== k) soft = now() - (S.last[k] ?? -1e9) < TWICE ? k : null; if (id === 'kick') { crowd(k); S.last[k] = now(); if (LIST[k].tower && REST !== 'all' && tower()) tower().top = now(); puff(c, 16, 3.2); c.shake = Math.max(c.shake || 0, .3); I().Tt?.land?.(9); }
    c.jumpBuf = 0; c.coyote = 0; c.onGround = false; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; }
    I().Tt?.jump?.(); root.skyTelemetryProbe?.jumpAccepted?.(now(), 'kicks_' + k + '_' + id);
  }
  function end(c, a) {
    const p = a.p; S.active = null; S.guarding = false; c.state = 'normal';
    if (!p.land) { c.onGround = false; c.airT = 0; c.vel.set(...p.out); c.jumpBuf = 0; chain = null; if (p.dive) through = { t: 0, x: p.out[0], z: p.out[2] }; return; }
    c.onGround = true; c.vel.set(p.out[0] * p.speed, 0, p.out[1] * p.speed); I().Tt?.land?.(a.id === 'kick' ? 8 : 5); if (a.id === 'kick') { puff(c, 18, 2.6); c.shake = Math.max(c.shake || 0, .22); finish = { t: 0, yaw: p.yaw(p.T) }; } if (a.id === 'leap') chain = null; if ((a.id === 'leap' || a.id === 'kick' && !LIST[a.k].leap) && link(a.k)) { chain = [link(a.k), 'link']; idle = 0; }
  }
  // 毎歩。真を返したら、その歩の人の動きはここで済んでいる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { if (t < prevT) { S.last = {}; missed = -99; soft = track = owed = null; onto = {}; streak = 0; lastRep = -1e9; S.crowds.reps = S.crowds.sent = 0; } S.active = null; S.queued = null; chain = null; S.ready = false; S.guarding = false; held = null; finish = null; through = null; into = 0; prevT = t; return false; } prevT = t;
    crowds(c);
    // 窓へ跳んでいる間：横の速さだけ、決めた線のまま（倒す向きで縮めない・よじ登りに変わらない）
    if (through) { through.t += dt; S.guarding = !c.onGround; if (c.onGround && through.t > .1 || c.state !== 'normal' || through.t > 1.4) { through = null; S.guarding = false; } else { c.vel.x = through.x; c.vel.z = through.z; c.jumpBuf = 0; c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12); return false; } }
    if (VALLEY_ON && (into > 0 || root.skyTownLine?.dive)) { c.setCD = Math.max(c.setCD || 0, .1); c.zipWish = 0; }   // 飛び込みの宙で、滑り台の上を横切るジップの綱（x 26）をつかまない
    if (into > 0) { c.jumpBuf = 0; if (--into === 0 && c.onGround && c.state === 'normal') { finish = null; root.skyTownLine?.plunge?.(c); } return false; }
    if (finish && ((finish.t += dt) > .4 || !c.onGround)) finish = null;
    if (!S.active && chain && c.onGround && c.state === 'normal') { if (chain[1] === 'link' && FREE && Math.hypot(c.vel.x, c.vel.z) < 1.5 /* 壁へ倒したまま、壁ぎわで止まっている人も */ || still(c) && ( chain[1] === 'kick' && (LIST[chain[0]].dive ? onRamp(c) : LIST[chain[0]].leap && shelf(c, LIST[chain[0]].leap)))) wait += dt; else { idle += dt; astray = nearing(c) ? 0 : astray + dt; } if (wait > STAY || idle > (chain[1] === 'link' ? .9 : astray < ASTRAY ? REACH : .6)) { chain = null; S.queued = null; } } else idle = astray = wait = 0;
    // 鉄棒：早い押しは覚えて、振れ切る所で離す
    let bar = null; for (const k in LIST) { const b = barOf(k); if (b && !S.barred(k)) { bar = b; if (held?.b !== b) held = { b, k, plain: b.bar, wall: { ...b.bar, late: .78, fly: 'glide' } };
      if (!b.want) held.lean = S.leans(LIST[k], b.direction);   // 押した時の向きで決める（押した後に倒し変えても、途中で変わらない）
      b.bar = held.lean ? held.wall : held.plain; if (held.lean) chain = [k, 'bar']; else if (chain && chain[0] === k) chain = null; } }
    const want = S.next();
    if (c.jumpBuf > 0 && want) { S.queued = want; c.jumpBuf = 0; if (want[1] === 'kick' && S.active.t >= S.active.p.T0) S.active.now = true; }
    if (S.queued && !same(S.queued, want)) S.queued = null;
    S.ready = !!want && !same(S.queued, want);
    if (S.queued && S.queued[1] === 'bar') { root.skySwing.press(); S.queued = null; S.ready = false; }
    else if (S.queued && S.queued[1] === 'dive') { if (!S.active && onRamp(c)) { const least = Math.sqrt(Math.max(0, 108 - 7.8 * (c.pos.x - 17))) /* 坂の途中からでも、筒で上がれる速さで入る。上から滑って来た人と同じ */; S.queued = null; S.ready = false; chain = null; finish = null; root.skyTownLine?.plunge?.(c, least); return false; } if (!S.active) { S.queued = null; S.ready = false; chain = null; } }
    else if (S.queued && !S.active && (c.onGround || (S.queued[1] === 'wall' && LIST[S.queued[0]].miss || HOLD && S.queued[1] === 'leap') && lip(c) || S.queued[1] === 'wall' && chain?.[1] === 'link' && falling(c)) && (c.state === 'normal' || c.state === 'slide')) { begin(...S.queued, c); S.ready = false; }
    if (c.onGround) S.loose = false;
    if (held && !barOf(held.k)) { const L = LIST[held.k], F = c.swingFlight; S.loose = LEAN && !held.lean && !!F; if (held.lean && !S.active && F && F.age < .1 && Math.hypot(c.vel.x, c.vel.z) > 3) { const q = S.queued; begin(held.k, L.bar ? 'wall' : 'land', c); if (L.land && q && q[1] === 'wall') S.queued = q; } held = null; }
    { const a = S.active; if (a?.id === 'wall' && (a.t >= a.p.T1 || a.now && canKick(LIST[a.k], c.pos.toArray(), a.t - a.p.T0)) && a.t < a.p.T2 && S.queued && S.queued[1] === 'kick') { S.active = null; begin(a.k, 'kick', c); } else if (a?.id === 'wall' && a.t >= a.p.T2 && LIST[a.k].miss) { S.active = null; S.queued = null; S.last[a.k] = now(); begin(a.k, 'miss', c); chain = null; missed = now(); } }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, q = a.p.at(Math.min(a.t, a.p.T)), n = LIST[a.k].n;
    if (a.id === 'leap' && a.t < a.p.T0) { const y = root.__game?.st?.(q[0], q[2]).filter(v => v < c.pos.y + .5).sort((m, n) => n - m)[0]; if (y != null && y > c.pos.y - 1) q[1] = y; }   // 走る間は、本当の床の上
    c.pos.set(...q); if (!over || !speedAt) speedAt = [(q[0] - was[0]) / dt, (q[1] - was[1]) / dt, (q[2] - was[2]) / dt]; c.vel.set(...speedAt); c.onGround = a.id === 'leap' && a.t < a.p.T0; c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false;
    if (a.id === 'wall' && a.t > a.p.T0 && a.t < a.p.T2) { c.state = 'wallrun'; c.wallN = { x: n[0], z: n[1] }; if (!a.hit) { a.hit = true; puff(c, 14, 2.4); g.Tt?.wall?.(); c.shake = Math.max(c.shake || 0, .18); } }
    if (a.id === 'leap' && a.t > a.p.T1 && !a.hit) { a.hit = true; puff(c, 20, 2.8); g.Tt?.land?.(9); c.shake = Math.max(c.shake || 0, .26); }
    S.guarding = !(OPEN && soft === a.k); if (S.guarding) c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    { const l = a.p.look(a.t); if (l != null) c.yaw += clamp(near(c.yaw, l + PI), -7 * dt, 7 * dt); }
    if (over) { const dive = a.id === 'kick' && same(S.queued, [a.k, 'dive']); end(c, a); if (dive) { S.queued = null; chain = null; into = 3; } }   // 続けて押してあれば、坂に立って 3 歩めに滑り台へ頭から（着いた歩ですぐ跳ぶと、坂の段に体が埋まって下へ押し出された）
    return true;
  };
  // ── 絵 ──（姿勢の並びは human-dodge.js の kick*。壁を駆け上がる間は、ゲームの壁走りの絵）
  S.pose = () => {
    const c = I()?.c, a = S.active; if (!c) return null; const base = { leap: true, kind: 'line', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 32, needs: true };
    if (!a) { if (!finish) return null; const p = clamp(finish.t / .4); return { ...base, just: 'finish', phase: p, moveClip: 'dodgeMove_kickLand', movePhase: p, yaw: finish.yaw, low: c.pos.y, air: false, up: false, hold: 1 - smooth(.6, 1, p) }; }
    const p = a.p, u = clamp(a.t / p.T), L = LIST[a.k], air = { ...base, just: a.id, phase: u, hip: c.pos.y + .92, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(a.t) };
    if (a.id === 'land') return { ...air, floor: u > .8 ? L.land[1] : c.pos.y - 9, pitch: -.3 * (1 - smooth(0, .4, u)), moveClip: 'dodgeMove_kickOff', movePhase: u };
    if (a.id === 'wall') { if (a.t >= p.T2) return { ...air, yaw: Math.atan2(L.n[0], L.n[1]), moveClip: 'dodgeMove_kickFall', movePhase: clamp((a.t - p.T2) / .46) }; if (a.t >= p.T0) return null; const k = a.t / p.T0; return { ...air, phase: k, pitch: .2 * smooth(.1, .5, k) * (1 - smooth(.6, .95, k)), moveClip: 'dodgeMove_kickReach', movePhase: k }; }
    if (a.id === 'miss') { if (u > .8) air.floor = L.miss.to[1]; return { ...air, moveClip: 'dodgeMove_kickFall', movePhase: u }; }
    if (a.id === 'kick' && L.kick.style === 'hop') { if (u > .78) air.floor = L.kick.to[1]; return { ...air, pitch: .34 * Math.sin(PI * clamp(u * 1.15)), moveClip: 'dodgeMove_kickLeap', movePhase: .6 * u }; }   // 回らず、壁を押して大きく跳ぶ
    if (a.id === 'kick') { if (u > .74) air.floor = L.kick.to[1]; return p.back ? { ...air, pitch: -.45 * smooth(0, .1, u) - (TURN - .45) * smooth(.12, .86, u), moveClip: 'dodgeMove_kickBack', movePhase: u } : { ...air, pitch: .5 * (1 - smooth(0, .3, u)) + TURN * smooth(.16, .84, u), moveClip: 'dodgeMove_kickFront', movePhase: u }; }
    const f = clamp((a.t - p.T0) / (p.T1 - p.T0)), r = p.T > p.T1 ? clamp((a.t - p.T1) / (p.T - p.T1)) : 0; if (a.t < p.T0) return null; air.floor = f > .8 ? L.leap.to[1] : c.pos.y - 9;
    if (L.leap.plant) return r ? { ...air, air: false, up: false, moveClip: 'dodgeMove_kickLand', movePhase: .55 * r } : { ...air, pitch: .12 * Math.sin(PI * f), moveClip: 'dodgeMove_kickReach', movePhase: f };   // 瓦へ跳び乗る：回らずに片足で受けて、向き直る
    return { ...air, air: r === 0, pitch: .5 * smooth(.3, .8, f) + (TURN - .5) * smooth(0, .92, r), moveClip: 'dodgeMove_kickLeap', movePhase: r ? .6 + .4 * r : .6 * f };
  };
  const ORBIT = { land: 0, wall: 0, kick: .3, leap: -.45, miss: 0 }; let orbit = 0, near0 = 0;
  // 橋の東の端の壁へ跳ぶ間、カメラが鉄棒④の支柱のあいだを通って真っ黒になる：レンズの 1.5 m 以内を描かない（line-moves.js の lens と同じ）
  const lens = () => { const cam = root.__game?.debug?.camera, on = S.active?.k === 'bridgeEnd' && S.active.id === 'wall'; if (!cam || on === !!near0) return; if (on) { near0 = cam.userData.skyNear || cam.near; cam.near = 1.5; } else { cam.near = near0; near0 = 0; } cam.updateProjectionMatrix(); };
  S.orbit = dt => { if (VALLEY_ON) lens(); const a = S.active, want = a ? ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .7 : 0; orbit += (want - orbit) * (1 - Math.exp(-dt * 9)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  S.near = () => !S.active ? 0 : temple && S.active.id === 'wall' ? -1 /* 崖の縁に薄い雲が下がっていて、離れると人がかすむ */ : .15;
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = (dt, input) => { hold = input || null; return S.step(dt) || (inner ? inner(dt, input) : false); };
    const s = root.document.createElement('style'); s.textContent = '#tJump.kick-ready{border-color:#7ef0ff!important;box-shadow:0 0 0 3px #7ef0ff88,0 0 22px #7ef0ffcc!important}'; root.document.head.appendChild(s);
    const b = root.document.getElementById('tJump'); if (b) setInterval(() => b.classList.toggle('kick-ready', !!S.ready && root.__game?.mode === 'play'), 60); });
})(typeof window !== 'undefined' ? window : globalThis);

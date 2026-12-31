// 人の走り（2026-12-31、docs/RUN_CAPTURE_2026-12-31.md）：本物の人が走った記録から取り出した 1 周（右足の着地 → 左足 → 右足。使うときは LEAD コマ目から）。
// 元：CMU Graphics Lab Motion Capture Database の 78_12（mocap.cs.cmu.edu。製品に入れてよい・データ単体の転売は不可）。
// 作り方：tools/run-capture/conv.py。ここにあるのは「今の体の骨の向き」に直した 24 コマだけ：1 行 = 腰の位置 3 つ＋骨 14 本の向き（四元数）、1000 倍の整数。
// 使うのは human-running.js（読み込み時に走りの 24 コマの形を作る所）だけ。プレイ中の計算・描画・層の数は前と同じ。?runCapture=1 のときだけ。
export const CAPTURE_STRIDE = 3.9076;   // 1 周（2 歩）で進む長さ。モデルの単位（ゲームの m は × 0.77）
const BONES = ["pelvis", "spine", "chest", "head", "thigh1", "shin1", "foot1", "upper1", "fore1", "thigh-1", "shin-1", "foot-1", "upper-1", "fore-1"];
const DATA = `12 1216 17 36 9 76 996 188 -47 9 981 201 -73 55 975 -158 -138 91 973 263 139 44 954 783 175 -57 594 841 184 20 509 411 -395 -211 794 -175 -412 -156 881 -334 -40 70 939 -70 -43 65 995 34 7 41 999 414 233 320 820 -286 228 121 923
12 1200 9 30 7 58 998 193 -17 21 981 202 -32 61 977 -175 -126 87 973 160 168 101 968 799 229 -60 553 858 206 -29 469 429 -373 -213 795 -67 -397 -156 902 -299 -20 86 950 34 -16 75 996 41 -31 37 998 347 294 313 834 -363 253 139 886
10 1192 -4 28 -1 2 1000 203 5 38 978 207 5 61 976 -194 -119 93 969 48 186 162 968 777 284 -57 559 830 207 -106 507 460 -349 -224 786 10 -378 -161 912 -227 -13 97 969 107 -5 81 991 72 -40 33 996 275 355 292 844 -450 285 145 834
9 1197 -14 29 6 3 1000 202 36 36 978 207 43 55 976 -204 -120 108 966 -74 170 118 976 726 237 -82 640 781 154 -121 593 497 -331 -239 766 39 -366 -172 914 -137 -34 87 986 160 -28 76 984 117 -47 32 992 214 399 269 850 -533 303 139 777
8 1210 -18 29 10 6 1000 193 73 29 978 191 89 52 976 -205 -115 128 964 -175 134 52 974 639 163 -93 746 703 106 -91 697 524 -305 -252 754 35 -347 -173 921 -42 -42 77 995 201 -38 66 977 200 -7 46 979 176 433 246 849 -609 317 129 715
7 1229 -13 29 12 -3 999 176 110 24 978 173 137 42 974 -204 -113 146 961 -234 100 7 967 522 109 -91 841 583 69 -67 807 541 -271 -266 751 20 -319 -167 933 64 -47 63 995 214 -45 49 975 359 53 51 931 157 466 215 844 -667 338 122 653
7 1245 -2 35 21 -4 999 155 143 15 977 153 178 25 972 -200 -112 157 961 -265 75 -21 961 382 75 -89 917 445 48 -55 893 550 -242 -278 749 -2 -293 -159 943 170 -34 56 983 232 -31 39 971 436 40 29 898 154 499 177 834 -701 371 118 598
3 1254 5 43 27 -10 999 138 159 1 978 142 197 12 970 -201 -109 166 959 -272 67 -30 959 228 66 -86 968 302 43 -49 951 556 -215 -291 748 -21 -269 -153 951 217 -28 53 974 311 -25 35 949 518 -31 1 855 163 524 142 824 -708 406 120 565
1 1258 12 45 28 -28 998 134 161 -4 978 140 199 6 970 -206 -111 161 959 -250 64 -36 966 71 64 -80 992 161 32 -43 985 559 -198 -305 745 -36 -250 -152 956 238 -37 45 969 397 -35 29 917 571 -16 6 820 191 537 125 812 -679 438 131 574
2 1257 21 49 29 -38 998 144 150 -9 978 153 185 -1 971 -205 -111 139 962 -202 58 -41 977 -71 59 -72 993 57 22 -33 998 553 -196 -320 744 -53 -239 -160 956 243 -50 37 968 479 -49 25 876 631 -37 0 775 235 534 131 801 -609 460 145 630
-1 1249 26 56 31 -39 997 164 134 -17 977 174 165 -12 971 -194 -117 118 967 -142 78 -55 985 -157 80 -77 981 -10 36 -41 998 530 -209 -330 753 -82 -237 -170 953 215 -72 26 974 568 -76 26 819 703 -95 -23 704 280 513 156 796 -503 466 156 711
-5 1235 27 63 41 -28 997 190 121 -30 974 194 147 -30 969 -172 -133 108 970 -86 106 -73 988 -145 110 -91 979 -1 72 -66 995 489 -229 -340 770 -128 -236 -178 947 158 -92 11 983 655 -102 32 748 755 -149 -60 636 315 473 183 802 -371 453 158 795
-11 1211 20 66 60 -17 996 219 103 -47 969 221 118 -47 967 -156 -155 99 970 -77 131 -80 985 -22 132 -111 985 54 54 -79 994 435 -256 -350 789 -193 -235 -188 934 79 -106 -16 991 726 -130 37 674 804 -160 -55 570 344 416 201 818 -221 418 150 868
-14 1189 4 70 79 -3 994 247 81 -62 964 241 83 -58 965 -144 -168 104 970 -56 114 -80 989 103 111 -120 981 53 67 -81 993 365 -296 -357 808 -280 -240 -199 908 -30 -112 -61 991 766 -167 35 620 832 -165 -14 529 372 356 200 834 -70 372 134 916
-19 1170 -18 71 79 41 994 266 68 -82 958 265 58 -60 961 -144 -178 101 968 4 96 -78 992 190 94 -117 970 71 70 -73 992 295 -343 -351 820 -370 -256 -205 869 -165 -113 -130 971 759 -225 28 611 792 -193 30 579 426 318 199 823 36 346 129 929
-17 1166 -32 67 67 51 994 264 47 -82 960 264 33 -56 962 -143 -179 94 969 98 103 -73 987 246 105 -108 958 103 68 -70 990 234 -382 -333 830 -455 -271 -198 825 -300 -96 -107 943 703 -196 40 683 726 -165 36 667 485 311 207 791 66 355 136 923
-13 1166 -38 72 60 56 994 248 8 -79 966 241 -16 -52 969 -126 -176 87 972 196 100 -65 973 290 108 -94 946 179 47 -70 980 201 -423 -307 829 -529 -294 -188 773 -427 -55 -28 902 596 -108 46 794 634 -112 -4 765 527 299 217 765 58 357 140 922
-11 1177 -34 73 57 65 994 227 -28 -74 971 227 -63 -46 971 -120 -167 79 975 295 99 -53 949 315 110 -74 940 314 24 -63 947 197 -462 -274 820 -577 -329 -183 725 -504 -8 25 863 448 -39 33 893 490 -71 -33 868 558 273 233 748 36 342 142 928
-8 1196 -20 74 46 71 994 207 -58 -66 974 211 -101 -25 972 -120 -184 65 973 406 74 -45 910 309 87 -57 945 485 35 -36 873 215 -491 -236 810 -596 -368 -177 691 -532 27 50 845 283 6 23 959 325 -42 -40 944 575 240 252 741 2 313 139 939
-2 1219 -7 73 33 70 994 194 -72 -48 977 206 -112 -15 972 -117 -170 64 977 501 47 -43 863 325 62 -54 942 524 52 -20 850 242 -506 -202 803 -586 -406 -171 680 -526 49 57 847 110 30 19 993 151 -11 -30 988 581 208 267 741 -31 286 129 949
3 1234 3 77 25 80 993 185 -77 -34 979 199 -117 1 973 -122 -163 69 977 484 38 -44 873 444 53 -59 892 596 89 -2 798 281 -505 -185 795 -546 -433 -168 697 -494 53 55 866 -49 37 21 998 -7 -4 -19 1000 576 181 280 746 -70 259 115 956
7 1249 13 70 23 100 992 182 -82 -28 979 198 -123 12 972 -125 -162 78 976 457 50 -40 887 548 65 -59 832 667 85 0 740 325 -489 -187 787 -477 -444 -169 740 -449 44 53 891 -163 32 27 986 -118 3 -7 993 555 164 296 760 -114 234 105 960
8 1250 20 59 18 98 993 182 -79 -20 980 203 -120 26 971 -136 -153 86 975 410 75 -24 909 650 91 -56 752 738 114 15 665 364 -461 -200 784 -387 -440 -169 793 -409 11 60 911 -199 3 43 979 -121 2 11 993 519 169 309 779 -165 220 102 956
11 1238 20 50 11 88 995 184 -71 -6 980 200 -107 47 973 -147 -150 87 974 343 107 2 933 731 129 -57 667 792 155 34 589 392 -425 -208 789 -286 -426 -161 843 -370 -31 67 926 -158 -35 59 985 -56 -29 31 998 470 190 318 801 -224 216 107 944`.split('\n').map(r => r.split(' ').map(v => v / 1000));
const LEAD = 9;   // 始めのコマ：左足がいちばん前。ほかの走り・歩きのクリップと足の順番をそろえる（ずれていると、撃つ時・歩きからの切り替えで左右の脚が逆に重なる）
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const blend = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, q = a.map((v, i) => v * (1 - t) + b[i] * s), l = Math.hypot(...q); return q.map(v => v / l); };
const turn = ([x, y, z, w], p) => { const a = 2 * (y * p[2] - z * p[1]), b = 2 * (z * p[0] - x * p[2]), c = 2 * (x * p[1] - y * p[0]); return [p[0] + w * a + y * c - z * b, p[1] + w * b + z * a - x * c, p[2] + w * c + x * b - y * a]; };
// 今の体の関節：両腕を下ろした姿勢（jump の 1 コマ目）の頂点から測った。左足が前・右足が後ろに開いて立ち、体の中心は x = -0.025。
const MID = -.025, PELVIS = [MID, 1.20, -.02], SPINE = [MID, 1.38, -.03], CHEST = [MID, 1.60, -.04], NECK = [MID, 2.00, -.04];
const LIMB = {
  1: { shoulder: [.265, 1.90, -.075], elbow: [.352, 1.55, -.11], hand: [.475, 1.19165, -.0644], hip: [.105, 1.20, -.01], knee: [.122, .63, .17], ankle: [.155, .17, .13] },
  [-1]: { shoulder: [-.315, 1.90, -.075], elbow: [-.402, 1.55, -.11], hand: [-.52495, 1.19165, -.0644], hip: [-.155, 1.20, -.03], knee: [-.203, .63, -.13], ankle: [-.225, .17, -.25] } };
// 腕か胴か：頂点ごとの腕の割合（0〜1）。手先と胴の真ん中を決めて、間は面のつながりに沿ってなだらかに分ける
// （位置だけで分けると、わきの下で胴の頂点が腕に付いて行き、布が裂けて見えた）。読み込み時に 1 回だけ
function captureArms(points, index) {
  const ids = new Map(), at = points.map(p => { const k = p.map(v => Math.round(v * 1000)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }), near = Array.from({ length: ids.size }, () => new Set());
  for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = at[index[i + a]], v = at[index[i + b]]; if (u !== v) { near[u].add(v); near[v].add(u); } }
  const w = new Float32Array(ids.size), free = [];
  points.forEach((p, i) => { const k = at[i], x = Math.abs(p[0] - MID), y = p[1], gap = .258 + .087 * smooth(1.4, 1.2, y);
    const arm = y > .9 && (y < 1.45 ? x > gap : y < 1.86 && x > .345), body = y < .9 || y > 2.06 || x < .165 || y < 1.42 && !arm;
    w[k] = arm ? 1 : 0; if (!arm && !body) free.push(k); });
  const list = [...new Set(free)].map(k => [k, [...near[k]]]);
  for (let n = 0; n < 160; n++) for (const [k, l] of list) { let sum = 0; for (const o of l) sum += w[o]; w[k] = sum / l.length; }
  return points.map((p, i) => smooth(.12, .88, w[at[i]]));
}
const sample = phase => { const f = ((phase % 1) + 1) % 1 * DATA.length, i = Math.floor(f) % DATA.length, a = DATA[i], b = DATA[(i + 1) % DATA.length], t = f - Math.floor(f), at = (r, k) => r.slice(3 + k * 4, 7 + k * 4);
  return { hip: mix3(a, b, t), q: Object.fromEntries(BONES.map((n, k) => [n, blend(at(a, k), at(b, k), t)])) }; };

const SPREAD = { 1: .10, [-1]: .28 };   // 腕を体から離す角度（rad）。右は銃を持つ手：記録のままだと、長い銃が太ももに重なった
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
function capturedRunPose(phase) {
  const { hip, q } = sample(phase);
  for (const s of [-1, 1]) { const out = [0, 0, s * Math.sin(SPREAD[s] / 2), Math.cos(SPREAD[s] / 2)]; for (const k of ['upper', 'fore']) q[k + s] = mul(out, q[k + s]); }
  const bone = (rest, at, r) => p => { const v = turn(r, [p[0] - rest[0], p[1] - rest[1], p[2] - rest[2]]); return [at[0] + v[0], at[1] + v[1], at[2] + v[2]]; };
  // 関節のまわりは、位置ではなく向きを混ぜる（位置を混ぜると、深く曲げた膝がつぶれてギザギザになる）
  const joint = (rest, at, a, b) => { const memo = new Map(); return (p, t) => { const k = Math.round(t * 64); let f = memo.get(k); if (!f) memo.set(k, f = bone(rest, at, blend(a, b, k / 64))); return f(p); }; };
  const pelvis = bone(PELVIS, hip, q.pelvis), spine = bone(SPINE, pelvis(SPINE), q.spine), chest = bone(CHEST, spine(CHEST), q.chest), head = bone(NECK, chest(NECK), q.head);
  const torso = p => { const pack = smooth(-.17, -.27, p[2]) * smooth(1.20, 1.34, p[1]);
    let v = mix3(pelvis(p), spine(p), Math.max(pack, smooth(1.28, 1.52, p[1]))); v = mix3(v, chest(p), Math.max(pack, smooth(1.50, 1.76, p[1]))); return mix3(v, head(p), smooth(1.96, 2.12, p[1])); };
  const arms = {}, legs = {}, hands = {}, feet = {};
  for (const s of [-1, 1]) {
    const r = LIMB[s], upper = q[`upper${s}`], fore = q[`fore${s}`], shoulder = chest(r.shoulder), up = bone(r.shoulder, shoulder, upper), elbow = up(r.elbow), low = bone(r.elbow, elbow, fore), bend = joint(r.elbow, elbow, upper, fore), sleeve = joint(r.shoulder, shoulder, q.chest, upper);
    arms[s] = (p, w) => { const t = 1 - smooth(1.46, 1.64, p[1]); return t <= 0 ? w < 1 ? sleeve(p, w) : up(p) : t >= 1 ? low(p) : bend(p, t); };
    hands[s < 0 ? 'right' : 'left'] = low([r.hand[0], r.hand[1] - .06, r.hand[2] - .06]);   // 手首ではなく手のひら
    const thigh = q[`thigh${s}`], shin = q[`shin${s}`], foot = q[`foot${s}`], root = pelvis(r.hip), a = bone(r.hip, root, thigh), knee = a(r.knee), b = bone(r.knee, knee, shin), ankle = b(r.ankle), c = bone(r.ankle, ankle, foot);
    const groin = joint(r.hip, root, thigh, q.pelvis), kneeBend = joint(r.knee, knee, thigh, shin), ankleBend = joint(r.ankle, ankle, shin, foot);
    legs[s] = p => { const y = p[1], g = smooth(1.00, 1.30, y); if (g > 0) return g >= 1 ? pelvis(p) : groin(p, g);
      const k = 1 - smooth(.55, .73, y); if (k <= 0) return a(p); if (k < 1) return kneeBend(p, k); const f = 1 - smooth(.12, .24, y); return f <= 0 ? b(p) : f >= 1 ? c(p) : ankleBend(p, f); };
    feet[s < 0 ? 'right' : 'left'] = { ankle };
  }
  const r = LIMB[-1], way = turn(q['fore-1'], [r.hand[0] - r.elbow[0], r.hand[1] - r.elbow[1], r.hand[2] - r.elbow[2]]);
  return { hands, feet, pitch: clamp(Math.atan2(way[1], Math.max(.001, way[2])), -1.5, .8),
    vertex(p, weight) {
      const s = p[0] < MID ? -1 : 1; if (weight >= 1) return arms[s](p, 1);
      let leg = null; const t = smooth(1.26, 1.46, p[1]);
      if (t < 1) { leg = legs[s](p); const x = p[0] - MID; if (p[1] > .93 && Math.abs(x) < .07) { const w = smooth(-.07, .07, x), o = legs[-s](p); leg = s < 0 ? mix3(leg, o, w) : mix3(o, leg, w); } }
      const body = t <= 0 ? leg : t >= 1 ? torso(p) : mix3(leg, torso(p), t);
      return weight > 0 ? mix3(body, arms[s](p, weight), smooth(0, .3, weight)) : body; } };
}

// 1 周の count コマ：頂点の位置と、足の裏を床に合わせる上げ下げ up。着地しているコマは足の裏を床に付け、宙のコマは前後の着地の間をなだらかにつなぐ（宙に浮く分は記録のまま）
export function capturedRun(points, index, count, base) {
  const weights = captureArms(points, index), frames = Array.from({ length: count }, (_, i) => { const pose = capturedRunPose((i + LEAD * count / DATA.length) / count), vertices = points.map((p, k) => pose.vertex(p, weights[k])); return { pose, vertices, floor: Math.min(...vertices.map(p => p[1])) + base }; });
  const held = frames.map(f => f.floor < .05), step = (i, d) => { let n = 0; while (!held[(i + n * d + count * 2) % count] && n < count) n++; return n; };
  frames.forEach((f, i) => { if (held[i]) { f.up = -f.floor; return; } const a = step(i, -1), b = step(i, 1), t = a / (a + b); f.up = -frames[(i - a + count) % count].floor * (1 - t) - frames[(i + b) % count].floor * t; });
  return frames;
}

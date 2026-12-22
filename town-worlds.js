// 旧市街の景観を一新する 3 案の試作（2026-12-23、docs/TOWN_WORLDS_2026-12-23.md）。?world=sea|ruins|neon のときだけ。無ければ何もしない。
//   sea   … 白い港町（白壁と紺の腰壁・白い目地の敷石・ターコイズの海と島）
//   ruins … 密林の石の都（彫りと苔の石壁・明るい石灰岩の床・樹海とピラミッドと滝）
//   neon  … 雲の上の未来都市（濃紺のパネルと光の線・縁の光る床・光る雲と摩天楼）
// 変えるのは絵だけ：形・当たり・経路・点は同じ。絵やモデルのファイルは足さない（色と式だけ）。
// 守ること：黄・橙（目印）と青緑（壁走りの帯）を飾りに使わない／歩ける上の面は 1 色の系統にそろえ、壁と明るさを離す／窓・扉に見える物を町の壁に描かない／
//           遠景は中心から 150 m より外か、落下判定（−22 m）より下。壁の飾りは eave-lights.js と同じ「付けてよい所」だけ・壁から 0.3 m 以内。
(() => {
  // ?eras=1：2 分の中で時代が変わる試作（docs/TOWN_ERAS_2026-12-23.md）。ネオンで始まり、1 回めの鐘（30 秒）で密林へ。この版では 1 回だけ。
  // ?eras=night：本編の案「町が死んだ夜を、さかのぼる」。死んだ町（何年も後）→ 1 回めの鐘 → 燃える夜。どちらも同じ城塞の町（?world=dead|burn で 1 つずつ見られる）
  const query = new URLSearchParams(location.search), PAIR = { 1: ['neon', 'ruins'], night: ['dead', 'burn'] }[query.get('eras')], ERAS = !!PAIR, id = ERAS ? PAIR[0] : query.get('world');
  if (!['sea', 'ruins', 'neon', 'dead', 'burn'].includes(id) || /canyon|temple/.test(location.pathname)) return;

  // ---- 町の塗り（look-pass.js の色の段を丸ごと置き換える。変数：vTownPalette・vTownBand・vTownPos・townLumaRef） ----
  const PRE = `
    vec3 worldGlow = vec3(0.);
    {
      vec3 wN = normalize(cross(dFdx(vTownPos), dFdy(vTownPos))), wBase = diffuseColor.rgb, c;
      float wMax = max(wBase.r, max(wBase.g, wBase.b)), wSat = wMax - min(wBase.r, min(wBase.g, wBase.b)), wA = vTownPalette.a;
      float wCue = wA > .01 ? 0. : max(townVivid, step(.5, wSat));                                 // 目印の色はそのまま
      float wDetail = mix(1.0, clamp(dot(wBase, vec3(.2126, .7152, .0722)) / townLumaRef, .72, 1.28), .35);
      bool up = wN.y > .7, down = wN.y < -.7, wood = wA > 1.5, band = vTownBand.y > vTownBand.x, painted = wA > .01;
      vec2 g = vTownPos.xz, w = vec2(vTownPos.x + vTownPos.z, vTownPos.y), fg = fwidth(g) + 1e-4, fw = fwidth(w) + 1e-4;
      float lodG = clamp(1.25 - max(fg.x, fg.y) * 9., 0., 1.), lodW = clamp(1.25 - max(fw.x, fw.y) * 9., 0., 1.);
      float h = band ? vTownPos.y - vTownBand.x : 9., t = band ? vTownBand.y - vTownPos.y : 9.;     // 壁の足元から・軒から
      vec3 pal = vTownPalette.rgb;`;
  const POST = `
      if (down) c *= .8;
      diffuseColor.rgb = mix(c * wDetail, wBase, wCue); worldGlow *= 1. - wCue;
    }`;
  const HEAD = `
    float wLine(float d, float half_, float f) { return 1.0 - smoothstep(half_, half_ + f, abs(d)); }
`;
  // 城塞の町の 2 段（dead・burn）で同じ物：木組みの位置と、壁の手の跡・引っかいた跡の位置（燃える夜に付いた跡が、死んだ町では古い染みで残る）
  const HEAD_NIGHT = `
    uniform float eraFlick;
    float nFrame(vec2 w, float h, float t, vec2 fw) {
      float post = 1.0 - smoothstep(.10, .10 + fw.x, (.5 - abs(fract(w.x / 2.9) - .5)) * 2.9), rail = 1.0 - smoothstep(.09, .09 + fw.y, (.5 - abs(fract((h - .9) / 2.9) - .5)) * 2.9);
      vec2 b = fract(vec2(w.x, h - .9) / 2.9); float br = step(.68, plasterHash(floor(vec2(w.x, h - .9) / 2.9) + 4.)) * wLine((b.x - b.y) * 2.05, .075, fw.x + fw.y);
      return max(max(post, max(rail, br)) * step(.9, h), wLine(min(t, 1.) - .12, .13, fw.y));
    }
    float nSeg(vec2 p, vec2 a, vec2 b) { vec2 q = b - a; return length(p - a - q * clamp(dot(p - a, q) / dot(q, q), 0., 1.)); }
    float nMarks(vec2 w, float f) {
      vec2 cell = vec2(.72, .80), i = floor(w / cell), p = (fract(w / cell) - .5) * cell; float k = plasterHash(i + 31.), m = 0.;
      float crowd = smoothstep(.50, .62, plasterNoise(i * .23 + 3.));                                   // 跡は、人が追い詰められた所にかたまる
      if (k * crowd > .60) {
        float a = (plasterHash(i + 5.) - .5) * 1.1, s = k > .8 ? -1. : 1.; p -= (vec2(plasterHash(i + 9.), plasterHash(i + 13.)) - .5) * vec2(.2, .22);
        vec2 q = vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)) / 1.55; q.x *= s;
        float d = length(q * vec2(1., .85)) - .044;
        d = min(d, nSeg(q, vec2(-.034, .03), vec2(-.056, .112)) - .0115); d = min(d, nSeg(q, vec2(-.012, .04), vec2(-.018, .132)) - .012); d = min(d, nSeg(q, vec2(.012, .04), vec2(.018, .128)) - .012); d = min(d, nSeg(q, vec2(.034, .03), vec2(.052, .104)) - .0105); d = min(d, nSeg(q, vec2(.035, -.015), vec2(.088, .028)) - .0125);
        m = 1. - smoothstep(-.004, .008 + f, d);
        m = max(m, .62 * step(q.y, 0.) * (1. - smoothstep(.0, .24 * k, -q.y)) * smoothstep(.45, .7, plasterNoise(vec2(q.x * 60. + k * 90., 1.))) * step(abs(q.x), .05));   // ずり落ちた跡
      }
      vec2 big = vec2(3.7, 2.3), j = floor(w / big); vec2 g = (fract(w / big) - .5) * big; float n = plasterHash(j + 71.);                        // 4 本爪の引っかき傷
      if (n > .74) { vec2 e = vec2(g.x * .82 + g.y * .57, g.y * .82 - g.x * .57); float bend = e.x * e.x * .16; for (int c = 0; c < 4; c++) m = max(m, wLine(e.y + bend - (float(c) - 1.5) * .105, .017 * (1. - abs(e.x) * 1.35), f + .004) * step(abs(e.x), .7)); }
      return m;
    }
`;

  const GLSL = {
    sea: `
      if (wood) {
        vec2 q = up ? g : w; vec2 s = vec2(2.1, .2); float j = townJoint(q, s, .02);
        c = pal * (.84 + .3 * townBlock(q, s)) * (1. - .4 * j * lodG) * (up ? 1. : .78);
      } else if (up && painted) {                                                                   // 紺の瓦屋根
        vec2 s = vec2(.62, .36); c = pal * mix(1., .8 + .4 * townBlock(g, s), lodG) * (1. - .38 * townJoint(g, s, .035) * lodG);
      } else if (up) {                                                                              // 灰色の敷石に白い目地
        vec2 q = g + .3 * (vec2(plasterNoise(g * .8), plasterNoise(g * .8 + 9.3)) - .5), s = vec2(1.45, .98);
        float tone = townBlock(q, s), j = townJoint(q, s, .075);
        c = mix(vec3(.128, .162, .215), vec3(.190, .212, .245), tone) * (.9 + .2 * plasterNoise(g * 1.6)); // 白い壁の影の側（朝は明るい灰）と分かれる濃さ
        c = mix(c, vec3(.47, .51, .56), j * mix(.25, .9, lodG));
      } else {                                                                                      // 白い漆喰（塔・高い壁も同じ）
        float soft = plasterNoise(w * .5) - .5, run = plasterNoise(vec2(w.x * 1.7, w.y * .14)) - .5;
        c = (painted ? pal : vec3(.80, .81, .80)) * (1. + .07 * soft - .10 * run);
        if (band) {
          c *= mix(.86, 1., smoothstep(.0, 2.2, h)) * (1. - .16 * (1. - smoothstep(.2, 1.1, t)));
          float dado = 1. - smoothstep(1.02, 1.02 + fw.y, h), cap = 1. - smoothstep(.17, .17 + fw.y, t);
          c = mix(c, vec3(.050, .185, .54) * (1. + .5 * soft), max(dado, cap * .95));
          c = mix(c, vec3(.86, .88, .90), wLine(h - 1.09, .05, fw.y));
          float fz = (h - 2.35) / .62;                                                             // 青い絵付けタイルの帯（1 枚 0.62 m。壁の高さが足りる所だけ）
          if (fz > 0. && fz < 1. && t > .9) {
            vec2 k = vec2(fract(w.x / .62), fz) - .5; float r = length(k), a = atan(k.y, k.x), kind = step(.5, plasterHash(vec2(floor(w.x / 5.58), 2.)));
            float star = smoothstep(.02, -.02, r - mix(.25 + .13 * cos(4. * a), .30 - .10 * cos(8. * a), kind)) - smoothstep(.02, -.02, r - .12), corner = smoothstep(.02, -.02, .17 - abs(length(abs(k) - .5) - .17) - .13);
            float edge = step(.455, max(abs(k.x), abs(k.y))), rim_ = step(.40, abs(k.y));
            c = mix(vec3(.80, .84, .88), vec3(.035, .16, .52), clamp(max(max(star, 1. - corner), rim_ * .9), 0., 1.) * mix(.5, 1., lodW)); c *= 1. - .25 * edge * lodW * (1. - rim_);
          }
        } else {                                                                                   // 塔・高い壁：漆喰の下に石積みが透ける
          vec2 s = vec2(1.5, .7); c *= (1. - .17 * townJoint(w, s, .035) * lodW) * mix(1., .93 + .12 * townBlock(w, s), lodW);
        }
      }`,
    ruins: `
      if (wood) {                                                                                   // 縄で束ねた丸太の渡り
        vec2 q = up ? g : w; float r = fract(q.y / .17) - .5, id2 = plasterHash(vec2(floor(q.y / .17), floor(q.x / 3.1)));
        c = pal * (.8 + .4 * id2) * mix(1., 1.1 - 1.7 * r * r * 2., lodG) * (up ? 1. : .72);
        c = mix(c, vec3(.50, .47, .38), wLine((fract(q.x / 2.4) - .5) * 2.4, .07, fg.x) * .8 * lodG);
      } else if (up) {                                                                              // 石灰岩の床と段：目地に草、ところどころ苔
        vec2 s = painted ? vec2(1.1, .62) : vec2(1.7, 1.25); float tone = townBlock(g, s), j = townJoint(g, s, .07);
        float moss = smoothstep(.56, .74, plasterNoise(g * .33 + 4.) + .22 * (plasterNoise(g * 2.3) - .5));
        c = (painted ? pal : vec3(.60, .565, .44)) * (.86 + .24 * tone) * (.93 + .14 * plasterNoise(g * 1.3));
        c = mix(c, painted ? vec3(.20, .33, .08) : vec3(.33, .43, .15), moss * .8);
        c = mix(c, vec3(.12, .22, .05), j * mix(.35, .88, lodG));
      } else {                                                                                      // 大きな切石の壁：彫りの帯・上から垂れる苔
        vec2 s = vec2(1.36, .68); float tone = townBlock(w, s), j = townJoint(w, s, .045), n1 = plasterNoise(w * .45);
        c = (painted ? pal : vec3(.150, .168, .152)) * (.78 + .36 * tone) * (.84 + .32 * n1);
        c *= 1. - .55 * j * lodW;
        float tier = band ? h - 2.04 : mod(vTownPos.y, 5.44) - 2.04, inside = step(0., tier) * step(tier, .92) * (band ? step(1.2, t) : 1.);
        if (inside > .5) {                                                                          // 彫りの帯：四角い渦の文様（明るさだけ）
          vec2 q = vec2(w.x / .92, tier / .92), k = fract(q) - .5; float kind = plasterHash(vec2(floor(q.x), 7.)), m = max(abs(k.x), abs(k.y));
          float ring = kind < .5 ? m : (kind < .8 ? length(k) : abs(k.x) + abs(k.y) * .55);
          float cut = smoothstep(.0, .12, abs(fract(ring * 5.2) - .5) - .17) * step(m, .44);
          c = mix(c * 1.32, c * .38, cut * mix(.35, 1., lodW) * step(.05, m));
          c = mix(c, vec3(.36, .37, .28), .25);
        }
        float drip = plasterNoise(vec2(w.x * 1.25, w.y * .10 + 3.)) * 1.25 + .35 * (plasterNoise(w * 1.9) - .5);
        float fall = band ? 1. - smoothstep(.2, 1. + 3.6 * plasterNoise(vec2(w.x * .8, 1.)), t) : .42;
        float foot = band ? 1. - smoothstep(.0, 1.1, h) : 0.;
        c = mix(c, vec3(.085, .185, .035) * (.7 + .8 * plasterNoise(w * 3.1)), clamp(smoothstep(.42, .62, drip) * fall + .55 * foot * n1, 0., .92));
      }`,
    neon: `
      float gGain = .42 + .58 * townNight;
      if (wood) {                                                                                   // 金属のすのこ
        vec2 q = up ? g : w; float bar = abs(fract((q.x + q.y) / .32) - .5);
        c = pal * (up ? mix(1., .74 + .72 * bar, lodG) : .5);
      } else if (up) {                                                                              // 床：明るい灰色のパネル＋細い光の目地
        vec2 s = painted ? vec2(1.2, 1.2) : vec2(2.6, 2.6); vec2 k = g / s, e = (.5 - abs(fract(k) - .5)) * s; float tone = plasterHash(floor(k));
        float seam = max(wLine(e.x, .018, fg.x), wLine(e.y, .018, fg.y));
        c = (painted ? pal : vec3(.245, .27, .36)) * (.84 + .3 * tone) * (.95 + .1 * plasterNoise(g * .7));
        c *= 1. - .45 * seam * lodG;
        float spot = step(.94, plasterHash(floor(k) + 5.)) * wLine(max(e.x, e.y) - s.x * .5, .10, .02);
        worldGlow += (painted ? vec3(.62, .14, .95) : vec3(.24, .34, 1.)) * (seam * .8 * (.35 + .65 * lodG) + spot) * gGain;
      } else {                                                                                      // 濃紺のパネルの壁：建物ごとの光の縦線と、軒の光
        vec2 s = vec2(2.9, 1.45), k = w / s; float tone = plasterHash(floor(k)), j = townJoint(w, s, .03);
        vec3 accent = painted ? pal : vec3(.30, .24, .95);
        c = mix(vec3(.088, .092, .178), vec3(.122, .125, .232), tone) * (1. + .5 * smoothstep(9., 0., h) * step(h, 8.9));
        c *= 1. - .5 * j * lodW; c += accent * .018;
        float col = floor(w.x / 5.8), x = (fract(w.x / 5.8) - .5) * 5.8, on = step(.38, plasterHash(vec2(col, 3.)));
        float strip = on * (wLine(x, .045, fw.x) + .16 * exp(-abs(x) * 3.2)) * (band ? smoothstep(.9, 1.4, h) * step(.5, t) : .8);
        float eave = band ? wLine(t - .30, .05, fw.y) + .30 * exp(-abs(t - .30) * 3.4) : 0.;
        float base_ = band ? wLine(h - .16, .03, fw.y) * .7 : 0.;
        vec2 cu = vec2(w.x / .11, w.y / .11); float run = plasterHash(vec2(floor(w.x / 2.9), floor(w.y / 1.45))), code = step(.80, run) * step(.52, plasterHash(floor(cu))) * step(max(abs(fract(cu.x) - .5), abs(fract(cu.y) - .5)), .3) * step(abs(fract(w.x / 2.9) - .5), .16) * step(abs(fract(w.y / 1.45) - .5), .20) * lodW * step(1.2, min(h, t)); // 点々の信号（窓には見えない大きさ）
        worldGlow += accent * (strip * 1.15 + eave * 1.25 + base_ + code * .8) * gGain;
      }`,
    dead: `
      if (wood) {                                                                                   // 色の抜けた板
        vec2 q = up ? g : w; vec2 s = vec2(2.1, .2); c = pal * (.78 + .42 * townBlock(q, s)) * (1. - .5 * townJoint(q, s, .025) * lodG) * (up ? 1. : .74);
      } else if (up) {                                                                              // 灰をかぶった石の床：壁より明るく、割れ目だけ暗い
        vec2 s = painted ? vec2(.7, .42) : vec2(1.5, 1.05); float tone = townBlock(g, s), j = townJoint(g, s, .06), n = plasterNoise(g * .9) + .45 * plasterNoise(g * 2.7 + 5.);
        c = (painted ? pal : vec3(.50, .505, .495)) * (.88 + .2 * tone) * (.92 + .14 * plasterNoise(g * .5));
        c *= 1. - .52 * j * mix(.4, 1., lodG); c *= 1. - .30 * wLine(n - .74, .005, .010 + fg.x * .5) * smoothstep(.52, .66, plasterNoise(g * .22 + 17.)) * lodG;
      } else {
        float tall = band ? step(1.3, h + t) : painted ? 0. : 1., n1 = plasterNoise(w * .5 + 2.), n2 = plasterNoise(w * 2.6), foot = band ? 1. - smoothstep(.0, 3., h) : .25;
        if (painted) {                                                                              // 剥がれた漆喰：下のれんがが出る
          float loss = smoothstep(.50, .55, n1 * .85 + .34 * (n2 - .5) + .16 * foot);
          c = mix(vec3(dot(pal, vec3(.3, .55, .15))), pal, .30) * vec3(.50, .53, .55) * (.9 + .2 * n2);
          vec2 s = vec2(.46, .17); vec3 brick = vec3(.150, .122, .118) * (.66 + .68 * townBlock(w, s)) * (1. - .5 * townJoint(w, s, .02) * lodW);
          c = mix(c, brick, loss * mix(.6, 1., lodW)); c *= 1. - .4 * wLine(n1 * .85 + .34 * (n2 - .5) + .16 * foot - .50, .012, .02);
          if (band) c = mix(c, vec3(.062, .055, .056) * (.8 + .5 * n2), nFrame(w, h, t, fw) * smoothstep(.22, .34, plasterNoise(w * .37 + 11.)) * mix(.4, .92, lodW)); // 所々折れて無い木組み
        } else { vec2 s = vec2(1.36, .68); c = vec3(.185, .192, .200) * (.72 + .5 * townBlock(w, s)) * (1. - .45 * townJoint(w, s, .05) * lodW) * (.8 + .4 * n1); }
        c = mix(c, vec3(.045, .036, .036), .5 * nMarks(w, fw.x) * tall * lodW);                            // 古い手の跡
        float bend = w.x + .55 * (plasterNoise(vec2(w.y * .55, 3.)) - .5) + .16 * sin(w.y * 2.1);   // 下から這い上がる黒い根
        float reach = 1. - smoothstep(1.5, 9., h + 7. * (1. - plasterNoise(vec2(w.x * .28, 9.))) - 2.);
        float r1 = abs(plasterNoise(vec2(bend * .62, w.y * .10)) - .5), r2 = abs(plasterNoise(vec2(bend * 1.9 + w.y * .5, w.y * .34 + 4.)) - .5);
        float root = max(1. - smoothstep(.022, .040, r1), (1. - smoothstep(.016, .034, r2)) * .85 * smoothstep(.3, .6, reach)) * (band ? smoothstep(.05, .35, reach) : .8);
        c = mix(c, vec3(.030, .024, .030) + .035 * smoothstep(.02, .0, r1), root * mix(.6, .96, lodW));
      }`,
    burn: `
      if (wood) {
        vec2 q = up ? g : w; vec2 s = vec2(2.1, .2); c = pal * (.80 + .36 * townBlock(q, s)) * (1. - .45 * townJoint(q, s, .025) * lodG) * (up ? 1. : .74);
      } else if (up) {                                                                              // 町の敷石：灰と煤がうっすら
        vec2 s = painted ? vec2(.7, .42) : vec2(1.5, 1.05); float tone = townBlock(g, s), j = townJoint(g, s, .05);
        c = (painted ? pal : vec3(.50, .465, .435)) * (.88 + .2 * tone) * (1. - .16 * smoothstep(.5, .8, plasterNoise(g * .42 + 8.)));
        c *= 1. - .46 * j * mix(.4, 1., lodG);
      } else {
        float tall = band ? step(1.3, h + t) : painted ? 0. : 1., n1 = plasterNoise(w * .5 + 2.), n2 = plasterNoise(w * 2.6);
        if (painted) {
          c = pal * .66 * (.9 + .2 * n2);
          if (band) {
            c = mix(c, vec3(.105, .068, .050) * (.85 + .4 * n2), nFrame(w, h, t, fw) * mix(.4, .94, lodW));
            vec2 s = vec2(.95, .45); float base_ = 1. - smoothstep(.88, .90, h); c = mix(c, vec3(.22, .205, .20) * (.8 + .4 * townBlock(vec2(w.x, h), s)) * (1. - .4 * townJoint(vec2(w.x, h), s, .03) * lodW), base_);
          }
        } else { vec2 s = vec2(1.36, .68); c = vec3(.235, .215, .215) * (.76 + .44 * townBlock(w, s)) * (1. - .42 * townJoint(w, s, .05) * lodW) * (.86 + .28 * n1); }
        float soot = smoothstep(.48, .78, plasterNoise(vec2(w.x * .75, w.y * .13 + 1.)) + .22 * (n2 - .5));                                   // 下から上へ流れた煤
        c = mix(c, vec3(.050, .042, .042), soot * .72);
        c = mix(c, vec3(.150, .010, .010), .90 * nMarks(w, fw.x) * tall * lodW);                            // 手の跡・爪の跡
        float low = clamp(1. - (vTownPos.y + 3.) / 13., 0., 1.); worldGlow += c * vec3(.72, .05, .02) * low * low * eraFlick * (.6 + .8 * n1) * (.25 + .75 * townNight);     // 下町の火の照り返し（壁だけ。床は染めない）
      }`,
  };

  // ---- 遠景・飾りの部品 --------------------------------------------------------------------------------------------------
  function kit(game, mood, env, tone) {
    const { Basic } = game.Geom, { CX, CZ, CLOUD_Y, hash, step } = env;
    const lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; };
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], scale = (a, k) => a.map(v => v * k);
    const L = Math.hypot(...mood.sun.dir), SUN = mood.sun.dir.map(v => v / L), sunAz = Math.atan2(SUN[2], SUN[0]), HAZE = lin(tone.hazeHex), WARM = lin(mood.glow), COOL = lin(tone.cool);
    const pos = [], col = [], lpos = [], lcol = [];
    let seed = 20261223; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const far = r => step(170, 470, r) * tone.haze, radius = (x, z) => Math.hypot(x - CX, z - CZ);
    const soft = (a, ca, b, cb, c, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
    const softQuad = (a, ca, b, cb, c, cc, d, cd) => { soft(a, ca, b, cb, c, cc); soft(a, ca, c, cc, d, cd); };
    const lit = (n, base, r) => { const l = Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2] + .25) / 1.25), up = .62 + .3 * n[1]; return mix([0, 1, 2].map(k => base[k] * (COOL[k] * up + WARM[k] * l * tone.sun)), HAZE, far(r)); };
    const face = (pts, n, base) => { const c = lit(n, base, radius(pts[0][0], pts[0][2])); for (let i = 1; i < pts.length - 1; i++) soft(pts[0], c, pts[i], c, pts[i + 1], c); };
    const frame = (x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return { P: (u, y, v) => [x + u * c - v * s, y, z + u * s + v * c], N: (u, v) => [u * c - v * s, 0, u * s + v * c] }; };
    // 箱（底面なし）。k = 上の細り
    const box = (x, z, y0, y1, w, d, rot, wall, top, k = 1) => { const { P, N } = frame(x, z, rot), a = w / 2, b = d / 2;
      for (const [u0, v0, u1, v1, nu, nv] of [[-a, b, a, b, 0, 1], [a, -b, -a, -b, 0, -1], [a, b, a, -b, 1, 0], [-a, -b, -a, b, -1, 0]]) face([P(u0, y0, v0), P(u1, y0, v1), P(u1 * k, y1, v1 * k), P(u0 * k, y1, v0 * k)], N(nu, nv), wall);
      if (top) face([P(-a * k, y1, -b * k), P(a * k, y1, -b * k), P(a * k, y1, b * k), P(-a * k, y1, b * k)], [0, 1, 0], top); };
    const lathe = (x, z, profile, sides, base) => { for (let i = 0; i < sides; i++) { const a0 = i / sides * 6.2832, a1 = (i + 1) / sides * 6.2832, am = (a0 + a1) / 2;
      for (let j = 0; j < profile.length - 1; j++) { const [r0, y0] = profile[j], [r1, y1] = profile[j + 1], len = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / len, ny = (r0 - r1) / len, p = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
        face(r1 > .01 ? [p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1)] : [p(a0, r0, y0), p(a1, r0, y0), p(a0, 0, y1)], [Math.cos(am) * nr, ny, Math.sin(am) * nr], base); } } };
    const dome = (x, z, y, r, base, sides = 10) => lathe(x, z, [[r, y], [r * .92, y + r * .42], [r * .66, y + r * .78], [r * .3, y + r * .96], [0, y + r]], sides, base);
    const disc = (rings, seg, height, colour) => { const at = (i, j) => { const a = j / seg * 6.2832, x = CX + Math.cos(a) * rings[i], z = CZ + Math.sin(a) * rings[i]; return [x, height(x, z, rings[i]), z]; };
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], c = q.map(p => colour(p[0], p[2], radius(p[0], p[2]), p[1])); if (i === 0) soft(q[0], c[0], q[1], c[1], q[2], c[2]); else softQuad(q[0], c[0], q[1], c[1], q[2], c[2], q[3], c[3]); } };
    // 丘・島：rings = [[半径の割合, 高さ, 色], …]（外から内へ）
    const hill = (x, z, r, rings, seg = 18, rough = .3) => { const wob = Array.from({ length: seg }, (_, j) => 1 - rough / 2 + rough * hash(j + Math.round(x), Math.round(z))), at = (i, j) => { const a = j / seg * 6.2832, k = rings[i][0] * r * (i ? 1 + (wob[j % seg] - 1) * (1 - i / rings.length * .4) : wob[j % seg]); return [x + Math.cos(a) * k, rings[i][1] * (i && i < rings.length - 1 ? .9 + .2 * hash(j % seg, i + Math.round(x)) : 1) , z + Math.sin(a) * k]; };
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const j1 = (j + 1) % seg, q = [at(i, j), at(i, j1), at(i + 1, j1), at(i + 1, j)], a = (j + .5) / seg * 6.2832, sl = (rings[i + 1][1] - rings[i][1]) / Math.max(1, (rings[i][0] - rings[i + 1][0]) * r), n = [Math.cos(a) * sl, 1, Math.sin(a) * sl], nl = Math.hypot(...n), nn = n.map(v => v / nl), c0 = lit(nn, rings[i][2], radius(x, z)), c1 = lit(nn, rings[i + 1][2], radius(x, z)); softQuad(q[0], c0, q[1], c0, q[2], c1, q[3], c1); } };
    const glow = (p, tx, tz, w, h, rgb, alpha = .9, halo = 0) => { const Q = (u, v) => [p[0] + tx * u, p[1] + v, p[2] + tz * u], on = [...rgb, alpha]; for (const t of [[Q(-w / 2, -h / 2), Q(w / 2, -h / 2), Q(w / 2, h / 2)], [Q(-w / 2, -h / 2), Q(w / 2, h / 2), Q(-w / 2, h / 2)]]) { lpos.push(...t[0], ...t[1], ...t[2]); lcol.push(...on, ...on, ...on); }
      if (halo) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832, b = (k + 1) / 8 * 6.2832; lpos.push(...Q(0, 0), ...Q(Math.cos(a) * halo, Math.sin(a) * halo), ...Q(Math.cos(b) * halo, Math.sin(b) * halo)); lcol.push(...rgb, alpha * .4, ...rgb, 0, ...rgb, 0); } };
    const toTown = (x, z) => { const r = radius(x, z) || 1; return [(CX - x) / r, (CZ - z) / r]; };
    const around = (a, r) => [CX + Math.cos(a) * r, CZ + Math.sin(a) * r];
    return { lin, mix, scale, SUN, sunAz, HAZE, WARM, rand, far, radius, soft, softQuad, face, box, lathe, dome, disc, hill, glow, toTown, around, frame, out: { pos, col, lpos, lcol } };
  }

  // 白い港町：ターコイズの海・白い村と青い丸屋根の島・帆
  function farSea(game, mood, env) {
    const K = kit(game, mood, env, { cool: 0xc2d6f0, haze: .5, sun: .75, hazeHex: 0xb4d8ee }), { CLOUD_Y: Y, noise, step } = env, { lin, mix, scale, sunAz, rand } = K;
    const shoal = lin(0x55dccb), water = lin(0x16a3b4), deep = lin(0x115f9e), foam = lin(0xeafcff), white = lin(0xfbfbf6), blue = lin(0x1d56b8), sand = lin(0xe7d6b0), olive = lin(0x7f9660), rock = lin(0xb49f86), pink = lin(0xd64f8e);
    K.disc([0, 40, 70, 95, 120, 150, 185, 230, 290, 370, 470, 580], 64, (x, z, r) => r > 500 ? Y - 6 : Y, (x, z, r) => {
      const n = noise(x / 26 + 5, z / 26 - 3), f = noise(x / 7, z / 7); let c = mix(shoal, water, step(48, 105, r + 26 * (n - .5))); c = mix(c, deep, step(95, 250, r + 40 * (n - .5)));
      const a = Math.atan2(z - env.CZ, x - env.CX), da = Math.abs(Math.atan2(Math.sin(a - sunAz), Math.cos(a - sunAz)));
      c = mix(c, K.WARM, Math.exp(-da * da / .09) * step(60, 330, r) * .55); c = scale(c, .9 + .2 * f); return mix(c, K.HAZE, step(230, 540, r) * .86); });
    const village = (x, z, y0, reach, n, big) => { for (let i = 0; i < n; i++) { const a = rand() * 6.2832, k = Math.sqrt(rand()), r = reach * k, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = y0 * (1 - .72 * k * k) + Y * (.72 * k * k) * .6, w = 4 + rand() * 4.5, h = 4 + rand() * 4.5;
      K.box(px, pz, y - 6, y + h, w, w * (.8 + rand() * .4), rand() * 3, white, white); if (rand() < .22) K.dome(px, pz, y + h, w * .42, blue, 8); const [fx, fz] = K.toTown(px, pz); if (rand() < .62) K.glow([px + fx * w * .75, y + h * .45, pz + fz * w * .75], -fz, fx, 1.2, 1.5, [1, .74, .42], .95, 2.6); }
      if (big) { K.box(x, z, y0 - 4, y0 + 13, 13, 13, sunAz, white, white); K.dome(x, z, y0 + 13, 6.6, blue, 14); K.box(x + 11, z + 5, y0 - 5, y0 + 25, 4.6, 4.6, sunAz, white, white); K.dome(x + 11, z + 5, y0 + 25, 2.5, blue, 8); } };
    const island = (a, r, size, height, homes, big) => { const [x, z] = K.around(a, r); K.hill(x, z, size, [[1.14, Y + .1, foam], [1.04, Y + .5, sand], [.94, Y + 5, rock], [.74, Y + (height - Y) * .5, olive], [.42, Y + (height - Y) * .86, olive], [.12, height, sand], [0, height + 1, sand]], 20, .34); if (homes) village(x, z, height, size * .74, homes, big); return [x, z]; };
    island(sunAz, 262, 66, 40, 72, true);                                                          // 目印の島：段々の白い町
    const mills = [[1.1, 235, 40, 4, 18], [2.05, 300, 58, 26, 26], [2.95, 240, 34, -4, 13], [-1.0, 250, 44, 10, 20], [-1.9, 330, 70, 40, 24], [-2.6, 232, 26, -14, 6]];
    for (const [off, r, s, h, n] of mills) { const [x, z] = island(sunAz + off, r, s, h, n, false); const [fx, fz] = K.toTown(x, z); // 風車
      K.lathe(x, z, [[3.4, h - 2], [2.9, h + 10], [3.3, h + 10.2], [0, h + 14]], 8, white); for (let k = 0; k < 6; k++) { const b = k / 6 * 6.2832 + rand(), tip = [x + fx * 4 - fz * Math.cos(b) * 9, h + 10 + Math.sin(b) * 9, z + fz * 4 + fx * Math.cos(b) * 9], e = [x + fx * 4 - fz * Math.cos(b + .22) * 8, h + 10 + Math.sin(b + .22) * 8, z + fz * 4 + fx * Math.cos(b + .22) * 8]; K.face([[x + fx * 4, h + 10, z + fz * 4], tip, e], [fx, .2, fz], white); } }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + rand() * .3, [x, z] = K.around(a, 338 + rand() * 14), s = 36 + rand() * 32, h = 14 + rand() * 62; K.hill(x, z, s, [[1, Y, lin(0x6f93b8)], [.6, Y + h * .6, lin(0x7c9dbd)], [.2, Y + h, lin(0x8facc6)], [0, Y + h + 2, lin(0x9ab4cb)]], 10, .4); }
    for (let i = 0; i < 26; i++) { const a = rand() * 6.2832, r = 155 + rand() * 130, [x, z] = K.around(a, r), t = rand() * 6.28, dx = Math.cos(t), dz = Math.sin(t), n = [-dz, .3, dx], hull = rand() < .5 ? blue : lin(0x8a3f3a); // 帆掛け船
      K.face([[x - dx * 3.4, Y + 1.5, z - dz * 3.4], [x + dx * 3.8, Y + 1.7, z + dz * 3.8], [x + dx * 2.6, Y + .1, z + dz * 2.6], [x - dx * 2.6, Y + .1, z - dz * 2.6]], n, hull); K.face([[x + dx * .3, Y + 11, z + dz * .3], [x + dx * 3.6, Y + 2.2, z + dz * 3.6], [x + dx * .3, Y + 2.2, z + dz * .3]], n, white); K.face([[x, Y + 10, z], [x, Y + 2.2, z], [x - dx * 3, Y + 2.4, z - dz * 3]], n, white); }
    void pink; return K.out;
  }

  // 密林の石の都：樹海・段のピラミッド・滝の落ちる台地
  function farRuins(game, mood, env) {
    const K = kit(game, mood, env, { cool: 0xaed0b6, haze: .46, sun: .8, hazeHex: 0xb6d6bc }), { CLOUD_Y: Y, noise, step } = env, { lin, mix, scale, sunAz, rand } = K;
    const leaf = [lin(0x2f6b2c), lin(0x4b8a35), lin(0x1f5230), lin(0x74a545)], stone = lin(0xb3ab8c), stoneD = lin(0x857f68), moss = lin(0x6f8f3e), cliff = lin(0x8a7452), strata = lin(0x5f5a48), water = lin(0xf0fbff), pool = lin(0x3f9b92);
    const canopy = (x, z) => Y - 3 + 5.5 * noise(x / 13, z / 13) + 3.4 * noise(x / 5.1 + 9, z / 5.1);
    const rings = [0, 34, 48, 58, 68, 78, 88, 99, 111, 124, 138, 153, 170, 190, 214, 244, 282, 330, 390, 470, 570];
    K.disc(rings, 84, (x, z, r) => r > 400 ? Y - 4 : canopy(x, z) + step(150, 420, r) * 14 * noise(x / 60, z / 60), (x, z, r, y) => { const n = noise(x / 19 + 2, z / 19), m = noise(x / 5.1 + 9, z / 5.1); let c = mix(mix(leaf[2], leaf[0], n), leaf[1], step(.35, .8, m)); c = mix(c, leaf[3], step(.72, .95, m) * .7); c = scale(c, .55 + .75 * step(Y - 2, Y + 5, y)); return mix(c, K.HAZE, .10 + .72 * step(130, 480, r)); });
    const crown = (x, z, y, s, c) => K.lathe(x, z, [[s * .8, y - s * .45], [s, y + s * .12], [s * .66, y + s * .58], [0, y + s * .82]], 6, c);
    for (let i = 0; i < 235; i++) { const a = rand() * 6.2832, r = 62 + 150 * rand(), [x, z] = K.around(a, r); if (noise(x / 24 + 7, z / 24) < .4) continue; const s = 3 + rand() * 4; crown(x, z, Math.min(canopy(x, z) + 1.5, -27.5 - s * .86 + (r > 150 ? 12 * rand() : 0)), s, leaf[(rand() * 4) | 0]); }
    const pyramid = (x, z, w, tiers, th, rot) => { let y = Y - 4; for (let i = 0; i < tiers; i++) { const s = w * (1 - i / (tiers + 1.6)); K.box(x, z, y, y + th, s, s, rot, i % 2 ? stoneD : stone, i % 3 === 1 ? moss : stone, .93); y += th; }
      const { P, N } = K.frame(x, z, rot), top = w * (1 - (tiers - 1) / (tiers + 1.6)) * .5, sw = w * .085; for (const s of [-1, 1]) for (const [u, v] of [[0, s], [s, 0]]) { const e = [v ? 1 : 0, u ? 1 : 0], q = (k, d, yy) => P(u * d + e[0] * k, yy, v * d + e[1] * k); K.face([q(-sw, w * .54, Y - 4), q(sw, w * .54, Y - 4), q(sw, top * .98, y), q(-sw, top * .98, y)], [N(u, v)[0] * .6, .8, N(u, v)[2] * .6], lin(0xd8d0ae)); } // 大階段
      K.box(x, z, y, y + th * 1.5, top * 1.35, top * 1.1, rot, stone, stoneD); K.box(x, z, y + th * 1.5, y + th * 2.6, top * .9, top * .5, rot, stoneD, moss, .8);
      const [fx, fz] = K.toTown(x, z); K.glow([x + fx * top * 1.0, y + th * .6, z + fz * top * 1.0], -fz, fx, top * .34, th * .95, [1, .70, .40], .95, top * .9); return y; };
    { const [x, z] = K.around(sunAz, 258); pyramid(x, z, 104, 9, 11, sunAz); }
    for (const [off, r, w, n, th] of [[.75, 236, 50, 6, 7], [1.7, 300, 74, 7, 9], [2.7, 222, 38, 5, 6], [-.8, 290, 62, 7, 7.5], [-1.75, 230, 44, 5, 7.5], [-2.65, 310, 78, 8, 8.5]]) { const [x, z] = K.around(sunAz + off, r); pyramid(x, z, w, n, th, sunAz + off + rand()); }
    for (let i = 0; i < 13; i++) { const a = sunAz + .42 + i / 13 * 5.45 + rand() * .2, r = 338 + rand() * 14, [x, z] = K.around(a, r), s = 40 + rand() * 24, top = 44 + rand() * 74; // 台地と滝
      K.hill(x, z, s, [[1.25, Y - 2, leaf[2]], [1.0, Y + 14, leaf[0]], [.92, Y + 20, strata], [.88, Y + 20 + (top - Y - 20) * .35, cliff], [.87, Y + 20 + (top - Y - 20) * .4, strata], [.83, top - 9, cliff], [.86, top - 1, leaf[2]], [.66, top + 7, leaf[1]], [0, top + 12, leaf[3]]], 13, .3);
      if (i % 2 === 0) { const [fx, fz] = K.toTown(x, z), d = s * 1.02, hw = 3.4 + rand() * 4, at = (u, y, k) => [x + fx * d * k - fz * u, y, z + fz * d * k + fx * u], cw = scale(water, 1.5), cf = mix(cw, K.HAZE, .3); K.softQuad(at(-hw, top + 2, .92), cw, at(hw, top + 2, .92), cw, at(hw * 1.7, Y + 8, 1.12), cf, at(-hw * 1.7, Y + 8, 1.12), cf); } }
    void pool; return K.out;
  }

  // 雲の上の未来都市：下から光る雲と、光の帯の入った摩天楼
  function farNeon(game, mood, env) {
    const K = kit(game, mood, env, { cool: 0xb0acea, haze: .34, sun: .5, hazeHex: 0x9a70c8 }), { CLOUD_Y: Y, noise, step } = env, { lin, mix, scale, sunAz, rand } = K;
    const base = lin(0x43399c), hot = lin(0xe04aa8), ice = lin(0x5a6cf0), body = [lin(0x4b4e98), lin(0x5b55a4), lin(0x444d92), lin(0x685cac)], roof = lin(0x7a74bc);
    const LAMP = [[1, .30, .66], [.62, .36, 1], [.42, .55, 1], [.92, .86, 1]];
    K.disc([0, 36, 60, 84, 110, 140, 175, 215, 265, 330, 410, 500, 590], 64, (x, z, r) => r > 420 ? Y - 6 : Y - 1 + 4 * noise(x / 17, z / 17) * step(20, 60, r), (x, z, r) => { const p = noise(x / 34 + 3, z / 34 - 6), q = noise(x / 41 - 9, z / 41 + 2), f = noise(x / 12, z / 12); let c = scale(base, .8 + .7 * f); c = mix(c, hot, step(.52, .86, p) * .62); c = mix(c, ice, step(.55, .88, q) * .6); return mix(c, K.HAZE, step(170, 520, r) * .8); });
    const tower = (x, z, w, d, h, rot, lamps, crown) => { const c = body[(rand() * 4) | 0], cut = h > 70 && rand() < .6 ? .62 : 1, y1 = Y + (h - Y) * .0 + h, mid = Y + (y1 - Y) * (cut < 1 ? .6 + rand() * .2 : 1);
      K.box(x, z, Y - 6, mid, w, d, rot, c, roof); if (cut < 1) K.box(x, z, mid, y1, w * cut, d * cut, rot, c, roof); if (crown) { K.box(x, z, y1, y1 + 5, w * cut * .5, d * cut * .5, rot, c, roof); K.box(x, z, y1 + 5, y1 + 22 + rand() * 20, .9, .9, rot, roof, roof); }
      const { P, N } = K.frame(x, z, rot), [fx, fz] = K.toTown(x, z), rgb = LAMP[(rand() * 4) | 0], rgb2 = LAMP[(rand() * 4) | 0];
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = N(u, v); if (n[0] * fx + n[2] * fz < .3) continue; const half = (u ? w : d) / 2 + .25, width = u ? d : w, tx = u ? N(0, 1) : N(1, 0);
        for (let i = 0; i < lamps; i++) { const y = Y + 8 + (y1 - Y - 12) * (i + rand() * .7) / lamps, k = y > mid ? cut : 1, lw = width * k * (.25 + rand() * .6), off = (rand() - .5) * (width * k - lw); const c0 = P(u * half * k, y, v * half * k); K.glow([c0[0] + tx[0] * off, y, c0[2] + tx[2] * off], tx[0], tx[2], lw, .8 + rand() * 1.1, rand() < .7 ? rgb : LAMP[3], .5 + rand() * .45); }
        if (rand() < .55) { const e = P(u * half, 0, v * half), s = (rand() < .5 ? -1 : 1) * width * .46; K.glow([e[0] + tx[0] * s, (Y + mid) / 2 + 4, e[2] + tx[2] * s], tx[0], tx[2], .9, (mid - Y) * .8, rgb2, .9); } } };
    for (let i = 0; i < 118; i++) { const a = rand() * 6.2832, r = 206 + Math.pow(rand(), .8) * 194, [x, z] = K.around(a, r), da = Math.abs(Math.atan2(Math.sin(a - sunAz), Math.cos(a - sunAz))); if (da < .2 && r < 330) continue; const tall = noise(x / 70 + 4, z / 70), h = -4 + (18 + 150 * tall * tall) * (.45 + .75 * rand()) * (r / 300); tower(x, z, 10 + rand() * 16, 10 + rand() * 14, h, rand() * 1.57, r < 300 ? 8 : 5, rand() < .3); }
    { const [x, z] = K.around(sunAz, 268), [fx, fz] = K.toTown(x, z); // 目印：光の輪を持つ大塔
      K.lathe(x, z, [[26, Y - 6], [17, 30], [11, 96], [13, 100], [13, 112], [5, 118], [1.4, 176], [0, 190]], 10, body[1]);
      for (const [y, r] of [[14, 34], [46, 27], [106, 24]]) { const N = 36; for (let k = 0; k < N; k++) { const a = k / N * 6.2832, b = (k + 1) / N * 6.2832, p = (t, rr, yy) => [x + Math.cos(t) * rr, yy, z + Math.sin(t) * rr]; K.out.lpos.push(...p(a, r, y), ...p(b, r, y), ...p(b, r, y + 2), ...p(a, r, y), ...p(b, r, y + 2), ...p(a, r, y + 2)); for (let q = 0; q < 6; q++) K.out.lcol.push(...LAMP[0], .95); K.face([p(a, r - 2.4, y), p(b, r - 2.4, y), p(b, r, y), p(a, r, y)], [0, 1, 0], roof); } }
      for (let i = 0; i < 14; i++) { const y = -10 + i * 8, r = y < 30 ? 26 - 9 * (y + 40) / 70 : 17 - 6 * (y - 30) / 66; K.glow([x + fx * (r + .4), y, z + fz * (r + .4)], -fz, fx, r * .9, 1.6, LAMP[i % 3 ? 3 : 1], .8); } }
    return K.out;
  }

  // 城塞の町の夜：いつもの城と村と雲海。burn … 城と村が燃え、煙が流れる／dead … 何年も後。城は折れ、黒い根が雲の下から伸びている
  const farNight = burn => (game, mood, env) => {
    const K = kit(game, mood, env, burn ? { cool: 0x9a86a4, haze: .42, sun: .30, hazeHex: 0x84443a } : { cool: 0xa8b0ba, haze: .50, sun: .22, hazeHex: 0x8a929c }), { CLOUD_Y: Y, noise, step } = env, { lin, mix, scale, sunAz, rand } = K;
    const FIRE = [1, .30, .07], EMBER = [1, .13, .03], hot = lin(0xc23a1c), root = lin(0x2c262e), stone = burn ? lin(0x8c7c7c) : lin(0x858a90), roof = burn ? lin(0x4a4650) : lin(0x565b62), rock = burn ? lin(0x6e5a5c) : lin(0x5f656d), grass = burn ? lin(0x746a6c) : lin(0x646764);
    const isles = [1.25, 2.75, -1.55].map(o => K.around(sunAz + o, 236)), [cx, cz] = K.around(sunAz, 250), fires = [[cx, cz, 95], ...isles.map(([x, z]) => [x, z, 62])];
    const dark = burn ? lin(0x573a3e) : lin(0x3a4048), pale = burn ? lin(0x80504a) : lin(0x858c96);
    K.disc([0, 36, 60, 84, 110, 140, 175, 215, 265, 330, 410, 500, 590], 60, (x, z, r) => r > 420 ? Y - 6 : Y - 1 + 4.5 * noise(x / 17, z / 17) * step(20, 60, r), (x, z, r) => { const f = noise(x / 14, z / 14), n = noise(x / 38 + 3, z / 38 - 6); let c = mix(dark, pale, .15 + .6 * n * f + .25 * step(120, 420, r)); if (burn) for (const [a, b, s] of fires) c = mix(c, hot, .8 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (s * s))); return mix(c, K.HAZE, step(180, 520, r) * .75); });
    for (const [R, w, base, amp, k0, tone] of [[312, 58, 10, 62, 2.7, burn ? lin(0x5c3e42) : lin(0x545c66)], [386, 56, 34, 104, 1.9, burn ? lin(0x744a4c) : lin(0x727a84)]]) { // 尾根の連なり 2 重（足元は雲ともやに溶ける）
      const S = 84, rows = Array.from({ length: S }, (_, i) => { const a = i / S * 6.2832, c = Math.cos(a), q = Math.sin(a), off = Math.abs(Math.atan2(Math.sin(a - sunAz), Math.cos(a - sunAz))), n1 = noise(c * k0 + 40 + R, q * k0 + 40), n2 = noise(c * k0 * 4.2 + 80, q * k0 * 4.2 + 80), h = (base + amp * (.70 * (1 - Math.abs(2 * n1 - 1)) ** 1.5 + .42 * n2)) * (1 - .72 * Math.exp(-off * off / .10)), rr = R + (n2 - .5) * 22, at = (r, y) => [env.CX + c * r, y, env.CZ + q * r];
        const lit = Math.exp(-off * off / .9), foot = mix(burn ? hot : pale, dark, burn ? .72 : .4); return [[at(rr - w, Y - 4), foot], [at(rr - w * .42, Y + h * (.42 + .2 * n2)), mix(scale(tone, .8), foot, .35)], [at(rr, Y + h), mix(tone, burn ? hot : K.HAZE, (burn ? .02 : .12) + .3 * lit)]]; });
      for (let i = 0; i < S; i++) { const a = rows[i], b = rows[(i + 1) % S]; for (let k = 0; k < 2; k++) K.softQuad(a[k][0], a[k][1], b[k][0], b[k][1], b[k + 1][0], b[k + 1][1], a[k + 1][0], a[k + 1][1]); } }
    // 炎：先の細い舌を何枚か＋にじみ（遠くの灯りのメッシュ。町の中には置かない）
    const flame = (x, y, z, s) => { const [fx, fz] = K.toTown(x, z), tx = -fz, tz = fx, L = K.out; for (let k = 0; k < 4; k++) { const u = (k - 1.5) * s * .34 + (rand() - .5) * s * .2, h = s * (.8 + rand() * 1.1), w = s * .30, P = (a, b) => [x + tx * a + fx * .6, y + b, z + tz * a + fz * .6], lean = s * (.1 + rand() * .3);
        for (const t of [[P(u - w, 0), P(u + w, 0), P(u + w * .7, h * .5)], [P(u - w, 0), P(u + w * .7, h * .5), P(u - w * .5 + lean * .3, h * .5)], [P(u - w * .5 + lean * .3, h * .5), P(u + w * .7, h * .5), P(u + lean, h)]]) L.lpos.push(...t[0], ...t[1], ...t[2]);
        L.lcol.push(...FIRE, .95, ...FIRE, .95, ...FIRE, .9, ...FIRE, .95, ...FIRE, .9, ...FIRE, .9, ...FIRE, .9, ...FIRE, .9, ...EMBER, .25); }
      K.glow([x + fx * .4, y + s * .5, z + fz * .4], tx, tz, .1, .1, EMBER, .9, s * 3.4); };
    // 煙：重なって太りながら風下へ流れる柱。根元は火の色、上は空へ溶ける
    const smoke = (x, z, y, h, w) => { const N = 17, S = 7, wind = Math.atan2(z - env.CZ, x - env.CX) + .95, R = [[.55, -.75], [1, 0], [.62, .72], [0, .95]]; for (let i = 0; i < N; i++) { const t = (i / (N - 1)) ** 1.35, r = w * (.42 + 1.9 * t) * (.9 + rand() * .25), side = (rand() - .5) * r * .55, px = x + Math.cos(wind) * h * .8 * t * t + side, pz = z + Math.sin(wind) * h * .8 * t * t - side * .6, py = y + h * t, body = mix(mix(lin(0xa8401f), lin(0x544048), step(0, .22, t)), K.HAZE, .06 + .62 * t * t), at = (a, [k, v]) => { const g = 1 + .16 * Math.sin(a * 3 + i * 1.7); return [px + Math.cos(a) * r * k * g, py + v * r, pz + Math.sin(a) * r * k * g]; };
        for (let q = 0; q < S; q++) { const a = q / S * 6.2832 + i, b = (q + 1) / S * 6.2832 + i, c = [.86, .94, 1.04, 1.10].map(v => scale(body, v)); for (let j = 0; j < 2; j++) K.softQuad(at(a, R[j]), c[j], at(b, R[j]), c[j], at(b, R[j + 1]), c[j + 1], at(a, R[j + 1]), c[j + 1]); K.soft(at(a, R[2]), c[2], at(b, R[2]), c[2], at(a, R[3]), c[3]); } } };
    // 根：雲の下から伸びて曲がる黒い筒
    const tendril = (x, z, a, len, h, w) => { const N = 9, S = 5, px = i => { const t = i / N; return [x + Math.cos(a) * len * t, Y - 6 + (h - Y + 6) * Math.sin(Math.min(1, t * 1.15) * 1.75) + 3 * Math.sin(t * 9 + x), z + Math.sin(a) * len * t + Math.sin(t * 5 + z) * w]; }, rr = i => w * Math.pow(1 - i / N, .8) + .15; for (let i = 0; i < N; i++) { const p = px(i), q = px(i + 1); for (let k = 0; k < S; k++) { const f = u => u / S * 6.2832, at = (c, r, u) => [c[0] - Math.sin(a) * Math.cos(u) * r, c[1] + Math.sin(u) * r, c[2] + Math.cos(a) * Math.cos(u) * r]; K.face([at(p, rr(i), f(k)), at(p, rr(i), f(k + 1)), at(q, rr(i + 1), f(k + 1)), at(q, rr(i + 1), f(k))], [0, Math.sin(f(k + .5)), 0], root); } } };
    const hut = (x, z, y, w, d, h, rot) => { const { P, N } = K.frame(x, z, rot); if (!burn) { const k = rand(); K.box(x, z, y - 3, y + h * (.35 + .5 * k), w, d * .5, rot, stone, null, .92); if (k > .5) K.box(x + 1, z + 1, y - 3, y + h * 1.1, w * .22, d * .22, rot, stone, stone, .8); return; } // 死んだ町：壁だけ残る
      K.box(x, z, y - 3, y + h, w, d, rot, stone, null); for (const s of [-1, 1]) K.face([P(-w / 2, y + h, s * d / 2), P(w / 2, y + h, s * d / 2), P(w / 2, y + h * 1.6, 0), P(-w / 2, y + h * 1.6, 0)], [N(0, s)[0] * .7, .7, N(0, s)[2] * .7], roof); };
    const tower = (x, z, y, w, h, spire, cut, sides = 6) => { if (cut && !burn) { const top = y + h * cut; K.lathe(x, z, [[w * .72, y - 3], [w * .66, top - 4], [w * .5, top], [0, top - 5]], sides, stone); return; } K.lathe(x, z, [[w * .72, y - 3], [w * .70, y + h], [w * .92, y + h + .3], [0, y + h + spire]], sides, stone); K.lathe(x, z, [[w * .94, y + h + .2], [0, y + h + spire + .5]], sides, roof); };
    { const y = 16, ax = Math.cos(sunAz), az = Math.sin(sunAz), at = (f, s) => [cx + ax * f - az * s, cz + az * f + ax * s]; // 城：今の町から見える城と同じ形・同じ場所
      K.hill(cx, cz, 50, [[1.16, Y - 2, rock], [.86, Y + 24, rock], [.58, y - 2, rock], [.5, y, grass], [0, y + .5, grass]], 14, .28);
      for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * 6.2832, b = (k + 1.5) / 8 * 6.2832, p = [cx + Math.cos(a) * 24, cz + Math.sin(a) * 24], q = [cx + Math.cos(b) * 24, cz + Math.sin(b) * 24], hh = burn ? 7 : 2 + 5 * rand(); K.face([[p[0], y - 3, p[1]], [q[0], y - 3, q[1]], [q[0], y + hh, q[1]], [p[0], y + (burn ? 7 : 7 * rand()), p[1]]], [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], stone); tower(p[0], p[1], y, 4.4, 13, 9, k % 3 ? .4 + .5 * rand() : 0); }
      const rot = Math.atan2(ax, -az); let p = at(5, 0); if (burn) hut(p[0], p[1], y, 30, 16, 20, rot); else K.box(p[0], p[1], y - 3, y + 11, 30, 16, rot, stone, null, .96);
      for (const [f, s, w, h, sp, cut] of [[-3, -12, 9, 44, 22, .62], [7, 12, 6.4, 62, 34, .55], [-11, 7, 4.2, 28, 15, .9]]) { p = at(f, s); tower(p[0], p[1], y, w, h, sp, cut); if (burn) for (let k = 0; k < 3; k++) { const [fx, fz] = K.toTown(p[0], p[1]); K.glow([p[0] + fx * (w * .72 + .4), y + h * (.45 + .2 * k), p[1] + fz * (w * .72 + .4)], -fz, fx, w * .3, 4.4, FIRE, .95, 6); } }
      if (burn) { for (const [f, s, h, z] of [[-6, -2, 26, 11], [-3, -12, 60, 7], [-14, 10, 8, 9], [-16, -14, 6, 8], [8, 12, 84, 5]]) { p = at(f, s); flame(p[0], y + h, p[1], z); } p = at(2, -6); smoke(p[0], p[1], y + 44, 170, 13); p = at(4, 14); smoke(p[0], p[1], y + 88, 120, 8); }
      else for (const [s, l, h, w] of [[-30, 60, 58, 6.5], [26, 54, 84, 7.5], [4, 30, 34, 5]]) { p = at(-34, s); tendril(p[0], p[1], sunAz + (s > 0 ? -.35 : .4), l, h, w); } }
    for (const [x, z] of isles) { const y = -7; K.hill(x, z, 44, [[1.2, Y - 2, rock], [.9, Y + 14, rock], [.68, y, grass], [0, y + .5, grass]], 13, .3); tower(x + 5, z - 3, y, 3, 12, 8, .7, 5);
      for (let k = 0; k < 12; k++) { const a = rand() * 6.2832, r = 6 + Math.sqrt(rand()) * 17, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; hut(px, pz, y, 6 + rand() * 4, 5 + rand() * 2, 3.6 + rand() * 2.2, rand() * 3); if (burn && k % 3 === 0) flame(px, y + 4, pz, 4.5 + rand() * 3); }
      if (burn) smoke(x, z, y + 14, 120, 8); }
    if (!burn) for (let i = 0; i < 17; i++) { const a = sunAz + .5 + i / 17 * 5.3 + rand() * .2, [x, z] = K.around(a, 206 + rand() * 90); tendril(x, z, a + 1.2 + rand() * 1.8, 40 + rand() * 50, 4 + rand() * 62, 3.6 + rand() * 4.4); }
    return K.out;
  };

  // ---- 壁の飾り（1 メッシュ。壁から 0.3 m 以内・頭より上） ----------------------------------------------------------------
  const hash1 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  // 町の旗（昇る朝日の紋）：どの段でも同じ壁に下がる。燃える夜は裾が焦げ、死んだ町では色が抜けて裂けている
  const flag = (s, P, quad, lin, burn) => { const cloth = burn ? lin(0x34507e) : lin(0x565c66), pale = burn ? lin(0xc9c2b4) : lin(0x7e8288), char = lin(0x171216), W = .46, top = .5, long = s.low ? 1.15 : 2.0, N = 8, d = .10;
    quad(P(-W - .08, top + .05, .13), P(W + .08, top + .05, .13), P(W + .08, top - .02, .13), P(-W - .08, top - .02, .13), char);
    for (let i = 0; i < N; i++) { const u0 = -W + 2 * W * i / N, u1 = u0 + 2 * W / N, k = hash1(i + s.x, s.z), len = long * (burn ? .72 + .28 * k : .30 + .70 * k * k), y = top - len, z = d + .03 * Math.sin(i * 1.3 + s.x); if (!burn && k < .16) continue;
      quad(P(u0, top, d), P(u1, top, d), P(u1 - (burn ? 0 : .03), y, z), P(u0 + (burn ? 0 : .03), y, z), cloth); if (burn) quad(P(u0, y + .16 * k + .05, z + .004), P(u1, y + .22 * (1 - k) + .05, z + .004), P(u1, y - .02, z + .004), P(u0, y - .02, z + .004), char); }
    const cy = top - .62, R = .23, ok = burn ? 1 : hash1(s.z, 4) > .45; if (ok) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI, b = (i + 1) / 7 * Math.PI, e = d + .035; quad(P(0, cy, e), P(Math.cos(a) * R, cy + Math.sin(a) * R, e), P(Math.cos(b) * R, cy + Math.sin(b) * R, e), P(0, cy, e), pale); if (i % 2) { const m = (a + b) / 2, q = R * 1.25, w = R * 1.65, h = .10; quad(P(Math.cos(m - h) * q, cy + Math.sin(m - h) * q, e), P(Math.cos(m + h) * q, cy + Math.sin(m + h) * q, e), P(Math.cos(m) * w, cy + Math.sin(m) * w, e), P(Math.cos(m) * w, cy + Math.sin(m) * w, e), pale); } } };
  const DRESS = {
    burn: { max: 40, apart: 5.2, paint(s, P, quad, lin) { flag(s, P, quad, lin, true); } },
    dead: { max: 40, apart: 5.2, paint(s, P, quad, lin) { flag(s, P, quad, lin, false); const dark = [lin(0x2a242c), lin(0x3a333b)]; // 軒から垂れる枯れた根
      for (let i = 0; i < 9; i++) { const u = (i < 5 ? -1 : 1) * (.62 + .5 * hash1(i, s.x)), len = .5 + (s.low ? .7 : 1.6) * hash1(i + s.z, s.x), w = .018 + .03 * hash1(i, 3), v = (hash1(s.x, i) - .5) * .3; quad(P(u - w, .6, .06), P(u + w, .6, .06), P(u + v + w * .3, .6 - len, .12), P(u + v - w * .3, .6 - len, .12), dark[i & 1]); } } },
    // ブーゲンビリア：軒から垂れる花のかたまり
    sea: { max: 58, apart: 3.6, paint(s, P, quad, lin) { const n = 74, pink = [lin(0xe0388c), lin(0xf06ab0), lin(0xb8246f), lin(0xf59ac6)], green = [lin(0x3f7d43), lin(0x2f6238)], wide = .9 + 1.0 * hash1(s.x, s.z), long = 1.1 + 1.0 * hash1(s.z, s.x);
      for (let i = 0; i < n; i++) { const a = hash1(i + s.x, s.z), b = hash1(i * 1.7 + s.z, s.x), v = .55 - long * b * b * 1.15, u = (a - .5) * 2 * wide * (1 - .55 * b), d = .05 + .2 * hash1(i, s.x + 3), r = .10 + .10 * hash1(i, 5 + s.z), t = a * 6.28, c = i % 4 === 0 ? green[i % 2] : pink[(b * 91 | 0) % 4]; quad(P(u + Math.cos(t) * r, v + Math.sin(t) * r, d), P(u - Math.sin(t) * r, v + Math.cos(t) * r, d + .03), P(u - Math.cos(t) * r, v - Math.sin(t) * r, d + .05), P(u + Math.sin(t) * r, v - Math.cos(t) * r, d + .02), c); } } },
    // つる草の幕と根
    ruins: { max: 84, apart: 2.9, paint(s, P, quad, lin) { const n = 13, leaf = [lin(0x3f7a26), lin(0x5b9a34), lin(0x2c5c22), lin(0x82b04a)], root = lin(0x5d5138), wide = 1.0 + .6 * hash1(s.x, s.z), reach = s.low ? 1.0 : 1.9;
      for (let i = 0; i < n; i++) { const u = ((i + hash1(i, s.x)) / n - .5) * 2 * wide, len = .5 + reach * hash1(i + s.z, s.x), w = .012 + .012 * hash1(i, 3); quad(P(u - w, .58, .05), P(u + w, .58, .05), P(u + w * .6 + .04, .58 - len, .09), P(u - w * .6 + .04, .58 - len, .09), i % 5 ? leaf[2] : root);
        const m = Math.round(len * 5.5); for (let k = 0; k < m; k++) { const v = .56 - len * k / m, r = .085 + .07 * hash1(k, i + s.x), q = u + (k % 2 ? 1 : -1) * .07, d = .06 + .16 * hash1(k + i, s.z); quad(P(q, v + r, d), P(q + r * .7, v, d + .05), P(q, v - r * 1.3, d + .02), P(q - r * .7, v, d), leaf[(k + i) % 4]); } } } },
    // 光の看板：壁に平らな縦長の板と、文字ではない記号
    neon: { max: 60, apart: 3.4, glow: true, paint(s, P, quad, lin) { const set = [[1, .22, .58], [.60, .28, 1], [.36, .46, 1]], c = set[(hash1(s.x, s.z) * 3) | 0], c2 = set[(hash1(s.z, s.x) * 3) | 0], w = .34 + .2 * hash1(s.x, 2), top = .42, bottom = s.low ? -.75 : -1.45, panel = lin(0x17162e), R = (u0, u1, v0, v1, d, k) => quad(P(u0, v0, d), P(u1, v0, d), P(u1, v1, d), P(u0, v1, d), k);
      R(-w, w, bottom, top, .16, panel); for (const e of [-1, 1]) quad(P(e * w, bottom, 0), P(e * w, bottom, .16), P(e * w, top, .16), P(e * w, top, 0), panel); quad(P(-w, bottom, 0), P(w, bottom, 0), P(w, bottom, .16), P(-w, bottom, .16), panel);
      const e = .035; R(-w, w, top - e, top, .17, c); R(-w, w, bottom, bottom + e, .17, c); R(-w, -w + e, bottom, top, .17, c); R(w - e, w, bottom, top, .17, c);
      const rows = s.low ? 3 : 5, rh = (top - bottom - .16) / rows; for (let r = 0; r < rows; r++) { const y = bottom + .08 + r * rh; for (let q = 0; q < 3; q++) { const h = hash1(q + r * 3 + s.x, s.z); if (h < .3) continue; const u = -w * .62 + q * w * .44; R(u, u + w * (h > .65 ? .34 : .14), y + rh * .12, y + rh * (h > .5 ? .82 : .4), .175, r % 2 ? c2 : c); } } } },
  };

  // 下町（雲の中の家並み）：燃える夜は屋根と火、死んだ町は壁だけ
  const nightUnit = burn => ({ x, z, ax, az, hw, hd, y0, y1, roof, max, k, quad, tri, lit, sink, lin }) => { const px = -az, pz = ax, P = (u, v, y) => [x + ax * u + px * v, y, z + az * u + pz * v], wall = lin(burn ? 0x7a6a66 : 0x6f757c), rf = lit([0, .8, .3], lin(burn ? 0x443c44 : 0x565b62)), T = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], N = [[-px, -pz], [ax, az], [px, pz], [-ax, -az]], h4 = T.map((_, i) => burn ? y1 : y0 + (y1 - y0) * (.45 + .75 * (k * (7 + i * 3) % 1)));
    for (let i = 0; i < 4; i++) { const [a, b] = [T[i], T[(i + 1) % 4]], c = lit([N[i][0], 0, N[i][1]], wall), d = sink(c, y0); quad(P(...a, h4[i]), P(...b, h4[(i + 1) % 4]), P(...b, y0), P(...a, y0), c, c, d, d); }
    if (!burn) return Math.max(...h4);
    for (const s of [-1, 1]) quad(P(-hw - .3, s * (hd + .3), y1 - .15), P(hw + .3, s * (hd + .3), y1 - .15), P(hw + .3, 0, y1 + roof), P(-hw - .3, 0, y1 + roof), rf, rf, rf, rf);
    if (k < .5) { const F = [1.3, .34, .07], E = [.9, .10, .02], fy = Math.min(max + 1.5, y1 + roof + 1.2 + 3 * k); for (const [u, w, h] of [[-.5, .5, .7], [.05, .6, 1], [.55, .42, .6]]) for (const [dx, dz] of [[ax, az], [px, pz]]) { const c = P(u * hw, 0, 0), y = y1 + roof * .3, m = y + (fy - y) * h; tri([c[0] - dx * w * 1.6, y, c[2] - dz * w * 1.6], [c[0] + dx * w * 1.6, y, c[2] + dz * w * 1.6], [c[0] + dx * .3, m, c[2] + dz * .3], F, F, E); } return fy; }
    return y1 + roof; };
  const WORLDS = {
    dead: { id: 'dead', glsl: PRE + GLSL.dead + POST, glslHead: HEAD + HEAD_NIGHT, eaveLights: false, far: farNight(false), dress: DRESS.dead, tint: [[.62, .66, .70], [1, 1, 1]],
      walls: { rose: 0xb9a094, terracotta: 0xbfab98, ochre: 0xc4b79c, sage: 0xb4b5a2, teal: 0xcac5ba, stone: 0xbab2a6 }, roofTop: 0xa4a8ab, roofSide: 0x6c7176, wood: 0x9a948a, board: 0x7a746b, step: 0xb0b0aa, houseTop: 0xbcbcb6, crates: { 0x5f9c6c: 0x9a948a, 0xc2624e: 0x857f76, 0x5b88c2: 0x6c675f },
      sink: '.46', trim: 0x55504a, ink: 0x15161a, shade: 0x101216, kerb: [.74, .76, .77, .90],
      mood: { haze: 0xc9c8c4, skyMid: 0xa4adb8, skyTop: 0x667686, skyLow: 0x8d9498, sun: { dir: null, color: 0xf0e4d4, intensity: 2.2 }, hemi: { sky: 0xd4dce4, ground: 0x94928c, ambient: 2.0 }, exposure: 1.28, glow: 0xf4e8d4, motes: 0xd8dade },
      night: { haze: 0x5e6773, skyMid: 0x3a424e, skyTop: 0x262d39, skyLow: 0x3e454e, sky: 0xb4c0cc, ground: 0x7e8082, sunColor: 0xb2c2d2, far: [.40, .43, .48], lights: [-2, -1], exposure: 1.42, band: { rose: 0x8d949e, gold: 0xe8dcc8, width: [26, 100], height: [5, 24], gain: [.16, .66], out: [.8, 1] } },
      foundation: { stone: [0x83868a, 0x74777b, 0x909398], rock: [0x62656a, 0x54575c, 0x74777c], mist: 0x7d8792, deep: 0x3c434d, cool: 0xb0b8c2, unit: nightUnit(false) } },
    burn: { id: 'burn', glsl: PRE + GLSL.burn + POST, glslHead: HEAD + HEAD_NIGHT, eaveLights: false, far: farNight(true), dress: DRESS.burn, tint: [[.72, .60, .60], [1, 1, 1]],
      walls: { rose: 0xb89c90, terracotta: 0xbca490, ochre: 0xc8ba9e, sage: 0xb2b6a4, teal: 0xd0cabe, stone: 0xbab2a6 }, roofTop: 0x8f8a90, roofSide: 0x524d56, wood: 0xa08262, board: 0x7a5c44, step: 0xb4a69a, houseTop: 0xbfb0a2, crates: { 0x5f9c6c: 0xa08262, 0xc2624e: 0x86684e, 0x5b88c2: 0x6a5140 },
      sink: '.34', trim: 0x4c382c, ink: 0x1c1216, shade: 0x1a0e12, kerb: [.80, .75, .70, .90],
      mood: { haze: 0xe2a48c, skyMid: 0xb48490, skyTop: 0x5e6c98, skyLow: 0x9c6e68, sun: { dir: null, color: 0xffbd86, intensity: 2.4 }, hemi: { sky: 0xc8c4e4, ground: 0xa87e74, ambient: 1.95 }, exposure: 1.36, glow: 0xffc09a, motes: 0xff9a78 },
      night: { haze: 0x823a30, skyMid: 0x4e2a32, skyTop: 0x2e2638, skyLow: 0x702e26, sky: 0xb6a8cc, ground: 0xb0685c, sunColor: 0xc4a4b0, far: [.78, .56, .54], lights: [.8, 1.3], exposure: 1.46, band: { rose: 0xc83a1c, gold: 0xffb890, width: [40, 100], height: [9, 24], gain: [.62, .80], out: [.8, 1] } },
      foundation: { stone: [0x8c8078, 0x7c7069, 0x988c84], rock: [0x6a5a58, 0x5a4c4b, 0x7a6866], mist: 0xa04c3a, deep: 0x583838, cool: 0xb4a0ae, unit: nightUnit(true) } },
    sea: { id: 'sea', glsl: PRE + GLSL.sea + POST, glslHead: HEAD, far: farSea, dress: DRESS.sea, tint: [[.34, .42, .74], [1, 1, 1]],
      walls: { rose: 0xf3efe6, terracotta: 0xf6f4ef, ochre: 0xeef2f5, sage: 0xf5f1e6, teal: 0xd3e6f3, stone: 0xf4f4f2 }, roofTop: 0x5c96de, roofSide: 0xe9eef2, wood: 0xb59b7c, board: 0xa88f73, step: 0xf0f0ec, houseTop: 0x5c96de, crates: { 0x5f9c6c: 0xb59b7c, 0xc2624e: 0x9d8468, 0x5b88c2: 0x7f6b56 },
      ink: 0x1f3a63, shade: 0x1c3558, sink: '.20', trim: 0x9c8a74, kerb: [.075, .235, .60, .96],
      mood: { haze: 0xffe4cf, skyMid: 0xa3def0, skyTop: 0x2c86d6, skyLow: 0x66bccb, sun: { dir: null, color: 0xffdcae, intensity: 2.7 }, hemi: { sky: 0xd2e4ff, ground: 0x9cc0cc, ambient: 1.9 }, exposure: 1.12, glow: 0xffe9c8, motes: 0xeaf6ff },
      night: { haze: 0x3f78a8, skyMid: 0x1f4f8c, skyTop: 0x1a2f72, skyLow: 0x1c5a78, sky: 0x86aaf0, ground: 0x54789c, sunColor: 0xa8c8f0, far: [.13, .24, .46], ambient: 2.7, exposure: 1.2, band: { rose: 0xe87a90, gold: 0xffdcae, width: [26, 100], height: [5, 24], gain: [.34, .78], out: [.8, 1] } },
      foundation: { stone: [0xe9e2d2, 0xdcd4c2, 0xf0ebdf], rock: [0xd9c9ab, 0xc2b090, 0xe6dcc4], mist: 0x7fdcd8, deep: 0x2fa9b4, cool: 0xc2d6f0, walls: [0xffffff, 0xf4f4ee, 0xe6f0f4], roofs: [0x2a5cae, 0x3a6fc0, 0xf4f4ee, 0x24509c] } },
    ruins: { id: 'ruins', glsl: PRE + GLSL.ruins + POST, glslHead: HEAD, eaveLights: false, far: farRuins, dress: DRESS.ruins, tint: [[.42, .58, .56], [1, 1, 1]],
      walls: { rose: 0x6e746c, terracotta: 0x75766a, ochre: 0x697168, sage: 0x626e64, teal: 0x6b7672, stone: 0x767a70 }, roofTop: 0xa3a878, roofSide: 0x7d8064, wood: 0xa08d6c, board: 0x7f6f52, step: 0xa8a386, houseTop: 0xbfb892, crates: { 0x5f9c6c: 0xa08d6c, 0xc2624e: 0x86745a, 0x5b88c2: 0x6c5e48 },
      sink: '.34', trim: 0x6a5638, ink: 0x18241a, shade: 0x101d12, kerb: [.80, .76, .60, .82],
      mood: { haze: 0xf1ebbc, skyMid: 0xb4dcc0, skyTop: 0x3f98a2, skyLow: 0x86ab84, sun: { dir: null, color: 0xffecc8, intensity: 2.6 }, hemi: { sky: 0xd0eedc, ground: 0x8d9c6c, ambient: 1.95 }, exposure: 1.26, glow: 0xfff2c0, motes: 0xd8ffb8 },
      night: { haze: 0x3f7f78, skyMid: 0x1f5558, skyTop: 0x1a3e58, skyLow: 0x275248, sky: 0xa6d2c6, ground: 0x64785c, sunColor: 0xa8e0d0, far: [.11, .25, .26], exposure: 1.42, band: { rose: 0xb8b070, gold: 0xfff0b8, width: [26, 100], height: [5, 24], gain: [.30, .74], out: [.8, 1] } },
      foundation: { stone: [0x8b8970, 0x7a7a62, 0x9b9880], rock: [0x6f6a50, 0x5e5e46, 0x868060], mist: 0x86b27c, deep: 0x3c7a4a, cool: 0xb4d0b4,
        unit({ x, z, hw, y0, max, k, tri, lit, lin }) { const leaf = lin([0x3b7a2c, 0x55903a, 0x2a5e2c, 0x7aa548][(k * 4) | 0]), s = hw * (1.2 + .5 * k), y = Math.min(y0 + 5 + 4 * k, max - s), N = 7, R = [[s * .6, y - s * .6], [s, y], [s * .74, y + s * .5], [0, y + s * .8]]; // 樹冠
          for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832, m = (a + b) / 2, p = (t, [r, yy]) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r], c = lit([Math.cos(m) * .6, .1 + .35 * j, Math.sin(m) * .6], leaf, .55 + .25 * j); tri(p(a, R[j]), p(b, R[j]), p(b, R[j + 1]), c, c, c); if (j < 2) tri(p(a, R[j]), p(b, R[j + 1]), p(a, R[j + 1]), c, c, c); } return y + s * .8; } } },
    neon: { id: 'neon', glsl: PRE + GLSL.neon + POST, glslHead: HEAD, eaveLights: false, far: farNeon, dress: DRESS.neon, tint: [[1, 1, 1], [.8, .8, .8]],
      walls: { rose: 0xff3d9a, terracotta: 0xc04dff, ochre: 0x8f5bff, sage: 0x5a7bff, teal: 0xff62b8, stone: 0x7f8cff }, roofTop: 0x8b86bd, roofSide: 0x4a4478, wood: 0x9aa0b8, board: 0x5f6484, step: 0x6a70a0, houseTop: 0x9fa6c6, crates: { 0x5f9c6c: 0x9aa0b8, 0xc2624e: 0x7f84a4, 0x5b88c2: 0x666b8e },
      sink: '.40', trim: 0x5c5f90, ink: 0x0c0a20, shade: 0x0c0a24, kerb: [.80, .84, 1.0, .96],
      mood: { haze: 0xff9ebc, skyMid: 0xa27cee, skyTop: 0x2f52c4, skyLow: 0x8a5cae, sun: { dir: null, color: 0xffb0b0, intensity: 2.6 }, hemi: { sky: 0xc6c8ff, ground: 0xa886b8, ambient: 2.1 }, exposure: 1.3, glow: 0xffc4d8, motes: 0xe0c8ff },
      night: { haze: 0x7a3a92, skyMid: 0x3a2580, skyTop: 0x221f62, skyLow: 0x5a2a80, sky: 0xa8a8f4, ground: 0x9a6cae, sunColor: 0xb89cf4, far: [.52, .48, .80], lights: [.55, 1.15], exposure: 1.6, band: { rose: 0xf050a0, gold: 0xffb8d0, width: [26, 100], height: [5, 24], gain: [.34, .74], out: [.8, 1] } },
      foundation: { stone: [0x55588a, 0x474a78, 0x64669a], rock: [0x3e3f6c, 0x34345e, 0x4c4c80], mist: 0xb05ac0, deep: 0x3a2a78, cool: 0xb0acea, walls: [0x3c3c70, 0x48407c, 0x32386a], roofs: [0x7a74b8, 0x8f6cc0, 0x6a78c4, 0x9a6ab0],
        unit({ x, z, ax, az, hw, hd, y0, max, k, quad, lit, sink, lin }) { const wall = lin([0x34366a, 0x443a78, 0x2c3060][(k * 3) | 0]), glow = [[1.0, .16, .5], [.45, .2, 1], [.25, .36, 1]][(k * 7 | 0) % 3], px = -az, pz = ax, w = hw * .8, d = hd * .9, y1 = Math.min(y0 + 7 + 5 * k, max), P = (u, v, y) => [x + ax * u + px * v, y, z + az * u + pz * v]; // 低い塔：上の縁が光る
          for (const [u0, v0, u1, v1, nx, nz] of [[-w, -d, w, -d, -px, -pz], [w, -d, w, d, ax, az], [w, d, -w, d, px, pz], [-w, d, -w, -d, -ax, -az]]) { const c = lit([nx, 0, nz], wall), b = sink(c, y0); quad(P(u0, v0, y1), P(u1, v1, y1), P(u1, v1, y0), P(u0, v0, y0), c, c, b, b); quad(P(u0 * 1.02, v0 * 1.02, y1 - .3), P(u1 * 1.02, v1 * 1.02, y1 - .3), P(u1 * 1.02, v1 * 1.02, y1 - .75), P(u0 * 1.02, v0 * 1.02, y1 - .75), glow, glow, glow, glow); }
          const t = lit([0, 1, 0], lin(0x55508c)); quad(P(-w, -d, y1), P(w, -d, y1), P(w, d, y1), P(-w, d, y1), t, t, t, t); return y1; } } },
  };
  const NIGHT = PAIR?.[0] === 'dead' || id === 'dead' || id === 'burn' ? { eraFlick: { value: .8 } } : {};
  const W = window.skyWorld = ERAS ? twoEras(WORLDS[PAIR[0]], WORLDS[PAIR[1]]) : WORLDS[id];
  for (const W of ERAS ? PAIR.map(k => WORLDS[k]) : [WORLDS[id]]) { const e = 13 * Math.PI / 180, a = Math.atan2(.35, -.45) + 150 * Math.PI / 180; W.mood.sun.dir = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; } // mood.js の朝と同じ向き（影・日の当たる線は変えない）

  // 火の揺れ（燃える夜だけ）：壁の照り返しと遠くの炎の明るさ。数字 1 つを毎コマ動かすだけ。動きを減らす設定では揺らさない
  if (NIGHT.eraFlick) { if (!ERAS) W.uniforms = NIGHT;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, flick = now => { const t = now / 1000, v = still ? .8 : .78 + .12 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1) + .10 * Math.sin(t * 13.7 + 2) * Math.sin(t * 5.3); NIGHT.eraFlick.value = v; const m = (ERAS ? window.skyFarSceneryNext : id === 'burn' ? window.skyFarScenery : null)?.lights?.material; m?.color.setScalar(.72 + .35 * v); requestAnimationFrame(flick); }; requestAnimationFrame(flick); }
  // ---- 時代の切り替え（?eras=1） ------------------------------------------------------------------------------------------
  // 切り替えの瞬間に、組み立てる物・GPU へ送る物を作らない：町の塗りは 2 つの時代を 1 つのシェーダーに入れ、「波の位置」front（日の出の
  // 向きに沿った座標 m）より日の出の側が次の時代。遠景・土台・壁の飾りは時代ごとに 1 メッシュずつ先に作り、ホームで 1 回描いて送っておく。
  // 動くのは数字だけで、位置はランの時計 z.t だけで決まる（一時停止で止まり、やり直しで戻る）。
  function twoEras(A, B) {
    const era = window.skyEra = { from: A, next: B, at: 30, span: 3.8, front: { value: 1e4 }, dir: { value: [1, 0] }, k: 0, held: null, pairs: [], colours: [], hold(t) { era.held = t; } };
    const HEAD_ERA = `
    varying vec3 vTownPaletteB;
    uniform float eraFront; uniform vec2 eraDir;
    float eraSide(vec2 p) { return dot(p, eraDir) - eraFront; }
`;
    // 波の縁は、かたまりごとに変わる（ノイズで前後にずらす）。縁に細い白緑の光（黄・橙は目印の色なので使わない）
    const glsl = PRE + `
      float eD = eraSide(vTownPos.xz); bool eNear = abs(eD) < 12.;
      if (eNear) eD += 5. * (plasterNoise(vTownPos.xz * .5 + vTownPos.y * .37) - .5) + 1.6 * (plasterNoise(vTownPos.xz * 2.1 - vTownPos.y * 1.3) - .5);
      if (eD > 0.) { pal = vTownPaletteB; ${GLSL[B.id]} } else { ${GLSL[A.id]} }
      if (eNear) worldGlow += ${A.id === 'dead' ? 'vec3(.80, .92, 1.)' : 'vec3(.50, 1., .74)'} * (1.3 * exp(-abs(eD) * 7.) + .07 * exp(-abs(eD) * .8));` + POST;
    return { ...A, id: A.id + '-' + B.id, next: B, glsl, glslHead: A.glslHead + HEAD_ERA, uniforms: { eraFront: era.front, eraDir: era.dir, ...NIGHT }, sink: `(eraSide(vTownPos.xz) > 0. ? ${B.sink} : ${A.sink})` };
  }
  if (ERAS) {
    const era = window.skyEra, H = Math.hypot(W.mood.sun.dir[0], W.mood.sun.dir[2]); era.dir.value = [W.mood.sun.dir[0] / H, W.mood.sun.dir[2] / H];
    // 時代ごとのメッシュ：波の向こう側だけ描く。side = −1 今の時代／+1 次の時代。次の時代は、最初に 1 回描かれたら（＝送り終えたら）波まで隠す
    era.clip = (mesh, side, own = false) => { // own：見せる・隠すを自分で決めるメッシュ（遠くの灯り。dawn-clock.js）
      const m = mesh.material, key = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = shader => { Object.assign(shader.uniforms, W.uniforms, { eraKeep: { value: side } });
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vEra;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEra = (modelMatrix * vec4(transformed, 1.0)).xz;');
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vEra; uniform float eraFront, eraKeep; uniform vec2 eraDir;\nvoid main() {\nif ((dot(vEra, eraDir) - eraFront) * eraKeep < 0.) discard;'); };
      m.customProgramCacheKey = () => key() + '|era-clip';
      const pair = { mesh, side, sent: side < 0, on: true }; if (own) mesh.userData.era = pair; else era.pairs.push(pair);
      if (side > 0) mesh.onAfterRender = () => { pair.sent = true; };
      return mesh;
    };
    era.blend = (material, to) => { const from = material.color.clone(); era.colours.push({ material, from, to: from.clone().set(to) }); };   // 1 色だけの材質（板・積み荷・軒の木・輪郭線）は波の間に混ぜる
    const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    const FAR_EDGE = 640, NEAR = 55; let centre = null, sky = -1;
    // 波の位置：遠景を 0.7 秒で駆け抜け、見ている人のまわり ±55 m を 2.4 秒（そばほどゆっくり）、また速く去る
    const frontAt = t => t < .7 ? centre + NEAR + (FAR_EDGE - centre - NEAR) * (1 - t / .7) ** 2 : t < 3.1 ? (x => centre - NEAR * (.3 * x + .7 * x * x * x))((t - 1.9) / 1.2) : centre - NEAR - (FAR_EDGE + centre - NEAR) * ((t - 3.1) / .7) ** 2;
    era.update = () => {
      const game = window.__skyInternals; if (!game?.ue) return;
      const t = (era.held ?? (game.modeRef?.() === 'menu' ? 0 : game.z?.t || 0)) - era.at, on = t >= 0 && t < era.span;
      if (t < 0) centre = null; else centre ??= Math.max(-95, Math.min(95, game.Se.position.x * era.dir.value[0] + game.Se.position.z * era.dir.value[1]));
      era.front.value = t < 0 ? 1e4 : on ? frontAt(t) : -1e4; era.k = t < 0 ? 0 : on ? smooth((t - .3) / 2.9) : 1; era.running = on;
      for (const p of era.pairs) { const show = on || (p.side < 0 ? t < 0 : t >= era.span || !p.sent); if (p.on !== show) { p.on = show; p.mesh.visible = show; } }
      if (era.k !== sky && (era.k === 0 || era.k === 1 || Math.abs(era.k - sky) > .025) && window.skyDawnClock?.era) {
        sky = era.k; window.skyDawnClock.era(sky); for (const c of era.colours) c.material.color.copy(c.from).lerp(c.to, sky); }
    };
    const loop = () => { era.update(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    // 板・積み荷のように町の塗りを通らない 1 色の材質（look-pass.js が渡す）と、軒の木・輪郭線・漂う粒
    let looked = 0; const seen = new WeakSet(), wait = setInterval(() => { const game = window.__skyInternals; if (++looked > 240) return clearInterval(wait); if (!game?.ue || !window.skyLookInfo) return;
      game.ue.traverse(o => { for (const m of [o.material].flat()) { if (!m?.color || seen.has(m) || /town-palette/.test(m.customProgramCacheKey?.() || '')) continue; const hex = m.color.getHex();
        const to = o.name === 'Dust motes' ? W.next.mood.motes : hex === W.trim ? W.next.trim : hex === W.ink && m.side === 1 ? W.next.ink : null; if (to != null) { seen.add(m); era.blend(m, to); } } });
    }, 500);
  }

  function dress(game, W, side) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom, lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; }, pos = [], col = [];
    const sites = window.skyWallSites(game, W.dress.max, W.dress.apart), roofs = game.jn.filter(b => !b.hidden && !b.shape).map(b => b.maxY);
    for (const s of sites) { s.low = !roofs.some(y => Math.abs(y - s.y - .66) < .02);
      const P = (u, v, w) => [s.x + s.nx * w - s.nz * u, s.y + v, s.z + s.nz * w + s.nx * u], quad = (a, b, c, d, k) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) col.push(...k); };
      W.dress.paint(s, P, quad, lin); }
    const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3)); geometry.setAttribute('color', new Float32Attribute(new Float32Array(col), 3));
    const material = new Basic({ vertexColors: true }); material.side = 2; if (W.dress.glow) material.toneMapped = false;
    const mesh = new Mesh(geometry, material); mesh.name = 'World dress'; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; game.ue.add(mesh);
    if (side) window.skyEra.clip(mesh, side);
    const [n, d] = W.tint; const tint = p => material.color.setRGB(...n.map((v, i) => v + (d[i] - v) * p));
    return { id: W.id, sites: sites.length, triangles: pos.length / 9, mesh, tint };
  }
  let tries = 0; const timer = setInterval(() => { const game = window.__skyInternals; if (++tries > 600) return clearInterval(timer);
    if (!game?.ue || !game.Geom || !window.skyWallSites || !window.skyFarScenery || !window.skyStartReadiness?.ready) return;
    clearInterval(timer); try { const made = ERAS ? [dress(game, W, -1), dress(game, W.next, 1)] : [dress(game, W, 0)]; window.skyWorldInfo = made[0]; window.skyWorldTint = p => { for (const m of made) m.tint(p); }; window.skyDawnClock?.refresh?.(); } catch (error) { console.warn('world dress skipped', error); } }, 100);
})();

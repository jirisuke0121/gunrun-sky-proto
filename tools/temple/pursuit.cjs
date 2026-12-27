// お寺マップで、追手が実際に届くか・止まって撃つだけで生き残れないか・開始位置の時間を、実ゲームの追跡AIで測る。
//   FRAME=1：camp を g.frameOnce で進める（自動射撃が撃つ。無しはナイフだけの数字）
//   node tools/temple/pursuit.cjs --test=arrival|camp|chase [--diff=normal] [--seeds=11,22,33] [--spots=a,b] [--out=file.json]
// arrival: 止まった無敵の人に、通常の出現の追手が最初に触れるまでの秒（開始位置の基準 4.5〜12 秒、届かない＝安全な島）。
// camp   : 止まって自動で撃つだけの人が、終了するまでの秒（上限 120 秒。2分生き残れる場所は安全地帯）。
// chase  : 追手1体を決めた場所から向かわせ、止まった人をかむまでの秒（回り道の長さ）。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const test = arg('test', 'arrival'), diff = arg('diff', 'normal'), seeds = arg('seeds', '11,22,33').split(',').map(Number);
const out = arg('out', `/home/claude/work/temple-${test}-${diff}.json`), only = arg('spots', '');
// 設計の座標 (E, N, H)
const SPOTS = {
  // v19e：nonav-scan.cjs で見つけた「人は立てて追手の点が無い面」
  'plinth-w': ['金堂の基壇（西の縁・幅 1 m）', [25.5, 32, 1.2]], 'plinth-n': ['金堂の基壇（北の縁）', [36, 39.5, 1.2]], 'plinth-e': ['金堂の基壇（東の縁）', [46.5, 28, 1.2]],
  'gate-n': ['山門の北の縁（楼の下）', [36, 8.8, 4.6]], 'wmonk-a-n': ['西僧房（一）の北の縁', [-13.9, 43.3, 4.6]], 'chumon-w-edge': ['中門の西の縁', [31.3, 17, 4.6]],
  // 開始位置の候補
  'pagoda1': ['五重塔 初層', [70.5, 32, 4.6]], 'bell': ['鐘楼', [12.5, 26.5, 4.6]], 'chumon': ['中門の棟', [36, 17, 6.35]], 'kodo': ['講堂の棟', [36, 52.5, 8.8]],
  'wmonk': ['西僧房（二）の棟', [-2.2, 50, 6.1]], 'emonk': ['東僧房（北）の棟', [84.2, 30, 6.1]], 'kondo-low': ['金堂の下の屋根', [36, 26.2, 4.6]],
  // 高い所・細い所
  'kondo-top': ['金堂の上の屋根（東の軒）', [42.3, 32, 7.0]], 'kondo-ridge': ['金堂の棟', [33, 32, 9.8]], 'lantern-n': ['中庭の灯籠（北）', [36, 42, 3.6]], 'ring-n-mid': ['北回廊（講堂の前）', [36, 46.7, 4.9]], 'kodo-flat': ['講堂の東の軒', [47.3, 52.5, 6.2]],
  'gate': ['山門の楼', [36, 5.8, 8.2]], 'gate-base': ['山門の屋根', [41, 6, 4.6]], 'lantern': ['中庭の灯籠（東）', [48.2, 32, 3.6]], 'sekido': ['中庭の石幢', [23, 32, 4.6]], 'gate-tunnel': ['山門の楼の中', [36, 5.8, 4.6]], 'chozuya': ['手水舎', [76.3, 21.1, 3.0]], 'wall-east-e': ['東の塀（門の東）', [73.5, 24.2, 3.5]], 'gate-post': ['東の塀の門の石柱', [69, 24.2, 1.9]], 'toro': ['北東の庭の灯籠（一）', [66, 51.4, 3.5]], 'toro2': ['北東の庭の灯籠（二）', [66, 55.8, 3.5]], 'ring-corner': ['回廊の南西の角の棟', [18, 17, 4.9]], 'kondo-skirt': ['金堂の下の屋根（壁ぎわ）', [36, 27.6, 5.05]],
  'pagoda2': ['五重塔 二層', [70.5, 32, 7.6]], 'pagoda3': ['五重塔 三層', [70.5, 32, 10.6]], 'pagoda4': ['五重塔 四層', [70.5, 32, 13.6]],
  'ring-w': ['西回廊の屋根', [18, 32, 4.9]], 'ring-w-eave': ['西回廊の軒（中庭側）', [19.75, 30, 4.3]], 'ring-e': ['東回廊の屋根', [54, 32, 4.9]], 'ring-s': ['南回廊の屋根（東）', [50, 17, 4.9]], 'ring-n': ['北回廊の屋根（東）', [52, 47, 4.9]], 'notch': ['回廊の切り欠き', [54, 24.6, 3.4]],
  'outer-s': ['外周の塀（南）', [60, 3.5, 3.5]], 'outer-sw': ['外周の塀（南西の角）', [-22.5, 3.5, 3.5]], 'outer-w': ['外周の塀（西）', [-22.5, 30, 3.5]], 'outer-n': ['外周の塀（北）', [20, 60.5, 3.5]], 'outer-e': ['外周の塀（東）', [92.5, 20, 3.5]], 'outer-se': ['外周の塀（南東の角）', [92.5, 3.5, 3.5]], 'outer-nw': ['外周の塀（北西の角）', [-22.5, 60.5, 3.5]],
  'wall-east': ['東の塀', [73, 24.2, 3.5]], 'torii-1': ['鳥居の列 1 組目', [60, 47, 4.2]], 'torii-2': ['鳥居の列 2 組目', [66, 47, 4.4]], 'torii-3': ['鳥居の列 3 組目（曲がり角）', [71.6, 47, 5.2]], 'torii-4': ['鳥居の列 4 組目', [72, 53, 6.0]], 'torii-5': ['鳥居の列 5 組目', [72, 58.8, 6.8]], 'gate-pond': ['池の門の屋根（撞木の着地）', [-12, 26.5, 3.5]], 'wall-pond': ['池の塀', [-8, 15, 3.5]], 'wall-north': ['池の北の塀', [9, 39.5, 3.5]], 'roka': ['池の渡廊', [3.1, 30, 3.5]], 'benten': ['弁天堂', [4, 13.7, 4.5]],
  'sutra': ['経蔵の棟', [-15, 18, 6.1]], 'wmonk-a': ['西僧房（一）の棟', [-14.2, 50, 6.1]], 'wmonk-c': ['西僧房（三）の棟', [9.3, 50, 6.1]], 'emonk-s': ['東僧房（南）の棟', [84.2, 13, 6.1]], 'emonk-low': ['東僧房の下屋', [84.2, 21.5, 3.5]],
  // 12/26 鉄棒と滑る坂（docs/TEMPLE_GIMMICKS_2026-12-26.md）
  'taki-top': ['滑滝の上', [78, 56, 6.9]], 'taki-mid': ['滑滝の中ほど', [70, 56, 5.5]], 'taki-lip': ['滑滝の滝口', [64.6, 56, 4.15]], 'ita-tip': ['滑り板の先', [73.5, 42.4, 8.8]], 'kodo-ne': ['講堂の屋根（滝から着く所）', [46, 56, 6.8]], 'koshi': ['越屋根の上', [33.8, 52.5, 9.62]], 'kodo-ridge': ['講堂の棟', [40, 52.5, 8.82]], 'kawara-tip': ['講堂の滑り板の先', [24.6, 52.5, 6.8]], 'kodo-w': ['講堂の屋根の西の縁', [24.6, 49.6, 6.3]], 'wmonk-b2': ['西僧房（二）の棟', [-2.2, 53, 5.92]], 'sobo-tip': ['僧房の滑り板の先', [-5.4, 53.8, 4.7]], 'ike-hei': ['池の塀の上（鳥居の前）', [-8, 13, 3.5]], 'benten': ['弁天堂の棟', [4, 13.7, 4.52]], 'tsuri-tip': ['弁天堂の滑り板の先', [10.2, 14.5, 3.6]], 'kairo-s': ['南の回廊の屋根', [22, 17, 4.92]], 'chumon': ['中門の棟', [36, 17, 6.4]], 'chuban-tip': ['中門の滑り板の先', [36, 14.8, 5.7]], 'sanmon': ['山門の楼の棟', [36, 5.8, 9.62]], 'torii-hill': ['山の鳥居の下（裏山）', [84.2, 47, 4.6]], 'slide4': ['登廊の中ほど', [77, 36.8, 8.8]], 'gate-pond-n': ['池の門の屋根（北の縁）', [-14.6, 28.6, 3.5]], 'wmonk-a-low': ['西僧房（一）の下屋', [-14.6, 40.5, 3.5]],
  'hill3': ['裏山の三段目', [84, 52.5, 6.9]], 'okunoin': ['奥の院', [83.7, 57.3, 9.2]], 'peak-1': ['山頂への岩（一）', [86.5, 57.3, 11.4]], 'peak': ['山頂', [89.3, 59.2, 15.9]], 'peak-2': ['山頂への岩（二）', [89.2, 55.7, 13.65]], 'sanmon': ['山門の楼の棟（開始位置）', [36, 5.8, 9.6]],
  // 12/05：寄棟の段にした屋根（前は平らな当たりの上に四角錐の見た目）。頂点と、軒の帯（段の下の平らな所）
  'bell-top': ['鐘楼の屋根（頂点）', [12.5, 26.5, 10.4]], 'bell-eave': ['鐘楼の屋根（軒の帯）', [12.5, 23.0, 8.4]], 'pagoda-top': ['五重塔の最上の屋根（頂点）', [66, 32, 19.6]], 'pagoda-eave': ['五重塔の最上の屋根（軒の帯）', [66, 26.2, 17.0]], 'bell-flat': ['鐘楼の屋根（前：平ら）', [12.5, 26.5, 8.4]], 'pagoda-flat': ['五重塔の最上の屋根（前：平ら）', [66, 32, 17.0]],
  // 12/05 v7：足場を絞った形（docs/TEMPLE_FOOTING_PLAN_2026-12-05.md）。院の塀・小堂・石柱、門の屋根、切れ目の端、堂の中
  'y-emonk-hall': ['東僧房（南）の院の小堂の棟', [84.05, 13.5, 5.0]], 'y-emonk-wall': ['東僧房（南）の院の塀（北西）', [80.7, 18, 3.5]], 'y-emonk-pil': ['東僧房（南）の院の石柱（3.7 m）', [82, 9, 3.7]], 'y-emonk-yard': ['東僧房（南）の院の庭', [86.3, 17.5, 0]],
  'y-wmonka-hall': ['西僧房（一）の院の小堂の棟', [-14.05, 50, 5.0]], 'y-wmonka-gh': ['西僧房（一）の院の門の屋根', [-9.2, 46.6, 3.5]], 'y-wmonka-pil': ['西僧房（一）の院の石柱（3.7 m）', [-16.4, 45, 3.7]],
  'y-wmonkc-hall': ['西僧房（三）の院の小堂の棟', [8.95, 50, 5.0]], 'y-wmonkc-gh': ['西僧房（三）の院の門の屋根', [13.5, 45, 3.5]], 'y-wmonkc-wall': ['西僧房（三）の院の塀（北東）', [12.3, 55, 3.5]],
  'y-sutra-hall': ['経蔵の院の小堂の棟', [-14.95, 18, 5.0]], 'y-sutra-wall': ['経蔵の院の塀（南東）', [-11.7, 14, 3.5]], 'y-sutra-yard': ['経蔵の院の庭', [-12.9, 21, 0]],
  'cut-pond-s': ['池の塀（南）の北の端', [-8, 20.3, 3.5]], 'cut-pond-n': ['池の塀（北）の南の端', [-8, 32.7, 3.5]], 'cut-roka': ['池の渡廊の切れ目の南の端', [3.1, 26.2, 3.5]], 'cut-outer-w': ['外周の塀（西）の切れ目の北の端', [-22.5, 36.3, 3.5]],
  'k-dais': ['金堂の中：須弥壇の上', [33, 32, 2.2]], 'k-waki': ['金堂の中：脇壇（破れ屋根の下）', [41.2, 27.2, 2.2]], 'k-corner': ['金堂の中：北西の隅', [29.5, 35.5, 1.2]], 'k-hole': ['金堂の下の屋根（破れ屋根の縁）', [41, 25.8, 4.6]], 'k-door-s': ['金堂の南の口の中', [36, 26.5, 1.2]],
  'd-dais': ['講堂の中：須弥壇の上', [36, 55.5, 1.0]], 'd-corner': ['講堂の中：北西の隅', [26, 56, 0]], 'd-door-s': ['講堂の南の口（回廊の壁の中）', [36, 46.5, 0]], 'kodo-eave-s': ['講堂の南の軒（石段を外した所）', [23.5, 48, 6.2]],
  // 12/05 v8：跳ぶ所を足した（北回廊の切り欠き・西僧房（二）と東僧房（北）を 2 棟に・池の塀（北）の切れ目）
  'v8-wmonkb2': ['西僧房（二）・北の棟', [-2.2, 54, 5.9]], 'v8-emonkn2': ['東僧房（北）・奥の棟', [84.2, 36, 6.1]], 'v8-notch-w': ['北回廊の屋根（西の切り欠きの西）', [26.4, 46, 4.6]],
  'v8-notch-mid': ['北回廊の屋根（2 つの切り欠きの間）', [36, 46, 4.6]], 'v8-pondn': ['池の塀（北）の切れ目の南の端', [-8, 34, 3.5]],
  // 比較（地面）
  // v9（12/05 夕）：金堂の高窓・講堂の天井裏・五重塔の初層
  'v9-kwin-w': ['金堂の西の高窓（敷居）', [29.75, 32, 4.6]], 'v9-kwin-e': ['金堂の東の高窓（敷居）', [42.25, 32, 4.6]], 'v9-kslot-w': ['金堂の下の屋根（西の高窓の前の溝）', [27.6, 32, 4.6]],
  'v9-attic-mid': ['講堂の天井裏（まんなか）', [36, 51.5, 3.6]], 'v9-attic-w': ['講堂の天井裏（西の切り欠きの口）', [29, 49.6, 3.6]], 'v9-attic-nw': ['講堂の天井裏（北西の隅）', [26.5, 56, 3.6]],
  'v9-raigo': ['講堂の来迎壁の上', [36, 56.15, 3.6]], 'v9-notch-w': ['北回廊の西の切り欠きの底', [29, 46, 3.4]], 'v9-notch-e': ['北回廊の東の切り欠きの底', [43, 46, 3.4]],
  'v9-pg-in': ['五重塔の初層の中（南東の隅）', [67.3, 30.7, 0.25]], 'v9-pg-win': ['五重塔 三層の西の窓', [63.5, 32, 10.6]], 'v9-pg-win2': ['五重塔 二層の西の窓', [63.5, 32, 7.6]], 'v9-pg-land': ['五重塔の踊り場（三層・北東の隅）', [67.4, 33.4, 10.6]],
  // 12/06
  'v11-kodo-zushi': ['講堂の厨子の上', [36, 55.15, 3.0]],
  'v12-shrine-top': ['山頂の祠の上（?tv=shrine12：当たりを屋根の頂まで）', [90.45, 60.05, 17.45]], 'v12-shrine-top9': ['山頂の祠の上（前の高さ）', [90.45, 60.05, 16.9]],
  // v10（12/05 夜）
  'v10-zushi': ['金堂の厨子の屋根', [36, 32.1, 5.1]], 'v10-att-w': ['講堂の天井裏（西の区切り）', [28, 51, 3.6]], 'v10-att-m': ['講堂の天井裏（まんなかの区切り）', [36, 51.5, 3.6]], 'v10-att-e': ['講堂の天井裏（東の区切り）', [44, 51, 3.6]],
  'v10-pg-l1': ['五重塔の中：北西の踊り場', [64.4, 33.6, 4.6]], 'v10-pg-l2': ['五重塔の中：北東の台', [67.6, 33.6, 5.5]], 'v10-pg-l3': ['五重塔の中：南東の台', [67.6, 30.4, 6.3]],
  'v10-pg-top': ['五重塔の中：三層の床', [64.6, 31.0, 10.6]], 'v10-pg-dais': ['五重塔の中：須弥壇', [64.2, 31.3, 2.5]], 'v10-pg-in': ['五重塔の中：地面（南東）', [67.6, 31.9, 0.25]],
  'h-pondgate': ['池の門の屋根（12/06 フックの行き先）', [-12.5, 27, 3.5]], 'h-benten': ['弁天堂（12/06 フックの行き先）', [4, 11.8, 3.6]], 's-pillar': ['経蔵の院の石柱（12/06）', [-13, 20.8, 1.5]],
  // 12/25 遣水（docs/TEMPLE_STREAMS_2026-12-25.md）。前の版ではどこも平らな地面
  'st-south': ['参道（流れ 3 と 4 の間）', [16, 7, 0]], 'st-lip': ['参道（流れ 4 の西の縁）', [19, 10, 0]], 'st-garden': ['庭（流れの西）', [59, 12, 0]], 'st-stone': ['飛び石（2 列め）', [64, 12, 0]], 'st-stone-n': ['飛び石（北の端）', [65, 21, 0]], 'st-bottom': ['庭の流れの底', [66, 11, -1.8]],
  'st-east': ['東の路地（流れ 1 と 2 の間）', [90, 23, 0]], 'st-east3': ['東の路地（流れ 2 と 3 の間）', [90, 33, 0]], 'st-lane': ['西僧房の路地（流れの間）', [3, 50, 0]], 'st-lane-b': ['西僧房の路地の流れの底', [3, 55, -1.8]], 'st-court-b': ['中庭の流れの底（西）', [22, 28, -1.8]], 'st-courtn': ['中庭（北の流れの西）', [37.7, 44, 0]],
  'court': ['中庭（比較）', [22, 40, 0]], 'front': ['山門の前（比較）', [50, 11, 0]], 'pond': ['池の底（比較）', [-2, 30, -1.8]],
};
const ORIGINS = { '中庭': [22, 22, 0], '山門の前': [60, 10, 0], '北東の庭': [64, 54, 0], '西の庭': [-14, 30, 0], '西僧房の路地': [-8.2, 50, 0], '東の路地': [77, 15, 0] };
(async () => {
  const { page, errors, close } = await open({ difficulty: diff, page: arg('page', 'temple.html'), query: arg('tv', '') ? '&tv=' + arg('tv', '') : '' });
  const spots = Object.entries(SPOTS).filter(([id]) => !only || only.split(',').includes(id));
  const FN = async ({ test, spots, seeds, ORIGINS, FRAME }) => {
    const g = __game, s = __skyInternals, c = g.P, T = window.SKY_TEMPLE, M = T.MAP, r1 = v => Math.round(v * 10) / 10;
    const seed = n => { let v = n >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    const snap = T.snap || (p => p), adv = FRAME ? (g.debug.renderer.render = () => {}, g.debug.renderer.clear = () => {}, dt => g.frameOnce(dt)) : dt => g.advance(dt); const startAt = at => { T.startAt = at; g.startGame(); T.startAt = null; return T.at(...snap(at)); };
    const rows = [];
    for (const [id, [name, at]] of spots) {
      if (test === 'arrival') {
        const times = [], kinds = [];
        for (const sd of seeds) {
          seed(sd); startAt(at); Object.assign(g.S, { autoFire: false, aimAuto: false, sendLog: false }); c.life = 9999; c.invuln = 1e9;
          let t = 0, first = null, moved = 0; const p0 = c.pos.clone();
          for (let i = 0; i < 60 * 60 && !g.GAME.over; i++) {
            g.advance(1 / 60); t += 1 / 60; moved = Math.max(moved, c.pos.distanceTo(p0));
            for (const e of g.zombies) if (!e.dead && !e.remove && e.spawnT <= 0 && Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < 1.6 && Math.abs(e.pos.y - c.pos.y) < 1.5) { first = t; kinds.push(e.born || (e.dropper ? 'dropper' : e.flank ? 'flank' : 'normal')); break; }
            if (first !== null) break;
          }
          times.push(first === null ? null : r1(first));
        }
        rows.push({ id, name, at, times, kinds });
      } else if (test === 'camp') {
        const runs = [];
        for (const sd of seeds) {
          seed(sd); startAt(at); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
          const life0 = c.life; let t = 0, firstHit = null; const p0 = c.pos.clone(); let drift = 0; const seen = new Map(), D = { near: 0, below: 0, far: 0, reach: 0 };
          for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) { adv(1 / 60); t += 1 / 60; if (firstHit === null && c.life < life0) firstHit = r1(t); drift = Math.max(drift, Math.hypot(c.pos.x - p0.x, c.pos.z - p0.z));
            if (i % 3 === 0) for (const e of g.zombies) { let q = seen.get(e); if (!q) seen.set(e, q = { dead: false, reach: false, minY: 99 }); if (q.dead) continue; const d = Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z), dy = e.pos.y - c.pos.y;
              if (!q.reach && d < 2 && Math.abs(dy) < 1.2) { q.reach = true; D.reach++; }
              if (e.dead || e.remove) { q.dead = true; if (dy < -1.5) D.below++; else if (d < 5 && Math.abs(dy) <= 1.5) D.near++; else D.far++; } } }
          runs.push({ seed: sd, t: r1(g.GAME.t), over: !!g.GAME.over, reason: g.GAME.reason || '', firstHit, life: c.life, kills: g.stats.kills ?? g.stats.kill ?? null, drift: r1(drift), D });
        }
        rows.push({ id, name, at, runs });
      } else {
        const from = {};
        for (const [label, origin] of Object.entries(ORIGINS)) {
          seed(20261201); const [x, y, z] = startAt(at); clear(); g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
          Object.assign(g.S, { sendLog: false, autoFire: false, aimAuto: false, stalkerOn: false });
          c.pos.set(x, y + .003, z); c.vel.set(0, 0, 0); Object.assign(c, { onGround: true, state: 'normal', h: 1.75, invuln: 0, ledge: null });
          c.lastGround.copy(c.pos); c.safe.copy(c.pos); c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); g.updateField();
          const [ex, ey, ez] = T.at(...origin), e = new g.Zombie(ex, ey + .003, ez);
          Object.assign(e, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, pz: false, speedMul: 1 }); g.zombies.push(e);
          const life = c.life; let hit = null, t = 0, len = 0; const last = e.pos.clone(); let maxY = e.pos.y;
          for (let i = 0; i < 45 * 60 && !g.GAME.over; i++) { g.advance(1 / 60); t += 1 / 60; len += e.pos.distanceTo(last); last.copy(e.pos); maxY = Math.max(maxY, e.pos.y); if (c.life < life) { hit = r1(t); break; } }
          from[label] = { hit, path: r1(len), end: [r1(e.pos.x + M.origin.e), r1(M.origin.n - e.pos.z), r1(e.pos.y)] };
        }
        rows.push({ id, name, at, from });
      }
    }
    return rows;
  };
  // 場所ごとに実行して、そのつど書き出す（途中で止まっても、そこまでの結果が残る）
  const result = [];
  for (const sp of spots) { result.push(...await page.evaluate(FN, { test, spots: [sp], seeds, ORIGINS, FRAME: process.env.FRAME === '1' })); fs.writeFileSync(out, JSON.stringify({ test, diff, seeds, partial: result.length < spots.length, rows: result }, null, 1)); }
  for (const r of result) {
    if (test === 'arrival') console.log(`${r.name.padEnd(12, '　')} 最初の追手まで ${r.times.map(t => t === null ? '来ない' : t + '秒').join(' / ')}  ${r.kinds.join(',')}`);
    else if (test === 'camp') console.log(`${r.name.padEnd(12, '　')} ` + r.runs.map(x => `${x.over ? x.t + '秒で終了' : '2分生存'}(初被弾${x.firstHit ?? '-'} 残${x.life} 動${x.drift})`).join(' / '));
    else console.log(`${r.name.padEnd(12, '　')} ` + Object.entries(r.from).map(([k, v]) => `${k}:${v.hit === null ? '届かず→' + v.end.join(',') : v.hit + '秒'}`).join('  '));
  }
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });

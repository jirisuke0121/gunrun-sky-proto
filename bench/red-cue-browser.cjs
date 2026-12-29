// 2 段の合図（12/10、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 27 章、parry.js・auto-dodge.js）を実ページで確かめる。
//   1 合図はオレンジで出て、噛みつきの 0.15 s 前から赤（合図の要素に two・red のクラス）。
//   2 床で赤のときに押す → 跳び上がって追手を蹴る（kick・赤）。近くに乗れる物があればその上（床より 0.45 m 以上高い・追手の経路の点がある）。噛まれない。
//   3 床でオレンジのときに押す → 今までの技（赤ではない）。12/10 から着地は床へだけ（物の上へ乗らない）。赤で倒した相手のよろけは、オレンジより長い（＋0.8 s）。
//   4 空中でオレンジのときに押す → 蹴っても乗れる物へは降りない（床へだけ）。
//   5 ?parryRed=0 は 1 段（前）：合図に two のクラスが付かない。
//   7 赤で押すたびに、物の上へ行かなかった理由が記録される（counts.redLog → プレイ記録の diagnostics.perf.autoDodge）。?redWhy=1 では画面に出る（設計書 27.3）。
//   node bench/red-cue-browser.cjs [--page=index.html] [--port=8876] [--tries=16]（CI の寺は --tries=48）
const assert = require('node:assert/strict');
const { open } = require('../tools/temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const file = arg('page', 'index.html'), port = +arg('port', 8876), tries = +arg('tries', 16), part = arg('part', 'all');

async function run(query, body, opts) {
  const { page, errors, close } = await open({ page: file, port, query: '&campRush=0&returnRush=0&loopRush=0&pack=0&flingFoe=0&dodgeSlow=1' + (file.startsWith('index') ? '&roofs=0' : '') + query, difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && __skyInternals.Jt.some(z => !z.dead));
    // 絵は描かない（合図は HUD の要素とカメラの向きだけで決まる。CI のソフトウェア描画では 1 本に 30 分以上かかった）。
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    const r = await page.evaluate(body, opts);
    return { r, errors: errors.filter(e => !/favicon|Failed to load resource/.test(e)) };
  } finally { await close(); }
}

// 場面：足場の点 a（跳ぶ所）と、2.2〜3.3 m 先で 0.6〜2.2 m 高い点 b（乗れる物）。追手は a の、b と反対側 1.6 m（同じ床）で構える。
// side：1 なら追手は a の、b の側 1.2 m（人と物の間。12/11、設計書 27.7＝前宙で越えて物の上へ）。stick：押す間スティックを倒すキー（体の前＝追手の方）。
function scenes({ tries, modes, dyMin = .6, dyMax = 2.2, dMin = 2.2, dMax = 3.3, clear = 2.8, side = -1, stick = null, lonely = false, big = false }) {
  const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, dt = 1 / 60, n = g.NAV.nodes;
  // 12/11：ランの時計は 60 秒で止める（16 場面で 41〜47 秒。48 場面だと 2 分を越えてランが終わり、記録の回数がランごとに 0 に戻る＝auto-dodge.js の lastRunT）。
  //   1 コマ（1/60 s）ずつ戻すだけなので、ランが変わったとは数えない。
  const step = () => { g.frameOnce(dt); if (g.GAME.t > 60) g.GAME.t = 60; };
  g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
  g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  // 12/29：追手を置く点の真下に床があるか。経路の点は 1 m おきに丸めるので、屋根の端では床の無い所に置いてしまい、追手が町の外へ落ちて消え、以後の場面が全部「追手なし」になっていた（旧市街の (25, 10.7, -8)）。
  const floorAt = (x, y, z) => s.jn.some(b => !b.off && b.type !== 'mono' && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && Math.abs(b.maxY - y) < .35);
  const pairs = [];
  for (let i = 0; i < n.length; i += 3) {
    const a = n[i];
    for (let j = 0; j < n.length; j += 2) {
      const b = n[j], dy = b.y - a.y; if (dy < dyMin || dy > dyMax) continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < dMin || d > dMax) continue;
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, zd = side > 0 ? -1.2 : 1.6, zx = a.x - ux * zd, zz = a.z - uz * zd;
      if (!(g.nodeAt(zx, a.y + .1, zz) >= 0) || Math.abs(n[g.nodeAt(zx, a.y + .1, zz)].y - a.y) > .3 || (side > 0 && d < 2.8) || !s.oe(a.x, a.y + .05, a.z, .35, clear) || !s.oe(zx, a.y + .05, zz, .35, 1.8) || !floorAt(zx, a.y, zz)) continue;   // 12/26：追手の体も入る所だけ（寺の遣水の底は幅 3 m で、1.6 m 後ろは岸の中。追手が岸の上へ押し出されて場面が崩れていた）
      // lonely：a のまわり 4.6 m に乗れる高さの点が無い（＝近くの物へは行けない。遠い物への場面、設計書 27.9）
      //   lonely 'away'：追手と反対の側（蹴りが探す半円）にだけ無い（＝前宙で越える段の場面、設計書 27.7）
      if (lonely && n.some(m => { const h = m.y - a.y, md = Math.hypot(m.x - a.x, m.z - a.z); if (h < .4 || h > 4.2 || md >= 4.6) return false;
        return lonely !== 'away' || ((m.x - a.x) * ux + (m.z - a.z) * uz) * side <= .1 * md; })) continue;
      pairs.push({ a, ux, uz }); break;
    }
  }
  const pick = []; for (let k = 0; k < tries && pairs.length; k++) pick.push(pairs[Math.floor((k * 0.618034 % 1) * pairs.length)]);
  const out = {};
  for (const mode of modes) {
    const [from, tier] = mode.split('-'), res = [];
    for (const q of pick) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
      A.reset(); P.reset(); P.cool = 3; skyDodgeShow.reset?.(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel?.();
      const air = from === 'air';
      c.pos.set(q.a.x, q.a.y + (air ? .8 : 0), q.a.z); c.vel.set(0, air ? 3 : 0, 0); c.state = 'normal'; c.onGround = !air; c.coyote = 0; c.jumpBuf = 0; c.invuln = 0; c.life = 3; c.airT = air ? .3 : 0;
      c.yaw = Math.atan2(q.ux * -side, q.uz * -side);   // 体の前＝追手の方
      { const zd = side > 0 ? -1.2 : 1.6; Z.pos.set(q.a.x - q.ux * zd, q.a.y, q.a.z - q.uz * zd); } Z.vel.set(0, 0, 0);
      if (stick) g.keys[stick] = true;
      Object.assign(Z, { stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, boss: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true });
      if (big === 'boss') Object.assign(Z, { boss: true, r: .38, h: 2.2 });   // 大物（ボス。boss-zombie.js の dress と同じ当たり）
      else if (big) Object.assign(Z, { stalker: true, hp: Infinity, r: .42, h: 2.4 });   // 追跡者（今は出ない。エンジンの Bv と同じ当たり）
      // 赤：噛みつきの 0.12 s 前。オレンジ：0.27 s 前（合図から 0.18 s 後）。床の場面は、押すまで人を床に留める。
      const until = tier === 'red' ? .12 : .27;
      const cls = { orange: null, red: null };
      for (let i = 0; i < 40 && !(Z.atkT <= until); i++) {
        if (!air) { c.pos.set(q.a.x, q.a.y, q.a.z); c.vel.set(0, 0, 0); }
        // 追手が人と物の間にいる場面（side 1）は、押すまで追手もその場に留める（1.2 m から歩いて人をすり抜け、反対側へ回ってしまう）。
        if (side > 0) { Z.pos.set(q.a.x + q.ux * 1.2, q.a.y, q.a.z + q.uz * 1.2); Z.vel.set(0, 0, 0); }
        step();
        const e = document.getElementById('parrySense');
        if (e && !e.hidden) { const k = e.classList.contains('red') ? 'red' : 'orange'; cls[k] = cls[k] || [...e.classList].join(' '); }
      }
      const tierBefore = P.tier, shownBefore = P.shown, logN = A.counts.redLog?.length ?? 0, logT = A.counts.redLog?.at?.(-1);
      key('Space', 'keydown'); step(); key('Space', 'keyup');
      const rl = A.counts.redLog || [], rw = rl.length !== logN || rl.at(-1) !== logT ? rl.at(-1) : null;
      const note = document.getElementById('redWhyNote');
      const wished = !!JSON.parse(document.body.dataset.skyAutoDodge || '{}').wished;
      if (stick) g.keys[stick] = false;
      const fl = A.flight, kind = fl?.kind || null, red = !!fl?.red, up = !!fl?.up, planY = fl?.landY ?? null, tierPick = fl ? A.lastChoice?.tier ?? null : null, total = fl ? +fl.total.toFixed(2) : null;
      const stunStart = +Z.stun.toFixed(2);
      // zEarly：押してから 0.3 s 後（技の間）に、追手が元の所からどれだけ動いたか（蹴り飛ばされたか）。
      const z0 = [Z.pos.x, Z.pos.z]; let zEarly = null; const zReacts = new Set();
      let landed = -1; for (let i = 0; i < 300; i++) { step(); { const rt = window.skyDodgeShow?.reactType?.(Z); if (rt) zReacts.add(rt); } if (i === 17) zEarly = +Math.hypot(Z.pos.x - z0[0], Z.pos.z - z0[1]).toFixed(2); if (!A.flying && (c.onGround || c.state === 'slide')) { landed = i; break; } }   // 12/27：着いた先が滑る坂（寺の滑り板）なら、滑り始めた所を着地と数える（その先は坂が運ぶ。38 m 先の屋根まで飛んで「行き過ぎ」になっていた）
      if (!s.Jt.includes(Z)) throw new Error('追手が町の外へ落ちて、残りの場面を試せない ' + JSON.stringify([mode, q.a.x, q.a.y, q.a.z]));
      const y = c.pos.y, moved = +Math.hypot(c.pos.x - q.a.x, c.pos.z - q.a.z).toFixed(2);
      res.push({ zEarly, zReacts: [...zReacts], shownBefore, big: !!fl?.big, zFall: !!(Z.fall || Z.rise), tierPick, total, moved, toward: +(((c.pos.x - q.a.x) * q.ux + (c.pos.z - q.a.z) * q.uz) * side).toFixed(2), zAt: +(((Z.pos.x - q.a.x) * q.ux + (Z.pos.z - q.a.z) * q.uz) * side).toFixed(2), at: [+q.a.x.toFixed(1), +q.a.y.toFixed(1), +q.a.z.toFixed(1)], tierBefore, lastTier: P.lastTier, kind, red, up, dy: +(y - q.a.y).toFixed(2), landed, life: c.life,
        // 着地は勢いで計画した点を 0.3 m ほど行き過ぎるので、まわり 0.5 m も見る（寺の (12, 0, 3)：行き過ぎが 1 cm 違うだけで、真下に経路の点が無い回があった）。
        node: [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5], [.35, .35], [.35, -.35], [-.35, .35], [-.35, -.35]].some(([ox, oz]) => g.nodeAt(c.pos.x + ox, y + .1, c.pos.z + oz) >= 0), stunStart, cls, last: P.last, state: c.state, plan: planY === null ? null : +(planY - q.a.y).toFixed(2),
        why: rw?.why ?? null, obj: rw?.obj ?? null, wished, zStun: +Z.stun.toFixed(2), zMoved: +Math.hypot(Z.pos.x - (q.a.x - q.ux * (side > 0 ? -1.2 : 1.6)), Z.pos.z - (q.a.z - q.uz * (side > 0 ? -1.2 : 1.6))).toFixed(2), note: rw && note ? note.textContent : null });
    }
    out[mode] = res;
  }
  const perf = window.skyPerfTrace?.snapshot?.()?.autoDodge;
  return { pairs: pairs.length, out, redWhy: A.counts.redWhy, perfLog: perf ? { n: perf.redLog?.length ?? -1, why: perf.redWhy } : null };
}

// 計画した面に着いたか。階段・坂の段に着くときは、次の段（1 歩 0.42 m 以内）に乗ることがある（12/29：橋の下のアーチの先の床 (32, 0, −7) から、橙の階段の 3.4 m の段を狙って 3.8 m の段に着いた。
//   12/30：大物の側にも同じ決まりを使う。(35, 2.6, 11) から階段の 4.6 m の段を狙い、隣の 5.0 m の段に触れてから 4.6 m に立つ回が 4 回に 1 回ほどあった）。
const onPlan = x => Math.abs(x.dy - x.plan) < .3 || (x.dy > x.plan && x.dy - x.plan <= .42);

// 大物（10a ボス・10b 追跡者）。`--part=big` でここだけ、`--part=main` でここ以外（CI は 2 つの仕事に分ける）。
async function bigPart() {
  // 10a 大物（ボス。boss-zombie.js＝実際のランに出る大きい追手。12/11 夜、設計書 27.10。本人「折衷案：踏めるが倒れない」）：
  //     合図・合わせ方はほかの追手と同じ（オレンジでも赤でも技が出る）・倒れない／飛ばされない（のけぞる・沈むだけ）・足が止まるのは短い・
  //     踏む高さは見た目の頭（2.4 m）。?redBig=0 は前（ほかの追手と同じに倒れる）。
  { const FALLS = ['down', 'kickUp', 'crash', 'pressDown', 'sinkDown'], falls = x => x.zReacts.some(t => FALLS.includes(t));
    const N = await run('', scenes, { tries: 8, modes: ['ground-red'] });
    const nd = N.r.out['ground-red'].filter(x => x.kind);
    assert.ok(nd.length >= 4 && nd.filter(falls).length >= nd.length * .7 && nd.every(x => !x.big), `（比べる相手）ふつうの追手は赤の技で倒れる ${JSON.stringify(nd.map(x => [x.kind, x.zReacts]))}`);
    const B = await run('', scenes, { tries: Math.max(tries, 16), modes: ['ground-red', 'ground-orange'], big: 'boss' });
    const br = B.r.out['ground-red'], bo = B.r.out['ground-orange'], brDone = br.filter(x => x.kind), boDone = bo.filter(x => x.kind);
    const kinds = l => l.reduce((m, x) => { m[x.kind] = (m[x.kind] || 0) + 1; return m; }, {});
    console.log(`  ボス：赤 ${JSON.stringify({ n: br.length, done: brDone.length, kinds: kinds(brDone), up: brDone.filter(x => x.up).length, stun: brDone.map(x => x.stunStart), reacts: [...new Set(brDone.flatMap(x => x.zReacts))] })}／オレンジ ${JSON.stringify({ n: bo.length, done: boDone.length, kinds: kinds(boDone), stun: boDone.map(x => x.stunStart), reacts: [...new Set(boDone.flatMap(x => x.zReacts))] })}`);
    assert.ok(brDone.length >= br.length * .6 && boDone.length >= bo.length * .5, `ボス：赤でもオレンジでも技が出る（${brDone.length}/${br.length}・${boDone.length}/${bo.length}）`);
    for (const x of brDone) assert.ok(x.big && x.red && x.shownBefore === 'red' && x.landed >= 0 && x.life === 3, `ボス：赤の技で噛まれずに着地 ${JSON.stringify(x)}`);
    for (const x of boDone) assert.ok(x.big && !x.red && x.shownBefore === 'orange' && x.landed >= 0 && x.life === 3, `ボス：オレンジの技で噛まれずに着地 ${JSON.stringify(x)}`);
    for (const x of [...brDone, ...boDone]) assert.ok(x.stunStart > 0 && x.stunStart <= 1.6 && !falls(x) && x.zEarly < .3, `ボスは倒れない・飛ばされない・足が止まるのは短い ${JSON.stringify([x.kind, x.stunStart, x.zReacts, x.zEarly])}`);
    assert.ok(brDone.filter(x => x.up).length >= 2, 'ボスを踏み台に物の上へ');
    assert.deepEqual(B.errors, [], 'ページのエラーなし（ボス）');
    const F = await run('', scenes, { tries: Math.max(tries, 32), modes: ['ground-red'], dyMin: .5, dyMax: 3.6, dMin: 4.8, dMax: 6.3, clear: 4.6, side: 1, lonely: true, big: 'boss' });
    const fs = F.r.out['ground-red'].filter(x => x.tierPick === 'farStep');
    console.log(`  ボスの頭を踏む（farStep）：${JSON.stringify({ n: F.r.out['ground-red'].length, far: fs.length, dy: fs.map(x => x.dy), reacts: [...new Set(fs.flatMap(x => x.zReacts))] })}`);
    assert.ok(fs.length >= 2, `ボスの頭を踏んで遠い物へ（${fs.length}）`);
    for (const x of fs) assert.ok(x.big && x.landed >= 0 && x.life === 3 && onPlan(x) && !falls(x) && x.zEarly < .3, `ボスの頭を踏んで着地・ボスは倒れない ${JSON.stringify(x)}`);
    const off = await run('&redBig=0', scenes, { tries: 8, modes: ['ground-red'], big: 'boss' });
    const od = off.r.out['ground-red'].filter(x => x.kind);
    assert.ok(od.length >= 4 && od.every(x => !x.big) && od.filter(falls).length >= od.length * .7, `?redBig=0 はボスもほかの追手と同じに倒れる ${JSON.stringify(od.map(x => [x.kind, x.zReacts]))}`); }
  // 10b 追跡者（stalker。今はどの難易度にも出ない不死身の追手。12/11 夜、設計書 27.10。本人「折衷案：踏めるが倒れない」）：合図は赤になるまで灰色・オレンジの間の押しは合わない・
  //    赤で押すと踏み台にして技が出る（蹴る・手をつく・踏む）・大物は倒れない・飛ばされない・よろけは短い（0.5 s＋当たるまで）。?redBig=0 は前（かわせない）。
  { const B = await run('', scenes, { tries: Math.max(tries, 16), modes: ['ground-red', 'ground-orange'], big: true });
    const br = B.r.out['ground-red'], bo = B.r.out['ground-orange'], brDone = br.filter(x => x.kind);
    console.log(`  大物：赤 ${JSON.stringify({ n: br.length, done: brDone.length, kinds: brDone.reduce((m, x) => { m[x.kind] = (m[x.kind] || 0) + 1; return m; }, {}), up: brDone.filter(x => x.up).length, stun: brDone.map(x => x.stunStart), zEarly: brDone.map(x => x.zEarly) })}／オレンジ ${JSON.stringify({ n: bo.length, done: bo.filter(x => x.kind).length, shown: [...new Set(bo.map(x => x.shownBefore))] })}`);
    assert.ok(brDone.length >= br.length * .6, `大物：赤で押すとたいてい技が出る（${brDone.length}/${br.length}）`);
    for (const x of brDone) {
      assert.ok(x.big && x.red && x.lastTier === 'red' && x.shownBefore === 'red' && x.landed >= 0 && x.life === 3 && x.node, `追跡者：赤の技で噛まれずに着地 ${JSON.stringify(x)}`);
      assert.ok(['kick', 'over', 'crowd'].includes(x.kind), `大物には蹴る・手をつく・踏む技だけ ${x.kind}`);
      assert.ok(x.stunStart > 0 && x.stunStart <= 1.5 && !x.zFall && x.zEarly < .3, `大物は倒れない・飛ばされない・よろけは短い ${JSON.stringify(x)}`);
    }
    assert.ok(brDone.filter(x => x.up).length >= 2, '大物を踏み台に物の上へ');
    // 合図が出ない場面（寺で、追手が合図の範囲の外にいる組）もあるので、「灰色か、出ていない」。オレンジ・赤に見えていたら誤り。
    for (const x of bo) assert.ok(!x.kind && (x.shownBefore === 'gray' || x.shownBefore === null) && (x.last === 'big' || x.last === 'timing' || x.last === 'mash'), `追跡者：オレンジの間は灰色・押しても技は出ない ${JSON.stringify([x.kind, x.shownBefore, x.last])}`);
    assert.ok(bo.filter(x => x.shownBefore === 'gray').length >= bo.length * .6, `追跡者：オレンジの間はたいてい灰色の合図が出ている ${JSON.stringify(bo.map(x => x.shownBefore))}`);
    assert.ok(bo.some(x => x.last === 'big'), '大物：灰色の間の押しは big');
    { const c = br.find(x => x.cls.orange && x.cls.red); assert.ok(c && /\bcool\b/.test(c.cls.orange) && !/\bcool\b/.test(c.cls.red) && /\bred\b/.test(c.cls.red), `大物の合図：灰色 → 赤 ${JSON.stringify(br.map(x => x.cls))}`); }
    assert.deepEqual(B.errors, [], 'ページのエラーなし（大物）');
    // 遠い物へ：頭（2.4 m）を踏んで前宙。
    const F = await run('', scenes, { tries: Math.max(tries, 32), modes: ['ground-red'], dyMin: .5, dyMax: 3.6, dMin: 4.8, dMax: 6.3, clear: 4.6, side: 1, lonely: true, big: true });
    const fs = F.r.out['ground-red'].filter(x => x.tierPick === 'farStep');
    console.log(`  大物の頭を踏む（farStep）：${JSON.stringify({ n: F.r.out['ground-red'].length, far: fs.length, dy: fs.map(x => x.dy), moved: fs.map(x => x.moved) })}`);
    assert.ok(fs.length >= 2, `大物の頭を踏んで遠い物へ（${fs.length}）`);
    for (const x of fs) assert.ok(x.big && x.landed >= 0 && x.life === 3 && onPlan(x) && !x.zFall && x.zEarly < .3, `大物の頭を踏んで着地・大物は倒れない ${JSON.stringify(x)}`);
    const off = await run('&redBig=0', scenes, { tries: 6, modes: ['ground-red'], big: true });
    assert.ok(off.r.out['ground-red'].every(x => !x.kind && x.shownBefore === null), '?redBig=0 は追跡者に合図を出さない・かわせない'); }
}

(async () => {
  if (part === 'big') { await bigPart(); console.log('red-cue-browser (big): ok'); return; }
  const modes = ['ground-red', 'ground-orange', 'air-orange'];
  const { r, errors } = await run('&redWhy=1', scenes, { tries, modes });
  const sum = m => { const L = r.out[m]; return { n: L.length, done: L.filter(x => x.kind).length, kick: L.filter(x => x.kind === 'kick').length, red: L.filter(x => x.red).length, up: L.filter(x => x.up).length }; };
  for (const m of modes) console.log(`red-cue-browser ${file} ${m}: ${JSON.stringify(sum(m))}`);
  const gr = r.out['ground-red'], go = r.out['ground-orange'], ao = r.out['air-orange'];
  // 1 合図の色
  const any = L => L.find(x => x.cls.orange && x.cls.red);
  assert.ok(any(gr), `赤の場面で、合図はオレンジ → 赤 ${JSON.stringify(gr.map(x => x.cls))}`);
  assert.ok(/\btwo\b/.test(any(gr).cls.orange) && !/\bred\b/.test(any(gr).cls.orange) && /\bred\b/.test(any(gr).cls.red), '合図のクラス two・red');
  assert.ok(gr.every(x => !x.kind || x.tierBefore === 'red') && go.every(x => !x.kind || x.tierBefore === 'orange'), '押す前の合図の段');
  // 2 床で赤
  const grDone = gr.filter(x => x.kind);
  assert.ok(grDone.length >= gr.length * .6, `床で赤：たいてい技が出る（${grDone.length}/${gr.length}）`);
  for (const x of grDone) {
    assert.ok(x.red && x.lastTier === 'red' && x.landed >= 0 && x.life === 3, `床で赤：赤の技で噛まれずに着地 ${JSON.stringify(x)}`);
    assert.ok(x.node, `着地点に追手の経路の点 ${JSON.stringify(x)}`);
    if (x.up && Math.abs(x.dy) >= .05) assert.ok(x.dy > .4 && x.dy < 4.1, `乗れる物の高さ ${JSON.stringify(x)}`);
  }
  // 12/26：3.6 m の屋根へ壁ぎわから蹴り上がる弧は、縁をかすめて元の床へ戻ることがまれにある（寺の (-5, 0, -22)。遣水の前の地形でも同じ。噛まれずに着くことは上で見ている）。20 回に 1 回までは通す。
  { const back = grDone.filter(x => x.up && Math.abs(x.dy) < .05); assert.ok(back.length <= Math.ceil(grDone.length * .05), `床で赤：物の上へ行くはずが元の床へ戻る ${back.length}/${grDone.length} ${JSON.stringify(back)}`); }
  // 12/21：前は「6 割以上が蹴り」だったが、町ぜんたいでは技が出る場面の 65%（tools/red-reach.cjs：蹴り 35.3／全部 54.0）で、試す 16 か所が
  // 入れ替わるだけで割れた。どれも赤の技か（x.red）は上で見ているので、ここは蹴りが 3 割以上あることだけを見る。
  const grKinds = grDone.reduce((a, x) => (a[x.kind] = (a[x.kind] || 0) + 1, a), {});
  assert.ok((grKinds.kick || 0) >= grDone.length * .3, `床で赤：蹴りが出る ${JSON.stringify(grKinds)}`);
  assert.ok(grDone.filter(x => x.up).length >= 3, `床で赤：乗れる物へ着地する（${grDone.filter(x => x.up).length}）`);
  // 3 床でオレンジ
  const goDone = go.filter(x => x.kind);
  assert.ok(goDone.length >= go.length * .5, `床でオレンジ：たいてい技が出る（${goDone.length}/${go.length}）`);
  for (const x of goDone) assert.ok(!x.red && x.lastTier === 'orange' && x.landed >= 0 && x.life === 3, `床でオレンジ：今までの技 ${JSON.stringify(x)}`);
  // 12/10（設計書 27.4。本人「オレンジでは物に乗れなくていい」）：床でオレンジのときは物の上へ着地しない（段の下へは降りる）。
  // 12/27：寺の遣水の底（-1.8 m）からは、岸の壁を蹴った弧が岸＝いつもの床へ着くことがある（同じ場所を公開中の版でも試して 48 回中 5 回。場所の選ばれ方で出たり出なかったりする）。岸まではよい
  // 12/29：西の広場の箱のあいだ (-37, 0, 10) では、壁を蹴って床へ戻る弧が 1.3 m の箱に掛かる（?ways=0 の前の町でも同じ場面で同じ）。歩いて登れる高さ（1.35 m）までの 1 回は通す。
  { const on = goDone.filter(x => !(x.dy <= .45 || (x.at[1] < -1.5 && x.at[1] + x.dy <= .05))); assert.ok(on.length <= 1 && on.every(x => x.dy <= 1.35), `床でオレンジ：物の上へ乗らない ${JSON.stringify(on)}`); }
  console.log(`  床でオレンジの着地の高さ：${JSON.stringify(goDone.map(x => x.dy))}`);
  const avg = L => L.reduce((a, x) => a + x.stunStart, 0) / Math.max(1, L.length);
  const redKick = grDone.filter(x => x.kind === 'kick');
  console.log(`  相手のよろけ（技の始め）：赤の蹴り ${avg(redKick).toFixed(2)} s／オレンジの技 ${avg(goDone).toFixed(2)} s`);
  assert.ok(avg(redKick) > avg(goDone) + .3, '赤で倒した相手のよろけは長い');
  // 4 空中でオレンジ：床へだけ
  assert.ok(ao.every(x => !x.up), `空中でオレンジ：乗れる物へは降りない ${JSON.stringify(ao.filter(x => x.up))}`);
  assert.ok(ao.filter(x => x.kind === 'kick').length >= 3, '空中でオレンジ：蹴りは出る');
  assert.deepEqual(errors, [], 'ページのエラーなし');
  // 7 物の上へ行かなかった理由（計測）
  const whyOf = L => L.reduce((o, x) => (x.why && (o[x.why] = (o[x.why] || 0) + 1), o), {});
  console.log(`  理由（床で赤）：${JSON.stringify(whyOf(gr))}／記録 ${JSON.stringify(r.perfLog)}`);
  if (process.env.RED_WHY_DETAIL) for (const x of gr.filter(x => x.why && x.why !== 'ok')) console.log('   ', JSON.stringify({ at: x.at, why: x.why, obj: x.obj, note: x.note }));
  for (const x of gr) {
    if (x.lastTier !== 'red') continue;
    assert.ok(x.why, `赤で押したら理由が記録される ${JSON.stringify(x)}`);
    assert.equal(x.why === 'ok', !!x.up, `物の上へ着いた ⇔ ok ${JSON.stringify(x)}`);
    assert.ok(x.note && x.note.startsWith('赤'), `?redWhy=1 で画面に理由 ${JSON.stringify(x)}`);
  }
  assert.ok(go.every(x => !x.why) && ao.every(x => !x.why), 'オレンジでは記録しない');
  assert.ok(r.perfLog && r.perfLog.n > 0, `プレイ記録（diagnostics.perf.autoDodge.redLog）に乗る ${JSON.stringify(r.perfLog)}`);
  // 6 建物の高さ（12/10 の続き。本人「近くに建物があるのに乗れない。ゾンビを蹴った勢いで乗れるようにしたい」）：床で赤のとき、
  //   跳ぶ前の床から 3.3〜4.0 m 上の屋根が 2.2〜4.4 m 先にあれば、その屋根へ蹴り上がる（よじ登れる 3.2 m より上）。
  //   場面は頭上が 4.6 m 空いている所だけ（軒・渡り板の下からは、天井を抜けて上がれないのが正しい）。
  const hi = await run('', scenes, { tries: Math.max(tries, 24), modes: ['ground-red'], dyMin: 3.3, dyMax: 4, dMax: 4.4, clear: 4.6 });
  const H = hi.r.out['ground-red'], Hup = H.filter(x => x.up && x.dy > 3.25);
  console.log(`  建物の高さの屋根（組 ${hi.r.pairs}）：${JSON.stringify({ n: H.length, kick: H.filter(x => x.kind === 'kick').length, up: Hup.length, dy: Hup.map(x => x.dy) })}`);
  console.log(`  理由（建物の高さ）：${JSON.stringify(whyOf(H))}`);
  assert.ok(H.filter(x => x.lastTier === 'red').every(x => x.why && x.note === null), '?redWhy なしでは画面に出さない（記録はする）');
  assert.ok(Hup.length >= 3, `床で赤：3.25 m より上の屋根へ蹴り上がる（${Hup.length}）`);
  // 着く高さは、計画（4.0 m まで）より瓦の段 1 つぶん上になることがある（着地は 0.3 m ほど行き過ぎる。寺の (-52, 0, -14) で 4.10 m）。
  // 12/27：寺の東の回廊の切り欠き（3.4 m）を狙った弧は、勢いで隣の回廊の屋根（4.3〜4.6 m。追手も来る）まで乗ることがある（?tv=noaccent でも同じ所で 121 回中 2 回・塀をやめた後は 120 回中 8 回）。5 回に 1 回までは通す。
  for (const x of Hup) assert.ok(x.red && x.landed >= 0 && x.life === 3 && x.node && (x.plan === null || x.plan <= 4.05) && x.dy < 4.7, `屋根へ噛まれずに着地・経路の点がある ${JSON.stringify(x)}`);
  { const past = Hup.filter(x => x.dy >= 4.3); assert.ok(past.length <= Math.ceil(Hup.length * .2), `計画より高い隣の屋根まで行き過ぎる ${past.length}/${Hup.length} ${JSON.stringify(past.map(x => [x.at, x.dy]))}`); }
  assert.deepEqual(hi.errors, [], 'ページのエラーなし（建物）');
  // 8 追手の側の物へ（12/11、設計書 27.7。本人「前にしか障害物ないなら前宙とかにした方がいいのでは」「アナログパッドの向きに応じて」）：
  //   追手が人と物の間にいる場面で、床で赤 → 蹴らずに、追手の肩に手をついて前宙で越え（kind over）、その先の物の上へ。噛まれない・経路の点がある。
  //   スティックを追手の方（＝物の方）へ倒して押しても同じ（行きたい向きに数える）。?redOver=0 は前（越えない）。
  { const ov = await run('', scenes, { tries: Math.max(tries, 24), modes: ['ground-red'], side: 1, stick: 'KeyW', lonely: 'away' });
    const O = ov.r.out['ground-red'], Oup = O.filter(x => x.kind === 'over' && x.up);
    console.log(`  追手の側の物（組 ${ov.r.pairs}）：${JSON.stringify({ n: O.length, over: Oup.length, kickUp: O.filter(x => x.kind === 'kick' && x.up).length, dy: Oup.map(x => x.dy), wished: Oup.filter(x => x.wished).length })}`);
    console.log(`  理由（追手の側）：${JSON.stringify(whyOf(O))}`);
    assert.ok(Oup.length >= 3, `床で赤：追手の側の物へ前宙で越えて乗る（${Oup.length}）`);
    for (const x of Oup) assert.ok(x.red && x.lastTier === 'red' && x.landed >= 0 && x.life === 3 && x.node && x.dy > .4 && x.dy < 4.1 && x.why === 'ok', `越えて噛まれずに着地・経路の点がある ${JSON.stringify(x)}`);
    // 12/11 夜（設計書 27.9）：赤の行き先は位置で決まり、スティックは見ない（倒していても同じ物へ）。
    assert.ok(Oup.every(x => !x.wished && x.tierPick === 'over'), `位置で決まる（スティックは数えない・前宙の段） ${JSON.stringify(Oup.map(x => [x.wished, x.tierPick]))}`);
    assert.ok(Oup.every(x => x.stunStart > 2), `越えられた追手もよろける ${JSON.stringify(Oup.map(x => x.stunStart))}`);
    assert.deepEqual(ov.errors, [], 'ページのエラーなし（追手の側）');
    const off = await run('&redOver=0', scenes, { tries: Math.max(tries, 24), modes: ['ground-red'], side: 1 });
    assert.ok(off.r.out['ground-red'].every(x => x.kind !== 'over' || !x.red || !x.up), '?redOver=0 は越えて物の上へ乗らない'); }
  // 9 遠い物へ（12/11 夜、設計書 27.9。本人「近くに乗れる範囲で障害物がないなら、ゾンビの頭を蹴り上げてバク宙でより遠くに飛べたり、頭を踏み台に前宙して飛び乗れたり」）：
  //   まわり 4.6 m に乗れる物が無く、4.8〜6.3 m 先にある場面。追手と反対の物へ＝頭を蹴ってバク宙（farKick）、追手の向こうの物へ＝頭を踏んで前宙（farStep）。
  //   噛まれない・物の上・経路の点がある・近くの技より遠くへ飛ぶ・横の速さは 6 m/s 以下。?redFar=0 は遠くへ飛ばない。
  for (const [side, tier, kind] of [[-1, 'farKick', 'kick'], [1, 'farStep', 'crowd']]) {
    const far = await run('', scenes, { tries: Math.max(tries, 32), modes: ['ground-red'], dyMin: .5, dyMax: 3.6, dMin: 4.8, dMax: 6.3, clear: 4.6, side, lonely: true });
    const F = far.r.out['ground-red'], Fup = F.filter(x => x.tierPick === tier);
    console.log(`  遠い物（${tier}・組 ${far.r.pairs}）：${JSON.stringify({ n: F.length, far: Fup.length, tiers: F.reduce((m, x) => { m[x.tierPick] = (m[x.tierPick] || 0) + 1; return m; }, {}), moved: Fup.map(x => x.moved), total: Fup.map(x => x.total), dy: Fup.map(x => x.dy) })}`);
    assert.ok(Fup.length >= 3, `床で赤：遠い物へ（${tier} ${Fup.length}）`);
    for (const x of Fup) assert.ok(x.kind === kind && x.red && x.up && x.landed >= 0 && x.life === 3 && x.node && x.dy > .4 && x.dy < 4.45 && x.plan < 4.1 && x.moved > 4.4 && x.moved < 7.2 && x.why === 'ok', `遠い物の上へ噛まれずに着地 ${JSON.stringify(x)}`);
    // 計画した面に着く（弧が途中の屋根の角をかすめて、そこへ着地しない。auto-dodge.js の skim）。
    for (const x of Fup) assert.ok(onPlan(x), `計画した面に着く ${JSON.stringify(x)}`);
    for (const x of Fup) assert.ok(x.moved / x.total <= 6.05, `横の速さは 6 m/s 以下 ${JSON.stringify([x.moved, x.total])}`);
    assert.ok(Fup.every(x => x.stunStart > 2), `蹴られた・踏まれた追手もよろける ${JSON.stringify(Fup.map(x => x.stunStart))}`);
    // 技が出た場面は、どの段でも噛まれない・着地する（技が出なかった場面＝合図が赤にならなかった組は数えない。ほかの節と同じ）。
    for (const x of F) if (x.kind) assert.ok(x.life === 3 && x.landed >= 0, `遠い物の場面で噛まれない・落ちない ${JSON.stringify(x)}`);
    assert.deepEqual(far.errors, [], `ページのエラーなし（${tier}）`);
    const off = await run('&redFar=0', scenes, { tries: Math.max(tries, 32), modes: ['ground-red'], dyMin: .5, dyMax: 3.6, dMin: 4.8, dMax: 6.3, clear: 4.6, side, lonely: true });
    assert.ok(off.r.out['ground-red'].every(x => !/^far/.test(x.tierPick || '')), '?redFar=0 は遠くへ飛ばない');
  }
  if (part !== 'main') await bigPart();
  // 5 1 段（前）
  const one = await run('&parryRed=0', scenes, { tries: 3, modes: ['ground-red'] });
  const c1 = one.r.out['ground-red'].map(x => x.cls);
  assert.ok(c1.some(x => x.orange !== null) && c1.every(x => !x.red && !/\btwo\b/.test(x.orange || '')), `?parryRed=0 は 1 段 ${JSON.stringify(c1)}`);
  assert.ok(one.r.out['ground-red'].every(x => !x.red), '?parryRed=0 は赤の技なし');
  console.log('red-cue-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });

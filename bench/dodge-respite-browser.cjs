// 自動のかわしで「差がつく」ことを実ページで確かめる（12/06 夜 4、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 17 章）。
//   余裕＝着地してから、よろけていない追手が 1.1 m 以内に来るまでの秒数（tools/dodge-respite.cjs と同じ物差し）。
//   1. 既定は新しい選び方（edge）。?dodgePlan=old で前。
//   2. 群れ（正面に 3 体の列）：新しい選び方の余裕は 0.6 s 以上で、前より 0.5 s 以上長い。近くの追手は空振りでよろける（前はよろけない）。
//      技は走りより速くない（6 m/s）・噛まれない。
//   3. 段のそば（旧市街）：高さの違う着地点（段の上）へ着く。そこは追手の経路の点がある（安全地帯ではない）・立っている。余裕は前より 0.6 s 以上長い。
//      比べるのは、前の選び方が同じ高さに着く場面（入口の「段の上へ離す」と同じ探し方の候補から、前の選び方で動かして選ぶ）。
//   4. 相手が 1 体だけなら、技も着地点も前と同じ（入口の場面：正面・横・後ろから 1 体）。
//   5. 蹴りの巻き込み：蹴り飛ばした相手の先の列（5 m 先まで）も倒れる（着地の時点でのよろけが、空振りだけの 0.6 s より長い）。前は倒れない。
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18957), base = `http://127.0.0.1:${port}/`;
const pages = (process.env.PAGES || 'index.html,temple.html').split(',');
const TEMPLE_PACK_SPOT = {"at":{"x":21,"y":0.001,"z":24},"yaw":4.71238898038469,"zombies":[{"x":22.1,"z":24,"extra":{"atkT":0.15,"speedMul":1}},{"x":24,"z":24.4,"extra":{"speedMul":1}},{"x":25.6,"z":23.5,"extra":{"speedMul":1}}]};
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async url => {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
      await ctx.addInitScript(() => window.__hold = true);
      // 寺の群れの場所は固定する（12/14）：乱数で選ぶ足場点の並びは、マップに物を足すと変わる。寺のダクト（6755df2）で場所が (21, 24) から (26, -5) へ動き、
      // そこは段差の縁で飛びかかりが短く（0.8〜2.4 m/s）、検査 2 の「飛びかかった追手は人がいた所へ寄っている」だけが落ちた。ダクトありで元の場所に固定して回すと、
      // 飛びかかり 6.6 m/s・着地 4.14 → 2.31 m・余裕 2.1 s で、ダクトなしと同じ数字（かわしの動きは変わっていない）。
      if (url.startsWith('temple.html')) await ctx.addInitScript(spot => { window.__packOverride = spot; }, TEMPLE_PACK_SPOT);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      // 12/26：寺の地面は遣水で切ったので、まわり 6 m が空いた場面はもう作れない。技の選び方の検査なので流れの無い地形で見る（流れのある寺のかわしは red-cue-browser の寺で見ている）。
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      // 12/29：詰みやすい所の直し（trap-spots.js）で足場点の並びが変わり、3 の段の場面に、中央の北の低い段 (-9, -3.5, -16) が選ばれた。前の選び方の場面がすぐ噛まれて終わり、
      // 続く新しい選び方の 1 回めだけ、噛まれた後の無敵で最初の合図が消えて、2 体めへの技（群れ越え）になる。段の上（+1.05 m）へは出ている（6 回中 6 回）。ここも前の地形で見る。
      await p.goto(base + url + (url.includes('temple') ? (url.includes('?') ? '&' : '?') + 'tv=nostreams' : (url.includes('?') ? '&' : '?') + 'roofs=0&line=0&trap=0&snagMap=0&cornerMap=0'));
      await p.waitForFunction(() => window.skyAutoDodge && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      return { ctx, p, errors };
    };
    const out = {};

    // 1. 既定と切り替え。
    {
      const a = await open('index.html');
      assert.equal(await a.p.evaluate(() => skyAutoDodge.planMode), 'edge', '既定は新しい選び方');
      assert.deepEqual(a.errors, []); await a.ctx.close();
      const b = await open('index.html?dodgePlan=old&parry=0&dodgeSlow=0');
      assert.equal(await b.p.evaluate(() => skyAutoDodge.planMode), 'old', '?dodgePlan=old で前');
      await b.ctx.close();
    }

    for (const page of pages) {
      const { ctx, p, errors } = await open(page + '?dodgeDemo=1&dodgeSlow=0&shakeMoment=0&parry=0');
      await p.waitForFunction(() => window.skyDodgeDemo);
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && document.body.dataset.skyDodgeDemo === 'on');
      await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, A = window.skyAutoDodge, D = window.skyDodgeDemo;
        g.S.sendLog = false;
        // 場面を置いて、かわし → 着地 → after 秒まで進める。start：場面を置く関数（false なら置けなかった）。
        window.__play = (mode, start, after = 3) => {
          A.planMode = mode; g.GAME.t = 60; g.GAME.over = false;
          for (const k of Object.keys(g.keys)) g.keys[k] = false;
          if (!start()) return null;
          const own = D.own, n0 = A.counts.dodges, c0 = { ...A.counts }, life = c.life, y0 = c.pos.y;
          const r = { mode, kind: null, gap: null, hurt: false, maxH: 0, lunged: 0, bowled: 0 };
          let land = -1, t = 0;
          for (let i = 0; i < 60 * 12; i++) {
            const x = c.pos.x, z = c.pos.z;
            g.advance(dt); t += dt;
            if (c.life < life) r.hurt = true;
            if (!r.kind && A.counts.dodges > n0) {
              const d = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
              r.kind = d.kind; r.total = d.total; r.heads = d.heads || 0; r.choice = A.lastChoice;
              r.stun = own.map(q => +(q.stun || 0).toFixed(2)); r.dist = own.map(q => +Math.hypot(q.pos.x - c.pos.x, q.pos.z - c.pos.z).toFixed(2));
              r.p0 = [c.pos.x, c.pos.z]; r.speed0 = own.map(q => +Math.hypot(q.vel.x, q.vel.z).toFixed(2));
            }
            if (r.kind && land < 0 && A.flying) r.maxH = Math.max(r.maxH, Math.hypot(c.pos.x - x, c.pos.z - z) / dt);
            if (r.kind && land < 0 && !A.flying && c.onGround) {
              land = t; r.dy = +(c.pos.y - y0).toFixed(2); r.land = [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)];
              r.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); r.stunLand = own.map(q => +(q.stun || 0).toFixed(2));
              r.distLand0 = own.map(q => +Math.hypot(q.pos.x - r.p0[0], q.pos.z - r.p0[1]).toFixed(2));   // 人がいた所からの距離（飛びかかった追手は近づいている）
            }
            if (land >= 0 && r.gap === null && own.some(q => !q.dead && !(q.stun > 0) && Math.abs(q.pos.y - c.pos.y) < 1.2 && Math.hypot(q.pos.x - c.pos.x, q.pos.z - c.pos.z) < 1.1)) r.gap = +(t - land).toFixed(2);
            if (land >= 0 && (r.gap !== null || t - land >= after)) break;
            if (!r.kind && t > 6) break;
          }
          if (land >= 0 && r.gap === null) r.gap = after;
          r.lunged = (A.counts.lunged || 0) - (c0.lunged || 0); r.bowled = (A.counts.bowled || 0) - (c0.bowled || 0); r.maxH = +r.maxH.toFixed(2);
          return r;
        };
        window.__scene = (mode, kind, seed, after) => window.__play(mode, () => D.setup(kind, seed), after);
        // 蹴りの巻き込み：群れの場面の場所で、右から噛む 1 体の先に 2 体（人から 3.4 m・5.2 m）。
        const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
        const stand = (x, y, z) => floorAt(x, z, y) && s.oe(x, y + .05, z, .32, 1.8);
        window.__bowlSpec = () => {
          const sp = D.packSpot('pack'); if (!sp) return null;
          const nodes = g.NAV.nodes, mode = A.planMode, list = [];
          A.planMode = 'edge';
          try {
            // 群れの場所の近くから、列が置けて蹴りが出る場所と向きを探す。
            const near = nodes.filter(n => Math.hypot(n.x - sp.at.x, n.z - sp.at.z) < 14 && Math.abs(n.y - sp.at.y) < .2);
            for (const n of near) for (let k = 0; k < 8; k++) {
              const yaw = k * Math.PI / 4, rx = Math.cos(yaw), rz = -Math.sin(yaw), at = { x: n.x, y: n.y + .001, z: n.z };
              // 列の 3 体めは犬（1.2 倍）。12/09 までは種類を乱数で引いていて、この場面では 3 体めがいつも犬になっていた（入口の追手の種類を揃えたので、
              // その形をここで決める。ふつうの追手 3 体の列では、噛まれる瞬間には前転の方が余裕が大きい）。
              const zs = [[1.1, { atkT: .15 }], [3.4], [5.2, { typeSpeed: 1.2 }]].map(([d, extra]) => ({ x: at.x + rx * d, z: at.z + rz * d, extra: { ...extra, speedMul: 1 } }));
              if (!stand(at.x, at.y, at.z) || zs.some(q => !stand(q.x, at.y, q.z))) continue;
              let open = true; for (let d = .5; d <= 4.5 && open; d += .5) open = stand(at.x - rx * d, at.y, at.z - rz * d);
              if (!open) continue;
              const spec = { at, yaw, zombies: zs, kind: 'bowl' };
              if (D.place(spec) && A.preview(D.own[0])?.kind === 'kick') list.push(spec);
              if (list.length >= 24) return list;
            }
            return list;
          } finally { A.planMode = mode; }
        };
        window.__place = (mode, spec, seed, after) => window.__play(mode, () => {
          let st = seed >>> 0; Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
          return D.place(spec);
        }, after);
        // 段の場面の候補：入口の「段の上へ離す」（packSpot('ledge')）と同じ探し方・同じ条件で、skip の足場点を除いた次の 1 か所。
        // skip が空なら packSpot('ledge') と同じ所（探す順も乱数も同じ）。入口の場面と覚えた場所には触らない（仮の名前で探して消す）。
        let ledgeN = 0;
        window.__ledgeSpot = skip => {
          const P = D.packs.ledge, kind = `ledge-test-${++ledgeN}`;
          D.packs[kind] = { ...P, want: (choice, to, at, margin) => !skip.some(q => Math.hypot(q.x - at.x, q.y - at.y, q.z - at.z) < 1e-3) && P.want(choice, to, at, margin) };
          try { return D.packSpot(kind); } finally { delete D.packs[kind]; }
        };
      });
      const run = (mode, kind, seed, after) => p.evaluate(([m, k, sd, a]) => window.__scene(m, k, sd, a), [mode, kind, seed, after]);
      const res = out[page] = {};
      const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

      // 2. 群れ。
      {
        const olds = [], news = [];
        for (const seed of [1, 2, 3]) { olds.push(await run('old', 'pack', seed)); news.push(await run('edge', 'pack', seed)); }
        res.pack = { old: olds.map(r => [r.kind, r.gap]), new: news.map(r => [r.kind, r.gap, r.choice?.respite, r.lunged, r.heads, r.dist, r.stun]) };
        for (const r of [...olds, ...news]) { assert.ok(r && r.kind, `${page} 群れ：かわしが出る`); assert.equal(r.hurt, false, `${page} 群れ：噛まれない`); assert.ok(r.maxH <= 6.2, `${page} 群れ：走りより速くない（${r.maxH} m/s）`); }
        const o = median(olds.map(r => r.gap)), n = median(news.map(r => r.gap));
        assert.ok(n >= .6, `${page} 群れ：新しい選び方の余裕 ${n} s は 0.6 s 以上`);
        assert.ok(n >= o + .5, `${page} 群れ：前（${o} s）より 0.5 s 以上長い（${n} s）`);
        for (const r of news) {
          assert.ok(r.lunged + r.heads >= 1, `${page} 群れ：近くの追手が空振りでよろける（踏んだ頭は別に数える） ${JSON.stringify(res.pack)}`);
          // 技の始まりで 4.5 m 以内にいた追手は、技の時間＋0.5 s 以上よろけている（噛んだ 1 体も）。
          r.dist.forEach((d, i) => { if (d < 4.3) assert.ok(r.stun[i] >= r.total + .5, `${page} 群れ：${d} m の追手のよろけ ${r.stun[i]} s（技 ${r.total} s）`); });
        }
        for (const r of olds) assert.equal(r.lunged, 0, `${page} 前の選び方では空振りの巻き込みは無い`);
        // 12/07：余裕は 2 秒前後（合格の線 1.6 s）。巻き込まれた追手はその場で固まらず、人がいた所へ飛びかかって転ぶ（走りより速く飛ばない）。
        for (const r of news) {
          assert.ok(r.gap >= 1.6, `${page} 群れ：余裕 ${r.gap} s（1.6 s 以上）`);
          r.speed0.forEach(v => assert.ok(v <= 7.01, `${page} 群れ：飛びかかりは 7 m/s まで（${v}）`));
          if (r.lunged >= 1) assert.ok(r.dist.some((d, i) => i > 0 && d > 1.2 && d < 4.4 && r.distLand0[i] < d - .4), `${page} 群れ：飛びかかった追手は人がいた所へ寄っている ${JSON.stringify([r.dist, r.distLand0])}`);
        }
      }

      // 3. 段のそば（旧市街だけ。寺は、置く瞬間の 0.03 m のずれで段の技にならない場所しか見つかっていない）。
      // 比べる相手は「前の選び方が同じ高さに着く」場面。場所は入口と同じ探し方（新しい選び方で段が選ばれ、3 回動かして 3 回とも段に着く所）で、
      // 前の選び方で実際に動かして同じ高さに着く最初の所を使う（巻き込みの場面 5 と同じく、見積もりだけでは決めない）。
      // 12/08：地図が変わると最初に見つかる所が変わり、93fddd2 では「平らな着地の候補が無く、前の選び方ではかわしが出ない」所になって
      // 比べられなかった（差が段の分だけにならない）。そういう所は飛ばして次の候補へ。見つからなければ失敗。
      if (page === 'index.html') {
        const scene = (mode, spot) => p.evaluate(([m, q]) => window.__place(m, { ...q, kind: 'ledge', fresh: true }, 1, 4), [mode, spot]);
        const skipped = [];
        let spot = null, o = null;
        while (!spot && skipped.length < 8) {
          const sp = await p.evaluate(skip => window.__ledgeSpot(skip), skipped.map(q => q.at));
          if (!sp) break;
          const r = await scene('old', sp);
          if (r?.kind && Math.abs(r.dy) < .3) { spot = sp; o = r; } else skipped.push({ at: sp.at, old: [r?.kind, r?.dy, r?.hurt] });
        }
        res.ledgeSkipped = skipped;
        assert.ok(spot, `段：前の選び方が同じ高さに着く場所がある（飛ばした候補 ${JSON.stringify(skipped)}）`);
        const n = await scene('edge', spot);
        res.ledge = { old: [o?.kind, o?.gap, o?.dy], new: [n?.kind, n?.gap, n?.dy, n?.choice?.respite, n?.choice?.flat] };
        assert.ok(o && n && n.kind, `段：場面が作れて、かわしが出る ${JSON.stringify([o, n]).slice(0, 600)}`);
        assert.equal(n.choice.terrain, true, '段：高さの違う着地点が選ばれる');
        assert.ok(n.dy >= .5, `段：段の上に着く（+${n.dy} m）`);
        assert.ok(n.node >= 0, '段：着地点に追手の経路の点がある（安全地帯ではない）');
        assert.equal(n.hurt, false); assert.ok(n.maxH <= 6.2, `段：走りより速くない（${n.maxH} m/s）`);
        assert.ok(Math.abs(o.dy) < .3, '段：前の選び方は同じ高さに着く');
        // 残りの 2 体は空振りの巻き込みの外（5〜6.5 m）に置く場面なので、差は段の分だけ。物差しの合格線（0.6 s）以上の差。
        assert.ok(n.gap >= o.gap + .6, `段：余裕は前（${o.gap} s）より 0.6 s 以上長い（${n.gap} s）`);
      }

      // 4. 相手が 1 体だけなら前と同じ。
      {
        res.single = {};
        for (const kind of ['over', 'kick', 'roll']) {
          const o = await run('old', kind, 1, .5), n = await run('edge', kind, 1, .5);
          res.single[kind] = [o?.kind, n?.kind, n?.choice?.enough];
          assert.ok(o && n, `${page} ${kind}：場面が作れる`);
          assert.equal(n.kind, o.kind, `${page} ${kind}：相手が 1 体なら技は前と同じ ${JSON.stringify({ choice: n.choice, dist: n.dist, stun: n.stun, oland: o.land, nland: n.land })}`);
          assert.ok(Math.hypot(n.land[0] - o.land[0], n.land[2] - o.land[2]) < .3, `${page} ${kind}：着地点も前と同じ`);
          assert.equal(n.choice.enough, true, `${page} ${kind}：余裕は十分（技の出し分けは前のまま） ${JSON.stringify(n.choice)}`);
        }
      }

      // 5. 蹴りの巻き込み。
      {
        // 候補の場所で実際に動かして、蹴りが出た最初の場所で比べる（噛まれる瞬間の位置で技が変わるので、見積もりだけでは決めない）。
        const specs = await p.evaluate(() => window.__bowlSpec() || []);
        let spec = null, n = null;
        const tried = [];
        for (const sp of specs) { const r = await p.evaluate(([q]) => window.__place('edge', q, 1, 1), [sp]); tried.push(r ? r.kind : null); if (r?.kind === 'kick') { spec = sp; n = r; break; } }
        assert.ok(spec, `${page} 巻き込み：列を置けて蹴りが出る場所がある（候補 ${specs.length}、出た技 ${JSON.stringify(tried)}）`);
        const o = await p.evaluate(([sp]) => window.__place('old', sp, 1, 1), [spec]);
        res.bowl = { old: [o.kind, o.stunLand, o.bowled], new: [n.kind, n.stunLand, n.bowled, n.dist] };
        assert.equal(n.kind, 'kick', `${page} 巻き込み：横から来た相手は蹴り`);
        assert.ok(n.bowled >= 2, `${page} 巻き込み：先の 2 体が倒れる（${n.bowled}）`);
        assert.ok(n.stunLand[2] >= .8, `${page} 巻き込み：${n.dist[2]} m 先の追手は、着地の時点で 0.8 s 以上よろけている（${n.stunLand[2]} s。空振りだけなら 0.6 s）`);
        assert.equal(o.bowled, 0);
        if (o.kind === 'kick') assert.equal(o.stunLand[2], 0, `${page} 前の選び方では 5 m 先の追手は倒れない`);
      }
      assert.deepEqual(errors, [], `${page} ページのエラー`);
      await ctx.close();
    }
    console.log(JSON.stringify(out));
    console.log('PASS dodge respite: the pack staggers, kicks bowl the line, ledges separate; one chaser is unchanged');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

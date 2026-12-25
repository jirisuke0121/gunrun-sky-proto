// 追手のよろけ・転び（stumble-pose.js）を実ページで確かめる（旧市街・寺）。
//   人型（Unity の骨格・町の人）：途中で腰が落ちて手が床に近い（前へ）／尻が床に近い（後ろへ）・足が床にめり込まない・
//   終わったら体の根がゲームの位置と向きへ戻る・ゲームの位置（z.pos）は見た目で動かない。犬：横倒しになって戻る。
//   `?stumblePose=0` は前の体ごとの傾き（骨は曲げない）。
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18951), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const run = async (page, query) => {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 640, height: 360 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
      await p.goto(base + page + '?shakeMoment=0&parry=0&dodgeSlow=0' + query + (page === 'index.html' ? '&roofs=0' : '&tv=nostreams'), { waitUntil: 'domcontentloaded' });   // 寺の地面は遣水で切ったので、倒れ方を見る広い床は流れの無い地形で
      await p.waitForFunction(() => window.skyAutoDodge && window.skyDodgeShow && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1);
      await p.evaluate(() => window.skyDogModel?.load?.());
      await p.waitForFunction(() => !window.skyDogModel || window.skyDogModel.ready?.() !== false, null, { timeout: 60000 }).catch(() => {});
      const res = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, V = s.Geom.Vector3;
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false;
        const mine = new Set(), sweep = () => { for (const z of s.Jt) if (!mine.has(z) && !z.remove) { z.dead = true; z.remove = true; } };
        const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .12);
        const open = (x, y, z) => { for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; for (let d = .3; d <= 5; d += .3) if (!s.oe(x + Math.sin(a) * d, y + .1, z + Math.cos(a) * d, .35, 2.4) || !floorAt(x + Math.sin(a) * d, z + Math.cos(a) * d, y)) return false; } return true; };
        const spot = g.NAV.nodes.find(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && open(n.x, n.y, n.z)); if (!spot) return { error: 'no open spot' };
        const make = kind => { const keep = Math.random; Math.random = () => kind === 'town' ? .9 : .1; let z; try { z = new s.ri(spot.x, spot.y + .01, spot.z); } finally { Math.random = keep; }
          s.Jt.push(z); mine.add(z); if (kind === 'dog') window.skyZombieTypes?.dressDog?.(z); else z.kind = 'walker'; return z; };
        sweep(); for (let i = 0; i < 5; i++) { g.advance(dt); sweep(); }
        const Z = { unity: make('unity'), town: make('town'), dog: make('dog') }, names = Object.keys(Z);
        const place = back => {
          c.pos.set(spot.x, spot.y, spot.z + 7); c.vel.set(0, 0, 0); c.yaw = 0; c.invuln = 99; c.life = 3; c.state = 'normal'; c.onGround = true;
          for (let i = 0; i < 20; i++) g.cam(dt);
          names.forEach((n, i) => { const z = Z[n]; z.pos.set(spot.x + (i - 1) * 2.4, spot.y + .01, spot.z); z.vel.set(0, 0, 0); z.yaw = back ? Math.PI : 0;   // 正面は -Z（yaw 0）
            Object.assign(z, { stun: 0, atkT: 0, atkCD: 9, act: null, stalker: false, dead: false, remove: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: Infinity }); });
          window.skyDodgeShow.reset();
        };
        const draw = () => { for (const n of names) if (Z[n].m?.root) Z[n].m.root.visible = true; g.debug.renderer.render(g.debug.scene, g.debug.camera); };
        const step = n => { for (let i = 0; i < n; i++) { g.advance(dt); g.cam(dt); sweep(); for (const k of names) Z[k].atkCD = 9; c.invuln = 99; draw(); } };
        const at = new V(), bone = (z, re) => { let found = null; z.m.root.traverse(o => { if (!found && o.isBone && re.test(o.name)) found = o; }); return found ? found.getWorldPosition(at).clone() : null; };
        const measure = z => {
          const root = z.m.root, y = spot.y, hip = bone(z, /(HumanPelvis|mixamorig:?Hips)$/), head = bone(z, /(HumanHead|mixamorig:?Head)$/);
          const hands = [bone(z, /(LArmPalm|mixamorig:?LeftHand)$/), bone(z, /(RArmPalm|mixamorig:?RightHand)$/)], feet = [bone(z, /(LLegFoot|mixamorig:?LeftFoot)$/), bone(z, /(RFoot|mixamorig:?RightFoot)$/)];
          return { pose: window.skyDodgeShow.poseInfo?.(z) || null, r: window.skyDodgeShow.reaction(z), hip: hip && +(hip.y - y).toFixed(2), head: head && +(head.y - y).toFixed(2),
            hands: hands.map(h => h && +(h.y - y).toFixed(2)), feet: feet.map(f => f && +(f.y - y).toFixed(2)),
            tilt: +Math.hypot(root.quaternion.x, root.quaternion.z).toFixed(3), off: +Math.hypot(root.position.x - z.pos.x, root.position.z - z.pos.z).toFixed(2), rootY: +(root.position.y - z.pos.y).toFixed(2),
            pos: [+z.pos.x.toFixed(3), +z.pos.z.toFixed(3)], kind: z.dog ? 'dog' : z.m?.src?.kind };
        };
        const out = { stumble: !!window.skyDodgeShow.stumble };
        for (const [name, type, back] of [['front', 'down', false], ['back', 'down', true], ['crash', 'crash', false], ['stomp', 'sinkDown', false]]) {
          place(back); step(4);
          const stand = Object.fromEntries(names.map(n => [n, measure(Z[n])]));
          if (window.skyDodgeShow.stumble) window.skyDodgeShow.stumble.force = [.1, .5, .3];
          for (const n of names) { Z[n].stun = 2.5; window.skyDodgeShow.react(Z[n], type, 2.5, { x: 0, z: -1 }); }
          step(72); const mid = Object.fromEntries(names.map(n => [n, measure(Z[n])]));
          step(96); const end = Object.fromEntries(names.map(n => [n, measure(Z[n])]));
          out[name] = { stand, mid, end };
        }
        // 犬の噛みつきの溜め（12/09）：溜め → 飛びかかり → 噛む瞬間を、犬の部位で描く。体は包み（wrapper）だけ前へ出し、次のコマで 0 に戻る。
        const St = window.skyDodgeShow.stumble, dog = Z.dog;
        if (St && dog.dogBody) {
          place(false); step(4);
          const b = dog.dogBody.bones, w = dog.dogBody.wrapper, r = { fixed: null, dx: 0, dz: 0, t0: 0 }, rows = [];
          for (const left of [.4, .12, 0]) {
            g.advance(dt);
            r.fixed = { pose: null, w: 1, aimW: 1, aim: c.pos, left };
            const ok = St.apply(dog, r, 0, 1);
            rows.push({ ok, name: r.pose?.name, bodyX: +b.body.rotation.x.toFixed(2), jawX: +b.jaw.rotation.x.toFixed(2), fuR: +b.fuR.rotation.x.toFixed(2), hlR: +b.hlR.rotation.x.toFixed(2),
              shift: +(-w.position.z * dog.m.root.scale.z).toFixed(2), rootOff: +Math.hypot(dog.m.root.position.x - dog.pos.x, dog.m.root.position.z - dog.pos.z).toFixed(2) });
          }
          St.release(dog, r); step(2);
          out.dogWind = { rows, after: +w.position.length().toFixed(3), stats: St.stats.dogWindups || 0 };
        } else out.dogWind = { skipped: !St ? 'no stumble' : 'no dog body' };
        return out;
      });
      await ctx.close();
      return { res, errors };
    };
    for (const page of ['index.html', 'temple.html']) {
      const { res, errors } = await run(page, '');
      assert.ok(!res.error, `${page}: ${res.error}`);
      assert.deepEqual(errors, [], `${page}: エラーなし`);
      assert.ok(res.stumble, `${page}: 骨の姿勢が有効`);
      for (const name of ['front', 'back', 'crash', 'stomp']) {
        const r = res[name];
        for (const kind of ['unity', 'town']) {
          const s = r.stand[kind], m = r.mid[kind], e = r.end[kind], tag = `${page} ${name} ${kind}`;
          assert.ok(s.hip > .66 && s.head > 1.25, `${tag}: 立ち姿（腰 ${s.hip} m・頭 ${s.head} m）`);
          assert.ok(m.pose && m.pose.w > .99, `${tag}: 途中は姿勢どおり（${JSON.stringify(m.pose)}）`);
          assert.ok(m.hip < s.hip * .66 && m.head < s.head * .72, `${tag}: 腰と頭が落ちる（腰 ${s.hip} → ${m.hip}・頭 ${s.head} → ${m.head}）`);
          assert.ok(Math.min(...m.hands) < .3, `${tag}: 手が床に近い（${m.hands}）`);
          assert.ok(Math.min(...m.feet) > -.12 && m.hip > .02, `${tag}: 床にめり込まない（足 ${m.feet}・腰 ${m.hip}）`);
          if (name === 'back' || name === 'crash') assert.ok(m.hip < .32, `${tag}: 尻もち（腰 ${m.hip} m）`);
          assert.ok(!e.pose && !e.r && e.tilt < .01 && e.off < .35 && Math.abs(e.rootY) < .1, `${tag}: 終わったら体の根が戻る（${JSON.stringify(e)}）`);
          assert.ok(e.hip > s.hip * .8, `${tag}: 立っている（腰 ${e.hip} m）`);
        }
        const d = r.mid.dog, de = r.end.dog;
        if (d.kind === 'dog') { assert.ok(d.r && d.r.ang > 1 && d.tilt > .4, `${page} ${name} 犬: 横倒し（${JSON.stringify(d.r)}）`); assert.ok(de.tilt < .01, `${page} ${name} 犬: 戻る`); }
      }
      { const W = res.dogWind, tag = `${page} 犬の溜め`;
        assert.ok(W.rows, `${tag}: 犬の体で描く（${JSON.stringify(W)}）`);
        const [c0, l0, k0] = W.rows;
        assert.deepEqual(W.rows.map(x => [x.ok, x.name]), [[true, 'coil'], [true, 'lunge'], [true, 'strike']], `${tag}: 溜め → 飛びかかり → 噛みつき（${JSON.stringify(W.rows)}）`);
        assert.ok(c0.bodyX < -.1 && c0.hlR > .6, `${tag}: 溜めは胸が低く後ろ脚を曲げる（${JSON.stringify(c0)}）`);
        assert.ok(l0.bodyX > .1 && l0.fuR > .7, `${tag}: 飛びかかりは伸び上がって前脚が前（${JSON.stringify(l0)}）`);
        assert.ok(k0.jawX < -.55 && k0.shift > .25 && k0.shift < .65, `${tag}: 噛む瞬間は口を開けて前へ（${JSON.stringify(k0)}）`);
        assert.ok(W.rows.every(x => x.rootOff < .05), `${tag}: 体の根は動かさない（${W.rows.map(x => x.rootOff)}）`);
        assert.ok(W.after < 1e-6, `${tag}: 次のコマで包みが戻る（${W.after}）`); }
      console.log(page, JSON.stringify({ front: res.front.mid, back: res.back.mid.unity, crash: res.crash.mid.town, stomp: res.stomp.mid.unity }));
    }
    // 見比べ用：骨を曲げない前の形。
    const old = await run('index.html', '&stumblePose=0');
    assert.ok(!old.res.stumble && !old.res.front.mid.unity.pose && old.res.front.mid.unity.tilt > .5, `stumblePose=0: 体ごとの傾き（${JSON.stringify(old.res.front.mid.unity)}）`);
    assert.deepEqual(old.errors, []);
    console.log('PASS stumble pose: chasers fold to hands and knees or sit and get up (both rigs), the dog rolls on its side, the roots come back');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

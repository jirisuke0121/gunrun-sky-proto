// 走っていて引っかからないか（12/29 の 2 回め、docs/TRAP_SPOTS_2026-12-29.md の 12 章）。本物の入力（W・Space）で走らせる。追手・出来事なし。
//   ① 戸：走り込んでも止まらない（前は、閉じた戸に必ず 1〜2 コマ止められた。?doorEarly=0）。押す手は、体が戸に届く所で出る
//   ② はしご：付いて 0.25 秒までのジャンプで後ろへ弾かれず、上まで登る。後からの 1 回・スティックを離したジャンプ・スマホで親指を横や下へ回した人のジャンプは、今までどおり後ろへ離れる（?ladderPress=0）
//   ③ 中央の建物の 2 階の狭い戸口：通路を走って来て曲がる・外から入る（?trap=0）
//   ④ 床の角：角へ斜めに倒しても、倒している向きと逆へ走らされない・落ちない（?edgeHold=0）
//   ⑤ 戸口の細い枠：体の端が枠だけに掛かって止まらない。絵は残っている（?trap=0）
//   ⑥ 階段・坂の途中：段の継ぎ目を縁と間違えて止まらない（④ の直しの 1 回めが、細い坂の橋の先と、東の下段の出口の階段で止めていた）
//   node bench/run-through-browser.cjs [index.html|temple.html] [追加のクエリ 例: &doorEarly=0]
const { open } = require('../tools/temple/harness.cjs');
const only = process.argv[2], query = process.argv[3] || ''; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
(async () => { let port = +(process.env.PORT || 8957);
  for (const page of only ? [only] : ['index.html', 'temple.html']) { const g = await open({ page, port: port++, difficulty: 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&gapAuto=0&autoJump=0&help=0' + query });
    try { const r = await g.page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, R = g.debug.renderer, dt = 1 / 60; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false, gunOn: false });
        for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })), hyp = Math.hypot, r2 = v => +v.toFixed(2);
        const step = () => { g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t = 5; c.life = 3; g.advance(dt); };
        const put = (x, y, z, yaw, v = 0) => { for (const k of Object.keys(g.keys)) g.keys[k] = false; key('keyup', 'Space'); c.state = 'normal'; c.ladder = null; g.placeAt({ x, y: y + .01, z, yaw }); Object.assign(c, { jumpBuf: 0, coyote: 0, catchCD: 0, slideBuf: 0 });
          for (let k = 0; k < 3; k++) step(); g.keys.KeyW = true; c.vel.set(-Math.sin(yaw) * v, 0, -Math.cos(yaw) * v); };
        const floor = (x, y, z) => { const h = I.raycast(x, y + .6, z, 0, -1, 0, 1.2); return h ? y + .6 - h.t : null; }, stands = (x, y, z) => { const f = floor(x, y, z); return f !== null && Math.abs(f - y) < .3 && I.oe(x, y + .05, z, c.r, 1.75); };
        const out = { doors: [], ladders: [], hall: [], corners: [], posts: [], ghosts: 0, drawn: 0, stairs: [] };
        // ① 戸
        (g.DOORS || []).forEach((d, i) => { const b = d.b, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
          for (const side of [1, -1]) for (const a of [0, 30, -30]) { const nx = d.axis === 'x' ? side : 0, nz = d.axis === 'x' ? 0 : side, A = a * Math.PI / 180, hx = -nx * Math.cos(A) + nz * Math.sin(A), hz = -nz * Math.cos(A) - nx * Math.sin(A), yaw = Math.atan2(-hx, -hz);
            let far = 0; for (let q = .5; q <= 4.4; q += .15) { const X = cx - hx * q, Z = cz - hz * q; if ((X - cx) * nx + (Z - cz) * nz < .5) continue; if (!stands(X, b.minY, Z)) { if (far) break; continue; } far = q; } if (far < 2) continue;
            g.DOOR_FEEDBACK.reset(g.DOORS); step(); step(); put(cx - hx * far, b.minY, cz - hz * far, yaw, 6); let past = false, slow = 0, hand = null;
            for (let k = 0; k < 120 && !past; k++) { c.yaw = yaw; step(); const H = c.doorAction; if (H?.kind === 'open' && H.weight > .9) hand ??= r2(hyp(H.contact.x - c.pos.x, H.contact.z - c.pos.z)); if (hyp(c.vel.x, c.vel.z) < 2) slow++; past = (c.pos.x - cx) * nx + (c.pos.z - cz) * nz < -1; } out.doors.push({ i, side, a, past, slow, hand }); } });
        if (g.DOOR_FEEDBACK) { g.DOOR_FEEDBACK.reset(g.DOORS); step(); }
        // ② はしご：付いてから press コマ後に 1 回押す（hold＝前へ倒したまま）
        for (const l of g.LADDERS) { const yaw = Math.atan2(l.nx, l.nz); let far = 0; for (let d = .8; d <= 3; d += .2) { if (!stands(l.x + l.nx * d, l.y0, l.z + l.nz * d)) break; far = d; } if (far < 1.2) continue;
          for (const [press, hold] of [[3, 1], [9, 1], [15, 1], [24, 1], [6, 0]]) { put(l.x + l.nx * far, l.y0, l.z + l.nz * far, yaw); let at = -1, back = false, top = false, still = false;
            for (let k = 0; k < 330 && !top && !back; k++) { c.yaw = yaw; if (at >= 0 && k === at + press) { if (!hold) g.keys.KeyW = false; still = c.state === 'ladder'; key('keydown', 'Space'); } if (at >= 0 && k === at + press + 4) key('keyup', 'Space'); step(); if (at < 0 && c.state === 'ladder') at = k;
              if (at >= 0 && k > at + press) { back = c.state !== 'ladder' && (c.pos.x - l.x) * l.nx + (c.pos.z - l.z) * l.nz > 1; top = c.onGround && c.pos.y > l.y1 - .2; } }
            out.ladders.push({ at: [l.x, l.y0, l.z].map(r2).join(), press, hold, on: at >= 0, still, back, top }); }
          // スマホ：親指を上へ倒して付き、turn 度まで縁に沿って回してから押す（中心は通らない）。スマホの既定の操作（追いかけるカメラ）で
          const mode = skyFollowCamera.mode; skyFollowCamera.setMode('after');
          for (const [press, turn] of [[9, 0], [15, 0], [9, 180], [15, 180], [15, 90]]) { const T = I.inputState, thumb = a => Object.assign(T, { on: true, id: 7, x: Math.sin(a * Math.PI / 180), y: -Math.cos(a * Math.PI / 180) }); put(l.x + l.nx * far, l.y0, l.z + l.nz * far, yaw); g.keys.KeyW = false; skyFollowCamera.reset(); thumb(0); let at = -1, back = false, top = false, still = false;
            for (let k = 0; k < 330 && !top && !back; k++) { if (at >= 0) thumb(turn * Math.min(1, (k - at) / 6)); if (at >= 0 && k === at + press) { still = c.state === 'ladder'; key('keydown', 'Space'); } if (at >= 0 && k === at + press + 4) key('keyup', 'Space'); step(); if (at < 0 && c.state === 'ladder') at = k;
              if (at >= 0 && k > at + press) { back = c.state !== 'ladder' && (c.pos.x - l.x) * l.nx + (c.pos.z - l.z) * l.nz > 1; top = c.onGround && c.pos.y > l.y1 - .2; } }
            Object.assign(T, { on: false, id: null, x: 0, y: 0 }); out.ladders.push({ at: [l.x, l.y0, l.z].map(r2).join(), press, turn, on: at >= 0, still, back, top }); } skyFollowCamera.setMode(mode); }
        // ③ 2 階の狭い戸口（通路を東へ走り、turn の所で北へ曲がる／外から入る）
        if (!location.pathname.includes('temple')) { for (const turn of [1, 1.4, 1.8, 2.1]) { put(-3, 4, -12, -Math.PI / 2, 6); let yaw = -Math.PI / 2, t0 = -1, done = -1, slow = 0; for (let k = 0; k < 200 && done < 0; k++) { if (t0 < 0 && c.pos.x > turn) { t0 = k; yaw = -.45; } c.yaw = yaw; step(); if (t0 >= 0) { if (hyp(c.vel.x, c.vel.z) < 1.5) slow++; if (c.pos.z < -14.6) done = k - t0; } } out.hall.push({ from: '通路 x ' + turn, done, slow }); }
          for (const [x, a] of [[1, 0], [1.6, 0], [1.6, 15], [1.6, -15], [2.1, 0], [2.1, -20]]) { const A = a * Math.PI / 180, yaw = Math.PI + A; g.DOOR_FEEDBACK.reset(g.DOORS); step(); step(); put(x, 4, -16.2, yaw, 6); let done = -1, slow = 0; for (let k = 0; k < 120 && done < 0; k++) { c.yaw = yaw; step(); if (hyp(c.vel.x, c.vel.z) < 1.5) slow++; if (c.pos.z > -12.4) done = k; } out.hall.push({ from: '外 x ' + x + ' 角度 ' + a, done, slow }); } }
        // ④ 床の角：角から 1.2 m・0.5 m の点に立ち、角の外へ向けて倒す
        { let v = 23; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296), boxes = I.jn.map(b => [rnd(), b]).sort((a, b) => a[0] - b[0]).map(q => q[1]); let n = 0;
          for (const b of boxes) { if (n >= 48) break; if (b.off || b.solid === false || b.maxY < -1 || b.maxY > 25 || b.maxX - b.minX < 2 || b.maxZ - b.minZ < 2 || b.minX < -80 || b.maxX > 80) continue; const k = Math.floor(rnd() * 4), sx = k & 1 ? -1 : 1, sz = k & 2 ? -1 : 1, y = b.maxY, x = (sx > 0 ? b.minX : b.maxX) + sx * 1.2, z = (sz > 0 ? b.minZ : b.maxZ) + sz * .5;
            if (!stands(x, y, z) || floor(x - sx * 1.7, y, z) !== null || floor(x, y, z - sz) !== null || !I.oe(x - sx * 1.6, y - .9, z, .3, 1.5) || !I.oe(x, y - .9, z - sz, .3, 1.5)) continue; n++;
            for (const a of [20, 45, 70]) { const A = a * Math.PI / 180, hx = -sx * Math.cos(A), hz = -sz * Math.sin(A), yaw = Math.atan2(-hx, -hz); put(x, y, z, yaw, 5); let back = 0, low = 0; for (let k = 0; k < 60; k++) { c.yaw = yaw; step(); low = Math.max(low, y - c.pos.y); if (c.onGround && c.state === 'normal' && c.vel.x * hx + c.vel.z * hz < -.6) back++; } out.corners.push({ at: [x, y, z].map(r2).join(), a, back, low: r2(low) }); } } }
        // ⑤ 枠の柱：絵は残っていて、柱のすぐ脇（体の端 5 cm が柱に掛かる所）に立てる
        const doors = (g.DOORS || []).map(d => [d.b, d.b.off]); for (const [b] of doors) b.off = true;   // 戸は開いている
        for (const b of I.jn) if (b.off && b.type === 'beam' && b.maxY - b.minY > 1.8 && b.maxX - b.minX < .2 && b.maxZ - b.minZ < .2) { const mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2, q = c.r + .01, spots = [[b.minX - q, mz], [b.maxX + q, mz], [mx, b.minZ - q], [mx, b.maxZ + q]].filter(([x, z]) => I.oe(x, b.minY + .1, z, c.r, 1.7)).map(([x, z]) => [x + Math.sign(mx - x) * (Math.abs(mx - x) > .1 ? .06 : 0), z + Math.sign(mz - z) * (Math.abs(mz - z) > .1 ? .06 : 0)]);
          out.posts.push({ at: [mx, b.minY, mz].map(r2).join(), spots: spots.length, free: spots.filter(([x, z]) => I.oe(x, b.minY + .1, z, c.r, 1.7)).length }); }
        for (const [b, off] of doors) b.off = off; for (const b of I.jn) if (b.ghost) { out.ghosts++; if (b.mesh?.visible) out.drawn++; }
        // ⑥ 階段・坂をまっすぐ走り下りる（[始まり, 向き]）
        if (!location.pathname.includes('temple')) for (const [at, h] of [...[2.3, 2.5, 2.8, 3.1, 3.4].map(z => [[19.15, 5.9, z], [1, 0]]), ...[35.5, 35.6, 35.7, 35.8].map(x => [[x, 3.4, -14.23], [0, 1]])]) { const yaw = Math.atan2(-h[0], -h[1]); put(...at, yaw, 6); let still = 0; const X = c.pos.x, Z = c.pos.z; for (let k = 0; k < 72; k++) { c.yaw = yaw; step(); if (hyp(c.vel.x, c.vel.z) < .5) still++; } out.stairs.push({ at: at.join(), still, far: r2((c.pos.x - X) * h[0] + (c.pos.z - Z) * h[1]) }); }
        for (const k of Object.keys(g.keys)) g.keys[k] = false; return out; });
      const say = a => a.slice(0, 5).map(o => JSON.stringify(o)).join(' ');
      if (page.startsWith('index')) { const D = r.doors, straight = D.filter(o => !o.a), bad = D.filter(o => !o.past || o.slow > 1); check(straight.length >= 7 && !straight.some(o => !o.past || o.slow), `${page}：戸へまっすぐ走り込んで止まらない（${straight.length} 本。止まった ${straight.filter(o => !o.past || o.slow).length}）${say(straight.filter(o => !o.past || o.slow))}`);
        check(D.length >= 20 && bad.length <= D.length * .1, `${page}：斜め 30° でも通り抜ける（${D.length} 本。止まった ${bad.length}）${say(bad)}`);
        const H = straight.filter(o => o.hand !== null), far = H.filter(o => o.hand > .85); check(H.length >= 5 && !far.length, `${page}：戸を押す手は、体が届く所で出る（${H.length} 本。届いていない ${far.length}・体から手の先まで ${H.map(o => o.hand).join(' ')} m）`); }
      const N = r.ladders.filter(o => o.turn !== undefined && o.on && o.still), kept = N.filter(o => !o.turn), away = N.filter(o => o.turn), L = r.ladders.filter(o => o.turn === undefined && o.on && o.still), early = L.filter(o => o.hold && o.press < 20), later = L.filter(o => o.press === 24 && !o.top), off = L.filter(o => !o.hold);
      check(early.length >= 6 && early.every(o => !o.back && o.top), `${page}：はしごに付いて 0.25 秒までのジャンプは、そのまま登る（${early.length} 回。弾かれた ${early.filter(o => o.back).length}）${say(early.filter(o => o.back || !o.top))}`);
      check(off.length >= 2 && off.every(o => o.back), `${page}：スティックを離して押せば、後ろへ離れる（${off.length} 回）${say(off.filter(o => !o.back))}`); check(later.length >= 1 && later.every(o => o.back), `${page}：付いて 0.4 秒たってからの 1 回は、後ろへ離れる（${later.length} 回）${say(later.filter(o => !o.back))}`);
      check(kept.length >= 4 && kept.every(o => !o.back && o.top), `${page}：スマホ：親指を倒したままなら、押しても登り続ける（${kept.length} 回）${say(kept.filter(o => o.back || !o.top))}`); check(away.length >= 6 && away.every(o => o.back), `${page}：スマホ：親指を横・下へ回して押せば、後ろへ離れる（${away.length} 回。離れなかった ${away.filter(o => !o.back).length}）${say(away.filter(o => !o.back))}`);
      if (page.startsWith('index')) { const T = r.stairs.filter(o => o.still > 2); check(r.stairs.length === 9 && !T.length, `${page}：階段・坂の途中で止まらない（${r.stairs.length} 本。止まった ${T.length}）${say(T)}`); }
      if (page.startsWith('index')) { const H = r.hall.filter(o => o.done < 0 || o.slow > 6); check(r.hall.length === 10 && !H.length, `${page}：2 階の狭い戸口を、曲がって出る・外から入る（${r.hall.length} 本。止まった ${H.length}）${say(H)}`);
        const P = r.posts.filter(o => o.spots); check(P.length >= 8 && P.every(o => o.free), `${page}：戸口の枠の柱のすぐ脇を通れる（${P.length} 本）${say(P.filter(o => !o.free))}`); check(r.ghosts >= 15 && r.drawn === r.ghosts, `${page}：当たりを外した枠の絵は残っている（${r.drawn} / ${r.ghosts} 本）`); }
      const C = r.corners, back = C.filter(o => o.back > 1), fell = C.filter(o => o.low > 1); check(C.length >= 60 && back.length <= C.length * .02, `${page}：床の角へ斜めに倒しても、逆の向きへ走らされない（${C.length} 本。走らされた ${back.length}）${say(back)}`); check(!fell.length, `${page}：床の角で落ちない（${fell.length}）${say(fell)}`);
      const err = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!err.length, page + '：エラーなし ' + err.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });

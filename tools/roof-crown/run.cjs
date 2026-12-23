// 案の流れ（plans.js の routes）を、実ゲームの入力だけで通す。node tools/roof-crown/run.cjs <案> [流れ,…] [回数 24] [port]   TR=1 で最初に切れた回の足あと・TR=fail で切れた回の全部（止まる前の 3 秒）、OUT=<json> で結果と真ん中の 1 回の足あとを書き足す
// 種類：run＝走る（1.4 m までの段は跳ぶ）／jump＝縁・段で跳ぶ／slide＝しゃがんで滑り出す／sjump＝滑ったまま、点（＝縁）の 1.6〜3.0 m 手前で跳ぶ／bar＝跳んで鉄棒をつかみ、前へ振れたら離す／
//   land＝着地を待つ／hang＝取っ手（次の取っ手へはジャンプ）／up＝登り切る／red＝追手を次の点と反対側に置いて構えさせ、赤の間に実際にジャンプを押す（着いた高さが違えば失敗）。
// ばらつき：始めの横ずれ ±0.3 m・向き ±10°・踏み切り 縁の 0.4〜1.6 m 手前・赤を押すのは噛みつきの 0.04〜0.13 秒前。技の状態に入らずに先へ着いた回は「飛ばした」として分ける。
// DASH の輪は、置いた所から 6・20 m 先に置き直される作り。走者を屋上に置くと道の真上に来て（実際のランでは開始地点 (-42, 0, 8) のそば）速さ 7.8 m/s で石段を跳び越すので、実際のランと同じ所へ戻す。
const fs = require('fs'), { open } = require('../temple/harness.cjs'), PLANS = require('./plans.js');
const [plan, only, runs, port] = [process.argv[2], (process.argv[3] || '').split(',').filter(Boolean), +process.argv[4] || 24, +process.argv[5] || 9400];
// LIVE=<難易度> … 案の loop（押し引きなしで同じ輪を回る道）を、ふつうの夜で 2 分回り続ける。輪を回るだけで生き残れるか（撃たない・かわさない）
const live = process.env.LIVE;
(async () => {
  const h = await open({ page: 'index.html', query: `&crown=${plan}${live ? '&fallSave=0' : '&campRush=0&fallSave=0'}${process.env.QUERY || ''}`, port, ...(live ? { difficulty: live } : {}), viewport: { width: 320, height: 180 } });
  try {
    await h.page.addScriptTag({ path: __dirname + '/../flow/lib.js' }); await h.page.waitForFunction(() => window.skyAutoDodge && window.skyParry);
    const n = await h.page.evaluate(() => [__game.NAV.nodes.length, SKY_ROOF_CROWN.boxes]); console.log(plan, PLANS[plan].name, '経路の点', n[0], '足した箱', n[1], h.errors.slice(0, 2).join(' | '));
    for (const [id, R] of Object.entries(live ? { loop: { name: '輪を回るだけ（' + live + '）', pts: Array.from({ length: 60 }, () => PLANS[plan].loop).flat() } } : PLANS[plan].routes)) { if (only.length && !only.includes(id)) continue;
      const res = await h.page.evaluate(({ R, runs, live }) => {
        const { g, c, K, yawTo, reset, floorAt, jump } = F, I = __skyInternals; let seed = 1223; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1;
        const key = t => dispatchEvent(new KeyboardEvent(t, { code: 'Space' })), out = [], pts = R.pts.map(q => ({ x: q[0], y: q[1], z: q[2], k: q[3], name: q[4] || '' }));
        g.S.gunOn = g.S.autoFire = false; let Z = I.Jt.find(z => !z.dead && !z.dog); g.SCR.off = g.PACE.off = g.MARK.off = true; const park = () => { if (!I.Jt.includes(Z) || Z.dead || Z.remove) { Z = I.Jt.find(z => !z.dead && !z.remove && !z.dog && !z.boss); if (!Z) { g.spawnZombie?.(); Z = I.Jt.find(z => !z.dead && !z.remove); } } };
        const quiet = keep => { if (live) return; park(); g.GAME.spawnT = g.GAME.surgeT = 1e9; c.life = 3; g.GAME.over = false; g.GAME.t = 5; for (const z of I.Jt) if (z !== Z) { z.dead = true; z.remove = true; } if (!keep) { c.invuln = Math.max(c.invuln, g.time + 9); if (Z) { Z.pos.set(-60, .02, -1); Z.vel.set(0, 0, 0); Z.stun = 9; Z.atkT = 0; Z.hp = 1e6; Z.fall = Z.rise = null; } } };
        for (let r = 0; r < runs; r++) { if (live) { let v = (1000 + r * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); g.SCR.off = g.PACE.off = g.MARK.off = false; g.startGame(); g.S.gunOn = g.S.autoFire = false; g.S.sendLog = false; for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.advance(1 / 60); }
          const a = pts[0], b = pts[1] || a, L = Math.hypot(b.x - a.x, b.z - a.z) || 1, off = sym() * .3; F.quiet = () => quiet(); quiet();
          c.pos.set(0, 50, 0); g.placeAt({ x: a.x - (b.z - a.z) / L * off, y: a.y + .02, z: a.z + (b.x - a.x) / L * off, yaw: yawTo(b.x - a.x, b.z - a.z) + sym() * .17 }); for (const k of Object.keys(K)) K[k] = false; skySwing.reset?.(); skyAutoDodge.reset(); skyParry.reset(); skyDash.reset(true); skyDash.placePickups({ x: -42, y: 0, z: 8 }, 0); c.vel.set(0, 0, 0); Object.assign(c, { state: 'normal', jumpBuf: 0, slideCD: 0, invuln: 0 });
          const ahead = .4 + rnd() * 1.2, sAhead = 1.6 + rnd() * 1.4, redAt = .04 + rnd() * .09, falls = g.stats.falls || 0; let k = a.k === 'red' ? 0 : 1, i = 0, last = 0, yaw = c.yaw, tapK = null, used = false, turn = false, redT = 0, dist = 0, slow = 0, fail = '', skipped = [], maxV = 0, maxY = 0, air = 0, tech = 0; const tr = [], at = [], px = { x: c.pos.x, z: c.pos.z };
          const tap = () => { if (tapK == null) { key('keydown'); tapK = 3; } }, next = () => { at.push(+(i / 60).toFixed(1)); k++; last = i; used = turn = false; redT = 0; };
          for (; i < 60 * (live ? 125 : 30) && k < pts.length; i++) { if (live && g.GAME.over) { fail = '捕まった'; break; }
            const t = pts[k], st = c.state, dx = t.x - c.pos.x, dz = t.z - c.pos.z, d = Math.hypot(dx, dz), dy = t.y - c.pos.y, flying = skyAutoDodge.flying;
            if (t.k === 'red' && !used) { // 点へ走り、着いたら追手を次の点と反対側 1.6 m に置いて構えさせる → 赤で押す
              if (!redT && d > .7) { quiet(); yaw = yawTo(dx, dz); c.yaw = yaw; K.KeyW = true; }
              else { K.KeyW = false; const q = pts[k + 1], l = Math.hypot(q.x - c.pos.x, q.z - c.pos.z) || 1, ux = (q.x - c.pos.x) / l, uz = (q.z - c.pos.z) / l; quiet(true); if (!redT) { c.invuln = 0; skyParry.reset(); skyParry.cool = 3; Object.assign(Z, { stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, boss: false, dead: false, remove: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true }); Z.pos.set(c.pos.x - ux * 1.6, c.pos.y, c.pos.z - uz * 1.6); Z.vel.set(0, 0, 0); c.yaw = yawTo(-ux, -uz); }
                redT++; if (Z.atkT <= redAt || redT > 60) { tap(); used = true; tech++; } } }
            else if (t.k === 'red') { quiet(true); K.KeyW = false; if (redT++ > 12 && !skyAutoDodge.flying && c.onGround) { const up = c.pos.y - t.y; if (up < 1.5) { fail = '赤で上がれず ' + JSON.stringify(skyAutoDodge.counts?.redLog?.slice(-1) ?? skyAutoDodge.last ?? '').slice(0, 160); break; } yaw = c.yaw; next(); } if (redT > 200) { fail = '赤が出ない'; break; } }
            else {
              quiet(); K.KeyW = st !== 'slide' && t.k !== 'up' || t.k === 'up'; K.KeyC = st === 'slide';
              if (st === 'swing') { const A = skySwing.active; if (A && A.angle >= .7 && A.omega > 1.1) tap(); if (t.k === 'bar' && !used) { used = true; tech++; } }
              else if (skyLedgeHang.active()) { if (t.k === 'hang' && !used && Math.hypot(dx, dz) < 1.8 && Math.abs(dy - 2) < .8) { used = true; tech++; } if (i % 24 === 9) { c.jumpBuf = .15; tap(); } }
              else if (st === 'ledge') { if (i % 16 === 5 && t.k !== 'land') jump(); }
              else {
                const nx = t.k === 'sjump' && d < 5 && pts[k + 1], want = nx ? yawTo(nx.x - c.pos.x, nx.z - c.pos.z) : yawTo(dx, dz), turnBy = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)), e = !c.onGround && (d < 1.1 || Math.abs(turnBy) > 1.4 && d < 2.5) ? 0 : turnBy; /* 点のすぐそば・跳び越した後は、空中で向き直らない（人は、足元や後ろの点へ体を回さない） */ yaw += Math.max(c.onGround ? -.2 : -.06, Math.min(c.onGround ? .2 : .06, e));
                if (c.onGround) { const edge = q => floorAt(c.pos.x - Math.sin(yaw) * q, c.pos.z - Math.cos(yaw) * q, c.pos.y, .9) == null, up = dy > .55 && d < 2.6;
                  if (t.k === 'slide') { const q = pts[k + 1] || t, qx = q.x - t.x, qz = q.z - t.z; if (st !== 'slide' && (d < 1.2 || turn || pts[k - 1].k === 'slide' && !used)) { turn = true; yaw = yawTo(qx, qz); const vv = Math.hypot(c.vel.x, c.vel.z); if (vv > 3 && c.vel.x * qx + c.vel.z * qz > .985 * vv * Math.hypot(qx, qz)) c.crouchPressed = true; } }
                  else if (t.k === 'sjump') { if (d < sAhead && c.jumpBuf <= 0) jump(); }
                  else if (['jump', 'bar', 'hang'].includes(t.k) && (edge(ahead) || up && t.k === 'jump' || t.k === 'hang' && d < 1.6)) jump();
                  else if (t.k === 'run' && up && dy < 1.4 && floorAt(c.pos.x - Math.sin(yaw) * .7, c.pos.z - Math.cos(yaw) * .7, c.pos.y, .5) == null) jump(); }
              }
              c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw;
            }
            g.advance(1 / 60); if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; }
            const v = Math.hypot(c.vel.x, c.vel.z); dist += Math.hypot(c.pos.x - px.x, c.pos.z - px.z); px.x = c.pos.x; px.z = c.pos.z; if (v < 3 && c.state !== 'swing' && !skyAutoDodge.flying) slow++; maxV = Math.max(maxV, v); maxY = Math.max(maxY, c.pos.y); if (!c.onGround) air++; if (i % 6 === 0) tr.push([+(i / 60).toFixed(1), k, +c.pos.x.toFixed(1), +c.pos.y.toFixed(1), +c.pos.z.toFixed(1), c.state, +v.toFixed(1)]);
            if (k >= pts.length) break; const q = pts[k], dd = Math.hypot(q.x - c.pos.x, q.z - c.pos.z), yy = Math.abs(q.y - c.pos.y);
            if (q.k === 'red') { /* 上で進める */ }
            else if (q.k === 'bar') { if (used && c.state !== 'swing') next(); else if (c.onGround && c.pos.y < q.y - 5) { fail = '鉄棒を外した'; break; } }
            else if (q.k === 'slide') { if (c.state === 'slide' && dd < 1.6) { tech++; next(); } }
            else if (q.k === 'sjump') { if (!c.onGround && c.state === 'normal') { tech++; next(); } }
            else if (q.k === 'hang') { if (used) next(); }
            else if (q.k === 'land') { if (c.onGround && c.state !== 'ledge') { if (yy < 1.3 && dd < 5.5) next(); else { fail = '着地ずれ'; break; } } }
            else if (dd < (q.k === 'jump' ? 1.7 : 1) && yy < 1.1 && c.onGround && (c.state === 'normal' || c.state === 'slide')) { if (q.k === 'jump') tech++; next(); }
            if ((g.stats.falls || 0) > falls || c.pos.y < -3) { fail = '落下'; break; } if (i - last > 60 * 5) { fail = '止まった'; break; }
          }
          if (tapK != null) key('keyup'); for (const q of Object.keys(K)) K[q] = false;
          out.push({ ok: k >= pts.length, k, fail: fail && `${k}:${pts[k]?.k} ${fail} @${[c.pos.x, c.pos.y, c.pos.z].map(v => v.toFixed(1))}`, sec: +(i / 60).toFixed(1), dist: +dist.toFixed(0), slow: +(slow / 60).toFixed(1), maxV: +maxV.toFixed(1), maxY: +maxY.toFixed(1), air: +(air / 60).toFixed(1), tech, at, tr });
        }
        return out;
      }, { R, runs, live });
      if (live) { const t = res.map(r => r.sec).sort((a, b) => a - b); console.log(` ${R.name}\n   もった秒 ${t.join(' ')}・真ん中 ${t[t.length >> 1]}・2分 ${t.filter(v => v >= 115).length}/${runs}・終わり方 ${res.map(r => r.fail.split(' @')[0].replace(/^\d+:/, '')).join(' / ')}・技 ${res.map(r => r.tech).join(' ')}・場所 ${res.map(r => (r.k % PLANS[plan].loop.length) + '@' + r.fail.split('@')[1]).join(' ')}`); continue; }
      const ok = res.filter(r => r.ok), med = f => { const v = ok.map(f).sort((a, b) => a - b); return v[v.length >> 1]; }, by = {}; for (const r of res) if (!r.ok) { const q = r.fail.split(' @')[0]; (by[q] = by[q] || []).push(r.fail.split(' @')[1]); }
      console.log(` ${id} ${R.name}\n   完走 ${ok.length}/${runs}・${med(r => r.sec) ?? '-'} 秒・${med(r => r.dist) ?? '-'} m・技 ${med(r => r.tech) ?? '-'}・遅い ${med(r => r.slow) ?? '-'} 秒・最高 ${med(r => r.maxV) ?? '-'} m/s・頂 ${med(r => r.maxY) ?? '-'} m・宙 ${med(r => r.air) ?? '-'} 秒`);
      for (const [q, v] of Object.entries(by)) console.log(`   切れ ${q} ×${v.length} ${v.slice(0, 4).join(' | ')}`); 
      if (process.env.OUT) { const best = ok.slice().sort((a, b) => a.sec - b.sec)[ok.length >> 1] || res.slice().sort((a, b) => b.k - a.k)[0], f = process.env.OUT, all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
        all[plan + '/' + id] = { ok: ok.length, runs, sec: med(r => r.sec), dist: med(r => r.dist), tech: med(r => r.tech), slow: med(r => r.slow), maxV: med(r => r.maxV), maxY: med(r => r.maxY), air: med(r => r.air), fell: res.filter(r => r.fail.includes('落下')).length, fails: Object.fromEntries(Object.entries(by).map(([q, v]) => [q, v.length])), at: best.at, done: best.ok, path: best.tr.map(t => [t[0], t[2], t[3], t[4], t[5]]) };
        fs.writeFileSync(f, JSON.stringify(all)); }
      if (process.env.TR === 'fail') { for (const r of res) if (!r.ok) console.log('   ✗ ' + r.fail + '\n     ' + r.tr.filter(t => t[0] > r.sec - 7).filter((t, i, L) => !i || t[0] < L[0][0] + 3.2).map(t => t.slice(1).join(',')).join('  ')); }
      else if (process.env.TR) console.log((res.find(r => !r.ok) || res[0]).tr.map(t => t.join(',')).join('  '));
    }
  } finally { await h.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; setTimeout(() => process.exit(1), 500); });

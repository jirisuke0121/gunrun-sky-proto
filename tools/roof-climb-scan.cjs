// 旧市街：高い面（3.3 m 以上）の縁を 1.5 m おきに調べ、下の床から人が走って跳んでよじ登れるかを実ゲームの物理で試す。
// 寺の tools/temple/roof-climb-scan.cjs と同じ物差し（docs/TEMPLE_ROOF_GRAB_2026-12-06.md）を、旧市街の当たり箱（__skyInternals.jn）で行う。測るだけ・ゲームは変えない。
//   node tools/roof-climb-scan.cjs [出力.json（既定は一時フォルダ）] [間引き=1]    全点で約 1〜2 分（ソフトウェア描画・描かずに __game.advance で進める）
//   環境変数：PORT（既定 8854）・MAX_RISE（既定 5.2 m。3.5 m を超える分は「人は 3.2 m まで」の検査用）・QUERY（追加のクエリ。例 &awnings=old）・BOX=12,40（箱の番号で絞る）
// 出発は縁の外 2.6 m（無ければ 1.0 m）の床（追手の経路の点がある床）。高さの差 0.5 m〜MAX_RISE を試す（寺の集計と同じ 0.5〜3.5 m は別に数える）。追手はいない。
// 壁の駆け上がり（enhancements.js の oldTownTick）は requestAnimationFrame で動き、__game.advance では走らないので、ここで同じ式を 60 Hz（2 歩に 1 回）でまねる。
//   12/06：本物の oldTownTick（requestAnimationFrame を待って進める）と 73 走を比べ、登れた／登れないは 73 走とも一致。
//   KICK=0 でまねを止める（駆け上がり無しの比較）。日よけ布の跳ね返り（同じ関数・12/06 に撤去）はまねない。空中で上向きの速さが 1.5 m/s 以上急に増えた走り（跳ね返り・ジャンプ台など）は登れた数に入れない。
// 「登れた」＝その箱の真上（縁から体の半径の内側）に、跳んだあとの着地・よじ登りで立った。はしご・ロープ・フック・壁走りを使った走り、跳ばずに歩いて（段差の乗り越え）上がった走りは数えない。
// 出発の床：登れた跳びの踏み切りの床（最後に立っていた床）。高さ（面 − 踏み切りの床）が 3.25 m を超えたら「3.2 m の決まり」の違反として出す（寺の MAX_UP と同じ）。
const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os'); const { open } = require('./temple/harness.cjs');
(async () => {
  const out = process.argv[2] || path.join(os.tmpdir(), 'roof-climb-old-town.json'), STRIDE = Math.max(1, +(process.argv[3] || 1));
  const MAX_RISE = +(process.env.MAX_RISE || 5.2), KICK = process.env.KICK !== '0', BOX = process.env.BOX ? process.env.BOX.split(',').map(Number) : null;
  const t0 = Date.now();
  const { page, errors, close } = await open({ page: 'index.html', port: +(process.env.PORT || 8854), query: process.env.QUERY || '' });
  // 1) 調べる縁の点を作る
  const plan = await page.evaluate(({ STRIDE, MAX_RISE, BOX }) => {
    const g = __game, s = __skyInternals, N = g.NAV.nodes, J = s.jn, r2 = v => Math.round(v * 100) / 100;
    const grid = new Map(); for (const n of N) { const k = Math.floor(n.x) + ',' + Math.floor(n.z); (grid.get(k) || grid.set(k, []).get(k)).push(n); }
    const floors = (x, z) => { const hs = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get((Math.floor(x) + i) + ',' + (Math.floor(z) + j)) || []) if (Math.hypot(n.x - x, n.z - z) < 0.6 && !hs.some(h => Math.abs(h - n.y) < 0.3)) hs.push(n.y); return hs; };
    const live = J.filter(b => !b.off && b.type !== 'door');
    // 縁のすぐ外に、同じかそれ以上の高さの面があれば（つながっている面）調べない
    const covered = (b, x, z) => live.some(o => o !== b && o.maxY > b.maxY - 0.45 && o.minY < b.maxY + 1.7 && x > o.minX - 0.01 && x < o.maxX + 0.01 && z > o.minZ - 0.01 && z < o.maxZ + 0.01);
    const tops = []; J.forEach((b, i) => { if (b.off || b.type === 'door' || b.maxY < 3.3) return; if (Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < 0.3) return; if (BOX && !BOX.includes(i)) return; tops.push(i); });
    const pts = []; let k = 0;
    for (const i of tops) { const b = J[i];
      const sides = [['-x', [1, 0], b.minZ, b.maxZ, u => [b.minX, u]], ['+x', [-1, 0], b.minZ, b.maxZ, u => [b.maxX, u]], ['-z', [0, 1], b.minX, b.maxX, u => [u, b.minZ]], ['+z', [0, -1], b.minX, b.maxX, u => [u, b.maxZ]]];
      for (const [side, dir, a0, a1, at] of sides) {
        const len = a1 - a0; if (len < 0.5) continue; const cnt = Math.max(1, Math.round(len / 1.5));
        const depth = side[1] === 'x' ? b.maxX - b.minX : b.maxZ - b.minZ, inset = Math.min(0.3, depth / 2);
        for (let q = 0; q < cnt; q++) { const u = a0 + (q + 0.5) * len / cnt, [ex, ez] = at(u);
          if (covered(b, ex - dir[0] * 0.3, ez - dir[1] * 0.3)) continue;
          // 上に立てない面（すぐ上に屋根・梁がある）は調べない
          if (!s.oe(ex + dir[0] * inset, b.maxY + 0.05, ez + dir[1] * inset, 0.2, 1.6)) continue;
          const starts = [];
          for (const d of [2.6, 1.0]) { const px = ex - dir[0] * d, pz = ez - dir[1] * d;
            for (const fh of floors(px, pz)) { const rise = b.maxY - fh; if (rise >= 0.5 && rise <= MAX_RISE) starts.push({ d, x: r2(px), z: r2(pz), fh: r2(fh), rise: r2(rise) }); } }
          if (!starts.length) continue;
          if (k++ % STRIDE) continue;
          pts.push({ i, type: b.type, top: r2(b.maxY), side, dir, x: r2(ex), z: r2(ez), starts, area: g.areaName(ex, b.maxY, ez) });
        }
      }
    }
    return { pts, all: k, boxes: tops.length };
  }, { STRIDE, MAX_RISE, BOX });
  console.log(`箱 ${plan.boxes}・縁の点 ${plan.all}（床がある点）・調べる ${plan.pts.length}（間引き ${STRIDE}）`, ((Date.now() - t0) / 1000 | 0) + 's');

  // 2) 実ゲームの物理で走って跳ぶ
  await page.evaluate(({ KICK }) => {
    const g = __game, s = __skyInternals, c = g.P, U = s.U, J = s.jn, dt = 1 / 120;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    // 壁の駆け上がり（enhancements.js の oldTownTick と同じ式）
    const solidTopAhead = (px, pz, feet) => { let top = -1e9; for (const b of J) { if (b.off || b.type === 'prop' || b.type === 'rail') continue; if (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && b.minY < feet + 1.2 && b.maxY > feet + 0.4) top = Math.max(top, b.maxY); } return top; };
    let kickUsed = false;
    const kickTick = () => {
      if (c.onGround) { kickUsed = false; return null; }
      if (c.state !== 'normal' || kickUsed) return null;
      const sp = Math.hypot(c.vel.x, c.vel.z); if (!(sp > 3.5 && c.vel.y > -2.5)) return null;
      const dx = c.vel.x / sp, dz = c.vel.z / sp, y = c.pos.y, top = solidTopAhead(c.pos.x + dx * 0.6, c.pos.z + dz * 0.6, y), h = top - y;
      if (!(h > U.mantleReach + 0.05 && h <= U.mantleReach + 1.6)) return null;
      kickUsed = true; const need = h - U.mantleReach + 0.45;
      c.vel.y = Math.max(c.vel.y, Math.sqrt(2 * U.gravity * need)); c.vel.x = dx * Math.min(sp, 3); c.vel.z = dz * Math.min(sp, 3);
      return { y: Math.round(y * 100) / 100, h: Math.round(h * 100) / 100 };
    };
    const r2 = v => Math.round(v * 100) / 100;
    window.__climbRun = (p, st, before, kickOn) => {
      const b = J[p.i], [dx, dz] = p.dir, yaw = Math.atan2(-dx, -dz), R = (c.r || 0.3) - 0.02;
      const onTarget = () => c.onGround && Math.abs(c.pos.y - b.maxY) < 0.15 && c.pos.x > b.minX - R && c.pos.x < b.maxX + R && c.pos.z > b.minZ - R && c.pos.z < b.maxZ + R;
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      g.placeAt({ x: st.x, y: st.fh + 0.02, z: st.z, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt);
      if (Math.abs(c.pos.y - st.fh) > 0.5 || !c.onGround) return { bad: true };
      kickUsed = false; key('KeyW', 'keydown');
      let jumped = false, groundY = c.pos.y, takeoffY = c.pos.y, hop = null, kick = null, boost = 0, dash = 0, other = '', res = null, landT = -1, prevVy = c.vel.y;
      const states = new Set();
      for (let i = 0; i < 120 * 2.4; i++) {
        const prevAir = !c.onGround || c.state === 'ledge', prevNormalAir = c.state === 'normal' && !c.onGround, prevY = c.pos.y, prevState = c.state;
        g.advance(dt); if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = yaw;
        // 空中で上向きの速さが急に増えた（跳ね返り・ジャンプ台など）。踏み外し直後の普通のジャンプ（7.2 m/s まで）は除く。駆け上がりのまねは、この判定のあとで足す
        if (prevNormalAir && c.state === 'normal' && !c.onGround && c.vel.y - prevVy > 1.5 && c.vel.y > U.jumpVel + 0.05) boost = Math.max(boost, r2(c.vel.y));
        if (kickOn && i % 2 === 1) { const k = kickTick(); if (k) { kick = k; if (hop) hop.kick = k; } }
        states.add(c.state); if (['ladder', 'zip', 'hook', 'swing', 'wallrun', 'rope'].includes(c.state)) other = c.state;
        if (c.onGround && c.state === 'normal' && Math.hypot(c.vel.x, c.vel.z) > U.sprintSpeed * 1.08 + 0.3) dash = 1;
        prevVy = c.vel.y;
        const air = !c.onGround || c.state === 'ledge';
        if (!prevAir && air) { takeoffY = groundY; hop = { from: r2(takeoffY), kinds: [], kick: null }; }
        if (c.state === 'ledge' && prevState !== 'ledge' && hop && c.ledge) hop.kinds.push(c.ledge.kind);
        if (!air) groundY = c.pos.y;
        const along = (c.pos.x - st.x) * dx + (c.pos.z - st.z) * dz;
        if (!jumped && along >= st.d - before) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 3 === 0) key('Space', 'keyup');
        if (onTarget()) {
          const landed = prevAir && hop;
          res = landed ? { up: true, how: hop.kinds.length ? hop.kinds.join('+') : 'jump', from: hop.from, kick: hop.kick } : { up: false, how: 'walk', from: r2(prevY) };
          break;
        }
        if (jumped && hop && !air && landT < 0) landT = i;
        if (landT >= 0 && i - landT > 36) break;   // 跳んで着地してから 0.3 秒たっても上にいない
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      if (!res) res = { up: false, how: 'none' };
      if (res.up && (boost || other)) { res.excluded = boost ? 'boost' + boost : other; res.up = false; }
      return { ...res, end: [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)], dash, states: [...states].join('/') };
    };
  }, { KICK });

  const rows = []; let runs = 0, tLast = Date.now();
  const CH = 12;
  for (let k = 0; k < plan.pts.length; k += CH) {
    const chunk = plan.pts.slice(k, k + CH);
    const r = await page.evaluate(({ chunk, KICK }) => chunk.map(p => {
      let best = null, runs = 0;
      for (const d of [2.6, 1.0]) {
        for (const st of p.starts.filter(s => s.d === d)) {
          let up = null, tries = 0, last = null;
          for (const before of d > 2 ? [0.3, 1.1, 1.6, 2.2] : [0.3, 0.9]) { const q = window.__climbRun(p, st, before, KICK); runs++; if (q.bad) continue; tries++; last = { ...q, before }; if (q.up) { up = last; break; } }
          if (!tries) continue;
          const cand = { d, fh: st.fh, rise: st.rise, ...(up || last) };
          if (!best || (cand.up && !best.up)) best = cand;
          if (up) break;
        }
        if (best && best.up) break;
      }
      // 3.25 m を超えて登れた点は、駆け上がり無しでも登れるかを試す
      if (best && best.up && KICK && best.kick) {
        const st = p.starts.find(s => s.d === best.d && s.fh === best.fh); let nk = false;
        for (const before of best.d > 2 ? [0.3, 1.1, 1.6, 2.2] : [0.3, 0.9]) { const q = window.__climbRun(p, st, before, false); runs++; if (q.up) { nk = { how: q.how, from: q.from }; break; } }
        best.noKick = nk;
      }
      return { best, runs };
    }), { chunk, KICK });
    chunk.forEach((p, j) => { runs += r[j].runs; if (r[j].best) rows.push({ i: p.i, type: p.type, top: p.top, side: p.side, x: p.x, z: p.z, area: p.area, ...r[j].best }); });
    if (Date.now() - tLast > 60000 || k + CH >= plan.pts.length) { tLast = Date.now(); console.log(`${Math.min(k + CH, plan.pts.length)}/${plan.pts.length} 点・${runs} 回`, ((Date.now() - t0) / 1000 | 0) + 's'); }
  }
  // 3) 屋根ごとにまとめる：同じ高さ（±0.15 m）で接している箱を 1 つの屋根とみなす
  const boxes = await page.evaluate(ids => ids.map(i => { const b = __skyInternals.jn[i]; return [i, b.minX, b.maxX, b.minZ, b.maxZ, b.maxY, b.type]; }), [...new Set(rows.map(r => r.i))]);
  const par = new Map(boxes.map(b => [b[0], b[0]])), find = a => { while (par.get(a) !== a) a = par.get(a); return a; };
  for (const a of boxes) for (const b of boxes) if (a[0] < b[0] && Math.abs(a[5] - b[5]) <= 0.15 && a[1] <= b[2] + 0.15 && b[1] <= a[2] + 0.15 && a[3] <= b[4] + 0.15 && b[3] <= a[4] + 0.15) par.set(find(a[0]), find(b[0]));
  const bb = new Map(boxes.map(b => [b[0], b]));
  const roofs = new Map();
  for (const r of rows) { const id = find(r.i), o = roofs.get(id) || roofs.set(id, { id, boxes: new Set(), top: r.top, n: 0, up: 0, nA: 0, upA: 0, low: 0, lowUp: 0, area: r.area, types: new Set(), x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, rises: [] }).get(id);
    const b = bb.get(r.i); o.boxes.add(r.i); o.types.add(r.type); o.x0 = Math.min(o.x0, b[1]); o.x1 = Math.max(o.x1, b[2]); o.z0 = Math.min(o.z0, b[3]); o.z1 = Math.max(o.z1, b[4]);
    o.n++; if (r.up) o.up++; if (r.rise <= 3.5) { o.nA++; if (r.up) o.upA++; } if (r.fh < 2) { o.low++; if (r.up) o.lowUp++; } if (r.up) o.rises.push(r.top - r.from); }
  for (const r of rows) r.roof = find(r.i);
  const roofList = [...roofs.values()].map(o => ({ ...o, boxes: [...o.boxes], types: [...o.types], maxRise: o.rises.length ? Math.round(Math.max(...o.rises) * 100) / 100 : null, rises: undefined }));
  fs.writeFileSync(out, JSON.stringify({ when: new Date().toISOString(), STRIDE, MAX_RISE, KICK, plan: { all: plan.all, tested: plan.pts.length, boxes: plan.boxes }, rows, roofs: roofList }));

  // 4) 表示
  const A = rows.filter(r => r.rise <= 3.5), cnt = (a, f) => a.filter(f).length, pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
  console.log(`\n(A) 高さの差 0.5〜3.5 m（寺と同じ）：${A.length} 点のうち登れた ${cnt(A, r => r.up)}（${pc(cnt(A, r => r.up), A.length)}）`);
  const lowA = A.filter(r => r.fh < 2); console.log(`    低い床（2 m 未満）から：${lowA.length} 点中 ${cnt(lowA, r => r.up)}・高い床から：${A.length - lowA.length} 点中 ${cnt(A, r => r.up && r.fh >= 2)}`);
  console.log(`    登り方：${Object.entries(A.filter(r => r.up).reduce((o, r) => (o[r.how + (r.kick ? '+駆け上がり' : '')] = (o[r.how + (r.kick ? '+駆け上がり' : '')] || 0) + 1, o), {})).map(([k, v]) => k + ' ' + v).join('・')}`);
  console.log(`    数えなかった走り：${Object.entries(rows.filter(r => r.excluded || r.how === 'walk').reduce((o, r) => (o[r.excluded || 'walk'] = (o[r.excluded || 'walk'] || 0) + 1, o), {})).map(([k, v]) => k + ' ' + v).join('・') || 'なし'}　DASH を拾った走り ${cnt(rows, r => r.dash)}`);
  console.log('    全周どこからでも登れる屋根（0.5〜3.5 m の点の 8 割以上・4 点以上）：');
  for (const o of roofList.filter(o => o.nA >= 4 && o.upA / o.nA >= 0.8).sort((a, b) => b.nA - a.nA)) console.log(`      ${o.area} H${o.top} x ${o.x0.toFixed(1)}〜${o.x1.toFixed(1)} z ${o.z0.toFixed(1)}〜${o.z1.toFixed(1)}（箱 ${o.boxes.join(',')}・${o.types.join('/')}）：${o.upA}/${o.nA}`);
  console.log('    屋根ごと（登れた点の多い順・上位 40）：');
  for (const o of roofList.filter(o => o.up).sort((a, b) => b.up - a.up).slice(0, 40)) console.log(`      ${o.area} H${o.top} x ${o.x0.toFixed(1)}〜${o.x1.toFixed(1)} z ${o.z0.toFixed(1)}〜${o.z1.toFixed(1)}：登れた ${o.up}/${o.n}（0.5〜3.5 m ${o.upA}/${o.nA}・低い床から ${o.lowUp}/${o.low}）最大の差 ${o.maxRise}`);
  const V = rows.filter(r => r.up && r.top - r.from > 3.25).sort((a, b) => (b.top - b.from) - (a.top - a.from));
  console.log(`\n(B) 普通に跳んで、踏み切りの床より 3.25 m を超えて高い面に立てた点：${V.length}`);
  for (const r of V) console.log(`    ${r.area} H${r.top} 縁 (${r.x}, ${r.z}) ${r.side}・踏み切り ${r.from}（差 ${(r.top - r.from).toFixed(2)}）・${r.how}${r.kick ? `・駆け上がり（空中 ${r.kick.y} で壁まで ${r.kick.h} m）` : ''}${r.kick ? (r.noKick ? `・駆け上がり無しでも登れる（${r.noKick.how}）` : '・駆け上がり無しでは登れない') : ''}・箱 ${r.i} ${r.type}`);
  console.log(`\n${runs} 回・${((Date.now() - t0) / 1000 | 0)} 秒・errors`, errors.slice(0, 3));
  await close();
})().catch(e => { console.error(e); process.exit(1); });

// 跳び移りの決め技を、町ぜんたいで実ゲームで試す（docs/GAP_TRICK_2026-12-24.md の 11 章・17 章）。
//   node tools/gap/scan.cjs <出力.json> [ページ=index.html] [URL の追加]     ONLY=flip,dive（技を絞る）  MAX=400（試す数の上限）  LATE=1（自動ジャンプが跳んだ 0.1 秒後に押す「少し遅い押し」だけを試す）
// 1) 足場の点ごとに 8 方向、走って来て今押したことにして計画（planGap）だけ見る → 同じ隙間・同じ技を 1 つにまとめる。
// 2) まとめた 1 つずつ、同じ所から走らせて、技あり（押す間合い 3 通り）・技なし（ふつうのジャンプ 6 通り）で試す。
// 見るもの：技が出たか・決めた床に着いたか・着いた所で体が壁に入っていないか・落ちた数・技なしでも同じ床に着けるか（着けないなら「技でしか着けない床」）・着くまでの秒数。
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [out, file = 'index.html', extra = ''] = process.argv.slice(2), ONLY = (process.env.ONLY || '').split(',').filter(Boolean), MAX = +process.env.MAX || 1e9, PER = 60;
const LATE = process.env.LATE === '1';
const query = '&paraglider=0&vault=1&gapTrick=1&campRush=0&fallSave=0&autoJump=' + (LATE ? 1 : 0) + extra;   // fallSave=0：命綱で戻ると落下に数えられない
(async () => {
  let list;
  { const { page, close } = await open({ page: file, port: +process.env.PORT || 8880, difficulty: 'normal', query });
    const r = await page.evaluate(() => {
      const F = window.skyFlowVault, I = __skyInternals, N = __game.NAV.nodes, L = { minSpeed: F.LEAP.minSpeed, lead: F.LEAP.lead.dive, body: F.LEAP.body, boost: F.LEAP.boost, cap: F.LEAP.cap, run: I.U.sprintSpeed || 6, jumpVel: I.U.jumpVel || 7.2 }, out = [], why = {};
      for (let id = 0; id < N.length; id++) for (let q = 0; q < 8; q++) {
        const a = q * Math.PI / 4, n = N[id], p = F.planGap(F.world, { x: n.x, y: n.y, z: n.z }, { x: Math.sin(a), z: Math.cos(a) }, 6, L);
        if (p.why) { why[p.why] = (why[p.why] || 0) + 1; continue; }
        out.push({ id, q, kind: p.kind, edge: +p.edge.toFixed(2), far: +p.far.toFixed(2), land: +p.land.toFixed(2), gapW: +p.gapW.toFixed(2), depthL: +p.depthL.toFixed(2), width: +p.width.toFixed(2), drop: +p.drop.toFixed(2), T: +p.T.toFixed(3), from: [n.x, n.y, n.z], to: [p.x, p.y, p.z].map(v => +v.toFixed(2)) });
      }
      return { nodes: N.length, out, why };
    });
    await close();
    const seen = new Map();   // 同じ隙間（着く所 1.5 m のます・向き・技）を 1 つに。縁にいちばん近い点を残す
    for (const o of r.out) { const k = [o.kind, o.q, Math.round(o.to[0] / 1.5), Math.round(o.to[2] / 1.5), Math.round(o.to[1] * 2)].join(); const have = seen.get(k); if (!have || o.edge < have.edge) seen.set(k, o); }
    list = [...seen.values()].filter(o => !ONLY.length || ONLY.includes(o.kind)); const by = {}; for (const o of list) by[o.kind] = (by[o.kind] || 0) + 1;
    console.log('点', r.nodes, '計画', r.out.length, '→ まとめて', list.length, by, '出ない理由', r.why);
    if (list.length > MAX) { const step = list.length / MAX; list = Array.from({ length: MAX }, (_, i) => list[Math.floor(i * step)]); }
  }
  const rows = [], errs = [];
  for (let from = 0; from < list.length; from += PER) {   // PER か所ごとにページを開き直す（メモリ）
    const { page, errors, close } = await open({ page: file, port: (+process.env.PORT || 8880) + 1 + from / PER, difficulty: 'normal', query });
    await page.addScriptTag({ path: path.join(__dirname, '../vault/runner.js') });
    await page.evaluate(() => { __skyInternals.Ut.ctx = null; });   // 音を鳴らさない
    for (let i = from; i < Math.min(list.length, from + PER); i += 3) rows.push(...await page.evaluate(([part, late]) => {
      const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault, U = I.U, res = [];
      for (const o of part) {
        const a = o.q * Math.PI / 4, d = [Math.sin(a), Math.cos(a)], y = o.from[1], row = { ...o };
        // 助走：足場の点から、床が続く所まで後ろへ下がる（3.2 m まで）
        let back = 0; while (back < 3.2 && g.st(o.from[0] - d[0] * (back + .4), o.from[2] - d[1] * (back + .4)).some(v => Math.abs(v - y) < .1) && I.oe(o.from[0] - d[0] * (back + .4), y + .05, o.from[2] - d[1] * (back + .4), .33, 1.7)) back += .4;
        const edge = o.edge + back, far = o.far + back; row.back = back;
        // 技なし：走り（6 m/s）で 6 通り・歩き（4.6）で 3 通り・縁で 3 m/s まで落として押して前を離す 2 通り（細い足場は、速いと跳び越える）
        for (const [mode, press, how] of late ? [['on', 'late', 'late'], ['off', 'auto', 'late']] : [['on', .3], ['on', .15], ['on', .04], ...[.36, .28, .2, .12, .06, .01].map(q => ['off', q, 'run']), ...[.3, .15, .03].map(q => ['off', q, 'walk']), ...[.15, .03].map(q => ['off', q, 'slow'])]) {
          VAULT.start({ from: [o.from[0] - d[0] * back, y, o.from[2] - d[1] * back], dir: d, edge, sec: 9 }, { press: -1, fast: true });
          const v0 = how === 'walk' ? 4.6 : how === 'slow' ? 3 : 6; VAULT.R.walk = how === 'walk'; c.vel.set(d[0] * v0, 0, d[1] * v0);   // 走って来たことにする（細い足場は助走が取れない）
          const seen = new Set();
          F.enabled = mode === 'on'; const falls = g.stats.falls || 0, n0 = g.stats.gapTricks || 0, a0 = g.stats.autoJumps || 0; let autoK = -1; let got = null, bad = 0, flew = -1, miss = null, t0 = -1, pressed = false, vAt = 0, plan = null, bit = 0;
          for (let k = 0; k < 150; k++) {
            const gone = (c.pos.x - (o.from[0] - d[0] * back)) * d[0] + (c.pos.z - (o.from[2] - d[1] * back)) * d[1], v = Math.hypot(c.vel.x, c.vel.z);
            if (how === 'late') { if (autoK < 0 && (g.stats.autoJumps || 0) > a0) { autoK = k; t0 = k; pressed = true; } if (mode === 'on' && autoK >= 0 && k === autoK + 6) c.jumpBuf = U.jumpBuffer || .15; }
            else if (how === 'slow' && !pressed && v > 3) c.vel.set(d[0] * 3, 0, d[1] * 3);
            if (how !== 'late' && !pressed && c.onGround && edge - gone <= press * Math.max(v, 3)) { pressed = true; t0 = k; vAt = v; c.jumpBuf = U.jumpBuffer || .15; if (how === 'slow') VAULT.R.release = true; }
            VAULT.one(false); if (pressed && !plan && F.last?.gap && (g.stats.gapTricks || 0) > n0) plan = F.last;
            if (flew >= 0 && flew === k - 1 && !F.active && F.last?.gap && !miss) { const to = F.last.to, under = F.world.top(c.pos.x, c.pos.z, c.pos.y - .08, c.pos.y + .08); if (Math.hypot(c.pos.x - to.x, c.pos.z - to.z) > .1 || Math.abs(c.pos.y - to.y) > .05 || under === null) miss = { d: +Math.hypot(c.pos.x - to.x, c.pos.z - to.z).toFixed(2), y: +(c.pos.y - to.y).toFixed(2), floor: under !== null }; }
            if (F.active) flew = k; if (c.state === 'normal' && flew >= 0 && k - flew <= 6 && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .26, 1.5)) bad++;   // 技が着いて 0.1 秒までに、体が壁・天井に入っていないか（その後の低い天井のスライディングは、技と関係ない）
            if (pressed && c.state !== 'normal') seen.add(c.state); if (pressed && (window.skyRopeSwing?.active?.() || window.skySwing?.active)) seen.add('swing');
            const along = (c.pos.x - (o.from[0] - d[0] * back)) * d[0] + (c.pos.z - (o.from[2] - d[1] * back)) * d[1];
            if (!got && pressed && c.onGround && c.state === 'normal' && along > far + .1 && Math.abs(c.pos.y - o.to[1]) < .5) { got = { t: +((k - t0) / 60).toFixed(2), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(1), d: +(along - back).toFixed(2), y: +c.pos.y.toFixed(2) }; }
            if (got && k - t0 > 80) break;
          }
          VAULT.R.walk = false; I.keys.ShiftLeft = false; const r = { how, auto: autoK >= 0, st: [...seen].join('+'), got, miss, trick: (g.stats.gapTricks || 0) > n0 ? plan?.kind || true : false, bad, falls: (g.stats.falls || 0) - falls, vAt: +vAt.toFixed(1), why: mode === 'on' ? F.gapWhy : null };
          (row[mode] ||= {})[(how || '') + press] = r;
        }
        F.enabled = true; res.push(row);
      }
      return res;
    }, [list.slice(i, Math.min(i + 3, from + PER)), LATE]));
    errs.push(...errors.filter(e => !/ERR_|Failed/.test(e))); fs.writeFileSync(out, JSON.stringify(rows)); await close();
  }
  // まとめ
  const sum = {}; let only = [], fell = [], stuck = [], none = [], gimm = [], slow = [], missed = [];
  for (const r of rows) {
    const S = sum[r.kind] ||= { n: 0, fired: 0, landed: 0, falls: 0, bad: 0, only: 0, faster: 0, slower: 0 }; S.n++;
    const on = Object.values(r.on), off = Object.values(r.off), fired = on.filter(x => x.trick), ok = fired.filter(x => x.got);
    if (fired.length) S.fired++; else none.push(r); if (ok.length) S.landed++;
    const ms = fired.filter(x => x.miss); if (ms.length) { S.miss = (S.miss || 0) + 1; missed.push(r); }
    const f = fired.reduce((a, x) => a + x.falls, 0), b = fired.reduce((a, x) => a + x.bad, 0); S.falls += f; S.bad += b; if (f) fell.push(r); if (b) stuck.push(r);
    const gim = off.filter(x => x.how === 'run' && /wallrun|swing|zip|hang|rope/.test(x.st)); if (fired.length && gim.length) { S.gimmick = (S.gimmick || 0) + 1; gimm.push(r); }
    const normal = off.filter(x => x.got); if (ok.length && !normal.length) { S.only++; only.push(r); }
    const runs = normal.filter(x => x.how === 'run' && !x.st.replace('ledge', '')); if (ok.length && runs.length) { const a = Math.min(...ok.map(x => x.got.t)), n = Math.min(...runs.map(x => x.got.t)); if (a < n - .02) S.faster++; else if (a > n + .02) { S.slower++; slow.push(r); } }
  }
  console.log(rows.length, 'か所', JSON.stringify(sum, null, 1));
  const brief = r => `${r.kind} q${r.q} [${r.from.map(v => v.toFixed(1))}]→[${r.to}] 幅${r.gapW} 落差${r.drop}`;
  console.log('技でしか着けない', only.length, only.slice(0, 12).map(brief)); console.log('落ちた', fell.length, fell.slice(0, 12).map(brief)); console.log('体が壁に', stuck.length, stuck.slice(0, 8).map(brief)); console.log('実ゲームでは出ない', none.length, none.slice(0, 8).map(r => brief(r) + ' ' + JSON.stringify(Object.values(r.on).map(x => x.why))));
  console.log('技なしだと仕掛けに入る', gimm.length, gimm.slice(0, 12).map(r => brief(r) + ' ' + [...new Set(Object.values(r.off).map(x => x.st).filter(Boolean))]));
  console.log('決めた所に着かなかった', missed.length, missed.slice(0, 8).map(r => brief(r) + ' ' + JSON.stringify(Object.values(r.on).map(x => x.miss))));
  console.log('ふつうのジャンプより遅い', slow.length, slow.slice(0, 8).map(brief));
  if (errs.length) console.log('errors', errs.slice(0, 3));
})().catch(e => { console.error(e); process.exit(1); });

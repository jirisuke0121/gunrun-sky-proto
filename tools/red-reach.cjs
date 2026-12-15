// 赤で押したとき、乗れる物に届く場面の割合（設計書 27・27.2・27.7）。余裕の比べは入れていない＝実際はこれより少ない。
// 追手の経路の点ぜんぶ × 追手が来る 8 方向（1 m 先）で、床から赤で押す：蹴り（追手と反対の半円）と、前宙で越える（追手の側）。
// 12/11 夜（設計書 27.9）：近くの物に届かない場面では、遠い物へ（頭を蹴ってバク宙＝farKick／頭を踏んで前宙＝farStep）も数える。
// よじ登れる 3.25 m より上へ新しく着ける面（前宙でだけ着ける）を --out= に書き出す（止まって撃つを測る用）。
//   node tools/red-reach.cjs [--page=index.html] [--port=8874] [--out=file.json]
// DOG=1（12/15、docs/DOG_POUNCE_2026-12-15.md 1.4）：追手を宙の犬（飛びつき中・背中の高さ 0.75 m＋宙 DOGAIR m、既定 0.41＝赤の真ん中で押したとき）にする。
//   追手の側の近い物へは肩に手をつく前宙の代わりに背中を踏んで前宙（redStepPlan 'near'）、物が無ければ背中を踏んで犬の向こうの床へ（'floor'）も数える。
const fs = require('node:fs');
const { open } = require('./temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const file = arg('page', 'index.html'), port = +arg('port', 8874), out = arg('out', '');
(async () => {
  const { page, close } = await open({ page: file, port, query: '&campRush=0' + (process.env.QUERY || ''), difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && __game.NAV?.nodes?.length);
    await page.evaluate(([h, dog, air]) => { window.__hugOnly = h; window.__dog = dog; window.__dogAir = air; }, [process.env.HUG === '1', process.env.DOG === '1', +(process.env.DOGAIR || .41)]);
    const r = await page.evaluate(async () => {
      const src = [...document.querySelectorAll('script[type=module]')].map(s => s.src).find(u => /auto-dodge\.js/.test(u));
      const M = await import(src), g = __game, s = __skyInternals, n = g.NAV.nodes, A = M.AUTO_DODGE.air;
      const floorAt = (x, z, y, up = M.AUTO_DODGE.stepUp, down = M.AUTO_DODGE.stepDown) => {
        let best = null;
        for (const r of s.near(x - .1, z - .1, x + .1, z + .1)) {
          if (!r.solid || r.off || r.type === 'mono') continue;
          if (x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
          if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue;
          if (best === null || r.maxY > best) best = r.maxY;
        }
        return best;
      };
      const nodeOk = (x, y, z) => g.nodeAt(x, y + .1, z) >= 0;
      const miss = {}; let scenes = 0, kick = 0, over = 0, both = 0, any = 0, kickHigh = 0, overHigh = 0, anyHigh = 0;
      const kickLand = new Set(), overLand = new Map(), farLand = new Map(); let farKick = 0, farStep = 0, farAny = 0, farMs = 0, farMax = 0, farN = 0;
      for (let i = 0; i < n.length; i++) {
        const a = n[i];
        if (!s.oe(a.x, a.y + .05, a.z, .2, 1.8)) continue;
        const hug = !s.oe(a.x, a.y + .05, a.z, .35, 1.8); if (window.__hugOnly && !hug) continue;
        for (let k = 0; k < 8; k++) {
          const ang = k * Math.PI / 4, zx = a.x + Math.sin(ang), zz = a.z + Math.cos(ang);
          if (!(g.nodeAt(zx, a.y + .1, zz) >= 0) || Math.abs(n[g.nodeAt(zx, a.y + .1, zz)].y - a.y) > .3) continue;   // 追手が立てる所から来る
          scenes++;
          const target = window.__dog ? { pos: { x: zx, y: a.y, z: zz }, r: .3, h: .9, dog: true, skyPounce: { h: window.__dogAir }, dogBody: { air: window.__dogAir } }
            : { pos: { x: zx, y: a.y, z: zz }, r: .35, h: 1.8 }, P = { x: a.x, y: a.y, z: a.z };
          const wk = { rej: {} }, wo = { rej: {} };
          const ks = M.groundKickPlan(P, target, [target], s.oe, floorAt, nodeOk, undefined, wk).filter(o => o.cand.terrain);
          const os = window.__dog ? M.redStepPlan(P, target, [target], s.oe, floorAt, nodeOk, undefined, wo, 'near') : M.redOverPlan(P, target, [target], s.oe, floorAt, nodeOk, undefined, wo);
          if (window.__dog && !ks.length && !os.length) { window.__dogFloorTry = (window.__dogFloorTry || 0) + 1; if (M.redStepPlan(P, target, [target], s.oe, floorAt, nodeOk, undefined, null, 'floor').length) window.__dogFloor = (window.__dogFloor || 0) + 1; }
          // 届かなかった場面の内訳（12/11）：まわり 4.5 m に物が無い／高すぎ（4.0 m 超）だけ／近すぎ（2 m 未満）だけ／追手の経路の点が無いだけ／物はあるが断った（理由）
          // 遠い物へ：近くの段（蹴り・前宙で越える）が空のときだけ探す（ゲームと同じ順）。
          let fk = [], fs = [];
          if (!ks.length && !os.length && M.redStepPlan && !wk.head) {
            const t0 = performance.now();
            fk = M.groundKickPlan(P, target, [target], s.oe, floorAt, nodeOk, undefined, null, true);
            fs = M.redStepPlan(P, target, [target], s.oe, floorAt, nodeOk);
            const ms = performance.now() - t0; farMs += ms; farMax = Math.max(farMax, ms); farN++;
            if (fk.length) farKick++; if (fs.length) farStep++; if (fk.length || fs.length) farAny++;
            for (const [o, tier] of [...fk.map(o => [o, 'farKick']), ...fs.map(o => [o, 'farStep'])]) if (o.move.y - a.y > 3.25) {
              const id = g.nodeAt(o.move.x, o.move.y + .1, o.move.z);
              if (!farLand.has(id)) farLand.set(id, { at: [+o.move.x.toFixed(1), +o.move.y.toFixed(1), +o.move.z.toFixed(1)], from: [+a.x.toFixed(1), +a.y.toFixed(1), +a.z.toFixed(1)], tier, n: 0 });
              farLand.get(id).n++; }
          }
          if (!ks.length && !os.length && !fk.length && !fs.length) {
            const away = { x: a.x - zx, z: a.z - zz }, pts = wk.head ? null : M.redScan(P, a.y, away, s.oe, floorAt, nodeOk);
            let cat;
            if (wk.head) cat = 'head';
            else if (!pts.length) cat = 'none';
            else if (pts.every(p => p.dy > A.redUp + 1e-6)) cat = 'high';
            else { const ok = pts.filter(p => p.dy <= A.redUp + 1e-6);
              if (ok.every(p => p.d < 2)) cat = 'near';
              else if (ok.every(p => !p.nav)) cat = 'nav';
              else { const rej = { ...wk.rej }; for (const [k, v] of Object.entries(wo.rej)) rej[k] = (rej[k] || 0) + v;
                const top = Object.entries(rej).sort((x, y) => y[1] - x[1])[0]; cat = 'rej:' + (top ? top[0] : 'grid'); } }
            miss[cat] = (miss[cat] || 0) + 1;
          }
          const hi = o => o.move.y - a.y > 3.25;
          if (ks.length) kick++; if (os.length) over++; if (ks.length && os.length) both++; if (ks.length || os.length) any++;
          if (ks.some(hi)) kickHigh++; if (os.some(hi)) overHigh++; if (ks.some(hi) || os.some(hi)) anyHigh++;
          for (const o of ks) if (hi(o)) kickLand.add(g.nodeAt(o.move.x, o.move.y + .1, o.move.z));
          for (const o of os) if (hi(o)) { const id = g.nodeAt(o.move.x, o.move.y + .1, o.move.z); if (!overLand.has(id)) overLand.set(id, { at: [+o.move.x.toFixed(1), +o.move.y.toFixed(1), +o.move.z.toFixed(1)], from: [+a.x.toFixed(1), +a.y.toFixed(1), +a.z.toFixed(1)], n: 0 }); overLand.get(id).n++; }
        }
      }
      const fresh = [...overLand].filter(([id]) => !kickLand.has(id)).map(([id, v]) => ({ node: id, ...v }));
      const farFresh = [...farLand].filter(([id]) => !kickLand.has(id) && !overLand.has(id)).map(([id, v]) => ({ node: id, ...v }));
      return { dogFloorTry: window.__dogFloorTry || 0, dogFloor: window.__dogFloor || 0, farKick, farStep, farAny, farLand: farLand.size, farFresh, farMean: farN ? farMs / farN : 0, farMax, miss, scenes, kick, over, both, any, kickHigh, overHigh, anyHigh, kickLand: kickLand.size, overLand: overLand.size, fresh, kickIds: [...kickLand].map(id => [id, +n[id].x.toFixed(1), +n[id].y.toFixed(1), +n[id].z.toFixed(1)]), overIds: [...overLand.keys()] };
    });
    const pc = v => (v / r.scenes * 100).toFixed(1) + '%';
    console.log(`${file}: 場面 ${r.scenes}`);
    console.log(`  物の上へ：蹴り ${pc(r.kick)}／前宙で越える ${pc(r.over)}／どちらか ${pc(r.any)}（両方 ${pc(r.both)}）`);
    console.log(`  遠い物へ（近くに届かない場面で）：頭を蹴ってバク宙 ${pc(r.farKick)}／頭を踏んで前宙 ${pc(r.farStep)}／どちらか ${pc(r.farAny)} → 合わせて ${pc(r.any + r.farAny)}（探す時間 平均 ${r.farMean.toFixed(2)} ms・最大 ${r.farMax.toFixed(1)} ms）`);
    if (process.env.DOG === '1') console.log(`  宙の犬（宙 ${process.env.DOGAIR || .41} m）：近くに物が無い場面 ${r.dogFloorTry} のうち、背中を踏んで犬の向こうの床へ ${r.dogFloor}（${(r.dogFloor / Math.max(1, r.dogFloorTry) * 100).toFixed(1)}%）`);
    console.log(`  3.25 m より上：蹴り ${pc(r.kickHigh)}／前宙 ${pc(r.overHigh)}／どちらか ${pc(r.anyHigh)}`);
    console.log(`  届かない場面の内訳：${Object.entries(r.miss).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${pc(v)}`).join('／')}`);
    console.log(`  3.25 m より上の着地の点：蹴り ${r.kickLand}・前宙 ${r.overLand}・前宙でだけ着ける ${r.fresh.length}・遠い技でだけ着ける ${r.farFresh.length}`);
    if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1));
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });

// 谷くぐり（既定、wall-kicks.js の VALLEY）を回り続ける走者。撃たない・かわさない。先に tools/route-plans/valley-run.js を読ませる（下の例）。
//   TO=full … 道ぜんたい（屋上 → 大飛び → 西の塔）を通り、経路の網で屋上の東へ戻る／TO=short … 滑り台へ飛び込まず、坂を走って屋上へ戻る（いちばん短い輪）
//   TO=three … 谷の壁で降りて、石段で屋上へ戻る（12/28 の大きい一周）／:walk を付けると、技なしで同じ始めと終わりを往復する（比べる元）
//   輪が出ない間も止まらず、終点と始点を経路どおりに回る。戻りの走りは tools/loop-bot/drive.js
//   PRE=tools/route-plans/valley-run.js TO=full SLOW=1 START='[9.6,8,-5,0]' node tools/loop-bot/run.cjs tools/loop-bot/valley.js live 8 normal
(() => {
  const g = window.__game, c = g.P, K = g.keys, [mode, walk] = (window.__WEST || 'full').split(':'), START = [9.6, 8, -5], END = { full: [-31.6, 11.9, -9.6], short: [28.4, 11.6, -8], three: [35.6, 0, -4] }[mode], SKIP = { short: 'dive', three: 'valley.leap' }[mode], S = () => window.skyWallKicks;
  const D = LOOP_DRIVE(), { route, drive } = D;   // 戻りの走り（drive.js）
  const R = { leg: 'line', laps: 0, t: 0, log: [] }; let path = null, P = null, to = null, all = 0;
  const go = leg => { R.leg = leg; R.t = 0; path = null; P = null; K.KeyW = false; to = leg === 'back' ? START : leg === 'out' ? END : null; };
  window.LOOP = { start() { R.laps = 0; R.log = []; D.reset(); all = 0; go(walk ? 'out' : 'line'); }, step() { R.t += 1 / 60; const p = c.pos;
      if (R.leg === 'line') { if (!P) { if (S().barred('bridge')) { go('out'); return; } P = VALLEY_RUN({ skip: SKIP, rest: .1, delay: () => (window.__LATE ? .36 : .12) + Math.random() * .2 }); }
        P.tick(); if (P.done) { all++; R.log.push([P.done, P.marks.filter(m => /\./.test(m[0])).at(-1)?.[0], +R.t.toFixed(1)]); if (P.done === '通った' || SKIP && /bridgeBack.kick|valley.kick/.test(R.log.at(-1)[1])) R.laps++; go('back'); } else if (R.t > 40) go('back'); return; }
      if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(to); drive(path);
      if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.3 && Math.abs(p.y - to[1]) < 1.2 || R.t > 60) { R.log.push([R.leg, +R.t.toFixed(1)]); go(R.leg === 'out' ? 'back' : walk ? 'out' : 'line'); } }, get state() { return { leg: R.leg, laps: R.laps, tries: all, fail: null, warps: D.warps, still: D.still, log: R.log.slice(-8) }; } };
})();

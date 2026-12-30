// 町の道を全部つなぐ一周：谷くぐり → 大飛び → 西の塔 → 中央屋上 → （谷くぐりが待ちの間は）登る道 → 東の塔 → つながる道 → 中央屋上 → …。撃たない・かわさない。
//   どちらも待ちの間は、止まらずに東の外側の床と屋上を経路どおりに走って回る。TO=nov で、谷くぐりを使わない同じ一周（比べる元）・TO=late50 で、谷くぐりを 50 秒まで取っておく（いちばん長く持つ順番を探す）・TO=keep45 で、どちらの道も 45 秒まで使わない
//   PRE=tools/route-plans/valley-run.js,tools/town-line/ring.js,tools/town-line/east.js SLOW=1 START='[9.6,8,-5,0]' node tools/loop-bot/run.cjs tools/loop-bot/valley-mix.js live 16 normal
(() => {
  const g = window.__game, c = g.P, K = g.keys, NO = window.__WEST === 'nov', KEEP = +(/^keep(\d+)/.exec(window.__WEST) || [])[1] || 0, LATE = KEEP || +(/^late(\d+)/.exec(window.__WEST) || [])[1] || 0, R = { leg: '', t: 0, valley: 0, east: 0, log: [] }, delay = () => .12 + Math.random() * .2;
  const D = LOOP_DRIVE(), { route, drive } = D;   // 戻りの走り（drive.js）
  const can = () => !NO && g.GAME.t >= LATE && !skyWallKicks.barred('bridge');
  const climbs = () => skyTownLine.canClimb() && !(KEEP && g.GAME.t < KEEP);
  const AT = { valley: [9.6, 8, -5], east: [11.4, 8, 1.2], walk: [54, 3.6, 1.5], roof: [10, 8, 4.8] }; let P = null, path = null, to = null;
  const run = leg => { R.leg = leg; R.t = 0; path = null; K.KeyW = false; P = leg === 'valley' ? VALLEY_RUN({ rest: .1, delay }) : leg === 'east' ? EAST_LINE_RING({ full: true, delay }) : leg === 'rest' ? TOWN_LINE_RING({ delay }) : null; if (leg === 'rest') P.marks.push(['大飛び', 0]); };
  const walk = k => { R.leg = '→' + k; R.t = 0; path = null; P = null; to = k; K.KeyW = false; };
  const pick = () => walk(can() ? 'valley' : climbs() ? 'east' : Math.hypot(54 - c.pos.x, c.pos.z) > 20 ? 'walk' : 'roof');
  window.LOOP = { start() { R.valley = R.east = 0; R.log = []; D.reset(); pick(); }, step() { R.t += 1 / 60; const p = c.pos;
      if (P) { P.tick(); if (R.t < .1 || Math.hypot(p.x - R.sx, p.z - R.sz) > 1) { R.sx = p.x; R.sz = p.z; R.st = R.t; } const jam = R.t - R.st > 1.5;   // 噛まれて線から外れた走者が、足場の角で同じ所に立ち続けていた（12/30）。1.5 秒進めなければ、あきらめて経路どおりに走る
        if (!P.done && R.t < 45 && !jam) return; const ok = P.done || (jam ? '立ち往生' : ''), leg = R.leg; R.log.push([leg, ok || '時間切れ', +R.t.toFixed(1)]); if (leg === 'valley' && ok === '通った') { R.valley++; return run('rest'); } if (leg === 'east' && ok === '終点') R.east++; return pick(); }
      const A = AT[to]; if (!path?.length) { c.vel.set(0, 0, 0); path = route(A); } drive(path);
      if (Math.hypot(A[0] - p.x, A[2] - p.z) < 1.3 && Math.abs(p.y - A[1]) < 1.2) { R.log.push([R.leg, +R.t.toFixed(1)]); if (to === 'valley' || to === 'east') run(to); else pick(); } else if (R.t > 40) pick(); else if (to === 'walk' || to === 'roof') { if (can()) walk('valley'); else if (climbs()) walk('east'); }
    }, get state() { return { leg: R.leg, valley: R.valley, east: R.east, fail: null, warps: D.warps, still: D.still, log: R.log.slice(-14) }; } };
})();

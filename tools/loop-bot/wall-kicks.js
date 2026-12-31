// 壁を 1 回蹴る道（?kicks=1、wall-kicks.js）を回り続ける走者。撃たない・かわさない。先に tools/wall-kicks/run.js を読ませる（下の例）。
//   TO='alley:0'（場所:入り方）… その道を通り、終わったら経路の網で始めの所へ走って戻る。輪が出ない間も、止まらずに終点と始点を経路どおりに回る
//   TO='alley:0:walk' … 技を使わず、始めと終わりを経路どおりに往復するだけ（比べる元）
//   TO='bridge+north+valley:0' … 並べた場所を順に回る一周（:walk で、技なしの同じ一周）
//   PRE=tools/wall-kicks/run.js TO=alley:0 QUERY='&kicks=1' START='[-1,4,17,0]' node tools/loop-bot/run.cjs tools/loop-bot/wall-kicks.js live 8 normal
(() => {
  const g = window.__game, c = g.P, K = g.keys, [spots, way, walk] = (window.__WEST || 'alley:0').split(':'), RING = spots.split('+'); let turn = 0, spot = RING[0], W = WALL_KICK_WAYS[spot][+way || 0];
  const ENDS = { alley: [-28.1, 6.4, 2.7], tower: [27.3, 7.4, -19.5], window: [-11, 4, -12], cliff: [50, 5.5, 6.4], bridge: [27, 7.4, -16], north: [17, -3.5, -10], valley: [35.6, 0, -4], valleyBack: [16, -3.5, -10.6] }, S = () => window.skyWallKicks;
  const D = LOOP_DRIVE(), { route, drive } = D;   // 戻りの走り（drive.js）
  const R = { leg: 'line', laps: 0, t: 0, log: [], fail: null }; let path = null, P = null, n = 0, to = null, all = 0;
  const go = leg => { if (leg === 'back') { turn = (turn + 1) % RING.length; spot = RING[turn]; W = WALL_KICK_WAYS[spot][+way || 0]; } R.leg = leg; R.t = 0; path = null; P = null; K.KeyW = false; to = leg === 'back' ? W[1] : leg === 'out' ? ENDS[spot] : null; };
  window.LOOP = { start() { R.laps = 0; R.log = []; D.reset(); all = 0; go(walk ? 'out' : 'line'); }, step() { R.t += 1 / 60; const p = c.pos;
      if (R.leg === 'line') { if (!P) { if (S().barred(spot)) { go('out'); return; } P = WALL_KICK_RUN({ spot, at: W[1], aim: W[2], ...W[3], tail: spot === 'window' ? 70 : 12, max: 9, ...(window.__LATE ? { delay: () => .36 + Math.random() * .2 } : {}) }); }
        P.tick(); if (P.done) { all++; R.log.push([P.done, +R.t.toFixed(1)]); if (P.done === '着いた') R.laps++; go('back'); } return; }
      if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(to); drive(path);
      if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.3 && Math.abs(p.y - to[1]) < 1.2 || R.t > 60) { R.log.push([R.leg, +R.t.toFixed(1)]); go(R.leg === 'out' ? 'back' : walk ? 'out' : 'line'); } }, get state() { return { leg: R.leg, laps: R.laps, tries: all, fail: null, warps: D.warps, still: D.still, log: R.log.slice(-8) }; } };
})();

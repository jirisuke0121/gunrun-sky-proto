// 救済（free-hook.js）は、低い所から押したら本当に高台に着いて、そこに立っていられるか。追手なし・実ゲームの物理。
//   node tools/rescue-arrive.cjs [temple.html|index.html] [出力.json] [追加のクエリ 例: &rescue2=0]
// 低い床（2 m 未満、5 m の升に 1 点）に立って救済を押し、1.5 m 以上高い床に立っていれば「着いた」。
// 判定は2つ出す：「4秒」（前からの測り方：押して 4 秒の時点）と「最終」（2段は 4 秒では終わらないので、引きが終わって立つまで最大 8 秒待つ）。
// 2段にならない点（?rescue2=0 や、頭上が空いていて 1 段で行ける点）は、2つの判定が同じになる。
const fs = require('node:fs'); const { open } = require('./temple/harness.cjs');
(async () => { const file = process.argv[2] || 'temple.html', out = process.argv[3], query = process.argv[4] || '';
  const { page, errors, close } = await open({ page: file, query });
  await page.waitForFunction(() => window.skyRescue);
  const r = await page.evaluate(() => {
    const g = __game, s = __skyInternals, c = g.P, R = window.skyRescue, O = window.SKY_TEMPLE ? SKY_TEMPLE.MAP.origin : null;
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    const N = g.NAV.nodes, seen = new Map(); for (const n of N) { if (n.y > 2 || n.y < -1) continue; const k = Math.floor(n.x / 5) + ',' + Math.floor(n.z / 5); if (!seen.has(k)) seen.set(k, n); }
    const rows = [];
    for (const n of seen.values()) {
      g.GAME.over = false; g.GAME.t = 0; g.GAME.safeT = 0; c.life = 5; g.setMode('play'); clear(); g.GAME.spawnT = g.GAME.surgeT = 1e9; c.state = 'normal'; c.hook = null; c.ledge = null; c.vel.set(0, 0, 0);
      g.placeAt({ x: n.x, y: n.y + 0.02, z: n.z, yaw: 0 }); for (let i = 0; i < 10; i++) { c.invuln = 9; g.advance(1 / 60); }
      R.reset(); R.step(); const y0 = c.pos.y, at = O ? [+(n.x + O.e).toFixed(1), +(O.n - n.z).toFixed(1), +n.y.toFixed(1)] : [+n.x.toFixed(1), +n.z.toFixed(1), +n.y.toFixed(1)];
      const s0 = R.twoStats.stage1, s20 = R.twoStats.stage2, e0 = R.twoStats.ended, ok0 = R.activate(), t1 = R.last; if (!ok0) { rows.push({ at, res: 'none', res4: 'none' }); continue; }
      const side = R.twoStats.stage1 > s0, side1 = side ? [+t1.x.toFixed(1), +t1.y.toFixed(1), +t1.z.toFixed(1)] : null;
      const judge = (mx, t) => { const up = c.onGround && c.pos.y >= y0 + 1.5; return up ? 'ok' : mx >= t.y - 0.3 ? 'fell' : 'short'; };
      let mx = y0, res4 = null, lastBusy = 0, i = 0;
      for (; i < 480; i++) {
        c.invuln = 9; g.advance(1 / 60); R.step(); mx = Math.max(mx, c.pos.y);
        if (i === 239) res4 = judge(mx, R.last);
        if (R.pending || c.state === 'hook') lastBusy = i;
        if (i >= 239 && !R.pending && c.state !== 'hook' && i - lastBusy >= 60) break;
      }
      const t = R.last, stage2 = R.twoStats.stage2 > s20, ended = R.twoStats.ended > e0, slow = R.pending || c.state === 'hook';
      const res = slow ? 'slow' : judge(mx, t);
      const row = { at, res, res4, target: +t.y.toFixed(1), xz: +t.xz.toFixed(1), end: +c.pos.y.toFixed(1), max: +mx.toFixed(1) };
      if (side) Object.assign(row, { two: true, side: side1, stage2, ended, last: R.twoStats.last, sec: +((lastBusy + 1) / 60).toFixed(1) });
      rows.push(row);
    }
    return rows; });
  const cnt = (k, f) => r.filter(x => x[f] === k).length, two = r.filter(x => x.two);
  const line = f => `着いた ${cnt('ok', f)}（${(100 * cnt('ok', f) / r.length).toFixed(0)}%）  行き先なし ${cnt('none', f)}  届かず ${cnt('short', f)}  着いて落ちた ${cnt('fell', f)}` + (f === 'res' ? `  終わらず ${cnt('slow', f)}` : '');
  console.log(`${file}${query}: ${r.length} か所`); console.log('  4秒時点: ' + line('res4')); console.log('  最終    : ' + line('res'));
  console.log(`  2段にした点 ${two.length}：最終で着いた ${two.filter(x => x.res === 'ok').length}、段2の行き先なし ${two.filter(x => !x.stage2).length}、押してから引きが終わるまで 最短 ${Math.min(...two.map(x => x.sec))} 秒・最長 ${Math.max(...two.map(x => x.sec))} 秒`);
  const by = {}; for (const x of r) if (x.res === 'short' || x.res === 'fell' || x.res === 'slow') by[x.res + ' 目標' + x.target + (x.two ? ' (2段)' : '')] = (by[x.res + ' 目標' + x.target + (x.two ? ' (2段)' : '')] || 0) + 1; console.log(JSON.stringify(by), 'errors', errors.slice(0, 2));
  if (out) fs.writeFileSync(out, JSON.stringify(r)); await close();
})().catch(e => { console.error(e); process.exit(1); });

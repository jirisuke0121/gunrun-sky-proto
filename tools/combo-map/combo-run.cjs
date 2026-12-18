// 連続技の企画（tools/combo-map/combos.json）を、実ゲームの入力だけで通す。追手なし・ノーマル。
//   node tools/combo-map/combo-run.cjs [id,…] [回数 24] [ばらつき 1] [port]
// 1 本＝点の列。点の種類で操作を決める：jump＝縁で跳ぶ・高い所へ跳び上がる／drop＝跳ばずに降りる／bar＝跳んで鉄棒・綱をつかみ、前へ振れたら離す／
// zip＝ジップの端で跳ぶ／hook＝いちばん近いフックの的が有効なとき（ゲームと同じ判定）に引く／land＝着地を待つ（5 m 以内）／door＝扉の真ん中を通る／wall＝壁走り／window＝窓へ跳ぶ／hang＝取っ手へ跳ぶ／slide＝しゃがんで滑る。
// red（赤回避）は追手が要るので走者では押さない：次の点へ置き直して続きを測る（赤回避で届くかは tools/red-reach.cjs の結果で見る）。
// 通過点は操舵用。成功判定は combo-audit.js で、毎フレーム、実際の対象と順番を確認する。
// PLAIN=1 では赤の置き直しを含む位置変更なし。指定した走者の結果であり全経路探索ではない。
// 通常の赤回避の本は着地からの区間だけを測り、通し成功には含めない。
// ばらつき：始めの横ずれ ±0.3 m（細い梁から始める物があるので）・向き ±10°・踏み切り 縁の 0.4〜1.6 m 手前。位置の書き換えは始めと赤回避だけ。
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
// メモリの小さい環境では OFFSET=0,6,12,18 の4回に分割できる。乱数だけを送る。
const OFFSET = Number(process.env.OFFSET || 0);
if (!Number.isSafeInteger(OFFSET) || OFFSET<0) throw Error('OFFSET');
const PLAIN = process.env.PLAIN === '1';
const ONLY = (process.argv[2] || '').split(',').filter(Boolean), RUNS = +process.argv[3] || 24, NOISE = +(process.argv[4] ?? 1), PORT = +process.argv[5] || 9310;
(async () => {
  const ALL = JSON.parse(fs.readFileSync(__dirname + '/combos.json', 'utf8')).filter(p => (!ONLY.length || ONLY.includes(p.id)) && (p.q || '') === (process.env.QUERY || ''));
  if (!ALL.length || !Number.isInteger(RUNS) || RUNS < 1) throw Error('経路・QUERY・回数を確認してください');
  const { page, close, errors } = await open({ page: 'index.html', port: PORT, difficulty: 'normal', query: process.env.QUERY || '', viewport: { width: 640, height: 360 } });
  try {
  await page.addScriptTag({ path: __dirname + '/combo-audit.js' });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const out = {};
  for (const P of ALL) {
    if (process.env.TR) await page.evaluate(n => { window.__TR = n; }, +process.env.TR);
    out[P.id] = await page.evaluate(({ P, RUNS, NOISE, PLAIN, OFFSET }) => {
      const { g, c, K, yawTo, reset, quiet, jump, floorAt } = F; const U = __skyInternals.U;
      const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
      const HA = __skyInternals.hookAssist(); const H = g.HOOKS.map(h => { const p = h.position || h.pos || h.p || h; return { h, x: p.x ?? p[0], y: p.y ?? p[1], z: p.z ?? p[2] }; });
      let seed = 20261218; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1;
      for(let skip=0;skip<OFFSET*(NOISE ? 3 : 2);skip++) rnd();
      const pts = P.pts.map(q => ({ x: q[0], y: q[1], z: q[2], name: q[3], k: q[4], near: q[5] }));   // near＝フックを掛ける水平の距離の上限（遠くから掛けると引かれた勢いで飛び越える）
      const res = [];
      const TR = window.__TR || 15; for (let r = 0; r < RUNS; r++) {
        const a = pts[0], b = pts[1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, off = sym() * .3 * NOISE;
        reset(a.x - uz * off, a.y + .02, a.z + ux * off, yawTo(ux, uz) + sym() * .175 * NOISE);
        window.skyComboLinks?.restoreAll();   // 崩れる渡り板は毎回戻す（前の回で落ちたまま 9 秒待つのを数えない）
        const ahead = NOISE ? .4 + rnd() * 1.2 : .9, s0 = g.stats.falls || 0;
        const tr = []; let k = 1, last = 0, i = 0, yaw = c.yaw, tapK = null, jumped = false, slid = false, hookAir = false, zipLeft = false, reached = [], fail = null, devs = [], prevState = '', skipped = [], placed = 0;
        const audit = window.comboAudit.audit(P.id), tunnel0 = g.stats.towerTunnel || 0;
        const DEV = ['bar', 'slide', 'zip', 'zipoff', 'hook', 'wall', 'hang'];
        const turn = (t, rate) => { const d = Math.atan2(Math.sin(t - yaw), Math.cos(t - yaw)); yaw += Math.max(-rate, Math.min(rate, d)); };
        const tap = () => { if (tapK == null) { key('keydown'); tapK = 3; } };
        for (; i < 60 * 40 && k < pts.length; i++) {
          quiet(); const t = pts[k], st = c.state, dx = t.x - c.pos.x, dz = t.z - c.pos.z, d = Math.hypot(dx, dz), dy = t.y - c.pos.y;
          if (st !== prevState && st !== 'normal') devs.push(st); prevState = st;
          if (!PLAIN && t.k === 'red') { const n = pts[k + 1] || t; reached.push([k, +(i / 60).toFixed(1), 'red']); k++; if (n) { c.pos.set(n.x, n.y + .05, n.z); c.vel.set(0, 0, 0); c.onGround = true; c.state = 'normal'; reached.push([k, +(i / 60).toFixed(1), 'placed']); k++; last = i; placed++; } continue; }
          K.KeyW = !(st === 'slide' && (t.k === 'slide' || t.k === 'land')) && st !== 'hook' && !(hookAir && !c.onGround); if (c.onGround && st !== 'hook') hookAir = false; if (st === 'hook') hookAir = true; K.ShiftLeft = false;   // 斜面を滑っている間（post-plays.js と同じ）と、フックで引かれて着地するまでは前を離す
          if (st === 'swing' || window.skyRopeStations?.current?.()) { const A = window.skySwing.active, R = window.skyRopeStations?.current?.();
            if (A && A.angle >= .7 && A.omega > 1.1) tap();
            // 綱：ゲームが緑で「今！」と出す間（rope-stations.js の landing が ok）に離す＝人が見て押すのと同じ合図
            if (R) { const S = window.SKY_ROPE_STATIONS.STATIONS.find(q => q.id === R.id); if (S && (S.timing ? S.timing.ready(R.th, R.w) : window.skyRopeStations.landing(S, R.th, R.w, U.gravity, R.e).ok)) tap(); } }
          else if (st === 'zip') { if (t.k === 'zipoff' && d < 3.2) { jump(); zipLeft = true; } }   // zipoff＝終点の手前で跳んで離れる（実プレイの降り方）
          else if (st === 'ledge') { if (i % 20 === 5) jump(); }
          else if (st === 'normal' || st === 'slide') {
            turn(yawTo(dx, dz), c.onGround ? .2 : .06);
            const kind = PLAIN ? (t.k === 'run' || t.k === 'drop' || t.k === 'land' || t.k === 'door' ? t.k : 'jump') : t.k;
            if (c.onGround) {
              const noFloor = floorAt(c.pos.x + Math.sin(-yaw) * -1 * 0 + -Math.sin(yaw) * ahead, c.pos.z - Math.cos(yaw) * ahead, c.pos.y, .5) == null;
              const up = dy > .55 && d < 2.6;
              if (kind === 'window' && c.pos.x >= window.SKY_WINDOW_DIVE.PAD.maxX - .4) jump();
              else if (['jump', 'bar', 'wall', 'hang'].includes(kind) && (noFloor || up)) jump();
              else if (kind === 'drop' && (up || noFloor)) jump();
              else if (kind === 'run' && up && dy < 1.4) jump();
              else if (kind === 'zip' && d < 1.8) jump();
              if (kind === 'slide' && !slid && st === 'normal' && d < 1.6) { const n = pts[k + 1] || t; yaw = yawTo(n.x - t.x, n.z - t.z); c.yaw = yaw; c.crouchPressed = true; slid = true; }   // 滑り出しの点で、次の点へ向いてしゃがむ
            } else if (kind === 'hang' && Math.abs(c.vel.y) < .3 && i % 20 === 5) jump();
            if (kind === 'hook' && !PLAIN) { const hk = H.slice().sort((p, q) => Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) - Math.hypot(q.x - t.x, q.y - t.y, q.z - t.z))[0];
              if (hk && i % 4 === 0 && (!t.near || Math.hypot(hk.x - c.pos.x, hk.z - c.pos.z) <= t.near)) { const y0 = c.yaw, p0 = c.pitch; c.yaw = yawTo(hk.x - c.pos.x, hk.z - c.pos.z); c.pitch = Math.atan2(hk.y - c.pos.y - 1.6, Math.hypot(hk.x - c.pos.x, hk.z - c.pos.z));
                g.frameOnce(0); if (HA.valid(hk.h)) { c.hookPick = hk.h; c.hookPressed = true; yaw = c.yaw;  } else { c.yaw = y0; c.pitch = p0; } } }
          }
          // 北の壁は x=36 まで。離れた後は空中のままゴールにせず、梁への着地を待つ。
          if (!PLAIN && t.k === 'wall' && k === pts.length-1 && c.pos.x>36) {
            K.KeyW=false; yaw=yawTo(1,0);
          }
          c.yaw = yaw; if (c.hookPressed) g.frameOnce(1 / 60); else g.advance(1 / 60); if (i % TR === 0) tr.push([+(i / 60).toFixed(2), k, ...[c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), c.state, c.onGround ? 1 : 0, +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]);
          if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; }
          audit.step({x:c.pos.x, y:c.pos.y, z:c.pos.z, ground:c.onGround, state:c.state, hook:c.hook,
            rope:window.skyRopeStations?.current?.()?.id, bar:window.skySwing?.active?.bar?.id,
            hold:window.skyLedgeHang?.current?.()?.hold?.id, hanging:window.skyLedgeHang?.active?.(),
            zipJump:zipLeft, tunnel:(g.stats.towerTunnel || 0)>tunnel0},i,window.SKY_WINDOW_DIVE?.PANE);
          // 通過点の判定は操舵だけに使う。壁走りは終点まで追う。
          const devOk = { bar:'swing', slide:'slide', zip:'zip', hook:'hook', wall:'wallrun', hang:'ledge' };
          const candidates=PLAIN ? pts.map((_, n) => n).filter(n => n >= k).reverse() : [k,k+1].filter(n=>n<pts.length);
          for (const j of candidates) {
            const q=pts[j], dd=Math.hypot(q.x-c.pos.x, q.z-c.pos.z), yy=Math.abs(q.y-c.pos.y);
            const landing=q.k==='wall' && j===pts.length-1;
            let ok=dd < (q.k==='door' ? .45 : q.k==='land' ? 5 : 2.2) && yy<1.2 && c.onGround;
            if (landing) ok=c.onGround && Math.abs(c.pos.y)<.2 && c.pos.x>=q.x && c.pos.x<=41.2 && c.pos.z>=-25.2 && c.pos.z<=-22.8;
            else if (!PLAIN && q.k==='zipoff') ok=zipLeft && c.state!=='zip';
            else if (!PLAIN && devOk[q.k]) {
              const using=c.state===devOk[q.k] || (q.k==='bar' && window.skyRopeStations?.current?.()) ||
                (q.k==='hang' && window.skyLedgeHang?.active?.());
              ok=using && (q.k==='hang' ? dd<1.5 && yy<1.6 : dd<(q.k==='slide'||q.k==='wall'?3:8));
            }
            if (!ok) continue;
            if (!PLAIN && j>k && DEV.includes(pts[k].k)) skipped.push(k);
            reached.push([j, +(i/60).toFixed(1)]); k=j+1; last=i;
            jumped=false; slid=false; zipLeft=false;
            break;
          }
          if ((g.stats.falls || 0) > s0) { fail = '落下'; break; }
          if (i - last > 60 * 11) { fail = '止まった'; break; }
        }
        if (tapK != null) key('keyup'); for (const q of Object.keys(K)) K[q] = false;
        const arrived = k >= pts.length && !fail;
        const evidence = audit.result({arrived, placed, plainMode:PLAIN, failed:!!fail});
        res.push({trial:OFFSET+r, ...evidence, arrived, skippedWaypoints:skipped, placed, k, sec: +(i / 60).toFixed(1), fail, at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), state: c.state, devs: [...new Set(devs)], reached, tr: r === 0 ? tr : undefined });
      }
      return res;
    }, { P, RUNS, NOISE, PLAIN, OFFSET });
    const R = out[P.id], ok = R.filter(r => r.ok).length, by = {}, sk = {};
    for (const r of R) if (!PLAIN && r.arrived) for (const k of r.missing) sk[k] = (sk[k] || 0) + 1;
    for (const r of R) if (!r.arrived) { const key = (r.k) + ' ' + P.pts[r.k]?.[3]; (by[key] = by[key] || []).push(r.fail + '@' + r.at.join(',') + ' ' + r.state); }
    const secs = R.filter(r => r.segmentOk).map(r => r.sec).sort((a, b) => a - b);
    if (PLAIN) console.log(P.id, P.name, '技なしで最後の点に着いた', R.filter(r => r.plain).length + '/' + R.length, '（仕掛けに入って着いた ' + R.filter(r => r.arrived && !r.plain).length + '）');
    else console.log(P.id, P.name, P.id.startsWith('r') ? '赤回避未測定・着地後のみ ' + R.filter(r=>r.segmentOk).length + '/' + R.length : '通し成功 ' + ok + '/' + R.length,
      secs.length ? '秒 ' + secs[0] + '〜' + secs.at(-1) : '', '到着したが技不足', R.filter(r => r.arrived && !r.segmentOk).length);
    for (const [k, v] of Object.entries(sk)) console.log('   未確認の順序（先頭から）→', k, '×' + v);
    for (const [k, v] of Object.entries(by)) console.log('   切れた →', k, '×' + v.length, v.slice(0, 3).join(' | '));
  }
  fs.writeFileSync(process.env.OUT || '/tmp/combo-run.json', JSON.stringify(out));
  if (errors.length) throw Error(errors.join('\n'));
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });

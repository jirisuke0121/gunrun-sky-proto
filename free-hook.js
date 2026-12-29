// 緊急退避スキル（12/07 に「救済」から改名。コード上の名前は rescue のまま。画面下のスキル欄）。ボタンを押すと、ゾンビのいない方向の高台へ自動でフックして登る。1ランに2回まで。
// 狙う足場: 水平14m以内・+2〜+12mの立てる足場のうち、ゾンビから4.5m以上離れていて、そこへ向かう線がどのゾンビからも3m以上離れていて、引く動きが壁や天井で止まらないもの。ゾンビから離れる向きを優先する。
// 動きは本編のフック（引く→乗り上げる→離す）をそのまま使う。足場の手前に一時的なフックポイントを置いて引かせる。
// 2段（12/06、docs/RESCUE_2STEP_2026-12-06.md）：頭上に床や通路があって上へ引く線が天井で止まるときは、頭上の空いた点（水平3.2〜9m先）へ
// 先に横へ引いて（段1）、着いて立ったら、その位置から通常の行き先探しをやり直して上へ引く（段2）。救済1回分だけ使う。?rescue2=0 で前の動き。
// 使いどきを画面が教える（12/07、docs/RESCUE_URGE_2026-12-07.md）：
//   calm（追手が遠い）＝ボタンは小さく薄い ／ now（挟まれた・最後のライフで追手が近い、かつ行き先がある）＝大きく脈打ち、行き先の高台に印
//   none（危ないが行き先が無い）＝灰色（押す前に分かる） ／ イージーだけ、最後のライフで追手がすぐそばまで来たら自動で発動（?rescueAuto=0 で外す）。
//   ?rescueUrge=0 で前の見た目（いつも同じ明るさ）。回数・行き先の選び方・動きは変えていない。
// 逃げ道なし（12/29、docs/TRAP_SPOTS_2026-12-29.md の 3 章）：「危ない」に、走って逃げられる向きが 1 つも残っていない所を足した。前は 2 体に挟まれたときだけで、
//   行き止まりで 1 方向から来られると、いちばん使いどきなのにボタンが小さく薄かった（実プレイの噛まれた 339 場面のうち、どこへ走っても噛まれる 37 場面で光っていたのは 4）。?rescueTrap=0 で前。
(() => {
  // near: 「挟まれた」を数える追手の水平距離。spread: 2体の方角の開き（度）がこれ以上なら挟まれた。lastLife: 最後のライフでこの距離に追手がいれば危ない。
  // dy: 高さがこれ以上違う追手は数えない。scan: 危なさを調べる間隔（秒）。plan: 危ない間に行き先を探し直す間隔（秒）。autoNear: 自動発動の距離。autoGap: 自動発動を試す間隔（秒）。
  const URGE = Object.freeze({ near: 4, spread: 100, lastLife: 5, dy: 3, scan: .2, plan: .5, autoNear: 2.6, autoGap: .5, autoLevels: ['easy'],
    trap: { near: 4, run: 3, cone: 60, step: .5, up: 1.25, down: 3, gap: 3.3, keep: .5 } });   // 逃げ道なし：追手が near m 以内で、run m 走れる向き（24 向き）が、どれも追手の方（±cone 度）しか無い。段は up まで・降りは down まで・すき間は gap まで跳ぶ。keep：光り続ける最短（秒）
  const QS = new URLSearchParams(location.search), URGE_ON = QS.get('rescueUrge') !== '0', AUTO_ON = QS.get('rescueAuto') !== '0', TRAP_ON = QS.get('rescueTrap') !== '0';
  // reachUp: 線がゾンビの足元から2.4m以上の高さを通るなら、真下にいても塞がない。tries: 壁で止まる足場を飛ばして試す数（24→48）。
  // startFree: 飛ぶ線の最初の2.5mは「ゾンビから3m」の判定に入れない。引く動きはすぐ体を浮かせるし、すぐ横のゾンビこそ
  // 救済を押す理由。線全体で判定していた11/26まで、3m以内にゾンビが1体いるだけで全部の足場が外れ、追い詰められた場面の
  // 83%で行き先が無かった（tools/rescue-trapped.cjs）。
  const CFG = Object.freeze({ charges: 2, maxXZ: 14, minRise: 2, maxRise: 12, minZombieGap: 4.5, pathGap: 3, startFree: 2.5, reachUp: 2.4, tries: 48, lockSeconds: 1, lift: .8 });
  // 2段の数字。headK: 頭上を調べる高さ（体の底がここまで上がれないなら「頭上がふさがっている」）。minXZ〜maxXZ: 横へ出る水平の距離。
  // dy: 横へ出る点の高さの差（ほぼ同じ高さの足場）。tries: 引きの通り道を試す横の点の数、asks: そのうち「その先から上へ引けるか」まで調べる数。
  // budget: 1回の押下の横の探し（2回分と先読みの合計）で使う当たり判定（oe）の数の上限（手元の端末で 20 ms ほど。超えたら行き先なしとして諦める）。
  // aimUp: 横へ引くときの狙いの高さ（足元より少し上。天井をこすらず、壁に当たったら本編の壁登りに入らず外す）。
  // reach: 引きが「着いた」と数える狙いまでの距離（本編の到着判定 1.6 m の余裕込み）。wait: 引きの終わりから立つまで待つ上限（秒）。settle: 立ってから段2を出すまで（秒）。
  const SIDE = Object.freeze({ backs: [1], headK: 2.4, minXZ: 3.2, reach0: 3.2, maxXZ: 9, dy: .6, tries: 200, asks: 4, nextTries: 12, budget: 3000, aimUp: .2, reach: 3, wait: 3, settle: .1, total: 14 });
  const TWO_STEP = new URLSearchParams(location.search).get('rescue2') !== '0';
  addEventListener('load', () => {
    const game = window.__skyInternals, G = window.__game, dock = document.getElementById('skillDock');
    if (!game || !G || !G.NAV || !dock || (window.skyPracticeMode&&!window.skyGuidedMode) || (window.SKY_CANYON_MAP&&!window.SKY_TEMPLE&&(!window.skyGuidedMode||new URLSearchParams(location.search).get('return')==='canyon'))) return;
    const c = game.c, stats = G.stats, nodes = G.NAV.nodes;
    // 12/20 スキル「緊急退避 +1回」（skill-tree.js）。
    const runCharges = () => CFG.charges + (window.skySkills?.has?.('rescue') ? 1 : 0);
    let charges = runCharges(), lastT = 0, lockUntil = 0, noteUntil = 0, pending = null, twoStats = { stage1: 0, stage2: 0, ended: 0, dropped: 0, last: '' };

    // 足場の中ほど（縁から落ちにくい点）だけを狙う: 同じ高さの隣が6つ以上ある足場。
    const interior = new Uint8Array(nodes.length), cell = new Map(), key = (i, j) => i + ',' + j;
    nodes.forEach((n, id) => { const k = key(n.i, n.j); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(id); });
    nodes.forEach((n, id) => {
      let count = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        if ((cell.get(key(n.i + di, n.j + dj)) || []).some(o => Math.abs(nodes[o].y - n.y) < .15)) count++;
      }
      interior[id] = count >= 6 ? 1 : 0;
    });

    // スキル欄のボタン。
    const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 22V5"/><path d="M9 12l7-7 7 7"/><path d="M5 27h8v-5h14"/></svg>';
    const button = document.createElement('button'); button.type = 'button'; button.id = 'tRescue'; button.className = 'player-skill';
    button.innerHTML = `${ICON}<span class="skill-value">${charges}</span><span class="skill-name">緊急退避 <kbd>3</kbd></span>`;
    dock.append(button);
    const note = document.createElement('div');
    Object.assign(note.style, { position: 'fixed', left: '50%', bottom: '150px', transform: 'translateX(-50%)', zIndex: '26', pointerEvents: 'none', padding: '4px 10px', borderRadius: '8px',
      background: 'rgba(10,30,28,.75)', color: '#c9fff1', font: 'bold 12px sans-serif', whiteSpace: 'nowrap', display: 'none' });
    document.body.appendChild(note);
    const say = text => { note.textContent = text; note.style.display = 'block'; noteUntil = performance.now() + 1600; };

    const livingZombies = () => game.Jt.filter(z => !z.dead && !z.remove && !z.rise);
    const playing = () => game.modeRef() === 'play' && !game.z.over;
    const busy = () => ['hook', 'zip'].includes(c.state) || !!pending; // 2段の間（段1の着地を待つ間も含む）は押せない
    const available = () => playing() && charges > 0 && !busy() && !window.skyBite?.locked && performance.now() >= lockUntil;
    const unavailableReason = () => !playing()?'プレイ中に使えます':charges<=0?'緊急退避は残り0回 · このランでは使い切りました':window.skyBite?.locked?'つかまれ中は緊急退避を使えません':busy()||performance.now()<lockUntil?'移動技の終了後に緊急退避を使えます':null;
    const explain = text => window.skyPlayerClarity?.explain('tRescue',text);

    const segDist = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)); return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)); };
    const LOOSE = Object.freeze({ ...CFG, minZombieGap: 3, pathGap: 2, interior: false });
    // 段1の点の先読み用：上位 SIDE.nextTries 件の引きだけ試す（段2の本番は従来どおり 48 件）。
    const NEXT = Object.freeze({ ...CFG, tries: SIDE.nextTries }), NEXT_LOOSE = Object.freeze({ ...LOOSE, tries: SIDE.nextTries });
    // ゾンビが飛ぶ線を塞ぐか：線の上でいちばん近い点が水平で pathGap 未満、かつその点の高さがゾンビの手の届く高さ（足元+reachUp）より低いとき。
    // 線の高さは、出発点からの割合 u で出発時の高さから足場の高さへ直線で上がるとみなす（引く動きは最初から上へ向かう）。
    const blocks = (z, sx, sz, n, rise, u0, o, y0 = c.pos.y) => {
      const dx = n.x - sx, dz = n.z - sz, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((z.pos.x - sx) * dx + (z.pos.z - sz) * dz) / l2));
      if (Math.hypot(z.pos.x - (sx + dx * t), z.pos.z - (sz + dz * t)) >= o.pathGap) return false;
      const lineY = y0 + rise * (u0 + (1 - u0) * t);
      return lineY < z.pos.y + (o.reachUp ?? 99);
    };
    // 引き終わりの勢い（約3m）で行き過ぎないよう、足場の手前（同じ足場の上）にフックポイントを置く。
    // lift: 足場の面から見た高さ。minReach: 引き始めの位置からフックポイントまでの最短（段1だけ。近すぎると着いたことになって引かずに終わる。0なら従来どおり）。
    function makeAnchor(t, o = CFG, from = c.pos, lift = o.lift, minReach = 0, backs = [2.5, 2, 1.5, 1, .5]) {
      const dx = t.x - from.x, dz = t.z - from.z, len = Math.hypot(dx, dz) || 1; let back = 0;
      for (const k of backs) {
        if (minReach > 0 && len - k < minReach) continue;
        const bx = t.x - dx / len * k, bz = t.z - dz / len * k;
        if (nodes.some(n => Math.abs(n.y - t.y) < .15 && Math.hypot(n.x - bx, n.z - bz) < .6)) { back = k; break; }
      }
      return [t.x - dx / len * back, t.y + lift, t.z - dz / len * back];
    }
    // 本編の引く動き（壁に当たったら壁沿いに上へ、天井に当たったら外れる）を、体の当たり判定で先に試す。
    let work = 0; // 当たり判定（oe）を呼んだ数。2段の探し方の仕事量の上限に使う（端末の速さによらず同じ結果にするため、時間ではなく数で切る）
    const oe = (x, y, z, R, h) => { work++; return game.oe(x, y, z, R, h); };
    function dryPull(anchor, from = c.pos) {
      const R = c.r || .3, free = (x, y, z) => oe(x, y + .015, z, R, 1.75); let x = from.x, y = from.y, z = from.z;
      const tx = anchor[0], ty = anchor[1] + .6, tz = anchor[2];
      for (let t = 0; t < 3; t += 1 / 30) {
        const ex = tx - x, ey = ty - y, ez = tz - z, r = Math.hypot(ex, ey, ez) || 1; if (r < 1.6) return true;
        const step = Math.min(18, 8 + t * 30) / 30, mx = ex / r * step, my = ey / r * step, mz = ez / r * step; let hit = false, ceil = false;
        if (free(x + mx, y, z)) x += mx; else hit = true;
        if (free(x, y, z + mz)) z += mz; else hit = true;
        if (free(x, y + my, z)) y += my; else if (my > 0) ceil = true;
        if (hit && ey > .3 && !ceil) { if (free(x, y + step * 1.2, z)) y += step * 1.2; else return false; } else if (hit || ceil) return false;
      }
      return false;
    }

    // ゾンビから離れる向き（近いゾンビほど強く効く単位ベクトル）。ゾンビがいなければ al=0。
    function awayDir(zs, px, pz) {
      let ax = 0, az = 0;
      for (const z of zs) { const dx = px - z.pos.x, dz = pz - z.pos.z, d = Math.max(1, Math.hypot(dx, dz)); ax += dx / d / d; az += dz / d / d; }
      const al = Math.hypot(ax, az); if (al > 1e-6) { ax /= al; az /= al; }
      return [ax, az, al];
    }
    // ゾンビのいない方向の高台を選ぶ（引く動きが壁や天井で止まらないことを先に確かめる）。
    // from: 探し始める位置（既定は今の位置）。段1で横へ出た先から上へ引けるかを調べるときに、その点を渡す。
    // cap: 当たり判定（oe）の数の絶対の上限（0 なら無し）。段1の先読みが探しの重さを増やしすぎないために使う。
    function chooseTarget(o = CFG, from = c.pos, cap = 0) {
      const zs = livingZombies(), px = from.x, py = from.y, pz = from.z, [ax, az, al] = awayDir(zs, px, pz);
      const scored = [];
      for (let id = 0; id < nodes.length; id++) {
        const n = nodes[id], rise = n.y - py; if ((o.interior !== false && !interior[id]) || rise < o.minRise || rise > o.maxRise) continue;
        const dx = n.x - px, dz = n.z - pz, xz = Math.hypot(dx, dz); if (xz > o.maxXZ || xz < 2) continue;
        if (o.why) o.why.inRange = (o.why.inRange || 0) + 1;
        let gap = 99; for (const z of zs) gap = Math.min(gap, Math.hypot(n.x - z.pos.x, n.z - z.pos.z));
        if (gap < o.minZombieGap) { if (o.why) o.why.gap = (o.why.gap || 0) + 1; continue; }
        // 飛んでいく線がゾンビの近くを通る足場は選ばない。
        const skip = Math.min(o.startFree || 0, xz * .5), sx = px + dx / xz * skip, sz = pz + dz / xz * skip;
        if (zs.some(z => blocks(z, sx, sz, n, rise, skip / xz, o, py))) { if (o.why) o.why.path = (o.why.path || 0) + 1; continue; }
        const away = al > 1e-6 ? (dx * ax + dz * az) / xz : 0;
        scored.push({ id, n, xz, gap, score: 2 * away + Math.min(gap, 15) / 10 - xz / 20 + rise * .05 });
      }
      scored.sort((a, b) => b.score - a.score);
      if (o.why) o.why.scored = scored.length;
      for (const s of scored.slice(0, o.tries || 24)) {
        if (cap && work > cap) break;
        const target = { id: s.id, x: s.n.x, y: s.n.y, z: s.n.z, gap: s.gap, xz: s.xz }, anchor = makeAnchor(target, o, from);
        if (dryPull(anchor, from)) return { ...target, anchor };
      }
      return null;
    }

    // ---- 2段（頭上がふさがっているとき）----
    // 点 (x,y,z) の真上、体の底が K m 上がるまで体が入る空きがあるか（本編と同じ当たり判定）。
    const columnFree = (x, y, z, K = SIDE.headK) => { const R = c.r || .3; for (let k = .45; k <= K + 1e-6; k += .3) if (!oe(x, y + k + .015, z, R, 1.75)) return false; return true; };
    // 出発点から点 (tx,tz) までの床の上を、体が通れるか（引きの終わりの勢いで滑る分も壁に当たらないこと）。
    const lineFree = (tx, tz, py) => {
      const R = c.r || .3, dx = tx - c.pos.x, dz = tz - c.pos.z, len = Math.hypot(dx, dz) || 1;
      for (let d = .3; d <= len + 1e-6; d += .3) { const x = c.pos.x + dx / len * d, z = c.pos.z + dz / len * d; if (!oe(x, py + .015, z, R, 1.75) || !oe(x, py + .3, z, R, 1.75)) return false; }
      return true;
    };
    // 横へ出る点を選ぶ：ほぼ同じ高さの足場の点で、水平 minXZ〜maxXZ 先、点も横へ引く線もゾンビから離れていて、点の頭上が空いていて、
    // 横へ引く動き（dryPull）が通り、その点を起点にした通常の行き先探しが成功するもの。ゾンビから離れる向きを優先し、今よりゾンビへ近づく点は選ばない。
    function chooseSide(o = CFG, cap = 0) {
      const zs = livingZombies(), px = c.pos.x, py = c.pos.y, pz = c.pos.z, [ax, az, al] = awayDir(zs, px, pz), why = o.why, W = k => { if (why) why[k] = (why[k] || 0) + 1; };
      let gapNow = 99; for (const z of zs) gapNow = Math.min(gapNow, Math.hypot(px - z.pos.x, pz - z.pos.z));
      const scored = [];
      for (let id = 0; id < nodes.length; id++) {
        const n = nodes[id]; if (Math.abs(n.y - py) > SIDE.dy) continue;
        const dx = n.x - px, dz = n.z - pz, xz = Math.hypot(dx, dz); if (xz < SIDE.minXZ || xz > SIDE.maxXZ) continue;
        W('ring'); if (o.interior !== false && !interior[id]) continue; W('inner');
        let gap = 99; for (const z of zs) gap = Math.min(gap, Math.hypot(n.x - z.pos.x, n.z - z.pos.z));
        if (gap < o.minZombieGap || gap < gapNow - .5) continue; W('gapOk');
        const skip = Math.min(o.startFree || 0, xz * .5), sx = px + dx / xz * skip, sz = pz + dz / xz * skip;
        if (zs.some(z => blocks(z, sx, sz, n, 0, skip / xz, o, py))) continue; W('pathOk');
        const away = al > 1e-6 ? (dx * ax + dz * az) / xz : 0;
        scored.push({ id, n, xz, gap, score: 2 * away + Math.min(gap, 15) / 10 - xz / 20 });
      }
      scored.sort((a, b) => b.score - a.score);
      // 当たり判定を使う重い確かめ（頭上・横へ引く線・引き・先から上へ）は、点数の高い順に必要な分だけ。
      let examined = 0, asked = 0; const limit = cap || work + SIDE.budget;
      for (const sc of scored) {
        if (++examined > SIDE.tries || work > limit) { W('budget'); break; }
        const n = sc.n; if (!columnFree(n.x, n.y, n.z)) continue; W('open');
        if (!lineFree(n.x, n.z, py)) continue; W('lineOk');
        const target = { id: sc.id, x: n.x, y: n.y, z: n.z, gap: sc.gap, xz: sc.xz },
          anchor = makeAnchor(target, o, c.pos, py + SIDE.aimUp - .6 - target.y, SIDE.reach0, SIDE.backs);
        if (!dryPull(anchor)) continue; W('pulled');
        if (++asked > SIDE.asks) break;
        const next = chooseTarget(NEXT, target, limit) || chooseTarget(NEXT_LOOSE, target, limit);
        if (next) return { ...target, anchor, side: true, next };
      }
      return null;
    }
    // 2回目（ゾンビとの間隔をゆるめる）でも「足場の中ほど」は外さない：縁の点を選ぶと、引き終わりの勢いで足場の外へ出て落ちる（寺で 28%、docs 参照）。
    // 当たり判定の仕事量の上限（SIDE.budget）は2回の探しと先読みをまとめて数える。
    const SIDE_LOOSE = Object.freeze({ ...LOOSE, interior: true });
    const chooseSideAny = why => { const cap = work + SIDE.budget; return chooseSide(why ? { ...CFG, why } : CFG, cap) || chooseSide(why ? { ...SIDE_LOOSE, why } : SIDE_LOOSE, cap); };
    // 頭上がふさがっているか：体の底が headK 上がるまでに天井や床がある。
    const headBlocked = () => !columnFree(c.pos.x, c.pos.y, c.pos.z);

    // フックの引きを始める（activate と段2で共通）。
    function launch(target) {
      if (['ledge', 'ladder', 'slide'].includes(c.state)) { c.state = 'normal'; c.ledge = null; c.ladder = null; }
      if (c.state === 'swing') window.skySwing?.handOff?.();
      if (window.skyRopeSwing?.active?.()) window.skyRopeSwing.cancel();
      const dx = target.x - c.pos.x, dz = target.z - c.pos.z;
      if (window.skyFollowCamera?.turn) window.skyFollowCamera.turn(Math.atan2(-dx, -dz)); else c.yaw = Math.atan2(-dx, -dz);   // マウス視点の画面だけ、なめらかに追わせる（follow-camera.js）
      c.state = 'hook'; c.hook = target.anchor; c.hookT = 0; c.wallKey = null;
      c.h = 1.75; c.onGround = false; c.jumpBuf = 0; c.hookPressed = false; c.crouchPressed = false;
      lockUntil = performance.now() + CFG.lockSeconds * 1000; last = target;
      explain('高台へ自動移動中 · 到着後は自分で逃げよう');
    }

    function activate() {
      if (!available()) { explain(unavailableReason()); return false; }
      // 条件どおりの行き先が無いときは、ゾンビとの間隔の条件を一段ゆるめてもう一度探す（どこへも行けないよりよい）。
      let target = chooseTarget() || chooseTarget(LOOSE);
      // それでも無く、頭上がふさがっているときは、頭上の空いた点へ先に横へ出る（段1）。着いたら step() が段2（上へ）を出す。
      if (!target && TWO_STEP && headBlocked()) target = chooseSideAny();
      if (!target) { explain('安全に登れる高台がありません · 別の足場で使おう'); if(!window.skyPlayerClarity)say('近くに登れる高台がありません'); return false; }
      if (target.side) { pending = { t0: game.z.t, life: c.life, hooked: false, minR: 99, endT: null, groundT: null }; twoStats.stage1++; twoStats.last = 'stage1'; }
      launch(target);
      charges--; stats.rescues = (stats.rescues || 0) + 1; render();
      return true;
    }
    // 段1の引きが終わって立ったら、いまの位置から通常の行き先探しをやり直して上へ引く（救済は追加で消費しない）。
    // 噛まれた・つかまれた・別の移動技になった・ゲームが終わった・モードや1ランが変わった、のときは何もせずに片づける。
    const dropPending = why => { if (pending) { twoStats.dropped++; twoStats.last = why; } pending = null; };
    function pendingTick() {
      const p = pending; if (!p) return;
      if (!playing() || game.z.t < p.t0 - .5) return dropPending('mode');
      if (window.skyBite?.locked || c.life < p.life - 1e-6) return dropPending('bitten');
      if (game.z.t - p.t0 > SIDE.total) return dropPending('timeout');
      if (c.state === 'hook') {
        p.hooked = true; p.endT = null;
        const a = c.hook; if (a) p.minR = Math.min(p.minR, Math.hypot(a[0] - c.pos.x, a[1] + .6 - c.pos.y, a[2] - c.pos.z));
        return;
      }
      if (!p.hooked) return game.z.t - p.t0 > .6 ? dropPending('nohook') : undefined;
      if (p.endT === null) { p.endT = game.z.t; if (p.minR > SIDE.reach) return dropPending('notreached'); }
      if (c.state !== 'normal') return dropPending('state');
      if (game.z.t - p.endT > SIDE.wait) return dropPending('nostand');
      if (!c.onGround) { p.groundT = null; return; }
      if (p.groundT === null) p.groundT = game.z.t;
      if (game.z.t - p.groundT < SIDE.settle) return;
      pending = null;
      const target = chooseTarget() || chooseTarget(LOOSE);
      if (!target) { twoStats.ended++; twoStats.last = 'ended'; explain('安全に登れる高台がありません · 別の足場で使おう'); if (!window.skyPlayerClarity) say('近くに登れる高台がありません'); return; }
      twoStats.stage2++; twoStats.last = 'stage2'; launch(target); render();
    }
    let last = null, renderStamp = '';

    // ---- 使いどきの表示と、イージーの自動発動 ----
    let urge = URGE_ON && !window.skyGuidedMode ? 'calm' : 'plain', preview = null, lastDanger = null;
    // 間隔はゲームの時計と実時間のどちらかが進めば満たす（開幕などゲームの時計が止まっている間も調べる。検査は時計だけを進める）。
    const gate = () => ({ t: -9, r: -9e9 }), due = (g, gap) => { const t = game.z.t, r = performance.now(); if (t < g.t || t - g.t >= gap || r - g.r >= gap * 1000) { g.t = t; g.r = r; return true; } return false; },
      clearGate = g => { g.t = -9; g.r = -9e9; }, scanG = gate(), planG = gate(), autoG = gate();
    const urgeStats = { plans: 0, planMs: 0, planMaxMs: 0, auto: 0 };
    // その向き（長さ 1）へ、走って run m 行けるか：段は乗り越え・降り、すき間は跳ぶ。壁・奈落で止まれば偽。
    const fits = (x, y, z) => game.oe(x, y + .015, z, c.r - .02, c.h), floorAt = (x, z, lo, hi) => {
      let best = -Infinity; for (const b of game.near(x, z, x, z)) if (!b.off && b.solid !== false && b.maxY <= hi && b.maxY >= lo && b.maxY > best && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && fits(x, b.maxY, z)) best = b.maxY;
      return best; };
    function canRun(dx, dz, T = URGE.trap) {
      let y = c.pos.y;
      for (let d = T.step; d <= T.run + .01; d += T.step) {
        let h = floorAt(c.pos.x + dx * d, c.pos.z + dz * d, y - T.down, y + T.up);
        if (h === -Infinity) {
          if (!fits(c.pos.x + dx * d, y, c.pos.z + dz * d) && !fits(c.pos.x + dx * d, y + T.up, c.pos.z + dz * d)) return false;   // 壁
          let to = d + T.step; for (; to <= d + T.gap; to += T.step) { if (!fits(c.pos.x + dx * to, y + .6, c.pos.z + dz * to)) return false; h = floorAt(c.pos.x + dx * to, c.pos.z + dz * to, y - T.down, y + .3); if (h > -Infinity) break; }
          if (h === -Infinity) return false; d = to;                                                                             // 奈落
        }
        y = h;
      }
      return true;
    }
    // 逃げ道なし：追手の方でない 24 向きの中に、走って行ける向きが 1 つも無い。追手と反対の向きから調べるので、ふつうは 1〜2 向きで終わる。
    let trapUntil = -9;
    function trapped(near) {
      const T = URGE.trap; if (!TRAP_ON || !near.length || c.state !== 'normal') return false;
      const t = game.z.t; if (t < trapUntil && trapUntil - t <= T.keep) return true;
      if (!c.onGround) return false;
      const cone = Math.cos(T.cone * Math.PI / 180), away = near[0] + Math.PI;
      for (const half of [0, Math.PI / 12]) for (let k = 0; k < 12; k++) {   // 30° おきに 12 向き。どれもだめなら、その間（15° ずらした 12 向き）も見る＝細い抜け道を見落として光らせない
        const a = away + half + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 6;
        if (near.every(n => Math.cos(a - n) < cone) && canRun(Math.sin(a), Math.cos(a))) return false;
      }
      trapUntil = t + T.keep; return true;
    }
    // 危なさ：同じ高さの近くに、方角の開いた追手が2体以上（挟まれた）／最後のライフで追手が近い／逃げ道なし。
    function danger() {
      const near = []; let nearest = 99;
      for (const z of livingZombies()) {
        if (z.spawnT > 0 || Math.abs(z.pos.y - c.pos.y) > URGE.dy) continue;
        const dx = z.pos.x - c.pos.x, dz = z.pos.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d < nearest) { nearest = d; if (d <= URGE.near) { near.unshift(Math.atan2(dx, dz)); continue; } } if (d <= URGE.near) near.push(Math.atan2(dx, dz));   // 先頭＝一番近い追手
      }
      let pinched = false; const need = URGE.spread * Math.PI / 180;
      for (let i = 0; i < near.length && !pinched; i++) for (let j = i + 1; j < near.length; j++) {
        let a = Math.abs(near[i] - near[j]); if (a > Math.PI) a = 2 * Math.PI - a;
        if (a >= need) { pinched = true; break; }
      }
      const lastLife = c.life <= 1 && nearest <= URGE.lastLife;
      const noWay = !pinched && !lastLife && trapped(near);
      return { pinched, lastLife, trapped: noWay, nearest, on: pinched || lastLife || noWay };
    }
    // 押したときと同じ探し方（activate と同じ順）。
    const plan = () => { let t = chooseTarget() || chooseTarget(LOOSE); if (!t && TWO_STEP && headBlocked()) t = chooseSideAny(); return t; };
    // 行き先の印：足場の上の輪と、上へ伸びる細い柱（壁越しでも見える）。
    const Geom = game.Geom, mark = new Geom.Group(); mark.name = 'Rescue target mark'; mark.visible = false; game.ue.add(mark);
    const markMat = new Geom.Basic({ color: 0x8be9a8, transparent: true, opacity: .9, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const markRing = new Geom.Mesh(new Geom.Torus(.9, .05, 4, 32), markMat), markBeam = new Geom.Mesh(new Geom.Box(.07, 5, .07), markMat);
    markRing.rotation.x = Math.PI / 2; markRing.position.y = .08; markBeam.position.y = 2.6; markRing.renderOrder = markBeam.renderOrder = 20; mark.add(markRing, markBeam);
    function urgeTick() {
      if (urge === 'plain') return;
      if (!playing() || !available()) { urge = playing() ? 'off' : 'calm'; preview = null; lastDanger = null; clearGate(scanG); clearGate(planG); }
      else if (due(scanG, URGE.scan)) {
        lastDanger = danger();
        if (!lastDanger.on) { urge = 'calm'; preview = null; clearGate(planG); }
        else if (due(planG, URGE.plan)) {
          const t0 = performance.now(); preview = plan(); const ms = performance.now() - t0;
          urgeStats.plans++; urgeStats.planMs += ms; urgeStats.planMaxMs = Math.max(urgeStats.planMaxMs, ms);
          urge = preview ? 'now' : 'none';
        }
        // イージー：最後のライフで追手がすぐそば。押せなくても自動で逃がす（回数は同じく1回使う）。
        if (AUTO_ON && lastDanger.lastLife && lastDanger.nearest <= URGE.autoNear && URGE.autoLevels.includes(window.skyChallenge?.id) && !game.demoActive?.() && due(autoG, URGE.autoGap)) {
          urgeStats.autoTries = (urgeStats.autoTries || 0) + 1;
          if (activate()) { urgeStats.auto++; stats.rescueAuto = (stats.rescueAuto || 0) + 1; explain('最後のライフ · 自動で緊急退避した'); }
        }
      }
      const m = urge === 'now' && preview ? (preview.side ? preview.next : preview) : null;
      mark.visible = !!m;
      if (m) { mark.position.set(m.x, m.y, m.z); const k = 1 + .18 * Math.sin(performance.now() / 110); markRing.scale.set(k, k, 1); markMat.opacity = .65 + .3 * Math.sin(performance.now() / 110); }
    }

    function render() {
      const stamp=charges+':'+available()+':'+urge;
      if(stamp===renderStamp)return;
      renderStamp=stamp;
      button.querySelector('.skill-value').textContent = charges;
      button.classList.toggle('empty', charges <= 0);
      button.disabled = false; button.setAttribute('aria-disabled', String(!available() || urge === 'none'));
      if (urge === 'plain') delete button.dataset.urge; else button.dataset.urge = urge;
    }
    function newRun() { trapUntil = -9; dropPending('restart'); charges = runCharges(); lockUntil = 0; clearGate(scanG); clearGate(planG); clearGate(autoG); preview = null; lastT = game.z.t; render(); }
    function step() {
      // 回数は新しいランの始まり（ページのランの初期化が reset() を呼ぶ）でだけ戻す。12/06 まではプレイ以外の画面から
      // プレイへ戻るたびに戻していたので、ポーズ→再開・地図を開いて閉じるで救済が 2 回に戻っていた。
      // 念のため、プレイ中に時計が巻き戻ったとき（初期化を通らない作り直し）も新しいランとして戻す。
      if (game.modeRef() === 'play' && game.z.t < lastT - .5) newRun();
      lastT = game.z.t;
      pendingTick();
      urgeTick();
      render();
      if (note.style.display === 'block' && performance.now() > noteUntil) note.style.display = 'none';
    }
    const loop = () => { step(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);

    document.addEventListener('keydown', e => {
      if (e.code !== 'Digit3' || e.repeat || e.ctrlKey || e.metaKey || !playing() || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
      e.preventDefault(); activate();
    });
    import('./player-skills.js?v=20261113-viewport-v1').then(({ bindSkillPress }) => bindSkillPress(button, available, activate, () => explain(unavailableReason())));
    window.skyRescue = { CFG, SIDE, step, activate, chooseTarget, chooseSide: chooseSideAny, headBlocked, dryPull, makeAnchor, available, interior, twoStep: TWO_STEP, get twoStats() { return twoStats; }, get pending() { return !!pending; }, get charges() { return charges; }, get last() { return last; }, URGE, danger, canRun, get urge() { return urge; }, get preview() { return preview; }, urgeStats, mark, reset: newRun };
  });
})();

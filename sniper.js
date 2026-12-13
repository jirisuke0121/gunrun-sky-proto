// スナイパー（SR、武器番号 13。12/11、docs/SNIPER_2026-12-11.md）。
//   射撃ボタン 1 回目＝覗く（0.22 秒）→ 自動で 1 体に合う → 2 回目＝撃つ → 普通の追手は 1 発で倒れて吹っ飛ぶ。
//   覗いている間はその場で止まり、動いたら（移動・ジャンプ・ダッシュ・スキル…）三人称へ戻る。撃った後は 0.45 秒見せて自動で戻る。
//   合う相手：覗いた瞬間の画面の中央に一番近い追手（左右 35° 以内）→ いなければ一番近い追手 → いなければ合わせない（見回せる）。
//   覗いている間に左右へ振ると隣の追手へ移る（マウス・画面右半分の横スワイプ・Z／X キー）。
//   ボスは倒れない（最大体力の 3 割＋大きくのけぞる）。吹っ飛んだ体は後ろの追手を 3 体まで押す（ダメージ 0、縁なら落ちる）。
//   本体の引き金（index.html の bv() → zd()）は通さない（__easyWeaponPort.allowBaseTrigger(13) === false。ジャンプ弾と同じ口）。
//   ?sniper=0 で箱が出ない（weapon-drops.js）。?sniper=all で全部の箱が SR（検査・実機確認用）。
// 12/12（本人「ズームして撃ってる間にやられる」→ 案 1〜4 を全部）：
//   1. 覗いている間、世界（人・追手・2 分の時計）を 0.3 倍に。覗いてから実時間 2 秒で等速へ戻す。撃った後の 0.45 秒はスローのまま
//      （吹っ飛びを見せる）。自動のかわしのスロー（dodge-show.js）と同じく時計も遅くなるので、点数・記録の重みは変わらない。?srSlow=0
//   2. 5 m 以内に追手がいると覗き窓の縁が赤く点滅。2 m 以内に来たら自動で三人称へ（弾は減らない）。ただし覗いている相手そのものは、
//      噛みつきの構えに入るまで撃てる（近い相手を撃つのを邪魔しない）。?srGuard=0
//   3. 覗いた瞬間、6 m 以内に追手がいれば画面の中央ではなく一番近い追手に合わせる（最初の 1 体だけ。後はスワイプで遠くへ）。?srNear=0
//   4. 覗くまで 0.22 → 0.12 秒。?srQuick=0
//   どれかを外した（＝既定と違う）ページの記録、?sniper=all のページの記録は channel:dev。
// 12/12 その 2（本人「SRはヘッドショット狙う前提で。照準が頭になる」「スローなんだから音もマトリックスみたいに」）：
//   照準は頭（エンジンの頭の当たり箱の中心＝足から 1.69 m。犬は犬の頭の箱）。当たりはヘッドショットの見せ方（頭の血・頭の音・一瞬の止め）。
//   覗いてスローの間は「弾丸の時間」の音：入りで高さが落ちる風・世界の音がこもって揺れる（かわしの大きいスローと同じ道）・低いうなりと心音。
//   撃つと銃声は低く遅く、こもらずに鳴り、弾が空気を切る音。等速へ戻るときは上がる風。?srSfx=0 で鳴らさない（音だけ。記録は変わらない）。
(function (root) {
  'use strict';
  const INDEX = 13;
  const SNIPER = Object.freeze({
    mag: 5, res: 0, cap: 8,   // 12/12: 3 -> 5 a crate; a second SR crate while still holding SR adds 5, up to 8 (weapon-drops.js srAmmo)
    scopeIn: .12, scopeInOld: .22, queue: .3, fov: 20, range: 90,
    cone: 35 * Math.PI / 180, switchCone: 60 * Math.PI / 180, switchCD: .25, lostSight: .4,
    knock: 22, lift: 4, after: .45,
    bossShare: .3, bossStun: 3, bossPush: 22,
    sweepLength: 6, sweepWidth: 1, sweepHeight: 1.5, sweepMax: 3, sweepKnock: 12, sweepStun: .8,
    stick: .35, mouseSwitch: 60, mouseWindow: .3, swipe: 40,
    turnRate: 10,       // 1/s: (before 12/13) how fast the scope settled on the target; ?srLock=0
    swing: .15,         // 12/13: seconds to swing onto a new target, then the view stays locked on the drawn head (no lag)
    pierce: 4, pierceR: .1, pierceKnock: 16,          // 12/13: the round goes on through up to 4 more bodies past the locked one; a boss stops it
    slow: .3, slowMax: 2, slowIn: .1, slowBack: .3,   // world speed while scoped; real seconds: total, ease in, ease back
    near: 6,                                          // near-first: metres (horizontal) at the moment of scoping in
    guardWarn: 5, guardLeave: 2, guardHeight: 1.8,    // red blink / leave the scope (horizontal metres; same floor band)
    snap: 5, snapCD: .8,                              // 12/12: a chaser this close (same floor band): fire at once, no scope; seconds between
  });
  const CATCH = new Set(['ladder', 'leap', 'column', 'hang', 'mantle', 'pillar', 'climb']);

  // ---------- pure parts (bench/sniper.test.cjs) ----------
  const chest = e => e.dog ? .5 : Math.min(1.5, (e.h || 1.8) * .62);
  // Head: the centre of the engine's head box (index.html Ud: y + 1.52 .. 1.86 for everyone but dogs, whatever their height),
  // a dog's from dog-model.js hit(): local (0, .78, -.48) x SCALE, nose toward -Z, turned by its yaw.
  const HEAD_Y = 1.69, DOG_HEAD = { y: .78, z: -.48 };
  function headPoint(e, dogScale = 1.1) {
    if (e.dog) { const k = dogScale, yaw = e.yaw || 0, f = DOG_HEAD.z * k;
      return { x: e.pos.x + f * Math.sin(yaw), y: e.pos.y + DOG_HEAD.y * k, z: e.pos.z + f * Math.cos(yaw) }; }
    return { x: e.pos.x, y: e.pos.y + HEAD_Y, z: e.pos.z };
  }
  const alive = e => !!e && !e.dead && !e.remove && !((e.spawnT || 0) > 0) && !e.stalker;
  // Angle between the view (yaw, pitch) and the direction to a point.
  function angleTo(view, from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz) || 1;
    const fx = -Math.sin(view.yaw) * Math.cos(view.pitch), fy = Math.sin(view.pitch), fz = -Math.cos(view.yaw) * Math.cos(view.pitch);
    return Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy + dz * fz) / l)));
  }
  // Candidates: alive, in range, line of sight from the eye (`clear(from, to)` true when nothing is in the way).
  function candidates(enemies, eye, clear, range = SNIPER.range, dogScale = 1.1, head = null) {
    const out = [];
    for (const e of enemies) {
      if (!alive(e)) continue;
      const p = head ? head(e) : headPoint(e, dogScale), d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      if (d > range || d < .4 || !clear(eye, p, d)) continue;
      out.push({ enemy: e, point: p, distance: d });
    }
    return out;
  }
  // 1) closest to the centre of the view within the cone, 2) else the nearest, 3) else null.
  function pickTarget(list, eye, view, cone = SNIPER.cone) {
    let best = null, score = Infinity;
    for (const c of list) { const a = angleTo(view, eye, c.point); if (a <= cone && a < score) { best = c; score = a; } }
    if (best) return best;
    for (const c of list) if (c.distance < score) { best = c; score = c.distance; }
    return best;
  }
  // Signed horizontal angle of a point seen from the eye, relative to yaw (positive = to the right).
  function sideAngle(yaw, eye, p) {
    const a = Math.atan2(-(p.x - eye.x), -(p.z - eye.z)), d = Math.atan2(Math.sin(yaw - a), Math.cos(yaw - a));
    return d; // yaw - a > 0 means the point is to the right (yaw grows to the left)
  }
  // The neighbour on `side` (+1 right, -1 left) of the current target, within switchCone of it.
  function switchTarget(list, eye, current, side, maxAngle = SNIPER.switchCone) {
    if (!current) return null;
    const yaw = Math.atan2(-(current.point.x - eye.x), -(current.point.z - eye.z));
    let best = null, score = Infinity;
    for (const c of list) {
      if (c.enemy === current.enemy) continue;
      const s = sideAngle(yaw, eye, c.point);
      if (s * side <= 1e-4 || Math.abs(s) > maxAngle) continue;
      if (Math.abs(s) < score) { best = c; score = Math.abs(s); }
    }
    return best;
  }
  // What one round does to an enemy: [damage, stun, push]. Bosses are not one-shot.
  function damageFor(enemy) {
    if (enemy.boss) return { damage: Math.max(0, (enemy.maxHp || enemy.hp) * SNIPER.bossShare), stun: SNIPER.bossStun, push: SNIPER.bossPush, kill: false };
    return { damage: Math.max(0, enemy.hp) + .01, stun: .5, push: 0, kill: true };
  }
  // Up to sweepMax enemies on the line the body flies along (from `start`, horizontal direction dir, `length` metres).
  function sweepTargets(enemies, hit, start, dir, length = SNIPER.sweepLength) {
    const out = [];
    for (const e of enemies) {
      if (e === hit || !alive(e)) continue;
      const rx = e.pos.x - start.x, rz = e.pos.z - start.z, along = rx * dir.x + rz * dir.z;
      if (along < -.2 || along > length) continue;
      const lateral = Math.abs(rx * dir.z - rz * dir.x);
      if (lateral > SNIPER.sweepWidth + (e.r || .3) || Math.abs(e.pos.y - start.y) > SNIPER.sweepHeight) continue;
      out.push({ enemy: e, along });
    }
    return out.sort((a, b) => a.along - b.along).slice(0, SNIPER.sweepMax);
  }
  // 12/13 pierce (本人「貫通でキル可能にしたい」): who the round passes through, eye -> dir (unit), up to maxT metres (the wall).
  // A body is a standing column (feet + .1 .. top) of radius r + pierceR; the ray hits it where it passes closest (horizontally).
  // `forced`: the locked target, always hit at tForced (its head). Past the locked one at most `pierce` more; a boss stops the round.
  function bodyTop(e) { if (e.dog) return .95; return Math.max(1.95, (e.h || 1.86) + .1, e.boss ? 2.6 : 0); }
  function pierceList(enemies, eye, dir, maxT, forced = null, tForced = 0, pierce = SNIPER.pierce) {
    const hits = [], hl = dir.x * dir.x + dir.z * dir.z;
    for (const e of enemies) {
      if (e === forced || !alive(e)) continue;
      if (hl < 1e-6) continue;   // straight up / down: nobody stands on the line
      const t = ((e.pos.x - eye.x) * dir.x + (e.pos.z - eye.z) * dir.z) / hl;
      if (t < .3 || t > maxT) continue;
      const lat = Math.hypot(eye.x + dir.x * t - e.pos.x, eye.z + dir.z * t - e.pos.z), y = eye.y + dir.y * t - e.pos.y;
      if (lat > (e.dog ? .45 : (e.r || .3)) + SNIPER.pierceR || y < .05 || y > bodyTop(e) + .05) continue;
      hits.push({ enemy: e, t, y });
    }
    if (forced && tForced <= maxT + .5) hits.push({ enemy: forced, t: tForced, y: null, forced: true });
    hits.sort((a, b) => a.t - b.t);
    // `out.stopped`: the round ended in the last body (a boss, or the last one allowed), not at the wall.
    const out = []; out.stopped = false;
    let past = -1;   // bodies past the locked one (or past the first body when nothing is locked); -1 = not there yet
    for (const h of hits) {
      out.push(h);
      if (h.forced || (!forced && out.length === 1)) past = 0; else if (past >= 0) past++;
      if (h.enemy.boss || past >= pierce) { out.stopped = true; break; }
    }
    return out;
  }
  const catchable = e => !!(e?.act && CATCH.has(e.act.kind));
  // Near-first: the nearest candidate within `near` m (horizontal), else the usual pick.
  function nearFirst(list, eye, view, near = SNIPER.near) {
    let best = null, d = Infinity;
    for (const c of list) { const h = Math.hypot(c.point.x - eye.x, c.point.z - eye.z); if (h <= near && h < d) { best = c; d = h; } }
    return best || pickTarget(list, eye, view);
  }
  // Who is close: nearest horizontal distance (same floor band), warn within guardWarn, leave within guardLeave.
  // The locked target (`armed`: scoping in or on) may come close and still be shot, until it starts its bite (atkT > 0).
  function guard(enemies, pos, target, armed) {
    let nearest = Infinity, leave = false;
    for (const e of enemies) {
      if (!alive(e) || Math.abs(e.pos.y - pos.y) > SNIPER.guardHeight) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < nearest) nearest = d;
      if (d <= SNIPER.guardLeave && (e !== target || !armed || (e.atkT || 0) > 0)) leave = true;
    }
    return { nearest, warn: nearest <= SNIPER.guardWarn, leave };
  }
  // 12/12 snap shot: the nearest candidate within `near` m (horizontal) on the runner's floor band, any direction; else null.
  function snapPick(list, pos, near = SNIPER.snap, height = SNIPER.guardHeight) {
    let best = null, d = Infinity;
    for (const c of list) {
      const e = c.enemy; if (Math.abs(e.pos.y - pos.y) > height) continue;
      const h = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z); if (h <= near && h < d) { best = c; d = h; }
    }
    return best;
  }
  // World speed `t` real seconds after scoping in (after = the shot is being shown: stay slow).
  function slowAt(t, after) {
    if (after) return SNIPER.slow;
    const into = Math.min(1, t / SNIPER.slowIn), back = Math.max(0, Math.min(1, (SNIPER.slowMax - t) / SNIPER.slowBack));
    return 1 - (1 - SNIPER.slow) * into * back;
  }

  const pure = { SNIPER, INDEX, chest, angleTo, candidates, pickTarget, switchTarget, sideAngle, damageFor, sweepTargets, pierceList, bodyTop, catchable, nearFirst, guard, slowAt, headPoint, snapPick };
  if (typeof module === 'object' && module.exports) { module.exports = pure; return; }

  // ---------- page ----------
  const params = new URLSearchParams(location.search);
  const OPT = { sfx: params.get('srSfx') !== '0' && params.get('slowSfx') !== 'off', slow: params.get('srSlow') !== '0', guard: params.get('srGuard') !== '0', near: params.get('srNear') !== '0', snap: params.get('srSnap') !== '0',
    lock: params.get('srLock') !== '0', pierce: params.get('srPierce') !== '0', drawnHead: params.get('srHead') !== 'box',
    scopeIn: params.get('srQuick') === '0' ? SNIPER.scopeInOld : SNIPER.scopeIn };
  // The page loop multiplies the frame's dt by window.skyTimeScale(real dt) (dodge-show.js sets one; modules load after this file).
  // Keep whatever is set there and multiply ours on top. `sniperScale` is filled in when the page part starts.
  let innerScale = root.skyTimeScale, sniperScale = null;
  try {
    Object.defineProperty(root, 'skyTimeScale', { configurable: true,
      get: () => combinedScale, set: v => { if (v !== combinedScale) innerScale = v; } });
  } catch {}
  function combinedScale(dt) {
    const k = typeof innerScale === 'function' ? innerScale(dt) : 1;
    return k * (sniperScale ? sniperScale(dt) : 1);
  }
  let tries = 0;
  const boot = setInterval(() => {
    const sky = root.__skyInternals, port = root.__easyWeaponPort, hv = root.skyHumanView;
    if (++tries > 600) return clearInterval(boot);
    if (!sky || !port || !hv || !sky.WP?.[INDEX] || !document.getElementById('app')) return;
    clearInterval(boot);
    start(sky, port, hv);
  }, 100);

  function start(sky, port, hv) {
    const { c, U, Et, z, Jt, Se, Tt } = sky;
    const V = sky.Geom.Vector3;
    const app = document.getElementById('app');
    const html = document.documentElement;
    const stats = { scopes: 0, shots: 0, kills: 0, bossHits: 0, swept: 0, pierced: 0, drawnHeads: 0, boxHeads: 0, cancelled: 0, missed: 0, guarded: 0, nearPicks: 0, snaps: 0, slowReal: 0, heads: 0, sfx: 0 };
    let state = 'off';            // off | in | on | after
    let t = 0, queued = -1, target = null, lostT = 0, switchT = 0, mouseAcc = 0, mouseT = 0;
    let swing = null;             // 12/13: { yaw, pitch, t, len } while turning onto a new target; then locked
    let view = { yaw: 0, pitch: 0 }, fromPos = new V(), fromFov = 70, eyePos = new V();
    let pending = [], lastClock = 0, runner = null, held = null;
    let slowT = 0, appliedK = 1;   // real seconds since scoping in; the factor our time scale gave this frame
    const tmp = new V();

    // ---- screen ----
    const scope = document.createElement('div'); scope.id = 'sniperScope'; scope.setAttribute('aria-hidden', 'true');
    const frame = document.createElement('div'); frame.id = 'sniperFrame'; frame.setAttribute('aria-hidden', 'true');
    frame.innerHTML = '<i></i><i></i><i></i><i></i><b></b>';
    const danger = document.createElement('div'); danger.id = 'sniperDanger'; danger.setAttribute('aria-hidden', 'true');
    const hint = document.createElement('div'); hint.id = 'sniperHint'; hint.hidden = true; hint.textContent = '押す：覗く → もう一度：撃つ';
    // The dark ring goes under the HUD and the buttons (they have no z-index: DOM order decides), the frame and the hint above.
    const hudEl = document.getElementById('hud');
    if (hudEl?.parentNode) hudEl.parentNode.insertBefore(scope, hudEl); else app.append(scope);
    app.append(danger, frame, hint);
    const style = document.createElement('style'); style.id = 'sniperStyle';
    const SCOPE_ICON = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none' stroke='white' stroke-width='2.4'%3E%3Ccircle cx='16' cy='16' r='9.5'/%3E%3Cpath d='M16 3v8M16 21v8M3 16h8M21 16h8' stroke-linecap='round'/%3E%3C/svg%3E\")";
    style.textContent = `
#sniperScope{position:fixed;inset:0;pointer-events:none;opacity:0;
 background:radial-gradient(circle at 50% 50%,transparent 0,transparent calc(min(42vw,44vh) - 2px),#0b0f12 calc(min(42vw,44vh) + 2px),#0b0f12 100%)}
#sniperScope::before,#sniperScope::after{content:'';position:absolute;left:50%;top:50%;background:#0b0f12d0}
#sniperScope::before{width:min(84vw,88vh);height:1.5px;transform:translate(-50%,-50%)}
#sniperScope::after{height:min(84vw,88vh);width:1.5px;transform:translate(-50%,-50%)}
#sniperFrame{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;pointer-events:none;z-index:7;display:none}
#sniperFrame i{position:absolute;width:12px;height:12px;border:2.5px solid #fff;filter:drop-shadow(0 0 2px #000)}
#sniperFrame i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}#sniperFrame i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
#sniperFrame i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}#sniperFrame i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
#sniperFrame b{display:none;position:absolute;left:50%;top:100%;margin:6px 0 0 -7px;border:7px solid transparent;border-top:9px solid #fff;filter:drop-shadow(0 0 2px #000)}
#sniperFrame.drop{width:58px;height:58px;margin:-29px 0 0 -29px;outline:2px solid #ffffffb0;outline-offset:4px}
#sniperFrame.drop b{display:block}
html.sniper-scope #sniperFrame.locked{display:block}
html.sniper-scope #lockMk,html.sniper-scope #hookMark,html.sniper-scope #hitm{visibility:hidden}
#sniperDanger{position:fixed;inset:0;pointer-events:none;display:none;z-index:6;
 background:radial-gradient(circle at 50% 50%,transparent calc(min(42vw,44vh) - 16px),#ff2b2bd0 calc(min(42vw,44vh) - 4px),#ff2b2bd0 calc(min(42vw,44vh) + 4px),transparent calc(min(42vw,44vh) + 18px));
 animation:sniperDanger .4s steps(1,end) infinite}
html.sniper-scope.sniper-danger #sniperDanger{display:block}
@keyframes sniperDanger{50%{opacity:.2}}
#sniperHint{position:fixed;padding:5px 10px;border-radius:6px;background:#121c24e6;color:#fff;font:700 13px system-ui,sans-serif;pointer-events:none;z-index:16;white-space:nowrap}
html.sniper-hold #tFire.manual-fire-button{background-image:${SCOPE_ICON}!important}
`;
    document.head.append(style);

    // ---- helpers ----
    const playing = () => sky.modeRef() === 'play' && !z.over;
    const holding = () => (U.weapon | 0) === INDEX && U.gunOn;
    const eye = out => out.set(c.pos.x, c.pos.y + (c.eye || 1.62) - .05, c.pos.z);
    const clear = (from, to, d) => !sky.raycast(from.x, from.y, from.z, (to.x - from.x) / d, (to.y - from.y) / d, (to.z - from.z) / d, Math.max(.01, d - .45));
    const dogScale = () => root.skyDogModel?.SCALE || 1.1;
    // 12/13 (本人「ちゃんと頭に狙い定まるように」): aim at the head as it was drawn, not at the engine's box. Measured on the
    // live page: the drawn head bone sits 1.41-2.0 m over the feet and up to 0.95 m off to the side (lunges, stoop, the boss
    // stands 2.4 m), so the fixed 1.69 m point could be under the chin or beside the face. The skull's centre is worked out
    // once per bone from the skin (the middle of the box around the vertices that follow the head bone, in the bone's own space); each frame it is
    // placed with the bone's matrix from the last draw (character-look.js leaves the drawn offsets there). Hits are still
    // decided as before (the locked one is always hit). Falls back to the box when the body was not drawn lately
    // (the root's drawn place is not where the zombie stands) or has no head bone. `?srHead=box` = before.
    const centres = new WeakMap(), hc = new V(), rootAt = new V();
    function skullLocal(rootObj, bone) {
      if (centres.has(bone)) return centres.get(bone);
      let n = 0; const lo = new V(Infinity, Infinity, Infinity), hi = new V(-Infinity, -Infinity, -Infinity), v = new V();
      rootObj.traverse(o => {
        if (!o.isSkinnedMesh || o.userData?.skyInkHull || o.userData?.dogInk) return;
        const bi = o.skeleton?.bones?.indexOf(bone) ?? -1; if (bi < 0 || !o.skeleton.boneInverses?.[bi]) return;
        const g = o.geometry, pos = g?.attributes?.position, si = g?.attributes?.skinIndex, sw = g?.attributes?.skinWeight; if (!pos || !si || !sw) return;
        const M = o.skeleton.boneInverses[bi].clone().multiply(o.bindMatrix);
        for (let i = 0; i < pos.count; i++) {
          const w = (si.getX(i) === bi ? sw.getX(i) : 0) + (si.getY(i) === bi ? sw.getY(i) : 0) + (si.getZ(i) === bi ? sw.getZ(i) : 0) + (si.getW(i) === bi ? sw.getW(i) : 0);
          if (w < .5) continue;
          v.fromBufferAttribute(pos, i).applyMatrix4(M); lo.min(v); hi.max(v); n++;
        }
      });
      const out = n >= 8 ? lo.add(hi).multiplyScalar(.5) : null;   // the middle of the box (the mean sits low: the face and jaw have more vertices)
      centres.set(bone, out); return out;
    }
    function headBone(e) {
      if (e.dog) return e.dogBody?.bones?.head || null;
      const body = e.m; if (!body?.root) return null;
      if (body.skySrHead === undefined) { body.skySrHead = null; body.root.traverse(n => { if (!body.skySrHead && n.isBone && /(HumanHead|mixamorig:?Head)$/.test(n.name)) body.skySrHead = n; }); }
      return body.skySrHead;
    }
    function drawnHead(e) {
      if (!OPT.drawnHead || e.dead) return null;
      const rootObj = e.m?.root, bone = headBone(e); if (!rootObj || !bone || !rootObj.visible) return null;
      rootAt.setFromMatrixPosition(rootObj.matrixWorld);
      if (Math.hypot(rootAt.x - e.pos.x, rootAt.z - e.pos.z) > .8 || Math.abs(rootAt.y - e.pos.y) > 1.2) return null;   // not drawn here lately
      const local = skullLocal(e.dog ? e.dogBody?.body || rootObj : rootObj, bone); if (!local) return null;   // the dog's wrapper does not let traverse in
      hc.copy(local).applyMatrix4(bone.matrixWorld);
      const top = bodyTop(e) + .4;
      if (Math.hypot(hc.x - e.pos.x, hc.z - e.pos.z) > 1.3 || hc.y - e.pos.y < .1 || hc.y - e.pos.y > top) return null;
      return { x: hc.x, y: hc.y, z: hc.z };
    }
    let headDrawn = false;
    const headAt = e => { const p = drawnHead(e); headDrawn = !!p; return p || headPoint(e, dogScale()); };
    const aimAt = e => { const p = headAt(e); return new V(p.x, p.y, p.z); };
    const list = () => candidates(Jt, eye(eyePos), clear, SNIPER.range, dogScale(), OPT.drawnHead ? headAt : null);
    const look = p => { eye(eyePos); const dx = p.x - eyePos.x, dy = p.y - eyePos.y, dz = p.z - eyePos.z;
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; };
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const bodyParts = () => {
      if (!runner && !held) sky.ue.traverse(o => { if (o.name === 'Unity challenge human') runner = o; else if (o.name === 'Unity human held weapon') held = o; });
      return [runner, held];
    };
    // Written only when it changes (no per-frame DOM writes: AGENTS.md 8).
    let lastReport = '';
    const report = (extra = {}) => { const text = JSON.stringify({ state, target: target ? Jt.indexOf(target.enemy) : -1,
      ammo: Et.ammo, catchable: !!(target && catchable(target.enemy)), ...stats, ...extra });
      if (text !== lastReport) { lastReport = text; document.body.dataset.skySniper = text; } };
    const flags = {};
    const flag = (el, name, on) => { const key = (el.id || 'html') + name; if (flags[key] === on) return; flags[key] = on; el.classList.toggle(name, on); };

    function enter() {
      if (state !== 'off' || !holding() || !playing()) return false;
      if (sky.gunBlockReason?.()) return false;
      if (!c.onGround || c.state !== 'normal' || c.doorAction || root.skyAutoDodge?.active || root.skyBite?.locked) return false;
      if (Et.ammo <= 0) { Tt.empty?.(); return false; }
      state = 'in'; t = 0; queued = -1; lostT = 0; switchT = 0; mouseAcc = 0; runner = held = null; bodyParts();
      c.vel.x = 0; c.vel.z = 0;
      fromPos.copy(Se.position); fromFov = Se.fov;
      const dir = tmp.set(0, 0, -1).applyQuaternion(Se.quaternion);
      view = { yaw: Math.atan2(-dir.x, -dir.z), pitch: Math.asin(Math.max(-1, Math.min(1, dir.y))) };
      const all = list();
      target = OPT.near ? nearFirst(all, eyePos, view) : pickTarget(all, eyePos, view);
      swing = { yaw: view.yaw, pitch: view.pitch, t: 0, len: OPT.scopeIn };
      if (OPT.near && target && Math.hypot(target.point.x - eyePos.x, target.point.z - eyePos.z) <= SNIPER.near) stats.nearPicks++;
      slowT = 0;
      stats.scopes++;
      flag(html, 'sniper-scope', true);
      scopeSound();
      report();
      return true;
    }
    function leave(cancelled) {
      if (state === 'off') return;
      if (cancelled && state !== 'after') stats.cancelled++;
      state = 'off'; target = null; swing = null; queued = -1; appliedK = 1; sfxStop();
      flag(html, 'sniper-scope', false); flag(html, 'sniper-danger', false);
      scope.style.opacity = '0'; flag(frame, 'locked', false); flag(frame, 'drop', false);
      Se.fov = fromFov; Se.updateProjectionMatrix();
      // The chase camera turns from here: the runner faces where the scope looked.
      c.yaw = view.yaw; c.pitch = Math.max(-.6, Math.min(.6, view.pitch * .5));
      report({ left: cancelled ? 'cancel' : 'shot' });
    }
    function fire() {
      if (state !== 'on' || Et.ammo <= 0) return;
      Et.ammo--; stats.shots++;
      eye(eyePos);
      const dir = new V(-Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), -Math.cos(view.yaw) * Math.cos(view.pitch));
      let head = null, hitEnemy = null;
      if (target && alive(target.enemy)) {
        const e = target.enemy, p = aimAt(e), d = p.distanceTo(eyePos);
        if (clear(eyePos, p, d)) { hitEnemy = e; head = p; dir.copy(p).sub(eyePos).normalize(); stats[headDrawn ? 'drawnHeads' : 'boxHeads']++; }
      }
      if (OPT.slow && !sfx) sfxStart(true);   // the shot is always shown slow: be in slow sound before the gun sounds
      shoot(dir, hitEnemy, head, .35);
      state = 'after'; t = 0;
      flag(frame, 'locked', false); flag(frame, 'drop', false);
      report({ fired: true });
    }
    // 12/12 snap shot (本人「警戒位置にゾンビがいる場合はスコープ覗かずに射撃される仕様に」): a chaser within 5 m on the runner's
    // floor band, any direction: no scope, no slow, no standing still; one round to its head. Returns true when the press is used.
    let snapT = 0;
    function snap() {
      if (!OPT.snap || !holding() || !playing() || sky.gunBlockReason?.()) return false;
      if (c.doorAction || root.skyAutoDodge?.active || root.skyBite?.locked) return false;
      if (snapT > 0) return true;                 // 0.8 s after a snap shot every press is swallowed (no scoping in on the follow-through)
      const pick = snapPick(list(), c.pos);
      if (!pick) return false;
      if (Et.ammo <= 0) { Tt.empty?.(); return true; }
      Et.ammo--; stats.shots++; stats.snaps++;
      eye(eyePos);
      const e = pick.enemy, head = aimAt(e), dir = head.clone().sub(eyePos).normalize();
      stats[headDrawn ? 'drawnHeads' : 'boxHeads']++;
      shoot(dir, e, head, .25);
      snapT = SNIPER.snapCD;
      report({ snapped: true });
      return true;
    }
    // One round from the eye along dir: the locked one (`first`, at its head) and, from 12/13, everyone else on the line up to
    // the wall (pierceList: past the locked one 4 more, a boss stops it). `?srPierce=0`: only the locked one, as before.
    function shoot(dir, first, head, shake) {
      const wall = sky.raycast(eyePos.x, eyePos.y, eyePos.z, dir.x, dir.y, dir.z, SNIPER.range), maxT = wall ? wall.t : SNIPER.range;
      const tFirst = head ? head.distanceTo(eyePos) : 0;
      const hits = OPT.pierce ? pierceList(Jt, eyePos, dir, maxT, first, tFirst) : Object.assign(first ? [{ enemy: first, t: tFirst, forced: true }] : [], { stopped: !!first });
      const last = hits[hits.length - 1];
      // The tracer runs on through to the wall; it ends in a body only when that body took the round (a boss, or the last one allowed).
      const end = hits.stopped ? (last.forced ? head.clone() : eyePos.clone().addScaledVector(dir, last.t)) : eyePos.clone().addScaledVector(dir, maxT);
      if (!hits.length) stats.missed++;
      Tt.hg();
      try { root.skyHumanView?.noteShot?.(); } catch {}
      const muzzle = eyePos.clone().addScaledVector(dir, .6).add(new V(0, -.12, 0));
      try { root.__gunFx?.shot(muzzle, end, { n: 'SR', cone: 0 }, dir); } catch {}
      try { root.skyReplay?.recordShot?.(muzzle, end, INDEX); } catch {}
      c.shake = Math.max(c.shake || 0, shake);
      let flew = null;
      hits.forEach((h, i) => {
        const point = h.forced ? head : eyePos.clone().addScaledVector(dir, h.t);
        const atHead = h.forced || (h.enemy.dog ? h.y > .5 : h.y > 1.4);
        if (i > 0) stats.pierced++;
        if (hit(h.enemy, dir, point, atHead, h.forced || i === 0 ? SNIPER.knock : SNIPER.pierceKnock, i === 0)) flew = h.enemy;
      });
      if (flew) sweepFrom(flew, dir);
    }
    // What the round does to one body. Returns true when it died (and flies).
    function hit(e, dir, point, atHead = true, knock = SNIPER.knock, sound = true) {
      const h = Math.hypot(dir.x, dir.z) || 1, hx = dir.x / h, hz = dir.z / h;
      const { damage, stun, push, kill } = damageFor(e);
      e.gunT = z.t;
      e.hurt(damage, hx, hz, stun, push);
      if (kill) {
        if (!e.dead && typeof e.die === 'function') e.die(false);
        e.vel.x = hx * knock; e.vel.z = hz * knock; e.vel.y = Math.max(e.vel.y || 0, SNIPER.lift);
        if (e.dead) stats.kills++;
      } else stats.bossHits++;
      if (atHead) stats.heads++;
      try { root.__gunFx?.hit(atHead, point, e, dir); } catch {}
      if (sound) Tt.hit?.();
      return !!(kill && e.dead);
    }
    // Sweep: the flying body (the last one the round went through) pushes the ones behind it, when it gets there.
    function sweepFrom(e, dir) {
      const h = Math.hypot(dir.x, dir.z) || 1, hx = dir.x / h, hz = dir.z / h;
      const startP = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
      let length = SNIPER.sweepLength;
      const wall = sky.raycast(e.pos.x, e.pos.y + 1, e.pos.z, hx, 0, hz, length);
      if (wall) length = Math.max(0, wall.t);
      for (const s of sweepTargets(Jt, e, startP, { x: hx, z: hz }, length))
        pending.push({ enemy: s.enemy, at: z.t + Math.max(0, s.along) / SNIPER.knock, hx, hz });
    }
    function scopeSound() {
      const ctx = sky.Ut?.ctx, master = sky.Ut?.master; if (!ctx || !master) return;
      try { // a short mechanical click: two filtered noise ticks (synthesized, no file)
        for (const [at, f] of [[0, 2400], [.07, 1500]]) {
          const n = ctx.createBuffer(1, ctx.sampleRate * .03 | 0, ctx.sampleRate), d = n.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * .18));
          const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
          s.buffer = n; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 2.5; g.gain.value = .28;
          s.connect(b); b.connect(g); g.connect(master); s.start(ctx.currentTime + at);
        }
      } catch {}
    }

    // ---- bullet-time sound (12/12) ----
    // The world goes through the dodge show's muffle (skyDodgeShow.bus(): master -> low-pass + wobble), our own voices go to its
    // dry input (not muffled). Without the dodge show (?dodgeShow=0) the voices play on the master and nothing is muffled.
    const SFX = { cutoff: 900, wet: .55, world: .6, into: .15, back: .3, beat: .9 };
    let sfx = null, noise = null;
    const noiseOf = ctx => { if (!noise || noise.sampleRate !== ctx.sampleRate) { noise = ctx.createBuffer(1, ctx.sampleRate * 1.2 | 0, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noise; };
    function audio() {
      const ctx = sky.Ut?.ctx, master = sky.Ut?.master;
      if (!OPT.sfx || !ctx || !master || ctx.state !== 'running') return null;
      let bus = null; try { bus = root.skyDodgeShow?.bus?.() || null; } catch {}
      return { ctx, master, bus, out: bus ? bus.dry : master };
    }
    const env = (g, at, peak, attack, len) => { g.setValueAtTime(1e-4, at); g.exponentialRampToValueAtTime(peak, at + attack); g.exponentialRampToValueAtTime(1e-4, at + len); };
    function whoosh(a, at, from, to, len, peak, q = 2.2) {
      const n = a.ctx.createBufferSource(), bp = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
      n.buffer = noiseOf(a.ctx); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(from, at); bp.frequency.exponentialRampToValueAtTime(to, at + len);
      env(g.gain, at, peak, Math.min(.08, len * .3), len); n.connect(bp); bp.connect(g); g.connect(a.out); n.start(at); n.stop(at + len + .03);
    }
    function thump(a, at, peak) {
      const o = a.ctx.createOscillator(), g = a.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(62, at); o.frequency.exponentialRampToValueAtTime(36, at + .15);
      env(g.gain, at, peak, .012, .17); o.connect(g); g.connect(a.out); o.start(at); o.stop(at + .22);
    }
    // Into slow time. `light`: already in the middle of something (slow again for the shot): no falling sweep.
    function sfxStart(light) {
      const a = audio(); if (!a || sfx) return;
      const { ctx, bus } = a, t = ctx.currentTime;
      sfx = { a, beatAt: t + .35, drones: [] };
      try {
        if (bus) {
          bus.dry.gain.setValueAtTime(a.master.gain.value, t);
          const f = bus.lp.frequency; f.cancelScheduledValues(t); f.setValueAtTime(Math.max(200, f.value), t); f.exponentialRampToValueAtTime(SFX.cutoff, t + SFX.into);
          bus.wet.gain.cancelScheduledValues(t); bus.wet.gain.setValueAtTime(bus.wet.gain.value, t); bus.wet.gain.linearRampToValueAtTime(SFX.wet, t + SFX.into + .05);
          bus.world.gain.cancelScheduledValues(t); bus.world.gain.setValueAtTime(bus.world.gain.value, t); bus.world.gain.linearRampToValueAtTime(SFX.world, t + SFX.into + .05);
        }
        if (!light) whoosh(a, t, 3200, 240, .45, .14);
        // Falling saws that settle into a low hum while the world is slow.
        for (const det of [-9, 11]) {
          const o = ctx.createOscillator(), lo = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = 'sawtooth'; o.detune.value = det; o.frequency.setValueAtTime(light ? 60 : 196, t); o.frequency.exponentialRampToValueAtTime(46, t + (light ? .1 : .5));
          lo.type = 'lowpass'; lo.Q.value = 4; lo.frequency.setValueAtTime(light ? 400 : 1800, t); lo.frequency.exponentialRampToValueAtTime(220, t + .5);
          g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(.075, t + .05); g.gain.exponentialRampToValueAtTime(.03, t + .7);
          o.connect(lo); lo.connect(g); g.connect(a.out); o.start(t); sfx.drones.push({ o, g });
        }
        stats.sfx = (stats.sfx || 0) + 1;
      } catch {}
    }
    // Back to speed: the muffle opens, the hum fades, a rising sweep.
    function sfxStop() {
      if (!sfx) return;
      const { a, drones } = sfx; sfx = null;
      try {
        const { ctx, bus } = a, t = ctx.currentTime, end = t + SFX.back;
        if (bus) {
          const f = bus.lp.frequency; f.cancelScheduledValues(t); f.setValueAtTime(Math.max(200, f.value), t); f.exponentialRampToValueAtTime(20000, end);
          bus.wet.gain.cancelScheduledValues(t); bus.wet.gain.setValueAtTime(bus.wet.gain.value, t); bus.wet.gain.linearRampToValueAtTime(0, end);
          bus.world.gain.cancelScheduledValues(t); bus.world.gain.setValueAtTime(bus.world.gain.value, t); bus.world.gain.linearRampToValueAtTime(1, end);
        }
        for (const { o, g } of drones) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(1e-4, g.gain.value), t); g.gain.exponentialRampToValueAtTime(1e-4, t + .2); o.stop(t + .25); }
        whoosh(a, t, 350, 2600, SFX.back + .06, .12, 1.2);
        const o = ctx.createOscillator(), lo = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(330, end);
        lo.type = 'lowpass'; lo.frequency.value = 1400; env(g.gain, t, .08, SFX.back * .6, SFX.back + .04);
        o.connect(lo); lo.connect(g); g.connect(a.out); o.start(t); o.stop(end + .08);
      } catch {}
    }
    // Each frame while slow: a heartbeat every 0.9 s (real).
    function sfxFrame() {
      if (!sfx) return;
      const t = sfx.a.ctx.currentTime;
      if (t >= sfx.beatAt - .06) { try { thump(sfx.a, sfx.beatAt - .12, .18); thump(sfx.a, sfx.beatAt, .24); } catch {} sfx.beatAt += SFX.beat; }
    }
    // The shot in slow time (enhancements.js playSniper asks): lower, slower, not muffled; plus the round cutting the air.
    function shotSound() {
      if (!OPT.slow || !sfx) return null;
      const a = sfx.a;
      try { const t = a.ctx.currentTime; whoosh(a, t + .02, 2400, 420, .75, .2, 5); thump(a, t, .3); } catch {}
      return { rate: .62, out: a.out, gain: .85 };
    }

    // ---- input ----
    const basePress = port.trigger, baseAllow = port.allowBaseTrigger;
    port.allowBaseTrigger = w => (w | 0) === INDEX ? false : baseAllow ? baseAllow(w) : true;
    port.trigger = pressed => {
      if ((U.weapon | 0) !== INDEX) return basePress?.(pressed);
      Et.trigger = 0; Et.held = false;
      if (!pressed || !playing()) return;
      if (state === 'off') { if (!snap()) enter(); }
      else if (state === 'in') queued = t;
      else if (state === 'on') fire();
    };
    const switchTo = side => {
      if (state !== 'on' && state !== 'in' || switchT > 0) return;
      const next = switchTarget(list(), eyePos, target, side);
      if (next) { target = next; swing = { yaw: view.yaw, pitch: view.pitch, t: 0, len: SNIPER.swing }; switchT = SNIPER.switchCD; lostT = 0; report({ switched: side }); }
    };
    // Skills, hook, slide and the like: leave the scope, and let the press do its own thing.
    const LEAVE_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyB', 'KeyC', 'ShiftLeft', 'ShiftRight', 'Space']);
    document.addEventListener('keydown', e => { if (state !== 'off' && state !== 'after' && LEAVE_KEYS.has(e.code)) leave(true); }, true);
    document.addEventListener('pointerdown', e => {
      if (state !== 'off' && state !== 'after' && e.target?.closest?.('.player-skill,#tFlash,#tDecoy,#tRescue,#tJumpGun,#hookMark,#tSlide,#tJump,#blastMark')) leave(true);
    }, true);
    document.addEventListener('keydown', e => {
      if (state === 'off' || e.repeat) return;
      if (e.code === 'KeyZ') { e.preventDefault(); switchTo(-1); } else if (e.code === 'KeyX') { e.preventDefault(); switchTo(1); }
    }, true);
    document.addEventListener('mousemove', e => {
      if (state === 'off' || !document.pointerLockElement) return;
      const dx = e.movementX || 0;
      if (!target) { view.yaw -= dx * .0016; view.pitch = Math.max(-1.2, Math.min(1.2, view.pitch - (e.movementY || 0) * .0016)); return; }
      const now = performance.now() / 1000;
      if (now - mouseT > SNIPER.mouseWindow || Math.sign(dx) !== Math.sign(mouseAcc)) mouseAcc = 0;
      mouseT = now; mouseAcc += dx;
      if (Math.abs(mouseAcc) >= SNIPER.mouseSwitch) { switchTo(Math.sign(mouseAcc)); mouseAcc = 0; }
    });
    const swipe = new Map();
    addEventListener('touchstart', e => {
      if (state === 'off') return;
      for (const p of e.changedTouches) if (p.clientX > innerWidth / 2 && !e.target?.closest?.('button,.tb,#stick')) swipe.set(p.identifier, { x: p.clientX, y: p.clientY, used: false });
    }, { passive: true, capture: true });
    addEventListener('touchmove', e => {
      if (state === 'off') return;
      for (const p of e.changedTouches) {
        const s = swipe.get(p.identifier); if (!s) continue;
        const dx = p.clientX - s.x;
        if (!target) { view.yaw -= (p.clientX - s.x) * .004; view.pitch = Math.max(-1.2, Math.min(1.2, view.pitch - (p.clientY - s.y) * .004)); s.x = p.clientX; s.y = p.clientY; continue; }
        if (!s.used && Math.abs(dx) >= SNIPER.swipe) { s.used = true; switchTo(Math.sign(dx)); }
      }
    }, { passive: true, capture: true });
    for (const type of ['touchend', 'touchcancel']) addEventListener(type, e => { for (const p of e.changedTouches) swipe.delete(p.identifier); }, { passive: true, capture: true });

    // ---- per frame ----
    const moving = () => {
      const k = sky.keys || {}, s = sky.inputState;
      if (k.KeyW || k.KeyA || k.KeyS || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight) return true;
      return !!(s?.on && Math.hypot(s.x, s.y) > SNIPER.stick);
    };
    const mustLeave = () => !holding() || !playing() || !c.onGround || c.state !== 'normal' || c.doorAction ||
      c.jumpBuf > 0 || moving() || Et.ammo < 0 || !!root.skyAutoDodge?.active || !!root.skyBite?.locked ||
      !!c.swingFlight || (c.life !== undefined && lifeAtEnter !== undefined && c.life < lifeAtEnter);
    let lifeAtEnter;
    function step(dt) {
      // run reset / menu
      if (z.t + .05 < lastClock || sky.modeRef() === 'menu') { pending = []; if (state !== 'off') leave(false); }
      lastClock = z.t;
      if (holding()) { Et.reserve = 0; }
      flag(html, 'sniper-hold', holding() && state === 'off' && playing());
      // sweep pushes land when the body gets there
      if (pending.length && playing()) pending = pending.filter(p => {
        if (z.t < p.at) return true;
        if (alive(p.enemy)) { p.enemy.hurt(0, p.hx, p.hz, SNIPER.sweepStun, SNIPER.sweepKnock); stats.swept++; }
        return false;
      });
      hintFrame();
      snapT = Math.max(0, snapT - dt);
      if (state === 'off') { lifeAtEnter = c.life; return; }
      if (sky.modeRef() === 'pause') return;
      if (state !== 'after' && mustLeave()) { leave(true); return; }
      // Our own timers run in real seconds: take our slow-down back out of the game's dt.
      dt = dt / (appliedK > .05 ? appliedK : 1);
      if (OPT.guard) {
        const g = guard(Jt, c.pos, target?.enemy, state === 'in' || state === 'on');
        flag(html, 'sniper-danger', g.warn && state !== 'after');
        if (g.leave) { if (state !== 'after') stats.guarded++; leave(true); report({ left: 'near' }); return; }
      }
      t += dt; switchT = Math.max(0, switchT - dt);
      c.vel.x = 0; c.vel.z = 0;
      // keep the target honest: alive and in sight, else look again after lostSight
      if (target) {
        const e = target.enemy;
        if (!alive(e)) target = null;
        else {
          eye(eyePos); const p = aimAt(e), d = p.distanceTo(eyePos);
          target.point = p; target.distance = d;
          if (d > SNIPER.range || !clear(eyePos, p, d)) { lostT += dt; if (lostT >= SNIPER.lostSight) target = null; } else lostT = 0;
        }
        if (!target && state !== 'after') { target = pickTarget(list(), eyePos, view); lostT = 0; if (target) swing = { yaw: view.yaw, pitch: view.pitch, t: 0, len: SNIPER.swing }; }
      }
      if (target && state !== 'after') {
        const want = look(target.point);
        if (!OPT.lock) { const k = 1 - Math.exp(-SNIPER.turnRate * dt); view.yaw += wrap(want.yaw - view.yaw) * k; view.pitch += (want.pitch - view.pitch) * k; }
        else if (swing) {   // swing over (smooth step), then hold the head in the middle of the cross every frame
          swing.t += dt; const u = Math.min(1, swing.t / Math.max(.01, swing.len)), k = u * u * (3 - 2 * u);
          view.yaw = swing.yaw + wrap(want.yaw - swing.yaw) * k; view.pitch = swing.pitch + (want.pitch - swing.pitch) * k;
          if (u >= 1) swing = null;
        } else { view.yaw = want.yaw; view.pitch = want.pitch; }
      }
      if (state === 'in' && t >= OPT.scopeIn) { state = 'on'; t = 0; if (queued >= 0) { queued = -1; fire(); } }
      else if (state === 'after' && t >= SNIPER.after) { leave(false); return; }
      flag(frame, 'locked', !!target && state === 'on');
      flag(frame, 'drop', !!target && catchable(target.enemy));
      report();
    }
    // Camera: after the human view has placed the chase camera, move it to the eye (blended over scopeIn).
    function camera() {
      if (state === 'off' || sky.modeRef() === 'menu') return;
      const k = state === 'in' ? Math.min(1, t / OPT.scopeIn) : 1, s = k * k * (3 - 2 * k);
      eye(eyePos);
      const dir = tmp.set(-Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), -Math.cos(view.yaw) * Math.cos(view.pitch));
      const at = eyePos.clone().addScaledVector(dir, .3);
      Se.position.lerpVectors(fromPos, at, s);
      Se.rotation.set(view.pitch, view.yaw, 0);
      Se.fov = fromFov + (SNIPER.fov - fromFov) * s; Se.updateProjectionMatrix(); Se.updateMatrixWorld();
      c.yaw = view.yaw; c.pitch = view.pitch;
      const op = s >= 1 ? '1' : s.toFixed(2); if (scope.style.opacity !== op) scope.style.opacity = op;
      if (s > .6) for (const o of bodyParts()) if (o) o.visible = false;
    }
    // World speed while scoped (the page loop calls this with the real dt, before the frame runs).
    sniperScale = realDt => {
      if (!OPT.slow || state === 'off' || !playing()) { appliedK = 1; sfxStop(); return 1; }
      const d = Math.min(.05, Math.max(0, +realDt || 0));
      slowT += d;
      appliedK = slowAt(slowT, state === 'after');
      stats.slowReal += d * (1 - appliedK);
      if (appliedK < .98) { if (!sfx) sfxStart(state === 'after' || slowT > SNIPER.slowIn * 3); sfxFrame(); }
      else if (sfx && slowT > SNIPER.slowIn) sfxStop();
      return appliedK;
    };
    // Hook into the frame: the game calls skyHumanView.update after its own camera (bd), then renders.
    const baseUpdate = hv.update;
    let lastNow = performance.now();
    hv.update = function (dt, ...rest) {
      const r = baseUpdate.call(this, dt, ...rest);
      const now = performance.now(), d = Number.isFinite(dt) && dt > 0 ? dt : Math.min(.05, (now - lastNow) / 1000);
      lastNow = now;
      try { step(Math.min(.1, d)); camera(); } catch (err) { console.warn('sniper', err); }
      return r;
    };

    // First two times the SR is in hand: one line above the fire button.
    const HINT_KEY = 'gunrun-sniper-hint-v1';
    let hintShown = (() => { try { return +localStorage.getItem(HINT_KEY) || 0; } catch { return 0; } })(), hintOn = false, hintT = 0, hintSince = -1;
    // Above the ammo box (next to the fire button on a phone), or above the skill row on a PC.
    function placeHint() {
      const ammo = document.getElementById('ammoBox')?.getBoundingClientRect();
      if (html.classList.contains('touch') && ammo?.width) {
        hint.style.left = 'auto'; hint.style.transform = 'none';
        hint.style.right = Math.max(8, innerWidth - ammo.right) + 'px'; hint.style.bottom = (innerHeight - ammo.top + 8) + 'px';
      } else { hint.style.right = 'auto'; hint.style.left = '50%'; hint.style.transform = 'translateX(-50%)'; hint.style.bottom = '24%'; }
    }
    function hintFrame() {
      const want = holding() && playing() && state === 'off' && stats.scopes === 0 && hintShown < 2;
      if (want && !hintOn) { placeHint(); hintOn = true; hintSince = z.t; hintShown++; try { localStorage.setItem(HINT_KEY, String(hintShown)); } catch {} }
      if (hintOn && (!want || z.t - hintSince > 6)) { hintOn = false; hint.hidden = true; return; }
      if (hintOn) { const label = root.skyI18n?.tr?.('押す：覗く → もう一度：撃つ') || '押す：覗く → もう一度：撃つ'; if (hint.textContent !== label) hint.textContent = label; hint.hidden = false; }
    }

    // Record: diagnostics.gun.sniper (and stats.sniper on the live game).
    const probe = root.skyTelemetryProbe;
    if (probe && typeof probe.snapshot === 'function' && !probe.__sniper) {
      const base = probe.snapshot.bind(probe);
      probe.snapshot = tt => { const s = base(tt); if (s && typeof s === 'object') { if (s.gun && typeof s.gun === 'object') s.gun = { ...s.gun, sniper: { ...stats } }; else s.sniper = { ...stats }; } return s; };
      probe.__sniper = true;
    }
    const resetStats = () => { for (const k of Object.keys(stats)) stats[k] = 0; };
    document.getElementById('bStart')?.addEventListener('click', resetStats);
    // Getters stay live (Object.assign would copy them once as plain values).
    root.skySniper = Object.assign({
      get state() { return state; }, get target() { return target?.enemy || null; }, headOf: e => drawnHead(e), stats, enter, leave, fire, switchTo,
      resetStats, step, camera, shotSound, options: OPT, get sfxOn() { return !!sfx; }, get slowT() { return slowT; }, get appliedK() { return appliedK; },
    }, pure);
    // Pages played with a non-default sniper rule (or every crate an SR) keep their records out of the ranking.
    const tuned = ['srSlow', 'srGuard', 'srNear', 'srQuick', 'srSnap', 'srHead', 'srLock', 'srPierce'].some(k => params.has(k)) || params.get('sniper') === 'all';
    const guardRecords = () => {
      const rec = root.skyRunRecording;
      if (!rec?.submit) { setTimeout(guardRecords, 200); return; }
      const submit = rec.submit;
      rec.submit = (record, ...rest) => submit({ ...record, channel: 'dev' }, ...rest);
      html.dataset.skySniperRecords = 'dev';
    };
    if (tuned) guardRecords();
    report();
  }
})(typeof window !== 'undefined' ? window : globalThis);

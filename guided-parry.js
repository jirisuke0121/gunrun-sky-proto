// 入門の「かわし」の段（12/11、docs/GUIDED_PARRY_2026-12-11.md）。本人「チュートリアルで、交わす瞬間の解説した方がいいのでは。
// 赤になったタイミングでジャンプを押すように促して、障害物に着地してもらう体験を促したい」。
//
// ジャンプ弾の後の長い屋上（x 214〜245）で：木箱 2 つの間のマークに立つ → 前から追手が 1 体来る → 合図（parry.js）が
// オレンジ → 赤。赤になった瞬間に画面を止めて「赤。今、ジャンプ！」（guided-coach.js の一時停止。押すと再開）→ 本番と同じ
// 赤の蹴り（auto-dodge.js の groundKickPlan）で追手を蹴ってどかし、木箱の上へ着地したら次の段へ。
//   - 判定・蹴り・スローは本番と同じ物を使う（この段のために判定を甘くしない）。止めるのは「赤が出た瞬間」の 1 回だけで、
//     押す前に止まるので、押すのは本人。
//   - 外れは作らない（同日、本人「外すパターンなんてないよ。赤の時にジャンプを押させるように、画面止めればいい」）：追手が来てから
//     赤で止まるまでは、ジャンプを押しても捨てる（guided-world.js。parry.js より先に受ける＝判定にも数えない）、移動の入力は 0
//     （guided-intro.js の holdParry）。マークから 2.2 m 以内のどこで止まっても、赤の蹴りは木箱へ届く（17 点で確かめた）。
//     下の「外れ」（噛まれた・オレンジ・合図の前・木箱から遠い）の処理は、万一のときの直し方として残す（今の作りでは起きない）。
//   - この段の間は自動の射撃・ナイフを止める（近づいた追手を刺すと構えが消える）。銃も持たない（腕を下ろした姿勢）。
//   - かわした後の追手は起き上がって追ってくる（「先の屋上へ」「緊急退避」の間。噛まない）。夜の段で広場の角へ置き直す。
// 記録は送らない（入門は記録しない）。
export const GUIDED_PARRY = Object.freeze({
  engage: 2.2,   // マークからこの距離（m）以内に立つと追手が来る（離れている間は、追手は持ち場で待つ）
  ahead: 2.5,    // 追手が人よりこの距離（m）以上前にいるときだけ来る
  start: 1.1,    // 構えに入る距離（エンジンの touching(1.1) と同じ）
  windup: .3,    // 構えの長さ（エンジンと同じ）
  rest: 1.4,     // 噛んだ後、次に構えるまで（s）
  keep: 2.2,     // かわした後に追ってくる追手が、人へ詰める距離の下限（m）
  speed: .8,     // 追手の速さの倍率（最初の 1 回を見て押せるように、少しゆっくり）
  missFor: 3.2,  // 直し方の言葉を出しておく秒数
});

export function createGuidedParry({ game, sky, practice, course }) {
  const c = game.P, cfg = course.parry;
  let active = false, follow = false, engaged = false, chaser = null, base = null, miss = null, missAt = -9, bites = 0, misses = 0, kicked = false;
  const P = () => window.skyParry, A = () => window.skyAutoDodge;
  const stat = () => ({ ...(P()?.stats || {}) });
  const now = () => game.GAME.t;
  const flat = (a, b) => Math.hypot(a.x - b[0], a.z - b[2]);
  const crates = () => sky.jn.filter(b => b.practice === 'parry-crate');
  const onCrate = () => c.onGround && c.state === 'normal' && crates().some(b => Math.abs(c.pos.y - b.maxY) < .08 &&
    c.pos.x >= b.minX - c.r && c.pos.x <= b.maxX + c.r && c.pos.z >= b.minZ - c.r && c.pos.z <= b.maxZ + c.r);
  // 外れたら、次の構えで判定が待ち（合わせた後の 3 s・空振りの 1.2 s）に当たらないよう、押した時刻と待ちを忘れる（判定そのものは同じ）。
  function note(kind) { miss = kind; missAt = now(); misses++; retreat = true; P()?.forget?.(); }
  function place(e) {
    e.pos.fromArray(cfg.chaser); e.m.root.position.copy(e.pos); e.vel.set(0, 0, 0); e.hp = 1e6; e.practiceFloor = cfg.chaser[1];
    e.spawnT = 0; e.rise = e.act = e.fall = null; e.stun = 0; e.atkT = 0; e.atkCD = 0; e.dead = e.remove = false; e.m.root.visible = true;
    e.flank = e.dropper = e.stalker = false; e.speedMul = GUIDED_PARRY.speed; e.sideT = 0; e.guard = 0; e.navT = 0; e.onGround = true;
    e.yaw = Math.atan2(cfg.chaser[0] - cfg.stand[0], cfg.chaser[2] - cfg.stand[2]);
  }
  // 段に入った（または、やり直しで場面を作り直した）。targets：practice の練習相手（1 体だけ使う）。
  function enter(targets) {
    active = true; follow = false; engaged = false; kicked = false; miss = null; missAt = -9; mode = 'wait'; retreat = false;
    chaser = targets[0];
    targets.forEach((e, i) => { if (i === 0) place(e); else { e.dead = e.remove = true; e.m.root.visible = false; } });
    base = stat(); lastStats = null;
    sky.U.autoFire = false; sky.U.gunOn = false;   // 自動の射撃・ナイフを止める（構えを消さない）
    P()?.forget?.();                                 // 前の段の押した時刻・待ちを忘れる
  }
  // 段を出た。かわせていれば、追手は「先の屋上へ」「緊急退避」の間も追ってくる（噛まない）。
  function leave(done) {
    active = false; engaged = false; follow = !!done && !!chaser && !chaser.dead;
    sky.U.autoFire = true; sky.U.gunOn = true;
  }
  // 夜の段など、練習相手を置き直すとき。
  function release() { active = false; follow = false; engaged = false; }
  // 合図の段（parry.js）。赤・オレンジ・null。赤は「画面に赤が描かれてから」（合図の絵はエンジンの更新の始めに描くので、
  // 判定の時計より 1 コマ遅れる。止めた画面がオレンジのまま「赤。今」と言わない）。
  const drawn = () => ['parrySense', 'parryMark', 'parryCue'].map(id => document.getElementById(id)).find(e => e && !e.hidden);
  const tier = () => { const t = P()?.tier || null; return t === 'red' && !drawn()?.classList.contains('red') ? 'orange' : t; };
  function done() {
    const s = stat();
    return active && kicked && onCrate() && (s.redUp || 0) > (base?.redUp || 0);
  }
  // 追手の段取り：wait（持ち場で待つ）→ come（マークに立ったら来て、1.1 m で構える）→ 外れたら、よろけが終わってから
  // back（持ち場へ歩いて戻る。人がマークに立てば、その場から come）。瞬間移動はしない。
  let mode = 'wait';
  const face = (e, x, z) => { if (Math.hypot(x, z) > .05) e.yaw = Math.atan2(-x, -z); };
  function still(e, dt, vx = 0, vz = 0) {   // 重力と床だけ（エンジンの追跡を使わない）
    e.vel.x = vx; e.vel.z = vz; e.vel.y -= sky.U.gravity * dt; e.pos.addScaledVector(e.vel, dt);
    const floor = e.practiceFloor ?? cfg.chaser[1];
    if (e.pos.y < floor) { e.pos.y = floor; e.vel.y = 0; e.onGround = true; }
    e.atkT = 0; e.stun = Math.max(0, (e.stun || 0) - dt);
    e.m.root.position.copy(e.pos); e.anim(dt);
  }
  // 練習相手を 1 フレーム動かす（practice.js の tick が呼ぶ）。
  function drive(e, dt) {
    if (e !== chaser || e.dead) return false;
    if (follow) {   // かわした後：追うだけ（噛まない。keep m より近くへは詰めない＝人の体を押して止めない。落ちたら消す）
      const fx = c.pos.x - e.pos.x, fz = c.pos.z - e.pos.z;
      if (e.stun > 0 || e.fall || e.rise || e.act || Math.hypot(fx, fz) > GUIDED_PARRY.keep || Math.abs(c.pos.y - e.pos.y) > 1.2) { e.atkT = 0; e.atkCD = 999; e.update(dt); }
      else { still(e, dt); face(e, fx, fz); }
      if (e.pos.y < (e.practiceFloor ?? 8) - 3) { e.dead = e.remove = true; e.m.root.visible = false; follow = false; }
      return true;
    }
    if (!active) return false;
    const dx = c.pos.x - e.pos.x, dz = c.pos.z - e.pos.z, d = Math.hypot(dx, dz), dy = Math.abs(c.pos.y - e.pos.y);
    const near = flat(c.pos, cfg.stand) < GUIDED_PARRY.engage && Math.abs(c.pos.y - cfg.stand[1]) < .3;
    const busy = e.atkT > 0 || e.stun > 0 || e.act || e.fall || e.rise || A()?.flying;
    // 来るのは前（東）から：人より ahead m 以上前にいるときだけ（すれ違いざまに構えない＝蹴る向きがいつも木箱の側）
    const ahead = (e.pos.x - c.pos.x) * Math.sign(cfg.chaser[0] - cfg.stand[0]) >= GUIDED_PARRY.ahead;
    if (mode !== 'come' && near && ahead && !(e.stun > 0) && !e.fall && !e.rise) mode = 'come';
    engaged = mode === 'come';
    if (mode === 'wait') { still(e, dt); face(e, dx, dz); return true; }
    if (mode === 'back') {
      if (e.stun > 0 || e.fall || e.rise) { e.atkT = 0; e.update(dt); return true; }   // よろけ・起き上がりはエンジンのまま
      const bx = cfg.chaser[0] - e.pos.x, bz = cfg.chaser[2] - e.pos.z, bd = Math.hypot(bx, bz);
      if (bd < .3) { mode = 'wait'; still(e, dt); face(e, dx, dz); return true; }
      const v = Math.min(2.2, bd / Math.max(dt, 1e-3));
      still(e, dt, bx / bd * v, bz / bd * v); face(e, bx, bz);
      return true;
    }
    // come：構えはエンジンと同じ（1.1 m で 0.3 s 構えて噛む）。エンジンの攻撃は無敵で起きないので、ここで構えを入れて、エンジンに数えさせる。
    const was = e.atkT > 0;
    if (!busy && !(e.atkCD > 0) && !e.biteHold && d < GUIDED_PARRY.start && dy < 1.2) e.atkT = GUIDED_PARRY.windup;
    e.update(dt);
    if (was && !(e.atkT > 0) && !(e.stun > 0)) {   // 構えが終わって、かわされていない＝噛まれた（入門では痛くない）
      bites++; e.atkCD = GUIDED_PARRY.rest; note('bite');
    }
    // 外れた後は、よろけが終わってから持ち場へ戻る（人がマークにいれば、そのまま次の構え）
    if (retreat && !(e.stun > 0) && !(e.atkT > 0) && !A()?.flying && c.onGround) { retreat = false; if (!near) mode = 'back'; }
    return true;
  }
  let retreat = false;
  let lastStats = null, crateAt = -1;
  // かわしの結果を見る（毎フレーム。drive の後）。
  function watch() {
    if (!active) return;
    const s = stat(), prev = lastStats || base || {};
    lastStats = s;
    if ((s.redUp || 0) > (prev.redUp || 0)) { kicked = true; miss = null; return; }
    if ((s.orange || 0) > (prev.orange || 0)) note('orange');
    else if ((s.red || 0) > (prev.red || 0)) note('floor');   // 赤で合わせたが、木箱へ届かなかった（木箱から遠い）
    else if (engaged && ((s.whiffs || 0) > (prev.whiffs || 0) || (s.timing || 0) > (prev.timing || 0))) note('early');   // 合図の前・合図を見る前の押し
    if (kicked && !A()?.flying && c.onGround && !onCrate()) kicked = false;
  }
  return {
    GUIDED_PARRY, enter, leave, release, drive, watch, done, tier, onCrate,
    get active() { return active; }, get following() { return follow; }, get engaged() { return engaged; }, get chaser() { return chaser; },
    // 木箱の上にいる秒数（ゲームの時計。降りると 0）。次の段で「ジャンプで降りる」を出すのに使う（縁では歩きが止まる）。
    get crateFor() { if (!onCrate()) { crateAt = -1; return 0; } if (crateAt < 0) crateAt = now(); return now() - crateAt; },
    get kicked() { return kicked; }, get flying() { return !!A()?.flying; }, get mode() { return mode; },
    // 直し方の言葉（missFor 秒だけ）：bite（押さなかった）／orange（早い）／early（合図の前）／floor（木箱から遠い）
    get miss() { return miss && now() - missAt < GUIDED_PARRY.missFor ? miss : null; },
    get bites() { return bites; }, get misses() { return misses; },
  };
}

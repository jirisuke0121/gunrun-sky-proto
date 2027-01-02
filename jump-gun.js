import { playGearSound } from './gear-audio.js?v=20261026-gear-polish-v1';
import { bindSkillPress } from './player-skills.js?v=20261113-viewport-v1';
export const JUMP_GUN = Object.freeze({ up: 20, push: 10, maxUp: 24, maxPush: 14 });

export function migrateJumpGunSettings(settings, storage) {
  let changed = false;
  if (!storage.getItem('gunrun-jumpgun-power-20261026')) {
    if (settings.jumpGunUp === 11.2) { settings.jumpGunUp = JUMP_GUN.up; changed = true; }
    if (settings.jumpGunPush === 8) { settings.jumpGunPush = JUMP_GUN.push; changed = true; }
    storage.setItem('gunrun-jumpgun-power-20261026', '1');
  }
  // Upgrade the previous default once, including players already migrated above.
  if (!storage.getItem('gunrun-jumpgun-power-20261027-v2')) {
    if (settings.jumpGunUp === 16) { settings.jumpGunUp = JUMP_GUN.up; changed = true; }
    storage.setItem('gunrun-jumpgun-power-20261027-v2', '1');
  }
  return changed;
}

// 12/22 着地点を選んで飛ぶ（docs/ROOF_SLIDE_2026-12-22.md の 3 章）。Y8 の記録では、撃った約 22 回のうち 8〜9 回が町の外へ落ちていた：
// 上へ 20・前へ 10 m/s 足すので約 28 m 先まで飛ぶのに、どこへ着くか分からなかった。拾った時点で、向いている方の着ける床に金の印を出し、撃つとそこへ飛ぶ。
// 上への速さ（順位の固定設定）は同じ。前への速さだけを、その床に着く値（今までの上限 14 m/s 以下）にする。12/23 から既定は切（`?jumpAim=1` で入れる）。
export const JUMP_AIM = Object.freeze({ min: 7, max: 27, cone: .9, wide: 1.6, natural: 20, speed: 14, tries: 40, keep: .5 });
export function launchTo(from, to, up, gravity) {
  const root = up * up - 2 * gravity * (to.y - from.y); if (!(root > 0)) return null;
  const T = (up + Math.sqrt(root)) / gravity, d = Math.hypot(to.x - from.x, to.z - from.z);
  return { T, speed: d / T, d };
}

// 12/23 町の外へ落ちない（docs/JUMP_KEEP_2026-12-23.md）。着く所は選ばない・印も出さない：向けた方へ飛ぶのは同じで、そのままだと町の外へ落ちるときだけ、
// 前への速さを「町の床に着く一番速い値」まで縮める。空中で入れた向きが町の外へ出る分は効かない（町へ戻る向き・町の中で曲がるのは自由）。
// 先読みは本編の空中の動き（重力・入力の加速・壁に当たった後の滑り落ち）と同じ式。上への速さは変えない。入門・練習場では働かない。`?jumpKeep=0` で前（RULE）。
export const JUMP_KEEP = Object.freeze({ step: 1 / 120, group: 4, seconds: 4.5, scan: .5, plain: .02, lip: .1, firm: .21, steady: .25, inset: .45, below: .6, again: .1, touch: .25, snap: .45, turns: 8, gone: .12 });

// Store the pickup separately; draw its movement weapon only for the launch.
// The directly selected legacy weapon still rearms on landing.
export function createJumpGun(game) {
  const { c, U, Et, z, ue, Geom } = game;
  try { if (migrateJumpGunSettings(U, localStorage)) { game.Ua(); game.nl(); } } catch {}
  const { Vector3, Mesh, Torus, Basic } = Geom;
  const material = new Basic({ color:0x7ceaff, transparent:true, opacity:0, depthWrite:false });
  const aimOn = /[?&]jumpAim=1(?:&|$)/.test(location.search); // 12/23 本人「不要」。試すときだけ ?jumpAim=1
  let aim = null, aimAt = -1, flight = null;
  // 緊急退避の印（free-hook.js）と同じ見せ方：物の向こうでも見える・金色（JUMP の色）。
  const mark = new Geom.Group(), markMat = new Basic({ color:0xffc568, transparent:true, opacity:.95, depthTest:false, depthWrite:false, fog:false, toneMapped:false });
  const markRing = new Mesh(new Torus(.95,.07,4,32),markMat), beam = new Mesh(new Geom.Box(.09,3.4,.09),markMat);
  mark.name='Jump charge landing';markRing.rotation.x=Math.PI/2;beam.position.y=1.8;markRing.renderOrder=beam.renderOrder=20;mark.add(markRing,beam);mark.visible=false;ue.add(mark);
  const ring = new Mesh(new Torus(.20,.025,6,24),material);
  ring.rotation.x=-Math.PI/2;ring.visible=false;ue.add(ring);
  const pulsePoint=new Vector3();
  let spent=false,launchTime=-1,lastClock=0,ringLife=0;
  let carried=false, savedWeapon=null, returnAt=0, drawnAt=0;
  const button=document.createElement('button');
  button.id='tJumpGun';button.type='button';button.className='player-skill';button.hidden=true;
  button.setAttribute('aria-label','ジャンプ弾を使う');
  button.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="m8 15 8-9 8 9M16 6v19M7 25h18"/></svg><span class="skill-value">1</span><span class="skill-name">ジャンプ弾 <kbd>4</kbd></span>';
  const quantity=button.querySelector('.skill-value');let controlState='';
  const fireLabel=document.getElementById('tFire').textContent;
  const upSpeed=()=>Number.isFinite(U.jumpGunUp)?Math.max(4,Math.min(JUMP_GUN.maxUp,U.jumpGunUp)):JUMP_GUN.up;
  // 弧の途中で体がどこにも当たらないか（1/30 s おき。着く直前だけ足元の床を避ける）。
  function arcClear(to,shot,up) {
    const g=U.gravity,p=c.pos;
    for(let t=1/30;t<shot.T;t+=1/30){const k=t/shot.T,y=p.y+up*t-.5*g*t*t;
      if(!game.oe(p.x+(to.x-p.x)*k,(t>shot.T-.12?Math.max(y,to.y):y)+.05,p.z+(to.z-p.z)*k,c.r||.3,1.7))return false;}
    return true;
  }
  // 着く床を選ぶ：向いている方（狭い扇 → 広い扇 → 町の縁で外を向いているときだけ後ろ）で、足場の中ほど（縁でない）・追手から離れた・遠いか高い所。前に選んだ所がまだ良ければ変えない（印がちらつかない）。
  function chooseLanding() {
    const nodes=window.__game?.NAV?.nodes,interior=window.skyRescue?.interior;if(!nodes||!aimOn)return null;
    const p=c.pos,up=upSpeed(),moving=Math.hypot(c.vel.x,c.vel.z)>2,look=window.skyFollowCamera?.view?.yaw,yaw=moving?Math.atan2(-c.vel.x,-c.vel.z):Number.isFinite(look)?look:c.yaw;
    const enemies=(game.Jt||[]).filter(n=>!n.dead&&!n.remove),list=[];
    for(let id=0;id<nodes.length;id++){const n=nodes[id],dx=n.x-p.x,dz=n.z-p.z,d=Math.hypot(dx,dz);
      if(d<JUMP_AIM.min||d>JUMP_AIM.max||n.y<p.y-7||n.y>p.y+8.4||(interior&&!interior[id]))continue;
      const off=Math.abs(Math.atan2(Math.sin(Math.atan2(-dx,-dz)-yaw),Math.cos(Math.atan2(-dx,-dz)-yaw)));
      const shot=launchTo(p,n,up,U.gravity);if(!shot||shot.speed>JUMP_AIM.speed)continue;
      let gap=14;for(const e of enemies)if(Math.abs(e.pos.y-n.y)<3)gap=Math.min(gap,Math.hypot(e.pos.x-n.x,e.pos.z-n.z));
      const same=aim&&Math.hypot(aim.x-n.x,aim.y-n.y,aim.z-n.z)<.1;
      list.push({n,shot,score:(off>JUMP_AIM.cone?-14:0)-(off>JUMP_AIM.wide?30:0)-off*7-Math.abs(d-JUMP_AIM.natural)*.35+(n.y-p.y)*.6+Math.min(gap,10)*.7+(gap<4?-9:0)+(same?3:0)});}
    list.sort((a,b)=>b.score-a.score);
    let last=null,tries=0,best=null;for(const q of list){if(best&&q.score<best.score)break;if(last&&Math.hypot(q.n.x-last.x,q.n.z-last.z)<1.2)continue;last=q.n;
      if(arcClear(q.n,q.shot,up)){const hit={x:q.n.x,y:q.n.y,z:q.n.z,T:q.shot.T,speed:q.shot.speed};
        // 今の目の高さから見えている床を先に（見えない所しか無ければ、一番良い所へ）
        const ex=p.x,ey=p.y+1.9,ez=p.z,vx=hit.x-ex,vy=hit.y+.5-ey,vz=hit.z-ez,L=Math.hypot(vx,vy,vz);if(!game.raycast(ex,ey,ez,vx/L,vy/L,vz/L,L-.4))return hit;
        if(!best){best={hit,score:q.score-7};tries=Math.max(tries,JUMP_AIM.tries-7);}}if(++tries>=JUMP_AIM.tries)break;}
    return best?.hit||null;
  }
  // 飛んでいる間：何も入れないか、撃ったときのまま・だいたい着く方へ入れている間は、その床に着く速さを保つ。入れる向きを変えたら手を離す（自分で進路を変える）。
  // edge-assist.js の空中の処理から毎歩呼ばれる。
  function steerFlight(inputX,inputZ,magnitude,cap,dt) {
    pressing=magnitude>0;forward=pressing&&-inputX*Math.sin(c.yaw)-inputZ*Math.cos(c.yaw)>.1;held=[pressing?inputX:0,pressing?inputZ:0,cap>0?cap:U.sprintSpeed];if(!flight)watchJump();if(!flight)return keepInTown(inputX,inputZ,magnitude,cap,dt);
    if(c.onGround||c.state!=='normal'||z.t<flight.t0-.01||z.t>flight.t0+4){flight=null;return false;}
    const dx=flight.to.x-c.pos.x,dz=flight.to.z-c.pos.z,d=Math.hypot(dx,dz);
    if(magnitude>.2&&!flight.input)flight.input=z.t-flight.t0<.2?[inputX,inputZ]:[dx/(d||1),dz/(d||1)];
    if(magnitude>.2&&d>.6&&(inputX*dx+inputZ*dz)/d<JUMP_AIM.keep&&inputX*flight.input[0]+inputZ*flight.input[1]<JUMP_AIM.keep){flight=null;return false;}
    const root=c.vel.y*c.vel.y+2*U.gravity*(c.pos.y-flight.to.y);if(root<=0){flight=null;return false;}
    const left=(c.vel.y+Math.sqrt(root))/U.gravity;if(left<.03)return true;
    const speed=Math.min(JUMP_AIM.speed,d/left);if(d>1e-3){c.vel.x=dx/d*speed;c.vel.z=dz/d*speed;}
    return true;
  }
  const keepOn = !/[?&]jumpKeep=0(?:&|$)/.test(location.search);
  let keep = null, lowest = null;
  const townFloor = () => {
    if (lowest === null) { lowest = Infinity; for (const n of window.__game?.NAV?.nodes || []) if (n.y < lowest) lowest = n.y; if (!Number.isFinite(lowest)) { lowest = null; return 0; } }
    return lowest;
  };
  // よじ登れるか（本編の jc と同じ見方）：前へ倒していて、体の向きの 0.52・0.82 m 先に、手の届く高さの、上の空いた段がある。
  // 12/24 までは「当たった壁が低ければ登れる」と数えていて、横向きに壁をこすりながら落ちる跳びを「助かる」と見ていた（イージーの補助だけが使う）。
  let forward = false, pressing = false, held = [0, 0, 6];
  function mantles(x, y, q) {
    if (!forward) return false; const fx = facing ? facing[0] : -Math.sin(c.yaw), fz = facing ? facing[1] : -Math.cos(c.yaw), low = townFloor() - JUMP_KEEP.below;
    for (const a of [.52, .82]) { const px = x + fx * a, pz = q + fz * a; let top = -Infinity;
      for (const b of boxes) if (b.type !== 'rail' && px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && b.maxY > y + .3 && b.maxY <= y + U.mantleReach && b.maxY > top) top = b.maxY;
      if (top > low && game.oe(px, top + .02, pz, .05, .9)) return true; }
    return false;
  }
  // 空中の入力の加速（本編と同じ式。1 歩ぶん）。
  function push(vx, vz, ix, iz, cap, dt) {
    const p = Math.hypot(vx, vz), v = Math.max(cap, p), w = Math.min(U.airAccel * dt, Math.max(0, v - (vx * ix + vz * iz))); vx += ix * w; vz += iz * w;
    const now = Math.hypot(vx, vz); return now > v ? [vx * v / now, vz * v / now] : [vx, vz];
  }
  // いまの体の位置から、速さ (vx, vz) で入力 (ix, iz) を入れ続けたとき、町の床に着くか。
  // lip＝足場の角から体がどれだけ内側に入れば「着く」と数えるか（角にかすっただけの着地は、わずかなずれで外れるので数えない）。
  // moving＝この 1 歩の入力と重力が、もう速さに入っている（飛んでいる間、edge-assist.js から呼ばれるとき）。
  // 動かし方は本編の 1 歩（index.html の Dn・D_）と同じ：上下 → x → z の順に動かし、当たった箱の面へぴったり押し出す。片方の向きだけ当たったら、角を 5〜16 cm よけて
  // 通り抜ける。12/24 までは 1/30 秒おき・当たったら手前で止めるだけで、壁ぎわの着く所が 10〜20 cm ずれ、「角をよけて床の外へ出る」動きも知らなかった。
  const boxes = [];
  // fine＝壁走りの後の守り（guard）：縁に手が掛かるかを 1/120 秒おきに見て、1 コマ（1/60 秒）以上続くときだけ数える（1/30 秒おきでは、速い落ち方で縁をつかむ飛びを見落とした）。
  //   空中の処理の途中で聞くので、この 1 歩の重力は、もう速さに入っている（moving）。
  function lands(vx, vz, lip, ix = 0, iz = 0, cap = 0, moving = !!keep?.fine, pass = keep?.pass, fine = keep?.fine) {
    // ふつうのジャンプ（イージーの補助）：鉄棒・綱・壁走りの壁・よじ登れる縁に届くなら、落ちるとは数えない
    const r = c.r || .32, h = c.h || 1.75, dt = JUMP_KEEP.step, e = 1e-4, span = dt * JUMP_KEEP.group, bottom = townFloor() - JUMP_KEEP.below;
    let x = c.pos.x, y = c.pos.y, q = c.pos.z, vy = c.vel.y, grip = 0; const rise = window.skyCornerSlip?.rise, UP = .45;   // 段の上では、宙でも歩いて上がれる段に引っかからない（corner-slip.js の hop と同じ）
    const over = (b, rr) => x - rr < b.maxX && x + rr > b.minX && y < b.maxY && y + h > b.minY && q - rr < b.maxZ && q + rr > b.minZ;
    const free = (px, pz) => { for (const b of boxes) if (px - r < b.maxX && px + r > b.minX && y + .03 < b.maxY && y + h - .01 > b.minY && pz - r < b.maxZ && pz + r > b.minZ) return false; return true; };
    for (let n = 0, end = Math.round(JUMP_KEEP.seconds / dt); n < end; n++) {
      if (n % JUMP_KEEP.group === 0) {
        if (y < bottom) return false;
        if (pass?.(x, y, q, vx, vz, vy, pressing, (c.airT || 0) + n * dt)) return true;
        const mx = r + Math.abs(vx) * span + .5, mz = r + Math.abs(vz) * span + .5, low = y - Math.max(0, -vy) * span - (rise ? UP : .3), high = y + h + Math.max(0, vy) * span + .1 + (rise ? UP : 0); boxes.length = 0;   // この 4 歩で触れるかもしれない箱だけ
        for (const b of game.near(x - mx, q - mz, x + mx, q + mz)) if (!b.off && b.minX < x + mx && b.maxX > x - mx && b.minZ < q + mz && b.maxZ > q - mz && b.minY < high && b.maxY > low) boxes.push(b);
        if (pass && !fine && mantles(x, y, q)) return true;
      }
      if (fine && (grip = mantles(x, y, q) ? grip + 1 : 0) > 2) return true;
      if (n || !moving) { if (ix || iz) [vx, vz] = push(vx, vz, ix, iz, cap, dt); vy = Math.max(vy - U.gravity * dt, -40); }
      let step = 0; if (rise) { let top = -Infinity; for (const b of boxes) if (b.maxY <= y + .002 && b.maxY > top && x + r > b.minX && x - r < b.maxX && q + r > b.minZ && q - r < b.maxZ) top = b.maxY; step = rise(top, y, vy * dt); }
      const up = b => { const l = b.maxY - y; if (!(step > 0 && l > 0 && l <= step)) return false; const t = b.maxY + e; for (const o of boxes) if (x - r < o.maxX && x + r > o.minX && t < o.maxY && t + h > o.minY && q - r < o.maxZ && q + r > o.minZ) return false; y = t; return true; };
      y += vy * dt;
      const down = vy < 0; let floor = false; for (const b of boxes) if (over(b, r)) { if (down) { y = b.maxY + e; floor = true; } else { y = b.minY - h - e; vy = 0; } }
      const tx = vx * dt, tz = vz * dt; let hx = null, hz = null;
      if (tx) { x += tx; for (const b of boxes) if (over(b, r) && !up(b)) { x = tx > 0 ? b.minX - r - e : b.maxX + r + e; hx = b; } }
      if (tz) { q += tz; for (const b of boxes) if (over(b, r) && !up(b)) { q = tz > 0 ? b.minZ - r - e : b.maxZ + r + e; hz = b; } }
      if (hx || hz) {
        const side = hz && !hx && Math.abs(tz) > Math.abs(tx) * 1.5, front = hx && !hz && Math.abs(tx) > Math.abs(tz) * 1.5, sx = front ? Math.sign(tx) * .08 : 0, sz = side ? Math.sign(tz) * .08 : 0;
        if (side || front) for (const o of [.05, -.05, .1, -.1, .16, -.16]) { const nx = x + (side ? o : 0), nz = q + (front ? o : 0); if (free(nx, nz) && free(nx + sx, nz + sz)) { x = nx; q = nz; hx = hz = null; break; } }
        if (hx) vx = 0; if (hz) vz = 0;
      }
      if (!floor) continue;
      // 着いた。ただし、着いた歩で隣の高い段に当たると、角よけで床から外れることがある（階段の横の端など）：そのときは、そこからまた落ちる。
      // 45 cm 下までに次の床があれば、本編は次の歩でそこへ吸い付く（坂・階段を降りる処理）ので、着いたと数える。
      let on = false, firm = false; const under = (b, rr) => x - rr < b.maxX && x + rr > b.minX && q - rr < b.maxZ && q + rr > b.minZ;
      for (const b of boxes) if (b.maxY <= y && b.maxY > y - JUMP_KEEP.snap && under(b, r)) { on = true; if (b.maxY > bottom && under(b, r - lip)) firm = true; }
      if (on) { landedAt = y; return firm; } vy = 0;
    }
    return false;
  }
  // いま入れている向きのまま飛んで、町の床に着くか・自分で助かる物に届くか（wall-catch.js が、壁を蹴った瞬間・壁の横を飛んでいる間に聞く）。
  // 壁を蹴る・フックの綱が外れるのは、空中の処理（steerFlight）より前なので、上の held は前に宙にいたときの入力のまま。いまの入力は、本編の 1 歩の始めに input() で受け取っておく。
  const now = { x: 0, z: 0, on: false };
  const jumps = () => window.__game?.stats?.jumps || 0;
  function input(ix, iz, magnitude) {
    now.on = magnitude > 0; now.x = now.on ? ix : 0; now.z = now.on ? iz : 0;
    // 壁走りの後の守り（guard）は、その 1 回の飛びだけ：着いた・つかまった・跳び直した（走るだけの跳びも）・別の動き（鉄棒・綱・技。その間はここへ来ない）に替わったら終わり。
    // 前は空中の処理（keepInTown）でだけ終わらせていて、フック・鉄棒・早押しの跳びの後まで残り、関係のない次の飛びを止めたり曲げたりしていた（12/29 の見直し：ハードで 1,848 回中 117 回）。
    if (keep?.fine) { if (c.onGround || c.state !== 'normal' || c.swingFlight || jumps() !== keep.jumps || z.t - keep.seen > JUMP_KEEP.gone) keep = null; else keep.seen = z.t; }
  }
  let facing = null, landedAt = null;   // landedAt：先読みが着いた床の高さ
  function reaches(vx, vz, pass, dir = null, lip = JUMP_KEEP.lip, fine = false) {   // dir：いま倒している向きの代わりに、この向きへ倒し続けたら
    if (!game.near) return true; const was = [pressing, forward]; facing = dir; pressing = now.on || !!dir; forward = !!dir || pressing && -now.x * Math.sin(c.yaw) - now.z * Math.cos(c.yaw) > .1;
    const ok = lands(vx, vz, lip, dir ? dir[0] : now.x, dir ? dir[1] : now.z, held[2], fine, pass, fine); facing = null; [pressing, forward] = was; return ok;
  }
  // 同じ向きのまま、町の床に着く一番速い値（無ければ null）。
  function shorten(vx, vz, moving = !!keep?.fine) {
    const v = Math.hypot(vx, vz); if (v < 1e-3) return null;
    for (const lip of keep?.pass ? [JUMP_KEEP.inset, JUMP_KEEP.lip] : [JUMP_KEEP.inset, JUMP_KEEP.steady, JUMP_KEEP.lip]) {
      for (let s = v - JUMP_KEEP.scan; s > 0; s -= JUMP_KEEP.scan) if (lands(vx / v * s, vz / v * s, lip, 0, 0, 0, moving)) return [vx / v * s, vz / v * s];
      if (lands(0, 0, lip, 0, 0, 0, moving)) return [0, 0];
    }
    return null;
  }
  function startKeep() {
    keep = null; if (!keepOn || aimOn || window.skyGuidedMode || window.skyPracticeMode || !game.near) return;
    keep = { t0: z.t, vx: c.vel.x, vz: c.vel.z, ix: 0, iz: 0, next: 0, ok: true, trimmed: false };
    if (lands(c.vel.x, c.vel.z, JUMP_KEEP.plain)) return;
    const to = shorten(c.vel.x, c.vel.z); if (!to) return;
    c.vel.x = keep.vx = to[0]; c.vel.z = keep.vz = to[1]; keep.trimmed = true;
  }
  // ふつうのジャンプでも町の外へ落ちない（12/23、イージーの補助。easy-help.js の keep、docs/EASY_HELP_2026-12-23.md）。跳んだ瞬間に 1 回だけ：
  // そのままだと町の外へ落ちるなら、まず同じ速さで少しだけ向きを寄せて着ける床を探し、無ければ縮める（どこにも無ければその場に降りる）。
  let jumpsSeen = 0;
  function watchJump() {
    const n = window.__game?.stats?.jumps || 0, fresh = n > jumpsSeen; jumpsSeen = n;
    if (keep?.pass && (window.skyAutoDodge?.flying || window.skyBite?.locked)) keep = null;
    const help = window.skyEasyHelp; if (!fresh || !help?.keepOn?.() || c.onGround || c.state !== 'normal' || !(c.vel.y > U.jumpVel * .5) || window.skyAutoDodge?.flying || window.skyGapAuto?.flying /* 走るだけの跳びは、着く所を決めてから跳んでいる */ || !game.near) return;
    hold(help, help.grabs);
  }
  function hold(help, pass, fine = false) {
    keep = { t0: z.t, vx: c.vel.x, vz: c.vel.z, ix: 0, iz: 0, next: 0, ok: true, trimmed: false, pass, fine, jumps: jumps(), seen: z.t };
    const v = Math.hypot(c.vel.x, c.vel.z);
    if (lands(c.vel.x, c.vel.z, JUMP_KEEP.plain)) return;
    let to = null;
    if (v > 2) for (const deg of help.TURNS) { const a = deg * Math.PI / 180, x = c.vel.x * Math.cos(a) - c.vel.z * Math.sin(a), y = c.vel.x * Math.sin(a) + c.vel.z * Math.cos(a); if (lands(x, y, JUMP_KEEP.steady)) { to = [x, y]; break; } }
    const kind = to ? 'turn' : 'short'; to ||= shorten(c.vel.x, c.vel.z);
    if (!to) { const bx = c.lastGround.x - c.pos.x, bz = c.lastGround.z - c.pos.z, b = Math.hypot(bx, bz) || 1; for (const s of [1, 2, 3]) if (lands(bx / b * s, bz / b * s, JUMP_KEEP.lip)) { to = [bx / b * s, bz / b * s]; break; } }   // もう縁の外で押したとき：踏み切った床へ戻る
    if (!to) return;
    c.vel.x = keep.vx = to[0]; c.vel.z = keep.vz = to[1]; keep.trimmed = true; help.kept?.(kind); return kind;
  }
  // 壁走りの後の飛び（wall-catch.js の ⑤）：難易度を問わず、この 1 回の飛びだけ、ふつうのジャンプの補助と同じ守りを始める。直したら 'turn'／'short'。
  function guard(pass) {
    const help = window.skyEasyHelp; if (!keepOn || keep || flight || !help?.TURNS || !game.near) return;
    const ok = reaches(c.vel.x, c.vel.z, pass, null, JUMP_KEEP.plain, true); if (!ok) return hold(help, pass, true);
    keep = { t0: z.t, vx: c.vel.x, vz: c.vel.z, ix: 0, iz: 0, next: 0, ok, trimmed: false, pass, fine: true, jumps: jumps(), seen: z.t };   // いまの入力のままで着く：何も変えない（途中で入れる向きが変わったときだけ守る）
  }
  // 飛んでいる間、edge-assist.js の空中の処理から毎歩（入力の加速の後・移動の前）呼ばれる。直したランでは true（着地の補助は重ねない）。
  function keepInTown(inputX, inputZ, magnitude, cap, dt) {
    if (!keep) return false;
    const pass = keep.pass, wall = c.state === 'wallrun';
    if (c.state !== 'normal' && (pass || !wall) || z.t < keep.t0 - .01 || z.t > keep.t0 + 6) { keep = null; return false; }
    if (c.onGround || wall) {
      // 足が着いたら終わり。ただし、角をかすめて滑り落ちた・壁走りが切れただけなら、まだ同じ飛びの続き（12/24：前は一瞬触れただけで守りが切れ、そのまま町の外へ落ちた）。
      if (pass || c.onGround && (keep.touch = (keep.touch || 0) + dt) > JUMP_KEEP.touch) keep = null; else { keep.ok = false; keep.off = true; keep.turn = null; }
      return false;
    }
    if (keep.off) { if (c.vel.y > U.jumpVel * .6) { keep = null; return false; } keep.off = false; keep.vx = c.vel.x; keep.vz = c.vel.z; }   // 自分で跳び直したら終わり（壁走りが切れたときの上向き 3.4 m/s は、跳び直しに数えない）
    const held = magnitude > 0, ix = held ? inputX : 0, iz = held ? inputZ : 0, limit = cap > 0 ? cap : U.sprintSpeed, change = U.airAccel * dt;
    const jolt = Math.hypot(c.vel.x - keep.vx, c.vel.z - keep.vz) > change * 1.3 + .05; // 壁に当たった・別の仕掛けで速さが変わった
    const same = !jolt && z.t < keep.next && ix * keep.ix + iz * keep.iz > .999 * (held ? 1 : 0) && held === !!(keep.ix || keep.iz);
    if (keep.ok && same) { keep.vx = c.vel.x; keep.vz = c.vel.z; return keep.trimmed; }
    const bx = jolt ? c.vel.x : keep.vx, bz = jolt ? c.vel.z : keep.vz, set = v => { c.vel.x = v[0]; c.vel.z = v[1]; keep.trimmed = true; };
    if (keep.lost && same) { if (held && !pass) set([bx, bz]); keep.vx = c.vel.x; keep.vz = c.vel.z; return keep.trimmed; }   // 着ける所が見つからなかった：0.1 秒おきに探し直す（毎歩探すと、落ちる間ずっと重い）
    const ahead = (vx, vz, lip, dx = 0, dz = 0) => lands(vx, vz, lip, dx, dz, limit, true), { plain, lip, firm, steady } = JUMP_KEEP;
    // いまの入力のままで着くか。一度直した飛びと、向きを入れている間は、体が 25 cm 以上内側に入る床だけを数える
    // （角に浅く掛かると、着いた所の段差で体が最大 16 cm 横へよけて落ちる。立っているには 6 cm 要る）。
    keep.next = z.t + JUMP_KEEP.again; keep.ix = ix; keep.iz = iz; keep.lost = false; keep.ok = ahead(c.vel.x, c.vel.z, !pass && (held || keep.trimmed) ? steady : plain, ix, iz);
    if (keep.ok) keep.turn = held && !pass ? [ix, iz] : null;   // 「この向きを続ければ着く」を覚えておく（次に入れた向きが外へ出るときは、これを続ければ着ける）
    else {
      const coast = by => (held || !pass) && ahead(bx, bz, by) ? [bx, bz] : null;   // 町の外へ出る分の入力だけ効かせない
      const go = (dx, dz, by) => { const v = push(bx, bz, dx, dz, limit, dt); if (!ahead(v[0], v[1], by, dx, dz)) return null; if (!pass) keep.turn = [dx, dz]; return v; };
      // 人の空中の操作と同じ強さで、町へ戻れる向きへ寄せる（8 方向。いまの動きと逆の向きから）
      const seek = by => { for (let k = 0; k < JUMP_KEEP.turns; k++) { const a = Math.atan2(-bz, -bx) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2 * Math.PI / JUMP_KEEP.turns, v = go(Math.cos(a), Math.sin(a), by); if (v) return v; } return null; };
      const again = by => keep.turn && go(...keep.turn, by);   // 覚えている向きを続ける（毎歩選び直すと「寄せる」と「縮める」を行き来して、どちらの床にも届かなかった）
      const v = pass ? coast(plain) || seek(steady) || shorten(bx, bz, true)   // イージーの補助は 12/23 に測った順番のまま
        : coast(firm) || again(firm) || seek(steady) || shorten(bx, bz, true) || coast(lip) || again(lip) || seek(lip) || coast(plain) || again(plain) || seek(plain);   // 余裕の大きい床から順に
      if (v) set(v); else { keep.lost = true; if (!pass && held && !ahead(c.vel.x, c.vel.z, plain, ix, iz)) set([bx, bz]); }   // 着ける所がもう無い：せめて、外へ向かう入力で町から離れない（ぎりぎりでも町へ戻れる入力は効かせる）
    }
    keep.vx = c.vel.x; keep.vz = c.vel.z;
    return keep.trimmed;
  }
  function stow() {
    const wasDrawn=!!savedWeapon;
    if(savedWeapon && (U.weapon|0)===12) {
      U.gunOn=savedWeapon.gunOn;
      game.equipWeapon(savedWeapon.weapon);
      Object.assign(Et,savedWeapon.state,{fireCD:Math.max(0,savedWeapon.state.fireCD-Math.max(0,z.t-drawnAt)),held:false,trigger:0});
    }
    savedWeapon=null;returnAt=0;
    document.getElementById('tFire').textContent=fireLabel;
    if(wasDrawn)report('stowed');
  }
  function cancelPickup() { carried=false;stow();syncControl(); }
  function grant() {
    if(carried || savedWeapon || game.modeRef()!=='play' || z.over)return false;
    carried=true;spent=false;
    game.rn(window.skyFollowCamera?.touchDevice?'「ジャンプ弾」で高く跳べる':'ジャンプ弾取得！ 4キー・専用ボタンで使う');   // スマホに「4キー」と出していた（2027-01-02）
    report('stored');syncControl();return true;
  }
  const report = (result, extra={}) => {
    document.body.dataset.skyJumpGun=JSON.stringify({result,ready:!spent,carrying:carried,presenting:!!savedWeapon,...extra});
  };
  const canUse=()=>carried && !savedWeapon && !spent && game.modeRef()==='play' && !z.over &&
    !c.doorAction && !['ledge','ladder','swing'].includes(c.state);
  function use() {
    if(!canUse())return false;
    if(!floorPoint()) {game.rn('足元に床がある場所で発射すると大ジャンプ');report('no-floor');return false;}
    const state={};for(const key of ['mag','reloadLen','ammo','reserve','reloadT','autoReload','fireCD'])state[key]=Et[key];
    savedWeapon={weapon:U.weapon|0,gunOn:U.gunOn,state};drawnAt=z.t;
    window.__easyWeaponPort?.cancelTrigger?.();
    U.gunOn=true;game.equipWeapon(12);
    Object.assign(Et,{ammo:1,reloadT:0,autoReload:0,fireCD:0,held:false,trigger:0});
    game.fireWeapon();
    if(!spent) {stow();syncControl();return false;}
    carried=false;returnAt=z.t+.28;syncControl();return true;
  }
  function syncControl() {
    const dock=document.getElementById('skillDock');if(dock && button.parentElement!==dock)dock.append(button);
    const hidden=!(carried || savedWeapon) || game.modeRef()!=='play' || z.over,disabled=!canUse();
    const key=`${hidden}:${disabled}:${carried}`;if(key===controlState)return;controlState=key;
    button.hidden=hidden;button.disabled=disabled;button.classList.toggle('cool',disabled);
    quantity.textContent=carried?'1':'0';
  }
  bindSkillPress(button,canUse,use);
  document.addEventListener('keydown',event=>{
    if(event.code!=='Digit4' || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName) || event.target?.isContentEditable || !canUse())return;
    event.preventDefault();event.stopImmediatePropagation();use();
  },true);
  window.addEventListener('blur',()=>{if(savedWeapon)stow();syncControl();});
  function floorPoint() {
    const hit=game.raycast(c.pos.x,c.pos.y+.25,c.pos.z,0,-1,0,3);
    if(!hit)return null;
    const point=new Vector3(c.pos.x,c.pos.y+.25-hit.t,c.pos.z);
    return Math.abs(point.y-hit.b.maxY)<.045?point:null;
  }
  function reset() {
    cancelPickup();spent=false;launchTime=-1;lastClock=0;aim=flight=keep=null;aimAt=-1;mark.visible=false;ringLife=0;ring.visible=false;
    if(window.__game?.stats)window.__game.stats.jumpGunLaunches=0;
    report('reset');
  }
  function blockShot() {
    if((U.weapon|0)!==12 || !spent)return false;
    Et.fireCD=.18;game.rn('着地するとジャンプガンを再使用できます');
    report('await-landing');return true;
  }
  function fire({origin,direction,raycast,particles,stats}) {
    Et.ammo=Et.mag;Et.autoReload=0;
    // Target the floor beneath the feet independently of camera/muzzle aim.
    const start=new Vector3(c.pos.x,c.pos.y+.25,c.pos.z);
    const hit=raycast(start.x,start.y,start.z,0,-1,0,3);
    const point=hit?start.clone().addScaledVector(new Vector3(0,-1,0),hit.t):null;
    const floor=point && Math.abs(point.y-hit.b.maxY)<.045;
    if(!floor) {
      game.rn('足元に床がある場所で発射すると大ジャンプ');
      report('no-floor');return {handled:true,suppressTracer:true};
    }
    spent=true;launchTime=z.t;
    const up=Number.isFinite(U.jumpGunUp)?Math.max(4,Math.min(JUMP_GUN.maxUp,U.jumpGunUp)):JUMP_GUN.up;
    const push=Number.isFinite(U.jumpGunPush)?Math.max(0,Math.min(JUMP_GUN.maxPush,U.jumpGunPush)):JUMP_GUN.push;
    c.state='normal';c.ledge=null;c.ladder=null;c.wallKey=null;window.skyHookLanding?.cancel?.();   // フックで引かれている途中に撃ったとき、「綱が外れた」と数えて勢いを落とさせない（hook-landing.js）
    c.edgeJump=true;c.onGround=false;c.coyote=0;c.airT=0;c.jumpBuf=0;
    c.vel.y=Math.max(c.vel.y,up);
    const moving=Math.hypot(c.vel.x,c.vel.z);
    const forwardX=moving>.5?c.vel.x/moving:-Math.sin(c.yaw);
    const forwardZ=moving>.5?c.vel.z/moving:-Math.cos(c.yaw);
    c.vel.x+=forwardX*push;c.vel.z+=forwardZ*push;
    const speed=Math.hypot(c.vel.x,c.vel.z);
    if(speed>14){c.vel.x*=14/speed;c.vel.z*=14/speed;}
    const to=window.skyGuidedMode||window.skyPracticeMode?null:(aim=chooseLanding());flight=null;
    if(to){const d=Math.hypot(to.x-c.pos.x,to.z-c.pos.z)||1;c.vel.x=(to.x-c.pos.x)/d*to.speed;c.vel.z=(to.z-c.pos.z)/d*to.speed;c.vel.y=up;flight={to,t0:z.t};stats.jumpGunAimed=(stats.jumpGunAimed||0)+1;}
    else if(aimOn&&!window.skyGuidedMode&&!window.skyPracticeMode){const v=Math.hypot(c.vel.x,c.vel.z);if(v>4){c.vel.x*=4/v;c.vel.z*=4/v;}} // 着ける床が 1 つも無い所では、ほぼ真上へ（自分で降りる所を選ぶ）
    startKeep();
    c.shake=Math.max(c.shake||0,.22);
    pulsePoint.copy(point);pulsePoint.y+=.035;
    ring.position.copy(pulsePoint);ring.scale.setScalar(1);ring.visible=true;ringLife=.42;
    particles(point.x,point.y+.06,point.z,12,'dust',2,.3);
    stats.jumpGunLaunches=(stats.jumpGunLaunches||0)+1;
    if(savedWeapon)carried=false;
    game.rn('反動ジャンプ！ 空中で進路を調整');
    report('launched',{to:to&&[to.x,to.y,to.z],point:point.toArray(),velocity:c.vel.toArray(),life:c.life,up,push});
    return {handled:true,suppressTracer:true};
  }
  function tick(dt) {
    const mode=game.modeRef();
    if(savedWeapon && (mode!=='play' || z.over || z.t>=returnAt))stow();
    if(mode==='menu' || z.over)carried=false;
    if(mode==='menu' || z.t+.05<lastClock){
      spent=false;launchTime=-1;ringLife=0;ring.visible=false;
      if(window.__game?.stats)window.__game.stats.jumpGunLaunches=0;
    }
    lastClock=z.t;
    if(mode==='play' && !z.over) {
      if(spent && z.t-launchTime>.18 && c.onGround && c.vel.y<=.2){spent=false;report('landed');}
      ringLife=Math.max(0,ringLife-dt);
    }
    ring.visible=ringLife>0 && mode!=='menu';
    if(ring.visible){const p=1-ringLife/.42;ring.scale.setScalar(1+p*8);material.opacity=(1-p)*.85;}
    if((U.weapon|0)===12 && mode!=='menu') {
      document.getElementById('hAmmo').textContent=spent?'0':'1';
      document.getElementById('hRes').textContent=spent?'JUMP・着地待ち':'JUMP';
      if(!savedWeapon) {
        document.getElementById('tFire').textContent='跳ぶ';
        document.getElementById('tFire').hidden=false;
      }
    }
    // 着地点の印（拾っている間だけ。0.15 s ごとに選び直す）
    if(aimOn&&carried&&mode==='play'&&!z.over&&!window.skyGuidedMode&&!window.skyPracticeMode){
      if(aimAt<0||z.t-aimAt>.15||z.t<aimAt){aimAt=z.t;aim=c.onGround&&canUse()?chooseLanding():null;
        // 使いどき：着ける床があり、6 m 以内に追手がいる間だけ、ボタンが金色に脈を打つ（言葉は足さない）
        const near=!!aim&&(game.Jt||[]).some(n=>!n.dead&&!n.remove&&Math.abs(n.pos.y-c.pos.y)<2&&Math.hypot(n.pos.x-c.pos.x,n.pos.z-c.pos.z)<6),urge=near?'now':'calm';if(button.dataset.urge!==urge)button.dataset.urge=urge;}
    } else if(!flight){aim=null;aimAt=-1;}
    const spot=flight?.to||(carried?aim:null);if(mark.visible!==!!spot)mark.visible=!!spot;
    if(spot){mark.position.set(spot.x,spot.y+.07,spot.z);const k=1+.14*Math.sin(z.t*6);markRing.scale.set(k,k,1);}
    syncControl();
  }
  return {fire,tick,steerFlight,input,reaches,push,guard,get landedAt(){return landedAt;},chooseLanding,get aim(){return aim;},get flight(){return flight;},get keep(){return keep;},blockShot,reset,grant,use,cancelPickup,get carrying(){return carried;},get presenting(){return !!savedWeapon;},playSound(){ document.body.dataset.skyGunSound='Jump Gun pressure pulse'; return playGearSound(game,'jump'); },get ready(){return !spent;}};
}

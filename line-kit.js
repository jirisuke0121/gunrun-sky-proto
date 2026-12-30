// 東回り（east-line.js、既定。?eastlap=0 で前）と、これから作る道が使う土台（2026-12-30、docs/LAP_LINES_2026-12-30.md）。
//   線を先に決めた技・押しの決まり・縮む輪・外した時・カメラ・追手の出し入れ。決まりは南回り（south-line.js）・お寺の表（temple-front.js）と同じ：
//   輪が出たら押す・早すぎは空振り・押さなければ近くの床に残る。瞬間で決まる技（plan の just）は前後 win 秒、外したら then の技（手前へ転がる）で、転がった後（open）は噛まれる。
//   道ごとの物は def に入れて add する：{ name, MOVES, ORDER, NEXT, plan, CLIP, pose, TOUCH, ORBIT, NEAR, ready, begin, end, touch, frame, reset, away, last }。
//   押さなければ次の技へ進まない（then・calm の先は、床に着く技だけ。bench/route-tricks.test.cjs）。使った技は AGAIN 秒休む。
(root => {
  const PI = Math.PI, TURN = PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], t));
  const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), turn = (a, b, t) => a + near(a, b) * t, flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]), face = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at0: at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const W = -PI / 2, E = PI / 2, N = PI, SOUTH = 0, HIP = .92, REACH = 1.5;
  const JUST = Object.freeze({ win: { easy: .2, normal: .16, hard: .13 }, sharp: .06, solo: .6 }), HAND = Object.freeze({ pre: .3, miss: .35, hold: 1.5 }), AGAIN = 90;
  // 外して落ちる：放物線 → 転がる → 起き上がるまで動けない（ここは噛まれる）
  const tumble = (id, p, to, T, g, dir, roll = .8, lie = .42) => { const S = segs([T, .3, lie]), f = arc(p, to, T, g), end = [to[0] + Math.sin(dir) * roll, to[1], to[2] + Math.cos(dir) * roll]; return { id, ...S, roll: true, open: S.at0[1], ground: k => k > 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : k === 1 ? mix3(to, end, u) : end; }, yaw: () => dir, look: () => dir, land: true, speed: 0, dir }; };
  // 縁までの走り：past＝縁を出た直後・もう縁に立っている時の押し（走らずに、その場から）
  const lipOf = (p, M, air) => { const past = lip => air || !!M && (lip[0] - p[0]) * (M.to[0] - lip[0]) + (lip[2] - p[2]) * (M.to[1] - lip[2]) < 0; return { go: (lip, v) => past(lip) ? 0 : Math.max(.02, flat(p, lip) / v), off: lip => past(lip) ? p : lip }; };
  const math = { PI, TURN, clamp, smooth, mix, mix3, near, turn, flat, face, arc, segs, W, E, N, SOUTH, HIP, REACH, JUST, HAND, AGAIN, tumble, lipOf };
  if (typeof module === 'object' && module.exports) { module.exports = math; return; }
  const q = new URLSearchParams(root.location?.search || ''), town = !!root.SKY_TOWN_LINE?.on && !!root.SKY_WALL_KICKS?.on && !root.SKY_CANYON_MAP && !/[?&](roofs|ropes)=/.test(root.location?.search || '');
  const east = town && q.get('eastlap') !== '0', on = east;
  root.SKY_LAP = Object.freeze({ on, east, math }); if (!on) return;

  const defs = [], of = id => defs.find(d => id in d.kinds), I = () => root.__skyInternals, kicks = root.skyWallKicks;
  const S = root.skyLapLine = { JUST, HAND, AGAIN, defs, active: null, queued: null, ready: false, guarding: false, ringAt: null, stats: { early: 0, away: 0, sharp: 0, missed: 0, bowled: 0 } };
  { const T = root.skySouthLine; root.skySouthLine = !T ? S : { get active() { return S.active || T.active; }, get ringAt() { return S.active ? S.ringAt : T.ringAt; }, get hands() { return S.hands || T.hands; }, cue: () => S.cue() || T.cue() }; }   // 輪・銃をしまう口は、南回り（root.skySouth）と一緒に使う
  let prevT = 0, chain = null, idle = 0, lock = 0, hold = null, waitLong = 1.5;
  const lead = c => { if (!hold) return root.skyTownLine?.stick || null; /* 技の間は、つながる道の向きは古いまま */ const m = Math.hypot(hold.fwdIn, hold.strIn); return m > .3 ? [(-Math.sin(c.yaw) * hold.fwdIn + Math.cos(c.yaw) * hold.strIn) / m, (-Math.cos(c.yaw) * hold.fwdIn - Math.sin(c.yaw) * hold.strIn) / m] : null; };
  const lip = c => !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -4 && (c.airT ?? 1) < .22;
  const mine = d => chain && chain in d.kinds, zones = (d, id) => { const M = d.MOVES[id]; return mine(d) ? [M.zone, ...M.also || []] : M.solo || []; };
  const inZone = (c, d, id, e) => zones(d, id).some(Z => c.pos.x > Z[0] - e && c.pos.z > Z[1] - e && c.pos.x < Z[2] + e && c.pos.z < Z[3] + e && Math.abs(c.pos.y - Z[4]) < (e ? 1.2 : Z[5] ?? .4));
  // 着いて止まっている人（指を離している）にも、続けて来た技の次だけは出す（12/30 夜、docs/LAP_LINES_2026-12-30.md 7 章、?lineFree=0 で前。つながる道・南回り・谷くぐりと同じ切り替え）
  const FREE = !/[?&]lineFree=0(&|$)/.test(root.location?.search || ''); S.free = FREE;
  const aims = (c, d, id) => { const M = d.MOVES[id], x = M.to[0] - c.pos.x, z = M.to[1] - c.pos.z, l = Math.hypot(x, z) || 1, w = lead(c), v = Math.hypot(c.vel.x, c.vel.z), aim = mine(d) ? M.aim : Math.max(M.aim, JUST.solo); return w ? (w[0] * x + w[1] * z) / l > aim : v > 2.5 ? (c.vel.x * x + c.vel.z * z) / l > aim * v : FREE && mine(d) && d.NEXT[chain] === id; };
  const win = () => JUST.win[root.skyChallenge?.id] ?? JUST.win.hard, exposed = a => a.p.open != null && a.t >= a.p.open, after = a => { const n = a ? of(a.id).next?.(a.id) ?? of(a.id).NEXT[a.id] ?? null : null; return n && barred(n) ? null : n; };
  let used = {}; function barred(id) { return (I()?.z.t ?? 0) - (used[id] ?? -1e9) < AGAIN; } S.barred = barred; Object.defineProperty(S, 'last', { get: () => Math.max(-1e9, ...Object.values(used)), set: () => { used = {}; } });   // 使った技ごとに AGAIN 秒休む
  S.canStart = id => { const d = of(id); return !!d && !barred(id) && (d.ready?.(id, false) ?? true); };   // 入口の印（trick-guide.js）
  function next(c) { const a = S.active; if (a) return a.missed || a.p.just != null && a.t > a.p.just + win() ? null : after(a); if (c.state !== 'normal') return null; const e = lip(c) ? 1 : 0;
    if (c.onGround || e) for (const d of defs) for (const id in d.MOVES) if (!barred(id) && inZone(c, d, id, e) && (d.ready?.(id, mine(d)) ?? true) && aims(c, d, id)) return id; return null; }
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked || root.skyLineMoves?.active || kicks.active || root.skyTownLine?.flight || root.skySwing?.active) return null; if (!S.active && !S.queued && c.onGround && !chain && root.skyParry?.takes) return null; return next(c); };
  const due = () => { const a = S.active; return a ? Math.max(0, (a.p.cut ?? a.p.T) - a.t) : 0; };
  // 縮む輪（gap-show.js）。重なった時がちょうど。外したら灰色
  let shot = null; const trace = (id, [x, y, z]) => { const p = of(id).plan(id, { x, y, z }, I().U.gravity, true), T = p.at0[p.fly ?? 1]; return Array.from({ length: 19 }, (_, i) => p.at(Math.min(p.T - 1e-6, T * i / 18))); };
  S.cue = () => { const g = I(), a = S.active, c = g?.c; if (!a || a.p.just == null || !c || g.modeRef() !== 'play') return null; const j = a.p.just, id = after(a); if (!id || a.t > j + win() + (a.missed ? .1 : 0)) return null; const side = Math.round((a.p.side || 0) * 2) / 2; if (shot?.a !== a || shot.side !== side) shot = { a, side, path: trace(id, a.p.at(j)) };
    const at = a.p.cueAt?.(a.t); return { id, at: at || [c.pos.x, c.pos.y + (a.p.hang ? HIP + REACH : 0), c.pos.z], hand: !!at || !!a.p.hang, wait: Math.max(0, j - a.t), got: S.queued === id, off: !!a.missed, path: shot.path }; };
  const puff = (x, y, z, n, v) => I().ur?.(x, y, z, n, 'dust', v, .6), whoosh = d => I().Mn?.(d, 1500, .7, .34, 'bandpass'), boom = v => { I().Tt?.thud?.(1, 0); I().Mn?.(.45, 95, .8, v, 'lowpass'); }, hit = () => { root.skyFlow?.addLink?.('line'); I().Mn?.(.3, 2100, .8, .32, 'bandpass'); };
  function judge(a, id, g) { const d = a.t - a.p.just; if (a.missed) return; if (a.t < a.p.from) { S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); return; }
    if (Math.abs(d) <= win()) { S.queued = id; if (Math.abs(d) <= JUST.sharp) { S.stats.sharp++; root.skyFlow?.addLink?.('line'); g.Mn?.(.22, 3400, 1.1, .3, 'bandpass'); puff(g.c.pos.x, g.c.pos.y + 1, g.c.pos.z, 18, 3); } }
    else { a.missed = true; S.stats.missed++; g.Mn?.(.2, 190, .9, .5, 'lowpass'); } }
  function begin(id, c) { const d = of(id), g = I(), p = d.plan(id, c.pos, g.U.gravity, !c.onGround); S.active = { id, k: d.name, p, t: 0, seg: -1 }; S.queued = null; idle = 0;
    if (d.ORDER.includes(id)) { chain = id; waitLong = d.MOVES[d.NEXT[id]]?.wait ?? HAND.hold; S.stats[id] = (S.stats[id] || 0) + 1; hit(); g.Tt?.jump?.(); const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; } root.skyTelemetryProbe?.jumpAccepted?.(g.z.t, d.name + '_' + id); }
    if (d.MOVES[id]) used[id] = g.z.t; root.skyLandingRoll?.cancel?.(); c.jumpBuf = 0; c.coyote = 0; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; d.begin?.(id, c, S.active); }
  function finish(c, a) { const p = a.p, d = of(a.id); S.active = null; S.guarding = false; c.state = 'normal'; d.end?.(a.id, a); const q = S.queued;
    if (q && p.cut != null && q === after(a)) { c.pos.set(...p.at(p.T)); begin(q, c); S.ready = false; return; } { const then = !a.missed && p.calm || p.then; if (then) { c.pos.set(...p.at(p.T)); c.onGround = false; begin(then, c); return; } }
    c.onGround = true; c.vel.set(Math.sin(p.dir) * p.speed, 0, Math.cos(p.dir) * p.speed); I().Tt?.land?.(6); c.shake = Math.max(c.shake || 0, .14); puff(c.pos.x, c.pos.y + .06, c.pos.z, 14, 2.2); if (a.id === d.final) { chain = null; const V = root.skyFlowVault; if (V?.RUSH) V.rush = V.RUSH; } if (p.open != null) chain = null; }
  S.step = (dt, input) => { hold = input || null; const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !(S.active && !exposed(S.active))) { if (t < prevT) used = {}; S.active = S.queued = null; chain = null; S.ready = S.guarding = false; S.ringAt = null; herd.free(); if (t < prevT || z.over || !/play|pause/.test(g.modeRef())) { herd.reset(); for (const d of defs) d.reset?.(); } prevT = t; return false; } prevT = t; herd.step(dt, c);
    if (!S.active && chain && c.onGround && c.state === 'normal') { idle += dt; if (idle > waitLong) { chain = null; S.queued = null; } } else idle = 0;
    const id = S.next();
    if (c.jumpBuf > 0 && S.active?.p.just != null) { if (id) judge(S.active, id, g); if (id || S.active.missed) c.jumpBuf = 0; }
    else if (c.jumpBuf > 0 && id) { if (S.queued !== id && (due() > HAND.pre || lock > g.ceRef())) { lock = g.ceRef() + HAND.miss; S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); if (!c.onGround || S.active) c.jumpBuf = 0; } else { S.queued = id; c.jumpBuf = 0; } }
    { const a = S.active; if (a?.missed && a.t >= a.p.drop) { S.active = null; of(a.id).end?.(a.id, a); begin(a.p.then, c); } }   // 早すぎた：そこで落ちる
    if (S.queued && id !== S.queued && after(S.active) !== S.queued) S.queued = null;
    { const a = S.active, j = a?.p.just; S.ready = !!id && S.queued !== id && (j != null ? Math.abs(a.t - j) <= win() : !(due() > HAND.pre || lock > g.ceRef())); }
    if (S.queued && S.active && S.active.t >= (S.active.p.just != null ? S.active.p.just - JUST.sharp : S.active.p.cut ?? 1e9)) { const was = S.active; S.active = null; of(was.id).end?.(was.id, was); begin(S.queued, c); S.ready = false; }
    if (S.queued && !S.active && (c.onGround || lip(c)) && c.state === 'normal') { if (aims(c, of(S.queued), S.queued)) begin(S.queued, c); else { S.queued = null; S.stats.away++; if (c.onGround) c.jumpBuf = g.U.jumpBuffer || .15; } S.ready = false; }
    const a = S.active; if (!a) return false; a.p.steer?.(a, lead(c), dt);
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = Math.min(a.t, a.p.T - 1e-6), v = a.p.at(now), [k] = a.p.seg(now); if (k !== a.seg) { a.seg = k; touch(a, k, c); }
    if (a.p.ground(k)) { const y = root.__game?.st?.(v[0], v[2]).filter(q => q < c.pos.y + .6).sort((m, n) => n - m)[0]; if (y != null && y > c.pos.y - 1.2) v[1] = Math.max(y, c.pos.y - 7 * dt); }
    c.pos.set(...v); if (!over) c.vel.set((v[0] - was[0]) / dt, (v[1] - was[1]) / dt, (v[2] - was[2]) / dt); c.onGround = a.p.ground(k) || !!a.p.run?.(k); c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false; if (a.p.ground(k)) c.lastGround?.copy?.(c.pos);
    S.guarding = !exposed(a); if (S.guarding) c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    { const l = a.p.look(now); if (l != null) { const to = l + PI, w = 6.5 * dt; c.yaw += clamp(near(c.yaw, to), -w, w); const view = root.skyFollowCamera?.touchDevice && root.skyFollowCamera.view; if (view && view !== c) view.yaw += clamp(near(view.yaw, to), -w, w); } }
    if (over) finish(c, a); return true; };
  function touch(a, k, c) { const d = of(a.id); d.touch?.(a.id, k, c, a); const f = d.TOUCH?.[a.id]?.[k] || (a.p.roll && k === 1 ? [11, .4, 26] : null); if (!f) return; I().Tt?.land?.(f[0]); if (f[1]) c.shake = Math.max(c.shake || 0, f[1]); if (f[2]) puff(c.pos.x, c.pos.y + .06, c.pos.z, f[2], 1.4 + f[0] * .15); }

  // ── 追手 ── 数は増やさない：空きがあれば頭上から（chase-pack.js と同じ口）、無ければ遠い 1 体を移す。keep の間は、群れを出す所も動かさない
  const herd = (() => { const held = new Map(), flying = new Map();
    const usable = k => !k.dead && !k.remove && !k.boss && !k.stalker && !k.dog && !k.act && !k.rise && !held.has(k) && !flying.has(k);
    return { held, flying, usable,
      bring([x, y, z], sec = 5, far = 12) { const g = root.__game; if (!g || root.skyZombieSearch?.suppressSpawns?.()) return null; const had = new Set(g.zombies); let e = root.skyCampRush?.dropAt?.(g, [{ n: { x, y, z } }]) ? g.zombies.find(k => !had.has(k) && !k.dead && !k.dog) : null; for (const strict of [true, false]) { if (e) break; let fd = far; for (const k of g.zombies) { if (strict ? !usable(k) : k.dead || k.remove || k.boss || k.stalker || k.dog || k.skyHeld || k.biteHold || held.has(k) || flying.has(k)) continue; const d = Math.hypot(k.pos.x - g.P.pos.x, k.pos.z - g.P.pos.z); if (d > fd) { fd = d; e = k; } } } if (!e) return null; e.noDog = true; e.spawnT = 0; e.fall = e.act = e.rise = null; e.pos.set(x, y + .01, z); e.vel.x = e.vel.z = 0; e.atkT = 0; e.keep = I().z.t + sec; return e; },
      near(n, reach, ok = () => true) { const g = root.__game, c = g.P; return g.zombies.filter(k => usable(k) && Math.hypot(k.pos.x - c.pos.x, k.pos.z - c.pos.z) < reach && Math.abs(k.pos.y - c.pos.y) < 6 && ok(k)).sort((a, b) => Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) - Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z)).slice(0, n); },
      // その場（at：点か、毎コマの点を返す関数）に立たせておく。体どうしの押し合いで人がずれないように細くする
      hold(e, at, yaw) { if (!held.has(e)) held.set(e, { at, yaw, t: I().z.t, r: e.r, h: e.h }); else Object.assign(held.get(e), { at, yaw }); e.r = .02; }, has: e => held.has(e),
      release(e) { const h = held.get(e); if (h) { e.r = h.r; e.h = h.h; held.delete(e); } }, free() { for (const e of [...held.keys()]) this.release(e); }, reset() { this.free(); for (const [e, f] of flying) e.r = f.r; flying.clear(); },
      fling(e, v, spin = 6) { const r = held.get(e)?.r ?? e.r; this.release(e); e.act = e.fall = e.rise = null; e.r = .02; flying.set(e, { v: v.slice(), spin, r, p: e.pos.toArray(), t: 0 }); I().Tt?.groan?.(1, 0, false); S.stats.bowled++; },   // 奈落へ放り出す（床の無い方へだけ使う。落ちた追手と同じに消える）
      step(dt, c) { const now = I().z.t; for (const [e, h] of held) { if (e.dead || e.remove || now - h.t > 7) { this.release(e); continue; } const p = typeof h.at === 'function' ? h.at(e) : h.at; if (!p) { this.release(e); continue; } e.act = null; e.atkT = 0; e.vel.x = e.vel.y = e.vel.z = 0; e.pos.set(p[0], p[1] + .01, p[2]); e.yaw = h.yaw ?? Math.atan2(e.pos.x - c.pos.x, e.pos.z - c.pos.z); }
        for (const [e, f] of flying) { if (e.dead || e.remove) { flying.delete(e); continue; } f.t += dt; f.v[1] -= 20 * dt; f.p = f.p.map((v, i) => v + f.v[i] * dt); e.act = e.fall = null; e.stun = 1; e.atkT = 0; e.vel.x = e.vel.y = e.vel.z = 0; e.pos.set(...f.p); e.yaw += f.spin * dt; if (f.p[1] < -16) { e.r = f.r; e.dead = e.remove = true; flying.delete(e); } } },
      floor(e, sec, dir, wait) { this.release(e); e.stun = Math.max(e.stun || 0, sec); e.atkT = 0; root.skyDodgeShow?.react?.(e, 'down', sec - .1, dir, wait); } }; })();

  // ── 人の絵 ──
  S.pose = () => { const c = I()?.c, a = S.active; if (!c || !a) return null; const d = of(a.id), p = a.p, t = Math.min(a.t, p.T - 1e-6), [k, u] = p.seg(t); if (p.open == null && (p.run?.(k) && !p.ride || p.ground(k) && k < p.at0.length - 2)) return null;
    const endY = p.at(p.T)[1], base = { leap: true, kind: 'line', just: 'lap', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 32, needs: true, phase: t / p.T, hip: c.pos.y + HIP, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(t) }, clip = (n, v, q) => { base.moveClip = 'dodgeMove_' + n; base.movePhase = v; if (q) base.quick = q; };
    const [name, C] = d.CLIP[a.id] || ['kickLeap', [.3, .62, .9, 1]]; clip(name, mix(C[k], C[Math.min(k + 1, C.length - 1)], u), /^lap/.test(name) ? 60 : 0);
    if (p.roll) { base.pitch = k === 0 ? 1.1 * u : k === 1 ? 1.1 + (TURN - 1.1) * smooth(0, .95, u) : TURN; if (k || u > .7) base.floor = endY; if (k) base.air = false; } else d.pose?.(a, k, u, t, base, clip, endY);
    return base; };
  let orbit = 0; S.orbit = dt => { const a = S.active, o = a && of(a.id).ORBIT?.[a.id], want = o == null ? 0 : typeof o === 'function' ? o(a) : o * Math.sin(PI * clamp(a.t / a.p.T)) ** .6; orbit += (want - orbit) * (1 - Math.exp(-dt * 5)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  S.near = () => { const a = S.active; return a ? of(a.id).NEAR?.[a.id] ?? .1 : 0; };
  let busy = -9; Object.defineProperty(S, 'hands', { get: () => { const t = I()?.z.t ?? 0, a = S.active; if (a && !a.p.ground(Math.max(0, a.seg))) busy = t; return t >= busy && t - busy < .2; } });
  S.herd = herd; S.fx = { puff, whoosh, boom, hit }; S.kin = () => chain; S.add = d => { d.kinds = Object.fromEntries([...d.ORDER, ...d.extra || []].map(k => [k, 1])); defs.push(d); d.reset?.(); };
  // 物を作る道具。geo は使い回す
  S.shop = name => { const g = I(), G = g?.Geom; if (!G?.Mesh || !G.Standard) return null; const box = new G.Group(); box.name = name; g.ue.add(box); const unit = new G.Box(1, 1, 1), up = new G.Vector3(0, 1, 0), dir = new G.Vector3(), M = (color, o) => new G.Standard({ color, roughness: .92, metalness: 0, ...o });
    const put = (to, geo, m, x = 0, y = 0, z = 0) => { const k = new G.Mesh(geo, m); k.position.set(x, y, z); k.castShadow = true; k.frustumCulled = false; to.add(k); return k; }, block = (to, m, w, h, d, x, y, z) => { const k = put(to, unit, m, x, y, z); k.scale.set(w, h, d); return k; };
    const seg = (m, a, b, w) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || .01; m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.scale.set(w, l, w); m.quaternion.setFromUnitVectors(up, dir.set(d[0] / l, d[1] / l, d[2] / l)); };
    return { G, box, unit, M, put, block, seg }; };

  root.skyWallKicks = Object.create(kicks, { active: { get: () => S.active || kicks.active, set: v => { kicks.active = v; } }, last: { get: () => kicks.last, set: v => { kicks.last = v; } } /* 検査が書き換える */, ready: { get: () => S.ready || kicks.ready }, guarding: { get: () => S.guarding || kicks.guarding }, next: { value: () => S.next() || kicks.next() }, pose: { value: () => S.active ? S.pose() : kicks.pose() }, orbit: { value: dt => S.orbit(dt) + kicks.orbit(dt) }, near: { value: () => S.active ? S.near() : kicks.near() } });
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = (dt, input) => { const moved = S.step(dt, input); if (dt > 0) { const c = I()?.c; for (const d of defs) { d.frame?.(dt, c); if (d.used?.() && !S.active && !chain && !barred(d.key) && d.away(c)) d.reset(); } } return moved || (inner ? inner(dt, input) : false); }; });
})(typeof window !== 'undefined' ? window : globalThis);

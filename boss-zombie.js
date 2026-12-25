// Boss zombie (hard only): the big chaser that used to be an unkillable "stalker", now a normal zombie with
// five times the health. It is a slow-to-wear-down threat to shake off, not a gun sponge: the pistol carries
// far fewer rounds than 5x a hard zombie's health, so it is mostly escaped, knocked off high ground or kicked.
// It spawns from the `boss` script event (night-events.js) outside the ordinary-zombie budget, so it arrives on time
// even when the ordinary crowd is full; nothing living is removed to make room for it. The first event of a run
// brings two bodies; 2026-12-06 a later event (Hard 1:40) brings one more, three at most a run.
(function (root) {
  const CONFIG = Object.freeze({
    healthMultiplier: 5, scale: 1.4, radius: .38, height: 2.2, speedMul: .95,
    minDistance: 22, maxDistance: 48, retrySeconds: .25, riseSeconds: 1.2,
    firstEvent: 2, laterEvent: 1, maxPerRun: 3,
    // Light hits (pistol, knife) neither stun-lock nor shove it; a kick or a stomp still moves it.
    lightStun: 1, lightPush: 8.5, shoveLight: .2, shoveHeavy: .5, stunHeavy: .5,
  });
  const health = base => base * CONFIG.healthMultiplier;
  // Same contract as the opening wave: a pure choice among candidate nodes, `ok` adds the game's own checks.
  function pick(nodes, player, random, ok = () => true) {
    const list = nodes.filter(n => {
      const d = Math.hypot(n.x - player.x, n.z - player.z);
      return d >= CONFIG.minDistance && d <= CONFIG.maxDistance && ok(n);
    });
    return list.length ? list[Math.floor(random() * list.length)] : null;
  }
  // [stun, push] a hit lands with. Light hits do not flinch it; heavy ones (kick, stomp) do, at half strength.
  function reaction(stun, push) {
    const heavyStun = stun >= CONFIG.lightStun, heavyPush = push >= CONFIG.lightPush;
    return [heavyStun ? stun * CONFIG.stunHeavy : 0, push * (heavyPush ? CONFIG.shoveHeavy : CONFIG.shoveLight)];
  }
  // 0..1 for the HUD bar; never negative, never above full.
  const fraction = (hp, max) => max > 0 ? Math.min(1, Math.max(0, hp / max)) : 0;

  const state = { want: false, bosses: [], lastT: 0, spawns: 0, allow: 0, timer: 0, bar: null, previewAsked: false };
  // 大物の体力の減り方と最期の記録（12/16、docs/LOOP_RUSH_2026-12-16.md 7 章。動きは変えない）。
  // 動画で、1 発も撃っていないのに大物 1 体が来て約 5 秒で消えた。再現できなかったので、次に起きたら理由が分かるように残す：
  //   drops＝1 回の確かめ（0.25 秒）の間に最大体力の 1 割以上減った時（t・前後の体力・高さ・最後に当たってからの秒・宙か）
  //   ends＝倒れた／消えた時（t・来てからの秒・直前の体力・高さ・直前の 0.25 秒で落ちた高さ・最後に当たってからの秒）
  // プレイ記録の diagnostics.perf.boss に載る（auto-dodge.js と同じ道）。
  const trace = { drops: [], ends: [] }, seen = new WeakMap();
  const r1 = v => Math.round(v * 10) / 10;
  function note(boss, t) {
    let m = seen.get(boss);
    if (!m) { m = { born: t, hp: boss.hp, y: boss.pos.y, done: false }; seen.set(boss, m); return; }
    if (m.done) return;
    const hitAgo = boss.lastHitT >= 0 ? r1(t - boss.lastHitT) : -1, gone = boss.dead || boss.remove;
    if (gone) {
      m.done = true;
      if (trace.ends.length < 6) trace.ends.push({ t: r1(t), age: r1(t - m.born), hp: r1(m.hp), max: boss.maxHp, y: r1(boss.pos.y), fell: r1(m.y - boss.pos.y), hitAgo, dead: !!boss.dead, at: [r1(boss.pos.x), r1(boss.pos.z)] });
    } else if (m.hp - boss.hp >= boss.maxHp * .1 && trace.drops.length < 12) {
      trace.drops.push({ t: r1(t), from: r1(m.hp), to: r1(boss.hp), y: r1(boss.pos.y), fell: r1(m.y - boss.pos.y), hitAgo, air: !boss.onGround });
    }
    m.hp = boss.hp; m.y = boss.pos.y;
  }

  function reset() {
    state.want = false; state.bosses = []; state.lastT = 0; state.spawns = 0; state.allow = 0; state.previewAsked = false;
    trace.drops.length = 0; trace.ends.length = 0;
    hideBar();
  }
  const begin = reset;
  // True from the moment the event fires until a spawn point has been found and the boss exists.
  const pending = () => state.want && state.spawns < state.allow;
  const active = () => state.bosses.some(b => !b.dead && !b.remove);
  // Each boss event raises how many may exist this run: two for the first, one for each later one.
  function request() {
    const add = state.allow ? CONFIG.laterEvent : CONFIG.firstEvent;
    state.allow = Math.min(CONFIG.maxPerRun, Math.max(state.allow, state.spawns) + add);
    if (state.spawns < state.allow) state.want = true;
    return state.want;
  }

  function ensureBar() {
    if (state.bar || typeof document === 'undefined') return state.bar;
    const hud = document.getElementById('hud');
    if (!hud) return null;
    const style = document.createElement('style');
    style.textContent = '#bossBar{position:absolute;top:calc(env(safe-area-inset-top,0px) + 58px);left:50%;transform:translateX(-50%);' +
      'display:flex;align-items:center;gap:8px;padding:3px 10px;border-radius:10px;background:rgba(20,6,6,.62);' +
      'color:#ffd9d2;font:800 12px/1 system-ui;letter-spacing:.08em;pointer-events:none;z-index:6}' +
      '#bossBar[hidden]{display:none}#bossBar i{display:block;width:min(24vw,160px);height:8px;border-radius:5px;' +
      'background:rgba(255,255,255,.18);overflow:hidden}#bossBar b{display:block;height:100%;width:100%;' +
      'background:linear-gradient(90deg,#ff5b3f,#ff9a5a);transform-origin:left}';
    document.head.append(style);
    const bar = document.createElement('div');
    bar.id = 'bossBar'; bar.hidden = true;
    bar.innerHTML = '<span>BOSS</span><i><b></b></i><i><b></b></i>';
    hud.append(bar); state.bar = bar;
    return bar;
  }
  function hideBar() { if (state.bar) state.bar.hidden = true; }
  function showBar(values) {
    const bar = ensureBar();
    if (!bar) return;
    bar.hidden = false;
    bar.querySelectorAll('b').forEach((fill, i) => { fill.style.transform = `scaleX(${values[i] || 0})`; });
  }

  // 2026-12-25（docs/BIG_ZOMBIE_2026-12-25.md 2 章）：大物の体は 1 種類。塗りと腕の太さは character-look.js の dressBig が最初に描くときに付ける。
  // `?bigLook=0` で前（ふつうの追手のどれかを赤く塗る）。塗りの処理が無いページ（?chars=plain）も前のまま。
  const lookAsked = typeof location === 'undefined' || new URLSearchParams(location.search).get('bigLook') !== '0';
  const bigLook = () => lookAsked && !!root.skyCharacterLook?.enabled;
  function build(game, x, y, z) {
    api.building = bigLook();
    try { return new game.Zombie(x, y, z); } finally { api.building = false; }
  }
  // Tint a cloned material so the boss reads as "not a normal zombie" even from far away.
  function tint(boss) {
    boss.m.root.traverse(node => {
      if (!node.isMesh || !node.material) return;
      const one = material => {
        const copy = material.clone();
        if (copy.color) { copy.color.r = Math.min(1, copy.color.r * 1.25); copy.color.g *= .62; copy.color.b *= .55; }
        if (copy.emissive?.setRGB) copy.emissive.setRGB(.16, .015, .01);
        copy.userData = { ...copy.userData, boss: true };
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(one) : one(node.material);
    });
  }
  function dress(zombie, baseHealth) {
    zombie.boss = true; zombie.born = 'boss'; zombie.flank = false; zombie.dropper = false;
    zombie.hp = health(baseHealth); zombie.maxHp = zombie.hp; zombie.speedMul = CONFIG.speedMul;
    zombie.r = CONFIG.radius; zombie.h = CONFIG.height; zombie.spawnT = CONFIG.riseSeconds;
    zombie.m.root.scale.setScalar(CONFIG.scale);
    const hurt = zombie.hurt;
    zombie.hurt = function (amount, dx, dz, stun, push) {
      const [s, p] = reaction(stun, push), heavy = stun >= CONFIG.lightStun || push >= CONFIG.lightPush, A = root.skyBigAttack;
      // 軽い弾では構えが止まらない（エンジンの hurt は、当たるたびに構えを 0 に戻す）。重い攻撃は構えも持ち上げも止める。
      const left = A?.keepWindup?.(this, heavy) ?? null, out = hurt.call(this, amount, dx, dz, s, p);
      if (left !== null && !this.dead) this.atkT = left;
      if (heavy) A?.heavyHit?.(this);
      return out;
    };
    root.skyBigAttack?.adopt?.(zombie);
    if (!(bigLook() && zombie.m.meshy && zombie.m.src?.kind !== 'existing')) tint(zombie);
    return zombie;
  }

  // Place the boss on a walkable, well-connected node far from the player that its route can actually reach.
  function spawn(game = root.__game, sky = root.__skyInternals, challenge = root.skyChallenge) {
    if (!game?.NAV || !game.P || !game.Zombie || !challenge?.profile?.() || state.spawns >= state.allow) return false;
    const { nodes, out } = game.NAV, reach = root.skySpawnReach;
    const node = pick(nodes, game.P.pos, Math.random, n => {
      const cost = game.FIELD[n.id], straight = Math.hypot(n.x - game.P.pos.x, n.z - game.P.pos.z);
      return out[n.id].length >= 3 && cost < Infinity && (reach ? reach.reachable(cost, straight) : true) &&
        root.skyIndoorAccess?.allows?.(n) !== false && challenge.spawnAllowed({ x: n.x, y: n.y + .01, z: n.z }, 'boss');
    });
    if (!node) return false;
    const point = { x: node.x, y: node.y + .01, z: node.z };
    if (!challenge.spawnAllowed(point, 'boss') || !challenge.reserve({ boss: true })) return false;
    const base = challenge.value('zombieHealth', sky?.U?.zombieHealth ?? 6);
    const zombie = dress(build(game, point.x, point.y, point.z), base);
    zombie.bornDistance = Math.hypot(point.x - game.P.pos.x, point.z - game.P.pos.z);
    game.zombies.push(zombie);
    state.bosses.push(zombie); state.spawns++; if (state.spawns >= state.allow) state.want = false;
    sky?.rn?.('ボスが現れた');
    try { sky?.Tt?.roar?.(0, .95); } catch {}
    return true;
  }

  // Called a few times a second while a run is playing.
  function upkeep(game = root.__game, sky = root.__skyInternals, challenge = root.skyChallenge) {
    if (!sky || sky.modeRef?.() !== 'play') return;
    const t = sky.z.t;
    if (t < state.lastT - .5) reset();
    if (t === state.lastT) return; // paused: the game clock is not moving
    state.lastT = t;
    // Look at the boss right away: ?challengeDebug=1&boss=now (debug runs keep their own records and send nothing).
    if (!state.previewAsked && t > 1 && challenge?.debug && typeof location !== 'undefined' && new URLSearchParams(location.search).get('boss') === 'now') {
      state.previewAsked = true; request();
    }
    if (pending()) spawn(game, sky, challenge);
    for (const boss of state.bosses) {
      note(boss, t);
      if (boss.dead || boss.remove) continue;
      // Keep the tall body only where there is room for it.
      if (!boss.crawl && boss.h < CONFIG.height - .01 && sky.oe?.(boss.pos.x, boss.pos.y + .05, boss.pos.z, boss.r, CONFIG.height)) boss.h = CONFIG.height;
      else if (boss.h > 1.85 && sky.oe && !sky.oe(boss.pos.x, boss.pos.y + .05, boss.pos.z, boss.r, boss.h)) boss.h = 1.8;
    }
    if (active()) showBar(state.bosses.map(b => b.dead || b.remove ? 0 : fraction(b.hp, b.maxHp)));
    else hideBar();
  }

  function start() {
    if (state.timer || typeof setInterval !== 'function') return;
    state.timer = setInterval(() => { try { upkeep(); } catch (error) { console.warn('boss upkeep', error); } }, CONFIG.retrySeconds * 1000);
    // プレイ記録へ：diagnostics.perf.boss（記録を送る人だけ・?perf=0 で止まる）
    let tries = 0;
    const attach = setInterval(() => {
      const perf = root.skyPerfTrace;
      if (perf && !perf.bossAttached && typeof perf.snapshot === 'function') {
        const original = perf.snapshot.bind(perf);
        perf.snapshot = () => { const v = original(); return v && typeof v === 'object' && state.spawns ? { ...v, boss: { spawns: state.spawns, drops: trace.drops.slice(), ends: trace.ends.slice(), attack: root.skyBigAttack ? { ...root.skyBigAttack.stats } : null } } : v; };
        perf.bossAttached = true;
      }
      if (perf?.bossAttached || ++tries > 120) clearInterval(attach);
    }, 500);
  }

  const api = { building: false, build, get bigLook() { return bigLook(); }, CONFIG, health, pick, reaction, fraction, dress, spawn, upkeep, request, begin, reset, pending, active, start,
    get boss() { return state.bosses[0] || null; }, get bosses() { return state.bosses.slice(); }, get spawns() { return state.spawns; }, get trace() { return trace; } };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.skyBossZombie = api; if (typeof document !== 'undefined') start(); }
})(globalThis);

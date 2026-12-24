// かわしの判定「合わせて押す」（parry.js、?parry=1、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）を実ページで確かめる。
//   1 構えの間に押す → 技が出る（噛まれない・自動のクールダウンは使わない・合図の輪）   2 押さない → 噛まれる（12/08 から自動のかわしは無い）
//   3 構えの外で押す → ふつうのジャンプ。床から跳んだ高さでは噛みつきは外れない（今までの作りでは外れる）
//   4 連打・空中で押した入力は数えない   5 地面からの踏み台は出ない。空中で押すとゲージを使う空中キック（ゲージが空・連打では出ない）   6 構えの長さの見比べ
//   7 12/08 から既定・?parry=0 と調整の URL は記録 channel:dev・確認用の入口の欄とキー 7   8 寺でも同じ   9 3 ページのエンジンの入口が同じ
//   10 噛みつきの見せ方（溜め → 飛びかかり → 噛みつき → 噛んだ後。噛む時刻はエンジンのまま）・同じ追手の 2 回めも描く・合わせたら転びへ続く
//   11 最初の合わせたかわしの言葉は「合図に合わせてかわした」（「自動でかわした」と言わない）
// 位置は決め打ち。人が合わせられるか（0.3 s で足りるか）は測っていない。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
// SKILL_PARRY=1：スキル「かわしの待ち −1秒」（skill-tree.js、?skills=parry）を持っているときの待ち（3 → 2 s）を同じ手順で確かめる。
const SKILL_PARRY = process.env.SKILL_PARRY === '1', WAIT = SKILL_PARRY ? 2 : 3;
const port = Number(process.env.SKY_TEST_PORT || 18957), base = `http://127.0.0.1:${port}/`, root = path.resolve(__dirname, '..');

// ページの中で動く道具（window.__t）。
const tools = () => {
  const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, A = window.skyAutoDodge, P = window.skyParry;
  g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
  g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  // 追手の種類はゲームの最初の 1 歩で決まり、ノーマル以上は 6 体に 1 体が犬（zombie-types.js。乱数）。噛みつきの溜め（10）を描くのは
  // 人の骨格だけ（犬はまだ。設計書 24 章）なので、犬を引いた回は 10 の名前が空になって落ちていた。種類をここで決め、犬を引かせない。
  { const rnd = Math.random; Math.random = () => 1; try { window.skyZombieTypes.tick(); } finally { Math.random = rnd; } }
  const alive = s.Jt.filter(z => !z.dead), Z = alive[0];
  if (Z.dog) throw new Error(`検査の追手が犬（${Z.kind}）`);
  for (const z of alive.slice(1)) z.dead = true;
  const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
  const openDirs = (x, y, z) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
    for (let d = .3; d <= 4.5 && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.9) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
  const spot = g.NAV.nodes.find(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && openDirs(n.x, n.y, n.z) >= 16);
  c.pos.set(spot.x, spot.y + .001, spot.z);
  for (let i = 0; i < 60; i++) g.playerStep(dt);
  const home = c.pos.clone(), yaw = c.yaw;
  const t = {
    dt, Z,
    // 追手を、人の前 f m（負なら後ろ）に置く。
    scene(f, extra = {}) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
      for (const z of s.Jt) if (z !== Z) z.dead = true;
      g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9;
      c.pos.copy(home); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.invuln = 0; c.jumpBuf = 0; c.coyote = 0; c.life = 3;
      A.reset(); P.reset(); A.counts.dodges = 0; A.counts.manual = 0; g.stats.stomps = 0; g.stats.jumps = 0; window.skyZombieVault?.cancel(); window.skyBite?.reset?.(); window.skyDodgeShow?.reset?.();
      Z.pos.set(home.x - Math.sin(yaw) * f, home.y, home.z - Math.cos(yaw) * f); Z.vel.set(0, 0, 0);
      Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true }, extra);
      for (let i = 0; i < 2; i++) g.playerStep(0);
    },
    // 追手だけ置き直す（人・待ち・押した時刻はそのまま）。
    place(f, extra = {}) {
      Z.pos.set(c.pos.x - Math.sin(c.yaw) * f, home.y, c.pos.z - Math.cos(c.yaw) * f); Z.vel.set(0, 0, 0);
      Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true }, extra);
    },
    step(n = 1, each) { for (let i = 0; i < n; i++) { g.advance(dt); each?.(i); } },
    press() { key('Space', 'keydown'); g.advance(dt); key('Space', 'keyup'); },
    // 構えに入るまで進める（入らなければ -1）。
    untilWindup(max = 40) { for (let i = 0; i < max; i++) { if (Z.atkT > 0) return i; g.advance(dt); } return Z.atkT > 0 ? max : -1; },
    land(max = 180) { let air = false; for (let i = 0; i < max; i++) { g.advance(dt); if (!c.onGround || A.flying) air = true; else if (air) return i * dt; } return -1; },
    state: () => ({ life: c.life, flying: A.flying, last: P.last, stats: { ...P.stats }, manual: A.counts.manual || 0, dodges: A.counts.dodges, ready: A.ready(), stomps: g.stats.stomps || 0, jumps: g.stats.jumps || 0,
      vy: +c.vel.y.toFixed(2), ground: c.onGround, stun: +Z.stun.toFixed(2), total: A.flight?.total ?? null, kind: A.flight?.kind ?? null, cue: P.cue, cueShown: P.cueShown }),
  };
  window.__t = t; return true;
};

async function open(browser, url, wait) {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => window.__hold = true);
  await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + url + (url.includes('temple') ? '' : (url.includes('?') ? '&' : '?') + 'roofs=0'), { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 180000 });
  if (wait) await p.waitForFunction(wait, null, { timeout: 180000 });
  await p.locator('#bStart').click();
  await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1, null, { timeout: 240000 });
  return { p, ctx, errors };
}

(async () => {
  let browser, server;
  try {
    // 9. 3 ページとも、床からのジャンプの入口が同じ。
    const hook = 'function Kf(){if(ie!=="play")return!1;if(window.skyParry?.on)return!!window.skyParry.groundJump();';
    const kick = 'function ah(){if(ie!=="play")return!1;if(window.skyParry?.on)return!!window.skyParry.airKick();';
    for (const f of ['index.html', 'temple.html', 'canyon.html']) { const html = fs.readFileSync(path.join(root, f), 'utf8'); assert.equal(html.split(hook).length, 2, `${f}: 床からのジャンプの入口`); assert.equal(html.split(kick).length, 2, `${f}: 空中キックの入口`); }

    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

    for (const map of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const { p, ctx, errors } = await open(browser, map + '?parry=1&campRush=0&returnRush=0&loopRush=0&dodgeSlow=1' + (process.env.CAMP === '1' ? '&parryCamp=1' : '') + (SKILL_PARRY ? '&skills=parry' : ''));   // CAMP=1：同じ所で続けると待ちが延びる前の作り（12/11 から既定は延ばさない）
      await p.evaluate(tools);
      const r = await p.evaluate(() => {
        const t = __t, P = skyParry, out = {};
        P.cool = 0;   // 1〜7 は合わせた後の待ちなし（待ちは 8 で見る）
        // 1. 構えの間に押す
        t.scene(-.9); out.w1 = t.untilWindup(); t.step(8); out.cue1 = t.state(); t.press(); out.a1 = t.state(); out.beat1 = !!skyDodgeShow.beat || skyDodgeShow.stats.beats > 0;
        // 最初の 1 回の言葉（O8）：合わせたかわしは「合図に合わせてかわした」（12/08 から自動のかわしは無いので「自動でかわした」と言わない）。
        out.note1 = { text: document.getElementById('autoDodgeNote')?.textContent ?? null, manualSeen: localStorage.getItem('sky.parryDodgeSeen'), autoSeen: localStorage.getItem('sky.autoDodgeSeen') };
        out.land1 = t.land(); out.b1 = t.state();
        // 比べる：今までの作り（判定を切る）で押さない → 自動（今の強さ）
        P.on = false; t.scene(-.9); t.untilWindup(); let old = null; t.step(30, () => { if (!old && skyAutoDodge.flying) old = t.state(); }); out.a2old = old; t.land(); P.on = true;
        // 3. 構えの外で押す（追手は後ろ。0.06 s 後に構え → 0.36 s 後に噛みつき＝ジャンプの頂点）
        //    （予告の分だけ早く押す：構えに入るのは押してから pre + 0.12 s 後＝予告の外）。人が押すのは合図を見てから（0.12 s 以上後）なので、どれも合図から 8 コマ以上待って押す。
        t.scene(-.9, { atkCD: P.pre + .12 }); t.press(); out.a3 = t.state(); t.step(50); out.b3 = t.state();
        // 3b. 予告の間に押す（合図から約 0.13 s・構えに入る約 0.07 s 前）→ 合わせた（early）
        { t.scene(-.9, { atkCD: .35 }); t.step(19); t.press(); out.a3b = { ...t.state(), early: P.stats.early, blind: P.stats.blind || 0 }; t.land(); }
        // 3e. 合図が出た直後（見る前）の押し：合わせたにならない（12/08、設計書 25.1）。
        { t.scene(-.9); t.step(1); t.press(); out.a3e = { last: P.last, blind: P.stats.blind || 0, flying: skyAutoDodge.flying }; t.step(40); }
        // 3c. 空振り：追手がそばにいるのに合図の外で押す → 0.95 s 後に構えの間で押しても数えない（1.2 s）。
        { t.scene(-.9, { atkCD: 5 }); t.press(); const w = { last: P.last, whiffs: P.stats.whiffs }; t.land(); t.step(Math.max(0, Math.round(.95 / t.dt) - 45));
          t.Z.atkT = .25; t.Z.atkCD = 0; t.press(); out.a3c = { first: w, second: P.last, life: __game.P.life }; t.step(30); out.a3c.after = __game.P.life; }
        // 3d. 空振りが 3 s 以内に続く → 待ちが 2.4 s に延びる（一定の間隔で押し続ける当てずっぽうよけ）。
        { t.scene(-.9, { atkCD: 5 }); t.press(); const one = P.whiffLeft; t.land(); t.step(Math.max(0, Math.round(1.35 / t.dt) - 45));
          t.press(); out.a3d = { one: +one.toFixed(2), last: P.last, two: +P.whiffLeft.toFixed(2), whiffs: P.stats.whiffs }; }
        P.on = false; t.scene(-.9, { atkCD: .06 }); t.press(); t.step(40); out.b3old = t.state(); P.on = true;
        // 4a. 連打：0.3 s 前にも押している
        t.scene(-.9, { atkCD: 5 }); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); __game.P.jumpBuf = 0;
        t.step(18); t.Z.atkT = .25; t.Z.atkCD = 0; t.press(); out.a4 = t.state();
        // 4b. 空中で押して、着地で受け付けられた入力
        t.scene(-.9, { atkCD: 5 }); { const c = __game.P; c.pos.y += .15; c.onGround = false; c.coyote = 0; } t.Z.atkT = .3; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        t.step(12); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); out.a4b = t.state();
        // 5. 地面からの踏み台（追手は正面 1.2 m・構えていない）
        t.scene(1.2, { atkCD: 5 }); t.press(); out.a5 = t.state();
        P.on = false; t.scene(1.2, { atkCD: 5 }); t.press(); out.a5old = t.state(); P.on = true;
        // 5b. 空中キック（12/08、設計書 25 章）：ゲージが満ちていれば、前の追手を蹴ってどかし、着地する（エンジンの跳ね返る空中キックではない）。
        //     ゲージが空なら出ない。連打（前の前の押しが 0.8 s 以内）でも出ない。今までの作り（判定を切る）はエンジンの空中キック。
        // 追手は前 1.6 m で構える（合図が出る）。人は上へ跳んでいる途中。合図から 0.15 s 後に押す。
        const air = (keep, cue = true) => { if (!keep) t.scene(1.6, { atkCD: 5 }); else t.place(1.6, { atkCD: 5 }); const c = __game.P; c.pos.y += .8; c.vel.y = 3; c.onGround = false; c.coyote = 0; __game.stats.kicks = 0;
          if (cue) t.Z.atkT = .45; t.step(9); t.press();
          return { kicks: __game.stats.kicks || 0, vy: +c.vel.y.toFixed(2), stun: +t.Z.stun.toFixed(2), air: !!skyAutoDodge.flight?.airKick, airKicks: P.stats.airKicks || 0, gauge: +P.gauge.toFixed(2), last: P.last }; };
        P.cool = 3; out.k5 = air(); out.k5land = t.land(); out.k5life = __game.P.life;
        out.k5cool = { ...air(true), airCool: P.stats.airCool || 0 }; t.land(); P.cool = 0;
        out.k5nocue = { ...air(false, false), noCue: P.stats.airNoCue || 0, whiffLeft: +P.airWhiffLeft.toFixed(2) }; t.land();
        // 空中の空振り（そばの追手に合図が出ていないのに空中で押した）の後は、合図が出ても空中キックは出ない（連打の空中の押しがたまたま当たるのよけ）。
        out.k5whiff = { ...air(true), airWhiff: P.stats.airWhiff || 0 }; t.land();
        { t.scene(1.6, { atkCD: 5 }); const c = __game.P; c.pos.y += .8; c.vel.y = 3; c.onGround = false; t.Z.atkT = .45; t.step(2); t.press();
          out.k5blind = { air: !!skyAutoDodge.flight?.airKick, blind: P.stats.airBlind || 0 }; t.land(); }
        { t.scene(-4, { atkCD: 5 }); const c = __game.P; c.pos.y += .6; c.onGround = false; c.coyote = 0; t.press(); t.step(5); t.press(); t.step(5); t.place(1.6, { atkCD: 5 }); c.pos.y = Math.max(c.pos.y, t.Z.pos.y + .5); c.onGround = false; t.Z.atkT = .45; t.press();
          out.k5mash = { air: !!skyAutoDodge.flight?.airKick, airMash: P.stats.airMash || 0, airKicks: P.stats.airKicks || 0 }; t.land(); }
        P.on = false; out.k5old = air(); P.on = true;
        // 2. 押さない → 噛まれる（12/08：自動のかわしは無い。設計書 25 章）。噛まれた後の追手は、次の場面の動きが変わるので後ろの方で。
        { const n0 = skyAutoDodge.counts.noAuto || 0; t.scene(-.9); t.untilWindup(); let auto = null; t.step(30, () => { if (!auto && skyAutoDodge.flying) auto = t.state(); });
          out.a2 = { auto, life: __game.P.life, noAuto: (skyAutoDodge.counts.noAuto || 0) - n0 }; t.land(); }
        // 7. 合図の見せ方 3 通り（輪／追手の頭の上の印／自分の頭のまわり）：構えの間に画面の中に出て、合わせると当たりの表示になる。
        out.styles = {};
        for (const st of P.cueStyles) {
          P.cueStyle = st; t.scene(-.9); t.untilWindup(); t.step(8);
          const node = { ring: 'parryCue', head: 'parryMark', sense: 'parrySense' }[st], e = document.getElementById(node), b = e.getBoundingClientRect();
          const others = P.cueStyles.filter(o => o !== st).map(o => document.getElementById({ ring: 'parryCue', head: 'parryMark', sense: 'parrySense' }[o])).filter(x => x && !x.hidden).length;
          const mid = [b.left + b.width / 2, b.top + b.height / 2];
          t.press(); const hit = e.classList.contains('hit');
          t.land();
          out.styles[st] = { shown: !e.hidden || hit, inView: mid[0] > 0 && mid[0] < innerWidth && mid[1] > 0 && mid[1] < innerHeight, others, hit, last: P.last };
        }
        P.cueStyle = 'sense';
        // 6. 構えの長さの見比べ
        P.windup = .45; t.scene(-.9); t.untilWindup(); t.step(1); out.long = +t.Z.atkT.toFixed(3); P.windup = .3;
        t.scene(-.9); t.untilWindup(); t.step(1); out.short = +t.Z.atkT.toFixed(3);
        // 8. 合わせた後の待ち（12/08 仮値 3 s）：待ちの間は合図が暗く、押しても合わせられない。明けたら合わせられ、同じ所で続けても待ちは 3 s のまま（12/11 から。?parryCamp=1 は 6 s）。
        { P.cool = 3; t.scene(-.9); t.untilWindup(); t.step(8); t.press(); const first = { last: P.last, wait: +P.coolLeft.toFixed(2) }; t.land();
          const reset = P.reset; P.reset = () => {};   // 置き直しても、待ちと続けた回数は消さない（scene は新しいランのように消す）
          t.step(30);   // 連打（前の押しから 0.8 s 以内）にならないように
          t.scene(-.9); t.untilWindup(); t.step(8); const dim = !!document.querySelector('#parrySense.cool,#parryCue.cool,#parryMark.cool'); t.press();
          const second = { last: P.last, left: +P.coolLeft.toFixed(2), dim }; t.step(40);
          while (P.coolLeft > 0) t.step(10);
          t.scene(-.9); t.untilWindup(); t.step(8); t.press(); const third = { last: P.last, wait: +P.coolLeft.toFixed(2), streak: P.campStreak }; t.land();
          P.reset = reset; out.cool = { first, second, third }; P.cool = 0; }
        // 10. 噛みつきの見せ方（12/08、設計書 24 章。描いたコマで見る）：押さなければ 溜め → 飛びかかり → 噛みつき → 噛んだ後（手を届かせたまま）。
        //     噛む時刻はエンジンのまま（構えに入ってから 0.3 s）。押せば、飛びかかった姿勢のまま転びへ続く（重みが 0 へ戻らない）。
        { const S = skyDodgeShow, A = skyAutoDodge, g = __game, names = [];
          const draw = (n, each) => { for (let i = 0; i < n; i++) { g.frameOnce(t.dt); const w = S.windLast; if (w && names.at(-1) !== w.name) names.push(w.name); if (each?.(i)) return i; } return n; };
          t.scene(-.9); t.untilWindup(); t.step(30); t.land();   // 自動のかわしを使い切る
          const resetA = A.reset; A.reset = () => {};
          t.scene(-.9); const bites0 = S.stats.bites || 0, life0 = g.P.life; let atk = -1, bit = -1;
          draw(90, i => { if (atk < 0 && t.Z.atkT > 0) atk = i; if (bit < 0 && g.P.life < life0) bit = i; return bit >= 0 && i > bit + 30; });
          out.show = { names: names.slice(), bites: (S.stats.bites || 0) - bites0, bitten: g.P.life < life0, frames: bit - atk, dodged: A.flying };
          // 同じ追手がもう一度構える：噛んだ後の手の残し（0.35 s）が終わって、次の溜めを描く（残しが終わらないと、次を描かない）。
          { const c = g.P; draw(300, () => !t.Z.biteHold && g.time > c.invuln);   // 噛んだ後の組み付き・無敵が終わるまで
            c.life = 3; names.length = 0; const yaw = c.yaw;
            Object.assign(t.Z, { atkT: 0, atkCD: 0, stun: 0 }); t.Z.pos.set(c.pos.x + Math.sin(yaw) * .9, c.pos.y, c.pos.z + Math.cos(yaw) * .9);
            const w0 = draw(60, () => t.Z.atkT > 0); draw(12); out.again = names.slice(); out.againInfo = { w0, atkT: t.Z.atkT, cue: P.cue, inv: +(c.invuln - g.time).toFixed(2), st: c.state, hold: t.Z.biteHold, wl: S.windLast, life: c.life, on: P.on, d: +Math.hypot(t.Z.pos.x - c.pos.x, t.Z.pos.z - c.pos.z).toFixed(2) }; }
          A.reset = resetA;
          // 押す：飛びかかりから転びへ。
          t.scene(-.9); names.length = 0; draw(60, () => t.Z.atkT > 0); draw(8); const before = S.windLast; t.press(); g.frameOnce(t.dt);
          out.cont = { before, pose: S.poseInfo(t.Z), last: P.last }; t.land(); }
        return out;
      });
      const tag = map.replace('.html', '');
      for (const [st, v] of Object.entries(r.styles)) assert.ok(v.shown && v.inView && v.others === 0 && v.hit && v.last === 'parry', `${tag}: 合図 ${st} が画面の中に 1 つだけ出て、合わせると当たりの表示 ${JSON.stringify(v)}`);
      // 1
      assert.ok(r.w1 >= 0, `${tag}: 追手が構えに入る`);
      assert.ok(r.cue1.cue && !r.cue1.cue.hit && r.cue1.cueShown, `${tag}: 構えの間、合図の輪が出ている ${JSON.stringify(r.cue1.cue)}`);
      assert.equal(r.a1.last, 'parry', `${tag}: 構えの間に押した → 合わせた（${r.a1.last}）`);
      assert.ok(r.a1.flying && r.a1.manual === 1 && r.a1.stats.parries === 1, `${tag}: 技が出る`);
      assert.ok(r.a1.cue?.hit, `${tag}: 合図の輪が当たりの表示になる`);
      assert.ok(r.beat1, `${tag}: 合わせたときはスローが掛かる（?dodgeSlow=1）`);
      assert.ok(r.land1 > 0 && r.b1.life === 3, `${tag}: 噛まれずに着地（${r.land1}）`);
      assert.equal(r.b1.ready, true, `${tag}: 自動のかわしのクールダウンは使わない`);
      assert.equal(r.a1.stomps, 0);
      assert.deepEqual(r.note1, { text: '合図に合わせてかわした', manualSeen: '1', autoSeen: null }, `${tag}: 最初の合わせたかわしの言葉 ${JSON.stringify(r.note1)}`);
      // 2
      assert.ok(!r.a2.auto && r.a2.life === 2 && r.a2.noAuto >= 1, `${tag}: 押さなければ噛まれる（自動のかわしは無い） ${JSON.stringify(r.a2)}`);
      // よろけ＝技の時間＋秒数（今の強さ 1.7 s）。
      const after = x => +(x.stun - x.total).toFixed(2);
      assert.ok(r.a2old && Math.abs(after(r.a2old) - 1.7) < .08, `${tag}: 判定を切ると、今までの自動のかわし（${after(r.a2old)}）`);
      assert.ok(Math.abs(after(r.a1) - 1.7) < .08, `${tag}: 合わせたときのよろけは今の強さ（${after(r.a1)}・${r.a1.kind}）`);
      // 3
      assert.equal(r.a3.last, 'timing', `${tag}: 構えの外で押した`);
      assert.ok(!r.a3.flying && !r.a3.ground && r.a3.vy > 6 && r.a3.vy < 7.3 && r.a3.jumps === 1, `${tag}: ふつうのジャンプ ${JSON.stringify(r.a3)}`);
      assert.equal(r.b3.life, 2, `${tag}: 床から跳んだ高さでは噛みつきは外れない`);
      assert.deepEqual(r.a3c.first, { last: 'timing', whiffs: 1 }, `${tag}: そばに追手がいて合図の外 → 空振り`);
      assert.equal(r.a3c.second, 'whiff', `${tag}: 空振りから 0.95 s 後の押しは、構えの間でも数えない ${JSON.stringify(r.a3c)}`);
      assert.ok(r.a3d.one > 1.1 && r.a3d.one <= 1.2 && r.a3d.last === 'timing' && r.a3d.two > 2.3 && r.a3d.two <= 2.4, `${tag}: 空振りが続くと待ちが 1.2 → 2.4 s ${JSON.stringify(r.a3d)}`);
      assert.ok(r.a3b.last === 'parry' && r.a3b.flying && r.a3b.early === 1, `${tag}: 予告の間（構えの 0.07 s 前）に押した → 合わせた ${JSON.stringify({ last: r.a3b.last, early: r.a3b.early, blind: r.a3b.blind })}`);
      assert.ok(r.a3e.last === 'timing' && r.a3e.blind === 1 && !r.a3e.flying, `${tag}: 合図が出て 0.12 s より前の押しは数えない ${JSON.stringify(r.a3e)}`);
      assert.ok(r.b3.stats.hopHits >= 1, `${tag}: 跳ぶ前の床の高さで届いた`);
      assert.ok(!r.b3.cueShown && !r.b3.cue, `${tag}: 噛まれた後（組み付き・無敵の間）に合図の輪を残さない ${JSON.stringify(r.b3.cue)}`);
      assert.equal(r.b3old.life, 3, `${tag}: 今までの作りでは、頂点で噛まれると外れる（たまたま）`);
      // 4
      assert.equal(r.a4.last, 'mash', `${tag}: 連打は数えない（${r.a4.last}）`);
      assert.ok(!r.a4.flying && r.a4.manual === 0, `${tag}: 連打では技が出ない`);
      assert.ok(r.a4b.stats.buffered >= 1 && r.a4b.manual === 0, `${tag}: 空中で押して着地を待った入力は数えない ${JSON.stringify(r.a4b.stats)}`);
      // 5
      assert.ok(r.a5.stomps === 0 && r.a5.vy < 7.3 && r.a5.last === 'timing', `${tag}: 地面から追手を踏み台にしない ${JSON.stringify(r.a5)}`);
      assert.ok(r.a5old.stomps === 1 && r.a5old.vy > 9, `${tag}: 今までの作りでは踏み台が出る（変えていない）`);
      assert.ok(r.k5.kicks === 0 && r.k5.air && r.k5.airKicks === 1 && r.k5.last === 'air' && r.k5.gauge < .05 && r.k5.stun > 1, `${tag}: 空中で押すと、ゲージを使って前の追手を蹴る（エンジンの跳ね返りではない） ${JSON.stringify(r.k5)}`);
      assert.ok(r.k5land > 0 && r.k5life === 3, `${tag}: 空中キックの後、噛まれずに着地（${r.k5land}）`);
      assert.ok(!r.k5cool.air && r.k5cool.kicks === 0 && r.k5cool.airCool >= 1, `${tag}: ゲージが空なら空中キックは出ない ${JSON.stringify(r.k5cool)}`);
      assert.ok(!r.k5mash.air && r.k5mash.airMash >= 1 && r.k5mash.airKicks === 0, `${tag}: 連打では空中キックは出ない ${JSON.stringify(r.k5mash)}`);
      assert.ok(!r.k5nocue.air && r.k5nocue.noCue >= 1 && r.k5nocue.kicks === 0, `${tag}: 合図が出ていない追手は空中で蹴らない ${JSON.stringify(r.k5nocue)}`);
      assert.ok(r.k5nocue.whiffLeft > .5 && !r.k5whiff.air && r.k5whiff.airWhiff >= 1 && r.k5whiff.kicks === 0, `${tag}: 空中の空振りの後は、合図が出ても空中キックは出ない ${JSON.stringify([r.k5nocue, r.k5whiff])}`);
      assert.ok(!r.k5blind.air && r.k5blind.blind >= 1, `${tag}: 合図が出た直後（見る前）の押しでは蹴らない ${JSON.stringify(r.k5blind)}`);
      assert.ok(r.k5old.kicks === 1 && r.k5old.vy > 5 && r.k5old.stun > 1, `${tag}: 今までの作りでは空中キックが出る（変えていない） ${JSON.stringify(r.k5old)}`);
      // 6
      assert.ok(r.long > .4 && r.long <= .45 && r.short <= .3 && r.short > .25, `${tag}: 構えの長さ（${r.long}・${r.short}）`);
      // 8
      { const k = r.cool; assert.ok(k.first.last === 'parry' && k.first.wait > WAIT - .1 && k.first.wait <= WAIT, `${tag}: 合わせると待ち ${WAIT} s ${JSON.stringify(k)}`);
        assert.ok(k.second.last === 'cool' && k.second.dim && k.second.left > 0, `${tag}: 待ちの間は合図が暗く、合わせられない ${JSON.stringify(k)}`);
        if (process.env.CAMP === '1') assert.ok(k.third.last === 'parry' && k.third.streak === 1 && k.third.wait > 5.8 && k.third.wait <= 6, `${tag}: 明けたら合わせられ、同じ所で続けると待ち 6 s（?parryCamp=1） ${JSON.stringify(k)}`);
        else assert.ok(k.third.last === 'parry' && k.third.wait > WAIT - .1 && k.third.wait <= WAIT, `${tag}: 明けたら合わせられ、同じ所で続けても待ちは ${WAIT} s のまま ${JSON.stringify(k)}`); }
      // 10
      { const v = r.show; assert.ok(v.bitten && !v.dodged, `${tag}: 押さず自動も無い → 噛まれる ${JSON.stringify(v)}`);
        assert.ok(v.frames >= 16 && v.frames <= 20, `${tag}: 噛む時刻はエンジンのまま（構えから約 0.3 s＝${v.frames} コマ）`);
        const order = ['coil', 'lunge', 'strike', 'bite'].map(n => v.names.indexOf(n));
        assert.ok(order.every((k, i) => k >= 0 && (i === 0 || k > order[i - 1])), `${tag}: 溜め → 飛びかかり → 噛みつき → 噛んだ後 ${JSON.stringify(v.names)}`);
        assert.equal(v.bites, 1, `${tag}: 噛んだ後の姿勢が 1 回`);
        assert.ok(r.again.includes('coil') || r.again.includes('lunge'), `${tag}: 同じ追手の 2 回めの溜めも描く ${JSON.stringify(r.again)} ${JSON.stringify(r.againInfo)}`);
        const c = r.cont; assert.ok(c.last === 'parry' && c.before && c.pose && c.pose.w > .8, `${tag}: 合わせると、飛びかかった姿勢のまま転びへ続く ${JSON.stringify(c)}`); }
      assert.deepEqual(errors, [], `${tag}: ページのエラーなし`);
      console.log(`parry-browser ${tag}: 合わせた→${r.a1.kind}（着地 ${r.land1.toFixed(2)} s）・押さない→噛まれる・空中キック（着地 ${r.k5land.toFixed(2)} s）・構えの外→噛まれる・連打/先行入力は数えない・踏み台なし・噛みつき ${r.show.names.join('→')}（構えから ${r.show.frames} コマで噛む）・合わせたら重み ${r.cont.pose.w} のまま転び`);
      await ctx.close();
    }

    // 7. 12/08 から既定で有効（記録はふつうにランキングへ）。?parry=0 で 12/07 までの作り（記録は channel:dev）。確認用の入口：欄とキー 7。
    {
      const { p, ctx, errors } = await open(browser, 'index.html?campRush=0&returnRush=0&loopRush=0');
      await p.waitForTimeout(600);
      const d = await p.evaluate(() => ({ on: skyParry.on, cls: document.documentElement.classList.contains('sky-parry'), auto: skyAutoDodge.autoKeep, label: document.querySelector('#autoDodgeGauge .adg-label')?.textContent || null }));
      assert.deepEqual(d, { on: true, cls: true, auto: false, label: 'かわし' }, `既定は「合わせて押す」・手動のゲージ ${JSON.stringify(d)}`);
      // 既定の判定の記録はそのまま。入口などで判定を切ったページの記録は channel:dev。
      const rec = await p.evaluate(async () => { const seen = []; skyRunRecording.submit = r => { seen.push(r); }; skyRunRecording.submit({ score: 1 }); skyParry.on = false;
        await new Promise(r => setTimeout(r, 500)); skyRunRecording.submit({ score: 2 }); skyParry.on = true; return seen.map(r => r.channel || null); });
      assert.deepEqual(rec, [null, 'dev'], '既定の判定の記録はそのまま、判定を切ったページの記録は channel:dev');
      await ctx.close(); assert.deepEqual(errors, []);
    }
    for (const [q, want] of [['parry=0', { on: false, dev: 'dev' }], ['parryWindup=0.45', { on: true, dev: 'dev' }]]) {
      const { p, ctx, errors } = await open(browser, `index.html?campRush=0&returnRush=0&loopRush=0&${q}`);
      await p.waitForTimeout(600);
      const d = await p.evaluate(() => ({ on: skyParry.on, dev: document.documentElement.dataset.skyParryRecords || null }));
      assert.deepEqual(d, want, `?${q}`);
      await ctx.close(); assert.deepEqual(errors, []);
    }
    {
      const { p, ctx, errors } = await open(browser, 'index.html?dodgeDemo=1', () => window.skyDodgeDemo && document.querySelector('#dodgeDemo [data-parry]'));
      const before = await p.evaluate(() => ({ on: skyParry.on, on1: document.querySelector('#dodgeDemo [data-parry="1"]').getAttribute('aria-pressed') }));
      assert.deepEqual(before, { on: true, on1: 'true' }, '入口の既定は「合わせて押す」');
      await p.keyboard.press('Digit7');
      const off = await p.evaluate(() => ({ on: skyParry.on, off: document.querySelector('#dodgeDemo [data-parry="0"]').getAttribute('aria-pressed') }));
      assert.deepEqual(off, { on: false, off: 'true' }, 'キー 7 で「今まで」');
      await p.keyboard.press('Digit7');
      const after = await p.evaluate(() => ({ on: skyParry.on, windup: getComputedStyle(document.querySelector('#dodgeDemo .dd-windup')).display }));
      assert.equal(after.on, true, 'キー 7 でもう一度「合わせて押す」'); assert.notEqual(after.windup, 'none');
      await p.keyboard.press('Digit6');
      assert.equal(await p.evaluate(() => skyParry.windup), .45, 'キー 6 で構え 0.45 s');
      const cues = [];
      for (let i = 0; i < 3; i++) { await p.keyboard.press('Digit5'); cues.push(await p.evaluate(() => [skyParry.cueStyle, document.querySelector(`#dodgeDemo [data-cue="${skyParry.cueStyle}"]`).getAttribute('aria-pressed')])); }
      assert.deepEqual(cues, [['ring', 'true'], ['head', 'true'], ['sense', 'true']], 'キー 5 で合図の見せ方が 自分 → 輪 → 頭の上 → 自分 と変わる');
      await ctx.close(); assert.deepEqual(errors, []);
    }
    console.log('parry-browser: ok');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

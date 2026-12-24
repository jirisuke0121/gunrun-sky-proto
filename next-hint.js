// 負けた直後に、次の一手を 1 つだけ（2026-12-23、docs/ENTRY_STEP_2026-12-23.md）。?nextHint=0 で前。
// Y8 の 12/19〜23：ノーマルで捕まった回の半分は、噛まれて 4 秒以内にまた噛まれている・被弾の 47% は立ち止まっているとき・
// 噛まれた理由の 8 割は「かわしを押していない」。だから、その負けに一番効いた 1 つだけを、リザルトの題の横に出す。
// ノーマルを 45 秒もたずに終え、イージーをまだ逃げ切っていない人には、言葉ではなくイージーで始めるボタンを出す（2 回まで）。
// 遊びの決まり・点には触らない。難易度を勝手に変えない（押したときだけ）。
(root => {
  const RULE = Object.freeze({ window: 15, near: 8, still: .4, chain: 4.5, downBefore: 45, downMax: 2 });
  const TEXT = {
    down: 'ノーマルの追手は、走る速さが人と同じ。先にイージーで夜明けを見よう。',
    fell: '落ちるとライフが減る。すき間は、走ったまま端でジャンプ。',
    fellAuto: '落ちるとライフが減る。届くすき間は、走るだけで跳べる。',   // 12/25 走るだけの跳び（gap-auto.js）が入の人には、こちら
    chain: '噛まれた直後の 2 秒は、次の噛みつきが効かない。その間に走って離れよう。',
    still: '止まると囲まれる。追手が見えたら、離れる方へ走り続けよう。',
    dodge: '追手が赤く光った瞬間にジャンプすると、噛まれずにかわせる。',
  };
  // run: { level, elapsed, easyCleared, downShown, still (0..1, 追手が近い間に止まっていた割合), bites: [秒], falls, parries }
  function choose(run, rule = RULE) {
    if (run.level === 'normal' && run.elapsed < rule.downBefore && !run.easyCleared && run.downShown < rule.downMax) return 'down';
    if (run.falls > run.bites.length) return 'fell';
    const chains = run.bites.slice(1).filter((t, i) => t - run.bites[i] < rule.chain).length;
    if (run.still >= rule.still) return 'still';
    if (chains >= 2) return 'chain';
    return run.parries ? null : 'dodge';
  }
  const api = { RULE, TEXT, choose };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const on = new URLSearchParams(location.search).get('nextHint') !== '0';
  const KEY = 'gunrun-next-hint-v1', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const $ = id => document.getElementById(id);
  let samples = [], bites = [], falls = 0, life = null, fell = 0, lastT = 0, parry0 = 0;
  const parries = () => { const s = root.skyParry?.stats || {}; return (s.parries || 0) + (s.airKicks || 0); };
  function watch() {
    const g = root.__game; if (!g || g.mode !== 'play') return;
    const t = g.GAME.t, c = g.P;
    if (t < lastT || life === null) { samples = []; bites = []; falls = 0; life = c.life; fell = g.stats.falls || 0; parry0 = t < lastT ? 0 : parries(); }
    lastT = t;
    if ((g.stats.falls || 0) > fell) { fell = g.stats.falls; falls++; } else if (c.life < life) bites.push(t);
    life = c.life;
    const near = g.zombies.some(z => !z.dead && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < RULE.near && Math.abs(z.pos.y - c.pos.y) < 3);
    if (near) samples.push({ t, still: Math.hypot(c.vel.x, c.vel.z) < 1 });
    while (samples.length && t - samples[0].t > RULE.window) samples.shift();
  }
  function snapshot(elapsed) {
    const last = root.__game?.P?.life < life && bites.at(-1) !== lastT ? [...bites, elapsed] : bites;   // 最後の 1 回は見張りの間に終わる
    return { level: root.skyChallenge?.id, elapsed, easyCleared: !!root.skyUnlock?.cleared?.(root.SKY_TEMPLE_MAP ? 'temple' : 'old-town', 'easy'), downShown: read().down || 0,
      still: samples.length > 10 ? samples.filter(s => s.still).length / samples.length : 0, bites: last, falls, parries: Math.max(0, parries() - parry0) };
  }
  function show(id) {
    const goal = $('unityResultGoal'); if (!goal) return;
    let el = $('unityNextHint');
    if (!el) { el = document.createElement('p'); el.id = 'unityNextHint'; goal.before(el); }   // 題の横（高さを取らない）
    el.hidden = !id; el.dataset.kind = id || ''; if (id) el.textContent = TEXT[id === 'fell' && root.skyGapAuto?.on ? 'fellAuto' : id];
  }
  root.skyNextHint = { on, RULE, TEXT, choose, snapshot, get state() { return { samples: samples.length, bites: [...bites], falls }; },
    // difficulty-unlock.js がリザルトを出した直後に呼ぶ。返り値＝選んだ 1 つ。
    result(real, reason, elapsed) {
      const run = snapshot(elapsed), id = on && real && reason !== 'time' ? choose(run) : null;
      life = null; lastT = 0; samples = []; bites = []; falls = 0; show(id);
      if (id === 'down') try { localStorage.setItem(KEY, JSON.stringify({ down: run.downShown + 1 })); } catch {}
      return id;
    } };
  if (on) setInterval(watch, 100);
})(typeof window === 'undefined' ? globalThis : window);

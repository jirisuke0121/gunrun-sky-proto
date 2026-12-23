// イージー → ノーマルの段差の試作（2026-12-23、docs/ENTRY_STEP_2026-12-23.md）。既定では何もしない。
//   ?step=slow   ノーマルの出だしだけ緩める：追手の速さ 4.8 m/s から始まり 45 秒で今の曲線に合流・最初の 20 秒は 3 体まで
//   ?step=slow2  もっと緩める：4.3 m/s（イージーと同じ）から始まり 60 秒で合流・最初の 30 秒は 3 体まで
//   ?step=breath ノーマルで噛まれた後の立て直し：よろけ 1 → 2.2 秒・無敵の残り 1.4 → 2.4 秒・どかす半径 2.5 → 3.5 m
//   ?step=lives  ノーマルのライフ 5 → 7（比べるため）
//   ?step=mid    イージーとノーマルの間に「ミドル」をはさむ（イージーの次の挑戦もここへ）
//   組み合わせは ?step=slow,breath のように並べる。
// どれも順位の対象の難易度（または新しい難易度）の決まりを変える：既定にするときはランキングの版上げ（Worker が先）が要る。
// URL に付けたランの記録は channel:dev（rule-flags.js の RULE）。ハード・超ベリーハードには触らない。旧市街だけで読む。
(root => {
  const names = (new URLSearchParams(location.search).get('step') || '').split(',').filter(Boolean);
  if (!names.length) return;
  const on = name => names.includes(name);
  const lerp = (a, b, x) => a + (b - a) * Math.min(1, Math.max(0, x));
  const SLOW = { slow: { from: 4.8, join: 45, until: 20, max: 3 }, slow2: { from: 4.3, join: 60, until: 30, max: 3 } };
  const BREATH = Object.freeze({ stun: 2.2, after: 2.4, radius: 3.5 });
  const MID = { id: 'mid', lives: 6, spacing: 2, health: 6, name: 'ミドル', note: 'イージーより速く、ノーマルより囲まれにくい', startSpeed: 5.1, maxSpeed: 6.1, counts: [3, 4, 5], initial: 3, interval: 1.9, flank: .15, ahead: .2, drop: .05, lull: 4.5, quiet: 9, lead: 5.5, warn: 2.5, factor: 1 };
  root.skyStepTrial = {
    names, mid: on('mid'),
    // challenge-difficulty.js が、表を使う前に 1 回呼ぶ。
    apply(levels) {
      levels.forEach((p, i) => { if (p.id !== 'legacy') p.factor = p.trial ? 1.2 : 1 + .1 * i; });
      const normal = levels.find(p => p.id === 'normal'), s = SLOW[on('slow2') ? 'slow2' : on('slow') ? 'slow' : ''];
      if (s) {
        const old = t => normal.startSpeed + (normal.maxSpeed - normal.startSpeed) * Math.min(1, t / 90);
        normal.pace = t => t >= s.join ? old(t) : lerp(s.from, old(s.join), t / s.join);
        normal.early = { until: s.until, max: s.max };
      }
      if (on('lives')) normal.lives = 7;
      if (on('mid')) levels.splice(1, 0, MID);
    },
    // bite-shove.js：噛まれた後の数字（ノーマルだけ。null＝今のまま）
    recovery: () => on('breath') && root.skyChallenge?.id === 'normal' ? BREATH : null,
  };
})(window);

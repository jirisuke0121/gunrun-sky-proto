// よじ登りの見た目を、上がる高さで2種類に分ける（2026-12-05）。見た目だけ：位置・時間・当たり判定・ゾンビは変えない。
//   跳び上がり（hop）：上がる高さ 1.0 m 未満。乗り越えの姿勢（手を胸の高さで縁につき、片膝を上げる）を使う。
//   引き上げ（pull）：1.0 m 以上。従来のよじ登り（頭の上の縁をつかんで体を引き上げる）。
// どちらも、手が縁の高さに来る所から姿勢を始める（startPhase）。従来は手が頭上 約1.8 m の姿勢から始まり、
// 手を縁に合わせるために体全体が下へずれていた（上がる高さ 0.6 m なら約1.2 m 沈む）。
// 姿勢（モーフ）は足さない：人のモデルは WebGL2 の 256 層を使い切っている。`?mantleStyle=0` で従来どおり。
// 境目 1.0 m の根拠：旧市街のプレイ記録 1814 回のよじ登りのうち、1.0 m 未満は約4割（docs/MANTLE_STYLE_2026-12-05.md）。
export const MANTLE_STYLE = Object.freeze({ hopBelow: 1.0, maxStart: .5 });

export function mantleStyle(ledge, rise, enabled = true) {
  if (!enabled || !ledge || ledge.kind !== 'mantle' || ledge.ladderExit || !Number.isFinite(rise)) return 'pull';
  return rise < MANTLE_STYLE.hopBelow ? 'hop' : 'pull';
}

// hands: one { left, right } per clip frame (model space). toMeters(y): that height above the feet, in metres.
export function handHeights(hands, toMeters) {
  return hands.map(h => toMeters((h.left[1] + h.right[1]) / 2));
}

// The first clip phase at which the hands have come down to the ledge. Frames are evenly spaced over 0..1.
// Only the opening descent is searched (the hands rise again on release). Capped so the motion stays visible.
export function startPhase(heights, rise, maxStart = MANTLE_STYLE.maxStart) {
  const n = heights.length - 1;
  if (n < 1 || !Number.isFinite(rise) || rise >= heights[0]) return 0;
  for (let i = 0; i < n; i++) {
    const a = heights[i], b = heights[i + 1];
    if (b > a) break;
    if (b <= rise) return Math.min(maxStart, (i + (a === b ? 0 : (a - rise) / (a - b))) / n);
  }
  return maxStart;
}

// The game's ledge progress (0..1, unchanged) mapped onto the remaining part of the clip.
export function clipPhase(t, start) {
  const p = Math.max(0, Math.min(1, t));
  return start + (1 - start) * p;
}

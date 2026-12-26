// 乗り越えの技（flow-vault.js、docs/FLOW_VAULT_2026-12-24.md）のスイッチ。技・コツ・操作説明・入門・練習場・ミッションの文が、全部ここを見る。
//   12/24 から既定。?vault=0 で前（よじ登り・ふつうのジャンプだけ）。
//   gap：跳び移りの決め技（gap-trick.js、docs/GAP_TRICK_2026-12-24.md）。12/24 夜から既定（本人の判断）。`?gapTrick=0` で前。乗り越えの技が切なら、これも切。
//   poses：跳び箱の姿勢の層を載せるか。技が切でも、技の入った記録の再生（?ownerReplay・?replay）では要る。
(root => {
  const DEFAULT = true;   // 12/24 本人「公開」
  const GAP = true;       // 12/24 夜 本人「そうして」
  const AUTO = true;      // 12/25 本人「規定にする」：走るだけの跳び（gap-auto.js、docs/GAP_LEAP_2026-12-24.md）。`?gapAuto=0` で前。前の自動ジャンプの切り替え（`?autoJump=`）を書いた URL は、前の作りで動く
  const FAR = true;       // 12/26 本人「（既定に）そうして」：広い隙間（5.5 m まで・1 m 上まで）と高台からの飛び込み（docs/GAP_FAR_2026-12-26.md）。`?gapFar=0` で前。入門・練習場には表（gap-far-pairs.js）が無いので出ない
  const q = new URLSearchParams(root.location?.search || ''), asked = q.get('vault');
  const on = asked === '1' || (DEFAULT && asked !== '0'), gap = on && (q.get('gapTrick') === '1' || (GAP && q.get('gapTrick') !== '0'));
  root.SKY_VAULT = Object.freeze({ DEFAULT, on, gap, far: gap && (q.get('gapFar') === '1' || (FAR && q.get('gapFar') !== '0')), auto: q.get('gapAuto') === '1' || (AUTO && q.get('gapAuto') !== '0' && !q.has('autoJump')), poses: on || q.has('ownerReplay') || q.has('replay') });
})(typeof window !== 'undefined' ? window : globalThis);

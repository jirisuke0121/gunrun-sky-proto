// 乗り越えの技（flow-vault.js、docs/FLOW_VAULT_2026-12-24.md）のスイッチ。技・コツ・操作説明・入門・練習場・ミッションの文が、全部ここを見る。
//   DEFAULT を true にすると既定になる（そのとき ?vault=0 で前）。今は ?vault=1 のときだけ。
//   poses：跳び箱の姿勢の層を載せるか。技が切でも、技の入った記録の再生（?ownerReplay・?replay）では要る。
(root => {
  const DEFAULT = false;
  const q = new URLSearchParams(root.location?.search || ''), asked = q.get('vault');
  const on = asked === '1' || (DEFAULT && asked !== '0');
  root.SKY_VAULT = Object.freeze({ DEFAULT, on, poses: on || q.has('ownerReplay') || q.has('replay') });
})(typeof window !== 'undefined' ? window : globalThis);

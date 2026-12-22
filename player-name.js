// Nickname rules shared by the game (input check) and the Worker (final check before it is stored/shown).
// Same rule as NIGHTLINE's racer name: 2-14 letters/digits/_/-, NFKC-normalised, upper-cased.
(function (root) {
  const PATTERN = /^[\p{L}\p{N}_-]{2,14}$/u;
  const MESSAGE = '2〜14文字の文字・数字・_・-で入力してください';
  // 12/22：差別語の名前は使えない。normalize が '' を返すので、入力では断り、保存済みの記録も表示では伏せる
  // （記録は消さない）。_・-・数字の当て字（1→I、3→E、4→A、6/9→G、0→O）を戻してから見る。
  // 部分一致は、ふつうの名前に含まれない語だけ。短い語は名前全体が同じときだけ。
  const BLOCKED = 'この名前は使えません';
  const SLUR_PART = /N+I+G{2,}(E+R+|A+|R+)|F+A+G{2,}O+T|WHITEPOWER|HEILHITLER/;
  const SLUR_WHOLE = new Set(['CHINK', 'CHINKS', 'GOOK', 'GOOKS', 'WETBACK', 'JAP', 'KKK', 'NIGS', 'FAG', 'FAGS']);
  const LEET = { 0: 'O', 1: 'I', 3: 'E', 4: 'A', 6: 'G', 9: 'G' };
  const clean = raw => typeof raw === 'string' ? raw.trim().normalize('NFKC').toUpperCase() : '';
  function blocked(raw) {
    const letters = clean(raw).replace(/[_-]/g, '');
    const plain = letters.replace(/[013469]/g, digit => LEET[digit]);
    return [letters, plain].some(word => SLUR_PART.test(word) || SLUR_WHOLE.has(word));
  }
  // Returns the normalised name, or '' when it is not an acceptable name.
  function normalize(raw) {
    const value = clean(raw);
    return PATTERN.test(value) && !blocked(value) ? value : '';
  }
  const api = { normalize, blocked, MESSAGE, BLOCKED, MIN: 2, MAX: 14 };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skyPlayerName = api;
})(globalThis);

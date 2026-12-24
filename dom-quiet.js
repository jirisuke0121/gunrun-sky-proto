// 画面の部品へ「今と同じ値」を書いたときは、何もしない（2026-12-24、docs/DEVICE_FPS_2026-12-24.md）。
//   ブラウザは、hidden に同じ値を書いただけでもスタイルを計算し直し、textContent に同じ文字を書いただけでも文字を入れ直す＝レイアウトになる。
//   HUD の書き込みはどれも毎コマ走る。さらに日本語以外では、画面の文字が訳に替わっている（i18n.js）ので「今の文字と違うときだけ書く」の
//   判定が毎コマ外れ、書き直し → 訳し直し → レイアウトが毎コマ起きていた（英語で 1 コマ約 38 要素。Y8 の人はほぼ全員これ）。
//   書く側は 450 か所あるので、入口の 1 か所で止める（これから足す書き込みにも効く）。値が変わる書き込みは今までどおり。?domQuiet=0 で前。
//   例外：MutationObserver が直に見張っている部品。同じ値の書き直しが「始まった」の合図に使われている（ランの始まりの #ovStart・#ovPause →
//   challenge-difficulty.js が銃・難易度を設定し直す）ので、そこは今までどおり書く。毎コマ書かれる HUD の部品は見張られていない。
(() => {
  if (new URLSearchParams(location.search).get('domQuiet') === '0') { window.skyDomQuiet = { on: false }; return; }
  const stats = { hidden: 0, text: 0 }, written = new WeakMap(), watched = { hidden: new WeakSet(), text: new WeakSet() };
  const observe = MutationObserver.prototype.observe;
  MutationObserver.prototype.observe = function (target, options) {
    if (options && (options.attributes || options.attributeFilter) && (!options.attributeFilter || [...options.attributeFilter].includes('hidden'))) watched.hidden.add(target);
    if (options && (options.childList || options.characterData)) watched.text.add(target);
    return observe.apply(this, arguments);
  };
  const H = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden'), T = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  if (!H?.set || !T?.set) { window.skyDomQuiet = { on: false }; return; }
  Object.defineProperty(HTMLElement.prototype, 'hidden', { ...H, set(value) {
    if (typeof value === 'boolean' && H.get.call(this) === value && !watched.hidden.has(this)) { stats.hidden++; return; }
    H.set.call(this, value);
  } });
  Object.defineProperty(Node.prototype, 'textContent', { ...T, set(value) {
    if (this.nodeType !== 1 || watched.text.has(this)) return T.set.call(this, value);
    const text = value == null ? '' : String(value), node = this.firstChild;
    // 中身が文字 1 つだけの部品：同じ文字か、前に書いた同じ文字の訳が今そこに出ているなら、そのまま。
    if (node ? node.nodeType === 3 && !node.nextSibling && (node.data === text || shown(this, node, text)) : text === '') { stats.text++; return; }
    T.set.call(this, value);
    if (window.skyI18n && window.skyI18n.lang !== 'ja') written.set(this, { text, node: this.firstChild });
  } });
  function shown(element, node, text) {
    const last = written.get(element);
    return !!last && last.node === node && last.text === text && node.data === window.skyI18n?.tr(text);
  }
  window.skyDomQuiet = { on: true, stats };
})();

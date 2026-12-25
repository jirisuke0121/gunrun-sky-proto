// 2026-12-20（docs/SIZE_CANDIDATES_2026-12-20.md）：容量を減らすための 2 つ。three-loader.js の直後に読む。
//  1) Unity ゾンビの骨格（手続きの体に使う）は、前はこのファイルに base64 で埋め込んでいた（531 KB）。
//     今は assets/zombie-base.glb.gz（175 KB）を取りに行き、ページが window.__ZGLB_P（展開した ArrayBuffer か null）を待って読む。
//     元のファイルは pool/assets/zombie-base.glb。
//  2) 下の .glb は assets/ に .glb.gz で置く（14 個、約 0.53 MB 減）。コードの名前は .glb のまま、
//     T2.GLTFLoader の load がここで .gz を取りに行って展開する（gz-unpack.js。配信側が展開済みでも読める）。元は pool/assets/。
window.__ZGLB_P = fetch('./assets/zombie-base.glb.gz?v=20261220-size-v1')
  .then(r => { if (!r.ok) throw new Error('zombie base ' + r.status); return window.skyGunzip(r); })
  .catch(error => { console.warn('zombie base unavailable', error); return null; });
// 12/25（docs/ENTRY_SMOOTH_2026-12-25.md の 4 章）：はしご・ナイフ・手袋・フックなど、無くても開始できる物（単純な形が代わりに出ている）と銃声は、
// 人物（2 MB）を受け取り終わるまで取りに行かない。前は人物より先に 27 個・約 1.9 MB を頼んでいて、遅い回線では開始ボタンが開くのが遅れていた。
window.skyAssetGate = (() => { let open; const ready = new Promise(resolve => { open = resolve; }); setTimeout(open, 15000); return { ready, open }; })();
(() => {
  const LATER = new Set(['ladder-meshy-low.glb', 'knife-meshy-low.glb', 'glove-meshy-fitted.glb', 'hook-launcher-meshy-low.glb', 'grapple-anchor-meshy-low.glb',
    'zipline-trolley-meshy-low.glb', 'smoke-grenade-meshy-low.glb', 'human-first-person-hands.glb']);
  const GZ = new Set([
    'mg-meshy-low.glb',
    'smg-meshy-low.glb',
    'knife-meshy-low.glb',
    'sg-meshy-low.glb',
    'zombie-gunrun-evolved.glb',
    'hook-launcher-meshy-low.glb',
    'hg-meshy-low.glb',
    'glove-meshy-fitted.glb',
    'ladder-meshy-low.glb',
    'zipline-trolley-meshy-low.glb',
    'smoke-grenade-meshy-low.glb',
    'human-first-person-hands.glb',
    'grapple-anchor-meshy-low.glb',
    'zombie-gunrun-lo.glb',
  ]);
  const Loader = window.T2?.GLTFLoader;
  if (!Loader || Loader.prototype.__skyGz) return;
  const plain = Loader.prototype.load;
  Loader.prototype.load = function (url, ok, progress, fail) {
    const m = /^(?:\.\/)?assets\/([^?#/]+\.glb)(\?[^#]*)?$/.exec(String(url));
    if (!m || !GZ.has(m[1])) return plain.call(this, url, ok, progress, fail);
    const get = () => { const packed = String(url).replace(/\.glb(\?|$)/, '.glb.gz$1'); return window.skyBoot?.take?.(packed) || fetch(packed); };   // take：ページが先に頼んである物（boot-cover.js）
    (LATER.has(m[1]) ? window.skyAssetGate.ready.then(get) : get())
      .then(r => { if (!r.ok) throw new Error('cannot load ' + url + ' (' + r.status + ')'); return window.skyGunzip(r); })
      .then(bytes => this.parse(bytes, this.resourcePath || './assets/', ok, fail))
      .catch(error => fail ? fail(error) : console.warn(error));
  };
  Loader.prototype.__skyGz = true;
  window.SKY_GZ_GLB = [...GZ];
})();

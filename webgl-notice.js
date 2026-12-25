// WebGL が作れない端末に、直し方を出す（2026-12-23、docs/PC_QUALITY_2026-12-21.md の 6 章）。
// 前は「読み込み中…」のまま止まり、後のファイルが連鎖して落ちて 1 訪問に 3〜5 件のエラーが届いていた。
// 先に試しに作ることはしない（ふつうの端末に余分な WebGL を作らせない）。本体が作れなかったときのエラーを受けて出す。
(() => {
  const failed = /Error creating WebGL context/;
  function show() {
    if (document.getElementById('webglNotice')) return;
    // 読み込みの覆いを外す（入門の覆いは一番上の層にいて、最大 20 秒は案内を隠す）。
    document.documentElement.classList.remove('sky-learn-booting', 'sky-go', 'sky-home-pending');
    window.skyBoot?.hide();
    const box = document.createElement('div'); box.id = 'webglNotice';
    box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'webglNoticeTitle'); box.setAttribute('aria-describedby', 'webglNoticeText');
    // 初回カードと、マップへ進むときの覆い（z-index 300）の上に出す。
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;visibility:visible;overflow:auto;display:grid;place-items:center;padding:16px;background:#0a0f16;color:#eef2f5;font:16px/1.7 var(--font,system-ui,sans-serif);touch-action:auto';
    box.innerHTML = '<div style="max-width:520px"><h1 id="webglNoticeTitle" style="margin:0 0 8px;font-size:22px;line-height:1.4">このブラウザでは3D画面を表示できません</h1>' +
      '<div id="webglNoticeText"><p style="margin:0 0 8px">ブラウザの設定で「ハードウェアアクセラレーション」をオンにして、ブラウザを開き直してください。</p>' +
      '<p style="margin:0 0 16px">直らないときは、別のブラウザか別の端末で開いてください。</p></div>' +
      '<button type="button" id="webglNoticeReload" style="min-height:48px;padding:10px 28px;border:0;border-radius:8px;background:#e8805a;color:#14100c;font:700 16px var(--font,system-ui,sans-serif);cursor:pointer">再読み込み</button></div>';
    // body は縦持ちで縮む（viewport-runtime.js）ので外に置く。i18n.js が見るのは body の中だけなので、訳はここで引く（言語パックは本体より先に読み終わる）。
    const text = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) text.currentNode.nodeValue = window.skyI18n?.tr(text.currentNode.nodeValue) ?? text.currentNode.nodeValue;
    document.documentElement.append(box);
    const button = document.getElementById('webglNoticeReload');
    button.addEventListener('click', () => location.reload()); button.focus();
  }
  addEventListener('error', event => {
    if (window.skyNoWebGL || event.target !== window || !failed.test(event.message || '')) return;
    window.skyNoWebGL = true;   // foundation-runtime.js はこの 1 件だけを送り、連鎖したエラーは送らない
    show();
  }, true);
})();

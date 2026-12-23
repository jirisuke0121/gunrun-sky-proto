// 最初の 1 回の結果で、スキルを 1 つ渡す（2026-12-23、docs/FIRST_THREE_2026-12-23.md）。?firstGift=0 で前。
// Y8 の 12/17〜23：最初のノーマルで捕まった 93 人のうち、もう 1 回遊んだのは 37 人（40%）。3 回め以降は 78% が続ける。
// 最初のランは中央値 40 秒前後＝3〜4 SP で、一番安いスキル（10 SP）に届かないまま 6 割がやめていた。
//   ・得点の内訳の場所に、1 段めの 3 つを絵つきで出す。はじめから 1 つ選ばれている＝何も押さずに「もう 1 回」でも、画面を閉じても、持っている。
//   ・選び直しは、次のランを始めるまで何度でも（前の物は返す）。SP は使わない。まだスキルを 1 つも持っていない人に 1 回だけ。
//   ・効果は今あるスキルと同じ（skill-tree-core.js）。順位の固定設定・ランキングの版には触らない。
//   自動操作のブラウザ（検査・測定の道具）では出さない。確かめるときは ?firstGift=1。
(() => {
  const params = new URLSearchParams(location.search), asked = params.get('firstGift');
  const on = asked !== '0' && !params.has('skills') && (navigator.webdriver !== true || asked === '1');
  const PICKS = ['rescue', 'shock2', 'startGun'];
  const $ = id => document.getElementById(id);
  let tree = null, box = null, retryText = '';
  // 図の中の名前（色の定義）を絵ごとに分ける：同じ画面に 3 枚並べると、後の図が前の図の定義を読む。
  const own = (svg, tag) => svg.replace(/\bid="([^"]+)"/g, `id="${tag}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${tag}-$1)`).replace(/href="#([^"]+)"/g, `href="#${tag}-$1"`);
  function build() {
    const ledger = document.querySelector('#unityResultContent .uc-ledger'); if (!ledger) return null;
    const core = window.skySkillCore, art = window.skySkillArt;
    box = document.createElement('section'); box.id = 'unityGift'; box.hidden = true;
    box.innerHTML = `<h3 id="unityGiftTitle">スキルを1つ選んで、次へ持っていこう</h3><div class="ug-cards" role="radiogroup" aria-labelledby="unityGiftTitle">${PICKS.map(id =>
      `<button type="button" class="ug-card" role="radio" data-id="${id}"><i class="ug-art">${own(art?.art(id) || '', 'ug-' + id)}</i><b>${core.node(id).name}</b></button>`).join('')}</div><p class="ug-note"></p>`;
    ledger.after(box);
    box.addEventListener('click', event => { const card = event.target.closest?.('.ug-card'); if (card) pick(card.dataset.id, true); });
    box.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]; if (!step) return;
      event.preventDefault(); event.stopPropagation();
      const id = PICKS[(PICKS.indexOf(tree.gift) + step + PICKS.length) % PICKS.length]; pick(id, true); box.querySelector(`[data-id=${id}]`).focus({ preventScroll: true });
    });
    return box;
  }
  function pick(id, loud) {
    if (!tree.giveGift(id)) return;
    for (const card of box.querySelectorAll('.ug-card')) { const mine = card.dataset.id === id; card.setAttribute('aria-checked', String(mine)); card.tabIndex = mine ? 0 : -1; }
    box.querySelector('.ug-note').textContent = window.skySkillCore.node(id).note;
    if (loud) window.skySkills?.sound?.('pick');
  }
  function hide() {
    if (box) box.hidden = true;
    const card = $('unityResultCard'); if (card) delete card.dataset.gift;
    const retry = $('unityRetry'); if (retry && retryText) { retry.textContent = retryText; retryText = ''; }
  }
  // skill-tree.js が、1 ランの精算の後に呼ぶ。true＝出した。
  function result(skillTree) {
    hide(); tree = skillTree;
    const card = $('unityResultCard'), retry = $('unityRetry');
    if (!on || !tree?.giftDue() || !card || card.dataset.tips === 'true' || !(box || build())) return false;   // コツの図が出ている回は、次の回にゆずる
    box.hidden = false; card.dataset.gift = 'true'; pick(PICKS[0]);
    const next = $('unityNext');
    if (retry && (!next || next.hidden)) { retryText = 'もう一度逃げる'; retry.textContent = 'これを持ってもう1回'; }
    return true;
  }
  window.skyFirstGift = { on, PICKS, result, hide, get visible() { return !!box && !box.hidden && $('unityResultCard')?.dataset.gift === 'true'; } };
})();

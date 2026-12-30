// 景色（おまけ）（2026-12-23、docs/TOWN_WORLDS_2026-12-23.md の 6 章）。操作設定の「一人称視点（おまけ）」の 1 つ上。
//   * 旧市街の見た目だけを、難易度で変わる（既定）／いつもの町／港町／密林／ネオン から選ぶ。形・当たり・追手・点・ランキングは同じ。
//   * 12/25 から既定は「難易度で変わる」（docs/TOWN_CLIMB_2026-12-25.md の 9 章）。?climb=0 か、ここで景色を選ぶと前の町。
//   * 町の塗りは読み込みのときに決まるので、変えるには読み込み直す。プレイ中に変えると、そのランは終わる。
//   * ?world=sea|ruins|neon|town は、保存した選択より優先（開発・検査用）。
//   * 自動操作のブラウザは、?climb=1 のときだけ場所が変わる（検査・測定の道具は、いつもの町のまま）。
// mood.js・dawn-clock.js より前に、ふつうの script として読む（window.skyWorld を先に作る）。
(() => {
  const STORE = 'gunrun-scenery-v1', LOOKS = [['auto', '難易度で変わる'], ['town', 'いつもの町'], ['sea', '港町'], ['ruins', '密林'], ['neon', 'ネオン']];
  const known = id => id !== 'auto' && LOOKS.some(l => l[0] === id), params = new URLSearchParams(location.search), asked = params.get('world');
  let saved = null; try { saved = localStorage.getItem(STORE); } catch {}
  const stars = asked === 'stars'; // ?world=stars：難易度に関係なく星空（star-world.js）。設定の一覧には出さない
  // 12/25：難易度ごとに場所が変わる（town-climb.js・climb-route.js）。ハードは雲の城＝普段の町なので、景色を読まない。超ベリーハードは星空（star-world.js、12/26）
  const asksClimb = ['climb', 'climbDemo'].some(k => params.has(k) && params.get(k) !== '0');
  const wantsClimb = !stars && !known(asked) && params.get('climb') !== '0' && (asksClimb || (!known(saved) && !navigator.webdriver));
  let level = ''; try { level = localStorage.getItem('gunrun-challenge-difficulty-v1') || ''; } catch {}
  const castle = wantsClimb && ['hard', 'expert', 'master', 'ultra'].includes(level), night = wantsClimb && level === 'extreme', climb = wantsClimb && !castle && !night;
  const choice = wantsClimb ? 'auto' : stars || known(asked) ? asked : known(saved) ? saved : 'town';
  const active = climb ? 'climb' : night ? 'stars' : castle ? 'town' : choice;
  window.skySceneryChoice = active;
  window.skyClimbCastle = castle;
  window.skyClimbStars = night;
  // ホームの絵と場所の名前（12/27、docs/HOME_PLACES_2026-12-27.md、home-focus.js）：難易度で場所が変わる端末は、選んでいる難易度の場所。景色を選んだ端末は、その景色
  window.skyHomePlace = id => wantsClimb ? { easy: 'sea', normal: 'ruins', extreme: 'stars' }[id] || 'castle' : ['sea', 'ruins', 'stars'].includes(choice) ? choice : 'castle';
  window.skyHomePlace.climb = wantsClimb;
  if (active !== 'town') document.write('<script src="./town-worlds.js?v=20261226-stars-v1"><\/script>');
  if (stars || night) document.write('<script src="./star-world.js?v=20261226-stars-v2"><\/script>');
  if (climb) document.write('<script src="./town-climb.js?v=20261225-climb-v3"><\/script><script src="./climb-scene.js?v=20261225-climb-v4"><\/script>');
  if (wantsClimb) document.write('<script src="./climb-route.js?v=20261231-mem5"><\/script>');

  const choose = id => {
    let kept = false; try { if (id === 'auto') localStorage.removeItem(STORE); else localStorage.setItem(STORE, id); kept = true; } catch {}
    const url = new URL(location.href); url.searchParams.delete('world'); url.searchParams.delete('go'); url.searchParams.delete('climb'); url.searchParams.delete('climbDemo');
    if (!kept && id !== 'auto') url.searchParams.set('world', id); // 保存できない端末（プライベート表示など）は URL で渡す
    location.href === url.href ? location.reload() : location.replace(url.href);
  };
  const build = () => {
    const app = document.getElementById('app'); if (!app || document.getElementById('sceneryOption')) return;
    const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
    const box = make('div', { id: 'sceneryOption', className: 'scenery-option' }), row = make('div', { className: 'scenery-row' });
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-labelledby', 'sceneryTitle');
    const apply = make('button', { id: 'sceneryApply', type: 'button', className: 'scenery-apply', textContent: 'この景色に切り替える', hidden: true });
    const warn = make('p', { className: 'note', textContent: '画面を読み込み直します。プレイ中なら、そのプレイは終わります。', hidden: true });
    let pick = choice;
    const buttons = LOOKS.map(([id, name]) => { const b = make('button', { type: 'button', textContent: name }); b.dataset.look = id; b.setAttribute('role', 'radio'); b.addEventListener('click', () => { pick = id; sync(); show(); }); return b; });
    const sync = () => { for (const b of buttons) { const on = b.dataset.look === pick; b.setAttribute('aria-checked', String(on)); b.tabIndex = on || (b === buttons[0] && !LOOKS.some(l => l[0] === pick)) ? 0 : -1; } apply.hidden = warn.hidden = pick === choice; };
    const show = () => { if (!warn.hidden) warn.scrollIntoView({ block: 'nearest' }); }; // 「切り替える」が枠の下に隠れないように
    row.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
      e.preventDefault(); e.stopPropagation(); const i = (LOOKS.findIndex(l => l[0] === pick) + step + LOOKS.length) % LOOKS.length; pick = LOOKS[i][0]; sync(); buttons[i].focus({ preventScroll: true }); show();
    });
    apply.addEventListener('click', () => { apply.disabled = true; choose(pick); });
    row.append(...buttons);
    box.append(make('div', { id: 'sceneryTitle', className: 'scenery-title', textContent: '景色（おまけ）' }), row, make('p', { className: 'note', textContent: '旧市街の見た目だけが変わります。足場・ゾンビ・ランキングは同じです。' }), apply, warn);
    sync(); app.append(box); // pause-focus.js が操作タブへ移すまでは隠れている（pause-focus.css）
    window.skySceneryOption = { box, active, choice, get pick() { return pick; } };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();

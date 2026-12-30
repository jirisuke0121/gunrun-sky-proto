// ページを移るとき、出ていくページの町・画像・音をその場で手放す（2026-12-30、docs/PAGE_MEMORY_2026-12-30.md）。
// マップを変える・難易度で町が変わるときは、同じタブの中でページを移る。iPhone の Safari は前のページを丸ごと覚えておくので（「戻る」のため）、
// 1 ページ約 250 MB のゲームが 2 つ重なり、メモリの整理（1 回 33〜50 ms の停止）が 1 秒に 4〜5 回入っていた。
// 実プレイ（同じ iPhone・同じ旧市街）：開いたまま遊ぶ 71 ランは平均 57.6 コマ/秒、ページを移った直後の 13 ランは 39.4 コマ/秒。
//   ・働くのは skyBoot.leave（行き先の 1 枚）を出して、本当に移るときだけ。アプリの切り替え・画面を閉じるだけでは働かない。
//   ・「戻る」で空にしたページが戻ってきたら、読み込み直す。
//   ・?release=0 で前。
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('release') === '0') return;
  let armed = false, gone = false; const stats = { buffers: 0, bytes: 0, images: 0, sound: false, context: false };
  const drop = buffer => { if (!(buffer instanceof ArrayBuffer) || !buffer.byteLength) return; stats.buffers++; stats.bytes += buffer.byteLength; try { buffer.transfer?.(0); } catch {} };   // transfer(0)：整理を待たずに、その場で返す（Safari 17.4 から。無い端末では、下の描画と音の分だけ）
  const attempt = f => { try { f(); } catch {} };
  function release() {
    if (gone) return; gone = true;
    const S = window.__skyInternals, game = window.__game, renderer = game?.debug?.renderer, seen = new Set(), pictures = new Set();
    const attribute = a => { const list = a?.array || a?.data?.array; if (list && !seen.has(list.buffer)) { seen.add(list.buffer); drop(list.buffer); } };
    const picture = t => { const image = t?.isTexture && t.image; if (!image || pictures.has(image)) return; pictures.add(image); stats.images++; attempt(() => { if (image.close) image.close(); else if (image.getContext) image.width = image.height = 0; else if (image.data?.buffer) drop(image.data.buffer); }); };
    // 先に描画の領域（GPU 側）を返す
    attempt(() => { renderer.setAnimationLoop?.(null); renderer.forceContextLoss(); stats.context = true; });
    const body = node => {
      const g = node.geometry; if (g) { for (const k in g.attributes) attribute(g.attributes[k]); attribute(g.index); for (const k in g.morphAttributes) for (const a of g.morphAttributes[k]) attribute(a); }
      for (const m of [node.material].flat()) if (m) { for (const k in m) picture(m[k]); for (const k in m.uniforms) picture(m.uniforms[k]?.value); }
    };
    for (const root of [S?.ue, ...(S?.zombieModels?.() || []).map(m => m?.scene || m?.root || m)]) attempt(() => root?.traverse?.(body));
    attempt(() => { const canvas = renderer.domElement; canvas.width = canvas.height = 1; });
    attempt(() => { const sound = S?.Ut?.ctx; if (sound && sound.state !== 'closed') { sound.close(); stats.sound = true; } });
    attempt(() => { for (const k in game.NAV) if (Array.isArray(game.NAV[k])) game.NAV[k].length = 0; });
  }
  // 移る：replace＝前のページを「戻る」のために覚えさせない（assign だと、描画と音を持ったページでも丸ごと覚えておく。WebKit で確認）
  window.skyPageRelease = { arm() { armed = true; }, go(url) { location.replace(url); }, release, stats, get armed() { return armed; }, get gone() { return gone; } };
  // 記録を送る・途中の獲得をしまう処理（pagehide）が全部終わった後に：読み込みの最後に登録する＝一番後に呼ばれる
  // 次のページの記録（diagnostics.perf.load.prev）に、手放せたか（freed）・それでも覚えられたか（kept）を残す＝実機で効いたかを後で見る
  const last = () => setTimeout(() => addEventListener('pagehide', event => { if (!armed) return; release(); attempt(() => sessionStorage.setItem('sky.prev-page', event.persisted ? 'kept' : 'freed')); }), 0);
  if (document.readyState === 'complete') last(); else addEventListener('load', last);
  addEventListener('pageshow', event => { if (!event.persisted) return; if (gone) location.reload(); else armed = false; });
})();

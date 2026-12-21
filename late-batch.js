// Late static batching (2026-11-29). The rope stations, the rope swing and the tower tunnel build their fixed markers
// (masts, arms, orange floor stripes) after the static world has been merged, so each stripe was its own draw call:
// about 50 of the 320 draw calls of an average frame. Once the game extensions are ready, the markers tagged
// skyStaticBatch are merged per material and 32 m cell, like the rest of the town (world-batching.js).
// Only the picture is touched: these markers have no collision and nothing moves or recolours them.
// ?lateBatch=0 turns it off (also off with ?nomerge=1, like the first merge).
import { mergeStaticMaterialGroups } from './world-batching.js?v=20261221-coplanar-v1';
(() => {
  const query = new URLSearchParams(location.search);
  if (query.get('lateBatch') === '0' || query.get('nomerge') === '1') { window.skyLateBatch = { enabled: false }; return; }
  const state = window.skyLateBatch = { enabled: true, passes: 0, objects: 0, meshes: 0 };
  function pass() {
    const game = window.__skyInternals;
    if (!game || window.skyGuidedScene) return;
    try {
      const result = mergeStaticMaterialGroups(game, 32, { taggedOnly: true, name: 'Merged static markers' });
      state.passes++; state.objects += result.objects; state.meshes += result.groupsAfter;
    } catch (error) { console.warn('late static batch skipped', error); }
  }
  let tries = 0;
  (function wait() {
    if (document.body.dataset.skyGameExtensionsReady === 'true') { pass(); setTimeout(pass, 2500); return; } // the second pass picks up scripts that finished later
    if (tries++ < 600) setTimeout(wait, 100);
  })();
})();

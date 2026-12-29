// One set of visibility rules for the mark, screen taps and launch validation.
// Coordinates and radii are CSS pixels, including the portrait rotation adapter.
globalThis.SkyHookAssist = {
  create({ player, settings, anchors, project, occluded, screen, touch }) {
    let marked = null;
    const tapRadius = () => touch() ? Math.min(128, Math.max(104, Math.min(screen().width, screen().height) * 0.26)) : 70;
    // 12/29 旧市街の滑り台で、筒へ向かって滑っている間は、印も出さず、どのタップでも掛けない（town-line.js の holds）
    const sliding = () => !!globalThis.skyTownLine?.holds?.();
    function inspect(anchor) {
      const dx = anchor[0] - player.pos.x, dy = anchor[1] - player.pos.y - player.eye, dz = anchor[2] - player.pos.z;
      const distance = Math.hypot(dx, dy, dz), point = project(anchor);
      let reason = null;
      if (distance > (globalThis.skyHookRange || settings.hookRange)) reason = 'out_of_range';  // 寺は temple-world.js の skyHookRange（12/18、45 m）
      else if (distance < 2.5) reason = 'too_close';
      else if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) reason = 'offscreen';
      else if (occluded(dx / distance, dy / distance, dz / distance, distance - 0.6)) reason = 'occluded';
      const view = globalThis.skyFollowCamera?.active ? globalThis.skyFollowCamera.view : player;
      const dot = (-Math.sin(view.yaw) * Math.cos(view.pitch) * dx + Math.sin(view.pitch) * dy - Math.cos(view.yaw) * Math.cos(view.pitch) * dz) / (distance || 1);
      const { width, height } = screen();
      return { anchor, reason, distance, angle: Math.acos(Math.max(-1, Math.min(1, dot))), x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 };
    }
    const valid = anchor => anchors.includes(anchor) && !sliding() && !inspect(anchor).reason;
    function target() {
      if (player.state === 'hook' || player.state === 'ledge' || sliding()) { marked = null; return null; }
      const limit = globalThis.skyFixedCamera?.active ? Math.PI : touch() ? 55 * Math.PI / 180 : 0.61;
      let best = null, previous = null;
      for (const anchor of anchors) {
        const candidate = inspect(anchor);
        if (candidate.reason) continue;
        if (anchor === marked) previous = candidate;
        if (candidate.angle <= limit && (!best || candidate.angle < best.angle)) best = candidate;
      }
      // Keep the same visible mark across small hand/camera movements. A wall,
      // range limit or leaving the viewport invalidates it immediately.
      const slack = touch() ? 8 * Math.PI / 180 : 0;
      if (previous && previous.angle <= limit + slack && (!best || previous.angle <= best.angle + slack)) best = previous;
      marked = best?.anchor || null;
      return marked;
    }
    function pick(x, y) {
      if (sliding()) return null; const radius = tapRadius();
      let best = null, nearest = radius;
      for (const anchor of anchors) {
        const candidate = inspect(anchor);
        if (candidate.reason) continue;
        const offset = Math.hypot(candidate.x - x, candidate.y - y);
        if (offset <= nearest) { nearest = offset; best = anchor; }
      }
      return best;
    }
    function diagnostic(x, y) {
      if (sliding()) return { reason: 'sliding', anchor: null, distance: null, pixel: null };
      let best = null;
      for (const anchor of anchors) {
        const candidate = inspect(anchor), offset = Math.hypot(candidate.x - x, candidate.y - y);
        if (offset > tapRadius() + 40 || (best && offset >= best.pixel)) continue;
        best = { reason: candidate.reason || (offset > tapRadius() ? 'aim_offset' : 'unknown'), anchor: anchors.indexOf(anchor), distance: Math.round(candidate.distance * 10) / 10, pixel: Math.round(offset) };
      }
      return best || { reason: 'no_anchor_near_tap', anchor: null, distance: null, pixel: null };
    }
    // 12/22：キーで押したのに正面（35°）に印が無いときは、まわりの届くフックのうち、見ている向きに一番近い物へ掛ける。
    // Y8 の空振り 742 回から 90 か所を実ゲームで開くと、59 か所（66%）は 22 m 以内に見通せるフックがあり、向きだけが外れていた（docs/FEEL_PASS_2026-12-22.md）。
    // スマホは印が出ているときだけのまま（視点を動かす短いタップで後ろへ飛ばない）。寺の 45 m も、横・後ろは AROUND_MAX まで。
    const AROUND = !/[?&]hookAround=0(&|$)/.test(String(globalThis.location?.search || '')), AROUND_MAX = 30;
    function around() {
      if (!AROUND || touch() || globalThis.skyGuidedMode || globalThis.skyPracticeMode || sliding() || player.state === 'hook' || player.state === 'ledge') return null;
      const range = Math.min(AROUND_MAX, globalThis.skyHookRange || settings.hookRange), view = globalThis.skyFollowCamera?.active ? globalThis.skyFollowCamera.view : player;
      let best = null, least = Infinity;
      for (const anchor of anchors) {
        const dx = anchor[0] - player.pos.x, dy = anchor[1] - player.pos.y - player.eye, dz = anchor[2] - player.pos.z, distance = Math.hypot(dx, dy, dz);
        if (distance > range || distance < 4 || occluded(dx / distance, dy / distance, dz / distance, distance - 0.6)) continue;
        const flat = Math.hypot(dx, dz) || 1, angle = Math.acos(Math.max(-1, Math.min(1, (-Math.sin(view.yaw) * dx - Math.cos(view.yaw) * dz) / flat)));
        const score = angle + distance * .01; if (score < least) { least = score; best = anchor; }
      }
      return best;
    }
    return { target, pick, valid, diagnostic, tapRadius, inspect, around };
  },
};

// The dedicated registry owns all wall-jump permissions. Never restore stale
// locations here when it is unavailable, and never overwrite a loaded registry.
globalThis.__skyCanWallJumpAtSpot ??= () => false;
globalThis.__skyTryRegisteredWallJump ??= () => false;

// 追手の体の動き（骨の計算）を、画面に出る分だけにする（2026-12-24、docs/DEVICE_FPS_2026-12-24.md）。
//   1) 追手の計算は 1/60 秒ずつに分けて進む＝1 秒に 20 コマの端末では 1 コマに 3 回。前は 3 回とも骨を動かしていたが、描かれるのは
//      最後の 1 回だけ＝遅い端末ほど 1 コマの仕事が増える作りだった。途中の回は時間だけためて、最後の回にまとめて進める。
//   2) カメラに入らない追手（ページの zCull。前から描いていない）は骨を動かさず、時間だけためる。見えた瞬間に追い付く。
//      人を追う追手の多くは、三人称のカメラの後ろにいる。人から 6 m 以内は見えなくても今までどおり（蹴り上げ・踏み台・飛び込みが、
//      相手の頭の骨の今の位置を読む。見えない追手のうち約 7%）。
// 触るのは動き（anim）だけ：位置・向き・道・噛みつき・当たり・乱数・点は同じ（bench/zombie-pose-browser.cjs が、あり・なしで
// 追手と人の全部の数字が一致することを確かめる）。犬は対象外（飛びつきの高さ＝当たりを、動きの中で進めている）。?zombiePose=0 で前。
(() => {
  const on = new URLSearchParams(location.search).get('zombiePose') !== '0', MAX = 2, NEAR = 6;   // MAX：ためる時間の上限（秒）。くり返しの動きなので、これ以上は見分けがつかない
  const stats = { drawn: 0, merged: 0, unseen: 0 };
  let mid = false, attached = false;
  function attach() {
    const S = window.__skyInternals, proto = S?.ri?.prototype; if (attached || !proto?.anim || !S.zCull) return;
    attached = true;
    const base = proto.anim;
    proto.anim = function animShown(dt) {
      const body = this.m, root = body?.root;
      if (!root || this.dog || this.dogBody) return base.call(this, dt);
      const held = (this.poseHeld || 0) + dt, turns = (this.poseTurns || 0) + 1;
      if (mid) { this.poseHeld = held; this.poseTurns = turns; stats.merged++; return; }
      if (!this.rise && this.pos.distanceToSquared(S.c.pos) > NEAR * NEAR && S.zCull(this)) {
        this.poseHeld = Math.min(held, MAX); this.poseTurns = 4; stats.unseen++;
        root.visible = false; root.position.copy(this.pos); root.rotation.y = this.yaw;
        return;   // 描かない体の骨の行列は、描画の側が飛ばす（three-core.js の skyMatrix）
      }
      // 遠い追手は 2〜4 回に 1 回だけ動かす（ページの zAnimMeshy の fr）。まとめた回の中に番が来ていれば、いま動かす。
      if (turns > 1 && Number.isFinite(body.fr)) { const last = body.fr + turns, four = last - last % 4; body.fr = (four > body.fr ? four : last - last % 2) - 1; }
      this.poseHeld = 0; this.poseTurns = 0; stats.drawn++;
      return base.call(this, held);
    };
  }
  // ページの刻みのループが呼ぶ：true＝同じコマの途中の回・false＝最後の回（とループの後）。
  window.skyZombiePose = { on, stats, step(middle) { if (!on) return; if (!attached) attach(); mid = middle; }, get attached() { return attached; } };
})();

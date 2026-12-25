// 画面いっぱいの部品（噛まれた赤・暗転・追手の赤・DASH の線・爆発の光・かわしの暗がり）の濃さは、ここから書く（2026-12-25、docs/DEVICE_FPS_2026-12-24.md の 8 章）。
//   自分の層が無い部品の濃さを毎コマ変えると、ブラウザは、同じ層に載った HUD と縁の暗がりごと、画面 1 枚を毎コマ塗り直す（噛まれた直後の 1.4 秒・DASH の間と後の約 9 秒）。
//   ① 見えない間は置かない（display:none）② step 刻みで、変わったときだけ書く（0 に近づき続ける値は 0 にする）③ 見えている間は自分の層で動かす（will-change）。
//   見た目だけ。遊びの決まり・点には触らない。ページの本体（module）より先に読む。
window.skyVeil = (el, value, step = .02) => {
  const v = value >= step ? Math.min(1, +(Math.round(value / step) * step).toFixed(3)) : 0;
  if (!el || el.skyShown === v) return v;
  if (el.skyShown === undefined) el.style.willChange = 'opacity';
  el.skyShown = v; el.style.opacity = String(v); el.style.display = v ? '' : 'none';
  return v;
};

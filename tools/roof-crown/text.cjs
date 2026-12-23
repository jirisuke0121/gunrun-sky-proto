// 3 案のページの文。数字は {案/流れ.項目} で run.cjs の結果から入れる。確かめの結果は FACTS（docs/ROOF_CROWN_2026-12-23.md と同じ値）
const F = require('./facts.cjs');
exports.plans = [
  { id: 'tower', name: 'A 鐘楼（おすすめ）', tag: '赤で上がり、鉄棒で橋まで飛ぶ', flows: ['A4', 'A3', 'A1', 'A2'], labels: [{ t: '鐘楼 11.4 m', at: [0, 11.8, 4.5] }, { t: '東の橋', at: [26, 12.4, -5.5] }] },
  { id: 'runway', name: 'B 大滑走路', tag: '17 m から滑り、縁で跳んで橋へ飛び込む', flows: ['B4', 'B3'], labels: [{ t: '折り返し 17 m', at: [-5.6, 17.4, 3] }, { t: '東の橋', at: [26, 12.4, -5.5] }] },
  { id: 'pipe', name: 'C 空のハーフパイプ', tag: '大屋根を滑り、谷を跳んで往復', flows: ['C2', 'C1', 'C3'], labels: [{ t: '西の大屋根', at: [-11, 16.4, 0] }, { t: '東の大屋根', at: [11, 16.4, 0] }] },
];
exports.head = `<h1>中央屋上の作り直し 3案</h1><p><b>A 鐘楼に決まりました。</b>このページの数字は、選ぶ前の3案を比べた時のものです。仕上げた後の数字は <code>docs/ROOF_CROWN_2026-12-23.md</code> の6章にあります。</p><p>おすすめは <b>A 鐘楼</b>です。赤の踏み台がいちばんの見せ場になり、足す物が最も少なく、あとからBの滑走路を上に載せられます。下の図は、実ゲームの走者が走った線です。</p>`;
exports.main = (res, P) => {
  const img = F.img || {}, col = (k, h, body) => `<div>${img[k] ? `<img src="${img[k]}" alt="${h}の実ゲーム画面（試作）">` : ''}<h3>${h}</h3><ul>${body.map(t => `<li>${t}</li>`).join('')}</ul></div>`;
  const row = (n, a, b, c) => `<tr><td>${n}</td><td class="n">${a}</td><td class="n">${b}</td><td class="n">${c}</td></tr>`;
  return `<section class="band rec"><div class="in"><h2>Aをすすめる理由</h2><p>${F.why.join('</p><p>')}</p></div></section>
<section class="band"><div class="in"><h2>3案の数字</h2><div class="wrap"><table class="stack"><thead><tr><th>見るところ</th><th>A 鐘楼</th><th>B 大滑走路</th><th>C ハーフパイプ</th></tr></thead><tbody>${
    row('いちばん長くつながる流れ', '{tower/A4.sec} 秒・技 {tower/A4.tech}', '{runway/B4.sec} 秒・技 {runway/B4.tech}', '{pipe/C2.sec} 秒・技 {pipe/C2.tech}')
    + row('その流れがつながった回数', '{tower/A4.ok}/{tower/A4.runs}', '{runway/B4.ok}/{runway/B4.runs}', '{pipe/C2.ok}/{pipe/C2.runs}')
    + row('いちばん速い瞬間（走りは 6 m/s）', '{tower/A4.maxV} m/s', '{runway/B4.maxV} m/s', '{pipe/C2.maxV} m/s') + F.rows.map(r => row(...r)).join('')}</tbody></table></div><p class="mute"><small>走者は、始める位置・向き・踏み切り・赤を押す時刻をばらつかせて 24 回ずつ。追手は踏み台の 1 体だけ、ノーマル。ほかの計測が動いていない時に 1 本ずつ測った数字だけを載せています。</small></p></div></section>
<section class="band alt"><div class="in"><h2>良い所と弱い所</h2><div class="cols">${F.cols.map(c => col(...c)).join('')}</div></div></section>
<section class="band"><div class="in"><h2>落とした流れ</h2><div class="wrap"><table class="stack"><thead><tr><th>流れ</th><th>つながった回数</th><th>秒</th><th>落とした理由</th></tr></thead><tbody>${F.dropped.map(r => row(...r)).join('')}</tbody></table></div></div></section>
<section class="band alt"><div class="in"><h2>まだ確かめていないこと</h2><ul>${F.open.map(t => `<li>${t}</li>`).join('')}</ul><p><b>試し方：</b>このブランチのゲームを開くとき、URL に <code>?crown=tower</code>・<code>?crown=runway</code>・<code>?crown=pipe</code> を付けると、その案の町になります（付けなければ今の町のまま）。</p></div></section>`;
};

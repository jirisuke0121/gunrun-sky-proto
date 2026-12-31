// 壁の技の決まりが、どの壁でもそろっている（12/31、docs/WALL_KICKS_2026-12-28.md 15 章）。道具（tools/wall-kicks/）を本物の入力で回して、結果を見る。
//   ① 壁に付いてからの押しは、その場で蹴る（待つのは、付いて 0.3 秒と、間の壁に当たる所だけ）② 走り切ってから 0.35 秒（橋の壁だけ 0.2 秒）まで蹴れる ③ 途中から蹴る線に壁が掛からない ④ 始まりの床・縁・帯の根もとのどこからでも出て、奈落へ落ちない
//   ⑤ 同じ壁を、着いたらまた使える（?wallAgain=0 で前）
//   QUERY='&kickNow=0&kickEven=0' を付けると落ちる
const assert = require('assert'), { execFile } = require('child_process'), path = require('path'); let port = +process.env.PORT || 9760;
const run = (tool, ...args) => new Promise(done => execFile(process.execPath, [path.join(__dirname, '../tools/wall-kicks', tool), ...args], { env: { ...process.env, PORT: String(port++) }, maxBuffer: 1 << 26 }, (err, out, bad) => { const m = /^JSON (.*)$/m.exec(out); done({ ok: !err, out: out + bad, r: m && JSON.parse(m[1]) }); }));
(async () => {
  const [early, earlyT, now, nowT] = await Promise.all([run('early.cjs'), run('early.cjs', 'temple.html'), run('kick-now.cjs'), run('kick-now.cjs', 'temple.html')]);
  for (const e of [early, earlyT]) { console.log(e.out.trim()); assert(e.ok, '途中から蹴る線に、壁が掛からない'); }
  const RUN = { 西の路地: .46, 東の塔の裏: .44, 窓: .56, 橋の北の壁: .8, 北の家の壁: .74, 谷の壁: .94, '谷の壁（西向き）': .9, 橋の東の端の壁: .46, '橋の北の壁（西向き）': .46, 東門: .58, 東の崖: .54 }, rows = [...now.r, ...nowT.r]; assert.deepEqual([...new Set(rows.map(r => r[0]))].sort(), Object.keys(RUN).sort(), '壁を足したら、ここにも足す');
  for (const [n, at, lag, land, fell] of rows) { const why = `${n}：付いて ${at} 秒の押し → ${lag}（${land}）`, short = /^橋の北の壁/.test(n); assert.equal(fell, 0, why); if (at < 0) { assert(lag !== null, why); continue; }
    if (at <= RUN[n] + (short ? .181 : .301)) assert(lag !== null, '蹴れる ' + why); else continue;
    const least = n === '東門' ? RUN[n] : /谷の壁|北の家/.test(n) ? .55 : .32; /* 東門は塔に、北の家は間の家に当たるので待つ・谷は遠すぎる間だけ走る */ assert(lag <= Math.max(.04, least - at + .05), '待たせない ' + why); }
  console.log('蹴り：どの壁でも、押した所で蹴る', rows.length);
  const E = await Promise.all([run('edges.cjs', 'index.html', 'bridge'), run('edges.cjs', 'index.html', 'north'), run('edges.cjs', 'index.html', 'valley')]), F = await Promise.all([run('edges.cjs', 'index.html', 'valleyBack'), run('feet.cjs', 'index.html', 'bridge'), run('feet.cjs', 'index.html', 'window')]);
  for (const e of [...E, F[0]]) for (const n in e.r) { const o = e.r[n]; console.log(n, Object.entries(o).map(([k, v]) => k + ' ' + v.length).join('・')); for (const k in o) assert(k === '範囲の中 技' || !/範囲の中/.test(k), `${n} ${k} ${o[k]}`); assert((o['外 落下'] || []).length <= 1 /* 橋の屋上の南の隅（10.8, −4.5）だけ。前は、坂との間の 6 点 */, `${n} 縁で落ちる ${o['外 落下']}`); }
  const B = F[1].r['橋の北の壁']; for (const w of ['壁へ', '倒さず']) assert.deepEqual(Object.keys(B[w]), ['技'], '橋：帯の根もとの東側でも ' + JSON.stringify(B[w])); assert(!B.逆.技, '来た方へ走る人のジャンプは取らない');
  const W = F[2].r['窓']; assert(W.倒さず.技?.length >= 15 && !W.帯の向き.技 && W.壁へ.技.length >= 20, '窓：倒さず壁を向いていれば駆け上がり・沿えば横走り'); for (const e of await Promise.all([run('again.cjs'), run('again.cjs', 'temple.html')])) { console.log(e.out.replace(/JSON.*/, '').trim()); for (const k in e.r) assert.deepEqual(e.r[k], [true, true, true], '同じ壁を続けて使える ' + k); }   // ⑤ 16 章
  console.log('walls-even: ok');
})().catch(e => { console.error(e); process.exit(1); });

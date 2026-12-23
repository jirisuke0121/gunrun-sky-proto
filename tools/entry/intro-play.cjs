// 入門を「画面の指示どおりに動く初見の人」で通しで遊び、段ごとの秒数・止まる回数・読む文字数を測る。
//   node tools/entry/intro-play.cjs [--query=&entry=short] [--port=23111] [--shots=フォルダ] [--lang=ja] [--out=file.json]
// 操作は画面の案内（目印の向き・押すボタン）だけを見る（bench/guided-intro-cues-browser.cjs と同じ入力）。
// 人の時間＝ゲームの中の秒数＋画面が止まるたびの「読む・ボタンを探す」時間（READ：1 秒に 10 文字＋1.2 秒の仮定）。
// 転ばず一度で通る人の数字なので、実際の初見の人はこれより長い（下限）。
const fs = require('node:fs'), { serve, launch, quiet } = require('./browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const port = +arg('port', 23111), query = arg('query', ''), shots = arg('shots', ''), lang = arg('lang', 'ja'), out = arg('out', '');
const play = async () => {
  const g = __game, c = g.P, sky = __skyInternals, dt = 1 / 60, I = skyGuidedIntro, stages = []; let prev = '', cur = null, pauseSeq = -1, lastPress = -1, prevCue = '', stageT = 0;
  const clear = () => { Object.assign(sky.inputState, { on: false, x: 0, y: 0, id: null }); for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) g.keys[k] = false; };
  const words = () => (document.getElementById('learnTitle').textContent + document.getElementById('learnHint').textContent);
  const coachWords = () => { const e = document.querySelector('#learnCoachCopy'); return e && !document.getElementById('learnCoach').hidden ? e.textContent : ''; };
  for (let n = 0; n < 22000 && !I.finished && !I.completing; n++) {
    const stage = I.stage, q = I.cue; if (!q) { await new Promise(requestAnimationFrame); continue; }
    if (stage !== prev) { g.cam(dt); skyHumanView.update(dt); g.frameOnce(0); if (cur) cur.end = g.GAME.t; cur = { stage, start: g.GAME.t, end: 0, pauses: 0, chars: 0, read: 0, texts: [], retries: skyPractice.retries, x: c.pos.x }; stages.push(cur); prev = stage; prevCue = ''; stageT = g.GAME.t;
      if (window.shot) { await new Promise(requestAnimationFrame); await window.shot(String(stages.length).padStart(2, '0') + '-' + stage); } }
    if (g.GAME.t - stageT > 40) throw Error('stuck in ' + stage + ' ' + JSON.stringify({ q, pos: c.pos.toArray(), state: c.state }));
    const w = words(); if (cur.texts.at(-1) !== w) { cur.texts.push(w); cur.chars += w.length; }
    if (I.blocked && I.pauseSequence !== pauseSeq) { pauseSeq = I.pauseSequence; cur.pauses++; cur.read += 1.2 + coachWords().length / 10; if (window.shot && cur.pauses === 1) { await new Promise(requestAnimationFrame); await window.shot(String(stages.length).padStart(2, '0') + '-' + stage + '-pause'); } }
    clear(); const dx = q.at[0] - c.pos.x, dz = q.at[2] - c.pos.z, d = Math.hypot(dx, dz), fixed = window.skyFixedCamera?.active;
    if (q.motion === 'forward') { g.keys.KeyW = true; if (!fixed) c.yaw = skyPracticeCourse.start.yaw; }
    else if (q.motion === 'toward' && d > .22) { c.yaw = Math.atan2(-dx, -dz); g.keys.KeyW = true; }
    else if (q.motion === 'free') { const e = skyPractice.targets.reduce((a, b) => Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) < Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) ? a : b), cx = 262, cz = 0; c.yaw = Math.atan2(-((c.pos.x - e.pos.x) + (cx - c.pos.x) * .5), -((c.pos.z - e.pos.z) + (cz - c.pos.z) * .5)); g.keys.KeyW = true; }
    const key = stage + ':' + document.getElementById('learnUI').dataset.cue + ':' + q.press;
    if (q.action && q.press && key !== prevCue && (I.blocked || g.GAME.t - lastPress > .055)) { g.cam(dt); skyHumanView.update(dt); g.frameOnce(0); await window.tapId(q.action); lastPress = g.GAME.t; prevCue = key; }
    else if (!q.action) prevCue = '';
    if ((stage === 'hook' && c.state !== 'hook') || (stage === 'blast' && !(g.stats.blastLaunches > 0))) { g.cam(dt); skyHumanView.update(dt); g.frameOnce(0); if (n % 6 === 0) await new Promise(requestAnimationFrame);
      const id = stage === 'hook' ? 'hookMark' : 'blastMark', e = document.getElementById(id); if (e && (id === 'hookMark' ? e.classList.contains('on') : +e.style.opacity > .5) && g.GAME.t - lastPress > .5) { await window.tapId(id); lastPress = g.GAME.t; } }
    g.advance(dt);
  }
  clear(); if (cur) cur.end = g.GAME.t; if (window.shot) { await new Promise(requestAnimationFrame); await window.shot('99-done'); }
  return { stages: stages.map(s => ({ ...s, retries: undefined })), retries: skyPractice.retries, total: I.total, completing: I.completing, finished: I.finished };
};
(async () => {
  const server = await serve(port), browser = await launch();
  try {
    const context = await browser.newContext({ locale: lang === 'ja' ? 'ja-JP' : 'en-US', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await context.addInitScript(() => { window.__hold = true; }); await quiet(context);
    await context.route(/\/index\.html/, r => r.fulfill({ status: 204 }));   // 終わると自動で本番へ移る案（short）でも、結果を読み終えるまでこのページに残る
    const p = await context.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(120000);
    await p.goto(server.url + `canyon.html?learn=1&camera=after&lang=${lang}&return=town&guides=0&hookGuide=0&controlpick=0${query}`);
    await p.waitForFunction(() => window.skyGuidedIntro && __game.mode === 'play');
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/00-choice.png` }); await p.exposeFunction('shot', id => p.screenshot({ path: `${shots}/${id}.png` })); }
    const adopt = p.locator('[data-learn-adopt="after"]'); if (await adopt.isVisible()) await adopt.click();
    await p.exposeFunction('tapId', id => p.locator('#' + id).boundingBox().then(r => { if (!r) throw Error('no ' + id); return p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); }));
    const r = await p.evaluate(play); r.errors = errors;
    let game = 0, read = 0, pauses = 0, chars = 0;
    console.log('段\tゲーム秒\t読む秒\t停止\t文字');
    for (const s of r.stages) { const t = s.end - s.start; game += t; read += s.read; pauses += s.pauses; chars += s.chars; console.log([s.stage, t.toFixed(1), s.read.toFixed(1), s.pauses, s.chars].join('\t')); }
    console.log(['計 ' + r.stages.length + ' 段', game.toFixed(1), read.toFixed(1), pauses, chars, '人の時間 約 ' + (game + read).toFixed(0) + ' 秒（下限）', 'やり直し ' + r.retries].join('\t'));
    if (errors.length) console.log('errors', errors.slice(0, 4)); if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1));
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });

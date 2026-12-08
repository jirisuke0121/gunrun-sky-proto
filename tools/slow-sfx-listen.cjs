// スローの音（dodge-show.js の slowVoices）を、曲と追手の声の上で鳴らして、聞き比べの音声ファイルにする（12/08）。
// ゲームと同じ部品（slowBus・slowVoices・DODGE_SLOW）を OfflineAudioContext で鳴らす。並びは「前の軽い音（決めの一瞬）」→「時空が歪む音（見せ場）」。
//   node tools/slow-sfx-listen.cjs [出力.wav]   （既定 browser-evidence/dodge-film/slow-sfx-listen.wav。m4a にするのは ffmpeg）
// 出力の数字：区間ごとの音の大きさ（RMS）。歪みの間に世界の音がこもって下がり、抜けで戻るかを見る。
const { spawn } = require('node:child_process'), { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const out = process.argv[2] || 'browser-evidence/dodge-film/slow-sfx-listen.wav';
const port = Number(process.env.SKY_TEST_PORT || 18971);
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore', cwd: path.resolve(__dirname, '..') });
  let browser;
  try {
    await new Promise(r => setTimeout(r, 700));
    browser = await chromium.launch({ headless: true });
    const p = await browser.newPage();
    await p.goto(`http://127.0.0.1:${port}/privacy.html?dodgeShow=1`);
    const r = await p.evaluate(async () => {
      const m = await import('./dodge-show.js?v=listen');
      const sr = 44100, segs = [['light', 'peak'], ['warp', 'big']], seg = 4.2, ctx = new OfflineAudioContext(2, Math.ceil(sr * seg * segs.length), sr);
      const load = async u => ctx.decodeAudioData(await (await fetch(u)).arrayBuffer());
      const [music, snarl, groan] = await Promise.all([load('./assets/music/determined-pursuit.m4a'), load('./assets/sfx/bite/snarl-1.mp3'), load('./assets/sfx/bite/groan-1.mp3')]);
      const info = [];
      segs.forEach(([kind, name], i) => {
        // 区間ごとに通り道を作り直す（ゲームでは 1 本を使い回す）。
        const t0 = i * seg, master = ctx.createGain(); master.gain.value = 1;
        const bus = m.slowBus(ctx, master, ctx.destination);
        const play = (buf, at, gain, offset = 0, len) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = gain; s.connect(g); g.connect(master); s.start(at, offset, len); };
        play(music, t0, .55, 20, seg - .05);
        play(groan, t0 + .3, .5); play(snarl, t0 + 1.05, .7); play(groan, t0 + 1.9, .45);
        const spec = m.DODGE_SLOW[name], at = t0 + 1.2;
        info.push({ kind, name, at, parts: m.slowVoices(bus, spec, kind, at, 1), len: +(spec.in + spec.hold + spec.out).toFixed(2) });
      });
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1), rms = (a, b) => { let s = 0, n = 0; for (let k = Math.floor(a * sr); k < Math.min(L.length, b * sr); k++) { s += L[k] * L[k]; n++; } return +(Math.sqrt(s / Math.max(1, n))).toFixed(4); };
      for (const x of info) x.rms = { before: rms(x.at - .8, x.at - .05), during: rms(x.at + .2, x.at + .6), after: rms(x.at + x.len + .3, x.at + x.len + 1.1) };
      let peak = 0; for (let k = 0; k < L.length; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
      const norm = .89 / Math.max(peak, 1e-6), pcm = new Int16Array(L.length * 2);
      for (let k = 0; k < L.length; k++) { pcm[2 * k] = Math.max(-1, Math.min(1, L[k] * norm)) * 32767; pcm[2 * k + 1] = Math.max(-1, Math.min(1, R[k] * norm)) * 32767; }
      return { info, peak: +peak.toFixed(3), pcm: Array.from(new Uint8Array(pcm.buffer)), sr };
    });
    const data = Buffer.from(r.pcm), head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8); head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(r.sr, 24); head.writeUInt32LE(r.sr * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.concat([head, data]));
    console.log(JSON.stringify({ out, peak: r.peak, info: r.info }));
  } finally { await browser?.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

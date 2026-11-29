// Deterministic check of run-music.js (the synthesized music, ?bgm=synth) with a fake AudioContext and a fake clock: the per-bar pattern of each
// layer, the break after a release, the stinger grid, stall recovery, and that the old drone yields to it.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(__dirname + '/../run-music.js', 'utf8');

function fakeAudio() {
  const param = v => ({ value: v, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; }, exponentialRampToValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, cancelScheduledValues() {} });
  const counts = { osc: 0, src: 0 };
  const node = extra => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(1), frequency: param(0), detune: param(0), Q: param(1), playbackRate: param(1), delayTime: param(0), ...extra });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running',
    createGain: () => node(), createBiquadFilter: () => node(), createDelay: () => node(),
    createOscillator: () => { counts.osc++; return node(); }, createBufferSource: () => { counts.src++; return node(); },
    createBuffer: (ch, n, sr) => { const d = new Float32Array(n); return { length: n, sampleRate: sr, getChannelData: () => d }; },
  };
  return { ctx, counts };
}
// The synthesized music is ?bgm=synth since 2026-11-29 (the default is a recorded track, checked in the browser bench).
function load({ query = '?bgm=synth', state = 'normal' } = {}) {
  const { ctx, counts } = fakeAudio();
  let now = 0, intervals = [], loadFn = null;
  const c = { vel: { x: 0, y: 0, z: 0 }, state }, z = { over: false };
  const win = {
    location: { search: query }, __skyInternals: { c, z, Ut: { ctx, master: {}, noise: {} }, modeRef: () => 'play' },
    addEventListener: (ev, fn) => { if (ev === 'load') loadFn = fn; },
  };
  const doc = { body: { dataset: {} }, addEventListener: (ev, fn) => fn() };
  const sandbox = { window: win, document: doc, location: win.location, URLSearchParams, Math, performance: { now: () => now * 1000 }, setInterval: fn => intervals.push(fn) };
  vm.runInNewContext(src, sandbox);
  loadFn?.();
  const advance = sec => { for (let i = 0; i < Math.round(sec / .05); i++) { now += .05; ctx.currentTime += .05; intervals.forEach(f => f()); } };
  return { win, doc, ctx, counts, c, z, advance };
}

// ?bgm=old: nothing installed, the drone stays
{ const g = load({ query: '?bgm=old' }); assert.equal(g.win.skyRunMusic, undefined); assert.equal(g.doc.body.dataset.skyRunMusic, 'old'); }

const g = load(), M = g.win.skyRunMusic;
assert.ok(M.on, 'installed');
const BAR = M.step * 16;
const measure = (speed, chain, threat, bars = 8) => {
  M.force.speed = speed; M.force.chain = chain; M.force.threat = threat;
  g.advance(3);                                         // let the levels settle
  const a = { ...M.stats.notes }, b0 = M.stats.bars;
  g.advance(BAR * bars);
  const nb = M.stats.bars - b0;
  return Object.fromEntries(Object.keys(a).map(k => [k, +((M.stats.notes[k] - a[k]) / nb).toFixed(2)]));
};
const calm = measure(0, 0, 0);
assert.deepEqual([calm.kick, calm.clap, calm.open, calm.hat, calm.bass, calm.arp], [4, 0, 0, 0, 0, 0], 'calm bar: four kicks only ' + JSON.stringify(calm));
const run = measure(5.8, 0, 0);
assert.ok(run.kick === 4 && run.clap === 2 && run.fill <= .75 && run.open === 4 && run.hat === 4 && Math.abs(run.bass - 12) < .3 && run.arp === 0, 'run bar ' + JSON.stringify(run));
const rush = measure(9, 0, 0);
assert.ok(rush.hat >= 8 && rush.bass >= 11.7, 'rush bar: 16th hats ' + JSON.stringify(rush));
const flow = measure(9, 5, 0);
assert.ok(flow.arp >= 15.7 && flow.arp <= 16 && flow.arpHi === flow.arp, 'flow bar: 16 arp steps, an octave on top from 4 links ' + JSON.stringify(flow));
const flow2 = measure(9, 2, 0);
assert.ok(flow2.arp >= 15.7 && flow2.arp <= 16 && flow2.arpHi === 0, 'flow of 2 links: one arp voice per step ' + JSON.stringify(flow2));
// 8-bar sections: bars 8-15 use the octave bass; the last bar of each 8 ends with a 3-hit clap roll
{ const fills = M.stats.notes.fill; M.force.speed = 5.8; g.advance(BAR * 16); const per16 = M.stats.notes.fill - fills;
  assert.ok(per16 >= 5 && per16 <= 7, 'two clap rolls per 16 bars ' + per16); }
// threat makes it quieter and thins the bass
M.force.threat = 0; g.advance(2); const loud = M.nodes.bus.gain.value;
M.force.threat = 1; g.advance(2); const quiet = M.nodes.bus.gain.value;
assert.ok(quiet < loud * .7, `chase ducks the music ${loud} -> ${quiet}`);
M.force.threat = 0; g.advance(1);
// release: one silent bar with a riser, then a crash
const n0 = { ...M.stats.notes }, br0 = M.stats.breaks;
M.release(); g.advance(BAR * 3);
assert.equal(M.stats.breaks - br0, 1, 'one break');
assert.equal(M.stats.notes.riser - n0.riser, 1, 'one riser'); assert.equal(M.stats.notes.crash - n0.crash, 1, 'one crash');
assert.ok(M.stats.notes.kick - n0.kick <= 8 + 1, 'the break bar has no kicks');
// stinger on the 8th grid
for (let i = 0; i < 20; i++) {
  g.advance(.05 * (1 + (i % 3)));
  const t = g.ctx.currentTime, q = M.quantize(t), grid = M.step * 2;
  assert.ok(q >= t && q - t <= grid + 1e-6, 'within one 8th');
}
// the clock: 60 s left -> up a semitone, 20 s left -> 164 BPM, each once, at a bar line
{ const h = load(), H = h.win.skyRunMusic; H.force.speed = 5.8; H.force.remaining = 90; h.advance(3);
  assert.equal(H.state.stage, 0); assert.equal(H.state.bpm, 156);
  assert.equal(H.state.semitones, 0);
  H.force.remaining = 59; h.advance(H.step * 16 * 2); assert.equal(H.state.stage, 1, 'stage 1 at 60 s'); assert.equal(H.state.semitones, 1, 'up a semitone'); assert.equal(H.state.bpm, 156);
  H.force.remaining = 19; h.advance(H.step * 16 * 2); assert.equal(H.state.stage, 2); assert.equal(H.state.bpm, 164, '164 BPM in the last 20 s');
  H.force.remaining = 100; h.advance(H.step * 16 * 2); assert.equal(H.state.stage, 2, 'never back down within a run');
  h.z.over = true; h.advance(.3); h.z.over = false; H.force.remaining = 120; h.advance(.5); assert.equal(H.state.stage, 0, 'a new run starts at stage 0'); assert.equal(H.state.bpm, 156); }
// a 1 s main-thread stall: steps are skipped and counted, the bar stays on the clock
{ const before = M.state.bar * 16 + M.state.step; g.ctx.currentTime += 1; g.advance(.05);
  const after = M.state.bar * 16 + M.state.step; assert.ok(M.stats.skipped >= 7 && M.stats.skipped <= 9, 'stall skipped ' + M.stats.skipped);
  assert.ok(Math.abs((after - before) * M.step - 1.05) < M.step * 4, 'still on the clock'); }
// the run ends: music stops scheduling
g.z.over = true; g.advance(.2); const k = M.stats.notes.kick; g.advance(2); assert.equal(M.stats.notes.kick, k, 'silent after the run'); assert.equal(M.state.running, false);
// zipline counts as running even when slow
{ const h = load({ state: 'zip' }), H = h.win.skyRunMusic; h.advance(3); assert.ok(H.state.run > .9 && H.state.rush > .7, 'zip is full speed ' + JSON.stringify(H.state)); }
// wiring in the other modules
const enh = fs.readFileSync(__dirname + '/../enhancements.js', 'utf8'), ten = fs.readFileSync(__dirname + '/../tension-music.js', 'utf8');
assert.ok(enh.includes("!window.skyRunMusic?.on"), 'the old drone yields to the run music');
assert.ok(ten.includes('window.skyRunMusic?.release?.()') && ten.includes('window.skyRunMusic?.quantize?.(') && ten.includes('live && !window.skyRunMusic?.on'), 'tension-music.js: release, stinger grid and pad hand-off');
for (const page of ['index.html', 'canyon.html']) assert.ok(fs.readFileSync(__dirname + '/../' + page, 'utf8').includes('./run-music.js?v='), page + ' loads run-music.js');
// the default is the recorded track; without fetch / decoding it falls back to the synthesized music
{ const d = load({ query: '' }), D = d.win.skyRunMusic; assert.equal(D.mode, 'track'); d.advance(1); assert.equal(D.mode, 'synth', 'no fetch: falls back to the synthesized music'); d.advance(2); assert.ok(D.state.running && D.stats.notes.kick > 0, 'and it plays'); }
assert.ok(fs.existsSync(__dirname + '/../assets/music/determined-pursuit.m4a') && src.includes('assets/music/determined-pursuit.m4a'), 'the track ships');
console.log('run-music: ok', JSON.stringify({ calm, run, rush, flow, oscPerSec: +(g.counts.osc / g.ctx.currentTime).toFixed(1) }));

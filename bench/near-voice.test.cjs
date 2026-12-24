// 近づく声（near-voice-sfx.js、docs/NEAR_VOICE_2026-12-25.md）の決まり：近いほど大きい・間隔が詰まる・主役は飛び回らない・?nearVoice=0 で前の声・本編の乱数を使わない。
const assert = require('node:assert/strict'), fs = require('node:fs');
const { NEAR, level, gap, bright, pick } = require('../near-voice-sfx.js');
const src = fs.readFileSync('near-voice-sfx.js', 'utf8'), voice = fs.readFileSync('voice-sfx.js', 'utf8');
for (let d = .5; d < 34; d += .25) {
  assert.ok(level(d) >= level(d + .25) - 1e-9, `level falls with distance (${d})`);
  assert.ok(gap(d) <= gap(d + .25) + 1e-9, `gap grows with distance (${d})`);
  assert.ok(bright(d) >= bright(d + .25), `brightness falls with distance (${d})`);
}
assert.ok(level(3) / level(20) > 3.5, '3 m is far louder than 20 m (it was under 2x)');
assert.ok(level(1) <= 1.25 && level(NEAR.close) === 1, 'bounded close up');
assert.ok(gap(3) <= .85 && gap(6) < 1.3 && gap(12) >= 1.9 && gap(12) <= 3, 'bands');
assert.ok(NEAR.others <= .3, 'the rest stay under the lead');
const e = (id, heard) => ({ id, heard });
assert.equal(pick([e('a', 5), e('b', 4)], 'a').id, 'a', 'a small lead does not swap the voice');
assert.equal(pick([e('a', 8), e('b', 4)], 'a').id, 'b', 'a clearly nearer zombie takes over');
assert.equal(pick([e('b', 9)], 'gone').id, 'b'); assert.equal(pick([], 'a'), null);
assert.ok(/nearVoice=0\(&\|\$\)/.test(src) && !/nearVoiceChip|KeyV/.test(src), 'on by default, ?nearVoice=0 turns it off, no comparison switch is left');
assert.ok(!/Math\.random/.test(src), 'never draws from the game random stream');
for (const page of ['index.html', 'temple.html', 'canyon.html']) {
  const html = fs.readFileSync(page, 'utf8');
  assert.ok(html.indexOf('./near-voice-sfx.js?v=') > html.indexOf('./voice-sfx.js?v='), page + ' loads it after voice-sfx.js');
  for (const n of ['Tt.groan(.85,', 'Tt.groan(.9,', 'Tt.groan(.95,']) assert.ok(html.includes(n), `${page}: warning cue ${n} is still a fixed value the module lets through`);
}
for (const name of ['panOf', 'blocked: blockedTo', 'has: ready']) assert.ok(voice.includes(name), 'voice-sfx.js exposes ' + name);
assert.ok(/'nearVoice'/.test(fs.readFileSync('rule-flags.js', 'utf8')) && /'nearVoice'/.test(fs.readFileSync('home-focus.js', 'utf8')), 'the flag is a LOOK flag and survives a map change');
console.log('PASS near voice');

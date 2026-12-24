// Impact sounds (impact-sfx.js, 2026-12-24): the takes exist, stay small and are credited as CC0; every caller keeps its old
// synthesized sound as a fallback; both maps load the module; nothing here can reach movement, score or spawns.
const assert = require('node:assert/strict'), fs = require('node:fs');
const src = f => fs.readFileSync(f, 'utf8'), mod = src('impact-sfx.js');
const names = [...mod.match(/const LEVEL = \{([^}]*)\}/)[1].matchAll(/'?([a-z-]+)'?:/g)].map(m => m[1]);
assert.deepEqual([...names].sort(), ['blast', 'glass', 'hook-end', 'hook-fire', 'hook-reel', 'shock']);
let total = 0;
for (const n of names) { const f = `assets/sfx/impact/${n}.m4a`; assert.ok(fs.existsSync(f), f); total += fs.statSync(f).size; assert.ok(fs.existsSync(`pool/assets/sfx/impact/${n}.flac`), n + ' master'); }
assert.ok(total < 200000, `under 200 KB (${total})`);
assert.deepEqual(fs.readdirSync('assets/sfx/impact').filter(f => f.endsWith('.m4a')).map(f => f.slice(0, -4)).sort(), [...names].sort(), 'no stray take');
const credits = src('assets/sfx/impact/CREDITS.md'); assert.ok(/CC0/.test(credits) && !/CC-BY/.test(credits)); assert.ok(src('CREDITS.md').includes('assets/sfx/impact/'));
assert.ok(!fs.existsSync('assets/sfx/easy-weapons/explosion_4.m4a'), 'the Unity Asset Store explosion is not shipped');
for (const page of ['index.html', 'temple.html', 'canyon.html']) { const h = src(page); assert.ok(h.includes('./impact-sfx.js?v='), page); assert.ok(h.indexOf('./run-music.js') < h.indexOf('./impact-sfx.js') && h.indexOf('./impact-sfx.js') < h.indexOf('./speed-sfx.js'), page + ' order'); }
assert.match(src('window-dive.js'), /skyImpact\?\.glass\(\) \|\| \(game\.Mn/, 'glass fallback');
assert.match(src('flashbang.js'), /skyImpact\?\.shock\(\) \|\| playGearSound\(game, 'flash'\)/, 'shock fallback');
assert.match(src('blast-barrels.js'), /if \(window\.skyImpact\?\.blast\(distance, visible, barrel\.x, barrel\.z\)\) return;/, 'blast fallback');
assert.equal((src('enhancements.js').match(/!recordedHook/g) || []).length, 3, 'hook fallback');
assert.ok(src('rule-flags.js').split('const RULE')[0].includes("'impactSfx'"), 'the switch is LOOK');
assert.ok(!/c\.(pos|vel|life|state)(\.[xyz])?\s*[-+*]?=[^=]/.test(mod) && !/z\.\w+\s*=[^=]/.test(mod), 'reads the runner, never moves him');
console.log(`PASS impact sfx: ${names.length} takes, ${total} bytes, credited CC0, fallbacks kept`);

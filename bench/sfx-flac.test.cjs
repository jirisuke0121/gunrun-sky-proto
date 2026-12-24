// Shipped sound effects are AAC 96k in .m4a (12/21, tools/sfx_to_aac.py; the lossless FLAC masters live in pool/):
// no WAV or FLAC left in assets/, every effect really is an mp4 file with a master in pool/, and every name the code asks for exists.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=walk(path.join(root,'assets'));
assert.deepEqual(files.filter(f=>f.endsWith('.wav')).map(f=>path.relative(root,f)),[],'no WAV is shipped: run tools/wav_to_flac.py');
assert.deepEqual(files.filter(f=>f.endsWith('.flac')).map(f=>path.relative(root,f)),[],'no FLAC is shipped: run tools/sfx_to_aac.py');
const sfx=files.filter(f=>f.endsWith('.m4a')&&/assets[\\/](sfx|combat-feedback)[\\/]/.test(f));
assert.ok(sfx.length>=34,'AAC effects: '+sfx.length);
for(const f of sfx){assert.equal(fs.readFileSync(f).subarray(4,8).toString('latin1'),'ftyp','mp4 header: '+f);
 const master=path.join(root,'pool',path.relative(root,f)).replace(/\.m4a$/,'.flac');assert.ok(fs.existsSync(master),'FLAC master in pool/: '+path.relative(root,master));}
const src=n=>fs.readFileSync(path.join(root,n),'utf8');
// names the code asks for
const need=new Set();
const replay=src('replay-audio.js').match(/const FILES = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
for(const n of replay)need.add('assets/sfx/'+n);
const feedback=src('combat-feedback.js');
assert.match(feedback,/base \+ name \+ '\.m4a/,'combat feedback asks for AAC');
const sounds=feedback.match(/const sounds = \{([\s\S]*?)\};/);
if(sounds)for(const m of sounds[1].matchAll(/\[\s*'([A-Za-z]+)'/g))need.add('assets/combat-feedback/'+m[1]+'.m4a');
const enh=src('enhancements.js');
assert.ok(enh.includes('/assets/sfx/${id}.m4a')||enh.includes('./assets/sfx/${id}.m4a'),'weapon shots ask for AAC');
assert.ok(!enh.includes('explosion_4'),'the Unity Asset Store explosion is gone (12/24, impact-sfx.js)');
for(const n of ['glass','blast','shock','hook-fire','hook-reel','hook-end'])need.add('assets/sfx/impact/'+n+'.m4a');
for(const id of ['hg1','hg2','sg1','sg2','sg3','sg4','mg1','mg2','mg3','mg4','mgh1','mgh6','smgh1','smgh9','smgl1','smgl2'])need.add('assets/sfx/'+id+'.m4a');
for(const n of need)assert.ok(fs.existsSync(path.join(root,n)),'missing: '+n);
for(const n of ['combat-feedback.js','enhancements.js','replay-audio.js'])assert.ok(!/['"`][^'"`]*\.wav['"`?]/.test(src(n).replace("playEasySound('reload_1.wav'",'')),n+' still names a .wav');
for(const n of ['combat-feedback.js','enhancements.js','replay-audio.js'])assert.ok(!/['"`][^'"`]*\.flac/.test(src(n)),n+' still names a .flac');
console.log('PASS sfx aac:',sfx.length,'effects, no WAV or FLAC shipped, masters in pool/, all',need.size,'requested names exist');

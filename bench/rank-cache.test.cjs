// 12/20：ランキングのためた結果（rank_cache・rank_gen）。D1 の読み取り上限に近づいたための対策（server/README.md の同日の節）。
// 同じ板は 2 回めから計算しない／記録が届いたら、その記録だけを読んで混ぜる（12/22）／中断（quit）では読み直さない／
// 24 時間で全部から作り直す／表が無くても前と同じく答える。クリア率と管理画面の集計も同じ表にためる（12/22）。
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(fs.readFileSync('server/schema.sql','utf8'));sql.exec(fs.readFileSync('server/telemetry-schema.sql','utf8'));
 const calls=[];
 const DB={prepare(query){let args=[];return{query,bind(...v){args=v;return this},async first(){calls.push(query);return sql.prepare(query).get(...args)||null},async all(){calls.push(query);return{results:sql.prepare(query).all(...args)}},async run(){return sql.prepare(query).run(...args)}}},
  async batch(statements){sql.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await(/^\s*(SELECT|WITH)\b/i.test(s.query)?s.all():s.run()));sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
 return{sql,DB,calls};
}
const full=calls=>calls.filter(q=>/^\s*WITH s AS/.test(q)&&!/INDEXED BY runs_received/.test(q)).length;
const delta=calls=>calls.filter(q=>/^\s*WITH s AS/.test(q)&&/INDEXED BY runs_received/.test(q)).length;
test('a stored board is reused, and a finished run for that map is merged without reading the others',async()=>{
 const{default:worker}=await import('../server/worker.js');const{sql,DB,calls}=database();
 const post=(player,score,reason='caught',mapKey='old-town')=>worker.fetch(new Request('https://fixture/runs',{method:'POST',body:JSON.stringify({t:60,reason,player,at:'2026-12-20T00:00:00Z',score:{total:score},mapKey,name:'N'+player.slice(0,2)})}),{DB});
 const board=async(me='pa-device-0001')=>(await worker.fetch(new Request('https://fixture/ranking?map=old-town&me='+me),{DB})).json();
 assert.equal((await post('pa-device-0001',100)).status,200);
 let data=await board();assert.equal(data.total,1);assert.equal(data.me.score,100);assert.equal(full(calls),1);
 assert.deepEqual(await board(),data);assert.equal(full(calls)+delta(calls),1,'second read comes from rank_cache');
 assert.equal((await post('pb-device-0001',200)).status,200);
 data=await board('pb-device-0001');assert.equal(data.total,2);assert.equal(data.top[0].name,'NPB');assert.equal(data.top[0].me,1);assert.deepEqual([full(calls),delta(calls)],[1,1],'a new run is merged into the stored board');
 assert.ok(!JSON.stringify(data).includes('pb-device-0001'),'device IDs stay inside the Worker');
 assert.equal((await post('pc-device-0001',300,'quit')).status,200);
 await board();assert.deepEqual([full(calls),delta(calls)],[1,1],'a quit run never ranks, so the board stays');
 assert.equal((await post('pd-device-0001',400,'caught','temple')).status,200);
 await board();assert.deepEqual([full(calls),delta(calls)],[1,1],'another map does not touch this board');
 sql.exec('UPDATE rank_cache SET at = at - 25 * 3600 * 1000');
 assert.deepEqual(await board('pb-device-0001'),data);assert.deepEqual([full(calls),delta(calls)],[2,1],'a day later the board is rebuilt from every run');
 sql.exec('DROP TABLE rank_cache');sql.exec('DROP TABLE rank_gen');
 assert.deepEqual(await board('pb-device-0001'),data,'without the tables the Worker computes every time, as before');
 assert.equal((await post('pe-device-0001',50)).status,200,'runs are still stored without the tables');
 assert.equal((await board()).total,3);
 sql.close();
});

test('merged boards equal a full rebuild: score and clear boards, ties, late names, runs written late',async()=>{
 const{default:worker}=await import('../server/worker.js');const rules=require('../ranked-rules.js');const{sql,DB,calls}=database();
 let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n};
 const now=Date.now(),insert=sql.prepare('INSERT INTO runs(id,received_at,played_at,player,reason,score,t,build,json) VALUES(?,?,?,?,?,?,?,?,?)');
 const bump=sql.prepare('INSERT INTO rank_gen (map, gen) VALUES (?, 1) ON CONFLICT(map) DO UPDATE SET gen = gen + 1');
 const boards=['score&difficulty=all','score&difficulty=extreme','clear&difficulty=all'].map(q=>`mode=${q}&map=old-town&rules=${rules.version}`).concat('mode=score&map=old-town&rules=unity-v1&difficulty=legacy');
 const read=async()=>{const out=[];for(const q of boards)out.push(await(await worker.fetch(new Request('https://fixture/ranking?me=player-03-xx&'+q),{DB})).json());return out};
 for(let i=0;i<240;i++){
  const map=['old-town','old-town','old-town','temple'][rnd(4)],reason=['time','caught','fell','quit'][rnd(4)],legacy=rnd(8)===0;
  const id=legacy?'legacy':['easy','normal','hard','extreme'][rnd(4)],late=rnd(3)*60000;   // up to 2 minutes between receipt and write
  insert.run('run-'+String(rnd(1e6)).padStart(6,'0')+'-'+i,new Date(now-late+i).toISOString(),null,'player-'+String(rnd(14)).padStart(2,'0')+'-xx',reason,100*rnd(9),30+rnd(5)+.5,rnd(12)?'release':'x-dev',
   JSON.stringify({mapKey:map,challenge:{id,version:legacy?'unity-v1':rules.version},rankingEligible:rnd(7)>0,country:['JP','VN',null][rnd(3)],...(rnd(4)===0?{name:'N'+rnd(99)}:{}),...(rnd(2)?{ghost:{samples:[1,2]}}:{})}));
  if(reason!=='quit')bump.run(map);
  if(rnd(3))continue;
  const merged=await read();const kept=sql.prepare('SELECT * FROM rank_cache').all();
  sql.exec('DELETE FROM rank_cache');assert.deepEqual(merged,await read(),'step '+i);
  sql.exec('DELETE FROM rank_cache');for(const k of kept)sql.prepare('INSERT INTO rank_cache(key,map,gen,at,body) VALUES(?,?,?,?,?)').run(k.key,k.map,k.gen,k.at,k.body);
 }
 assert.ok(delta(calls)>100);
 const q=calls.find(q=>/^\s*WITH s AS/.test(q)&&/INDEXED BY/.test(q)),n=(q.match(/\?/g)||[]).length;
 const plan=sql.prepare('EXPLAIN QUERY PLAN '+q).all(...Array(n).fill('')).map(r=>r.detail);
 assert.ok(plan.some(x=>/SEARCH runs USING INDEX runs_received \(received_at>\?\)/.test(x)),plan.join('\n'));assert.ok(!plan.some(x=>/^SCAN runs/.test(x)));
 sql.close();
});
test('clear rates are kept for an hour and admin totals for five minutes, never before the login check',async()=>{
 const{default:worker}=await import('../server/worker.js');const rules=require('../ranked-rules.js');const{sql,DB,calls}=database();
 const env={DB,ADMIN_TOKEN:'t'},get=(path,auth='Bearer t')=>worker.fetch(new Request('https://fixture'+path,{headers:{Authorization:auth}}),env);
 const counts=()=>calls.filter(q=>/COUNT\(DISTINCT player\) AS players/.test(q)).length,stats='/stats/clear?map=old-town&rules='+rules.version;
 const first=await(await get(stats)).json();assert.deepEqual(await(await get(stats)).json(),first);assert.equal(counts(),1);
 sql.exec("UPDATE rank_cache SET at = at - 3601000 WHERE map='stats'");await get(stats);assert.equal(counts(),2);
 const lists=()=>calls.filter(q=>/WITH a AS MATERIALIZED/.test(q)).length,path='/admin/players?days=7&source=y8';
 assert.equal((await get(path)).status,200);assert.equal((await get('/admin/players?source=y8&days=7')).status,200);assert.equal(lists(),1,'parameter order does not matter');
 assert.equal((await get(path,'Bearer wrong')).status,401,'a stored list is never shown without the token');
 await get('/admin/players?days=7');assert.equal(lists(),2,'another filter is another list');
 await get(path+'&fresh=1');assert.equal(lists(),3);
 assert.equal((await get('/admin/players?from=bad&to=2026-11-02')).status,400);assert.equal((await get('/admin/player?player=nobody')).status,404);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM rank_cache WHERE map='admin'").get().n,2,'errors are not stored');
 const before=lists();sql.exec("UPDATE rank_cache SET at = at - 301000 WHERE map='admin'");await get(path);assert.equal(lists(),before+1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM rank_cache WHERE map='admin'").get().n,1,'old lists are removed');
 sql.exec('DROP TABLE rank_cache');assert.equal((await get(path)).status,200);assert.equal((await get(stats)).status,200);
 sql.close();
});

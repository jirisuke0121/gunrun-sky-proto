// 12/20：ランキングのためた結果（rank_cache・rank_gen）。D1 の読み取り上限に近づいたための対策（server/README.md の同日の節）。
// 同じ板は 2 回めから計算しない／記録が届いたら次の 1 回で計算し直す／中断（quit）では計算し直さない／
// 6 時間で計算し直す／表が無くても前と同じく答える。
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(fs.readFileSync('server/schema.sql','utf8'));sql.exec(fs.readFileSync('server/telemetry-schema.sql','utf8'));
 const calls=[];
 const DB={prepare(query){let args=[];return{query,bind(...v){args=v;return this},async first(){calls.push(query);return sql.prepare(query).get(...args)||null},async all(){calls.push(query);return{results:sql.prepare(query).all(...args)}},async run(){return sql.prepare(query).run(...args)}}},
  async batch(statements){sql.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
 return{sql,DB,calls};
}
const snapshots=calls=>calls.filter(q=>/^\s*WITH s AS/.test(q)).length;
test('a stored board is reused until a finished run arrives for that map',async()=>{
 const{default:worker}=await import('../server/worker.js');const{sql,DB,calls}=database();
 const post=(player,score,reason='caught',mapKey='old-town')=>worker.fetch(new Request('https://fixture/runs',{method:'POST',body:JSON.stringify({t:60,reason,player,at:'2026-12-20T00:00:00Z',score:{total:score},mapKey,name:'N'+player.slice(0,2)})}),{DB});
 const board=async(me='pa-device-0001')=>(await worker.fetch(new Request('https://fixture/ranking?map=old-town&me='+me),{DB})).json();
 assert.equal((await post('pa-device-0001',100)).status,200);
 let data=await board();assert.equal(data.total,1);assert.equal(data.me.score,100);assert.equal(snapshots(calls),1);
 assert.deepEqual(await board(),data);assert.equal(snapshots(calls),1,'second read comes from rank_cache');
 assert.equal((await post('pb-device-0001',200)).status,200);
 data=await board('pb-device-0001');assert.equal(data.total,2);assert.equal(data.top[0].name,'NPB');assert.equal(data.top[0].me,1);assert.equal(snapshots(calls),2,'a new run invalidates the board');
 assert.ok(!JSON.stringify(data).includes('pb-device-0001'),'device IDs stay inside the Worker');
 assert.equal((await post('pc-device-0001',300,'quit')).status,200);
 await board();assert.equal(snapshots(calls),2,'a quit run never ranks, so the board stays');
 assert.equal((await post('pd-device-0001',400,'caught','temple')).status,200);
 await board();assert.equal(snapshots(calls),2,'another map does not touch this board');
 sql.exec('UPDATE rank_cache SET at = at - 7 * 3600 * 1000');
 assert.deepEqual(await board('pb-device-0001'),data);assert.equal(snapshots(calls),3,'six hours later the board is computed again');
 sql.exec('DROP TABLE rank_cache');sql.exec('DROP TABLE rank_gen');
 assert.deepEqual(await board('pb-device-0001'),data,'without the tables the Worker computes every time, as before');
 assert.equal((await post('pe-device-0001',50)).status,200,'runs are still stored without the tables');
 assert.equal((await board()).total,3);
 sql.close();
});

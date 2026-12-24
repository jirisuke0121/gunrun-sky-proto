// 共通：実ゲームのページを開く。どこから呼んでも、結果は tools/gap/out/ に置く。
//   同じ入力なら、いつ・どの順番で走らせても同じ結果になるように開く（12/24）：
//     ・仮想の時計（tools/loop-bot/virtual-clock.js。steady.cjs が入れる）＝ゲームが見る時刻を「進めたコマ」だけにする。実時間のままだと、機械の混み具合で結果が変わった
//     ・走りごとにゲームを最初から始め直し、乱数も同じ列から（page.js の place）。前の走りの扉・拾い物・つかんだ縁の覚えを持ち越さない
//   QUERY='&vault=0' node tools/gap/sim.cjs town … URL に足す切り替え（全部の道具に効く）。
//   OUT=<フォルダ> … 結果を置く所を変える（前の結果と比べるとき。python の道具も同じ）。
const fs=require('fs'),path=require('path');
const out=process.env.OUT?path.resolve(process.env.OUT):path.join(__dirname,'out');fs.mkdirSync(out,{recursive:true});process.chdir(out);
const {steady}=require(path.join(__dirname,'..','loop-bot','steady.cjs'));
async function open({page:file='index.html',query='',port,difficulty='normal'}={}){
  // 決め技は 12/24 夜から既定で入。前の結果（tools/gap/data/）は「技なし」なので、gapTrick を書かなければ切で走る
  const extra=process.env.QUERY||'',trick=/gapTrick=/.test(query+extra)?'':'&gapTrick=0';
  const s=await steady({page:file,query:query+trick+extra,port,difficulty});
  await s.fresh();
  return {page:s.page,close:s.close,errors:s.errors};
}
module.exports={open,DATA:path.join(__dirname,'data')};

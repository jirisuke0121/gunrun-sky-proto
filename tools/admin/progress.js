// 空中回廊の「進捗」タブ。ゴールから逆算した段階の図。文と { } でない数字は手書きなので、変わったらここを直す（AS_OF も）。
// { live } の数字だけは、トークンを入れた人に、直近14日の Y8 の記録から計算して出す。
// このファイルは公開リポジトリにある＝誰でも読める。公開してよい物だけを書く。
export const AS_OF='2026年12月30日';
export const DAYS=14;
const HEAD='作った物は足りている。次は、外の人に遊んでもらって確かめる番';
const GOAL=['知らない人が見つけて、','何度も遊びに来るゲーム'];
const NOW=1;
// 階、名前、説明、上の階へ行く条件［名前、今 → 必要、棒の長さ（%）］
const FLOORS=[
  [4,'スマホ版を出す','アプリを作る前に、スマホのブラウザで合格を取る。',[['別の日にまた来る人（スマホ）',{live:'phoneBack',goal:'10%'}],['Android の軽さ',{live:'android',goal:'30コマ'}]]],
  [3,'大勢に遊んでもらう','CrazyGames のお試し公開。やり直しがほぼ利かないので、直してから出す。',[['別の日にまた来る人',{live:'back',goal:'10%'}],['1人が遊ぶ時間',{live:'minutes',goal:'10分'}]]],
  [2,'少人数で、分かりにくい所を直す','遊ぶ所を見せてもらい、つまずいた所を直す。',[['遊ぶ所を見た人','0 → 5人',0],['来た人が始める','2割 → 4割',48],['もう1回遊ぶ人',{live:'again',goal:'60%'}]]],
  [1,'最新版をブラウザで出す','外の人が遊べるのは、12/11ごろの版。',[['最新版を置いた配信先','0 → 2か所',0]]],
];
// 管理集計の1行＝1プレイ（player・at・seconds・device・source・fps）から、図の数字を出す
export function measure(rows){
  const people=new Map();
  for(const r of rows)if(r.source==='y8'){if(!people.has(r.player))people.set(r.player,[]);people.get(r.player).push(r)}
  const all=[...people.values()],day=r=>new Date(r.at+32400000).toISOString().slice(0,10);
  const back=runs=>new Set(runs.map(day)).size>1,phone=all.filter(runs=>['iphone','ipad','android'].includes(runs[0].device));
  const fps=all.flat().filter(r=>r.device==='android'&&Number.isFinite(r.fps)).map(r=>r.fps);
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,none={now:'記録なし',bar:0};
  const share=(list,test,goal)=>{if(!list.length)return none;const p=100*list.filter(test).length/list.length;return {now:Math.round(p)+'%',bar:100*p/goal}};
  const minutes=all.length?mean(all.map(runs=>runs.reduce((a,r)=>a+(Number(r.seconds)||0),0)/60)):0;
  return {people:all.length,phones:phone.length,androidRuns:fps.length,back:share(all,back,10),phoneBack:share(phone,back,10),again:share(all,runs=>runs.length>1,60),
    minutes:all.length?{now:minutes.toFixed(1),bar:10*minutes}:none,android:fps.length?{now:String(Math.round(mean(fps))),bar:100*mean(fps)/30}:none};
}
const TODO=[
  ['最新版を iPhone で1回通して、Y8 と itch.io に出す。',''],
  ['Y8 の管理画面で、12/22の0時に何が変わったかを見る。','起動が1時間48回から6回へ、急に落ちている。'],
  ['5人に遊んでもらい、その様子を見る。','つまずきが多い所から直す。'],
  ['CrazyGames に出す。','2階の条件に届いてから。'],
];
const NOT_NOW='スマホアプリ化と、新しい道や技の追加。';
const SOURCES=[
  'ゴールと階の分け方は Claude の案。',
  '「別の日にまた来る人 10%」「1人が遊ぶ時間 10分」は、CrazyGames が公表しているうまくいったゲームの目安。「もう1回遊ぶ人 60%」は12/23に決めた線。「始める人 4割」と「30コマ」は Claude の仮の線。',
  '別の日にまた来る人・もう1回遊ぶ人・遊ぶ時間・Android の軽さ：直近14日の Y8 の記録。端末の番号で数えるので、また来る人は実際より少なく出ることがある。遊ぶ時間はプレイ中だけで、ホームや結果の画面は含まない。',
  '来た人が始める：Y8、12/19〜30（古い版）。約2割。',
  'Y8 の起動：12/21の23時台は48回、12/22の0時台は6回。理由は記録からは分からない。',
  ['CrazyGames のお試し公開：基準をほとんど下回ると、大きく直して新しいゲームとして出し直しになる。やり直しは最初の7日以内に1回だけ（検索結果の要約で確認。本文は開けていない）。','https://docs.crazygames.com/resources/basic-launch-metrics/'],
];
function el(tag,cls,...kids){const n=document.createElement(tag);if(cls)n.className=cls;n.append(...kids);return n}
function runner(){
  const NS='http://www.w3.org/2000/svg',s=document.createElementNS(NS,'svg'),p=document.createElementNS(NS,'path');
  s.setAttribute('viewBox','0 0 44 44');s.setAttribute('aria-hidden','true');
  p.setAttribute('d','M29 9a3 3 0 1 0-.1 0M26 14l-6 11 8 6-3 9M20 25l-7 6H6M25 15l8 5 6-4M25 15l-9 2-4 6');
  s.append(p);return s;
}
function floor([n,name,what,gates],numbers){
  const left=el('div','');
  if(n===NOW)left.append(el('span','you',runner(),'今ここ'));
  left.append(el('h4','',el('b','',n+'階'),name),el('p','',what));
  const list=el('div','gates',...gates.map(([label,value,percent])=>{
    if(value.live){const m=numbers?.[value.live];percent=m?Math.min(100,Math.round(m.bar)):0;value=(m?m.now+' ':'')+'→ '+value.goal}
    const bar=el('i','');bar.style.setProperty('--p',percent+'%');
    return el('div','c',el('span','',label),el('em','',value),bar);
  }));
  return el('li',n===NOW?'now':'',left,el('div','',el('div','gate','上の階へ行く条件'),list));
}
export function progress(numbers){
  const tower=el('ol','tower',...FLOORS.map(f=>floor(f,numbers)));tower.reversed=true;
  const goal=el('div','goal',el('span','','ゴール（仮）'),el('strong','',GOAL[0],el('br',''),GOAL[1]));
  const count=numbers?[el('li','',`今の数字の人数：Y8 の${numbers.people}人（スマホとタブレットは${numbers.phones}人、Android の軽さは${numbers.androidRuns}回のプレイ）。`)]:[];
  const sources=el('details','',el('summary','','数字の出どころ'),el('ul','',...count,...SOURCES.map(s=>{
    if(typeof s==='string')return el('li','',s);
    const a=el('a','','公式の説明');a.href=s[1];a.target='_blank';a.rel='noopener noreferrer';
    return el('li','',s[0],a);
  })));
  return el('div','progress',
    el('div','sky-part',el('h3','',HEAD),goal,tower),
    el('div','ground',el('h3','','今やる順番'),el('ol','do',...TODO.map(([a,b])=>el('li','',el('b','',a),b))),
      el('p','no',el('b','','今はやらないこと：'),NOT_NOW),sources));
}

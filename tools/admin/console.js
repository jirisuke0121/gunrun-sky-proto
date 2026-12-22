const SITE = 'https://neon-drift-game.jirisuke.chatgpt.site';
const WORKER = 'https://gunrun-runs.jirisuke0121.workers.dev';
const tabs = {summary:'概要',recent:'最近のプレイ',players:'プレイヤー',health:'動作診断'};
const labels = {bayside:'湾岸高速',docks:'ネオン埠頭',skyline:'雨夜峠',snowline:'雪峠',hellgate:'煉獄環状',metro:'首都高',shibuya:'渋谷',undercity:'スラム街',other:'その他','old-town':'旧市街',temple:'暁鐘の寺','rock-canyon':'渓谷',easy:'イージー',normal:'ノーマル',hard:'ハード',extreme:'超ベリーハード',caught:'捕まった',time:'逃げ切り',fell:'落下',quit:'途中終了',nationalBattle:'国別対戦',timeAttack:'タイムアタック',iphone:'iPhone / iPad',pc:'PC',android:'Android',unknown:'不明'};
const label = k => Object.hasOwn(labels,k) ? labels[k] : k || '—';
const $ = id => document.getElementById(id);
function el(tag,text,cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function button(name,action,cls) {
  const b=el('button',name,cls); b.onclick=action; return b;
}
const num = n => Number.isFinite(n) ? n.toLocaleString('ja-JP',{maximumFractionDigits:1}) : '—';
const date = d => new Date(d).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const day = (offset=0) => new Date(Date.now()+32400000-offset*86400000).toISOString().slice(0,10);
const output=$('data'), auth=$('auth');
const query = new URLSearchParams(location.search);
let night=query.get('game')!=='sky', tab=Object.hasOwn(tabs,query.get('tab'))?query.get('tab'):'summary';
let days=['1','7','all'].includes(query.get('days'))?query.get('days'):'7';
let serial=0, request, popup, channel, reply, watch, token='', lastCheck=0;
function cards(items) {
  const box=el('div',null,'cards');
  for(const [key,value] of items) {
    const a=el('article'); a.append(el('div',key,'label'),el('strong',num(value))); box.append(a);
  }
  return box;
}
function bars(title,items,note) {
  const s=el('section');s.append(el('h3',title));
  const max=Math.max(1,...items.map(i=>i[1]));
  for(const [name,value] of items) {
    const line=el('div',null,'row'), bar=el('progress');
    bar.max=max;bar.value=value;bar.setAttribute('aria-label',name);
    line.append(el('span',name),bar,el('b',num(value)));s.append(line);
  }
  if(!items.length) s.append(el('p','対象の記録はありません。'));
  if(note) s.append(el('p',note));
  return s;
}
function overview(d) {
  const split=el('div',null,'split');
  if(night) {
    const a=d[{'1':'today','7':'last7Days',all:'allTime'}[days]];
    const grid=cards([['完走数',a.finishes],['完走者数',a.players],['1人あたり',a.players?a.finishes/a.players:null]]);
    split.append(bars('コース別の完走数',a.courses.map(c=>[label(c.courseId),c.finishes])),
      bars('名前登録別の完走数',[['名前あり',a.namedFinishes],['名前なし',a.unnamedFinishes]],'タイムアタックとGPの承認済み完走を集計。途中終了は含みません。'));
    output.append(grid,split);
  } else {
    const recent=d.days.slice(-7), sum=recent.reduce((v,r)=>v+r.plays,0);
    const grid=cards([['今日のプレイ',recent.at(-1)?.plays],['7日間のプレイ',sum],['累計プレイ',d.plays]]);
    split.append(bars('日別のプレイ数',recent.map(r=>[r.day.slice(5).replace('-','/'),r.plays])),
      bars('マップ別の累計プレイ数',Object.entries(d.maps).map(([k,m])=>[label(k),m.plays]),'累計 '+num(d.players)+' 人（端末単位）。旧市街と寺の保存済みプレイに途中終了も含みます。集計は最大30分遅れます。'));
    output.append(grid,split);
  }
}
function table(head,rows) {
  if(!rows.length) return el('p','条件に合う記録がありません。');
  const box=el('div',null,'scroll');box.tabIndex=0;
  const t=el('table'), header=t.createTHead().insertRow(),body=t.createTBody();
  for(const h of head) header.append(el('th',h));
  for(const row of rows) {
    const tr=body.insertRow();
    for(const val of row) tr.append(el('td',val??'—'));
  }
  box.append(t);return box;
}
function list(rows,players=false,next=null) {
  const panel=el('section',null,'panel'), filters=el('div',null,'filters');
  const search=el('input'); search.type='search';search.placeholder='名前を検索';search.setAttribute('aria-label',search.placeholder);
  const info=el('p'),holder=el('div');
  filters.append(search);
  const specs=players?[['端末','device']]:[['コース・マップ',night?'course':'map'],[night?'モード':'難易度',night?'mode':'difficulty']];
  const selects=specs.map(([title,key])=>{
    const s=el('select');s.setAttribute('aria-label',title);s.add(new Option(title+' すべて',''));
    for(const k of new Set(rows.map(r=>r[key]).filter(Boolean))) s.add(new Option(label(k),k));
    s.onchange=draw;filters.append(s);return [s,key];
  });
  filters.append(button('クリア',()=>{search.value='';for(const [s] of selects)s.value='';draw()}));
  const head=players?['名前','最終利用','プレイ','完走','利用日数','端末','平均FPS']:['名前','日時',night?'コース':'マップ',night?'モード':'難易度','結果','タイム','何回目','平均FPS','国',...(night?['ランク','レベル']:['スコア'])];
  function draw(){
    const match=search.value.trim().toLowerCase();
    const shown=rows.filter(r=>(r.name||r.racerName||'名前なし').toLowerCase().includes(match)&&selects.every(([s,k])=>!s.value||r[k]===s.value));
    info.textContent=shown.length+' / '+rows.length+'件　'+(players?'読み込んだ範囲で検索。'+(night?'最終利用順で最大1,000人。':'最大50人ずつ表示。'):'最新50件までの'+(night?'公開完走記録（受信順・日時は完走時刻）':'公開プレイ記録（受信順・受信時刻）')+'。未計測は — です。');
    holder.replaceChildren(table(head,shown.map(r=>{
      if(players)return [r.name||'名前なし',r.lastAt?date(r.lastAt):'—',num(r.plays),num(r.finishes),num(r.activeDays),label(r.device),num(r.averageFps)];
      const time=night?r.timeMs/1000:r.t;
      return [r.racerName||r.name||'名前なし',date(r.playedAt),label(r.course||r.map),label(r.mode||r.difficulty),
        night?(r.finishPosition?r.finishPosition+'位':'完走'):label(r.reason),Number.isFinite(time)?Math.floor(time/60)+':'+(time%60).toFixed(night?3:0).padStart(night?6:2,'0'):'—',num(r.playNumber),num(r.averageFps),r.countryCode,...(night?[r.rankName,num(r.rankLevel)]:[num(r.score)])];
    })));
  }
  search.oninput=draw;panel.append(filters,info,holder);draw();output.append(panel);
  if(next) panel.append(button('次の50人',next));
}
function performanceTable(rows){
  const panel=el('section',null,'panel');
  panel.append(el('h3',night?'端末別の動作':'計測条件別の動作'),
    el('p','計測のあるプレイが対象です。平均30 FPS未満の行を先に表示します。'),
    table(['端末','平均FPS','計測数','途中終了',...(night?['30 FPS未満']:['マップ','難易度','画質','解像度','配信元','ビルド'])],
      rows.slice().sort((a,b)=>(a.averageFps??Infinity)-(b.averageFps??Infinity)).map(r=>[label(r.device),num(r.averageFps),num(r.samples),num(r.interrupted),...(night?[num(r.below30Runs)]:[label(r.map),label(r.difficulty),r.quality,r.width&&r.height?r.width+'×'+r.height:'—',r.source,r.build])])));
  output.append(panel);
}
function links(){
  const links=$('links'), block=el('div',null,'actions');
  const menu=night?{'利用状況':'overview','走行実績':'race-activity','プレイヤー詳細':'analysis','リプレイ':'replays','動作診断':'performance','版別比較':'version-comparison','要望・報告':'reports','CPU':'cpu-benchmarks','雪CPU':'snow-rivals'}:{'地図':'map','詰まり':'stuck','プレイヤー詳細':'players','全プレイ・再生':'plays','サーバー状態':'more'};
  for(const [title,key] of Object.entries(menu)) {
    const a=el('a',title);a.href=night?SITE+'/owner?tab='+key+'&days='+days:'sky.html#'+key;
    if(night){a.target='_blank';a.rel='noopener noreferrer'}block.append(a);
  }
  links.replaceChildren(el('h3',night?'NIGHTLINE の詳細管理':'空中回廊の詳細管理'),el('p',night?'Sitesで開きます。管理者のChatGPTアカウントが必要です。':'地図やリプレイは専用画面で開きます。記録の取得にはトークンが必要です。'),block);
}
function disconnect(){
  clearInterval(watch);channel?.postMessage('close');channel?.close();channel=null;popup=null;
  reply?.reject(Error());reply=null;token='';lastCheck=0;
  render();
}
function connect(){
  popup=window.open(SITE+'/owner?tab=connect','_blank','popup,width=540,height=680');
  if(!popup){auth.append(el('p','ポップアップを許可してから、もう一度接続してください。','warn'));return}
  const start=Date.now();
  watch=setInterval(()=>{if(popup?.closed || Date.now()-start>1800000)disconnect()},1500);
  credentials();
}
window.addEventListener('message',event=>{
  if(!night||!popup||event.origin!==SITE||event.source!==popup||channel)return;
  if(event.data==='console:ready')popup.postMessage('console:hello',SITE);
  if(event.data!=='console:connected'||!event.ports[0])return;
  channel=event.ports[0];
  channel.onmessage=({data})=>{
    if(data==='close'){disconnect();return}
    if(!reply||data?.id!==reply.id)return;
    if(data.error)reply.reject(Error());else reply.resolve(data.rows);
  };
  render();
});
function readSite(id,signal) {
  return new Promise((resolve,reject)=>{
    reply={id,resolve,reject};
    signal.addEventListener('abort',()=>reject(Error()),{once:true});
    channel.postMessage({id,panel:tab,days});
  }).finally(()=>{if(reply?.id===id)reply=null});
}
function credentials(){
  auth.replaceChildren();
  auth.hidden=!popup&&!token&&!['players','health'].includes(tab);
  if(auth.hidden)return;
  const line=el('div',null,'actions');
  if(channel||token) {
    line.append(el('p',night?'NIGHTLINE に接続中 ・ 閲覧のみ':'空中回廊に接続中 ・ 閲覧のみ'),button('接続を解除',disconnect));
  } else if(night){
    auth.append(el('h3','管理者専用'),el('p',popup?'別画面でログインし、閲覧を許可してください。ログイン後に接続できない場合は、いったんキャンセルして再接続してください。':'Sitesで管理者の確認を行います。接続中は確認画面を開いたままにしてください。'));
    line.append(popup?button('キャンセル',disconnect):button('接続',connect,'primary'));
  }else{
    auth.append(el('h3','管理者専用'),el('p','閲覧用または管理用トークンを入力してください。画面の再読み込みやゲームの切替で消去します。'));
    const input=el('input');input.type='password';input.autocomplete='off';input.placeholder='トークン';input.setAttribute('aria-label','トークン');
    const submit=button('接続',()=>{if(!input.value.trim()){input.focus();return}token=input.value.trim();input.value='';lastCheck=Date.now();render()},'primary');
    input.onkeydown=e=>{if(e.key==='Enter')submit.click()};
    line.append(input,submit);
  }
  auth.append(line);
}
async function get(url,signal,secret=''){
  const res=await fetch(url,{signal,credentials:'omit',redirect:'error',cache:'no-store',headers:secret?{Authorization:'Bearer '+secret}:{}});
  if(!res.ok){const err=Error(); err.status=res.status;throw err}
  return res.json();
}
async function render(cursor=''){
  const id=++serial;request?.abort();request=new AbortController();
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(30000)]);
  document.body.classList.toggle('sky',!night);
  document.title=(night?'NIGHTLINE':'空中回廊')+'｜'+tabs[tab]+'｜ゲーム管理';
  $('gameLink').href=night?SITE+'/':'../../';
  if(!night&&days==='all'&&['players','health'].includes(tab))days='7';
  history.replaceState(null,'','?game='+(night?'night':'sky')+'&tab='+tab+'&days='+days);
  for(const b of document.querySelectorAll('[data-game]'))b.setAttribute('aria-pressed',String((b.dataset.game==='night')===night));
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  for(const b of document.querySelectorAll('[data-days]')){
    b.hidden=!night&&b.dataset.days==='all';b.setAttribute('aria-pressed',String(b.dataset.days===days));
  }
  $('period').hidden=tab==='recent'||(!night&&tab==='summary');
  $('title').textContent=tabs[tab];$('stamp').textContent='';
  output.replaceChildren();credentials();links();
  const restricted=tab==='players'||tab==='health';
  $('refresh').hidden=restricted&&!(night?channel:token);
  if($('refresh').hidden)return;
  $('refresh').disabled=true;$('stamp').textContent='読み込み中…';
  try{
    let stamp=new Date();
    if(tab==='summary'){
      const d=await get(night?SITE+'/api/race-activity-summary':WORKER+'/stats/plays',signal);
      if(id!==serial)return;
      overview(d);if(!night)stamp=d.countedAt;
    } else if(tab==='recent'){
      const d=await get((night?SITE+'/api':WORKER)+'/recent?limit=50',signal);
      if(id!==serial)return;
      list(night?d.entries:d.records);
    } else if(night){
      const rows=await readSite(id,signal);
      if(id!==serial)return;
      if(tab==='players')list(rows,true);else performanceTable(rows);
    } else {
      const q=new URLSearchParams({from:day(Number(days)-1),to:day()});
      if(cursor)q.set('cursor',cursor);
      const d=await get(WORKER+'/admin/'+(tab==='players'?'players':'overview')+'?'+q,signal,token);
      if(id!==serial)return;
      if(tab==='players'){
        list(d.players,true,d.nextCursor?()=>render(d.nextCursor):null);
        if(cursor)output.lastChild.append(button('最初の50人に戻る',()=>render()));
      }
      else {performanceTable(d.performance);stamp=d.generatedAt}
      output.append(el('p','受信ベースの集計です。反映には最大5分かかります。'+(d.truncated?' 一部の行のみ表示しています。':'')));
    }
    $('stamp').textContent=(!night&&tab==='summary'?'集計 ':'取得 ')+date(stamp);
  }catch(e){
    if(id!==serial)return;
    const denied=e.status===401||e.status===403;
    if(denied&&restricted){token='';credentials();$('refresh').hidden=true}
    output.replaceChildren(el('p',denied?'権限を確認できません。接続情報を確認してください。':'取得できませんでした。通信と接続状態を確認して更新してください。','warn'));
    $('stamp').textContent='取得失敗';
  }finally{if(id===serial)$('refresh').disabled=false}
}
for(const [key,name] of Object.entries(tabs)){
  const b=button(name,()=>{tab=key;render()});b.dataset.tab=key;$('tabs').append(b);
}
for(const b of document.querySelectorAll('[data-game]'))b.onclick=()=>{
  const next=b.dataset.game==='night';if(night===next)return;night=next;disconnect();
};
for(const b of document.querySelectorAll('[data-days]'))b.onclick=()=>{days=b.dataset.days;render()};
$('refresh').onclick=()=>render();
setInterval(()=>{if(token&&Date.now()-lastCheck>1800000)disconnect()},10000);
window.addEventListener('pagehide',()=>{++serial;request?.abort();channel?.postMessage('close');channel?.close();channel=null;popup=null;token='';clearInterval(watch);auth.replaceChildren();output.replaceChildren()});
window.addEventListener('pageshow',e=>{if(e.persisted)render()});
render();

import {progress,measure,AS_OF,DAYS} from './progress.js?v=1';
const SITE = 'https://neon-drift-game.jirisuke.chatgpt.site';
const WORKER = 'https://gunrun-runs.jirisuke0121.workers.dev';
const tabs = {progress:'進捗',summary:'概要',recent:'最近のプレイ',players:'プレイヤー',plays:'全プレイ',flow:'離脱分析',health:'動作診断',special:'固有分析',reports:'要望・不具合'};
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
let days=['1','7','30','all'].includes(query.get('days'))?query.get('days'):'7';
let serial=0, request, popup, channel, reply, watch, token='', lastCheck=0, keep=false;
// 空中回廊のトークンは、この端末のブラウザにだけ保存できる。詳細画面（sky.html）も同じキーを読む。
const TOKEN_KEY='sky-admin-token';
const saved=()=>{try{return localStorage.getItem(TOKEN_KEY)||''}catch{return ''}};
const save=t=>{try{localStorage.setItem(TOKEN_KEY,t)}catch{}};
const forget=()=>{try{localStorage.removeItem(TOKEN_KEY)}catch{}};
function cards(items) {
  const box=el('div',null,'cards');
  for(const [key,value] of items) {
    const a=el('article'); a.append(el('div',key,'label'),el('strong',typeof value==='string'?value:num(value))); box.append(a);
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
function disconnect(){
  clearPrivate();clearInterval(watch);channel?.postMessage('close');channel?.close();channel=null;popup=null;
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
function readSite(id,signal,payload) {
  return new Promise((resolve,reject)=>{
    reply={id,resolve,reject};
    signal.addEventListener('abort',()=>reject(Error()),{once:true});
    channel.postMessage({id,days,...payload});
  }).finally(()=>{if(reply?.id===id)reply=null});
}
function credentials(){
  auth.replaceChildren();
  auth.hidden=tab==='recent'&&!popup&&!token;
  if(auth.hidden)return;
  const line=el('div',null,'actions');
  if(channel||token) {
    line.append(el('p','管理者接続中 ・ 閲覧のみ'+(token&&token===saved()?'（この端末に保存中）':'')),button('接続を解除',()=>{if(!night)forget();disconnect()}));
  } else if(night){
    auth.append(el('h3',tab==='summary'?'管理者用の集計・推移を見る':'管理者専用'),el('p',popup?'別画面でログインし、閲覧を許可してください。ログイン後に接続できない場合は、いったんキャンセルして再接続してください。':'Sitesで管理者の確認を行います。接続中は確認画面を開いたままにしてください。'));
    line.append(popup?button('キャンセル',disconnect):button('接続',connect,'primary'));
  }else{
    auth.append(el('h3',tab==='summary'?'管理者用の集計・推移を見る':tab==='progress'?'今の数字を図に出す':'管理者専用'),el('p','閲覧用または管理用トークンを入力してください。保存すると、この端末では次から入力なしで開きます。'));
    const input=el('input');input.type='password';input.autocomplete='off';input.placeholder='トークン';input.setAttribute('aria-label','トークン');
    const submit=button('接続',()=>{if(!input.value.trim()){input.focus();return}token=input.value.trim();input.value='';keep=box.checked;lastCheck=Date.now();render()},'primary');
    input.onkeydown=e=>{if(e.key==='Enter')submit.click()};
    const box=el('input'),option=el('label',null,'keep');box.type='checkbox';box.checked=true;option.append(box,'この端末に保存');
    line.append(input,submit,option);
  }
  auth.append(line);
  auth.classList.toggle('online',connected());
}
async function get(url,signal,secret=''){
  const res=await fetch(url,{signal,credentials:'omit',redirect:'error',cache:'no-store',headers:secret?{Authorization:'Bearer '+secret}:{}});
  if(!res.ok){const err=Error(); err.status=res.status;throw err}
  return res.json();
}

Object.assign(labels,{desktop:'PC',ipad:'iPad',practice:'練習',finished:'完走',request:'要望',bug:'不具合',
  new:'未対応',resolved:'対応済み',auto:'自動検出',github:'GitHub',y8:'Y8',itch:'itch.io',legacy:'旧版',named:'名前あり',anonymous:'名前なし',
  first:'新規',returning:'リピーター',yes:'再生可能',no:'再生なし',end:'終了',open:'終了未確認',low:'30 FPS未満',ok:'30 FPS以上',missing:'未計測'});
const detail=$('detail'), viewer=$('viewer'), cache=new Map(), filters=new Map();
let seq=0, custom=null, playing;
const connected=()=>Boolean(night?channel:token);
const range=()=>custom||{from:days==='all'?'1970-01-01':day(Number(days)-1),to:day()};
const stamp=d=>new Date(d+'T00:00:00+09:00').getTime();
const iso=t=>new Date(t+32400000).toISOString().slice(0,10);
const sum=(rs,k)=>rs.reduce((a,r)=>a+(Number(r[k])||0),0);
const avg=rs=>rs.length?rs.reduce((x,y)=>x+y,0)/rs.length:null;
const ratio=(a,b)=>b?num(100*a/b)+'%':'—';
const both=(a,b)=>{const box=el('div',null,'split');box.append(a,b);return box};
const link=(name,url)=>{const a=el('a',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const section=(name,note)=>{const s=el('section',null,'panel');s.append(el('h3',name));if(note)s.append(el('p',note));return s};
const actions=(...nodes)=>{const l=el('div',null,'actions');l.append(...nodes);return l};
const group=(rows,key)=>{
  const m=new Map();
  for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}
  return Array.from(m);
};
const frequency=(rs,key)=>group(rs,key).map(([k,r])=>[label(k),r.length]).sort((a,b)=>b[1]-a[1]);
function clearPrivate(){
  request?.abort(); cache.clear(); filters.clear(); stopReplay();
  detail.close();detail.replaceChildren();custom=null;
}
function controls(){
  const area=$('range');area.replaceChildren();
  const active=connected()&&!['progress','recent','special'].includes(tab);
  $('custom').hidden=!active;
  $('custom').setAttribute('aria-pressed',String(Boolean(custom)));
  area.hidden=!active||!custom;
  $('custom').onclick=()=>{area.hidden=!area.hidden;if(!area.hidden)area.querySelector('input').focus()};
  $('period').hidden=!active&&tab!=='summary';
  for(const b of document.querySelectorAll('[data-days]')){
    b.hidden=!active&&b.dataset.days==='30';
    b.setAttribute('aria-pressed',String(!custom&&b.dataset.days===days));
  }
  if(!active)return;
  const bounds=range();
  const mk=(name,value)=>{
    const i=el('input');i.type='date';i.value=value;i.max=day();i.setAttribute('aria-label',name);return i
  };
  const from=mk('開始日',bounds.from==='1970-01-01'?'':bounds.from), to=mk('終了日',bounds.to);
  const error=el('small','','warn');
  area.append(from,el('span','〜'),to,button('期間を指定',()=>{
    if(!from.value||!to.value||from.value>to.value||to.value>day()){error.textContent='開始日と終了日を確認してください';return}
    custom={from:from.value,to:to.value};render();
  }),error);
}
async function panel(name,signal,bounds=range()){
  const key=JSON.stringify([name,bounds]);
  const hit=cache.get(key);
  if(hit&&Date.now()-hit.at<120000)return hit;
  const rows=[];let page=0;
  for(;;){
    signal.throwIfAborted();
    const params={...bounds,panel:name,page};
    const body=night?await readSite(++seq,signal,params):await get(WORKER+'/admin/console?'+new URLSearchParams(params),signal,token);
    signal.throwIfAborted();
    if(!Array.isArray(body.rows)||body.more&&!body.rows.length)throw Error();
    rows.push(...body.rows);
    if(!body.more)break;
    $('stamp').textContent=num(rows.length)+'件 取得中…';page++;
  }
  const entry={at:Date.now(),rows};
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(key,entry);return entry;
}
function publicOverview(d){
  const key={'1':'today','7':'last7Days',all:'allTime'}[days];
  const a=night?d[key]:days==='all'?d:d.periods[key], count=night?a.finishes:a.plays;
  const data=night?a.courses.map(r=>[label(r.courseId),r.finishes]):Object.entries(a.maps).map(([k,v])=>[label(k),v.plays??v]);
  const metric=night?'完走':'プレイ';
  const scope=night?'承認済みの完走のみ。途中終了は含みません。':'旧市街と暁鐘の寺の保存済みプレイ。途中終了を含み、人数は端末単位です。最大30分遅れます。';
  const trend=night?[d.today,d.last7Days,d.allTime].map(x=>x.finishes):[d.periods.today.plays,d.periods.last7Days.plays,d.plays];
  output.append(cards([[metric+'数',count],[metric+'人数',a.players],['1人あたり',a.players?count/a.players:null]]),
    both(bars('コース別の'+metric+'数',data,scope),bars('期間別の'+metric+'数',['今日','7日間','累計'].map((k,i)=>[k,trend[i]]),'公開集計です。管理者接続後は、終了状況や前日比も確認できます。')));
  output.append(night?bars('名前登録別の完走数',[['名前あり',a.namedFinishes],['名前なし',a.unnamedFinishes]]):
    bars('直近7日間のプレイ数',d.days.slice(-7).map(r=>[r.day.slice(5),r.plays])));
}
function normalize(r){
  const state=r.result==='quit'?'quit':['caught','fell','finished','time'].includes(r.result)?'end':'open';
  return {...r,name:r.name||'名前なし',state,available:r.replay?'yes':'no',fpsBand:r.fps==null?'missing':r.fps<30?'low':'ok',
    device:r.device||'unknown',outcome:state==='open'?'終了未確認':label(r.result)};
}
function players(rows){
  const start=stamp(range().from);
  return group(rows,r=>r.player).map(([,runs])=>{
    const r=runs[0], active=new Set(runs.map(x=>iso(x.at))).size;
    return {...r,at:r.at,name:runs.find(x=>x.name!=='名前なし')?.name||'名前なし',active,
      kind:r.firstAt<start?'returning':'first',plays:runs.length,ends:runs.filter(x=>x.state==='end').length,
      quits:runs.filter(x=>x.state==='quit').length,fps:avg(runs.map(x=>x.fps).filter(Number.isFinite)),runs};
  });
}
function caption(note){
  const help=el('details',null,'help');help.append(el('summary','集計方法'),el('p',note));return help;
}
function dashboard(all){
  const {from,to}=range(),rows=all.filter(r=>r.at>=stamp(from)),people=players(rows);
  const n=people.filter(p=>p.kind==='first').length;
  const today=all.filter(r=>r.at>=stamp(to)).length,yesterday=all.filter(r=>r.at>=stamp(to)-86400000&&r.at<stamp(to)).length;
  const change=today-yesterday;
  const first=from==='1970-01-01'?iso(rows.at(-1)?.at??stamp(to)):from;
  const timeline=[],counts=new Map(frequencyDays(rows));
  for(let t=stamp(to);t>=stamp(first)&&timeline.length<14;t-=86400000)timeline.unshift([iso(t).slice(5),counts.get(iso(t))||0]);
  const done=rows.filter(r=>r.state==='end').length;
  output.append(cards([['プレイ数',rows.length],['プレイヤー',people.length],['終了率',ratio(done,rows.length)]]),
    cards([['新規',n],['リピーター',people.length-n],['最終日・前日差',(change>0?'+':'')+num(change)+'回']]),
    both(bars('日別プレイ数',timeline,'期間内の直近14日まで。最終日の前日差は前日1日分との比較です。'),
    bars('コース別プレイ数',frequency(rows,r=>r.course),'新規は最初の保存記録が期間内のプレイヤーです。')));
}
function frequencyDays(rows){return group(rows,r=>iso(r.at)).map(([k,v])=>[k,v.length])}
function runNote(){
  return (night?'TA・GPの開始記録を開始日時で集計。完走を終了として数え、予約のみの記録を除きます。端末は同日利用の記録を参照。':'保存できたプレイを受信日時で集計。逃げ切り・落下・捕獲を終了として数えます。')+'途中終了・終了未確認は終了率の分子に含めません。';
}
function field(value){return value==null||value===''?'—':String(value)}
const fmtTime=t=>Number.isFinite(t)?new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false}):'—';
const seconds=t=>{if(!Number.isFinite(t))return '—';const ms=Math.round(t*1000);return Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')};
const column=(key,title,format=field)=>({key,title,format});
const nameCol=column('name','名前'), atCol=column('at','日時',fmtTime),courseCol=column('course','コース',label), deviceCol=column('device','端末',label), fpsCol=column('fps','平均FPS',num);
function select(name,options,value,change){
  const s=el('select');s.setAttribute('aria-label',name);
  for(const [v,k] of options)s.add(new Option(k,v));
  s.value=value;s.onchange=()=>change(s.value);return s;
}
function grid(rows,columns,options={}){
  const {facet=[],open,store=tab,searchHint='検索',size=50,sort=columns[0].key,desc=true}=options;
  const state=filters.get(store)||{q:'',sort,desc,page:0,by:{}};
  filters.set(store,state);
  const box=el('section',null,'panel'),controls=el('div',null,'filters'),info=el('p'),area=el('div'),pager=el('div',null,'pager');
  const search=el('input');search.type='search';search.placeholder=searchHint;search.setAttribute('aria-label',searchHint);
  search.value=state.q;search.oninput=()=>{state.q=search.value;resetPage()};controls.append(search);
  const selectors=[];
  for(const [key,title] of facet){
    const values=[...new Set(rows.map(r=>r[key]).filter(x=>x!=null))].sort();
    if(!values.includes(state.by[key]))delete state.by[key];
    const filter=select(title,[['',title+'すべて'],...values.map(x=>[x,label(x)])],state.by[key]||'',v=>{state.by[key]=v;resetPage()});
    selectors.push(filter);controls.append(filter);
  }
  controls.append(button('クリア',()=>{state.q=search.value='';state.by={};state.sort=sort;state.desc=desc;selectors.forEach(s=>s.value='');resetPage()}));
  box.append(controls,info,area,pager);
  function resetPage(){state.page=0;draw()}
  function draw(){
    const q=state.q.trim().toLowerCase();
    const shown=rows.filter(r=>Object.entries(state.by).every(([k,v])=>!v||r[k]===v)&&
      (!q||columns.some(c=>c.format(r[c.key]).toString().toLowerCase().includes(q))||r.description?.toLowerCase().includes(q)));
    const key=state.sort;
    shown.sort((a,b)=>{
      const x=a[key],y=b[key];if(x==null||y==null)return x==null?(y==null?0:1):-1;
      return (state.desc?-1:1)*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'ja',{numeric:true}));
    });
    const pages=Math.max(1,Math.ceil(shown.length/size));state.page=Math.min(pages-1,state.page);
    info.textContent=num(shown.length)+' / '+num(rows.length)+'件'+(open?'　行を選ぶと詳細を表示':'');
    area.replaceChildren();pager.replaceChildren();
    if(!shown.length){area.append(el('p','条件に合う記録がありません。'));return}
    const wrap=el('div',null,'scroll'),table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    wrap.tabIndex=0;
    for(const c of columns){
      const th=el('th'),active=key===c.key;
      th.setAttribute('aria-sort',active?(state.desc?'descending':'ascending'):'none');
      th.append(button(c.title+(active?(state.desc?' ▾':' ▴'):''),()=>{state.desc=active?!state.desc:true;state.sort=c.key;resetPage()}));head.append(th);
    }
    if(options.play){const h=el('th','再生');h.className='play-cell';head.append(h)}
    for(const r of shown.slice(state.page*size,(state.page+1)*size)){
      const tr=body.insertRow();
      for(const c of columns)tr.append(el('td',c.format(r[c.key])));
      if(open){tr.tabIndex=0;tr.onclick=()=>open(r);tr.onkeydown=e=>{if(e.target===tr&&['Enter',' '].includes(e.key)){e.preventDefault();open(r)}}}
      if(options.play){
        const td=tr.insertCell();td.className='play-cell';
        if(r.replay)td.append(button('再生',e=>{e.stopPropagation();play(r)},'primary'));
        else td.textContent='—';
      }
    }
    wrap.append(table);area.append(wrap);
    const prev=button('前へ',()=>{state.page--;draw()}),next=button('次へ',()=>{state.page++;draw()});
    prev.disabled=!state.page;next.disabled=state.page===pages-1;
    pager.append(prev,el('span',(state.page+1)+' / '+pages),next);
  }
  draw();return box;
}
function show(title,...nodes){
  detail.replaceChildren(actions(el('h3',title),button('閉じる',()=>detail.close())),...nodes);
  if(!detail.open)detail.showModal();
  detail.scrollTop=0;
}
detail.onclose=()=>detail.replaceChildren();
function stopReplay(){
  playing?.abort();playing=null;
  viewer.close();viewer.replaceChildren();
}
viewer.oncancel=e=>{e.preventDefault();stopReplay()};
async function play(r){
  stopReplay();playing=new AbortController();
  const controller=playing,signal=AbortSignal.any([controller.signal,AbortSignal.timeout(60000)]);
  const title=r.name+' · '+label(r.course)+' · '+label(r.mode);
  const hint=el('p','再生データを取得中…');
  viewer.append(actions(el('h3',title),button('閉じる',stopReplay)),hint);viewer.showModal();
  try{
    const value=night?await readSite(++seq,signal,{panel:'replay',replay:r.replay}):
      await get(WORKER+'/admin/replay?id='+encodeURIComponent(r.replay),signal,token);
    signal.throwIfAborted();
    const frame=el('iframe'),origin=night?SITE:location.origin;
    frame.title='プレイの再生';frame.allow='autoplay';
    frame.src=night?SITE+'/owner?tab=playback':'../../'+({'old-town':'index',temple:'temple','rock-canyon':'canyon'}[r.course]||'index')+'.html?ownerReplay=1';
    hint.textContent='再生画面を準備中…';
    const timer=setTimeout(()=>{hint.hidden=false;hint.textContent='読み込みに時間がかかっています。閉じて再試行できます。'},25000);
    controller.signal.addEventListener('abort',()=>clearTimeout(timer));
    window.addEventListener('message',event=>{
      if(event.origin!==origin||event.source!==frame.contentWindow)return;
      if(night?event.data==='night:closed':event.data?.type==='sky-owner-replay-closed')return stopReplay();
      if(night?event.data==='night:ready':event.data?.type==='sky-owner-replay-ready'){
        clearTimeout(timer);hint.hidden=true;
        frame.contentWindow.postMessage(night?{type:'night:play',value}:{type:'sky-owner-replay',record:value,title},origin);
      }
    },{signal:controller.signal});
    viewer.append(frame);
  }catch{hint.textContent='再生データを読み込めません。記録の保存状態と接続を確認してください。'}
}
const playColumns=[nameCol,atCol,courseCol,column('mode','モード',label),column('outcome','結果'),column('seconds','タイム',seconds),fpsCol,deviceCol,column('country','国')];
const playFacets=[['course','コース'],['mode','モード'],['state','終了状況'],['available','再生'],['device','端末'],['fpsBand','FPS']];
function runInfo(r){
  const info=el('dl');
  for(const c of [...playColumns,...(night?[column('place','順位')]:[column('score','スコア'),column('source','配信元',label),column('version','バージョン')])]){
    info.append(el('dt',c.title),el('dd',c.format(r[c.key])));
  }
  show('プレイ詳細',info,r.replay?button('再生',()=>play(r),'primary'):r.listedReplay?
    actions(el('p','この一覧からは再生できません。「全プレイ」の再生ボタンから見られます（管理者の接続が必要）。'),button('全プレイを開く',()=>{detail.close();tab='plays';render()})):el('p','再生データなし'));
}
function plays(rows,store='plays'){
  return grid(rows,[...playColumns,...(night?[column('place','順位')]:[column('score','スコア'),column('source','配信元',label)])],{facet:playFacets,open:runInfo,store,sort:'at',play:true,searchHint:'名前・コース・結果を検索'});
}
function showPlayers(rows){
  const ps=players(rows),first=ps.filter(r=>r.kind==='first').length;
  output.append(cards([['プレイヤー',ps.length],['新規',first],['リピーター',ps.length-first]]),
    grid(ps,[nameCol,column('kind','区分',label),column('at','最終プレイ',fmtTime),column('plays','プレイ数'),column('ends','終了'),column('quits','途中終了'),column('active','利用日数'),fpsCol,deviceCol],
      {sort:'at',facet:[['kind','区分'],['device','最終端末']],searchHint:'名前・端末を検索',open:p=>{
        filters.delete('history');
        show(p.name+' のプレイ履歴',cards([['プレイ数',p.plays],['終了',p.ends],['途中終了',p.quits]]),
          el('p','初回 '+fmtTime(p.firstAt)+'　同じ名前でも識別子ごとに分けて表示します。'),plays(p.runs,'history'));
      }}));
}
function recent(rows){
  const rs=rows.map(r=>({...r,name:r.racerName||r.name||'名前なし',at:Date.parse(r.playedAt),course:r.course||r.map,
    mode:r.mode||r.difficulty,outcome:night?(r.finishPosition?r.finishPosition+'位':'完走'):label(r.reason),
    fps:r.averageFps,seconds:night?r.timeMs/1000:r.t,country:r.countryCode,
    // 空中回廊の公開一覧の replay は有無だけで記録の番号が無いので、ここからは再生しない。
    ...(night?{}:{replay:undefined,listedReplay:!!r.replay})}));
  output.append(el('p',night?'公開完走記録の最新50件。日時は完走時刻です。':'公開プレイ記録の最新50件。日時は受信時刻です。'),
    grid(rs,[...playColumns.filter(c=>c.key!=='device'),column('playNumber','何回目'),...(night?[column('rankName','ランク'),column('rankLevel','レベル')]:[column('score','スコア')])],
      {facet:playFacets.slice(0,2),sort:'at',open:r=>runInfo({...r,place:r.finishPosition}),searchHint:'名前・コースを検索'}));
}
function flow(rows){
  const boots=sum(rows,'boots'), homes=sum(rows,'homes'),starts=sum(rows,'starts'),ends=sum(rows,'finishes'),quits=sum(rows,'quits');
  output.append(cards([['起動',boots],['ホーム表示',homes],['途中終了通知',quits]]),
    both(bars('起動からホームまで',[['起動',boots],['ホーム',homes]],'起動数とホーム表示数の差は '+num(boots-homes)+' 件です。'),
      bars('開始から終了まで',[['開始',starts],['終了',ends],['途中終了',quits]],'開始と終了の差は '+num(starts-ends)+' 件です。')),
    el('p','受信した計測イベントの集計です。未送信や期間をまたぐプレイがあるため、差のすべてが離脱とは限りません。'),
    grid(rows,[column('version','バージョン'),column('boots','起動'),column('homes','ホーム'),column('starts','開始'),column('finishes','終了'),column('quits','途中終了通知')],{sort:'starts',searchHint:'バージョンを検索'}));
}
function health(rows){
  const samples=sum(rows,'samples'),fps=samples?rows.reduce((a,r)=>a+r.fps*r.samples,0)/samples:null;
  const aggregate=rs=>({samples:sum(rs,'samples'),fps:sum(rs,'samples')?rs.reduce((a,r)=>a+r.fps*r.samples,0)/sum(rs,'samples'):null,slow:sum(rs,'slow'),interrupted:sum(rs,'interrupted')});
  const columns=[fpsCol,column('samples','計測数',num),column('slow','30 FPS未満',num),column('interrupted','途中終了',num)];
  output.append(cards([['平均FPS',fps],['計測数',samples],['30 FPS未満',ratio(sum(rows,'slow'),samples)]]));
  const area=el('div');
  function draw(key){
    const title={device:'端末',version:'バージョン',course:'コース'}[key];
    const segments=group(rows,r=>r[key]).map(([bucket,list])=>({[key]:bucket,...aggregate(list),list}));
    area.replaceChildren(grid(segments,[column(key,title,label),...columns],{sort:'fps',desc:false,store:'health-'+key,searchHint:title+'を検索',
      open:r=>{filters.delete('samples');show(label(r[key])+' の内訳',grid(r.list,[deviceCol,courseCol,column('version','バージョン'),...columns,...(!night?[column('source','配信元',label)]:[])],
        {store:'samples',sort:'fps',desc:false,facet:[['device','端末'],['course','コース']]}))}}));
  }
  const s=select('比較軸',[['device','端末別'],['version','バージョン別'],['course','コース別']],filters.get('axis')||'device',k=>{filters.set('axis',k);draw(k)});
  output.append(actions(s,el('p','計測のある記録のみ。平均FPSは計測数で加重平均しています。')),area);draw(s.value);
}
function reports(rows){
  const intro=section('受信履歴',night?'ゲーム内で届いた要望と不具合報告です。対応状況の更新は詳細管理で行います。':'ゲームから受信した自動エラーです。ゲーム内の要望投稿窓口はありません。');
  const key='console-checks-'+(night?'night':'sky');
  let checked=new Set();
  try{checked=new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
  function draw(){
    const list=rows.map(r=>({...r,seen:checked.has(r.id)?'確認済み':'未確認',excerpt:r.description.slice(0,48)}));
    const block=grid(list,[atCol,column('kind','種類',label),column('excerpt','内容'),column('seen','確認'),column('status','受信状態',label),deviceCol,courseCol],
      {facet:[['seen','確認'],['kind','種類'],['status','状態']],searchHint:'本文・コースを検索',open:r=>{
        const b=button(checked.has(r.id)?'未確認に戻す':'確認済みにする',()=>{
          if(checked.has(r.id))checked.delete(r.id);else checked.add(r.id);
          try{localStorage.setItem(key,JSON.stringify([...checked]))}catch{b.textContent='保存できません';return}
          detail.close();draw();
        });
        show(label(r.kind),el('p',fmtTime(r.at)+' · '+label(r.device)+' · '+label(r.course)+' · '+field(r.version)),el('div',r.description,'message'),
          actions(b,...(night?[link('元の報告を開く',SITE+'/owner?report='+encodeURIComponent(r.id))]:[])));
      }});
    output.replaceChildren(intro,block,el('p','確認マークはこのブラウザにのみ保存します。報告本文は保存しません。'));
  }
  draw();
}
function special(rows){
  output.append(both(bars('コース別プレイ数',frequency(rows,r=>r.course)),bars(night?'モード別':'難易度別',frequency(rows,r=>r.mode))));
  const summary=group(rows,r=>r.course).map(([course,list])=>({
    course,plays:list.length,quit:list.filter(r=>r.state==='quit').length,loss:list.filter(r=>['fell','caught'].includes(r.result)).length,
    success:list.filter(r=>night?r.state==='end':r.result==='time').length,list}));
  output.append(grid(summary,[courseCol,column('plays','プレイ'),column('success',night?'完走':'逃げ切り'),column('quit','途中終了'),...(!night?[column('loss','落下・捕獲')]:[])],
    {sort:'plays',open:r=>{filters.delete('course');show(label(r.course),plays(r.list,'course'))}}));
}
function links(){
  const links=$('links');
  const menu=night?{'コース改善分析':'replays&view=hotspots','CPU':'cpu-benchmarks','雪CPU':'snow-rivals','利用状況':'overview','走行実績':'race-activity','プレイヤー詳細':'analysis','リプレイ':'replays','詳細診断':'performance','版別比較':'version-comparison','要望・報告':'reports'}:{'地図':'map','詰まり':'stuck','プレイヤー詳細':'players','全プレイ・再生':'plays','サーバー状態':'more'};
  const items=Object.entries(menu).map(([text,key])=>link(text,night?SITE+'/owner?tab='+key+'&days='+days:'sky.html#'+key));
  const block=el('details');block.open=tab==='special';
  block.append(el('summary',(night?'NIGHTLINE':'空中回廊')+' の詳細管理'),actions(...items));
  links.replaceChildren(block);
}
async function render(){
  const id=++serial;request?.abort();request=new AbortController();
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(90000)]);
  document.body.classList.toggle('sky',!night);
  if(night&&tab==='progress')tab='summary'; // 進捗は空中回廊だけ
  document.title=(night?'NIGHTLINE':'空中回廊')+'｜'+tabs[tab]+'｜ゲーム管理';
  $('gameLink').href=night?SITE+'/':'../../';
  if(!night&&!token)token=saved();
  if(!connected()&&days==='30')days='7';
  history.replaceState(null,'','?game='+(night?'night':'sky')+'&tab='+tab+'&days='+days);
  for(const b of document.querySelectorAll('[data-game]'))b.setAttribute('aria-pressed',String((b.dataset.game==='night')===night));
  for(const b of document.querySelectorAll('[data-tab]')){b.hidden=night&&b.dataset.tab==='progress';b.setAttribute('aria-pressed',String(b.dataset.tab===tab))}
  $('title').textContent=tabs[tab];$('stamp').textContent='';
  output.replaceChildren();controls();credentials();links();
  if(tab==='progress'){output.append(progress());$('stamp').textContent=AS_OF+' 更新'}
  $('refresh').hidden=!connected()&&!['summary','recent'].includes(tab);
  if($('refresh').hidden)return;
  $('refresh').disabled=true;$('stamp').textContent='読み込み中…';
  try{
    let time=Date.now();
    if(tab==='progress'){
      const data=await panel('runs',signal,{from:day(DAYS-1),to:day()});
      if(id!==serial)return;time=data.at;output.replaceChildren(progress(measure(data.rows)));
    }else if(tab==='recent'){
      const d=await get((night?SITE+'/api':WORKER)+'/recent?limit=50',signal);
      if(id!==serial)return;recent(night?d.entries:d.records);
    }else if(!connected()){
      const d=await get(night?SITE+'/api/race-activity-summary':WORKER+'/stats/plays',signal);
      if(id!==serial)return;publicOverview(d);if(!night)time=d.countedAt;
    }else{
      const bounds=range(),name=['summary','players','plays','special'].includes(tab)?'runs':tab;
      const data=await panel(name,signal,tab==='summary'&&bounds.from===bounds.to?{from:iso(stamp(bounds.from)-86400000),to:bounds.to}:bounds);
      if(id!==serial)return;time=data.at;
      const rows=name==='runs'?data.rows.map(normalize):data.rows;

      if(tab==='plays')output.append(plays(rows));
      else ({summary:dashboard,players:showPlayers,health,flow,reports,special})[tab](rows);
      if(name==='runs')output.append(caption(runNote()));
      if(!night)output.append(el('p','集計の反映には最大5分かかります。'));
    }
    // 通ったトークンだけを保存する（打ち間違いは残さない）
    if(keep&&!night&&token&&tab!=='recent'){save(token);keep=false;credentials()}
    $('stamp').textContent='取得 '+date(time);
  }catch(e){
    if(id!==serial)return;
    const denied=e.status===401||e.status===403;
    if(denied){if(!night&&e.status===401)forget();token='';keep=false;clearPrivate();credentials();controls();$('refresh').hidden=!connected()&&!['summary','recent'].includes(tab)}
    output.replaceChildren(...(tab==='progress'?[progress()]:[]),el('p',denied?'権限を確認できません。接続情報を確認してください。':'取得できませんでした。通信と接続状態を確認して更新してください。','warn'));
    $('stamp').textContent='取得失敗';
  }finally{if(id===serial)$('refresh').disabled=false}
}
for(const [key,name] of Object.entries(tabs)){
  const b=button(name,()=>{tab=key;render()});b.dataset.tab=key;$('tabs').append(b);
}
for(const b of document.querySelectorAll('[data-game]'))b.onclick=()=>{
  const next=b.dataset.game==='night';if(night===next)return;night=next;disconnect();
};
for(const b of document.querySelectorAll('[data-days]'))b.onclick=()=>{days=b.dataset.days;custom=null;render()};
$('refresh').onclick=()=>{cache.clear();render()};
// 保存していないトークンは30分で切る
setInterval(()=>{if(token&&token!==saved()&&Date.now()-lastCheck>1800000)disconnect()},10000);
window.addEventListener('pagehide',()=>{++serial;clearPrivate();channel?.postMessage('close');channel?.close();channel=null;popup=null;token='';clearInterval(watch);auth.replaceChildren();output.replaceChildren()});
window.addEventListener('pageshow',e=>{if(e.persisted)render()});
render();

// ===== 線上對戰：開房間配對（PeerJS / WebRTC 點對點）+ 手動桌面 =====
// 每個人只操作自己這一邊，改完就把「對手看得到的樣子」傳過去；招式效果不自動判定
(function(){
const $=id=>document.getElementById(id);
const PREFIX='pokeca-tw-room-';               // PeerJS 上的房間 id 前綴
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LS_NAME='pokeca.battleName';
const MK='assets/images/markers/';

// ---------- 狀態 ----------
const B={role:null,peer:null,conn:null,room:'',name:'',oppName:'對手',deck:null,
  phase:'lobby',first:null,turn:null,turnNo:0,ready:false,oppReady:false,mull:0,
  S:null,opp:null,stadium:null,rem:{me:false,op:false}};
let uid=1;
const blank=()=>({deck:[],hand:[],prize:[],active:null,bench:[],discard:[],lost:[],show:[],did:{en:0,sup:0}}); // did：這回合手填能量、使用支援者的次數
// 公開區每一格：{id, open:對手看得到正面, held:卡其實已經在手牌（只是告訴對手拿了什麼）, from:從哪裡拿的}
const FROM={hand:'手牌',deck:'牌庫',discard:'棄牌區',lost:'放逐區',prize:'獎賞卡',stadium:'競技場',show:'公開區',board:'場上'};
const card=id=>byId[id]||{id,name:'未知的卡',img:'',cat:-1};
const cn=id=>{ const c=card(id); return c.name+halfLabel(c); };
const isMon=id=>card(id).cat===0;
const isBasic=id=>isMon(id)&&card(id).stage==='基礎';
const isEnergy=id=>card(id).cat>=5;
const shuffle=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.random()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };
const newStack=id=>({sid:uid++,pk:[id],att:[],dmg:0,st:{poison:false,burn:false,cond:''}});
// 備戰區平常 5 隻，有卡牌效果時最多 8 隻（程式不判定效果，超過 5 隻只提醒）；開局準備時一律 5 隻
const BENCH=5, BENCH_MAX=8;
const benchFull=()=>B.S.bench.length>=(B.phase==='setup'?BENCH:BENCH_MAX);
const benchNote=()=>{ if(B.S.bench.length>BENCH) toast(`備戰區第 ${B.S.bench.length} 隻：要有卡牌效果才能超過 5 隻`); };
const stacks=()=>[B.S.active,...B.S.bench].filter(Boolean);
const findSt=sid=>stacks().find(s=>s.sid===sid);
const topOf=s=>s.pk[s.pk.length-1];

// ---------- 大廳：選牌組 ----------
const deckSel=$('bDeck'), codeRow=$('bCodeRow'), codeIn=$('bCode'), info=$('bDeckInfo');
$('bName').value=localStorage.getItem(LS_NAME)||'';
function deckOptions(){
  const opts=[];
  try{ const c=JSON.parse(localStorage.getItem(LSC)); if(c&&c.cards&&Object.keys(c.cards).length) opts.push({v:'cur',t:`組牌區：${c.name||'我的牌組'}`,cards:c.cards}); }catch(e){}
  loadAll().forEach((d,i)=>opts.push({v:'s'+i,t:`已儲存：${d.name}`,cards:d.cards}));
  opts.push({v:'code',t:'貼上牌組代碼…'});
  return opts;
}
const OPTS=deckOptions();
deckSel.innerHTML=OPTS.map(o=>`<option value="${o.v}">${esc(o.t)}</option>`).join('');
function readDeck(){
  const o=OPTS.find(x=>x.v===deckSel.value); codeRow.hidden=o.v!=='code';
  let cards=o.cards, name=o.t.replace(/^.*?：/,'');
  if(o.v==='code'){ if(!codeIn.value.trim()){ info.textContent='貼上組牌頁「分享代碼」產生的 PK1- 代碼'; info.className='lmsg'; return null; }
    try{ const d=DeckCode.decode(codeIn.value); cards=d.cards; name=d.name; }catch(e){ info.textContent=e.message; info.className='lmsg bad'; return null; } }
  const list=Object.entries(cards).flatMap(([id,n])=>byId[id]?Array(n).fill(+id):[]);
  const basics=list.filter(isBasic).length;
  const warn=list.length!==60?`（不是 60 張，正式對戰要剛好 60 張）`:'';
  if(!basics){ info.textContent=`「${name}」沒有基礎寶可夢，沒辦法開始對戰`; info.className='lmsg bad'; return null; }
  info.textContent=`「${name}」${list.length} 張・基礎寶可夢 ${basics} 張${warn}`; info.className='lmsg'+(warn?' warn':' ok');
  return {name,list};
}
deckSel.addEventListener('change',()=>{ B.deck=readDeck(); });
codeIn.addEventListener('input',()=>{ B.deck=readDeck(); });
B.deck=readDeck();
if(OPTS.length===1) info.textContent='你還沒有組牌：先到「組牌」頁組一副，或貼上朋友給的牌組代碼';

// ---------- 連線 ----------
const msg=(t,cls='')=>{ $('bMsg').textContent=t; $('bMsg').className='lmsg '+cls; };
const net=(t,cls)=>{ $('bNet').className='netdot '+(cls||''); $('bNet').title=t; $('netPill').innerHTML=`<span class="netdot ${cls||''}"></span>${esc(t)}`; };
const genCode=()=>Array.from({length:6},()=>CODE_CHARS[Math.random()*CODE_CHARS.length|0]).join('');
function precheck(){
  B.name=($('bName').value.trim()||'玩家').slice(0,12); localStorage.setItem(LS_NAME,B.name);
  B.deck=readDeck(); if(!B.deck){ msg('先選一副可以用的牌組','bad'); playSound('err'); return false; }
  if(typeof Peer==='undefined'){ msg('連線元件載入失敗，請重新整理這一頁','bad'); return false; }
  return true;
}
function lockLobby(on){ ['bCreate','bJoin','bRoom','bDeck','bName','bCode'].forEach(id=>$(id).disabled=on); }
function createRoom(tries=0){
  if(!precheck()) return; lockLobby(true);
  B.role='host'; B.room=genCode(); msg('正在開房間…'); net('開房間中…','wait');
  const peer=B.peer=new Peer(PREFIX+B.room);
  peer.on('open',()=>{
    const local=location.protocol==='file:'||/^(localhost|127\.|\[::1\])/.test(location.hostname);
    const link=location.href.split(/[?#]/)[0]+'?room='+B.room;
    $('bRoomBox').hidden=false;
    $('bRoomBox').innerHTML=`<small>房號</small><b class="rcode">${B.room}</b>
      <div class="lrow"><button class="btn" type="button" id="cpCode">複製房號</button>${local?'':'<button class="btn" type="button" id="cpLink">複製邀請連結</button>'}<button class="btn" type="button" id="bCancel">取消</button></div>
      <p class="lmsg">${local?'把房號傳給對手，對方在自己的電腦打開這個網站輸入房號（這是本機網址，所以沒有邀請連結）':'把房號或連結傳給對手，等對方加入…'}</p>`;
    $('cpCode').onclick=()=>copy(B.room); if(!local) $('cpLink').onclick=()=>copy(link); $('bCancel').onclick=()=>location.reload();
    msg(''); net(`房間 ${B.room}・等待對手`,'wait');
  });
  peer.on('disconnected',()=>{ if(!peer.destroyed) setTimeout(()=>{ if(!peer.destroyed&&peer.disconnected) peer.reconnect(); },2000); }); // 和配對伺服器斷線就重連，房號才不會失效
  peer.on('connection',c=>{
    if(B.conn){ c.on('open',()=>{ c.send({t:'full'}); setTimeout(()=>c.close(),400); }); setTimeout(()=>c.close(),SLOT_MS); return; } // 位子有人（包含還在連線中的）就拒絕
    attach(c);
  });
  peer.on('error',e=>{
    if(e.type==='unavailable-id'&&tries<3){ peer.destroy(); lockLobby(false); return createRoom(tries+1); }
    netError(e);
  });
}
function joinRoom(code){
  code=String(code||$('bRoom').value).trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(code.length!==6){ msg('房號是 6 個英數字','bad'); playSound('err'); return; }
  if(!precheck()) return; lockLobby(true);
  B.role='guest'; B.room=code; msg(`正在加入房間 ${code}…`); net('連線中…','wait');
  const peer=B.peer=new Peer();
  peer.on('open',()=>attach(peer.connect(PREFIX+code,{reliable:true})));
  peer.on('error',netError);
  setTimeout(()=>{ if(B.peer===peer&&!peer.destroyed&&B.phase==='lobby'&&B.role==='guest'&&!(B.conn&&B.conn.open)){ msg('連不上這個房間：確認房號正確、房主還開著頁面','bad'); net('連線失敗','bad'); lockLobby(false); B.conn=null; peer.destroy(); } },15000);
}
function netError(e){
  const t={ 'peer-unavailable':'找不到這個房間：房號可能打錯，或房主已經關掉頁面', 'network':'網路連線有問題', 'server-error':'配對伺服器暫時連不上，稍後再試', 'browser-incompatible':'這個瀏覽器不支援點對點連線' }[e.type]||('連線出錯：'+e.type);
  if(B.phase==='lobby'){ msg(t,'bad'); lockLobby(false); $('bRoomBox').hidden=true; B.conn=null; B.peer&&B.peer.destroy(); } else { addLog(t,'sys'); toast(t); }
  net('連線失敗','bad'); playSound('err');
}
// 一個房間只有一個位子：收到連線就先佔住，斷線、出錯，或逾時還沒打招呼才讓出來
const SLOT_MS=15000;
function attach(c){
  const old=B.conn; B.conn=c; if(old&&old!==c) old.close();
  c.on('open',()=>{ if(B.conn!==c) return c.close(); net(`已連線・房間 ${B.room}`,'ok'); send({t:'hello',name:B.name,deck:B.deck.list.length}); });
  c.on('data',m=>{ if(B.conn===c) onData(m); });
  c.on('close',()=>release(c));
  c.on('error',()=>{ if(!c.open) release(c); }); // 已經連上的，真的斷線時會另外收到 close
  setTimeout(()=>{ if(!c.greeted) release(c); },SLOT_MS); // 還沒 open 的連線關掉時不會有 close 事件，所以要自己計時
}
function release(c){
  if(B.conn!==c) return; B.conn=null; c.close();
  if(B.phase==='lobby'){ if(B.role==='host') net(`房間 ${B.room}・等待對手`,'wait'); return; }
  net('對手已離線','bad'); if(c.greeted){ addLog(`${B.oppName} 離開了房間`,'sys'); toast('對手已離線'); } renderMid();
}
const send=o=>{ if(B.conn&&B.conn.open) B.conn.send(o); };
const copy=t=>(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('已複製'),()=>prompt('複製這段文字',t));
$('bCreate').addEventListener('click',()=>createRoom());
$('bJoin').addEventListener('click',()=>joinRoom());
$('bRoom').addEventListener('keydown',e=>{ if(e.key==='Enter') joinRoom(); });
{ const q=new URLSearchParams(location.search).get('room'); if(q){ $('bRoom').value=q.toUpperCase(); msg(`收到邀請：選好牌組後按「加入」進入房間 ${q.toUpperCase()}`,'ok'); } }

// ---------- 收到對手的訊息 ----------
// 對手傳來的東西不能直接相信：只留下數字和認得的狀態，避免奇怪的內容被放進頁面
const num=(v,max=999)=>Math.max(0,Math.min(max,Math.floor(+v)||0));
const ids=a=>(Array.isArray(a)?a:[]).slice(0,200).map(v=>num(v,1e8));
const cleanStack=s=>{ if(!s||typeof s!=='object') return null; if(s.hidden) return {hidden:true};
  const pk=ids(s.pk); if(!pk.length) return null; const t=s.st||{};
  return {sid:num(s.sid,1e8),ab:!!s.ab,pk,att:ids(s.att),dmg:num(s.dmg,9999),st:{poison:!!t.poison,burn:!!t.burn,cond:Object.hasOwn(COND,t.cond)?t.cond:''}}; };
const cleanSide=v=>({deck:num(v?.deck),hand:num(v?.hand),prize:num(v?.prize,6),active:cleanStack(v?.active),
  bench:(Array.isArray(v?.bench)?v.bench:[]).slice(0,BENCH_MAX).map(cleanStack).filter(Boolean),discard:ids(v?.discard),lost:ids(v?.lost),did:{en:num(v?.did?.en,99),sup:num(v?.did?.sup,99)},
  show:(Array.isArray(v?.show)?v.show:[]).slice(0,30).map(e=>{ const o=!!(e&&e.open); return {id:o?num(e.id,1e8):0,open:o,held:!!(e&&e.held),from:Object.hasOwn(FROM,e?.from)?e.from:''}; })});
// 每種訊息只在該出現的時機才接受：對方是誰、打過招呼沒、遊戲在哪個階段、輪到誰
function allowed(t){
  const p=B.phase, greeted=!!B.conn?.greeted, play=p==='play';
  if(t==='hello') return !greeted; // 每個連線只處理一次
  if(t==='full') return B.role==='guest'&&p==='lobby'&&!greeted;
  if(!greeted) return false;
  switch(t){
    case 'start': return B.role==='guest'&&(p==='lobby'||p==='over'&&B.rem.me&&B.rem.op);
    case 'ready': return p==='setup'&&!B.oppReady;
    case 'turn': case 'attack': return play&&B.turn==='op'; // 只有輪到對手時，他才能攻擊或結束回合
    case 'atkdone': return play&&!!B.atkOut&&!B.atkOut.done;
    case 'stadium': case 'dmg': case 'st': case 'strip': case 'ko': case 'over': return play;
    case 'rematch': return p==='over'&&!B.rem.op;
    case 'side': case 'log': case 'chat': case 'coin': case 'reveal': case 'sfx': return p!=='lobby';
  }
  return false;
}
function onData(m){
  if(!m||typeof m!=='object'||!allowed(m.t)) return;
  switch(m.t){
    case 'hello': B.conn.greeted=true; B.oppName=String(m.name||'對手').slice(0,12);
      if(B.role==='host') hostStart(); break; // 對手離線後換人（或重新）加入，就重新開一場
    case 'start': startGame(m.first===B.role?'me':'op'); break;
    case 'full': msg('這個房間已經有兩個人了','bad'); net('房間已滿','bad'); lockLobby(false); B.conn=null; B.peer.destroy(); break;
    case 'side': B.opp=cleanSide(m.side); renderSide(false); renderMid(); if(menuRe) menuRe(); if(STRIP&&dlg.open) STRIP(); break;
    case 'log': addLog(String(m.text).slice(0,200),'op'); break;
    case 'chat': addLog(`${B.oppName}：${String(m.text).slice(0,80)}`,'chat'); playSound('flip'); break;
    case 'coin': showCoin(m.r==='heads'?'heads':'tails',B.oppName); break;
    case 'reveal': showReveal(ids(m.ids),String(m.why||'給你看的卡').slice(0,60)); break;
    case 'ready': B.oppReady=true; B.oppMull=num(m.mull); addLog(`${B.oppName} 準備好了`,'sys'); bothReady(); renderMid(); break;
    case 'turn': B.turn='me'; B.turnNo++; startMyTurn(); break;
    case 'stadium': { if(m.id!=null) m.id=num(m.id,1e8); else if(B.stadium?.owner!=='op') break; // 只能收走他自己的競技場
      if(B.stadium&&B.stadium.owner==='me'&&m.id!=null){ B.S.discard.push(B.stadium.id); }
      B.stadium=m.id==null?null:{id:m.id,owner:'op'}; commit(); break; }
    case 'attack': if(B.phase!=='play') break;
      B.atk={name:String(m.name||'招式').slice(0,40),dmg:num(m.dmg,9999),hits:[...new Map((Array.isArray(m.hits)?m.hits:[]).slice(0,BENCH_MAX+1).map(h=>[num(h?.sid,1e8),{sid:num(h?.sid,1e8),n:num(h?.n,9999)}])).values()].filter(h=>h.n),effect:String(m.effect||'').slice(0,400),types:(Array.isArray(m.types)?m.types:[]).slice(0,4).map(t=>String(t).slice(0,4))};
      sfx('attack'); renderMid(); openAtk(); break;
    case 'sfx': sfx(String(m.k)); break;
    case 'dmg': { const s=findSt(num(m.sid,1e8)), n=Math.max(-500,Math.min(500,Math.trunc(+m.n)||0)); if(B.phase!=='play'||!s||!n) break;
      const was=s.dmg; s.dmg=Math.max(0,s.dmg+n); if(s.dmg===was) break;
      act(`${cn(topOf(s))} 被${B.oppName}${n>0?'放上':'拿掉'} ${Math.abs(s.dmg-was)} 點傷害指示物（目前 ${s.dmg}）`); commit(); if(menuRe) menuRe(); checkKo(s.sid,s.dmg-was); break; }
    case 'st': { const s=B.S.active; if(B.phase!=='play'||!s||s.sid!==num(m.sid,1e8)) break; const nm=cn(topOf(s)), k=m.k;
      if(k==='cure'){ s.st={...NO_ST}; act(`${nm} 的特殊狀態被${B.oppName}解除`); }
      else if(k==='poison'||k==='burn'){ s.st[k]=!s.st[k]; act(`${nm} 被${B.oppName}${s.st[k]?'加上':'解除'}${k==='poison'?'中毒':'灼傷'}`); }
      else if(Object.hasOwn(COND,k)){ const on=s.st.cond!==k; s.st.cond=on?k:''; act(`${nm} 被${B.oppName}${on?'加上':'解除'}${COND[k]}`); }
      else break;
      commit(); if(menuRe) menuRe(); break; }
    case 'strip': if(B.phase!=='play') break;
      A.strip(num(m.sid,1e8),String(m.name||''),num(m.n,60),B.oppName); commit(); if(menuRe) menuRe(); if(STRIP&&dlg.open) STRIP(); break;
    case 'atkdone': if(B.atkOut){ B.atkOut.done=true; afterAttack(); } break;
    case 'ko': { const c=card(num(m.id,1e8)), n=(B.atkOut&&B.prizeDue?B.koN:0)+(c.prize||1); if(B.atkOut) B.prizeDue=true; // 同一次攻擊擊倒好幾隻就加起來
      B.koN=n; toast(`${cn(c.id)} 昏厥：你可以拿 ${n} 張獎賞卡`); break; }
    case 'over': gameOver(m.winner==='me'?'op':'me',String(m.why||'').slice(0,60)); break;
    case 'rematch': B.rem.op=true; addLog(`${B.oppName} 想再來一場`,'sys'); tryRematch(); renderMid(); break;
  }
}
function hostStart(){ const hostFirst=Math.random()<.5; send({t:'start',first:hostFirst?'host':'guest'}); startGame(hostFirst?'me':'op'); }

// ---------- 外觀：自己的圖片當牌背、桌面（只存在這台電腦，不會傳給對手） ----------
const SKIN={
  back:{t:'牌背',d:'牌庫、獎賞卡這些蓋著的卡',w:480,h:671,css:u=>({'--back':`${u} center/cover no-repeat border-box`,'--back-logo':'none'})},
  mat:{t:'桌面',d:'對戰桌的背景',w:1920,h:1200,css:u=>({'--mat':`linear-gradient(rgba(14,16,22,.45),rgba(14,16,22,.45)),${u} center/cover no-repeat`})}, // 蓋一層暗色，字才看得清楚
};
const skinKey=k=>'pokeca.skin.'+k, skinGet=k=>{ const v=localStorage.getItem(skinKey(k)); return v&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v)?v:null; };
function paintSkin(){
  const st=document.documentElement.style;
  for(const k in SKIN){ const v=skinGet(k); for(const [p,x] of Object.entries(SKIN[k].css(`url("${v}")`))) v?st.setProperty(p,x):st.removeProperty(p); }
}
// 縮小再存：牌背裁成卡片比例，桌面最長 1920，檔案才不會塞爆瀏覽器的儲存空間
async function loadSkin(k,file){
  const {w,h}=SKIN[k], im=new Image(), url=URL.createObjectURL(file);
  try{
    im.src=url; await im.decode();
    const iw=im.naturalWidth||w, ih=im.naturalHeight||h, cv=document.createElement('canvas'), g=cv.getContext('2d');
    if(k==='back'){ cv.width=w; cv.height=h; const r=Math.max(w/iw,h/ih); g.drawImage(im,(w-iw*r)/2,(h-ih*r)/2,iw*r,ih*r); }
    else { const r=Math.min(1,w/iw,w/ih); cv.width=Math.max(1,Math.round(iw*r)); cv.height=Math.max(1,Math.round(ih*r)); g.drawImage(im,0,0,cv.width,cv.height); }
    let data=cv.toDataURL('image/webp',.85); if(data.length>2e6) data=cv.toDataURL('image/webp',.6);
    try{ localStorage.setItem(skinKey(k),data); }catch(e){ toast('瀏覽器的儲存空間不夠，請換小一點的圖'); return false; }
    paintSkin(); toast(`${SKIN[k].t}換好了`); return true;
  }catch(e){ toast('這個檔案不是可以用的圖片'); playSound('err'); return false; }
  finally{ URL.revokeObjectURL(url); }
}
function openSkin(){
  if(dlg.open) return;
  const draw=()=>{
    dlg.innerHTML=`<h3 class="dchead">換牌背／桌面</h3><p class="dcsub">選一張圖片就會自動套用，也可以把圖片拖到框框裡。圖片只存在這台電腦，對手看不到。</p>
      <div class="bskin">${Object.entries(SKIN).map(([k,o])=>`<div class="bskc" data-sk="${k}"><label class="bskp ${k}"><input type="file" accept="image/*" aria-label="選${o.t}圖片">${k==='back'?'<span class="bback"></span>':'<span class="bskm"></span>'}</label>
        <b>${o.t}</b><small>${o.d}</small><div class="bskb"><button type="button" class="btn sm" data-pick>選圖片</button><button type="button" class="btn sm" data-reset ${skinGet(k)?'':'disabled'}>恢復預設</button></div></div>`).join('')}</div>
      <button type="button" id="skOk">完成</button>`;
    dlg.querySelector('#skOk').onclick=()=>dlg.close();
    dlg.querySelectorAll('.bskc').forEach(el=>{ const k=el.dataset.sk, inp=el.querySelector('input');
      const use=async f=>{ if(f&&await loadSkin(k,f)&&dlg.querySelector('.bskin')) draw(); inp.value=''; };
      inp.onchange=()=>use(inp.files[0]);
      el.querySelector('[data-pick]').onclick=()=>inp.click();
      el.querySelector('[data-reset]').onclick=()=>{ localStorage.removeItem(skinKey(k)); paintSkin(); draw(); };
      el.ondragover=e=>{ e.preventDefault(); el.classList.add('hot'); }; el.ondragleave=()=>el.classList.remove('hot');
      el.ondrop=e=>{ e.preventDefault(); el.classList.remove('hot'); use(e.dataTransfer.files[0]); };
    });
  };
  draw(); dlg.showModal();
}
paintSkin();
document.querySelectorAll('[data-skin]').forEach(b=>b.addEventListener('click',openSkin));

// ---------- 開局 ----------
// 開局擲硬幣動畫：正面＝開房間的人先攻、反面＝加入的人先攻，所以兩邊看到同一面；點一下可以跳過
let coinEnd=null;
function coinIntro(){
  coinEnd&&coinEnd();
  const mine=B.first==='me', heads=mine===(B.role==='host');
  const host=B.role==='host'?B.name:B.oppName, guest=B.role==='host'?B.oppName:B.name;
  const el=document.createElement('div'); el.className='cintro'; el.setAttribute('role','status');
  el.innerHTML=`<p class="cint">擲硬幣決定先後攻</p><div class="cinc ${heads?'h':'t'}"><img src="${MK}coin_front.webp" alt=""><img class="cinb" src="${MK}coin_front.webp" alt=""></div>
    <p class="cinr">正面：${esc(host)} 先攻　反面：${esc(guest)} 先攻</p>`;
  const show=()=>{ if(el.classList.contains('done')) return; el.classList.add('done'); playSound('ok');
    el.querySelector('.cinr').outerHTML=`<div class="cinw"><b class="${mine?'me':''}">${heads?'正面':'反面'}！你是${mine?'先攻':'後攻'}</b><span>先攻 ${esc(mine?B.name:B.oppName)}　・　後攻 ${esc(mine?B.oppName:B.name)}</span>
      <small>${mine?'先攻第一回合不能攻擊、不能使用支援者':'對手先開始，第一回合他不能攻擊、不能使用支援者'}</small><small>點一下繼續</small></div>`; };
  const end=()=>{ clearTimeout(t1); clearTimeout(t2); el.remove(); if(coinEnd===end) coinEnd=null; };
  const t1=setTimeout(show,2000), t2=setTimeout(end,5500);
  el.onclick=()=>el.classList.contains('done')?end():show();
  coinEnd=end; document.body.append(el); playSound('flip');
}
const firstTag=mine=>B.first?`<span class="bfirst${(B.first==='me')===mine?' on':''}">${(B.first==='me')===mine?'先攻':'後攻'}</span>`:'';
function startGame(first){
  Object.assign(B,{phase:'setup',first,turn:null,turnNo:0,ready:false,oppReady:false,mull:0,oppMull:0,opp:null,stadium:null,coin:null,atk:null,atkOut:null,prizeDue:false,koN:1,rem:{me:false,op:false}});
  B.S=blank(); B.S.deck=shuffle([...B.deck.list]);
  B.pre=[...new Set(B.deck.list)].map(id=>{ const i=new Image(); i.src=card(id).img; return i; }); // 先載好整副牌的圖，中途斷網也看得到
  $('lobby').hidden=true; $('table').hidden=false; $('bLog').innerHTML='';
  $('bRoomTag').textContent=`房間 ${B.room}`;
  $('pageSub').textContent=`${B.name} vs ${B.oppName}`;
  addLog(`對戰開始：${B.name} vs ${B.oppName}`,'sys');
  addLog(`擲硬幣決定 ${first==='me'?B.name:B.oppName} 先攻`,'sys');
  drawN(7,true);
  addLog('把基礎寶可夢蓋著放到戰鬥場（必放 1 隻）和備戰區，再按「準備好了」','sys');
  if(!B.S.hand.some(isBasic)) addLog('你的手牌沒有基礎寶可夢，按「重抽」','sys');
  document.body.classList.add('battling'); bgmStart();
  commit(); fit(); coinIntro(); if(!wideMq.matches) $('table').scrollIntoView({behavior:'smooth',block:'start'});
}
function mulligan(){
  if(B.S.hand.some(isBasic)) return;
  const shown=[...B.S.hand]; B.mull++;
  send({t:'reveal',ids:shown,why:`${B.name} 手牌沒有基礎寶可夢（第 ${B.mull} 次重抽）`});
  B.S.deck=shuffle([...B.S.deck,...B.S.hand]); B.S.hand=[];
  act(`手牌沒有基礎寶可夢，給對手看過後洗回牌庫重抽（第 ${B.mull} 次）`);
  drawN(7,true); commit();
}
function setReady(){
  if(B.ready) return;
  if(!B.S.active){ toast('先放 1 隻基礎寶可夢到戰鬥場'); playSound('err'); return; }
  B.ready=true; B.S.prize=B.S.deck.splice(0,6);
  act(`準備好了（戰鬥場 1 隻、備戰區 ${B.S.bench.length} 隻，放好 6 張獎賞卡）`);
  send({t:'ready',mull:B.mull}); commit(); bothReady();
}
function bothReady(){
  if(!(B.ready&&B.oppReady)||B.phase!=='setup') return;
  B.phase='play'; B.turn=B.first; B.turnNo=1;
  addLog('雙方翻開寶可夢，對戰開始！先攻玩家第一回合不能攻擊、也不能使用支援者卡','sys');
  if(B.oppMull>B.mull) addLog(`${B.oppName} 比你多重抽 ${B.oppMull-B.mull} 次：你最多可以多抽 ${B.oppMull-B.mull} 張（點牌庫抽牌）`,'sys');
  commit(); if(B.turn==='me') startMyTurn(); else addLog(`第 1 回合：輪到 ${B.oppName}`,'sys');
}
function startMyTurn(){
  if(B.phase!=='play') return;
  addLog(`第 ${roundNo()} 回合：輪到 ${B.name}`,'sys');
  B.S.show=B.S.show.filter(e=>!e.held); // 上一回合「拿了什麼」的紀錄到自己下個回合就收掉（實體放在公開區的卡留著）
  if(!B.S.deck.length){ act('回合開始時牌庫沒有牌可以抽'); gameOver('op','牌庫沒有牌'); send({t:'over',winner:'op',why:`${B.name} 回合開始時牌庫沒有牌`}); return; }
  B.S.did={en:0,sup:0}; stacks().forEach(s=>s.ab=false); // 特性的使用標記每回合重來
  drawN(1); toast('輪到你了'); playSound('ok'); commit();
}
function endTurn(){
  if(B.phase!=='play'||B.turn!=='me') return;
  const d=B.S.did; act(`結束回合（${d.en?'有':'沒有'}填能量、${d.sup?'有':'沒有'}用支援者）`);
  B.S.did={en:0,sup:0}; B.atkOut=null; B.prizeDue=false; B.turn='op'; B.turnNo++; addLog(`第 ${roundNo()} 回合：輪到 ${B.oppName}`,'sys'); send({t:'turn',no:B.turnNo}); commit();
}
function gameOver(winner,why){
  if(B.phase==='over') return;
  B.phase='over'; B.winner=winner; B.atk=null;
  addLog(`${winner==='me'?B.name:B.oppName} 獲勝！${why?'（'+why+'）':''}`,'sys');
  playSound(winner==='me'?'ok':'err'); bgmStop(); renderMid();
}
function tryRematch(){ if(B.phase==='over'&&B.rem.me&&B.rem.op&&B.role==='host') hostStart(); }

// ---------- 動作（只改自己這一邊） ----------
function act(text){ addLog(`${B.name}：${text}`,'me'); send({t:'log',text:`${B.oppName===B.name?'對手':B.name}：${text}`}); }
const hidden=()=>B.phase==='setup'; // 開局放寶可夢時，對手看不到是哪一隻
function drawN(n,quiet){
  const got=B.S.deck.splice(0,n); B.S.hand.push(...got);
  if(!quiet) act(got.length<n?`抽了 ${got.length} 張（牌庫不夠）`:`抽了 ${n} 張牌`);
  else act(`抽了 ${got.length} 張起手牌`);
  if(got.length) playSound('flip');
  if(PK&&PK.arr===B.S.deck&&got.length){ PK.cut&&PK.cut(got.length); PK.redraw(); } // 正在看牌庫時輪到自己抽牌：位置跟著往前移
}
// 自動記錄：從手牌附加能量、使用支援者。只提醒、不阻擋（有些卡的效果可以多填）
const DID={en:'填過能量',sup:'用過支援者'};
function mark(k){
  if(B.phase!=='play'||B.turn!=='me') return;
  if(++B.S.did[k]>1) toast(`這回合已經${DID[k]}了，這是第 ${B.S.did[k]} 次`);
}
function fromHand(i){ return B.S.hand.splice(i,1)[0]; }
// 打牌的音效：自己和對手都聽得到
const snd=k=>{ sfx(k); send({t:'sfx',k}); };
const A={
  toActive(i){ if(B.S.active) return; const id=fromHand(i); snd('play'); B.S.active=newStack(id); act(hidden()?'放了 1 隻寶可夢到戰鬥場（蓋著）':`把 ${cn(id)} 放到戰鬥場`); },
  toBench(i){ if(benchFull()) return toast(`備戰區最多 ${B.phase==='setup'?BENCH:BENCH_MAX} 隻`); const id=fromHand(i); snd('play'); B.S.bench.push(newStack(id)); act(hidden()?'放了 1 隻寶可夢到備戰區（蓋著）':`把 ${cn(id)} 放到備戰區`); benchNote(); },
  evolve(i,sid){ const s=findSt(sid), id=fromHand(i); snd('evolve'); const from=cn(topOf(s)); s.pk.push(id); s.ab=false; s.st={poison:false,burn:false,cond:''}; act(`把 ${from} 進化成 ${cn(id)}`); },
  attach(i,sid){ const s=findSt(sid), id=fromHand(i); snd('attach'); s.att.push(id); act(`把 ${cn(id)} 附加到 ${cn(topOf(s))}`); if(isEnergy(id)) mark('en'); },
  use(i){ const id=fromHand(i); snd('use'); B.S.discard.push(id); act(`使用了 ${cn(id)}`); if(card(id).cat===3) mark('sup'); },
  did(k){ if(B.phase!=='play'||B.turn!=='me') return; const d=B.S.did; d[k]=d[k]?0:1; act(`更正記錄：這回合${d[k]?'':'沒有'}${DID[k]}`); },
  stadium(i){ const id=fromHand(i); snd('stadium'); if(B.stadium&&B.stadium.owner==='me') B.S.discard.push(B.stadium.id);
    B.stadium={id,owner:'me'}; send({t:'stadium',id}); act(`使用競技場 ${cn(id)}`); },
  discard(i){ const id=fromHand(i); B.S.discard.push(id); act(`把手牌的 ${cn(id)} 丟到棄牌區`); },
  deckTop(i){ const id=fromHand(i); B.S.deck.unshift(id); act('把 1 張手牌放回牌庫上方'); },
  deckBottom(i){ const id=fromHand(i); B.S.deck.push(id); act('把 1 張手牌放到牌庫下方'); },
  lost(i){ const id=fromHand(i); B.S.lost.push(id); act(`把 ${cn(id)} 放到放逐區`); },
  reveal(i){ send({t:'reveal',ids:[B.S.hand[i]],why:`${B.name} 給你看 1 張手牌`}); act(`給對手看了手牌的 ${cn(B.S.hand[i])}`); },
  revealHand(){ send({t:'reveal',ids:[...B.S.hand],why:`${B.name} 公開了全部手牌`}); act(`公開了全部手牌（${B.S.hand.length} 張）`); },
  dmg(sid,n){ const s=findSt(sid); s.dmg=Math.max(0,s.dmg+n); act(`${cn(topOf(s))} ${n>0?'受到':'回復'} ${Math.abs(n)} 點傷害（目前 ${s.dmg}）`); },
  dmgClear(sid){ const s=findSt(sid); s.dmg=0; act(`${cn(topOf(s))} 的傷害全部回復`); },
  toggle(sid,k){ const s=findSt(sid); s.st[k]=!s.st[k]; act(`${cn(topOf(s))} ${s.st[k]?'':'解除'}${k==='poison'?'中毒':'灼傷'}`); },
  cond(sid,c){ const s=findSt(sid); s.st.cond=s.st.cond===c?'':c; act(`${cn(topOf(s))} ${s.st.cond?'陷入'+COND[c]:'解除'+COND[c]}`); },
  cure(sid){ const s=findSt(sid); s.st={poison:false,burn:false,cond:''}; act(`${cn(topOf(s))} 的特殊狀態全部解除`); },
  swap(sid){ const k=B.S.bench.findIndex(s=>s.sid===sid); if(k<0) return; const b=B.S.bench[k], a=B.S.active;
    if(a){ a.st={poison:false,burn:false,cond:''}; B.S.bench[k]=a; } else B.S.bench.splice(k,1);
    B.S.active=b; act(`把 ${cn(topOf(b))} 換到戰鬥場${a?`，${cn(topOf(a))} 回到備戰區`:''}`); },
  detach(sid,k,to){ const s=findSt(sid), id=s.att.splice(k,1)[0]; (to==='hand'?B.S.hand:B.S.discard).push(id); act(`把 ${cn(topOf(s))} 身上的 ${cn(id)} ${to==='hand'?'放回手牌':'丟到棄牌區'}`); },
  strip(sid,name,n,by){ const s=findSt(sid); if(!s) return; let c=0;
    while(c<n){ const k=s.att.findIndex(id=>cn(id)===name); if(k<0) break; B.S.discard.push(s.att.splice(k,1)[0]); c++; }
    if(c) act(`${cn(topOf(s))} 身上的 ${name}${c>1?`×${c}`:''} ${by?`被${by}`:''}丟到棄牌區`); },
  move(sid,k,to){ const s=findSt(sid), o=findSt(to), id=s.att.splice(k,1)[0]; o.att.push(id); act(`把 ${cn(topOf(s))} 身上的 ${cn(id)} 移到 ${cn(topOf(o))}`); },
  ability(sid,name){ const s=findSt(sid); s.ab=!!name; act(name?`${cn(topOf(s))} 使用特性「${name}」`:`${cn(topOf(s))} 的特性改回未使用`); },
  devolve(sid){ const s=findSt(sid); if(s.pk.length<2) return; const id=s.pk.pop(); B.S.hand.push(id); act(`把 ${cn(id)} 退化（放回手牌）`); },
  ko(sid){ const s=findSt(sid); send({t:'ko',id:topOf(s)}); snd('ko'); B.S.discard.push(...s.pk,...s.att); removeSt(sid); act(`${cn(topOf(s))} 昏厥，全部放到棄牌區`); },
  toHand(sid){ const s=findSt(sid); B.S.hand.push(...s.pk,...s.att); removeSt(sid); act(`把 ${cn(topOf(s))} 和身上的卡全部放回手牌`); },
  toDeck(sid){ const s=findSt(sid); B.S.deck.push(...s.pk,...s.att); shuffle(B.S.deck); removeSt(sid); act(`把 ${cn(topOf(s))} 和身上的卡全部洗回牌庫`); },
  draw(n){ if(!B.S.deck.length) return toast('牌庫沒有牌了'); drawN(n); },
  shuffle(){ shuffle(B.S.deck); act('洗了牌庫'); },
  handToDeck(){ const n=B.S.hand.length; B.S.deck.push(...B.S.hand); B.S.hand=[]; shuffle(B.S.deck); act(`把全部手牌（${n} 張）洗回牌庫`); },
  handToBottom(){ const n=B.S.hand.length; B.S.deck.push(...shuffle(B.S.hand)); B.S.hand=[]; act(`把全部手牌（${n} 張）洗勻後放到牌庫下方`); },
  handToDiscard(){ const n=B.S.hand.length; B.S.discard.push(...B.S.hand); B.S.hand=[]; act(`把全部手牌（${n} 張）丟到棄牌區`); },
  // 一次處理選好的幾張手牌：idx 照點選的順序，放到牌庫上方／下方時第一張在最上面
  many(to,idx){ const ids=idx.map(i=>B.S.hand[i]), n=ids.length, nm=ids.map(cn).join('、'); if(!n) return;
    if(to==='reveal'){ send({t:'reveal',ids,why:`${B.name} 給你看 ${n} 張手牌`}); return act(`給對手看了 ${n} 張手牌：${nm}`); }
    B.S.hand=B.S.hand.filter((_,i)=>!idx.includes(i));
    if(to==='discard'){ B.S.discard.push(...ids); act(`把 ${n} 張手牌丟到棄牌區：${nm}`); }
    else if(to==='lost'){ B.S.lost.push(...ids); act(`把 ${n} 張手牌放到放逐區：${nm}`); }
    else if(to==='deck'){ B.S.deck.push(...ids); shuffle(B.S.deck); act(`把 ${n} 張手牌洗回牌庫`); }
    else if(to==='top'){ B.S.deck.unshift(...ids); act(`把 ${n} 張手牌放回牌庫上方`); }
    else if(to==='bottom'){ B.S.deck.push(...ids); act(`把 ${n} 張手牌放到牌庫下方`); } },
  prize(){ if(!B.S.prize.length) return; const i=Math.random()*B.S.prize.length|0, id=B.S.prize.splice(i,1)[0]; B.S.hand.push(id); took(id,'prize'); prizeTaken(); act(`拿了 1 張獎賞卡（剩 ${B.S.prize.length} 張）`);
    if(!B.S.prize.length&&B.phase==='play'){ gameOver('me','拿完全部獎賞卡'); send({t:'over',winner:'me',why:`${B.name} 拿完全部獎賞卡`}); } },
  stadiumOff(){ if(!B.stadium||B.stadium.owner!=='me') return; B.S.discard.push(B.stadium.id); act(`把競技場 ${cn(B.stadium.id)} 丟到棄牌區`); B.stadium=null; send({t:'stadium',id:null}); },
  concede(){ if(!confirm('確定要認輸嗎？')) return; act('認輸'); gameOver('op','認輸'); send({t:'over',winner:'op',why:`${B.name} 認輸`}); },
  coin(){ const r=Math.random()<.5?'heads':'tails'; send({t:'coin',r}); showCoin(r,B.name); },
  // 公開區
  showFlip(k){ const e=B.S.show[k]; if(!e) return; e.open=!e.open; act(e.open?`翻開公開區的卡給對手看：${cn(e.id)}`:'把公開區的 1 張卡蓋回去'); },
  showAllOpen(){ const n=B.S.show.filter(e=>!e.open); n.forEach(e=>e.open=true); if(n.length) act(`翻開公開區的卡給對手看：${n.map(e=>cn(e.id)).join('、')}`); },
  showTo(k,to){ const e=B.S.show.splice(k,1)[0]; if(!e) return; if(e.held) return;
    (to==='hand'?B.S.hand:B.S.discard).push(e.id); act(`把公開區的 ${e.open?cn(e.id):'1 張卡'} ${to==='hand'?'收到手牌':'丟到棄牌區'}`); },
  showDrop(k){ B.S.show.splice(k,1); },
  showHand(){ const real=B.S.show.filter(e=>!e.held); if(!real.length) return toast('公開區沒有要收回的卡');
    B.S.hand.push(...real.map(e=>e.id)); B.S.show=B.S.show.filter(e=>e.held); act(`把公開區的 ${real.length} 張卡收到手牌`); },
  showClear(){ const real=B.S.show.filter(e=>!e.held); B.S.hand.push(...real.map(e=>e.id)); B.S.show=[];
    act(real.length?`清空公開區（${real.length} 張卡收回手牌）`:'清空公開區'); },
};
// 從牌庫、獎賞卡拿到手牌：在公開區留一筆，讓對手知道拿了幾張、從哪裡拿（預設蓋著，要給看再翻開）
function took(id,from){ B.S.show.push({id,open:false,held:true,from}); }
const COND={asleep:'睡眠',paralyzed:'麻痺',confused:'混亂'};
function removeSt(sid){ if(B.S.active&&B.S.active.sid===sid) B.S.active=null; else B.S.bench=B.S.bench.filter(s=>s.sid!==sid); }
function run(fn,...a){ closeMenu(); fn(...a); commit(); }

// ---------- 同步：傳給對手的是「看得到的樣子」 ----------
function pub(){
  const st=s=>s?(hidden()?{hidden:true}:{sid:s.sid,ab:!!s.ab,pk:s.pk,att:s.att,dmg:s.dmg,st:s.st}):null;
  return {deck:B.S.deck.length,hand:B.S.hand.length,prize:B.S.prize.length,active:st(B.S.active),bench:B.S.bench.map(st),discard:B.S.discard,lost:B.S.lost,did:B.S.did,
    show:B.S.show.map(e=>({id:e.open?e.id:0,open:e.open,held:e.held,from:e.from}))}; // 蓋著的不傳卡號，對手偷看不到
}
let syncQ=false;
function sync(){ if(syncQ) return; syncQ=true; queueMicrotask(()=>{ syncQ=false; send({t:'side',side:pub()}); }); }
function commit(){ render(); sync(); }

// ---------- 畫面 ----------
// 卡圖沒抓到（網路或伺服器暫時斷掉）就隔 1、2、4、8、16 秒再試
document.addEventListener('error',e=>{ const im=e.target; if(im.tagName!=='IMG'||!/\/images\/cards\//.test(im.src)) return;
  const n=+im.dataset.retry||0; if(n>=5) return; im.dataset.retry=n+1;
  setTimeout(()=>{ if(im.isConnected) im.src=im.src.split('?')[0]+'?r='+(n+1); },1000*2**n); },true);
const img=(id,cls='')=>{ const c=card(id); return `<img class="${cls}" src="${c.img}" alt="${esc(cn(id))}" loading="lazy" draggable="false">`; };
const back=(cls='')=>`<span class="bback ${cls}"></span>`;
// 身上附加的卡：基本火能量×2、海綿手套
const attText=s=>Object.entries(s.att.reduce((o,id)=>{ const n=cn(id); o[n]=(o[n]||0)+1; return o; },{})).map(([n,k])=>n+(k>1?`×${k}`:'')).join('、');
function stackHtml(s,mine,where,k){
  const dz=mine&&where==='bench'?` data-drop="bench" data-k="${k}"`:''; // 備戰區每一格都能放卡
  const ex=where==='bench'&&k>=BENCH?' bex':''; // 第 6～8 格：卡牌效果才用得到
  if(!s) return `<div class="bslot empty${ex}"${dz}>${where==='active'?'戰鬥場':ex?'效果':''}</div>`;
  if(s.hidden) return `<div class="bslot">${back('big')}<em class="bcover">蓋著</em></div>`;
  const top=topOf(s), c=card(top), st=s.st||{};
  const marks=[st.poison&&'poison',st.burn&&'burn',st.cond&&{asleep:'sleep',paralyzed:'paralysis',confused:'confusion'}[st.cond]].filter(Boolean);
  const hp=c.hp?Math.max(0,c.hp-s.dmg):null;
  return `<div class="bslot"${dz}><button class="bst${st.cond?' '+st.cond:''}" type="button" data-a="${mine?'st':'ost'}"${mine?' data-drag="stack"':''} data-sid="${s.sid??''}" data-id="${top}" title="${esc(cn(top))}${c.hp?`　HP ${hp}/${c.hp}`:''}${s.att.length?`　附加：${esc(attText(s))}`:''}">
    ${img(top)}${s.pk.length>1?`<span class="bevo">${s.pk.length}</span>`:''}
    ${s.dmg?`<span class="bdmg">${s.dmg}</span>`:''}
    ${marks.length?`<span class="bmarks">${marks.map(m=>`<img src="${MK}${m}.webp" alt="">`).join('')}</span>`:''}
    ${s.ab?'<em class="bab">特性已用</em>':''}
    ${mine&&hidden()?'<em class="bcover me">蓋著</em>':''}
  </button>${s.att.length?`<div class="batt" style="--n:${s.att.length}">${s.att.map((id,i)=>`<span style="--i:${i+1}">${img(id)}</span>`).join('')}</div>${s.att.length>2?`<em class="bcnt">附 ${s.att.length} 張</em>`:''}`:''}</div>`;
}
function renderSide(mine){
  const el=$(mine?'meSide':'oppSide');
  const v=mine?{deck:B.S.deck.length,hand:B.S.hand.length,prize:B.S.prize.length,active:B.S.active,bench:B.S.bench,discard:B.S.discard,lost:B.S.lost,show:B.S.show,did:B.S.did}:(B.opp||{...blank(),deck:0,hand:0,prize:0}); // 對手畫面還沒傳到時先畫空的桌面，版面才不會跳動
  const who=mine?B.name:B.oppName;
  const play=B.phase==='play';
  const bench=Array.from({length:BENCH_MAX},(_,k)=>stackHtml(v.bench[k],mine,'bench',k)).join('');
  const prizes=Array.from({length:6},(_,k)=>k<v.prize?back('sm'):'<span class="bback sm gone"></span>').join('');
  const dtop=v.discard[v.discard.length-1];
  el.innerHTML=`
    ${mine?'':`<div class="bohand"><b>${esc(who)}</b>${firstTag(false)}手牌 ${v.hand} 張${didHtml(v.did,false)}<span class="bohc">${Array.from({length:Math.min(v.hand,12)},()=>back('xs')).join('')}</span></div>`}
    <div class="bmain">
      <button class="bprize" type="button" data-a="${mine?'prize':''}"${mine?` data-drop="prize"${play&&v.prize?' data-drag="prize"':''}`:''} ${mine&&v.prize?'':'disabled'} title="${mine?'點一下（會先確認）或拖出來拿獎賞卡':'對手的獎賞卡'}"><span class="bgrid">${prizes}</span><small>獎賞卡 ${v.prize}</small></button>
      <div class="bactive"${mine?' data-drop="active"':''}>${stackHtml(v.active,mine,'active')}</div>
      ${showHtml(v.show||[],mine,who)}
      <div class="bpiles">
        <button class="bpile" type="button" data-a="${mine?'deck':''}"${mine?` data-drop="deck"${play&&v.deck?' data-drag="deck"':''}`:''} ${mine?'':'disabled'} title="${mine?'點一下打開選單；把最上面那張拖到場上':''}">${v.deck?back('big deck'):'<span class="bslot empty"></span>'}<small>牌庫 ${v.deck}</small></button>
        <button class="bpile" type="button" data-a="${mine?'discard':'odiscard'}"${mine?` data-drop="discard"${play&&v.discard.length?' data-drag="discard"':''}`:''} ${v.discard.length||mine?'':'disabled'}>${dtop!=null?img(dtop,'bpimg'):'<span class="bslot empty"></span>'}<small>棄牌區 ${v.discard.length}</small></button>
        <button class="bpile lostp" type="button" data-a="${mine?'lost':'olost'}"${mine?' data-drop="lost"':''} ${v.lost.length||mine?'':'disabled'}><small>放逐區 ${v.lost.length}</small></button>
      </div>
    </div>
    <div class="bbench${v.bench.length>=BENCH&&B.phase!=='setup'?' bfull':''}"${mine?' data-drop="bench"':''}>${bench}</div>
    ${mine?`<div class="bwho">${esc(who)}（你）</div>`:''}`;
  if(D&&D.on) markZones();
}
// 公開區：場地上「戰鬥場和牌庫中間」那一格。給對手看「我拿了什麼」，或把卡拖進來展示；卡多了會疊成扇形
function showHtml(list,mine,who){
  const cards=list.map((e,k)=>{
    const tag=`<em>${e.held?'在手牌':''}${e.held&&e.from?'・':''}${esc(FROM[e.from]||'')}</em>`;
    if(mine) return `<button class="bsc${e.open?'':' shut'}" type="button" data-a="show" data-k="${k}"${e.held?'':' data-drag="show"'} title="${esc(cn(e.id))}${e.held?'（已在手牌，從'+esc(FROM[e.from]||'')+'拿的）':''}${e.open?'・對手看得到':'・對手看不到正面'}">${img(e.id)}${e.open?'':'<i class="beye">蓋著</i>'}${tag}</button>`;
    return e.open?`<button class="bsc" type="button" data-a="oshow" data-id="${e.id}" title="${esc(cn(e.id))}">${img(e.id)}${tag}</button>`
      :`<span class="bsc" title="${esc(who)} 拿了 1 張${esc(FROM[e.from]||'')}的卡（沒有公開）">${back()}${tag}</span>`;
  }).join('');
  const btns=mine&&list.length?`<span class="bshb">${list.some(e=>!e.open)?'<button type="button" data-a="showOpen" title="全部翻開給對手看">翻開</button>':''}${list.some(e=>!e.held)?'<button type="button" data-a="showHand" title="放在這裡的卡收到手牌">收手牌</button>':''}<button type="button" data-a="showClear" title="清掉紀錄；放在這裡的卡會收回手牌">清空</button></span>`:'';
  return `<div class="bshow${list.length?'':' empty'}"${mine?' data-drop="show"':''}>
    <div class="bshc" style="--n:${list.length}">${cards||`<span class="bshe">${mine?'拖到這裡<br>給對方看':'沒有卡'}</span>`}</div>
    <small class="bshh">公開區${list.length?` ${list.length}`:''}</small>${btns}
  </div>`;
}
// 這回合有沒有手填能量、用過支援者：只有輪到那位玩家時才亮；自己的可以點一下更正
function didHtml(d,mine){
  if(B.phase!=='play') return '';
  const on=(B.turn==='me')===mine, tag=mine?'button':'span';
  const one=(k,name,no,yes)=>{ const n=on?d[k]:0;
    return `<${tag} class="bdid${n?' yes':''}${on?'':' off'}"${mine?` type="button" data-a="did" data-k="${k}" ${on?'':'disabled'} title="自動記錄；點一下可以更正"`:''}>${n?'✓ ':''}${name}${n?yes:no}${n>1?` ${n} 次`:''}</${tag}>`; };
  return `<span class="bdids">${one('en','能量','未填','已填')}${one('sup','支援者','未用','已用')}</span>`;
}
// 選幾張手牌：SEL={on:照順序選到的位置, last:上一次點的, snap:當時的手牌}；手牌變動（不是單純抽牌）就取消，免得選到別張
let SEL=null, SW=null;
const MANY={discard:['丟棄','丟到棄牌區'],deck:['洗回牌庫','洗回牌庫'],top:['放牌庫上方','放回牌庫上方'],bottom:['放牌庫下方','放到牌庫下方'],reveal:['給對手看'],lost:['放逐','放到放逐區']};
function selTools(){ const n=SEL.on.length, all=n===B.S.hand.length;
  return `<b class="bseln">已選 ${n} 張</b>${Object.entries(MANY).map(([k,[t]])=>`<button class="btn sm" type="button" data-a="many" data-to="${k}" ${n?'':'disabled'}>${t}</button>`).join('')}<button class="btn sm" type="button" data-a="selAll">${all?'全部不選':'全選'}</button><button class="btn sm on" type="button" data-a="selOff">取消</button>`; }
function paintSel(){ // 只改標記，不重畫手牌，拖著選的時候才不會斷掉
  document.querySelectorAll('#meHand .bhc').forEach(b=>{ const k=SEL.on.indexOf(+b.dataset.i); b.classList.toggle('sel',k>=0); b.setAttribute('aria-pressed',k>=0); b.dataset.no=k>=0?k+1:''; });
  const t=document.querySelector('#meHand .bhtools'), x=t.scrollLeft; t.innerHTML=selTools(); t.scrollLeft=x;
}
function selToggle(i,shift){
  if(shift&&SEL.last!=null){ const [a,b]=[Math.min(i,SEL.last),Math.max(i,SEL.last)]; for(let k=a;k<=b;k++) if(!SEL.on.includes(k)) SEL.on.push(k); }
  else SEL.on.includes(i)?SEL.on=SEL.on.filter(k=>k!==i):SEL.on.push(i);
  SEL.last=i; paintSel();
}
// 滑鼠按住滑過去就選一整段；手指滑動留給手牌列捲動，用點的選
document.addEventListener('pointerdown',e=>{ if(!SEL||e.button!==0||e.pointerType==='touch') return; const b=e.target.closest('#meHand .bhc'); if(!b) return;
  const i=+b.dataset.i; SW={i,at:i,el:b,pid:e.pointerId,base:[...SEL.on],add:!SEL.on.includes(i),moved:false}; });
document.addEventListener('pointermove',e=>{ if(!SW||!SEL||e.pointerId!==SW.pid) return;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('#meHand .bhc'); if(!b||+b.dataset.i===SW.at) return;
  SW.at=+b.dataset.i; SW.moved=true; const step=SW.at<SW.i?-1:1, r=[]; for(let k=SW.i;k!==SW.at+step;k+=step) r.push(k);
  SEL.on=SW.add?[...SW.base,...r.filter(k=>!SW.base.includes(k))]:SW.base.filter(k=>!r.includes(k)); SEL.last=SW.at; paintSel(); });
const swEnd=()=>{ if(SW&&SW.moved) swallow={t:Date.now(),el:SW.el}; SW=null; };
document.addEventListener('pointerup',swEnd); document.addEventListener('pointercancel',swEnd);
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&SEL&&!dlg.open&&menuEl.hidden&&!logOpen()){ SEL=null; renderHand(); } });
function renderHand(){
  if(SEL&&(B.phase!=='play'||!B.S.hand.length||SEL.snap.some((id,i)=>B.S.hand[i]!==id))) SEL=null;
  if(SEL) SEL.snap=[...B.S.hand];
  const x=document.querySelector('#meHand .bhcards')?.scrollLeft||0, has=B.S.hand.length;
  const tools=SEL?selTools():`${B.phase==='play'?`<button class="btn sm on" type="button" data-a="drawN" ${B.S.deck.length?'':'disabled'}>抽牌…</button>${has?'<button class="btn sm" type="button" data-a="selOn">選幾張手牌</button>':''}<button class="btn sm" type="button" data-a="strip">丟棄能量／道具</button>${has?`<button class="btn sm" type="button" data-a="handToDeck">全部洗回牌庫</button><button class="btn sm" type="button" data-a="handToBottom">全部放牌庫下方</button><button class="btn sm" type="button" data-a="handToDiscard">全部丟棄</button>`:''}`:''}${has?'<button class="btn sm" type="button" data-a="revealHand">全部給對手看</button>':''}`;
  $('meHand').innerHTML=`<div class="bhh"><b>你的手牌 ${has} 張</b>${firstTag(true)}${didHtml(B.S.did,true)}<span class="bhtools">${tools}</span></div>
    <div class="bhcards${SEL?' picking':''}">${B.S.hand.map((id,i)=>`<button class="bhc" type="button" data-a="hand"${SEL?'':' data-drag="hand"'} data-i="${i}" title="${esc(cn(id))}">${img(id)}</button>`).join('')||'<span class="bnone">沒有手牌（可以把卡拖到這裡）</span>'}</div>`;
  if(SEL) paintSel();
  document.querySelector('#meHand .bhcards').scrollLeft=x;
  if(D&&D.on) markZones();
}
// turnNo 是「第幾個人的輪次」；畫面上的回合數是先攻、後攻都打完才算一回合
function roundNo(){ return Math.ceil(B.turnNo/2); }
const turnHtml=(who,mine)=>`<span class="bturn${mine?' mine':''}"><b>第 ${roundNo()} 回合</b><small>${who}</small></span>`;
function renderMid(){
  const el=$('bMid'); if(!el) return;
  const st=B.stadium, myTurn=B.turn==='me';
  let ctl='';
  if(B.phase==='setup'){
    const noBasic=!B.S.hand.some(isBasic)&&!B.S.active;
    ctl=`<span class="bturn"><b>開局準備</b><small>把基礎寶可夢蓋著放上場</small></span>
      ${noBasic?'<button class="btn on" type="button" data-a="mull">手牌沒有基礎寶可夢：重抽</button>':''}
      <button class="btn on" type="button" data-a="ready" ${B.ready?'disabled':''}>${B.ready?'已準備，等對手…':'準備好了'}</button>
      <small class="bsub">${B.oppReady?`${esc(B.oppName)} 已準備好`:`${esc(B.oppName)} 還在準備`}</small>`;
  } else if(B.phase==='play'){
    ctl=`${turnHtml(myTurn?'輪到你':`輪到 ${esc(B.oppName)}`,myTurn)}
      ${B.atk?'<button class="btn on batkb" type="button" data-a="atk">處理對手的攻擊</button>':''}
      <button class="btn on" type="button" data-a="end" ${myTurn?'':'disabled'}>結束回合</button>`;
  } else if(B.phase==='over'){
    ctl=`${turnHtml('對戰結束')}<p class="bphase ${B.winner==='me'?'win':'lose'}">${B.winner==='me'?'你贏了！':'你輸了'}</p>
      <button class="btn on" type="button" data-a="rematch" ${B.rem.me||!B.conn?'disabled':''}>${B.rem.me?'等對手同意…':'再來一場'}</button>`;
  }
  el.innerHTML=`<div class="bstad" data-drop="stadium">${st?`<button class="bst" type="button" data-a="stadium"${st.owner==='me'&&B.phase==='play'?' data-drag="stadium"':''} data-id="${st.id}" title="${esc(cn(st.id))}">${img(st.id)}</button><small>競技場（${st.owner==='me'?'你':esc(B.oppName)}）</small>`:'<div class="bslot empty">競技場</div>'}</div>
    <div class="bctl">${ctl}</div>
    <div class="btools"><button class="btn" type="button" data-a="coin" ${B.phase==='lobby'?'disabled':''}><img src="${MK}coin_front.webp" alt="">擲硬幣</button>
      <button class="btn" type="button" data-a="concede" ${B.phase==='play'?'':'disabled'}>認輸</button>
      <div class="bcoin" id="bCoin">${coinHtml()}</div></div>`;
  if(D&&D.on) markZones();
}
// 最後一次擲硬幣的結果：中間這列重畫時也要留著
const coinHtml=()=>B.coin?`<img class="${B.coin.r}" src="${MK}coin_front.webp" alt=""><b>${B.coin.r==='heads'?'正面':'反面'}</b><small>${esc(B.coin.who)}</small>`:'';
function render(){ if(!B.S) return; renderSide(true); renderSide(false); renderHand(); renderMid(); }
// 對戰時整張桌面要剛好放進一個畫面：每一列的高度都只由 --bc 決定（見 battle.css），
// 所以只在開局和視窗改變時找一次放得下的最大卡片寬度，對戰中大小不會變（手機維持可以捲動的版面）
const wideMq=matchMedia('(min-width:768px)'), mainEl=document.querySelector('.btmain');
const over=()=>wideMq.matches&&(mainEl.scrollHeight>mainEl.clientHeight||mainEl.scrollWidth>mainEl.clientWidth);
function fit(){
  const t=$('table'); if(!B.S||t.hidden) return;
  if(!wideMq.matches){ t.style.removeProperty('--bc'); return; }
  // 直向平板：寬度要放得下兩側牌堆和備戰區 5 格
  let lo=36, hi=Math.min(170,innerWidth<=900?Math.floor((mainEl.clientWidth-48)/8.6)+1:170); while(hi-lo>1){ const m=(lo+hi)>>1; t.style.setProperty('--bc',m+'px'); if(over()) hi=m; else lo=m; }
  t.style.setProperty('--bc',lo+'px');
}
addEventListener('resize',fit);

// ---------- 紀錄、硬幣、公開 ----------
// 對戰紀錄收在右邊的抽屜，用漢堡按鈕開關；關著時收到訊息會顯示數字
let unread=0;
const logBox=$('bLogBox'), logOpen=()=>logBox.classList.contains('open');
const paintUnread=()=>{ $('bUnread').hidden=!unread; $('bUnread').textContent=unread; };
function toggleLog(on=!logOpen()){
  logBox.classList.toggle('open',on); $('bLogBtn').setAttribute('aria-expanded',on);
  if(on){ unread=0; paintUnread(); $('bLog').scrollTop=$('bLog').scrollHeight; }
}
document.addEventListener('pointerdown',e=>{ if(logOpen()&&!logBox.contains(e.target)&&!e.target.closest('#bLogBtn')&&!e.target.closest('dialog')) toggleLog(false); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&logOpen()&&!dlg.open&&menuEl.hidden){ toggleLog(false); $('bLogBtn').focus(); } });
function addLog(text,who){
  const li=document.createElement('li'); li.className=who; li.textContent=text;
  const ol=$('bLog'); ol.append(li); ol.scrollTop=ol.scrollHeight;
  const last=$('bLast'); last.textContent=text; last.className='blast '+who; last.title=text;
  if(who==='chat'&&!logOpen()){ unread++; paintUnread(); toast(text); }
}
function showCoin(r,who){
  addLog(`${who} 擲硬幣：${r==='heads'?'正面':'反面'}`,'sys');
  B.coin={r,who};
  const el=$('bCoin'); if(!el) return;
  el.innerHTML=coinHtml();
  el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); playSound('flip');
}
// 視窗關掉後做一次。瀏覽器的 close 通知可能晚到，那時若已經開了新視窗就繼續等，不要影響新視窗
function onDlgClose(fn){ const h=()=>{ if(dlg.open) return; dlg.removeEventListener('close',h); fn(); }; dlg.addEventListener('close',h); }
function showReveal(ids,why){
  addLog(`${why}：${ids.map(cn).join('、')||'（沒有卡）'}`,'op');
  openReveal(ids,why);
}
function openReveal(ids,why){
  if(dlg.open) return void onDlgClose(()=>setTimeout(()=>openReveal(ids,why)));
  dlg.innerHTML=`<h3 class="dchead">${esc(why)}</h3><div class="bpick">${ids.map(id=>`<div class="bpc">${img(id)}<small>${esc(cn(id))}</small></div>`).join('')}</div><button onclick="dlg.close()">知道了</button>`;
  dlg.showModal();
}

// ---------- 對戰中的視窗可以先隱藏、看一下桌面 ----------
// 視窗其實還開著，只是縮成上方一條；警告視窗（.bwarn）一定要當場回答，不能隱藏
function hideDlg(on){
  dlg.classList.toggle('bmin',on);
  const b=dlg.querySelector(':scope>.bhide'); if(!b) return;
  b.textContent=on?`▾ 顯示：${dlg.querySelector('h3,h2')?.textContent||'視窗'}`:'隱藏';
  b.setAttribute('aria-expanded',!on); b.focus();
}
new MutationObserver(()=>{ // 每個視窗的內容都是整個重畫，所以重畫後補上按鈕
  if(!document.body.classList.contains('battling')||!dlg.firstElementChild) return;
  if(dlg.querySelector('.bwarn')){ dlg.classList.remove('bmin'); return; }
  if(dlg.querySelector(':scope>.bhide')) return;
  const b=document.createElement('button'); b.type='button'; b.className='bhide'; b.title='先隱藏視窗，看一下桌面';
  b.onclick=()=>hideDlg(!dlg.classList.contains('bmin')); b.textContent='隱藏'; dlg.append(b);
  if(dlg.classList.contains('bmin')) hideDlg(true);
}).observe(dlg,{childList:true});
dlg.addEventListener('close',()=>{ if(!dlg.open) dlg.classList.remove('bmin'); });
dlg.addEventListener('cancel',e=>{ if(dlg.classList.contains('bmin')){ e.preventDefault(); hideDlg(false); } }); // 隱藏時按 Esc 是叫回來，不是關掉
dlg.addEventListener('click',e=>{ if(e.target===dlg&&dlg.classList.contains('bmin')) e.stopImmediatePropagation(); },true); // 隱藏時點桌面不會關掉視窗

// ---------- 選卡視窗（牌庫、棄牌區、放逐區） ----------
// drag：{arr, from, at, onTake, cut} → 視窗裡的卡可以直接拖到桌上（例如從牌庫拖到戰鬥場）
// 點卡片可以選好幾張，再按上面的按鈕一起處理（照點選的順序；back:true 的動作反過來做，第 1 張才會在最上面）
function picker(title,getList,actions,note='',drag=null){
  if(drag) note=(note?note+'　':'')+'也可以把卡直接拖到桌上（戰鬥場、備戰區、公開區…）';
  if(actions.length) note='點卡片可以選好幾張一起處理。'+note;
  let sel=[];
  const paint=()=>{ dlg.querySelectorAll('.bpc').forEach(c=>{ const n=sel.indexOf(+c.dataset.s); c.classList.toggle('sel',n>=0); c.dataset.no=n>=0?n+1:''; c.querySelector('.bpi').setAttribute('aria-checked',n>=0); });
    const b=dlg.querySelector('.bpsel'); if(b){ b.querySelector('b').textContent=`已選 ${sel.length} 張`; b.querySelectorAll('[data-m]').forEach(x=>x.disabled=!sel.length); } };
  const draw=()=>{ const list=getList(), top=dlg.open&&dlg.querySelector('.bpick')?.scrollTop||0; sel=[];
    dlg.innerHTML=`<h3 class="dchead">${esc(title)}</h3>${note?`<p class="dcsub">${esc(note)}</p>`:''}
      ${actions.length&&list.length?`<div class="bpsel"><b></b>${actions.map((a,j)=>`<button type="button" data-m="${j}">${a.label}</button>`).join('')}<button type="button" data-all>全選／取消</button></div>`:''}
      <div class="bpick">${list.map(({id,k})=>`<div class="bpc" data-s="${k}"${drag?` data-drag="pick" data-k="${k}"`:''}>${actions.length?`<span class="bpi" role="checkbox" tabindex="0" aria-label="${esc(cn(id))}">${img(id)}</span>`:img(id)}<small>${esc(cn(id))}</small>
        ${actions.map((a,j)=>`<button class="btn sm" type="button" data-k="${k}" data-j="${j}">${a.label}</button>`).join('')}</div>`).join('')||'<p class="bnone">沒有卡</p>'}</div>
      <button type="button" id="bpClose">關閉</button>`;
    dlg.querySelector('#bpClose').onclick=()=>{ dlg.close(); };
    dlg.querySelectorAll('button[data-k]').forEach(b=>b.onclick=()=>{ actions[+b.dataset.j].fn(+b.dataset.k); commit(); draw(); });
    if(actions.length&&list.length){
      dlg.querySelectorAll('.bpi').forEach(p=>{ const k=+p.parentElement.dataset.s, t=()=>{ sel.includes(k)?sel=sel.filter(x=>x!==k):sel.push(k); paint(); };
        p.onclick=t; p.onkeydown=e=>{ if(e.key===' '||e.key==='Enter'){ e.preventDefault(); t(); } }; });
      dlg.querySelector('[data-all]').onclick=()=>{ sel=sel.length===list.length?[]:[...sel,...list.map(x=>x.k).filter(k=>!sel.includes(k))]; paint(); };
      dlg.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{ const a=actions[+b.dataset.m], q=a.back?[...sel].reverse():[...sel];
        q.forEach((k,i)=>a.fn(k-q.slice(0,i).filter(x=>x<k).length)); commit(); draw(); }); // 前面拿走幾張，後面的位置就往前幾格
      paint();
    }
    dlg.querySelector('.bpick').scrollTop=top;
  };
  PK=drag?{...drag,redraw:draw}:null;
  draw(); if(!dlg.open) dlg.showModal();
  if(drag) onDlgClose(()=>{ PK=null; });
}
const listOf=arr=>arr.map((id,k)=>({id,k}));
function openDeckSearch(){
  act('查看自己的牌庫');
  picker('搜尋牌庫',()=>listOf(B.S.deck),[
    {label:'加入手牌',fn:k=>{ const id=B.S.deck.splice(k,1)[0]; B.S.hand.push(id); took(id,'deck'); act('從牌庫拿 1 張卡加入手牌（公開區看得到拿了幾張）'); }},
    {label:'加入手牌並公開',fn:k=>{ const id=B.S.deck.splice(k,1)[0]; B.S.hand.push(id); took(id,'deck'); B.S.show[B.S.show.length-1].open=true; act(`從牌庫把 ${cn(id)} 加入手牌（公開給對手看）`); }},
    {label:'丟棄',fn:k=>{ const id=B.S.deck.splice(k,1)[0]; B.S.discard.push(id); act(`從牌庫把 ${cn(id)} 丟到棄牌區`); }},
  ],'找完記得洗牌（關閉後會自動洗牌）',{arr:B.S.deck,from:'deck'});
  onDlgClose(()=>{ shuffle(B.S.deck); act('洗了牌庫'); commit(); });
}
// 用點的選張數
function countMenu(el,title,fn){
  showMenu(el,title,Array.from({length:Math.min(12,B.S.deck.length)},(_,i)=>({label:`${i+1} 張`,fn:()=>fn(i+1)})),{grid:true});
}
const deckEl=()=>document.querySelector('#meSide [data-a="deck"]');
const openTopN=n=>openRange(false,1,n), openBottomN=n=>openRange(true,1,n);
// 看牌庫的一段：從上方（或下方）數來第 a～b 張。view 記住看到的卡在牌庫的位置，拿走或抽牌後跟著移動
function openRange(low,a,b){
  const len=B.S.deck.length; b=Math.min(b,len); if(a>b) return toast(`牌庫只有 ${len} 張`);
  let view=Array.from({length:b-a+1},(_,i)=>low?len-a-i:a-1+i);
  const where=`牌庫${low?'下方':'上方'}${a>1?`第 ${a}～${b} 張`:` ${b} 張`}`;
  const gone=k=>{ const p=view[k]; view.splice(k,1); view=view.map(q=>q>p?q-1:q); return p; }, take=k=>B.S.deck.splice(gone(k),1)[0];
  act(`查看${where}`);
  picker(where,()=>view.map((p,k)=>({id:B.S.deck[p],k})),[
    {label:'加入手牌',fn:k=>{ const id=take(k); B.S.hand.push(id); took(id,'deck'); act(`從${where}拿 1 張加入手牌`); }},
    {label:'放到最上面',back:true,fn:k=>{ B.S.deck.unshift(take(k)); view=view.map(q=>q+1); act(`把${where}其中 1 張放到最上面`); }},
    {label:'放到最下面',fn:k=>{ B.S.deck.push(take(k)); act(`把${where}其中 1 張放到最下面`); }},
    {label:'丟棄',fn:k=>{ const id=take(k); B.S.discard.push(id); act(`把${where}的 ${cn(id)} 丟到棄牌區`); }},
  ],`${low?'最左邊是最下面那張。':a===1?'最左邊是最上面那張。':''}選好幾張放回時，第 1 張在最上面。`,{arr:B.S.deck,from:'deck',at:k=>view[k],onTake:gone,cut:n=>{ view=view.filter(q=>q>=n).map(q=>q-n); }});
}
function askRange(){
  const len=B.S.deck.length; if(dlg.open||!len) return;
  dlg.innerHTML=`<div class="batk"><h3 class="dchead">看牌庫的哪幾張？</h3><p class="dcsub">牌庫有 ${len} 張。例如從上方看第 1 到第 5 張。</p>
    <label class="lfield">從哪邊數<select id="rgS"><option value="">上方</option><option value="1">下方</option></select></label>
    <div class="batkr"><label class="lfield">從第幾張<input id="rgA" type="number" min="1" max="${len}" value="1"></label><label class="lfield">到第幾張<input id="rgB" type="number" min="1" max="${len}" value="${Math.min(5,len)}"></label></div>
    <div class="batkr"><button type="button" id="akGo">看牌</button><button type="button" class="sub" id="akNo">取消</button></div></div>`;
  const go=()=>{ let a=num($('rgA').value)||1, b=num($('rgB').value)||a; if(a>b) [a,b]=[b,a]; if(a>len) return toast(`牌庫只有 ${len} 張`); const low=!!$('rgS').value; dlg.close(); onDlgClose(()=>setTimeout(()=>{ if(dlg.open) return; openRange(low,a,b); commit(); })); };
  $('akGo').onclick=go; $('akNo').onclick=()=>dlg.close(); [$('rgA'),$('rgB')].forEach(i=>i.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } });
  dlg.showModal(); $('rgB').focus(); $('rgB').select();
}
function openPile(name,arr,mine){
  if(!mine) return picker(`${B.oppName} 的${name}`,()=>listOf(arr),[]);
  picker(`你的${name}`,()=>listOf(arr),[
    {label:'加入手牌',fn:k=>{ const id=arr.splice(k,1)[0]; B.S.hand.push(id); act(`把${name}的 ${cn(id)} 加入手牌`); }},
    {label:'放回牌庫',fn:k=>{ const id=arr.splice(k,1)[0]; B.S.deck.push(id); shuffle(B.S.deck); act(`把${name}的 ${cn(id)} 洗回牌庫`); }},
  ],'',B.phase==='play'?{arr,from:arr===B.S.lost?'lost':'discard'}:null);
}

// ---------- 動作選單 ----------
const menuEl=$('bMenu');
let menuRe=null; // 目前這個選單的「重畫」函式：連按傷害時選單不關，數字要跟著更新
function closeMenu(){ menuEl.hidden=true; menuEl.innerHTML=''; menuRe=null; }
function showMenu(anchor,title,items,{grid=false,re=null}={}){
  const again=!menuEl.hidden&&menuRe&&re, at=again?[...menuEl.querySelectorAll('button')].indexOf(document.activeElement):-1;
  menuEl.classList.toggle('mgrid',grid); menuEl.classList.toggle('still',!!again); menuRe=re;
  menuEl.innerHTML=`<div class="bmh">${esc(title)}</div>`+items.map((it,i)=>it.sep?'<hr>':it.note!=null?`<p class="bmnote">${esc(it.note)}</p>`:it.head?`<div class="bmsub">${esc(it.head)}</div>`
    :`<button type="button" role="menuitem" data-i="${i}"${it.cls?` class="${it.cls}"`:''} ${it.off?'disabled':''}>${esc(it.label)}</button>`).join('');
  menuEl.hidden=false;
  const r=anchor.getBoundingClientRect(), m=menuEl.getBoundingClientRect();
  let x=r.right+8, y=r.top; if(x+m.width>innerWidth-8) x=r.left-m.width-8; if(x<8) x=8;
  if(y+m.height>innerHeight-8) y=innerHeight-m.height-8; if(y<8) y=8;
  menuEl.style.left=x+'px'; menuEl.style.top=y+'px';
  menuEl.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{ const it=items[+b.dataset.i]; if(it.keep){ it.fn(); commit(); if(menuRe) menuRe(); return; } closeMenu(); it.fn(); commit(); });
  const bs=[...menuEl.querySelectorAll('button')]; (at>=0&&bs[at]&&!bs[at].disabled?bs[at]:bs.find(b=>!b.disabled))?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{ if(!menuEl.hidden&&!menuEl.contains(e.target)&&!e.target.closest('#table [data-a]')) closeMenu(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeMenu(); });
addEventListener('scroll',closeMenu,{passive:true});

const locked=()=>B.phase==='setup'&&B.ready&&(toast('已經準備好了，等對手準備'),true);
function handMenu(el,i){
  if(locked()) return;
  const id=B.S.hand[i], c=card(id), it=[];
  const targets=stacks();
  if(isMon(id)){
    if(isBasic(id)||B.phase==='setup'&&isBasic(id)){ it.push({label:'放到戰鬥場',off:!!B.S.active,fn:()=>A.toActive(i)},{label:'放到備戰區',off:benchFull(),fn:()=>A.toBench(i)}); }
    else if(B.phase!=='setup'){ it.push({head:'進化'}); targets.forEach(s=>it.push({label:`進化 ${cn(topOf(s))}`,fn:()=>A.evolve(i,s.sid)})); if(!targets.length) it.push({label:'場上沒有寶可夢',off:true}); it.push({label:'因效果直接放到備戰區',off:benchFull(),fn:()=>A.toBench(i)}); }
  } else if(B.phase!=='setup'){
    if(c.cat>=5||c.cat===2){ it.push({head:'附加到'}); targets.forEach(s=>it.push({label:cn(topOf(s)),fn:()=>A.attach(i,s.sid)})); if(!targets.length) it.push({label:'場上沒有寶可夢',off:true}); }
    if(c.cat===1||c.cat===3) it.push({label:`使用（放到棄牌區）`,fn:()=>A.use(i)});
    if(c.cat===1&&c.name.includes('化石')) it.push({label:'當作寶可夢放到戰鬥場',off:!!B.S.active,fn:()=>A.toActive(i)},{label:'當作寶可夢放到備戰區',off:benchFull(),fn:()=>A.toBench(i)});
    if(c.cat===4) it.push({label:'放到競技場',fn:()=>A.stadium(i)});
  }
  if(it.length) it.push({sep:true});
  it.push({label:'看卡片資料',fn:()=>openCard(c.base??id)});
  if(B.phase!=='setup') it.push({label:'給對手看這張',fn:()=>A.reveal(i)},{label:'丟到棄牌區',fn:()=>A.discard(i)},{label:'放回牌庫上方',fn:()=>A.deckTop(i)},{label:'放到牌庫下方',fn:()=>A.deckBottom(i)},{label:'放到放逐區',fn:()=>askLost(cn(id),()=>A.lost(i))});
  showMenu(el,cn(id),it);
}
const slotEl=(mine,sid)=>document.querySelector(`#${mine?'meSide':'oppSide'} button[data-sid="${sid}"]`);
const isAbility=a=>/^\[(特性|特殊能力|寶可力量|寶可體質)\]/.test(a.name||'');
const ST_NAME=st=>[st.poison&&'中毒',st.burn&&'灼傷',st.cond&&COND[st.cond]].filter(Boolean).join('、');
// 第一層：招式和分類；細項點進去才看得到
async function stackMenu(el,sid){
  if(locked()) return; const s=findSt(sid); if(!s) return; const top=topOf(s), isAct=B.S.active===s, it=[];
  const info={label:'看卡片資料',fn:()=>openCard(card(top).base??top)};
  if(B.phase==='setup'){
    it.push({label:'放回手牌',fn:()=>A.toHand(sid)});
    if(!isAct) it.push({label:'換到戰鬥場',fn:()=>A.swap(sid)});
    it.push({sep:true},info);
    return showMenu(el,cn(top),it);
  }
  const d=await loadDetail(card(top).base??top); // 招式和特性資料第一次用到才載入
  if(findSt(sid)!==s||topOf(s)!==top||dlg.open||(D&&D.on)) return;
  el=slotEl(true,sid)||el;
  const back=()=>{ const e=slotEl(true,sid); if(e) stackMenu(e,sid); };
  if(isAct&&B.phase==='play'){
    const my=B.turn==='me';
    it.push({head:my?(B.turnNo===1?'招式（先攻第一回合不能攻擊）':'招式'):'招式（輪到你才能用）'});
    (d?.skills||[]).filter(a=>a.name&&(a.name[0]!=='['||a.cost?.length)).forEach(a=>it.push({label:`${a.name}${a.damage?'　'+a.damage:''}`,off:!my,fn:()=>startAttack(s,a)}));
    it.push({label:'其他招式／自訂傷害…',off:!my,fn:()=>startAttack(s,{name:'招式',damage:'',effect:''})},{sep:true});
  }
  const ab=(d?.skills||[]).filter(isAbility);
  if(ab.length) it.push({label:`特性${s.ab?'（已使用）':''}`,cls:'mnext',fn:()=>abilityMenu(sid,ab,back)});
  it.push({label:`受傷${s.dmg?`（${s.dmg}）`:''}`,cls:'mnext',fn:()=>dmgMenu(sid,back)});
  if(isAct) it.push({label:`狀態${ST_NAME(s.st)?`（${ST_NAME(s.st)}）`:''}`,cls:'mnext',fn:()=>stateMenu(sid,back)});
  if(s.att.length||s.pk.length>1) it.push({label:`身上的卡／丟棄（${s.att.length+s.pk.length-1}）`,cls:'mnext',fn:()=>openStrip({sid,mine:true})});
  it.push({label:'移動／昏厥',cls:'mnext',fn:()=>moveMenu(sid,back)},{sep:true},info);
  showMenu(el,cn(top),it);
}
const backItem=back=>({label:'‹ 返回',cls:'mfull mback',fn:back});
const DMG_STEPS=[10,20,30,50,100,200,-10,-30,-50];
const dmgLabel=n=>(n>0?'＋':'－')+Math.abs(n);
function dmgMenu(sid,back){
  const s=findSt(sid); if(!s) return closeMenu(); const c=card(topOf(s));
  showMenu(slotEl(true,sid)||menuEl,`受傷 ${s.dmg}${c.hp?`　HP ${Math.max(0,c.hp-s.dmg)}/${c.hp}`:''}`,[
    ...DMG_STEPS.map(n=>({label:dmgLabel(n),off:n<0&&!s.dmg,keep:true,fn:()=>{ A.dmg(sid,n); checkKo(sid,n); }})),
    {label:'傷害全部回復',cls:'mfull',off:!s.dmg,keep:true,fn:()=>A.dmgClear(sid)},backItem(back)],{grid:true,re:()=>dmgMenu(sid,back)});
}
// 傷害剛好讓 HP 歸零的那一次才問要不要昏厥
function checkKo(sid,n){ const s=findSt(sid), hp=s&&card(topOf(s)).hp; if(!hp||n<=0||s.dmg<hp||s.dmg-n>=hp) return;
  if(dlg.open) return toast(`${cn(topOf(s))} 的 HP 歸零了`); closeMenu(); askKo(sid); }
function stateMenu(sid,back){
  const s=findSt(sid); if(!s||B.S.active!==s) return closeMenu(); const on=(v,t)=>({label:(v?'✓ ':'')+t,cls:v?'on':''});
  showMenu(slotEl(true,sid)||menuEl,'特殊狀態',[
    {...on(s.st.poison,'中毒'),keep:true,fn:()=>A.toggle(sid,'poison')},{...on(s.st.burn,'灼傷'),keep:true,fn:()=>A.toggle(sid,'burn')},
    ...Object.entries(COND).map(([k,t])=>({...on(s.st.cond===k,t),keep:true,fn:()=>A.cond(sid,k)})),
    {label:'解除全部',cls:'mfull',off:!ST_NAME(s.st),keep:true,fn:()=>A.cure(sid)},backItem(back)],{grid:true,re:()=>stateMenu(sid,back)});
}
function moveMenu(sid,back){
  const s=findSt(sid); if(!s) return closeMenu(); const it=[];
  if(B.S.active===s) B.S.bench.forEach(b=>it.push({label:`和 ${cn(topOf(b))} 交換（撤退）`,fn:()=>A.swap(b.sid)}));
  else it.push({label:'換到戰鬥場',fn:()=>A.swap(sid)});
  if(s.pk.length>1) it.push({label:`退化（${cn(topOf(s))} 回手牌）`,fn:()=>A.devolve(sid)});
  it.push({label:'昏厥（全部放到棄牌區）',fn:()=>A.ko(sid)},{label:'全部放回手牌',fn:()=>A.toHand(sid)},{label:'全部洗回牌庫',fn:()=>A.toDeck(sid)},{sep:true},backItem(back));
  showMenu(slotEl(true,sid)||menuEl,'移動／昏厥',it);
}
// 對方的寶可夢：可以放傷害指示物、加特殊狀態（只有戰鬥場），由對方的電腦套用後再傳回來
function oppMenu(sid){
  const s=B.opp&&[B.opp.active,...B.opp.bench].find(x=>x&&x.sid===sid), el=slotEl(false,sid); if(!s||!s.pk||!el) return closeMenu();
  const top=topOf(s), c=card(top), info={label:'看卡片資料',cls:'mfull',fn:()=>openCard(c.base??top)};
  if(B.phase!=='play'||!B.conn) return openCard(c.base??top);
  showMenu(el,`對方的 ${cn(top)}　受傷 ${s.dmg}${c.hp?`　HP ${Math.max(0,c.hp-s.dmg)}/${c.hp}`:''}`,[...(s.att.length?[{note:`附加：${attText(s)}`}]:[]),{head:'放傷害指示物'},
    ...DMG_STEPS.map(n=>({label:dmgLabel(n),off:n<0&&!s.dmg,keep:true,fn:()=>send({t:'dmg',sid,n})})),
    ...(B.opp.active===s?[{head:'特殊狀態'},...Object.entries({poison:'中毒',burn:'灼傷',...COND}).map(([k,t])=>{ const on=k==='poison'||k==='burn'?s.st[k]:s.st.cond===k; return {label:(on?'✓ ':'')+t,cls:on?'on':'',keep:true,fn:()=>send({t:'st',sid,k})}; }),
      {label:'解除',off:!ST_NAME(s.st),keep:true,fn:()=>send({t:'st',sid,k:'cure'})}]:[]),{sep:true},...(s.att.length||s.pk.length>1?[{label:'身上的卡／丟棄',cls:'mfull',fn:()=>openStrip({sid,mine:false})}]:[]),info],{grid:true,re:()=>oppMenu(sid)});
}

// ---------- 攻擊：選招式 → 對手畫面跳出傷害，由對手確認後套用 ----------
// 對手處理完攻擊（套用傷害、昏厥）就自動結束回合；有擊倒先拿獎賞卡，招式有效果文字就先問一下效果處理完沒
function afterAttack(){
  const k=B.atkOut; if(!k||!k.done||B.phase!=='play'||B.turn!=='me') return;
  if(dlg.open) return void(k.wait||(k.wait=true,onDlgClose(()=>setTimeout(()=>{ k.wait=false; afterAttack(); }))));
  if(B.prizeDue&&B.S.prize.length){ if(!k.asked){ k.asked=true; askPrize(); } else toast('拿完獎賞卡就會自動結束回合'); return; }
  if(!k.effect) return endTurn();
  dlg.innerHTML=`<div class="batk"><h3 class="dchead">「${esc(k.name)}」的效果處理完了嗎？</h3><p class="dcsub">${esc(k.effect)}</p>
    <div class="batkr"><button type="button" id="akGo">結束回合</button><button type="button" class="sub" id="akNo">先處理效果</button></div></div>`;
  $('akGo').onclick=()=>{ dlg.close(); endTurn(); }; $('akNo').onclick=()=>{ dlg.close(); toast('處理完請按「結束回合」'); };
  B.atkOut=null; dlg.showModal(); $('akGo').focus();
}
const prizeTaken=()=>{ if(B.prizeDue){ B.prizeDue=false; setTimeout(afterAttack); } };
// 招式文字有寫到對手的其他寶可夢，就讓攻擊的人選要打哪幾隻；others 是文字裡寫的傷害，先幫忙填好
const SPREAD=/對手的(?:[^。，]{0,14}?\d+隻|所有|全部|全體)(?:備戰)?寶可夢(?!的數量)|對手的備戰寶可夢(?!的(?:相同)?數量)|選擇對手的寶可夢/;
const otherDmg=t=>{ const m=(t.split('。').find(x=>SPREAD.test(x))||'').match(/(\d+)(點傷害|個傷害指示物)/); return m?m[1]*(m[2][0]==='個'?10:1):0; };
const foes=()=>[B.opp?.active,...(B.opp?.bench||[])].filter(s=>s&&s.pk);
function startAttack(s,a){
  if(B.atkOut) return toast('這次攻擊還在等對手處理');
  const dmg=String(a.damage||''), eff=a.effect||'', spread=SPREAD.test(eff), base=parseInt(dmg)||0;
  // hits：[{sid,n}]，打到哪幾隻、各多少；只打戰鬥場時不用傳
  const fire=(n,hits=[])=>{ sfx('attack'); B.atkOut={name:a.name,effect:eff}; B.prizeDue=false; send({t:'attack',name:a.name,dmg:n,hits,effect:eff,types:card(topOf(s)).types||[]});
    const l=hits.map(h=>`${cn(topOf(foes().find(x=>x.sid===h.sid)))} ${h.n}`).join('、'); act(`${cn(topOf(s))} 使用「${a.name}」${l?`，傷害：${l}`:n?`，${n} 傷害`:''}`); toast('已送出攻擊，等對手確認'); };
  if(!B.conn) return toast('還沒連上對手');
  if(/^\d+$/.test(dmg)&&!spread) return fire(base);
  const list=foes(); if(!list.length) return fire(base);
  // 傷害會變動（30+、20×）、沒有寫傷害，或會打到好幾隻：自己選目標、填這次是多少
  const other=otherDmg(eff)||base, act0=B.opp.active;
  dlg.innerHTML=`<div class="batk wide"><h3 class="dchead">${esc(a.name)}${dmg?`　${esc(dmg)}`:''}</h3>${eff?`<p class="dcsub">${esc(eff)}</p>`:''}
    <p class="dcsub"><b>要打哪幾隻？</b>勾選後填各自的傷害；沒有傷害就都不勾。</p>
    <div class="bhits">${list.map(x=>{ const c=card(topOf(x)), main=x===act0, on=main&&(base>0||!spread); return `<label class="bhit"><input type="checkbox" data-h="${x.sid}" ${on?'checked':''}>${img(topOf(x)).replace(' loading="lazy"','')}
      <span><b>${esc(cn(topOf(x)))}</b><small>${main?'戰鬥場':'備戰區'}${c.hp?`・HP ${Math.max(0,c.hp-x.dmg)}/${c.hp}`:''}</small></span><input type="number" min="0" max="9999" step="10" data-n="${x.sid}" value="${main&&(base||!spread)?base:other}" aria-label="${esc(cn(topOf(x)))} 的傷害"></label>`; }).join('')}</div>
    ${list.length>1?'<div class="batkr"><button type="button" class="sub" id="akB">勾選全部備戰區</button><button type="button" class="sub" id="akX">全部不勾</button></div>':''}
    <div class="batkr"><button type="button" id="akGo">宣告攻擊</button><button type="button" class="sub" id="akNo">取消</button></div></div>`;
  const box=sid=>dlg.querySelector(`[data-h="${sid}"]`), val=sid=>num(dlg.querySelector(`[data-n="${sid}"]`).value,9999);
  const go=()=>{ const hits=list.filter(x=>box(x.sid).checked).map(x=>({sid:x.sid,n:val(x.sid)})).filter(h=>h.n), only=hits.length===1&&act0&&hits[0].sid===act0.sid;
    const n=hits.find(h=>act0&&h.sid===act0.sid)?.n||0; dlg.close(); fire(n,only?[]:hits); };
  $('akGo').onclick=go; $('akNo').onclick=()=>dlg.close();
  if($('akB')){ $('akB').onclick=()=>list.forEach(x=>{ if(x!==act0) box(x.sid).checked=true; }); $('akX').onclick=()=>list.forEach(x=>box(x.sid).checked=false); }
  dlg.querySelectorAll('[data-n]').forEach(i=>{ i.oninput=()=>box(i.dataset.n).checked=num(i.value,9999)>0; i.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } }; });
  dlg.showModal(); const f=dlg.querySelector('[data-n]'); f.focus(); f.select();
}
// 傷害套用完：昏厥的一隻一隻問，全部處理完才通知對手
function settle(sids){
  const left=sids.filter(id=>{ const s=findSt(id), hp=s&&card(topOf(s)).hp; return hp&&s.dmg>=hp; });
  const next=()=>{ if(dlg.open) return void onDlgClose(()=>setTimeout(next)); const id=left.shift(); if(id==null) return send({t:'atkdone'});
    if(!findSt(id)) return next(); askKo(id); onDlgClose(()=>setTimeout(next)); };
  left.length?next():setTimeout(()=>send({t:'atkdone'}));
}
// 一次打到好幾隻：每隻各一列，可以改數字；弱點、抵抗力只算戰鬥場
function openMulti(k,hs,weak,res,rv){
  dlg.innerHTML=`<div class="batk wide"><h3 class="dchead">${esc(B.oppName)} 使用「${esc(k.name)}」</h3>${k.effect?`<p class="dcsub">${esc(k.effect)}</p>`:''}
    <p class="dcsub"><b>打到你的 ${hs.length} 隻寶可夢</b>，數字可以改，沒受傷就填 0。</p>
    <div class="bhits">${hs.map(h=>{ const s=findSt(h.sid), main=s===B.S.active; return `<div class="bhit">${img(topOf(s)).replace(' loading="lazy"','')}<span><b>${esc(cn(topOf(s)))}</b><small>${main?'戰鬥場':'備戰區'}</small><small class="bhp" data-hp="${h.sid}"></small>
      ${main?`<span class="bhw"><button type="button" class="${weak?'hint':''}" id="akW">弱點 ×2${weak?'（符合）':''}</button><button type="button" class="${res?'hint':''}" id="akR">抵抗力 −${rv}${res?'（符合）':''}</button></span>`:''}</span>
      <input type="number" min="0" max="9999" step="10" data-n="${h.sid}" value="${h.n}" aria-label="${esc(cn(topOf(s)))} 受到的傷害"></div>`; }).join('')}</div>
    <div class="batkr"><button type="button" id="akGo">套用傷害</button><button type="button" class="sub" id="akNo">都沒有受到傷害</button></div></div>`;
  const inp=sid=>dlg.querySelector(`[data-n="${sid}"]`), val=sid=>num(inp(sid).value,9999);
  const show=()=>hs.forEach(({sid})=>{ const s=findSt(sid), hp=s&&card(topOf(s)).hp; dlg.querySelector(`[data-hp="${sid}"]`).textContent=hp?`HP ${Math.max(0,hp-s.dmg)} → ${Math.max(0,hp-s.dmg-val(sid))}`:''; });
  const done=ok=>{ const l=ok?hs.map(({sid})=>({sid,n:val(sid)})).filter(h=>h.n&&findSt(h.sid)):[]; B.atk=null; dlg.close(); l.forEach(h=>A.dmg(h.sid,h.n)); if(!l.length) act('沒有受到傷害'); commit(); settle(l.map(h=>h.sid)); };
  const a=B.S.active?.sid; if($('akW')){ $('akW').onclick=()=>{ inp(a).value=val(a)*2; show(); }; $('akR').onclick=()=>{ inp(a).value=Math.max(0,val(a)-rv); show(); }; }
  hs.forEach(({sid})=>inp(sid).oninput=show); $('akGo').onclick=()=>done(true); $('akNo').onclick=()=>done(false);
  show(); dlg.showModal(); $('akGo').focus();
}
let atkWait=false; // 正開著別的視窗時，等關掉再跳出來
async function openAtk(){
  if(!B.atk) return;
  const later=()=>{ if(atkWait) return; atkWait=true; toast(`${B.oppName} 攻擊了，關掉視窗後處理`); onDlgClose(()=>setTimeout(()=>{ atkWait=false; openAtk(); })); };
  if(dlg.open) return later();
  const act0=B.S.active, d=act0?await loadDetail(card(topOf(act0)).base??topOf(act0)):null;
  const k=B.atk; if(!k) return; if(dlg.open) return later();
  const all=stacks(); if(!all.length){ B.atk=null; renderMid(); send({t:'atkdone'}); return; }
  const hs=(k.hits||[]).filter(h=>findSt(h.sid)), one=hs.length===1?hs[0]:null, onBench=!!one&&findSt(one.sid)!==act0;
  const hit=o=>!onBench&&(o?.types||[]).some(t=>k.types.some(x=>x[0]===t[0]));
  const weak=hit(d?.weakness), res=hit(d?.resistance), rv=parseInt(String(d?.resistance?.value||'').replace(/\D/g,''))||30;
  if(hs.length>1) return openMulti(k,hs,weak,res,rv);
  dlg.innerHTML=`<div class="batk"><h3 class="dchead">${esc(B.oppName)} 使用「${esc(k.name)}」</h3>${k.effect?`<p class="dcsub">${esc(k.effect)}</p>`:''}
    <label class="lfield">受到攻擊的寶可夢<select id="akT">${all.map(s=>`<option value="${s.sid}"${one&&one.sid===s.sid?' selected':''}>${s===B.S.active?'戰鬥場':'備戰區'}：${esc(cn(topOf(s)))}</option>`).join('')}</select></label>
    <label class="lfield">傷害<input id="akN" type="number" min="0" max="9999" step="10" value="${one?one.n:k.dmg}"></label>
    <div class="batkr"><button type="button" class="sub${weak?' hint':''}" id="akW">弱點 ×2${weak?'（符合）':''}</button><button type="button" class="sub${res?' hint':''}" id="akR">抵抗力 −${rv}${res?'（符合）':''}</button></div>
    <p class="batkhp" id="akHp" role="status"></p>
    <div class="batkr"><button type="button" id="akGo">套用傷害</button><button type="button" class="sub" id="akNo">沒有受到傷害</button></div></div>`;
  const tgt=()=>findSt(+$('akT').value), val=()=>num($('akN').value,9999);
  const show=()=>{ const s=tgt(), hp=card(topOf(s)).hp; $('akHp').textContent=hp?`HP ${Math.max(0,hp-s.dmg)} → ${Math.max(0,hp-s.dmg-val())}（最大 ${hp}）`:''; };
  const done=n=>{ const s=tgt(); B.atk=null; dlg.close(); if(n) A.dmg(s.sid,n); else act(`${cn(topOf(s))} 沒有受到傷害`); commit(); settle(n?[s.sid]:[]); };
  $('akW').onclick=()=>{ $('akN').value=val()*2; show(); }; $('akR').onclick=()=>{ $('akN').value=Math.max(0,val()-rv); show(); };
  $('akN').oninput=$('akT').onchange=show; $('akN').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); done(val()); } };
  $('akGo').onclick=()=>done(val()); $('akNo').onclick=()=>done(0);
  show(); dlg.showModal(); $('akGo').focus();
}
function askKo(sid){
  const s=findSt(sid); if(!s) return;
  dlg.innerHTML=`<div class="batk"><h3 class="dchead">${esc(cn(topOf(s)))} 的 HP 歸零了</h3><p class="dcsub">昏厥後，牠和身上的卡會全部放到棄牌區，對手拿獎賞卡。</p>
    <div class="batkr"><button type="button" id="akGo">昏厥</button><button type="button" class="sub" id="akNo">先留在場上</button></div></div>`;
  $('akNo').onclick=()=>dlg.close();
  $('akGo').onclick=()=>{ dlg.close(); if(!findSt(sid)) return; A.ko(sid); commit();
    toast(!stacks().length?'場上沒有寶可夢了：依規則這場落敗，請按「認輸」':!B.S.active?'選一隻備戰寶可夢換到戰鬥場':'已放到棄牌區'); };
  dlg.showModal(); $('akGo').focus();
}

// ---------- 警告視窗：不能反悔的動作先問一次 ----------
function ask(title,text,yes,extra=''){
  if(dlg.open){ if(confirm(`${title}\n${text}`)) yes(0); return; } // 正從選卡視窗拖出來：不能蓋掉那個視窗，改用瀏覽器的確認
  dlg.innerHTML=`<div class="batk bwarn"><h3 class="dchead">${esc(title)}</h3><p class="dcsub">${esc(text)}</p>${extra}
    <div class="batkr"><button type="button" id="akGo">確定</button><button type="button" class="sub" id="akNo">取消</button></div></div>`;
  $('akNo').onclick=()=>dlg.close(); $('akGo').onclick=()=>{ const n=num($('akC')?.value); dlg.close(); yes(n); };
  dlg.showModal(); $('akNo').focus(); // 預設停在取消，連按 Enter 也不會誤觸
}
// 放逐區的卡通常整場都拿不回來，選單和拖曳都先問
const askLost=(what,yes)=>ask(`確定要把 ${what} 放到放逐區嗎？`,'放到放逐區的卡，這場對戰通常就不能再使用了。',()=>{ yes(); commit(); });
// 丟棄附加卡：列出雙方場上所有寶可夢身上的能量、道具；一樣的疊成一張，旁邊寫 ×幾張
let STRIP=null;
// one：{sid,mine} → 只看這一隻，另外列出牠底下的進化卡，自己的還能放回手牌、移到別隻
function openStrip(one=null){
  if(dlg.open||B.phase!=='play') return;
  const pic=id=>img(id).replace(' loading="lazy"',''); // 視窗一開就要看到圖，不等捲到才載入
  const groups=s=>[...s.att.reduce((m,id)=>{ const n=cn(id), g=m.get(n)||{id,name:n,n:0}; g.n++; return m.set(n,g); },new Map()).values()];
  const cell=(s,mine,g)=>{ const d=`data-m="${mine?1:''}" data-sid="${s.sid}" data-name="${esc(g.name)}"`, others=one&&mine?stacks().filter(o=>o!==s):[];
    return `<div class="bsg"><button type="button" class="bscard" ${d} data-n="1" title="丟棄 1 張 ${esc(g.name)}">${pic(g.id)}</button>${g.n>1?`<b class="bsx">×${g.n}</b>`:''}
      <small>${esc(g.name)}</small><span class="bsb"><button type="button" ${d} data-n="1">丟 1 張</button>${g.n>1?`<button type="button" ${d} data-n="${g.n}">全丟</button>`:''}${one&&mine?`<button type="button" ${d} data-to="hand">回手牌</button>`:''}</span>
      ${others.length?`<select class="bsmv" ${d} aria-label="把 ${esc(g.name)} 移到"><option value="">移到…</option>${others.map(o=>`<option value="${o.sid}">${o===B.S.active?'戰鬥場':'備戰區'}：${esc(cn(topOf(o)))}</option>`).join('')}</select>`:''}</div>`; };
  const cells=(s,mine)=>groups(s).map(g=>cell(s,mine,g)).join('');
  const row=(s,mine,act0)=>`<div class="bsrow"><div class="bsmon">${pic(topOf(s))}<span><b>${esc(cn(topOf(s)))}</b><small>${act0?'戰鬥場':'備戰區'}</small></span></div><div class="bsgs">${cells(s,mine)}</div></div>`;
  const side=(v,mine)=>{ const l=[v?.active,...(v?.bench||[])].filter(s=>s&&s.att?.length); return l.length?l.map(s=>row(s,mine,v.active===s)).join(''):'<p class="bnone">身上沒有能量或道具</p>'; };
  const single=s=>`<h4>附加的能量、道具（${s.att.length} 張）</h4><div class="bsrow"><div class="bsgs">${cells(s,one.mine)||'<p class="bnone">沒有附加的卡</p>'}</div></div>
    <h4>寶可夢卡（${s.pk.length} 張）</h4><div class="bsrow"><div class="bsgs">${[...s.pk].reverse().map((id,i)=>`<div class="bsg pk">${pic(id)}<small>${esc(cn(id))}<br>${i?'墊在下面':'目前'}</small></div>`).join('')}</div></div>`;
  const draw=()=>{ const top=dlg.querySelector('.bstrip')?.scrollTop||0;
    const s=one&&(one.mine?findSt(one.sid):[B.opp?.active,...(B.opp?.bench||[])].find(x=>x&&x.sid===one.sid));
    if(one&&!s?.pk) return dlg.close(); // 這隻已經不在場上
    dlg.innerHTML=`<h3 class="dchead">${one?`${one.mine?'':'對方的 '}${esc(cn(topOf(s)))} 身上的卡`:'丟棄能量／道具'}</h3><p class="dcsub">點能量或道具的卡片就丟 1 張到棄牌區。${one&&!one.mine?'對方的卡要因為卡牌效果才丟。':''}</p>
      <div class="bstrip">${one?single(s):`<h4>你的寶可夢</h4>${side(B.S,true)}<h4>${esc(B.oppName)} 的寶可夢（因卡牌效果才丟）</h4>${side(B.opp,false)}`}</div><button type="button" id="stOk">完成</button>`;
    $('stOk').onclick=()=>dlg.close(); dlg.querySelector('.bstrip').scrollTop=top;
    const at=(sid,name)=>findSt(+sid)?.att.findIndex(id=>cn(id)===name)??-1;
    dlg.querySelectorAll('button[data-name]').forEach(b=>b.onclick=()=>{ const {sid,name,n,m,to}=b.dataset;
      if(to){ const k=at(sid,name); if(k>=0) A.detach(+sid,k,to); commit(); draw(); }
      else if(m){ A.strip(+sid,name,+n); commit(); draw(); }
      else { dlg.querySelectorAll('button[data-name]').forEach(x=>x.disabled=!x.dataset.m); send({t:'strip',sid:+sid,name,n:+n}); } });
    dlg.querySelectorAll('.bsmv').forEach(x=>x.onchange=()=>{ const {sid,name}=x.dataset, k=at(sid,name), t=+x.value; if(k>=0&&findSt(t)) A.move(+sid,k,t); commit(); draw(); });
  };
  dlg.innerHTML=''; STRIP=draw; draw(); if(!dlg.firstElementChild) return void(STRIP=null); dlg.showModal(); onDlgClose(()=>{ STRIP=null; });
}
function askPrize(){
  const max=Math.min(6,B.S.prize.length);
  ask('確定要拿獎賞卡嗎？',`還剩 ${B.S.prize.length} 張。擊倒對手的寶可夢之後才能拿，拿了就不能放回去。`,n=>{ for(let i=0;i<Math.min(n,max);i++) A.prize(); B.koN=1; commit(); },
    `<label class="lfield">要拿幾張<select id="akC">${[1,2,3,4,5,6].filter(n=>n<=max).map(n=>`<option value="${n}"${n===Math.min(B.koN,max)?' selected':''}>${n} 張</option>`).join('')}</select></label>`);
}

function showMenuFor(el,k){
  const e=B.S.show[k]; if(!e) return; const it=[];
  it.push({label:e.open?'蓋回去（對手看不到正面）':'翻開給對手看',fn:()=>A.showFlip(k)});
  if(e.held) it.push({label:'移除這筆紀錄（卡還在手牌）',fn:()=>A.showDrop(k)});
  else it.push({label:'收到手牌',fn:()=>A.showTo(k,'hand')},{label:'丟到棄牌區',fn:()=>A.showTo(k,'discard')});
  it.push({sep:true},{label:'看卡片資料',fn:()=>openCard(card(e.id).base??e.id)});
  showMenu(el,`${cn(e.id)}（${e.held?'已在手牌':'放在公開區'}）`,it);
}

// ---------- 拖移（pointer events：滑鼠、觸控都能用） ----------
// 拖的東西 = 來源；放的地方 = 有 data-drop 的區域。能不能放由 plan() 決定，拖的時候能放的區域會亮起來
let PK=null;   // 目前打開、可以拖的選卡視窗：{arr, from, onTake, redraw}
let D=null;    // 拖移中的狀態
let swallow=0; // 拖完放開時不要再觸發點擊：{t, el}
const NO_ST={poison:false,burn:false,cond:''};
const fossil=id=>card(id).cat===1&&card(id).name.includes('化石');
const canStack=id=>isMon(id)||fossil(id);
function dragSource(el){
  const d=el.dataset;
  switch(d.drag){
    case 'hand': { const i=+d.i; return B.S.hand[i]==null?null:{id:B.S.hand[i],from:'hand',take:()=>B.S.hand.splice(i,1)[0]}; }
    case 'deck': return B.S.deck.length?{id:B.S.deck[0],from:'deck',blind:true,take:()=>B.S.deck.shift()}:null; // 牌庫最上面那張（自己也還沒看過）
    case 'discard': { const a=B.S.discard, k=a.length-1; return k<0?null:{id:a[k],from:'discard',take:()=>a.splice(k,1)[0]}; }
    case 'prize': { const n=B.S.prize.length; if(!n) return null; const k=Math.random()*n|0; return {id:B.S.prize[k],from:'prize',blind:true,take:()=>B.S.prize.splice(k,1)[0]}; }
    case 'stadium': return B.stadium&&B.stadium.owner==='me'?{id:B.stadium.id,from:'stadium',take:()=>{ const id=B.stadium.id; B.stadium=null; send({t:'stadium',id:null}); return id; }}:null;
    case 'show': { const k=+d.k, e=B.S.show[k]; return e&&!e.held?{id:e.id,from:'show',take:()=>B.S.show.splice(k,1)[0].id}:null; }
    case 'pick': { const P=PK; if(!P) return null; const k=+d.k, at=()=>P.at?P.at(k):k; return P.arr[at()]==null?null:{id:P.arr[at()],from:P.from,pick:true,take:()=>{ const p=at(); P.onTake&&P.onTake(k); return P.arr.splice(p,1)[0]; }}; }
    case 'stack': { const s=findSt(+d.sid); return s?{stack:s}:null; }
  }
  return null;
}
// 單張卡疊到場上的寶可夢：能量、道具 → 附加；寶可夢 → 進化
function onto(id,blind){ if(isEnergy(id)||card(id).cat===2) return 'attach'; if(isMon(id)&&!isBasic(id)) return 'evolve'; return blind?'attach':null; }
// 回傳要執行的函式；不能放就回傳 null
function plan(src,t,k){
  const setup=B.phase==='setup';
  if(!setup&&B.phase!=='play') return null;
  if(src.stack){
    const s=src.stack, isAct=B.S.active===s, b=k>=0?B.S.bench[k]:null;
    if(t==='active') return isAct?null:()=>A.swap(s.sid);
    if(t==='bench'){ if(!isAct) return null; if(b) return ()=>A.swap(b.sid);
      if(setup||benchFull()) return null;
      return ()=>{ B.S.active=null; s.st={...NO_ST}; B.S.bench.push(s); act(`把 ${cn(topOf(s))} 從戰鬥場移到備戰區`); benchNote(); }; }
    if(t==='hand') return ()=>A.toHand(s.sid);
    if(setup) return null;
    if(t==='discard') return ()=>A.ko(s.sid);
    if(t==='deck') return ()=>A.toDeck(s.sid);
    if(t==='lost') return ()=>askLost(`${cn(topOf(s))} 和身上的卡`,()=>{ if(!findSt(s.sid)) return; B.S.lost.push(...s.pk,...s.att); removeSt(s.sid); act(`把 ${cn(topOf(s))} 和身上的卡全部放到放逐區`); });
    return null;
  }
  const id=src.id, from=src.from;
  if(setup){ // 開局只能把手牌的基礎寶可夢蓋著放上場
    if(from!=='hand'||!isBasic(id)) return null;
    if(t==='active') return B.S.active?null:()=>putCard(src,'active');
    if(t==='bench') return (k>=0&&B.S.bench[k])||benchFull()?null:()=>putCard(src,'bench');
    return null;
  }
  if(t==='active'||t==='bench'){
    const s=t==='active'?B.S.active:(k>=0?B.S.bench[k]:null);
    if(s){ const op=onto(id,src.blind); return op?()=>putCard(src,op,s):null; }
    if(t==='bench'&&benchFull()) return null;
    return src.blind||canStack(id)?()=>putCard(src,t):null; // 牌庫最上面那張還沒看過，就不先檢查是不是寶可夢
  }
  if(t==='stadium') return from!=='stadium'&&!src.blind&&card(id).cat===4?()=>putCard(src,'stadium'):null;
  if(t==='lost') return from==='lost'?null:()=>askLost(src.blind?`${FROM[from]}的 1 張卡`:cn(id),()=>putCard(src,'lost'));
  if(['hand','discard','deck','prize','show'].includes(t)) return from===t?null:()=>putCard(src,t);
  return null;
}
function putCard(src,to,s){
  const id=src.take(), f=FROM[src.from];
  const secretFrom=src.from==='hand'||src.from==='deck'||src.from==='prize'; // 這些地方來的卡，對手本來看不到
  const nm=secretFrom?'1 張卡':cn(id);
  const hid=B.phase==='setup';
  const fx={active:'play',bench:'play',attach:'attach',evolve:'evolve',stadium:'stadium'}[to]; if(fx) snd(fx);
  // 牌庫最上面 / 獎賞卡是蓋著拖的：翻開才發現不是寶可夢，就改放到公開區給雙方看，不硬放上場
  if((to==='active'||to==='bench')&&src.blind&&!canStack(id)){ to='show'; toast(`${cn(id)} 不是寶可夢，先放到公開區`); }
  switch(to){
    case 'active': B.S.active=newStack(id); act(hid?'放了 1 隻寶可夢到戰鬥場（蓋著）':`把${f}的 ${cn(id)} 放到戰鬥場`); break;
    case 'bench': B.S.bench.push(newStack(id)); act(hid?'放了 1 隻寶可夢到備戰區（蓋著）':`把${f}的 ${cn(id)} 放到備戰區`); benchNote(); break;
    case 'attach': s.att.push(id); act(`把${f}的 ${cn(id)} 附加到 ${cn(topOf(s))}`); if(src.from==='hand'&&isEnergy(id)) mark('en'); break;
    case 'evolve': { const old=cn(topOf(s)); s.pk.push(id); s.ab=false; s.st={...NO_ST}; act(`從${f}把 ${old} 進化成 ${cn(id)}`); break; }
    case 'hand': B.S.hand.push(id);
      if(src.from==='deck'||src.from==='prize'){ took(id,src.from); act(`從${f}拿 1 張卡加入手牌（公開區看得到拿了幾張）`); }
      else act(`把${f}的 ${cn(id)} 加入手牌`); break;
    case 'discard': B.S.discard.push(id); act(`把${f}的 ${cn(id)} 丟到棄牌區`);
      if(src.from==='hand'&&card(id).cat===3&&B.turn==='me'&&!B.S.did.sup) toast('如果是使用支援者，請點一下「支援者未用」記錄'); break;
    case 'lost': B.S.lost.push(id); act(`把${f}的 ${cn(id)} 放到放逐區`); break;
    case 'deck': B.S.deck.unshift(id); act(`把${f}的 ${nm} 放到牌庫最上面`); break;
    case 'prize': B.S.prize.push(id); act(`把${f}的 ${nm} 放到獎賞卡（蓋著）`); break;
    case 'show': B.S.show.push({id,open:true,held:false,from:src.from}); act(`把${f}的 ${cn(id)} 放到公開區給對手看`); break;
    case 'stadium': if(B.stadium&&B.stadium.owner==='me') B.S.discard.push(B.stadium.id);
      B.stadium={id,owner:'me'}; send({t:'stadium',id}); act(`從${f}使用競技場 ${cn(id)}`); break;
  }
  if(src.from==='prize') prizeTaken();
  if(src.from==='prize'&&!B.S.prize.length&&B.phase==='play'){ gameOver('me','拿完全部獎賞卡'); send({t:'over',winner:'me',why:`${B.name} 拿完全部獎賞卡`}); }
}
const zones=()=>[...document.querySelectorAll('#table [data-drop]')];
const zk=z=>z.dataset.k==null?-1:+z.dataset.k;
function markZones(){ zones().forEach(z=>{ const ok=!!plan(D.src,z.dataset.drop,zk(z)); z.classList.toggle('dz-ok',ok); z.classList.toggle('dz-hot',ok&&D.hot&&D.hot.drop===z.dataset.drop&&D.hot.k===zk(z)); }); }
// 找手指底下能放的區域（用位置判斷，所以視窗開著時也能放到桌上）；重疊時取最小的那一格
function zoneAt(x,y){
  let best=null, area=Infinity;
  zones().forEach(z=>{ if(!z.classList.contains('dz-ok')) return; const r=z.getBoundingClientRect();
    if(x>=r.left-6&&x<=r.right+6&&y>=r.top-6&&y<=r.bottom+6&&r.width*r.height<area){ area=r.width*r.height; best=z; } });
  return best;
}
function startDrag(e){
  if(B.phase==='setup'&&B.ready){ toast('已經準備好了，等對手準備'); D=null; return; }
  const src=dragSource(D.el); if(!src){ D=null; return; }
  D.src=src;
  if(!zones().some(z=>plan(src,z.dataset.drop,zk(z)))){ toast(B.phase==='setup'?'開局準備中只能放基礎寶可夢':'現在不能移動這張卡'); D=null; return; }
  closeMenu(); D.on=true;
  const w=Math.max(60,Math.min(110,D.el.getBoundingClientRect().width));
  const g=D.ghost=document.createElement('div'); g.className='bghost'; g.style.width=w+'px';
  g.innerHTML=src.stack?img(topOf(src.stack)):src.blind?back():img(src.id);
  document.body.append(g); document.body.classList.add('bdragging');
  D.el.classList.add('bsrc');
  if(D.el.closest('dialog')) dlg.classList.add('bdrag'); // 從視窗拖出來：視窗先變透明，才看得到桌面
  try{ D.el.setPointerCapture(e.pointerId); }catch(_){}
  markZones(); moveDrag(e);
}
function moveDrag(e){
  D.ghost.style.left=e.clientX+'px'; D.ghost.style.top=e.clientY+'px';
  const z=zoneAt(e.clientX,e.clientY), hot=z?{drop:z.dataset.drop,k:zk(z)}:null;
  if(JSON.stringify(hot)!==JSON.stringify(D.hot)){ D.hot=hot; markZones(); }
}
function endDrag(drop){
  const d=D; D=null; if(!d||!d.on) return;
  swallow={t:Date.now(),el:d.el};
  d.ghost.remove(); document.body.classList.remove('bdragging'); d.el.classList.remove('bsrc'); dlg.classList.remove('bdrag');
  zones().forEach(z=>z.classList.remove('dz-ok','dz-hot'));
  if(!drop) return;
  if(!d.hot){ return; } // 放在不能放的地方：卡回到原位
  const fn=plan(d.src,d.hot.drop,d.hot.k); if(!fn) return;
  fn(); if(performance.now()-sfxAt>80) playSound('add'); commit();
  if(PK&&dlg.open) PK.redraw();
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||D||!B.S) return;
  const el=e.target.closest('[data-drag]'); if(!el||el.disabled) return;
  if(e.target.closest('.bpc .btn')) return; // 視窗裡的按鈕照常按
  D={el,x0:e.clientX,y0:e.clientY,pid:e.pointerId,on:false,hot:null};
});
document.addEventListener('pointermove',e=>{
  if(!D||e.pointerId!==D.pid) return;
  if(!D.on){ if(Math.hypot(e.clientX-D.x0,e.clientY-D.y0)<8) return; startDrag(e); if(!D) return; }
  e.preventDefault(); moveDrag(e);
});
document.addEventListener('pointerup',e=>{ if(D&&e.pointerId===D.pid) endDrag(true); });
document.addEventListener('pointercancel',e=>{ if(D&&e.pointerId===D.pid) endDrag(false); });
// 只吃掉放開後瀏覽器自動補在「被拖的那張卡」上的那一下，按別的按鈕不受影響
document.addEventListener('click',e=>{ const s=swallow; if(s&&Date.now()-s.t<400&&(s.el.contains(e.target)||e.target.contains(s.el))){ swallow=0; e.stopPropagation(); e.preventDefault(); } },true);
$('meHand').dataset.drop='hand';

// ---------- 點擊 ----------
$('table').addEventListener('click',e=>{
  const el=e.target.closest('[data-a]'); if(!el||el.disabled||!B.S) return;
  const a=el.dataset.a; if(!a) return;
  if(a!=='hand'&&a!=='st'&&a!=='deck'&&a!=='show') closeMenu();
  const play=B.phase==='play';
  switch(a){
    case 'hand': return SEL?selToggle(+el.dataset.i,e.shiftKey):handMenu(el,+el.dataset.i);
    case 'selOn': SEL={on:[],last:null,snap:[...B.S.hand]}; return renderHand();
    case 'selOff': SEL=null; return renderHand();
    case 'selAll': SEL.on=SEL.on.length===B.S.hand.length?[]:[...SEL.on,...B.S.hand.map((_,i)=>i).filter(i=>!SEL.on.includes(i))]; return paintSel();
    case 'many': { const to=el.dataset.to, idx=[...SEL.on], go=()=>{ SEL=null; run(A.many,to,idx); }; if(!idx.length) return;
      if(to==='reveal') return go();
      return ask(`確定要把選的 ${idx.length} 張手牌${MANY[to][1]}嗎？`,`${idx.map(i=>cn(B.S.hand[i])).join('、')}。${to==='top'||to==='bottom'?'會照你點的順序放，第 1 張在最上面。':to==='lost'?'放到放逐區的卡，這場對戰通常就不能再使用了。':'按下確定後不能復原。'}`,go); }
    case 'st': return stackMenu(el,+el.dataset.sid);
    case 'ost': return oppMenu(+el.dataset.sid);
    case 'deck': if(B.phase==='setup') return toast('開局準備中不能動牌庫');
      return showMenu(el,`牌庫（${B.S.deck.length} 張）`,[{label:'抽 1 張',fn:()=>A.draw(1)},{label:'抽好幾張',cls:'mnext',off:!B.S.deck.length,fn:()=>countMenu(deckEl(),'抽幾張？',n=>A.draw(n))},{label:'洗牌',fn:()=>A.shuffle()},{label:'搜尋牌庫（之後自動洗牌）',fn:openDeckSearch},{label:'看牌庫上方',cls:'mnext',off:!B.S.deck.length,fn:()=>countMenu(deckEl(),'看牌庫上方幾張？',openTopN)},{label:'看牌庫下方',cls:'mnext',off:!B.S.deck.length,fn:()=>countMenu(deckEl(),'看牌庫下方幾張？',openBottomN)},{label:'自己選範圍看…',off:!B.S.deck.length,fn:askRange}]);
    case 'prize': if(!play) return toast('對戰開始後才能拿獎賞卡');
      return askPrize();
    case 'did': return run(A.did,el.dataset.k);
    case 'drawN': return countMenu(el,'抽幾張？',n=>A.draw(n));
    case 'handToDeck': case 'handToBottom': case 'handToDiscard': return ask(`確定要把全部手牌（${B.S.hand.length} 張）${{handToDeck:'洗回牌庫',handToBottom:'放到牌庫下方',handToDiscard:'丟到棄牌區'}[a]}嗎？`,'按下確定後不能復原。',()=>run(A[a]));
    case 'atk': return openAtk();
    case 'log': return toggleLog();
    case 'strip': return openStrip();
    case 'leave': if(live()&&!confirm('離開後這場對戰就會結束，確定嗎？')) return; leaving=true; location.href='battle.html'; return;
    case 'discard': return openPile('棄牌區',B.S.discard,true);
    case 'lost': return openPile('放逐區',B.S.lost,true);
    case 'odiscard': return openPile('棄牌區',B.opp.discard,false);
    case 'olost': return openPile('放逐區',B.opp.lost,false);
    case 'stadium': return B.stadium&&B.stadium.owner==='me'
      ? showMenu(el,cn(B.stadium.id),[{label:'丟到棄牌區',fn:A.stadiumOff},{label:'看卡片資料',fn:()=>openCard(B.stadium.id)}])
      : openCard(+el.dataset.id);
    case 'mull': return run(mulligan);
    case 'ready': return run(setReady);
    case 'end': return run(endTurn);
    case 'coin': return run(A.coin);
    case 'concede': return run(A.concede);
    case 'revealHand': return run(A.revealHand);
    case 'show': return showMenuFor(el,+el.dataset.k);
    case 'oshow': return openCard(card(+el.dataset.id).base??+el.dataset.id);
    case 'showOpen': return run(A.showAllOpen);
    case 'showHand': return run(A.showHand);
    case 'showClear': return run(A.showClear);
    case 'rematch': B.rem.me=true; send({t:'rematch'}); addLog('你想再來一場，等對手同意','sys'); renderMid(); return tryRematch();
  }
});
$('bChat').addEventListener('submit',e=>{ e.preventDefault(); const v=$('bChatIn').value.trim(); if(!v) return;
  if(!B.conn){ toast('還沒連上對手'); return; } send({t:'chat',text:v}); addLog(`${B.name}：${v}`,'chat me'); $('bChatIn').value=''; });

// 對戰中離開頁面要先確認
// 站內連結要在換頁動畫開始前先問，不然按取消後畫面會被遮罩蓋住
let leaving=false; const live=()=>B.conn&&B.conn.open&&B.phase!=='lobby'&&B.phase!=='over';
document.addEventListener('click',e=>{ const a=e.target.closest('a[href]'); if(!a||a.target==='_blank'||!live()) return;
  if(confirm('離開這一頁，對戰就會結束，確定嗎？')) leaving=true; else e.preventDefault(); },true);
addEventListener('beforeunload',e=>{ if(live()&&!leaving){ e.preventDefault(); e.returnValue=''; } });
addEventListener('pagehide',()=>{ try{ B.peer&&B.peer.destroy(); }catch(e){} });

window.__battle=B; // 方便除錯
})();

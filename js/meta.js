// ===== 牌組環境（資料：js/data/decks.js，由 tools/build_decks.py 產生） =====
// 版面：牌組類型做成卡圖磚塊，點進去看這個牌組的平均化牌表和統計（網址 ?deck=牌組名，可以直接分享）
const deckGrid=document.getElementById('deckGrid');
const deckView=document.getElementById('deckView');
const deckList=document.getElementById('decks');
let deckSortKey='meta_share', pushedHere=false;

// ===== 入賞牌組（資料：js/data/decklib.js，來自 pokeca.gg 構築倉庫，由 tools/build_decklib.py 產生） =====
// 分組：pokeca.gg 標的牌型跟牌組類型同名就歸那一類；不同名的，牌組裡有哪個牌組類型的主角卡就歸那一類；都沒有就歸「其他」
const LIB=window.DECKLIB, PL=['優勝','準優勝','TOP 4','TOP 8','TOP 16'], OTHER={name:'其他',other:true};
const libImg=id=>typeof id==='number'?`assets/images/cards/${id}.webp`:'';
const libName=id=>typeof id==='number'?String(LIB.names[id]?.[0]??id):String(id);
const libCat=id=>typeof id==='number'?(LIB.names[id]?.[1]??9):9;
const libGroup={};
if(LIB&&D){
  const typeNames=new Set(D.decks.map(d=>d.name));
  const keys=[...D.decks].sort((a,b)=>b.meta_share-a.meta_share).map(d=>({name:d.name,key:D.cards[d.cover]?.name||d.name}));
  LIB.decks.forEach(x=>{
    let g=typeNames.has(x.a)?x.a:null;
    if(!g){ const ns=new Set(x.c.map(c=>libName(c[0]))); g=keys.find(k=>ns.has(k.key))?.name||OTHER.name; }
    x.g=g; (libGroup[g]=libGroup[g]||[]).push(x);
  });
  LIB.decks.forEach(x=>x.c.sort((a,b)=>libCat(a[0])-libCat(b[0])||b[1]-a[1]));
}
const libDeckCards=x=>{ const cards={}; x.c.forEach(([id,n])=>{ if(typeof id==='number') cards[id]=(cards[id]||0)+n; }); return cards; };
function libToBuild(x){
  if(total()&&!confirm('會取代目前組牌區的內容（已儲存的牌組不受影響），要繼續嗎？')) return;
  cur={id:null,name:`${x.a}（${PL[x.p]}・${x.pr}）`.slice(0,30),cards:libDeckCards(x)};
  persist();
  const miss=x.c.filter(c=>typeof c[0]!=='number').reduce((a,c)=>a+c[1],0);
  sessionStorage.setItem('pokeca.toast',`已帶入 ${total()} 張${miss?`（${miss} 張沒有台灣版卡號，沒帶入）`:''}`);
  location.href='build.html';
}
function libCopy(x){
  const code=DeckCode.encode({name:`${x.a}（${PL[x.p]}）`,cards:libDeckCards(x)});
  (navigator.clipboard?navigator.clipboard.writeText(code):Promise.reject()).then(()=>toast('已複製牌組代碼，到組牌頁按「讀取代碼」貼上'),()=>prompt('複製這段牌組代碼',code));
}
const libDlg=document.getElementById('deckDlg');
libDlg?.addEventListener('click',e=>{ if(e.target===libDlg) libDlg.close(); });
function openLib(x){
  const n=x.c.reduce((a,c)=>a+c[1],0);
  libDlg.innerHTML=`<div class="libdlg">
    <div class="libhd"><span class="lpl p${x.p}">${PL[x.p]}</span><div><h3>${esc(x.a)}${x.v?` <small>${esc(x.v)}</small>`:''}</h3>
      <p>${esc(x.d).replace(/-/g,'.')}・${esc(x.pr)}・${esc(x.dv)}・${n} 張</p></div></div>
    <div class="avgl libcards">${x.c.map((c,i)=>{ const im=libImg(c[0]), nm=libName(c[0]);
      return `<button class="dlc" type="button" data-i="${i}" title="${esc(nm)}">${im?`<img src="${im}" alt="${esc(nm)}" loading="lazy">`:`<span class="noimg">${esc(nm)}<br>（沒有台灣版）</span>`}<span class="dln">${c[1]}</span></button>`; }).join('')}</div>
    <p class="libcode">官方牌組代碼：<a href="https://asia.pokemon-card.com/tw/deck-build/code/?deckCode=${encodeURIComponent(x.code)}" target="_blank" rel="noopener">${esc(x.code)}</a>・資料來自 <a href="https://www.pokeca.gg/decklib" target="_blank" rel="noopener">pokeca.gg</a></p>
    <div class="row libbtns"><button class="btn on" type="button" data-act="build">帶入組牌</button><button class="btn" type="button" data-act="code">複製代碼</button><button class="btn" type="button" data-act="close">關閉</button></div>
  </div>`;
  libDlg.onclick=e=>{
    if(e.target===libDlg) return libDlg.close();
    const a=e.target.closest('[data-act]')?.dataset.act;
    if(a==='build') libToBuild(x); else if(a==='code') libCopy(x); else if(a==='close') libDlg.close();
    const c=e.target.closest('.dlc'); if(c){ const id=x.c[+c.dataset.i][0]; if(typeof id==='number') openDeckCard({id,name:libName(id),category:['寶可夢','訓練家','能量'][libCat(id)]}); }
  };
  libDlg.showModal(); playSound?.('flip');
}
// 牌組頁裡的「入賞牌組」區塊
function libSection(d){
  const all=libGroup[d.name]||[];
  if(!LIB) return '';
  const vars=[...new Set(all.map(x=>d.other?x.a:x.v).filter(Boolean))];
  return `<div class="dbox" id="libBox"><h4>入賞牌組 <small>（${all.length} 副・日本城市聯盟賽 ${LIB.meta.from.slice(5).replace('-','/')}～${LIB.meta.to.slice(5).replace('-','/')}・點牌組看完整卡表・資料來自 pokeca.gg）</small></h4>
    ${all.length?`<div class="libf">
      <div class="ctabs" id="libPl"><button class="btn on" data-v="">全部 ${all.length}</button>${PL.map((p,i)=>{const k=all.filter(x=>x.p===i).length; return k?`<button class="btn" data-v="${i}">${p} ${k}</button>`:'';}).join('')}</div>
      ${vars.length>1?`<div class="ctabs" id="libVar"><button class="btn on" data-v="">${d.other?'全部牌型':'全部流派'}</button>${vars.map(v=>`<button class="btn" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>`:''}
      <select id="libDiv" aria-label="組別"><option value="">全部組別</option>${['公開組','少年組','孩童組'].filter(v=>all.some(x=>x.dv===v)).map(v=>`<option>${v}</option>`).join('')}</select>
    </div>
    <div class="ltiles" id="libList"></div><div class="libmore"><button class="btn" type="button" id="libMore">顯示更多</button></div>`:'<div class="empty">這週沒有這個牌組的入賞紀錄</div>'}</div>`;
}
function libBind(d){
  const all=libGroup[d.name]||[], box=deckView.querySelector('#libBox'); if(!box||!all.length) return;
  const f={p:'',v:'',dv:''}; let shown=24, list=[];
  const tile=(x)=>{ const ids=x.c.filter(c=>libCat(c[0])===0||typeof c[0]!=='number').slice(0,8);
    return `<article class="ltile">
      <button class="lprev" type="button" data-id="${esc(x.id)}" aria-label="看 ${esc(x.a)} 的完整卡表">
        ${ids.map(c=>{const im=libImg(c[0]); return im?`<img src="${im}" alt="" loading="lazy">`:`<span class="noimg">${esc(libName(c[0]))}</span>`;}).join('')}
        <span class="lpl p${x.p}">${PL[x.p]}</span>${x.v?`<span class="lvar">${esc(x.v)}</span>`:''}</button>
      <div class="linfo"><b>${esc(d.other?(x.a!==OTHER.name?x.a:libName(x.c[0][0])+' 等'):(x.v||x.a))}</b><span>${esc(x.d).replace(/-/g,'.')}・${esc(x.pr)}${x.dv!=='公開組'?'・'+esc(x.dv):''}</span></div>
      <div class="lbtns"><button class="btn on" type="button" data-act="build" data-id="${esc(x.id)}">帶入組牌</button><button class="btn" type="button" data-act="code" data-id="${esc(x.id)}">複製代碼</button></div>
    </article>`; };
  const draw=()=>{ list=all.filter(x=>(f.p===''||x.p===+f.p)&&(f.v===''||(d.other?x.a:x.v)===f.v)&&(f.dv===''||x.dv===f.dv));
    box.querySelector('#libList').innerHTML=list.slice(0,shown).map(tile).join('')||'<div class="empty">沒有符合條件的牌組</div>';
    box.querySelector('#libMore').hidden=list.length<=shown; };
  const tabs=(sel,k)=>{ const el=box.querySelector(sel); if(el) el.onclick=e=>{ const b=e.target.closest('button'); if(!b) return;
    el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); f[k]=b.dataset.v; shown=24; draw(); }; };
  tabs('#libPl','p'); tabs('#libVar','v');
  box.querySelector('#libDiv').onchange=e=>{ f.dv=e.target.value; shown=24; draw(); };
  box.querySelector('#libMore').onclick=()=>{ shown+=24; draw(); };
  box.querySelector('#libList').onclick=e=>{ const b=e.target.closest('[data-id]'); if(!b) return;
    const x=all.find(y=>y.id===+b.dataset.id); if(!x) return;
    const a=b.dataset.act; a==='build'?libToBuild(x):a==='code'?libCopy(x):openLib(x); };
  draw();
}

function renderDecks(key=deckSortKey){
  deckSortKey=key;
  if(!D){deckGrid.innerHTML='<div class="empty">還沒有牌組資料：請先執行 tools/build_decks.py 產生 js/data/decks.js</div>';return;}
  const list=D.decks.map((d,i)=>({...d,_i:i})).sort((a,b)=>(b[key]??0)-(a[key]??0)||b.meta_share-a.meta_share);
  deckGrid.innerHTML=list.map((d,r)=>{
    const t=d.trend||[], diff=t.length>1?t[t.length-1].share-t[t.length-2].share:0;
    const arrow=Math.abs(diff)<.05?'':diff>0?`<span class="trend-up">▲${diff.toFixed(1)}</span>`:`<span class="trend-down">▼${(-diff).toFixed(1)}</span>`;
    const img=cardImg(d.cover);
    const val=key==='op_score'?`OP ${d.op_score}`:key==='rank_1'?`冠軍 ${d.rank_1}`:`${d.meta_share.toFixed(1)}%`;
    const TY=window.DECKTYPES||{}, NM={無:'無色'};
    return `<article class="dtile" tabindex="0" data-i="${d._i}" aria-label="${esc(d.name)} 牌組" style="animation-delay:${Math.min(r,30)*25}ms">
      <div class="dcover"><span class="dart" ${img?`style="background-image:url('${img}')"`:''}></span>
        <span class="drank ${r<3?'r'+(r+1):''}">#${r+1}</span><span class="dval">${val}</span></div>
      <div class="dbody"><h3 class="dtname">${esc(d.name)}</h3>
        <div class="rectypes">${(TY[d.name]||[]).slice(0,4).map(t=>`<span>${NM[t]||t}</span>`).join('')}</div>
        <p class="dmeta">使用率 ${d.meta_share.toFixed(1)}%，本週入賞 ${d.entries} 次・冠軍 ${d.rank_1}${arrow?'・'+arrow:''}</p>
        <div class="recbtns"><button class="btn" type="button" data-open>看牌組</button><button class="btn on" type="button" data-build="${d._i}">帶入組牌</button></div></div>
    </article>`;}).join('')+(libGroup[OTHER.name]?.length?`<article class="dtile dother" tabindex="0" data-other="1" style="animation-delay:${Math.min(list.length,30)*25}ms">
      <div class="dcover"><span class="dart"></span><span class="drank">＋</span><span class="dval">${libGroup[OTHER.name].length} 副</span></div>
      <div class="dbody"><h3 class="dtname">其他</h3><p class="dmeta">不屬於上面任何一種的入賞牌組</p>
        <div class="recbtns"><button class="btn" type="button" data-open>看牌組</button></div></div></article>`:'');
  fillLastRow();
}
// 牌組類型數量會變，最後一列常常不滿：把最後一格拉寬補滿那一列，畫面不留空白
function fillLastRow(){
  const tiles=[...deckGrid.querySelectorAll('.dtile')]; if(tiles.length<2) return;
  const last=tiles[tiles.length-1]; last.classList.remove('fill'); last.style.gridColumn=''; last.style.height='';
  const cols=getComputedStyle(deckGrid).gridTemplateColumns.split(' ').length, rest=tiles.length%cols;
  if(cols<2||rest===0) return;
  last.classList.add('fill'); last.style.gridColumn=`span ${cols-rest+1}`; last.style.height=tiles[0].offsetHeight+'px';
}
new ResizeObserver(()=>requestAnimationFrame(fillLastRow)).observe(deckGrid);
if(D){
  document.getElementById('pillWeek').textContent=D.week.label;
  document.getElementById('metaSub').textContent=`${D.week.label} · 共 ${D.week.deck_count.toLocaleString()} 副入賞牌組 · ${D.decks.length} 種牌組類型 · 點磚塊看牌組`;
}
renderDecks();
document.getElementById('deckSort').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  document.querySelectorAll('#deckSort button').forEach(x=>x.classList.toggle('on',x===b)); renderDecks(b.dataset.k);
});
deckGrid.addEventListener('click',e=>{
  const bd=e.target.closest('[data-build]'); if(bd){ buildFromMeta(D.decks[+bd.dataset.build]); return; }
  const b=e.target.closest('.dtile'); if(b) openDeck(b.dataset.other?OTHER:D.decks[+b.dataset.i]);});
// 卡片是 article（裡面有按鈕，不能整張做成 button），鍵盤 Enter／空白鍵一樣能打開
deckGrid.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('dtile')){ e.preventDefault(); e.target.click(); } });

// 平均化牌組：使用率過半的卡，張數取平均張數四捨五入（統計推算，不是某位玩家的實際牌表）
function avgList(d){
  const order={'寶可夢':0,'訓練家':1,'能量':2};
  return d.cards.filter(c=>c.id!=null&&c.usage>=50).map(c=>({...c,n:Math.max(1,Math.round(c.avg))}))
    .sort((a,b)=>(order[a.category]??9)-(order[b.category]??9)||b.usage-a.usage);
}
const bars=(arr,label)=>`<div class="dbox"><h4>${label}</h4>${arr?.length?arr.map(v=>`<div class="prow"><span>${esc(v.name||'（未命名）')}</span><em>${+v.percentage||0}%</em><div class="bar"><i style="width:${Math.min(+v.percentage||0,100)}%"></i></div></div>`).join(''):'<span style="color:var(--muted)">沒有資料</span>'}</div>`;

function openOther(push){
  deckView.innerHTML=`
    <div class="dvhead">
      <button class="dvback" type="button" id="dvBack" aria-label="回到牌組列表">‹</button>
      <nav class="dvcrumb" aria-label="目前位置"><a href="decks.html" id="dvHome">牌組環境</a><i>/</i><b>其他</b></nav>
    </div>
    <div class="panel-body dvbody">${libSection(OTHER)}</div>`;
  libBind(OTHER);
}
function openDeck(d,push=true){
  if(!d) return;
  if(d.other) openOther(push); else {
  const img=cardImg(d.cover), t=d.trend||[], tmax=Math.max(...t.map(x=>x.share),1);
  const avg=avgList(d), total=avg.reduce((a,c)=>a+c.n,0); const pr=deckPrice(avg);
  const rank=[...D.decks].sort((a,b)=>b.meta_share-a.meta_share).indexOf(d)+1;
  deckView.innerHTML=`
    <div class="dvhead">
      <button class="dvback" type="button" id="dvBack" aria-label="回到牌組列表">‹</button>
      <nav class="dvcrumb" aria-label="目前位置"><a href="decks.html" id="dvHome">牌組環境</a><i>/</i><span class="dvchip">#${rank}</span><i>/</i><b>${esc(d.name)}</b></nav>
      <div class="dvbtns"><button class="btn" type="button" id="dvCode">複製平均牌組代碼</button><button class="btn on" type="button" id="toBuild">帶入組牌</button></div>
    </div>
    <div class="panel-body dvbody">
      <div class="dvtop">
        <div class="dvhero"><span class="dart" ${img?`style="background-image:url('${img}')"`:''}></span><div><h2>${esc(d.name)}</h2><p>${esc(D.week.label)}・${d.entries} 副入賞</p></div></div>
        <div class="dstats">
          <div><b>${d.meta_share}%</b><span>佔有率</span></div><div><b>${d.op_score}</b><span>OP 分</span></div>
          <div><b>${d.avg_score}</b><span>平均分</span></div><div><b>${d.rank_1}</b><span>冠軍</span></div>
          <div><b>${d.rank_2}</b><span>亞軍</span></div><div><b>${d.top_4}</b><span>前 4</span></div>
          <div><b>${d.top_8}</b><span>前 8</span></div><div><b>${d.top_16}</b><span>前 16</span></div>
        </div>
      </div>
      ${libSection(d)}
      <div class="dbox"><h4>平均化牌組${pr?` <span class="dvprice">${deckPriceText(pr)}</span>`:''} <small>（${total} 張・使用率過半的卡，張數取平均；是統計推算，不是某位玩家的牌表）</small></h4>
        <div class="avgl">${avg.map(c=>{ const im=cardImg(c.id)||(byId[c.id]&&byId[c.id].img);
          return `<button class="dlc" type="button" data-k="${d.cards.indexOf(d.cards.find(x=>x.id===c.id&&x.name===c.name))}" title="${esc(c.name)}">${im?`<img src="${im}" alt="${esc(c.name)}" loading="lazy">`:`<span class="noimg">${esc(c.name)}</span>`}<span class="dln">${c.n}</span></button>`; }).join('')}</div></div>
      <div class="dcols">
        <div class="dbox"><h4>佔有率走勢</h4><div class="trend">${t.map(x=>`<div><b>${x.share}%</b><i style="height:${x.share/tmax*70}%"></i>${esc(x.date)}</div>`).join('')||'沒有資料'}</div></div>
        ${bars(d.variants,'流派分布')}
        ${bars(d.ace_specs,'ACE SPEC 選擇')}
      </div>
      <div class="dbox"><h4>全部常用卡片 <small>（使用率＝帶這張卡的比例；張數＝平均張數。各流派合計）</small></h4>
        <div class="ctabs" id="ctabs">${['全部','寶可夢','訓練家','能量'].map((c,i)=>`<button class="btn ${i?'':'on'}" data-c="${c}">${c}</button>`).join('')}</div>
        <div class="dcards" id="dcards"></div></div>
    </div>`;
  const draw=cat=>{
    const cs=d.cards.filter(c=>cat==='全部'||c.category===cat);
    deckView.querySelector('#dcards').innerHTML=cs.map(c=>{
      const im=cardImg(c.id), tg=c.tag==='Variant Core'?'Variant':c.tag;
      return `<button class="dcard" data-k="${d.cards.indexOf(c)}">
        ${im?`<img src="${im}" alt="${esc(c.name)}" loading="lazy">`:`<div class="noimg">${esc(c.name)}<br>（沒有圖片）</div>`}
        <span class="cnt">×${+c.avg||0}</span>${c.tag?`<span class="tg ${esc(tg)}">${TAG[c.tag]||esc(c.tag)}</span>`:''}
        <div class="cap">${esc(c.name)}<br><span>使用率 ${+c.usage||0}%${c.variant?' · '+esc(c.variant):''}</span></div></button>`;}).join('')||'<div class="empty">沒有這類卡片</div>';
  };
  draw('全部');
  deckView.querySelector('#ctabs').onclick=e=>{const b=e.target.closest('button'); if(!b) return;
    deckView.querySelectorAll('#ctabs button').forEach(x=>x.classList.toggle('on',x===b)); draw(b.dataset.c);};
  deckView.querySelector('#toBuild').onclick=()=>buildFromMeta(d);
  deckView.querySelector('#dvCode').onclick=()=>{
    const cards={}; avg.forEach(c=>{ if(byId[c.id]) cards[c.id]=(cards[c.id]||0)+c.n; });
    const code=DeckCode.encode({name:`${d.name}（平均）`,cards});
    (navigator.clipboard?navigator.clipboard.writeText(code):Promise.reject()).then(()=>toast('已複製牌組代碼，到組牌頁按「讀取代碼」貼上'),()=>prompt('複製這段牌組代碼',code));
  };
  const onCard=e=>{const b=e.target.closest('[data-k]'); if(b&&+b.dataset.k>=0) openDeckCard(d.cards[+b.dataset.k]);};
  deckView.querySelector('#dcards').onclick=onCard; deckView.querySelector('.avgl').onclick=onCard;
  libBind(d);
  }
  deckView.querySelector('#dvBack').onclick=()=>pushedHere?history.back():closeDeck(); // 從列表點進來的才用上一頁返回
  deckView.querySelector('#dvHome').onclick=e=>{ e.preventDefault(); deckView.querySelector('#dvBack').click(); };
  deckList.hidden=true; deckView.hidden=false;
  if(push){ history.pushState({deck:d.name},'',`?deck=${encodeURIComponent(d.name)}`); pushedHere=true; }
  deckView.scrollIntoView({block:'start',behavior:push?'smooth':'auto'});
}
function closeDeck(push=true){
  deckView.hidden=true; deckList.hidden=false; deckView.innerHTML=''; pushedHere=false;
  if(push) history.replaceState(null,'',location.pathname);
  deckList.scrollIntoView({block:'start'});
}
addEventListener('popstate',e=>{ const n=e.state&&e.state.deck; const d=n&&(n===OTHER.name?OTHER:D.decks.find(x=>x.name===n)); d?openDeck(d,false):closeDeck(false); });
{ const n=new URLSearchParams(location.search).get('deck'), d=n&&D&&(n===OTHER.name?OTHER:D.decks.find(x=>x.name===n));
  if(d){ history.replaceState({deck:d.name},'',location.href); openDeck(d,false); } }

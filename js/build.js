// 卡池（完整卡片資料 + 跟卡牌資料庫一樣的篩選）
window.onDeckChange=()=>{ renderDeck(); updatePoolBadges(); };
const poolEl=document.getElementById('pool');
const poolGrid=pagedGrid(poolEl,c=>`<div class="pc" data-id="${c.id}" draggable="true" title="左鍵加入、右鍵移除，也可以拖到右邊的牌組">
    <img src="${c.img}" alt="${esc(c.name)}" loading="lazy" onerror="this.style.visibility='hidden'">
    <span class="in" hidden></span><button class="info" data-info="${c.id}" title="看卡片資料">i</button>
    <div class="nm">${esc(c.name)}${halfLabel(c)}</div></div>`,{root:poolEl,step:90,onGrow:()=>updatePoolBadges()});
const poolF=cardFilter(document.getElementById('poolFilter'),renderPool);
function renderPool(){
  const list=poolF.apply(POOL).flatMap(c=>c.pair&&!c.base?[c,byId[c.pair]]:[c]); // 兩張一組的卡：左右並排
  document.getElementById('poolCount').textContent=`${list.length.toLocaleString()} 張`;
  window.navList=list.map(c=>c.id);
  poolEl.scrollTop=0; poolGrid.set(list);
}
function updatePoolBadges(){
  poolEl.querySelectorAll('.pc').forEach(el=>{
    const id=+el.dataset.id, n=cur.cards[id]||0, b=el.querySelector('.in');
    b.hidden=!n; b.textContent='×'+n; el.classList.toggle('full',!!canAdd(byId[id])&&!n);
  });
}
const showInfo=id=>{ const c=byId[id]; DB?openCard(c.id):openDeckCard({id:c.id,name:c.name,category:c.category}); };
poolEl.addEventListener('click',e=>{
  const info=e.target.closest('.info'); if(info){ showInfo(+info.dataset.info); return; }
  const pc=e.target.closest('.pc'); if(pc) addCard(+pc.dataset.id);
});
poolEl.addEventListener('contextmenu',e=>{const pc=e.target.closest('.pc'); if(pc){e.preventDefault(); removeCard(+pc.dataset.id);}});

// 同名卡的其他版本（同一個角色、同樣效果，只差稀有度和插畫），依價格由低到高排
// 標準賽可用的標記（目前 H、I、J）。整副牌都是標準賽卡時，換版本只在標準賽版本裡換，不會換成只能打開放賽的舊版
const STD=new Set(window.RULES?.rules?.standard_format?.data?.marks||['H','I','J']);
const isStd=c=>STD.has(c.regulation);
const deckStd=()=>{ const ids=Object.keys(cur.cards); return ids.length>0&&ids.every(id=>!byId[id]||isStd(byId[id])); };
let printIdx=null;
function prints(c,std){
  if(!printIdx){ printIdx={}; POOL.forEach(x=>{ if(x.pair) return; (printIdx[x.name]=printIdx[x.name]||[]).push(x); }); }
  // 只換成招式、特性、效果完全一樣的版本（js/data/same.js 由 tools/build_same.py 產生）
  const grp=x=>window.CARD_SAME?.[x.base??x.id]??0, g=grp(c);
  return (printIdx[c.name]||[c]).filter(x=>grp(x)===g&&(!std||isStd(x))).map(x=>({c:x,v:cardTWD(x)?.v??0})).sort((a,b)=>a.v-b.v||a.c.id-b.c.id);
}
const priceOf=c=>cardTWD(c)?.v??0;
// 換版本：張數整個搬到另一個版本（同名卡合計張數不變，所以不會違反 4 張規則）
function swapPrint(id,toId){ if(id===toId) return; const k=cur.cards[id]||0; delete cur.cards[id]; cur.cards[toId]=(cur.cards[toId]||0)+k; }
function stepPrint(id,dir){
  const c=byId[id], me=priceOf(c), L=prints(c,deckStd());
  const t=dir<0?[...L].reverse().find(x=>x.v<me):L.find(x=>x.v>me);
  if(t){ swapPrint(id,t.c.id); changed(); toast(`${c.name}：換成 ${t.c.collector_number||''}（NT$${t.v.toLocaleString()}）`); }
}
function allPrint(dir){
  const std=deckStd();   // 換之前先判斷，換完也保持標準賽
  Object.keys(cur.cards).map(Number).forEach(id=>{ const c=byId[id]; if(!c||c.pair) return;
    const L=prints(c,std), t=dir<0?L[0]:L.at(-1); if(t) swapPrint(id,t.c.id); });
  changed(); toast((dir<0?'整副牌都換成最便宜的版本':'整副牌都換成最貴的版本')+(std?'（限標準賽可用的版本）':''));
}

// 牌組清單 + 規則檢查
// 清單顯示方式：list＝一列一種卡，grid＝縮圖（一次看完整副牌），記在 localStorage
let deckView=localStorage.getItem('deckView')||'list';
document.querySelectorAll('#dView [data-v]').forEach(b=>{ b.classList.toggle('on',b.dataset.v===deckView);
  b.onclick=()=>{ deckView=b.dataset.v; localStorage.setItem('deckView',deckView);
    document.querySelectorAll('#dView [data-v]').forEach(x=>x.classList.toggle('on',x===b)); renderDeck(); }; });
// 每列的「換便宜版 ↓ / 換高價版 ↑」：沒有更便宜（更貴）的同名卡時按鈕變灰
function verBtns(c){
  if(c.pair) return '<span></span>';
  const L=prints(c,deckStd()), me=priceOf(c), lo=L.some(x=>x.v<me), hi=L.some(x=>x.v>me);
  return `<div class="pv"><button data-lo="${c.id}" ${lo?'':'disabled'} title="換成更便宜的版本" aria-label="換成更便宜的版本">↓$</button><button data-hi="${c.id}" ${hi?'':'disabled'} title="換成更貴的版本" aria-label="換成更貴的版本">↑$</button></div>`;
}
function renderDeck(){
  const n=total(), ace=countWhere(isAce), rad=countWhere(isRadiant), basics=countWhere(isBasicMon);
  const over4=Object.entries(cur.cards).reduce((m,[id,k])=>{const c=byId[id]; if(c&&!isBasicEnergy(c)) m[c.name]=(m[c.name]||0)+k; return m;},{});
  const bad4=Object.entries(over4).filter(([,k])=>k>4).map(([nm])=>nm);
  document.getElementById('dName').value=cur.name;
  const tEl=document.getElementById('dTotal'); tEl.textContent=n; tEl.classList.toggle('ok',n===60);
  const p=document.getElementById('dProg'); p.style.width=Math.min(n/60*100,100)+'%'; p.className=n===60?'ok':n>60?'over':'';
  const rules=[[n===60,`剛好 60 張（目前 ${n} 張）`],[basics>0,`至少 1 張基礎寶可夢（目前 ${basics} 張）`],
    [!bad4.length,bad4.length?`同名卡最多 4 張（超過：${bad4.join('、')}）`:'同名卡最多 4 張（基本能量不限）'],
    [ace<=1,`ACE SPEC 最多 1 張（目前 ${ace} 張）`]];
  if(rad) rules.push([rad<=1,`光輝寶可夢最多 1 張（目前 ${rad} 張）`]);
  // 兩張一組的卡：左右數量不同只提醒（官網沒有禁止），不算違規
  Object.keys(SPLIT).forEach(id=>{ const a=cur.cards[id]||0, b=cur.cards[+id+HALF_OFS]||0, c=byId[id]; if(!c||(!a&&!b)) return;
    if(a!==b) rules.push(['warn',`${c.name}：${SPLIT[id].sides[0]} ${a} 張、${SPLIT[id].sides[1]} ${b} 張，要一${SPLIT[id].sides[0]}一${SPLIT[id].sides[1]}才能使用`]); });
  const pr=total()?deckPrice(Object.entries(cur.cards).map(([id,k])=>({id:+id,name:byId[id]?.name,n:k})),true):null, pEl=document.getElementById('dPrice');
  pEl.hidden=!pr; if(pr) pEl.innerHTML=`<span>整副牌估價</span><b>${deckPriceText(pr)}</b>
    <span class="pall"><button type="button" data-all="-1" title="每張卡都換成同名卡最便宜的版本">全換便宜版</button><button type="button" data-all="1" title="每張卡都換成同名卡最貴的版本">全換高價版</button></span>${deckStd()?'<small class="pstd">整副都是標準賽卡（H／I／J），只會換成標準賽也能用的版本</small>':''}`;
  // 規則全部通過時收成一行，騰出空間給牌組清單；有問題才逐條列出
  const probs=rules.filter(([ok])=>ok!==true);
  document.getElementById('dRules').innerHTML=probs.length?probs.map(([ok,t])=>`<li class="${ok==='warn'?'warn':'bad'}">${t}</li>`).join('')
    :`<li>符合規則（60 張、同名卡 ≤ 4、ACE SPEC ≤ 1…）</li>`;
  const rows=Object.entries(cur.cards).map(([id,k])=>({c:byId[id],k,id:+id})).filter(r=>r.c);
  const groups=['寶可夢','訓練家','能量'].map(cat=>({cat,rows:rows.filter(r=>r.c.category===cat).sort((a,b)=>subOf(a.c).localeCompare(subOf(b.c),'zh-Hant')||a.c.name.localeCompare(b.c.name,'zh-Hant'))})).filter(g=>g.rows.length);
  const dl=document.getElementById('dList'); dl.classList.toggle('grid',deckView==='grid');
  dl.innerHTML=groups.length?groups.map(g=>`<h5>${g.cat}（${g.rows.reduce((a,r)=>a+r.k,0)}）</h5>`+(deckView==='grid'
    ? `<div class="dgrid">${g.rows.map(r=>`<div class="drow dgtile" draggable="true" data-id="${r.id}" title="${esc(r.c.name)}">${r.c.img?`<img src="${r.c.img}" alt="${esc(r.c.name)}" data-info="${r.id}">`:`<div class="ph" data-info="${r.id}">${esc(r.c.name)}</div>`}
      <b class="cnt">×${r.k}</b><span class="tq"><button data-m="${r.id}" aria-label="減少">−</button><button data-p="${r.id}" aria-label="增加">＋</button></span></div>`).join('')}</div>`
    : g.rows.map(r=>`
    <div class="drow" draggable="true" data-id="${r.id}">${r.c.img?`<img src="${r.c.img}" alt="" data-info="${r.id}">`:`<div class="ph" data-info="${r.id}"></div>`}
      <div class="n" data-info="${r.id}">${esc(r.c.name)}${halfLabel(r.c)}<small>${esc(subOf(r.c))}${isAce(r.c)?' · ACE SPEC':''}${(r.c.halfNo||r.c.collector_number)?' · '+esc(r.c.halfNo||r.c.collector_number):''}${priceOf(r.c)?` · <span class="rp">NT$${priceOf(r.c).toLocaleString()}</span>`:''}</small></div>
      ${verBtns(r.c)}<div class="qty"><button data-m="${r.id}" aria-label="減少">−</button><b>${r.k}</b><button data-p="${r.id}" aria-label="增加">＋</button></div></div>`).join(''))).join('')
    :'<div class="dempty">還沒有卡片<br>點左邊的卡片加入牌組</div>';
  renderSaved();
}
document.getElementById('dList').addEventListener('click',e=>{
  const t=e.target.closest('[data-m],[data-p],[data-info],[data-lo],[data-hi]'); if(!t) return;
  if(t.dataset.lo) stepPrint(+t.dataset.lo,-1); else if(t.dataset.hi) stepPrint(+t.dataset.hi,1);
  else if(t.dataset.m) removeCard(+t.dataset.m); else if(t.dataset.p) addCard(+t.dataset.p);
  else showInfo(+t.dataset.info);
});
document.getElementById('dName').addEventListener('input',e=>{cur.name=e.target.value||'未命名牌組'; persist();});

// 儲存 / 讀取 / 刪除 / 匯出
function renderSaved(){
  const all=loadAll(), sel=document.getElementById('dSaved');
  // 「開新牌組」放在下拉選單第一項（原本的「新牌組」按鈕拿掉，避免窄畫面被擠成直排）
  sel.innerHTML=`<option value="">已儲存的牌組（${all.length}）</option><option value="new">＋ 開新的空牌組</option>`+all.map(d=>`<option value="${d.id}" ${d.id===cur.id?'selected':''}>${esc(d.name)}（${Object.values(d.cards).reduce((a,b)=>a+b,0)} 張）</option>`).join('');
}
document.getElementById('dSaved').addEventListener('change',e=>{
  if(e.target.value==='new'){ newDeck(); renderSaved(); return; }
  const d=loadAll().find(x=>String(x.id)===e.target.value); if(!d) return;
  cur=JSON.parse(JSON.stringify(d)); changed(); toast(`已讀取「${d.name}」`);
});
document.getElementById('dSave').addEventListener('click',()=>{
  const all=loadAll(); cur.updated=new Date().toISOString();
  if(!cur.id) cur.id=Date.now();
  const i=all.findIndex(x=>x.id===cur.id); if(i>=0) all[i]=JSON.parse(JSON.stringify(cur)); else all.push(JSON.parse(JSON.stringify(cur)));
  saveAll(all); persist(); renderSaved(); toast(`已儲存「${cur.name}」`);
});
function newDeck(){
  if(total()&&!confirm('開新牌組會清空目前的組牌區（已儲存的牌組不受影響），要繼續嗎？')) return;
  cur={id:null,name:'我的牌組',cards:{}}; changed(); toast('已開一副新的空牌組');
}
document.getElementById('dClear').addEventListener('click',()=>{
  if(!total()) return; if(!confirm('要清空這副牌組的所有卡片嗎？')) return; cur.cards={}; changed();
});
document.getElementById('dDelete').addEventListener('click',()=>{
  if(!cur.id){toast('這副牌組還沒儲存，不用刪除');return;}
  if(!confirm(`要刪除已儲存的「${cur.name}」嗎？`)) return;
  saveAll(loadAll().filter(x=>x.id!==cur.id)); cur.id=null; persist(); renderSaved(); toast('已刪除');
});
const expDlg=document.getElementById('expDlg');
// 匯出圖片：用 canvas 把每張卡的圖排成格子，右下角標張數，存成 PNG
// 卡圖都放在自己網站（同一個來源），canvas 不會被「污染」，才能 toDataURL／toBlob
document.getElementById('dPng').addEventListener('click',async()=>{
  const ORDER=['寶可夢','訓練家','能量'];
  const rows=Object.entries(cur.cards).map(([id,k])=>({c:byId[id],k})).filter(r=>r.c&&r.k>0)
    .sort((a,b)=>ORDER.indexOf(a.c.category)-ORDER.indexOf(b.c.category));
  if(!rows.length) return toast('牌組是空的');
  const btn=document.getElementById('dPng'); btn.disabled=true; toast('正在產生圖片…');
  const COLS=Math.min(10,Math.max(5,Math.ceil(Math.sqrt(rows.length*1.6)))), W=180, H=252, G=10, P=28, TOP=118, BOT=40;
  const cv=document.createElement('canvas'); cv.width=P*2+COLS*W+(COLS-1)*G; cv.height=TOP+Math.ceil(rows.length/COLS)*(H+G)-G+BOT+P;
  const x=cv.getContext('2d'), font=s=>`700 ${s}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;
  x.fillStyle='#14141a'; x.fillRect(0,0,cv.width,cv.height);
  x.fillStyle='#fff'; x.font=font(34); x.textBaseline='alphabetic'; x.fillText(cur.name||'我的牌組',P,P+38);
  const cnt=(cat)=>rows.filter(r=>r.c.category===cat).reduce((a,r)=>a+r.k,0);
  const pr=window.PRICES&&typeof deckPrice==='function'?deckPrice(Object.entries(cur.cards).map(([id,k])=>({id:+id,name:byId[id]?.name,n:k})),true):null;
  x.fillStyle='#a8a8b8'; x.font=font(18);
  x.fillText(`${total()} 張　寶可夢 ${cnt('寶可夢')}・訓練家 ${cnt('訓練家')}・能量 ${cnt('能量')}${pr?.twd?`　估價約 NT$${pr.twd.toLocaleString()}`:''}`,P,P+68);
  const load=src=>new Promise(r=>{ const im=new Image(); im.onload=()=>r(im); im.onerror=()=>r(null); im.src=src; });
  const imgs=await Promise.all(rows.map(r=>load(r.c.img)));
  const rr=(X,Y,w,h,rad)=>{ x.beginPath(); x.roundRect(X,Y,w,h,rad); };
  rows.forEach((r,i)=>{
    const X=P+(i%COLS)*(W+G), Y=TOP+Math.floor(i/COLS)*(H+G);
    x.save(); rr(X,Y,W,H,10); x.clip();
    if(imgs[i]) x.drawImage(imgs[i],X,Y,W,H); else { x.fillStyle='#2a2a35'; x.fillRect(X,Y,W,H); x.fillStyle='#ddd'; x.font=font(16); x.fillText(r.c.name,X+10,Y+30); }
    x.restore();
    // 張數徽章
    x.fillStyle='rgba(20,20,26,.88)'; rr(X+W-50,Y+H-42,42,34,10); x.fill();
    x.fillStyle='#fff'; x.font=font(22); x.textAlign='center'; x.fillText('×'+r.k,X+W-29,Y+H-17); x.textAlign='left';
  });
  x.fillStyle='#6c6c7c'; x.font=font(14);
  x.fillText(`卡牌圖鑑・非官方粉絲介紹頁（個人學習、非商業用途）　${new Date().toLocaleDateString('zh-TW')}`,P,cv.height-P+6);
  cv.toBlob(b=>{
    const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=`${(cur.name||'牌組').replace(/[\\/:*?"<>|]/g,'_')}.png`;
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); btn.disabled=false; toast('已匯出圖片');
  },'image/png');
});
document.getElementById('dExport').addEventListener('click',()=>{
  const rows=Object.entries(cur.cards).map(([id,k])=>({c:byId[id],k})).filter(r=>r.c);
  const txt=[`${cur.name}（${total()} 張）`,...['寶可夢','訓練家','能量'].flatMap(cat=>{
    const g=rows.filter(r=>r.c.category===cat); if(!g.length) return [];
    return ['',`【${cat}】${g.reduce((a,r)=>a+r.k,0)} 張`,...g.map(r=>`${r.k} ${r.c.name}${halfLabel(r.c)}${(r.c.halfNo||r.c.collector_number)?'  '+(r.c.halfNo||r.c.collector_number):''}${r.c.products?.[0]?'  '+r.c.products[0]:''}`)];
  })].join('\n');
  expDlg.innerHTML=`<h3 style="text-align:left;font-size:22px;margin-bottom:12px">匯出牌組</h3><textarea readonly>${esc(txt)}</textarea>
    <div class="nav2"><button id="expCopy">複製</button><button onclick="expDlg.close()">關閉</button></div>`;
  expDlg.querySelector('#expCopy').onclick=()=>{
    const ta=expDlg.querySelector('textarea'); ta.select();
    (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>toast('已複製到剪貼簿'),()=>{document.execCommand('copy');toast('已複製到剪貼簿');});
  };
  expDlg.showModal();
});


if(POOL.length){ renderPool(); renderDeck(); }
else document.getElementById('pool').innerHTML='<div class="empty">還沒有卡片資料：請先執行 tools/build_cards.py</div>';


// ===== 拖曳：卡池 → 牌組 加入；牌組 → 卡池 移除 =====
const deckBox=document.querySelector('.deckbox');
let dragFrom=null;
document.addEventListener('dragstart',e=>{
  const el=e.target.closest('.pc,.drow'); if(!el) return;
  dragFrom=el.classList.contains('pc')?'pool':'deck';
  e.dataTransfer.setData('text/plain',el.dataset.id); e.dataTransfer.effectAllowed='copyMove';
  (dragFrom==='pool'?deckBox:poolEl).classList.add('drop-ready');
});
document.addEventListener('dragend',()=>{ dragFrom=null; [deckBox,poolEl].forEach(x=>x.classList.remove('drop-ready','drop-over')); });
const dropZone=(zone,from,act)=>{
  zone.addEventListener('dragover',e=>{ if(dragFrom!==from) return; e.preventDefault(); zone.classList.add('drop-over'); });
  zone.addEventListener('dragleave',e=>{ if(!zone.contains(e.relatedTarget)) zone.classList.remove('drop-over'); });
  zone.addEventListener('drop',e=>{ if(dragFrom!==from) return; e.preventDefault(); act(+e.dataTransfer.getData('text/plain')); zone.classList.remove('drop-over'); });
};
dropZone(deckBox,'pool',id=>addCard(id));
dropZone(poolEl,'deck',id=>removeCard(id));

// ===== 牌組代碼：把牌組壓成一串文字（不經過任何伺服器），貼回來就能讀取 =====
// 格式：PK1- + base64url( 名稱長度, 名稱 UTF-8, [卡號差值 varint, 張數]..., 檢查碼 )
// DeckCode（牌組代碼編碼/解碼）搬到 main.js，組牌和線上對戰都會用到
function loadDeckCode(code){
  const d=DeckCode.decode(code);
  if(total()&&!confirm('會取代目前組牌區的內容（已儲存的牌組不受影響），要繼續嗎？')) return false;
  cur={id:null,name:d.name,cards:d.cards}; document.getElementById('dName').value=d.name; changed();
  toast(`已讀取「${d.name}」，共 ${total()} 張`+(d.miss?`（有 ${d.miss} 張卡這裡的資料庫沒有）`:''));
  playSound('add'); return true;
}
const copyText=(txt,ta)=>{ ta&&ta.select(); (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>toast('已複製到剪貼簿'),()=>{document.execCommand('copy');toast('已複製到剪貼簿');}); };
document.getElementById('dShare').addEventListener('click',()=>{
  if(!total()){ toast('牌組是空的，先加幾張卡再分享'); playSound('err'); return; }
  const code=DeckCode.encode(cur), link=location.href.split(/[?#]/)[0]+'?deck='+code;
  expDlg.innerHTML=`<h3 class="dchead">分享牌組代碼</h3>
    <p class="dcsub">「${esc(cur.name)}」・${total()} 張。把代碼或連結傳給朋友，在組牌頁按「讀取代碼」貼上就能看到同一副牌組。</p>
    <label class="dclab">牌組代碼</label><div class="dcrow"><input class="dcode" id="dcCode" readonly value="${code}"><button class="btn on" id="dcCopy" type="button">複製</button></div>
    <label class="dclab">分享連結（打開就直接載入）</label><div class="dcrow"><input class="dcode" id="dcLink" readonly value="${esc(link)}"><button class="btn" id="dcCopyL" type="button">複製</button></div>
    <button onclick="expDlg.close()">關閉</button>`;
  expDlg.querySelector('#dcCopy').onclick=()=>copyText(code,expDlg.querySelector('#dcCode'));
  expDlg.querySelector('#dcCopyL').onclick=()=>copyText(link,expDlg.querySelector('#dcLink'));
  expDlg.showModal();
});
document.getElementById('dLoad').addEventListener('click',()=>{
  expDlg.innerHTML=`<h3 class="dchead">讀取牌組代碼</h3>
    <p class="dcsub">貼上在這個網站「分享代碼」得到的代碼或連結。</p>
    <label class="dclab" for="dcIn">牌組代碼</label><input class="dcode" id="dcIn" placeholder="例如 PK1-BuaIkeS0..." autocomplete="off">
    <p class="ferr" id="dcErr" role="alert"></p>
    <div class="nav2"><button id="dcGo" type="button">載入牌組</button><button onclick="expDlg.close()" type="button">取消</button></div>
    <p class="dcnote">官方構築碼和其他網站的分享碼，牌組內容存在它們自己的伺服器上，這裡讀不到。</p>`;
  const inp=expDlg.querySelector('#dcIn'), go=expDlg.querySelector('#dcGo'), err=expDlg.querySelector('#dcErr');
  const run=()=>{ try{ if(loadDeckCode(inp.value)) expDlg.close(); }catch(e){ err.textContent=e.message; inp.classList.add('bad'); playSound('err'); } };
  go.onclick=run; inp.addEventListener('keydown',e=>{ if(e.key==='Enter') run(); }); inp.addEventListener('input',()=>{ err.textContent=''; inp.classList.remove('bad'); });
  expDlg.showModal(); inp.focus();
});
// 網址帶 ?deck= 時直接讀取
{ const q=new URLSearchParams(location.search).get('deck');
  if(q&&POOL.length){ try{ loadDeckCode(q); }catch(e){ toast(e.message); } history.replaceState(null,'',location.pathname); } }
document.getElementById('dPrice').addEventListener('click',e=>{ const b=e.target.closest('[data-all]'); if(b) allPrint(+b.dataset.all); });

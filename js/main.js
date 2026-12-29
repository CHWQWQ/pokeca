// ===== 共用：所有頁面都會載入 =====
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const D=window.DECKS;   // 只有載入 js/data/decks.js 的頁面才有
const TAG={'Core':'核心','Tech':'技術','Variant Core':'變化核心'};
const cardImg=id=>id!=null&&D&&D.cards[id]?.img;

// 3D 傾斜 + 閃卡光澤
function addTilt(card,deg=20){
  let box=null; // 進入時先記下「還沒傾斜」的位置大小，避免傾斜後的範圍回頭影響角度
  const clamp=v=>Math.min(1,Math.max(0,v));
  card.addEventListener('pointerenter',()=>{card.style.transform='';box=card.getBoundingClientRect();});
  card.addEventListener('pointermove',e=>{
    if(!box) box=card.getBoundingClientRect();
    const x=clamp((e.clientX-box.left)/box.width), y=clamp((e.clientY-box.top)/box.height);
    card.style.transform = `perspective(900px) rotateY(${(x-.5)*deg}deg) rotateX(${(.5-y)*deg}deg) scale(1.04)`;
    card.style.setProperty('--mx',x*100+'%'); card.style.setProperty('--my',y*100+'%');
  });
  card.addEventListener('pointerleave',()=>{card.style.transform='';box=null;});
  window.addEventListener('scroll',()=>{box=null;},{passive:true});
}
// 放大彈窗
const dlg = document.getElementById('dlg');
dlg.addEventListener('click',e=>{ if(e.target===dlg) dlg.close(); });


// 單卡詳細：用牌組資料裡附帶的卡片資訊
function openDeckCard(c){
  if(DB&&c.id!=null&&byId[c.id]) return openCard(c.id,c.usage!=null?`<tr><td>在此牌組</td><td>使用率 ${c.usage}% · 平均 ${c.avg} 張${c.tag?' · '+(TAG[c.tag]||c.tag):''}</td></tr>`:'');
  const raw=(c.id!=null&&D.cards[c.id])||{name:c.name,category:c.category}, info={...raw,name:String(raw.name||c.name).replace(/[<>]/g,'')}, im=info.img;
  const sk=(info.skills||[]).map(s=>`<div class="sk"><b>${esc(s.name)}</b>${s.cost?.length?` <small>（${s.cost.map(esc).join('・')}）</small>`:''}${s.damage?` <b style="float:right">${esc(s.damage)}</b>`:''}${s.effect?`<br>${esc(s.effect)}`:''}</div>`).join('');
  const row=(k,v)=>v!=null&&v!==''&&!(Array.isArray(v)&&!v.length)?`<tr><td>${k}</td><td>${esc(Array.isArray(v)?v.join('、'):v)}</td></tr>`:'';
  const wk=info.weakness?`${(info.weakness.types||[]).join('、')} ${info.weakness.value||''}`:'';
  dlg.innerHTML=`<div class="cinfo">${im?`<img src="${im}" alt="${esc(info.name)}">`:'<div class="empty">沒有圖片</div>'}
    <div><h3>${esc(info.name)}</h3>
      <table>${row('分類',[info.category,info.subcategory||info.stage].filter(Boolean).join(' · '))}${row('HP',info.hp)}${row('屬性',info.types)}${row('弱點',wk)}${row('撤退',info.retreat_cost)}${row('標記',info.regulation)}${row('卡號',info.collector_number)}${row('收錄',info.products)}
      ${c.usage!=null?row('在此牌組',`使用率 ${c.usage}% · 平均 ${c.avg} 張${c.tag?' · '+(TAG[c.tag]||c.tag):''}`):''}</table>
      ${sk||(info.skills?'':'<p>卡片詳細資料還在爬取中，之後重新產生資料就會出現。</p>')}
    </div></div><button onclick="dlg.close()">關閉</button>`;
  dlg.showModal();
}


// ===== 卡片資料：有 js/data/cards.js 就用完整卡片資料（14,701 張），沒有才退回牌組資料裡的卡 =====
const DB=window.CARDDB;
const CAT_ORDER={'寶可夢':0,'訓練家':1,'能量':2};
const clean=n=>String(n??'').replace(/[<>]/g,'');
const SUBS=['','物品卡','寶可夢道具','支援者卡','競技場卡','基本能量卡','特殊能量卡'];
// 稀有度：js/data/rarity.js（tools/fetch_rarity.py 從 TCGdex 抓，只有 H/I/J 且 TCGdex 有收錄的卡）；特典卡沒資料時當 PR
const RAR_NAMES={C:'普通',U:'非普通',R:'稀有',RR:'雙稀有（ex 等）',RRR:'三稀有',AR:'插畫稀有',SR:'超稀有',SAR:'特別插畫稀有',
  UR:'極稀有（金卡）',MUR:'超級極稀有',BWR:'黑白稀有',ACE:'ACE SPEC',S:'異色',SSR:'異色超稀有',CHR:'角色稀有',CSR:'角色超稀有',PR:'特典卡','':'沒有稀有度資料'};
const rarOf=c=>window.CARD_RARITY?.[c.base??c.id]||(/-P$/.test(c.collector_number||'')?'PR':'');
const RAR_LIST=window.CARD_RARITY?Object.keys(RAR_NAMES).filter(k=>k===''||k==='PR'||Object.values(CARD_RARITY).includes(k)).map(k=>[k,RAR_NAMES[k]]):[];
const STAGES=['','基礎','1階進化','2階進化','其他'];
const TYPES=['草','火','水','雷','超','鬥','惡','鋼','龍','妖','無'];
const typeName=t=>t==='無'?'無色':t;
const GEN={M:'超級進化 M',SV:'朱&紫 SV',S:'劍&盾 S',SM:'太陽&月亮 SM'};
const ACE=new Set((D?D.decks:[]).flatMap(d=>(d.ace_specs||[]).map(a=>clean(a.name))).filter(n=>n.length>1));
const fromRow=r=>({id:r[0],name:r[1],cat:r[2],category:r[2]===0?'寶可夢':r[2]>=5?'能量':'訓練家',subcategory:SUBS[r[2]],
  stage:STAGES[r[3]],hp:r[4],types:[...r[5]].map(typeName),flags:r[6],prize:r[7],regulation:r[8],prod:r[9],
  collector_number:r[10],products:[DB.products[r[9]][1]],img:`assets/images/cards/${r[0]}.webp`});
const POOL=DB?DB.cards.map(fromRow)
  :D?Object.entries(D.cards).map(([id,c])=>({...c,id:+id,name:clean(c.name)}))
  .sort((a,b)=>(CAT_ORDER[a.category]??9)-(CAT_ORDER[b.category]??9)||a.name.localeCompare(b.name,'zh-Hant')||a.id-b.id):[];
const byId=Object.fromEntries(POOL.map(c=>[c.id,c]));
// 兩張一組的卡：卡牌資料庫只有一筆，組牌時拆成兩張分開計數（依官網規則整理的拆卡清單）
// 另一半用 id + HALF_OFS 當作虛擬卡號；兩半同名，所以「同名 4 張」會自動合計
const HALF_OFS=1000000;
const SPLIT={
  19621:{sides:['左','右'],nos:['071/076','072/076'],kind:'stadium'},
  19622:{sides:['左','右'],nos:['073/076','074/076'],kind:'stadium'},
  19623:{sides:['左','右'],nos:['075/076','076/076'],kind:'stadium'},
  20059:{sides:['上','下'],nos:['151/103','152/103'],kind:'legend'},
};
Object.entries(SPLIT).forEach(([id,s])=>{ id=+id; const c=byId[id]; if(!c) return;
  Object.assign(c,{half:s.sides[0],halfNo:s.nos[0],pair:id+HALF_OFS});
  byId[id+HALF_OFS]={...c,id:id+HALF_OFS,base:id,half:s.sides[1],halfNo:s.nos[1],pair:id}; });
const halfLabel=c=>c&&c.half?`（${c.half}）`:'';
const splitNote=c=>{ const s=c&&SPLIT[c.base??c.id]; if(!s) return '';
  return s.kind==='stadium'
    ?`分成「左」「右」兩張（${s.nos.join('、')}）。要手牌中左右各 1 張一起放到場上，當作 1 張競技場卡；兩張都是「右」不能組合。牌組裡左右各算 1 張，兩種合計最多 4 張（最多 2 組）。`
    :`分成「上」「下」兩張（${s.nos.join('、')}），卡面寫要把手牌中的 2 張組合後放到備戰區，昏厥時對手拿 2 張獎賞卡。張數上限官網沒有寫，本站比照同名卡合計 4 張（推論）。`; };
const isBasicEnergy=c=>c.category==='能量'&&(c.subcategory==='基本能量卡'||/^基本.+能量$/.test(c.name));
const isAce=c=>!!(c.flags&2)||ACE.has(c.name);
const isRadiant=c=>c.name.startsWith('光輝');
const isBasicMon=c=>c.category==='寶可夢'&&c.stage==='基礎';
const subOf=c=>c.category==='寶可夢'?(c.stage||'寶可夢'):(c.subcategory||c.category);

// ===== 篩選列：卡牌資料庫和組牌卡池共用 =====
const CAT_TABS=[['all','全部'],['mon','寶可夢'],['tr','訓練家'],['1','物品'],['2','寶可夢道具'],['3','支援者'],['4','場地'],['en','能量']];
function cardFilter(host,onChange){
  const st={q:'',prod:'',cat:'all',types:new Set(),stage:'',hpMin:0,hpMax:999,ability:false,prize:'',regs:new Set(),rars:new Set(),sort:'new'};
  const gens={}; (DB?DB.products:[]).forEach((p,i)=>(gens[p[2]]=gens[p[2]]||[]).push([i,p]));
  const prodOpts=['M','SV','S','SM'].filter(g=>gens[g]).map(g=>`<optgroup label="${GEN[g]}"><option value="g:${g}">${GEN[g]} 全部</option>`+
    gens[g].slice().reverse().map(([i,p])=>`<option value="${i}">${esc(p[0])}　${esc(p[1])}</option>`).join('')+'</optgroup>').join('');
  host.innerHTML=`<div class="frow">
      <input class="search" data-f="q" type="search" placeholder="搜尋卡名或卡號…">
      <select data-f="prod" aria-label="卡包系列"><option value="">全部卡包系列</option>${prodOpts}</select>
      <select data-f="sort" aria-label="排序"><option value="new">新卡在前</option><option value="old">舊卡在前</option><option value="hp">HP 高到低</option>${window.PRICES?'<option value="pd">價格高到低</option><option value="pa">價格低到高</option>':''}<option value="name">卡名</option></select>
      ${RAR_LIST.length?`<select data-f="rar" data-multi aria-label="稀有度"><option value="">全部稀有度</option>${RAR_LIST.map(([k,t])=>`<option value="${k||'-'}">${k?k+'　'+t:t}</option>`).join('')}</select>`:''}
      <button class="btn" data-f="reset" type="button">清除篩選</button>
    </div>
    <div class="frow tabs">${CAT_TABS.map(([v,t])=>`<button class="btn ${v==='all'?'on':''}" data-cat="${v}" type="button">${t}</button>`).join('')}</div>
    <div class="frow mon" hidden>
      <span class="flab">屬性</span><span class="chips">${TYPES.map(t=>`<button class="tchip" data-type="${t}" type="button">${typeName(t)}</button>`).join('')}</span>
      <select data-f="stage" aria-label="進化階段"><option value="">全部階段</option><option value="1">基礎</option><option value="2">1階進化</option><option value="3">2階進化</option></select>
      <label class="flab">HP <input data-f="hpMin" type="number" min="0" max="999" value="0"> ~ <input data-f="hpMax" type="number" min="0" max="999" value="999"></label>
      <label class="chk"><input data-f="ability" type="checkbox">有特性</label>
      <select data-f="prize" aria-label="獎賞卡"><option value="">全部獎賞</option><option value="1">一般（1 獎）</option><option value="2">兩獎</option><option value="3">三獎</option></select>
    </div>
    <div class="frow"><span class="flab">標記</span><span class="chips">${'ABCDEFGHIJ'.split('').map(r=>`<label class="rchip"><input type="checkbox" data-reg="${r}">${r}</label>`).join('')}</span></div>`;
  // 卡牌資料庫右側欄：「清除篩選」移到種類那一列，和「全部」排同一行
  if(host.closest('.dbside')) host.querySelector('.frow.tabs').prepend(host.querySelector('[data-f=reset]'));
  const $=s=>host.querySelector(s); let t;
  const fire=(now)=>{clearTimeout(t); t=setTimeout(onChange,now?0:150);};
  host.addEventListener('input',e=>{
    const f=e.target.dataset.f, r=e.target.dataset.reg;
    if(r){ e.target.checked?st.regs.add(r):st.regs.delete(r); return fire(1); }
    if(!f) return;
    if(f==='rar'){ // 可複選：自己畫的清單把勾選的值放在 data-vals；手機原生選單只能單選，就用 value
      const v=e.target.dataset.vals??e.target.value; st.rars=new Set(v?v.split(',').map(x=>x==='-'?'':x):[]); return fire(1); }
    if(f==='ability') st.ability=e.target.checked;
    else if(f==='hpMin'||f==='hpMax') st[f]=e.target.value===''?(f==='hpMin'?0:999):+e.target.value;
    else st[f]=e.target.value;
    fire(f!=='q');
  });
  host.addEventListener('click',e=>{
    const b=e.target.closest('button'); if(!b) return;
    if(b.dataset.cat){ st.cat=b.dataset.cat; host.querySelectorAll('[data-cat]').forEach(x=>x.classList.toggle('on',x===b)); $('.mon').hidden=st.cat!=='mon'; fire(1); }
    else if(b.dataset.type){ const v=b.dataset.type; st.types.has(v)?st.types.delete(v):st.types.add(v); b.classList.toggle('on',st.types.has(v)); fire(1); }
    else if(b.dataset.f==='reset') api.reset();
  });
  const api={st,
    setQ(q){ st.q=q; $('[data-f=q]').value=q; onChange(); },
    reset(){ Object.assign(st,{q:'',prod:'',cat:'all',stage:'',hpMin:0,hpMax:999,ability:false,prize:'',sort:st.sort}); st.types.clear(); st.regs.clear(); st.rars.clear(); { const r=$('[data-f=rar]'); if(r){ delete r.dataset.vals; r.options[0].text='全部稀有度'; } }
      host.querySelectorAll('input[type=checkbox]').forEach(x=>x.checked=false); host.querySelectorAll('.tchip').forEach(x=>x.classList.remove('on'));
      host.querySelectorAll('[data-cat]').forEach(x=>x.classList.toggle('on',x.dataset.cat==='all')); $('.mon').hidden=true;
      ['q','prod','stage','prize','rar'].forEach(k=>{const el=$(`[data-f=${k}]`); if(el) el.value='';}); $('[data-f=hpMin]').value=0; $('[data-f=hpMax]').value=999; onChange(); },
    apply(list){
      const q=st.q.trim().toLowerCase(), g=st.prod.startsWith('g:')?st.prod.slice(2):'', p=st.prod&&!g?+st.prod:-1, mon=st.cat==='mon';
      const out=list.filter(c=>{
        if(q&&!c.name.toLowerCase().includes(q)&&c.collector_number!==q) return false;
        if(g&&DB.products[c.prod][2]!==g) return false;
        if(p>=0&&c.prod!==p) return false;
        if(st.cat!=='all'){ const k=c.cat;
          if(st.cat==='mon'?k!==0:st.cat==='tr'?!(k>=1&&k<=4):st.cat==='en'?k<5:k!==+st.cat) return false; }
        if(mon){
          if(st.types.size&&!c.types.some(x=>st.types.has(x[0]))) return false;
          if(st.stage&&STAGES[+st.stage]!==c.stage) return false;
          if(c.hp<st.hpMin||c.hp>st.hpMax) return false;
          if(st.ability&&!(c.flags&1)) return false;
          if(st.prize&&c.prize!==+st.prize) return false;
        }
        if(st.regs.size&&!st.regs.has(c.regulation)) return false;
        if(st.rars.size&&!st.rars.has(rarOf(c))) return false;
        return true;
      });
      const s=st.sort;
      // 價格排序：沒有參考價的卡一律排在最後
      const pr=c=>cardTWD(c)?.v??null;
      if(s==='pd'||s==='pa') return out.sort((a,b)=>{ const x=pr(a),y=pr(b); return (x==null)-(y==null)||(s==='pd'?y-x:x-y)||b.id-a.id; });
      return out.sort(s==='old'?(a,b)=>a.id-b.id:s==='hp'?(a,b)=>b.hp-a.hp||b.id-a.id:s==='name'?(a,b)=>a.name.localeCompare(b.name,'zh-Hant')||b.id-a.id:(a,b)=>b.id-a.id);
    }};
  return api;
}

// 大量卡片分批畫：捲到底再補下一批
function pagedGrid(el,tpl,{step=120,root=null,empty='找不到符合的卡片',onGrow}={}){
  let list=[],n=0; const more=document.createElement('div'); more.className='more';
  const io=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)) grow(); },{root,rootMargin:'800px'});
  function grow(){ if(n>=list.length) return; const part=list.slice(n,n+=step);
    more.insertAdjacentHTML('beforebegin',part.map(tpl).join('')); onGrow&&onGrow(); }
  return {set(l){ list=l; n=0; el.innerHTML=''; if(!l.length){ el.innerHTML=`<div class="empty" style="grid-column:1/-1">${empty}</div>`; return; }
    el.append(more); grow(); io.disconnect(); io.observe(more); }};
}

// 單卡完整資料（js/data/cards/*.js 依需要載入）
const DET={}, detWait={};
window.CARDDB_D=(b,d)=>{ DET[b]=d; (detWait[b]||[]).forEach(f=>f()); delete detWait[b]; };
function loadDetail(id){
  if(!DB) return Promise.resolve(null);
  const b=Math.floor(id/DB.bucket); if(DET[b]) return Promise.resolve(DET[b][id]);
  return new Promise(res=>{ const first=!detWait[b]; (detWait[b]=detWait[b]||[]).push(()=>res(DET[b]?.[id]));
    if(first){ const s=document.createElement('script'); s.src=`js/data/cards/${b}.js`; s.onerror=()=>{ (detWait[b]||[]).forEach(f=>f()); delete detWait[b]; }; document.head.append(s); } });
}
const goSearch=q=>{ if(window.dbSearch){ dlg.close(); dbSearch(q); } else location.href='cards.html?q='+encodeURIComponent(q); };
async function openCard(id,extra=''){
  const c=byId[id]; if(!c) return;
  const d=await loadDetail(c.base??id)||{};
  const row=(k,v)=>v!=null&&v!==''&&!(Array.isArray(v)&&!v.length)?`<tr><td>${k}</td><td>${esc(Array.isArray(v)?v.join('、'):v)}</td></tr>`:'';
  const tv=o=>o?`${(o.types||[]).join('、')} ${o.value||''}`.trim():'';
  const sk=(d.skills||[]).map(s=>`<div class="sk">${s.name?`<b>${esc(s.name)}</b>`:''}${s.cost?.length?` <small>（${s.cost.map(esc).join('・')}）</small>`:''}${s.damage?` <b style="float:right">${esc(s.damage)}</b>`:''}${s.effect?`${s.name?'<br>':''}${esc(s.effect)}`:''}</div>`).join('');
  const lv={}; (d.evolution||[]).forEach(e=>(lv[e.level]=lv[e.level]||[]).push(e.name));
  const evo=Object.keys(lv).length>1?`<div class="evo"><span>進化鏈</span>${Object.keys(lv).sort().map(k=>lv[k].map(n=>`<button class="${n===c.name?'on':''}" data-q="${esc(n)}">${esc(n)}</button>`).join('<i>/</i>')).join('<i>→</i>')}</div>`:'';
  const same=POOL.filter(x=>x.name===c.name).length;
  // 價格：有手動填的台版價（prices_tw.js）就顯示台版價，否則顯示日版行情換算的參考價（prices.js）
  const cp=cardTWD(c);
  const price=cp?`<tr><td>${cp.tw?'台版價':'參考價'}</td><td>${cp.tw?'':'約 '}NT$${cp.v.toLocaleString()}</td></tr>`:'';
  // 左欄：卡圖 + 進化鏈 + 同名卡 + 圖鑑說明；右欄：基本資料和招式
  dlg.innerHTML=`<div class="cinfo"><div class="cside"><img src="${c.img}" alt="${esc(c.name)}" onerror="this.outerHTML='<div class=empty>縮圖還在產生中</div>'">
      ${evo}${d.description?`<p class="desc">${esc(d.description)}</p>`:''}
      ${same>1?`<button class="btn" data-q="${esc(c.name)}">看全部同名卡（${same} 張）</button>`:''}</div>
    <div><h3>${esc(c.name)}</h3>
      <table>${row('分類',[c.category,c.cat?SUBS[c.cat]:c.stage].filter(Boolean).join(' · '))}${row('HP',c.hp||'')}${row('屬性',c.types)}
      ${c.cat===0&&c.prize>1?row('獎賞卡',`被擊倒時對手拿 ${c.prize} 張`):''}${row('弱點',tv(d.weakness))}${row('抵抗力',tv(d.resistance))}${row('撤退',d.retreat_cost)}
      ${row('標記',c.regulation)}${rarOf(c)?row('稀有度',`${rarOf(c)}（${RAR_NAMES[rarOf(c)]||''}）`):''}${row('卡號',c.collector_number)}${row('收錄',d.products||c.products)}${row('繪師',d.illustrators)}
      ${d.pokedex_no?row('圖鑑',`No.${d.pokedex_no} ${d.species||''}　${d.height_m?d.height_m+' m':''} ${d.weight_kg?d.weight_kg+' kg':''}`):''}${isAce(c)?row('規則','ACE SPEC（整副牌組只能放 1 張）'):''}${splitNote(c)?row('兩張一組',splitNote(c)):''}${price}${extra}</table>
      ${sk}
    </div></div>${cardNavHtml(id)}<button onclick="dlg.close()">關閉</button>`;
  dlg.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>goSearch(b.dataset.q));
  dlg.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>openCard(+b.dataset.go));
  dlg.scrollTop=0;
  playSound('flip');
  if(!dlg.open) dlg.showModal();
}
// 台灣行情估價（NT$）：歐洲日版行情常常比台灣便宜很多，所以另外用「卡片種類 × 使用熱度 × 標記」估一個台灣價，
// 跟日版換算價取較高者。從卡拍拍成交價（tools 填寫表裡 18 張）歸納：①一般版價格幾乎由「有沒有熱門牌組在用」決定
// （喵喵ex NT$152、沒人用的超夢ex NT$5）②高稀有版（SAR 等）台灣價跟日版行情接近 ③快退標（H）、牌組附的重印卡便宜。
// TW_BASE：熱度普通時各種卡的價格；熱度來自 js/data/usage.js（tools/build_usage.py 產生）
const TW_BASE={megaEx:180, ex:110, v:40, ace:180, supporter:70, item:30, special:28, basic:3, mon:9};
const TW_REG={J:1.2, I:1, H:0.3};          // 其他更舊的標記（已經不能在標準賽用）×0.2
// 熱度倍率＝min＋max×(1−e^(−熱度÷k))：熱度 0→約 0.04 倍、5→0.5、10→0.8、20 以上→1.0～1.2（飽和，不會無限漲）
const TW_K={min:0.04, max:1.2, k:10};
const TW_DECK=0.3;   // 牌組／組合附的重印卡（初階牌組、戰術牌組…），供應量大，比較便宜；ACE SPEC 例外（不公印章挑戰牌組版仍要 NT$226）
const TW_SECRET=2;   // 卡號超過系列總數的高稀有版（SR／SAR／UR…），至少是一般版的 2 倍
const TW_PRINT=3;    // 一般版重印超過 3 次的卡 ×√(3÷次數)：吉雉雞ex 重印 8 次，很多人用卻只要 NT$14
// 卡圖有女角的卡比較搶手：卡名含這些人物（女性訓練家的支援者卡、「莉莉艾的」這類訓練家寶可夢）估價再 ×TW_GIRL。
// 資料裡沒有「卡圖畫了誰」，只能靠卡名判斷；SAR 等卡名看不出女角的卡，請用台版價填寫表補。名單可自行增減。
// ACE SPEC（每副牌只能放 1 張，大家都要找）：保值，快退標也只打 8 折；價格＝min＋max×(1−e^(−熱度÷10))
// 依卡拍拍：不公印章（熱度 42）NT$226、貴重手推車（熱度 4、H 標）NT$104
const TW_ACE={min:80, max:150, H:0.8};
const TW_GIRL=1.3;
const GIRLS=['莉莉艾','瑪俐','奇樹','竹蘭','莉佳','小霞','小光','白露','水蓮','阿塞蘿拉','阿蜜','艾莉絲','琉琪亞','枇琶','越橘','紫竽',
  '朵拉塞娜','鳴依','巴貝娜','荷蓮娜','小南','火箭隊的雅典娜','馥好','瑪琪艾兒','寶可夢中心的姐姐','女服務生','野餐女孩'];
const isGirl=n=>GIRLS.some(g=>n.includes(g));
function twFloor(c){
  if(!c) return 0; const n=c.name||'', B=TW_BASE;
  // 牌組頁的卡片資料沒有 cat 數字，從「寶可夢／支援者卡…」文字換算
  const cat=c.cat??(c.category==='寶可夢'?0:Math.max(1,SUBS.indexOf(c.subcategory)));
  const base=cat===0?(/ex$/i.test(n)?(/^(<.*?>)?超級/.test(n)?B.megaEx:B.ex):/(V|VSTAR|VMAX)$/.test(n)?B.v:B.mon)
    :isAce(c)?B.ace:cat===3?B.supporter:cat===5?B.basic:cat===6?B.special:B.item;
  const heat=window.CARD_USE?.[n.replace(/[<>【】]/g,'')]||0;   // 0（沒人用）～ 約 90（每副都放）
  if(cat!==0&&isAce(c)) return (TW_ACE.min+TW_ACE.max*(1-Math.exp(-heat/TW_K.k)))*(c.regulation==='H'?TW_ACE.H:TW_REG[c.regulation]?1:0.3);
  const prod=(DB&&c.prod!=null?DB.products[c.prod]?.[1]:c.products?.[0])||'';
  const [no,of]=String(c.collector_number||'').split('/').map(Number);
  return base*(TW_K.min+TW_K.max*(1-Math.exp(-heat/TW_K.k)))*(TW_REG[c.regulation]??0.2)*(isGirl(n)?TW_GIRL:1)
    *(/牌組|組合|BOX|Camp|Journey/i.test(prod)&&!isAce(c)?TW_DECK:1)*(no>of?TW_SECRET:1)
    *Math.min(1,Math.sqrt(TW_PRINT/(window.CARD_PRINTS?.[n.replace(/[<>【】]/g,'')]||1)));
}
// 單張卡的台幣價，依序找：這張的台版價（手動填，直接採用）→ 這張的歐元行情 × 匯率
// → 同名卡的台版價 → 同名卡最便宜的歐元行情；最後再跟台灣行情底價取較高者
function cardTWD(c){
  const P=window.PRICES; if(!P||!c) return null;
  const k=String(c.name??'').replace(/[<>【】]/g,''), R=P.meta.twd_rate;
  const tw=P.tw?.[c.id]??P.tw?.[c.base]; if(tw) return {v:tw, tw:true};
  const eur=P.p[c.id]??P.p[c.base], est=eur?eur*R:P.twn?.[k]??(P.n?.[k]?P.n[k]*R:0);
  const v=Math.round(Math.max(est,twFloor(c))); return v?{v, tw:false}:null;
}
// 整副牌估價：每張卡用「同名卡最便宜的版本」計算（同名卡有台版價就用台版價），再套台灣行情底價
// exact=true（組牌頁）：照牌組裡實際放的版本算，讓「換便宜版／高價版」看得出差別
function deckPrice(list,exact){
  const P=window.PRICES; if(!P) return null; let twd=0, miss=0;
  list.forEach(({id,name,n})=>{
    if(exact&&byId[id]){ const v=cardTWD(byId[id])?.v; if(v) twd+=v*n; else miss+=n; return; }
    const k=String(name??'').replace(/[<>【】]/g,'');
    const c=byId[id]||POOL.find(x=>x.name===name)||POOL.find(x=>x.name.replace(/[<>【】]/g,'')===k);
    const eur=P.n?.[k]??P.p[id], est=P.twn?.[k]??P.tw?.[id]??(eur?eur*P.meta.twd_rate:0);
    const v=P.twn?.[k]??P.tw?.[id]??Math.max(est,twFloor(c));
    if(v) twd+=v*n; else miss+=n; });
  return {twd:Math.round(twd), miss};
}
const deckPriceText=r=>r?`約 NT$${r.twd.toLocaleString()}${r.miss?`（${r.miss} 張查無價格，未計入）`:''}`:'';
// 上一張 / 下一張：照目前篩選出來的順序（window.navList 由各頁設定）
function cardNavHtml(id){
  const L=window.navList||[], i=L.indexOf(id); if(i<0||L.length<2) return '';
  const btn=(j,cls,label)=>{ const c=j>=0&&j<L.length&&byId[L[j]]; return c?`<button class="cnav ${cls}" data-go="${c.id}" type="button">
      <img src="${c.img}" alt="" onerror="this.style.visibility='hidden'"><span><small>${label}</small>${esc(c.name)}</span></button>`:'<span></span>'; };
  return `<div class="cnavs">${btn(i-1,'prev','‹ 上一張')}<span class="cpos">${i+1} / ${L.length.toLocaleString()}</span>${btn(i+1,'next','下一張 ›')}</div>`;
}
document.addEventListener('keydown',e=>{
  if(!dlg.open||!/^Arrow(Left|Right)$/.test(e.key)||e.target.closest?.('input,textarea,select')) return;
  const b=dlg.querySelector(e.key==='ArrowLeft'?'.cnav.prev':'.cnav.next'); if(b){ e.preventDefault(); b.click(); }
});

// 牌組代碼：PK1- + base64url（牌組名、卡號差值 varint、張數、檢查碼）
const DeckCode={
  encode(deck){
    const name=[...new TextEncoder().encode(deck.name||'')].slice(0,60), b=[name.length,...name];
    let prev=0;
    Object.entries(deck.cards).map(([id,n])=>[+id,n]).filter(([id,n])=>n>0).sort((a,b)=>a[0]-b[0]).forEach(([id,n])=>{
      let v=id-prev; prev=id; do{ let x=v&127; v>>=7; b.push(v?x|128:x); }while(v); b.push(n); });
    b.push(b.reduce((a,x)=>(a+x)&255,0));
    return 'PK1-'+btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  },
  decode(code){
    const m=String(code).trim().match(/PK1-([A-Za-z0-9_-]+)/); if(!m) throw new Error('看不出是這個網站的牌組代碼（應該是 PK1- 開頭）');
    let b; try{ b=[...atob(m[1].replace(/-/g,'+').replace(/_/g,'/'))].map(c=>c.charCodeAt(0)); }catch(e){ throw new Error('代碼不完整，可能少複製了幾個字'); }
    const sum=b.pop(); if(b.reduce((a,x)=>(a+x)&255,0)!==sum) throw new Error('代碼不完整，可能少複製了幾個字');
    let i=0; const nl=b[i++], name=new TextDecoder().decode(new Uint8Array(b.slice(i,i+nl))); i+=nl;
    const cards={}; let prev=0, miss=0;
    while(i<b.length){ let v=0,s=0,x; do{ x=b[i++]; v|=(x&127)<<s; s+=7; }while(x&128&&i<b.length); const id=prev+v; prev=id; const n=b[i++];
      if(!n||n>60) throw new Error('代碼內容有誤'); if(byId[id]) cards[id]=n; else miss+=n; }
    return {name:name||'讀取的牌組',cards,miss};
  },
};

const LS='pokeca.decks', LSC='pokeca.current';
let cur={id:null,name:'我的牌組',cards:{}};
try{const c=JSON.parse(localStorage.getItem(LSC)); if(c&&c.cards) cur=c;}catch(e){}
const loadAll=()=>{try{return JSON.parse(localStorage.getItem(LS))||[];}catch(e){return [];}};
const saveAll=a=>localStorage.setItem(LS,JSON.stringify(a));
const persist=()=>localStorage.setItem(LSC,JSON.stringify(cur));
const total=()=>Object.values(cur.cards).reduce((a,b)=>a+b,0);
const countWhere=f=>Object.entries(cur.cards).reduce((a,[id,n])=>a+(byId[id]&&f(byId[id])?n:0),0);
const nameCount=name=>countWhere(c=>c.name===name);

const toastEl=document.getElementById('toast'); let toastT;
function toast(msg){toastEl.textContent=msg;toastEl.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>toastEl.classList.remove('show'),2200);}

function canAdd(c){
  if(total()>=60) return '牌組已經 60 張了';
  if(!isBasicEnergy(c)&&nameCount(c.name)>=4) return `「${c.name}」同名卡最多 4 張`;
  if(isAce(c)&&countWhere(isAce)>=1) return 'ACE SPEC 整副牌組只能放 1 張';
  if(isRadiant(c)&&countWhere(isRadiant)>=1) return '光輝寶可夢整副牌組只能放 1 張';
  return '';
}
function addCard(id,silent){
  const c=byId[id]; if(!c) return false;
  const why=canAdd(c); if(why){ if(!silent){ toast(why); playSound('err'); } return false; }
  cur.cards[id]=(cur.cards[id]||0)+1; if(!silent){ changed(); playSound('add'); } return true;
}
function removeCard(id){ if(!cur.cards[id]) return; if(--cur.cards[id]<=0) delete cur.cards[id]; changed(); playSound('remove'); }
function changed(){ persist(); if(window.onDeckChange) onDeckChange(); }


// 從環境牌組帶入核心卡：存好之後跳到組牌頁
function buildFromMeta(d){
  if(total()&&!confirm('會取代目前組牌區的內容（已儲存的牌組不受影響），要繼續嗎？')) return;
  cur={id:null,name:`${d.name}（我的版本）`,cards:{}};
  d.cards.filter(c=>c.tag==='Core'&&c.id!=null&&byId[c.id]).sort((a,b)=>b.usage-a.usage)
    .forEach(c=>{for(let i=0;i<Math.max(1,Math.round(c.avg));i++) addCard(byId[c.id].pair&&i%2?byId[c.id].pair:c.id,true);});
  persist();
  sessionStorage.setItem('pokeca.toast',`已帶入 ${total()} 張核心卡，再自己補到 60 張`);
  location.href='build.html';
}

// 側欄按鈕
const randBtn=document.getElementById('rand');
randBtn.onclick=()=>{ if(POOL.length){ const c=POOL[Math.floor(Math.random()*POOL.length)]; DB?openCard(c.id):openDeckCard({id:c.id,name:c.name,category:c.category}); } else location.href='index.html'; };
document.getElementById('toTop').addEventListener('click',()=>scrollTo({top:0,behavior:'smooth'}));

// 換頁後顯示上一頁留下的提示
{ const m=sessionStorage.getItem('pokeca.toast'); if(m){ sessionStorage.removeItem('pokeca.toast'); setTimeout(()=>toast(m),300); } }

// ===== 進入頁面時，區塊和圖案依序浮出；往下捲時再浮出下面的 =====
(function(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SEL='.rstyle,.recrow,.rcard,.toc,.topbar,.site-foot .foot-grid>*,.cform,.rec,.hero-text,.hero-fan .fc,.stat,.panel,.feat,.pack,.nav a,.side-btns,.logo,.mat .zone,.mat .mc,.zinfo,.steps li,.turn>div,.mixlist>div,.offlink';
  function start(){
    const els=[...document.querySelectorAll(SEL)].filter(el=>!el.classList.contains('rv'));
    els.forEach(el=>el.classList.add('rv'));
    let k=0; const io=new IntersectionObserver(es=>{
      const vis=es.filter(e=>e.isIntersecting); vis.forEach((e,i)=>{ e.target.style.transitionDelay=Math.min(i,10)*70+'ms'; e.target.classList.add('in'); io.unobserve(e.target);
        setTimeout(()=>{e.target.style.transitionDelay='';},1400); });
    },{rootMargin:'0px 0px -6% 0px'});
    els.forEach(el=>io.observe(el));
  }
  const go=()=>document.body.classList.contains('ready')?start():new MutationObserver((m,o)=>{ if(document.body.classList.contains('ready')){ o.disconnect(); start(); } }).observe(document.body,{attributes:true,attributeFilter:['class']});
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):go();
})();

// ===== 漢堡按鈕：電腦版把側欄收成只剩圖示（會記住），手機版展開/收起選單 =====
{ const btn=document.getElementById('menuBtn');
  if(btn){
    const LS_MINI='pokeca.sideMini', wide=matchMedia('(min-width:768px)');
    document.querySelectorAll('#nav a').forEach(a=>a.title=a.textContent.trim());
    const setMini=mini=>{ document.body.classList.toggle('side-mini',mini); localStorage.setItem(LS_MINI,mini?'1':'0');
      if(wide.matches){ btn.setAttribute('aria-expanded',!mini); btn.setAttribute('aria-label',mini?'展開側欄':'收起側欄'); } };
    if(localStorage.getItem(LS_MINI)==='1'){ document.body.classList.add('side-mini','no-anim'); requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove('no-anim'))); }
    if(wide.matches){ const m=document.body.classList.contains('side-mini'); btn.setAttribute('aria-expanded',!m); btn.setAttribute('aria-label',m?'展開側欄':'收起側欄'); }
    const set=open=>{ document.body.classList.toggle('menu-open',open); btn.setAttribute('aria-expanded',open); btn.setAttribute('aria-label',open?'關閉選單':'開啟選單'); };
    btn.addEventListener('click',()=>{ if(wide.matches) setMini(!document.body.classList.contains('side-mini')); else set(!document.body.classList.contains('menu-open')); });
    document.getElementById('nav').addEventListener('click',e=>{ if(e.target.closest('a')) set(false); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape') set(false); });
    matchMedia('(min-width:768px)').addEventListener('change',e=>{ if(e.matches) set(false); });
  } }

// ===== 連到「目前這一頁」的連結（側欄、頁尾、首頁的 logo）不再重新載入：拿掉 href，標成目前頁面 =====
{ const norm=u=>u.pathname.replace(/\/$/,'/index.html');
  const self=a=>{ const u=new URL(a.href,location.href); return u.origin===location.origin&&norm(u)===norm(location)&&!u.hash&&(!u.search||u.search===location.search); };
  document.querySelectorAll('a[href]').forEach(a=>{ if(self(a)){ a.removeAttribute('href'); a.setAttribute('aria-current','page'); a.classList.add('self'); } });
  // 之後才用 JS 產生的連結：點了也不動作
  document.addEventListener('click',e=>{ const a=e.target.closest('a[href]'); if(a&&self(a)) e.preventDefault(); },true); }

// ===== 換頁動畫：點站內連結時，從點擊位置擴散出一層遮罩蓋住畫面，下一頁再淡出 =====
(function(){
  const unPfx=()=>document.documentElement.classList.remove('pfx'); // 拿掉 <head> 先蓋的那層
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return unPfx();
  const fx=document.createElement('div'); fx.id='pagefx'; fx.setAttribute('aria-hidden','true');
  fx.innerHTML='<img src="assets/images/logo.png" alt="">';
  document.body.appendChild(fx);
  // 從站內點過來的、或按重新整理的：一進頁面先蓋著，再淡出
  sessionStorage.setItem('pokeca.introSeen','1'); // 先打開別頁再回首頁，也算打開過網站
  const reloaded=performance.getEntriesByType('navigation')[0]?.type==='reload';
  if(sessionStorage.getItem('pokeca.pagefx')||reloaded){
    sessionStorage.removeItem('pokeca.pagefx');
    fx.className='cover'; unPfx();
    requestAnimationFrame(()=>requestAnimationFrame(()=>fx.className='out'));
    setTimeout(()=>{ if(fx.className==='out') fx.className=''; },700);
  }
  unPfx();
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');
    if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return;
    if(a.target&&a.target!=='_self'||a.hasAttribute('download')) return;
    const url=new URL(a.href,location.href);
    if(url.origin!==location.origin||!/\.html$|\/$/.test(url.pathname)) return;
    if(url.pathname===location.pathname&&url.search===location.search) return; // 同一頁的錨點不做
    e.preventDefault();
    fx.style.setProperty('--x',e.clientX+'px'); fx.style.setProperty('--y',e.clientY+'px');
    fx.className='in';
    sessionStorage.setItem('pokeca.pagefx','1');
    if(typeof playSound==='function') playSound('whoosh');
    setTimeout(()=>{ location.href=url.href; },420);
  });
  // 按上一頁回來時（瀏覽器直接還原舊畫面），把遮罩拿掉
  addEventListener('pageshow',e=>{ if(e.persisted){ fx.className=''; sessionStorage.removeItem('pokeca.pagefx'); } });
})();

// ===== 音效與背景音樂（Web Audio 即時合成，不用音檔，旋律是自己寫的原創小曲；側欄可分別開關） =====
const LS_SOUND='pokeca.sound', LS_MUSIC='pokeca.music';
let audioCtx=null, sfxBus=null, lastSfx=0;
let soundOn=localStorage.getItem(LS_SOUND)!=='0', musicOn=localStorage.getItem(LS_MUSIC)!=='0';
function actx(){
  if(!audioCtx){
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    sfxBus=audioCtx.createGain(); sfxBus.gain.value=.9; sfxBus.connect(audioCtx.destination);
  }
  if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
  return audioCtx;
}
function tone(f1,f2,dur,type,vol=.18,delay=0){
  const c=actx(), t=c.currentTime+delay, o=c.createOscillator(), g=c.createGain();
  o.type=type; o.frequency.setValueAtTime(f1,t); o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+dur+.08);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t+dur+.1);
}
function noise(dur,vol,freq,delay=0){
  const c=actx(), t=c.currentTime+delay, len=Math.ceil(c.sampleRate*dur), buf=c.createBuffer(1,len,c.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
  const s=c.createBufferSource(), f=c.createBiquadFilter(), g=c.createGain();
  s.buffer=buf; f.type='bandpass'; f.frequency.setValueAtTime(freq,t); f.frequency.exponentialRampToValueAtTime(freq*3,t+dur); f.Q.value=.8;
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  s.connect(f).connect(g).connect(sfxBus); s.start(t);
}
function playSound(kind='flip'){
  if(!soundOn) return;
  lastSfx=performance.now();
  try{
    switch(kind){
      case 'tap':    tone(900,700,.03,'sine',.07); break;                                   // 一般按鈕
      case 'tab':    tone(700,1050,.05,'triangle',.09); break;                              // 切換分頁、篩選
      case 'open':   tone(440,660,.07,'triangle',.11); tone(660,990,.08,'triangle',.09,.06); break; // 開視窗
      case 'close':  tone(660,440,.08,'triangle',.08); break;                               // 關視窗
      case 'whoosh': noise(.35,.12,500); break;                                             // 換頁
      case 'ok':     tone(523,784,.1,'triangle',.14); tone(784,1047,.16,'triangle',.12,.09); break;
      case 'err':    tone(220,160,.18,'square',.08); break;
      default: { const P={flip:[520,880,.09,'triangle'],add:[660,990,.08,'sine'],remove:[440,260,.1,'sine']}[kind]||[600,900,.1,'sine'];
        tone(P[0],P[1],P[2],P[3]); }
    }
  }catch(e){}
}
// 沒有自己音效的按鈕、連結，按下去給一個輕輕的「喀」；已經有專屬音效的就不重複
document.addEventListener('click',e=>{
  const el=e.target.closest('button,.btn,a[href],summary,[role="tab"]'); if(!el||el.id==='soundBtn'||el.id==='musicBtn') return;
  const t0=performance.now();
  setTimeout(()=>{ if(lastSfx<t0) playSound(el.closest('.ctabs,.toc,.rtabs,[role="tablist"],.chips')?'tab':'tap'); },0);
},true);
document.addEventListener('close',e=>{ if(e.target.tagName==='DIALOG') playSound('close'); },true);

// ----- 背景音樂：F 大調、88 BPM 的輕快小曲，16 小節循環（鋪底和弦＋撥弦琶音＋貝斯＋輕鼓） -----
const BGM=(()=>{
  const BPM=88, STEP=60/BPM/4, BARS=16;           // 16 分音符一格，一小節 16 格
  const N=n=>440*Math.pow(2,(n-69)/12);
  // 和弦（MIDI 音高）：Fmaj7 Am7 B♭maj7 C、Dm7 Gm7 B♭maj7 Csus4→C
  const CH=[[53,57,60,64],[57,60,64,67],[58,62,65,69],[48,55,60,64],[50,53,57,60],[55,58,62,65],[58,62,65,69],[48,53,55,60]];
  // 旋律（每小節 8 個八分音符，0 = 休止），自己編的
  const MEL=[
    [72,0,69,72,74,0,72,0],[76,0,74,72,69,0,0,0],[74,0,72,70,69,0,65,0],[67,0,0,0,64,0,67,0],
    [69,0,72,0,74,72,69,0],[70,0,74,0,77,0,74,0],[72,0,70,69,70,0,72,0],[72,0,0,0,0,0,0,0],
    [77,0,76,74,72,0,74,0],[76,0,72,0,69,0,72,0],[74,0,77,0,74,72,70,0],[67,0,69,70,72,0,0,0],
    [74,0,72,69,65,0,69,0],[70,0,69,67,65,0,67,0],[69,0,70,72,74,0,76,0],[77,0,0,0,0,0,0,0]];
  let c, master, step=0, next=0, timer=null, playing=false, verb;
  function voice(type,f,t,dur,vol,cut){
    const o=c.createOscillator(), g=c.createGain(), fl=c.createBiquadFilter();
    o.type=type; o.frequency.value=f; fl.type='lowpass'; fl.frequency.value=cut;
    g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(vol,t+Math.min(.02,dur/4)); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(fl).connect(g); g.connect(master); if(verb) g.connect(verb); o.start(t); o.stop(t+dur+.05);
  }
  function kick(t){ const o=c.createOscillator(), g=c.createGain(); o.frequency.setValueAtTime(120,t); o.frequency.exponentialRampToValueAtTime(45,t+.12);
    g.gain.setValueAtTime(.5,t); g.gain.exponentialRampToValueAtTime(.0001,t+.18); o.connect(g).connect(master); o.start(t); o.stop(t+.2); }
  function hat(t,v){ const len=Math.ceil(c.sampleRate*.04), b=c.createBuffer(1,len,c.sampleRate), d=b.getChannelData(0); for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const s=c.createBufferSource(), f=c.createBiquadFilter(), g=c.createGain(); s.buffer=b; f.type='highpass'; f.frequency.value=7000; g.gain.value=v; s.connect(f).connect(g).connect(master); s.start(t); }
  function schedule(i,t){
    const bar=Math.floor(i/16)%BARS, s=i%16, ch=CH[bar%8];
    if(s===0){ ch.forEach(n=>voice('triangle',N(n),t,STEP*16*.98,.045,1400)); voice('sine',N(ch[0]-12),t,STEP*7,.16,400); }
    if(s===8) voice('sine',N(ch[0]-12+(bar%2?7:0)),t,STEP*7,.13,400);
    if(s%2===0){ const arp=[0,2,1,3,2,1,3,2][s/2]; voice('sine',N(ch[arp]+12),t,STEP*1.6,.035,3000); }
    if(s%2===0){ const m=MEL[bar][s/2]; if(m) voice('square',N(m),t,STEP*(MEL[bar][s/2+1]===0?3.2:1.8),.03,2200); }
    if(bar>=2){ if(s===0||s===8) kick(t); if(s%4===2) hat(t,.05); }
  }
  function tick(){ while(next<c.currentTime+.15){ schedule(step,next); step++; next+=STEP; } }
  function start(){
    if(playing) return; c=actx(); playing=true;
    // 換頁接續：上一頁離開時記下「正在播哪一格＋當時時間」，這頁把載入花掉的時間也算進去，從應該播到的那一拍直接接上
    let pos=null; try{ pos=JSON.parse(sessionStorage.getItem('pokeca.bgmPos')); }catch(e){}
    const resume=pos&&Date.now()-pos.t<8000;
    master=c.createGain(); master.gain.setValueAtTime(.0001,c.currentTime); master.gain.exponentialRampToValueAtTime(.55,c.currentTime+(resume?.3:2));
    // 簡單的回音，讓聲音比較柔
    const dl=c.createDelay(), fb=c.createGain(), wet=c.createGain(); dl.delayTime.value=STEP*3; fb.gain.value=.28; wet.gain.value=.25;
    verb=c.createGain(); verb.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(master);
    master.connect(c.destination);
    next=c.currentTime+.05; step=0;
    if(pos){
      const at=pos.s+(resume?(Date.now()-pos.t)/1000/STEP:0)+.05/STEP;   // 現在這一刻應該在第幾格（可以有小數）
      step=Math.ceil(at); next+=(step-at)*STEP; step%=BARS*16;
      const s=step%16;
      if(s){ const ch=CH[Math.floor(step/16)%8], left=STEP*(16-s);       // 從小節中間接上：補上這小節剩下的和弦鋪底
        ch.forEach(n=>voice('triangle',N(n),next,left*.98,.045,1400)); voice('sine',N(ch[0]-12),next,Math.min(left,STEP*7),.16,400); }
    }
    tick(); timer=setInterval(tick,25);
  }
  const savePos=()=>{ if(playing) sessionStorage.setItem('pokeca.bgmPos',JSON.stringify({s:step-(next-c.currentTime)/STEP,t:Date.now()})); };
  function stop(){
    if(!playing) return; playing=false; clearInterval(timer);
    const m=master, t=c.currentTime; m.gain.cancelScheduledValues(t); m.gain.setValueAtTime(m.gain.value,t); m.gain.exponentialRampToValueAtTime(.0001,t+.6);
    setTimeout(()=>m.disconnect(),700);
  }
  addEventListener('pagehide',savePos);
  document.addEventListener('visibilitychange',()=>{ if(!audioCtx) return; document.hidden?audioCtx.suspend():audioCtx.resume(); });
  return {start,stop,get playing(){return playing;}};
})();
// 瀏覽器規定要使用者先點一下才能出聲：音樂開著的話，第一次點擊或按鍵時開始
// 對戰頁有自己的對戰音樂（js/battle-sound.js），那一頁不放全站音樂、也不加音樂按鈕，免得兩首疊在一起
const OWN_BGM=!!document.getElementById('bVol');
{ const kick=()=>{ if(musicOn&&!OWN_BGM) BGM.start(); };
  ['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,kick,{once:true,capture:true}));
  try{ const c=new (window.AudioContext||window.webkitAudioContext)(); if(c.state==='running'&&musicOn&&!OWN_BGM){ c.close(); BGM.start(); } else c.close(); }catch(e){} }

// 側欄按鈕：音效、音樂
{ const sb=document.getElementById('soundBtn');
  let mb=document.getElementById('musicBtn');
  if(sb&&!mb&&!OWN_BGM){ mb=document.createElement('button'); mb.id='musicBtn'; mb.type='button';
    mb.innerHTML='<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
    sb.after(mb); sb.parentElement.classList.add('has-music'); }
  const paint=()=>{
    if(sb){ sb.classList.toggle('on',soundOn); sb.setAttribute('aria-pressed',soundOn); sb.title=sb.ariaLabel=`音效：${soundOn?'開':'關'}`; }
    if(mb){ mb.classList.toggle('on',musicOn); mb.setAttribute('aria-pressed',musicOn); mb.title=mb.ariaLabel=`背景音樂：${musicOn?'開':'關'}`; }
  };
  sb?.addEventListener('click',()=>{ soundOn=!soundOn; localStorage.setItem(LS_SOUND,soundOn?'1':'0'); paint(); playSound('ok'); toast(`音效已${soundOn?'開啟':'關閉'}`); });
  mb?.addEventListener('click',()=>{ musicOn=!musicOn; localStorage.setItem(LS_MUSIC,musicOn?'1':'0'); paint(); musicOn?BGM.start():BGM.stop(); toast(`背景音樂已${musicOn?'開啟':'關閉'}`); });
  paint(); }

// 有聲音的影片（加上 data-pause-bgm）播放時，背景音樂先淡出；暫停或播完，音樂還開著就接回來
document.querySelectorAll('video[data-pause-bgm]').forEach(v=>{
  v.addEventListener('play',()=>BGM.stop());
  const back=()=>{ if(musicOn&&!OWN_BGM&&![...document.querySelectorAll('video[data-pause-bgm]')].some(x=>!x.paused)) BGM.start(); };
  v.addEventListener('pause',back); v.addEventListener('ended',back);
});

// ===== 回到頂部浮動按鈕：捲超過 400px 才出現 =====
{ const fab=document.createElement('button');
  fab.className='fab-top'; fab.type='button'; fab.setAttribute('aria-label','回到頂部'); fab.innerHTML='<svg class="i"><use href="#i-up"/></svg>';
  fab.onclick=()=>scrollTo({top:0,behavior:'smooth'}); document.body.append(fab);
  const onScroll=()=>fab.classList.toggle('show',scrollY>400); addEventListener('scroll',onScroll,{passive:true}); onScroll(); }

// ===== 圓角下拉清單：瀏覽器原生的選項清單改不了外框，所以點選單時改開自己畫的清單 =====
// 選單框本身還是原本的 <select>（值、表單送出、篩選事件都照舊）；手機保留原生選擇器比較好按
if(matchMedia('(pointer:fine)').matches){
  let menu=null, owner=null;
  const close=()=>{ if(menu){ menu.remove(); menu=null; owner&&owner.focus(); owner=null; } };
  const pick=(sel,v)=>{ if(sel.value!==v){ sel.value=v; sel.dispatchEvent(new Event('input',{bubbles:true})); sel.dispatchEvent(new Event('change',{bubbles:true})); } close(); };
  function open(sel){
    close(); owner=sel;
    menu=document.createElement('div'); menu.className='fmenu'; menu.setAttribute('role','listbox');
    // data-multi 的選單（稀有度）：每項前面有勾選框，可以勾很多個，點了不會關掉
    const multi=sel.dataset.multi!=null, vals=new Set((sel.dataset.vals||'').split(',').filter(Boolean));
    if(multi){ menu.classList.add('fmulti'); menu.setAttribute('aria-multiselectable','true'); }
    // 每次打開都依目前的 <option> 重畫，選項是動態產生的（例如已存牌組）也不用另外同步
    [...sel.children].forEach(n=>{
      const add=(o,inGroup)=>{ const b=document.createElement('button'); b.type='button'; b.role='option'; b.textContent=o.text; b.dataset.v=o.value;
        if(inGroup) b.classList.add('in'); if(o.disabled) b.disabled=true; if(multi?(o.value?vals.has(o.value):!vals.size):o.selected) b.classList.add('on'); if(multi) b.setAttribute('aria-selected',b.classList.contains('on')); menu.append(b); };
      if(n.tagName==='OPTGROUP'){ const h=document.createElement('div'); h.className='fgrp'; h.textContent=n.label; menu.append(h); [...n.children].forEach(o=>add(o,1)); }
      else add(n);
    });
    (sel.closest('dialog')||document.body).append(menu);
    const r=sel.getBoundingClientRect(), below=innerHeight-r.bottom-12, above=r.top-12, up=below<220&&above>below;
    Object.assign(menu.style,{left:r.left+'px',minWidth:r.width+'px',maxHeight:Math.min(360,up?above:below)+'px'});
    if(up) menu.style.bottom=(innerHeight-r.top+6)+'px'; else menu.style.top=(r.bottom+6)+'px';
    const cur=menu.querySelector('.on')||menu.querySelector('button:not(:disabled)');
    if(cur){ cur.scrollIntoView({block:'nearest'}); cur.focus({preventScroll:true}); }
    menu.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return;
      if(!multi) return pick(sel,b.dataset.v);
      const v=b.dataset.v; if(!v) vals.clear(); else vals.has(v)?vals.delete(v):vals.add(v);
      sel.dataset.vals=[...vals].join(','); sel.value='';
      sel.options[0].text=vals.size?'稀有度：'+[...vals].map(x=>x==='-'?'其他':x).join('、'):'全部稀有度';
      menu.querySelectorAll('button').forEach(x=>{ const on=x.dataset.v?vals.has(x.dataset.v):!vals.size; x.classList.toggle('on',on); x.setAttribute('aria-selected',on); });
      sel.dispatchEvent(new Event('input',{bubbles:true}));
    });
    menu.addEventListener('keydown',e=>{
      const all=[...menu.querySelectorAll('button:not(:disabled)')], i=all.indexOf(document.activeElement);
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); all[Math.max(0,Math.min(all.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus(); }
      else if(e.key==='Home'||e.key==='End'){ e.preventDefault(); (e.key==='Home'?all[0]:all.at(-1))?.focus(); }
      else if(e.key==='Escape'||e.key==='Tab'){ e.preventDefault(); close(); }
    });
  }
  // 只換網站共用的選單；對戰頁的選單有自己的流程，保持原生
  const FANCY='.frow select,.libf select,.deckbox select,.cform select';
  document.addEventListener('mousedown',e=>{
    const sel=e.target.closest?.(FANCY);
    if(sel&&!sel.disabled&&e.button===0){ e.preventDefault(); if(owner===sel) close(); else { sel.focus(); open(sel); } return; }
    if(menu&&!menu.contains(e.target)) close();
  });
  document.addEventListener('keydown',e=>{
    const sel=e.target.closest?.(FANCY);
    if(sel&&(e.key===' '||e.key==='Enter'||(e.altKey&&e.key==='ArrowDown'))){ e.preventDefault(); open(sel); }
  });
  addEventListener('resize',close);
  addEventListener('scroll',e=>{ if(menu&&!menu.contains(e.target)) close(); },true);
}

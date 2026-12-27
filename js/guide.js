// 遊戲介紹：實戰擺放的對戰墊
const ZONES={
  active:{t:'戰鬥場',d:'放 1 隻寶可夢。只有戰鬥場的寶可夢能使用招式，也只有它會被對手攻擊。能量和寶可夢道具會附加在它身上（墊在卡片下面）。它昏厥時，要從備戰區選 1 隻換上來。'},
  bench:{t:'備戰區',d:'最多放 5 隻寶可夢。可以在這裡放基礎寶可夢、讓它進化、先附加能量做準備。撤退時，戰鬥場的寶可夢會跟備戰區的寶可夢交換。'},
  prize:{t:'獎賞卡',d:'開局從牌庫拿 6 張背面朝下放著。每擊倒對手 1 隻寶可夢就拿獎賞卡加入手牌：一般寶可夢 1 張、寶可夢ex 2 張、超級進化ex 3 張。先拿完 6 張的人獲勝。'},
  deck:{t:'牌庫',d:'剩下的牌背面朝下疊在這裡。每個回合開始抽 1 張；回合開始時沒牌可抽就輸了。'},
  discard:{t:'棄牌區',d:'用過的物品和支援者、昏厥的寶可夢和它身上附加的卡，都正面朝上放在這裡。雙方隨時都可以看。'},
  status:{t:'特殊狀態・硬幣',d:'戰鬥場旁邊放硬幣和特殊狀態標記。點這一區可以看 5 種特殊狀態的說明。',pop:true},
  stadium:{t:'競技場',d:'競技場卡放在墊子中間，雙方共用，效果對兩邊都有用。場上同時只能有 1 張：放上新的競技場時，舊的那張會放進原主人的棄牌區。'},
};
const W=8.6, H=W*(10/7)*(418/299);           // 卡片在墊子上的寬高（佔墊子的 %）
const benchX=k=>50-W/2+(k-2)*11;
const mirror=(x,y)=>[100-W-x,100-H-y];

function pickSide(deck,energyType){
  const mons=(deck?.cards||[]).filter(c=>c.id!=null&&byId[c.id]?.cat===0).map(c=>byId[c.id]);
  const en=POOL.find(c=>c.cat===5&&c.name.includes(energyType))||POOL.find(c=>c.cat===5);
  return {mons,en};
}
function buildMat(){
  const mat=document.getElementById('mat'); if(!mat) return;
  const decks=D?D.decks:[];
  const me=pickSide(decks[0],'超'), op=pickSide(decks.find(d=>/路卡利歐/.test(d.name))||decks[1],'鬥');
  const exOf=s=>s.mons.find(c=>c.prize>=2&&c.stage!=='基礎')||s.mons.find(c=>c.prize>=2)||s.mons[0];
  const stadium=(decks.flatMap(d=>d.cards).map(c=>byId[c.id]).find(c=>c&&c.cat===4))||POOL.find(c=>c.cat===4);
  const discardTop=(decks[0]?.cards||[]).map(c=>byId[c.id]).find(c=>c&&c.cat===3)||POOL.find(c=>c.cat===3);
  const oppDiscard=(decks[2]?.cards||[]).map(c=>byId[c.id]).find(c=>c&&c.cat===1)||POOL.find(c=>c.cat===1);

  let html='<div class="mat-ring"></div><div class="mat-line"></div><span class="mat-brand">卡牌圖鑑 · 對戰墊</span>';
  const zone=(key,x1,y1,x2,y2,opp)=>{ html+=`<button class="zone${opp?' opp':''}" data-z="${key}" type="button" style="left:${x1}%;top:${y1}%;width:${x2-x1}%;height:${y2-y1}%"><span>${ZONES[key].t}</span></button>`; };
  const card=(c,x,y,{opp,back,z=2,zk,tilt=0}={})=>{
    const r=(opp?180:0)+tilt;
    html+=back||!c?`<div class="mc back" data-z="${zk}" style="left:${x}%;top:${y}%;z-index:${z};rotate:${r}deg"></div>`
      :`<button class="mc" type="button" data-id="${c.id}" data-z="${zk}" title="${esc(c.name)}" style="left:${x}%;top:${y}%;z-index:${z};rotate:${r}deg"><img src="${c.img}" alt="${esc(c.name)}"></button>`;
  };
  // 兩邊的區域框：先畫我方，再鏡射畫對手
  const zones=[['prize',1.5,50.5,22,88],['active',43,51.5,57,72],['bench',21.5,77,78.5,98.5],['deck',84.5,51.5,97,72],['discard',84.5,77,97,98.5]];
  zones.forEach(([k,x1,y1,x2,y2])=>{ zone(k,x1,y1,x2,y2); zone(k,100-x2,100-y2,100-x1,100-y1,true); });
  zone('stadium',22.5,39.5,35,60.5);
  zone('status',59,51.5,74,72);
  html+=`<img class="coin" data-z="status" src="assets/images/markers/coin_front.webp" alt="硬幣" title="硬幣"><img class="token poison" data-z="status" src="assets/images/markers/poison.webp" alt="中毒標記" title="中毒標記"><img class="token burn" data-z="status" src="assets/images/markers/burn.webp" alt="灼傷標記" title="灼傷標記">`;

  const side=(s,opp)=>{
    const P=(x,y)=>opp?mirror(x,y):[x,y];
    const act=exOf(s), bench=s.mons.filter(c=>c!==act).slice(0,opp?3:4);
    // 獎賞卡：我方已經拿了 2 張，對手拿了 1 張
    const left=opp?5:4; let n=0;
    for(let col=0;col<2;col++) for(let row=0;row<3;row++){ if(n++>=left) continue; const [x,y]=P(2.5+col*10,52+row*8); card(null,x,y,{opp,back:true,z:2+row,zk:'prize'}); }
    // 戰鬥場：能量墊在下面
    [[3.2,3.4],[1.6,1.7]].forEach(([dx,dy])=>{ const [x,y]=P(50-W/2+dx,53+dy); card(s.en,x,y,{opp,z:1,zk:'active'}); });
    { const [x,y]=P(50-W/2,53); card(act,x,y,{opp,z:3,zk:'active'}); }
    bench.forEach((c,k)=>{ const [x,y]=P(benchX(k),79); card(c,x,y,{opp,z:2,zk:'bench'}); });
    { const [x,y]=P(86.4,79); card(opp?oppDiscard:discardTop,x,y,{opp,z:2,zk:'discard',tilt:opp?-4:4}); }
    { const [x,y]=P(86.4,53); html+=`<div class="mc back deck" data-z="deck" style="left:${x}%;top:${y}%;z-index:2;rotate:${opp?180:0}deg"></div>`; }
    if(opp){ const [x,y]=P(50-W/2,53); html+=`<img class="dmg d50" src="assets/images/markers/damage_50.webp" alt="50 點傷害指示物" title="傷害指示物 50" style="left:${x+W-4.2}%;top:${y+H-7.5}%"><img class="dmg d10" src="assets/images/markers/damage_10.webp" alt="10 點傷害指示物" title="傷害指示物 10" style="left:${x+W-6.6}%;top:${y+H-5}%">`; }
  };
  side(me,false); side(op,true);
  card(stadium,24.4,50-H/2,{z:2,zk:'stadium'});
  mat.innerHTML=html;
  window.navList=[...new Set([...mat.querySelectorAll('.mc[data-id]')].map(e=>+e.dataset.id))];

  const show=k=>{ const z=ZONES[k]; if(!z) return;
    document.getElementById('zinfo').innerHTML=`<span class="zk">墊子上的區域</span><h3>${z.t}</h3><p>${z.d}</p>
      <div class="zlist">${Object.entries(ZONES).map(([kk,v])=>`<button class="${kk===k?'on':''}" data-z="${kk}" type="button">${v.t}</button>`).join('')}</div>`;
    mat.querySelectorAll('.zone').forEach(e=>e.classList.toggle('on',e.dataset.z===k)); };
  mat.addEventListener('click',e=>{ const c=e.target.closest('.mc[data-id]'); const z=e.target.closest('[data-z]');
    if(z) show(z.dataset.z); if(c) openCard(+c.dataset.id); else if(z&&ZONES[z.dataset.z]?.pop) openStatus(); });
  document.getElementById('zinfo').addEventListener('click',e=>{ const b=e.target.closest('[data-z]'); if(b) show(b.dataset.z); });
  show('active');
}

// 5 種特殊狀態說明（點對戰墊上的「特殊狀態・硬幣」區域時跳出）
const STATUS=[
  {k:'中毒',c:'#a855f7',img:'poison_card',d:'每次「寶可夢檢查」時放 1 個傷害指示物（10 點）。可以照常攻擊和撤退。中了要放上中毒標記。'},
  {k:'灼傷',c:'#ef4444',img:'burn_card',d:'每次寶可夢檢查時放 2 個傷害指示物（20 點），接著擲硬幣：正面就恢復，反面繼續灼傷。可以照常攻擊和撤退。要放上灼傷標記。'},
  {k:'睡眠',c:'#60a5fa',img:'sleep',d:'不能攻擊、不能撤退，卡片轉成橫放。每次寶可夢檢查時擲硬幣，正面就醒來。'},
  {k:'麻痺',c:'#facc15',img:'paralysis',d:'不能攻擊、不能撤退，卡片轉成橫放。過了自己的下一個回合，在寶可夢檢查時恢復。'},
  {k:'混亂',c:'#f472b6',img:'confusion',d:'卡片上下顛倒。攻擊前要擲硬幣：正面照常攻擊；反面招式失敗，還要在自己身上放 3 個傷害指示物（30 點）。可以撤退。'},
];
function openStatus(){
  dlg.innerHTML=`<div class="stdlg"><span class="zk">對戰墊上的區域</span><h3>特殊狀態・硬幣</h3>
    <p class="lead">戰鬥場的寶可夢可能被招式弄成以下 5 種特殊狀態。大多在每個回合結束時的「寶可夢檢查」處理。</p>
    <img class="stall" src="assets/images/markers/special_conditions.webp" alt="特殊狀態在對戰墊上的示意圖" loading="lazy">
    <div class="stgear"><figure><img src="assets/images/markers/coin_front.webp" alt="硬幣"><figcaption>硬幣（亮面是正面）</figcaption></figure><figure><img src="assets/images/markers/poison.webp" alt="中毒標記"><figcaption>中毒標記</figcaption></figure><figure><img src="assets/images/markers/burn.webp" alt="灼傷標記"><figcaption>灼傷標記</figcaption></figure><figure><img src="assets/images/markers/damage_10.webp" alt="10 點傷害指示物"><figcaption>傷害指示物 10</figcaption></figure><figure><img src="assets/images/markers/damage_50.webp" alt="50 點傷害指示物"><figcaption>50</figcaption></figure><figure><img src="assets/images/markers/damage_100.webp" alt="100 點傷害指示物"><figcaption>100</figcaption></figure></div>
    <div class="stlist">${STATUS.map(x=>`<article class="st"><img class="stimg" src="assets/images/markers/${x.img}.webp" alt="${x.k}時卡片的放法" loading="lazy">
      <div><b style="color:${x.c}">${x.k}</b><p>${x.d}</p></div></article>`).join('')}</div>
    <div class="stnote"><b>疊加規則</b>中毒和灼傷可以同時存在，也能跟其他狀態一起；睡眠、麻痺、混亂只能有一種，新的會取代舊的。
      <b>檢查順序</b>中毒 → 灼傷 → 睡眠 → 麻痺，最後再看有沒有昏厥。
      <b>怎麼解除</b>進化、退回備戰區（撤退或替換），或用能解除特殊狀態的卡片。</div>
    <p class="stsrc">圖片來源：寶可夢集換式卡牌遊戲官方網站 玩法教學</p></div>
    <button onclick="dlg.close()">關閉</button>`;
  playSound('flip'); if(!dlg.open) dlg.showModal();
}
buildMat();

// 一套牌的比例條（以典型的 16 / 34 / 10 張示意）
{ const bar=document.getElementById('mixbar');
  if(bar) bar.innerHTML=[['寶可夢',16,'#e8a33d'],['訓練家',34,'#7b6cf0'],['能量',10,'#3fbf8a']]
    .map(([t,n,c])=>`<div style="flex:${n};background:${c}"><b>${t}</b><span>${n} 張</span></div>`).join(''); }

// ===== 一張卡牌怎麼看：真卡 + 對話框標註（連線用 SVG 依位置即時畫） =====
{ const host=document.getElementById('anaBox');
  if(host){
    const ID=20220; // 超級路卡利歐Z ex（245/M-P）
    // x,y 是卡上的位置（%），side 決定對話框在左或右
    const PTS=[
      {side:'L',x:19,y:4,t:'卡名',d:'同名的卡一副牌最多放 4 張。名字後面的「ex」代表這是寶可夢ex。'},
      {side:'L',x:9,y:3,t:'進化階段',d:'「1階進化」要疊在指定的寶可夢上才能出場；「基本」寶可夢可以直接放到場上。'},
      {side:'L',x:7,y:11,t:'從哪隻進化',d:'左上小圖和「從利歐路進化」告訴你：要把這張疊在利歐路上面。'},
      {side:'L',x:22,y:55,t:'特性',d:'紅色「特性」標籤。不是招式，不用附能量、用了也不會結束回合，照文字說的時機使用。'},
      {side:'L',x:12,y:70,t:'招式需要的能量',d:'招式名稱左邊的圖示，代表要附 2 個鋼能量才能用「舞力拳」。用完招式回合就結束。'},
      {side:'L',x:17,y:88,t:'弱點',d:'被火屬性的招式攻擊時，傷害 ×2。'},
      {side:'L',x:5,y:95.5,t:'賽制標記與卡號',d:'左下的「J」是賽制標記，決定比賽能不能用；旁邊「245/M-P」是卡號。'},
      {side:'L',x:42,y:88,t:'抵抗力',d:'被草屬性的招式攻擊時，傷害 −30。'},
      {side:'R',x:95,y:2.5,t:'屬性',d:'鋼屬性。對手寶可夢的弱點或抵抗力是不是鋼，會影響傷害。'},
      {side:'R',x:71,y:5,t:'HP（體力）',d:'受到的傷害累積到 330，這隻寶可夢就會昏厥。'},
      {side:'R',x:96,y:73,t:'招式傷害',d:'「120+」的「+」表示效果會加傷害：對手是寶可夢ex 時再加 120 點。'},
      {side:'R',x:75,y:88,t:'撤退',d:'把它換回備戰區時，要從身上丟掉 2 個能量（哪種屬性都可以）。'},
      {side:'R',x:62,y:93,t:'超級進化ex 規則',d:'昏厥時對手拿 3 張獎賞卡（一般寶可夢 1 張、寶可夢ex 2 張）。'},
    ];
    const c=byId[ID];
    const bub=(p,i)=>`<div class="abub" data-k="${i}" title="${p.d}"><span class="anum">${i+1}</span><b>${p.t}</b></div>`;
    host.innerHTML=`<div class="acol L">${PTS.map((p,i)=>p.side==='L'?bub(p,i):'').join('')}</div>
      <div class="acard"><img src="${c?c.img:'assets/images/cards/'+ID+'.webp'}" alt="超級路卡利歐Z ex 卡片" data-id="${ID}" title="點開看卡片資料">
        ${PTS.map((p,i)=>`<span class="adot" data-k="${i}" style="left:${p.x}%;top:${p.y}%">${i+1}</span>`).join('')}</div>
      <div class="acol R">${PTS.map((p,i)=>p.side==='R'?bub(p,i):'').join('')}</div>
      <svg class="alines" aria-hidden="true"></svg>`;
    const svg=host.querySelector('.alines');
    // 每條線 = 一段水平 + 一段斜線；用來檢查兩條線有沒有交叉
    const segsOf=(a,d,side)=>{ const xm=side==='L'?a.x+18:a.x-18; return [[a.x,a.y,xm,a.y],[xm,a.y,d.x,d.y]]; };
    const cross=(A,B)=>{ const [x1,y1,x2,y2]=A,[x3,y3,x4,y4]=B, q=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4); if(!q) return false;
      const t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/q, u=-((x1-x2)*(y1-y3)-(y1-y2)*(x1-x3))/q; return t>.001&&t<.999&&u>.001&&u<.999; };
    const hits=(s1,s2)=>s1.some(a=>s2.some(b=>cross(a,b)));
    // 依目前寬度，找出這一欄對話框的排列順序，讓線不交叉（交叉一樣少時選線最短的）
    const bestOrder=(slots,keys,dots,side)=>{
      let best=null,bestX=1e9,bestLen=1e9; const used=new Set(),cur=[],segs=[];
      const go=(x,len)=>{
        if(x>bestX||(x===bestX&&len>=bestLen)) return;
        if(cur.length===keys.length){ best=cur.slice(); bestX=x; bestLen=len; return; }
        const a=slots[cur.length];
        for(const k of keys){ if(used.has(k)) continue;
          const s=segsOf(a,dots[k],side); let nx=x; for(const t of segs) if(hits(s,t)) nx++;
          used.add(k); cur.push(k); segs.push(s);
          go(nx,len+Math.hypot(a.x-dots[k].x,a.y-dots[k].y));
          used.delete(k); cur.pop(); segs.pop(); }
      };
      go(0,0); return best;
    };
    const anchor=(el,side,H)=>{ const b=el.getBoundingClientRect(); return {x:(side==='L'?b.right:b.left)-H.left, y:b.top+b.height/2-H.top}; };
    const draw=()=>{
      if(getComputedStyle(svg).display==='none') return;
      const H=host.getBoundingClientRect(); svg.setAttribute('viewBox',`0 0 ${H.width} ${H.height}`);
      const dots={}; host.querySelectorAll('.adot').forEach(d=>{ const r=d.getBoundingClientRect(); dots[d.dataset.k]={x:r.left+r.width/2-H.left,y:r.top+r.height/2-H.top}; });
      for(const side of ['L','R']){
        const col=host.querySelector('.acol.'+side), els=[...col.children];
        const order=bestOrder(els.map(e=>anchor(e,side,H)),els.map(e=>e.dataset.k),dots,side);
        if(order&&order.join()!==els.map(e=>e.dataset.k).join()) order.forEach(k=>col.appendChild(col.querySelector(`[data-k="${k}"]`)));
      }
      // 編號跟著由上到下的順序
      [...host.querySelectorAll('.acol.L .abub'),...host.querySelectorAll('.acol.R .abub')].forEach((b,n)=>{
        b.querySelector('.anum').textContent=n+1; host.querySelector(`.adot[data-k="${b.dataset.k}"]`).textContent=n+1; });
      svg.innerHTML=[...host.querySelectorAll('.abub')].map(b=>{
        const side=b.closest('.acol').classList.contains('L')?'L':'R', a=anchor(b,side,H), d=dots[b.dataset.k], xm=side==='L'?a.x+18:a.x-18;
        return `<path data-k="${b.dataset.k}" d="M${a.x} ${a.y} H${xm} L${d.x} ${d.y}"/><circle data-k="${b.dataset.k}" cx="${a.x}" cy="${a.y}" r="3"/>`;
      }).join('');
    };
    new ResizeObserver(draw).observe(host);
    host.querySelector('img').addEventListener('load',draw);
    host.addEventListener('transitionend',draw);
    addEventListener('load',draw); setTimeout(draw,1200);
    const hot=(k,on)=>host.querySelectorAll(`[data-k="${k}"]`).forEach(el=>el.classList.toggle('hot',on));
    host.addEventListener('mouseover',e=>{ const t=e.target.closest('[data-k]'); if(t) hot(t.dataset.k,true); });
    host.addEventListener('mouseout',e=>{ const t=e.target.closest('[data-k]'); if(t) hot(t.dataset.k,false); });
    host.addEventListener('click',e=>{ const im=e.target.closest('img[data-id]'); if(im) openCard(+im.dataset.id); });
  } }

// ===== 賽事規定：資料來自官網（js/data/rules.js，由 tools/build_rules.py 產生） =====
{ const grid=document.getElementById('ruleGrid'), R=window.RULES;
  if(grid&&R){
    const r=k=>R.rules[k]||{};
    const ymd=s=>s?s.replaceAll('-','/'):'';
    const src=(k,label='官網來源')=>r(k).source_url?`<a class="rsrc" href="${r(k).source_url}" target="_blank" rel="noopener">${label} ↗</a>`:'';
    const li=k=>r(k).summary?`<li>${esc(r(k).summary)}</li>`:'';
    const card=(title,body,cls='')=>`<article class="rcard ${cls}"><h3>${title}</h3>${body}</article>`;

    // 賽制標記：數張數，標準賽制可用的標成綠色
    const legal=new Set(r('standard_format').data?.marks||[]);
    const cnt={}; POOL.forEach(c=>{ const k=c.regulation||''; cnt[k]=(cnt[k]||0)+1; });
    const chips='ABCDEFGHIJ'.split('').map(m=>`<a class="regchip${legal.has(m)?' legal':''}" href="cards.html?reg=${m}" title="${legal.has(m)?'標準賽制可用':'標準賽制不能用'}"><b>${m}</b><small>${(cnt[m]||0).toLocaleString()} 張</small></a>`).join('')
      +(cnt['']?`<span class="regchip na" title="官網資料沒有標示賽制標記"><b>—</b><small>未標示 ${cnt['']} 張</small></span>`:'');
    const sched=(r('rotation').data?.schedule||[]).map(x=>`<li><b>${x.from?ymd(x.from):'～'} – ${x.to?ymd(x.to):'現在'}</b>${x.marks.join('、')}</li>`).join('');
    const legacy=r('standard_format').data?.legacy_allowed_names||[];

    // 開放賽制禁止卡：用 card id 判斷（同名但特性不同的不算）
    const banned=(r('banned_expanded').data?.cards||[]).map(b=>{
      const ids=b.card_ids.filter(id=>byId[id]);
      return `<div class="ban"><div class="banimgs">${ids.slice(0,3).map(id=>`<img src="${byId[id].img}" alt="${esc(b.name)}" loading="lazy" data-id="${id}" title="點開看卡片資料">`).join('')}</div>
        <b>${esc(b.name)}</b><small>${b.ability?`只禁特性「${esc(b.ability)}」的版本`:'全部版本'}</small></div>`; }).join('');

    const L=r('tournament_types').data?.leagues||[], T=r('match_time').data||{}, F=r('match_format').data||{};
    const keyOf={'超級球聯盟賽':'great_ball','高級球聯盟賽':'ultra_ball','紀念球聯盟賽':'premier_ball'};
    const tm=k=>{ const v=T[k]; return v==null?'—':typeof v==='number'?`每輪 ${v} 分`:`每輪 ${v.swiss_and_top_cut} 分<br><small>總決賽 ${v.final} 分</small>`; };
    const fm=k=>{ const v=F[k]; return v?`瑞士制 → 淘汰賽 ${v.top_cut}${v.final?`<br><small>總決賽 ${v.final}</small>`:''}`:'—'; };
    const leagues=`<div class="tblwrap"><table class="ltable"><thead><tr><th>比賽</th><th>規模</th><th>組別</th><th>報名費</th><th>時間</th><th>形式</th></tr></thead><tbody>${L.map(x=>`<tr>
      <td>${x.url?`<a href="${x.url}" target="_blank" rel="noopener">${esc(x.name)} ↗</a>`:esc(x.name)}</td><td>${esc(x.scale)}</td><td>${esc(x.division).replaceAll('/','、')}</td>
      <td>${x.fee_twd?`NT$${x.fee_twd}`:'—'}</td><td>${tm(keyOf[x.name])}</td><td>${fm(keyOf[x.name])}</td></tr>`).join('')}</tbody></table></div>`;

    const pace=r('pace_of_play').data;
    const P=r('penalties').data?.levels||[];
    const ages=(r('age_divisions').data?.divisions||[]).map(a=>`<li><b>${a.name}</b>　${a.born_from&&a.born_to?`${ymd(a.born_from)} – ${ymd(a.born_to)} 出生`:a.born_from?`${ymd(a.born_from)} 以後出生`:`${ymd(a.born_to)} 以前出生`}</li>`).join('');
    const items=(r('items_to_bring').data?.items||[]).map(x=>`<span>${esc(x)}</span>`).join('');

    grid.innerHTML=
      card('標準賽制：目前可以用哪些卡',`<p>${esc(r('standard_format').summary)}</p>
        <div class="regline">${chips}</div>
        <p class="regnote"><span class="dot legal"></span>綠色＝標準賽制可用（${ymd(r('standard_format').effective_date)} 起）　點字母可以到卡牌資料庫看那個標記的卡</p>
        <div class="rcols"><div><h4>輪替紀錄</h4><ul class="sched">${sched}</ul><p class="muted">${esc(r('next_rotation').note||'')}</p></div>
        <div><h4>舊標記也能用的卡（${legacy.length} 種）</h4><p class="legacy">${legacy.map(esc).join('、')}</p><p class="muted">效果以最新版的卡片文字為準。</p></div></div>
        <p class="muted">${esc(r('banned_standard').note||'')}</p>${src('standard_format')}`,'wide')
     +card('開放賽制與禁止卡',`<p>${esc(r('expanded_format').summary)}</p><div class="bans">${banned}</div><p class="muted">${esc(r('banned_expanded').note||'')}</p>${src('banned_expanded')}`,'wide')
     +card('牌組規定',`<ul>${li('deck_construction')}<li>ACE SPEC、光輝寶可夢整副各最多 1 張（遊戲規則）。</li>${li('deck_registration')}</ul>${src('deck_registration')}`)
     +card('比賽時間與勝負',`<h4>紀念球、高級球聯盟賽</h4><ul>${li('time_over')}${li('time_extension')}${li('concede_draw')}</ul>
        ${r('time_over_other_events').summary?`<h4>部分其他官方活動</h4><ul>${li('time_over_other_events')}</ul><p class="muted">${esc(r('time_over_other_events').note||'')}${(r('time_over_other_events').data?.events||[]).length?'（'+r('time_over_other_events').data.events.join('、')+'）':''}</p>${src('time_over_other_events','活動公告')}`:''}
        <h4>對戰本身平手時</h4><ul>${li('overtime_game')}</ul>${src('time_over')}`)
     +card('官方比賽種類',`<p>${esc(r('tournament_types').summary)}</p>${leagues}<p class="muted">BO1：先拿 1 勝；BO3：先拿 2 勝。${esc(r('tournament_types').note||'')}</p>${src('tournament_types')}`,'wide')
     +card('參賽要帶的東西',`<div class="items">${items}</div><p class="muted">主辦方不提供這些物品。</p>${src('items_to_bring')}`)
     +card('卡套',`<ul>${li('sleeves')}${li('banned_sleeves')}</ul>${src('sleeves')}`)
     +card('對戰節奏參考',pace?`<ul class="pace"><li><b>${pace.setup_sec/60} 分</b>洗牌與開局準備</li><li><b>${pace.shuffle_search_sec} 秒</b>對戰中洗牌或找牌</li><li><b>${pace.action_sec} 秒</b>使用卡片或招式</li><li><b>${pace.think_sec} 秒</b>思考</li><li><b>${pace.start_turn_sec} 秒</b>對手結束後開始自己的回合</li></ul><p class="muted">${esc(r('pace_of_play').note||'')}</p>${src('pace_of_play')}`:'')
     +card('禁止事項與遲到',`<ul>${li('prohibited_in_match')}${li('late')}</ul>${src('late')}`)
     +card('罰則（由輕到重）',`<ol class="penal">${P.map((x,i)=>`<li style="--i:${i}">${esc(x)}</li>`).join('')}</ol><p class="muted">裁判可依情況加重或減輕。</p>${src('penalties')}`)
     +card('年齡分組',`<ul>${ages}<li><b>公開組</b>　不限年齡</li></ul><p class="muted">${esc(r('age_divisions').summary)}</p>${src('age_divisions')}`)
     +card('聯盟賽點數與世界賽',`<p>${esc(r('league_points').summary)}</p>${src('league_points')}`)
     +card('官方規則文件',`<ul class="docs">${R.documents.map(x=>`<li><a href="${x.pdf_url}" target="_blank" rel="noopener">${esc(x.title)} ↗</a>${x.updated?`<small>${ymd(x.updated)} 更新</small>`:''}</li>`).join('')}</ul><p class="muted">PDF 由官網提供，連結會開啟官網檔案。</p>`,'wide');

    // 膠囊分頁：一次只看一張規定卡（跟上方目錄同樣的樣式）
    const SHORT=['標準賽制','開放賽制與禁止卡','牌組規定','比賽時間與勝負','比賽種類','要帶的東西','卡套','對戰節奏','禁止事項與遲到','罰則','年齡分組','聯盟賽點數','規則文件'];
    const cards=[...grid.querySelectorAll('.rcard')];
    const tabs=document.createElement('div'); tabs.className='toc rtabs'; tabs.setAttribute('role','tablist'); tabs.setAttribute('aria-label','賽事規定分類');
    tabs.innerHTML=cards.map((c,i)=>{ c.id='rc'+i; c.setAttribute('role','tabpanel'); c.setAttribute('aria-labelledby','rt'+i);
      return `<button type="button" role="tab" id="rt${i}" aria-controls="rc${i}">${SHORT[i]||c.querySelector('h3').textContent}</button>`; }).join('');
    grid.before(tabs); grid.classList.add('tabbed');
    const btns=[...tabs.children];
    const show=i=>{ btns.forEach((b,j)=>{ const on=j===i; b.classList.toggle('on',on); b.setAttribute('aria-selected',on); b.tabIndex=on?0:-1; cards[j].hidden=!on; });
      cards[i].classList.remove('rin'); void cards[i].offsetWidth; cards[i].classList.add('rin'); };
    tabs.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b){ show(btns.indexOf(b)); playSound('flip'); } });
    tabs.addEventListener('keydown',e=>{ const i=btns.indexOf(document.activeElement); if(i<0) return;
      const n=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:null; if(n==null) return; e.preventDefault(); const k=(n+btns.length)%btns.length; show(k); btns[k].focus(); });
    show(0);

    grid.addEventListener('click',e=>{ const im=e.target.closest('img[data-id]'); if(im) openCard(+im.dataset.id); });
    document.getElementById('rulesSub').textContent=`${R.season} 賽季的官方規定整理，查閱日 ${ymd(R.checked_at)}`;
    document.getElementById('ruleFoot').innerHTML=`以上內容由官網資料改寫整理，不是官方原文；查閱日 ${ymd(R.checked_at)}。規定以<a href="https://asia.pokemon-card.com/tw/" target="_blank" rel="noopener">官方網站</a>與各賽事公告為準。`;
  } }

// 卡牌資料庫：全部卡片 + 篩選
const dbEl=document.getElementById('dbGrid');
const dbGrid=pagedGrid(dbEl,c=>`<button class="dbc" data-id="${c.id}" type="button">
    <img src="${c.img}" alt="${esc(c.name)}" loading="lazy" onerror="this.style.visibility='hidden'">
    <span class="nm"><span>${esc(c.name)}</span>${c.regulation?`<b class="reg">${c.regulation}</b>`:''}</span>
  </button>`,{step:120});
const dbF=cardFilter(document.getElementById('dbFilter'),renderDb);
function renderDb(){
  const list=dbF.apply(POOL);
  document.getElementById('dbCount').textContent=`共 ${list.length.toLocaleString()} 張`;
  window.navList=list.map(c=>c.id);
  dbGrid.set(list);
}
dbEl.addEventListener('click',e=>{ const b=e.target.closest('.dbc'); if(b) openCard(+b.dataset.id); });
window.dbSearch=q=>{ dbF.reset(); dbF.setQ(q); document.getElementById('db').scrollIntoView({behavior:'smooth'}); };

if(DB){
  document.getElementById('pageSub').textContent=`全部 ${DB.count.toLocaleString()} 張卡、${DB.products.length} 個卡包系列，可以依系列、種類、屬性、HP、標記篩選`;
  const u=new URLSearchParams(location.search), q=u.get('q'), pr=u.get('prod');
  const rg=u.get('reg'); if(rg&&/^[A-J]$/.test(rg)){ dbF.st.regs.add(rg); const cb=document.querySelector(`#dbFilter [data-reg=${rg}]`); if(cb) cb.checked=true; }
  if(pr&&DB.products[+pr]){ dbF.st.prod=pr; document.querySelector('#dbFilter [data-f=prod]').value=pr; }
  if(q) dbF.setQ(q); else renderDb();
} else dbEl.innerHTML='<div class="empty">還沒有卡片資料：請先執行 tools/build_cards.py</div>';

// 首頁：網站介紹
if(DB){
  document.getElementById('statCards').textContent=DB.count.toLocaleString();
  document.getElementById('statProds').textContent=DB.products.length;
  // 主視覺：從最新幾個卡包隨機挑 3 張兩獎以上的寶可夢
  const recent=new Set(DB.products.map((p,i)=>i).filter(i=>/^擴充包|^高級擴充包|^強化擴充包/.test(DB.products[i][1])).slice(-6));
  const picks=POOL.filter(c=>recent.has(c.prod)&&c.cat===0&&c.prize>=2).sort(()=>Math.random()-.5).slice(0,3);
  const fan=document.getElementById('heroFan');
  fan.innerHTML=picks.map((c,i)=>`<button class="fc f${i}" data-id="${c.id}" type="button" tabindex="-1"><img src="${c.img}" alt="${esc(c.name)}"><div class="shine"></div></button>`).join('');
  fan.querySelectorAll('.fc').forEach(el=>{ addTilt(el,16); el.onclick=()=>openCard(+el.dataset.id); });
  // 最新卡包：最新的 12 個商品（擴充包、牌組都算），樣式是「代號 + 賽制 + 名稱」，右邊用包裡最強的卡當封面
  const short=n=>{ const m=n.match(/^(?:高級|強化)?擴充包\s*[「『](.+?)[」』]/); return (m?m[1]:n.replace(/\s*[「『]\s*/g,' ').replace(/[」』]/g,'')).trim(); };
  const info=DB.products.map((p,i)=>({i,code:p[0],name:short(p[1]),gen:p[2],n:0,regs:{},cover:null}));
  POOL.forEach(c=>{ const p=info[c.prod]; p.n++; if(c.regulation) p.regs[c.regulation]=(p.regs[c.regulation]||0)+1;
    if(c.cat===0&&(!p.cover||c.prize>p.cover.prize||(c.prize===p.cover.prize&&c.hp>p.cover.hp))) p.cover=c; });
  // 外盒圖與發售日來自 js/data/products.js；依發售日排序，沒有日期的照資料順序排在後面
  const PR=window.PRODUCTS||{};
  const order=info.map(p=>({...p,meta:PR[p.code]||{}})).sort((a,b)=>(b.meta.release||'').localeCompare(a.meta.release||'')||b.i-a.i);
  document.getElementById('newPacks').innerHTML=order.slice(0,12).map(p=>{
    const reg=p.meta.regs?.[0]||Object.entries(p.regs).sort((a,b)=>b[1]-a[1])[0]?.[0];
    const art=p.meta.img?`<img class="pbox" src="${p.meta.img}" alt="${esc(p.name)} 包裝" loading="lazy">`
      :p.cover?`<div class="pcover" style="background-image:url('${p.cover.img}')"></div>`:'';
    return `<a class="pack" href="cards.html?prod=${p.i}">${art}
      <div class="pbody"><span class="pcode">${esc(p.code)}</span>${reg?`<span class="preg">${reg} 賽制</span>`:''}
        <b>${esc(p.name)}</b><small>${p.meta.release?p.meta.release.replaceAll('-','/')+' 發售 · ':''}${p.n} 張</small></div></a>`;
  }).join('');
}

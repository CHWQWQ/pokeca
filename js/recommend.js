// ===== 牌組推薦：依屬性 + 風格，從本週入賞統計挑 3 副（資料：decks.js、decktypes.js） =====
(()=>{
  const out=document.getElementById('recOut'); if(!out||!D) return;
  const TY=window.DECKTYPES||{};
  const TYPES=['草','火','水','雷','超','鬥','惡','鋼','龍','無'];
  const NAME={草:'草',火:'火',水:'水',雷:'雷',超:'超',鬥:'鬥',惡:'惡',鋼:'鋼',龍:'龍',無:'無色'};
  const st={type:'',style:'popular'};
  const pct=v=>(v*100).toFixed(v<.1?1:0)+'%';
  const trendDiff=d=>{ const t=d.trend||[]; return t.length>1?t[t.length-1].share-t[0].share:0; };
  // 每種風格：誰能入選、怎麼算分、推薦理由
  const STYLE={
    popular:{ok:d=>true, score:d=>d.meta_share, why:d=>`使用率 ${d.meta_share.toFixed(1)}%，本週入賞 ${d.entries} 次`},
    champ:{ok:d=>d.entries>=10, score:d=>d.rank_1/d.entries, why:d=>`入賞 ${d.entries} 次中拿下 ${d.rank_1} 次冠軍（${pct(d.rank_1/d.entries)}）`},
    dark:{ok:d=>d.meta_share<3&&d.entries>=5, score:d=>d.top_8/d.entries, why:d=>`使用率只有 ${d.meta_share.toFixed(1)}%，但 ${pct(d.top_8/d.entries)} 打進前 8`},
    rising:{ok:d=>(d.trend||[]).length>1, score:trendDiff, why:d=>{ const t=d.trend; return `使用率 ${t[0].share.toFixed(1)}% → ${t[t.length-1].share.toFixed(1)}%（${t[0].date.split('-')[0]} 起）`; }},
  };
  document.getElementById('recType').innerHTML=`<button class="tchip on" data-t="" type="button">不限</button>`+TYPES.map(t=>`<button class="tchip" data-t="${t}" type="button">${NAME[t]}</button>`).join('');
  const render=()=>{
    const S=STYLE[st.style];
    let list=D.decks.filter(d=>S.ok(d)&&(!st.type||(TY[d.name]||[]).includes(st.type)));
    // 選了屬性時，主屬性（封面寶可夢）符合的排前面
    list.sort((a,b)=>(st.type?((TY[b.name]||[])[0]===st.type)-((TY[a.name]||[])[0]===st.type):0)||S.score(b)-S.score(a));
    if(st.style==='rising') list=list.filter(d=>trendDiff(d)>0);
    const top=list.slice(0,3);
    out.innerHTML=top.length?top.map((d,i)=>{ const img=cardImg(d.cover);
      return `<article class="reccard" style="animation-delay:${i*80}ms">
        <div class="reccover" ${img?`style="background-image:url('${img}')"`:''}><span class="recno">推薦 ${i+1}</span></div>
        <div class="recbody"><h3>${esc(d.name)}</h3>
          <div class="rectypes">${(TY[d.name]||[]).slice(0,4).map(t=>`<span>${NAME[t]||t}</span>`).join('')}</div>
          <p class="recwhy">${S.why(d)}</p>
          <div class="recbtns"><button class="btn" data-open="${D.decks.indexOf(d)}" type="button">看牌組</button><button class="btn on" data-build="${D.decks.indexOf(d)}" type="button">帶入組牌</button></div></div>
      </article>`; }).join('')
      +(top.length<3?`<div class="recmore">符合條件的只有 ${top.length} 副，可以換個屬性或風格看看。</div>`:'')
      :`<div class="empty">本週沒有符合「${st.type?NAME[st.type]+'屬性・':''}${document.querySelector(`[data-s=${st.style}] b`).textContent}」的牌組，換個條件試試。</div>`;
  };
  document.getElementById('recType').addEventListener('click',e=>{ const b=e.target.closest('[data-t]'); if(!b) return;
    st.type=b.dataset.t; document.querySelectorAll('#recType .tchip').forEach(x=>x.classList.toggle('on',x===b)); render(); });
  document.getElementById('recStyle').addEventListener('click',e=>{ const b=e.target.closest('[data-s]'); if(!b) return;
    st.style=b.dataset.s; document.querySelectorAll('#recStyle .rstyle').forEach(x=>x.classList.toggle('on',x===b)); render(); });
  out.addEventListener('click',e=>{ const o=e.target.closest('[data-open]'), b=e.target.closest('[data-build]');
    if(o) openDeck(D.decks[+o.dataset.open]); if(b) buildFromMeta(D.decks[+b.dataset.build]); });
  render();
})();

// ===== 開場：原創像素草原 =====
function pix(ctx){
  return {
    p(x,y,c){ctx.fillStyle=c;ctx.fillRect(x|0,y|0,1,1);},
    r(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x|0,y|0,w,h);},
    ell(cx,cy,rx,ry,c){for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++)
      if(((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1){ctx.fillStyle=c;ctx.fillRect(x,y,1,1);}}
  };
}
function rng(seed){return()=>((seed=Math.imul(seed^seed>>>15,seed|1)+0x6d2b79f5|0)>>>0)/4294967296;}

// 一叢高草：五片尖葉，先畫深色外框再填色，左側加亮邊
const GRASS=['#24521a','#3b7d28','#5cb23c','#9ee06a'];
function tuft(P,x,y,s=1,pal=GRASS){
  const [o,d,m,l]=pal, blades=[[-6,8,-3],[-3,11,-1],[0,13,0],[3,11,1],[6,8,3]];
  const each=fn=>blades.forEach(([bx,h,lean])=>{
    const H=Math.round(h*s);
    for(let i=0;i<H;i++){const t=i/H, w=Math.max(1,Math.round(3.4*s*(1-t))), L=Math.round(x+bx*s+lean*s*t*t-w/2); fn(L,y-i,w,i===H-1);}
  });
  each((L,yy,w,tip)=>{P.r(L-1,yy,w+2,1,o); if(tip) P.r(L,yy-1,w,1,o);});
  each((L,yy,w)=>{P.r(L,yy,w,1,m); P.p(L,yy,l);});
  P.r(x-7*s,y-1,14*s,2,d);
}

// 背景：天空、雲、遠方樹林、草原和一排排高草
(function drawField(){
  const bg=document.getElementById('bg').getContext('2d'), fg=document.getElementById('fg').getContext('2d');
  const P=pix(bg), F=pix(fg), R=rng(11);
  const sky0=[150,206,240], sky1=[218,240,236], g0=[146,210,96], g1=[98,176,62];
  for(let y=0;y<160;y++){
    const sky=y<58, a=sky?sky0:g0, b=sky?sky1:g1, t=sky?y/57:(y-58)/101;
    P.r(0,y,240,1,`rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*t))})`);
  }
  [[40,16,14,4],[54,13,9,4],[170,22,16,4],[186,19,9,3],[118,9,10,3],[167,19,15,5]].forEach(([x,y,rx,ry])=>P.ell(x,y,rx,ry,'#ffffff'));
  for(let x=-6;x<250;x+=11){const h=R()*5; P.ell(x,50-h,8,8+h,'#2f6e2c'); P.ell(x-2,48-h,5,5,'#43893a');}
  P.r(0,52,240,8,'#2f6e2c'); P.r(0,58,240,2,'#24521a');
  for(let i=0;i<40;i++) P.r(R()*240,62+R()*14,3,1,'#b4e47c'); // 草原上的亮紋
  // 高草：越前面越大；後排畫在背景，前排畫在前景（會蓋住晃動草叢的底部）
  let row=0;
  for(let y=90;y<=170;y+=9,row++){
    const s=.8+(y-90)/80*.65, step=Math.round(14*s), off=row%2?step/2:0;
    const half=70+(y-90)*2.4; // 草叢區往前越來越寬
    for(let x=-10+off;x<250;x+=step) if(Math.abs(x-120)<half) tuft(y<120?P:F, Math.round(x+R()*2), y, s);
  }
})();

// 會晃動的那一叢草（比旁邊的大、比較茂密）
(function drawBush(){
  const P=pix(document.getElementById('bush').getContext('2d'));
  [[14,30,1.4],[34,30,1.4],[24,27,1.6],[10,39,1.5],[38,39,1.5],[24,39,2]].forEach(([x,y,s])=>tuft(P,x,y,s,['#1f4a16','#3f8a2a','#72c846','#c2f080']));
})();

// 開場結束 / 跳過
const intro = document.getElementById('intro');
function finishIntro(){
  if(!intro.isConnected) return;
  intro.remove();
  document.body.classList.remove('locked');
  document.body.classList.add('ready');
}
// 要不要跳過，已經在 index.html 的 <head> 決定好（html 加上 skip-intro）
const skipIntro = document.documentElement.classList.contains('skip-intro');
sessionStorage.setItem('pokeca.introSeen','1'); // 打開過網站了，之後只播換頁動畫
// 除錯用：網址加 #t=1.2 可停在第 1.2 秒的畫面
const freeze = location.hash.match(/t=([\d.]+)/)?.[1];
if (!freeze && skipIntro) finishIntro();
else if (freeze) document.getAnimations().forEach(a=>{ a.pause(); a.currentTime = parseFloat(freeze)*1000; });
else setTimeout(finishIntro, 4900);
document.getElementById('skip')?.addEventListener('click', finishIntro);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) finishIntro();

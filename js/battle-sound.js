// 線上對戰的音效和背景音樂：全部用程式即時合成（Web Audio），沒有用任何音檔，曲子是這個網站自己寫的
const LS_BGM='pokeca.bgm', LS_BGMVOL='pokeca.bgmVol';
let bgmOn=localStorage.getItem(LS_BGM)!=='0', bgmVol=Math.min(1,Math.max(0,parseFloat(localStorage.getItem(LS_BGMVOL)??'.4')||0));
// 對戰頁預設開音效；在網站上自己關掉過的人維持關閉
if(localStorage.getItem(LS_SOUND)===null){ soundOn=true; const b=document.getElementById('soundBtn'); if(b){ b.classList.add('on'); b.setAttribute('aria-pressed','true'); b.title='音效：開'; } }
function audio(){
  try{ audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{}); return audioCtx; }catch(e){ return null; }
}

// ---------- 音效 ----------
let noiseBuf=null, sfxAt=-1e9;
function noise(c){ // 一秒的雜訊，拿來做「啪」「唰」
  if(!noiseBuf){ noiseBuf=c.createBuffer(1,c.sampleRate,c.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
  const n=c.createBufferSource(); n.buffer=noiseBuf; return n;
}
function env(c,t,peak,dur,atk=.004){ const g=c.createGain(); g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(peak,t+atk); g.gain.exponentialRampToValueAtTime(.0001,t+dur); return g; }
function tone(c,out,t,f0,f1,dur,peak,type='triangle'){ const o=c.createOscillator(), g=env(c,t,peak,dur); o.type=type; o.frequency.setValueAtTime(f0,t); if(f1!==f0) o.frequency.exponentialRampToValueAtTime(f1,t+dur*.8); o.connect(g).connect(out); o.start(t); o.stop(t+dur+.02); }
function hiss(c,out,t,f0,f1,dur,peak,q=.8){ const n=noise(c), f=c.createBiquadFilter(), g=env(c,t,peak,dur); f.type='bandpass'; f.Q.value=q; f.frequency.setValueAtTime(f0,t); f.frequency.exponentialRampToValueAtTime(f1,t+dur); n.connect(f).connect(g).connect(out); n.start(t,Math.random()*.4); n.stop(t+dur+.02); }
const slap=(c,o,t)=>{ hiss(c,o,t,900,4200,.09,.22); hiss(c,o,t+.08,2400,700,.08,.5); tone(c,o,t+.08,170,70,.13,.5,'sine'); }; // 唰、啪：卡片放到桌上
const clink=(c,o,t,v)=>{ [1870,2790,4130].forEach((f,i)=>tone(c,o,t,f,f,.2-i*.04,v/(i+1),'sine')); hiss(c,o,t,3200,1200,.04,v); }; // 金屬碰桌面
const SFX={
  play:slap,                                                                                             // 放寶可夢
  use:(c,o,t)=>{ slap(c,o,t); [784,1175].forEach((f,i)=>tone(c,o,t+.14+i*.07,f,f,.22,.13)); },            // 使用訓練家卡
  attach:(c,o,t)=>{ hiss(c,o,t,1500,3200,.07,.45); [880,1319,1760].forEach((f,i)=>tone(c,o,t+.05+i*.05,f,f,.25,.4,'sine')); }, // 附加能量、道具
  evolve:(c,o,t)=>{ slap(c,o,t); [523,659,784,1047,1319].forEach((f,i)=>tone(c,o,t+.1+i*.075,f,f,.32,.15)); hiss(c,o,t+.1,800,7000,.5,.08); },
  stadium:(c,o,t)=>{ slap(c,o,t); [196,294,392].forEach(f=>tone(c,o,t+.1,f,f,.7,.13)); },
  attack:(c,o,t)=>{ hiss(c,o,t,500,3500,.16,.35); hiss(c,o,t+.15,1800,200,.28,.7); tone(c,o,t+.15,200,45,.32,.7,'sine'); },
  coinUp:(c,o,t)=>{ [2100,3170].forEach(f=>tone(c,o,t,f,f*1.06,.5,.12,'sine')); hiss(c,o,t,2500,6000,.06,.12); },  // 彈起硬幣
  coinHit1:(c,o,t)=>clink(c,o,t,.34), coinHit2:(c,o,t)=>clink(c,o,t,.18), coinHit3:(c,o,t)=>clink(c,o,t,.09),      // 落地，一下比一下輕
  win:(c,o,t)=>{ [[523,0],[659,.13],[784,.26],[1047,.42],[784,.62],[1047,.76]].forEach(([f,d],i)=>{ tone(c,o,t+d,f,f,i===5?.95:.3,.2); tone(c,o,t+d,f/2,f/2,i===5?.95:.3,.1,'sawtooth'); }); [659,784].forEach(f=>tone(c,o,t+.76,f,f,.95,.12)); hiss(c,o,t+.76,3000,9000,.8,.14); },
  // 敗北：「噹、噹、噹、噹～」往下走的四個音，最後一個拉長往下滑；加一層鋸齒波和高八度，筆電喇叭也聽得清楚（原本的低音 131Hz 小喇叭放不出來）
  lose:(c,o,t)=>{ [[392,0],[370,.3],[349,.6],[330,.95]].forEach(([f,d],i)=>{ const L=i===3?1.3:.36, f1=i===3?f*.88:f; tone(c,o,t+d,f,f1,L,.26); tone(c,o,t+d,f,f1,L,.1,'sawtooth'); tone(c,o,t+d,f*2,f1*2,L*.7,.05,'sine'); }); tone(c,o,t+.95,262,233,1.3,.16); hiss(c,o,t+.95,1400,300,.7,.1); },
  ko:(c,o,t)=>{ [440,349,262,175].forEach((f,i)=>tone(c,o,t+i*.12,f,f*.94,.24,.2)); tone(c,o,t+.48,110,40,.4,.5,'sine'); },
};
function sfx(k){
  sfxAt=performance.now(); if(!soundOn||!Object.hasOwn(SFX,k)) return;
  const c=audio(); if(!c) return; try{ const g=c.createGain(); g.gain.value=.55; g.connect(c.destination); SFX[k](c,g,c.currentTime+.01); setTimeout(()=>g.disconnect(),2000); }catch(e){}
}

// ---------- 背景音樂：8 小節循環，和弦墊底＋低音＋琶音＋旋律。對戰、獲勝、敗北各一首 ----------
const midi=n=>440*2**((n-69)/12);
const SONGS={battle:{bpm:96,lead0:1,hat:.035, // lead0：第幾輪開始有旋律
  chords:[[57,60,64],[53,57,60],[48,55,64],[55,59,62],[57,60,64],[53,57,60],[50,57,65],[52,56,64]], // Am F C G Am F Dm E
  bass:[45,41,36,43,45,41,38,40],
  arp:[0,1,2,1,0,2,1,2],
  lead:[76,0,0,74,72,0,69,0, 72,0,0,74,72,0,69,0, 67,0,0,72,76,0,74,0, 71,0,74,0,71,0,67,0,
        76,0,0,77,79,0,76,0, 77,0,0,76,72,0,69,0, 74,0,0,77,76,0,74,0, 71,0,0,68,71,0,0,0]},
win:{bpm:132,lead0:0,hat:.07,loops:2, // loops：播幾輪就停
  chords:[[60,64,67],[60,65,69],[59,62,67],[60,64,67],[57,60,64],[57,60,65],[59,62,67],[60,64,67]], // C F G C Am F G C
  bass:[36,41,43,36,45,41,43,36],
  arp:[0,1,2,1,2,1,2,1],
  lead:[67,0,72,76,79,0,76,79, 81,0,79,77,76,0,72,0, 74,0,79,83,86,0,83,79, 84,0,0,79,76,0,72,0,
        76,0,76,77,79,0,81,0, 77,0,81,84,81,0,77,0, 79,0,83,79,86,0,83,0, 84,0,84,0,84,0,0,0]},
lose:{bpm:72,lead0:0,hat:0,loops:1,
  chords:[[57,60,64],[55,59,64],[53,57,60],[55,60,64],[53,57,62],[57,60,64],[56,59,64],[57,60,64]], // Am Em F C Dm Am E Am
  bass:[45,40,41,36,38,45,40,33],
  arp:[0,2,1,2,0,2,1,2],
  lead:[76,0,0,0,72,0,71,0, 71,0,0,0,67,0,0,0, 69,0,0,0,72,0,69,0, 67,0,0,0,0,0,64,0,
        65,0,0,0,69,0,74,0, 72,0,0,0,69,0,0,0, 71,0,0,0,68,0,64,0, 69,0,0,0,0,0,0,0]}};
let bgm=null, bgmName='battle'; // bgm：{out, timer, step, next}；bgmName：現在該放哪一首（空的＝播完了）
function bgmStep(c,out,n,t,SONG){
  const e=60/SONG.bpm/2, bar=(n>>3)%8, k=n%8, ch=SONG.chords[bar], round=(n>>6)%2;
  if(k===0) ch.forEach(m=>{ const o=c.createOscillator(), f=c.createBiquadFilter(), g=c.createGain(), d=e*8; o.type='sawtooth'; o.frequency.value=midi(m); f.type='lowpass'; f.frequency.value=650;
    g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(.05,t+.5); g.gain.setValueAtTime(.05,t+d-.35); g.gain.linearRampToValueAtTime(.0001,t+d+.15); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t+d+.2); });
  if(k===0||k===3||k===6) tone(c,out,t,midi(SONG.bass[bar]),midi(SONG.bass[bar]),e*2.2,k?.13:.2,'triangle');
  tone(c,out,t,midi(ch[SONG.arp[k]]+12),midi(ch[SONG.arp[k]]+12),.3,.05,'triangle');
  if(k%2&&SONG.hat) hiss(c,out,t,7000,6000,.04,SONG.hat);
  const l=round>=SONG.lead0&&SONG.lead[bar*8+k]; if(l) tone(c,out,t,midi(l),midi(l),.7,.09,'sine');
}
function bgmStart(name){
  if(name&&name!==bgmName){ bgmStop(); bgmName=name; }
  if(bgm||!bgmName||!bgmOn||document.hidden||!document.body.classList.contains('battling')) return;
  const c=audio(); if(!c) return;
  const out=c.createGain(); out.gain.setValueAtTime(.0001,c.currentTime); out.gain.linearRampToValueAtTime(Math.max(.0001,bgmVol),c.currentTime+1.2); out.connect(c.destination);
  const SONG=SONGS[bgmName], me=bgm={out,step:0,next:c.currentTime+.1};
  const run=()=>{ if(c.state!=='running'){ me.next=c.currentTime+.1; return; } // 瀏覽器還沒允許出聲就先等
    if(me.next<c.currentTime) me.next=c.currentTime+.05;
    while(me.next<c.currentTime+.4){ if(SONG.loops&&me.step>=64*SONG.loops){ clearInterval(me.timer); bgm=null; bgmName=''; setTimeout(()=>out.disconnect(),5000); return; } bgmStep(c,out,me.step++,me.next,SONG); me.next+=60/SONG.bpm/2; } };
  run(); me.timer=setInterval(run,120);
}
function bgmStop(){
  if(!bgm) return; const {out,timer}=bgm, t=audioCtx.currentTime; bgm=null; clearInterval(timer);
  out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(Math.max(.0001,out.gain.value),t); out.gain.linearRampToValueAtTime(.0001,t+.5); setTimeout(()=>out.disconnect(),3000);
}
document.addEventListener('visibilitychange',()=>document.hidden?bgmStop():bgmStart()); // 切到別的分頁就先停
addEventListener('pointerdown',()=>{ if(bgm&&audioCtx.state==='suspended') audio(); },{passive:true});

// ---------- 開關 ----------
function paintSound(){
  document.querySelectorAll('[data-snd]').forEach(b=>{ const m=b.dataset.snd==='bgm', on=m?bgmOn:soundOn; b.setAttribute('aria-pressed',on); b.classList.toggle('on',on); b.title=`${m?'音樂':'音效'}：${on?'開':'關'}（點一下切換）`;
    const t=b.querySelector('span'); if(t) t.textContent=on?'開':'關'; });
  const v=document.getElementById('bVol'); if(v) v.value=Math.round(bgmVol*100);
}
document.addEventListener('click',e=>{ const b=e.target.closest('[data-snd]'); if(!b) return;
  if(b.dataset.snd==='bgm'){ bgmOn=!bgmOn; localStorage.setItem(LS_BGM,bgmOn?'1':'0'); bgmOn?bgmStart():bgmStop(); }
  else { document.getElementById('soundBtn').click(); if(soundOn) sfx('play'); }
  paintSound(); });
document.getElementById('bVol').addEventListener('input',e=>{ bgmVol=e.target.value/100; localStorage.setItem(LS_BGMVOL,bgmVol); if(bgm){ const g=bgm.out.gain, t=audioCtx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(.0001,bgmVol),t,.05); } });
paintSound();

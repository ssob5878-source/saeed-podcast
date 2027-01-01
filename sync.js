'use strict';
/* Transcript alignment is estimated from script length, not audio analysis. */
(() => {
 const player=document.getElementById('ai-audio-player');
 const panel=document.getElementById('sync-panel');
 const box=document.getElementById('sync-text');
 let parts=[],total=0,active=null;
 function highlight(part){
  if(active===part)return;
  if(active){active.el.classList.remove('on');active.el.removeAttribute('aria-current')}
  active=part;
  if(!part)return;
  part.el.classList.add('on');part.el.setAttribute('aria-current','true');
  const top=part.el.getBoundingClientRect().top-box.getBoundingClientRect().top;
  if(top<0||top+part.el.offsetHeight>box.clientHeight){
   box.scrollTop+=top-box.clientHeight/3;
  }
 }
 function update(){
  if(!parts.length||!Number.isFinite(player.duration)||player.duration<=0){highlight(null);return}
  const at=Math.min(total,Math.max(0,player.currentTime/player.duration*total));
  highlight(parts.find(p=>at<p.end)||parts.at(-1));
 }
 for(const event of ['loadedmetadata','durationchange','timeupdate','seeking','seeked','ended'])player.addEventListener(event,update);
 player.addEventListener('emptied',()=>highlight(null));
 window.podSync=(script,{duo=false}={})=>{
  highlight(null);parts=[];total=0;box.replaceChildren();
  const turns=window.PodcastGemini.parseTurns(script);
  for(const turn of turns){
   const sentences=turn.text.split(/\n+|(?<=[.!؟?؛])\s+/u).map(s=>s.trim()).filter(Boolean);
   for(const sentence of sentences){
    const el=document.createElement('button');el.type='button';
    el.textContent=(duo?(turn.speaker===2?'الشارح: ':'السائل: '):'')+sentence;
    const part={el,start:total};
    total+=Math.max(1,sentence.length);part.end=total;parts.push(part);
    el.addEventListener('click',()=>{
     if(!Number.isFinite(player.duration)||player.duration<=0)return;
     player.currentTime=part.start/total*player.duration;
     highlight(part);player.play().catch(()=>{});
    });
    box.append(el);
   }
  }
  panel.hidden=!parts.length;
  box.scrollTop=0;update();
 };
})();

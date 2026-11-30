// Interaction layer: original implementation of patterns studied in MicroKit and Bencho.
// Everything here is presentation only. It is inert outside a browser and under reduced motion.
const OUT='cubic-bezier(.22,1,.36,1)',GLIDE='cubic-bezier(.32,.72,0,1)',SPRING='cubic-bezier(.34,1.56,.64,1)';
const NOOP={afterPaint(){},overlayShown(){},overlayClosing(){},quickOpened(){},themeChanged(){}};
export function createMotion(){
 if(typeof Element==='undefined'||typeof matchMedia==='undefined')return NOOP;
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const finePointer=()=>matchMedia('(hover: hover) and (pointer: fine)').matches;
 const tabPositions=new Map();let lastPage=null,lastMetrics=[],overlayTab=null;
 function syncTabs(scope,page){
  scope.querySelectorAll('.tabs').forEach(list=>{
   const active=list.querySelector('.tab.active');let bar=list.querySelector(':scope>.tab-slider');
   if(!active){bar?.remove();return;}
   if(!bar){bar=document.createElement('span');bar.className='tab-slider';bar.setAttribute('aria-hidden','true');list.append(bar);}
   const next={x:active.offsetLeft,w:active.offsetWidth},key=list.closest('#overlay')?'overlay':page+'|'+(list.getAttribute('aria-label')||'tabs'),prev=tabPositions.get(key);
   bar.style.width=next.w+'px';bar.style.transform=`translateX(${next.x}px)`;tabPositions.set(key,next);
   if(prev&&prev.x!==next.x&&!reduced()){const left=Math.min(prev.x,next.x),reach=Math.max(prev.x+prev.w,next.x+next.w)-left;bar.animate([{transform:`translateX(${prev.x}px)`,width:prev.w+'px'},{transform:`translateX(${left}px)`,width:reach+'px',offset:.45},{transform:`translateX(${next.x}px)`,width:next.w+'px'}],{duration:420,easing:OUT});}
  });
 }
 function countMetrics(pageChanged){
  const items=[...document.querySelectorAll('.metric-number')],values=items.map(el=>el.textContent.trim());
  items.forEach((el,index)=>{
   const text=values[index];if(!/^\d+$/.test(text)||reduced())return;
   const target=Number(text),from=pageChanged?0:Number(lastMetrics[index]??target);if(from===target)return;
   el.setAttribute('aria-label',text);const started=performance.now(),duration=800;
   const step=now=>{if(!el.isConnected)return;const p=Math.min(1,(now-started)/duration),eased=p===1?1:1-Math.pow(2,-10*p);el.textContent=String(Math.round(from+(target-from)*eased)).padStart(text.length,'0');if(p<1)requestAnimationFrame(step);};
   el.textContent=String(from).padStart(text.length,'0');requestAnimationFrame(step);
  });
  lastMetrics=values;
 }
 function moveGlide(nav){
  const host=nav.closest('.sidebar-nav');if(!host)return;let glide=host.querySelector(':scope>.nav-glide');const fresh=!glide;
  if(fresh){glide=document.createElement('span');glide.className='nav-glide';glide.setAttribute('aria-hidden','true');host.prepend(glide);}
  const wasHidden=fresh||!glide.classList.contains('visible');if(wasHidden)glide.style.transition='opacity .18s ease';
  glide.style.height=nav.offsetHeight+'px';glide.style.width=nav.offsetWidth+'px';glide.style.transform=`translate(${nav.offsetLeft}px,${nav.offsetTop}px)`;
  if(wasHidden){void glide.offsetWidth;glide.style.transition='';}glide.classList.add('visible');
 }
 const hideGlide=host=>host?.querySelector(':scope>.nav-glide')?.classList.remove('visible');
 let leanFrame=0;
 function lean(host,y){cancelAnimationFrame(leanFrame);leanFrame=requestAnimationFrame(()=>{for(const nav of host.querySelectorAll('.nav')){if(y===null){nav.style.removeProperty('--lean');continue;}const r=nav.getBoundingClientRect(),d=(r.top+r.height/2-y)/46;nav.style.setProperty('--lean',(6*Math.exp(-d*d)).toFixed(2)+'px');}});}
 function bump(el){if(el&&!reduced())el.animate([{transform:'scale(.82)'},{transform:'scale(1.14)',offset:.55},{transform:'scale(1)'}],{duration:260,easing:'ease-out'});}
 document.addEventListener('pointerover',e=>{if(!finePointer()||reduced())return;const nav=e.target.closest?.('.sidebar-nav .nav');if(nav)moveGlide(nav);});
 document.addEventListener('pointerout',e=>{const host=e.target.closest?.('.sidebar-nav');if(host&&!host.contains(e.relatedTarget)){hideGlide(host);lean(host,null);}});
 document.addEventListener('pointermove',e=>{if(!finePointer()||reduced())return;const host=e.target.closest?.('.sidebar-nav');if(host)lean(host,e.clientY);},{passive:true});
 document.addEventListener('change',e=>{const el=e.target;if(el.type!=='checkbox')return;const key=el.dataset.permission,id=el.id;requestAnimationFrame(()=>bump(key?document.querySelector(`[data-permission="${key}"]`):id?document.getElementById(id):el));});
 const zoneOf=e=>e.target.closest?.('.upload-zone');
 document.addEventListener('dragover',e=>{const zone=zoneOf(e);if(zone){e.preventDefault();zone.classList.add('dragging');}});
 document.addEventListener('dragleave',e=>{const zone=zoneOf(e);if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove('dragging');});
 document.addEventListener('drop',e=>{const zone=zoneOf(e);if(!zone)return;e.preventDefault();zone.classList.remove('dragging');const input=zone.querySelector('input[type=file]');if(input&&e.dataTransfer?.files.length){input.files=e.dataTransfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));}});
 const overlay=()=>document.querySelector('#overlay');
 return {
  afterPaint(page){const changed=page!==lastPage;if(changed)for(const key of tabPositions.keys())if(key!=='overlay')tabPositions.delete(key);lastPage=page;syncTabs(document.querySelector('#app'),page);countMetrics(changed);},
  overlayShown(first){
   const host=overlay(),drawer=host.querySelector('.drawer'),panel=drawer||host.querySelector('.modal'),backdrop=host.firstElementChild,tab=host.querySelector('.tab.active')?.dataset.detailTab||null;
   if(first){tabPositions.delete('overlay');overlayTab=null;}
   syncTabs(host,'overlay');
   if(reduced()){overlayTab=tab;return;}
   if(first&&panel){backdrop?.animate([{opacity:0},{opacity:1}],{duration:200,easing:'ease-out'});panel.animate(drawer?[{transform:'translateX(36px)',opacity:.4},{transform:'none',opacity:1}]:[{transform:'translateY(14px) scale(.975)',opacity:0},{transform:'none',opacity:1}],{duration:340,easing:OUT});}
   else if(tab&&overlayTab&&tab!==overlayTab)host.querySelectorAll('.drawer-body>:not(.tabs)').forEach(el=>el.animate([{opacity:0,transform:'translateX(-5px)'},{opacity:1,transform:'none'}],{duration:280,easing:OUT}));
   overlayTab=tab;
  },
  overlayClosing(){
   const host=overlay();if(reduced()||!host.firstElementChild)return;
   const ghost=host.firstElementChild.cloneNode(true);ghost.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));ghost.classList.add('overlay-ghost');ghost.inert=true;ghost.setAttribute('aria-hidden','true');document.body.append(ghost);
   const drawer=ghost.querySelector('.drawer'),panel=drawer||ghost.querySelector('.modal');panel?.animate(drawer?[{transform:'none',opacity:1},{transform:'translateX(30px)',opacity:0}]:[{transform:'none',opacity:1},{transform:'scale(.98)',opacity:0}],{duration:180,easing:'ease-in',fill:'forwards'});
   ghost.animate([{opacity:1},{opacity:0}],{duration:190,easing:'ease-out',fill:'forwards'}).onfinish=()=>ghost.remove();
  },
  quickOpened(dialog){
   if(reduced())return;const trigger=document.querySelector('.quick-trigger')?.getBoundingClientRect(),box=dialog.getBoundingClientRect();
   if(trigger?.width){const x=trigger.left+trigger.width/2-(box.left+box.width/2),y=trigger.top+trigger.height/2-(box.top+box.height/2),scale=Math.max(.3,trigger.width/box.width);dialog.style.animation='none';dialog.animate([{transform:`translate(${x}px,${y}px) scale(${scale})`,opacity:0},{transform:'none',opacity:1}],{duration:320,easing:GLIDE});}
   dialog.querySelectorAll('.quick-result').forEach((row,i)=>row.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:240,delay:70+i*28,easing:OUT,fill:'backwards'}));
  },
  themeChanged(button){const drop=button?.querySelector('.theme-drop');if(drop&&!reduced())drop.animate([{width:'12px'},{width:'21px',offset:.45},{width:'12px'}],{duration:320,easing:OUT});},
 };
}

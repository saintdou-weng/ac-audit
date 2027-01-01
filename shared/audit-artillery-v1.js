/* Audit homepage: lazily mount the licensed local Wormstr CPU game; no audit data access. */
(()=>{'use strict';
function init(){
 const bar=document.getElementById('vhs-bar');if(!bar||document.getElementById('audit-artillery'))return;
 const host=document.createElement('section');host.id='audit-artillery';host.dataset.fx='off';host.dataset.vt='off';host.dataset.noswipe='1';bar.after(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<style>:host{display:block;margin:8px 0;font:600 14px system-ui;color:#e8f8f4}.panel{background:#122a3d;border:1px solid #7795a8;border-radius:12px;overflow:hidden}summary{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;cursor:pointer;list-style:none;font-size:15px}summary::-webkit-details-marker{display:none}summary:after{content:'展開 ▾';color:#b9e4ec;font-size:12px}details[open] summary:after{content:'收起 ▴'}.stage{padding:7px}.game{width:100%;height:clamp(465px,76svh,780px);display:block;border:0;border-radius:10px;background:#203d43;touch-action:manipulation}.toolbar{padding:6px 0 0;display:flex;align-items:center;gap:7px;justify-content:flex-end;flex-wrap:wrap}.toolbar button,.toolbar a{font:700 12px system-ui;min-height:38px;display:inline-flex;align-items:center;justify-content:center;padding:7px 12px;background:#244657;border:1px solid #85a6af;border-radius:8px;color:#eefbfa;text-decoration:none;cursor:pointer}.stage.full{position:fixed;inset:0;z-index:2147483600;padding:max(5px,env(safe-area-inset-top)) 5px max(5px,env(safe-area-inset-bottom));display:flex;flex-direction:column;background:#10232f}.stage.full .game,.stage:fullscreen .game{flex:1;height:auto;min-height:0}.stage:fullscreen{display:flex;flex-direction:column;background:#10232f;padding:5px}.stage.full .toolbar,.stage:fullscreen .toolbar{flex:none}.stage:fullscreen .toolbar a{display:none}@media(max-width:600px){.game{height:clamp(430px,72svh,680px)}summary{padding:10px 12px}}</style>
 <details class="panel"><summary>蟲族砲火 · Wormstr 單機版</summary><div class="stage"><div class="mount"></div><div class="toolbar"><button class="fullbtn" type="button">⛶ 全螢幕</button><a class="direct" href="games/wormstr/index.html?v=20270101.solo3">獨立開啟</a></div></div></details>`;
 const panel=root.querySelector('details'),stage=root.querySelector('.stage'),mount=root.querySelector('.mount'),btn=root.querySelector('.fullbtn');
 let frame=null,manualFull=false,oldOverflow='';
 function load(){if(frame)return;frame=document.createElement('iframe');frame.className='game';frame.title='蟲族砲火：Wormstr 單機版';frame.src='games/wormstr/index.html?v=20270101.solo3';frame.allowFullscreen=true;frame.setAttribute('allow','fullscreen');frame.setAttribute('sandbox','allow-scripts allow-same-origin');mount.replaceWith(frame)}
 function pause(){try{frame?.contentWindow?.postMessage('AUDIT_GAME_PAUSE',location.origin)}catch(e){}}
 panel.addEventListener('toggle',()=>{if(panel.open)load();else{pause();if(manualFull)exitFull()}});
 function exitFull(){if(manualFull){manualFull=false;stage.classList.remove('full');document.documentElement.style.overflow=oldOverflow;btn.textContent='⛶ 全螢幕'}}
 btn.onclick=async()=>{if(manualFull){exitFull();return}if(document.fullscreenElement){try{await document.exitFullscreen()}catch(e){}return}if(stage.requestFullscreen){try{await stage.requestFullscreen();btn.textContent='離開全螢幕';return}catch(e){}}oldOverflow=document.documentElement.style.overflow;stage.classList.add('full');document.documentElement.style.overflow='hidden';manualFull=true;btn.textContent='離開全螢幕'};
 document.addEventListener('fullscreenchange',()=>{if(!manualFull)btn.textContent=document.fullscreenElement?'離開全螢幕':'⛶ 全螢幕'});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&manualFull)exitFull()});
 if('IntersectionObserver'in window){new IntersectionObserver(es=>{if(!es[0].isIntersecting&&!manualFull&&!document.fullscreenElement)pause()},{threshold:0.05}).observe(host)}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
if(!document.getElementById('audit-artillery')){let n=0;const t=setInterval(()=>{init();if(document.getElementById('audit-artillery')||++n>30)clearInterval(t)},200)}
})();

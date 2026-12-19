/* Opt-in placement for existing navigation order; original handlers and keys stay in place. */
(function(){
'use strict';
const D=document;
const wired=new WeakSet();
const lang=(z,e,k)=>/^en/i.test(D.documentElement.lang)?e:/^(kh|km)/i.test(D.documentElement.lang)?k:z;
function bind(root){
 if(wired.has(root)||typeof HTMLDialogElement==='undefined')return;
 const toggle=root.querySelector(':scope > button'),panel=root.querySelector(':scope > .sec-order-panel');
 if(!toggle||!panel)return;
 wired.add(root);
 root.classList.add('vrt-compact-order');
 root.dataset.fx='off';root.dataset.vt='off';
 const mk=(title,fn)=>{const b=D.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;return b;};
 const dialog=D.createElement('dialog');dialog.className='vrt-order-dialog';dialog.setAttribute('data-noswipe','');dialog.dataset.fx='off';dialog.dataset.vt='off';
 const hdr=D.createElement('div'),heading=D.createElement('strong'),close=mk('×',()=>dialog.close());
 hdr.className='vrt-order-heading';hdr.append(heading,close);dialog.append(hdr,panel);root.append(dialog);
 const fx=mk('✦',()=>D.getElementById('sv-settings')?.click()),palette=mk('🎨',e=>{e.stopPropagation();if(window.vrtPalette?.open)window.vrtPalette.open(palette);else D.getElementById('vpBtn')?.click();});
 fx.hidden=palette.hidden=true;root.prepend(fx);root.insertBefore(palette,dialog);
 function render(){
  const name=lang('排序','Order','លំដាប់'),group=lang('分頁','Tabs','ផ្ទាំង'),end=lang('關閉並鎖定','Close and lock','បិទ និងចាក់សោ');
  const nativeFX=D.getElementById('sv-settings'),nativePalette=D.getElementById('vpBtn');
  const effectDialog=D.getElementById('sv-dialog');if(effectDialog&&!effectDialog.hasAttribute('data-noswipe'))effectDialog.setAttribute('data-noswipe','');
  for(const [p,n,t] of [[fx,nativeFX,lang('特效','Effects','បែបផែន')],[palette,nativePalette,lang('調色盤','Palette','ពណ៌')]]){
   p.hidden=!n;if(!n)continue;if(!n.classList.contains('vrt-order-native-proxy')){n.classList.add('vrt-order-native-proxy');n.tabIndex=-1;n.setAttribute('aria-hidden','true');}if(p.textContent!==t)p.textContent=t;
  }
  if(heading.textContent!==group)heading.textContent=group;dialog.setAttribute('aria-label',group);close.setAttribute('aria-label',end);
  if(toggle.textContent!==name)toggle.textContent=name;
  if(!panel.hidden&&!dialog.open&&root.isConnected){dialog.showModal();close.focus();}
  if(panel.hidden&&dialog.open)dialog.close();
 }
 dialog.addEventListener('close',()=>{if(!panel.hidden)toggle.click();toggle.focus({preventScroll:true});});
 panel.addEventListener('vrt-order-refresh',render);
 const child=new MutationObserver(render);
 child.observe(panel,{attributes:true,attributeFilter:['hidden']});
 child.observe(toggle,{childList:true,characterData:true,subtree:true});
 const life=new MutationObserver(()=>{if(!root.isConnected){child.disconnect();life.disconnect();if(dialog.open)dialog.close();}});
 life.observe(root.parentElement,{childList:true});
 render();
}
let queued=false;
function scan(){
 queued=false;
 for(const d of D.querySelectorAll('[data-vrt-compact-dock]')){
  const order=d.querySelector('[data-vrt-order-id]');if(order){bind(order);const palette=D.getElementById('vpBtn'),fx=D.getElementById('sv-settings');if((palette&&!palette.classList.contains('vrt-order-native-proxy'))||(fx&&!fx.classList.contains('vrt-order-native-proxy'))){order.querySelector('.sec-order-panel')?.dispatchEvent(new Event('vrt-order-refresh'));}}
 }
}
const css=D.createElement('style');
css.textContent=`.vrt-compact-order{display:flex;flex-wrap:wrap;align-items:center;gap:5px}.vrt-compact-order button{min-height:34px}.vrt-compact-order button[hidden]{display:none!important}.vrt-order-dialog{max-width:min(calc(100% - 20px),480px);width:480px;max-height:78vh;overflow:auto;box-sizing:border-box;color:var(--ink,#17243c);background:var(--card,#fff);border:1px solid var(--line,#829ab7);border-radius:12px;padding:10px}.vrt-order-dialog::backdrop{background:#0b1b33a6}.vrt-order-heading{display:flex;justify-content:space-between;align-items:center;gap:8px}.vrt-order-native-proxy{position:fixed!important;inset:auto!important;opacity:0!important;pointer-events:none!important;width:1px!important;height:1px!important;overflow:hidden!important}#sv-dialog select{appearance:auto;pointer-events:auto;min-height:34px}`;
D.head.append(css);
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{scan();for(const r of D.querySelectorAll('.vrt-compact-order'))r.querySelector('.sec-order-panel')?.dispatchEvent(new Event('vrt-order-refresh'));});}
new MutationObserver(schedule).observe(D.body,{childList:true,subtree:true});
new MutationObserver(schedule).observe(D.documentElement,{attributes:true,attributeFilter:['lang']});
scan();
})();

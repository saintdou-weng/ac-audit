/* Opt-in for navigation-only home grids. Reorders the original anchors. */
(function(){
'use strict';
const D=document, mounted=new WeakSet();
function attach(grid){
if(mounted.has(grid))return;
const scope=grid.dataset.vrtHomeNav;
if(!/^(audit|acc-flow)$/.test(scope))return;
mounted.add(grid);
const KEY='vrt_'+scope+'_home_card_order_v1',selector='a[href]:not([data-vrt-home-fixed])';
const labels={
 adjust:['🔒 調整首頁卡片','🔒 Arrange home cards','🔒 រៀបកាតទំព័រដើម'],
 lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 select:['選擇要移動的卡片','Pick a card to move','ជ្រើសកាតដើម្បីផ្លាស់ទី'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],
 up:['向上交換','Swap up','ប្ដូរឡើងលើ'],
 down:['向下交換','Swap down','ប្ដូរចុះក្រោម'],
 left:['向左交換','Swap left','ប្ដូរទៅឆ្វេង'],
 right:['向右交換','Swap right','ប្ដូរទៅស្ដាំ'],
 moved:['已交換','Swapped','បានប្ដូរ'],
 mem:['只記在這個瀏覽器。','Saved in this browser only.','រក្សាទុកក្នុងកម្មវិធីរុករកនេះ។']
};
const word=k=>labels[k][/^en/i.test(D.documentElement.lang)?1:/^(km|kh)/i.test(D.documentElement.lang)?2:0];
const elem=(tag,cl)=>{const e=D.createElement(tag);if(cl)e.className=cl;return e;};
const id=e=>{const link=e.getAttribute('href')||'';return /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.html(?:[?#][A-Za-z0-9_=&.-]+)?$/.test(link)?link:'';};
const cards=()=>[...grid.children].filter(e=>e.matches(selector)&&id(e));
const caption=e=>e.querySelector('.mz')?.textContent.trim()||[...e.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent.trim()).join(' ').trim()||id(e);
const read=()=>{try{const s=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(s)?[...new Set(s.filter(x=>typeof x==='string').slice(0,60))]:[];}catch(_){return[];}};
let order=read(),base=[],editing=false,selected='',painting=0,labelSig='', notice='';
function save(o){order=o.slice();try{localStorage.setItem(KEY,JSON.stringify(order));}catch(_){}}
function apply(){
 const current=cards(),map=new Map(current.map(e=>[id(e),e]));
 if(map.size!==current.length)return;
 const present=new Set(map.keys());base=[...base,...present].filter(k=>present.has(k)&&present.delete(k)); // first encounter is the unaltered render order
 const keys=new Set(map.keys()),next=[...order,...base].filter(k=>keys.delete(k)).map(k=>map.get(k));
 if(next.length!==current.length||next.every((e,i)=>e===current[i]))return;
 const slots=current.map(e=>{const n=D.createComment('home nav slot');e.before(n);return n;});
 next.forEach((e,i)=>slots[i].after(e));slots.forEach(e=>e.remove());
}
function neighbor(rows,key,dir){
 const pivot=rows.find(r=>r.key===key);if(!pivot)return null;
 const horizontal=dir==='left'||dir==='right';
 const sign=dir==='left'||dir==='up'?-1:1;
 return rows.map(r=>{
  const x=r.x-pivot.x,y=r.y-pivot.y;
  return {r,p:sign*(horizontal?x:y),s:Math.abs(horizontal?y:x)};
 }).filter(o=>o.p>4&&(!horizontal||o.s<=5)).sort((a,b)=>a.p-b.p||a.s-b.s)[0]?.r.key||null;
}
function geometry(){
 return cards().map(e=>{const r=e.getBoundingClientRect();return{key:id(e),x:r.left,y:r.top,w:r.width,h:r.height};}).filter(r=>r.w>0&&r.h>0);
}
const root=elem('div','vrt-home-card-order'),toggle=elem('button'),panel=elem('div','shco-panel'),pick=elem('select'),note=elem('span','shco-note'),live=elem('span','shco-live'),reset=elem('button');
root.id='vrt-home-card-order-'+scope;root.dataset.fx='off';root.dataset.vt='off';toggle.type=reset.type='button';
panel.id='vrt-home-card-order-panel-'+scope;panel.hidden=true;toggle.setAttribute('aria-controls',panel.id);
live.setAttribute('aria-live','polite');panel.append(pick);
const directions={};
for(const [k,a] of Object.entries({up:'↑',down:'↓',left:'←',right:'→'})){
 const b=elem('button');b.type='button';b.textContent=a;b.onclick=()=>swap(k);directions[k]=b;panel.append(b);
}
panel.append(reset,note,live);root.append(toggle,panel);grid.before(root);
toggle.onclick=()=>{editing=!editing;notice='';paint();if(editing)pick.focus();};
reset.onclick=()=>{if(!editing)return;save([]);notice='';refresh();};
pick.onchange=()=>{selected=pick.value;notice='';paint();};

 const rail=elem('div');rail.className='vrt-drag-rail';rail.setAttribute('aria-label','拖曳卡片');grid.append(rail);
 const handles=new Map();
 function updateHandles(){
   const hide=!editing||!visibleNow();if(rail.hidden!==hide)rail.hidden=hide;
   if(rail.hidden)return;
   const rect=grid.getBoundingClientRect();
   const list=cards(),active=new Set(list.map(id));
   for(const [k,b] of handles)if(!active.has(k)){b.remove();handles.delete(k);}
   for(const a of list){
     const k=id(a);let b=handles.get(k);
     if(!b){
       b=elem('button');b.type='button';b.textContent='⠿';b.className='vrt-drag-handle';rail.append(b);handles.set(k,b);
       b.onpointerdown=e=>{
         if(!editing||e.button!==0)return;e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);
         selected=k;paint();
       };
       b.onpointerup=e=>{
         if(!editing||!b.hasPointerCapture(e.pointerId))return;
         b.releasePointerCapture(e.pointerId);
         const list=cards(),target=list.find(el=>{const box=el.getBoundingClientRect();return e.clientX>=box.left&&e.clientX<=box.right&&e.clientY>=box.top&&e.clientY<=box.bottom;});
         const keys=list.map(id),i=keys.indexOf(k),j=target?keys.indexOf(id(target)):-1;
         if(i<0||j<0||i===j)return;
         [keys[i],keys[j]]=[keys[j],keys[i]];save(keys);notice=word('moved')+': '+caption(list[i])+' ⇄ '+caption(list[j]);refresh();
       };
     }
     const r=a.getBoundingClientRect();
     const label='↕ '+caption(a); if(b.title!==label){b.title=label;b.setAttribute('aria-label',label);}
     const x=Math.round(r.right-rect.left-34),y=Math.round(r.top-rect.top+2);
     if(b.dataset.xy!==x+','+y){b.dataset.xy=x+','+y;b.style.transform='translate('+x+'px,'+y+'px)';}
   }
 }
 function visibleNow(){return cards().length>1&&grid.getClientRects().length>0;}

function swap(dir){
 if(!editing)return;
 const other=neighbor(geometry(),selected,dir);if(!other)return;
 const current=cards(),keys=current.map(id),i=keys.indexOf(selected),j=keys.indexOf(other);
 if(i<0||j<0||i===j)return;
 [keys[i],keys[j]]=[keys[j],keys[i]];save(keys);
 notice=word('moved')+': '+caption(current[i])+' ⇄ '+caption(current[j]);refresh();
}
function put(e,s){if(e.textContent!==s)e.textContent=s;}
function paint(){
 const current=cards(),visible=current.length>1&&grid.getClientRects().length>0;
 root.hidden=!visible;panel.hidden=!editing;toggle.setAttribute('aria-expanded',String(editing));
 put(toggle,word(editing?'lock':'adjust'));put(reset,word('reset'));put(note,word('mem'));put(live,notice);
 pick.setAttribute('aria-label',word('select'));
 if(!current.some(e=>id(e)===selected))selected=current[0]?id(current[0]):'';
 const terms=current.map(e=>[id(e),caption(e)]),sig=JSON.stringify(terms);
 if(sig!==labelSig){
  labelSig=sig;pick.replaceChildren(...terms.map(([k,v])=>{const o=elem('option');o.value=k;o.textContent=v;return o;}));
 }
 pick.value=selected;
 for(const e of current)e.classList.toggle('shco-selected',editing&&id(e)===selected);
 updateHandles();
 if(!editing||!visible)return;
 const g=geometry();
 for(const [k,b] of Object.entries(directions)){
  b.setAttribute('aria-label',word(k));b.title=word(k);b.disabled=!neighbor(g,selected,k);
 }
}
function refresh(){apply();paint();}
function later(){if(!painting)painting=requestAnimationFrame(()=>{painting=0;refresh();});}
const localObserver=new MutationObserver(later);localObserver.observe(grid,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','hidden','inert']});
const lifecycle=new MutationObserver(()=>{if(!grid.isConnected){lifecycle.disconnect();localObserver.disconnect();languageObserver.disconnect();resizeObserver?.disconnect();window.removeEventListener('resize',later);root.remove();}}); lifecycle.observe(D.getElementById('appMain')||grid.parentElement,{childList:true});
const languageObserver=new MutationObserver(later);languageObserver.observe(D.documentElement,{attributes:true,attributeFilter:['lang']});
const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(later):null;resizeObserver?.observe(grid);
window.addEventListener('resize',later,{passive:true});refresh();
}
const scan=()=>D.querySelectorAll('[data-vrt-home-nav]').forEach(attach);scan();
const acc=D.getElementById('appMain');if(acc)new MutationObserver(scan).observe(acc,{childList:true});
const css=D.createElement('style');css.textContent=`.vrt-home-card-order{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px;max-width:100%;font:inherit}.vrt-home-card-order[hidden],.vrt-home-card-order .shco-panel[hidden]{display:none!important}.vrt-home-card-order .shco-panel{display:flex;flex-wrap:wrap;gap:4px;align-items:center;max-width:100%}.vrt-home-card-order button,.vrt-home-card-order select{box-sizing:border-box;min-height:34px;max-width:100%;font:inherit;background:var(--card,#fff);color:var(--ink,#17243c);border:1px solid var(--line,#829ab7);border-radius:8px;padding:3px 7px}.vrt-home-card-order button:disabled{opacity:.4}.vrt-home-card-order .shco-note,.vrt-home-card-order .shco-live{font-size:11px}[data-vrt-home-nav]{position:relative}.vrt-drag-rail{position:absolute!important;inset:0!important;pointer-events:none;z-index:4;overflow:visible}.vrt-drag-rail[hidden]{display:none!important}.vrt-drag-handle{position:absolute;top:0;left:0;pointer-events:auto;touch-action:none;cursor:grab;border:1px solid #829ab7;border-radius:8px;background:#fff;color:#173044;width:32px;height:32px;padding:0;font-size:22px;line-height:1}.vrt-drag-handle:active{cursor:grabbing}.shco-selected{outline:2px solid #137fce!important;outline-offset:-3px}`;D.head.append(css);
})();

/* Home section controls are integrated in the existing home-card editor. */
(()=>{const d=document,id='psj-home-3d-layout-loader';if(window.top!==window||d.getElementById(id)||new URLSearchParams(location.search).has('qr'))return;const s=d.createElement('script');s.id=id;s.src='/ac-admin/shared/psj-home-3d-layout-v1.js?v=20261220.1';d.head.append(s);})();

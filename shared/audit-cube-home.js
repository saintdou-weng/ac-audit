/* Audit home: 3D cube with actual layer permutation, local history and on-demand rendering. */
(()=>{
'use strict';
const P=Math.PI,faces=[['R',0,1,'#e74348'],['L',0,-1,'#ef882a'],['U',1,1,'#f8f8ee'],['D',1,-1,'#f4cf35'],['F',2,1,'#26b875'],['B',2,-1,'#348bed']];
function rot(v,a,t){const b=(a+1)%3,c=(a+2)%3,w=v.slice(),s=Math.sin(t),k=Math.cos(t);w[b]=v[b]*k-v[c]*s;w[c]=v[b]*s+v[c]*k;return w}
function make(){const out=[];for(const [face,a,l,col] of faces)for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){const p=[0,0,0],n=[0,0,0];p[a]=l;p[(a+1)%3]=u;p[(a+2)%3]=v;n[a]=l;out.push({p,n,col,face})}return out}
function turn(st,a,l,d){return st.map(s=>s.p[a]===l?{...s,p:rot(s.p,a,d*P/2).map(Math.round),n:rot(s.n,a,d*P/2).map(Math.round)}:s)}
function solved(st){return faces.every(([f,a,l,col])=>(()=>{const v=st.filter(s=>s.n[a]===l);return v.every(s=>s.col===v[0].col)})())}
function mount(){
const doc=document,bar=doc.getElementById('vhs-bar');if(!bar||doc.getElementById('audit-cube-3d'))return;
const host=doc.createElement('section');host.id='audit-cube-3d';Object.assign(host.dataset,{fx:'off',vt:'off',noswipe:'1',nobrick:'1'});bar.after(host);
const root=host.attachShadow({mode:'open'});
root.innerHTML='<style>:host{display:block;width:100%;min-width:0;margin:8px 0;font:600 13px/1.4 system-ui,sans-serif;color:#ecf5ff}*{box-sizing:border-box}[hidden]{display:none!important}button,select{font:inherit;color:inherit;background:#25364d;border:1px solid #64778f;border-radius:8px;min-height:38px;padding:5px 9px;cursor:pointer;touch-action:manipulation}button[aria-pressed=true]{background:#206e83;border-color:#a1e4ef}.head{width:100%;display:flex;justify-content:space-between;background:linear-gradient(120deg,#182b47,#304054);font-weight:800}.body{background:#111e30;border:1px solid #617287;border-radius:0 0 12px 12px;padding:8px}.stage{position:relative;height:clamp(235px,42vw,355px);background:radial-gradient(ellipse at 50% 42%,#384d66,#122034 70%);border-radius:9px;overflow:hidden}.stage canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}.stage canvas:active{cursor:grabbing}.tag{position:absolute;left:9px;top:8px;pointer-events:none;color:#e8f6fc;background:#102036b8;padding:4px 8px;border-radius:8px}.tools,.turns{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;align-items:center}.tools button{flex:1 1 auto}.turns button{flex:1;min-width:41px}.hint{font-size:12px;min-height:19px;color:#c3d8e7;margin:6px 0 0}.sel{border:2px solid #a6efff!important}.fullscreen{position:fixed;inset:0;z-index:2147483000;background:#111e30;padding:8px;overflow:auto}.fullscreen .stage{height:calc(100dvh - 210px);min-height:150px}/* fit desktop screens */.body:not(.fullscreen) .stage{height:min(clamp(235px,42vw,355px),max(150px,calc(100dvh - 240px)))}</style><button class="head" aria-expanded="true"><b></b><span></span></button><div class="body"><div class="stage"><canvas tabindex="0" aria-label="3D magic cube"></canvas><div class="tag" aria-live="polite"></div></div><div class="tools"><button data-b="random"></button><button data-b="hint"></button><button data-b="solve"></button><button data-b="spin" aria-pressed="false"></button><button data-b="undo"></button><button data-b="full"></button></div><div class="turns"></div><div class="tools"><button data-b="ccw">↶</button><button data-b="cw">↷</button><button data-b="mode"></button><button data-b="view"></button><button data-b="reset"></button></div><div class="hint"></div></div>';
const q=s=>root.querySelector(s),body=q('.body'),canvas=q('canvas'),g=canvas.getContext('2d'),btn=k=>q('[data-b='+k+']'),key='audit_cube_home_v1';
const lang=()=>{try{return localStorage.getItem('ac_audit_lang')||'zh'}catch{return 'zh'}},t=(z,e,k)=>lang()==='en'?e:lang()==='km'?k:z;
let orbitMode=false,st=make(),hist=[],queue=[],anim=null,raf=0,yaw=.65,pitch=.40,zoom=1,spin=false,selected='F',hit=[],drag=null,visible=true,dead=false,last=0;
let stored={};try{stored=JSON.parse(localStorage.getItem(key))||{}}catch{}
if(Array.isArray(stored.hist)&&stored.hist.length<=10000&&stored.hist.every(m=>Array.isArray(m)&&[0,1,2].includes(m[0])&&[-1,0,1].includes(m[1])&&[-1,1].includes(m[2]))){hist=stored.hist;hist.forEach(m=>st=turn(st,...m))}
spin=stored.spin===true; if(stored.open===false)body.hidden=true;
function save(){try{localStorage.setItem(key,JSON.stringify({hist,spin,open:!body.hidden}))}catch{}}
function faceMove(f,clock=true){const [,a,l]=faces.find(x=>x[0]===f);return [a,l,(clock?-1:1)*l]}
function notation(m){const f=faces.find(x=>x[1]===m[0]&&x[2]===m[1]);return f?f[0]+(m[2]===-m[1]?'':'′'):['M','E','S'][m[0]]+(m[2]===1?'':'′')}
function label(){
q('.head b').textContent=t('🧊 3D 魔術方塊','🧊 3D Magic Cube','🧊 គូប 3D');q('.head span').textContent=body.hidden?t('展開 ▾','Expand ▾','បើក ▾'):t('收起 ▴','Collapse ▴','បិទ ▴');q('.head').setAttribute('aria-expanded',String(!body.hidden));
const names={random:t('亂數','Scramble','ច្របល់'),hint:t('提示','Hint','ជំនួយ'),solve:t('自動完成','Auto solve','ដោះស្រាយ'),spin:spin?t('停止轉動','Stop spin','ឈប់បង្វិល'):t('自動轉動','Auto spin','បង្វិលស្វ័យប្រវត្តិ'),undo:t('上一步','Undo','ថយក្រោយ'),full:t('全螢幕','Full screen','ពេញអេក្រង់'),view:t('視角回正','Reset view','តម្រង់ទិដ្ឋភាព'),reset:t('完整重置','Reset solved','កំណត់ឡើងវិញ')};Object.entries(names).forEach(([k,v])=>btn(k).textContent=v);
btn('mode').textContent=orbitMode?t('視角拖曳','Orbit drag','បង្វិលទិដ្ឋភាព'):t('轉面拖曳','Face drag','បង្វិលផ្ទៃ');btn('spin').setAttribute('aria-pressed',String(spin));btn('ccw').textContent=selected+' ↶';btn('cw').textContent=selected+' ↷';
q('.hint').textContent=t('直接推動色塊的一行或一列，跟隨手指轉動；拖曳背景旋轉視角。','Drag a sticker row or column to turn with your finger. Drag outside the cube to orbit.','អូសផ្ទៃខាងក្រោយ ឬអូសផ្ទៃពណ៌ដើម្បីបង្វិល។');
q('.tag').textContent=(solved(st)?t('✓ 已完成','✓ Solved','✓ រួចរាល់'):t('步數','Moves','ជំហាន')+' '+hist.length);
root.querySelectorAll('[data-face]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.face===selected)));
}
for(const [f,a,l,col] of faces){const b=doc.createElement('button');b.dataset.face=f;b.textContent=f;b.style.borderColor=col;b.onclick=()=>{selected=f;label()};q('.turns').append(b)}
function view(v){return rot(rot(v,1,yaw),0,pitch)}
function project(v){const p=view(v),k=Math.min(canvas.width,canvas.height)*.18*zoom/(1-p[2]*.105);return [canvas.width/2+p[0]*k,canvas.height/2-p[1]*k,p[2]]}
function draw(){
if(!g||body.hidden||!visible)return;const r=canvas.getBoundingClientRect(),dpi=Math.min(2,devicePixelRatio||1),w=Math.round(r.width*dpi),h=Math.round(r.height*dpi);if(!w||!h)return;if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}g.clearRect(0,0,w,h);hit=[];
const a=drag?.preview||anim,theta=a?a.m[2]*P/2*a.f:0,polys=[];
for(const s of st){const n=s.n,p=s.p,axis=n.findIndex(x=>x),b=(axis+1)%3,c=(axis+2)%3;const center=p.map((v,i)=>v*.96+n[i]*.49);const tr=v=>a&&p[a.m[0]]===a.m[1]?rot(v,a.m[0],theta):v;const normal=view(tr(n));if(normal[2]<.001)continue;
const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{const z=center.slice();z[b]+=u*.46;z[c]+=v*.46;return project(tr(z))});polys.push({s,pts,z:pts.reduce((n,v)=>n+v[2],0)/4,face:faces.find(f=>f[1]===axis&&f[2]===n[axis])[0],shade:normal[2]});}
polys.sort((a,b)=>a.z-b.z);for(const o of polys){g.beginPath();o.pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=o.s.col;g.fill();g.lineWidth=Math.max(2,h*.009);g.strokeStyle='#131a25';g.stroke();g.fillStyle='rgba(0,0,0,'+((1-o.shade)*.22)+')';g.fill();if(o.face===selected){g.lineWidth=Math.max(1,h*.004);g.strokeStyle='#ffffff66';g.stroke()}hit.push(o)}
}
function pick(x,y){for(let i=hit.length-1;i>=0;i--){const o=hit[i];let side=0,ok=true;for(let j=0;j<4;j++){const a=o.pts[j],b=o.pts[(j+1)%4],v=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);if(v&&side&&Math.sign(v)!==side){ok=false;break}if(v)side=Math.sign(v)}if(ok)return o}return null}
function kick(m,kind='new'){if(anim||queue.length)return;queue.push({m,kind});wake()}
function frame(now){raf=0;if(dead||body.hidden||!visible||doc.hidden)return;let dt=Math.min(50,now-(last||now));last=now;if(spin&&!drag)yaw+=dt*.00040;if(!anim&&queue.length)anim={...queue.shift(),f:0,start:now};if(anim){let u=Math.min(1,(now-anim.start)/180);anim.f=(anim.from||0)+(1-(anim.from||0))*u*u*(3-2*u);if(u===1){const {m,kind}=anim;st=turn(st,...m);if(kind==='undo')hist.pop();else hist.push(m);if(solved(st))hist=[];anim=null;save();label()}}draw();if(anim||queue.length||spin)wake()}
function wake(){if(!raf&&!dead&&!body.hidden&&visible&&!doc.hidden)raf=requestAnimationFrame(frame)}
function cancel(){cancelAnimationFrame(raf);raf=0;last=0}
function solve(){if(anim||queue.length)return;queue=hist.slice().reverse().map(([a,l,d])=>({m:[a,l,-d],kind:'undo'}));wake()}
btn('random').onclick=()=>{if(anim||queue.length)return;let prior='';for(let i=0;i<22;i++){let f;do{f=faces[Math.floor(Math.random()*6)][0]}while(f===prior);prior=f;queue.push({m:faceMove(f,Math.random()>.5),kind:'new'})}wake()};
btn('hint').onclick=()=>{if(anim||queue.length||!hist.length)return;const [a,l,d]=hist[hist.length-1],m=[a,l,-d];if(m[1]!==0)selected=notation(m)[0];label();q('.hint').textContent=t('建議轉向：','Next move: ','បង្វិល៖ ')+notation(m);draw()};
btn('solve').onclick=solve;btn('undo').onclick=()=>{if(hist.length){const [a,l,d]=hist[hist.length-1];kick([a,l,-d],'undo')}};
btn('mode').onclick=()=>{orbitMode=!orbitMode;label();draw()};btn('spin').onclick=()=>{spin=!spin;save();label();wake()};btn('view').onclick=()=>{yaw=.65;pitch=.40;zoom=1;draw()};btn('reset').onclick=()=>{queue=[];anim=null;st=make();hist=[];save();label();draw()};btn('cw').onclick=()=>kick(faceMove(selected,true));btn('ccw').onclick=()=>kick(faceMove(selected,false));
btn('full').onclick=()=>{if(doc.fullscreenElement===host){doc.exitFullscreen?.().catch(()=>{});return}if(body.classList.contains('fullscreen')){body.classList.remove('fullscreen');wake();return}if(host.requestFullscreen){host.requestFullscreen().catch(()=>body.classList.toggle('fullscreen'))}else body.classList.toggle('fullscreen')};doc.addEventListener('fullscreenchange',()=>{body.classList.toggle('fullscreen',doc.fullscreenElement===host);wake()});
q('.head').onclick=()=>{body.hidden=!body.hidden;save();label();if(body.hidden)cancel();else{wake();if(innerWidth>=700)setTimeout(()=>{try{host.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(_){}},80)}};
// Project the actual sticker position through each possible row/column rotation.
function gesture(sticker,dx,dy){const n=sticker.s.n,p=sticker.s.p,center=p.map((v,i)=>v*.96+n[i]*.49),base=project(center);let winner=null;
 for(let axis=0;axis<3;axis++){if(n[axis])continue;let next=project(rot(center,axis,.12)),vx=(next[0]-base[0])/.12,vy=(next[1]-base[1])/.12,len=Math.hypot(vx,vy);if(len<1)continue;
 const dot=(dx*vx+dy*vy)/len,quality=Math.abs(dot);if(!winner||quality>winner.quality)winner={m:[axis,p[axis],dot>=0?1:-1],quality,f:Math.min(.97,quality/(len*Math.PI/2))}}
 return winner
}
function point(e){const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]}
canvas.addEventListener('pointerdown',e=>{if(anim||queue.length||drag)return;const [x,y]=point(e);drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:x,py:y,sticker:pick(x,y),orbit:orbitMode,yaw,pitch,preview:null};e.preventDefault();e.stopPropagation();canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();if(!drag.orbit&&drag.sticker){let [x,y]=point(e);if(Math.hypot(x-drag.px,y-drag.py)>3)drag.preview=gesture(drag.sticker,x-drag.px,y-drag.py);draw();return}yaw=drag.yaw+(e.clientX-drag.x)*.012;pitch=Math.max(-1.48,Math.min(1.48,drag.pitch+(e.clientY-drag.y)*.012));draw()});
canvas.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;let a=drag;drag=null;e.preventDefault();e.stopPropagation();if(a.sticker){selected=a.sticker.face;label();if(!a.orbit&&Math.hypot(e.clientX-a.x,e.clientY-a.y)>12){let [x,y]=point(e),g=a.preview||gesture(a.sticker,x-a.px,y-a.py);if(g){anim={m:g.m,kind:'new',f:g.f,from:g.f,start:performance.now()};wake()}}}draw()});canvas.addEventListener('pointercancel',()=>{drag=null;draw()});canvas.addEventListener('lostpointercapture',()=>{if(drag){drag=null;draw()}});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.65,Math.min(1.2,zoom-e.deltaY*.001));draw()},{passive:false});
canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='ArrowLeft'||e.key==='ArrowRight'){if(orbitMode){yaw+=e.key==='ArrowRight'?.2:-.2;draw()}else kick(faceMove(selected,e.key==='ArrowRight'))}else{pitch=Math.max(-1.48,Math.min(1.48,pitch+(e.key==='ArrowUp'?.15:-.15)));draw()}}});
new ResizeObserver(()=>wake()).observe(canvas);new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)wake();else cancel()}).observe(host);doc.addEventListener('visibilitychange',()=>doc.hidden?cancel():wake());doc.addEventListener('click',e=>{if(e.target.closest?.('.langbtn'))setTimeout(label,0)});window.addEventListener('pagehide',()=>{dead=true;cancel()});window.addEventListener('pageshow',()=>{dead=false;wake()});label();wake();
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount()}
if(typeof module!=='undefined')module.exports={make,turn,solved};
})();
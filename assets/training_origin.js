/* 培訓頁共用 v1（2027-01-01 Paul：生產培訓也要放進 HRA 和 GASCheck 的培訓；那兩邊不用看到其他驗廠資料，驗廠集中在 Audit）
   人資、生產兩頁最上面都有同一組切換，帶著來源（from=hra／gascheck）走；兩頁各自的資料、雲端不變。 */
(function(){'use strict';
var P=new URLSearchParams(location.search),from=P.get('from')||'',PROD=/vrt_prod_training/.test(location.pathname),EMB=from==='hra'||from==='gascheck';
var D=document,lang=function(){try{return LANG}catch(e){return 'zh'}},L=function(z,e,k){var l=lang();return l==='zh'?z:l==='en'?e:(k||e)};
window.TR_ORIGIN=EMB?from:'';
/* 從 HRA／GASCheck 進來時，課程備註裡的驗廠名稱不顯示（資料沒有改） */
window.trOriginNote=function(s){s=String(s||'');if(!EMB)return s;return s.split(/[；;]/).filter(function(x){return !/WSE|GRS|WRAP|驗廠|CAP\b|audit/i.test(x)}).join('；').trim()};
window.trOriginMat=function(x){return !EMB||x.cat!=='audit'};
var BACK={hra:['../ac-hra-portal/hra_portal_v2.html','← PSJ 人資平台','← PSJ HRA Portal','← PSJ HR'],gascheck:['../ac-gascheck/ac_gascheck_portal_v1.html','← PSJ 總務檢查','← PSJ GasCheck','← PSJ GasCheck']};
function href(f){return f+(from?'?from='+encodeURIComponent(from):'')}
function paint(){
  var h=D.querySelector('.hdr');if(!h)return;var b=D.getElementById('tr-switch');
  if(!b){b=D.createElement('nav');b.id='tr-switch';b.setAttribute('data-no-swipe','');h.insertAdjacentElement('afterend',b)}
  b.setAttribute('aria-label',L('培訓類別','Training type','ប្រភេទវគ្គ'));
  var A=[['vrt_training_v1.html','👥 '+L('人資培訓','HR training','វគ្គធនធានមនុស្ស'),!PROD],['vrt_prod_training_v1.html','🏭 '+(EMB?L('生產培訓','Production training','វគ្គផលិតកម្ម'):L('生產／驗廠培訓','Production / audit training','វគ្គផលិតកម្ម')),PROD]];
  b.replaceChildren.apply(b,A.map(function(x){var a=D.createElement('a');a.href=href(x[0]);a.textContent=x[1];if(x[2]){a.className='on';a.setAttribute('aria-current','page')}return a}));
  if(PROD&&EMB){
    D.documentElement.dataset.trainingOrigin=from;
    var t=L('PSJ 生產培訓計劃','PSJ Production Training Plan','PSJ ផែនការបណ្តុះបណ្តាលផលិតកម្ម'),y='';try{y=' '+VY()}catch(e){}
    ['ht','ph-h2'].forEach(function(i){var e=D.getElementById(i);if(e&&e.textContent!==t)e.textContent=t});if(D.title!==t+y)D.title=t+y;
    var c=BACK[from];D.querySelectorAll('a.ac-audit-back-btn').forEach(function(a){a.href=c[0];a.textContent=L(c[1],c[2],c[3])});
    D.querySelectorAll('.hdr-info a[href*="vrt_external"]').forEach(function(a){a.href='vrt_external_v1.html?from='+from});
  }
  if(EMB)D.querySelectorAll('.hdr-info a[href*="vrt_external"],#tr-external-link').forEach(function(a){a.href='vrt_external_v1.html?from='+from;var x='🤝 '+L('外部培訓','External training','បណ្តុះបណ្តាលខាងក្រៅ')+' →';if(a.textContent!==x)a.textContent=x});
}
var css=D.createElement('style');css.textContent='#tr-switch{display:flex;gap:6px;padding:8px 12px;flex-wrap:wrap}#tr-switch a{flex:1 1 140px;max-width:280px;text-align:center;text-decoration:none;font-weight:700;font-size:14px;line-height:1.25;padding:10px 12px;border-radius:12px;border:2px solid var(--accent,#2f6f57);color:var(--txt,#122337);background:var(--card,#fff)}#tr-switch a.on{background:var(--accent,#2f6f57);color:#fff}html[data-training-origin] [data-tr-audit-text]{display:none}@media print{#tr-switch{display:none}}';
D.head.appendChild(css);
function go(){paint();try{var o=window.applyI18n;if(typeof o==='function'&&!o._tro){var w=function(){var r=o.apply(this,arguments);paint();return r};w._tro=1;window.applyI18n=w}}catch(e){}paint()}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',go);else go();
window.trOriginPaint=paint;
})();

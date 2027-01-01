// Synthetic data only. Runs the Apps Script add-on with stubs.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict'),{test}=require('node:test');
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function env(now){const props={},trig=[],http=[],tg=[];let HR={trainings:[],records:{}},DB={tools:{}},fail={};
 const D=class extends Date{constructor(...a){a.length?super(...a):super(now)}static now(){return +new Date(now)}};
 const c=vm.createContext({console,Date:D,JSON,Math,
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>k in props?props[k]:null,setProperty:(k,v)=>{props[k]=v},deleteProperty:k=>{delete props[k]}})},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  Utilities:{formatDate:(d,z,f)=>{const x=new Date(+d+7*36e5).toISOString();return f==='H'?String(+x.slice(11,13)):f==='u'?String(new Date(+d+7*36e5).getUTCDay()||7):f==='d'?String(+x.slice(8,10)):f.replace('yyyy',x.slice(0,4)).replace('MM',x.slice(5,7)).replace('dd',x.slice(8,10)).replace('HH',x.slice(11,13)).replace('mm',x.slice(14,16)).replace('ss','00')}},
  ScriptApp:{getProjectTriggers:()=>trig.slice(),newTrigger:h=>({timeBased:()=>({after:()=>({create:()=>trig.push({getHandlerFunction:()=>h})})})}),deleteTrigger:t=>trig.splice(trig.indexOf(t),1)},
  UrlFetchApp:{fetch:(u,o)=>{const t=u.includes('bya4jZG')?'hra':'gc';http.push({t,b:JSON.parse(o.payload)});return {getContentText:()=>JSON.stringify(fail[t]?{ok:false,error:'x'}:{ok:true,messageId:1,data:{sent:true}}),getResponseCode:()=>200}}},
  getTrainingData_:()=>HR,getAuditDbFile_:()=>({getBlob:()=>({getDataAsString:()=>JSON.stringify(DB)}),setContent:s=>{DB=JSON.parse(s)}}),
  appendLog_(){},CFG:()=>'1',sendMessage_:(c,t)=>{tg.push(t);return{ok:true}},modLabel_:k=>k,recSig_:(k,r)=>r.id,AUDIT_MODULE_KEYS:['caps','certs'],jsonOut:x=>x,telegramErrorMessage_:()=>'',
  buildTrainingSummaryMsg_:d=>'SUM '+d.monthLabel+' <a href="old">Open Training Dashboard</a>',saveTrainingSummarySnapshot_(){}});
 vm.runInContext(R('gas/AC_AUDIT_v4_addon.gs')+'\n'+R('assets/ac_audit_engine.js'),c);
 return {c,props,trig,http,tg,fail,get HR(){return HR},set HR(v){HR=v},get DB(){return DB},set DB(v){DB=v}}}
const mon='2027-01-04T03:00:00Z',C=x=>JSON.parse(JSON.stringify(x));
const base={trainings:[{id:1,nameZH:'課程甲',months:{1:2,2:1,_years:{2027:{1:1,2:1}}}}],records:{'2026-12':[{id:'a',date:'2026-12-02',subject:'S1',attendees:5}]}};
test('HR change reaches both groups once, with the 2027 plan and no audit content',()=>{
 const e=env(mon),n=C(base);n.records['2027-01']=[{id:'b',date:'2027-01-04',subject:'消防 <x>',attendees:30}];n.records['2025-08']=[{id:'c',date:'2025-08-03',subject:'Old',attendees:10}];n.trainings[0].months._years[2027][1]=2;n.records['2026-12'][0].attendees=6;
 e.HR=n;e.DB={tools:{},certs:[{id:'z',standard:'WRAP'}],caps:[{id:'q',description:'NC'}]};e.c.v4TrainingDiff_(base,n);assert.equal(e.trig.length,1);assert.equal(e.http.length,0);
 e.props.V4_TRAIN_LAST='0';e.c.v4TrainTick();assert.deepEqual(e.http.map(h=>h.t),['hra','gc']);assert.equal(e.trig.length,0);
 const t=e.http[0].b.text;if(process.env.SHOW)console.log(t);assert.match(t,/新增 New <b>2<\/b> 場｜40/);assert.match(t,/2025-08 ＋1/);assert.match(t,/修改 Edited <b>1/);assert.match(t,/計劃更新 Plan <b>1<\/b> 格（2027）/);assert.match(t,/1 月 🟩🟩🟩🟩🟩 100%｜1\/1/);assert.match(t,/2027 年 .* 50%｜1\/2/);assert.match(t,/&lt;x&gt;/);
 assert.doesNotMatch(t,/WRAP|WSE|GRS|CAP|驗廠|稽核|Audit/);assert.match(JSON.stringify(e.http[1].b.buttons),/from=gascheck/);
 e.c.v4TrainFlush_();assert.equal(e.http.length,2);
});
test('production change from the page sync is picked up; nothing else triggers it',()=>{
 const e=env(mon),tools={vrtp_tr:{data:base.trainings,updatedAt:1},vrtp_rc:{data:base.records,updatedAt:1}},rc=C(base.records);rc['2027-01']=[{id:'p',date:'2027-01-04',subject:'Needle',attendees:12}];
 const m={tools:{}};e.c.v4AfterMerge_({tools,certs:[]},m,'x',{tools:{vrtp_rc:{data:rc,updatedAt:2}}});e.DB=m;e.props.V4_TRAIN_LAST='0';e.c.v4TrainTick();assert.equal(e.http.length,2);assert.match(e.http[0].b.text,/🏭 <b>生產培訓/);assert.doesNotMatch(e.http[0].b.text,/👥/);
 const k=env(mon);k.c.v4AfterMerge_({tools,certs:[]},{tools:{},certs:[{id:'n',title:'t'}]},'x',{tools:C(tools)});assert.equal(k.trig.length,0);
});
test('failed group is retried alone; nights and Sundays wait; saves in a row become one card',()=>{
 const e=env(mon),n=C(base);n.trainings[0].months[2]=3;e.HR=n;e.fail.gc=1;e.c.v4TrainingDiff_(base,n);e.props.V4_TRAIN_LAST='0';e.c.v4TrainTick();assert.ok(!e.props.V4_TRAIN_hra&&e.props.V4_TRAIN_gascheck);e.fail.gc=0;e.http.length=0;e.c.v4TrainFlush_();assert.deepEqual(e.http.map(h=>h.t),['gc']);
 const s=env('2027-01-03T03:00:00Z');s.HR=n;s.c.v4TrainingDiff_(base,n);s.props.V4_TRAIN_LAST='0';s.c.v4TrainTick();assert.equal(s.http.length,0);assert.ok(s.props.V4_TRAIN_hra);
 const r=env(mon);r.HR=n;r.c.v4TrainingDiff_(base,n);r.c.v4TrainingDiff_(base,n);r.c.v4TrainTick();assert.equal(r.http.length,0);assert.equal(r.trig.length,1);
 assert.equal(env(mon).c.v4TrainChanges_(base,C(base)).cells,0);
});
test('manual summary button goes to all three groups',()=>{const e=env(mon);const o=e.c.sendTrainingSummary_({monthLabel:'🏭 生產／驗廠培訓 Production training · Jan 2027'});assert.ok(o.ok);assert.equal(e.tg.length,1);assert.equal(e.http.length,2);assert.match(e.http[0].b.text,/生產培訓/);assert.match(e.http[0].b.text,/vrt_prod_training_v1\.html\?from=hra/);assert.doesNotMatch(e.http[0].b.text,/驗廠/)});
test('a January 2027 report does not reuse the 2026 plan',()=>{const e=env(mon),F=e.c.ACR.trainingFacts({trainings:[{id:1,nameZH:'x',months:{1:2}}],records:{}},{from:'2027-01-01',to:'2027-01-31',kind:'month'},new Date(mon));assert.equal(F.mo.plan,0);assert.ok(e.c.ACR.build({},{trainings:[{id:1,nameZH:'x',months:{1:2}}],records:{}},{period:'month',anchor:'2027-01-05',today:'2027-01-05'}))});
test('card has page links and blockquotes; HRA copy never looks like another module',()=>{const e=env(mon),n=C(base);n.records['2027-01']=[{id:'b',date:'2027-01-04',subject:'合約與福利 Contract welfare',attendees:3}];e.HR=n;e.c.v4TrainingDiff_(base,n);e.c.v4TrainFlush_(true);
 const [h,g]=e.http.map(x=>x.b.text);assert.match(h,/<blockquote>/);for(const x of [h,g])assert.match(x,/vrt_prod_training_v1\.html\?from=/);
 assert.doesNotMatch(h,/contract|合約|welfare|福利|summary|摘要/i);assert.match(g,/合約與福利 Contract welfare/);assert.equal(h.replace(/\u2060/g,'').replace(/from=hra/g,'from=gascheck'),g)});

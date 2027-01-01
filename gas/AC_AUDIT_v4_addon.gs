
// ═══════════════════════════════════════════════════════════════════
// AC AUDIT v4 ADDON — 週報／月報、資料更新通知、bot 問答與調整、報告歷史
// 這一段接在原本的 AC_Audit_Platform_GAS.gs 後面（同一個檔案）。
// 報告數字全部由 ACR（assets/ac_audit_engine.js，同一份程式碼貼在本檔最後）計算，網頁與 Telegram 一致。
// ═══════════════════════════════════════════════════════════════════
var V4_TZ = 'Asia/Phnom_Penh';
var V4_REPORT_URL = 'https://saintdou-weng.github.io/ac-audit/audit_dashboard_v1.html';
function v4Fmt_(d, f) { return Utilities.formatDate(d || new Date(), V4_TZ, f); }
function v4Today_() { return v4Fmt_(new Date(), 'yyyy-MM-dd'); }
function v4AddDays_(ymd, n) { var p = String(ymd).split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n, 12); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function v4LoadDb_() { try { var raw = getAuditDbFile_().getBlob().getDataAsString() || ''; return raw ? JSON.parse(raw) : {}; } catch (e) { return {}; } }
function v4SaveDb_(db) {
  db.meta = db.meta || {}; db.meta.updatedAt = Date.now(); db.meta.cloudSavedAt = new Date().toISOString();
  if (typeof vgCheckWrite_ === 'function') vgCheckWrite_(getAuditDbFile_(), JSON.stringify(db)); // VRT_GUARD 防清空（VRT_GUARD.gs），不可拿掉
  getAuditDbFile_().setContent(JSON.stringify(db));
  var props = PropertiesService.getScriptProperties();
  props.setProperty('AC_AUDIT_UPDATED_AT', String(db.meta.updatedAt));
  props.setProperty('AC_AUDIT_LAST_UPLOAD', v4Fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'));
}
function v4Training_() { try { return getTrainingData_(); } catch (e) { return { trainings: [], records: {} }; } }
function v4WithLock_(fn) { var lock = LockService.getScriptLock(); try { lock.waitLock(20000); } catch (e) {} try { return fn(); } finally { try { lock.releaseLock(); } catch (e2) {} } }

// ── 資料異動 feed ＋ 待通知 ──
function v4FeedEntries_(db, entries, silent) {
  if (!entries || !entries.length) return;
  var now = Date.now(), day = v4Today_(), hm = v4Fmt_(new Date(), 'HH:mm');
  entries.forEach(function (e) { e.at = day; e.time = hm; e.ts = now; });
  db.updates = entries.concat(db.updates || []).slice(0, 200);
  if (silent) return;
  var props = PropertiesService.getScriptProperties(), pend = [];
  try { pend = JSON.parse(props.getProperty('V4_PENDING') || '[]'); } catch (e) { pend = []; }
  pend = pend.concat(entries.map(function (e) { return { icon: e.icon, text: e.text, by: e.by || '' }; })).slice(-40);
  props.setProperty('V4_PENDING', JSON.stringify(pend));
}
var V4_MOD_ICON = { certs: '🏅', audits: '📋', caps: '🛠', assessments: '🧾', wse_assessment: '📋', grs_certs: '🏅', grs_tc: '🏅', grs_suppliers: '🏅', grs_trace: '🏅', documents: '🗄', dcc_control: '🗄', incoming_control: '🗄', policies: '📌', factory_rules: '📕', cambodia_law: '⚖️', incidents: '⚠️', damage_report: '⚠️', msg: '📧', calendar: '📅' };
function v4ModName_(k) { return k === 'certs' ? '驗廠證書' : k === 'calendar' ? '行事曆' : modLabel_(k); }
function v4Strip_(r) { var o = {}; for (var k in r) { if (k.charAt(0) !== '_' && k !== 'photos') o[k] = r[k]; } return JSON.stringify(o); }
/* upload_ 合併後呼叫：比對雲端原本與合併結果，寫入異動 feed */
function v4AfterMerge_(cloud, merged, reason, payload) {
  merged.updates = (cloud && cloud.updates) || merged.updates || [];
  merged.notes = (cloud && cloud.notes) || merged.notes || [];
  /* 嵌入工具資料 (tools)：每個工具留較新的那份，不再被合併丟掉 */
  var tools = {}, ct = (cloud && cloud.tools) || {}, pt = (payload && payload.tools) || {};
  Object.keys(ct).forEach(function (k) { tools[k] = ct[k]; });
  Object.keys(pt).forEach(function (k) { if (!tools[k] || Number(pt[k] && pt[k].updatedAt || 0) >= Number(tools[k].updatedAt || 0)) tools[k] = pt[k]; });
  if (Object.keys(tools).length) merged.tools = tools;
  var entries = [];
  AUDIT_MODULE_KEYS.forEach(function (k) {
    var before = {}, added = [], changed = [];
    ((cloud && cloud[k]) || []).forEach(function (r) { before[recSig_(k, r)] = r; });
    (merged[k] || []).forEach(function (r) { var s = recSig_(k, r); if (!before[s]) added.push(r); else if (v4Strip_(before[s]) !== v4Strip_(r)) changed.push(r); });
    var removed = ((cloud && cloud[k]) || []).length + added.length - (merged[k] || []).length;
    function nm(r) { return String(r.title || r.auditName || r.name || r.description || r.subject || r.standard || r.docNo || r.id || '').slice(0, 28); }
    if (added.length) entries.push({ mod: k, icon: V4_MOD_ICON[k] || '📄', text: v4ModName_(k) + ' 新增 ' + added.length + ' 筆' + (added.length <= 3 ? '：' + added.map(nm).join('、') : '（' + nm(added[0]) + ' 等）'), by: reason || '' });
    if (changed.length) entries.push({ mod: k, icon: V4_MOD_ICON[k] || '📄', text: v4ModName_(k) + ' 修改 ' + changed.length + ' 筆' + (changed.length <= 3 ? '：' + changed.map(nm).join('、') : ''), by: reason || '' });
    if (removed > 0) entries.push({ mod: k, icon: '🗑', text: v4ModName_(k) + ' 刪除 ' + removed + ' 筆', by: reason || '' });
  });
  /* 生產培訓存在 tools（vrtp_tr／vrtp_rc）：有變也進異動，並同步 HRA、GASCheck */
  try {
    var pd = function (T, k) { var v = T[k] && T[k].data; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; };
    if (ct.vrtp_rc || ct.vrtp_tr) {
      var D = v4TrainChanges_({ trainings: pd(ct, 'vrtp_tr') || [], records: pd(ct, 'vrtp_rc') || {} }, { trainings: pd(tools, 'vrtp_tr') || [], records: pd(tools, 'vrtp_rc') || {} }), pe = v4TrainEntries_(D, '生產');
      if (pe.length) { entries = entries.concat(pe); v4TrainQueue_('prod', D); }
    }
  } catch (te) { appendLog_('TRAIN_PROD_ERROR', te.message); }
  if (entries.length) v4FeedEntries_(merged, entries);
}
/* saveTrainingData_ 存檔後呼叫（人資培訓；網頁、系統自動、PPT 匯入都走這裡） */
function v4TrainingDiff_(old, data) {
  if (!old) return;
  var D = v4TrainChanges_(old, data), entries = v4TrainEntries_(D, '');
  if (!entries.length) return;
  v4WithLock_(function () { var db = v4LoadDb_(); v4FeedEntries_(db, entries); v4SaveDb_(db); });
  try { v4TrainQueue_('hr', D); } catch (e) { appendLog_('TRAIN_QUEUE_ERROR', e.message); }
}
/* 兩份培訓資料的差別：新增／修改／移除的場次、計劃格（每個年度都算）、新增課程 */
function v4TrainChanges_(old, data) {
  old = old || {}; data = data || {};
  var D = { add: [], mod: [], del: 0, by: {}, cells: 0, years: {}, courses: [], newT: 0 }, R0 = old.records || {}, R1 = data.records || {}, ms = {};
  Object.keys(R0).concat(Object.keys(R1)).forEach(function (m) { ms[m] = 1; });
  function sig(r) { return [String(r.date || '').slice(0, 10), String(r.subject || '').toLowerCase().trim(), r.time || ''].join('|'); }
  function body(r) { return [String(r.date || '').slice(0, 10), String(r.subject || '').trim(), r.time || '', r.trainer || '', r.dept || '', r.duration || '', r.participant || '', Number(r.attendees) || 0, Number(r.absences) || 0, r.remarks || '', (r.evidence || []).length].join('|'); }
  Object.keys(ms).sort().forEach(function (m) {
    var a = R0[m] || [], b = R1[m] || [], ids = {}, sg = {}, used = [], n = 0, att = 0;
    a.forEach(function (r, i) { if (r.id) ids[String(r.id)] = i; var k = sig(r); (sg[k] = sg[k] || []).push(i); });
    b.forEach(function (r) {
      var i = r.id && ids[String(r.id)] !== undefined && !used[ids[String(r.id)]] ? ids[String(r.id)] : -1;
      if (i < 0) (sg[sig(r)] || []).some(function (x) { if (!used[x]) { i = x; return true; } return false; });
      var it = { d: String(r.date || m).slice(0, 10), s: String(r.subject || '').slice(0, 40), a: Number(r.attendees) || 0 };
      if (i < 0) { D.add.push(it); n++; att += it.a; } else { used[i] = 1; if (body(a[i]) !== body(r)) D.mod.push(it); }
    });
    a.forEach(function (r, i) { if (!used[i]) D.del++; });
    if (n) D.by[m] = { n: n, att: att };
  });
  var T0 = {}, names = {}; (old.trainings || []).forEach(function (t) { T0[t.id] = t; });
  (data.trainings || []).forEach(function (t) {
    var b = T0[t.id]; if (!b) { D.newT++; return; }
    var ys = { 2026: 1 }; [b, t].forEach(function (x) { Object.keys(((x.months || {})._years) || {}).forEach(function (y) { ys[y] = 1; }); });
    Object.keys(ys).forEach(function (y) { var p = ACR.planOf(b, y), q = ACR.planOf(t, y); for (var i = 1; i <= 12; i++) if ((+p[i] || 0) !== (+q[i] || 0)) { D.cells++; D.years[y] = (D.years[y] || 0) + 1; names[t.nameZH || t.nameEN] = 1; } });
  });
  D.courses = Object.keys(names);
  return D;
}
function v4TrainEntries_(D, tag) {
  var out = [], T = tag ? tag + ' ' : '';
  Object.keys(D.by).sort().forEach(function (m) {
    var L = D.add.filter(function (r) { return r.d.slice(0, 7) === m; }), b = D.by[m];
    out.push({ mod: 'training', icon: tag ? '🏭' : '🎓', tr: tag ? null : { m: m, n: b.n, att: b.att }, text: T + '培訓記錄 ' + m + ' 新增 ' + b.n + ' 場' + (b.n <= 3 ? '：' + L.map(function (r) { return r.d.slice(5) + ' ' + r.s.slice(0, 24) + '（' + r.a + ' 人）'; }).join('、') : '') });
  });
  if (D.mod.length) out.push({ mod: 'training', icon: '✏️', text: T + '培訓記錄修改 ' + D.mod.length + ' 場' });
  if (D.del) out.push({ mod: 'training', icon: '🗑', text: T + '培訓記錄移除 ' + D.del + ' 場（重複或更正）' });
  if (D.cells) out.push({ mod: 'training', icon: '📋', text: T + '培訓計劃表更新 ' + D.cells + ' 格（' + D.courses.length + ' 門課的狀態）' });
  if (D.newT) out.push({ mod: 'training', icon: '➕', text: T + '培訓計劃新增 ' + D.newT + ' 門課' });
  return out;
}

/* ══ 培訓更新同步發到 HRA、GASCheck 群組（2027-01-01 Paul）══
   「不管是從 HRA 或 GASCheck 更新 training，都會同步發出摘要，不管是系統或人為」；「其他驗廠資料集中在 Audit 就好」→ 卡片只有培訓。
   資料有變 → 排進兩邊各自的待發清單 → 約 3 分鐘沒有新變動就發（連續存好幾筆合成一則）；失敗的那一邊留著，每小時再試。
   經由 HRA、GASCheck 自己的 bot 發（呼叫各平台的 /exec），這裡不需要它們的 token。 */
var V4_TRAIN_TO = {
  hra: { url: 'https://script.google.com/macros/s/AKfycbya4jZG7YixRmumt9vKA-5Cv92jP8fi_o4toiU-8J2exQCYBhBsLOtN4kX9hoKqzp12/exec' },
  gascheck: { url: 'https://script.google.com/macros/s/AKfycbzRsf_DuYJu0kXxqefR8qbLWhO7uz2flCY7jkPQQ73ZMwptcHDwrtJnhBQFwxG_EM3v/exec' }
};
var V4_TRAIN_PAGE = { hr: 'https://saintdou-weng.github.io/ac-audit/vrt_training_v1.html', prod: 'https://saintdou-weng.github.io/ac-audit/vrt_prod_training_v1.html' };
function v4TrainPend_(t) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('V4_TRAIN_' + t) || '{}') || {}; } catch (e) { return {}; } }
function v4TrainPut_(t, o) { var p = PropertiesService.getScriptProperties(); if (!o || !Object.keys(o).length) p.deleteProperty('V4_TRAIN_' + t); else p.setProperty('V4_TRAIN_' + t, JSON.stringify(o)); }
function v4TrainMerge_(a, D) {
  a = a || { add: [], n: 0, att: 0, mod: 0, del: 0, by: {}, cells: 0, years: {}, courses: [], newT: 0 };
  a.add = D.add.concat(a.add).slice(0, 6); a.n += D.add.length; a.att += D.add.reduce(function (s, r) { return s + r.a; }, 0);
  a.mod += D.mod.length; a.del += D.del; a.cells += D.cells; a.newT += D.newT;
  Object.keys(D.by).forEach(function (m) { a.by[m] = (a.by[m] || 0) + D.by[m].n; });
  Object.keys(D.years).forEach(function (y) { a.years[y] = (a.years[y] || 0) + D.years[y]; });
  D.courses.forEach(function (c) { c = String(c).slice(0, 20); if (a.courses.indexOf(c) < 0 && a.courses.length < 6) a.courses.push(c); });
  return a;
}
function v4TrainQueue_(kind, D) {
  Object.keys(V4_TRAIN_TO).forEach(function (t) { var o = v4TrainPend_(t); o[kind] = v4TrainMerge_(o[kind], D); v4TrainPut_(t, o); });
  PropertiesService.getScriptProperties().setProperty('V4_TRAIN_LAST', String(Date.now()));
  v4TrainSchedule_();
}
function v4TrainSchedule_() {
  try { if (!ScriptApp.getProjectTriggers().some(function (x) { return x.getHandlerFunction() === 'v4TrainTick'; })) ScriptApp.newTrigger('v4TrainTick').timeBased().after(3 * 60 * 1000).create(); }
  catch (e) { appendLog_('TRAIN_TRIGGER_ERROR', e.message); } /* 建不起來也沒關係：每小時的排程會發 */
}
function v4TrainTick() {
  ScriptApp.getProjectTriggers().forEach(function (x) { if (x.getHandlerFunction() === 'v4TrainTick') ScriptApp.deleteTrigger(x); });
  if (Date.now() - Number(PropertiesService.getScriptProperties().getProperty('V4_TRAIN_LAST') || 0) < 100000) { v4TrainSchedule_(); return; }
  v4TrainFlush_();
}
/* 週日和晚上不吵群組：留到下一個時段由每小時排程發 */
function v4TrainQuiet_() { var H = Number(v4Fmt_(new Date(), 'H')); return Number(v4Fmt_(new Date(), 'u')) === 7 || H < 7 || H > 18; }
function v4TrainFlush_(force) {
  var out = {}; if (!force && v4TrainQuiet_()) return { quiet: true };
  var has = Object.keys(V4_TRAIN_TO).filter(function (t) { return Object.keys(v4TrainPend_(t)).length; }); if (!has.length) return { none: true };
  return v4WithLock_(function () {
    var facts = null;
    has.forEach(function (t) {
      var o = v4TrainPend_(t); if (!Object.keys(o).length) return;
      facts = facts || { hr: v4Training_(), prod: v4ProdTraining_() };
      var r = v4TrainSend_(t, v4TrainCard_(t, o, facts)); out[t] = r.ok;
      if (r.ok) { if (JSON.stringify(v4TrainPend_(t)) === JSON.stringify(o)) v4TrainPut_(t, null); else v4TrainSchedule_(); } else appendLog_('TRAIN_SEND_ERROR', t + ' ' + r.error);
    });
    return out;
  });
}
function v4ProdTraining_() { var T = (v4LoadDb_().tools) || {}; function g(k) { var v = T[k] && T[k].data; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; } return { trainings: g('vrtp_tr') || [], records: g('vrtp_rc') || {} }; }
function v4TrainSend_(t, text) {
  try {
    var portal = t === 'hra' ? 'https://saintdou-weng.github.io/ac-hra-portal/hra_portal_v2.html' : 'https://saintdou-weng.github.io/ac-gascheck/ac_gascheck_portal_v1.html';
    /* HRA 不收外來按鈕，所以網頁連結直接放在文字裡；有 blockquote 的卡片 HRA 不會再改版面 */
    if (text.indexOf(V4_TRAIN_PAGE.hr + '?from=') < 0 || text.indexOf(V4_TRAIN_PAGE.prod + '?from=') < 0) text += '\n🔗 <a href="' + V4_TRAIN_PAGE.hr + '?from=' + t + '">人資培訓 HR</a>｜<a href="' + V4_TRAIN_PAGE.prod + '?from=' + t + '">生產培訓 Production</a>';
    if (t === 'hra') text = v4TrainHraText_(text);
    var body = { action: 'telegram', type: 'notify', tool: 'training', module: 'training', messageType: 'summary', lang: 'both', parseMode: 'HTML', parse_mode: 'HTML', text: text,
      buttons: [[{ text: '👥 HR training', url: V4_TRAIN_PAGE.hr + '?from=' + t }, { text: '🏭 Production', url: V4_TRAIN_PAGE.prod + '?from=' + t }], [{ text: '🏠 Main Portal', url: portal }]] };
    var r = UrlFetchApp.fetch(V4_TRAIN_TO[t].url, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify(body), muteHttpExceptions: true, followRedirects: true });
    var j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { return { ok: false, error: 'HTTP ' + r.getResponseCode() + ' not JSON' }; }
    var d = j.data || {}, ok = j.ok === true && d.sent !== false && j.sent !== false;
    return { ok: ok, error: ok ? '' : String(j.error || d.error || j.msg || 'not sent').slice(0, 160) };
  } catch (e2) { return { ok: false, error: String(e2 && e2.message || e2).slice(0, 160) }; }
}
/* HRA 後端會從文字猜模組，課程名稱裡的「合約／福利／人力…」會讓它誤記「該模組上月摘要已發」。
   在這些字中間放一個看不見的字元，畫面不變，月結檢查也不會被培訓卡影響。 */
function v4TrainHraText_(text) {
  var re = /employee\s*leave|attendance|contract|probation|onboarding|join|resign|maternity|pregnant|calendar|holiday|manpower|headcount|certificate|visa|welfare|suggestion|union|summary|report|approv|anomaly|dashboard|員工請假|請假單|出勤|考勤|合約|試用|入離職|入職|離職|孕婦|產假|行事曆|假日|人力|證件|簽證|福利|意見|摘要|報告|核可|待審|待核|異常/ig;
  return String(text).split(/(<[^>]*>)/).map(function (x) { return x.charAt(0) === '<' ? x : x.replace(re, function (w) { return w.charAt(0) + '\u2060' + w.slice(1); }); }).join('');
}
function v4TrainBar_(p) { var n = p == null ? 0 : Math.round(p / 20), c = p == null ? '⬜' : p >= 90 ? '🟩' : p >= 60 ? '🟨' : '🟥', o = ''; if (p > 0 && n < 1) n = 1; for (var i = 0; i < 5; i++) o += i < n ? c : '⬜'; return o; }
function v4TrainCard_(t, o, facts) {
  var E = ACR.esc, today = ACR.parse(v4Today_()), y = today.getFullYear(), m = today.getMonth() + 1, mm = y + '-' + (m < 10 ? '0' : '') + m;
  var P = { from: mm + '-01', to: mm + '-28', kind: 'month' }, L = ['🎓 <b>培訓更新 Training update</b>｜' + v4Fmt_(new Date(), 'MM-dd HH:mm')];
  [['hr', '👥 <b>人資培訓 HR</b>'], ['prod', '🏭 <b>生產培訓 Production</b>']].forEach(function (k) {
    var c = o[k[0]], F; if (!c) return;
    var H = L; L = []; H.push('', k[1]);
    if (c.n) {
      L.push('➕ 新增 New <b>' + c.n + '</b> 場' + (c.att ? '｜' + c.att + ' 人次 pax' : ''));
      c.add.slice(0, 5).forEach(function (r) { L.push('　• ' + E(r.d.slice(0, 4) === String(y) ? r.d.slice(5) : r.d) + ' ' + E(r.s) + (r.a ? '｜' + r.a + ' 人' : '')); });
      if (c.n > Math.min(5, c.add.length)) L.push('　… 另 more ' + (c.n - Math.min(5, c.add.length)) + ' 場');
      var old = Object.keys(c.by).filter(function (x) { return x < mm; }).sort(); if (old.length) L.push('🗂 補登 Back-filled：' + old.slice(-6).map(function (x) { return x + ' ＋' + c.by[x]; }).join('、') + (old.length > 6 ? ' …' : ''));
    }
    if (c.mod) L.push('✏️ 修改 Edited <b>' + c.mod + '</b> 場');
    if (c.del) L.push('🗑 移除 Removed <b>' + c.del + '</b> 場');
    if (c.newT) L.push('🆕 新課程 New courses <b>' + c.newT + '</b> 門');
    if (c.cells) L.push('📋 計劃更新 Plan <b>' + c.cells + '</b> 格（' + Object.keys(c.years).sort().join('、') + '）：' + E(c.courses.slice(0, 3).join('、')) + (c.courses.length > 3 ? '…' : ''));
    F = ACR.trainingFacts(facts[k[0]], P, today);
    var mo = F.mo, due = mo.plan - mo.cancel, yp = 0, yd = 0; F.byMonth.forEach(function (x) { yp += x.plan - x.cancel; yd += x.done; });
    if (!yp) L.push('⚪ ' + y + ' 年度計劃還沒填 Plan not set');
    else {
      L.push(m + ' 月 ' + v4TrainBar_(due ? mo.pct : null) + ' ' + (due ? mo.pct + '%｜' + mo.done + '/' + due + ' 門' : '沒有排課 none planned'));
      var yy = Math.round(yd / yp * 100); L.push(y + ' 年 ' + v4TrainBar_(yy) + ' ' + yy + '%｜' + yd + '/' + yp + ' 門');
    }
    L.push('📝 ' + y + ' 累計 YTD｜' + F.ytd.sessions + ' 場｜' + F.ytd.attendees + ' 人次');
    H.push('<blockquote>' + L.join('\n') + '</blockquote>'); L = H;
  });
  L.push('', '✅ 系統計算核對 Verified');
  return L.join('\n');
}
/* 手動按「發送摘要」：原本只發 Audit 群組，現在 HRA、GASCheck 也一起發（同名函式以這一份為準） */
function sendTrainingSummary_(data) {
  var msg = buildTrainingSummaryMsg_(data), res = sendMessage_(CFG('GROUP_CHAT_ID'), msg, null);
  if (!res || res.ok !== true) return jsonOut({ ok: false, status: 'error', error: telegramErrorMessage_(res), msg: telegramErrorMessage_(res), tg: res || null });
  saveTrainingSummarySnapshot_(data); appendLog_('TRAINING_SUMMARY', data.month || '');
  var prod = data.kind === 'prod' || /Production training/.test(String(data.monthLabel || '')), other = {}, d2 = {}, k; for (k in data) d2[k] = data[k];
  d2.monthLabel = String(data.monthLabel || data.month || '').replace('生產／驗廠培訓', '生產培訓');
  Object.keys(V4_TRAIN_TO).forEach(function (t) {
    var tx = buildTrainingSummaryMsg_(d2).replace(/<a href="[^"]*">Open Training Dashboard<\/a>/, '<a href="' + V4_TRAIN_PAGE[prod ? 'prod' : 'hr'] + '?from=' + t + '">Open Training Dashboard</a>');
    var r = v4TrainSend_(t, tx); other[t] = r.ok; if (!r.ok) appendLog_('TRAIN_SEND_ERROR', t + ' ' + r.error);
  });
  return jsonOut({ ok: true, status: 'ok', msg: 'Training summary sent', groups: other });
}

// ── 報告 ──
function v4Build_(kind, anchor) {
  var db = v4LoadDb_(), tr = v4Training_();
  var F = ACR.build(db, tr, { period: kind || 'week', anchor: anchor || v4Today_(), today: v4Today_(), now: v4Fmt_(new Date(), 'yyyy-MM-dd HH:mm') });
  return { F: F, text: ACR.toTelegram(F) };
}
function v4Keyboard_() {
  return [
    [{ text: '📊 報告中心 Reports', url: V4_REPORT_URL }, { text: '🎓 培訓 Training', url: moduleUrl_('vrt_training_v1.html') }],
    [{ text: '🏅 證書', callback_data: 'v4:cert' }, { text: '🛠 缺失', callback_data: 'v4:cap' }, { text: '🎓 培訓', callback_data: 'v4:train' }, { text: '📅 接下來', callback_data: 'v4:next' }],
    [{ text: '📂 AC Audit Portal', url: moduleUrl_('ac_audit_platform_v1.html') }]
  ];
}
function v4ReportsFile_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('V4_REPORTS_FILE_ID');
  if (id) { try { return DriveApp.getFileById(id); } catch (e) { props.deleteProperty('V4_REPORTS_FILE_ID'); } }
  var f = DriveApp.createFile('AC_AUDIT_REPORTS_JSON.txt', JSON.stringify({ list: [] }), MimeType.PLAIN_TEXT);
  props.setProperty('V4_REPORTS_FILE_ID', f.getId()); return f;
}
function v4ReportsLoad_() { try { var o = JSON.parse(v4ReportsFile_().getBlob().getDataAsString() || '{}'); if (!o.list) o.list = []; return o; } catch (e) { return { list: [] }; } }
function v4Archive_(F, text, auto, by) {
  var store = v4ReportsLoad_(), id = F.period.kind + ':' + F.period.key, prev = null;
  store.list = store.list.filter(function (r) { if (r.id === id) { prev = r; return false; } return true; });
  store.list.unshift({ id: id, kind: F.period.kind, key: F.period.key, label: F.period.label, from: F.period.from, to: F.period.to, sentAt: v4Fmt_(new Date(), 'yyyy-MM-dd HH:mm'), auto: !!auto, by: by || '', rev: prev ? (prev.rev || 1) + 1 : 1, light: F.light, headline: F.headline, text: text, facts: F });
  store.list = store.list.slice(0, 120);
  v4ReportsFile_().setContent(JSON.stringify(store));
}
function v4TrainingChart_(F) {
  var T = F.training, dt = Charts.newDataTable().addColumn(Charts.ColumnType.STRING, 'Month').addColumn(Charts.ColumnType.NUMBER, 'Planned').addColumn(Charts.ColumnType.NUMBER, 'Done');
  var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  T.byMonth.forEach(function (m) { dt.addRow([M[m.m - 1], m.plan - m.cancel, m.done]); });
  return Charts.newColumnChart().setDataTable(dt.build()).setColors(['#b7d3f6', '#0ca30c']).setTitle('VRT Training ' + T.year + ' - planned vs done (courses per month)').setDimensions(960, 440).setLegendPosition(Charts.Position.BOTTOM).build().getAs('image/png').setName('training.png');
}
function v4SendPhoto_(chatId, blob, caption) {
  try { return JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + CFG('BOT_TOKEN') + '/sendPhoto', { method: 'post', payload: { chat_id: String(chatId), caption: caption || '', photo: blob }, muteHttpExceptions: true }).getContentText()); } catch (e) { return null; }
}
function v4SendReport_(kind, anchor, chatId, auto, by) {
  var r = v4Build_(kind, anchor), chat = chatId || CFG('GROUP_CHAT_ID');
  var res = sendMessage_(chat, r.text, v4Keyboard_());
  if (!res || res.ok !== true) { appendLog_('V4_REPORT_ERROR', kind + ' ' + telegramErrorMessage_(res)); return { ok: false, error: telegramErrorMessage_(res) }; }
  if (kind === 'month' && r.F.training.courses) { try { v4SendPhoto_(chat, v4TrainingChart_(r.F), '🎓 ' + r.F.training.year + ' 培訓：每月計劃 vs 完成（門數）'); } catch (e) { appendLog_('V4_CHART_ERROR', e.message); } }
  try { v4Archive_(r.F, r.text, auto, by); } catch (e2) { appendLog_('V4_ARCHIVE_ERROR', e2.message); }
  /* 這期的 📌 備註用過就收掉 */
  try { v4WithLock_(function () { var db = v4LoadDb_(), ch = false; (db.notes || []).forEach(function (n) { if (!n.done && (!n.period || n.period === r.F.period.key)) { n.done = true; n.usedIn = r.F.period.key; ch = true; } }); if (ch) v4SaveDb_(db); }); } catch (e3) {}
  appendLog_('V4_REPORT', kind + ' ' + r.F.period.key + (auto ? ' auto' : ' manual'));
  return { ok: true, key: r.F.period.key, light: r.F.light, headline: r.F.headline };
}

// ── 每小時排程（掛在原本的 onAuditReminder 上）──
function v4Hourly_() {
  var props = PropertiesService.getScriptProperties(), now = new Date();
  var H = Number(v4Fmt_(now, 'H')), dow = Number(v4Fmt_(now, 'u')), dom = Number(v4Fmt_(now, 'd')), today = v4Today_();
  if (dow === 7) return;
  /* 1) 週報：週一早上 8 點發上一週；當天漏了，週二、三補發 */
  if (H >= 8 && dow <= 3) {
    var lastWeek = ACR.periodOf('week', v4AddDays_(today, -7));
    if (props.getProperty('V4_WEEKLY_SENT') !== lastWeek.key) { var w = v4SendReport_('week', lastWeek.from, null, true, 'auto'); if (w.ok) props.setProperty('V4_WEEKLY_SENT', lastWeek.key); }
  }
  /* 2) 月報：每月第一個上班日早上 8 點發上個月 */
  if (H >= 8 && dom <= 5) {
    var pm = ACR.periodOf('month', v4AddDays_(today.slice(0, 8) + '01', -1));
    if (props.getProperty('V4_MONTHLY_SENT') !== pm.key) { var m = v4SendReport_('month', pm.from, null, true, 'auto'); if (m.ok) props.setProperty('V4_MONTHLY_SENT', pm.key); }
  }
  /* 3) 到期提醒：只在碰到節點那天發一次 */
  if (H >= 8 && props.getProperty('V4_DAILY_SENT') !== today) {
    props.setProperty('V4_DAILY_SENT', today);
    try { v4LawCheck_(); } catch (lawErr) { appendLog_('V4_LAW_ERROR', lawErr.message); }
    var F = v4Build_('week', today).F, L = [];
    F.certs.list.forEach(function (c) { if (c.days != null && [90, 60, 30, 14, 7, 3, 1, 0].indexOf(c.days) >= 0) L.push((c.days <= 30 ? '🔴' : '🟡') + ' ' + ACR.esc(c.standard || c.name) + ' 證書 ' + c.expiryDate + ' 到期' + (c.days ? '，剩 ' + c.days + ' 天' : '，就是今天')); });
    F.caps.list.forEach(function (c) { if (c.days != null && [7, 3, 1, 0].indexOf(c.days) >= 0) L.push('🟡 缺失 <code>' + ACR.esc(c.id) + '</code> ' + ACR.esc(String(c.desc).slice(0, 26)) + ' ' + c.due + ' 到期' + (c.days ? '，剩 ' + c.days + ' 天' : '，就是今天')); });
    F.audits.upcoming.forEach(function (u) { if (u.kind === 'audit' && [30, 14, 7, 3, 1].indexOf(u.days) >= 0) L.push('📋 ' + ACR.esc(u.what) + ' ' + u.date + '，剩 ' + u.days + ' 天'); });
    if (L.length) sendMessage_(CFG('GROUP_CHAT_ID'), '⏰ <b>AC Audit 今日提醒 Reminder｜' + today + '</b>\n' + L.join('\n'), v4Keyboard_());
  }
  /* 4) 資料更新通知：有新異動才發，一小時最多一則 */
  if (H >= 7 && H <= 18) { v4FlushPending_(); try { v4TrainFlush_(); } catch (tf) { appendLog_('TRAIN_FLUSH_ERROR', tf.message); } }
}
function v4FlushPending_() {
  var props = PropertiesService.getScriptProperties(), pend = [];
  try { pend = JSON.parse(props.getProperty('V4_PENDING') || '[]'); } catch (e) { pend = []; }
  if (!pend.length) return false;
  var msg = v4PendingCard_(pend);
  var r = sendMessage_(CFG('GROUP_CHAT_ID'), msg, v4Keyboard_());
  if (r && r.ok) { props.setProperty('V4_PENDING', '[]'); return true; }
  return false;
}
/* 2026-11-25 Paul：資料更新通知要像 GASCheck 那樣有圖表和顏色輔助 —— 先總數，再每月一條色塊長條（場數＋人次），其他模組按類別各一行 */
function v4PendingCard_(pend) {
  var L = ['🔔 <b>AC Audit 資料更新 Data updated</b>｜' + v4Fmt_(new Date(), 'MM-dd HH:mm')];
  var tr = pend.filter(function (e) { return e.tr && e.tr.n; }), rest = pend.filter(function (e) { return !(e.tr && e.tr.n); });
  /* 舊格式（沒有 tr 欄位）的培訓訊息也解析進來 */
  rest = rest.filter(function (e) { var m = String(e.text || '').match(/^培訓記錄 (\d{4}-\d{2}) 新增 (\d+) 場/); if (!m) return true; var att = 0; String(e.text).replace(/（(\d+) 人）/g, function (_, x) { att += Number(x); }); tr.push({ tr: { m: m[1], n: Number(m[2]), att: att } }); return false; });
  if (tr.length) {
    var by = {}; tr.forEach(function (e) { var k = e.tr.m; if (!by[k]) by[k] = { n: 0, att: 0 }; by[k].n += e.tr.n; by[k].att += e.tr.att || 0; });
    var ms = Object.keys(by).sort(), N = 0, A = 0, yr = {}, mx = 0;
    ms.forEach(function (k) { N += by[k].n; A += by[k].att; var y = k.slice(0, 4); yr[y] = (yr[y] || 0) + by[k].n; if (by[k].n > mx) mx = by[k].n; });
    L.push('', '🎓 <b>培訓記錄 Training</b>　<b>＋' + N + '</b> 場 sessions' + (A && ms.every(function (k) { return by[k].att > 0; }) ? ' · ' + A + ' 人次' : '') + ' · ' + ms.length + ' 個月');
    L.push('📅 ' + Object.keys(yr).sort().map(function (y) { return y + ' <b>＋' + yr[y] + '</b>'; }).join('｜'));
    var dot = function (n) { return n >= 10 ? '🟩' : n >= 4 ? '🟨' : '🟧'; };
    var pad = function (v, w) { v = String(v); while (v.length < w) v = ' ' + v; return v; };
    var bar = function (n) { var w = Math.max(1, Math.round(n / (mx || 1) * 10)), o = ''; for (var i = 0; i < 10; i++) o += i < w ? '█' : '·'; return o; };
    var show = ms.length > 18 ? ms.slice(-18) : ms;
    if (ms.length > 18) L.push('<i>（只列最近 18 個月，其餘見上面年度合計）</i>');
    show.forEach(function (k) { L.push(dot(by[k].n) + '<code> ' + k + ' ' + bar(by[k].n) + pad(by[k].n, 3) + '場' + (by[k].att ? pad(by[k].att, 4) + '人' : '') + '</code>'); });
    L.push('<i>🟩 ≥10 場　🟨 4–9 場　🟧 1–3 場</i>');
  }
  if (rest.length) {
    var g = {}, ord = []; rest.forEach(function (e) { var k = e.mod || e.icon || '•'; if (!g[k]) { g[k] = []; ord.push(k); } g[k].push(e); });
    L.push('', '🗂 <b>其他更新 Other</b>');
    ord.forEach(function (k) { g[k].slice(-4).forEach(function (e) { L.push((e.icon || '•') + ' ' + ACR.esc(String(e.text).slice(0, 90))); }); if (g[k].length > 4) L.push('　… 另 ' + (g[k].length - 4) + ' 筆'); });
  }
  L.push('', '✅ 報告已照新資料重算 Reports recalculated');
  return L.join('\n');
}
// ── 調整資料（網頁與 bot 共用）──
function v4FindRec_(db, id) {
  var keys = AUDIT_MODULE_KEYS, i, j;
  for (i = 0; i < keys.length; i++) { var a = db[keys[i]] || []; for (j = 0; j < a.length; j++) { if (String(a[j].id).toLowerCase() === String(id).toLowerCase()) return { key: keys[i], rec: a[j] }; } }
  return null;
}
function v4Patch_(id, set, by, why, silent) {
  return v4WithLock_(function () {
    var db = v4LoadDb_(), hit = v4FindRec_(db, id);
    if (!hit) return { ok: false, error: '找不到編號 ' + id };
    var k = hit.key, r = hit.rec, oldSig = delKey_(k, r), changes = [], today = v4Today_();
    Object.keys(set || {}).forEach(function (f) { if (f === 'id' || f.charAt(0) === '_') return; var a = r[f] == null ? '' : r[f], b = set[f]; if (JSON.stringify(a) !== JSON.stringify(b)) { changes.push({ f: f, from: a, to: b }); r[f] = b; } });
    if (!changes.length) return { ok: true, unchanged: true, rec: r };
    r._updated = Date.now(); r._summarySentAt = r._summarySentAt || Date.now();
    if (k === 'certs') { r.history = r.history || []; changes.forEach(function (c) { if (c.f === 'expiryDate') r.history.push({ date: today, event: '到期日更新', note: (c.from || '未填') + ' → ' + c.to + (by ? '（' + by + '）' : '') }); else if (c.f !== 'verify' && c.f !== 'history') r.history.push({ date: today, event: '資料更新', note: c.f + '：' + String(c.to).slice(0, 60) + (by ? '（' + by + '）' : '') }); }); }
    else { r.log = r.log || []; r.log.push({ date: today, by: by || '', note: why || changes.map(function (c) { return c.f + '：' + String(c.from).slice(0, 30) + ' → ' + String(c.to).slice(0, 30); }).join('；') }); }
    db.meta = db.meta || {}; db.meta.deleted = db.meta.deleted || {};
    var newSig = delKey_(k, r);
    if (newSig !== oldSig) db.meta.deleted[oldSig] = Date.now();
    delete db.meta.deleted[newSig];
    var label = String(r.standard || r.title || r.name || r.description || '').slice(0, 24);
    v4FeedEntries_(db, [{ mod: k, icon: V4_MOD_ICON[k] || '📄', text: (why || (v4ModName_(k) + ' 修改')) + '：' + r.id + ' ' + label + '（' + changes.map(function (c) { return c.f === 'status' ? '狀態 ' + c.to : c.f === 'expiryDate' ? '到期日 ' + c.to : c.f === 'dueDate' ? '期限 ' + c.to : c.f; }).join('、') + '）', by: by || '' }], silent);
    v4SaveDb_(db);
    return { ok: true, rec: r, key: k, changes: changes };
  });
}
function v4AddRecord_(key, rec, by) {
  if (AUDIT_MODULE_KEYS.indexOf(key) < 0) return { ok: false, error: 'bad key' };
  return v4WithLock_(function () {
    var db = v4LoadDb_(); db[key] = db[key] || [];
    var pre = key === 'certs' ? 'CERT' : key === 'caps' ? 'CAP' : key === 'audits' ? 'AUD' : key === 'calendar' ? 'CAL' : key.toUpperCase();
    if (!rec.id) { var n = db[key].length + 1; do { rec.id = pre + '-' + ('00' + n).slice(-3); n++; } while (db[key].some(function (x) { return x.id === rec.id; })); }
    rec._created = Date.now(); rec._updated = Date.now(); rec._summarySentAt = Date.now();
    db[key].push(rec);
    v4FeedEntries_(db, [{ mod: key, icon: V4_MOD_ICON[key] || '📄', text: v4ModName_(key) + ' 新增：' + rec.id + ' ' + String(rec.standard || rec.title || rec.name || rec.description || '').slice(0, 30), by: by || '' }]);
    v4SaveDb_(db); return { ok: true, rec: rec };
  });
}
function v4Note_(text, period, by) {
  return v4WithLock_(function () { var db = v4LoadDb_(); db.notes = db.notes || []; var n = { id: 'N' + Date.now(), text: String(text).slice(0, 200), period: period || '', at: v4Today_(), by: by || '' }; db.notes.unshift(n); db.notes = db.notes.slice(0, 50); v4SaveDb_(db); return { ok: true, note: n }; });
}

// ── 網頁 API ──

/* ══ 培訓 PPT 匯入：把每張投影片的「課程／日期／人數／照片」寫回培訓記錄 ══ */
function v4Unesc_(t) { return String(t).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"); }
function v4PptImport_(driveId, by) {
  if (!driveId) return { ok: false, error: 'no driveId' };
  var file = DriveApp.getFileById(driveId), fname = file.getName().replace(/^.*__\d{8}_\d{6}__/, '');
  var parts = Utilities.unzip(file.getBlob().setContentType('application/zip')), map = {};
  parts.forEach(function (b) { map[b.getName()] = b; });
  var nums = Object.keys(map).map(function (n) { var m = n.match(/^ppt\/slides\/slide(\d+)\.xml$/); return m ? +m[1] : 0; }).filter(function (x) { return x; }).sort(function (a, b) { return a - b; });
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var use = {}, sl = [];
  nums.forEach(function (n) {
    var rel = map['ppt/slides/_rels/slide' + n + '.xml.rels'], imgs = [];
    if (rel) (rel.getDataAsString('UTF-8').match(/Target="[^"]*media\/[^"]+"/g) || []).forEach(function (t) { var nm = 'ppt/media/' + t.replace(/^.*media\//, '').replace(/"$/, ''); if (/\.(jpe?g|png)$/i.test(nm) && map[nm] && imgs.indexOf(nm) < 0) { imgs.push(nm); use[nm] = (use[nm] || 0) + 1; } });
    var xml = map['ppt/slides/slide' + n + '.xml'].getDataAsString('UTF-8');
    var paras = (xml.match(/<a:p(?: [^>]*)?>[\s\S]*?<\/a:p>/g) || []).map(function (p) { return v4Unesc_((p.match(/<a:t[^>]*>[^<]*<\/a:t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join('')).replace(/\s+/g, ' ').replace(/^ | $/g, ''); });
    sl.push({ n: n, paras: paras, imgs: imgs });
  });
  var sessions = [];
  sl.forEach(function (S) {
    var text = S.paras.join('\n');
    var mt = text.match(/Training\s*[:：]\s*(.+)/i), md = text.match(/Date\s*[:：]\s*(\d{1,2})\s*[-\/ ]\s*([A-Za-z]{3,9})\s*[-\/ ,]\s*(\d{4})/i);
    if (!mt || !md) return;
    var mo = MON[md[2].slice(0, 3).toLowerCase()]; if (!mo) return;
    var tm = text.match(/Time\s*[:：]?\s*(\d{1,2}[:.]\d{2})\s*[-–~]\s*(\d{1,2}[:.]\d{2})/i), tt = text.match(/Total\s*PPL\s*Attend\s*[:：]?\s*(\d+)/i);
    var dept = [], labs = ['Sew.', 'Cut.', 'W/H', 'QC', 'Pack', 'Other'];
    S.paras.forEach(function (p, i) { if (labs.indexOf(p) >= 0 && /^\d+$/.test(S.paras[i + 1] || '') && +S.paras[i + 1] > 0) dept.push(p.replace(/\.$/, '') + ' ' + S.paras[i + 1]); });
    var imgs = S.imgs.filter(function (nm) { return use[nm] < 3 && map[nm].getBytes().length >= 30000; }).sort(function (a, b) { return map[b].getBytes().length - map[a].getBytes().length; }).slice(0, 4);
    sessions.push({ slide: S.n, subject: mt[1].replace(/\s+/g, ' ').replace(/^ | $/g, ''), date: md[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + md[1]).slice(-2), time: tm ? tm[1].replace('.', ':') + '-' + tm[2].replace('.', ':') : '', total: tt ? +tt[1] : 0, dept: dept.join('・'), imgs: imgs });
  });
  if (!sessions.length) return { ok: true, file: fname, sessions: [], note: '沒有找到「Training : … / Date : …」格式的投影片' };
  var folder = getAttachmentFolder_(), idx = loadAttachmentIndex_(), saved = 0;
  var data = getTrainingData_(); data.records = data.records || {};
  var norm = function (x) { return String(x || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z]/g, ''); };
  var out = [];
  sessions.forEach(function (s, si) {
    var files = s.imgs.map(function (nm, k) {
      var sig = 'ppt|' + driveId + '|' + nm; if (idx.files[sig]) return idx.files[sig];
      var ext = nm.replace(/^.*\./, '.').toLowerCase(), b = map[nm], mime = /png/.test(ext) ? 'image/png' : 'image/jpeg';
      var name = safeFileName_(['training', s.date, s.subject.slice(0, 40), (k + 1) + ext].join('__'));
      var f = folder.createFile(Utilities.newBlob(b.getBytes(), mime, name));
      try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
      var id = f.getId(), info = { driveId: id, name: s.date + ' ' + s.subject.slice(0, 40) + ' #' + (k + 1) + ext, storedName: name, mime: mime, size: b.getBytes().length, module: 'training', recordId: '', signature: sig, url: f.getUrl(), webViewUrl: f.getUrl(), downloadUrl: 'https://drive.google.com/uc?export=download&id=' + id, uploadedAt: new Date().toISOString(), storage: 'google_drive', source: fname };
      idx.files[sig] = info; saved++; return info;
    });
    var mk = s.date.slice(0, 7), list = data.records[mk] = data.records[mk] || [];
    var cand = list.filter(function (r) { var a = norm(r.subject), b = norm(s.subject); return String(r.date).slice(0, 10) === s.date && a && b && (a.indexOf(b.slice(0, 10)) === 0 || b.indexOf(a.slice(0, 10)) === 0); });
    var rec = cand.filter(function (r) { return String(r.time).replace(/\s/g, '') === s.time; })[0] || cand[0], made = false;
    if (!rec) { rec = { id: 'ppt' + Date.now() + si, seq: list.length + 1, subject: s.subject, dept: '', trainer: '', date: s.date, time: s.time, duration: '', participant: '', attendees: s.total, absences: 0, remarks: '', evidence: [] }; list.push(rec); made = true; }
    rec.evidence = Array.isArray(rec.evidence) ? rec.evidence : [];
    files.forEach(function (f) { if (!rec.evidence.some(function (e) { return e && e.driveId === f.driveId; })) rec.evidence.push(f); });
    if (s.dept && String(rec.remarks || '').indexOf(s.dept) < 0) rec.remarks = (rec.remarks ? rec.remarks + '｜' : '') + s.dept;
    if (!(+rec.attendees) && s.total) rec.attendees = s.total;
    out.push({ date: s.date, subject: s.subject, time: s.time, pptTotal: s.total, recTotal: +rec.attendees || 0, photos: files.length, created: made, dept: s.dept });
  });
  if (saved) saveAttachmentIndex_(idx);
  saveTrainingData_(data);
  try { var db = v4LoadDb_(); v4FeedEntries_(db, [{ mod: 'training', icon: '📷', text: '培訓 PPT 匯入：' + fname + '（' + out.length + ' 場、照片 ' + out.reduce(function (a, x) { return a + x.photos; }, 0) + ' 張）', by: by || 'web' }], false); v4SaveDb_(db, 'PPT import'); } catch (e2) {}
  return { ok: true, file: fname, sessions: out, photosSaved: saved };
}


/* ══ 法規／標準更新：讀 GitHub Pages 上的 data/law_updates.json，有新的就進異動並通知群組 ══ */
var V4_LAW_URL = 'https://saintdou-weng.github.io/ac-audit/data/law_updates.json';
function v4LawCheck_() {
  var props = PropertiesService.getScriptProperties(), seen = {};
  try { seen = JSON.parse(props.getProperty('V4_LAW_SEEN') || '{}'); } catch (e) { seen = {}; }
  var res = UrlFetchApp.fetch(V4_LAW_URL + '?t=' + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { ok: false, code: res.getResponseCode() };
  var j = JSON.parse(res.getContentText()), fresh = (j.items || []).filter(function (x) { return x.id && !seen[x.id]; });
  if (!fresh.length) return { ok: true, fresh: 0 };
  var first = !Object.keys(seen).length;
  fresh.forEach(function (x) { seen[x.id] = v4Today_(); });
  props.setProperty('V4_LAW_SEEN', JSON.stringify(seen));
  var db = v4LoadDb_();
  v4FeedEntries_(db, fresh.map(function (x) { return { mod: 'law', icon: '⚖️', text: (x.catZh || '法規') + '：' + x.titleZh, by: 'AI 法規更新' }; }), true);
  v4SaveDb_(db);
  var L = ['⚖️ <b>法規／標準更新 Law & standard updates</b>', '🗓 ' + v4Today_() + '｜新增 ' + fresh.length + ' 則' + (first ? '（首次建檔）' : ''), ''];
  fresh.slice(0, 5).forEach(function (x) { L.push('🔹 <b>' + ACR.esc(x.catZh || '') + '</b>｜' + ACR.esc(x.titleZh)); if (x.effective) L.push('　 生效 ' + x.effective); if (x.impactZh) L.push('　 ➜ ' + ACR.esc(String(x.impactZh).slice(0, 90))); L.push(''); });
  L.push('ℹ️ AI 上網蒐集，僅供參考，請以原文為準');
  try { sendMessage_(CFG('GROUP_CHAT_ID'), L.join('\n'), { inline_keyboard: [[{ text: '⚖️ 看全文與來源', url: V4_REPORT_URL + '#s-law' }]] }); } catch (e2) { appendLog_('V4_LAW_TG_ERROR', e2.message); }
  return { ok: true, fresh: fresh.length };
}

function v4Api_(action, d) {
  d = d || {};
  if (action === 'report') { var r = v4Build_(d.kind || d.period || 'week', d.anchor || ''); return jsonOut({ ok: true, facts: r.F, text: r.text }); }
  if (action === 'reportSend') return jsonOut(v4SendReport_(d.kind || 'week', d.anchor || '', null, false, d.by || 'web'));
  if (action === 'reportHistory') { var s = v4ReportsLoad_(); return jsonOut({ ok: true, list: s.list.map(function (x) { return { id: x.id, kind: x.kind, key: x.key, label: x.label, from: x.from, to: x.to, sentAt: x.sentAt, auto: x.auto, by: x.by, rev: x.rev, light: x.light, headline: x.headline }; }) }); }
  if (action === 'reportGet') { var s2 = v4ReportsLoad_(), hit = null; s2.list.forEach(function (x) { if (x.id === d.id) hit = x; }); return jsonOut(hit ? { ok: true, report: hit } : { ok: false, error: 'not found' }); }
  if (action === 'lawCheck') { try { return jsonOut(v4LawCheck_()); } catch (le) { return jsonOut({ ok: false, error: String(le && le.message || le) }); } }
  if (action === 'pptImport') { try { return jsonOut(v4PptImport_(d.driveId, d.by || 'web')); } catch (pe) { return jsonOut({ ok: false, error: String(pe && pe.message || pe) }); } }
  if (action === 'patch') return jsonOut(v4Patch_(d.id, d.set || {}, d.by || 'web', d.why || ''));
  if (action === 'addRecord') return jsonOut(v4AddRecord_(d.key, d.rec || {}, d.by || 'web'));
  if (action === 'note') return jsonOut(v4Note_(d.text || '', d.period || '', d.by || 'web'));
  if (action === 'noteDone') return jsonOut(v4WithLock_(function () { var db = v4LoadDb_(); (db.notes || []).forEach(function (n) { if (n.id === d.id) n.done = true; }); v4SaveDb_(db); return { ok: true }; }));
  if (action === 'trainStatus') { var q = {}; Object.keys(V4_TRAIN_TO).forEach(function (t) { var o = v4TrainPend_(t); q[t] = { waiting: Object.keys(o), preview: Object.keys(o).length ? v4TrainCard_(t, o, { hr: v4Training_(), prod: v4ProdTraining_() }) : '' }; }); return jsonOut({ ok: true, quiet: v4TrainQuiet_(), targets: q }); }
  if (action === 'flushUpdates') return jsonOut({ ok: true, sent: v4FlushPending_() });
  if (action === 'v4install') return jsonOut(v4Install_());
  if (action === 'v4status') { var p = PropertiesService.getScriptProperties(); return jsonOut({ ok: true, version: APP_VERSION, weekly: p.getProperty('V4_WEEKLY_SENT') || '', monthly: p.getProperty('V4_MONTHLY_SENT') || '', daily: p.getProperty('V4_DAILY_SENT') || '', pending: (function () { try { return JSON.parse(p.getProperty('V4_PENDING') || '[]').length; } catch (e) { return 0; } })(), triggers: ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }), lastIn: p.getProperty('AC_AUDIT_TG_LAST_IN') || '', lastError: p.getProperty('AC_AUDIT_TG_LAST_ERROR') || '' }); }
  return null;
}
function v4Install_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'onAuditReminder'; });
  if (!has) setupAuditReminderTrigger_();
  var cmd = callTelegram_('setMyCommands', { commands: [
    { command: 'audit', description: '平台選單 Open AC Audit' },
    { command: 'week', description: '週報 Weekly report' },
    { command: 'month', description: '月報 Monthly report' },
    { command: 'cert', description: '證書到期 Certificates' },
    { command: 'cap', description: '缺失改善 Open findings' },
    { command: 'train', description: '培訓進度 Training' },
    { command: 'next', description: '接下來的稽核與到期 Upcoming' },
    { command: 'find', description: '搜尋 /find 關鍵字' },
    { command: 'note', description: '加一句備註到下一份報告' },
    { command: 'audithelp', description: '指令說明 Help' }
  ] });
  /* 第一次安裝：上一週、上個月視為已處理，避免一裝好就補發舊報告 */
  var props = PropertiesService.getScriptProperties(), today = v4Today_();
  if (!props.getProperty('V4_WEEKLY_SENT')) props.setProperty('V4_WEEKLY_SENT', ACR.periodOf('week', v4AddDays_(today, -7)).key);
  if (!props.getProperty('V4_MONTHLY_SENT')) props.setProperty('V4_MONTHLY_SENT', ACR.periodOf('month', v4AddDays_(today.slice(0, 8) + '01', -1)).key);
  if (!props.getProperty('V4_DAILY_SENT')) props.setProperty('V4_DAILY_SENT', today);
  appendLog_('V4_INSTALL', 'trigger=' + (has ? 'kept' : 'created') + ' commands=' + (cmd && cmd.ok));
  return { ok: true, trigger: has ? 'kept' : 'created', commands: !!(cmd && cmd.ok), version: APP_VERSION };
}

// ── bot：指令、按鈕、問答、調整 ──
function v4Help_() {
  return '📂 <b>AC Audit bot</b>\n' +
    '/week 週報　/month 月報（<code>/month 10</code> 看 10 月，<code>/week last</code> 上週）\n' +
    '/cert 證書到期　/cap 缺失　/train 培訓　/next 接下來\n' +
    '/find 關鍵字 — 搜尋證書、稽核、缺失、培訓記錄\n' +
    '<b>調整</b>\n' +
    '/done CAP-001 說明 — 缺失結案\n' +
    '/due CAP-001 2026-12-01 — 改缺失期限\n' +
    '/expiry CERT-001 2027-03-14 — 補／改證書到期日\n' +
    '/note 文字 — 下一份報告最上面加一句 📌\n' +
    '也可以直接回覆 bot 或 @bot 問：「WRAP 證書什麼時候到期」「這個月培訓還差哪些」';
}
function v4MenuText_() {
  var L = ['📂 <b>AC Audit 選單 Menu</b>｜' + v4Today_()];
  try {
    var F = v4Build_('week', v4Today_()).F, c = F.certs.list || [], cap = F.caps || {}, T = F.training || {}, up = (F.audits && F.audits.upcoming) || [];
    var near = c.filter(function (x) { return x.days != null; }).sort(function (x, y) { return x.days - y.days; })[0];
    L.push('🏅 證書 Certs <b>' + c.length + '</b>' + (near ? '｜最近到期 ' + ACR.esc(near.standard || near.name || '') + ' ' + near.expiryDate + '（' + near.days + ' 天）' : ''));
    var open = (cap.list || []).filter(function (x) { return !x.closed; }).length;
    L.push('🛠 缺失 Open CAP <b>' + open + '</b>' + (cap.overdue ? '｜🔴 逾期 ' + cap.overdue : '') + (cap.dueSoon ? '｜🟡 14 天內 ' + cap.dueSoon : ''));
    if (T.mo && T.mo.plan) L.push('🎓 培訓 ' + T.month + ' 月 <b>' + T.mo.done + '/' + T.mo.plan + '</b>' + (T.mo.pct != null ? '（' + T.mo.pct + '%）' : '') + (T.overdue && T.overdue.length ? '｜沒上也沒補 ' + T.overdue.length : ''));
    if (up.length) L.push('📅 接下來 Next：' + ACR.esc(up[0].what) + ' ' + up[0].date + '（' + up[0].days + ' 天）');
  } catch (e) { L.push('（現況讀取失敗：' + ACR.esc(e.message) + '）'); }
  L.push('', '按下面按鈕看明細；/audithelp 看全部指令。');
  return L.join('\n');
}
function v4Who_(msg) { var f = (msg && msg.from) || {}; return String(f.first_name || f.username || f.id || '').slice(0, 30); }
function v4Reply_(chatId, html) { return sendMessage_(chatId, html, v4Keyboard_()); }
function v4HandleUpdate_(update) {
  var props = PropertiesService.getScriptProperties();
  if (update.callback_query) {
    var cq = update.callback_query, data = String(cq.data || '');
    if (data.indexOf('v4:') !== 0) return false;
    try { callTelegram_('answerCallbackQuery', { callback_query_id: cq.id }); } catch (e) {}
    var chat = String(cq.message && cq.message.chat && cq.message.chat.id || CFG('GROUP_CHAT_ID')), q = { 'v4:cert': '證書', 'v4:cap': '缺失', 'v4:train': '培訓', 'v4:next': '接下來' }[data];
    if (data === 'v4:week') { v4SendReport_('week', '', chat, false, v4Who_(cq)); return true; }
    if (data === 'v4:month') { v4SendReport_('month', '', chat, false, v4Who_(cq)); return true; }
    if (q) v4Reply_(chat, ACR.answer(v4LoadDb_(), v4Training_(), q, v4Today_()) || '沒有資料');
    return true;
  }
  var msg = update.message || update.edited_message; if (!msg) return false;
  var text = String(msg.text || msg.caption || '').trim(); if (!text) return false;
  var chatId = String(msg.chat.id), isGroup = chatId === String(CFG('GROUP_CHAT_ID')), who = v4Who_(msg), today = v4Today_();
  var botName = String(props.getProperty('AC_AUDIT_BOT_USERNAME') || 'acauditbot').toLowerCase();
  if (text.charAt(0) === '/') {
    var parts = text.split(/[\s　]+/), cmd = parts[0].split('@')[0].toLowerCase(), arg = parts.slice(1), rest = text.slice(parts[0].length).trim();
    props.setProperty('AC_AUDIT_TG_LAST_IN', v4Fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss') + ' ' + cmd + ' chat=' + chatId);
    /* 2026-11-29 Paul：/audit 在任何有 bot 的群組（例：AU: WRAP team）都叫出 AI Audit 同一份選單＋現況 */
    if (cmd === '/audit' || cmd === '/menu') { v4Reply_(chatId, v4MenuText_()); return true; }
    if (cmd === '/week' || cmd === '/weekly' || cmd === '/report') { v4SendReport_('week', /last|上週|上周/.test(rest) ? v4AddDays_(today, -7) : '', chatId, false, who); return true; }
    if (cmd === '/month' || cmd === '/monthly') {
      var anchor = '', mm = rest.match(/^(\d{1,2})$/), ym = rest.match(/^(\d{4})-(\d{1,2})$/);
      if (mm && +mm[1] >= 1 && +mm[1] <= 12) anchor = today.slice(0, 5) + ('0' + mm[1]).slice(-2) + '-15'; else if (ym) anchor = ym[1] + '-' + ('0' + ym[2]).slice(-2) + '-15'; else if (/last|上月|上個月/.test(rest)) anchor = v4AddDays_(today.slice(0, 8) + '01', -1);
      v4SendReport_('month', anchor, chatId, false, who); return true;
    }
    if (cmd === '/cert' || cmd === '/certs') { v4Reply_(chatId, ACR.answer(v4LoadDb_(), v4Training_(), '證書', today)); return true; }
    if (cmd === '/cap' || cmd === '/caps' || cmd === '/nc') { v4Reply_(chatId, ACR.answer(v4LoadDb_(), v4Training_(), '缺失', today)); return true; }
    if (cmd === '/train' || cmd === '/training') { v4Reply_(chatId, ACR.answer(v4LoadDb_(), v4Training_(), '培訓', today)); return true; }
    if (cmd === '/next' || cmd === '/upcoming') { v4Reply_(chatId, ACR.answer(v4LoadDb_(), v4Training_(), '接下來', today)); return true; }
    if (cmd === '/result' || cmd === '/audits') { v4Reply_(chatId, ACR.answer(v4LoadDb_(), v4Training_(), '稽核結果', today)); return true; }
    if (cmd === '/find' || cmd === '/search') { v4Reply_(chatId, rest ? ACR.find(v4LoadDb_(), v4Training_(), rest) : '用法：<code>/find 關鍵字</code>'); return true; }
    if (cmd === '/updates') { var db0 = v4LoadDb_(), u = (db0.updates || []).slice(0, 12); v4Reply_(chatId, u.length ? '🔔 <b>最近異動 Latest updates</b>\n' + u.map(function (e) { return e.at.slice(5) + ' ' + (e.icon || '•') + ' ' + ACR.esc(e.text); }).join('\n') : '還沒有異動記錄'); return true; }
    if (cmd === '/audithelp' || cmd === '/help') { v4Reply_(chatId, v4Help_()); return true; }
    if (cmd === '/note' || cmd === '/done' || cmd === '/due' || cmd === '/expiry') {
      if (!isGroup) { sendMessage_(chatId, '調整資料請在 AC Audit 群組裡下指令。'); return true; }
      if (cmd === '/note') { if (!rest) { v4Reply_(chatId, '用法：<code>/note 這週客人來廠，稽核順延</code>'); return true; } v4Note_(rest, '', who); v4Reply_(chatId, '📌 已記下，下一份報告最上面會帶這句：\n' + ACR.esc(rest)); return true; }
      var id = arg[0] || '';
      if (!id) { v4Reply_(chatId, '要帶編號，例如 <code>' + cmd + ' CAP-001</code>。用 /cap 或 /cert 看編號。'); return true; }
      var res;
      if (cmd === '/done') res = v4Patch_(id, { status: 'closed', closedDate: today, verify: '' }, who, '缺失結案' + (arg.slice(1).join(' ') ? '（' + arg.slice(1).join(' ') + '）' : ''), true);
      else {
        var dt = arg[1] || '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) { v4Reply_(chatId, '日期要寫成 2026-12-01 這種格式。'); return true; }
        res = cmd === '/due' ? v4Patch_(id, { dueDate: dt }, who, '缺失改期限', true) : v4Patch_(id, { expiryDate: dt, verify: '' }, who, '證書到期日更新', true);
      }
      if (!res.ok) { v4Reply_(chatId, '⚠️ ' + ACR.esc(res.error)); return true; }
      var r = res.rec;
      v4Reply_(chatId, (res.unchanged ? 'ℹ️ 資料本來就是這樣，沒有變動：' : '✅ 已更新（' + ACR.esc(who) + '）：') + '<code>' + ACR.esc(r.id) + '</code> ' + ACR.esc(String(r.standard || '') + ' ' + String(r.description || r.name || r.title || '').slice(0, 40)) + (res.changes ? '\n' + res.changes.filter(function (c) { return c.f !== 'verify'; }).map(function (c) { return '• ' + c.f + '：' + ACR.esc(String(c.from || '未填')) + ' → <b>' + ACR.esc(String(c.to)) + '</b>'; }).join('\n') : '') + '\n報告已照新資料重算。');
      return true;
    }
    return false; /* 其他指令（/audit /ping /id…）交回原本的處理 */
  }
  /* 一般文字：只有回覆 bot 或 @bot 才回答，不打擾群組聊天 */
  var toBot = (msg.reply_to_message && msg.reply_to_message.from && msg.reply_to_message.from.is_bot) || text.toLowerCase().indexOf('@' + botName) >= 0 || msg.chat.type === 'private';
  if (!toBot) return false;
  var q2 = text.replace(new RegExp('@' + botName, 'ig'), '').trim(), db = v4LoadDb_(), tr = v4Training_();
  if (/週報|周報|weekly/i.test(q2)) { v4SendReport_('week', /上週|上周|last/i.test(q2) ? v4AddDays_(today, -7) : '', chatId, false, who); return true; }
  if (/月報|monthly/i.test(q2)) { v4SendReport_('month', /上月|上個月|last/i.test(q2) ? v4AddDays_(today.slice(0, 8) + '01', -1) : '', chatId, false, who); return true; }
  var ans = ACR.answer(db, tr, q2, today);
  if (!ans) { var kw = q2.replace(/[？?！!。，,、的是什麼時候幾號呢嗎請問一下]/g, ' ').trim().split(/\s+/).filter(function (x) { return x.length >= 2; })[0]; if (kw) ans = ACR.find(db, tr, kw); }
  v4Reply_(chatId, ans || ('我能回答證書、稽核結果、缺失、培訓、接下來的行程。\n' + v4Help_()));
  return true;
}

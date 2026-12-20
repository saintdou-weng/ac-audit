// Optional, server-only worker for the shared training workbook.
// No HTTP action, private contents, group identifiers or tokens in this file.
function trainingV2PreserveYears_(oldRows, newRows) {
  var by = Object.create(null);
  (oldRows || []).forEach(function(r) { if (r.id != null) by[String(r.id)] = r.months || {}; });
  return (newRows || []).map(function(r) {
    var old = by[String(r.id)], incoming = r.months || {}, years = {};
    [old && old._years, incoming._years].forEach(function(x) {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return;
      Object.keys(x).forEach(function(y) {
        if (!/^20\d{2}$/.test(y) || !x[y] || typeof x[y] !== 'object' || Array.isArray(x[y])) return;
        var row = years[y] || {};
        for (var m = 1; m <= 12; m++) if (Object.prototype.hasOwnProperty.call(x[y], m)) {
          var v = x[y][m]; if (typeof v === 'number' && v % 1 === 0 && v >= 0 && v <= 4) row[m] = v;
        }
        years[y] = row;
      });
    });
    if (!Object.keys(years).length) return r;
    return Object.assign({}, r, { months: Object.assign({}, incoming, { _years: years }) });
  });
}
function trainingV2Targets_(p) {
  var names = ['TRAINING_GROUP_AUDIT','TRAINING_GROUP_HRA','TRAINING_GROUP_GASCHECK'];
  var ids = names.map(function(x) { return String(p.getProperty(x) || '').trim(); });
  if (!ids.every(function(id) { return /^-\d{5,20}$/.test(id); })) return null;
  return ids.filter(function(id, i) { return ids.indexOf(id) === i; });
}
function trainingV2Snapshot_(data, cutoff) {
  if (!data || data.ok !== true || !Array.isArray(data.trainings) || !data.records || typeof data.records !== 'object' || Array.isArray(data.records)) {
    throw new Error('TRAINING_READBACK_INVALID');
  }
  var keys = Object.create(null), items = [];
  function n(s) { return String(s || '').trim().replace(/\s+/g,' ').toLowerCase().slice(0,180); }
  function put(key, sig, label) {
    if (!key || keys[key]) return;
    keys[key] = true; if (sig) keys[sig] = true;
    items.push({ key:key, sig:sig, label:label });
  }
  Object.keys(data.records).sort().forEach(function(month) {
    if (!/^\d{4}-\d{2}$/.test(month) || !Array.isArray(data.records[month])) return;
    data.records[month].forEach(function(r) {
      if (!r || typeof r !== 'object') return;
      var date = String(r.date || '').slice(0,10), title = String(r.subject || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0,7) !== month || !title) return;
      var sig = 'S:' + JSON.stringify([date,n(title),n(r.time)]);
      var id = String(r.id == null ? '' : r.id).trim();
      put(id ? 'R:' + id.slice(0,160) : sig, sig, date >= cutoff ? date + '｜' + title.slice(0,90) : '');
    });
  });
  data.trainings.forEach(function(r) {
    if (!r || r.id == null || !String(r.id).trim()) return;
    var title = String(r.nameZH || r.nameEN || r.nameKH || '').trim();
    if (!title) return;
    var id = String(r.id).slice(0,160), years = (r.months || {})._years || {};
    put('T:' + id, 'C:' + n(title), '年度計劃新增｜' + title.slice(0,90));
    Object.keys(years).filter(function(y) { return /^20\d{2}$/.test(y); }).sort().forEach(function(y) {
      var row = years[y];
      if (!row || typeof row !== 'object' || !Object.keys(row).some(function(m) { return /^\d{1,2}$/.test(m) && Number(row[m]) > 0; })) return;
      put('Y:' + y + ':' + id, 'CY:' + y + ':' + n(title), y >= cutoff.slice(0,4) ? y + ' 年計劃｜' + title.slice(0,90) : '');
    });
  });
  return items;
}
function trainingV2Discover_(state, current, groups) {
  var known = Object.assign(Object.create(null), state.keys || {}), batch = Object.create(null), labels = [], courses = Object.create(null);
  current.forEach(function(x) { if (x.key.indexOf('Y:') === 0) courses[x.key.slice(7)] = true; });
  current.forEach(function(x) {
    var suppressCatalogTwin = x.key.indexOf('T:') === 0 && courses[x.key.slice(2)];
    if (state.initialized && x.label && !suppressCatalogTwin && !known[x.key] && !(x.sig && known[x.sig]) && !(x.sig && batch[x.sig])) labels.push(x.label);
    batch[x.key] = true; if (x.sig) batch[x.sig] = true;
  });
  state.keys = Object.assign(known,batch);
  if (labels.length) {
    var delivery = {}; groups.forEach(function(id) { delivery[id] = 'pending'; });
    state.queue.push({ labels: labels.slice(0,15), total:labels.length, delivery:delivery });
  }
  state.initialized = true;
  return labels.length;
}
function trainingV2Notice_(b) {
  function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  return '🎓 <b>新增培訓｜New training</b>：' + b.total + '\n' + b.labels.map(function(x) { return '• ' + esc(x); }).join('\n') + (b.total > b.labels.length ? '\n其餘請查看培訓計劃。' : '');
}
// Install as a dedicated clock trigger only after readback and destination acceptance.
// This function is deliberately not registered in doGet/doPost.
function trainingV2Clock() {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('TRAINING_NOTICE_ENABLED') !== '1') return { status:'disabled' };
  var groups = trainingV2Targets_(p);
  if (!groups) return { status:'missing_routing' };
  var fid = p.getProperty('TRAINING_NOTICE_STATE_FILE_ID');
  var cutoff = p.getProperty('TRAINING_NOTICE_START_DATE') || '';
  if (!fid || !/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) return { status:'missing_state_or_start_date' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1500)) return { status:'busy' };
  try {
    var file = DriveApp.getFileById(fid), state = JSON.parse(file.getBlob().getDataAsString());
    if (!state || state.version !== 1 || !Array.isArray(state.queue) || typeof state.initialized !== 'boolean') throw new Error('TRAINING_NOTICE_STATE_INVALID');
    function save() { file.setContent(JSON.stringify(state)); }
    var n = trainingV2Discover_(state, trainingV2Snapshot_(getTrainingData_(), cutoff), groups);
    save();
    var b = state.queue.find(function(z) { return groups.some(function(id) { return z.delivery[id] === 'pending'; }); });
    if (!b) return { status:'idle', newCount:n };
    var sent = 0, needsReview = 0;
    groups.forEach(function(id) {
      if (b.delivery[id] !== 'pending') return;
      // If execution dies or the response is ambiguous, leave in verification state:
      // never blindly repost to a group that may already have received it.
      b.delivery[id] = 'verify'; save();
      try {
        var result = sendMessage_(id, trainingV2Notice_(b), null);
        if (result && result.ok === true) { b.delivery[id] = 'sent'; sent++; }
        else if (result && result.ok === false && Number(result.error_code) === 429) b.delivery[id] = 'pending';
        else needsReview++;
      } catch (_) { needsReview++; }
      save();
    });
    state.queue = state.queue.filter(function(z) {
      return Object.keys(z.delivery).some(function(id) { return z.delivery[id] !== 'sent'; });
    });
    save();
    return { status:needsReview ? 'needs_delivery_review' : 'attempted', newCount:n, sent:sent, needsReview:needsReview };
  } finally { lock.releaseLock(); }
}

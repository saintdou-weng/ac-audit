/* 會議紀錄（12/17，Claude；Paul 通話：「放在培訓平台」）
   培訓平台原本沒有放會議紀錄的地方 → 在培訓頁現有分頁列加一個「🗓 會議紀錄」，不另開新頁或新選單，沿用本頁配色。
   · 每筆：日期、時間、主題、地點、主持、記錄、出席、決議／待辦（事項、負責人、期限、狀態）、備註、照片附件。
   · 📷 拍會議紀錄：照片或 PDF → 共用辨識引擎讀出每條決議／待辦 → 人在辨識畫面逐列核對 → 帶進表單 → 再看一次，按「儲存」才寫入。
     不讀簽名；看不清楚的留空讓人補，不猜。
   · 照片在按「儲存」時才上傳 Google Drive（Unified GAS uploadAttachment，module training_meeting），傳失敗就不存，表單保留可重試。
   · 資料存 vrt3_mtg（id → 一筆），刪除用墓碑；由本頁 ACAuto（和培訓材料同一個）做三方合併雲端同步。 */
(function (g) {
  'use strict';
  var K = 'vrt3_mtg', SCAN_SRC = '../ac-ga-exp/shared/vrt-log-scan.js?v=20261216.pf';
  var ED = null, PEND = [], Q = '', YR = '';
  function lang() { try { return typeof LANG !== 'undefined' ? LANG : 'zh'; } catch (_) { return 'zh'; } }
  function L(zh, en, km) { var l = lang(); return l === 'en' ? en : (l === 'kh' || l === 'km') ? (km || en) : zh; }
  function str(v) { return String(v == null ? '' : v).trim(); }
  function esc(s) { return str(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function say(m, k) { if (typeof g.toast === 'function') g.toast(m, k); }
  function $(id) { return document.getElementById(id); }
  function iso(v) {
    var s = str(v); if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    try { if (g.VRTLogScan && g.VRTLogScan.date) { var d = g.VRTLogScan.date(s); if (d && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)) return d; } } catch (_) {}
    var m = s.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (m) { var a = +m[1], b = +m[2], dd = a > 12 ? a : b > 12 ? b : a, mm = a > 12 ? b : b > 12 ? a : b; /* 柬埔寨習慣日/月；一邊大於 12 就看得出哪個是日 */
      return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 ? m[3] + '-' + ('0' + mm).slice(-2) + '-' + ('0' + dd).slice(-2) : ''; }
    m = s.match(/^(\d{1,2})\s*([A-Za-z]{3})[a-z]*\.?,?\s*(\d{4})$/) || s.match(/^([A-Za-z]{3})[a-z]*\.?\s*(\d{1,2}),?\s*(\d{4})$/);
    if (m) { var mon = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf((isNaN(+m[1]) ? m[1] : m[2]).toLowerCase()) / 3 + 1, day = isNaN(+m[1]) ? +m[2] : +m[1];
      if (mon >= 1 && Math.floor(mon) === mon) return m[3] + '-' + ('0' + mon).slice(-2) + '-' + ('0' + day).slice(-2); }
    return '';
  }
  function getAll() { try { var o = JSON.parse(localStorage.getItem(K) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (_) { return {}; } }
  function putAll(o) { localStorage.setItem(K, JSON.stringify(o)); if (g.ACAuto && g.ACAuto.touch) g.ACAuto.touch(); }
  function list() { var o = getAll(); return Object.keys(o).map(function (k) { return o[k]; }).filter(function (x) { return x && !x.deleted; }).sort(function (a, b) { return (str(b.date) + str(b.time)).localeCompare(str(a.date) + str(a.time)); }); }
  function uid() { return 'MTG' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function openCount(m) { return (m.items || []).filter(function (i) { return i.status !== 'done'; }).length; }

  /* ── 列表 ── */
  function render() {
    var el = $('tab-meetings'); if (!el) return;
    var all = list(), years = {}; all.forEach(function (m) { var y = str(m.date).slice(0, 4); if (y) years[y] = 1; });
    var q = Q.toLowerCase(), rows = all.filter(function (m) {
      if (YR && str(m.date).slice(0, 4) !== YR) return false;
      if (!q) return true;
      return [m.title, m.place, m.chair, m.recorder, m.attendees, m.notes].concat((m.items || []).map(function (i) { return i.item + ' ' + i.owner; })).join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var opn = rows.reduce(function (n, m) { return n + openCount(m); }, 0);
    el.innerHTML =
      '<div class="tbr" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' +
      '<button class="btn btn-p" type="button" onclick="trMtgEdit()">＋ ' + L('新增會議紀錄', 'New meeting', 'កំណត់ហេតុប្រជុំថ្មី') + '</button>' +
      '<label class="btn" style="cursor:pointer">📷 ' + L('拍會議紀錄', 'Photo of minutes', 'ថតកំណត់ហេតុ') + '<input type="file" accept="image/*" capture="environment" hidden onchange="trMtgPhoto(this)"></label>' +
      '<label class="btn" style="cursor:pointer">📄 ' + L('照片／PDF 檔', 'Photo / PDF file', 'រូបថត / PDF') + '<input type="file" accept="image/*,.pdf,application/pdf" hidden onchange="trMtgPhoto(this)"></label>' +
      '<select style="width:auto" onchange="trMtgYear(this.value)"><option value="">' + L('全部年份', 'All years', 'គ្រប់ឆ្នាំ') + '</option>' +
      Object.keys(years).sort().reverse().map(function (y) { return '<option' + (y === YR ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>' +
      '<input type="search" style="width:200px" placeholder="🔍 ' + esc(L('搜尋主題、人名、事項', 'Search topic, people, items', 'ស្វែងរក')) + '" value="' + esc(Q) + '" oninput="trMtgSearch(this.value)">' +
      '<span style="font-size:12px;color:var(--txt2)">' + rows.length + ' ' + L('次會議', 'meetings', 'ការប្រជុំ') + ' · ' + L('未完成事項', 'open items', 'ការងារមិនទាន់រួច') + ' <b style="color:' + (opn ? 'var(--sw)' : 'var(--sd)') + '">' + opn + '</b></span></div>' +
      (rows.length ? '<div class="tbl-wrap"><table style="width:100%;border-collapse:collapse;background:var(--surface);font-size:12px"><thead><tr style="background:var(--surface3);text-align:left">' +
        ['日期|Date', '主題|Topic', '主持／記錄|Chair / minutes', '出席|Attendees', '事項|Items', '📎', ''].map(function (h) { var p = h.split('|'); return '<th style="padding:8px">' + esc(L(p[0], p[1] || p[0])) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (m) {
          var n = (m.items || []).length, o = openCount(m);
          return '<tr style="border-top:1px solid var(--border-light)">' +
            '<td style="padding:8px;white-space:nowrap">' + esc(m.date) + (m.time ? '<div style="color:var(--muted)">' + esc(m.time) + '</div>' : '') + '</td>' +
            '<td style="padding:8px"><b>' + esc(m.title) + '</b>' + (m.place ? '<div style="color:var(--muted)">📍 ' + esc(m.place) + '</div>' : '') + '</td>' +
            '<td style="padding:8px">' + esc(m.chair || '—') + ' / ' + esc(m.recorder || '—') + '</td>' +
            '<td style="padding:8px;max-width:220px;color:var(--txt2)">' + esc(m.attendees || '—') + '</td>' +
            '<td style="padding:8px;white-space:nowrap">' + (n ? n + (o ? ' · <span style="color:var(--sw)">' + L('未完成', 'open', 'មិនទាន់') + ' ' + o + '</span>' : ' · <span style="color:var(--sd)">✓</span>') : '—') + '</td>' +
            '<td style="padding:8px">' + ((m.evidence || []).length || '') + '</td>' +
            '<td style="padding:8px"><button class="btn" type="button" onclick="trMtgEdit(\'' + esc(m.id) + '\')">✏ ' + L('開啟', 'Open', 'បើក') + '</button></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div style="padding:30px;text-align:center;color:var(--muted);background:var(--surface);border-radius:var(--r)">' +
        L('還沒有會議紀錄。按「＋ 新增會議紀錄」手動填，或按「📷 拍會議紀錄」拍紙本，讀完先核對再存。', 'No meetings yet. Add one by hand, or take a photo of paper minutes and check it before saving.', 'មិនទាន់មានកំណត់ហេតុប្រជុំ') + '</div>');
  }

  /* ── 表單 ── */
  function modal() {
    if ($('ov-mtg')) return;
    var d = document.createElement('div'); d.className = 'ov'; d.id = 'ov-mtg';
    d.innerHTML = '<div class="modal modal-lg"><div class="mhdr"><span class="mttl" id="mtg-ttl"></span><button class="mclose" type="button" onclick="trMtgClose()">✕</button></div>' +
      '<div class="mbody" id="mtg-body"></div><div class="mfoot" id="mtg-foot"></div></div>';
    document.body.appendChild(d);
  }
  function fld(id, label, val, type) { return '<div class="fg"><label>' + esc(label) + '</label><input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val) + '"></div>'; }
  function itemsHtml() {
    return (ED.items || []).map(function (it, i) {
      return '<tr><td style="padding:3px"><input data-k="item" data-i="' + i + '" value="' + esc(it.item) + '"></td>' +
        '<td style="padding:3px;width:130px"><input data-k="owner" data-i="' + i + '" value="' + esc(it.owner) + '"></td>' +
        '<td style="padding:3px;width:140px"><input data-k="due" data-i="' + i + '" type="date" value="' + esc(it.due) + '"></td>' +
        '<td style="padding:3px;width:105px"><select data-k="status" data-i="' + i + '"><option value="open"' + (it.status !== 'done' ? ' selected' : '') + '>' + L('未完成', 'Open', 'មិនទាន់') + '</option><option value="done"' + (it.status === 'done' ? ' selected' : '') + '>' + L('已完成', 'Done', 'រួចរាល់') + '</option></select></td>' +
        '<td style="padding:3px;width:34px"><button class="btn" type="button" style="padding:3px 7px" onclick="trMtgItem(' + i + ')">✕</button></td></tr>';
    }).join('');
  }
  function eviHtml() {
    var a = (ED.evidence || []).map(function (x, i) { var u = x.url || x.webViewUrl || x.downloadUrl || '#'; return '<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid var(--border);border-radius:7px;padding:4px 7px"><a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:none">' + (/pdf/i.test(x.mime || '') ? '📄' : '🖼') + ' ' + esc(x.name || 'file') + '</a><button class="btn" type="button" style="padding:1px 5px" onclick="trMtgEvi(' + i + ')">✕</button></span>'; });
    var b = PEND.map(function (f, i) { return '<span style="display:inline-flex;gap:4px;align-items:center;border:1px dashed var(--sw);border-radius:7px;padding:4px 7px;color:var(--sw)">⏳ ' + esc(f.name) + ' · ' + L('按儲存才上傳', 'uploads on Save', 'ផ្ទុកពេលរក្សាទុក') + '<button class="btn" type="button" style="padding:1px 5px" onclick="trMtgPend(' + i + ')">✕</button></span>'; });
    return a.concat(b).join(' ') || '<span style="font-size:11px;color:var(--muted)">' + L('還沒有照片', 'No photos yet', 'មិនទាន់មានរូបថត') + '</span>';
  }
  function draw() {
    $('mtg-ttl').textContent = (ED._new ? '＋ ' : '✏ ') + L('會議紀錄', 'Meeting minutes', 'កំណត់ហេតុប្រជុំ');
    $('mtg-body').innerHTML =
      (ED._note ? '<div style="background:var(--sw-bg);color:var(--sw);border-radius:8px;padding:8px 10px;font-size:12px;margin-bottom:10px">' + esc(ED._note) + '</div>' : '') +
      '<div class="fg-3">' + fld('mtg-date', L('日期', 'Date', 'កាលបរិច្ឆេទ') + ' *', ED.date, 'date') + fld('mtg-time', L('時間', 'Time', 'ម៉ោង'), ED.time, 'time') + fld('mtg-place', L('地點', 'Place', 'ទីកន្លែង'), ED.place) + '</div><hr class="sep">' +
      '<div class="fg">' + '<label>' + L('主題', 'Topic', 'ប្រធានបទ') + ' *</label><input id="mtg-title" value="' + esc(ED.title) + '"></div><hr class="sep">' +
      '<div class="fg-2">' + fld('mtg-chair', L('主持人', 'Chair', 'អធិបតី'), ED.chair) + fld('mtg-rec', L('記錄人', 'Minutes by', 'អ្នកកត់ត្រា'), ED.recorder) + '</div><hr class="sep">' +
      '<div class="fg"><label>' + L('出席人員（姓名或工號，逗號分開）', 'Attendees (names or IDs, comma separated)', 'អ្នកចូលរួម') + '</label><textarea id="mtg-att">' + esc(ED.attendees) + '</textarea></div><hr class="sep">' +
      '<div class="fg"><label>' + L('決議／待辦事項', 'Decisions / action items', 'សេចក្តីសម្រេច / ការងារ') + '</label>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="text-align:left;color:var(--txt2)"><th style="padding:3px">' + L('事項', 'Item', 'ការងារ') + '</th><th style="padding:3px">' + L('負責人', 'Owner', 'អ្នកទទួលខុសត្រូវ') + '</th><th style="padding:3px">' + L('期限', 'Due', 'ថ្ងៃកំណត់') + '</th><th style="padding:3px">' + L('狀態', 'Status', 'ស្ថានភាព') + '</th><th></th></tr></thead><tbody id="mtg-items">' + itemsHtml() + '</tbody></table>' +
      '<div><button class="btn" type="button" style="margin-top:6px" onclick="trMtgItem(-1)">＋ ' + L('加一條', 'Add item', 'បន្ថែម') + '</button></div></div><hr class="sep">' +
      '<div class="fg"><label>' + L('備註／討論內容', 'Notes / discussion', 'កំណត់ចំណាំ') + '</label><textarea id="mtg-notes" style="min-height:80px">' + esc(ED.notes) + '</textarea></div><hr class="sep">' +
      '<div class="fg"><label>📎 ' + L('照片／附件', 'Photos / files', 'រូបថត / ឯកសារ') + '</label><div id="mtg-evi" style="display:flex;flex-wrap:wrap;gap:6px">' + eviHtml() + '</div>' +
      '<div><label class="btn" style="cursor:pointer;margin-top:6px;display:inline-block">📷 ' + L('加照片', 'Add photo', 'បន្ថែមរូបថត') + '<input type="file" accept="image/*,.pdf,application/pdf" multiple hidden onchange="trMtgAdd(this)"></label></div></div>' +
      '<div class="err-msg" id="mtg-err"></div>';
    $('mtg-foot').innerHTML = (ED._new ? '' : '<button class="btn" type="button" style="margin-right:auto;color:var(--sc)" onclick="trMtgDel()">🗑 ' + L('刪除', 'Delete', 'លុប') + '</button>') +
      '<button class="btn" type="button" onclick="trMtgClose()">' + L('取消', 'Cancel', 'បោះបង់') + '</button><button class="btn btn-p" type="button" id="mtg-save" onclick="trMtgSave()">💾 ' + L('儲存', 'Save', 'រក្សាទុក') + '</button>';
  }
  function grab() {
    if (!ED || !$('mtg-body')) return;
    ED.date = $('mtg-date').value; ED.time = $('mtg-time').value; ED.place = $('mtg-place').value.trim(); ED.title = $('mtg-title').value.trim();
    ED.chair = $('mtg-chair').value.trim(); ED.recorder = $('mtg-rec').value.trim(); ED.attendees = $('mtg-att').value.trim(); ED.notes = $('mtg-notes').value.trim();
    Array.prototype.forEach.call($('mtg-items').querySelectorAll('[data-k]'), function (n) { var it = ED.items[+n.getAttribute('data-i')]; if (it) it[n.getAttribute('data-k')] = n.value.trim(); });
  }
  function edit(id, pre) {
    modal(); PEND = [];
    var m = id ? getAll()[id] : null;
    ED = m ? JSON.parse(JSON.stringify(m)) : Object.assign({ _new: 1, id: uid(), date: '', time: '', title: '', place: '', chair: '', recorder: '', attendees: '', notes: '', items: [], evidence: [] }, pre || {});
    if (!Array.isArray(ED.items)) ED.items = []; if (!Array.isArray(ED.evidence)) ED.evidence = [];
    draw(); $('ov-mtg').classList.add('on');
  }
  function close() { var o = $('ov-mtg'); if (o) o.classList.remove('on'); ED = null; PEND = []; }
  function readUrl(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(f); }); }
  async function upload(file, rid) {
    var c = typeof g.getCfg === 'function' ? g.getCfg() : {}, url = str(c.gasUrl);
    if (!url) throw new Error(L('請先在設定填 Unified GAS URL', 'Set the Unified GAS URL in Settings first', 'សូមកំណត់ GAS URL'));
    var sig = [file.name, file.size, file.lastModified].join('|');
    var res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'uploadAttachment', module: 'training_meeting', recordId: rid, name: file.name, originalName: file.name, mime: file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'application/octet-stream'), size: file.size, lastModified: file.lastModified, signature: sig, dataUrl: await readUrl(file) }) });
    var j = await res.json(); if (!j.ok) throw new Error(j.msg || j.error || 'Upload failed');
    return j.file || {};
  }
  async function save() {
    grab(); var btn = $('mtg-save');
    var bad = !iso(ED.date) ? L('請填日期', 'Enter the date', 'សូមបញ្ចូលកាលបរិច្ឆេទ') : !ED.title ? L('請填主題', 'Enter the topic', 'សូមបញ្ចូលប្រធានបទ') : '';
    ED.items = ED.items.filter(function (i) { return str(i.item) || str(i.owner); });
    if (!bad && ED.items.some(function (i) { return !str(i.item); })) bad = L('有一條待辦只有負責人、沒有事項，請補上或刪掉', 'An item has an owner but no text. Fill it in or remove it', 'សូមបំពេញការងារ');
    if (bad) { draw(); $('mtg-err').textContent = bad; $('mtg-err').classList.add('on'); return; }
    btn.disabled = true;
    try {
      while (PEND.length) {
        var f = PEND[0], sig = [f.name, f.size, f.lastModified].join('|');
        btn.textContent = '☁ ' + L('上傳照片…', 'Uploading…', 'កំពុងផ្ទុក…');
        if (!ED.evidence.some(function (x) { return x.signature === sig; })) { var info = await upload(f, ED.id); if (!ED.evidence.some(function (x) { return info.driveId && x.driveId === info.driveId; })) ED.evidence.push(info); }
        PEND.shift();
      }
    } catch (err) {
      btn.disabled = false; draw(); $('mtg-err').textContent = L('照片上傳失敗，這筆還沒存：', 'Photo upload failed; nothing saved yet: ', 'ផ្ទុករូបថតបរាជ័យ៖ ') + (err.message || err); $('mtg-err').classList.add('on'); return;
    }
    var all = getAll(), rec = { id: ED.id, date: iso(ED.date), time: ED.time, title: ED.title, place: ED.place, chair: ED.chair, recorder: ED.recorder, attendees: ED.attendees, notes: ED.notes,
      items: ED.items.map(function (i) { return { item: str(i.item), owner: str(i.owner), due: iso(i.due), status: i.status === 'done' ? 'done' : 'open' }; }),
      evidence: ED.evidence, createdAt: (all[ED.id] && all[ED.id].createdAt) || new Date().toISOString(), updatedAt: new Date().toISOString() };
    all[ED.id] = rec;
    try { putAll(all); } catch (err2) { btn.disabled = false; say(L('本機空間不足，沒有存到', 'Local storage full; not saved', 'អស់ទំហំ'), 'err'); return; }
    close(); render(); say(L('已存在這台裝置，會自動同步到雲端', 'Saved on this device; cloud sync runs automatically', 'បានរក្សាទុក'), 'ok');
  }
  function del() {
    if (!ED || ED._new) return;
    if (!confirm(L('刪除這筆會議紀錄？照片仍留在 Google Drive。', 'Delete this meeting? Photos stay in Google Drive.', 'លុបកំណត់ហេតុនេះ?'))) return;
    var all = getAll(); all[ED.id] = { id: ED.id, deleted: true, updatedAt: new Date().toISOString() }; putAll(all); close(); render();
  }

  /* ── 拍照讀紀錄 ── */
  function script(src) {
    if (g.VRTLogScan) return Promise.resolve(g.VRTLogScan);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = function () { g.VRTLogScan ? res(g.VRTLogScan) : rej(new Error('scan')); }; s.onerror = function () { s.remove(); rej(new Error(L('辨識元件載入失敗，請檢查網路後重試', 'Could not load the form reader. Check the internet and try again', 'មិនអាចផ្ទុកកម្មវិធីអានបានទេ'))); }; document.head.appendChild(s); });
  }
  async function readRows(file) {
    var S = await script(SCAN_SRC), got = [];
    var options = {
      L: L, file: file, title: '🗓 ' + L('會議紀錄', 'Meeting minutes', 'កំណត់ហេតុប្រជុំ') + ' — ' + L('讀決議／待辦', 'read decisions / action items', 'អានសេចក្តីសម្រេច'),
      fields: [
        { key: 'date', label: L('會議日期', 'Meeting date', 'កាលបរិច្ឆេទ'), type: 'date', alias: ['Date', 'Meeting Date', '日期', '會議日期', 'កាលបរិច្ឆេទ'] },
        { key: 'topic', label: L('會議主題', 'Meeting topic', 'ប្រធានបទ'), type: 'text', alias: ['Topic', 'Subject', 'Meeting', '主題', '會議名稱', 'ប្រធានបទ'] },
        { key: 'item', label: L('決議／待辦事項', 'Decision / action item', 'សេចក្តីសម្រេច'), type: 'text', alias: ['Item', 'Action', 'Decision', 'Agenda', '事項', '決議', '待辦', '討論事項', 'ការងារ'] },
        { key: 'owner', label: L('負責人', 'Owner', 'អ្នកទទួលខុសត្រូវ'), type: 'text', alias: ['Owner', 'PIC', 'Responsible', 'Person in charge', '負責人', '負責', 'អ្នកទទួលខុសត្រូវ'] },
        { key: 'due', label: L('期限', 'Due', 'ថ្ងៃកំណត់'), type: 'text', alias: ['Due', 'Deadline', 'Due Date', 'Target date', '期限', '完成日', 'ថ្ងៃកំណត់'] },
        { key: 'note', label: L('備註', 'Note', 'កំណត់ចំណាំ'), type: 'text', alias: (S.common && S.common.note) || ['Note', 'Remarks', '備註'] }
      ],
      identities: ['item'], dateOptional: true, partialSave: true, smartModule: 'generic',
      smartHint: 'Meeting minutes. Return one row per decision or action item: the meeting date, the meeting topic, the decision or action text, the person responsible, the due date and any note. Copy the text exactly as written (Chinese, English or Khmer). If something is unclear or missing, leave it empty. Do not read signatures.',
      hasData: function (r) { return str(r.item) !== '' || str(r.owner) !== ''; },
      blank: function () { return {}; },
      prepare: function (r) { return [r]; },
      normalize: function (r) { return { date: iso(r.date), topic: str(r.topic), item: str(r.item), owner: str(r.owner), due: iso(r.due), note: str(r.note) }; },
      valid: function (r) { return !!str(r.item); },
      invalid: L('每列要有事項內容；看不清楚請照原稿補上，或刪掉這列。', 'Each row needs the item text. Copy it from the paper or remove the row.', 'ជួរនីមួយៗត្រូវមានការងារ'),
      commit: async function (batch) { batch.forEach(function (b) { got.push(b.row); }); }
    };
    var before = document.querySelectorAll('dialog').length;
    await S.open(options, false);
    var dlg = document.querySelectorAll('dialog')[before];
    if (dlg && dlg.isConnected) await new Promise(function (r) { dlg.addEventListener('close', r, { once: true }); });
    return got;
  }
  async function photo(input) {
    var file = input && input.files && input.files[0]; if (input) input.value = ''; if (!file) return;
    try {
      var rows = await readRows(file);
      if (!rows.length) { say(L('沒有帶入任何事項', 'No items brought in', 'មិនមានការងារ'), 'warn'); return; }
      var d = '', t = '', notes = [];
      rows.forEach(function (r) { if (!d && r.date) d = r.date; if (!t && r.topic) t = r.topic; if (r.note) notes.push(r.item.slice(0, 20) + '：' + r.note); });
      edit(null, { date: d, title: t, notes: notes.join('\n'), items: rows.map(function (r) { return { item: r.item, owner: r.owner, due: r.due, status: 'open' }; }),
        _note: L('照片讀到 ' + rows.length + ' 條事項。請對照原稿看一次，補上主持、出席等，按「儲存」才會存（照片也是那時才上傳）。', rows.length + ' items read from the photo. Check against the paper, fill in chair and attendees, then press Save (the photo uploads then too).', 'អានបាន ' + rows.length + ' ការងារ សូមពិនិត្យ ហើយចុចរក្សាទុក') });
      PEND = [file]; draw();
    } catch (e) { say(e.message || String(e), 'err'); }
  }

  g.trMtgRender = render;
  g.trMtgEdit = function (id) { edit(id || null); };
  g.trMtgClose = close;
  g.trMtgSave = save;
  g.trMtgDel = del;
  g.trMtgPhoto = photo;
  g.trMtgYear = function (y) { YR = y; render(); };
  g.trMtgSearch = function (q) { Q = q; var el = $('tab-meetings'), pos = document.activeElement && document.activeElement.selectionStart; render(); var s = el && el.querySelector('input[type=search]'); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (_) {} } };
  g.trMtgItem = function (i) { grab(); if (i < 0) ED.items.push({ item: '', owner: '', due: '', status: 'open' }); else ED.items.splice(i, 1); draw(); };
  g.trMtgEvi = function (i) { grab(); ED.evidence.splice(i, 1); draw(); };
  g.trMtgPend = function (i) { grab(); PEND.splice(i, 1); draw(); };
  g.trMtgAdd = function (input) { grab(); Array.prototype.forEach.call(input.files || [], function (f) { PEND.push(f); }); input.value = ''; draw(); };
  g.TrainingMeetings = { version: '1.0', key: K, list: list, iso: iso };
})(window);

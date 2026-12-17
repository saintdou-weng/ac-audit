/* 會議紀錄拍照匯入（12/17，Claude；Paul：會議紀錄放培訓那邊 → 同一個 Audit 平台的 DCC「會議通知」頁本來就有會議紀錄，接在這裡，不另開頁）
   拍紙本會議紀錄或丟 PDF → 共用辨識引擎讀出每條決議／待辦（事項、負責人、期限）和會議日期、主旨
   → 人在辨識畫面逐列核對 → 帶進原本的「新增會議」表單 → 再看一次，按「儲存」才寫入（走頁面原本的 saveMtgManual）。
   不讀簽名；看不清楚的留空讓人補，不猜。出席簽到照舊用會議卡上的「簽到」。 */
(function (g) {
  'use strict';
  var SCAN_SRC = '../ac-ga-exp/shared/vrt-log-scan.js?v=20261216.pf';
  function str(v) { return String(v == null ? '' : v).trim(); }
  function L(zh) { return zh; }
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
    if (m) { var word = isNaN(+m[1]) ? m[1] : m[2], mon = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(word.toLowerCase()) / 3 + 1, day = isNaN(+m[1]) ? +m[2] : +m[1];
      if (mon >= 1 && Math.floor(mon) === mon) return m[3] + '-' + ('0' + mon).slice(-2) + '-' + ('0' + day).slice(-2); }
    return '';
  }
  function script(src) {
    if (g.VRTLogScan) return Promise.resolve(g.VRTLogScan);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = function () { g.VRTLogScan ? res(g.VRTLogScan) : rej(new Error('scan')); }; s.onerror = function () { s.remove(); rej(new Error('辨識元件載入失敗，請檢查網路後重試')); }; document.head.appendChild(s); });
  }
  async function readRows(file) {
    var S = await script(SCAN_SRC), got = [];
    var options = {
      L: function (zh) { return zh; }, file: file, title: '📨 會議紀錄 — 讀決議／待辦',
      fields: [
        { key: 'date', label: '會議日期', type: 'date', alias: ['Date', 'Meeting Date', '日期', '會議日期', 'កាលបរិច្ឆេទ'] },
        { key: 'topic', label: '會議主旨', type: 'text', alias: ['Topic', 'Subject', 'Meeting', '主旨', '主題', '會議名稱', 'ប្រធានបទ'] },
        { key: 'item', label: '決議／待辦事項', type: 'text', alias: ['Item', 'Action', 'Decision', 'Agenda', '事項', '決議', '待辦', '討論事項', 'ការងារ'] },
        { key: 'owner', label: '負責人', type: 'text', alias: ['Owner', 'PIC', 'Responsible', 'Person in charge', '負責人', '負責', 'អ្នកទទួលខុសត្រូវ'] },
        { key: 'due', label: '期限', type: 'text', alias: ['Due', 'Deadline', 'Due Date', 'Target date', '期限', '完成日', 'ថ្ងៃកំណត់'] },
        { key: 'note', label: '備註', type: 'text', alias: (S.common && S.common.note) || ['Note', 'Remarks', '備註'] }
      ],
      identities: ['item'], dateOptional: true, partialSave: true, smartModule: 'generic',
      smartHint: 'Meeting minutes. Return one row per decision or action item: the meeting date, the meeting subject, the decision or action text, the person responsible, the due date and any note. Copy the text exactly as written (Chinese, English or Khmer). If something is unclear or missing, leave it empty. Do not read signatures.',
      hasData: function (r) { return str(r.item) !== '' || str(r.owner) !== ''; },
      blank: function () { return {}; },
      prepare: function (r) { return [r]; },
      normalize: function (r) { return { date: iso(r.date), topic: str(r.topic), item: str(r.item).replace(/\s*\|\s*/g, ' / '), owner: str(r.owner).replace(/\|/g, '/'), due: iso(r.due) || str(r.due).replace(/\|/g, '/'), note: str(r.note) }; },
      valid: function (r) { return !!str(r.item); },
      invalid: '每列要有事項內容；看不清楚請照原稿補上，或刪掉這列。',
      commit: async function (batch) { batch.forEach(function (b) { got.push(b.row); }); }
    };
    var before = document.querySelectorAll('dialog').length;
    await S.open(options, false);
    var dlg = document.querySelectorAll('dialog')[before];
    if (dlg && dlg.isConnected) await new Promise(function (r) { dlg.addEventListener('close', r, { once: true }); });
    return got;
  }
  function note(txt) {
    var host = $('mtgOverlay'), body = host && host.querySelector('.modal-body'); if (!body) return;
    var n = $('mtgPhotoNote');
    if (!n) { n = document.createElement('div'); n.id = 'mtgPhotoNote'; n.style.cssText = 'background:#fffbeb;color:#b45309;border-radius:8px;padding:8px 10px;font-size:12px;margin-bottom:10px'; body.insertBefore(n, body.firstChild); }
    n.textContent = txt; n.style.display = txt ? '' : 'none';
  }
  async function photo(input) {
    var file = input && input.files && input.files[0]; if (input) input.value = ''; if (!file) return;
    try {
      var rows = await readRows(file);
      if (!rows.length) { say('沒有帶入任何事項', 'warn'); return; }
      var d = '', t = '', notes = [];
      rows.forEach(function (r) { if (!d && r.date) d = r.date; if (!t && r.topic) t = r.topic; if (r.note) notes.push(r.item.slice(0, 20) + '：' + r.note); });
      g.openMtgModal();
      $('mSubj').value = t; $('mDate').value = d;
      if (t && typeof g.mtgGuessType === 'function') $('mType').value = g.mtgGuessType(t);
      $('mNotes').value = notes.join('\n');
      $('mDec').value = rows.map(function (r) { return [r.item, r.owner, r.due].join(' | ').replace(/( \| )+$/, ''); }).join('\n');
      note('照片「' + file.name + '」讀到 ' + rows.length + ' 條決議／待辦。請對照原稿看一次，補上類別、部門、主辦人、出席人員，按「儲存」才會存。' + (t ? '' : '主旨沒讀到，請補上。'));
    } catch (e) { say(e.message || String(e), 'err'); }
  }
  /* 手動新增時把上一次的照片提示收起來 */
  function hook() {
    if (typeof g.openMtgModal !== 'function' || g.openMtgModal.__photo) return;
    var orig = g.openMtgModal; g.openMtgModal = function () { note(''); return orig.apply(this, arguments); }; g.openMtgModal.__photo = 1;
  }
  hook();
  g.dccMtgPhoto = photo;
  g.DccMeetingPhoto = { version: '1.0', iso: iso, read: readRows };
})(window);

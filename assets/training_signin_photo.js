/* 培訓簽到表照片 → 參訓工號（12/16 B5，Claude）
   01.04／04.11：拍簽到表或丟 PDF → 共用辨識引擎讀出工號、姓名 → 人逐列核對、改錯 → 只把確認的工號加進「參訓工號」欄。
   不讀簽名；看不清楚的工號留空讓人補，不猜。不會自動存檔，按「儲存」才寫入（和 Excel 工號名單同一條路）。參訓人數不自動改。 */
(function (g) {
  'use strict';
  var SCAN_SRC = '../ac-ga-exp/shared/vrt-log-scan.js?v=20261216.pf';
  function lang() { try { return typeof LANG !== 'undefined' ? LANG : 'zh'; } catch (_) { return 'zh'; } }
  function L(zh, en, km) { var l = lang(); return l === 'en' ? en : (l === 'km' || l === 'kh') ? (km || en) : zh; }
  function str(v) { return String(v == null ? '' : v).trim().normalize('NFKC'); }
  function norm(v) { var s = str(v).replace(/\s+/g, ''); return /^\d{1,8}$/.test(s) ? s.replace(/^0+(?=\d)/, '') : ''; }
  function script(src) {
    if (g.VRTLogScan) return Promise.resolve(g.VRTLogScan);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = function () { g.VRTLogScan ? res(g.VRTLogScan) : rej(new Error('scan')); }; s.onerror = function () { s.remove(); rej(new Error(L('辨識元件載入失敗，請檢查網路後重試', 'Could not load the form reader. Check the internet and try again', 'មិនអាចផ្ទុកកម្មវិធីអានបានទេ'))); }; document.head.appendChild(s); });
  }
  function say(msg, kind) { if (typeof g.toast === 'function') g.toast(msg, kind); }
  /* 回傳確認的工號（已整理、去重）；取消或沒有就回 []。 */
  async function readIds(file) {
    var S = await script(SCAN_SRC), got = [];
    var options = {
      L:L, file:file, title:'📝 ' + L('培訓簽到表', 'Training sign-in sheet', 'បញ្ជីចុះឈ្មោះវគ្គបណ្តុះបណ្តាល') + ' — ' + L('讀工號', 'read employee IDs', 'អានលេខបុគ្គលិក'),
      fields:[
        { key:'emp', label:L('工號', 'Employee ID', 'លេខបុគ្គលិក'), alias:(S.common && S.common.emp) || ['ID', 'Emp ID', 'Employee No', '工號', 'អត្តលេខ'], type:'text' },
        { key:'name', label:L('姓名', 'Name', 'ឈ្មោះ'), alias:(S.common && S.common.name) || ['Name', '姓名', 'ឈ្មោះ'], type:'text' }
      ],
      identities:['emp'], dateOptional:true, partialSave:true, smartModule:'generic',
      smartHint:'Training attendance / sign-in sheet. Return one row per person listed: the employee ID number and the name. Copy the ID digits exactly; if an ID is unclear or missing, leave it empty. Copy Khmer names exactly. Do not read signatures, thumbprints or the trainer.',
      hasData:function (r) { return str(r.emp) !== '' || str(r.name) !== ''; },
      blank:function () { return {}; },
      prepare:function (r) { var n = norm(r.emp); return [Object.assign({}, r, n ? { emp:n } : {})]; },
      normalize:function (r) { return { emp:norm(r.emp), name:str(r.name) }; },
      valid:function (r) { return !!norm(r.emp); },
      invalid:L('工號要是數字；看不清楚請照原始簽到表補上，或刪掉這列。', 'The employee ID must be a number. Copy it from the sheet or remove the row.', 'លេខបុគ្គលិកត្រូវតែជាលេខ'),
      commit:async function (batch) { batch.forEach(function (b) { got.push(b.row); }); }
    };
    var before = document.querySelectorAll('dialog').length;
    await S.open(options, false);
    var dlg = document.querySelectorAll('dialog')[before];
    if (dlg && dlg.isConnected) await new Promise(function (r) { dlg.addEventListener('close', r, { once:true }); });
    var ids = []; got.forEach(function (r) { var n = norm(r.emp); if (n && ids.indexOf(n) < 0) ids.push(n); });
    return ids;
  }
  async function trEmpPhoto(input) {
    var file = input && input.files && input.files[0]; if (input) input.value = ''; if (!file) return;
    try {
      var ids = await readIds(file); if (!ids.length) { say(L('沒有加入工號', 'No employee IDs added', 'មិនបានបន្ថែមលេខបុគ្គលិក'), 'warn'); return; }
      var box = document.getElementById('r-emp-ids'), old = [];
      try { old = typeof g.trEmpParse === 'function' ? g.trEmpParse(box.value) : []; } catch (_) { old = []; }
      var all = old.slice(); ids.forEach(function (x) { if (all.indexOf(x) < 0) all.push(x); });
      var added = all.length - old.length;
      box.value = all.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric:true }); }).join(', ');
      if (typeof g.trEmpPreview === 'function') g.trEmpPreview();
      var pv = document.getElementById('r-emp-preview');
      if (pv) pv.textContent += ' · ' + L('簽到表照片讀到 ' + ids.length + ' 個工號，新增 ' + added + ' 個（參訓人數請自行核對）', 'Sign-in photo: ' + ids.length + ' IDs read, ' + added + ' new (check the attendee count yourself)', 'រូបថត៖ ' + ids.length + ' លេខ, ថ្មី ' + added);
      say(L('請核對工號後按儲存', 'Review the IDs, then press Save', 'សូមផ្ទៀងផ្ទាត់ ហើយចុចរក្សាទុក'), 'ok');
    } catch (e) { say(e.message || String(e), 'err'); }
  }
  g.trEmpPhoto = trEmpPhoto;
  g.TrainingSigninPhoto = { version:'1.0', readIds:readIds, norm:norm };
})(window);

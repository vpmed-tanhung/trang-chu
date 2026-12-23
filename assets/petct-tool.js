(function () {
  'use strict';

  const root = document.getElementById('view-petct-dose');
  const host = document.getElementById('petctExcel');
  const calc = window.PetctExcelCalculator;
  if (!root || !host || !calc || host.dataset.ready) return;
  host.dataset.ready = '1';

  const fmt = (x, d = 2) => Number.isFinite(x) ? x.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }) : '--';
  const time = calc.formatTime;
  const COLUMNS = {
    vial: {
      inputs: [['code', 'Mã BN', 'text'], ['weight', 'Cân nặng (kg)', 'number'], ['glucose', 'Đường huyết (mmol/L)', 'number'], ['drawTime', 'Giờ rút', 'time'], ['actualInjectTime', 'Giờ tiêm thực tế', 'time']],
      outputs: [
        ['THỂ TÍCH RÚT (ml)', r => '<b>' + fmt(r.drawVolume) + '</b>'],
        ['Liều chỉ định (mCi)', r => fmt(r.dose)],
        ['Liều bơm tiêm (mCi)', r => fmt(r.syringe)],
        ['Giờ tiêm', r => time(r.injectTime)],
        ['Vào chụp', r => time(r.scanStart)],
        ['Chụp xong', r => time(r.scanEnd)],
        ['Lọ lúc rút (mCi)', r => fmt(r.atDraw)],
        ['Lọ trước rút (ml)', r => fmt(r.volumeBefore)],
        ['Nồng độ (mCi/ml)', r => fmt(r.concentration)],
        ['Thể tích tính toán (ml)', r => fmt(r.exactVolume, 3)],
        ['Còn lại (mCi)', r => fmt(r.left)],
        ['Quy về giờ nhận (mCi)', r => fmt(r.atReceive)]
      ]
    }
  };

  // Ô giờ dùng kiểu chữ để luôn hiển thị 24h, không phụ thuộc ngôn ngữ trình duyệt.
  const typeAttr = type => type === 'time' ? ' type="text" data-time inputmode="numeric" maxlength="5" placeholder="HH:mm"' : ' type="' + type + '"';

  const input = (key, label, type, value, extra) => [label,
    '<input data-field="' + key + '" aria-label="' + label + '"' + typeAttr(type) +
    (type === 'number' ? ' step="any" min="0" inputmode="decimal"' : '') +
    (value ? ' value="' + value + '"' : '') + (extra || '') + '>', 'in'];
  const out = (key, label, tone) => [label, '<output data-show="' + key + '">--</output>', tone || 'calc'];

  const BLOCKS = [
    ['I. THÔNG SỐ KỸ THUẬT', [
      input('doseFactor', 'Định mức liều (mCi/kg)', 'number', '0.15'),
      input('halfLife', 'Chu kỳ bán rã F-18 (phút)', 'number', '109.77'),
      out('lambda', 'Hằng số phân rã λ (phút⁻¹)'),
      input('uptake', 'Chờ sau tiêm → chụp (phút)', 'number', '40'),
      input('scanMinutes', 'Thời gian chụp mỗi BN (phút)', 'number', '20'),
      input('transferMinutes', 'Thời gian chuyển BN (phút)', 'number', '10'),
      input('firstInjectionTime', 'Giờ tiêm BN đầu tiên', 'time'),
      input('safetyMargin', 'Lượng dư an toàn (mCi)', 'number', '5'),
      input('safetyAt', 'Lượng dư tính tại', 'text', 'Sau BN cuối')
    ]],
    ['II. THÔNG SỐ LỌ THUỐC & PHA LOÃNG', [
      input('receiveTime', 'Giờ nhận theo lịch đặt', 'time'),
      input('measureTime', 'Giờ đo lọ thực tế', 'time'),
      input('measuredActivity', 'Hoạt độ đo thực tế (mCi)', 'number'),
      input('stockVolume', 'Thể tích gốc trong lọ (ml)', 'number'),
      input('diluentVolume', 'Thể tích NaCl 0,9% pha thêm (ml)', 'number'),
      out('volume', 'Tổng thể tích sau pha loãng (ml)', 'key'),
      input('minDraw', 'Cảnh báo nếu rút dưới (ml)', 'number', '0.1'),
      input('step', 'Bước làm tròn thể tích rút (ml)', 'number', '0.05'),
      out('refTime', 'Mốc giờ dùng để tính'),
      out('activity', 'Hoạt độ dùng để tính (mCi)')
    ]],
    ['III. DỰ TRÙ VÀ TỔNG HỢP', [
      input('orderedActivity', 'LIỀU CẦN ĐẶT tại giờ nhận (mCi)', 'number'),
      out('orderedMbq', 'Liều cần đặt quy đổi (MBq)'),
      out('count', 'Số bệnh nhân (có cân nặng)'),
      out('weight', 'Tổng cân nặng (kg)'),
      out('totalDose', 'Tổng liều chỉ định (mCi)'),
      out('totalSyringe', 'Tổng hoạt độ đã chia (mCi)'),
      out('left', 'Còn lại trong lọ sau BN cuối (mCi)'),
      out('leftVolume', 'Thể tích còn lại sau pha loãng (ml)'),
      out('warnings', 'Số dòng có cảnh báo'),
      out('state', 'Trạng thái số liệu')
    ]]
  ];

  const GUIDE = [
    ['25 – 40 mCi', '1,2 – 1,7 ml', '2,0 – 2,5 ml', '12,5 – 16 mCi/ml', '0,60 – 0,80 ml'],
    ['45 – 60 mCi', '2,2 – 3,2 ml', '3,0 – 4,0 ml', '15,0 mCi/ml', '0,65 ml'],
    ['65 – 80 mCi', '3,2 – 4,2 ml', '4,0 – 5,0 ml', '16,0 mCi/ml', '0,60 – 0,65 ml'],
    ['85 – 100 mCi', '4,2 – 5,2 ml', '5,0 – 6,0 ml', '16,7 – 17 mCi/ml', '0,60 ml'],
    ['> 100 mCi', '5,2 – 6,2 ml', '6,0 – 7,0 ml', '17 – 20 mCi/ml', '0,50 – 0,60 ml']
  ];

  const row = ([label, control, tone]) => '<tr><th scope="row">' + label + '</th><td class="petct-xl-' + tone + '">' + control + '</td></tr>';
  const block = (title, rows) => '<section class="petct-xl-block"><h3>' + title + '</h3><table><tbody>' + rows.map(row).join('') + '</tbody></table></section>';

  const guideHtml = '<section class="petct-xl-block"><h3>IV. GỢI Ý PHA LOÃNG CHUẨN (Mục tiêu 10–20 mCi/ml)</h3>' +
    '<div class="petct-xl-scroll"><table class="petct-xl-guide"><thead><tr><th>Hoạt độ lọ (mCi)</th><th>NaCl pha thêm (ml)</th><th>Tổng V sau pha (ml)</th><th>Nồng độ sau pha</th><th>V rút / liều ~10mCi</th></tr></thead><tbody>' +
    GUIDE.map(r => '<tr>' + r.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
    '<h3>TỰ ĐỘNG TÍNH CHO LỌ THUỐC HIỆN TẠI (Mục tiêu ~15 mCi/ml)</h3><table><tbody>' +
    [out('stockConcentration', 'Nồng độ trước pha (mCi/ml):<br><span data-show="labelActivity1">--</span> mCi ÷ <span data-show="labelStock">--</span> ml'),
      out('suggestedDiluent', 'Gợi ý NaCl 0,9% pha thêm (ml)', 'draw'),
      out('concentration', 'Nồng độ sau pha (mCi/ml):<br><span data-show="labelActivity2">--</span> mCi ÷ <span data-show="labelTotal">--</span> ml', 'key')].map(row).join('') +
    '</tbody></table></section>';

  function panelHtml(key) {
    const c = COLUMNS[key];
    return '<div data-panel="' + key + '">' +
      '<div class="petct-xl-head">' +
      '<label>Ngày thực hiện<input type="date" data-head="date"></label><label>Số lô FDG<input type="text" data-head="lot" maxlength="60"></label><label>Hạn dùng (ngày, giờ)<input type="text" maxlength="16" placeholder="dd/mm/yyyy HH:mm"></label></div>' +
      '<p class="petct-xl-legend"><span class="petct-xl-in">Nhập tay</span><span class="petct-xl-draw">Thể tích cần rút</span><span class="petct-xl-key">Liều đặt / sau pha loãng</span><span class="petct-xl-calc">Tự tính</span></p>' +
      '<div class="petct-xl-blocks">' + BLOCKS.map(b => block(b[0], b[1])).join('') + guideHtml + '</div>' +
      '<div class="actions"><button type="button" class="btn2" data-add="1">Thêm ca</button><button type="button" class="btn2" data-add="5">Thêm 5 ca</button><button type="button" class="btn2 btn2-muted" data-clear>Xóa tất cả ca</button></div>' +
      '<div class="petct-xl-status" role="status"></div>' +
      '<div class="petct-xl-scroll"><table class="petct-xl-table"><thead><tr><th>STT</th>' +
      c.inputs.map(col => '<th>' + col[1] + '</th>').concat(c.outputs.map(col => '<th>' + col[0] + '</th>')).join('') +
      '<th>Cảnh báo</th><th></th></tr></thead><tbody></tbody></table></div></div>';
  }

  host.innerHTML = panelHtml('vial');

  function addRows(target, key, count) {
    const body = target.querySelector('.petct-xl-table tbody');
    const c = COLUMNS[key];
    for (let i = 0; i < count && body.children.length < calc.MAX_PATIENTS; i++) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td class="petct-xl-index"></td>' +
        c.inputs.map(([field, label, type]) => '<td><input data-row="' + field + '"' + typeAttr(type) + ' aria-label="' + label + '"' + (type === 'number' ? ' step="any" min="0" inputmode="decimal"' : '') + '></td>').join('') +
        c.outputs.map(() => '<td data-out></td>').join('') +
        '<td data-warning></td><td><button type="button" class="btn2 btn2-muted" data-remove aria-label="Xóa ca">×</button></td>';
      body.appendChild(tr);
    }
    Array.from(body.children).forEach((tr, i) => { tr.querySelector('.petct-xl-index').textContent = i + 1; });
  }

  function readValue(input) {
    if (input.hasAttribute('data-time')) return calc.parseTime(input.value);
    if (input.type === 'number') return input.value === '' ? NaN : Number(input.value);
    return input.value;
  }

  function showSummary(target, options, rows) {
    const show = (key, value) => { target.querySelector('[data-show="' + key + '"]').textContent = value; };
    target.querySelectorAll('[data-show]').forEach(el => { el.textContent = '--'; });
    if (options.halfLife > 0) show('lambda', fmt(Math.LN2 / options.halfLife, 8));
    const volume = (options.stockVolume || 0) + (options.diluentVolume || 0);
    if (options.stockVolume > 0) show('volume', fmt(volume));
    show('refTime', time(Number.isFinite(options.measuredActivity) ? options.measureTime : options.receiveTime));
    const activity = Number.isFinite(options.measuredActivity) ? options.measuredActivity : options.orderedActivity;
    show('activity', fmt(activity));
    show('orderedMbq', fmt(options.orderedActivity * 37, 1));
    show('count', String(rows.length));
    show('weight', fmt(options.patients.reduce((sum, p) => sum + p.weight, 0), 1));
    show('state', Number.isFinite(options.measuredActivity) ? 'THỰC TẾ' : 'DỰ KIẾN');
    if (options.stockVolume > 0 && activity > 0) {
      show('stockConcentration', fmt(activity / options.stockVolume));
      show('suggestedDiluent', fmt(Math.max(0, Math.round((activity / 15 - options.stockVolume) * 10) / 10), 1));
      show('concentration', fmt(activity / volume));
      show('labelActivity1', fmt(activity));
      show('labelActivity2', fmt(activity));
      show('labelStock', fmt(options.stockVolume));
      show('labelTotal', fmt(volume));
    }
    return show;
  }

  let snapshot = null;
  host.petctSnapshot = () => snapshot;

  function update() {
    snapshot = null;
    const key = 'vial';
    const target = host.querySelector('[data-panel="vial"]');
    const status = target.querySelector('.petct-xl-status');
    const options = {};
    target.querySelectorAll('[data-field]').forEach(el => { options[el.dataset.field] = readValue(el); });

    // Chỉ tính các dòng đã nhập liều hoặc cân nặng.
    const required = 'weight';
    const rows = Array.from(target.querySelectorAll('.petct-xl-table tbody tr'));
    rows.forEach(tr => {
      tr.querySelectorAll('[data-out]').forEach(td => { td.textContent = '--'; });
      tr.querySelector('[data-warning]').textContent = '';
      tr.classList.remove('petct-xl-bad');
    });
    const used = rows.filter(tr => tr.querySelector('[data-row="' + required + '"]').value !== '');
    options.patients = used.map(tr => {
      const p = {};
      tr.querySelectorAll('[data-row]').forEach(el => { p[el.dataset.row] = readValue(el); });
      return p;
    });

    const show = showSummary(target, options, used);
    const wrong = Array.from(target.querySelectorAll('[data-time]')).filter(el => el.value.trim() !== '' && Number.isNaN(calc.parseTime(el.value)));
    target.querySelectorAll('[data-time]').forEach(el => el.setAttribute('aria-invalid', wrong.includes(el) ? 'true' : 'false'));
    if (wrong.length) {
      status.textContent = 'Giờ không hợp lệ, nhập theo dạng 24h, ví dụ 13:30.';
      status.className = 'petct-xl-status warn';
      return;
    }
    let plan;
    try {
      plan = calc.planByVial(options);
    } catch (error) {
      status.textContent = error.message;
      status.className = 'petct-xl-status warn';
      return;
    }

    plan.rows.forEach((row, i) => {
      const tr = used[i];
      tr.querySelectorAll('[data-out]').forEach((td, j) => { td.innerHTML = COLUMNS[key].outputs[j][1](row); });
      tr.querySelector('[data-warning]').textContent = row.warning;
      tr.classList.toggle('petct-xl-bad', row.warning !== 'OK');
    });
    snapshot = {
      date: target.querySelector('[data-head="date"]').value,
      lot: target.querySelector('[data-head="lot"]').value,
      rows: plan.rows.map((row, i) => Object.assign({}, options.patients[i], row))
    };
    const bad = plan.rows.filter(row => row.warning !== 'OK').length;
    status.textContent = bad ? bad + ' ca có cảnh báo, kiểm tra trước khi rút thuốc.' : '';
    status.className = 'petct-xl-status ' + (bad ? 'warn' : 'ok');
    show('totalDose', fmt(plan.totalDose));
    show('totalSyringe', fmt(plan.totalSyringe));
    show('left', fmt(plan.rows.length ? plan.remainingActivity : 0));
    show('leftVolume', fmt(plan.remainingVolume));
    show('warnings', String(bad));
  }

  // 1330 hoặc 13h30 → 13:30 khi rời ô.
  host.addEventListener('change', event => {
    const el = event.target;
    if (!el.hasAttribute('data-time')) return;
    const match = el.value.trim().match(/^(\d{1,2})[:h.]?(\d{2})$/);
    if (match) el.value = match[1].padStart(2, '0') + ':' + match[2];
  });
  host.addEventListener('input', update);
  host.addEventListener('change', update);
  host.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const target = host.querySelector('[data-panel="vial"]');
    if (button.dataset.add) {
      addRows(target, 'vial', Number(button.dataset.add));
    } else if (button.hasAttribute('data-clear')) {
      target.querySelector('.petct-xl-table tbody').innerHTML = '';
      addRows(target, 'vial', 5);
    } else if (button.hasAttribute('data-remove')) {
      button.closest('tr').remove();
      addRows(target, 'vial', 0);
    }
    update();
  });

  addRows(host.querySelector('[data-panel="vial"]'), 'vial', 5);
  const now = new Date();
  host.querySelector('[data-head="date"]').value = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  update();
})();

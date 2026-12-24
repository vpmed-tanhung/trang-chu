// Lịch sử chụp PET/CT: lưu từ bảng chia liều, tra cứu và tổng kết năm.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) api.mount(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function summarize(records) {
    const months = Array.from({ length: 12 }, () => ({ scans: 0, mci: 0 }));
    const patients = new Set();
    let scans = 0, mci = 0, weight = 0, cancelled = 0;
    records.forEach(r => {
      if (r.cancelled) { cancelled++; return; }
      const month = months[Number(r.scan_date.slice(5, 7)) - 1];
      month.scans++;
      month.mci += Number(r.syringe_mci);
      scans++;
      mci += Number(r.syringe_mci);
      weight += Number(r.weight_kg);
      patients.add(r.patient_code);
    });
    return { scans, cancelled, patients: patients.size, mci, mciPerKg: weight ? mci / weight : NaN, months };
  }

  function csvCell(value) {
    let text = String(value ?? '');
    // Chặn Excel hiểu nội dung nhập tay thành công thức.
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  const COLUMNS = [
    ['scan_date', 'Ngày chụp'], ['patient_code', 'Mã BN'], ['weight_kg', 'Cân nặng (kg)'],
    ['glucose_mmol', 'Đường huyết'], ['prescribed_mci', 'Liều chỉ định (mCi)'], ['syringe_mci', 'Liều trong bơm (mCi)'],
    ['draw_ml', 'Thể tích (ml)'], ['inject_time', 'Giờ tiêm'], ['scan_time', 'Giờ chụp'], ['fdg_lot', 'Số lô FDG']
  ];

  function toCsv(records) {
    return '\ufeff' + [COLUMNS.map(c => csvCell(c[1])).concat(csvCell('Trạng thái')).join(',')]
      .concat(records.map(r => COLUMNS.map(c => csvCell(r[c[0]])).concat(csvCell(r.cancelled ? 'Đã hủy' : 'Đã chụp')).join(',')))
      .join('\r\n');
  }

  function mount(win) {
    const doc = win.document;
    const host = doc.getElementById('petctHistory');
    const tool = doc.getElementById('petctExcel');
    if (!host || !tool || host.dataset.ready) return;
    host.dataset.ready = '1';

    host.innerHTML =
      '<div class="actions"><button type="button" class="btn" data-save>Lưu các ca trong bảng vào lịch sử</button></div>' +
      '<div class="petct-xl-status" role="status"></div>' +
      '<details class="petct-refs-bottom"><summary>Xem lịch sử và tổng kết năm</summary><div class="petct-xl-history">' +
      '<div class="petct-xl-head"><label>Năm<input type="number" data-year min="2000" max="2100"></label>' +
      '<label>Tìm mã BN<input type="text" data-search></label></div>' +
      '<div class="actions"><button type="button" class="btn2" data-load>Xem</button><button type="button" class="btn2" data-csv>Xuất Excel (CSV)</button></div>' +
      '<dl class="petct-xl-summary"></dl><div class="petct-xl-scroll" data-months></div><div class="petct-xl-scroll" data-list></div></div></details>';

    const status = host.querySelector('.petct-xl-status');
    const yearInput = host.querySelector('[data-year]');
    yearInput.value = new Date().getFullYear();
    let records = [];

    const details = host.querySelector('details');
    const say = (text, ok) => { status.textContent = text; status.className = 'petct-xl-status ' + (ok ? 'ok' : 'warn'); };
    const client = () => win.VPMED_AUTH && win.VPMED_AUTH.client;
    const fail = error => say(/permission|policy|row-level/i.test(error.message)
      ? 'Tài khoản này chưa được cấp quyền lịch sử PET/CT.'
      : /petct_scans/.test(error.message) ? 'Chưa tạo bảng lịch sử trên Supabase (chạy file 07).' : 'Lỗi: ' + error.message);
    const fmt = (x, d) => Number.isFinite(x) ? x.toLocaleString('vi-VN', { maximumFractionDigits: d }) : '--';
    const time = win.PetctExcelCalculator.formatTime;

    function table(headers, rows) {
      const el = doc.createElement('table');
      el.className = 'petct-xl-table';
      const head = el.createTHead().insertRow();
      headers.forEach(h => { head.appendChild(doc.createElement('th')).textContent = h; });
      const body = el.createTBody();
      rows.forEach(cells => {
        const tr = body.insertRow();
        cells.forEach(value => {
          const td = tr.insertCell();
          if (value instanceof win.Node) td.appendChild(value); else td.textContent = value;
        });
      });
      return el;
    }

    function button(text, action, id) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'btn2';
      b.textContent = text;
      b.dataset[action] = id;
      return b;
    }

    const visible = () => {
      const q = host.querySelector('[data-search]').value.trim().toLocaleLowerCase('vi');
      return records.filter(r => !q || r.patient_code.toLocaleLowerCase('vi').includes(q));
    };

    function render() {
      const s = summarize(records);
      const box = host.querySelector('.petct-xl-summary');
      box.textContent = '';
      [['Lượt chụp', fmt(s.scans, 0)], ['Số bệnh nhân', fmt(s.patients, 0)], ['Lượt đã hủy', fmt(s.cancelled, 0)],
        ['Tổng hoạt độ tiêm (mCi)', fmt(s.mci, 1)], ['Trung bình (mCi/kg)', fmt(s.mciPerKg, 3)]].forEach(([label, value]) => {
        const item = box.appendChild(doc.createElement('div'));
        item.appendChild(doc.createElement('dt')).textContent = label;
        item.appendChild(doc.createElement('dd')).textContent = value;
      });
      host.querySelector('[data-months]').replaceChildren(table(['Tháng', 'Lượt chụp', 'Hoạt độ (mCi)'],
        s.months.map((m, i) => [String(i + 1), String(m.scans), fmt(m.mci, 1)])));
      host.querySelector('[data-list]').replaceChildren(table(COLUMNS.map(c => c[1]).concat('Trạng thái', ''),
        visible().map(r => COLUMNS.map(c => String(r[c[0]] ?? '')).concat(
          button(r.cancelled ? 'Đã hủy' : 'Đã chụp', 'toggle', r.id), button('Xóa', 'delete', r.id)))));
    }

    async function load() {
      if (!client()) return say('Đăng nhập để xem lịch sử.');
      const year = Number(yearInput.value);
      const all = [];
      // Supabase trả tối đa 1000 dòng mỗi lần.
      for (let from = 0; ; from += 1000) {
        const { data, error } = await client().from('petct_scans').select('*')
          .gte('scan_date', year + '-01-01').lte('scan_date', year + '-12-31')
          .order('scan_date', { ascending: false }).order('inject_time').order('id').range(from, from + 999);
        if (error) return fail(error);
        all.push(...data);
        if (data.length < 1000) break;
      }
      records = all;
      render();
      say(all.length ? 'Đã tải ' + all.length + ' lượt của năm ' + year + '.' : 'Năm ' + year + ' chưa có dữ liệu.', true);
    }

    async function save() {
      if (!client()) return say('Đăng nhập để lưu lịch sử.');
      const snapshot = tool.petctSnapshot && tool.petctSnapshot();
      if (!snapshot || !snapshot.rows.length) return say('Bảng chia liều chưa có ca nào tính được.');
      if (!snapshot.date) return say('Nhập "Ngày thực hiện" ở đầu bảng.');
      if (snapshot.rows.some(r => !r.code.trim())) return say('Nhập đủ Mã BN cho mọi ca.');
      if (snapshot.rows.some(r => r.warning !== 'OK')) return say('Còn ca có cảnh báo, xử lý xong rồi lưu.');
      if (new Set(snapshot.rows.map(r => r.code.trim())).size !== snapshot.rows.length) return say('Có Mã BN bị trùng trong bảng.');
      const round = x => Number(x.toFixed(3));
      const payload = snapshot.rows.map(r => ({
        scan_date: snapshot.date, patient_code: r.code.trim(), weight_kg: r.weight,
        glucose_mmol: Number.isFinite(r.glucose) ? r.glucose : null, prescribed_mci: round(r.dose),
        syringe_mci: round(r.syringe), draw_ml: round(r.drawVolume), inject_time: time(r.injectTime),
        scan_time: time(r.scanStart), fdg_lot: snapshot.lot.trim()
      }));
      const existing = await client().from('petct_scans').select('patient_code').eq('scan_date', snapshot.date)
        .in('patient_code', payload.map(r => r.patient_code));
      if (existing.error) return fail(existing.error);
      if (existing.data.length && !win.confirm(existing.data.length + ' bệnh nhân đã có trong ngày này. Ghi đè?')) return;
      const { error } = await client().from('petct_scans').upsert(payload, { onConflict: 'scan_date,patient_code' });
      if (error) return fail(error);
      say('Đã lưu ' + payload.length + ' lượt chụp ngày ' + snapshot.date + '.', true);
    }

    function download() {
      if (!records.length) return say('Bấm "Xem" để tải dữ liệu trước.');
      const link = doc.createElement('a');
      link.href = win.URL.createObjectURL(new win.Blob([toCsv(visible())], { type: 'text/csv;charset=utf-8' }));
      link.download = 'lich-su-petct-' + yearInput.value + '.csv';
      link.click();
      win.URL.revokeObjectURL(link.href);
    }

    // Mở mục là tải luôn dữ liệu của năm đang chọn.
    details.addEventListener('toggle', () => { if (details.open) load(); });
    host.addEventListener('input', event => { if (event.target.hasAttribute('data-search') && records.length) render(); });
    host.addEventListener('click', async event => {
      const b = event.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-save')) { b.disabled = true; try { await save(); } finally { b.disabled = false; } }
      else if (b.hasAttribute('data-load')) await load();
      else if (b.hasAttribute('data-csv')) download();
      else if (b.dataset.toggle || b.dataset.delete) {
        const record = records.find(r => r.id === (b.dataset.toggle || b.dataset.delete));
        if (!record) return;
        const who = record.patient_code + ' (' + record.scan_date + ')';
        if (!win.confirm(b.dataset.delete ? 'Xóa hẳn lượt của ' + who + '?' : 'Đổi trạng thái lượt của ' + who + '?')) return;
        const query = client().from('petct_scans');
        const { error } = await (b.dataset.delete ? query.delete() : query.update({ cancelled: !record.cancelled })).eq('id', record.id);
        if (error) return fail(error);
        await load();
      }
    });
  }

  return { summarize, csvCell, toCsv, mount };
});

// Công thức theo bảng Excel "Bảng tính chia liều FDG-18 pha loãng v5".
// Thời gian tính bằng phút trong ngày; hoạt độ mCi; thể tích ml.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PetctExcelCalculator = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_PATIENTS = 20;
  const num = Number.isFinite;
  const pos = value => num(value) && value > 0;

  function parseTime(value) {
    const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return NaN;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  function formatTime(minutes) {
    if (!num(minutes)) return '--';
    const value = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  }

  // Tương đương ROUND(x/bước;0)*bước của Excel (giá trị không âm).
  function roundToStep(value, step) {
    return Number((Math.round(value / step + 1e-9) * step).toFixed(6));
  }

  // Sheet "Chia liều theo tổng lọ"
  function planByVial(o) {
    const lambda = Math.LN2 / o.halfLife;
    const measured = num(o.measuredActivity);
    const activity = measured ? o.measuredActivity : o.orderedActivity;
    const refTime = measured ? o.measureTime : o.receiveTime;
    const volume = (num(o.stockVolume) ? o.stockVolume : 0) + (num(o.diluentVolume) ? o.diluentVolume : 0);
    if (!pos(o.halfLife)) throw new Error('Nhập chu kỳ bán rã lớn hơn 0.');
    if (!pos(activity)) throw new Error('Nhập hoạt độ đo thực tế hoặc liều đặt.');
    if (!num(refTime)) throw new Error(measured ? 'Đã có hoạt độ đo: nhập giờ đo lọ thực tế.' : 'Chưa đo lọ: nhập giờ nhận theo lịch đặt.');
    if (!pos(o.stockVolume)) throw new Error('Nhập thể tích gốc trong lọ.');
    if (!pos(o.step)) throw new Error('Nhập bước làm tròn lớn hơn 0.');
    if (!pos(o.doseFactor)) throw new Error('Nhập định mức liều lớn hơn 0.');

    let stock = activity;
    let stockTime = refTime;
    let remainingVolume = volume;
    let plannedInjection = o.firstInjectionTime;
    const rows = o.patients.slice(0, MAX_PATIENTS).map((p, index) => {
      const label = 'Ca ' + (index + 1) + ': ';
      if (!pos(p.weight)) throw new Error(label + 'nhập cân nặng.');
      const injectTime = num(p.actualInjectTime) ? p.actualInjectTime : plannedInjection;
      if (!num(injectTime)) throw new Error('Nhập giờ tiêm bệnh nhân đầu tiên.');
      const drawTime = num(p.drawTime) ? p.drawTime : injectTime;
      if (injectTime < drawTime) throw new Error(label + 'giờ tiêm sớm hơn giờ rút.');
      if (index > 0 && drawTime < stockTime) throw new Error(label + 'giờ rút sớm hơn ca trước.');

      const dose = p.weight * o.doseFactor;
      const atDraw = stock * Math.exp(-lambda * (drawTime - stockTime));
      const volumeBefore = remainingVolume;
      const concentration = volumeBefore > 0 ? atDraw / volumeBefore : 0;
      const exactVolume = concentration > 0 ? dose * Math.exp(lambda * (injectTime - drawTime)) / concentration : 0;
      const drawVolume = roundToStep(exactVolume, o.step);
      const syringe = drawVolume * concentration;
      const left = atDraw - syringe;
      let warning = 'OK';
      if (volumeBefore < 1e-6 || concentration <= 0 || drawVolume > volumeBefore + 1e-9) warning = 'THIẾU THUỐC';
      else if (drawVolume < o.minDraw) warning = 'RÚT < ' + o.minDraw + ' ml';

      const row = {
        dose, drawTime, injectTime,
        scanStart: injectTime + o.uptake,
        scanEnd: injectTime + o.uptake + o.scanMinutes,
        atDraw, volumeBefore, concentration, exactVolume, drawVolume, syringe, left,
        atReceive: num(o.receiveTime) ? syringe * Math.exp(lambda * (drawTime - o.receiveTime)) : NaN,
        warning
      };
      stock = left;
      stockTime = drawTime;
      remainingVolume = volumeBefore - drawVolume;
      plannedInjection = (num(plannedInjection) ? plannedInjection : injectTime) + o.scanMinutes + o.transferMinutes;
      return row;
    });

    return {
      measured, activity, refTime, volume, rows, remainingVolume,
      remainingActivity: rows.length ? rows[rows.length - 1].left : activity,
      stockConcentration: pos(o.stockVolume) ? activity / o.stockVolume : NaN,
      suggestedDiluent: pos(o.stockVolume) ? Math.max(0, Math.round((activity / 15 - o.stockVolume) * 10) / 10) : NaN,
      concentration: activity / volume,
      totalDose: rows.reduce((s, r) => s + r.dose, 0),
      totalVolume: rows.reduce((s, r) => s + r.drawVolume, 0),
      totalSyringe: rows.reduce((s, r) => s + r.syringe, 0)
    };
  }

  return { MAX_PATIENTS, parseTime, formatTime, roundToStep, planByVial };
});

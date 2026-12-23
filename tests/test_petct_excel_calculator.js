'use strict';

const assert = require('node:assert/strict');
const c = require('../assets/petct_excel_calculator.js');
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b}`);
const t = c.parseTime;

// Số đối chiếu lấy từ giá trị đã tính trong file Excel v5 (sheet tổng lọ).
const vial = c.planByVial({
  orderedActivity: 30, receiveTime: t('13:45'), measuredActivity: 25, measureTime: t('13:46'),
  stockVolume: 0.8, diluentVolume: 1.2, firstInjectionTime: t('13:47'), doseFactor: 0.15,
  uptake: 40, scanMinutes: 20, transferMinutes: 10, halfLife: 109.77, step: 0.05, minDraw: 0.1,
  patients: [{ weight: 43 }, { weight: 49 }]
});
near(vial.rows[0].atDraw, 24.8426338420188);
near(vial.rows[0].drawVolume, 0.5);
near(vial.rows[0].syringe, 6.2106584605047);
near(vial.rows[1].atDraw, 15.4165711128102);
near(vial.rows[1].drawVolume, 0.7);
near(vial.remainingActivity, 8.22217126016544);
near(vial.rows[1].atReceive, 8.80542704896317);
assert.equal(c.formatTime(vial.rows[1].injectTime), '14:17');
assert.equal(c.formatTime(vial.rows[1].scanEnd), '15:17');
near(vial.suggestedDiluent, 0.9);

const input = {
  orderedActivity: 30, receiveTime: t('13:45'), stockVolume: 0.8, diluentVolume: 1.2, firstInjectionTime: t('13:47'),
  doseFactor: 0.15, uptake: 40, scanMinutes: 20, transferMinutes: 10, halfLife: 109.77, step: 0.05, minDraw: 0.1,
  patients: [{ weight: 43 }]
};
assert.throws(() => c.planByVial({ ...input, stockVolume: NaN }), /thể tích gốc/);
assert.throws(() => c.planByVial({ ...input, measuredActivity: 25 }), /giờ đo/);
assert.equal(c.planByVial({ ...input, measureTime: t('14:40') }).refTime, t('13:45'));

console.log('PET/CT Excel calculator tests passed.');

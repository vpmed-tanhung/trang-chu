'use strict';

const assert = require('node:assert/strict');
const h = require('../assets/petct-history.js');

const base = { patient_code: 'A', weight_kg: 50, syringe_mci: 7.5, scan_date: '2026-01-05', cancelled: false };
const s = h.summarize([base, { ...base, scan_date: '2026-12-31' }, { ...base, patient_code: 'B', cancelled: true }]);
assert.equal(s.scans, 2);
assert.equal(s.cancelled, 1);
assert.equal(s.patients, 1);
assert.equal(s.mci, 15);
assert.equal(s.mciPerKg, 0.15);
assert.equal(s.months[0].scans, 1);
assert.equal(s.months[11].scans, 1);
assert.equal(h.csvCell('=1+1'), '"\'=1+1"');
assert.equal(h.csvCell('a"b'), '"a""b"');
assert.ok(h.toCsv([base]).includes('"Đã chụp"'));

console.log('PET/CT history tests passed.');

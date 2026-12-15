'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const library = fs.readFileSync(path.join(root, 'assets/pharmacy-library.js'), 'utf8');
const viewer = fs.readFileSync(path.join(root, 'xem-pdf.html'), 'utf8');
const pdf = fs.readFileSync(path.join(root, 'assets/pharmacy-pdf.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert(library.includes("link.href = 'xem-pdf.html#' + encodeURIComponent(record.id)"),
  'Tài liệu phải mở qua viewer cùng origin, không chờ batch signed URL');
assert(!library.includes('if (record.storage_path) attachPdfPath(link,record.storage_path)'),
  'Không được gắn luồng mở tài liệu chính vào signed URL nạp bất đồng bộ');
// Không ghim cứng chuỗi phiên bản: mỗi lần phát hành số ?v= đổi theo. Điều cần
// bảo vệ là service worker phải cache đúng phiên bản script mà viewer và trang
// chính đang tải (lệch phiên bản là nguyên nhân mở PDF bằng bản cache cũ).
const viewerMatch = viewer.match(/assets\/pharmacy-pdf\.js\?v=([\w.-]+)/);
assert(viewerMatch, 'Viewer phải tải pharmacy-pdf.js kèm số phiên bản ?v=');
const shell = fs.readFileSync(path.join(root, 'assets/platform-shell.js'), 'utf8');
const shellMatch = shell.match(/assets\/pharmacy-library\.js\?v=([\w.-]+)/);
assert(shellMatch, 'Trang chính phải tải pharmacy-library.js kèm số phiên bản ?v=');
assert(pdf.includes("location.replace(pdf.data.signedUrl)"),
  'Viewer phải điều hướng tới signed URL đã xác thực');
assert(pdf.includes('directLink.href = pdf.data.signedUrl'),
  'Viewer phải có liên kết dự phòng mở PDF');
assert(worker.includes(`pharmacy-pdf.js?v=${viewerMatch[1]}`),
  `Service worker phải cache pharmacy-pdf.js đúng phiên bản ${viewerMatch[1]} của viewer`);
assert(worker.includes(`pharmacy-library.js?v=${shellMatch[1]}`),
  `Service worker phải cache pharmacy-library.js đúng phiên bản ${shellMatch[1]} của trang chính`);
// PDF phải được mở qua blob cùng origin (cửa sổ ứng dụng đã cài không hiển thị
// PDF khi điều hướng thẳng sang tên miền Supabase), có đường dự phòng mở tab mới.
assert(pdf.includes('URL.createObjectURL') && pdf.includes('location.replace(blobUrl)'),
  'Viewer phải mở PDF qua blob URL cùng origin');
assert(pdf.includes("directLink.target = '_blank'"), 'Nút dự phòng phải mở PDF ở tab mới');
console.log('Mobile PDF open regression tests: OK');

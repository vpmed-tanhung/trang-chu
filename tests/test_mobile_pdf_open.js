'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const library = fs.readFileSync(path.join(root, 'assets/pharmacy-library.js'), 'utf8');
const viewer = fs.readFileSync(path.join(root, 'xem-pdf.html'), 'utf8');
const pdf = fs.readFileSync(path.join(root, 'assets/pharmacy-pdf.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

// Mở thẳng PDF khi signed URL đã chuẩn bị xong; nếu chưa kịp thì LUÔN có trang
// xem-pdf.html làm đường dự phòng (không bao giờ để liên kết chết khi bấm sớm).
assert(library.includes("link.dataset.libraryPdfFallback = 'xem-pdf.html#' + encodeURIComponent(record.id)"),
  'Mỗi tài liệu phải có liên kết dự phòng qua viewer cùng origin');
assert(library.includes('attachPdfPath(link,record.storage_path)'),
  'Máy tính phải dùng signed URL chuẩn bị sẵn để mở thẳng PDF');
assert(library.includes('PREFER_PDF_VIEWER') && /record\.storage_path && !PREFER_PDF_VIEWER/.test(library),
  'Điện thoại/máy tính bảng phải đi qua trình xem PDF.js, không mở thẳng signed URL');
assert(/else if \(link\.dataset\.libraryPdfFallback\) \{\s*link\.href = link\.dataset\.libraryPdfFallback;/.test(library),
  'Chưa có signed URL thì href phải rơi về viewer dự phòng');
assert(library.includes("if (!path || link.dataset.libraryPdfFallback ||"),
  'Bấm khi chưa có signed URL không được bị chặn nếu đã có viewer dự phòng');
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
// Điều hướng thẳng tới signed URL (không tải blob chờ đủ cả tệp) và luôn có nút
// dự phòng mở ở tab mới.
assert(pdf.includes('renderWithPdfJs') && pdf.includes('isTouchDevice()'),
  'Viewer phải dựng PDF bằng PDF.js trên điện thoại (Safari iOS không hiển thị PDF tải thẳng từ Supabase)');
assert(fs.existsSync(path.join(root, 'assets/js/vendor/pdfjs/pdf.min.js')) &&
       fs.existsSync(path.join(root, 'assets/js/vendor/pdfjs/pdf.worker.min.js')),
  'Thiếu PDF.js trong assets/js/vendor/pdfjs');
assert(viewer.includes('assets/js/vendor/pdfjs/pdf.min.js'), 'xem-pdf.html phải nạp PDF.js cùng origin');
assert(!pdf.includes('URL.createObjectURL'), 'Không dùng blob: sẽ đứng ở trạng thái đang tải với tệp lớn');
assert(pdf.includes("directLink.target = '_blank'"), 'Nút dự phòng phải mở PDF ở tab mới');
console.log('Mobile PDF open regression tests: OK');

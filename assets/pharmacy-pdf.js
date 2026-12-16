/* Mở PDF qua trang cùng origin để tránh phụ thuộc signed URL đã được nạp
   sẵn ở trang thư viện. Cách này ổn định hơn trên mạng di động và Safari iOS. */
(async () => {
  'use strict';
  const VIEWER_BUILD = '20261216-b';
  const status = document.getElementById('library-pdf-status');
  const detail = document.getElementById('library-pdf-detail');
  const step = (text) => { if (detail) detail.textContent = 'Bước: ' + text + ' · bản ' + VIEWER_BUILD; };
  const fail = (where, error) => {
    const reason = error ? ((error.name || 'Error') + ': ' + (error.message || error)) : '';
    if (detail) detail.textContent = 'Lỗi tại bước "' + where + '": ' + reason + ' · bản ' + VIEWER_BUILD;
    console.error('[VPMED PDF viewer]', where, error);
  };
  const directLink = document.getElementById('library-pdf-direct');
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { /* hash sai định dạng */ }

  const showError = (message) => {
    status.hidden = false;
    status.textContent = message;
    if (directLink) directLink.hidden = true;
  };

  function isTouchDevice() {
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  // Yêu cầu GET đơn giản (không Range/không header tùy chỉnh) để không bị chặn ở
  // bước preflight CORS; báo tiến độ để người dùng biết trang không bị treo.
  async function downloadWithProgress(url, onProgress) {
    const response = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const total = Number(response.headers.get('content-length')) || 0;
    if (!response.body || !response.body.getReader) {
      return new Uint8Array(await response.arrayBuffer());
    }
    const reader = response.body.getReader();
    const chunks = [];
    let done = 0;
    for (;;) {
      const {done: finished, value} = await reader.read();
      if (finished) break;
      chunks.push(value);
      done += value.length;
      onProgress(done, total);
    }
    const out = new Uint8Array(done);
    let offset = 0;
    for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
    return out;
  }

  // Chỉ dựng canvas cho các trang gần vùng nhìn và giải phóng trang ở xa để
  // iPhone không hết bộ nhớ với tài liệu dài.
  async function renderWithPdfJs(url) {
    const pdfjs = window.pdfjsLib;
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/js/vendor/pdfjs/pdf.worker.min.js?v=3.11.174', location.href).href;
    step('tải tệp PDF');
    const bytes = await downloadWithProgress(url, (done, total) => {
      const mb = (n) => (n / 1048576).toFixed(1);
      status.textContent = total ? 'Đang tải tài liệu… ' + mb(done) + '/' + mb(total) + ' MB' : 'Đang tải tài liệu… ' + mb(done) + ' MB';
    });
    step('dựng PDF (' + bytes.length + ' byte)');
    const doc = await pdfjs.getDocument({data: bytes}).promise;

    const container = document.getElementById('pdf-pages');
    const original = document.getElementById('pdf-original');
    const counter = document.getElementById('pdf-pagecount');
    if (original) original.href = url;
    document.body.classList.add('pdf-mode');
    counter.textContent = doc.numPages + ' trang';

    const MAX_PIXELS = 3.5e6; // giới hạn canvas an toàn cho Safari iOS
    const pages = [];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const item = entry.target.__page;
        if (entry.isIntersecting) {
          drawPage(item);
        } else {
          releasePage(item);
        }
      }
    }, {rootMargin: '1500px 0px'});

    // Trang đang nằm giữa màn hình quyết định số trang hiển thị trên thanh công cụ.
    const counterObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) counter.textContent = 'Trang ' + entry.target.__page.number + '/' + doc.numPages;
      }
    }, {rootMargin: '-45% 0px -45% 0px'});

    const releasePage = (item) => {
      item.token++;
      if (item.canvas) { item.canvas.width = 0; item.canvas.height = 0; item.canvas.remove(); item.canvas = null; }
      item.drawn = false;
    };
    const drawPage = async (item) => {
      if (item.drawn) return;
      item.drawn = true;
      const token = ++item.token;
      const cssWidth = item.box.clientWidth || container.clientWidth;
      const base = item.page.getViewport({scale: 1});
      const cssScale = cssWidth / base.width;
      let ratio = Math.min(window.devicePixelRatio || 1, 2);
      while (ratio > 1 && base.width * base.height * cssScale * cssScale * ratio * ratio > MAX_PIXELS) ratio -= 0.25;
      const viewport = item.page.getViewport({scale: cssScale * ratio});
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      try {
        await item.page.render({canvasContext: canvas.getContext('2d'), viewport}).promise;
        if (token !== item.token) return;
        item.canvas = canvas;
        item.box.append(canvas);
      } catch (_) { item.drawn = false; }
    };

    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const view = page.getViewport({scale: 1});
      const box = document.createElement('div');
      box.className = 'pdf-page';
      box.style.width = 'min(100%, 1000px)';
      box.style.aspectRatio = view.width + ' / ' + view.height;
      container.append(box);
      const item = {number, page, box, canvas: null, drawn: false, token: 0};
      box.__page = item;
      pages.push(item);
      observer.observe(box);
      counterObserver.observe(box);
    }
  }

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    showError('Liên kết tài liệu không hợp lệ hoặc đã bị thiếu mã tài liệu.');
    return;
  }

  try {
    step('kết nối dữ liệu');
    const client = window.VPMED_PUBLIC_LIBRARY_CLIENT;
    if (!client) throw new Error('Supabase client chưa sẵn sàng. Vui lòng tải lại trang.');
    const record = await client.from('pharmacy_documents')
      .select('storage_path')
      .eq('id', id)
      .maybeSingle();

    if (record.error) throw record.error;
    if (!record.data?.storage_path) {
      showError('Tài liệu không còn hoặc tài khoản hiện tại chưa có quyền xem.');
      return;
    }

    step('tạo liên kết PDF');
    const pdf = await client.storage.from('pharmacy-pdfs')
      .createSignedUrl(record.data.storage_path, 3600);

    if (pdf.error || !pdf.data?.signedUrl) {
      throw pdf.error || new Error('Không tạo được liên kết PDF.');
    }

    // Đường dẫn dự phòng: luôn mở ở tab mới, không phụ thuộc trình xem nhúng.
    directLink.href = pdf.data.signedUrl;
    directLink.target = '_blank';
    directLink.rel = 'noopener noreferrer';
    directLink.hidden = false;
    status.textContent = 'Đã chuẩn bị xong tài liệu. Nếu PDF chưa tự mở, hãy chạm nút “Mở tệp PDF”.';

    // Điện thoại/máy tính bảng: Safari iOS thường không hiển thị PDF tải thẳng từ
    // Supabase, Android Chrome chỉ tải về. Vẽ PDF ngay trong trang bằng PDF.js.
    if (isTouchDevice() && window.pdfjsLib) {
      try {
        await renderWithPdfJs(pdf.data.signedUrl);
        return;
      } catch (renderError) {
        // Trên điện thoại, điều hướng thẳng tới Supabase thường cho trang trắng,
        // nên giữ nguyên trang này và hiện rõ lỗi cùng nút mở bản gốc.
        fail('tải/dựng PDF', renderError);
        document.body.classList.remove('pdf-mode');
        status.textContent = 'Chưa dựng được PDF trong trang. Hãy chạm “Mở tệp PDF” để mở bản gốc.';
        return;
      }
    }

    // Máy tính: điều hướng thẳng tới PDF, trình duyệt có sẵn trình xem.
    location.replace(pdf.data.signedUrl);
  } catch (error) {
    showError('Chưa mở được PDF. Hãy kiểm tra kết nối, trạng thái đăng nhập và thử tải lại tab này.');
    fail('chuẩn bị tài liệu', error);
  }
})();

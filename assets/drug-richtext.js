/* VPMED – Soạn thảo kiểu Word cho phần nội dung thuốc.
   Nội dung luôn được lọc theo danh sách thẻ cho phép và dựng lại bằng createElement, không dùng innerHTML khi hiển thị. */
(() => {
  'use strict';
  const MARK = '<!--vp-rich-->';
  const DROP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'HEAD', 'META', 'LINK', 'TITLE', 'XML', 'NOSCRIPT']);
  const TAGS = {B: 'strong', STRONG: 'strong', I: 'em', EM: 'em', U: 'u', S: 's', STRIKE: 's', DEL: 's', SUB: 'sub', SUP: 'sup', BR: 'br',
    UL: 'ul', OL: 'ol', LI: 'li', TABLE: 'table', THEAD: 'tbody', TBODY: 'tbody', TFOOT: 'tbody', TR: 'tr', TD: 'td', TH: 'th',
    P: 'p', DIV: 'p', BLOCKQUOTE: 'blockquote', H1: 'h6', H2: 'h6', H3: 'h6', H4: 'h6', H5: 'h6', H6: 'h6'};
  const BLOCKS = 'p,div,ul,ol,li,table,tbody,thead,tfoot,tr,td,th,blockquote,h1,h2,h3,h4,h5,h6';
  const SIZES = {2: '0.85em', 5: '1.25em'};
  const colorOf = (value, ignore) => {
    const color = String(value || '').trim().toLowerCase();
    if (!/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/.test(color)) return '';
    return ignore.includes(color.replace(/\s/g, '')) ? '' : color;
  };
  const BLACK = ['black', 'windowtext', 'inherit', 'initial', '#000', '#000000', 'rgb(0,0,0)'];
  const CLEAR = ['transparent', 'inherit', 'initial', 'white', '#fff', '#ffffff', 'rgb(255,255,255)', 'rgba(0,0,0,0)'];

  function build(node, out) {
    if (node.nodeType === 3) {
      // Gạch đầu dòng đi liền với chữ phía sau, không để riêng một dòng.
      const text = node.nodeValue.replace(/[\r\n\t ]+/g, ' ').replace(/^( ?[-–•+]) (?=\S)/, '$1\u00a0');
      if (text.trim() || !/^(TABLE|TBODY|THEAD|TFOOT|TR|UL|OL)$/.test(node.parentNode.nodeName)) out.append(text);
      return;
    }
    if (node.nodeType !== 1) return;
    const source = node.nodeName.toUpperCase();
    if (DROP.has(source)) return;
    const style = node.style || {};
    let tag = TAGS[source];
    // Google Docs bọc cả đoạn chép trong thẻ <b> không đậm.
    if (tag === 'strong' && /^(normal|400)$/.test(style.fontWeight)) tag = undefined;
    if (tag === 'p' && node.querySelector(BLOCKS)) tag = undefined;
    let target = out;
    const open = (name) => { const child = document.createElement(name); target.append(child); target = child; return child; };
    if (tag) {
      const made = open(tag);
      const align = style.textAlign || node.getAttribute('align') || '';
      if (/^(p|li|td|th|h6)$/.test(tag) && /^(center|right|justify)$/.test(align)) made.style.textAlign = align;
      if (tag === 'td' || tag === 'th') ['colspan', 'rowspan'].forEach((name) => {
        const n = Number(node.getAttribute(name));
        if (n > 1 && n <= 30) made.setAttribute(name, String(n));
      });
    }
    if (tag !== 'br') {
      if (tag !== 'strong' && tag !== 'h6' && tag !== 'th' && /^(bold|bolder|[6-9]00)$/.test(style.fontWeight)) open('strong');
      if (tag !== 'em' && style.fontStyle === 'italic') open('em');
      const decoration = `${style.textDecoration || ''} ${style.textDecorationLine || ''}`;
      if (tag !== 'u' && decoration.includes('underline')) open('u');
      if (tag !== 's' && decoration.includes('line-through')) open('s');
      if (style.verticalAlign === 'super') open('sup');
      if (style.verticalAlign === 'sub') open('sub');
      const color = colorOf(style.color || (source === 'FONT' && node.getAttribute('color')), BLACK);
      const back = colorOf(style.backgroundColor, CLEAR);
      const size = source === 'FONT' ? SIZES[node.getAttribute('size')] : (Object.values(SIZES).includes(style.fontSize) ? style.fontSize : '');
      if (color || back || size) {
        const span = open('span');
        if (color) span.style.color = color;
        if (back) span.style.backgroundColor = back;
        if (size) span.style.fontSize = size;
      }
    }
    node.childNodes.forEach((child) => build(child, target));
  }

  const isBlock = (node) => node.nodeType === 1 && node.matches('p,ul,ol,table,blockquote,h6');
  function clean(body) {
    const raw = document.createElement('div');
    body.childNodes.forEach((child) => build(child, raw));
    // Chữ và thẻ nằm trơ ở ngoài được gom vào đoạn văn; mục liệt kê lẻ được bọc trong danh sách.
    const result = document.createElement('div');
    let line = null, list = null;
    [...raw.childNodes].forEach((node) => {
      if (node.nodeName === 'LI') {
        if (!list) { list = document.createElement('ul'); result.append(list); }
        list.append(node);
        line = null;
        return;
      }
      list = null;
      if (isBlock(node)) { result.append(node); line = null; return; }
      if (node.nodeName === 'BR') { line = null; return; }
      if (!line) { if (node.nodeType === 3 && !node.nodeValue.trim()) return; line = document.createElement('p'); result.append(line); }
      line.append(node);
    });
    result.querySelectorAll('p,h6,li,strong,em,u,s,sub,sup,span,ul,ol,blockquote,table').forEach((node) => {
      if (!node.textContent.trim() && !node.querySelector('table') && node.nodeName !== 'TABLE') node.remove();
    });
    return result;
  }
  const parse = (html) => new DOMParser().parseFromString(html, 'text/html').body;

  // Word ghi danh sách thành các đoạn văn kèm ký hiệu giả: chuyển lại thành danh sách thật.
  function wordLists(body) {
    let list = null, previous = null;
    body.querySelectorAll('p').forEach((p) => {
      if (!/mso-list:\s*(?!none)/i.test(p.getAttribute('style') || '')) return;
      const marker = [...p.querySelectorAll('span')].find((x) => /mso-list:\s*ignore/i.test(x.getAttribute('style') || ''));
      const ordered = /^\s*(\d+|[a-zđ]|[ivx]+)[.)]/i.test(marker?.textContent || '');
      marker?.remove();
      if (!list || p.previousElementSibling !== previous || list.nodeName !== (ordered ? 'OL' : 'UL')) {
        list = body.ownerDocument.createElement(ordered ? 'ol' : 'ul');
        p.before(list);
      }
      const item = body.ownerDocument.createElement('li');
      item.append(...p.childNodes);
      list.append(item);
      p.remove();
      previous = list;
    });
    return body;
  }

  const isRich = (value) => typeof value?.[0] === 'string' && value[0].startsWith(MARK);
  const paragraphs = (lines) => {
    const box = document.createElement('div');
    lines.forEach((text) => { const p = document.createElement('p'); p.textContent = text; box.append(p); });
    return box;
  };
  const toBox = (value) => (isRich(value) ? clean(parse(value[0].slice(MARK.length))) : paragraphs(value || []));
  const render = (value) => {
    const box = toBox(value);
    box.className = 'dl-rich-view';
    return box;
  };

  // Không định dạng gì thì vẫn lưu từng dòng chữ như trước.
  function read(area) {
    const box = clean(area);
    const plain = [...box.children].every((x) => x.nodeName === 'P' && !x.getAttribute('style') && [...x.childNodes].every((c) => c.nodeType === 3));
    if (plain) return [...box.children].map((x) => x.textContent.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
    return [MARK + box.innerHTML];
  }

  // Trình duyệt hay lồng danh sách, bảng vào trong đoạn văn; gỡ ra để các lệnh sau không làm vỡ cấu trúc.
  function normalize(area) {
    const selection = window.getSelection();
    const at = selection.rangeCount ? [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset] : null;
    let changed = false;
    area.querySelectorAll('p').forEach((p) => {
      if (!p.querySelector(':scope > ul, :scope > ol, :scope > table, :scope > p')) return;
      p.replaceWith(...p.childNodes);
      changed = true;
    });
    if (changed && at && at[0].isConnected && at[2].isConnected) selection.setBaseAndExtent(...at);
  }
  // Chèn bảng ngay sau đoạn đang đặt con trỏ.
  function addTable(area) {
    let block = window.getSelection().anchorNode;
    while (block && block !== area && block.parentNode !== area) block = block.parentNode;
    const table = document.createElement('table');
    const body = table.createTBody();
    for (let r = 0; r < 3; r += 1) {
      const row = body.insertRow();
      for (let c = 0; c < 3; c += 1) row.insertCell().append(document.createElement('br'));
    }
    const after = emptyLine();
    if (block && block !== area) block.after(table, after); else area.append(table, after);
    window.getSelection().collapse(table.rows[0].cells[0], 0);
  }

  const emptyLine = () => { const p = document.createElement('p'); p.append(document.createElement('br')); return p; };
  function editor(value, label, tidy, onChange) {
    const area = document.createElement('div');
    area.className = 'dl-rich';
    area.contentEditable = 'true';
    // Bộ kiểm chính tả của trình duyệt không hiểu tiếng Việt, gạch đỏ làm khó đọc.
    area.spellcheck = false;
    area.setAttribute('role', 'textbox');
    area.setAttribute('aria-multiline', 'true');
    area.setAttribute('aria-label', label);
    area.append(...toBox(value).childNodes);
    area.querySelectorAll('td:empty,th:empty').forEach((cell) => cell.append(document.createElement('br')));
    if (!area.firstChild) area.append(emptyLine());
    area.oninput = onChange;
    area.onfocus = () => document.execCommand('defaultParagraphSeparator', false, 'p');
    area.onpaste = (event) => {
      const data = event.clipboardData;
      const html = data?.getData('text/html');
      const text = data?.getData('text/plain');
      if (!html && !text) return;
      event.preventDefault();
      const box = html ? clean(wordLists(parse(html))) : paragraphs(tidy(text.split(/\r?\n/)));
      const single = box.children.length === 1 && box.firstElementChild.nodeName === 'P';
      document.execCommand('insertHTML', false, single ? box.firstElementChild.innerHTML : box.innerHTML);
      normalize(area);
      onChange();
    };
    area.onkeydown = (event) => {
      if (event.key !== 'Tab' || !closest('li')) return;
      event.preventDefault();
      document.execCommand(event.shiftKey ? 'outdent' : 'indent');
    };
    return area;
  }

  const closest = (selector) => {
    const node = window.getSelection()?.anchorNode;
    return (node?.nodeType === 1 ? node : node?.parentElement)?.closest(selector) || null;
  };

  function tableAction(action) {
    const cell = closest('.dl-rich td, .dl-rich th');
    if (!cell) { window.alert('Hãy bấm vào một ô trong bảng trước.'); return; }
    const row = cell.parentElement, table = row.closest('table'), at = cell.cellIndex;
    const blank = () => { const td = document.createElement('td'); td.append(document.createElement('br')); return td; };
    if (action === 'addRow') { const next = document.createElement('tr'); [...row.cells].forEach(() => next.append(blank())); row.after(next); }
    if (action === 'addCol') [...table.rows].forEach((r) => (r.cells[at] ? r.cells[at].after(blank()) : r.append(blank())));
    if (action === 'delRow') row.remove();
    if (action === 'delCol') [...table.rows].forEach((r) => r.cells[at]?.remove());
    if (action === 'delTable' || !table.querySelector('td,th')) table.remove();
  }

  // Một thanh công cụ dùng chung cho mọi ô, áp dụng vào chỗ đang chọn.
  function toolbar(root, onChange) {
    const bar = document.createElement('div');
    bar.className = 'dl-toolbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Định dạng văn bản');
    let range = null;
    const remember = () => {
      if (!bar.isConnected) { document.removeEventListener('selectionchange', remember); return; }
      const selection = window.getSelection();
      if (!selection.rangeCount) return;
      const node = selection.getRangeAt(0).commonAncestorContainer;
      const area = (node.nodeType === 1 ? node : node.parentElement)?.closest('.dl-rich');
      if (area && root.contains(area)) range = selection.getRangeAt(0).cloneRange();
    };
    document.addEventListener('selectionchange', remember);
    const run = (task) => {
      if (!range || !range.startContainer.isConnected) { window.alert('Hãy bấm vào ô nội dung cần định dạng trước.'); return; }
      const node = range.commonAncestorContainer;
      const area = (node.nodeType === 1 ? node : node.parentElement).closest('.dl-rich');
      area.focus({preventScroll: true});
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      normalize(area);
      task(area);
      normalize(area);
      // Ghi lại vùng chọn ngay, vì lệnh vừa chạy đã đổi cấu trúc chữ.
      remember();
      onChange();
    };
    const command = (name, value, css = false) => run(() => {
      document.execCommand('styleWithCSS', false, css);
      document.execCommand(name, false, value);
    });
    const group = () => { const box = document.createElement('span'); box.className = 'dl-tool-group'; bar.append(box); return box; };
    const button = (box, text, title, onclick, className = '') => {
      const node = document.createElement('button');
      node.type = 'button';
      node.textContent = text;
      node.title = title;
      node.setAttribute('aria-label', title);
      node.className = className;
      node.onmousedown = (event) => event.preventDefault();
      node.onclick = onclick;
      box.append(node);
    };
    const choose = (box, title, options, apply) => {
      const node = document.createElement('select');
      node.setAttribute('aria-label', title);
      [[title, ''], ...options].forEach(([text, value]) => node.add(new Option(text, value)));
      node.onchange = () => { if (node.value) apply(node.value); node.selectedIndex = 0; };
      box.append(node);
    };
    let box = group();
    button(box, '↶', 'Hoàn tác (Ctrl+Z)', () => command('undo'));
    button(box, '↷', 'Làm lại (Ctrl+Y)', () => command('redo'));
    box = group();
    button(box, 'B', 'In đậm (Ctrl+B)', () => command('bold'), 'dl-b');
    button(box, 'I', 'In nghiêng (Ctrl+I)', () => command('italic'), 'dl-i');
    button(box, 'U', 'Gạch chân (Ctrl+U)', () => command('underline'), 'dl-u');
    button(box, 'S', 'Gạch ngang', () => command('strikeThrough'), 'dl-s');
    button(box, 'x²', 'Chỉ số trên', () => command('superscript'));
    button(box, 'x₂', 'Chỉ số dưới', () => command('subscript'));
    box = group();
    choose(box, 'Kiểu đoạn', [['Văn bản thường', 'p'], ['Tiêu đề phụ', 'h6']], (value) => command('formatBlock', value));
    choose(box, 'Cỡ chữ', [['Nhỏ', '2'], ['Thường', '3'], ['Lớn', '5']], (value) => command('fontSize', value));
    choose(box, 'Màu chữ', [['Đen', '#000000'], ['Đỏ', '#b91c1c'], ['Xanh dương', '#1d4ed8'], ['Xanh lá', '#15803d'], ['Cam', '#c2410c']], (value) => command('foreColor', value, true));
    choose(box, 'Tô nền', [['Không tô', 'transparent'], ['Vàng', '#fef08a'], ['Xanh', '#bfdbfe'], ['Hồng', '#fecaca']], (value) => command('hiliteColor', value, true));
    box = group();
    button(box, '• ≡', 'Danh sách dấu chấm', () => command('insertUnorderedList'));
    button(box, '1. ≡', 'Danh sách đánh số', () => command('insertOrderedList'));
    button(box, '⇤', 'Giảm thụt lề', () => command('outdent'));
    button(box, '⇥', 'Tăng thụt lề', () => command('indent'));
    box = group();
    button(box, 'Trái', 'Căn trái', () => command('justifyLeft', null, true));
    button(box, 'Giữa', 'Căn giữa', () => command('justifyCenter', null, true));
    button(box, 'Phải', 'Căn phải', () => command('justifyRight', null, true));
    button(box, 'Đều', 'Căn đều hai bên', () => command('justifyFull', null, true));
    box = group();
    button(box, '▦ Bảng', 'Chèn bảng 3 × 3', () => run(addTable));
    button(box, '+ Hàng', 'Thêm hàng bên dưới', () => run(() => tableAction('addRow')));
    button(box, '+ Cột', 'Thêm cột bên phải', () => run(() => tableAction('addCol')));
    button(box, '− Hàng', 'Xoá hàng', () => run(() => tableAction('delRow')));
    button(box, '− Cột', 'Xoá cột', () => run(() => tableAction('delCol')));
    button(box, 'Xoá bảng', 'Xoá cả bảng', () => run(() => tableAction('delTable')));
    box = group();
    button(box, 'Xoá định dạng', 'Bỏ định dạng của phần đang chọn', () => command('removeFormat'));
    return bar;
  }

  window.VPMED_RICH = {isRich, render, editor, read, toolbar};
})();

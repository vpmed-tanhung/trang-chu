/* VPMED – Tra cứu thuốc. Nội dung chuyên môn chỉ hiện sau khi dược sĩ kiểm duyệt. */
(() => {
  'use strict';
  const view = document.getElementById('view-huong-dan-su-dung');
  const drugs = window.VPMED_DRUG_CATALOG;
  const rich = window.VPMED_RICH;
  if (!view || !Array.isArray(drugs) || view.querySelector('.drug-lookup')) return;

  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const norm = (s) => fold(s).replace(/[^a-z0-9]/g, '');
  const groupOf = (d) => d.group || 'Chưa phân nhóm';
  const titleOf = (d) => `${(d.brands || []).join(', ')} – ${d.strength}`;
  // Tiêu đề dược sĩ đã sửa: phải hiện giống nhau ở trang thuốc, danh sách và tìm kiếm.
  const titles = new Map();
  const labelOf = (d) => titles.get(d.id) || titleOf(d);
  const nameOf = (d) => titles.get(d.id) || (d.brands || []).join(', ');
  const index = drugs.map((d) => ({d, group: groupOf(d), active: fold(d.active), reg: fold((d.regNumbers || []).join(' '))}));
  function reindex() {
    index.forEach((x) => {
      const names = [...(x.d.brands || []), titles.get(x.d.id)];
      x.all = fold([...names, x.d.active, ...(x.d.regNumbers || [])].join(' '));
      x.brand = fold(names.join(' '));
    });
    index.sort((x, y) => labelOf(x.d).localeCompare(labelOf(y.d), 'vi'));
  }
  reindex();

  const button = (className, text, onclick) => {
    const node = el('button', className, text);
    node.type = 'button';
    node.onclick = onclick;
    return node;
  };

  const DRAFTS = 'pharmacy_drug_drafts', PUBLISHED = 'pharmacy_drug_published';
  const PUBLIC_FIELDS = 'drug_id,content,draft_revision,reviewer_name,reviewed_at';
  let auth = null, approved = new Map(), drafts = new Map(), loadError = '', sequence = 0, current = null, dirty = false;
  const readClient = () => auth?.client || window.VPMED_PUBLIC_LIBRARY_CLIENT;
  // Chỉ người biên tập thấy thuốc chưa duyệt; mọi người khác chỉ thấy thuốc dược sĩ đã kiểm duyệt.
  const visible = () => canEdit() ? index : index.filter((x) => approved.has(x.d.id));
  const canEdit = () => auth?.canEditContent === true && auth?.profile?.status === 'approved';
  const isPending = (id) => !approved.has(id) || (drafts.has(id) && approved.get(id).draft_revision !== drafts.get(id));
  const check = (result) => { if (result.error) throw result.error; return result.data; };
  const say = (message) => window.alert(message);
  const leave = () => !dirty || window.confirm('Bạn có thay đổi chưa lưu. Rời đi và bỏ thay đổi?') && !(dirty = false);
  window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  const root = el('section', 'drug-lookup');
  const crumbs = el('nav', 'dl-crumbs');
  crumbs.setAttribute('aria-label', 'Đường dẫn');
  const search = el('div', 'dl-card dl-search');
  search.append(el('h2', '', 'Tra cứu thuốc & biệt dược'));
  const input = el('input');
  input.type = 'search';
  input.placeholder = 'Nhập tên thuốc, hoạt chất, số đăng ký…';
  input.setAttribute('aria-label', 'Tìm thuốc');
  const scopes = el('div', 'dl-scopes');
  let scope = 'all';
  [['all', 'Tất cả'], ['brand', 'Biệt dược'], ['active', 'Hoạt chất'], ['reg', 'Số đăng ký']].forEach(([value, label]) => {
    const wrap = el('label');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'dl-scope';
    radio.checked = value === scope;
    radio.onchange = () => { scope = value; runSearch(); };
    wrap.append(radio, ` ${label}`);
    scopes.append(wrap);
  });
  search.append(input, scopes);

  const home = el('div');
  const results = el('div', 'dl-results');
  const detail = el('article', 'dl-card dl-detail');
  detail.hidden = true;
  root.append(crumbs, search, results, detail, home);

  const setCrumbs = (...items) => {
    crumbs.replaceChildren(button('', 'Hướng dẫn sử dụng', goHome));
    items.forEach(([label, onclick]) => crumbs.append(el('span', '', '/'), onclick ? button('', label, onclick) : el('span', '', label)));
  };

  function goHome() {
    if (!leave()) return;
    current = null;
    input.value = '';
    results.replaceChildren();
    detail.hidden = true;
    home.hidden = false;
    setCrumbs();
  }

  function showList(title, items, limit = 24) {
    if (!leave()) return;
    current = null;
    detail.hidden = true;
    home.hidden = true;
    results.replaceChildren(el('h3', 'dl-heading', `${title} (${items.length})`));
    const grid = el('div', 'dl-grid');
    items.slice(0, limit).forEach(({d}) => {
      const item = button('dl-tile', '', () => show(d));
      const text = el('span');
      text.append(el('strong', '', labelOf(d)), el('small', '', d.active));
      if (d.highRisk) text.append(el('small', 'dl-badge', '⚠️ Nguy cơ cao'));
      if (approved.has(d.id)) text.append(el('small', 'dl-ok', '✔ Dược sĩ đã kiểm duyệt'));
      if (canEdit() && isPending(d.id)) text.append(el('small', 'dl-wait', '● Chờ kiểm duyệt'));
      item.append(el('i', '', '💊'), text);
      grid.append(item);
    });
    results.append(grid);
    if (!items.length) results.append(el('p', '', 'Không tìm thấy thuốc phù hợp.'));
    if (items.length > limit) results.append(button('dl-more', 'Xem thêm ›', () => showList(title, items, limit + 24)));
  }

  function openGroup(name) {
    setCrumbs([name]);
    showList(name, visible().filter((x) => x.group === name));
  }

  // Lưới nhóm trị liệu
  const icons = [[/khong phai/, '📦'], [/tim mach/, '❤️'], [/mau va/, '🩸'], [/khang sinh/, '🦠'], [/khang nam/, '🧫'], [/tieu hoa/, '🍽️'], [/ho hap/, '🫁'],
    [/than kinh/, '🧠'], [/giam dau/, '🌡️'], [/noi tiet - dai/, '🩺'], [/dai thao/, '🩺'], [/ung thu/, '🎗️'], [/vitamin/, '🍊'], [/dich truyen/, '💧'], [/mat/, '👁️'],
    [/gay me/, '😷'], [/cap cuu/, '🚑'], [/di ung/, '🤧'], [/da lieu/, '🧴'], [/san phu/, '🤰'], [/than - tiet|than – tiet/, '🚰'], [/can quang/, '🩻'], [/dong y/, '🌿']];
  const iconOf = (name) => (icons.find(([re]) => re.test(fold(name))) || [null, '💊'])[1];
  const groups = el('div', 'dl-grid');
  function renderGroups() {
    const counts = new Map();
    visible().forEach((x) => counts.set(x.group, (counts.get(x.group) || 0) + 1));
    groups.replaceChildren(...[...counts].sort((x, y) => (x[0] === 'Chưa phân nhóm') - (y[0] === 'Chưa phân nhóm') || x[0].localeCompare(y[0], 'vi'))
      .map(([name, count]) => {
        const tile = button('dl-tile', '', () => openGroup(name));
        const text = el('span');
        text.append(el('strong', '', name), el('small', '', `${count} thuốc`));
        tile.append(el('i', '', iconOf(name)), text);
        return tile;
      }));
  }

  // Bảng tra cứu nhanh phía dưới
  const quick = el('div', 'dl-card dl-quick');
  const tabs = el('div', 'dl-tabs');
  const links = el('div', 'dl-links');
  const actives = () => [...new Set(visible().map((x) => x.d.active).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'vi'));
  const modes = [
    ['Tra cứu thuốc', () => visible().map((x) => [nameOf(x.d), () => show(x.d)]), () => showList('Tất cả thuốc', visible())],
    ['Tra cứu dược chất', () => actives().map((a) => [a, () => { setCrumbs([a]); showList(a, visible().filter((x) => x.d.active === a)); }]),
      () => renderLinks(1, actives().length)]];
  function renderLinks(mode, limit = 9) {
    [...tabs.children].forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === mode)));
    const [, items, all] = modes[mode];
    links.replaceChildren(...items().slice(0, limit).map(([label, onclick]) => button('', label, onclick)));
    if (limit === 9) links.append(button('dl-more', 'Xem tất cả ›', () => { if (mode === 0) setCrumbs(['Tất cả thuốc']); all(); }));
  }
  modes.forEach(([label], i) => tabs.append(button('', label, () => renderLinks(i))));
  quick.append(tabs, links);
  const risky = () => visible().filter((x) => x.d.highRisk).sort((a, b) => a.d.riskNo - b.d.riskNo);
  const alertTile = button('dl-tile dl-risk', '', () => { setCrumbs(['Thuốc nguy cơ cao']); showList('Thuốc nguy cơ cao', risky(), risky().length); });
  const alertText = el('span');
  const riskCount = el('small');
  alertText.append(el('strong', '', 'Thuốc nguy cơ cao'), riskCount);
  alertTile.append(el('i', '', '⚠️'), alertText);
  const tools = el('div', 'dl-card dl-tools');
  tools.hidden = true;
  const pendingButton = button('dl-act', '', () => { setCrumbs(['Chờ kiểm duyệt']); showList('Chờ kiểm duyệt', index.filter((x) => isPending(x.d.id))); });
  const approvedButton = button('dl-act', '', () => { setCrumbs(['Đã kiểm duyệt']); showList('Đã kiểm duyệt', index.filter((x) => approved.has(x.d.id))); });
  const importInput = el('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.hidden = true;
  const importButton = button('dl-act', '⬆ Nhập bản nháp (.json)', () => importInput.click());
  importInput.onchange = async () => {
    const file = importInput.files[0];
    importInput.value = '';
    if (!file) return;
    importButton.disabled = true;
    try {
      const ids = new Set(drugs.map((d) => d.id));
      const rows = JSON.parse(await file.text()).drafts.filter((r) => ids.has(r.drug_id));
      let added = 0, filled = 0;
      for (let i = 0; i < rows.length; i += 50) {
        const part = rows.slice(i, i + 50);
        const found = check(await auth.client.from(DRAFTS).select('drug_id,revision,content').in('drug_id', part.map((r) => r.drug_id)));
        const current = new Map(found.map((r) => [r.drug_id, r]));
        const fresh = part.filter((r) => !current.has(r.drug_id))
          .map((r) => ({drug_id: r.drug_id, content: mergeDraft(r.base || {}, r) || r.content}));
        if (fresh.length) check(await auth.client.from(DRAFTS).upsert(fresh, {onConflict: 'drug_id', ignoreDuplicates: true}));
        added += fresh.length;
        // Chỉ tệp có "base" mới bổ sung vào bản nháp cũ; thuốc đã duyệt thì không đụng tới.
        for (const r of part.filter((x) => x.base && current.has(x.drug_id) && !approved.has(x.drug_id))) {
          const old = current.get(r.drug_id);
          const next = mergeDraft(old.content, r);
          if (!next) continue;
          filled += check(await auth.client.from(DRAFTS).update({content: next}).eq('drug_id', r.drug_id).eq('revision', old.revision).select('drug_id')).length;
        }
      }
      say(`Đã thêm ${added} bản nháp mới, bổ sung ${filled} bản nháp cũ. Phần đã sửa tay và thuốc đã duyệt được giữ nguyên.`);
    } catch (error) { say(`Không nhập được: ${error.message}`); }
    importButton.disabled = false;
    await load();
  };
  tools.append(el('strong', '', 'Kiểm duyệt nội dung'), pendingButton, approvedButton, importButton, importInput);
  const status = el('p', 'dl-note');
  status.hidden = true;
  const empty = el('p', 'dl-missing', 'Chưa có thuốc nào được dược sĩ kiểm duyệt.');
  const heading = el('h3', 'dl-heading', 'Thuốc theo nhóm trị liệu');
  function renderHome() {
    const none = !visible().length;
    renderGroups();
    renderLinks(0);
    riskCount.textContent = `${risky().length} thuốc · Danh mục của Bệnh viện VPMED Tân Hưng`;
    alertTile.hidden = !risky().length;
    heading.hidden = quick.hidden = none;
    empty.hidden = !none || !!loadError;
  }
  home.append(status, empty, tools, alertTile, heading, groups, quick);

  async function load() {
    const run = ++sequence;
    let published = [], saved = [];
    loadError = '';
    const client = readClient();
    if (client) {
      try {
        const columns = 'drug_id,draft_revision,reviewer_name,reviewed_at';
        // Nếu máy chủ không đọc được riêng danh mục thì vẫn phải hiện đủ thuốc đã duyệt.
        try { published = check(await client.from(PUBLISHED).select(`${columns},category:content->category,title:content->title`)); }
        catch (error) { published = check(await client.from(PUBLISHED).select(columns)); }
        if (canEdit()) {
          try { saved = check(await auth.client.from(DRAFTS).select('drug_id,revision,title:content->title')); }
          catch (error) { saved = check(await auth.client.from(DRAFTS).select('drug_id,revision')); }
        }
      } catch (error) { loadError = 'Không tải được nội dung kiểm duyệt. Vui lòng kiểm tra kết nối và tải lại trang.'; }
    }
    if (run !== sequence) return;
    approved = new Map(published.map((r) => [r.drug_id, r]));
    // Danh mục dược sĩ đã sửa và duyệt quyết định thuốc nằm ở nhóm trị liệu nào.
    index.forEach((x) => { x.group = approved.get(x.d.id)?.category?.[0] || groupOf(x.d); });
    drafts = new Map(saved.map((r) => [r.drug_id, r.revision]));
    titles.clear();
    const keep = (r) => { const text = r.title?.join(' '); if (text) titles.set(r.drug_id, text); else titles.delete(r.drug_id); };
    published.forEach(keep);
    // Người biên tập thấy tiêu đề của bản nháp đang chờ duyệt, giống trang thuốc.
    saved.filter((r) => approved.get(r.drug_id)?.draft_revision !== r.revision).forEach(keep);
    reindex();
    status.textContent = loadError;
    status.hidden = !loadError;
    tools.hidden = !canEdit();
    renderHome();
    pendingButton.textContent = `● Chờ kiểm duyệt (${drugs.filter((d) => isPending(d.id)).length})`;
    approvedButton.textContent = `✔ Đã kiểm duyệt (${approved.size})`;
    if (current && !dirty) show(current, false);
    else if (!detail.hidden) return;
    else if (input.value) runSearch();
  }

  function runSearch() {
    const words = fold(input.value).split(/\s+/).filter(Boolean);
    if (!words.length) { goHome(); return; }
    setCrumbs(['Kết quả tìm kiếm']);
    showList('Kết quả', visible().filter((x) => words.every((w) => x[scope].includes(w))));
  }

  // [mục, [[trường, tiêu đề phụ]]] – thứ tự theo cấu trúc Khoa Dược yêu cầu.
  const SECTIONS = [
    ['Thành phần', []],
    ['Chỉ định', [['indications', '']]],
    ['Liều dùng phù hợp', [['standard', ''], ['infusionDetails', 'Pha / truyền'], ['missedDose', 'Khi quên liều'], ['overdose', 'Khi dùng quá liều']]],
    ['Chống chỉ định', [['contraindications', '']]],
    ['Cảnh báo và thận trọng', [['precautions', ''], ['pregnancy', 'Thời kỳ mang thai'], ['lactation', 'Thời kỳ cho con bú'], ['driving', 'Lái xe và vận hành máy móc']]],
    ['Tác dụng phụ', [['adverseEffects', '']]],
    ['Tương tác thuốc', [['interactions', '']]],
    ['Cách bảo quản', [['storage', '']]]];
  // Gộp bản nhập vào nội dung đang có: chỉ thay mục đang trống hoặc còn y nguyên bản trích trước (row.base).
  // Trả về null nếu không có gì thay đổi.
  function mergeDraft(content, row) {
    const next = {...content};
    let changed = false;
    Object.entries(row.content).forEach(([key, value]) => {
      if (key === 'editorNote') return;
      const now = JSON.stringify(next[key] || []);
      const untouched = !next[key]?.length || now === JSON.stringify(row.base?.[key]);
      if (untouched && now !== JSON.stringify(value)) { next[key] = value; changed = true; }
    });
    if (!changed) return null;
    next.editorNote = [...new Set([...(content.editorNote || []), ...(row.content.editorNote || [])])];
    return next;
  }

  const hasContent = (content) => SECTIONS.some(([, fields]) => fields.some(([key]) => content[key]?.length));

  // Bảng thông tin chung: [trường, nhãn, giá trị sẵn có trong danh mục]. Dược sĩ sửa được từng dòng.
  const INFO = [
    ['regNumber', 'Số đăng ký', (d) => (d.regNumbers || []).join(', ')],
    ['pack', 'Quy cách', (d) => d.pack],
    ['composition', 'Thành phần', (d) => (d.active && d.strength ? `${d.active} (${d.strength})` : d.active)],
    ['category', 'Danh mục', (d) => d.group],
    ['form', 'Dạng bào chế', (d) => d.form],
    ['route', 'Đường dùng', (d) => d.productRoute],
    ['manufacturer', 'Nhà sản xuất'],
    ['country', 'Nước sản xuất'],
    ['shelfLife', 'Hạn sử dụng']];
  // Danh mục chọn được: nhóm thuốc còn thiếu trong dữ liệu và các loại sản phẩm không phải thuốc.
  const EXTRA_GROUPS = ['Ký sinh trùng – chống lao', 'Vắc xin – sinh phẩm'];
  const FOOD_GROUPS = ['Thực phẩm bảo vệ sức khỏe', 'Thực phẩm bổ sung', 'Thực phẩm dinh dưỡng y học',
    'Thực phẩm dùng cho chế độ ăn đặc biệt', 'Sản phẩm dinh dưỡng cho trẻ đến 36 tháng tuổi'];
  const OTHER_GROUPS = ['Thiết bị, vật tư y tế', 'Mỹ phẩm', 'Chế phẩm diệt khuẩn, diệt côn trùng y tế'];
  const LOOKUP_URL = 'https://dichvucong.dav.gov.vn/congbothuoc/index';
  const defaultOf = (d, fallback) => (fallback && fallback(d)) || '';

  function infoBlock(d, content) {
    const box = el('div', 'dl-info');
    if (rich.isRich(content.summary)) {
      const summary = rich.render(content.summary);
      summary.classList.add('dl-summary');
      box.append(summary);
    } else tidy(content.summary || []).forEach((line) => box.append(el('p', 'dl-summary', line)));
    const facts = el('dl', 'dl-facts');
    INFO.forEach(([key, label, fallback]) => {
      const value = content[key]?.join('\n') || defaultOf(d, fallback);
      const dd = el('dd', value ? '' : 'dl-missing', value || 'Đang cập nhật');
      if (key === 'regNumber' && value) {
        const copy = button('dl-copy', 'Sao chép', async () => {
          try { await navigator.clipboard.writeText(value); copy.textContent = 'Đã chép'; }
          catch (e) { window.prompt('Chép số đăng ký:', value); }
        });
        const link = el('a', 'dl-lookup', 'Tra cứu số đăng ký thuốc được cấp phép');
        link.href = LOOKUP_URL;
        link.target = '_blank';
        link.rel = 'noopener';
        dd.append(' ', copy, link);
      }
      if (key === 'category' && index.some((x) => x.group === value)) dd.replaceChildren(button('dl-copy', value, () => openGroup(value)));
      facts.append(el('dt', '', label), dd);
    });
    const category = content.category?.[0] || d.group;
    const note = FOOD_GROUPS.includes(category) ? 'Sản phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.'
      : OTHER_GROUPS.includes(category) ? 'Sản phẩm này không phải là thuốc. Sử dụng theo hướng dẫn của nhà sản xuất.'
      : 'Việc sử dụng thuốc theo chỉ định của bác sĩ và tờ hướng dẫn sử dụng kèm theo thuốc.';
    box.append(facts, el('p', 'dl-disclaimer', `Lưu ý: Thông tin trên trang chỉ để tham khảo. ${note}`));
    return box;
  }

  // Mục đang đọc trên menu trái nhảy theo vị trí cuộn trang.
  let spy = null;
  window.addEventListener('scroll', () => spy?.(), {capture: true, passive: true});

  function followScroll(body, nav, boxes) {
    const jumps = [...nav.children];
    let locked = 0;
    const mark = (i) => {
      jumps.forEach((x, n) => (n === i ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
      if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({left: jumps[i].offsetLeft - nav.offsetLeft - 16});
    };
    let current = 0;
    const update = () => {
      if (!body.isConnected || !body.offsetParent) return;
      // Đang thu gọn thì menu đứng yên ở mục đầu; chỉ chạy theo khi đã bấm “Xem thêm”.
      if (body.classList.contains('dl-closed')) { if (current !== 0) { current = 0; mark(0); } return; }
      // Đang cuộn tới mục vừa bấm thì giữ nguyên, tới khi trang dừng hẳn.
      if (locked) { clearTimeout(locked); locked = setTimeout(() => { locked = 0; }, 160); return; }
      const rect = body.getBoundingClientRect();
      const base = (parseFloat(root.style.getPropertyValue('--dl-top')) || 0) + 120;
      // Gần cuối trang, vạch đọc hạ dần vừa đủ để các mục ngắn cuối cùng vẫn được đánh dấu.
      const page = document.scrollingElement;
      const left = page.scrollHeight - window.innerHeight - page.scrollTop;
      const short = Math.max(0, boxes[boxes.length - 1].getBoundingClientRect().top - left - base + 1);
      const zone = Math.min(Math.max(0, window.innerHeight - base), left + base - rect.top);
      const extra = zone > 0 ? short * Math.max(0, Math.min(1, 1 - left / zone)) : 0;
      let next = 0;
      boxes.forEach((box, i) => { if (box.getBoundingClientRect().top <= base + extra) next = i; });
      if (next !== current) { current = next; mark(next); }
    };
    spy = update;
    return (i) => {
      clearTimeout(locked);
      locked = setTimeout(() => { locked = 0; }, 400);
      current = i;
      mark(i);
    };
  }

  const toLines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);
  // Chữ chép từ PDF/Word hay bị ngắt giữa câu. Chỉ nối khi chắc là cùng một câu: dòng trên đủ dài,
  // chưa có dấu kết câu, dòng dưới bắt đầu bằng chữ thường và không phải mục liệt kê (a) b) …).
  function tidy(lines) {
    const out = [];
    let last = '';
    lines.map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean).forEach((line) => {
      const joined = out.length && (/,$/.test(last) || last.length >= 35) && !/[.!?:;…]$/.test(last)
        && /^\p{Ll}/u.test(line) && !/^\p{Ll}[).]\s/u.test(line);
      if (joined) out[out.length - 1] += ` ${line}`; else out.push(line);
      last = line;
    });
    return out;
  }
  const isProse = (key) => key === 'summary' || SECTIONS.some(([, fields]) => fields.some(([name]) => name === key));

  // Ảnh nằm ngay trong nội dung thuốc (data URL) nên được lưu, duyệt và gỡ cùng một lần với chữ.
  const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const PHOTO_LIMIT = 100000; // mỗi ảnh sau khi thu nhỏ
  const PHOTO_MAX = 6;
  const SIZE_LIMIT = 1500000; // cả bản ghi gồm chữ và ảnh (CSDL cho tối đa 2.000.000 byte)
  const photosOf = (content) => (content.photo || []).filter((x) => PHOTO_RE.test(x || '')).slice(0, PHOTO_MAX);

  function photoImage(src, alt) {
    const img = el('img');
    img.src = src;
    img.alt = alt;
    return img;
  }

  // Một khung ảnh lớn, bên dưới là các ảnh nhỏ để bấm chuyển.
  function gallery(photos, name) {
    const box = el('div', 'dl-gallery');
    const media = el('div', 'dl-media');
    box.append(media);
    if (!photos.length) {
      media.append(el('span', 'dl-pill', '💊'), el('small', '', 'Chưa có ảnh sản phẩm'));
      return box;
    }
    const thumbs = el('div', 'dl-thumbs');
    const pick = (index) => {
      media.replaceChildren(photoImage(photos[index], `Ảnh sản phẩm ${name}${photos.length > 1 ? ` (${index + 1}/${photos.length})` : ''}`));
      [...thumbs.children].forEach((x, i) => x.setAttribute('aria-pressed', String(i === index)));
    };
    if (photos.length > 1) {
      photos.forEach((src, i) => {
        const thumb = button('dl-thumb', '', () => pick(i));
        thumb.setAttribute('aria-label', `Xem ảnh ${i + 1}`);
        thumb.append(photoImage(src, ''));
        thumbs.append(thumb);
      });
      box.append(thumbs);
    }
    pick(0);
    return box;
  }

  async function shrinkPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      for (const side of [800, 640, 520, 400]) {
        const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const pen = canvas.getContext('2d');
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
        pen.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.82, 0.68]) {
          const data = canvas.toDataURL('image/jpeg', quality);
          if (data.length <= PHOTO_LIMIT) return data;
        }
      }
      throw new Error('Ảnh quá lớn, hãy chọn ảnh khác.');
    } finally { URL.revokeObjectURL(url); }
  }

  async function show(d, scroll = true) {
    if (!leave()) return;
    current = d;
    root.style.setProperty('--dl-top', `${document.getElementById('vpmedHeader')?.offsetHeight || 0}px`);
    const group = approved.get(d.id)?.category?.[0] || groupOf(d);
    const name = nameOf(d);
    setCrumbs([group, () => openGroup(group)], [name]);
    results.replaceChildren();
    home.hidden = true;
    detail.hidden = false;
    const large = detail.classList.contains('dl-large');
    detail.replaceChildren(el('p', 'dl-missing', 'Đang tải…'));

    let published = null, draft = null, error = '';
    const client = readClient();
    if (client) {
      try {
        published = check(await client.from(PUBLISHED).select(PUBLIC_FIELDS).eq('drug_id', d.id).maybeSingle());
        if (canEdit()) draft = check(await auth.client.from(DRAFTS).select('*').eq('drug_id', d.id).maybeSingle());
      } catch (e) { error = 'Không tải được nội dung. Vui lòng tải lại trang.'; }
    }
    if (current !== d || dirty) return;
    detail.replaceChildren();
    const pending = draft && published?.draft_revision !== draft.revision;
    // Người biên tập thấy bản nháp đang chờ duyệt; người dùng chỉ thấy bản đã duyệt.
    const shown = (pending ? draft.content : published?.content) || {};

    const head = el('header', 'dl-head');
    const media = gallery(photosOf(shown), name);
    const info = el('div');
    info.append(el('h3', 'dl-title', shown.title?.join(' ') || titleOf(d)), el('p', 'dl-active', shown.subtitle?.join(' ') || d.active));
    if (published && !pending) {
      const date = new Date(published.reviewed_at).toLocaleDateString('vi-VN');
      info.append(el('p', 'dl-verified', `✔ Đã được dược sĩ kiểm duyệt nội dung · ${date}`));
    }
    if (d.highRisk) {
      const alert = el('div', 'dl-alert');
      alert.append(el('div', '', `⚠️ Thuốc nguy cơ cao (báo động đỏ) · ${d.highRisk}`),
        el('p', '', `Nguy cơ chính: ${d.riskNote}`), el('p', '', `Biện pháp kiểm soát bắt buộc: ${d.riskControl}`));
      info.append(alert);
    }
    info.append(infoBlock(d, shown));
    head.append(media, info);
    detail.append(head);

    if (canEdit()) detail.append(editorBar(d, draft, published, pending));
    if (error) { detail.append(el('p', 'dl-note', error)); return; }

    const body = el('div', 'dl-body');
    const more = button('dl-expand', '', () => {
      const open = body.classList.contains('dl-closed');
      setOpen(open);
      spy?.();
      if (!open) body.scrollIntoView({block: 'start'});
    });
    const setOpen = (open) => {
      body.classList.toggle('dl-closed', !open);
      more.textContent = open ? '︽ Thu gọn' : '︾ Xem thêm';
      more.setAttribute('aria-expanded', String(open));
    };
    const nav = el('nav', 'dl-nav');
    nav.setAttribute('aria-label', 'Mục thông tin thuốc');
    const main = el('div', 'dl-main');
    const bar = el('div', 'dl-bar');
    const sizes = el('div', 'dl-size');
    sizes.append(el('span', '', 'Kích thước chữ'));
    const sizeButtons = ['Mặc định', 'Lớn hơn'].map((label, i) => {
      const item = button('', label, () => setSize(i === 1));
      sizes.append(item);
      return item;
    });
    const setSize = (big) => {
      detail.classList.toggle('dl-large', big);
      sizeButtons.forEach((item, i) => item.setAttribute('aria-pressed', String((i === 1) === big)));
    };
    setSize(large);
    bar.append(sizes);
    main.append(bar);

    const boxes = [];
    let pick = () => {};
    SECTIONS.forEach(([label, fields], i) => {
      const box = el('section', 'dl-section');
      box.append(el('h4', '', `${i + 1}. ${label}`));
      if (!fields.length) {
        (shown.composition || [d.strength ? `${d.active} – ${d.strength}` : d.active]).forEach((line) => box.append(el('p', '', line)));
      }
      const filled = fields.filter(([key]) => shown[key]?.length);
      filled.forEach(([key, heading]) => {
        if (heading) box.append(el('h5', '', heading));
        if (rich.isRich(shown[key])) box.append(rich.render(shown[key]));
        else tidy(shown[key]).forEach((line) => box.append(el('p', '', line)));
      });
      if (fields.length && !filled.length) box.append(el('p', 'dl-missing', 'Đang cập nhật.'));
      const jump = button('', label, () => {
        setOpen(true);
        pick(i);
        box.scrollIntoView({behavior: 'smooth', block: 'start'});
      });
      if (!nav.children.length) jump.setAttribute('aria-current', 'true');
      nav.append(jump);
      main.append(box);
      boxes.push(box);
    });

    if (hasContent(shown)) {
      body.append(nav, main);
      detail.append(body, more);
      setOpen(false);
      pick = followScroll(body, nav, boxes);
    } else detail.append(el('p', 'dl-missing', 'Nội dung đang chờ dược sĩ kiểm duyệt.'));
    if (scroll) detail.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  function askReviewer(d) {
    const name = window.prompt(`Bạn xác nhận đã đọc và đối chiếu toàn bộ nội dung, hình ảnh của ${(d.brands || []).join(', ')}.\nNhập họ tên dược sĩ kiểm duyệt:`, auth.profile.full_name || '');
    return name && name.trim().length >= 2 ? name.trim() : '';
  }
  const publish = async (d, revision, reviewer) => check(await auth.client.rpc('publish_drug_content', {p_drug_id: d.id, p_revision: revision, p_reviewer: reviewer}));

  function editorBar(d, draft, published, pending) {
    const box = el('div', 'dl-editor');
    box.append(el('strong', '', pending ? 'Bản nháp chờ duyệt – người dùng chưa thấy nội dung này' : published ? 'Nội dung đang hiển thị cho người dùng' : 'Chưa có bản nháp'));
    (draft?.content.editorNote || []).forEach((note) => box.append(el('p', 'dl-note', note)));
    const actions = el('div', 'dl-actions');
    const run = async (task) => {
      actions.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      try {
        await task();
        dirty = false;
        await load();
      } catch (error) {
        say(`Không thực hiện được: ${error.message}`);
        actions.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      }
    };
    actions.append(button('dl-act', '✏️ Chỉnh sửa nội dung và ảnh', () => edit(d, draft, published, box, run)));
    if (pending) actions.append(button('dl-act dl-primary', '✔ Duyệt và đưa lên web', () => {
      if (!hasContent(draft.content)) { say('Bản nháp chưa có nội dung.'); return; }
      const reviewer = askReviewer(d);
      if (reviewer) run(() => publish(d, draft.revision, reviewer));
    }));
    if (published) actions.append(button('dl-act', 'Gỡ khỏi web', () => {
      if (window.confirm('Gỡ nội dung thuốc này? Người dùng sẽ không còn thấy.')) run(async () => check(await auth.client.rpc('unpublish_drug_content', {p_drug_id: d.id})));
    }));
    box.append(actions);
    return box;
  }

  function edit(d, draft, published, box, run) {
    const content = draft?.content || published?.content || {};
    const form = el('form', 'dl-form');
    const areas = [];
    // Ô nhập cao đúng bằng nội dung, để đọc được hết như khi hiển thị.
    const grow = (area) => { if (area.tagName !== 'TEXTAREA') return; area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
    // Danh mục chỉ chọn trong danh sách, để không sinh nhóm mới do gõ sai.
    const groupList = (selected) => {
      const select = el('select');
      const products = [...FOOD_GROUPS, ...OTHER_GROUPS];
      const medicines = [...new Set([...drugs.map(groupOf), ...index.map((x) => x.group), ...EXTRA_GROUPS, selected])]
        .filter((name) => name && !products.includes(name)).sort((x, y) => x.localeCompare(y, 'vi'));
      [['Thuốc (nhóm trị liệu)', medicines], ['Thực phẩm chức năng', FOOD_GROUPS], ['Sản phẩm khác', OTHER_GROUPS]].forEach(([title, names]) => {
        const set = el('optgroup');
        set.label = title;
        names.forEach((name) => {
          const option = el('option', '', name);
          option.value = name;
          set.append(option);
        });
        select.append(set);
      });
      return select;
    };
    const touch = () => { dirty = true; };
    const field = (key, label, fallback = '', title = label) => {
      // Phần nội dung chuyên môn soạn như Word; các ô thông tin ngắn giữ ô chữ thường.
      if (isProse(key)) {
        const wrap = el('div', 'dl-field', label);
        const value = content[key] || [];
        const area = rich.editor(rich.isRich(value) ? value : tidy(value), title, tidy, touch);
        wrap.append(area);
        form.append(wrap);
        areas.push([key, area, fallback]);
        return;
      }
      const wrap = el('label', '', label);
      const chosen = (content[key] || []).join('\n') || fallback;
      const area = key === 'category' ? groupList(chosen) : el('textarea');
      area.name = key;
      area.setAttribute('aria-label', title);
      area.value = chosen;
      if (area.tagName === 'TEXTAREA') area.rows = 1;
      area.oninput = () => { dirty = true; grow(area); };
      wrap.append(area);
      form.append(wrap);
      areas.push([key, area, fallback]);
    };
    const photos = photosOf(content);
    const frame = el('div', 'dl-photos');
    const picker = el('input');
    picker.type = 'file';
    picker.accept = 'image/*';
    picker.multiple = true;
    const changed = () => { dirty = true; preview(); };
    const preview = () => {
      frame.replaceChildren(...photos.map((src, i) => {
        const card = el('div', 'dl-photo');
        const tools = el('div', 'dl-photo-tools');
        const move = (to) => { photos.splice(to, 0, ...photos.splice(i, 1)); changed(); };
        const left = button('dl-copy', '◀', () => move(i - 1));
        left.setAttribute('aria-label', `Đưa ảnh ${i + 1} lên trước`);
        left.disabled = i === 0;
        const right = button('dl-copy', '▶', () => move(i + 1));
        right.setAttribute('aria-label', `Đưa ảnh ${i + 1} ra sau`);
        right.disabled = i === photos.length - 1;
        const drop = button('dl-copy', 'Xoá', () => { photos.splice(i, 1); changed(); });
        drop.setAttribute('aria-label', `Xoá ảnh ${i + 1}`);
        tools.append(left, right, drop);
        card.append(photoImage(src, `Ảnh ${i + 1}`), el('small', '', i === 0 ? 'Ảnh chính' : `Ảnh ${i + 1}`), tools);
        return card;
      }));
    };
    let reading = Promise.resolve();
    picker.onchange = () => {
      const files = [...picker.files];
      picker.value = '';
      if (!files.length) return;
      dirty = true;
      // Đọc lần lượt để giữ đúng thứ tự chọn, và để lần chọn sau không chen vào lần trước.
      reading = reading.then(async () => {
        const problems = [];
        for (const file of files) {
          if (photos.length >= PHOTO_MAX) { problems.push(`Mỗi thuốc tối đa ${PHOTO_MAX} ảnh.`); break; }
          try { photos.push(await shrinkPhoto(file)); preview(); }
          catch (error) { problems.push(`Không đọc được ảnh “${file.name}”. Vui lòng chọn ảnh JPG hoặc PNG.`); }
        }
        if (problems.length) say(problems.join(' '));
      });
    };
    preview();
    const pickLabel = el('label', '', `Chọn một hoặc nhiều ảnh (tối đa ${PHOTO_MAX})`);
    pickLabel.append(picker);
    form.append(el('h4', '', 'Ảnh sản phẩm'), pickLabel, frame);
    form.append(el('h4', '', 'Tiêu đề'));
    field('title', 'Tên thuốc – hàm lượng', titleOf(d));
    field('subtitle', 'Dòng hoạt chất dưới tiêu đề', d.active);
    form.append(el('h4', '', 'Thông tin chung'));
    field('summary', 'Đoạn giới thiệu');
    INFO.filter(([key]) => key !== 'composition').forEach(([key, label, fallback]) => field(key, label, defaultOf(d, fallback)));
    // Cùng số thứ tự và tiêu đề như phần hiển thị.
    SECTIONS.forEach(([label, fields], i) => {
      form.append(el('h4', '', `${i + 1}. ${label}`));
      if (!fields.length) {
        const [key, , fallback] = INFO.find(([name]) => name === 'composition');
        field(key, '', defaultOf(d, fallback), label);
      }
      fields.forEach(([key, heading]) => field(key, heading, '', heading || label));
    });
    const actions = el('div', 'dl-actions');
    const save = el('button', 'dl-act dl-primary', 'Lưu bản nháp');
    save.type = 'submit';
    actions.append(save, button('dl-act', 'Huỷ', () => { if (leave()) show(d, false); }));
    form.append(el('small', '', 'Bôi đen chữ rồi bấm nút trên thanh công cụ. Lưu nháp chưa thay đổi nội dung người dùng đang xem; xem lại rồi bấm “Duyệt và đưa lên web”.'), actions);
    form.onsubmit = (event) => {
      event.preventDefault();
      const next = {...content};
      // Dòng trùng với danh mục thì không lưu riêng, để còn cập nhật theo danh mục.
      areas.forEach(([key, area, fallback]) => {
        const lines = isProse(key) ? rich.read(area) : toLines(area.value);
        if (lines.length && lines.join('\n') !== fallback) next[key] = lines; else delete next[key];
      });
      run(async () => {
        await reading;
        if (photos.length) next.photo = photos; else delete next.photo;
        if (new Blob([JSON.stringify(next)]).size > SIZE_LIMIT) throw new Error('Nội dung quá lớn để lưu. Hãy bớt ảnh hoặc bảng rồi lưu lại.');
        const table = auth.client.from(DRAFTS);
        const result = await (draft
          ? table.update({content: next}).eq('drug_id', d.id).eq('revision', draft.revision).select('drug_id')
          : table.insert({drug_id: d.id, content: next}).select('drug_id'));
        if (/content_check/.test(result.error?.message || '')) {
          throw new Error('Cơ sở dữ liệu chưa cho lưu nhiều ảnh. Cần chạy một lần file supabase/nang_gioi_han_anh_thuoc.sql, hoặc bớt ảnh rồi lưu lại.');
        }
        const saved = check(result);
        if (!saved.length) throw new Error('Người khác vừa sửa thuốc này. Hãy chép lại phần đã sửa rồi tải lại trang.');
      });
    };
    detail.querySelectorAll('.dl-body, .dl-expand, :scope > .dl-missing').forEach((x) => x.remove());
    box.querySelector('.dl-actions').replaceWith(form);
    areas.forEach(([, area]) => grow(area));
    form.prepend(rich.toolbar(form, () => { dirty = true; }));
  }

  input.addEventListener('input', runSearch);
  setCrumbs();
  view.querySelector('.library-heading').after(root);

  const applyAuth = (value) => {
    auth = value;
    if (!canEdit()) dirty = false;
    load();
  };
  window.addEventListener('vpmed-auth-ready', (e) => applyAuth(e.detail));
  window.addEventListener('vpmed-content-permissions-changed', (e) => applyAuth(e.detail));
  window.addEventListener('vpmed-auth-offline', () => applyAuth(null));
  applyAuth(window.VPMED_AUTH || null);
  if (!readClient()) window.addEventListener('load', () => load(), {once: true});
})();

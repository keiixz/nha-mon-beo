{
const KEY = 'nha-mon-beo-2', OLD = 'nha-mon-beo';
let fromOld = null;
try {
  const g = (k) => localStorage.getItem(k), raw = g(OLD);
  if (raw && !g(KEY + '-tu-1')) {
    const d = JSON.parse(raw); if (d && Array.isArray(d.tasks) && Array.isArray(d.sessions)) fromOld = d;
    for (const k of ['mau', 'bo', 'co', 'menu', 'tien', 'tra', 'khoa-cho']) if (g(`${OLD}-${k}`) != null && g(`${KEY}-${k}`) == null) localStorage.setItem(`${KEY}-${k}`, g(`${OLD}-${k}`));
    if (g(OLD + '-noi') && !g(KEY + '-noi')) { localStorage.setItem(KEY + '-noi', g(OLD + '-noi')); if (g(OLD + '-goc')) localStorage.setItem(KEY + '-goc-drive', g(OLD + '-goc')); }
  }
} catch {}
const $ = (s, r = document) => r.querySelector(s);
// Everything a person typed goes in as text, never as markup
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return e;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const DAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dm = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const span = (s) => `${hm(new Date(s.start))} – ${hm(new Date(s.end))}`;
const local = (iso) => { const d = new Date(iso); return `${dayKey(d)}T${hm(d)}`; };
const vnd = (n) => n.toLocaleString('vi-VN') + 'đ';

// --- Data. Only these two functions know where it is kept, so Google Drive can take over here later.
const EMPTY = { v: 1, name: 'Cô chủ', tasks: [], sessions: [], events: [], counts: [], stars: {}, links: [], notes: [], spends: [], wishes: [], debts: [], subs: [], works: [], ideas: [], jobs: [], terms: [], flows: [], rate: 100000 };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
let saveFailed = false;
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); saveFailed = false; }
  catch { if (!saveFailed) toast('Máy này không cho lưu. Nhớ sao lưu trước khi đóng nha.'); saveFailed = true; }
  later();
};
const tidy = (d) => {
  if (!d || typeof d !== 'object' || !Array.isArray(d.tasks) || !Array.isArray(d.sessions)) return null;
  const out = { ...structuredClone(EMPTY), ...d };
  for (const k of ['events', 'counts', 'links', 'notes', 'spends', 'wishes', 'debts', 'subs', 'works', 'ideas', 'jobs', 'terms', 'flows']) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ['tasks', 'sessions', 'events', 'counts', 'links', 'notes', 'spends', 'wishes', 'debts', 'subs', 'works', 'ideas', 'jobs', 'terms', 'flows']) if (!out[k].every(plain)) out[k] = out[k].filter(plain);
  const day_ = /^\d{4}-\d\d-\d\d$/; for (const [k, f] of [['debts', 'due'], ['counts', 'date'], ['jobs', 'due'], ['jobs', 'ask']]) if (out[k].some((x) => x[f] && !day_.test(x[f]))) out[k] = out[k].map((x) => (x[f] && !day_.test(x[f]) ? { ...x, [f]: '' } : x));
  if (out.spends.some((x) => !x.cur)) out.spends = out.spends.map((x) => (x.cur ? x : { ...x, cur: 'VND' }));
  if (!plain(out.stars)) out.stars = {};
  for (const k of ['cats', 'ways']) if (k in out && !Array.isArray(out[k])) delete out[k];
  if ('rateAud' in out && !(typeof out.rateAud === 'number' && out.rateAud >= 0)) delete out.rateAud;
  if (!(out.rate >= 0) || typeof out.rate !== 'number') out.rate = +out.rate >= 0 ? +out.rate : EMPTY.rate;
  return out;
};
let db = structuredClone(EMPTY), room = 'nha', month = null, openId = null, allLater = false;
const wide = matchMedia('(min-width: 760px)');

new ResizeObserver(() => document.documentElement.style.setProperty('--tb', `${$('#toast').offsetHeight}px`)).observe($('#toast'));
let toastTimer;
const toast = (text, undo) => {
  const t = $('#toast'), b = $('button', t);
  $('span', t).textContent = text;
  b.hidden = !undo;
  b.onclick = () => { undo?.(); t.hidden = true; };
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
};
const drop = (key, item, name) => {
  const at = db[key].findIndex((x) => x === item || (x.id && x.id === item.id)); if (at < 0) { draw(); return; }
  db[key].splice(at, 1); save(); draw();
  toast(`Đã xoá ${name}`, () => { db[key].splice(at, 0, item); save(); draw(); });
};

// --- Google Drive: one spreadsheet of hers holds the data, a small script on it reads and writes
const local_ = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(`${KEY}-${k}`)); if (v === null) localStorage.removeItem(`${KEY}-${k}`); else localStorage.setItem(`${KEY}-${k}`, JSON.stringify(v)); } catch {} return null; };
const DRIVE_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idOf = (x) => x.id ?? x.name;
const plain = (x) => x && typeof x === 'object' && !Array.isArray(x);
// Three-way: what changed here since the last sync wins, everything else follows the other device
const merge = (base, mine, theirs) => {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (plain(mine) && plain(theirs)) {
    const b = plain(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = merge(b[k], mine[k], theirs[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && [...mine, ...theirs].every(plain)) {
    const map = (l) => new Map((Array.isArray(l) ? l : []).map((x) => [idOf(x), x])), b = map(base), m = map(mine), t = map(theirs);
    return [...new Set([...t.keys(), ...m.keys()])].map((k) => {
      if (m.has(k) && t.has(k)) return merge(b.get(k), m.get(k), t.get(k));
      const only = m.get(k) ?? t.get(k);
      return b.has(k) && same(b.get(k), only) ? undefined : only;   // deleted on one side and untouched on the other
    }).filter((x) => x !== undefined);
  }
  // Plain lists of names: keep what either side added, drop what either side removed
  if (Array.isArray(mine) && Array.isArray(theirs) && [...mine, ...theirs].every((x) => typeof x === 'string')) { const b = Array.isArray(base) ? base : []; return [...mine.filter((x) => theirs.includes(x) || !b.includes(x)), ...theirs.filter((x) => !mine.includes(x) && !b.includes(x))]; }
  return mine;
};
// Items keep being the same objects, so a box someone is typing in still belongs to the right one
const adopt = (next) => {
  for (const k of ['tasks', 'sessions', 'events', 'counts', 'links', 'notes', 'spends', 'wishes', 'debts', 'subs', 'works', 'ideas', 'jobs', 'terms', 'flows']) {
    const now = new Map(db[k].map((x) => [idOf(x), x]));
    next[k] = next[k].map((x) => { const o = now.get(idOf(x)); if (!o) return x; for (const f of Object.keys(o)) if (!(f in x)) delete o[f]; return Object.assign(o, x); });
  }
  db = next;
};
let link = local_('noi'), state = '', busy = false, again = false, laterTimer, lastOk = 0;
const setState = (s) => { state = s; const e = $('#dong-bo'); if (e) e.textContent = s; };
const ask = async (body) => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 25000);
  // Plain text on purpose: Google's script pages do not answer the check a browser sends first for JSON
  try { const res = await fetch(link.url, { method: 'POST', body: JSON.stringify({ key: link.key, ...body }), signal: stop.signal }); return await res.json(); } finally { clearTimeout(t); }
};
const sync = async () => {
  if (!link) return false;
  if (busy) { again = true; return false; }
  busy = true; clearTimeout(laterTimer); setState('Đang khớp với Drive…');
  let ok = false;
  try {
    let got = await ask({ do: 'doc' });
    for (let i = 0; i < 4 && !ok; i++) {
      if (got.loi) throw new Error(got.loi);
      const base = steady(local_('goc-drive') || EMPTY), theirs = got.data ? tidy(got.data) : null, mine = steady(db);
      if (got.data && !theirs) throw new Error('hong');
      const next = theirs ? structuredClone(merge(base, mine, steady(theirs))) : mine;
      if (!same(next, mine)) { adopt(next); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} if (!typing() && !menuBox.open) draw(); }
      const sent = JSON.stringify(db);
      if (theirs && same(steady(db), steady(theirs))) ok = true;
      else { got = await ask({ do: 'ghi', rev: got.rev, data: db }); ok = got.ok === true; }
      if (ok) local_('goc-drive', JSON.parse(sent));
    }
    if (!ok) throw new Error('ban');
    lastOk = Date.now(); setState(`Đã khớp lúc ${hm(new Date())}`);
  } catch (e) {
    setState(!navigator.onLine ? 'Đang mất mạng. Có mạng lại em khớp tiếp.' : e.message === 'khoa' ? 'Mã không đúng. Chép lại mã nối máy nha.' : e.message === 'hong' ? 'Dữ liệu trên Drive không đọc được. Em chưa ghi đè gì hết.' : 'Chưa nối được với Drive. Dữ liệu vẫn còn trong máy này.');
  }
  busy = false;
  if (again) { again = false; later(); }
  return ok;
};
const later = () => { cloudSoon(); if (!link) return; clearTimeout(laterTimer); laterTimer = setTimeout(sync, 1500); };
const makeKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('');
const oldCard = () => {
  let raw = null; try { raw = localStorage.getItem(OLD); } catch {} if (!raw) return null;
  return h('section', { className: 'card' }, h('h2', {}, 'Bản lưu app 1.0'), h('p', { className: 'soft' }, 'Dữ liệu lúc lên đời còn nguyên trong máy này. Mọi thứ trong đó đã qua app 2.0 rồi.'), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([raw], { type: 'application/json' })), download: 'Ban luu app 1.0.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }, 'Tải bản lưu')));
};
const scriptFor = (key) => `/** @OnlyCurrentDoc */
// Kho cho app Nhà của Mon & Bèo. Chỉ đụng tới đúng bảng tính này.
const KHOA = '${key}';
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.key !== KHOA) return tra({ loi: 'khoa' });
    const s = trang('Dữ liệu');
    const rev = Number(s.getRange(1, 1).getValue()) || 0;
    if (q.do === 'ghi') {
      if (Number(q.rev) !== rev) return tra({ rev: rev, data: doc(s) });
      const manh = cat(JSON.stringify(q.data));
      saoLuu(s);
      s.getRange(2, 1, manh.length, 1).setNumberFormat('@').setValues(manh);
      const thua = s.getLastRow() - manh.length - 1;
      if (thua > 0) s.getRange(manh.length + 2, 1, thua, 1).clearContent();
      s.getRange(1, 1).setValue(rev + 1);
      return tra({ ok: true, rev: rev + 1 });
    }
    return tra({ rev: rev, data: doc(s) });
  } finally { lock.releaseLock(); }
}
function trang(ten) { const b = SpreadsheetApp.getActiveSpreadsheet(); return b.getSheetByName(ten) || b.insertSheet(ten); }
// Mỗi ô chứa được 50.000 chữ nên cắt nhỏ ra. Dấu ~ để bảng tính không hiểu nhầm là công thức.
function cat(chu) { const m = []; let i = 0; while (i < chu.length) { let j = Math.min(i + 40000, chu.length); const c = chu.charCodeAt(j - 1); if (j < chu.length && c >= 0xD800 && c <= 0xDBFF) j--; m.push(['~' + chu.slice(i, j)]); i = j; } return m; }
function chu(s) { const n = s.getLastRow(); return n < 2 ? '' : s.getRange(2, 1, n - 1, 1).getValues().map(function (d) { return String(d[0]).slice(1); }).join(''); }
function doc(s) { const c = chu(s); return c ? JSON.parse(c) : null; }
// Mỗi ngày giữ một bản cũ, nhiều nhất 30 bản
function saoLuu(s) {
  const c = chu(s); if (!c) return;
  const b = trang('Sao lưu'), ngay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  if (b.getLastRow() && b.getRange(1, 1).getDisplayValue() === ngay) return;
  const o = [ngay].concat(cat(c).map(function (d) { return d[0]; }));
  if (b.getMaxColumns() < o.length) b.insertColumnsAfter(b.getMaxColumns(), o.length - b.getMaxColumns());
  b.insertRowBefore(1); b.getRange(1, 1, 1, o.length).setNumberFormat('@').setValues([o]);
  if (b.getLastRow() > 30) b.deleteRows(31, b.getLastRow() - 30);
}
function tra(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
`;
const connect = async (next, msg) => {
  const old = link, base = local_('goc-drive'); link = next; local_('goc-drive', null);
  msg.textContent = 'Đang thử nối…';
  if (await sync()) { local_('noi', link); local_('khoa-cho', null); draw(); toast('Nối Drive xong rồi!'); return; }
  const why = state; link = old; local_('goc-drive', base); msg.textContent = why;
};
// Shown only in a browser tab: once the app sits on the Home Screen or in the Dock there is nothing left to install
const installCard = () => {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return null;
  const phone = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return h('section', { className: 'card' }, h('h2', {}, phone ? 'Cài lên iPhone' : 'Cài lên Mac'), h('ol', { className: 'buoc' }, (phone ? ['Mở trang này bằng Safari.', 'Bấm nút Chia sẻ, chọn "Thêm vào MH chính".', 'Mở app từ biểu tượng Mon & Bèo, nhập hay nối máy ở trong đó.'] : ['Mở trang này bằng Safari.', 'Trên thanh menu chọn Tệp, "Thêm vào Dock".', 'Mở app từ Dock, nhập hay nối máy ở trong đó.']).map((x) => h('li', {}, x))), h('p', { className: 'soft' }, 'App đã cài có kho riêng, không dùng chung với tab Safari.'));
};
const driveCard = () => {
  const msg = h('p', { className: 'soft', role: 'status' });
  const copy = (text, done) => async () => { try { await navigator.clipboard.writeText(text); msg.textContent = done; } catch { box.hidden = false; box.value = text; box.focus(); box.select(); msg.textContent = 'Máy không cho tự chép. Chép tay phần chữ trong khung nha.'; } };
  const box = h('textarea', { rows: 4, hidden: true, 'aria-label': 'Phần cần chép' });
  if (link) return h('section', { className: 'card' }, h('h2', {}, 'Google Drive'), h('p', { id: 'dong-bo', role: 'status' }, state || 'Đã nối'),
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: sync }, 'Khớp ngay'), h('button', { type: 'button', className: 'ghost', onclick: copy('MONBEO.' + btoa(JSON.stringify(link)), 'Chép rồi. Qua máy kia dán vào ô "Mã nối máy". Ai có mã này là đọc được dữ liệu, đừng gửi cho người khác nha.') }, 'Chép mã nối máy'),
      h('button', { type: 'button', className: 'quiet', onclick: () => { const old = link, goc = local_('goc-drive'); link = null; local_('noi', null); local_('goc-drive', null); draw(); toast('Đã ngắt máy này khỏi Drive', () => { link = old; local_('noi', old); local_('goc-drive', goc); draw(); }); } }, 'Ngắt máy này')), box, msg);
  let key = local_('khoa-cho'); if (!key) { key = makeKey(); local_('khoa-cho', key); }
  const code = h('input', { id: 'ma-noi', autocomplete: 'off', placeholder: 'MONBEO…' }), url = h('input', { id: 'link-kho', autocomplete: 'off', inputMode: 'url', placeholder: 'https://script.google.com/…/exec' });
  return h('section', { className: 'card' }, h('h2', {}, 'Google Drive'), h('p', { className: 'soft' }, 'Nối để điện thoại và máy tính khớp nhau.'),
    h('label', { htmlFor: 'ma-noi' }, 'Đã nối ở máy khác: dán mã nối máy'), code,
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { let n = null; try { n = JSON.parse(atob(code.value.trim().replace(/^MONBEO\./, ''))); } catch {} if (!n || !DRIVE_URL.test(n.url) || typeof n.key !== 'string') { msg.textContent = 'Mã này chưa đúng. Chép lại nguyên cả dòng nha.'; return; } connect({ url: n.url, key: n.key }, msg); } }, 'Nối máy này')),
    h('h3', {}, 'Lần đầu nối'), h('p', { className: 'soft' }, 'Làm một lần trên Mac, khoảng 5 phút.'), h('ol', { className: 'buoc' }, ['Bấm "Chép đoạn mã", rồi bấm "Mở Trang tính mới".', 'Trong Trang tính: Tiện ích mở rộng, Apps Script. Xoá chữ có sẵn, dán đoạn mã vào, bấm Lưu.', 'Bấm Triển khai, Tuỳ chọn triển khai mới, chọn loại Ứng dụng web.', '"Thực thi bằng tên": Tôi. "Ai có quyền truy cập": Bất kỳ ai. Bấm Triển khai rồi cho phép.', 'Chép link kết thúc bằng /exec, dán vào ô dưới.'].map((x) => h('li', {}, x))),
    h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: copy(scriptFor(key), 'Chép đoạn mã rồi. Dán vào Apps Script nha.') }, 'Chép đoạn mã'), h('a', { className: 'link ghost', href: 'https://sheets.new', target: '_blank', rel: 'noopener' }, 'Mở Trang tính mới')),
    h('label', { htmlFor: 'link-kho' }, 'Link nhận được'), url,
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { const u = url.value.trim(); if (!DRIVE_URL.test(u)) { msg.textContent = 'Link phải bắt đầu bằng https://script.google.com/macros/s/ và kết thúc bằng /exec.'; return; } connect({ url: u, key }, msg); } }, 'Nối Drive')), box, msg);
};

// --- Light, dark or whatever the phone says
const getMode = () => { try { return localStorage.getItem(KEY + '-mau') || ''; } catch { return ''; } };
let mode = getMode();
const applyMode = () => { if (mode) document.documentElement.dataset.mode = mode; else delete document.documentElement.dataset.mode; markDark(); };
const markDark = () => { const now = isDark() ? 'co' : 'khong'; if (document.documentElement.dataset.toi === now) return false; document.documentElement.dataset.toi = now; setLogo(); return true; };
const isDark = () => {
  const shown = getComputedStyle(document.documentElement).colorScheme, set = mode || (shown === 'dark' || shown === 'light' ? shown : document.documentElement.dataset.theme);
  return set ? set === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
// Every picture of the two dogs: when it suits the day, where to look on a phone, where on a wide screen, and a greeting low or high
const PICS = {
  'nang.jpg': ['sang', '50% 52%', '50% 50%', 'low', 'Mon và Bèo ngắm bướm bên cửa sổ'], 'chan.jpg': ['sang', '50% 72%', '50% 60%', '', 'Mon và Bèo ngáp dưới chăn'], 'cua.jpg': ['sang', '50% 34%', '50% 50%', 'low', 'Mon ngậm dép, Bèo ngồi ở cửa'], 'dan-nhac.jpg': ['sang', '50% 42%', '58% 50%', 'low', 'Mon ngồi ghế đàn, Bèo ngó lên'],
  'lam.jpg': ['trua', '20% 62%', '16% 50%', '', 'Mon và Bèo bên bàn làm việc'], 'gio.jpg': ['trua', '50% 50%', '49% 50%', 'low', 'Giờ nghỉ, Mon nằm trên ghế làm việc'], 'ao.jpg': ['trua', '50% 38%', '48% 50%', 'low', 'Mon nằm trên đống áo, Bèo kéo chiếc vớ'], 'thuyen.jpg': ['trua', '50% 72%', '70% 50%', 'top', 'Bèo đẩy thuyền giấy cho Mon'], 'hang.jpg': ['trua', '50% 62%', '50% 50%', 'top', 'Mon nhìn Bèo ngủ trong giỏ'], 'heo.jpg': ['trua', '50% 66%', '52% 50%', 'top', 'Mon và Bèo canh heo đất'],
  'xong.jpg': ['chieu', '48% 42%', '42% 50%', 'low', 'Mon và Bèo nằm ôm nhau'], 'bong.jpg': ['chieu', '50% 22%', '56% 50%', 'low', 'Bèo nhảy bắt bong bóng, Mon ngồi xem'], 'keo.jpg': ['chieu', '50% 72%', '50% 50%', 'top', 'Mon và Bèo kéo co'], 'ngoi.jpg': ['chieu', '50% 14%', '50% 50%', 'low', 'Mon nằm trên đầu Bèo'], 'bong-tuong.jpg': ['chieu', '50% 50%', '50% 50%', 'top', 'Mon và Bèo chơi với bóng trên tường'], 'duoi.jpg': ['chieu', '50% 50%', '49% 50%', 'top', 'Mon và Bèo ngồi ngắm hoàng hôn'],
  'trang.jpg': ['toi', '50% 62%', '72% 50%', 'low', 'Bèo ngắm trăng, Mon ngủ gật'], 'mua.jpg': ['toi', '52% 50%', '54% 50%', 'top', 'Mon và Bèo chạm mũi, ngoài trời mưa'],
  'den.jpg': ['khuya', '38% 50%', '37% 50%', 'low', 'Mon và Bèo ngủ bên đèn'], 'khuya.jpg': ['khuya', '50% 48%', '52% 50%', 'low', 'Mon ngủ trên ghế chơi game, Bèo đứng canh'],
  'tet.jpg': ['dip', '50% 60%', '50% 50%', 'low', 'Mon với bao lì xì trên cây mai, Bèo ngồi cạnh'], 'sinh-nhat.jpg': ['dip', '50% 60%', '50% 50%', 'top', 'Mon và Bèo đội nón bên bánh sinh nhật'], 'ra-truong.jpg': ['dip', '50% 55%', '50% 50%', 'top', 'Mon đội mũ tốt nghiệp, Bèo ngậm cuộn giấy'], 'day.jpg': ['dip', '50% 55%', '50% 50%', 'top', 'Mon đứng bên bảng trắng, Bèo ngồi học'], 'thu.jpg': ['dip', '50% 60%', '50% 50%', 'low', 'Mon ôm phong bì, Bèo ngồi canh'], 'ngu-guc.jpg': ['dip', '50% 60%', '50% 50%', 'top', 'Mon ngủ trên chồng giấy, Bèo đắp mền'],
};
// Tết (23 tháng Chạp tới mùng 7) and her birthday bring their own picture
const occasion = (k = dayKey()) => { if (db.birth && db.birth.slice(5) === k.slice(5)) return 'sinh-nhat.jpg'; const a = lunar(k); return (a.m === 12 && a.d >= 23 && !a.leap) || (a.m === 1 && a.d <= 7 && !a.leap) ? 'tet.jpg' : ''; };
const banner = (f) => h('img', { className: 'tranh', src: art(f), alt: PICS[f][4] });
const pickNow = () => {
  const own = local_('tranh'), now = new Date(); if (own?.day === dayKey() && PICS[own.file]) return own.file;
  const day = occasion(); if (day) return day;
  const t = now.getHours(), w = t >= 22 || t < 5 ? 'khuya' : t < 11 ? 'sang' : t < 16 ? 'trua' : t < 19 ? 'chieu' : 'toi', l = Object.keys(PICS).filter((f) => PICS[f][0] === w); return l[Math.round(+fromKey(dayKey()) / 864e5) % l.length];
};
const picture = () => { const f = pickNow(); return [f, PICS[f][1], PICS[f][4]]; };
const nextPicture = () => { const l = Object.keys(PICS), at = l.indexOf(pickNow()); local_('tranh', { day: dayKey(), file: l[(at + 1) % l.length] }); draw(); $('.doi')?.focus(); };
const swapButton = () => (theme().art || theme().duo ? null : h('button', { type: 'button', className: 'doi', 'aria-label': 'Đổi tranh', title: 'Đổi tranh', onclick: nextPicture }, (theme().icons && pic('i08', '')) || icon('M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5')));

const sessions = () => [...db.sessions].sort((a, b) => a.start < b.start ? -1 : 1);
const nextOne = () => sessions().find((s) => s.state !== 'nghi' && s.state !== 'day' && new Date(s.end) > new Date());
const number = (s) => { const i = sessions().filter((x) => x.state !== 'nghi').indexOf(s); return i < 0 ? '' : `Buổi ${i + 1}`; };
// An all-day event keeps plain dates, so it stays on its day in Melbourne and in Saigon alike
const eventDays = (e) => { const from = e.allDay && e.day ? e.day : dayKey(new Date(e.start)); return [from, e.to && e.to > from ? e.to : from]; };
const onDay = (k) => {
  const out = sessions().filter((s) => dayKey(new Date(s.start)) === k).map((s) => { const off = s.state === 'nghi', a = mins(s.start), b = mins(s.end), no = number(s).toLowerCase(); return { kind: off ? 'off' : 'pte', t: 'pte', day: k, at: s.start, time: span(s), name: off ? 'PTE' : no ? `PTE, ${no}` : 'PTE', more: planText(s), src: s, s: a, e: b > a ? b : 1440 }; });
  const tail = (x, t, kind, name) => { const z = new Date(x.end); if (x.allDay || !x.end || dayKey(z) !== k || dayKey(new Date(x.start)) !== shift(k, -1) || !mins(x.end)) return; out.push({ kind, ev: t !== 'pte', tail: true, t, day: k, at: iso(k, '00:00'), time: `tới ${hm(z)}`, name: `${name}, tiếp`, more: '', src: x, s: 0, e: mins(x.end) }); };
  for (const x of sessions()) tail(x, 'pte', x.state === 'nghi' ? 'off' : 'pte', 'PTE');
  for (const x of db.events) tail(x, kindOf(x), x.off ? 'off' : 'ev', x.name);
  for (const e of db.events) { const [a, b] = eventDays(e); if (k < a || k > b) continue; const t = !e.allDay && k === a, from = t ? mins(e.start) : null, to = t ? (e.end ? mins(e.end) : Math.min(from + 60, 1440)) : null;
    out.push({ kind: e.off ? 'off' : 'ev', ev: true, t: kindOf(e), day: k, at: t ? e.start : '', time: t ? `${hm(new Date(e.start))}${e.end ? ` – ${hm(new Date(e.end))}` : ''}` : '', name: e.name, more: b > a ? `Ngày ${gap(a, k) + 1} trên ${gap(a, b) + 1}` : e.note || '', src: e, s: t ? from : undefined, e: t ? (to > from ? to : 1440) : undefined }); }
  for (const c of db.counts) if (c.date === k) out.push({ kind: 'cd', t: 'moc', day: k, at: '', time: '', name: c.name, src: c });
  for (const w of db.works) if (w.due && w.state !== 'nop' && w.score == null && dayKey(new Date(w.due)) === k) out.push({ kind: 'dl', t: 'moc', day: k, at: w.due, time: hm(new Date(w.due)), name: `Nộp ${w.name}`, more: `${subOf(w.sub)?.name || ''}, ${num(w.weight)}%, ${hm(new Date(w.due))}`, src: w });
  for (const j of db.jobs) if (j.due === k && j.state !== 'xong' && j.state !== 'gui') out.push({ kind: 'jb', t: 'moc', day: k, at: '', time: '', name: `Giao ${j.name}`, more: j.client, src: j });
  for (const j of db.jobs) if (j.ask === k && jobLeft(j)) out.push({ kind: 'hoi', t: 'moc', day: k, at: '', time: '', name: `Hỏi tiền: ${j.name}`, more: inCur(jobLeft(j), j.cur), src: j });
  for (const { d, n } of debtDue(k)) out.push({ kind: 'no', t: 'moc', day: k, at: '', time: '', name: `${d.side === 'tra' ? 'Trả nợ' : 'Hẹn nhận'}: ${d.name}`, more: inCur(n, d.cur), src: d });
  if (db.moon !== false) { const a = lunar(k); if (a.d === 1 || a.d === 15) out.push({ kind: 'am', t: 'am', day: k, at: '', time: '', name: a.d === 15 ? `Rằm tháng ${moonMonth(a.m, a.leap)}` : a.m === 1 ? 'Mùng 1 Tết' : `Mùng 1 tháng ${moonMonth(a.m, a.leap)}`, short: a.d === 15 ? 'Rằm' : 'M.1', src: {} }); }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
};
const planText = (s) => (s.plan || '').replace(/^Buổi \d+:\s*/, '');
const near = (d) => { const n = Math.round((fromKey(dayKey(d)) - fromKey(dayKey())) / 864e5); return n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : `${DAYS[d.getDay()]} ${dm(d)}`; };

// --- Chủ đề. A set lives in dan/<id>/ (s01.webp… stickers, i01.webp… room icons).
// To add one: put the pictures in its folder, add a line here, and its colours and pattern under [data-bo=<id>] in style.css.
// Any sticker or icon a set does not have is simply left out, so a small set works too.
const THEMES = {
  'mon-beo': { name: 'Mon & Bèo', face: 's14',
    stickers: { idle: 's18', todo: 's06', done: 's08', peek: 's15', week: 's14', star: 's17', count: 's12', free: 's18', pte: 's10', settings: 's01', notes: 's16', noNotes: 's07', rich: 's03', broke: 's05', wish: 's11', sulk: 's02', tired: 's04', side: 's09', kiss: 's13' },
    icons: { nha: 'i01', lich: 'i03', ghi: 'i11', hoc: 'i04', lam: 'i02', tien: 'i06', doi: 'i09', tuvi: 'i10' } },
  'hien-nha': { name: 'Hiên nhà', face: 'i32', plain: true, home: true, alt: 'Tranh mực cảnh xưa xứ Huế',
    duo: { 'mon.jpg': ['avt', 'avtoi'], 'lam.jpg': ['truc', 'p_truc'], 'hang.jpg': ['nhavuon', 'p_sach'], 'heo.jpg': ['quat', 'p_hong'], 'duoi.jpg': ['hanhlang', 'p_nui'], 'khuya.jpg': ['binhmai', 'p_tra'], 'chan.jpg': ['lan', 'p_trang'], 'thuyen.jpg': ['en', 'p_hac'], 'day.jpg': ['nhavuon', 'p_muc'], 'thu.jpg': ['quat', 'p_lua'], 'tet.jpg': ['binhmai', 'p_hoamai'], 'sinh-nhat.jpg': ['cuc', 'p_hong'], 'ra-truong.jpg': ['rong', 'p_ngomon'], 'ngu-guc.jpg': ['denlong', 'p_hien'] },
    stickers: { idle: 'i34', todo: 'i12', done: 'i32', peek: 'i33', week: 'i14', star: 'i31', count: 'i36', free: 'i35', pte: 'i15', settings: 'i10', notes: 'i11', noNotes: 'i21', rich: 'i24', broke: 'i23', wish: 'i26', sulk: 'i08', tired: 'i30', side: 'i28', kiss: 'i05' },
    icons: { nha: 'i07', lich: 'i13', ghi: 'i12', hoc: 'i20', lam: 'i17', tien: 'i24', doi: 'i28', tuvi: 'i27' } },
  gon: { name: 'Gọn' },
};
const theme = () => THEMES[themeId()];
const art = (f) => { const t = theme(); if (t.duo) { const p = t.duo[f] || ['congtron', 'p_hien']; return `dan/hien-nha/${p[+isDark()]}.webp`; } return t.art ? `dan/${themeId()}/${t.art[f] || (isDark() ? t.night : t.day)}.webp` : f === 'mon.jpg' && themeId() === 'gon' ? 'gon.jpg' : f; };
const themeId = () => (THEMES[pref('bo')] ? pref('bo') : 'mon-beo');
// Only there for looks, so screen readers skip them
const pic = (file, cls) => (file ? h('img', { className: cls, src: `dan/${themeId()}/${file}.webp`, alt: '' }) : null);
const stk = (role, cls = '') => pic(THEMES[themeId()].stickers?.[role], `stk ${cls}`);
const mark = (k) => pic(THEMES[themeId()].icons?.[k], 'pict') || icon(ROOMS[k][1]);
const themePicker = () => h('div', { className: 'themes', role: 'group', 'aria-label': 'Chủ đề' }, Object.entries(THEMES).map(([id, t]) => h('button', { type: 'button', 'data-bo': id, 'aria-pressed': String(id === themeId()), onclick: () => setPref('bo', id) },
  h('span', { className: 'show' }, t.face ? h('img', { src: `dan/${id}/${t.face}.webp`, alt: '' }) : icon(ROOMS.nha[1])), h('b', {}, t.name))));

// --- Nhà
const classLine = (k) => {
  const l = onDay(k).filter((x) => !x.tail && (x.kind === 'pte' || (x.kind === 'ev' && x.t === 'hoc'))).map((x) => `${x.kind === 'pte' ? 'dạy PTE' : /^(học|lớp) /i.test(x.name) ? x.name.replace(/^./, (c) => c.toLowerCase()) : `học ${x.name}`}${x.time ? ` ${x.time}` : ''}`);
  return l.length > 3 ? `${l.slice(0, 2).join(', ')} và ${l.length - 2} lớp nữa` : l.join(', ');
};
const home = () => {
  const now = new Date(), key = dayKey(now), n = nextOne();
  const left = db.tasks.filter((t) => !t.done && t.day <= key).length;
  const lessons = classLine(key), line = lessons ? `Hôm nay ${lessons}.` : 'Hôm nay không có lớp.';
  const [src, pos, alt] = picture();

  const tasks = tasksOn(key);
  const input = h('input', { id: 'new-task', placeholder: 'Gõ việc mới', autocomplete: 'off', maxLength: 300, 'aria-label': 'Việc mới' });
  const taskCard = h('section', { className: 'card first' }, h('h2', {}, 'Việc hôm nay'),
    h('ul', {}, tasks.length ? tasks.map((t) => h('li', { className: 'row' + (t.done ? ' done' : '') },
      h('input', { type: 'checkbox', id: 't-' + t.id, checked: t.done, onchange: (e) => { t.done = e.target.checked; t.doneDay = t.done ? dayKey() : null; save(); draw(); if (t.done) cheerTasks(); } }),
      h('label', { htmlFor: 't-' + t.id }, t.text, !t.done && t.day < key && h('small', {}, `Từ ${dm(fromKey(t.day))}`)),
      h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${t.text}`, onclick: () => drop('tasks', t, 'việc này') }, '×')))
      : h('li', { className: 'row soft' }, 'Chưa có việc nào. Gõ việc đầu tiên ở dưới nha.')),
    h('form', { className: 'add', onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; db.tasks.push({ id: uid(), text, day: dayKey(), done: false, doneDay: null }); save(); draw(); $('#new-task').focus(); } }, input, h('button', {}, 'Thêm')), stk(!tasks.length ? 'idle' : left ? 'todo' : 'done', 'low'));

  const nextCard = h('section', { className: 'card second' }, h('h2', {}, 'Buổi dạy tới'), n
    ? [h('p', {}, h('b', {}, near(new Date(n.start))), `, ${span(n)}`), h('p', { className: 'soft' }, planText(n)), fileLinks(n), n.prep && h('p', { className: 'prep' }, h('b', {}, 'Chuẩn bị: '), n.prep),
      h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => goPte() }, 'Mở bài dạy'))]
    : h('p', { className: 'soft' }, 'Chưa có buổi nào sắp tới.'));

  const week = h('section', { className: 'card' }, h('h2', {}, '7 ngày tới'), [...Array(7)].map((_, i) => {
    const d = plus(now, i), k = dayKey(d);
    const items = onDay(k).filter((x) => !['cd', 'off', 'am'].includes(x.kind)).map((x) => ({ text: x.kind === 'pte' ? `PTE ${x.time}` : x.time ? `${x.name}, ${x.time.slice(0, 5)}` : x.name }));
    return h('div', { className: 'day' + (i ? '' : ' now') }, h('b', {}, `${SHORT[d.getDay()]} ${dm(d)}`), h('div', { className: items.length ? '' : 'soft' }, items.length ? items.map((x) => h('div', {}, x.text)) : 'Trống'));
  }));

  const s = db.stars[key];
  const star = h('section', { className: 'card star' }, stk('star', 'sit'), h('h2', {}, 'Tử vi hôm nay'), s
    ? [['Con giáp', s.cg], ['Cung', s.cung], ['Lá số', s.ls]].filter((x) => x[1]).map(([a, b]) => h('p', {}, h('b', {}, a + ': '), b))
    : h('p', { className: 'soft' }, 'Chưa có câu cho hôm nay. Vào phòng Tử vi dán vô nha.'));

  const name = h('input', { placeholder: 'Dịp gì', 'aria-label': 'Tên dịp', maxLength: 80 }), date = h('input', { type: 'date', 'aria-label': 'Ngày' });
  const counts = [...db.counts].sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1).map((c) => {
    const left = c.date ? Math.round((fromKey(c.date) - fromKey(key)) / 864e5) : null;
    return h('li', { className: 'cd' }, left == null
      ? [h('span', {}, c.name), h('input', { type: 'date', 'aria-label': `Ngày của ${c.name}`, style: 'width:160px', onchange: (e) => { c.date = e.target.value; save(); draw(); } })]
      : [h('span', { className: 'n' }, left > 0 ? `${left} ngày` : left === 0 ? 'Hôm nay' : 'Đã qua'), h('span', {}, c.name, h('small', {}, `  ${dm(fromKey(c.date))}`))],
      h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${c.name}`, onclick: () => drop('counts', c, c.name) }, '×'));
  });
  const addCount = (e) => { e.preventDefault(); if (!name.value.trim() || !date.value) { toast('Điền tên và ngày giúp em nha.'); return; } db.counts.push({ id: uid(), name: name.value.trim(), date: date.value }); save(); draw(); };
  const count = h('section', { className: 'card' }, h('h2', {}, 'Đếm ngược'), h('ul', {}, counts),
    h('form', { className: 'cdadd', onsubmit: addCount }, name, date, h('button', {}, 'Thêm')));

  if (wide.matches) return wideHome({ now, key, n, line, left, src, alt, taskCard, star, counts, name, date, addCount });
  return phoneHome({ now, key, n, left, src, pos, alt, taskCard, nextCard, week, count, s });
};

// Phone: a poster of the day, then the rooms
let starOpen = '';
const nextDates = (key) => [...db.counts.filter((c) => c.date).map((c) => [c.name, c.date]), ...db.events.filter((e) => e.allDay).map((e) => [e.name, eventDays(e)[0]])]
  .filter((x) => x[1] >= key).sort((a, b) => (a[1] < b[1] ? -1 : 1)).slice(0, 2).map(([name, d]) => [name, Math.round((fromKey(d) - fromKey(key)) / 864e5)]);
// --- Hiên nhà: phần đầu trang Nhà, ba kiểu bố cục
const KIEUS = [['a', 'Cổng tròn'], ['b', 'Tranh cuộn'], ['c', 'Tứ bình']], kieu = () => (KIEUS.some(([k]) => k === pref('kieu')) ? pref('kieu') : 'a');
const ink = (k) => `dan/hien-nha/${k}${isDark() ? '-toi' : ''}.webp`;
const SCROLL = [['damsuong', 'Đầm sương buổi sớm'], ['ngomon', 'Ngọ Môn giữa trưa'], ['truongtien', 'Cầu Trường Tiền buổi chiều'], ['caungoi', 'Cầu ngói Thanh Toàn lúc tối']];
const hienTop = (now, line, sub, wide_) => {
  const t = now.getHours() + now.getMinutes() / 60, part = t < 5 || t >= 19 ? 3 : t < 11 ? 0 : t < 15 ? 1 : 2, at = t < 5 ? 1 : Math.min(1, (t - 5) / 18);
  const words = h('div', { className: 'hn-chu' }, h('b', { className: 'hn-so' }, String(now.getDate())), h('div', {}, h('h1', {}, DAYS[now.getDay()], h('span', {}, `tháng ${now.getMonth() + 1}`)), h('p', {}, line), sub && h('p', { className: 'soft' }, sub), wide_ && clockLine()));
  if (kieu() === 'a') { const [k, alt, pos] = [['congtron', 'Cổng tròn nhìn ra vườn sứ', '56% 54%'], ['nhavuon', 'Cửa sổ nhà vườn buổi trưa', '50% 50%'], ['hanhlang', 'Hành lang nắng chiều', '60% 50%'], ['denlong', 'Đèn lồng dưới mái hiên', '50% 50%']][part]; return h('div', { className: `hn hn-a p${part}` }, h('div', { className: 'hn-cong' }, h('img', { src: ink(k), alt, style: `object-position:${pos}` })), words); }
  if (kieu() === 'c') return h('div', { className: 'hn hn-c' }, words, h('div', { className: 'hn-binh' }, [['moclan', 'lich', 'Lịch', '46% 60%'], ['truc', 'hoc', 'Đi học', '86% 50%'], ['cuc', 'lam', 'Đi làm', '48% 50%'], ['lan', 'tien', 'Tài chính', '66% 40%']].map(([k, to, name, pos]) => h('button', { type: 'button', onclick: () => go(to) }, h('img', { src: ink(k), alt: '', style: `object-position:${pos}` }), h('b', {}, name)))));
  const roll = h('div', { className: 'hn-cuon', tabIndex: 0, role: 'group', 'aria-label': `Tranh cuộn theo giờ, đang tới ${SCROLL[part][1]}` }, h('div', {}, SCROLL.map(([k, alt]) => h('img', { src: ink(k), alt }))));
  const put = () => { roll.scrollLeft = at * (roll.scrollWidth - roll.clientWidth); }; requestAnimationFrame(put); for (const i of roll.querySelectorAll('img')) i.onload = put;
  return h('div', { className: 'hn hn-b' }, words, h('div', { className: 'hn-khung' }, roll), h('div', { className: 'hn-gio', 'aria-hidden': 'true' }, h('i', { style: `left:${at * 100}%` }), ['Sớm', 'Trưa', 'Chiều', 'Tối'].map((x, i) => h('span', { className: i === part ? 'nay' : '' }, x))));
};
const phoneHome = ({ now, key, n, left, src, pos, alt, taskCard, nextCard, week, count, s }) => {
  const teach = classLine(key).replace(/^./, (c) => c.toUpperCase());
  const ev = db.events.filter((e) => !e.off && eventDays(e)[1] >= key).sort((a, b) => (eventDays(a)[0] < eventDays(b)[0] ? -1 : 1))[0];
  const tile = (k, small) => h('button', { type: 'button', className: 'tile', onclick: () => go(k) }, mark(k), h('span', {}, h('b', {}, ROOMS[k][0].replace('Lớp ', '')), h('small', {}, small)));
  let ri = 0; const round = (img, at, name, small, act) => h('button', { type: 'button', className: 'round', onclick: act }, h('img', { src: theme().rounds ? `dan/${themeId()}/${theme().rounds[ri++]}.webp` : art(img), alt: '', style: `object-position:${at}` }), h('b', {}, name), h('small', {}, small));
  const dates = nextDates(key), want = db.wishes.length, starText = s && [['Con giáp', s.cg], ['Cung', s.cung], ['Lá số', s.ls]].filter((x) => x[1]), open = starOpen === key && !!starText?.length;
  taskCard.id = 'viec';
  const parts = {
    han: () => dlNote(), no: () => dueNote(), tai: () => loadCard(true), viec: () => taskCard, pte: () => nextCard, tuan: () => week,
    phong: () => [h('div', { className: 'tiles' }, db.pets === false && stk('peek', 'sit'), tile('lich', ev ? `${dm(fromKey(eventDays(ev)[0]))} ${ev.name}` : 'Cả tháng'), tile('hoc', openWorks()[0]?.name || 'Bảng điểm'), tile('lam', n ? `${near(new Date(n.start)).replace('Ngày mai', 'Mai')} ${hm(new Date(n.start))}` : 'Graphic, PTE'), tile('tien', `Tháng ${now.getMonth() + 1}`), tile('doi', (counts_().find((c) => c.date >= key) || {}).name || 'Thêm mốc')),
      h('div', { className: 'rounds' }, round('hang.jpg', '30% 88%', 'Việc', left ? `còn ${left}` : 'trống', () => { const v = $('#viec'); v ? v.scrollIntoView({ block: 'center' }) : go('lich'); }), round('thuyen.jpg', '76% 78%', 'Ghi chú', db.notes.length ? `${db.notes.length} tờ` : 'viết đi', () => go('ghi')), round('heo.jpg', '40% 82%', 'Muốn mua', want ? `${want} món` : 'chưa có', () => { moneyTab = 'muon'; go('tien'); }))],
    dem: () => [dates.length ? h('div', { className: 'split' }, dates.map(([name, d]) => h('div', {}, h('span', {}, name), h('b', {}, d ? `${d} ngày` : 'Hôm nay')))) : null, count],
    sao: () => h('section', { className: 'banner' + (open ? ' open' : '') }, h('div', {}, h('h2', {}, 'Tử vi hôm nay'), starText?.length ? (open ? starText.map(([a, b]) => h('p', {}, h('b', {}, a + ': '), b)) : h('p', { className: 'soft plan' }, starText[0][1])) : h('p', { className: 'soft' }, 'Chưa có câu cho hôm nay. Vào phòng Tử vi dán vô nha.'),
      starText?.length > 0 && h('button', { type: 'button', 'aria-expanded': String(open), onclick: () => { starOpen = open ? '' : key; draw(); } }, open ? 'Gấp lại' : 'Đọc')), !open && h('img', { src: theme().star ? `dan/${themeId()}/${theme().star}.webp` : art('chan.jpg'), alt: '' })),
  };
  return [h('div', { className: 'phone' },
    theme().home ? hienTop(now, teach || 'Hôm nay không có lớp') : h('div', { className: 'poster', style: `--d:${Math.max(0, Math.ceil(teach.length / 27) - 1) * 24}px` }, h('h1', {}, h('span', {}, DAYS[now.getDay()]), h('span', {}, `tháng ${now.getMonth() + 1}`)), h('p', { className: 'soft' }, teach || 'Hôm nay không có lớp'), h('b', { className: 'num' }, String(now.getDate())), THEMES[themeId()].art ? h('img', { className: 'cutout', src: art('poster.webp'), alt: 'Khay trà có ấm, chén, bánh và cành hoa' }) : h('img', { src, alt, style: `object-position:${pos}` }), swapButton()),
    clockLine(), petRow(), quickBar(), startCard(), homeShown().map((k) => parts[k]?.()))];

};

// Tablet and laptop: the picture stands on the left and the cards sit around it
const wideHome = ({ now, key, n, line, left, src, alt, taskCard, star, counts, name, date, addCount }) => {
  const t = now.getHours(), part = t < 11 ? 'sáng' : t < 13 ? 'trưa' : t < 18 ? 'chiều' : 'tối', [, , pos, place] = PICS[src];
  const first = new Date(now.getFullYear(), now.getMonth(), 1), start = plus(first, -((first.getDay() + 6) % 7));
  const total = Math.ceil(((first.getDay() + 6) % 7 + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7) * 7;
  const toDay = (k) => { calDay = k; calView = 'ngay'; go('lich'); };
  const cell = (d) => {
    const k = dayKey(d); if (d.getMonth() !== now.getMonth()) return h('span', {});
    const items = onDay(k).filter((x) => x.kind !== 'off' && x.kind !== 'am');
    return h('button', { type: 'button', className: (k === key ? 'now' : '') + (items.length ? ' has' : ''), 'aria-label': `${DAYS[d.getDay()]} ${dm(d)}${items.length ? ': ' + items.map((x) => x.name).join(', ') : ', trống'}`, onclick: () => toDay(k) }, h('b', {}, String(d.getDate())));
  };
  const busy = [...Array(7)].map((_, i) => plus(now, i)).map((d) => [d, onDay(dayKey(d)).filter((x) => !['cd', 'off', 'am'].includes(x.kind))]).filter((x) => x[1].length);
  const more = sessions().filter((s) => s.state !== 'nghi' && s.state !== 'day' && new Date(s.end) > now).length;
  const demBox = () => [h('h2', {}, 'Đếm ngược'), h('ul', {}, counts), h('details', { className: 'plus' }, h('summary', {}, 'Thêm ngày đếm'), h('form', { className: 'cdadd', onsubmit: addCount }, name, date, h('button', {}, 'Thêm'))), stk('count', 'low')];
  const calCard = h('section', { className: 'card a-cal' },
    h('div', {}, h('h2', {}, `Tháng ${now.getMonth() + 1}`), h('div', { className: 'mini' }, ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => h('small', {}, x)), [...Array(total)].map((_, i) => cell(plus(start, i))))),
    homeOn('dem') && homeOn('thang') && h('div', {}, demBox()));
  const parts = {
    thang: () => calCard, dem: () => (homeOn('thang') ? null : h('section', { className: 'card a-dem' }, demBox())), viec: () => taskCard, sao: () => star, han: () => dlNote(), no: () => dueNote(), tai: () => loadCard(true),
    pte: () => h('section', { className: 'card a-next' }, h('h2', {}, 'Buổi dạy tới'), n
      ? [h('div', { className: 'lesson' }, h('img', { src: art('hang.jpg'), alt: '' }), h('div', {}, h('p', {}, h('b', {}, near(new Date(n.start))), `, ${span(n)}`), h('p', { className: 'soft plan' }, planText(n)), h('button', { type: 'button', onclick: () => goPte() }, 'Mở bài dạy'))),
        fileLinks(n), n.prep && h('p', { className: 'prep' }, h('b', {}, 'Chuẩn bị: '), n.prep), h('p', { className: 'foot' }, `Còn ${more} buổi nữa là hết khoá`)]
      : h('p', { className: 'soft' }, 'Chưa có buổi nào sắp tới.')),
    ghi: () => h('section', { className: 'card a-note' }, h('h2', {}, 'Ghi nhanh'), quickNote()),
    tuan: () => h('section', { className: 'card a-soon' }, stk('week', 'sit'), h('h2', {}, '7 ngày tới'), busy.length ? busy.map(([d, xs]) => h('div', { className: 'day' + (dayKey(d) === key ? ' now' : '') }, h('b', {}, `${SHORT[d.getDay()]} ${dm(d)}`), h('div', {}, xs.map((x) => h('div', {}, x.kind === 'pte' ? `PTE ${hm(new Date(x.at))}` : x.time ? `${x.name}, ${x.time.slice(0, 5)}` : x.name))))) : h('p', { className: 'soft' }, 'Tuần này trống.')),
  };
  const scene = theme().home ? hienTop(now, `Chào buổi ${part}, ${db.name === 'Cô chủ' ? 'cô chủ' : db.name}`, `${line}${left ? ` Còn ${left} việc.` : ''}`, true) : h('div', { className: `scene ${place}` }, h('img', { src: art(src), alt, style: `object-position:${pos}` }), swapButton(),
    h('div', { className: 'card hello' }, h('h1', {}, `Chào buổi ${part}, ${db.name === 'Cô chủ' ? 'cô chủ' : db.name}`), h('p', { className: 'soft' }, `${DAYS[now.getDay()]} ${dm(now)}. ${line}${left ? ` Còn ${left} việc.` : ''}`), petSay() && h('p', { className: 'say' }, petSay()), clockLine()));
  // Her own order needs a looser grid than the drawn one, so the picture stays left and the cards stack beside it
  if (db.home) return [quickBar(), startCard(), h('div', { className: 'around mine' }, scene, h('div', { className: 'mylist' }, homeShown().map((k) => parts[k]?.())))];
  return [quickBar(), h('div', { className: 'around' }, scene, calCard, parts.pte(), parts.ghi(), parts.tuan(), taskCard, star), startCard(), parts.han(), parts.tai(), parts.no()];

};

// --- Bản 2.0. Lịch: ngày, tuần, tháng. Mỗi lịch có một loại, có thể lặp hằng tuần và mang file
const KINDS = { hoc: 'Học', lam: 'Graphic', pte: 'PTE', rieng: 'Cá nhân' };
const kindOf = (e) => (KINDS[e.kind] && e.kind !== 'pte' ? e.kind : 'rieng');
const mins = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
const clock = (m) => `${Math.floor(m / 60)}:${pad(m % 60)}`;
const iso = (day, time) => new Date(`${day}T${time || '00:00'}`).toISOString();
const shift = (k, n) => dayKey(plus(fromKey(k), n));
const gap = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
const title = (k) => { const d = fromKey(k); return `${DAYS[d.getDay()]}, ${dm(d)}`; };
const hours = (n) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ`;
// Every change below can be taken back with one press. Only that change goes back: whatever was done after it stays
const change = (text, fn) => { const old = structuredClone(db); try { fn(); } catch (e) { if (!(e instanceof TypeError)) throw e; console.warn(e); adopt(old); draw(); toast('Mục này vừa bị xoá ở máy khác nên em chưa lưu được.'); return; } const then = structuredClone(db); save(); draw(); toast(text, () => { adopt(structuredClone(merge(steady(then), steady(db), steady(old)))); save(); draw(); }); };

const sheetBox = $('#bang');
// A phone keyboard covers the page without shrinking it: lift the sheet by that much
const lift = () => { const v = window.visualViewport; document.documentElement.style.setProperty('--phim', `${v && v.scale < 1.05 ? Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) : 0}px`); const e = document.activeElement; if (e && sheetBox.open && sheetBox.contains(e) && e.matches('input,select,textarea')) requestAnimationFrame(() => e.scrollIntoView({ block: 'nearest' })); };
window.visualViewport?.addEventListener('resize', lift); window.visualViewport?.addEventListener('scroll', lift);
const closeSheet = () => { if (sheetBox.open) sheetBox.close(); sheetBox.replaceChildren(); };
const sheet = (head, sub, ...body) => {
  const warn = h('p', { className: 'warn', role: 'alert', hidden: true });
  sheetBox.replaceChildren(h('div', { className: 'sh-top' }, h('div', {}, h('h2', {}, head), sub && h('p', { className: 'soft' }, sub)), h('button', { type: 'button', className: 'quiet x', 'aria-label': 'Đóng', onclick: closeSheet }, '×')), ...body.flat(Infinity).filter(Boolean), warn);
  sheetBox.setAttribute('aria-label', head);
  // Save stays in reach at the bottom of a long form, and a warning shows right above it
  const bar = [...sheetBox.querySelectorAll('.edit>.btns')].at(-1); if (bar && bar === bar.parentElement.lastElementChild) { bar.classList.add('ghim'); bar.prepend(warn); }
  if (!sheetBox.open) sheetBox.showModal();
  sheetBox.scrollTop = 0;
};
const warn = (text) => { const w = $('.warn', sheetBox); w.textContent = text; w.hidden = !text; if (text && !w.closest('.ghim')) w.scrollIntoView({ block: 'nearest' }); };
sheetBox.addEventListener('click', (e) => { if (e.target !== sheetBox) return; const r = sheetBox.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) closeSheet(); });
sheetBox.addEventListener('close', () => { if (!sheetBox.open) sheetBox.replaceChildren(); });   // the event comes late: a sheet opened right after must keep its content
const field = (label, input, cls = '') => { input.id ||= 'o-' + uid(); return h('div', { className: cls }, h('label', { htmlFor: input.id }, label), input); };
const choose = (label, list, now, pick) => { const box = segment(label, now, list, (v) => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); pick(v); }); [...box.children].forEach((b, i) => { b.dataset.v = list[i][0]; }); return box; };
const toggle = (label, sub, on, pick) => { const i = h('input', { type: 'checkbox', className: 'sw', checked: on, onchange: () => pick(i.checked) }); i.id = 'o-' + uid(); return h('div', { className: 'tg' }, h('label', { htmlFor: i.id }, h('b', {}, label), sub && h('small', {}, sub)), i); };
const cashBox = (label, value, hint = '', curOf = () => 'VND') => {
  const i = h('input', { inputMode: 'text', autocomplete: 'off', value: value ? (curOf() === 'AUD' ? String(value) : value.toLocaleString('vi-VN')) : '', placeholder: hint || '130k, 1tr5, 45.000' }), say = h('small', {});
  i.addEventListener('input', () => { const n = amountOf(i.value, curOf()); i.placeholder = curOf() === 'AUD' ? '50 hoặc 12.50' : hint || '130k, 1tr5, 45.000'; say.textContent = !i.value.trim() ? '' : n >= 0 ? `= ${cash(n, curOf())}` : 'Số này em chưa đọc được'; });
  if (curOf() === 'AUD') i.placeholder = '50 hoặc 12.50';
  return { box: h('div', {}, field(label, i), say), input: i, get value() { return i.value.trim() ? amountOf(i.value, curOf()) : 0; }, redo: () => i.dispatchEvent(new Event('input')) };
};
const cleanUrl = (raw) => { let u = raw.trim(); if (/^[\w-]+(\.[\w-]+)+\//.test(u)) u = 'https://' + u; try { return new URL(u).protocol === 'https:' ? u : ''; } catch { return ''; } };
const kindPic = (t) => pic({ 'mon-beo': { hoc: 'i04', lam: 'i05', pte: 'i02', rieng: 'i07' }, 'hien-nha': { hoc: 'i20', lam: 'i11', pte: 'i15', rieng: 'i32' } }[themeId()]?.[t], 'kp');

// What a day holds, in one shape for all three views
const timed = (x) => x.s != null;
const plan = (k) => onDay(k).filter((x) => x.kind !== 'am');
const clash = (day, a, b, skip = []) => plan(day).filter((x) => timed(x) && x.kind !== 'off' && !skip.includes(x.src.id) && x.s < b && x.e > a);
const busyHours = (items, t) => items.filter((x) => timed(x) && x.kind !== 'off' && (!t || x.t === t)).reduce((n, x) => n + (x.e - x.s) / 60, 0);
const freeest = (items) => {
  let at = 480, best = [0, 0];
  for (const x of items.filter((x) => timed(x) && x.kind !== 'off').sort((a, b) => a.s - b.s)) { if (Math.min(x.s, 1200) - at > best[1] - best[0]) best = [at, Math.min(x.s, 1200)]; at = Math.max(at, x.e); }
  if (1200 - at > best[1] - best[0]) best = [at, 1200];
  return best[1] - best[0] >= 60 ? `Rảnh dài nhất ${clock(best[0])} – ${clock(best[1])}` : 'Gần như kín';
};
const tasksOn = (k) => { const now = dayKey(); return db.tasks.filter((t) => (t.done ? (t.doneDay || t.day) === k : k === now ? t.day <= now : k > now && t.day === k)).sort((a, b) => a.done - b.done || (a.day < b.day ? -1 : 1)); };
const filesDay = (k) => plan(k).filter((x) => ['pte', 'ev', 'dl', 'jb'].includes(x.kind)).flatMap((x) => filesOf(x.src).map((f) => ({ f, x })));

const moveTask = (t) => {
  const now = dayKey(), go_ = (k) => { closeSheet(); change(`Đã dời qua ${title(k)}`, () => { const o = db.tasks.find((x) => x.id === t.id); o.day = k; }); };
  const other = h('input', { type: 'date', min: now, onchange: () => other.value && go_(other.value) });
  sheet(t.text, `Đang ở ${title(t.day)}`, h('div', { className: 'days6' }, [...Array(7)].map((_, i) => shift(now, i)).filter((k) => k !== t.day).slice(0, 6).map((k) => h('button', { type: 'button', className: 'ghost', onclick: () => go_(k) }, h('b', {}, k === now ? 'Hôm nay' : k === shift(now, 1) ? 'Mai' : DAYS[fromKey(k).getDay()]), h('small', {}, dm(fromKey(k)))))),
    field('Chọn ngày khác', other), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); dropTask(t); } }, 'Xoá việc này')));
};
const dropTask = (t) => change('Đã xoá việc này', () => { db.tasks = db.tasks.filter((x) => x.id !== t.id); });
const taskRow = (t, slim) => { const id = `v-${t.id}-${slim ? 's' : 'd'}`; return h('li', { className: 'row' + (t.done ? ' done' : '') },
  h('input', { type: 'checkbox', id, checked: t.done, onchange: (e) => { t.done = e.target.checked; t.doneDay = t.done ? dayKey() : null; save(); draw(); if (t.done) cheerTasks(); } }),
  h('label', { htmlFor: id }, t.text, !t.done && t.day < dayKey() && h('small', {}, `Từ ${dm(fromKey(t.day))}`)),
  !t.done && h('button', { type: 'button', className: 'ghost mv', 'aria-label': `Dời ${t.text}`, onclick: () => moveTask(t) }, 'Dời'),
  !slim && h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${t.text}`, onclick: () => dropTask(t) }, '×')); };
const taskCardOn = (k) => {
  const list = tasksOn(k), input = h('input', { id: 'viec-moi', className: 'keep', placeholder: 'Gõ việc mới', autocomplete: 'off', maxLength: 300, 'aria-label': 'Việc mới' });
  return h('section', { className: 'card', id: 'viec-ngay' }, stk('todo', 'sit'), h('h2', {}, 'Việc ngày này'), h('ul', {}, list.length ? list.map((t) => taskRow(t)) : h('li', { className: 'row soft' }, 'Chưa có việc nào.')),
    h('form', { className: 'add', onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; db.tasks.push({ id: uid(), text, day: k, done: false, doneDay: null }); input.value = ''; save(); draw(); $('#viec-moi')?.focus(); } }, input, h('button', {}, 'Thêm')));
};

// --- One event: look, move, skip, delete
const seriesOf = (e) => (e.series ? db.events.filter((x) => x.series === e.series).sort((a, b) => (a.day < b.day ? -1 : 1)) : [e]);
const whenText = (x) => (timed(x) ? `${title(x.day)}, ${clock(x.s)} – ${clock(x.e)}` : x.src.to ? `${dm(fromKey(eventDays(x.src)[0]))} tới ${dm(fromKey(x.src.to))}` : `${title(x.day)}, cả ngày`);
const fileAdd = (e) => {
  const name = h('input', { maxLength: 80, placeholder: 'Ví dụ: Slide tuần 2' }), url = h('input', { inputMode: 'url', autocomplete: 'off', placeholder: 'https://…' }); let all = 'mot';
  const many = e.series && seriesOf(e).length > 1;
  return h('details', { className: 'plus' }, h('summary', {}, 'Gắn file'), h('form', { className: 'edit', onsubmit: (x) => {
    x.preventDefault(); const u = cleanUrl(url.value); if (!u) { warn('Link phải bắt đầu bằng https:// nha.'); return; }
    const f = { id: uid(), name: name.value.trim() || new URL(u).hostname.replace('www.', ''), url: u }; closeSheet();
    change(`Đã gắn ${f.name}`, () => { const o = db.events.find((y) => y.id === e.id); for (const y of all === 'moi' ? seriesOf(o) : [o]) y.files = [...(y.files || []), { ...f, id: uid() }]; });
  } }, field('Tên file', name), field('Dán link Google Drive', url), many && choose('Hiện ở', [['mot', 'Chỉ buổi này'], ['moi', 'Mọi buổi']], 'mot', (v) => { all = v; }), h('div', { className: 'btns' }, h('button', {}, 'Gắn'))));
};
const openItem = (x) => {
  const e = x.src;
  if (x.kind === 'cd') { room = 'doi'; go('doi'); return; }
  if (x.kind === 'no') { moneyTab = 'no'; go('tien'); return; }
  if (x.kind === 'dl') { openWork(e); return; }
  if (x.kind === 'jb' || x.kind === 'hoi') { workTab = 'graphic'; go('lam'); $('#job-' + e.id)?.scrollIntoView({ block: 'center' }); return; }
  const links = filesOf(e).map((f) => h('li', { className: 'row' }, h('span', {}, h('b', {}, f.name)), h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, 'Mở'),
    x.ev && h('button', { type: 'button', className: 'quiet x', 'aria-label': `Gỡ ${f.name}`, onclick: () => { closeSheet(); change(`Đã gỡ ${f.name}`, () => { const o = db.events.find((y) => y.id === e.id); o.files = o.files.filter((y) => y.id !== f.id); }); } }, '×')));
  if (!x.ev) { sheet(x.name, whenText(x), otherTime(e.start) ? h('p', {}, `Là ${otherTime(e.start)}.`) : null, planText(e) && h('p', {}, planText(e)), links.length ? h('ul', {}, links) : null, h('div', { className: 'four' },
    h('button', { type: 'button', onclick: () => { closeSheet(); openId = e.id; allLater = true; goPte(); $(`#plan-${e.id}`)?.scrollIntoView({ block: 'center' }); } }, 'Mở bài dạy'),
    e.state ? h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); markLesson(e, ''); } }, e.state === 'nghi' ? 'Dạy lại buổi này' : 'Bỏ đánh dấu') : [h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); markLesson(e, 'day'); } }, 'Dạy xong'), h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); markLesson(e, 'nghi'); } }, 'Nghỉ buổi này')])); return; }
  const many = seriesOf(e).length > 1;
  sheet(e.name, whenText(x), timed(x) && otherTime(e.start) ? h('p', {}, `Là ${otherTime(e.start)}.`) : null, h('p', { className: 'soft' }, KINDS[kindOf(e)] + (many ? `, lặp mỗi tuần, còn ${seriesOf(e).filter((y) => y.day >= e.day && !y.off).length} buổi` : '')), e.note && h('p', {}, e.note), links.length ? h('ul', {}, links) : null, fileAdd(e),
    h('div', { className: 'four' }, h('button', { type: 'button', onclick: () => editEvent(e) }, 'Đổi giờ, sửa'),
      many && h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); change(e.off ? 'Buổi này học lại' : `Đã cho nghỉ buổi ${dm(fromKey(e.day))}`, () => { db.events.find((y) => y.id === e.id).off = !e.off; }); } }, e.off ? 'Bỏ nghỉ' : 'Nghỉ buổi này'),
      h('button', { type: 'button', className: 'danger', onclick: () => askDelete(e, many) }, 'Xoá')));
};
const askDelete = (e, many) => {
  const kill = (ids, text) => { closeSheet(); change(text, () => { db.events = db.events.filter((y) => !ids.includes(y.id)); }); };
  if (!many) return kill([e.id], `Đã xoá ${e.name}`);
  const all = seriesOf(e), later_ = all.filter((y) => y.day >= e.day), opts = { mot: [e], sau: later_, moi: all }; let pick = 'mot';
  const go_ = h('button', { type: 'button', className: 'danger', onclick: () => kill(opts[pick].map((y) => y.id), `Đã xoá ${opts[pick].length} buổi`) }, 'Xoá 1 buổi');
  sheet('Xoá buổi nào?', e.name, h('div', { className: 'opts', role: 'radiogroup' }, [['mot', 'Chỉ buổi này', dm(fromKey(e.day))], ['sau', 'Từ buổi này về sau', `${later_.length} buổi`], ['moi', 'Mọi buổi', `${all.length} buổi`]].map(([v, t, s]) => h('label', {}, h('input', { type: 'radio', name: 'xoa', checked: v === 'mot', onchange: () => { pick = v; go_.textContent = `Xoá ${opts[v].length} buổi`; } }), h('b', {}, t), h('small', {}, s)))), h('div', { className: 'btns' }, go_));
};

// --- Add and edit
const editEvent = (e, day = calDay || dayKey()) => {
  const z0 = e?.zone && !e.allDay ? e.zone : 'may', zDay = (y) => (z0 !== 'may' && !y.allDay ? atZone(y.start, z0)[0] : eventDays(y)[0]), zTime = (t) => (z0 !== 'may' ? atZone(t, z0)[1] : hm(new Date(t)));
  const from = e ? zDay(e) : day, many = e && seriesOf(e).length > 1;
  const v = { kind: e ? kindOf(e) : local_('loai') || 'hoc', all: !!e?.allDay, repeat: false, wd: new Set([fromKey(from).getDay()]), scope: 'mot', file: 'mot', zone: e ? z0 : local_('mui') || 'may' };
  const name = h('input', { id: 'ev-name', maxLength: 120, value: e?.name || '', placeholder: 'Ví dụ: Typography' }), d1 = h('input', { type: 'date', value: from }), d2 = h('input', { type: 'date', value: e?.to || '' });
  const t1 = h('input', { type: 'time', value: e && !e.allDay ? zTime(e.start) : '09:00' }), t2 = h('input', { type: 'time', value: e && !e.allDay ? zTime(e.end || +new Date(e.start) + 36e5) : '11:00' });
  const until = h('input', { type: 'date', value: shift(from, 84) }), note = h('input', { maxLength: 400, value: e?.note || '', placeholder: 'Cần đem theo gì, phòng nào' }), fn = h('input', { maxLength: 80, placeholder: 'Ví dụ: Slide tuần 1' }), fu = h('input', { inputMode: 'url', autocomplete: 'off', placeholder: 'https://…' });
  const tell = h('p', { className: 'bump', role: 'status' }), count = h('p', {}, ''), times = h('div', { className: 'two' }, field('Bắt đầu', t1), field('Kết thúc', t2)), rep = h('div', {}), here = h('p', { className: 'soft', role: 'status' }), zonePick = choose('Giờ này là giờ ở đâu', Object.entries(ZONES).map(([k, x]) => [k, x[0]]), v.zone, (x) => { v.zone = x; look(); }), fileScope = choose('File hiện ở', [['mot', 'Chỉ buổi đầu'], ['moi', 'Mọi buổi']], 'mot', (x) => { v.file = x; });
  const dates = () => { const out = []; if (!d1.value || !until.value) return out; for (let k = d1.value; k <= until.value && out.length < 200; k = shift(k, 1)) if (v.wd.has(fromKey(k).getDay())) out.push(k); return out; };
  const toDay = field('Tới ngày, nếu nhiều ngày', d2);
  const look = () => {
    toDay.hidden = v.repeat || (!v.all && !e?.to); times.hidden = zonePick.hidden = v.all; rep.hidden = !v.repeat; fileScope.hidden = !v.repeat;
    const n = dates(); count.textContent = n.length ? `Sẽ tạo ${n.length} buổi, từ ${dm(fromKey(n[0]))} tới ${dm(fromKey(n.at(-1)))}.` : 'Chọn thứ và ngày kết thúc nha.';
    const ok = !v.all && d1.value && t1.value && t2.value > t1.value, s0 = ok && new Date(inZone(d1.value, t1.value, v.zone)), e0 = ok && new Date(inZone(d1.value, t2.value, v.zone)), a = ok && mins(s0), b = ok && (dayKey(e0) > dayKey(s0) ? 1440 : mins(e0)), hit = ok ? [...clash(dayKey(s0), a, b, e ? [e.id] : []), ...(dayKey(e0) > dayKey(s0) && mins(e0) ? clash(dayKey(e0), 0, mins(e0), e ? [e.id] : []) : [])] : [];
    here.textContent = ok ? (v.zone === 'may' ? otherTime(s0) && `Là ${otherTime(s0)}.` : `Trên máy này là ${title(dayKey(s0))}, ${hm(s0)}.`) : '';
    tell.textContent = hit.length ? `Trùng với ${hit.map((x) => `${x.name}, ${clock(x.s)} – ${clock(x.e)}`).join('; ')}. Vẫn lưu được.` : ''; tell.hidden = !hit.length;
  };
  const wd = h('div', { className: 'wd', role: 'group', 'aria-label': 'Lặp vào thứ' }, [1, 2, 3, 4, 5, 6, 0].map((n) => h('button', { type: 'button', 'aria-pressed': String(v.wd.has(n)), onclick: (x) => { v.wd.has(n) ? v.wd.delete(n) : v.wd.add(n); x.target.setAttribute('aria-pressed', String(v.wd.has(n))); look(); } }, SHORT[n])));
  rep.append(wd, field('Lặp tới ngày', until), count);
  let picked = false; wd.addEventListener('click', () => { picked = true; }); d1.addEventListener('input', () => { if (picked || !d1.value) return; v.wd = new Set([fromKey(d1.value).getDay()]); [1, 2, 3, 4, 5, 6, 0].forEach((n, i) => wd.children[i].setAttribute('aria-pressed', String(v.wd.has(n)))); if (until.value < d1.value) until.value = shift(d1.value, 84); });
  const form = h('form', { className: 'edit', oninput: look, onsubmit: (x) => {
    x.preventDefault(); warn('');
    if (!name.value.trim() || !d1.value) return warn('Điền tên và ngày giúp em nha.');
    if (toDay.hidden) d2.value = '';
    if (d2.value && d2.value < d1.value) return warn('"Tới ngày" phải sau ngày bắt đầu.');
    if (!v.all && (!t1.value || !t2.value || t2.value <= t1.value)) return warn('Giờ kết thúc phải sau giờ bắt đầu. Lịch cả ngày thì bật "Cả ngày".');
    const list = v.repeat ? dates() : [d1.value]; if (!list.length) return warn('Chưa có buổi nào để tạo. Chọn lại thứ và ngày nha.');
    const u = fu.value.trim() ? cleanUrl(fu.value) : ''; if (fu.value.trim() && !u) return warn('Link phải bắt đầu bằng https:// nha.');
    const file = u ? { name: fn.value.trim() || new URL(u).hostname.replace('www.', ''), url: u } : null;
    const at = (k) => { if (v.all) return { day: k, allDay: true, start: iso(k, '') }; const s0 = inZone(k, t1.value, v.zone); return { day: dayKey(new Date(s0)), allDay: false, start: s0, end: inZone(k, t2.value, v.zone) }; }, base = { kind: v.kind, name: name.value.trim(), note: note.value.trim(), zone: v.all || v.zone === 'may' ? undefined : v.zone };
    local_('loai', v.kind); if (!v.all) local_('mui', v.zone); closeSheet(); calDay = at(list[0]).day;
    change(e ? 'Đã sửa' : list.length > 1 ? `Đã thêm ${list.length} buổi` : 'Đã thêm vào lịch', () => {
      if (e) {
        const o = db.events.find((y) => y.id === e.id), step = gap(from, d1.value), o0 = o.start;
        for (const y of v.scope === 'sau' ? seriesOf(o).filter((z) => z.start >= o0) : [o]) { const k = shift(zDay(y), step); delete y.end; delete y.to; Object.assign(y, base, at(k)); if (d2.value > d1.value && y === o) y.to = d2.value; }
        if (file) o.files = [...(o.files || []), { id: uid(), ...file }];
        if (v.repeat) { o.series = uid(); for (const k of list.filter((z) => z !== d1.value)) db.events.push({ ...base, id: uid(), series: o.series, ...at(k), files: file && v.file === 'moi' ? [{ id: uid(), ...file }] : [] }); }
      } else { const series = list.length > 1 ? uid() : null; list.forEach((k, i) => { const y = { id: uid(), ...base, ...at(k), files: file && (!i || v.file === 'moi') ? [{ id: uid(), ...file }] : [] }; if (series) y.series = series; if (!series && d2.value > d1.value) y.to = d2.value; db.events.push(y); }); }
    });
  } }, h('div', { className: 'kinds', role: 'group', 'aria-label': 'Loại' }, Object.entries(KINDS).filter(([k]) => k !== 'pte').map(([k, t]) => h('button', { type: 'button', className: 't-' + k, 'aria-pressed': String(v.kind === k), onclick: (x) => { v.kind = k; for (const b of x.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === x.currentTarget)); } }, kindPic(k), t))),
    field('Tên', name), toggle('Cả ngày', '', v.all, (x) => { v.all = x; look(); }), h('div', { className: 'two' }, field('Ngày', d1), toDay), times, zonePick, here, tell,
    many ? [h('label', {}, 'Đổi cho'), choose('Đổi cho', [['mot', 'Chỉ buổi này'], ['sau', 'Từ buổi này']], 'mot', (x) => { v.scope = x; })] : [toggle('Lặp mỗi tuần', 'Cho lớp học, lịch làm cố định', false, (x) => { v.repeat = x; look(); }), rep],
    !e && [h('div', { className: 'two' }, field('Tên file', fn), field('Link Google Drive', fu)), fileScope], field('Ghi chú', note), h('div', { className: 'btns' }, h('button', {}, 'Lưu'), h('button', { type: 'button', className: 'ghost', onclick: closeSheet }, 'Thôi')));
  sheet(e ? 'Sửa lịch' : 'Thêm lịch', '', form); look(); if (!e) name.focus();
};

// --- The three views
let calDay = null, calView = null, moneyTab = 'chi';
const go2 = (k, v) => { calDay = k; if (v) { calView = v; pref('xem', v); } draw(); };
const weekOf = (k) => { const d = fromKey(k), a = plus(d, -((d.getDay() + 6) % 7)); return [...Array(7)].map((_, i) => dayKey(plus(a, i))); };
const dots = (items) => h('span', { className: 'dots', 'aria-hidden': 'true' }, [...new Set(items.filter((x) => x.kind !== 'off').map((x) => x.t))].map((t) => h('i', { className: 'd-' + t })));
const legend = (sum) => h('p', { className: 'lg' }, Object.entries(KINDS).map(([k, t]) => h('span', {}, h('i', { className: 'd-' + k }), t + (sum ? ` ${hours(sum[k])}` : ''))), !sum && h('span', {}, h('i', { className: 'd-moc' }), 'Mốc'));
const chip = (x) => h('button', { type: 'button', className: `it t-${x.t}${x.kind === 'off' ? ' off' : ''}`, onclick: () => openItem(x) },
  h('span', { className: 'tm' }, timed(x) ? [h('b', {}, clock(x.s)), h('small', {}, clock(x.e))] : x.t === 'moc' ? h('b', {}, x.kind === 'dl' || x.kind === 'jb' ? 'Hạn' : 'Mốc') : h('b', {}, 'Cả ngày')), h('span', { className: 'nm' }, h('b', {}, x.name), x.more && h('small', {}, x.more)), filesOf(x.src).length ? h('small', {}, `${filesOf(x.src).length} file`) : null, x.kind === 'off' ? h('small', {}, 'Nghỉ') : kindPic(x.t));
const lanes = (list) => { // events that overlap stand side by side
  const out = []; let group = [], end = -1;
  const flush = () => { const cols = []; for (const x of group) { let c = cols.findIndex((e) => e <= x.s); if (c < 0) c = cols.push(0) - 1; cols[c] = x.e; out.push([x, c]); } for (const o of out.slice(-group.length)) o.push(cols.length); group = []; };
  for (const x of [...list].sort((a, b) => a.s - b.s || b.e - a.e)) { if (group.length && x.s >= end) { flush(); end = -1; } group.push(x); end = Math.max(end, x.e); }
  if (group.length) flush(); return out;
};
const column = (k, items, lo, px, slim) => {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const room_ = (x) => (Math.min(1440, ...items.filter((y) => timed(y) && y !== x && y.s >= x.e).map((y) => y.s)) - x.s) * px / 60 - 2, tall = (x) => Math.max((x.e - x.s) * px / 60 - 2, Math.min(44, room_(x)), 18);
  return [lanes(items.filter(timed)).map(([x, c, n]) => h('button', { type: 'button', className: `bl t-${x.t}${x.kind === 'off' ? ' off' : ''}${!slim && tall(x) < 46 ? ' lun' : ''}`, style: `top:${(x.s - lo) * px / 60 + 1}px;height:${tall(x)}px;left:${c / n * 100}%;width:calc(${100 / n}% - ${c < n - 1 ? 4 : 0}px)`, onclick: () => openItem(x) },
    h('span', {}, h('small', {}, slim ? clock(x.s) : `${KINDS[x.t]} · ${clock(x.s)} – ${clock(x.e)}`), h('b', {}, x.name), !slim && x.e - x.s >= 75 && h('small', {}, [x.more, filesOf(x.src).length ? `${filesOf(x.src).length} file` : '', x.src.series ? `lặp ${DAYS[fromKey(k).getDay()].replace('Thứ', 'thứ')}` : '', x.kind === 'off' ? 'nghỉ' : ''].filter(Boolean).join(', '))), !slim && n < 2 && kindPic(x.t))),
  k === dayKey() && m >= lo && h('div', { className: 'nowl', style: `top:${(m - lo) * px / 60}px` }, h('b', {}, clock(m)))];
};
const range = (lists) => { const t = lists.flat().filter(timed); return [Math.min(480, ...t.map((x) => Math.floor(x.s / 60) * 60)), Math.max(1200, ...t.map((x) => Math.ceil(x.e / 60) * 60))]; };
const rail = (lo, hi, px) => [...Array((hi - lo) / 60 + 1)].map((_, i) => h('span', { className: 'hr', style: `top:${i * px}px` }, clock(lo + i * 60)));

const nextUp = (k) => {
  if (k !== dayKey()) return null;
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes(), items = plan(k).filter((x) => timed(x) && x.kind !== 'off'), x = items.find((y) => y.e > m);
  if (!items.length) return null;
  if (!x) { const t = plan(shift(k, 1)).find((y) => y.kind !== 'off'); return h('section', { className: 'card nx' }, h('div', { className: 'nx-t' }, h('h2', {}, 'Hôm nay xong lịch rồi'), h('p', {}, t ? `Ngày mai: ${t.name}${timed(t) ? `, ${clock(t.s)}` : ''}.` : 'Ngày mai chưa có lịch.'))); }
  const on = x.s <= m, left = on ? x.e - m : x.s - m, fs = filesOf(x.src), say = left < 60 ? `${left} phút` : `${Math.floor(left / 60)} giờ${left % 60 ? ` ${left % 60} phút` : ''}`;
  return h('section', { className: 'card nx' }, h('div', { className: 'nx-t' }, h('small', {}, on ? (x.t === 'hoc' ? 'Đang học' : 'Đang diễn ra') : 'Tiếp theo'), h('h2', {}, x.name), h('p', {}, `${clock(x.s)} – ${clock(x.e)}`), h('p', {}, `Còn ${say}`), on && h('div', { className: 'pg' }, h('i', { style: `width:${Math.round((m - x.s) / (x.e - x.s) * 100)}%` }))),
    h('img', { src: art({ hoc: 'lam.jpg', lam: 'gio.jpg', pte: 'hang.jpg' }[x.t] || 'ngoi.jpg'), alt: '' }),
    h('div', { className: 'nx-b' }, fs.length === 1 ? h('a', { className: 'link', href: fs[0].url, target: '_blank', rel: 'noopener' }, `Mở ${fs[0].name}`) : h('button', { type: 'button', onclick: () => openItem(x) }, fs.length ? `Xem ${fs.length} file` : x.ev ? 'Gắn file' : 'Xem buổi này')));
};
const dayView = (k) => {
  const items = plan(k), flat = items.filter((x) => !timed(x)), [lo, hi] = range([items]), px = 48, fs = filesDay(k), list = tasksOn(k), am = lunar(k);
  const jump = (id) => () => $(id)?.scrollIntoView({ block: 'center' });
  return [h('div', { className: 'strip' }, weekOf(k).map((d) => h('button', { type: 'button', 'aria-pressed': String(d === k), 'aria-label': `${title(d)}${d === dayKey() ? ', hôm nay' : ''}`, className: d === dayKey() ? 'td' : '', onclick: () => go2(d) }, h('small', {}, SHORT[fromKey(d).getDay()]), h('b', {}, String(fromKey(d).getDate())), dots(plan(d))))),
    h('p', { className: 'sum' }, `${items.length} lịch, `, h('button', { type: 'button', className: 'lk', onclick: jump('#viec-ngay') }, `${list.filter((t) => !t.done).length} việc`), ', ', h('button', { type: 'button', className: 'lk', onclick: jump('#file-ngay') }, `${fs.length} file`), `. Âm lịch ${am.d}/${am.m}${am.leap ? ' nhuận' : ''}.`),
    h('div', { className: 'two-col' }, h('div', { className: 'c1' }, nextUp(k), flat.length ? h('div', { className: 'flat' }, flat.map(chip)) : null,
      items.length ? h('section', { className: 'card tl' }, h('div', { className: 'grid-h', style: `height:${(hi - lo) / 60 * px + 8}px` }, rail(lo, hi, px), h('div', { className: 'lane' }, column(k, items, lo, px)))) : h('section', { className: 'card none' }, h('img', { src: art(['bong.jpg', 'keo.jpg', 'ngoi.jpg', 'ao.jpg', 'bong-tuong.jpg', 'dan-nhac.jpg', 'xong.jpg'][fromKey(k).getDay()]), alt: '' }), h('h2', {}, 'Ngày này chưa có lịch'), h('p', { className: 'soft' }, upcoming(k)), h('button', { type: 'button', onclick: () => editEvent(null, k) }, 'Thêm lịch'))),
      h('div', { className: 'c2' }, h('section', { className: 'card', id: 'file-ngay' }, stk('peek', 'sit'), h('h2', {}, 'File ngày này'), h('ul', {}, fs.length ? fs.map(({ f, x }) => h('li', { className: 'row' }, kindPic(x.t), h('span', {}, h('b', {}, f.name), h('small', {}, `${timed(x) ? clock(x.s) + ', ' : ''}${x.name}`)), h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, 'Mở'))) : h('li', { className: 'row soft' }, 'Bấm vào một lịch để gắn file.'))), taskCardOn(k), mocCard()))];
};
const upcoming = (k) => { for (let i = 1; i < 40; i++) { const d = shift(k, i), x = plan(d).find((y) => y.kind === 'ev' || y.kind === 'pte'); if (x) return `Lịch gần nhất: ${x.name}, ${title(d)}${timed(x) ? ` lúc ${clock(x.s)}` : ''}.`; } return 'Chưa có lịch nào sắp tới.'; };
const mocCard = () => { const list = counts_().filter((c) => c.date && c.date >= dayKey()).slice(0, 3); return list.length ? h('section', { className: 'card' }, h('h2', {}, 'Mốc sắp tới'), h('ul', {}, list.map((c) => h('li', { className: 'row' }, h('span', {}, h('b', {}, c.name), h('small', {}, `${dm(fromKey(c.date))}, còn ${gap(dayKey(), c.date)} ngày`)), h('button', { type: 'button', className: 'ghost', onclick: () => go('doi') }, 'Xem'))))) : null; };
const weekView = (k) => {
  const days = weekOf(k), data = days.map((d) => [d, plan(d), tasksOn(d)]), sum = Object.fromEntries(Object.keys(KINDS).map((t) => [t, data.reduce((n, x) => n + busyHours(x[1], t), 0)]));
  if (!wide.matches) return [legend(sum), h('section', { className: 'card wk' }, data.map(([d, items, tasks]) => h('div', { className: 'wd-row' + (d === dayKey() ? ' td' : '') }, h('button', { type: 'button', className: 'wd-d', 'aria-label': `Mở ${title(d)}`, onclick: () => go2(d, 'ngay') }, h('small', {}, SHORT[fromKey(d).getDay()]), h('b', {}, String(fromKey(d).getDate()))),
    h('div', {}, h('div', { className: 'load' }, h('div', { className: 'pg' }, h('i', { style: `width:${Math.min(100, busyHours(items) / 8 * 100)}%` })), h('b', {}, hours(busyHours(items)))), h('small', {}, freeest(items)), items.map(chip), tasks.length ? h('ul', {}, tasks.map((t) => taskRow(t, true))) : null))))];
  const [lo, hi] = range(data.map((x) => x[1])), px = 40; let held = null;
  const drop_ = (d) => ({ ondragover: (e) => { if (held) { e.preventDefault(); e.currentTarget.classList.add('over'); } }, ondragleave: (e) => e.currentTarget.classList.remove('over'), ondrop: (e) => { e.preventDefault(); const t = held; held = null; if (t && t.day !== d) change(`Đã dời qua ${title(d)}`, () => { db.tasks.find((x) => x.id === t.id).day = d; }); else e.currentTarget.classList.remove('over'); } });
  return [h('section', { className: 'card wg' }, h('span', {}), days.map((d) => h('button', { type: 'button', className: 'hd' + (d === dayKey() ? ' td' : ''), onclick: () => go2(d, 'ngay') }, `${SHORT[fromKey(d).getDay()]}, ${dm(fromKey(d))}`)),
    h('small', {}, 'Cả ngày'), data.map(([, items]) => h('div', { className: 'ad' }, items.filter((x) => !timed(x)).map((x) => h('button', { type: 'button', className: `tag t-${x.t}${x.kind === 'off' ? ' off' : ''}`, onclick: () => openItem(x) }, x.name)))),
    h('div', { className: 'grid-h side', style: `height:${(hi - lo) / 60 * px + 8}px` }, rail(lo, hi, px)), data.map(([d, items]) => h('div', { className: 'lane ln', style: `height:${(hi - lo) / 60 * px + 8}px;--px:${px}px` }, column(d, items, lo, px, true))),
    h('small', {}, 'Việc'), data.map(([d, , tasks]) => h('div', { className: 'bin', ...drop_(d) }, tasks.map((t) => h('button', { type: 'button', className: 'tag' + (t.done ? ' off' : ''), draggable: !t.done, ondragstart: (e) => { held = t; e.dataTransfer.setData('text/plain', t.text); }, ondragend: () => { held = null; }, onclick: () => moveTask(t) }, t.text))))),
    h('div', { className: 'under2' }, h('small', {}, 'Kéo một việc sang ô khác, hoặc bấm vào việc rồi chọn ngày.'), legend(sum))];
};
const monthView = (k) => {
  const now = dayKey(), d0 = fromKey(k), first = new Date(d0.getFullYear(), d0.getMonth(), 1), start = plus(first, -((first.getDay() + 6) % 7)), n = Math.ceil(((first.getDay() + 6) % 7 + new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate()) / 7) * 7, items = plan(k);
  const cell = (d) => { const x = onDay(d), m = x.filter((y) => y.kind !== 'am'), am = x.find((y) => y.kind === 'am'), max = m.length > 3 ? 2 : 3; return h('button', { type: 'button', className: `cell${d.slice(0, 7) !== k.slice(0, 7) ? ' out' : ''}${d === now ? ' now' : ''}`, 'aria-pressed': String(d === k), 'aria-label': `${title(d)}${x.length ? ': ' + x.map((y) => y.name).join(', ') : ', trống'}`, onclick: () => go2(d) },
    h('b', {}, String(fromKey(d).getDate())), am && h('small', { className: 'am' }, am.short), h('span', { className: 'marks' }, m.slice(0, max).map((y) => h('i', { className: `m t-${y.t}${y.kind === 'off' ? ' off' : ''}` }, y.name)), m.length > 3 && h('em', {}, `+${m.length - 2}`))); };
  return [legend(), h('div', { className: 'grid calpage' }, h('section', { className: 'card cal' }, h('div', { className: 'week' }, ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => h('span', {}, x))), h('div', { className: 'days' }, [...Array(n)].map((_, i) => cell(dayKey(plus(start, i)))))),
    h('section', { className: 'card dayc' }, stk('star', 'sit'), h('h2', {}, title(k)), items.length ? items.map(chip) : h('p', { className: 'soft' }, 'Ngày này chưa có gì.'), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => go2(k, 'ngay') }, 'Mở ngày này'), h('button', { type: 'button', onclick: () => editEvent(null, k) }, 'Thêm lịch'))))];
};
const calendar = () => {
  calDay ??= dayKey(); calView ??= ['ngay', 'tuan', 'thang'].includes(pref('xem')) ? pref('xem') : 'ngay';
  const d = fromKey(calDay), w = weekOf(calDay), name = { ngay: title(calDay), tuan: `${dm(fromKey(w[0]))} tới ${dm(fromKey(w[6]))}`, thang: `Tháng ${d.getMonth() + 1}${d.getFullYear() === new Date().getFullYear() ? '' : `, ${d.getFullYear()}`}` }[calView], unit = { ngay: 'Ngày', tuan: 'Tuần', thang: 'Tháng' };
  const step = (n) => go2(calView === 'ngay' ? shift(calDay, n) : calView === 'tuan' ? shift(calDay, 7 * n) : dayKey(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  const here = calView === 'ngay' ? calDay === dayKey() : calView === 'tuan' ? w.includes(dayKey()) : calDay.slice(0, 7) === dayKey().slice(0, 7);
  return [h('div', { className: 'kh' }, h('h1', {}, name), h('div', { className: 'move' }, h('button', { type: 'button', className: 'ghost', 'aria-label': `${unit[calView]} trước`, onclick: () => step(-1) }, icon('M15 6l-6 6 6 6')), h('button', { type: 'button', className: 'ghost', disabled: here, onclick: () => go2(dayKey()) }, 'Hôm nay'), h('button', { type: 'button', className: 'ghost', 'aria-label': `${unit[calView]} sau`, onclick: () => step(1) }, icon('M9 6l6 6-6 6'))),
    segment('Cách xem', calView, Object.entries(unit), (v) => go2(calDay, v)), h('button', { type: 'button', className: 'plus-ev', onclick: () => editEvent(null) }, 'Thêm lịch')),
    h('div', { className: 'pl' }, { ngay: dayView, tuan: weekView, thang: monthView }[calView](calDay))];
};
const rateCur = () => (db.rateCur === 'AUD' ? 'AUD' : 'VND'), rateOf = (c = rateCur()) => (c === 'AUD' ? db.rateAud || 0 : db.rate), wageOf = (hrs, c = rateCur()) => (c === 'AUD' ? cent(hrs * rateOf(c)) : Math.round(hrs * rateOf(c)));
const markLesson = (s, state, sure) => {
  if (state === 'day' && !sure && Date.parse(s.start) > Date.now()) { sheet('Buổi này chưa tới mà', `${near(new Date(s.start))}, ${span(s)}`, h('p', {}, 'Ghi dạy xong thì tiền buổi này vào Thu liền. Vẫn ghi hả cô chủ?'), h('div', { className: 'btns' }, h('button', { type: 'button', onclick: closeSheet }, 'Thôi'), h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); markLesson(s, state, true); } }, 'Vẫn ghi dạy xong'))); return; }
  const text = { day: 'Đã ghi là dạy xong, tiền buổi này vào Thu', nghi: 'Đã ghi là nghỉ', '': 'Đã bỏ đánh dấu' }[state]; if (state === 'day') cheer('Dạy xong rồi, cô giáo giỏi quá!', 'pte'); change(text, () => {
  const o = db.sessions.find((x) => x.id === s.id), id = 'pte-' + o.id; o.state = state; db.spends = db.spends.filter((x) => x.id !== id);
  const pay = wageOf((new Date(o.end) - new Date(o.start)) / 36e5); if (state === 'day' && pay > 0) db.spends.push({ id, kind: 'thu', day: dayKey(new Date(o.start)), name: `Dạy PTE ${dm(new Date(o.start))}`, amount: pay, cur: rateCur(), way: wayNames()[0] });
}); };

// --- Đường đời: the same list as the countdown, with money attached
const counts_ = () => [...db.counts].sort((a, b) => ((a.date || '9999') < (b.date || '9999') ? -1 : 1));
const savedFor = (c, to = '9999') => db.spends.filter((x) => x.kind === 'danh' && x.moc === c.id && (x.cur || 'VND') === (c.cur || 'VND') && x.day < to).reduce((n, x) => n + x.amount, 0);
const mocState = (c) => {
  const have = cent((c.had || 0) + savedFor(c)), ym = dayKey().slice(0, 7), before = (c.had || 0) + savedFor(c, ym + '-01'), left = cent(Math.max(0, (c.need || 0) - have)), step = c.cur === 'AUD' ? 1 : 1000;
  if (!c.need || !c.date || c.date < dayKey()) return { have, left, month: 0, done: cent(have - before) };
  const [a, b] = [fromKey(dayKey()), fromKey(c.date)], n = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  return { have, left, month: Math.ceil(Math.max(0, c.need - before) / n / step) * step, done: cent(have - before) };
};
const inCur = (n, cur) => (cur === 'AUD' ? cash(n, 'AUD') : big(n)), cent = (n) => Math.round(n * 100) / 100, CURS = [['VND', 'Tiền Việt'], ['AUD', 'Đô Úc']];
// Two currencies are never added together: one sum for each
const sums = (l, f) => CURS.map(([c]) => [c, cent(l.filter(([d]) => (d.cur || 'VND') === c).reduce((n, x) => n + f(x), 0))]).filter(([, n]) => n);
const big = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} triệu` : vnd(n));
const curPick = (v, boxes, locked, after) => { const box = h('div', {}, choose('Loại tiền', CURS, v.cur, (x) => { v.cur = x; for (const b of boxes) b.redo(); after?.(); }), locked ? h('p', { className: 'soft' }, locked) : null); if (locked) for (const b of box.querySelectorAll('button')) b.disabled = b.getAttribute('aria-pressed') !== 'true'; return box; };
const newCur = () => (pref('tien') === 'AUD' ? 'AUD' : 'VND');
const mocForm = (c) => {
  const v = { cur: c ? c.cur || 'VND' : newCur() }, curOf = () => v.cur;
  const name = h('input', { maxLength: 80, value: c?.name || '', placeholder: 'Ví dụ: Đi chơi xa' }), date = h('input', { type: 'date', value: c?.date || '' }), need = cashBox('Cần bao nhiêu, nếu có', c?.need, '', curOf), had = cashBox('Đã có sẵn', c?.had, '', curOf), curBox = curPick(v, [need, had], c && savedFor(c) ? 'Đã có tiền để dành nên không đổi loại tiền được.' : '');
  sheet(c ? 'Sửa mốc' : 'Thêm mốc', '', h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); if (!name.value.trim()) return warn('Điền tên mốc giúp em nha.'); if (!(need.value >= 0) || !(had.value >= 0)) return warn('Số tiền này em chưa đọc được.');
    const o = { name: name.value.trim(), date: date.value, cur: v.cur, need: need.value, had: had.value }; closeSheet(); change(c ? 'Đã sửa mốc' : 'Đã thêm mốc', () => { if (c) Object.assign(db.counts.find((x) => x.id === c.id), o); else db.counts.push({ id: uid(), ...o }); });
  } }, field('Tên', name), field('Ngày, chưa biết thì bỏ trống', date), curBox, h('div', { className: 'two' }, need.box, had.box), h('div', { className: 'btns' }, h('button', {}, 'Lưu'), c && h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); change(`Đã xoá ${c.name}`, () => { db.counts = db.counts.filter((x) => x.id !== c.id); }); } }, 'Xoá mốc'))));
};
const saveForm = (c) => { const cur = c.cur || 'VND', a = cashBox('Số tiền', 0, '', () => cur); sheet(`Để dành cho ${c.name}`, `Còn thiếu ${cash(mocState(c).left, cur)}`, h('form', { className: 'edit', onsubmit: (e) => { e.preventDefault(); if (!(a.value > 0)) return warn('Điền số tiền giúp em nha.'); const n = a.value; closeSheet(); change(`Đã để dành ${cash(n, cur)}, có trong Thu chi`, () => db.spends.push({ id: uid(), kind: 'danh', day: dayKey(), name: `Để dành: ${c.name}`, amount: n, cur, way: 'Chuyển khoản', moc: c.id })); } }, a.box, h('div', { className: 'btns' }, h('button', {}, 'Ghi')))); a.input.focus(); };
const life = () => {
  const list = counts_(), now = dayKey(), st = list.map((c) => [c, mocState(c)]), parts = st.filter(([, s]) => s.month && s.left), month = sums(parts, ([, s]) => s.month), done = sums(parts, ([, s]) => s.done), rest = sums(parts, ([, s]) => Math.max(0, s.month - s.done)), say_ = (l) => l.map(([c, n]) => cash(n, c)).join(' và ') || (month.length === 1 && month[0][0] === 'AUD' ? '$0' : '0đ');
  const row = ([c, s]) => h('li', { className: 'card moc' + (c.date && c.date < now ? ' gone' : '') }, h('small', {}, !c.date ? 'Chưa có ngày' : c.date < now ? `${dm(fromKey(c.date))}, đã qua` : c.date === now ? 'Hôm nay' : `${dm(fromKey(c.date))}/${c.date.slice(0, 4)}, còn ${gap(now, c.date)} ngày`), h('h2', {}, c.name),
    c.need ? [h('div', { className: 'pg' }, h('i', { style: `width:${Math.min(100, s.have / c.need * 100)}%` })), h('p', { className: 'lr' }, h('span', {}, 'Đã có ', h('b', {}, inCur(s.have, c.cur))), h('span', {}, 'Cần ', h('b', {}, inCur(c.need, c.cur)))), h('p', {}, h('b', {}, !s.left ? 'Đủ tiền rồi!' : s.month ? `Mỗi tháng ${inCur(s.month, c.cur)} là kịp.` : `Còn thiếu ${inCur(s.left, c.cur)}.`))] : h('p', { className: 'soft' }, 'Không cần để dành riêng.'),
    h('div', { className: 'btns' }, c.need && s.left ? h('button', { type: 'button', onclick: () => saveForm(c) }, 'Để dành thêm') : null, h('button', { type: 'button', className: 'ghost', onclick: () => mocForm(c) }, c.date ? 'Sửa' : 'Chọn ngày')));
  return [h('div', { className: 'kh' }, h('h1', {}, 'Đường đời'), h('button', { type: 'button', className: 'plus-ev', onclick: () => mocForm() }, 'Thêm mốc')),
    h('div', { className: 'split2' }, h('div', { className: 'c2' }, h('section', { className: 'card hero2' }, h('div', {}, h('p', {}, `Tháng ${new Date().getMonth() + 1} nên để dành`), (month.length ? month : [['VND', 0]]).map(([c, n]) => h('p', { className: 'huge' }, cash(n, c))), h('p', {}, parts.length ? parts.map(([c, s]) => `${inCur(s.month, c.cur)} cho ${c.name}`).join(', ') + '.' : 'Chưa có mốc nào cần để dành.'), month.length ? h('p', {}, `Đã để dành ${say_(done)}, còn ${say_(rest)}.`) : null)), h('section', { className: 'card' }, h('h2', {}, 'Ghi một lần, hiện ba nơi'), h('p', {}, 'Mốc ở đây tự đếm ngược ở Nhà và hiện trong Lịch. Tiền để dành có luôn trong Tài chính.')), h('img', { className: 'scene2', src: art('duoi.jpg'), alt: theme().alt || 'Mon và Bèo ngồi ngắm hoàng hôn' })),
      h('ul', { className: 'path' }, st.filter(([c]) => !c.date || c.date >= now).map(row), st.filter(([c]) => c.date && c.date < now).map(row), !list.length && h('li', { className: 'card' }, h('p', { className: 'soft' }, 'Chưa có mốc nào. Bấm "Thêm mốc" nha.'))))];
};

// --- Nợ: a payment is an ordinary line in Thu chi that carries the debt's id, so both places always agree
const addMonths = (k, n) => { const d = fromKey(k), t = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return dayKey(new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last))); };
const paysOf = (d) => db.spends.filter((x) => x.debt === d.id).sort((a, b) => (a.day < b.day ? 1 : -1));
const debtState = (d) => {
  const paid = cent(paysOf(d).reduce((n, x) => n + x.amount, 0)), got = cent((d.before || 0) + paid), left = cent(Math.max(0, d.total - got));
  if (!left || !d.due) return { got, left, due: '', last: '', list: [] };
  if (!d.monthly) return { got, left, due: d.due, last: d.due, list: [[d.due, left]] };
  const done = Math.floor(paid / d.monthly + 1e-9), list = []; let rest = left, first = cent(d.monthly - (paid - done * d.monthly));
  for (let i = done; rest > 0 && list.length < 600; i++) { const a = Math.min(rest, first); list.push([addMonths(d.due, i), a]); rest = cent(rest - a); first = d.monthly; }
  return { got, left, due: list[0][0], last: list.at(-1)[0], list };
};
const debts = (side) => db.debts.filter((d) => d.side === side).map((d) => [d, debtState(d)]).sort((a, b) => !a[1].left - !b[1].left || ((a[1].due || '9999') < (b[1].due || '9999') ? -1 : 1));
const debtDue = (k) => db.debts.flatMap((d) => debtState(d).list.filter((x) => x[0] === k).map((x) => ({ d, n: x[1] })));
const debtSoon = () => (remind().debt < 0 ? [] : db.debts).filter((d) => d.remind !== false).map((d) => [d, debtState(d)]).filter(([, s]) => s.due && gap(dayKey(), s.due) <= remind().debt);
const debtForm = (d, side = 'tra', cur0) => {
  const paid = d ? cent(paysOf(d).reduce((n, x) => n + x.amount, 0)) : 0, shown = (d && debtState(d).due) || d?.due || '';
  // The box shows the next round; what is stored is the first one, so rounds already paid are counted back
  const firstDue = () => (!v.slow || !due.value ? due.value : d?.monthly === monthly.value && due.value === shown ? d.due : addMonths(due.value, -Math.floor(paid / monthly.value + 1e-9)));
  const v = { side: d?.side || side, slow: !!d?.monthly, remind: d?.remind !== false, cur: (d ? d.cur : cur0 || pref('tien')) === 'AUD' ? 'AUD' : 'VND' }, curOf = () => v.cur, name = h('input', { maxLength: 120, value: d?.name || '' }), total = cashBox('Số tiền', d?.total, '', curOf), before = cashBox('Đã trả trước', d?.before, '', curOf), monthly = cashBox('Mỗi tháng', d?.monthly, '', curOf), due = h('input', { type: 'date', value: shown }), note = h('input', { maxLength: 400, value: d?.note || '', placeholder: 'Lãi, số hợp đồng, chuyển khoản cho ai' });
  const nameBox = field('Nợ ai, nợ gì', name), dueBox = field('Hạn trả, không hẹn thì bỏ trống', due), say = h('p', {}), slow = toggle('Trả dần mỗi tháng', 'Tắt thì trả một lần', v.slow, (x) => { v.slow = x; look(); });
  const look = () => {
    const me = v.side === 'tra'; $('label', nameBox).textContent = me ? 'Nợ ai, nợ gì' : 'Ai nợ, nợ gì'; name.placeholder = me ? 'Ví dụ: Laptop trả góp' : 'Ví dụ: Khách làm poster'; $('label', before.box).textContent = me ? 'Đã trả trước' : 'Đã nhận trước'; monthly.box.hidden = !v.slow;
    $('label', dueBox).textContent = v.slow ? 'Kỳ tới vào ngày' : me ? 'Hạn trả, không hẹn thì bỏ trống' : 'Ngày hẹn, không hẹn thì bỏ trống';
    const left = cent(total.value - before.value - paid), n = v.slow && monthly.value > 0 && left > 0 ? Math.ceil(left / monthly.value - 1e-9) : 0; say.textContent = n && due.value ? `Còn ${inCur(left, v.cur)}, ${n} lần là hết, lần cuối ${addMonths(due.value, n - 1).split('-').reverse().map(Number).join('/')}.` : '';
  };
  const curBox = h('div', {}, choose('Loại tiền', CURS, v.cur, (x) => { v.cur = x; for (const b of [total, before, monthly]) b.redo(); look(); }), paid ? h('p', { className: 'soft' }, 'Đã có lần trả nên không đổi loại tiền được.') : null); if (paid) for (const b of curBox.querySelectorAll('button')) b.disabled = b.getAttribute('aria-pressed') !== 'true';
  sheet(d ? 'Sửa khoản nợ' : 'Ghi nợ', '', h('form', { className: 'edit', oninput: () => look(), onsubmit: (e) => {
    e.preventDefault(); if (!name.value.trim()) return warn('Điền tên khoản nợ giúp em nha.'); if (!(total.value > 0)) return warn('Điền số tiền giúp em nha.'); if (!(before.value >= 0) || before.value > total.value) return warn('Số đã trả trước chưa đúng.'); if (total.value < before.value + paid) return warn(`Khoản này đã ghi trả ${inCur(cent(before.value + paid), v.cur)}, tổng nợ không nhỏ hơn được.`); if (v.slow && !(monthly.value > 0)) return warn('Điền số tiền mỗi tháng nha.'); if (v.slow && !due.value) return warn('Chọn ngày của kỳ tới nha.');
    const o = { side: v.side, cur: v.cur, name: name.value.trim(), total: total.value, before: before.value, monthly: v.slow ? monthly.value : 0, due: firstDue(), remind: v.remind, note: note.value.trim() }; closeSheet(); change(d ? 'Đã sửa' : 'Đã ghi nợ', () => { if (d) Object.assign(db.debts.find((x) => x.id === d.id), o); else db.debts.push({ id: uid(), ...o }); });
  } }, choose('Loại nợ', [['tra', 'Mình nợ'], ['nhan', 'Người ta nợ mình']], v.side, (x) => { v.side = x; look(); }), nameBox, curBox, h('div', { className: 'two' }, total.box, before.box), slow, monthly.box, dueBox, say, toggle('Nhắc trước hạn', 'Trước 3 ngày, hiện ở Nhà', v.remind, (x) => { v.remind = x; }), field('Ghi chú', note),
    h('div', { className: 'btns' }, h('button', {}, 'Lưu'), d && h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); change(`Đã xoá ${d.name}`, () => { db.debts = db.debts.filter((x) => x.id !== d.id); }); } }, 'Xoá khoản nợ'))));
  look();
};
const payForm = (d) => {
  const s = debtState(d), me = d.side === 'tra', cur = d.cur === 'AUD' ? 'AUD' : 'VND', now = s.list[0]?.[1] || s.left, a = cashBox('Số tiền', now, '', () => cur), day = h('input', { type: 'date', value: dayKey() });
  sheet(d.name, `Còn ${cash(s.left, cur)}${s.due ? `, hạn ${dm(fromKey(s.due))}` : ''}`, h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const n = a.value; if (!(n > 0)) return warn('Điền số tiền giúp em nha.'); if (n > s.left) return warn(`Khoản này chỉ còn ${cash(s.left, cur)} thôi nha.`); if (!day.value) return warn('Chọn ngày giúp em nha.');
    closeSheet(); change(`${me ? 'Đã trả' : 'Đã nhận'} ${cash(n, cur)}, còn ${inCur(cent(s.left - n), cur)}`, () => db.spends.push({ id: uid(), kind: me ? 'chi' : 'thu', day: day.value, name: `${me ? 'Trả nợ' : 'Nhận lại'}: ${d.name}`, amount: n, cur, way: 'Chuyển khoản', debt: d.id, ...(me ? { cat: 'Trả nợ' } : {}) }));
  } }, now < s.left && h('div', { className: 'two' }, [[`Kỳ này, ${inCur(now, cur)}`, now], [`${me ? 'Trả' : 'Nhận'} hết ${inCur(s.left, cur)}`, s.left]].map(([t, n]) => h('button', { type: 'button', className: 'ghost', onclick: () => { a.input.value = cur === 'AUD' ? String(n) : n.toLocaleString('vi-VN'); a.redo(); } }, t))), h('div', { className: 'two' }, a.box, field(me ? 'Ngày trả' : 'Ngày nhận', day)), h('p', { className: 'soft' }, `Ít hay nhiều hơn thì sửa số này. Ghi xong tự vào ${me ? 'Chi' : 'Thu'}.`), h('div', { className: 'btns' }, h('button', {}, me ? 'Ghi đã trả' : 'Ghi đã nhận'))));
};
const debtLog = (d) => { const me = d.side === 'tra', w = me ? 'trả' : 'nhận'; sheet(d.name, `Các lần đã ${w}`, h('ul', {}, paysOf(d).map((x) => h('li', { className: 'row' }, h('span', {}, h('b', {}, cash(x.amount, d.cur || 'VND')), h('small', {}, dm(fromKey(x.day)) + '/' + x.day.slice(0, 4))), h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); change(`Đã xoá lần ${w} ${cash(x.amount, d.cur || 'VND')}`, () => { db.spends = db.spends.filter((y) => y.id !== x.id); }); } }, 'Xoá'))), d.before ? h('li', { className: 'row' }, h('span', {}, h('b', {}, cash(d.before, d.cur || 'VND')), h('small', {}, `Đã ${w} trước khi ghi vào app`))) : null, !paysOf(d).length && !d.before && h('li', { className: 'row soft' }, `Chưa ${w} lần nào.`)), d.note && h('p', {}, d.note), h('p', { className: 'soft' }, 'Xoá một lần ở đây thì khoản đó trong Thu chi cũng mất theo.')); };
const debtPage = () => {
  const a = debts('tra'), b = debts('nhan'), end = dayKey(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)), text = (l, f) => l.map(([c, n]) => f(n, c)).join(' và ') || '0đ', left = ([, s]) => s.left, now = sums(a, ([, s]) => s.list.filter((x) => x[0] <= end).reduce((m, x) => m + x[1], 0));
  const card = ([d, s]) => { const me = d.side === 'tra', w = me ? 'trả' : 'nhận', lateBy = s.due && s.due < dayKey() ? gap(s.due, dayKey()) : 0; return h('section', { className: 'card debt' + (s.left ? '' : ' gone') }, h('div', { className: 'lr' }, h('button', { type: 'button', className: 'lk', onclick: () => debtLog(d) }, h('b', {}, d.name)), h('small', { className: lateBy ? 'late' : '' }, !s.left ? 'Xong' : lateBy ? `Trễ ${lateBy} ngày` : s.due ? `${me ? 'Hạn' : 'Hẹn'} ${dm(fromKey(s.due))}` : 'Không hẹn')), h('div', { className: 'pg' }, h('i', { style: `width:${Math.min(100, s.got / d.total * 100)}%` })),
    h('p', { className: 'lr' }, h('span', {}, `Đã ${w} `, h('b', {}, inCur(s.got, d.cur))), h('span', {}, 'Còn ', h('b', {}, inCur(s.left, d.cur)))), s.left ? h('p', {}, d.monthly ? `Mỗi tháng ${inCur(d.monthly, d.cur)}, tới tháng ${+s.last.slice(5, 7)}/${s.last.slice(0, 4)} là hết.` : s.due ? `${me ? 'Trả' : 'Nhận'} một lần.` : 'Không hẹn nên không nhắc.') : null, h('div', { className: 'btns' }, s.left ? h('button', { type: 'button', onclick: () => payForm(d) }, me ? 'Trả nợ' : 'Đã nhận tiền') : null, h('button', { type: 'button', className: 'ghost', onclick: () => debtForm(d) }, 'Sửa'))); };
  return [h('div', { className: 'debts' }, h('div', { className: 'c2' }, h('section', { className: 'card hero2' }, h('div', {}, h('p', {}, `Tháng ${new Date().getMonth() + 1} phải trả`), (now.length ? now : [['VND', 0]]).map(([c, n]) => h('p', { className: 'huge' }, cash(n, c))), h('p', {}, `Tổng còn nợ ${text(sums(a, left), cash)}`)), stk('wish')), h('section', { className: 'card' }, h('h2', {}, 'Trả xong là tự ghi'), h('p', {}, 'Tiền trả vào Chi, tiền nhận vào Thu. Hạn nợ tự hiện trong Lịch. Bấm vào tên để xem từng lần.'))),
    [['Mình nợ ai', a], ['Ai nợ mình', b]].map(([t, l]) => h('div', { className: 'c2' }, h('div', { className: 'lr hd2' }, h('h2', {}, t), h('b', {}, text(sums(l, left), inCur))), l.length ? l.map(card) : h('p', { className: 'card soft' }, 'Chưa có khoản nào.'))))];
};
const debtMini = (cur) => h('div', { className: 'mini-no' }, [['tra', 'Mình nợ ai', 'Mình chưa nợ ai.'], ['nhan', 'Ai nợ mình', 'Chưa ai nợ mình.']].map(([side, t, none]) => {
  const l = debts(side).filter(([d, s]) => s.left && (d.cur || 'VND') === cur), sum = cent(l.reduce((n, [, s]) => n + s.left, 0));
  return h('section', { className: 'card' }, h('div', { className: 'lr' }, h('h2', {}, t), h('b', {}, inCur(sum, cur))), h('ul', {}, l.length ? l.slice(0, 4).map(([d, s]) => h('li', { className: 'row' }, h('span', {}, h('b', {}, d.name), h('small', {}, `Còn ${inCur(s.left, cur)}, ${!s.due ? 'không hẹn' : s.due < dayKey() ? `trễ ${gap(s.due, dayKey())} ngày` : `${side === 'tra' ? 'hạn' : 'hẹn'} ${dm(fromKey(s.due))}`}`)), h('button', { type: 'button', className: 'ghost', onclick: () => payForm(d) }, side === 'tra' ? 'Trả' : 'Đã nhận'))) : h('li', { className: 'row soft' }, none)),
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => debtForm(null, side, cur) }, 'Ghi nợ'), l.length ? h('button', { type: 'button', className: 'quiet', onclick: () => { moneyTab = 'no'; draw(); } }, 'Xem hết') : null)); }));
const dueNote = () => { const l = debtSoon(); return l.length ? h('section', { className: 'card due' }, h('h2', {}, 'Nhắc tiền'), h('ul', {}, l.map(([d, s]) => h('li', { className: 'row' }, h('span', {}, h('b', {}, d.name), h('small', {}, `${d.side === 'tra' ? 'Phải trả' : 'Sẽ nhận'} ${inCur(s.list[0][1], d.cur)}, ${gap(dayKey(), s.due) < 0 ? `trễ ${-gap(dayKey(), s.due)} ngày` : gap(dayKey(), s.due) ? `còn ${gap(dayKey(), s.due)} ngày` : 'hôm nay'}`)), h('button', { type: 'button', className: 'ghost', onclick: () => { moneyTab = 'no'; go('tien'); } }, 'Xem'))))) : null; };
const finance = () => {
  const tab = segment('Trang', moneyTab, [['chi', 'Thu chi'], ['no', 'Nợ'], ['muon', 'Muốn mua']], (v) => { moneyTab = v; cashEdit = null; draw(); });
  const head = h('div', { className: 'kh' }, h('h1', {}, 'Tài chính'), tab, moneyTab === 'no' && h('button', { type: 'button', className: 'plus-ev', onclick: () => debtForm() }, 'Ghi nợ'));
  return [head, ...(moneyTab === 'no' ? debtPage() : money())];
};

// --- Tử vi: the numbers and the lunar date are worked out here, only the sentences are written ahead
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'], CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'], rad = Math.PI / 180, fl = Math.floor;
const jdn = (k) => Math.round(Date.UTC(...k.split('-').map((x, i) => +x - (i === 1))) / 864e5) + 2440588;
const moonAt = (n) => { // day of new moon number n, in Vietnam
  const T = n / 1236.85, M = (359.2242 + 29.10535608 * n - 3.33e-5 * T * T) * rad, P = (306.0253 + 385.81691806 * n + .0107306 * T * T) * rad, F = (21.2964 + 390.67050646 * n - .0016528 * T * T) * rad;
  const c = (.1734 - .000393 * T) * Math.sin(M) + .0021 * Math.sin(2 * M) - .4068 * Math.sin(P) + .0161 * Math.sin(2 * P) - .0004 * Math.sin(3 * P) + .0104 * Math.sin(2 * F) - .0051 * Math.sin(M + P) - .0074 * Math.sin(M - P) + .0004 * Math.sin(2 * F + M) - .0004 * Math.sin(2 * F - M) - .0006 * Math.sin(2 * F + P) + .001 * Math.sin(2 * F - P) + .0005 * Math.sin(2 * P + M);
  return fl(2415020.75933 + 29.53058868 * n + .0001178 * T * T + .00033 * Math.sin((166.56 + 132.87 * T) * rad) + c - (-.000278 + .000265 * T + .000262 * T * T) + .5 + 7 / 24);
};
const sunSign = (j) => { const T = (j - .5 - 7 / 24 - 2451545) / 36525, M = (357.5291 + 35999.0503 * T) * rad, L = 280.46645 + 36000.76983 * T + (1.9146 - .004817 * T) * Math.sin(M) + .019993 * Math.sin(2 * M) + .00029 * Math.sin(3 * M); return fl((((L % 360) + 360) % 360) / 30); };
const month11 = (y) => { const n = fl((jdn(`${y}-12-31`) - 2415021) / 29.530588853); const a = moonAt(n); return sunSign(a) >= 9 ? moonAt(n - 1) : a; };
const lunarMemo = new Map();
const lunar = (k) => {
  if (lunarMemo.has(k)) return lunarMemo.get(k);
  const j = jdn(k), y = +k.slice(0, 4), n = fl((j - 2415021.076998695) / 29.530588853); let start = moonAt(n + 1); if (start > j) start = moonAt(n);
  let a = month11(y), b, ly; if (a >= start) { ly = y; b = a; a = month11(y - 1); } else { ly = y + 1; b = month11(y + 1); }
  const diff = fl((start - a) / 29); let m = diff + 11, leap = false;
  if (b - a > 365) { const k0 = fl((a - 2415021.076998695) / 29.530588853 + .5); let i = 1, last = -1, arc = sunSign(moonAt(k0 + 1)); do { last = arc; i++; arc = sunSign(moonAt(k0 + i)); } while (arc !== last && i < 14); const at = i - 1; if (diff >= at) { m = diff + 10; if (diff === at) leap = true; } }
  if (m > 12) m -= 12; if (m >= 11 && diff < 4) ly--;
  const out = { d: j - start + 1, m, y: ly, leap, day: `${CAN[(j + 9) % 10]} ${CHI[(j + 1) % 12]}`, year: `${CAN[(ly + 6) % 10]} ${CHI[(ly + 8) % 12]}`, chi: (j + 1) % 12 }; lunarMemo.set(k, out); return out;
};
const moonMonth = (m, leap) => (m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m)) + (leap ? ' nhuận' : '');
const GOOD = [[0, 1, 3, 6, 8, 9], [2, 3, 5, 8, 10, 11], [0, 1, 4, 5, 7, 10], [0, 2, 3, 6, 7, 9], [2, 4, 5, 8, 9, 11], [1, 4, 6, 7, 10, 11]];
const goodHours = (k) => { const out = []; for (const c of GOOD[lunar(k).chi % 6]) { const a = c * 2 - 1; if (a < 5) continue; const l = out.at(-1); if (l && l[1] === a) l[1] = a + 2; else out.push([a, a + 2]); } return out; };
const oneDigit = (n) => { while (n > 9) n = String(n).split('').reduce((a, b) => a + +b, 0); return n; }, digits = (s) => s.replace(/\D/g, '').split('').reduce((a, b) => a + +b, 0);
const WHO = ['', 'Thích tự đứng mũi, quyết nhanh, có ý riêng.', 'Tinh ý, biết lắng nghe, giỏi làm chung.', 'Nói năng có duyên, sáng tạo, thích cái đẹp.', 'Chắc chắn, ngăn nắp, đáng tin.', 'Ham khám phá, linh hoạt, sợ gò bó.', 'Ấm áp, có trách nhiệm, hay lo cho người khác.', 'Thích đào sâu, suy nghĩ kỹ, cần khoảng riêng.', 'Có tham vọng, giỏi xoay xở tiền bạc và công việc.', 'Rộng lòng, nhiều ý tưởng, thích giúp người khác.'];
const DO = ['', 'Bắt đầu việc mới, tự mình quyết.', 'Chậm lại, lắng nghe, làm cùng người khác.', 'Nói ra, viết ra, làm việc cần sáng tạo.', 'Dọn dẹp, sắp xếp, làm cho xong việc đang dở.', 'Đổi gió, thử cách khác, gặp người mới.', 'Dành cho nhà cửa và người thân.', 'Học sâu hơn, nghỉ ngơi, bớt ôm việc.', 'Để ý tiền bạc và kết quả công việc.', 'Kết cho xong, buông bớt, chia sẻ với người khác.'];
const SIGNS = [[120, 'Bảo Bình'], [219, 'Song Ngư'], [321, 'Bạch Dương'], [420, 'Kim Ngưu'], [521, 'Song Tử'], [622, 'Cự Giải'], [723, 'Sư Tử'], [823, 'Xử Nữ'], [923, 'Thiên Bình'], [1024, 'Bọ Cạp'], [1123, 'Nhân Mã'], [1222, 'Ma Kết']];
const signOf = (b) => { const n = +b.slice(5).replace('-', ''); return (SIGNS.filter((x) => x[0] <= n).at(-1) || SIGNS.at(-1))[1]; };
let starTab = 'ngay', starDay = null;
const birthForm = () => { const i = h('input', { type: 'date', value: db.birth || '', max: dayKey() }); sheet('Ngày sinh', 'Để tính thần số, con giáp và cung', h('form', { className: 'edit', onsubmit: (e) => { e.preventDefault(); if (!i.value) return warn('Chọn ngày giúp em nha.'); const v = i.value; closeSheet(); change('Đã lưu ngày sinh', () => { db.birth = v; }); } }, field('Ngày dương lịch', i), h('div', { className: 'btns' }, h('button', {}, 'Lưu')))); };
const readStars = (raw) => { // JSON, or one line a day: 2027-01-02 | con giáp | cung | lá số
  const out = {}; try { for (const [k, v] of Object.entries(JSON.parse(raw))) if (/^\d{4}-\d\d-\d\d$/.test(k) && v) out[k] = { cg: String(v.cg || ''), cung: String(v.cung || ''), ls: String(v.ls || '') }; return out; } catch {}
  for (const l of raw.split('\n')) { const p = l.split('|').map((x) => x.trim()); if (/^\d{4}-\d\d-\d\d$/.test(p[0]) && p.length >= 4) out[p[0]] = { cg: p[1], cung: p[2], ls: p[3] }; } return out;
};
const starPaste = () => {
  const t = h('textarea', { rows: 6, placeholder: '2027-01-02 | câu con giáp | câu cung | câu lá số' }), b = db.birth, from = Object.keys(db.stars).sort().at(-1), ask_ = `Viết tử vi cho 30 ngày, bắt đầu từ ${from && from >= dayKey() ? shift(from, 1) : dayKey()}.${b ? ` Người tuổi ${lunar(b).year.split(' ')[1]}, cung ${signOf(b)}, sinh ngày ${b.split('-').reverse().join('/')}.` : ''} Mỗi ngày đúng một dòng theo mẫu: năm-tháng-ngày | câu con giáp | câu cung | câu lá số. Mỗi câu dưới 20 từ, tiếng Việt dễ thương, không doạ nạt. Không viết gì thêm ngoài các dòng đó.`, said = h('p', { className: 'soft', role: 'status' });
  sheet('Dán đợt tử vi mới', 'Nhờ Claude viết, rồi dán kết quả vào đây', h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: async () => { try { await navigator.clipboard.writeText(ask_); said.textContent = 'Chép rồi. Dán vào một chat Claude nha.'; } catch { t.value = ask_; t.select(); said.textContent = 'Máy không cho tự chép. Chép tay phần chữ trong khung nha.'; } } }, 'Chép lời nhờ')), said, field('Kết quả', t), h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { const got = readStars(t.value), n = Object.keys(got).length; if (!n) return warn('Em chưa đọc được dòng nào. Mỗi ngày một dòng theo mẫu nha.'); closeSheet(); change(`Đã thêm tử vi ${n} ngày`, () => { Object.assign(db.stars, got); }); } }, 'Lưu')));
};
const stars = () => {
  starDay ??= dayKey(); const k = starDay, b = db.birth, am = lunar(k), s = db.stars[k], last = Object.keys(db.stars).sort().at(-1), here = k === dayKey(), y = k.slice(0, 4), yr = b && oneDigit(digits(b.slice(5)) + digits(y)), mo = b && oneDigit(yr + +k.slice(5, 7)), dy = b && oneDigit(mo + +k.slice(8));
  const nav = h('div', { className: 'move' }, h('button', { type: 'button', className: 'ghost', 'aria-label': 'Ngày trước', onclick: () => { starDay = shift(k, -1); draw(); } }, icon('M15 6l-6 6 6 6')), h('button', { type: 'button', className: 'ghost', disabled: here, onclick: () => { starDay = dayKey(); draw(); } }, 'Hôm nay'), h('button', { type: 'button', className: 'ghost', 'aria-label': 'Ngày sau', onclick: () => { starDay = shift(k, 1); draw(); } }, icon('M9 6l6 6-6 6')));
  const num = (n, a, t) => h('li', { className: 'row num2' }, h('i', {}, String(n)), h('span', {}, h('b', {}, a), h('small', {}, t))), kv = (a, c) => h('li', { className: 'row' }, h('span', {}, a), h('b', {}, c)), noB = () => h('section', { className: 'card' }, h('h2', {}, 'Chưa có ngày sinh'), h('p', { className: 'soft' }, 'Nhập một lần là em tự tính mỗi ngày.'), h('div', { className: 'btns' }, h('button', { type: 'button', onclick: birthForm }, 'Nhập ngày sinh')));
  const pages = {
    ngay: () => [h('section', { className: 'card' }, h('div', { className: 'lr' }, h('h2', {}, 'Ba câu cho ngày này'), pic({ 'mon-beo': 'i10', 'hien-nha': 'i30' }[themeId()], 'moonp')), s ? h('ul', {}, [[b ? `Con giáp, tuổi ${lunar(b).year.split(' ')[1]}` : 'Con giáp', s.cg], [b ? `Cung ${signOf(b)}` : 'Cung', s.cung], ['Lá số', s.ls]].filter((x) => x[1]).map(([a, t]) => h('li', { className: 'row' }, h('span', {}, h('b', {}, a), h('br'), t)))) : h('p', { className: 'soft' }, 'Ngày này chưa có câu nào viết sẵn.'), h('div', { className: 'lr foot2' }, h('span', {}, h('b', {}, last && last >= dayKey() ? `Viết sẵn tới ${dm(fromKey(last))}` : 'Hết câu viết sẵn rồi'), h('br'), h('small', {}, 'Hết thì dán đợt mới')), h('button', { type: 'button', className: 'ghost', onclick: starPaste }, 'Dán đợt mới')))],
    so: () => (b ? [h('section', { className: 'card hero2' }, h('div', {}, h('p', {}, 'Số chủ đạo'), h('p', { className: 'huge' }, String(oneDigit(digits(b)))), h('p', {}, WHO[oneDigit(digits(b))])), stk('done')), h('section', { className: 'card' }, h('h2', {}, 'Con số theo ngày'), h('ul', {}, num(dy, `${here ? 'Hôm nay' : 'Ngày'}, ${dm(fromKey(k))}`, DO[dy]), num(mo, `Tháng ${+k.slice(5, 7)}`, DO[mo]), num(yr, `Năm ${y}`, DO[yr]))),
      h('section', { className: 'card' }, h('h2', {}, 'Cách tính'), h('p', {}, 'Cộng hết các số trong ngày sinh, cộng tiếp tới khi còn một số.'), h('p', { className: 'sumline' }, `${b.split('-').reverse().join('').split('').join(' + ')} = ${digits(b)}${digits(b) > 9 ? `, còn ${oneDigit(digits(b))}` : ''}`), h('div', { className: 'lr' }, h('span', {}, h('b', {}, 'Ngày sinh'), h('br'), b.split('-').reverse().join('/')), h('button', { type: 'button', className: 'ghost', onclick: birthForm }, 'Đổi')))] : [noB()]),
    am: () => [h('section', { className: 'card hero2' }, h('div', {}, h('p', {}, 'Âm lịch'), h('p', { className: 'huge' }, `${am.d} tháng ${moonMonth(am.m)}${am.leap ? ' nhuận' : ''}`), h('p', {}, `Ngày ${am.day}, năm ${am.year}`)), pic({ 'mon-beo': 'i10', 'hien-nha': 'i30' }[themeId()], 'stk')), h('section', { className: 'card' }, h('h2', {}, 'Giờ tốt trong ngày'), h('ul', {}, goodHours(k).map(([a, c]) => kv(a < 11 ? 'Sáng' : a < 13 ? 'Trưa' : a < 17 ? 'Chiều' : 'Tối', `${a}:00 – ${c}:00`)))),
      h('section', { className: 'card' }, h('h2', {}, 'Sắp tới'), h('ul', {}, moons(k).map(([d, t]) => kv(t, title(d)))), toggle('Hiện trong Lịch', 'Mùng 1 và Rằm', db.moon !== false, (x) => { db.moon = x; save(); }))],
  };
  const col = (t, p) => h('div', { className: 'c2' }, h('h2', {}, t), p());
  return [h('div', { className: 'kh' }, h('h1', {}, 'Tử vi'), (wide.matches || starTab !== 'so') && nav, !wide.matches && segment('Trang', starTab, [['ngay', 'Tử vi ngày'], ['so', 'Thần số'], ['am', 'Lịch âm']], (v) => { starTab = v; draw(); })), (wide.matches || starTab !== 'so') && h('p', { className: 'sum' }, title(k)),
    wide.matches ? h('div', { className: 'debts' }, col('Tử vi ngày', pages.ngay), col('Thần số', pages.so), col('Lịch âm', pages.am)) : h('div', { className: 'c2' }, pages[starTab]()), h('p', { className: 'soft mid' }, 'Đọc cho vui, quyết định là ở cô chủ.')];
};
const moons = (k) => { const out = []; for (let i = 1; i < 70 && out.length < 3; i++) { const d = shift(k, i), a = lunar(d); if (a.d === 1 || a.d === 15) out.push([d, a.d === 15 ? `Rằm tháng ${moonMonth(a.m, a.leap)}` : a.m === 1 && !a.leap ? 'Mùng 1 Tết' : `Mùng 1 tháng ${moonMonth(a.m, a.leap)}`]); } return out; };
// --- Giờ ở trường: hạn nộp ghi theo giờ Melbourne, máy tự đổi qua giờ đang dùng
const SCHOOL = 'Australia/Melbourne';
const ZONES = { may: ['Máy này'], mel: ['Melbourne', SCHOOL], vn: ['Việt Nam', 'Asia/Ho_Chi_Minh'] };
const clocks = {};
const zoneGap = (t, zone = SCHOOL) => { const f = (clocks[zone] ||= new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })), p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 6e4) * 6e4; };
const inZone = (day, time, z) => { if (z === 'may') return iso(day, time); const zone = ZONES[z][1], u = Date.parse(`${day}T${time}:00Z`), t = u - zoneGap(u, zone); return new Date(u - zoneGap(t, zone)).toISOString(); };
const atZone = (when, z) => { const t = +new Date(when); return new Date(t + zoneGap(t, ZONES[z][1])).toISOString().slice(0, 16).split('T'); };
const fromSchool = (day, time) => inZone(day, time, 'mel'), atSchool = (due) => atZone(due, 'mel');
// The same moment in the other city, or nothing when this device already shows both
const otherTime = (when) => { const d = new Date(when), k = dayKey(d), me = hm(d).padStart(5, '0'); for (const z of ['mel', 'vn']) { const [a, b] = atZone(d, z); if (b !== me || a !== k) return `${b} ở ${ZONES[z][0]}${a !== k ? `, ${title(a)}` : ''}`; } return ''; };

// --- Đi học: môn, bài có % điểm, brainstorm, file
const WORK = [['', 'Chưa làm'], ['dang', 'Đang làm'], ['nop', 'Đã nộp']];
const num = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const exact = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2, useGrouping: false });   // in a box she can edit, nothing is rounded away
const subOf = (id) => db.subs.find((x) => x.id === id), worksOf = (id) => db.works.filter((x) => x.sub === id);
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const byDue = (a, b) => ((a.due || '9999') < (b.due || '9999') ? -1 : 1);
const openWorks = () => db.works.filter((w) => w.state !== 'nop' && w.score == null).sort(byDue);
const isLate = (w) => w.due && w.state !== 'nop' && w.score == null && Date.parse(w.due) < Date.now();
const inDays = (k) => { const n = gap(dayKey(), k); return n < 0 ? `trễ ${-n} ngày` : n ? `còn ${n} ngày` : 'hôm nay'; };
const dueLine = (w) => {
  if (!w.due) return 'Chưa có hạn';
  const d = new Date(w.due), k = dayKey(d), n = gap(dayKey(), k), [sd, st] = atSchool(w.due);
  return `${title(k)}, ${hm(d)}${st !== hm(d).padStart(5, '0') ? ` (${st} ở Melbourne${sd !== k ? `, ${dm(fromKey(sd))}` : ''})` : ''}${w.state === 'nop' || w.score != null ? '' : isLate(w) ? `, ${n < 0 ? `trễ ${-n} ngày` : 'trễ rồi'}` : `, ${inDays(k)}`}`;
};
const readScore = (raw) => { const s = raw.trim().replace(/%/g, '').replace(/,/g, '.'); if (!s) return null; const m = s.match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?$/); const n = m ? (m[2] ? +m[1] / +m[2] * 100 : +m[1]) : NaN; return n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : NaN; };
const grade = (s, ws = worksOf(s.id)) => {
  const all = ws.reduce((n, w) => n + w.weight, 0), done = ws.filter((w) => w.score != null), gw = done.reduce((n, w) => n + w.weight, 0), got = done.reduce((n, w) => n + w.weight * w.score / 100, 0), rest = Math.max(0, 100 - gw), goal = s.goal ?? 50;
  return { ws, all, gw, got, rest, goal, avg: gw ? got / gw * 100 : null, need: rest ? (goal - got) / rest * 100 : null };
};
const needText = (g) => (g.all > 100.01 ? `Tổng % đang là ${num(g.all)}%, dư ${num(g.all - 100)}%. Coi lại giúp em nha.` : g.got >= g.goal - 1e-9 ? `Đủ mục tiêu ${num(g.goal)} điểm rồi!` : !g.rest ? `Chưa tới mục tiêu ${num(g.goal)} điểm.` : g.need > 100 ? `Mục tiêu ${num(g.goal)} điểm không kịp nữa, tối đa được ${num(g.got + g.rest)}.` : `Muốn ${num(g.goal)} điểm, phần còn lại cần trung bình ${num(Math.ceil(g.need * 10) / 10)}%.`);
let studyTab = 'diem', ideaSub = '', workTab = 'graphic';
const statePick = (o, list, label, set) => h('select', { className: 'st', 'aria-label': label, onchange: (e) => set(e.target.value) }, list.map(([v, t]) => h('option', { value: v, selected: (o.state || '') === v }, t)));
const setWork = (w, v) => { if (v === 'nop') cheer(`Nộp ${w.name} rồi, giỏi quá trời!`, 'done'); return change(`${w.name}: ${WORK.find((x) => x[0] === v)[1].toLowerCase()}`, () => { db.works.find((x) => x.id === w.id).state = v; }); };
const linkRow = (f, sub, off) => h('li', { className: 'row' }, h('span', {}, h('b', {}, f.name), sub && h('small', {}, sub)), h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, 'Mở'), off && h('button', { type: 'button', className: 'quiet x', 'aria-label': `Gỡ ${f.name}`, onclick: off }, '×'));
const unlink = (list, id, f) => () => { closeSheet(); change(`Đã gỡ ${f.name}`, () => { const o = db[list].find((x) => x.id === id); o.files = o.files.filter((x) => x.id !== f.id); }); };
// One form for every "add a file", the owner is a subject, an assignment or a job
const linkForm = (owners, now) => {
  const name = h('input', { maxLength: 80, placeholder: 'Ví dụ: Brief bài 2' }), url = h('input', { inputMode: 'url', autocomplete: 'off', placeholder: 'https://…' }), who = h('select', {}, owners.map(([v, t]) => h('option', { value: v, selected: v === now }, t)));
  sheet('Thêm file', '', h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const u = cleanUrl(url.value); if (!u) return warn('Link phải bắt đầu bằng https:// nha.'); const [list, id] = who.value.split(':'), f = { id: uid(), name: name.value.trim() || new URL(u).hostname.replace('www.', ''), url: u }; closeSheet();
    change(`Đã thêm ${f.name}`, () => { const o = db[list].find((x) => x.id === id); o.files = [...(o.files || []), f]; });
  } }, field('Tên file', name), field('Dán link Google Drive', url), field('Để ở đâu', who), h('div', { className: 'btns' }, h('button', {}, 'Lưu'))));
};
const subForm = (s) => {
  const name = h('input', { maxLength: 80, value: s?.name || '', placeholder: 'Ví dụ: Typography' }), goal = h('input', { type: 'number', inputMode: 'decimal', min: 0, max: 100, step: 'any', value: s ? s.goal ?? 50 : 50 });
  sheet(s ? 'Sửa môn' : 'Thêm môn', '', h('form', { className: 'edit', noValidate: true, onsubmit: (e) => {
    e.preventDefault(); const n = name.value.trim(), g = +goal.value; if (!n) return warn('Điền tên môn giúp em nha.'); if (goal.value === '' || !(g >= 0 && g <= 100)) return warn('Điểm muốn đạt từ 0 tới 100 nha.'); if (db.subs.some((x) => x.id !== s?.id && sameName(x.name, n))) return warn('Có môn tên này rồi.');
    closeSheet(); change(s ? 'Đã sửa môn' : `Đã thêm ${n}`, () => { if (s) { for (const x of db.events) if (x.kind === 'hoc' && sameName(x.name, s.name)) x.name = n; Object.assign(db.subs.find((x) => x.id === s.id), { name: n, goal: g }); } else db.subs.push({ id: uid(), name: n, goal: g, files: [] }); });
  } }, field('Tên môn', name), field('Muốn đạt mấy điểm trên 100', goal), h('p', { className: 'soft' }, 'Đặt tên giống lịch học thì giờ học và file từng buổi tự vào đây.'), h('div', { className: 'btns' }, h('button', {}, 'Lưu'), s && h('button', { type: 'button', className: 'quiet', onclick: () => {
    const n = worksOf(s.id).length; closeSheet(); change(`Đã xoá ${s.name}${n ? ` và ${n} bài` : ''}`, () => { db.subs = db.subs.filter((x) => x.id !== s.id); { const gone = new Set(worksOf(s.id).map((x) => `works:${x.id}`)); db.tasks = db.tasks.filter((x) => !gone.has(x.of) || x.done); } db.works = db.works.filter((x) => x.sub !== s.id); for (const x of db.ideas) if (x.sub === s.id) x.sub = ''; });
  } }, 'Xoá môn'))));
};
const workForm = (w, sub) => {
  if (!db.subs.length) return subForm();
  const [d0, t0] = w?.due ? atSchool(w.due) : ['', '23:59'], local = w?.due ? new Date(w.due) : null, v = { mel: w?.mel !== false, state: w?.state || '' };
  const name = h('input', { maxLength: 120, value: w?.name || '', placeholder: 'Ví dụ: Bài 2, poster' }), who = h('select', {}, db.subs.map((s) => h('option', { value: s.id, selected: s.id === (w?.sub || sub) }, s.name))), weight = h('input', { type: 'number', inputMode: 'decimal', min: 0, max: 100, step: 'any', value: w?.weight ?? '', placeholder: '40' }), score = h('input', { autocomplete: 'off', value: w?.score != null ? exact(w.score) : '', placeholder: '32/40 hoặc 80' });
  const day = h('input', { type: 'date', value: v.mel || !local ? d0 : dayKey(local) }), time = h('input', { type: 'time', value: v.mel || !local ? t0 : hm(local).padStart(5, '0') }), say = h('p', { className: 'soft', role: 'status' }), est = hourBox(w);
  const due = () => (!day.value ? '' : v.mel ? fromSchool(day.value, time.value || '23:59') : iso(day.value, time.value || '23:59'));
  const look = () => { const x = due(); say.textContent = !x ? '' : `Giờ trên máy này: ${title(dayKey(new Date(x)))}, ${hm(new Date(x))}.`; };
  sheet(w ? 'Sửa bài' : 'Thêm bài', '', h('form', { className: 'edit', noValidate: true, oninput: look, onsubmit: (e) => {
    e.preventDefault(); const n = name.value.trim(), p = +weight.value, sc = readScore(score.value); if (!n) return warn('Điền tên bài giúp em nha.'); if (weight.value === '' || !(p >= 0 && p <= 100)) return warn('% của bài từ 0 tới 100 nha.'); if (Number.isNaN(sc)) return warn('Điểm ghi kiểu 32/40 hoặc 80 nha.'); if (Number.isNaN(est.value)) return warn('Số giờ từ 0 tới 500 nha.');
    const o = { name: n, sub: who.value, weight: p, due: due(), mel: v.mel, state: sc != null ? 'nop' : v.state, score: sc, hours: est.value }; closeSheet(); change(w ? 'Đã sửa bài' : `Đã thêm ${n}`, () => { if (w) Object.assign(db.works.find((x) => x.id === w.id), o); else db.works.push({ id: uid(), files: [], ...o }); });
  } }, field('Tên bài', name), field('Môn', who), h('div', { className: 'two' }, field('Chiếm bao nhiêu %', weight), field('Điểm, chưa có thì bỏ trống', score)), h('div', { className: 'two' }, field('Hạn nộp', day), field('Giờ', time)),
    choose('Giờ này là giờ ở đâu', [['mel', 'Giờ Melbourne'], ['may', 'Giờ máy này']], v.mel ? 'mel' : 'may', (x) => { v.mel = x === 'mel'; look(); }), say, est.box, choose('Làm tới đâu', WORK, v.state, (x) => { v.state = x; }),
    h('div', { className: 'btns' }, h('button', {}, 'Lưu'), w && h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); change(`Đã xoá ${w.name}`, () => { db.works = db.works.filter((x) => x.id !== w.id); db.tasks = db.tasks.filter((x) => x.of !== `works:${w.id}` || x.done); }); } }, 'Xoá bài'))));
  look();
};
const openWork = (w) => { const s = subOf(w.sub), fs = filesOf(w);
  sheet(w.name, `${s?.name || ''}, ${num(w.weight)}%`, h('p', {}, dueLine(w)), w.score != null ? h('p', {}, 'Điểm ', h('b', {}, `${num(w.score)}%`), `, góp ${num(w.weight * w.score / 100)} điểm`) : choose('Làm tới đâu', WORK, w.state || '', (x) => { closeSheet(); setWork(w, x); }),
    stepList(`works:${w.id}`), fs.length ? h('ul', {}, fs.map((f) => linkRow(f, '', unlink('works', w.id, f)))) : null, h('div', { className: 'four' }, h('button', { type: 'button', onclick: () => workForm(w) }, w.score == null ? 'Sửa, ghi điểm' : 'Sửa'), h('button', { type: 'button', className: 'ghost', onclick: () => linkForm([[`works:${w.id}`, w.name]]) }, 'Thêm file'), w.state !== 'nop' && w.score == null && h('button', { type: 'button', className: 'ghost', onclick: () => stepForm(`works:${w.id}`, w.name, w.due && dayKey(new Date(w.due))) }, stepsOf(`works:${w.id}`).length ? 'Chia lại bước' : 'Chia bước'))); };
const noSub = () => h('section', { className: 'card none' }, h('img', { src: art('lam.jpg'), alt: '' }), h('h2', {}, 'Chưa có môn nào'), h('p', { className: 'soft' }, 'Thêm môn trước, rồi thêm từng bài với % của nó.'), h('button', { type: 'button', onclick: () => subForm() }, 'Thêm môn'));
// The grade table: one row per subject, typed into directly. Cells are updated in place, so Tab keeps moving through them
const broad = matchMedia('(min-width: 1000px)'); broad.addEventListener('change', () => wake());
const asgName = (n) => `Asg ${n}`;
const makeTable = () => change('Đã tạo bảng 4 môn', () => {
  const add = (sub, n) => { for (let i = 1; i <= n; i++) db.works.push({ id: uid(), sub, name: asgName(i), weight: 0, due: '', mel: true, state: '', score: null, files: [] }); };
  for (const s of db.subs) if (!worksOf(s.id).length) add(s.id, 3);
  for (let n = 1; db.subs.length < 4; n++) { const name = `Môn ${n}`; if (db.subs.some((x) => sameName(x.name, name))) continue; const id = uid(); db.subs.push({ id, name, goal: 50, files: [] }); add(id, 3); }
});
const gradeTable = () => {
  const big_ = broad.matches, paints = [], foot = h('b', {}), note = h('p', { className: 'warn', role: 'alert', hidden: true }), ids = [];
  const avgAll = () => { const l = db.subs.map((s) => grade(s)).filter((g) => g.avg != null); foot.textContent = l.length ? `${num(l.reduce((n, g) => n + g.avg, 0) / l.length)}%` : '–'; };
  const say = (t, i) => { note.textContent = t; note.hidden = !t; i.setAttribute('aria-invalid', String(!!t)); };
  // Enter goes to the next box, like a spreadsheet
  const box = (cls, label, value, hint, read) => { const i = h('input', { className: cls, 'aria-label': label, autocomplete: 'off', inputMode: cls === 'ten' ? 'text' : 'decimal', value, placeholder: hint, maxLength: cls === 'ten' ? 80 : 12, onfocus: () => i.select(), oninput: () => read(i, false), onchange: () => read(i, true), onkeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const l = ids.filter((x) => x.isConnected), n = l[l.indexOf(i) + 1]; n ? n.focus() : i.blur(); } }); ids.push(i); return i; };
  const block = (s) => {
    const list = worksOf(s.id), live = () => db.subs.find((x) => x.id === s.id), tot = h('b', { className: 'tong' }), tell = h('small', {}), cells = [];
    const paint = () => { if (!live()) return; const g = grade(live()); tot.textContent = num(g.got); tell.textContent = [!g.ws.length ? 'Chưa có bài' : Math.abs(g.all - 100) > 0.01 ? `% cộng lại đang là ${num(g.all)}, ${g.all > 100 ? `dư ${num(g.all - 100)}` : `thiếu ${num(100 - g.all)}`}` : '', g.gw && g.gw < 99.99 ? `Mới chấm ${num(g.gw)}%, trung bình ${num(g.avg)}%` : ''].filter(Boolean).join('. '); need.textContent = g.ws.length && g.all < 100.01 && (g.gw || g.all > 99.99) ? needText(g) : ''; for (const [w, el] of cells) { const o = db.works.find((x) => x.id === w.id); el.textContent = !o || o.score == null ? '–' : num(o.weight * o.score / 100); } avgAll(); };
    const need = h('small', { className: 'can' }); paints.push(paint);
    const name = box('ten', `Tên môn ${s.name}`, s.name, 'Tên môn', (i, end) => { if (!end) return; const o = live(), n = i.value.trim(); if (!o) return say('Môn này vừa bị xoá ở máy khác.', i); if (!n || sameName(n, o.name) && n === o.name) { i.value = o.name; say('', i); return; } if (db.subs.some((x) => x.id !== o.id && sameName(x.name, n))) return say('Có môn tên này rồi.', i); say('', i); for (const x of db.events) if (x.kind === 'hoc' && sameName(x.name, o.name)) x.name = n; o.name = n; save(); });
    const asg = list.map((w) => {
      const at = () => db.works.find((x) => x.id === w.id), who = `${w.name}, ${s.name}`;
      const pct = box('so', `% của ${who}`, w.weight ? exact(w.weight) : '', '%', (i, end) => { const t = i.value.trim().replace('%', '').replace(',', '.'), n = t ? +t : 0; if (!(n >= 0 && n <= 100)) { if (end) { const o = at(); i.value = o?.weight ? exact(o.weight) : ''; say('% từ 0 tới 100 nha. Em giữ số cũ.', i); i.setAttribute('aria-invalid', 'false'); } return; } say('', i); const o = at(); if (!o) return say('Bài này vừa bị xoá ở máy khác.', i); if (o.weight !== n) { o.weight = n; save(); paint(); } });
      const sc = box('so', `Điểm ${who}`, w.score != null ? exact(w.score) : '', 'Điểm', (i, end) => { const n = readScore(i.value); if (Number.isNaN(n)) { if (end) { const o = at(); i.value = o?.score != null ? exact(o.score) : ''; say('Điểm ghi kiểu 80 hoặc 32/40 nha. Em giữ điểm cũ.', i); i.setAttribute('aria-invalid', 'false'); } return; } if (!end && /\/\s*\d?$/.test(i.value)) return; say('', i); const o = at(); if (!o) return say('Bài này vừa bị xoá ở máy khác.', i); if (o.score !== n) { if (n != null && o.score == null) { o.was = o.state || ''; o.state = 'nop'; } if (n == null && o.was != null) { if (o.state === 'nop') o.state = o.was; delete o.was; } o.score = n; save(); paint(); } if (end && n != null) i.value = exact(n); });
      const gop = h('span', { className: 'gop' }, '–'); cells.push([w, gop]);
      const ten = h('button', { type: 'button', className: 'lk', title: 'Hạn nộp, file, đổi tên', onclick: () => openWork(at()) }, w.name);
      return big_ ? h('td', {}, ten, h('div', { className: 'cap2' }, h('label', {}, pct, '%'), h('label', {}, sc, h('small', {}, 'điểm')))) : h('tr', {}, h('th', { scope: 'row' }, ten), h('td', {}, pct), h('td', {}, sc), h('td', {}, gop));
    });
    const more = h('div', { className: 'btns mini2' }, h('button', { type: 'button', className: 'quiet', onclick: () => change('Đã thêm một bài', () => { db.works.push({ id: uid(), sub: s.id, name: asgName(list.length + 1), weight: 0, due: '', mel: true, state: '', score: null, files: [] }); }) }, 'Thêm bài'), h('button', { type: 'button', className: 'quiet', 'aria-label': `Sửa môn ${s.name}`, onclick: () => subForm(live()) }, 'Sửa môn'));
    if (big_) return h('tr', { className: 'sub' }, h('th', { scope: 'row' }, name, more), asg, [...Array(cols - asg.length)].map(() => h('td', { className: 'soft' }, '–')), h('td', { className: 'tdt' }, tot, h('small', {}, '/100'), tell, need));
    return h('tbody', { className: 'sub' }, h('tr', { className: 'hd3' }, h('th', { colSpan: 2, scope: 'colgroup' }, name), h('td', { colSpan: 2 }, tot, h('small', {}, '/100'))), asg, h('tr', { className: 'ft3' }, h('td', { colSpan: 4 }, tell, need, more)));
  };
  const cols = Math.max(3, ...db.subs.map((s) => worksOf(s.id).length)), rows = db.subs.map(block);
  for (const p of paints) p();
  const t = big_ ? h('table', { className: 'dt rong' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Môn'), [...Array(cols)].map((_, i) => h('th', { scope: 'col' }, `Bài ${i + 1}`)), h('th', { scope: 'col' }, 'Tổng điểm môn'))), h('tbody', {}, rows), h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colSpan: cols + 1 }, 'Trung bình các môn đã có điểm'), h('td', {}, foot))))
    : h('table', { className: 'dt' }, h('thead', {}, h('tr', {}, ['Bài', '% bài', 'Điểm', 'Góp'].map((x) => h('th', { scope: 'col' }, x)))), rows, h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colSpan: 2 }, 'Trung bình các môn đã có điểm'), h('td', { colSpan: 2 }, foot))));
  return h('section', { className: 'card bang' }, h('p', { className: 'soft' }, 'Gõ thẳng vào ô. Điểm ghi 80 hoặc 32/40 đều được, tổng tự tính.'), note, t);
};
const makeBtn = (text) => h('button', { type: 'button', className: 'ghost', onclick: makeTable }, text);
const gradePage = () => [termBar(), !db.subs.length ? h('section', { className: 'card none' }, h('img', { src: art('lam.jpg'), alt: '' }), h('h2', {}, 'Chưa có bảng điểm'), h('p', { className: 'soft' }, 'Em tạo sẵn 4 môn, mỗi môn 3 assignment. Cô chủ chỉ việc gõ tên môn, % và điểm.'), h('button', { type: 'button', onclick: makeTable }, 'Tạo bảng 4 môn, 3 bài')) : gradeTable(), db.subs.length && db.subs.length < 4 ? h('div', { className: 'btns' }, makeBtn('Tạo cho đủ 4 môn')) : null, oldTerms()];
const duePage = () => {
  if (!db.subs.length) return [noSub()];
  const open = openWorks(), now = dayKey(), key = (w) => dayKey(new Date(w.due)), sets = [['Trễ', open.filter(isLate)], ['7 ngày tới', open.filter((w) => w.due && !isLate(w) && gap(now, key(w)) <= 7)], ['Sau đó', open.filter((w) => w.due && !isLate(w) && gap(now, key(w)) > 7)], ['Chưa có hạn', open.filter((w) => !w.due)], ['Đã nộp', db.works.filter((w) => w.state === 'nop' || w.score != null).sort(byDue).reverse()]];
  const row = (w) => h('li', { className: 'row wr' }, h('span', {}, h('button', { type: 'button', className: 'lk', onclick: () => openWork(w) }, w.name), h('small', {}, `${subOf(w.sub)?.name || ''}, ${num(w.weight)}%`), h('small', {}, dueLine(w)), stepText(`works:${w.id}`) && h('small', {}, stepText(`works:${w.id}`))), w.score != null ? h('b', {}, `${num(w.score)}%`) : statePick(w, WORK, `${w.name} làm tới đâu`, (v) => setWork(w, v)));
  return [h('div', { className: 'subs' }, sets.filter((x) => x[1].length).map(([t, l]) => h('section', { className: 'card' }, h('div', { className: 'lr' }, h('h2', {}, t), h('b', {}, `${l.length} bài`)), h('ul', {}, l.map(row)))), !db.works.length && h('section', { className: 'card' }, h('p', { className: 'soft' }, 'Chưa có bài nào.'), h('button', { type: 'button', onclick: () => workForm() }, 'Thêm bài')))];
};
const ideaPage = () => {
  if (!subOf(ideaSub)) ideaSub = '';
  const text = h('textarea', { id: 'y-moi', className: 'keep', rows: 4, maxLength: 20000, placeholder: 'Ý gì cũng quăng vô đây, chưa cần hay', 'aria-label': 'Ý mới' }), list = db.ideas.filter((x) => !ideaSub || x.sub === ideaSub).sort((a, b) => (a.at < b.at ? 1 : -1));
  const who = h('select', { 'aria-label': 'Môn', onchange: (e) => { ideaSub = e.target.value; draw(); } }, h('option', { value: '' }, 'Mọi môn'), db.subs.map((s) => h('option', { value: s.id, selected: s.id === ideaSub }, s.name)));
  return [h('section', { className: 'card' }, h('form', { className: 'quick', onsubmit: (e) => { e.preventDefault(); const t = text.value.trim(); if (!t) { text.focus(); return; } text.value = ''; change('Đã lưu ý này', () => { db.ideas.push({ id: uid(), text: t, sub: ideaSub, at: new Date().toISOString() }); }); } }, h('div', { className: 'yt' }, field('Xem và ghi cho', who), pic(themeId() === 'mon-beo' && 'i12', 'pict')), text, h('div', { className: 'btns' }, h('button', {}, 'Lưu ý')))),
    list.length ? h('div', { className: 'notes' }, list.map((x) => h('section', { className: 'card note' }, h('small', {}, `${subOf(x.sub)?.name || 'Chưa chọn môn'}, ${dm(new Date(x.at))}`), h('textarea', { value: x.text, rows: 3, 'aria-label': `Ý ngày ${dm(new Date(x.at))}`, oninput: (e) => { x.text = e.target.value; save(); $('#toast').hidden = true; } }),
      h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => change('Đã thêm vào việc hôm nay', () => { db.tasks.push({ id: uid(), text: x.text.split('\n')[0].slice(0, 300), day: dayKey(), done: false, doneDay: null }); }) }, 'Thành việc'), h('button', { type: 'button', className: 'quiet', onclick: () => change('Đã xoá ý này', () => { db.ideas = db.ideas.filter((y) => y.id !== x.id); }) }, 'Xoá'))))) : h('p', { className: 'soft' }, 'Chưa có ý nào ở đây.')];
};
const studyOwners = () => db.subs.flatMap((s) => [[`subs:${s.id}`, `${s.name}, chung cả môn`], ...worksOf(s.id).map((w) => [`works:${w.id}`, `${s.name}, ${w.name}`])]);
const studyFiles = () => (!db.subs.length ? [noSub()] : [h('div', { className: 'subs' }, db.subs.map((s) => {
  const mine = db.events.filter((e) => e.kind === 'hoc' && sameName(e.name, s.name)).sort((a, b) => (a.day < b.day ? -1 : 1)), next = mine.find((e) => !e.off && Date.parse(e.end || e.start) > Date.now());
  const rows = [...filesOf(s).map((f) => linkRow(f, 'Chung cả môn', unlink('subs', s.id, f))), ...worksOf(s.id).flatMap((w) => filesOf(w).map((f) => linkRow(f, w.name, unlink('works', w.id, f)))), ...mine.flatMap((e) => filesOf(e).map((f) => linkRow(f, `Buổi học ${dm(fromKey(e.day))}`)))];
  return h('section', { className: 'card' }, h('h2', {}, s.name), h('p', { className: 'soft' }, next ? `Buổi tới: ${title(next.day)}${next.allDay ? '' : `, ${hm(new Date(next.start))}`}` : 'Chưa có buổi học nào trong Lịch.'), h('ul', {}, rows.length ? rows : h('li', { className: 'row soft' }, 'Chưa có file nào.')), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => linkForm(studyOwners(), `subs:${s.id}`) }, 'Thêm file')));
}))]);
const study = () => {
  const act = { diem: ['Thêm môn', () => subForm()], han: ['Thêm bài', () => workForm()], file: ['Thêm file', () => (db.subs.length ? linkForm(studyOwners()) : subForm())] }[studyTab];
  return [h('div', { className: 'kh' }, h('h1', {}, 'Đi học'), segment('Mục', studyTab, [['diem', 'Bảng điểm'], ['han', 'Deadline'], ['y', 'Brainstorm'], ['file', 'File']], (v) => { studyTab = v; draw(); }), act && h('button', { type: 'button', className: 'plus-ev', onclick: act[1] }, act[0])),
    h('div', { className: 'room2' }, { diem: gradePage, han: duePage, y: ideaPage, file: studyFiles }[studyTab]())];
};

// --- Đi làm: việc graphic và dạy PTE
const JOB = [['', 'Chưa làm'], ['dang', 'Đang làm'], ['gui', 'Đã gửi khách'], ['xong', 'Xong']];
const jobPays = (j) => db.spends.filter((x) => x.job === j.id || x.id === 'job-' + j.id).sort((a, b) => (a.day < b.day ? -1 : 1));
const jobPaid = (j) => cent(jobPays(j).reduce((n, x) => n + x.amount, 0)), jobLeft = (j) => cent(Math.max(0, (j.price || 0) - jobPaid(j)));
const jobOpen = (j) => j.state !== 'xong';
const setJob = (j, v) => { if (v === 'xong') cheer(`${j.name} xong rồi, yatta!`, 'rich'); return change(`${j.name}: ${JOB.find((x) => x[0] === v)[1].toLowerCase()}`, () => { db.jobs.find((x) => x.id === j.id).state = v; }); };
const jobForm = (j) => {
  const name = h('input', { maxLength: 120, value: j?.name || '', placeholder: 'Ví dụ: Poster khai trương' }), who = h('input', { maxLength: 80, value: j?.client || '' }), v = { state: j?.state || '', cur: j ? j.cur || 'VND' : newCur() }, curOf = () => v.cur, price = cashBox('Giá', j?.price, '', curOf), deposit = cashBox('Tiền cọc, nếu có', j?.deposit, '', curOf), curBox = curPick(v, [price, deposit], j && jobPays(j).length ? 'Khách đã trả một phần nên không đổi loại tiền được.' : ''), revMax = h('input', { type: 'number', inputMode: 'numeric', min: 0, max: 99, step: 1, value: j?.revMax ?? '', placeholder: '2' }), ask = h('input', { type: 'date', value: j?.ask || '' }), est = hourBox(j), fit = h('p', { className: 'soft', role: 'status' }), due = h('input', { type: 'date', value: j?.due || '' }), note = h('textarea', { rows: 3, maxLength: 2000, value: j?.note || '', placeholder: 'Khách cần gì, kích thước, số lần sửa' });
  const look = () => { fit.textContent = jobOpen(v) && v.state !== 'gui' ? fitText(j, due.value, est.value) : ''; };
  sheet(j ? 'Sửa việc' : 'Thêm việc graphic', '', h('form', { className: 'edit', noValidate: true, oninput: look, onsubmit: (e) => {
    e.preventDefault(); if (!name.value.trim()) return warn('Điền tên việc giúp em nha.'); if (!(price.value >= 0) || !(deposit.value >= 0)) return warn('Số tiền này em chưa đọc được.'); if (deposit.value > price.value) return warn('Tiền cọc đang lớn hơn giá.'); if (Number.isNaN(est.value)) return warn('Số giờ từ 0 tới 500 nha.'); if (revMax.value !== '' && !(+revMax.value >= 0 && +revMax.value < 100)) return warn('Số lần sửa từ 0 tới 99 nha.');
    const o = { name: name.value.trim(), client: who.value.trim(), cur: v.cur, price: price.value, deposit: deposit.value, revMax: revMax.value === '' ? null : Math.round(+revMax.value), ask: ask.value, hours: est.value, due: due.value, note: note.value.trim(), state: v.state }; closeSheet(); change(j ? 'Đã sửa' : `Đã thêm ${o.name}`, () => { if (j) { Object.assign(db.jobs.find((x) => x.id === j.id), o); } else db.jobs.push({ id: uid(), files: [], ...o }); });
  } }, field('Tên việc', name), field('Khách', who), curBox, h('div', { className: 'two' }, price.box, deposit.box), h('div', { className: 'two' }, field('Hạn giao', due), est.box), fit, h('div', { className: 'two' }, field('Cho sửa mấy lần', revMax), field('Ngày hỏi tiền', ask)), field('Brief, ghi chú', note), field('Làm tới đâu', (() => { const s = statePick(v, JOB, 'Làm tới đâu', (x) => { v.state = x; }); return s; })()),
    h('div', { className: 'btns' }, h('button', {}, 'Lưu'), j && h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); change(`Đã xoá ${j.name}`, () => { db.jobs = db.jobs.filter((x) => x.id !== j.id); db.tasks = db.tasks.filter((x) => x.of !== `jobs:${j.id}` || x.done); }); } }, 'Xoá việc'))));
  look();
};
// Each payment is its own line in Thu, tied to the job, so a deposit and the rest both count
const payJob = (j) => {
  const pays = jobPays(j), left = jobLeft(j), first = !pays.length && j.deposit > 0 && j.deposit < left, a = cashBox('Số tiền', first ? j.deposit : left, '', () => j.cur || 'VND'), day = h('input', { type: 'date', value: dayKey() });
  sheet(`Nhận tiền: ${j.name}`, `Giá ${inCur(j.price, j.cur)}, còn ${inCur(left, j.cur)}`, pays.length ? h('ul', {}, pays.map((p) => h('li', { className: 'row' }, h('span', {}, h('b', {}, inCur(p.amount, j.cur)), h('small', {}, `Nhận ${dm(fromKey(p.day))}`)), h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá lần nhận ${inCur(p.amount, j.cur)}`, onclick: () => { closeSheet(); change('Đã xoá lần nhận này, cả trong Thu', () => { db.spends = db.spends.filter((x) => x.id !== p.id); }); } }, '×')))) : null,
    left ? h('form', { className: 'edit', onsubmit: (e) => { e.preventDefault(); const n = a.value; if (!(n > 0)) return warn('Điền số tiền giúp em nha.'); if (n > left) return warn(`Khách chỉ còn thiếu ${inCur(left, j.cur)}. Giá đổi thì sửa giá trước nha.`); if (!day.value) return warn('Chọn ngày giúp em nha.'); const k = day.value; closeSheet(); if (n === left) cheer('Khách trả đủ rồi!', 'rich');
      change(`Đã ghi ${inCur(n, j.cur)} vào Thu`, () => db.spends.push({ id: `job-${j.id}-${uid()}`, job: j.id, kind: 'thu', day: k, name: n < left ? `${j.name}, ${first && n === j.deposit ? 'tiền cọc' : 'một phần'}` : j.name, amount: n, cur: j.cur || 'VND', way: wayNames()[0] })); } },
      h('div', { className: 'two' }, a.box, field('Ngày nhận', day)), first ? h('p', { className: 'soft' }, `Điền sẵn tiền cọc. Khách trả hết thì sửa thành ${inCur(left, j.cur)}.`) : null, h('div', { className: 'btns' }, h('button', {}, 'Ghi đã nhận'))) : [banner('thu.jpg'), h('p', {}, h('b', {}, 'Đã nhận đủ.'))]);
};
const moreRev = (j) => change('Đã thêm một lần sửa', () => { const o = db.jobs.find((x) => x.id === j.id); o.rev = (o.rev || 0) + 1; });
const lessRev = (j) => change('Đã bớt một lần sửa', () => { const o = db.jobs.find((x) => x.id === j.id); o.rev = Math.max(0, (o.rev || 0) - 1); });
const jobCard = (j) => { const paid = jobPaid(j), left = jobLeft(j), over = j.revMax != null && (j.rev || 0) > j.revMax, ref = `jobs:${j.id}`; return h('section', { className: 'card job', id: 'job-' + j.id }, h('div', { className: 'lr' }, h('h2', {}, j.name), h('b', {}, j.price ? inCur(j.price, j.cur) : 'Chưa có giá')),
  h('p', { className: 'soft' }, [j.client, !j.due ? 'chưa có hạn' : `giao ${title(j.due).replace('Thứ', 'thứ')}${jobOpen(j) && j.state !== 'gui' ? `, ${inDays(j.due)}` : ''}`].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase())), j.note && h('p', { className: 'plan2' }, j.note),
  statePick(j, JOB, `${j.name} làm tới đâu`, (v) => setJob(j, v)),
  j.price ? [h('div', { className: 'pg' }, h('i', { style: `width:${Math.min(100, paid / j.price * 100)}%` })), h('p', {}, !left ? h('b', {}, 'Đã nhận đủ tiền') : [paid ? `Đã nhận ${inCur(paid, j.cur)}, còn ` : 'Chưa nhận đồng nào, còn ', h('b', {}, inCur(left, j.cur)), !paid && j.deposit ? `, cọc ${inCur(j.deposit, j.cur)} chưa nhận` : '', j.ask ? `. Hỏi tiền ${dm(fromKey(j.ask))}` : '', '.'])] : null,
  h('div', { className: 'rev' }, h('span', {}, h('b', {}, `Sửa ${j.rev || 0}${j.revMax != null ? `/${j.revMax}` : ''} lần`), over && h('small', {}, `Quá ${j.rev - j.revMax} lần so với lúc nhận`)), h('button', { type: 'button', className: 'ghost', 'aria-label': `Bớt một lần sửa ${j.name}`, disabled: !j.rev, onclick: () => lessRev(j) }, '−'), h('button', { type: 'button', className: 'ghost', 'aria-label': `Thêm một lần sửa ${j.name}`, onclick: () => moreRev(j) }, '+')),
  stepList(ref), filesOf(j).length ? h('ul', {}, filesOf(j).map((f) => linkRow(f, '', unlink('jobs', j.id, f)))) : null,
  h('div', { className: 'btns' }, j.price ? h('button', { type: 'button', className: left ? '' : 'ghost', onclick: () => payJob(j) }, left ? 'Nhận tiền' : 'Xem tiền') : null, jobOpen(j) && h('button', { type: 'button', className: 'ghost', onclick: () => stepForm(ref, j.name, j.due) }, stepsOf(ref).length ? 'Chia lại bước' : 'Chia bước'), h('button', { type: 'button', className: 'ghost', onclick: () => linkForm([[ref, j.name]]) }, 'Thêm file'), h('button', { type: 'button', className: 'quiet', onclick: () => jobForm(j) }, 'Sửa'))); };
const graphic = () => {
  const list = [...db.jobs].sort(byDue), on = list.filter((j) => jobOpen(j) || jobLeft(j)), off = list.filter((j) => !on.includes(j)), owe = list.filter(jobLeft);
  return [h('section', { className: 'card hero2' }, h('div', {}, h('p', {}, 'Tiền graphic chưa nhận'), (owe.length ? sums(owe.map((j) => [j]), ([j]) => jobLeft(j)) : [['VND', 0]]).map(([c, n]) => h('p', { className: 'huge' }, cash(n, c))), h('p', {}, owe.length ? `Từ ${owe.length} việc. Bấm "Nhận tiền" là tự vào Thu.` : db.jobs.some((j) => j.price) ? 'Nhận đủ hết rồi.' : 'Thêm việc có giá là tự cộng vào đây.')), stk('wish')), loadCard(),
    on.length ? h('div', { className: 'subs' }, on.map(jobCard)) : h('section', { className: 'card none' }, h('img', { src: art('khuya.jpg'), alt: '' }), h('h2', {}, 'Chưa có việc graphic nào'), h('button', { type: 'button', onclick: () => jobForm() }, 'Thêm việc')), off.length ? [h('h2', { className: 'hd2' }, 'Đã xong'), h('div', { className: 'subs' }, off.map(jobCard))] : null];
};
const workRoom = () => [h('div', { className: 'kh' }, h('h1', {}, 'Đi làm'), segment('Mục', workTab, [['graphic', 'Graphic'], ['pte', 'Dạy PTE']], (v) => { workTab = v; draw(); }), workTab === 'graphic' && h('button', { type: 'button', className: 'plus-ev', onclick: () => jobForm() }, 'Thêm việc')),
  ...(workTab === 'pte' ? pte().slice(1) : [h('div', { className: 'room2' }, graphic())])];
// Nhà: bài và việc tới hạn trong 7 ngày
const dlNote = () => {
  const now = dayKey(), a = openWorks().filter((w) => w.due && gap(now, dayKey(new Date(w.due))) <= 7).map((w) => [w.due, w.name, `${subOf(w.sub)?.name || ''}, ${num(w.weight)}%, ${isLate(w) ? dueLine(w).split(', ').at(-1) : inDays(dayKey(new Date(w.due)))}`, () => { studyTab = 'han'; go('hoc'); }]);
  const b = db.jobs.filter((j) => j.due && jobOpen(j) && j.state !== 'gui' && gap(now, j.due) <= 7).map((j) => [iso(j.due, '23:59'), j.name, `Graphic, ${inDays(j.due)}`, () => { workTab = 'graphic'; go('lam'); }]), l = [...a, ...b].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  return l.length ? h('section', { className: 'card due' }, h('h2', {}, 'Sắp tới hạn'), h('ul', {}, l.slice(0, 4).map(([, n, s, f]) => h('li', { className: 'row' }, h('span', {}, h('b', {}, n), h('small', {}, s)), h('button', { type: 'button', className: 'ghost', 'aria-label': `Xem ${n}`, onclick: f }, 'Xem')))), l.length > 4 && h('p', { className: 'soft' }, `Còn ${l.length - 4} cái nữa.`)) : null;
};
// --- Nhắc hạn: mọi thứ tới hạn gom về một chỗ
const REMIND = { work: 3, job: 3, debt: 3, event: 30 };
const remind = () => ({ ...REMIND, ...db.remind });
const leftText = (n) => (n < 0 ? `trễ ${-n} ngày` : n === 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : `còn ${n} ngày`);
const allDue = () => {
  const r = remind(), now = dayKey(), m = new Date().getHours() * 60 + new Date().getMinutes(), out = [];
  const add = (base, n, limit, x) => { if (limit >= 0 && n <= limit) out.push({ base, id: `${base}|${n < 0 || x.late ? `tre|${now}` : `${n}|${shift(now, n)}`}`, n, ...x }); };
  for (const w of openWorks()) if (w.due) { const d = new Date(w.due), late = isLate(w), n = gap(now, dayKey(d)); add('bai-' + w.id, n, r.work, { late, name: `Nộp ${w.name}`, sub: `${subOf(w.sub)?.name || ''}, ${num(w.weight)}%, ${late && !n ? 'trễ rồi' : leftText(n)}, hạn ${hm(d)} ${dm(d)}`, open: () => openWork(w), done: ['Đã nộp', () => setWork(w, 'nop')] }); }
  for (const j of db.jobs) if (j.due && jobOpen(j) && j.state !== 'gui') { const n = gap(now, j.due); add('viec-' + j.id, n, r.job, { late: n < 0, name: `Giao ${j.name}`, sub: [j.client, leftText(n)].filter(Boolean).join(', '), open: () => openItem({ kind: 'jb', src: j }), done: ['Đã giao', () => setJob(j, 'gui')] }); }
  for (const j of db.jobs) if (j.ask && jobLeft(j)) { const n = gap(now, j.ask); add('hoi-' + j.id, n, Math.min(r.debt, 0), { late: n < 0, name: `Hỏi tiền: ${j.name}`, sub: [j.client, `còn ${inCur(jobLeft(j), j.cur)}`, n < 0 ? leftText(n) : ''].filter(Boolean).join(', '), open: () => openItem({ kind: 'jb', src: j }), done: ['Nhận tiền', () => payJob(j)] }); }
  for (const d of db.debts) { const s = d.remind !== false && debtState(d); if (s && s.due) { const n = gap(now, s.due), me = d.side === 'tra'; add('no-' + d.id, n, r.debt, { late: n < 0, name: `${me ? 'Trả' : 'Nhận'}: ${d.name}`, sub: `${inCur(s.list[0][1], d.cur)}, ${leftText(n)}`, open: () => { moneyTab = 'no'; go('tien'); }, done: [me ? 'Trả' : 'Đã nhận', () => payForm(d)] }); } }
  for (const c of db.counts) if (c.date) { const n = gap(now, c.date); if (n === 0 || n === 1) add('moc-' + c.id, n, 1, { name: c.name, sub: leftText(n), open: () => go('doi') }); }
  if (r.event >= 0) for (const [k, gone] of m + r.event >= 1440 ? [[now, 0], [shift(now, 1), 1440]] : [[now, 0]]) for (const x of plan(k)) { const wait = x.s + gone - m; if (timed(x) && !x.tail && x.kind !== 'off' && !(x.kind === 'pte' && x.src.state) && wait >= 0 && wait <= r.event) out.push({ base: `lich-${x.src.id}-${k}`, id: `lich-${x.src.id}-${k}|${x.s}`, n: -0.5, name: x.name, sub: !wait ? 'Bắt đầu ngay bây giờ' : `${clock(x.s)}, còn ${wait} phút`, open: () => { calDay = k; calView = 'ngay'; go('lich'); openItem(x); } }); }
  return out.sort((a, b) => !a.late - !b.late || a.n - b.n);
};
const dues = () => allDue().filter((x) => !(db.hush?.[x.base] > dayKey()));
const hush = (x) => change('Mai em nhắc lại', () => { const now = dayKey(); db.hush = { ...Object.fromEntries(Object.entries(db.hush || {}).filter(([, k]) => k > now)), [x.base]: shift(now, 1) }; });
const dueSheet = () => {
  const l = dues();
  markSeen(l); popBox.hidden = true;
  sheet('Nhắc hạn', l.length ? `${l.length} thứ cần để ý` : '', l.length ? h('ul', { className: 'nh' }, l.map((x) => h('li', { className: x.late ? 'late' : '' }, h('b', {}, x.name), h('small', {}, x.sub), h('div', { className: 'btns' }, x.done && h('button', { type: 'button', onclick: () => { closeSheet(); x.done[1](); } }, x.done[0]), h('button', { type: 'button', className: 'ghost', onclick: () => { closeSheet(); x.open(); } }, 'Xem'), h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); hush(x); } }, 'Để mai'))))) : h('p', {}, 'Chưa có gì tới hạn.'),
    h('div', { className: 'btns' }, h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); go('cai-dat'); $('#nhac-han')?.scrollIntoView({ block: 'center' }); } }, 'Chỉnh giờ nhắc')));
};
const popBox = $('#nhac');
const seen = () => local_('da-bao') || [];
const markSeen = (l) => { const old = seen(), ids = l.map((x) => x.id); if (ids.some((i) => !old.includes(i))) local_('da-bao', [...new Set([...old, ...ids])].slice(-300)); };
// A reminder pops up once for each step: 3 days, 2 days, 1 day, today, then once a day while it is late
const remindNow = () => {
  const l = dues(), n = l.length, bell = $('#bar-nhac'); bell.setAttribute('aria-label', n ? `Nhắc hạn, ${n} thứ` : 'Nhắc hạn'); $('i', bell).textContent = n || ''; $('i', bell).hidden = !n;
  if (sheetBox.open || menuBox.open || typing()) return;
  const old = seen(), fresh = l.filter((x) => !old.includes(x.id)); if (!fresh.length) { if (!popBox.hidden && !l.some((x) => x.id === popBox.dataset.id)) popBox.hidden = true; return; }
  const x = fresh[0], more = fresh.length - 1, shut = () => { popBox.hidden = true; };
  markSeen(fresh); popBox.dataset.id = x.id;
  popBox.replaceChildren(stk(x.base.startsWith('hoi-') ? 'side' : x.late ? 'sulk' : 'peek'), h('div', { className: 'nt' }, h('b', {}, x.name), h('p', {}, x.sub + (more ? `. Còn ${more} thứ nữa.` : ''))), h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { shut(); more ? dueSheet() : x.open(); } }, more ? 'Xem hết' : 'Xem'), h('button', { type: 'button', className: 'quiet', onclick: shut }, 'Biết rồi')));
  popBox.hidden = false;
  if (canNotify() && Notification.permission === 'granted') for (const y of fresh.slice(0, 3)) navigator.serviceWorker?.ready.then((w) => w.showNotification(y.name, { body: y.sub, tag: y.id, icon: logoFile(192) })).catch(() => {});
};
// Inside claude.ai the frame does not pass notifications on, so the button only shows on the app's own site
const canNotify = () => 'Notification' in window && !window.claude;

// --- File cho Lịch của điện thoại: lịch của máy báo được cả khi app đang đóng
let saver = null;
const icsText = () => {
  const r = remind(), stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d+/g, ''), flat = (k) => k.replaceAll('-', ''), esc = (t) => String(t || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), now = dayKey(), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nha cua Mon va Beo//VI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Nhà của Mon & Bèo'];
  const bell_ = (t, name) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${t}`, `DESCRIPTION:${esc(name)}`, 'END:VALARM'], put = (id, when, name, note, alarms) => out.push('BEGIN:VEVENT', `UID:${id}@nha-mon-beo`, `DTSTAMP:${stamp(Date.now())}`, ...when, `SUMMARY:${esc(name)}`, ...(note ? [`DESCRIPTION:${esc(note)}`] : []), ...alarms.flatMap((t) => bell_(t, name)), 'END:VEVENT');
  const day_ = (k) => [`DTSTART;VALUE=DATE:${flat(k)}`, `DTEND;VALUE=DATE:${flat(shift(k, 1))}`], dayBells = (n) => [...new Set((n ? [n, 1] : []).filter((x) => x > 0))].map((x) => `-PT${x * 24 - 9}H`).concat('PT9H');
  for (const w of openWorks()) if (w.due && Date.parse(w.due) > Date.now()) put('bai-' + w.id, [`DTSTART:${stamp(w.due)}`, `DTEND:${stamp(w.due)}`], `Nộp ${w.name}`, `${subOf(w.sub)?.name || ''}, ${num(w.weight)}%`, r.work < 0 ? [] : [...new Set(r.work ? [r.work, 1] : [])].map((x) => `-P${x}D`).concat('-PT3H'));
  for (const j of db.jobs) if (j.due >= now && jobOpen(j) && j.state !== 'gui') put('viec-' + j.id, day_(j.due), `Giao ${j.name}`, j.client, r.job < 0 ? [] : dayBells(r.job));
  for (const j of db.jobs) if (j.ask >= now && jobLeft(j)) put('hoi-' + j.id, day_(j.ask), `Hỏi tiền: ${j.name}`, `${j.client || ''} còn ${inCur(jobLeft(j), j.cur)}`.trim(), r.debt < 0 ? [] : ['PT9H']);
  for (const d of db.debts) debtState(d).list.filter((x) => x[0] >= now).slice(0, 12).forEach(([k, n]) => put(`no-${d.id}-${k}`, day_(k), `${d.side === 'tra' ? 'Trả nợ' : 'Hẹn nhận'}: ${d.name}`, inCur(n, d.cur), d.remind === false || r.debt < 0 ? [] : dayBells(r.debt)));
  for (let i = 0; i < 90; i++) for (const x of plan(shift(now, i))) if (timed(x) && !x.tail && (x.kind === 'ev' || x.kind === 'pte') && Date.parse(x.src.start) > Date.now()) put('lich-' + x.src.id, [`DTSTART:${stamp(x.src.start)}`, `DTEND:${stamp(x.src.end || +new Date(x.src.start) + 36e5)}`], x.name, x.more, r.event < 0 ? [] : [`-PT${r.event}M`]);
  out.push('END:VCALENDAR');
  const size = (t) => new TextEncoder().encode(t).length, fold = (t) => { const parts = []; let cur = ''; for (const c of t) { if (size(cur + c) > (parts.length ? 72 : 74)) { parts.push(cur); cur = ''; } cur += c; } parts.push(cur); return parts.join('\r\n '); };
  return out.map(fold).join('\r\n') + '\r\n';
};
const saveIcs = async () => {
  const text = icsText(), n = text.split('BEGIN:VEVENT').length - 1; if (!n) { toast('Chưa có hạn hay lịch nào để đưa qua.'); return; }
  if (saver) { try { await saver.save({ filename: 'Lich Mon Beo.ics', data: text }); toast(`Đã lưu ${n} mục. Mở file đó rồi bấm thêm vào Lịch nha.`); } catch (e) { if (e?.code !== 'declined') toast('Máy này chưa lưu được file. Thử mở app bằng trình duyệt nha.'); } return; }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'Lich Mon Beo.ics' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
const remindCard = () => {
  const r = remind(), days = [['7', '7 ngày trước'], ['3', '3 ngày trước'], ['1', '1 ngày trước'], ['0', 'Đúng ngày'], ['-1', 'Không nhắc']];
  const row = (k, label, list) => field(label, h('select', { onchange: (e) => change('Đã đổi giờ nhắc', () => { db.remind = { ...remind(), [k]: +e.target.value }; }) }, list.map(([v, t]) => h('option', { value: v, selected: +v === r[k] }, t))));
  return h('section', { className: 'card', id: 'nhac-han' }, h('h2', {}, 'Nhắc hạn'), h('p', { className: 'soft' }, 'App đang mở thì tới hạn sẽ hiện lên, và có số trên chuông.'), h('div', { className: 'two' }, row('work', 'Bài phải nộp', days), row('job', 'Việc graphic', days), row('debt', 'Nợ', days), row('event', 'Lịch trong ngày', [['60', '1 giờ trước'], ['30', '30 phút trước'], ['10', '10 phút trước'], ['-1', 'Không nhắc']])),
    h('h3', {}, 'App đóng vẫn báo'), h('p', { className: 'soft' }, 'Đưa hạn vào Lịch của điện thoại, tới giờ máy tự báo. Có thêm hạn mới thì tải lại file.'),
    h('div', { className: 'btns' }, (saver || !window.claude) && h('button', { type: 'button', onclick: saveIcs }, 'Tải file lịch'), canNotify() && Notification.permission === 'default' && h('button', { type: 'button', className: 'ghost', onclick: async () => { try { await Notification.requestPermission(); } catch {} draw(); } }, 'Bật thông báo')));
};

// --- Lần đầu mở app: trống hết, chỉ đường điền từng thứ
const startCard = () => {
  const steps = [['Lịch học, lịch làm', db.events.length, () => { go('lich'); editEvent(null); }], ['Môn học và % từng bài', db.works.length, () => { studyTab = 'diem'; go('hoc'); db.subs.length ? workForm() : subForm(); }], ['Việc graphic', db.jobs.length, () => { workTab = 'graphic'; go('lam'); jobForm(); }], ['Lớp PTE', db.sessions.length, () => goPte()], ['Thu chi', db.spends.length, () => { moneyTab = 'chi'; go('tien'); }], ['Ai nợ ai', db.debts.length, () => { moneyTab = 'no'; go('tien'); debtForm(); }], ['Ngày sinh để xem tử vi', db.birth, () => { go('tuvi'); birthForm(); }]], done = steps.filter((x) => x[1]).length;
  if (db.guide === false || done === steps.length) return null;
  return h('section', { className: 'card due start' }, h('div', { className: 'lr' }, h('h2', {}, 'Bắt đầu từ đây'), h('small', {}, `${done}/${steps.length}`)), h('p', { className: 'soft' }, 'Điền cái nào trước cũng được.'), h('ul', {}, steps.map(([t, ok, f]) => h('li', { className: 'row' }, h('span', {}, h('b', {}, t)), ok ? h('small', {}, 'Xong') : h('button', { type: 'button', className: 'ghost', 'aria-label': `Điền ${t}`, onclick: f }, 'Điền')))),
    h('button', { type: 'button', className: 'quiet', onclick: () => change('Đã cất phần này', () => { db.guide = false; }) }, 'Cất đi'));
};

// --- Kho online riêng của cô chủ: mỗi món là một tờ, nên hai máy sửa hai món khác nhau không đè nhau
const LISTS = ['tasks', 'sessions', 'events', 'counts', 'links', 'notes', 'spends', 'wishes', 'debts', 'subs', 'works', 'ideas', 'jobs', 'terms', 'flows'];
const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => [k, canon(x[k])])) : x);
const steady = (d) => { const o = canon(d); for (const k of LISTS) o[k] = [...(o[k] || [])].sort((a, b) => (String(idOf(a)) < String(idOf(b)) ? -1 : 1)); return o; };
const docId = (x) => encodeURIComponent(String(idOf(x))).replace(/[%!*'()]/g, (c) => `:${c.charCodeAt(0).toString(16)}`).slice(0, 180) || '_';
const split = (d) => { const m = new Map(), rest = { ...d }; for (const k of LISTS) { for (const x of d[k]) m.set(`kho/${k}/i/${docId(x)}`, { v: x }); delete rest[k]; } return m.set('kho/chung', { v: rest }); };
const cloud = { db: null, got: {}, busy: false, again: false, timer: 0 };
const cloudSoon = (ms = 900) => { if (!cloud.db) return; clearTimeout(cloud.timer); cloud.timer = setTimeout(cloudRun, ms); };
const cloudRun = async () => {
  if (!cloud.db || Object.keys(cloud.got).length < LISTS.length + 1) return;
  if (cloud.busy) { cloud.again = true; return; }
  cloud.busy = true;
  try {
    const has = cloud.got.chung.size > 0, theirs = steady(tidy({ tasks: [], sessions: [], ...(has ? cloud.got.chung.get('kho/chung').v : {}), ...Object.fromEntries(LISTS.map((k) => [k, [...cloud.got[k].values()].map((x) => x.v)])) })), base = steady((has && local_('goc')) || EMPTY), mine = steady(db), next = merge(base, mine, theirs);
    if (!same(next, mine)) { adopt(structuredClone(next)); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} if (!typing() && !menuBox.open) draw(); }
    const want = split(next), have = new Map([...Object.values(cloud.got)].flatMap((m) => [...m])), jobs = [];
    for (const [p, v] of want) if (!have.has(p) || !same(canon(have.get(p)), canon(v))) jobs.push([p, v]);
    for (const p of have.keys()) if (!want.has(p)) jobs.push([p, null]);
    if (jobs.length) setState('Đang lưu…');
    for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(async ([p, v]) => { const d = cloud.db.doc(p), k = p === 'kho/chung' ? 'chung' : p.split('/')[1], was = cloud.got[k].get(p); await (v ? d.set(JSON.parse(JSON.stringify(v))) : d.delete()); const m = cloud.got[k], now = m.get(p); if (now !== undefined && !same(canon(now), canon(was))) return; v ? m.set(p, v) : m.delete(p); }));
    local_('goc', next); setState(`Đã lưu online lúc ${hm(new Date())}`);
  } catch (e) { setState(e?.code === 'quota_exceeded' ? 'Kho online đầy rồi. Dữ liệu vẫn còn trong máy này.' : 'Chưa lưu online được, em sẽ thử lại. Dữ liệu vẫn còn trong máy này.'); setTimeout(() => cloudSoon(), 20000); }
  cloud.busy = false; if (cloud.again) { cloud.again = false; cloudSoon(); }
};
const cloudOpen = async () => {
  if (!window.claude?.use) return;
  window.claude.use('downloads').then((d) => { saver = d; if (d) wake(); }).catch(() => {});
  setState('Đang mở kho online…');
  const store = await window.claude.use('db').catch(() => null); if (!store) { setState('Chưa mở được kho online. Dữ liệu đang nằm trong máy này.'); return; }
  cloud.db = store; const lost = () => { cloud.db = null; setState('Mất nối với kho online. Tải lại trang để nối lại, dữ liệu vẫn còn trong máy này.'); };
  const slow = setTimeout(() => setState('Kho online trả lời chậm. Dữ liệu vẫn còn trong máy này.'), 10000);
  const take = (k) => { if (k === 'chung' || Object.keys(cloud.got).length > LISTS.length) clearTimeout(slow); cloudSoon(250); };
  for (const k of LISTS) store.collection(`kho/${k}/i`).onSnapshot((s) => { if (s.metadata.fromCache) return; cloud.got[k] = new Map(s.docs.map((d) => [`kho/${k}/i/${d.id}`, d.data()])); take(k); }, lost);
  store.doc('kho/chung').onSnapshot((s) => { if (s.metadata.fromCache) return; cloud.got.chung = new Map(s.exists ? [['kho/chung', s.data()]] : []); take('chung'); }, lost);
};
// --- Của riêng cô chủ. Loại chi và cách trả tiền tự đặt
const catNames = () => db.cats || Object.keys(CATS), wayNames = () => (db.ways?.length ? db.ways : WAYS), KEEP = ['Trả nợ', 'Khác'];
const ownNames = (k) => (k === 'cats' ? catNames() : wayNames());
const pickOwn = (id, key, now) => {
  const list = ownNames(key), all = list.includes(now) || !now ? list : [now, ...list], s = h('select', { id, onchange: () => { box.hidden = s.value !== '+'; if (!box.hidden) i.focus(); } }, all.map((v) => h('option', { value: v, selected: v === now }, v)), h('option', { value: '+' }, 'Thêm loại mới…')), i = h('input', { maxLength: 40, placeholder: 'Tên loại mới', 'aria-label': 'Tên loại mới' }), box = h('div', { className: 'newone', hidden: true }, i);
  const real = () => { const t = i.value.trim(); return list.find((x) => sameName(x, t)) || t; };
  return { box: h('div', {}, s, box), get value() { return s.value === '+' ? real() : s.value; }, keep(use) { const t = real(); if (use && s.value === '+' && t && !list.includes(t)) db[key] = [...list, t]; } };
};
// A short list of names that can be renamed, removed, added to and reordered
const nameRows = (names, locked = [], hint = '') => {
  const ul = h('ul', { className: 'nr' }), row = (t) => { const lock = locked.includes(t), i = h('input', { value: t, maxLength: 80, disabled: lock, 'aria-label': t || hint, placeholder: hint }), li = h('li', {}, h('button', { type: 'button', className: 'quiet', 'aria-label': `Đưa ${t || 'dòng này'} lên`, onclick: () => { li.previousElementSibling?.before(li); } }, icon('M6 15l6-6 6 6')), i, lock ? h('small', {}, 'Cố định') : h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${t || 'dòng này'}`, onclick: () => li.remove() }, '×')); li.old = t; li.input = i; return li; };
  ul.append(...names.map(row));
  return { box: h('div', {}, ul, h('button', { type: 'button', className: 'ghost', onclick: () => { const li = row(''); ul.append(li); li.input.focus(); } }, 'Thêm dòng')), get rows() { return [...ul.children].map((li) => [li.old, li.input.value.trim()]).filter((x) => x[1]); } };
};
const ownSheet = (key) => {
  const cats = key === 'cats', was = ownNames(key), ed = nameRows(was, cats ? KEEP : [], cats ? 'Ví dụ: In ấn' : 'Ví dụ: Ví điện tử');
  sheet(cats ? 'Loại chi' : 'Cách trả tiền', cats ? 'Đổi tên thì các khoản cũ đổi theo. Xoá thì khoản cũ về "Khác".' : 'Đổi tên thì các khoản cũ đổi theo.', h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const rows = ed.rows, names = rows.map((x) => x[1]); if (!names.length) return warn('Giữ lại ít nhất một dòng nha.'); if (names.some((n, i) => names.findIndex((x) => sameName(x, n)) !== i)) return warn('Có hai dòng trùng tên.');
    const to = Object.fromEntries(was.map((t) => [t, rows.find((x) => x[0] === t)?.[1] || (cats ? 'Khác' : t)])), f = cats ? 'cat' : 'way'; closeSheet(); change('Đã lưu', () => { db[key] = names; for (const x of db.spends) if (x[f] && Object.hasOwn(to, x[f])) x[f] = to[x[f]]; });
  } }, ed.box, h('div', { className: 'btns' }, h('button', {}, 'Lưu'))));
};
const ownCard = () => h('section', { className: 'card' }, h('h2', {}, 'Danh sách của riêng mình'), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => ownSheet('cats') }, 'Loại chi'), h('button', { type: 'button', className: 'ghost', onclick: () => ownSheet('ways') }, 'Cách trả tiền'), h('button', { type: 'button', className: 'ghost', onclick: () => flowSheet() }, 'Bước làm mẫu')));

// --- Hai đồng hồ
const clockText = () => { const t = Date.now(), v = atZone(t, 'vn'), m = atZone(t, 'mel'); return `Việt Nam ${v[1]}, Melbourne ${m[1]}${m[0] !== v[0] ? ' ngày mai' : ''}`; };
const clockLine = () => h('p', { className: 'clk', id: 'gio' }, clockText());
setInterval(() => { const e = $('#gio'); if (e && !document.hidden) e.textContent = clockText(); }, 15000);

// --- Term: đóng lại thì điểm, bài và brainstorm cất nguyên vào term cũ
const termBar = () => h('div', { className: 'term' }, h('b', {}, db.termName || 'Term này'), h('button', { type: 'button', className: 'quiet', onclick: () => { const i = h('input', { maxLength: 40, value: db.termName || '', placeholder: 'Ví dụ: Term 1, 2027' }); sheet('Tên term', '', h('form', { className: 'edit', onsubmit: (e) => { e.preventDefault(); const v = i.value.trim(); closeSheet(); change('Đã lưu tên term', () => { db.termName = v; }); } }, field('Tên', i), h('div', { className: 'btns' }, h('button', {}, 'Lưu')))); } }, 'Đổi tên'), db.subs.length ? h('button', { type: 'button', className: 'quiet', onclick: () => closeTerm() }, 'Đóng term') : null);
const closeTerm = () => {
  const name = h('input', { maxLength: 40, value: db.termName || '', placeholder: 'Ví dụ: Term 1, 2027' }), ids = new Set(db.subs.map((s) => s.id)), works = db.works.filter((w) => ids.has(w.sub)), ideas = db.ideas.filter((x) => ids.has(x.sub)), open = works.filter((w) => w.state !== 'nop' && w.score == null).length, wait = works.filter((w) => w.state === 'nop' && w.score == null).length;
  const later_ = db.events.filter((e) => e.kind === 'hoc' && db.subs.some((s) => sameName(s.name, e.name)) && Date.parse(e.start) > Date.now()); let clear = later_.length > 0;
  sheet('Đóng term', `${db.subs.length} môn, ${works.length} bài, ${ideas.length} ý sẽ cất vào "Term cũ"`, banner('ra-truong.jpg'), h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const n = name.value.trim(); if (!n) return warn('Đặt tên term để sau này dễ tìm nha.'); closeSheet();
    change(`Đã đóng ${n}`, () => { const gone = new Set(works.map((w) => `works:${w.id}`)); const kill = new Set(clear ? later_.map((x) => x.id) : []); db.terms.push({ id: uid(), name: n, at: dayKey(), subs: db.subs, works, ideas, events: db.events.filter((x) => kill.has(x.id)), steps: db.tasks.filter((t) => !t.done && gone.has(t.of)) }); db.subs = []; db.works = db.works.filter((w) => !ids.has(w.sub)); db.ideas = db.ideas.filter((x) => !ids.has(x.sub)); db.tasks = db.tasks.filter((t) => t.done || !gone.has(t.of)); db.events = db.events.filter((x) => !kill.has(x.id)); db.termName = ''; });
  } }, field('Tên term', name), open || wait ? h('p', { className: 'bump' }, [open && `${open} bài chưa nộp`, wait && `${wait} bài chưa có điểm`].filter(Boolean).join(', ') + '. Đóng rồi vẫn mở lại được để ghi điểm.') : null, later_.length ? toggle('Xoá lịch học còn lại', `${later_.length} buổi của các môn này`, true, (x) => { clear = x; }) : null, h('div', { className: 'btns' }, h('button', {}, 'Đóng term'))));
};
const openTerm = (t) => sheet(t.name, `Đóng ngày ${dm(fromKey(t.at))}/${t.at.slice(0, 4)}`, t.subs.map((s) => { const ws = t.works.filter((w) => w.sub === s.id), g = grade(s, ws), fs = [s, ...ws].flatMap(filesOf); return h('div', { className: 'ot' }, h('div', { className: 'lr' }, h('h3', {}, s.name), h('b', {}, `${num(g.got)}/${num(g.gw)} điểm`)), h('ul', {}, ws.map((w) => h('li', { className: 'row' }, h('span', {}, w.name, h('small', {}, `${num(w.weight)}%`)), h('b', {}, w.score == null ? 'Chưa có điểm' : `${num(w.score)}%`)))), fs.length ? h('ul', {}, fs.map((f) => linkRow(f, ''))) : null); }),
  t.ideas.length ? h('details', { className: 'plus' }, h('summary', {}, `${t.ideas.length} ý brainstorm`), t.ideas.map((x) => h('p', { className: 'plan2' }, x.text))) : null,
  h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => { if (db.subs.some((a) => t.subs.some((b) => sameName(a.name, b.name)))) return warn('Term này đang có môn trùng tên. Đổi tên môn đó trước nha.'); closeSheet(); change(`Đã mở lại ${t.name}`, () => { if (!db.subs.length) db.termName = t.name; db.subs.push(...structuredClone(t.subs)); db.works.push(...structuredClone(t.works)); db.ideas.push(...structuredClone(t.ideas)); db.events.push(...structuredClone(t.events || [])); db.tasks.push(...structuredClone(t.steps || [])); db.terms = db.terms.filter((x) => x.id !== t.id); }); } }, 'Mở lại term này')));
const oldTerms = () => (db.terms.length ? h('section', { className: 'card' }, h('h2', {}, 'Term cũ'), h('ul', {}, [...db.terms].sort((a, b) => (a.at < b.at ? 1 : -1)).map((t) => h('li', { className: 'row' }, h('span', {}, h('b', {}, t.name), h('small', {}, t.subs.map((s) => `${s.name} ${num(grade(s, t.works.filter((w) => w.sub === s.id)).got)}`).join(', '))), h('button', { type: 'button', className: 'ghost', 'aria-label': `Xem ${t.name}`, onclick: () => openTerm(t) }, 'Xem'))))) : null);

// --- Bước làm sẵn: chia ngược từ ngày nộp, mỗi bước là một việc trong Lịch
const FLOWS = [{ id: 'thiet-ke', name: 'Bài thiết kế', steps: ['Đọc brief', 'Ý tưởng, typo, màu', 'Khung', 'Thiết kế', 'Soát và xuất file'] }, { id: 'viet', name: 'Bài viết', steps: ['Tìm tài liệu', 'Dàn ý', 'Viết nháp', 'Sửa và trích nguồn'] }];
const flowList = () => (db.flows.length ? db.flows : FLOWS);
const stepsOf = (ref) => db.tasks.filter((t) => t.of === ref).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.no || 0) - (b.no || 0)));
const stepText = (ref) => { const l = stepsOf(ref), n = l.find((t) => !t.done); return !l.length ? '' : n ? `${l.filter((t) => t.done).length}/${l.length} bước, kế tiếp: ${n.step || n.text}` : `Xong cả ${l.length} bước`; };
const stepOpen = new Set();
const stepList = (ref) => { const l = stepsOf(ref); return l.length ? h('details', { className: 'plus steps', open: stepOpen.has(ref), ontoggle: (e) => { if (e.target.isConnected) e.target.open ? stepOpen.add(ref) : stepOpen.delete(ref); } }, h('summary', {}, stepText(ref)), h('ul', {}, l.map((t) => { const id = `b-${t.id}`; return h('li', { className: 'row' + (t.done ? ' done' : '') }, h('input', { type: 'checkbox', id, checked: t.done, onchange: (e) => { const on = e.target.checked; if (sheetBox.open) closeSheet(); const o = db.tasks.find((x) => x.id === t.id); o.done = on; o.doneDay = on ? dayKey() : null; save(); draw(); if (on) cheerTasks(); } }), h('label', { htmlFor: id }, t.step || t.text, h('small', {}, dm(fromKey(t.day))))); }))) : null; };
const stepForm = (ref, name, due) => {
  const now = dayKey(), a = h('input', { type: 'date', value: now }), b = h('input', { type: 'date', value: due && due >= now ? due : shift(now, 7) }), list = h('ul', { className: 'nr' }), done = stepsOf(ref).filter((t) => t.done), kept = done.length; let flow = flowList()[0];
  const spread = () => { const rest = flow.steps.filter((s) => !done.some((t) => sameName(t.step || '', s))), todo = rest.length ? rest : flow.steps, n = todo.length, d = Math.max(0, gap(a.value || now, b.value || now)); list.replaceChildren(...todo.map((s, i) => { const t = h('input', { value: s, maxLength: 120, 'aria-label': `Bước ${i + 1}` }), k = h('input', { type: 'date', value: shift(a.value || now, n === 1 ? d : Math.round(d * (i + 1) / n)), 'aria-label': `Ngày của bước ${i + 1}` }), li = h('li', {}, t, k); li.get = () => [t.value.trim(), k.value]; return li; })); };
  a.onchange = b.onchange = spread; spread();
  sheet('Chia bước', name, h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const rows = [...list.children].map((x) => x.get()).filter((x) => x[0]); if (!rows.length) return warn('Chưa có bước nào.'); if (rows.some((x) => !x[1])) return warn('Bước nào cũng cần một ngày nha.'); closeSheet();
    change(`Đã chia ${rows.length} bước vào Lịch`, () => { db.tasks = db.tasks.filter((t) => t.of !== ref || t.done); rows.forEach(([step, day], i) => db.tasks.push({ id: uid(), text: `${step}: ${name}`, step, of: ref, no: i, day, done: false, doneDay: null })); });
  } }, field('Theo mẫu', h('select', { onchange: (e) => { flow = flowList().find((f) => f.id === e.target.value); spread(); } }, flowList().map((f) => h('option', { value: f.id }, f.name)))), h('div', { className: 'two' }, field('Bắt đầu', a), field('Xong trước', b)), list, kept ? h('p', { className: 'soft' }, `${kept} bước đã xong vẫn giữ, bước chưa xong thay bằng mấy bước này.`) : null, h('div', { className: 'btns' }, h('button', {}, 'Đưa vào Lịch'), h('button', { type: 'button', className: 'quiet', onclick: () => flowSheet() }, 'Sửa mẫu'))));
};
const flowSheet = (id) => {
  const l = flowList(), f = id === '+' ? { id: uid(), name: '', steps: ['', '', ''] } : l.find((x) => x.id === id) || l[0], name = h('input', { value: f.name, maxLength: 60, placeholder: 'Ví dụ: Bộ social' }), ed = nameRows(f.steps, [], 'Tên bước');
  const store = (fn) => () => { if (!db.flows.length) db.flows = structuredClone(FLOWS); fn(); };
  sheet('Bước làm mẫu', '', field('Mẫu', h('select', { onchange: (e) => flowSheet(e.target.value) }, l.map((x) => h('option', { value: x.id, selected: x.id === f.id }, x.name)), h('option', { value: '+', selected: id === '+' }, 'Thêm mẫu mới…'))), h('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault(); const n = name.value.trim(), steps = ed.rows.map((x) => x[1]); if (!n) return warn('Đặt tên mẫu giúp em nha.'); if (!steps.length) return warn('Mẫu cần ít nhất một bước.'); closeSheet(); change(`Đã lưu mẫu ${n}`, store(() => { const o = db.flows.find((x) => x.id === f.id); if (o) Object.assign(o, { name: n, steps }); else db.flows.push({ id: f.id, name: n, steps }); }));
  } }, field('Tên mẫu', name), ed.box, h('div', { className: 'btns' }, h('button', {}, 'Lưu'), id !== '+' && l.length > 1 && h('button', { type: 'button', className: 'quiet', onclick: () => { closeSheet(); change(`Đã xoá mẫu ${f.name}`, store(() => { db.flows = db.flows.filter((x) => x.id !== f.id); })); } }, 'Xoá mẫu'))));
};

// --- Độ bận: giờ có sẵn trong lịch cộng với giờ dự tính của bài và việc
const hourBox = (o) => { const i = h('input', { autocomplete: 'off', inputMode: 'decimal', value: o?.hours ? num(o.hours) : '', placeholder: '12' }); return { box: field('Cần khoảng mấy giờ làm', i), get value() { const t = i.value.trim().replace(',', '.'); const n = t ? +t : 0; return n >= 0 && n <= 500 ? n : NaN; } }; };
const spreadHours = (map, due, hrs, sign = 1) => { const now = dayKey(), end = due < now ? now : due, n = gap(now, end) + 1; for (let i = 0; i < n && i < 400; i++) { const k = shift(now, i); map.set(k, (map.get(k) || 0) + sign * hrs / n); } };
const restHours = (o, ref) => { const l = stepsOf(ref), d = l.filter((t) => t.done).length; return (o.hours || 0) * (l.length ? 1 - d / l.length : 1); };
const loads = (extra) => {
  const map = new Map(); let blank = 0;
  for (const w of openWorks()) { if (!w.hours || !w.due) blank++; else spreadHours(map, dayKey(new Date(w.due)), restHours(w, `works:${w.id}`)); }
  for (const j of db.jobs) if (jobOpen(j) && j.state !== 'gui' && j.id !== extra?.id) { if (!j.hours || !j.due) blank++; else spreadHours(map, j.due, restHours(j, `jobs:${j.id}`)); }
  if (extra?.due && extra.hours) spreadHours(map, extra.due, extra.hours);
  const mon = weekOf(dayKey())[0];
  return { blank, weeks: [0, 7, 14, 21].map((n) => { const days = weekOf(shift(mon, n)); return { from: days[0], sum: days.reduce((t, k) => t + busyHours(plan(k)) + (map.get(k) || 0), 0) }; }) };
};
const weekName = (w, i) => (i ? `Tuần ${dm(fromKey(w.from))}` : 'Tuần này');
const capForm = () => { const i = h('input', { type: 'number', inputMode: 'numeric', min: 1, max: 120, value: db.cap || '', placeholder: '40' }); sheet('Mỗi tuần làm được mấy giờ?', 'Tính cả giờ học, giờ dạy và giờ làm bài', h('form', { className: 'edit', noValidate: true, onsubmit: (e) => { e.preventDefault(); const n = +i.value; if (!(n >= 1 && n <= 120)) return warn('Điền từ 1 tới 120 nha.'); closeSheet(); change('Đã lưu', () => { db.cap = n; }); } }, field('Số giờ', i), h('div', { className: 'btns' }, h('button', {}, 'Lưu')))); };
const loadCard = (quiet) => {
  if (!db.cap) return quiet ? null : h('section', { className: 'card ld' }, h('h2', {}, 'Độ bận mỗi tuần'), h('p', { className: 'soft' }, 'Cho em biết một tuần làm được mấy giờ, em báo tuần nào quá tải.'), h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: capForm }, 'Đặt số giờ')));
  const { weeks, blank } = loads(), over = weeks.findIndex((w) => w.sum > db.cap + 0.05);
  return h('section', { className: 'card ld' }, h('div', { className: 'lr' }, h('h2', {}, 'Độ bận mỗi tuần'), h('button', { type: 'button', className: 'quiet', onclick: capForm }, `${db.cap} giờ`)), over >= 0 && banner('ngu-guc.jpg'), h('p', {}, h('b', {}, over < 0 ? 'Bốn tuần tới vẫn vừa sức.' : `${weekName(weeks[over], over)} quá ${num(weeks[over].sum - db.cap)} giờ, khoan nhận thêm việc nha.`)),
    weeks.map((w, i) => h('div', { className: 'lw' + (w.sum > db.cap + 0.05 ? ' over' : '') }, h('span', {}, weekName(w, i)), h('div', { className: 'pg' }, h('i', { style: `width:${Math.min(100, w.sum / db.cap * 100)}%` })), h('b', {}, `${num(w.sum)} giờ`))), blank ? h('p', { className: 'soft' }, `${blank} bài hoặc việc chưa ghi giờ hay hạn nên chưa tính.`) : null);
};
const fitText = (j, due, hrs) => {
  if (!db.cap || !due || !(hrs > 0) || due < dayKey()) return ''; const a = loads({ id: j?.id, due, hours: hrs }).weeks, i = a.findIndex((w) => w.sum > db.cap + 0.05);
  return i < 0 ? 'Thêm việc này vẫn vừa sức.' : `Có việc này thì ${weekName(a[i], i).toLowerCase()} lên ${num(a[i].sum)}/${db.cap} giờ.`;
};

// --- Gõ nhanh: đọc một câu, đoán là gì, cho xem lại rồi mới lưu
const plainText = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const readLine = (raw) => {
  const now = dayKey(), out = { type: '', name: '', day: '', time: '', end: '', amount: 0, cur: 'VND', weight: null }; let t = ` ${raw.normalize('NFC').replace(/\s+/g, ' ').trim()} `;
  // Marks are stripped one letter at a time, so a place in the plain text is the same place in the real one
  const flat = () => [...t].map((c) => { const x = plainText(c); return x.length === 1 ? x : ' '; }).join(''), cut = (re, fn) => { const f = flat(); if ([...t].length !== f.length) return; for (const m of f.matchAll(new RegExp(re.source, 'g'))) { const a = [...t]; if (fn(m, a.slice(m.index, m.index + m[0].length).join('')) === false) continue; a.splice(m.index, m[0].length, ' '); t = a.join(''); return; } };
  const wk = { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 }, next = (d, more) => { let n = (d - fromKey(now).getDay() + 7) % 7; if (more) { const mon = weekOf(now)[0]; return shift(mon, 7 + (d + 6) % 7); } return shift(now, n); }, real = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? dayKey(x) : ''; };
  cut(/(?<= )(\d{1,3}(?:[.,]\d)?) ?%(?= )/, (m) => { const n = +m[1].replace(',', '.'); if (n > 100) return false; out.weight = n; });
  // "tối mai 8h", "chiều nay": the part of the day may stand away from the hour
  let part_ = '', partWas = '';
  cut(/(?<= )(sang|trua|chieu|toi|dem|khuya) (?:(nay)|(?=(?:mai|ngay mai|hom nay|mot|ngay kia|hom qua|thu (?:hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|chu nhat|cn) )|(?=\d{1,2}(?:h|g| gio|:)))/, (m, was) => {
    const w = was.trim().split(' ')[0].toLowerCase(), ok = { sang: 'sáng', trua: 'trưa', chieu: 'chiều', toi: 'tối', dem: 'đêm', khuya: 'khuya' }[m[1]]; if (w !== m[1] && w !== ok) return false;
    if (m[2] && !/nay$/i.test(was)) return false; if (/\d(?:h|g|:| gio)\d{0,2} $/.test(flat().slice(0, m.index)) && /^\d/.test(flat().slice(m.index + m[0].length))) return false;
    part_ = m[1]; if (!m[2] && / an $/.test(flat().slice(0, m.index))) return false; partWas = ok; if (m[2]) out.day = now;
  });
  const clockRe = '(\\d{1,2})(?:h|g| gio|:)(\\d{2})?', hour = (a, b, part = part_) => { let n = +a; if (part && /toi|chieu/.test(part) && n < 12) n += 12; if (part && /dem|khuya/.test(part)) n = n === 12 ? 0 : n > 5 && n < 12 ? n + 12 : n; if ((part === 'trua' && n < 3) || (!part && n > 0 && n < 6)) n += 12; return n < 24 && +(b || 0) < 60 ? `${pad(n)}:${pad(+(b || 0))}` : ''; };
  cut(new RegExp(`(?<= )(?:luc )?${clockRe} ?(?:-|–|toi|den) ?${clockRe}(?: (sang|trua|chieu|toi|dem|khuya))?(?= )`), (m) => { const a = hour(m[1], m[2], m[5]), b = hour(m[3], m[4], m[5]); if (!a || !b || b <= a) return false; out.time = a; out.end = b; });
  if (!out.time) cut(new RegExp(`(?<= )(?:luc )?${clockRe}(?: (sang|trua|chieu|toi|dem|khuya))?(?= )`), (m) => { if (!(out.time = hour(m[1], m[2], m[3]))) return false; });
  cut(/(?<= )(?:ngay |han )?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}))?(?= )/, (m) => { const y = +now.slice(0, 4); let k = real(+m[3] || y, +m[2], +m[1]); if (k && !m[3] && gap(now, k) < -180) k = real(y + 1, +m[2], +m[1]); if (!k) return false; out.day = k; });
  if (!out.day) cut(/(?<= )(?:thu (hai|ba|tu|nam|sau|bay|[2-7])|t([2-7])|(chu nhat|cn))( tuan sau| tuan toi)?(?= )/, (m, was) => { if (m[1] === 'tu' && !/tư/i.test(was)) return false; out.day = next(m[3] ? 0 : wk[m[1] || m[2]], m[4]); });
  if (!out.day) cut(/(?<= )(hom nay|ngay mai|mai|ngay kia|mot|hom qua)(?= )/, (m, was) => { if (m[1] === 'mot' && !/mốt/i.test(was)) return false; if (m[1] === 'mai' && (!/mai/i.test(was) || (was === 'Mai' && m.index > 1))) return false; out.day = shift(now, { 'hom nay': 0, 'ngay mai': 1, mai: 1, 'ngay kia': 2, mot: 2, 'hom qua': -1 }[m[1]]); });
  if (!out.day) cut(/(?<= )(\d{1,3}) ngay nua(?= )/, (m) => { out.day = shift(now, +m[1]); });
  cut(/(?<= )a?\$ ?(\d[\d.,]*k?)(?= )|(?<= )(\d[\d.,]*k?) ?(?:aud|\$|dollar|do uc|do)(?= )/, (m, was) => { if (/do$/.test(m[0]) && !/đô$/i.test(was)) return false; const n = amountOf((m[1] || m[2]).replace(/[.,]$/, ''), 'AUD'); if (!(n > 0)) return false; out.amount = n; out.cur = 'AUD'; });
  if (!out.amount) cut(/(?<= )(\d[\d.,]*) ?(k|tr|trieu|nghin|ngan)(\d{1,3})?d?(?= )|(?<= )(\d{1,3}(?:[.,]\d{3})+) ?d?(?= )/, (m) => { const n = m[4] ? amountOf(m[4], 'VND') : amountOf(m[1] + (m[2] === 'trieu' ? 'tr' : /ng/.test(m[2]) ? 'k' : m[2]) + (m[3] || ''), 'VND'); if (!(n > 0)) return false; out.amount = n; });
  const p = flat(), has = (re) => re.test(p), sub = db.subs.find((s) => p.includes(` ${plainText(s.name)} `));
  out.sub = sub?.id || '';
  const art_ = has(/ (logo|poster|flyer|banner|menu|brochure|bo nhan dien|khach|sticker|danh thiep|bao bi|nhan san pham) /) && !has(/ (mua|in|tra) /), dues_ = payables();
  out.pay = [...dues_].map((x) => [x, plainText(x.name).split(/[ ,]+/).filter((w) => w.length > 1 && !['tra', 'no', 'tien', 'gop', 'cho', 'coc', 'khach'].includes(w) && p.includes(` ${w} `)).length]).sort((a, b) => b[1] - a[1]).find((x) => x[1])?.[0].id || '';
  out.type = out.amount && has(/ (tra no|tra bot|tra tien no) /) ? (dues_.length ? 'tra' : 'chi') : out.amount && has(/ (coc|nhan coc|dat coc|tra tien) /) && dues_.length && out.pay ? 'tra' : out.amount && has(/ (luong|thu|nhan|coc) /) && !has(/ (mua|nhan san pham) /) ? 'thu' : out.amount && has(/ (nop tien|dong tien|tien nha|tien dien|tien nuoc|tien mang|hoc phi) /) ? 'chi' : has(/ pte /) ? 'pte' : out.weight != null || has(/ (nop|essay|assignment|deadline|quiz|bai tap) /) ? 'bai' : has(/ (no|muon|cho muon) /) && out.amount ? 'no' : out.time && !out.amount && has(/ (hop|gap|hen|call|meeting) /) ? 'lich' : art_ ? 'graphic' : out.amount ? 'chi' : out.time || (has(/ (hoc|hop|gap|hen) /) && out.day) ? 'lich' : 'viec';
  if (out.type === 'bai') cut(/(?<= )(han nop|deadline|nop)(?= )/, () => {});
  out.owe = has(/ (no minh|no em|no toi|no tui) /) || has(/ cho [^ ]+ muon | cho muon /) ? 'nhan' : 'tra';
  const up = (x) => x.replace(/^./, (c) => c.toUpperCase());
  out.name = up(t.replace(/\s+/g, ' ').trim().replace(/^[,.\-: ]+|[,\-: ]+$/g, '')); if (partWas && !out.time && !out.amount && out.name) out.name += `, buổi ${partWas}`; if (out.type === 'pte') out.name = up(out.name.replace(/^(dạy )?(lớp )?pte\b[ ,:]*/i, ''));
  return out;
};
const TYPES = { viec: 'Việc', lich: 'Lịch', bai: 'Bài nộp', graphic: 'Graphic', pte: 'PTE', chi: 'Chi', thu: 'Thu', no: 'Nợ mới', tra: 'Trả bớt' };
// What is still owed either way, so a typed payment lands on the right line instead of making a new one
const payables = () => [...db.debts.map((d) => ({ id: `no:${d.id}`, name: d.name, cur: d.cur || 'VND', left: debtState(d).left, text: d.side === 'tra' ? 'Mình trả' : 'Họ trả mình' })), ...db.jobs.map((j) => ({ id: `viec:${j.id}`, name: [j.name, j.client].filter(Boolean).join(', '), cur: j.cur || 'VND', left: jobLeft(j), text: 'Khách trả' }))].filter((x) => x.left > 0);
const quickSheet = (raw) => {
  const r = readLine(raw), now = dayKey(), payList = payables(); let pay, type = r.type, kind = local_('loai') || 'hoc', owe = r.owe, cur = r.cur;
  const moneyCur = () => (type === 'tra' ? payList.find((x) => x.id === (pay ? pay.value : r.pay || payList[0]?.id))?.cur || 'VND' : ['chi', 'thu', 'no', 'graphic'].includes(type) ? cur : 'VND');
  const name = h('input', { maxLength: 120, value: r.name }), day = h('input', { type: 'date', value: r.day }), t1 = h('input', { type: 'time', value: r.time }), t2 = h('input', { type: 'time', value: r.end }), money_ = cashBox('Số tiền', r.amount, '', () => moneyCur()), weight = h('input', { inputMode: 'decimal', value: r.weight ?? '', placeholder: '40' }), sub = h('select', {}, db.subs.map((s) => h('option', { value: s.id, selected: s.id === r.sub }, s.name)));
  const curBox = choose('Loại tiền', CURS, cur, (x) => { cur = x; money_.redo(); look(); });
  pay = h('select', { onchange: () => money_.redo() }, payList.map((x) => h('option', { value: x.id, selected: x.id === r.pay }, `${x.text}: ${x.name}, còn ${inCur(x.left, x.cur)}`))); const payBox = field('Cho khoản nào', pay);
  const nameBox = field('Tên', name), dayBox = field('Ngày', day), timeBox = h('div', { className: 'two' }, field('Bắt đầu', t1), field('Kết thúc', t2)), subBox = h('div', { className: 'two' }, field('Môn', sub), field('Chiếm bao nhiêu %', weight)), kindBox = choose('Loại lịch', Object.entries(KINDS).filter(([k]) => k !== 'pte'), kind, (x) => { kind = x; }), oweBox = choose('Ai nợ', [['tra', 'Mình nợ'], ['nhan', 'Người ta nợ mình']], owe, (x) => { owe = x; }), note = h('p', { className: 'soft', role: 'status' });
  const look = () => {
    dayBox.hidden = false; payBox.hidden = type !== 'tra'; nameBox.hidden = type === 'tra'; timeBox.hidden = !['lich', 'pte', 'bai'].includes(type); t2.parentNode.hidden = type === 'bai'; money_.box.hidden = !['graphic', 'chi', 'thu', 'no', 'tra'].includes(type); curBox.hidden = !['chi', 'thu', 'no', 'graphic'].includes(type); subBox.hidden = type !== 'bai' || !db.subs.length; kindBox.hidden = type !== 'lich'; oweBox.hidden = type !== 'no';
    $('label', nameBox).textContent = type === 'pte' ? 'Nội dung dạy' : type === 'no' ? 'Ai, nợ gì' : 'Tên'; $('label', dayBox).textContent = ['bai', 'graphic', 'no'].includes(type) ? 'Hạn' : 'Ngày'; $('label', timeBox).textContent = type === 'bai' ? 'Giờ nộp' : 'Bắt đầu';
    const k = day.value, due = k && type === 'bai' ? fromSchool(k, t1.value || '23:59') : ''; note.textContent = type === 'bai' && !db.subs.length ? 'Chưa có môn nào. Bấm Lưu thì em mở chỗ thêm môn trước.' : due ? `${t1.value || '23:59'} giờ Melbourne, trên máy này là ${title(dayKey(new Date(due)))}, ${hm(new Date(due))}.` : k ? `${title(k)}${gap(now, k) ? `, ${leftText(gap(now, k))}` : ', hôm nay'}.` : '';
  };
  const save_ = () => {
    const n = name.value.trim(), k = day.value, a = money_.value; if (!n && !['pte', 'tra'].includes(type)) return warn('Điền tên giúp em nha.'); if (!k && ['lich', 'pte'].includes(type)) return warn('Chọn ngày giúp em nha.');
    if (['chi', 'thu', 'no', 'tra'].includes(type) && !(a > 0)) return warn('Điền số tiền giúp em nha.'); if (type === 'graphic' && !(a >= 0)) return warn('Số tiền này em chưa đọc được.');
    const from = t1.value, to = t2.value || (from && from < '23:00' ? `${pad(+from.slice(0, 2) + 1)}${from.slice(2)}` : '23:59'); if (['lich', 'pte'].includes(type) && from && to <= from) return warn('Giờ kết thúc phải sau giờ bắt đầu.'); if (type === 'pte' && !from) return warn('Buổi dạy cần giờ bắt đầu nha.');
    if (type === 'bai' && !db.subs.length) { subForm(); return; } const w = weight.value.trim() ? +weight.value.replace(',', '.') : 0; if (type === 'bai' && !(w >= 0 && w <= 100)) return warn('% của bài từ 0 tới 100 nha.');
    const owed = type === 'tra' && payList.find((x) => x.id === pay.value); if (type === 'tra') { if (!owed) return warn('Chưa có khoản nào đang nợ.'); if (a > owed.left) return warn(`Khoản này chỉ còn ${inCur(owed.left, owed.cur)}.`); }
    const add = { tra: () => { const [w, id] = owed.id.split(':'), base = { id: uid(), day: k || now, amount: a, cur: owed.cur || 'VND', way: wayNames()[0] }; if (w === 'viec') { const j = db.jobs.find((x) => x.id === id); db.spends.push({ ...base, id: `job-${id}-${uid()}`, job: id, kind: 'thu', name: a < owed.left ? `${j.name}, một phần` : j.name }); } else { const d = db.debts.find((x) => x.id === id); db.spends.push(d.side === 'tra' ? { ...base, debt: id, kind: 'chi', cat: 'Trả nợ', name: `Trả nợ: ${d.name}` } : { ...base, debt: id, kind: 'thu', name: `Nhận nợ: ${d.name}` }); } }, viec: () => db.tasks.push({ id: uid(), text: n, day: k || now, done: false, doneDay: null }), lich: () => db.events.push({ id: uid(), kind, name: n, note: '', files: [], day: k, allDay: !from, start: iso(k, from || ''), ...(from ? { end: iso(k, to) } : {}) }), bai: () => db.works.push({ id: uid(), sub: sub.value, name: n, weight: w, due: k ? fromSchool(k, from || '23:59') : '', mel: true, state: '', score: null, files: [] }), graphic: () => db.jobs.push({ id: uid(), cur, name: n, client: '', price: a, due: k, note: '', state: '', files: [] }), pte: () => db.sessions.push({ id: uid(), start: iso(k, from), end: iso(k, to), plan: n, homework: '', note: '', state: '', ready: false }),
      chi: () => db.spends.push({ id: uid(), kind: 'chi', day: k || now, name: n, amount: a, cur, way: wayNames()[0], cat: guessCat(n) }), thu: () => db.spends.push({ id: uid(), kind: 'thu', day: k || now, name: n, amount: a, cur, way: wayNames()[0] }), no: () => db.debts.push({ id: uid(), cur, side: owe, name: n, total: a, before: 0, monthly: 0, due: k, remind: true, note: '' }) }[type];
    if (type === 'lich') local_('loai', kind); closeSheet(); for (const i of document.querySelectorAll('.qk input')) i.value = ''; change(`Đã thêm vào ${{ viec: 'Việc', lich: 'Lịch', bai: 'Đi học', graphic: 'Đi làm', pte: 'Dạy PTE', chi: 'Chi', thu: 'Thu', no: 'Nợ', tra: 'Thu chi, khoản kia tự giảm' }[type]}`, add);
  };
  const types = h('div', { className: 'ty', role: 'group', 'aria-label': 'Đây là gì' }, Object.entries(TYPES).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === type), onclick: (e) => { type = k; for (const b of types.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); money_.redo(); look(); } }, t)));
  sheet('Xem lại rồi lưu', raw, types, h('form', { className: 'edit', noValidate: true, oninput: look, onsubmit: (e) => { e.preventDefault(); save_(); } }, payBox, nameBox, curBox, money_.box, subBox, dayBox, timeBox, kindBox, oweBox, note, h('div', { className: 'btns' }, h('button', {}, 'Lưu')))); look();
};
const guessCat = (n) => { const p = ` ${plainText(n)} `, hit = catNames().find((c) => p.includes(` ${plainText(c)} `)), g = { 'Ăn uống': / (an|uong|pho|com|bun|ca phe|cafe|tra sua|banh|tra|sang|trua) /, 'Đi lại': / (grab|xe|xang|ve tau|bus|tram|uber|taxi) /, 'Mon & Bèo': / (mon|beo|hat cho|thu y) /, 'Nhà cửa': / (dien|nuoc|mang|tien nha|thue nha|tien tro|rent) / }; return hit || Object.keys(g).find((c) => catNames().includes(c) && g[c].test(p)) || (catNames().includes('Khác') ? 'Khác' : catNames()[0]); };
const quickBar = () => { const i = h('input', { className: 'keep', id: 'go-nhanh', autocomplete: 'off', enterKeyHint: 'go', maxLength: 300, placeholder: 'Gõ nhanh: logo 2tr thứ 6', 'aria-label': 'Gõ nhanh' }); return h('form', { className: 'add qk', onsubmit: (e) => { e.preventDefault(); if (i.value.trim()) quickSheet(i.value.trim()); else i.focus(); } }, i, h('button', {}, 'Thêm')); };

// --- Trang Nhà theo ý mình
const HOME = { han: 'Sắp tới hạn', viec: 'Việc hôm nay', phong: 'Nút vào các phòng', thang: 'Lịch tháng', dem: 'Đếm ngược', tuan: '7 ngày tới', tai: 'Độ bận mỗi tuần', pte: 'Buổi dạy tới', no: 'Nhắc tiền', ghi: 'Ghi nhanh', sao: 'Tử vi' }, ONLY = { phong: 'điện thoại', thang: 'máy tính', ghi: 'máy tính' };
const HOME0 = ['phong', 'thang', 'pte', 'ghi', 'dem', 'sao', 'han', 'tai', 'no', 'viec', 'tuan'];
const homeOrder = () => { const o = (db.home?.order || HOME0).filter((k) => HOME[k]); return [...new Set([...o, ...HOME0])]; };
const homeOn = (k) => !(db.home?.hide || []).includes(k), homeShown = () => homeOrder().filter(homeOn);
const homeSet = (order, hide, at) => { change('Đã xếp lại trang Nhà', () => { db.home = { order, hide }; }); $(at)?.focus(); };
const homeCard = () => { const o = homeOrder(), hide = db.home?.hide || []; return h('section', { className: 'card' }, h('h2', {}, 'Trang Nhà'), h('p', { className: 'soft' }, 'Bấm mũi tên để đổi chỗ, gạt nút để ẩn hay hiện.'), h('ul', { className: 'hm' }, o.map((k, i) => h('li', {}, h('button', { type: 'button', className: 'quiet', id: `len-${k}`, disabled: !i, 'aria-label': `Đưa ${HOME[k]} lên`, onclick: () => { const n = [...o]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; homeSet(n, hide, `#len-${k}`); } }, icon('M6 15l6-6 6 6')), h('button', { type: 'button', className: 'quiet', id: `xuong-${k}`, disabled: i === o.length - 1, 'aria-label': `Đưa ${HOME[k]} xuống`, onclick: () => { const n = [...o]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; homeSet(n, hide, `#xuong-${k}`); } }, icon('M6 9l6 6 6-6')), h('label', { htmlFor: `hien-${k}` }, HOME[k], ONLY[k] && h('small', {}, `Chỉ có trên ${ONLY[k]}`)), h('input', { type: 'checkbox', className: 'sw', id: `hien-${k}`, checked: !hide.includes(k), onchange: (e) => homeSet(o, e.target.checked ? hide.filter((x) => x !== k) : [...hide, k], `#hien-${k}`) })))),
  toggle(theme().plain ? 'Lời nhắn ở trang Nhà' : 'Mon và Bèo nói chuyện', 'Khen khi nộp bài, dạy xong, hết việc', db.pets !== false, (x) => change(theme().plain ? (x ? 'Đã bật lời nhắn' : 'Đã tắt lời nhắn') : x ? 'Mon và Bèo nói lại rồi' : 'Mon và Bèo im lặng', () => { db.pets = x; })), db.home ? h('div', { className: 'btns' }, h('button', { type: 'button', className: 'quiet', onclick: () => change('Trang Nhà về như cũ', () => { delete db.home; }) }, 'Về như cũ')) : null); };

// --- Mon và Bèo
const lastSeen = local_('lan-cuoi'), awayDays = lastSeen ? gap(lastSeen, dayKey()) : 0; local_('lan-cuoi', dayKey());
const petMood = () => {
  const now = dayKey(), late = allDue().filter((x) => x.late).length, today = tasksOn(now), open = today.filter((t) => !t.done).length, due = openWorks().find((w) => w.due && !isLate(w) && dayKey(new Date(w.due)) === now), t = new Date().getHours();
  if (awayDays >= 3) return ['kiss', 'Mừng cô chủ về nhà! Từ từ coi lại thôi, không gấp.'];
  if (due) return ['todo', `Hôm nay nộp ${due.name}, ${theme().plain ? 'mình canh giờ nha' : 'tụi em ngồi canh cho'}.`];
  if (late) return ['peek', `Có ${late} thứ trễ rồi, mình gỡ từng cái một nha.`];
  if (today.length && !open) return ['idle', theme().plain ? 'Hết việc hôm nay rồi, pha ấm trà ngồi hiên thôi.' : 'Hết việc hôm nay rồi, ra ôm tụi em đi!'];
  if (db.cap && loads().weeks[0].sum > db.cap) return ['tired', 'Tuần này hơi nặng, nhớ nghỉ giữa giờ nha.'];
  if (t >= 23 || t < 5) return ['idle', theme().plain ? 'Khuya rồi, tắt đèn đi ngủ thôi.' : 'Khuya rồi, tụi em buồn ngủ rồi nè.'];
  return open ? ['todo', `Còn ${open} việc, làm xong mình đi dạo nha.`] : ['rich', theme().plain ? 'Hôm nay thảnh thơi, ra hiên hóng gió nha.' : 'Hôm nay thảnh thơi, chơi với tụi em không?'];
};
const petSay = () => (db.pets === false ? '' : petMood()[1]);
const petRow = () => { if (db.pets === false) return null; const [s, t] = petMood(); return h('div', { className: 'pet' }, stk(s), h('p', {}, t)); };
let cheerTimer;
const cheer = (text, role) => { if (db.pets === false) return; const b = $('#khen'); setTimeout(() => { b.replaceChildren(...[stk(role), h('b', {}, text)].filter(Boolean)); b.hidden = false; popBox.hidden = true; clearTimeout(cheerTimer); cheerTimer = setTimeout(() => { b.hidden = true; }, 3200); }, 30); };
const cheerTasks = () => { const l = tasksOn(dayKey()); if (l.length && l.every((t) => t.done)) cheer('Hết việc hôm nay rồi!', 'done'); };

// --- Lớp PTE
const filesOf = (s) => (Array.isArray(s.files) ? s.files : []).filter((f) => /^https:\/\//.test(f.url));
const fileLinks = (s) => filesOf(s).length ? h('div', { className: 'links files' }, filesOf(s).map((f) => h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, f.name))) : null;
const fileBox = (s) => {
  const url = h('input', { className: 'keep', inputMode: 'url', autocomplete: 'off', placeholder: 'Dán link vào đây', 'aria-label': 'Link file' }), name = h('input', { className: 'keep', maxLength: 80, placeholder: 'Tên file', 'aria-label': 'Tên file' });
  const list = filesOf(s), put = (next, text) => { openId = s.id; change(text, () => { db.sessions.find((x) => x.id === s.id).files = next; }); };
  return h('div', { className: 'filebox' }, h('label', {}, 'File dạy'), list.length ? h('ul', { className: 'links' }, list.map((f) => h('li', {}, h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, f.name), h('button', { type: 'button', className: 'ghost x', 'aria-label': `Gỡ ${f.name}`, onclick: () => put(s.files.filter((x) => x !== f), `Đã gỡ ${f.name} khỏi buổi này`) }, '×')))) : h('p', { className: 'soft' }, 'Buổi này chưa có file nào.'),
    h('details', { className: 'plus' }, h('summary', {}, 'Thêm file'), h('form', { className: 'cdadd', onsubmit: (e) => {
      e.preventDefault(); let u = url.value.trim(); if (/^[\w-]+(\.[\w-]+)+\//.test(u)) u = 'https://' + u;
      try { if (new URL(u).protocol !== 'https:') throw 0; } catch { toast('Link phải bắt đầu bằng https:// nha.'); url.focus(); return; }
      put([...(s.files || []), { id: uid(), name: name.value.trim() || new URL(u).hostname.replace('www.', ''), url: u }], 'Đã thêm file');
    } }, name, url, h('button', {}, 'Thêm'))));
};
const editor = (s) => {
  const field = (key, label, rows) => { const id = `${key}-${s.id}`; return [h('label', { htmlFor: id }, label), h('textarea', { id, rows, value: s[key] || '', oninput: (e) => { s[key] = e.target.value; save(); } })]; };
  const mark = (state) => () => markLesson(s, state);
  const time = (key, label) => { const id = `${key}-${s.id}`; return h('div', {}, h('label', { htmlFor: id }, label), h('input', { type: 'datetime-local', id, value: local(s[key]), onchange: (e) => {
    const d = new Date(e.target.value); if (isNaN(d)) return; const was = new Date(s.end) - new Date(s.start);
    if (key === 'start') { const len = new Date(s.end) - new Date(s.start); s.start = d.toISOString(); s.end = new Date(+d + len).toISOString(); }
    else if (+d > +new Date(s.start)) s.end = d.toISOString();
    else { toast('Giờ kết thúc phải sau giờ bắt đầu.'); e.target.value = local(s.end); return; }
    const p = s.state === 'day' && db.spends.find((x) => x.id === 'pte-' + s.id); if (p) { { const n = p.amount / was * (new Date(s.end) - new Date(s.start)); if (was > 0 && Number.isFinite(n)) p.amount = p.cur === 'AUD' ? cent(n) : Math.round(n); } p.day = dayKey(new Date(s.start)); p.name = `Dạy PTE ${dm(new Date(s.start))}`; }
    save(); draw();
  } })); };
  return h('div', { className: 'edit' }, fileBox(s), field('prep', 'Cần chuẩn bị', 2), field('plan', 'Nội dung dạy', 2), field('homework', 'Bài về nhà', 2), field('note', 'Ghi chú', 1),
    h('div', { className: 'two' }, time('start', 'Bắt đầu'), time('end', 'Kết thúc')),
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!s.ready, onchange: (e) => { s.ready = e.target.checked; save(); } }), 'Đã soạn bài'),
    h('div', { className: 'btns' }, s.state === 'day' || s.state === 'nghi'
      ? h('button', { type: 'button', className: 'ghost', onclick: mark('') }, s.state === 'day' ? 'Bỏ đánh dấu đã dạy' : 'Dạy lại buổi này')
      : [h('button', { type: 'button', onclick: mark('day') }, 'Dạy xong'), h('button', { type: 'button', className: 'ghost', onclick: mark('nghi') }, 'Nghỉ buổi này')],
      h('button', { type: 'button', className: 'quiet', onclick: () => change(db.spends.some((x) => x.id === 'pte-' + s.id) ? 'Đã xoá buổi này và tiền buổi này trong Thu' : 'Đã xoá buổi này', () => { db.sessions = db.sessions.filter((x) => x.id !== s.id); db.spends = db.spends.filter((x) => x.id !== 'pte-' + s.id); }) }, 'Xoá')));
};
const line = (s) => { const d = new Date(s.start); const box = h('details', { className: s.state === 'nghi' ? 'off' : '', open: openId === s.id }, h('summary', {}, h('b', {}, `${SHORT[d.getDay()]} ${dm(d)}`), h('span', {}, s.state === 'nghi' ? 'Nghỉ' : `${number(s)}: ${planText(s) || 'chưa có nội dung'}`)));
  // The form is built when the row is first opened
  const fill = () => { if (box.open && box.children.length === 1) box.append(editor(s)); };
  box.addEventListener('toggle', () => { if (box.open) openId = s.id; else if (openId === s.id) openId = null; fill(); });
  fill(); return box; };

const pte = () => {
  const all = sessions(), now = new Date(), n = nextOne();
  const waiting = all.filter((s) => !s.state && new Date(s.end) <= now);
  const later = all.filter((s) => !s.state && new Date(s.end) > now && s !== n);
  const past = all.filter((s) => s.state).reverse();
  const months = [...new Set([dayKey().slice(0, 7), ...all.map((s) => dayKey(new Date(s.start)).slice(0, 7))])].sort();
  const m = months.includes(month) ? month : dayKey().slice(0, 7);
  const inMonth = all.filter((s) => s.state !== 'nghi' && dayKey(new Date(s.start)).startsWith(m));
  const hours = (list) => list.reduce((t, s) => t + (new Date(s.end) - new Date(s.start)) / 36e5, 0);
  const did = hours(inMonth.filter((s) => s.state === 'day')), full = hours(inMonth);
  // The same money that is in Thu, one sum for each currency; the rest of the month is counted at today's rate
  const wages = { VND: 0, AUD: 0 }; for (const s of inMonth) if (s.state === 'day') { const p = db.spends.find((x) => x.id === 'pte-' + s.id), c = p ? p.cur || 'VND' : rateCur(); wages[c] = cent(wages[c] + (p ? p.amount : wageOf(hours([s])))); }
  const all_ = { ...wages }; all_[rateCur()] = cent(all_[rateCur()] + wageOf(full - did));
  const show_ = (w, style) => { const l = CURS.map(([c]) => [c, w[c]]).filter(([, n]) => n); return (l.length ? l : [[rateCur(), 0]]).map(([c, n]) => h('p', { className: 'big', ...(style ? { style } : {}) }, cash(n, c))); };
  const h1 = (x) => x.toLocaleString('vi-VN') + ' giờ';
  return [h('div', { className: 'top' }, stk('pte', 'title'), h('h2', {}, 'Dạy PTE'), h('p', { className: 'soft' }, 'Giờ hiện theo máy cô chủ đang dùng.')),
    h('div', { className: 'grid pte' }, h('div', { className: 'col' },
      n ? h('section', { className: 'card next' }, banner('day.jpg'), h('h2', {}, `${near(new Date(n.start))}, ${span(n)}`), h('p', { className: 'soft' }, [number(n), 'buổi tới', otherTime(n.start)].filter(Boolean).join(', ')), editor(n))
        : h('section', { className: 'card' }, banner('day.jpg'), h('p', {}, 'Chưa có buổi nào sắp tới. Bấm "Thêm buổi" để xếp lịch.')),
      waiting.length ? h('section', { className: 'card' }, h('h2', {}, 'Buổi đã qua, chưa đánh dấu'), h('p', { className: 'soft' }, 'Bấm vào, chọn "Dạy xong" hoặc "Nghỉ" để tiền dạy tính đúng.'), waiting.map(line)) : null,
      h('section', { className: 'card' }, h('h2', {}, `Các buổi sau (${later.length})`), later.slice(0, allLater ? undefined : 5).map(line), h('div', { className: 'btns' }, later.length > 5 && h('button', { type: 'button', className: 'ghost', onclick: () => { allLater = !allLater; draw(); } }, allLater ? 'Thu gọn' : `Xem hết ${later.length} buổi`), h('button', { type: 'button', className: 'ghost', onclick: () => {
        const base = all.length ? new Date(all[all.length - 1].start) : new Date(new Date().setHours(17, 30, 0, 0)); let d = plus(base, all.length ? 2 : 1); d.setHours(base.getHours(), base.getMinutes()); while (+d <= Date.now()) { d = plus(d, 7); d.setHours(base.getHours(), base.getMinutes()); }
        const s = { id: uid(), start: d.toISOString(), end: new Date(+d + 54e5).toISOString(), plan: '', homework: '', note: '', state: '', ready: false }; db.sessions.push(s); openId = s.id; allLater = true; save(); draw(); $('#plan-' + s.id)?.focus();
      } }, 'Thêm buổi'))),
      past.length ? h('section', { className: 'card' }, h('h2', {}, 'Đã xong và đã nghỉ'), past.map(line)) : null),
    h('div', { className: 'col' },
      h('section', { className: 'card' }, h('h2', {}, 'Tiền dạy'), h('select', { 'aria-label': 'Tháng', onchange: (e) => { month = e.target.value; draw(); } }, months.map((x) => h('option', { value: x, selected: x === m }, `Tháng ${+x.slice(5)}/${x.slice(0, 4)}`))),
        h('div', { className: 'pay' }, h('div', {}, show_(wages), h('small', {}, `Đã dạy ${h1(did)}`)), h('div', {}, show_(all_, 'color:var(--ink)'), h('small', {}, `Cả tháng nếu dạy đủ ${h1(full)}`))),
        choose('Loại tiền dạy', CURS, rateCur(), (x) => change(x === 'AUD' ? 'Tiền dạy tính bằng đô Úc' : 'Tiền dạy tính bằng tiền Việt', () => { db.rateCur = x; })), h('label', { htmlFor: 'rate' }, rateCur() === 'AUD' ? 'Tiền mỗi giờ ($)' : 'Tiền mỗi giờ (đ)'), h('input', { id: 'rate', type: 'text', autocomplete: 'off', maxLength: 20, placeholder: rateCur() === 'AUD' ? '35 hoặc 35.50' : '150k hoặc 150.000', value: rateCur() === 'AUD' ? String(rateOf() || '') : db.rate.toLocaleString('vi-VN'), onchange: (e) => { const c = rateCur(), n = e.target.value.trim() ? amountOf(e.target.value, c) : 0; if (!(n >= 0)) { toast(`Số này em chưa đọc được. Ghi kiểu ${c === 'AUD' ? '35 hoặc 35.50' : '150k hoặc 150.000'} nha.`); e.target.value = c === 'AUD' ? String(rateOf() || '') : db.rate.toLocaleString('vi-VN'); return; } change('Đã lưu tiền mỗi giờ', () => { if (c === 'AUD') db.rateAud = n; else db.rate = n; }); } }), h('small', {}, 'Áp dụng cho buổi dạy từ giờ về sau.')),
      db.links.length ? h('section', { className: 'card' }, h('h2', {}, 'File của lớp'), h('div', { className: 'links' }, db.links.filter((l) => /^https:\/\//.test(l.url)).map((l) => h('a', { className: 'link ghost', href: l.url, target: '_blank', rel: 'noopener' }, l.name)))) : null))];
};


// --- Cài đặt
// --- Ghi chú
const quickNote = () => {
  const t = h('textarea', { id: 'quick', className: 'keep', rows: 3, maxLength: 20000, placeholder: 'Đang nghĩ gì, gõ vô đây', 'aria-label': 'Ghi chú mới' });
  return h('form', { className: 'quick', onsubmit: (e) => { e.preventDefault(); const text = t.value.trim(); if (!text) { t.focus(); return; } db.notes.push({ id: uid(), text, at: new Date().toISOString() }); save(); draw(); toast('Đã lưu vào Ghi chú'); } }, t, h('div', { className: 'btns' }, h('button', {}, 'Lưu'), room !== 'ghi' && h('button', { type: 'button', className: 'quiet', onclick: () => go('ghi') }, db.notes.length ? `Xem ${db.notes.length} tờ` : 'Mở Ghi chú')));
};
const notes = () => [h('div', { className: 'top' }, stk(db.notes.length ? 'notes' : 'noNotes', 'title'), h('h1', {}, 'Ghi chú'), h('p', { className: 'soft' }, db.notes.length ? 'Bấm vào tờ nào là sửa được tờ đó, tự lưu luôn.' : 'Chưa có tờ nào.')),
  h('section', { className: 'card' }, quickNote()),
  h('div', { className: 'notes' }, [...db.notes].sort((a, b) => (a.at < b.at ? 1 : -1)).map((x) => h('section', { className: 'card note' },
    h('textarea', { value: x.text, 'aria-label': `Ghi chú ngày ${dm(new Date(x.at))}`, rows: 3, oninput: (e) => { x.text = e.target.value; save(); } }),
    h('div', {}, h('small', {}, `${near(new Date(x.at))}, ${hm(new Date(x.at))}`), h('button', { type: 'button', className: 'quiet', onclick: () => drop('notes', x, 'tờ này') }, 'Xoá')))))];

// --- Tiền. Đồng and dollars are kept apart, nothing is converted.
const CATS = { 'Trả nợ': 'M4 8h12M12 4l4 4-4 4M20 16H8M12 12l-4 4 4 4', 'Ăn uống': 'M6 3v7a3 3 0 006 0V3M9 3v18M18 3c-3 2-3 8 0 9v9', 'Đi lại': 'M5 11l2-5h10l2 5v7H5zM5 14h14M8 18v2M16 18v2', 'Mua sắm': 'M6 8h12l1 12H5zM9 8a3 3 0 016 0', 'Mon & Bèo': 'M8 15c0-4 8-4 8 0 2 4-1 5-4 4-3 1-6 0-4-4zM5 10v1M9.5 6v1M14.5 6v1M19 10v1', 'Nhà cửa': 'M3 11l9-7 9 7M5 9.5V20h14V9.5', 'Học và design': 'M14 4l6 6-9 9H5v-6zM12 6l6 6', 'Đi chơi': 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z', 'Khác': 'M6 12h.01M12 12h.01M18 12h.01' };
const WAYS = ['Chuyển khoản', 'Tiền mặt', 'Thẻ'];
const cash = (n, cur) => (cur === 'AUD' ? (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : (n < 0 ? '−' : '') + vnd(Math.abs(n)));
const short = (n, cur) => (cur === 'VND' && n >= 1e6 ? (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu' : cash(cur === 'AUD' ? Math.round(n) : n, cur));
// Reads 130k, 1tr5, 1,2 triệu, 45.000 and, for dollars, 12.50 or 12,50
const amountOf = (text, cur) => {
  const t = text.toLowerCase().replace(/[\sđ$]|aud|vnd/g, ''), m = /^(\d[\d.,]*)(k|tr|triệu)?(\d*)$/.exec(t);
  if (!m || (m[3] && !(m[2] || '').startsWith('tr'))) return NaN;
  const dec = (x) => +(/[.,]\d{1,2}$/.test(x) ? x.replace(/[.,](?=\d{3})/g, '').replace(',', '.') : x.replace(/[.,]/g, ''));
  if (m[2]) return Math.round((m[3] ? +`${m[1]}.${m[3]}` : dec(m[1])) * (m[2] === 'k' ? 1e3 : 1e6) * 100) / 100;
  return cur === 'AUD' ? dec(m[1]) : /[.,]\d{1,2}$/.test(m[1]) ? NaN : +m[1].replace(/[.,]/g, '');
};
let cashMonth = null, cashEdit = null, cashAll = false;
const cashOpen = (x) => { moneyTab = 'chi'; cashEdit = x; draw(); $('#ca-form').scrollIntoView({ block: 'nearest' }); $('#ca-amount').focus(); };
const cashForm = (cur) => {
  const x = cashEdit, old = db.spends.includes(x) ? x : null; let kind = x.kind || 'chi', money = x.cur || cur;
  const amount = h('input', { id: 'ca-amount', inputMode: money === 'AUD' ? 'decimal' : 'text', autocomplete: 'off', value: x.amount ? (money === 'AUD' ? String(x.amount) : x.amount.toLocaleString('vi-VN')) : '', placeholder: money === 'AUD' ? '12.50' : '130k, 1tr5 hoặc 45.000', oninput: () => tell() }), say = h('small', { role: 'status' });
  const name = h('input', { id: 'ca-name', maxLength: 120, value: x.name || '', placeholder: 'Ví dụ: Phở với bạn' }), day = h('input', { id: 'ca-day', type: 'date', value: x.day || (cashMonth === dayKey().slice(0, 7) ? dayKey() : cashMonth + '-01') });
  const cat = pickOwn('ca-cat', 'cats', x.cat || guessCat(x.name || '')), way = pickOwn('ca-way', 'ways', x.way || (wayNames().includes(local_('tra')) ? local_('tra') : wayNames()[0])), fixed = h('input', { type: 'checkbox', checked: !!x.fixed });
  const box = (id, label, input) => h('div', {}, h('label', { htmlFor: id }, label), input);
  const mocs = counts_().filter((c) => c.need && (c.cur || 'VND') === money), moc = h('select', { id: 'ca-moc' }, h('option', { value: '' }, 'Để dành chung'), mocs.map((c) => h('option', { value: c.id, selected: c.id === x.moc }, c.name))), mocBox = box('ca-moc', 'Cho mốc nào', moc);
  // The kind follows the name until she picks one herself
  let guess = !x.cat; const catSel = $('select', cat.box); catSel.addEventListener('change', () => { guess = false; }); name.addEventListener('input', () => { if (guess) catSel.value = guessCat(name.value); });
  const catBox = box('ca-cat', 'Loại', cat.box), fixBox = h('label', { className: 'check' }, fixed, 'Tháng nào cũng phải trả');
  const seg = h('div', { className: 'seg', role: 'group', 'aria-label': 'Kiểu khoản' }, [['chi', 'Chi'], ['thu', 'Thu'], ['danh', 'Để dành'], ...(old ? [] : [['no', 'Nợ']])].map(([v, t]) => h('button', { type: 'button', value: v, onclick: () => { if (v === 'no') { cashEdit = null; draw(); debtForm(null, 'tra', money); return; } kind = v; show(); } }, t)));
  const debt = old?.debt && db.debts.find((d) => d.id === old.debt), job = old && !debt && db.jobs.find((j) => j.id === old.job), tied = debt || job, room_ = old && (debt ? debtState(debt).left + old.amount : job ? jobLeft(job) + old.amount : Infinity);
  const show = () => { for (const b of seg.children) b.disabled = !!tied && b.value !== kind; for (const b of seg.children) b.setAttribute('aria-pressed', String(b.value === kind)); catBox.hidden = fixBox.hidden = kind !== 'chi'; mocBox.hidden = kind !== 'danh' || !mocs.length; };
  const tell = () => { const n = amountOf(amount.value, money); say.textContent = !amount.value.trim() ? '' : n > 0 ? `= ${cash(n, money)}` : 'Số này em chưa đọc được'; };
  show(); tell();
  return h('form', { id: 'ca-form', className: 'card edit', onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); cashEdit = null; draw(); [...document.querySelectorAll('main button')].find((b) => b.textContent === 'Ghi khoản mới')?.focus(); } }, onsubmit: (e) => {
    e.preventDefault(); const n = amountOf(amount.value, money);
    if (!(n > 0)) { toast('Điền số tiền giúp em nha.'); amount.focus(); return; }
    if (tied && n > cent(room_)) { toast(`${debt ? 'Khoản nợ' : 'Việc'} này chỉ còn ${inCur(cent(room_), (debt || job)?.cur)} thôi nha.`); amount.focus(); return; }
    if (!day.value) { toast('Chọn ngày giúp em nha.'); return; }
    if (kind === 'chi' && !cat.value) { toast('Gõ tên loại mới giúp em nha.'); return; }
    if (!way.value) { toast('Gõ tên cách trả tiền giúp em nha.'); return; }
    cat.keep(kind === 'chi'); way.keep(true);
    const o = { id: old?.id || uid(), kind, day: day.value, name: name.value.trim() || (kind === 'chi' ? cat.value : kind === 'thu' ? 'Khoản thu' : 'Để dành'), amount: n, cur: money, way: way.value };
    if (kind === 'chi') { o.cat = cat.value; if (fixed.checked) o.fixed = true; }
    if (kind === 'danh' && moc.value) o.moc = moc.value;
    if (old?.debt && kind === old.kind) o.debt = old.debt;
    if (old?.job && kind === 'thu') o.job = old.job;
    const spot = old ? db.spends.findIndex((y) => y.id === old.id) : -1; if (spot >= 0) db.spends[spot] = o; else db.spends.push(o);
    const wish = x.wish && db.wishes.find((w) => w.id === x.wish), at = db.wishes.indexOf(wish); if (wish) db.wishes.splice(at, 1);
    local_('tra', way.value); cashEdit = null; cashMonth = o.day.slice(0, 7); save(); draw();
    toast(old ? 'Đã sửa' : `Đã ghi ${cash(n, money)}`, old ? null : () => { db.spends = db.spends.filter((s) => s.id !== o.id); if (wish) db.wishes.splice(at, 0, wish); save(); draw(); });
  } }, h('h2', {}, old ? 'Sửa khoản này' : 'Ghi khoản mới'), seg,
    h('div', { className: 'two' }, h('div', {}, h('label', { htmlFor: 'ca-amount' }, `Số tiền (${money === 'AUD' ? 'đô Úc' : 'đồng'})`), amount, say), box('ca-name', 'Tên', name)),
    h('div', { className: 'three' }, catBox, mocBox, box('ca-day', 'Ngày', day), box('ca-way', 'Trả bằng', way.box)), fixBox,
    h('div', { className: 'btns' }, h('button', {}, 'Lưu'), h('button', { type: 'button', className: 'ghost', onclick: () => { cashEdit = null; draw(); } }, 'Thôi'), old && h('button', { type: 'button', className: 'quiet', onclick: () => { cashEdit = null; drop('spends', old, old.name); } }, 'Xoá')));
};
const ring = (parts, total, mid) => {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), L = 2 * Math.PI * 70, gap = parts.length > 1 ? 3 : 0; let at = 0;
  svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('aria-hidden', 'true');
  parts.forEach(([, v], i) => { const c = document.createElementNS(NS, 'circle'), len = v / total * L; for (const [k, x] of Object.entries({ cx: 100, cy: 100, r: 70, class: `r${i + 1}`, 'stroke-dasharray': `${Math.max(len - gap, 1)} ${L}`, 'stroke-dashoffset': -at, transform: 'rotate(-90 100 100)' })) c.setAttribute(k, x); svg.append(c); at += len; });
  return h('div', { className: 'ring' }, svg, h('div', {}, h('b', {}, mid), h('small', {}, 'đã chi')));
};
const money = () => {
  const thisMonth = dayKey().slice(0, 7), cur = pref('tien') === 'AUD' ? 'AUD' : 'VND'; cashMonth ??= thisMonth;
  const [y, m] = cashMonth.split('-').map(Number), of = (k) => db.spends.filter((x) => (x.cur || 'VND') === cur && x.day.startsWith(k)), sum = (list, f) => list.filter(f).reduce((t, x) => t + x.amount, 0);
  const list = of(cashMonth).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : db.spends.indexOf(b) - db.spends.indexOf(a)));
  const chi = sum(list, (x) => x.kind === 'chi'), thu = sum(list, (x) => x.kind === 'thu'), danh = sum(list, (x) => x.kind === 'danh'), left = thu - chi - danh, $$ = (n) => cash(n, cur);
  const move = (n) => { cashMonth = dayKey(new Date(y, m - 1 + n, 1)).slice(0, 7); cashEdit = null; cashAll = false; draw(); };
  const cats = Object.entries(list.filter((x) => x.kind === 'chi').reduce((o, x) => { o[x.cat] = (o[x.cat] || 0) + x.amount; return o; }, {})).sort((a, b) => b[1] - a[1]);
  const parts = cats.length > 5 ? [...cats.slice(0, 4), ['Còn lại', cats.slice(4).reduce((t, c) => t + c[1], 0)]] : cats;
  const six = [...Array(6)].map((_, i) => { const k = dayKey(new Date(y, m - 6 + i, 1)).slice(0, 7), l = of(k); return [k, sum(l, (x) => x.kind === 'thu'), sum(l, (x) => x.kind === 'chi')]; }), top = Math.max(...six.flatMap((x) => [x[1], x[2]]), 1);
  const spent = six.filter((x) => x[2]), before = six[4][2], diff = before ? Math.round((chi / before - 1) * 100) : null;
  const days = cashMonth === thisMonth ? new Date(y, m, 0).getDate() - new Date().getDate() : null;
  const stat = (label, value, path, cls = '') => h('div', { className: `card stat ${cls}` }, h('i', {}, icon(path)), h('small', {}, label), h('b', {}, value), cls === 'left' && stk(left < 0 ? 'broke' : 'rich', 'purse'));
  const none = (t) => h('p', { className: 'soft' }, t);
  const wName = h('input', { className: 'keep', placeholder: 'Món gì', 'aria-label': 'Món muốn mua', maxLength: 120 }), wPrice = h('input', { className: 'keep', placeholder: cur === 'AUD' ? 'Giá ($)' : 'Giá, 500k hoặc $50', 'aria-label': 'Giá', autocomplete: 'off' });
  const label = (x) => (x.kind === 'chi' ? x.cat : x.kind === 'thu' ? 'Thu' : 'Để dành');
  const wishCard = () => h('section', { className: 'card', id: 'muon' }, stk('wish', 'sit'), h('h2', {}, 'Muốn mua'), h('ul', {}, db.wishes.map((w) => h('li', { className: 'row' }, h('span', {}, w.name, w.price ? h('small', {}, cash(w.price, w.cur)) : null), h('button', { type: 'button', className: 'ghost', onclick: () => cashOpen({ name: w.name, amount: w.price, cur: w.cur, cat: 'Mua sắm', wish: w.id }) }, 'Mua rồi'), h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${w.name}`, onclick: () => drop('wishes', w, w.name) }, '×')))),
        !db.wishes.length && none('Thích món gì thì ghi vô đây, để dành từ từ.'),
        h('form', { className: 'cdadd', onsubmit: (e) => { e.preventDefault(); const p = wPrice.value.trim(), c = /\$|aud|đô/i.test(p) ? 'AUD' : /đ|vnd/i.test(p) ? 'VND' : cur, n = p ? amountOf(p.replace(/đô( úc)?/i, ''), c) : 0; if (!wName.value.trim()) { toast('Điền tên món giúp em nha.'); return; } if (!(n >= 0)) { toast('Giá này em chưa đọc được.'); return; } db.wishes.push({ id: uid(), name: wName.value.trim(), price: n, cur: c }); save(); draw(); } }, wName, wPrice, h('button', {}, 'Thêm')));
  if (moneyTab === 'muon') return [h('div', { className: 'wishp' }, wishCard())];
  return [h('section', { className: 'card cash-top' }, h('img', { src: art('heo.jpg'), alt: theme().plain ? '' : 'Mon và Bèo canh heo đất' }), h('div', {}, h('h2', {}, `Tiền của ${db.name === 'Cô chủ' ? 'cô chủ' : db.name}`), h('p', { className: 'soft' }, days == null ? `Tháng ${m}/${y}` : days ? `Tháng này còn ${days} ngày` : 'Hôm nay là ngày cuối tháng')),
      h('div', { className: 'tools' }, segment('Loại tiền', cur, [['VND', 'VND'], ['AUD', 'AUD']], (v) => { cashEdit = null; setPref('tien', v); }),
        h('div', { className: 'when' }, h('button', { type: 'button', className: 'quiet', 'aria-label': 'Tháng trước', onclick: () => move(-1) }, icon('M15 6l-6 6 6 6')), h('b', {}, `Tháng ${m}${y === new Date().getFullYear() ? '' : `/${y}`}`), h('button', { type: 'button', className: 'quiet', 'aria-label': 'Tháng sau', onclick: () => move(1) }, icon('M9 6l6 6-6 6'))),
        !cashEdit && h('button', { type: 'button', onclick: () => cashOpen({}) }, 'Ghi khoản mới'))),
    cashEdit && cashForm(cur),
    h('div', { className: 'stats' }, stat('Thu', $$(thu), 'M12 19V5M6 11l6-6 6 6'), stat('Chi', $$(chi), 'M12 5v14M6 13l6 6 6-6'), stat('Để dành', $$(danh), 'M4 13a7 6 0 0114-2l2 1v3l-2 1-1 3h-3v-2h-4v2H7l-1-3a6 6 0 01-2-3zM9 9h4'), stat('Cố định', $$(sum(list, (x) => x.kind === 'chi' && x.fixed)), 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2'),
      stat('Muốn mua', `${db.wishes.length} món`, 'M4 9h16v11H4zM3 6h18v3H3zM12 6v14M12 6c-5 0-5-4-2-3 1 0 2 3 2 3zM12 6c5 0 5-4 2-3-1 0-2 3-2 3z', 'wish'), stat('Còn xài được', $$(left), 'M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13.5h.01', 'left')),
    debtMini(cur),
    h('div', { className: 'charts' },
      h('section', { className: 'card' }, h('h2', {}, 'Chi vào đâu'), chi ? [ring(parts, chi, short(chi, cur)), h('ul', { className: 'legend' }, parts.map(([n, v], i) => h('li', {}, h('i', { className: `r${i + 1}` }), h('span', {}, n), h('b', {}, `${Math.round(v / chi * 100)}%`))))] : none('Tháng này chưa ghi khoản chi nào.')),
      h('section', { className: 'card' }, h('div', { className: 'ch' }, h('h2', {}, '6 tháng'), h('small', {}, h('i', { className: 'k thu' }), 'Thu', h('i', { className: 'k chi' }), 'Chi')),
        h('div', { className: 'bars', role: 'img', 'aria-label': six.map(([k, a, b]) => `Tháng ${+k.slice(5)}: thu ${$$(a)}, chi ${$$(b)}`).join('. ') }, six.map(([k, a, b]) => h('div', { title: `Thu ${$$(a)}, chi ${$$(b)}` }, h('i', { className: 'thu', style: `height:${a / top * 100}%` }), h('i', { className: 'chi', style: `height:${b / top * 100}%` }), h('small', {}, `T${+k.slice(5)}`)))),
        h('div', { className: 'avg' }, h('div', {}, h('small', {}, 'Chi trung bình'), h('b', {}, spent.length ? $$(Math.round(spent.reduce((t, x) => t + x[2], 0) / spent.length)) : 'Chưa có')), h('div', {}, h('small', {}, `So với tháng ${+six[4][0].slice(5)}`), h('b', {}, diff == null ? 'Chưa có để so' : diff === 0 ? 'Bằng nhau' : `${diff > 0 ? 'thêm' : 'bớt'} ${Math.abs(diff)}%`)))),
      h('section', { className: 'card' }, h('div', { className: 'ch' }, h('h2', {}, 'Từng loại'), h('button', { type: 'button', className: 'quiet', onclick: () => ownSheet('cats') }, 'Sửa loại')), cats.length ? cats.map(([n, v], i) => h('div', { className: 'cat' }, h('i', {}, icon(CATS[n] || CATS['Khác'])), h('div', {}, h('b', {}, n), h('s', {}, h('i', { className: `r${Math.min(i + 1, 5)}`, style: `width:${v / cats[0][1] * 100}%` }))), h('b', {}, $$(v)))) : none('Ghi khoản đầu tiên là chỗ này tự hiện.'))),
    h('div', { className: 'lower' },
      h('section', { className: 'card book' }, h('div', { className: 'ch' }, h('h2', {}, 'Mới ghi'), list.length > 8 && h('button', { type: 'button', className: 'quiet', onclick: () => { cashAll = !cashAll; draw(); } }, cashAll ? 'Thu gọn' : `Xem hết ${list.length} khoản`)),
        list.length ? [h('div', { className: 'tx hd', 'aria-hidden': 'true' }, ['Ngày', 'Tên', 'Loại', 'Trả bằng', 'Số tiền'].map((t) => h('span', {}, t))), list.slice(0, cashAll ? undefined : 8).map((x) => h('button', { type: 'button', className: 'tx', 'aria-label': `Sửa ${x.name}, ${label(x)}, ${$$(x.amount)}, ngày ${dm(fromKey(x.day))}`, onclick: () => cashOpen(x) }, h('span', {}, dm(fromKey(x.day))), h('b', {}, x.name), h('span', {}, label(x)), h('span', {}, x.way), h('b', { className: x.kind }, `${x.kind === 'thu' ? '+' : '−'}${$$(x.amount)}`)))] : none(`Tháng này chưa ghi khoản nào bằng ${cur}.`)),
      )];
};

const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(`${KEY}-${k}`) || ''; localStorage.setItem(`${KEY}-${k}`, v); } catch {} return ''; };
const root = document.documentElement.dataset;
// The side menu starts as icons only; 'chu' means the person asked for the names
const showPrefs = () => { if (pref('co')) root.size = pref('co'); else delete root.size; root.menu = pref('menu') === 'chu' ? 'chu' : 'gon'; root.bo = themeId(); root.kieu = themeId() === 'hien-nha' ? kieu() : ''; root.deco = THEMES[themeId()].stickers && !THEMES[themeId()].plain ? 'co' : 'khong'; setLogo(); };
const logoFile = (z) => (themeId() === 'mon-beo' ? `icon-${z}.png` : `logo/${themeId()}-${z}.png`);
// The browser reads these when the app is added to a Home Screen or Dock, so the logo is the one of the theme in use at that time
const setLogo = () => {
  const q = (x) => document.querySelector(x), name = theme().plain ? theme().name : 'Mon & Bèo', icon_ = q('link[rel=icon]'); if (!icon_) return;
  icon_.href = logoFile(192); q('link[rel=apple-touch-icon]').href = logoFile(180); q('link[rel=manifest]').href = themeId() === 'mon-beo' ? 'app.webmanifest' : `app-${themeId()}.webmanifest`;
  q('meta[name=apple-mobile-web-app-title]').content = name; document.title = theme().plain ? name : 'Nhà của Mon & Bèo 2.0';
  const bar = { 'hien-nha': ['#eddccb', '#2b241e'] }[themeId()] || ['#f9dce3', '#1b1a1d'], now = bar[+isDark()]; for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = now;
};
const setPref = (k, v) => { pref(k, v); showPrefs(); draw(); };
const segment = (label, now, options, pick) => h('div', { className: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(now === v), onclick: () => pick(v) }, t)));
let sure = false;
const settings = () => {
  const msg = h('p', { className: 'soft', role: 'status' }), text = h('textarea', { id: 'b-text', rows: 3 });
  const use = (raw) => {
    let d = null; try { d = tidy(JSON.parse(raw)); } catch {}
    if (!d) { msg.textContent = 'Dữ liệu này không đọc được. Kiểm tra lại đã chép đủ chưa nha.'; return; }
    const old = db; db = d; save(); draw(); toast('Đã thay bằng dữ liệu sao lưu', () => { db = old; save(); draw(); });
  };
  const copy = async () => { const raw = JSON.stringify(db); try { await navigator.clipboard.writeText(raw); msg.textContent = 'Chép rồi. Dán vào ghi chú hoặc gửi qua máy kia nha.'; } catch { text.value = raw; text.focus(); text.select(); msg.textContent = 'Máy không cho tự chép. Chép tay phần chữ trong khung nha.'; } };
  const file = () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' })), download: `nha-mon-beo-${dayKey()}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  return [h('div', { className: 'top' }, stk('settings', 'title'), h('h1', {}, 'Cài đặt')), h('div', { className: 'set' },
    h('section', { className: 'card' }, h('h2', {}, 'Tên của cô chủ'), h('input', { id: 'my-name', 'aria-label': 'Tên', maxLength: 40, value: db.name, onchange: (e) => { db.name = e.target.value.trim() || EMPTY.name; save(); draw(); } })),
    h('section', { className: 'card' }, h('h2', {}, 'Giao diện'),
      h('h3', {}, 'Chủ đề'), themePicker(),
      theme().home && [h('h3', {}, 'Kiểu trang Nhà'), segment('Kiểu trang Nhà', kieu(), KIEUS, (v) => setPref('kieu', v))],
      h('h3', {}, 'Màu'), segment('Màu', mode, [['', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']], (v) => { mode = v; pref('mau', v); applyMode(); draw(); }),
      h('h3', {}, 'Cỡ chữ'), segment('Cỡ chữ', pref('co'), [['', 'Vừa'], ['lon', 'Lớn']], (v) => setPref('co', v)),
      wide.matches && [h('h3', {}, 'Menu bên trái'), segment('Menu bên trái', root.menu, [['gon', 'Chỉ icon'], ['chu', 'Có chữ']], (v) => setPref('menu', v))]),
    installCard(), driveCard(), oldCard(), remindCard(), homeCard(), ownCard(),
    h('section', { className: 'card', id: 'sao-luu' }, h('h2', {}, 'Sao lưu'), h('p', { className: 'soft' }, 'Chép ra một bản để giữ cho chắc.'),
      h('div', { className: 'btns' }, h('button', { type: 'button', onclick: copy }, 'Chép dữ liệu'), !window.claude && h('button', { type: 'button', className: 'ghost', onclick: file }, 'Tải file sao lưu'),
        h('label', { className: 'ghost pick' }, 'Mở file sao lưu', h('input', { type: 'file', accept: '.json,application/json', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) use(await f.text()); } }))),
      h('label', { htmlFor: 'b-text' }, 'Dán dữ liệu đã chép vào đây'), text, h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => use(text.value) }, 'Dùng dữ liệu vừa dán')), msg),
    h('section', { className: 'card' }, h('h2', {}, 'Dọn sạch'), h('p', { className: 'soft' }, link ? 'Xoá hết việc, lịch, ghi chú và tiền, cả trên Drive. Nhớ sao lưu trước.' : 'Xoá hết việc, lịch, ghi chú và tiền trong máy này. Nhớ sao lưu trước.'),
      h('div', { className: 'btns' }, sure ? [h('button', { type: 'button', onclick: () => { const old = db; db = { ...structuredClone(EMPTY), name: old.name, fixed: old.fixed }; sure = false; save(); draw(); toast('Đã xoá hết', () => { db = old; save(); draw(); }); } }, 'Xoá thật'), h('button', { type: 'button', className: 'ghost', onclick: () => { sure = false; draw(); } }, 'Thôi, giữ lại')]
        : h('button', { type: 'button', className: 'danger', onclick: () => { sure = true; draw(); } }, 'Xoá hết dữ liệu'))))];
};

const ROOMS = {
  nha: ['Nhà', 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6', home],
  lich: ['Lịch', 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8 3.5v4M16 3.5v4', calendar],
  ghi: ['Ghi chú', 'M6 3.5h12a1 1 0 011 1V15l-5 5.5H6a1 1 0 01-1-1v-15a1 1 0 011-1zM19 15h-5v5.5M8.5 8h7M8.5 12h4', notes],
  hoc: ['Đi học', 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6', study],
  lam: ['Đi làm', 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', workRoom],
  tien: ['Tài chính', 'M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13.5h.01', finance],
  doi: ['Đường đời', 'M12 20s-7-4.6-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.4-7 10-7 10z', life],
  tuvi: ['Tử vi', 'M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z', stars],
  'cai-dat': ['Cài đặt', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z', settings],
};
const GROUPS = [['Mỗi ngày', ['nha', 'lich', 'ghi']], ['Học và làm', ['hoc', 'lam']], ['Tài chính và kế hoạch', ['tien', 'doi']], ['Tâm linh', ['tuvi']]];
const icon = (path) => { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', path); svg.append(p); return svg; };
const menuBox = $('#menu');
const buildMenu = (small) => {
  const item = ([k, [name]]) => { const b = h('button', { type: 'button', className: 'item', title: small ? '' : name, onclick: () => { menuBox.close(); go(k); } }, mark(k), h('span', {}, name)); if (k === room) b.setAttribute('aria-current', 'page'); return b; };
  const all = Object.entries(ROOMS), slim = root.menu === 'gon';
  return h('div', { className: 'menu' },
    h('button', { type: 'button', className: 'me', 'aria-label': `${db.name}, mở cài đặt`, onclick: () => { menuBox.close(); go('cai-dat'); } }, h('img', { src: art('mon.jpg'), alt: '' }), h('span', {}, h('b', {}, db.name), h('small', {}, theme().plain ? theme().name : 'Nhà của Mon & Bèo'))),
    (() => { const n = dues().length; return h('button', { type: 'button', className: 'item bellrow', 'aria-label': n ? `Nhắc hạn, ${n} thứ` : 'Nhắc hạn', title: small ? '' : 'Nhắc hạn', onclick: () => { menuBox.close(); dueSheet(); } }, icon('M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5a2 2 0 004 0'), h('span', {}, 'Nhắc hạn'), n ? h('i', { className: 'bdg' }, n) : null); })(),
    h('nav', { 'aria-label': 'Các phòng' }, GROUPS.map(([t, ks]) => h('div', { className: 'grp' }, h('small', {}, t), ks.map((k) => item([k, ROOMS[k]])))), h('hr'), item(all.find(([k]) => k === 'cai-dat'))),
    !small && h('button', { type: 'button', className: 'item', style: 'color:var(--soft)', title: slim ? 'Mở rộng menu' : '', 'aria-label': slim ? 'Mở rộng menu' : 'Thu gọn menu', onclick: () => setPref('menu', slim ? 'chu' : 'gon') }, icon(slim ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'), h('span', {}, 'Thu gọn')),
    h('small', { className: 'ver' }, 'Bản 2.0'));
};
const TABS = ['nha', 'lich', 'hoc', 'tien'];
const drawTabs = () => {
  const on = (b, yes) => { if (yes) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); return b; };
  $('#tab-rooms').replaceChildren(...TABS.map((k) => on(h('button', { type: 'button', onclick: () => go(k) }, icon(ROOMS[k][1]), h('span', {}, ROOMS[k][0])), k === room)));
  on($('#open-menu'), !TABS.includes(room));
};
const drawNav = () => { drawTabs(); $('#side').replaceChildren(buildMenu(false)); $('#bar-name').textContent = ROOMS[room][0]; $('#bar-me img').src = art('mon.jpg'); };
$('#open-menu').onclick = () => { menuBox.replaceChildren(buildMenu(true)); menuBox.showModal(); $('[aria-current]', menuBox)?.focus(); };
$('#bar-nhac').onclick = () => dueSheet();
$('#bar-me').onclick = () => go('cai-dat');
menuBox.addEventListener('click', (e) => { if (e.target === menuBox) { const r = menuBox.getBoundingClientRect(); if (e.clientX > r.right) menuBox.close(); } });
let touchX = null;
menuBox.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
menuBox.addEventListener('touchend', (e) => { if (touchX != null && e.changedTouches[0].clientX - touchX < -60) menuBox.close(); touchX = null; });
wide.addEventListener('change', () => menuBox.close());
let drawnDay = '';
const HOLD = 'button, summary, a, input[type=checkbox]';
const spot = () => { const e = document.activeElement, m = $('#main'); if (!e || !m.contains(e) || !e.matches(HOLD)) return null; if (e.id) return () => document.getElementById(e.id); const sign = (x) => `${x.tagName}|${x.getAttribute('aria-label') || x.textContent}`, me = sign(e), at = [...m.querySelectorAll(HOLD)].filter((x) => sign(x) === me).indexOf(e); return () => { const l = [...m.querySelectorAll(HOLD)].filter((x) => sign(x) === me); return l[Math.min(at, l.length - 1)]; }; };
const draw = () => { const y = scrollY, back = spot(); if (drawnDay && drawnDay !== dayKey() && calDay === drawnDay) calDay = dayKey(); drawnDay = dayKey(); drawNav(); $('#main').replaceChildren(...ROOMS[room][2]().filter(Boolean)); scrollTo({ top: y, behavior: 'instant' }); back?.()?.focus({ preventScroll: true }); remindNow(); };
const goPte = () => { workTab = 'pte'; go('lam'); };
const go = (k) => { if (k === 'pte') { workTab = 'pte'; k = 'lam'; } room = ROOMS[k] ? k : 'nha'; sure = false; cashEdit = null; closeSheet(); if (location.hash.slice(1) !== room) history.replaceState(null, '', '#' + room); draw(); scrollTo({ top: 0, behavior: 'instant' }); };
addEventListener('hashchange', () => { const k = location.hash.slice(1); if ((ROOMS[k] || k === 'pte') && k !== room) go(k); });

// A half-filled form is never redrawn under someone's hands
const typing = () => (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && document.activeElement.type !== 'checkbox') || !!$('form.edit') || sheetBox.open || [...document.querySelectorAll('.keep')].some((e) => e.value);
const wake = () => { if (!typing() && !menuBox.open) draw(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { markDark(); wake(); });
new MutationObserver(() => { if (markDark()) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
wide.addEventListener('change', wake);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); if (Date.now() - lastOk > 15000) sync(); } else if (laterTimer) sync(); });
addEventListener('online', sync);
setInterval(() => { if (!document.hidden) sync(); }, 120000);
setInterval(() => { if (drawnDay !== dayKey()) wake(); }, 30000);
setInterval(() => { if (!document.hidden && room === 'lich' && calView !== 'thang') wake(); }, 60000);
addEventListener('storage', (e) => { if (e.key === KEY) { const d = tidy(read()); if (d) { adopt(d); wake(); } } });

(async () => {
  applyMode();
  showPrefs();
  let kept = tidy(read());
  if (fromOld) { const o = tidy(fromOld); if (o) { kept = kept ? tidy(structuredClone(merge(steady(EMPTY), steady(kept), steady(o)))) : o; db = kept; save(); if (!saveFailed) { try { localStorage.setItem(KEY + '-tu-1', dayKey()); } catch {} } } }
  const file = null;
  const { fix = [], ...first } = file || {};
  if (kept) {
    db = kept;
    // Corrections to the starting data reach a device that already has its own copy, once each
    const todo = fix.filter((f) => !(db.fixed || []).includes(f.id));
    for (const f of todo) {
      for (const e of db.events) if (f.event && e.name === f.event) Object.assign(e, f.set);
      // Only fills what is still empty, so anything typed by hand stays
      for (const x of db.sessions) { const add = f.sessions?.[x.id]; if (add) for (const k of Object.keys(add)) if (!x[k]?.length) x[k] = add[k]; }
    }
    if (todo.length) { db.fixed = [...(db.fixed || []), ...todo.map((f) => f.id)]; save(); }
  } else { const d = tidy(first); if (d) { db = d; save(); } }
  go(location.hash.slice(1));
  navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {});
  sync(); cloudOpen(); remindNow(); setInterval(() => { if (!document.hidden) remindNow(); }, 20000);
})();
}

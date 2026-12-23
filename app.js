{
const KEY = 'nha-mon-beo';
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
const EMPTY = { v: 1, name: 'Cô chủ', tasks: [], sessions: [], events: [], counts: [], stars: {}, links: [], notes: [], spends: [], wishes: [], rate: 100000 };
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
  for (const k of ['events', 'counts', 'links', 'notes', 'spends', 'wishes']) if (!Array.isArray(out[k])) out[k] = [];
  if (!out.stars || typeof out.stars !== 'object') out.stars = {};
  return out;
};
let db = structuredClone(EMPTY), room = 'nha', month = null, openId = null, allLater = false;
const wide = matchMedia('(min-width: 760px)');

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
  const at = db[key].indexOf(item);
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
  return mine;
};
// Items keep being the same objects, so a box someone is typing in still belongs to the right one
const adopt = (next) => {
  for (const k of ['tasks', 'sessions', 'events', 'counts', 'links', 'notes', 'spends', 'wishes']) {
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
      const base = local_('goc') || EMPTY, theirs = got.data ? tidy(got.data) : null;
      if (got.data && !theirs) throw new Error('hong');
      const next = theirs ? structuredClone(merge(base, db, theirs)) : db;
      if (!same(next, db)) { adopt(next); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} if (!typing() && !menuBox.open) draw(); }
      const sent = JSON.stringify(db);
      if (theirs && same(db, theirs)) ok = true;
      else { got = await ask({ do: 'ghi', rev: got.rev, data: db }); ok = got.ok === true; }
      if (ok) local_('goc', JSON.parse(sent));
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
const later = () => { if (!link) return; clearTimeout(laterTimer); laterTimer = setTimeout(sync, 1500); };
const makeKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('');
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
function cat(chu) { const m = []; for (let i = 0; i < chu.length; i += 40000) m.push(['~' + chu.slice(i, i + 40000)]); return m; }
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
  const old = link; link = next; local_('goc', null);
  msg.textContent = 'Đang thử nối…';
  if (await sync()) { local_('noi', link); local_('khoa-cho', null); draw(); toast('Nối Drive xong rồi!'); return; }
  const why = state; link = old; msg.textContent = why;
};
const driveCard = () => {
  const msg = h('p', { className: 'soft', role: 'status' });
  const copy = (text, done) => async () => { try { await navigator.clipboard.writeText(text); msg.textContent = done; } catch { box.hidden = false; box.value = text; box.focus(); box.select(); msg.textContent = 'Máy không cho tự chép. Chép tay phần chữ trong khung nha.'; } };
  const box = h('textarea', { rows: 4, hidden: true, 'aria-label': 'Phần cần chép' });
  if (link) return h('section', { className: 'card' }, h('h2', {}, 'Google Drive'), h('p', { id: 'dong-bo', role: 'status' }, state || 'Đã nối'),
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: sync }, 'Khớp ngay'), h('button', { type: 'button', className: 'ghost', onclick: copy('MONBEO.' + btoa(JSON.stringify(link)), 'Chép rồi. Qua máy kia dán vào ô "Mã nối máy". Ai có mã này là đọc được dữ liệu, đừng gửi cho người khác nha.') }, 'Chép mã nối máy'),
      h('button', { type: 'button', className: 'quiet', onclick: () => { const old = link, goc = local_('goc'); link = null; local_('noi', null); local_('goc', null); draw(); toast('Đã ngắt máy này khỏi Drive', () => { link = old; local_('noi', old); local_('goc', goc); draw(); }); } }, 'Ngắt máy này')), box, msg);
  let key = local_('khoa-cho'); if (!key) { key = makeKey(); local_('khoa-cho', key); }
  const code = h('input', { id: 'ma-noi', autocomplete: 'off', placeholder: 'MONBEO…' }), url = h('input', { id: 'link-kho', autocomplete: 'off', inputMode: 'url', placeholder: 'https://script.google.com/…/exec' });
  return h('section', { className: 'card' }, h('h2', {}, 'Google Drive'), h('p', { className: 'soft' }, 'Nối để điện thoại và máy tính khớp nhau.'),
    h('label', { htmlFor: 'ma-noi' }, 'Đã nối ở máy khác: dán mã nối máy'), code,
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { let n = null; try { n = JSON.parse(atob(code.value.trim().replace(/^MONBEO\./, ''))); } catch {} if (!n || !DRIVE_URL.test(n.url) || typeof n.key !== 'string') { msg.textContent = 'Mã này chưa đúng. Chép lại nguyên cả dòng nha.'; return; } connect({ url: n.url, key: n.key }, msg); } }, 'Nối máy này')),
    h('h3', {}, 'Lần đầu nối'), h('p', { className: 'soft' }, 'Làm một lần, trên máy tính. Chép đoạn mã, dán vào Apps Script của một Google Trang tính mới, rồi dán link nhận được vào ô dưới.'),
    h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: copy(scriptFor(key), 'Chép đoạn mã rồi. Dán vào Apps Script nha.') }, 'Chép đoạn mã'), h('a', { className: 'link ghost', href: 'https://sheets.new', target: '_blank', rel: 'noopener' }, 'Mở Trang tính mới')),
    h('label', { htmlFor: 'link-kho' }, 'Link nhận được'), url,
    h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { const u = url.value.trim(); if (!DRIVE_URL.test(u)) { msg.textContent = 'Link phải bắt đầu bằng https://script.google.com/macros/s/ và kết thúc bằng /exec.'; return; } connect({ url: u, key }, msg); } }, 'Nối Drive')), box, msg);
};

// --- Light, dark or whatever the phone says
const getMode = () => { try { return localStorage.getItem(KEY + '-mau') || ''; } catch { return ''; } };
let mode = getMode();
const applyMode = () => { if (mode) document.documentElement.dataset.mode = mode; else delete document.documentElement.dataset.mode; };
const isDark = () => {
  const set = mode || document.documentElement.dataset.theme;
  return set ? set === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const picture = () => {
  const t = new Date().getHours();
  if (isDark()) return t >= 22 || t < 5 ? ['den.jpg', '38% 50%', 'Mon và Bèo ngủ bên đèn'] : ['trang.jpg', '50% 62%', 'Bèo ngắm trăng, Mon ngủ gật'];
  if (t < 11) return ['cua.jpg', '50% 34%', 'Mon ngậm dép, Bèo ngồi ở cửa'];
  if (t < 16) return ['lam.jpg', '20% 62%', 'Mon và Bèo bên bàn làm việc'];
  return ['xong.jpg', '48% 42%', 'Mon và Bèo nằm ôm nhau'];
};

const sessions = () => [...db.sessions].sort((a, b) => a.start < b.start ? -1 : 1);
const nextOne = () => sessions().find((s) => s.state !== 'nghi' && s.state !== 'day' && new Date(s.end) > new Date());
const number = (s) => { const i = sessions().filter((x) => x.state !== 'nghi').indexOf(s); return i < 0 ? '' : `Buổi ${i + 1}`; };
// An all-day event keeps plain dates, so it stays on its day in Melbourne and in Saigon alike
const eventDays = (e) => { const from = e.day || dayKey(new Date(e.start)); return [from, e.to && e.to > from ? e.to : from]; };
const onDay = (k) => [
  ...sessions().filter((s) => dayKey(new Date(s.start)) === k).map((s) => ({ kind: s.state === 'nghi' ? 'off' : 'pte', at: s.start, time: span(s), name: s.state === 'nghi' ? 'PTE (nghỉ)' : 'PTE', src: s })),
  ...db.events.filter((e) => { const [a, b] = eventDays(e); return k >= a && k <= b; }).map((e) => ({ kind: 'ev', at: e.allDay ? '' : e.start, time: e.allDay ? '' : hm(new Date(e.start)), name: e.name, src: e })),
  ...db.counts.filter((c) => c.date === k).map((c) => ({ kind: 'cd', at: '', time: '', name: c.name, src: c })),
].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
const planText = (s) => (s.plan || '').replace(/^Buổi \d+:\s*/, '');
const near = (d) => { const n = Math.round((fromKey(dayKey(d)) - fromKey(dayKey())) / 864e5); return n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : `${DAYS[d.getDay()]} ${dm(d)}`; };

// --- Chủ đề. A set lives in dan/<id>/ (s01.webp… stickers, i01.webp… room icons).
// To add one: put the pictures in its folder, add a line here, and its colours and pattern under [data-bo=<id>] in style.css.
// Any sticker or icon a set does not have is simply left out, so a small set works too.
const THEMES = {
  'mon-beo': { name: 'Mon & Bèo', face: 's14',
    stickers: { idle: 's18', todo: 's06', done: 's08', peek: 's15', week: 's14', star: 's17', count: 's12', free: 's18', pte: 's10', settings: 's01', notes: 's16', noNotes: 's07', rich: 's03', broke: 's05', wish: 's11' },
    icons: { nha: 'i01', lich: 'i03', ghi: 'i11', hoc: 'i04', pte: 'i02', ve: 'i05', tien: 'i06' } },
  'tra-quan': { name: 'Trà quán', face: 'pot', seal: ' ', alt: 'Lầu gác mái ngói bên núi và sông',
    art: { 'mon.jpg': 'cup', 'hang.jpg': 'books', 'poster.webp': 'poster' }, day: 'ngay', night: 'dem', rounds: ['scroll', 'letter', 'bundle'], star: 'moon',
    stickers: { idle: 'cup', todo: 'ink', done: 'lantern', peek: 'pot', week: 'crane', star: 'moon', count: 'lantern', free: 'umbrella', pte: 'fan', settings: 'lock', notes: 'scroll', noNotes: 'scroll', rich: 'pouch', broke: 'bowl', wish: 'bundle' },
    icons: { nha: 'house', lich: 'cal', ghi: 'letter', hoc: 'books', pte: 'bell', ve: 'brushes', tien: 'coins' } },
  gon: { name: 'Gọn' },
};
const theme = () => THEMES[themeId()];
const art = (f) => { const t = theme(); return t.art ? `dan/${themeId()}/${t.art[f] || (isDark() ? t.night : t.day)}.webp` : f; };
const extra = () => (THEMES[themeId()].seal ? [h('i', { className: 'canh', 'aria-hidden': 'true' }), h('b', { className: 'seal', 'aria-hidden': 'true' }, THEMES[themeId()].seal)] : null);
const themeId = () => (THEMES[pref('bo')] ? pref('bo') : 'mon-beo');
// Only there for looks, so screen readers skip them
const pic = (file, cls) => (file ? h('img', { className: cls, src: `dan/${themeId()}/${file}.webp`, alt: '' }) : null);
const stk = (role, cls = '') => pic(THEMES[themeId()].stickers?.[role], `stk ${cls}`);
const mark = (k) => pic(THEMES[themeId()].icons?.[k], 'pict') || icon(ROOMS[k][1]);
const themePicker = () => h('div', { className: 'themes', role: 'group', 'aria-label': 'Chủ đề' }, Object.entries(THEMES).map(([id, t]) => h('button', { type: 'button', 'data-bo': id, 'aria-pressed': String(id === themeId()), onclick: () => setPref('bo', id) },
  h('span', { className: 'show' }, t.face ? h('img', { src: `dan/${id}/${t.face}.webp`, alt: '' }) : icon(ROOMS.nha[1])), h('b', {}, t.name))));

// --- Nhà
const home = () => {
  const now = new Date(), key = dayKey(now), n = nextOne();
  const today = sessions().filter((s) => dayKey(new Date(s.start)) === key && s.state !== 'nghi');
  const left = db.tasks.filter((t) => !t.done).length;
  const line = today.length ? `Hôm nay dạy PTE ${span(today[0])}.` : 'Hôm nay không có lớp.';
  const [src, pos, alt] = picture();

  const tasks = db.tasks.filter((t) => !t.done || t.doneDay === key).sort((a, b) => a.done - b.done);
  const input = h('input', { id: 'new-task', placeholder: 'Gõ việc mới', autocomplete: 'off', maxLength: 300, 'aria-label': 'Việc mới' });
  const taskCard = h('section', { className: 'card first' }, h('h2', {}, 'Việc hôm nay'),
    h('ul', {}, tasks.length ? tasks.map((t) => h('li', { className: 'row' + (t.done ? ' done' : '') },
      h('input', { type: 'checkbox', id: 't-' + t.id, checked: t.done, onchange: (e) => { t.done = e.target.checked; t.doneDay = t.done ? dayKey() : null; save(); draw(); } }),
      h('label', { htmlFor: 't-' + t.id }, t.text, !t.done && t.day < key && h('small', {}, `Từ ${dm(fromKey(t.day))}`)),
      h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${t.text}`, onclick: () => drop('tasks', t, 'việc này') }, '×')))
      : h('li', { className: 'row soft' }, 'Chưa có việc nào. Gõ việc đầu tiên ở dưới nha.')),
    h('form', { className: 'add', onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; db.tasks.push({ id: uid(), text, day: dayKey(), done: false, doneDay: null }); save(); draw(); $('#new-task').focus(); } }, input, h('button', {}, 'Thêm')), stk(!tasks.length ? 'idle' : left ? 'todo' : 'done', 'low'));

  const nextCard = h('section', { className: 'card second' }, h('h2', {}, 'Buổi dạy tới'), n
    ? [h('p', {}, h('b', {}, near(new Date(n.start))), `, ${span(n)}`), h('p', { className: 'soft' }, planText(n)), fileLinks(n), n.prep && h('p', { className: 'prep' }, h('b', {}, 'Chuẩn bị: '), n.prep),
      h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => go('pte') }, 'Mở bài dạy'))]
    : h('p', { className: 'soft' }, 'Chưa có buổi nào sắp tới.'));

  const week = h('section', { className: 'card' }, h('h2', {}, '7 ngày tới'), [...Array(7)].map((_, i) => {
    const d = plus(now, i), k = dayKey(d);
    const items = onDay(k).filter((x) => x.kind !== 'cd').map((x) => ({ text: x.kind === 'pte' ? `PTE ${x.time}` : x.time ? `${x.name}, ${x.time}` : x.name }));
    return h('div', { className: 'day' + (i ? '' : ' now') }, h('b', {}, `${SHORT[d.getDay()]} ${dm(d)}`), h('div', { className: items.length ? '' : 'soft' }, items.length ? items.map((x) => h('div', {}, x.text)) : 'Trống'));
  }));

  const s = db.stars[key];
  const star = h('section', { className: 'card star' }, stk('star', 'sit'), h('h2', {}, 'Tử vi hôm nay'), s
    ? [['Con giáp', s.cg], ['Cung', s.cung], ['Lá số', s.ls]].filter((x) => x[1]).map(([a, b]) => h('p', {}, h('b', {}, a + ': '), b))
    : h('p', { className: 'soft' }, 'Hết tử vi viết sẵn rồi. Nhắn em viết đợt mới nha.'));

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
const phoneHome = ({ now, key, n, left, src, pos, alt, taskCard, nextCard, week, count, s }) => {
  const teach = sessions().find((x) => dayKey(new Date(x.start)) === key && x.state !== 'nghi');
  const ev = db.events.filter((e) => eventDays(e)[1] >= key).sort((a, b) => (eventDays(a)[0] < eventDays(b)[0] ? -1 : 1))[0];
  const tile = (k, small) => h('button', { type: 'button', className: 'tile', onclick: () => go(k) }, mark(k), h('span', {}, h('b', {}, ROOMS[k][0].replace('Lớp ', '')), h('small', {}, small)));
  let ri = 0; const round = (img, at, name, small, act) => h('button', { type: 'button', className: 'round', onclick: act }, h('img', { src: theme().rounds ? `dan/${themeId()}/${theme().rounds[ri++]}.webp` : art(img), alt: '', style: `object-position:${at}` }), h('b', {}, name), h('small', {}, small));
  const dates = nextDates(key), want = db.wishes.length, starText = s && [['Con giáp', s.cg], ['Cung', s.cung], ['Lá số', s.ls]].filter((x) => x[1]), open = starOpen === key;
  taskCard.id = 'viec';
  return [h('div', { className: 'phone' },
    h('div', { className: 'poster' }, h('h1', {}, h('span', {}, DAYS[now.getDay()]), h('span', {}, `tháng ${now.getMonth() + 1}`)), h('p', { className: 'soft' }, teach ? `Dạy PTE ${span(teach)}` : 'Hôm nay không có lớp'), h('b', { className: 'num' }, String(now.getDate())), extra(), THEMES[themeId()].art ? h('img', { className: 'cutout', src: art('poster.webp'), alt: 'Khay trà có ấm, chén, bánh và cành hoa' }) : h('img', { src, alt, style: `object-position:${pos}` })),
    h('p', { className: 'under' }, h('span', {}, left ? `Còn ${left} việc` : 'Chưa có việc nào'), n && h('span', {}, `${near(new Date(n.start)).replace('Ngày mai', 'Mai')} ${hm(new Date(n.start))} dạy PTE`)),
    h('div', { className: 'tiles' }, stk('peek', 'sit'), tile('lich', ev ? `${dm(fromKey(eventDays(ev)[0]))} ${ev.name}` : 'Cả tháng'), tile('pte', n ? `${near(new Date(n.start)).replace('Ngày mai', 'Mai')} ${hm(new Date(n.start))}` : 'Xếp lịch'), tile('hoc', 'Sắp có'), tile('tien', `Tháng ${now.getMonth() + 1}`)),
    h('div', { className: 'rounds' }, round('hang.jpg', '30% 88%', 'Việc', left ? `còn ${left}` : 'trống', () => $('#viec').scrollIntoView({ block: 'center' })), round('lam.jpg', '12% 62%', 'Ghi chú', db.notes.length ? `${db.notes.length} tờ` : 'viết đi', () => go('ghi')), round('xong.jpg', '42% 42%', 'Muốn mua', want ? `${want} món` : 'chưa có', () => { go('tien'); $('#muon').scrollIntoView({ block: 'center' }); })),
    dates.length ? h('div', { className: 'split' }, dates.map(([name, d]) => h('div', {}, h('span', {}, name), h('b', {}, d ? `${d} ngày` : 'Hôm nay')))) : null,
    h('section', { className: 'banner' + (open ? ' open' : '') }, h('div', {}, h('h2', {}, 'Tử vi hôm nay'), starText ? (open ? starText.map(([a, b]) => h('p', {}, h('b', {}, a + ': '), b)) : h('p', { className: 'soft plan' }, starText[0][1])) : h('p', { className: 'soft' }, 'Hết tử vi viết sẵn rồi.'),
      starText && h('button', { type: 'button', 'aria-expanded': String(open), onclick: () => { starOpen = open ? '' : key; draw(); } }, open ? 'Gấp lại' : 'Đọc')), !open && h('img', { src: theme().star ? `dan/${themeId()}/${theme().star}.webp` : art('xong.jpg'), alt: '' })),
    taskCard, nextCard, week, count)];
};

// Tablet and laptop: the picture stands on the left and the cards sit around it
const STAND = { 'cua.jpg': ['50% 50%', 'low'], 'lam.jpg': ['16% 50%', ''], 'xong.jpg': ['42% 50%', 'low'], 'trang.jpg': ['72% 50%', 'low'], 'den.jpg': ['37% 50%', 'low'] };
const wideHome = ({ now, key, n, line, left, src, alt, taskCard, star, counts, name, date, addCount }) => {
  const t = now.getHours(), part = t < 11 ? 'sáng' : t < 13 ? 'trưa' : t < 18 ? 'chiều' : 'tối', [pos, place] = STAND[src];
  const first = new Date(now.getFullYear(), now.getMonth(), 1), start = plus(first, -((first.getDay() + 6) % 7));
  const total = Math.ceil(((first.getDay() + 6) % 7 + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7) * 7;
  const toDay = (k) => { calDay = k; calMonth = k.slice(0, 7); go('lich'); };
  const cell = (d) => {
    const k = dayKey(d); if (d.getMonth() !== now.getMonth()) return h('span', {});
    const items = onDay(k).filter((x) => x.kind !== 'off');
    return h('button', { type: 'button', className: (k === key ? 'now' : '') + (items.length ? ' has' : ''), 'aria-label': `${DAYS[d.getDay()]} ${dm(d)}${items.length ? ': ' + items.map((x) => x.name).join(', ') : ', trống'}`, onclick: () => toDay(k) }, h('b', {}, String(d.getDate())));
  };
  const busy = [...Array(7)].map((_, i) => plus(now, i)).map((d) => [d, onDay(dayKey(d)).filter((x) => x.kind !== 'cd' && x.kind !== 'off')]).filter((x) => x[1].length);
  const more = sessions().filter((s) => s.state !== 'nghi' && s.state !== 'day' && new Date(s.end) > now).length;
  return [h('div', { className: 'around' },
    h('div', { className: `scene ${place}` }, h('img', { src: art(src), alt, style: `object-position:${pos}` }), extra(),
      h('div', { className: 'card hello' }, h('h1', {}, `Chào buổi ${part}, ${db.name === 'Cô chủ' ? 'cô chủ' : db.name}`), h('p', { className: 'soft' }, `${DAYS[now.getDay()]} ${dm(now)}. ${line}${left ? ` Còn ${left} việc.` : ''}`))),
    h('section', { className: 'card a-cal' },
      h('div', {}, h('h2', {}, `Tháng ${now.getMonth() + 1}`), h('div', { className: 'mini' }, ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => h('small', {}, x)), [...Array(total)].map((_, i) => cell(plus(start, i))))),
      h('div', {}, h('h2', {}, 'Đếm ngược'), h('ul', {}, counts), h('details', { className: 'plus' }, h('summary', {}, 'Thêm ngày đếm'), h('form', { className: 'cdadd', onsubmit: addCount }, name, date, h('button', {}, 'Thêm'))), stk('count', 'low'))),
    h('section', { className: 'card a-next' }, h('h2', {}, 'Buổi dạy tới'), n
      ? [h('div', { className: 'lesson' }, h('img', { src: art('hang.jpg'), alt: '' }), h('div', {}, h('p', {}, h('b', {}, near(new Date(n.start))), `, ${span(n)}`), h('p', { className: 'soft plan' }, planText(n)), h('button', { type: 'button', onclick: () => go('pte') }, 'Mở bài dạy'))),
        fileLinks(n), n.prep && h('p', { className: 'prep' }, h('b', {}, 'Chuẩn bị: '), n.prep),
        h('p', { className: 'foot' }, `Còn ${more} buổi nữa là hết khoá`)]
      : h('p', { className: 'soft' }, 'Chưa có buổi nào sắp tới.')),
    h('section', { className: 'card a-note' }, h('h2', {}, 'Ghi nhanh'), quickNote()),
    h('section', { className: 'card a-soon' }, stk('week', 'sit'), h('h2', {}, '7 ngày tới'), busy.length ? busy.map(([d, xs]) => h('div', { className: 'day' + (dayKey(d) === key ? ' now' : '') }, h('b', {}, `${SHORT[d.getDay()]} ${dm(d)}`), h('div', {}, xs.map((x) => h('div', {}, x.kind === 'pte' ? `PTE ${hm(new Date(x.at))}` : x.time ? `${x.name}, ${x.time}` : x.name))))) : h('p', { className: 'soft' }, 'Tuần này trống.')),
    taskCard, star)];
};

// --- Lịch
let calMonth = null, calDay = null, calEdit = null;
const eventForm = (e) => {
  const isNew = !e, id = (k) => `ev-${k}`, [from, to] = e ? eventDays(e) : [calDay, calDay];
  const name = h('input', { id: id('name'), maxLength: 120, value: e?.name || '', placeholder: 'Ví dụ: Cà phê với bạn' });
  const day = h('input', { id: id('day'), type: 'date', value: from }), end = h('input', { id: id('to'), type: 'date', value: to > from ? to : '' });
  const time = h('input', { id: id('time'), type: 'time', value: e && !e.allDay ? hm(new Date(e.start)) : '' });
  const box = (k, label, input) => h('div', {}, h('label', { htmlFor: id(k) }, label), input);
  return h('form', { className: 'edit', onsubmit: (x) => {
    x.preventDefault();
    if (!name.value.trim() || !day.value) { toast('Điền tên và ngày giúp em nha.'); return; }
    if (end.value && end.value < day.value) { toast('Ngày kết thúc phải sau ngày bắt đầu.'); return; }
    const o = { id: e?.id || uid(), name: name.value.trim(), day: day.value, allDay: !time.value, start: new Date(`${day.value}T${time.value || '00:00'}`).toISOString() };
    if (end.value && end.value > day.value) o.to = end.value;
    if (e) db.events[db.events.indexOf(e)] = o; else db.events.push(o);
    calDay = o.day; calMonth = o.day.slice(0, 7); calEdit = null; save(); draw(); toast(isNew ? 'Đã thêm vào lịch' : 'Đã sửa');
  } }, box('name', 'Tên', name), h('div', { className: 'two' }, box('day', 'Ngày', day), box('time', 'Giờ (bỏ trống là cả ngày)', time)), box('to', 'Tới ngày (nếu kéo dài nhiều ngày)', end),
    h('div', { className: 'btns' }, h('button', {}, isNew ? 'Thêm vào lịch' : 'Lưu'), h('button', { type: 'button', className: 'ghost', onclick: () => { calEdit = null; draw(); } }, 'Thôi'),
      e && h('button', { type: 'button', className: 'quiet', onclick: () => { calEdit = null; drop('events', e, e.name); } }, 'Xoá')));
};
const calendar = () => {
  const now = dayKey(); calDay ??= now; calMonth ??= calDay.slice(0, 7);
  const [y, m] = calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), start = plus(first, -((first.getDay() + 6) % 7));
  const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(y, m, 0).getDate()) / 7);
  const move = (n) => { const d = new Date(y, m - 1 + n, 1); calMonth = dayKey(d).slice(0, 7); calDay = calMonth === now.slice(0, 7) ? now : dayKey(d); calEdit = null; draw(); };
  const pick = (k, focus) => { calDay = k; calMonth = k.slice(0, 7); calEdit = null; draw(); if (focus) $('.cal [aria-pressed=true]')?.focus(); };
  const cell = (k) => {
    const d = fromKey(k), items = onDay(k), say = `${DAYS[d.getDay()]} ${dm(d)}${items.length ? ': ' + items.map((x) => x.name).join(', ') : ', trống'}`;
    return h('button', { type: 'button', className: `cell${k.slice(0, 7) !== calMonth ? ' out' : ''}${k === now ? ' now' : ''}`, 'aria-pressed': String(k === calDay), 'aria-label': say, onclick: () => pick(k),
      onkeydown: (e) => { const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (n) { e.preventDefault(); pick(dayKey(plus(d, n)), true); } } },
      h('b', {}, String(d.getDate())), h('span', { className: 'marks' }, items.slice(0, 3).map((x) => h('i', { className: x.kind }, x.kind === 'pte' ? `PTE ${x.time.slice(0, 5)}` : x.name)), items.length > 3 && h('em', {}, `+${items.length - 3}`)));
  };
  const d = fromKey(calDay), items = onDay(calDay);
  const row = (x) => h('li', { className: `ag ${x.kind}` }, x.kind === 'ev' && calEdit === x.src ? eventForm(x.src)
    : [h('div', {}, h('b', {}, x.name), h('small', {}, x.kind === 'cd' ? 'Trong mục Đếm ngược' : [x.time || (x.src.to ? `${dm(fromKey(eventDays(x.src)[0]))} tới ${dm(fromKey(x.src.to))}` : 'Cả ngày'), x.kind === 'pte' && planText(x.src)].filter(Boolean).join(' · '))),
      x.kind === 'cd' ? null : h('button', { type: 'button', className: 'quiet', 'aria-label': x.kind === 'ev' ? `Sửa ${x.name}` : 'Mở bài dạy', onclick: () => { if (x.kind === 'ev') { calEdit = x.src; draw(); $('#ev-name')?.focus(); } else { openId = x.src.id; allLater = true; go('pte'); $(`#plan-${x.src.id}`)?.scrollIntoView({ block: 'center' }); } } }, x.kind === 'ev' ? 'Sửa' : 'Mở')]);
  return [h('div', { className: 'head' }, h('h1', {}, `Tháng ${m}, ${y}`), h('div', { className: 'move' }, h('button', { type: 'button', className: 'ghost', 'aria-label': 'Tháng trước', onclick: () => move(-1) }, icon('M15 6l-6 6 6 6')), h('button', { type: 'button', className: 'ghost', onclick: () => pick(now) }, 'Hôm nay'), h('button', { type: 'button', className: 'ghost', 'aria-label': 'Tháng sau', onclick: () => move(1) }, icon('M9 6l6 6-6 6')))),
    h('div', { className: 'grid calpage' },
      h('section', { className: 'card cal' }, h('div', { className: 'week' }, ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => h('span', {}, x))), h('div', { className: 'days' }, [...Array(weeks * 7)].map((_, i) => cell(dayKey(plus(start, i)))))),
      h('section', { className: 'card' }, h('h2', {}, `${DAYS[d.getDay()]}, ${dm(d)}`), h('ul', {}, items.length ? items.map(row) : [h('li', { className: 'row soft' }, 'Ngày này chưa có gì.'), stk('free', 'low')]),
        calEdit === 'moi' ? eventForm(null) : h('div', { className: 'btns' }, h('button', { type: 'button', onclick: () => { calEdit = 'moi'; draw(); $('#ev-name').focus(); } }, 'Thêm lịch'))))];
};

// --- Lớp PTE
const filesOf = (s) => (Array.isArray(s.files) ? s.files : []).filter((f) => /^https:\/\//.test(f.url));
const fileLinks = (s) => filesOf(s).length ? h('div', { className: 'links files' }, filesOf(s).map((f) => h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, f.name))) : null;
const fileBox = (s) => {
  const url = h('input', { className: 'keep', inputMode: 'url', autocomplete: 'off', placeholder: 'Dán link vào đây', 'aria-label': 'Link file' }), name = h('input', { className: 'keep', maxLength: 80, placeholder: 'Tên file', 'aria-label': 'Tên file' });
  const list = filesOf(s), put = (next, text) => { const old = s.files; s.files = next; openId = s.id; save(); draw(); toast(text, () => { s.files = old; save(); draw(); }); };
  return h('div', { className: 'filebox' }, h('label', {}, 'File dạy'), list.length ? h('ul', { className: 'links' }, list.map((f) => h('li', {}, h('a', { className: 'link ghost', href: f.url, target: '_blank', rel: 'noopener' }, f.name), h('button', { type: 'button', className: 'ghost x', 'aria-label': `Gỡ ${f.name}`, onclick: () => put(s.files.filter((x) => x !== f), `Đã gỡ ${f.name} khỏi buổi này`) }, '×')))) : h('p', { className: 'soft' }, 'Buổi này chưa có file nào.'),
    h('details', { className: 'plus' }, h('summary', {}, 'Thêm file'), h('form', { className: 'cdadd', onsubmit: (e) => {
      e.preventDefault(); let u = url.value.trim(); if (/^[\w-]+(\.[\w-]+)+\//.test(u)) u = 'https://' + u;
      try { if (new URL(u).protocol !== 'https:') throw 0; } catch { toast('Link phải bắt đầu bằng https:// nha.'); url.focus(); return; }
      put([...(s.files || []), { id: uid(), name: name.value.trim() || new URL(u).hostname.replace('www.', ''), url: u }], 'Đã thêm file');
    } }, name, url, h('button', {}, 'Thêm'))));
};
const editor = (s) => {
  const field = (key, label, rows) => { const id = `${key}-${s.id}`; return [h('label', { htmlFor: id }, label), h('textarea', { id, rows, value: s[key] || '', oninput: (e) => { s[key] = e.target.value; save(); } })]; };
  const mark = (state, text) => () => { const old = s.state; s.state = state; save(); draw(); toast(text, () => { s.state = old; save(); draw(); }); };
  const time = (key, label) => { const id = `${key}-${s.id}`; return h('div', {}, h('label', { htmlFor: id }, label), h('input', { type: 'datetime-local', id, value: local(s[key]), onchange: (e) => {
    const d = new Date(e.target.value); if (isNaN(d)) return;
    if (key === 'start') { const len = new Date(s.end) - new Date(s.start); s.start = d.toISOString(); s.end = new Date(+d + len).toISOString(); }
    else if (+d > +new Date(s.start)) s.end = d.toISOString();
    else { toast('Giờ kết thúc phải sau giờ bắt đầu.'); e.target.value = local(s.end); return; }
    save(); draw();
  } })); };
  return h('div', { className: 'edit' }, fileBox(s), field('prep', 'Cần chuẩn bị', 2), field('plan', 'Nội dung dạy', 2), field('homework', 'Bài về nhà', 2), field('note', 'Ghi chú', 1),
    h('div', { className: 'two' }, time('start', 'Bắt đầu'), time('end', 'Kết thúc')),
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!s.ready, onchange: (e) => { s.ready = e.target.checked; save(); } }), 'Đã soạn bài'),
    h('div', { className: 'btns' }, s.state === 'day' || s.state === 'nghi'
      ? h('button', { type: 'button', className: 'ghost', onclick: mark('', 'Đã bỏ đánh dấu') }, s.state === 'day' ? 'Bỏ đánh dấu đã dạy' : 'Dạy lại buổi này')
      : [h('button', { type: 'button', onclick: mark('day', 'Đã ghi là dạy xong') }, 'Dạy xong'), h('button', { type: 'button', className: 'ghost', onclick: mark('nghi', 'Đã ghi là nghỉ') }, 'Nghỉ buổi này')],
      h('button', { type: 'button', className: 'quiet', onclick: () => drop('sessions', s, 'buổi này') }, 'Xoá')));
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
  const h1 = (x) => x.toLocaleString('vi-VN') + ' giờ';
  return [h('div', { className: 'top' }, stk('pte', 'title'), h('h1', {}, 'Lớp PTE'), h('p', { className: 'soft' }, 'Giờ hiện theo máy cô chủ đang dùng.')),
    h('div', { className: 'grid pte' }, h('div', { className: 'col' },
      n ? h('section', { className: 'card next' }, h('h2', {}, `${near(new Date(n.start))}, ${span(n)}`), h('p', { className: 'soft' }, `${number(n)}, buổi tới`), editor(n))
        : h('section', { className: 'card' }, h('p', {}, 'Chưa có buổi nào sắp tới. Bấm "Thêm buổi" để xếp lịch.')),
      waiting.length ? h('section', { className: 'card' }, h('h2', {}, 'Buổi đã qua, chưa đánh dấu'), h('p', { className: 'soft' }, 'Bấm vào, chọn "Dạy xong" hoặc "Nghỉ" để tiền dạy tính đúng.'), waiting.map(line)) : null,
      h('section', { className: 'card' }, h('h2', {}, `Các buổi sau (${later.length})`), later.slice(0, allLater ? undefined : 5).map(line), h('div', { className: 'btns' }, later.length > 5 && h('button', { type: 'button', className: 'ghost', onclick: () => { allLater = !allLater; draw(); } }, allLater ? 'Thu gọn' : `Xem hết ${later.length} buổi`), h('button', { type: 'button', className: 'ghost', onclick: () => {
        const base = all.length ? new Date(all[all.length - 1].start) : new Date(new Date().setHours(17, 30, 0, 0)); const d = plus(base, all.length ? 2 : 1); d.setHours(base.getHours(), base.getMinutes());
        const s = { id: uid(), start: d.toISOString(), end: new Date(+d + 54e5).toISOString(), plan: '', homework: '', note: '', state: '', ready: false }; db.sessions.push(s); openId = s.id; allLater = true; save(); draw(); $('#plan-' + s.id)?.focus();
      } }, 'Thêm buổi'))),
      past.length ? h('section', { className: 'card' }, h('h2', {}, 'Đã xong và đã nghỉ'), past.map(line)) : null),
    h('div', { className: 'col' },
      h('section', { className: 'card' }, h('h2', {}, 'Tiền dạy'), h('select', { 'aria-label': 'Tháng', onchange: (e) => { month = e.target.value; draw(); } }, months.map((x) => h('option', { value: x, selected: x === m }, `Tháng ${+x.slice(5)}/${x.slice(0, 4)}`))),
        h('div', { className: 'pay' }, h('div', {}, h('p', { className: 'big' }, vnd(did * db.rate)), h('small', {}, `Đã dạy ${h1(did)}`)), h('div', {}, h('p', { className: 'big', style: 'color:var(--ink)' }, vnd(full * db.rate)), h('small', {}, `Cả tháng nếu dạy đủ ${h1(full)}`))),
        h('label', { htmlFor: 'rate' }, 'Tiền mỗi giờ (đ)'), h('input', { id: 'rate', type: 'number', min: 0, step: 1000, value: db.rate, onchange: (e) => { db.rate = Math.max(0, +e.target.value || 0); save(); draw(); } })),
      db.links.length ? h('section', { className: 'card' }, h('h2', {}, 'File của lớp'), h('div', { className: 'links' }, db.links.filter((l) => /^https:\/\//.test(l.url)).map((l) => h('a', { className: 'link ghost', href: l.url, target: '_blank', rel: 'noopener' }, l.name)))) : null))];
};

const soon = (title, img, pos, text) => () => [h('div', { className: 'soon' }, h('div', {}, h('h1', {}, title), h('p', { className: 'soft' }, 'Phòng này chưa dọn xong.')), h('img', { src: art(img), alt: theme().alt || 'Mon và Bèo', style: `object-position:${pos}` }), h('p', {}, text))];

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
const CATS = { 'Ăn uống': 'M6 3v7a3 3 0 006 0V3M9 3v18M18 3c-3 2-3 8 0 9v9', 'Đi lại': 'M5 11l2-5h10l2 5v7H5zM5 14h14M8 18v2M16 18v2', 'Mua sắm': 'M6 8h12l1 12H5zM9 8a3 3 0 016 0', 'Mon & Bèo': 'M8 15c0-4 8-4 8 0 2 4-1 5-4 4-3 1-6 0-4-4zM5 10v1M9.5 6v1M14.5 6v1M19 10v1', 'Nhà cửa': 'M3 11l9-7 9 7M5 9.5V20h14V9.5', 'Học và design': 'M14 4l6 6-9 9H5v-6zM12 6l6 6', 'Đi chơi': 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z', 'Khác': 'M6 12h.01M12 12h.01M18 12h.01' };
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
const cashOpen = (x) => { cashEdit = x; draw(); $('#ca-form').scrollIntoView({ block: 'nearest' }); $('#ca-amount').focus(); };
const cashForm = (cur) => {
  const x = cashEdit, old = db.spends.includes(x) ? x : null; let kind = x.kind || 'chi', money = x.cur || cur;
  const amount = h('input', { id: 'ca-amount', inputMode: money === 'AUD' ? 'decimal' : 'text', autocomplete: 'off', value: x.amount ? (money === 'AUD' ? String(x.amount) : x.amount.toLocaleString('vi-VN')) : '', placeholder: money === 'AUD' ? '12.50' : '130k, 1tr5 hoặc 45.000', oninput: () => tell() }), say = h('small', { role: 'status' });
  const name = h('input', { id: 'ca-name', maxLength: 120, value: x.name || '', placeholder: 'Ví dụ: Phở với bạn' }), day = h('input', { id: 'ca-day', type: 'date', value: x.day || (cashMonth === dayKey().slice(0, 7) ? dayKey() : cashMonth + '-01') });
  const pick = (id, list, now) => h('select', { id }, list.map((v) => h('option', { value: v, selected: v === now }, v)));
  const cat = pick('ca-cat', Object.keys(CATS), x.cat || 'Ăn uống'), way = pick('ca-way', WAYS, x.way || local_('tra') || WAYS[0]), fixed = h('input', { type: 'checkbox', checked: !!x.fixed });
  const box = (id, label, input) => h('div', {}, h('label', { htmlFor: id }, label), input);
  const catBox = box('ca-cat', 'Loại', cat), fixBox = h('label', { className: 'check' }, fixed, 'Tháng nào cũng phải trả');
  const seg = h('div', { className: 'seg', role: 'group', 'aria-label': 'Kiểu khoản' }, [['chi', 'Chi'], ['thu', 'Thu'], ['danh', 'Để dành']].map(([v, t]) => h('button', { type: 'button', value: v, onclick: () => { kind = v; show(); } }, t)));
  const show = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.value === kind)); catBox.hidden = fixBox.hidden = kind !== 'chi'; };
  const tell = () => { const n = amountOf(amount.value, money); say.textContent = !amount.value.trim() ? '' : n > 0 ? `= ${cash(n, money)}` : 'Số này em chưa đọc được'; };
  show(); tell();
  return h('form', { id: 'ca-form', className: 'card edit', onsubmit: (e) => {
    e.preventDefault(); const n = amountOf(amount.value, money);
    if (!(n > 0)) { toast('Điền số tiền giúp em nha.'); amount.focus(); return; }
    if (!day.value) { toast('Chọn ngày giúp em nha.'); return; }
    const o = { id: old?.id || uid(), kind, day: day.value, name: name.value.trim() || (kind === 'chi' ? cat.value : kind === 'thu' ? 'Khoản thu' : 'Để dành'), amount: n, cur: money, way: way.value };
    if (kind === 'chi') { o.cat = cat.value; if (fixed.checked) o.fixed = true; }
    if (old) db.spends[db.spends.indexOf(old)] = o; else db.spends.push(o);
    const wish = x.wish && db.wishes.find((w) => w.id === x.wish), at = db.wishes.indexOf(wish); if (wish) db.wishes.splice(at, 1);
    local_('tra', way.value); cashEdit = null; cashMonth = o.day.slice(0, 7); save(); draw();
    toast(old ? 'Đã sửa' : `Đã ghi ${cash(n, money)}`, old ? null : () => { db.spends = db.spends.filter((s) => s.id !== o.id); if (wish) db.wishes.splice(at, 0, wish); save(); draw(); });
  } }, h('h2', {}, old ? 'Sửa khoản này' : 'Ghi khoản mới'), seg,
    h('div', { className: 'two' }, h('div', {}, h('label', { htmlFor: 'ca-amount' }, `Số tiền (${money === 'AUD' ? 'đô Úc' : 'đồng'})`), amount, say), box('ca-name', 'Tên', name)),
    h('div', { className: 'three' }, catBox, box('ca-day', 'Ngày', day), box('ca-way', 'Trả bằng', way)), fixBox,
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
  const [y, m] = cashMonth.split('-').map(Number), of = (k) => db.spends.filter((x) => x.cur === cur && x.day.startsWith(k)), sum = (list, f) => list.filter(f).reduce((t, x) => t + x.amount, 0);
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
  const wName = h('input', { className: 'keep', placeholder: 'Món gì', 'aria-label': 'Món muốn mua', maxLength: 120 }), wPrice = h('input', { className: 'keep', placeholder: cur === 'AUD' ? 'Giá ($)' : 'Giá', 'aria-label': 'Giá', autocomplete: 'off' });
  const label = (x) => (x.kind === 'chi' ? x.cat : x.kind === 'thu' ? 'Thu' : 'Để dành');
  return [h('section', { className: 'card cash-top' }, h('img', { src: art('xong.jpg'), alt: 'Mon và Bèo nằm ôm nhau' }), h('div', {}, h('h1', {}, `Tiền của ${db.name === 'Cô chủ' ? 'cô chủ' : db.name}`), h('p', { className: 'soft' }, days == null ? `Tháng ${m}/${y}` : days ? `Tháng này còn ${days} ngày` : 'Hôm nay là ngày cuối tháng')),
      h('div', { className: 'tools' }, segment('Loại tiền', cur, [['VND', 'VND'], ['AUD', 'AUD']], (v) => { cashEdit = null; setPref('tien', v); }),
        h('div', { className: 'when' }, h('button', { type: 'button', className: 'quiet', 'aria-label': 'Tháng trước', onclick: () => move(-1) }, icon('M15 6l-6 6 6 6')), h('b', {}, `Tháng ${m}${y === new Date().getFullYear() ? '' : `/${y}`}`), h('button', { type: 'button', className: 'quiet', 'aria-label': 'Tháng sau', onclick: () => move(1) }, icon('M9 6l6 6-6 6'))),
        !cashEdit && h('button', { type: 'button', onclick: () => cashOpen({}) }, 'Ghi khoản mới'))),
    cashEdit && cashForm(cur),
    h('div', { className: 'stats' }, stat('Thu', $$(thu), 'M12 19V5M6 11l6-6 6 6'), stat('Chi', $$(chi), 'M12 5v14M6 13l6 6 6-6'), stat('Để dành', $$(danh), 'M4 13a7 6 0 0114-2l2 1v3l-2 1-1 3h-3v-2h-4v2H7l-1-3a6 6 0 01-2-3zM9 9h4'), stat('Cố định', $$(sum(list, (x) => x.kind === 'chi' && x.fixed)), 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2'),
      stat('Muốn mua', `${db.wishes.length} món`, 'M4 9h16v11H4zM3 6h18v3H3zM12 6v14M12 6c-5 0-5-4-2-3 1 0 2 3 2 3zM12 6c5 0 5-4 2-3-1 0-2 3-2 3z', 'wish'), stat('Còn xài được', $$(left), 'M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13.5h.01', 'left')),
    h('div', { className: 'charts' },
      h('section', { className: 'card' }, h('h2', {}, 'Chi vào đâu'), chi ? [ring(parts, chi, short(chi, cur)), h('ul', { className: 'legend' }, parts.map(([n, v], i) => h('li', {}, h('i', { className: `r${i + 1}` }), h('span', {}, n), h('b', {}, `${Math.round(v / chi * 100)}%`))))] : none('Tháng này chưa ghi khoản chi nào.')),
      h('section', { className: 'card' }, h('div', { className: 'ch' }, h('h2', {}, '6 tháng'), h('small', {}, h('i', { className: 'k thu' }), 'Thu', h('i', { className: 'k chi' }), 'Chi')),
        h('div', { className: 'bars', role: 'img', 'aria-label': six.map(([k, a, b]) => `Tháng ${+k.slice(5)}: thu ${$$(a)}, chi ${$$(b)}`).join('. ') }, six.map(([k, a, b]) => h('div', { title: `Thu ${$$(a)}, chi ${$$(b)}` }, h('i', { className: 'thu', style: `height:${a / top * 100}%` }), h('i', { className: 'chi', style: `height:${b / top * 100}%` }), h('small', {}, `T${+k.slice(5)}`)))),
        h('div', { className: 'avg' }, h('div', {}, h('small', {}, 'Chi trung bình'), h('b', {}, spent.length ? $$(Math.round(spent.reduce((t, x) => t + x[2], 0) / spent.length)) : 'Chưa có')), h('div', {}, h('small', {}, `So với tháng ${+six[4][0].slice(5)}`), h('b', {}, diff == null ? 'Chưa có để so' : diff === 0 ? 'Bằng nhau' : `${diff > 0 ? 'thêm' : 'bớt'} ${Math.abs(diff)}%`)))),
      h('section', { className: 'card' }, h('h2', {}, 'Từng loại'), cats.length ? cats.map(([n, v], i) => h('div', { className: 'cat' }, h('i', {}, icon(CATS[n] || CATS['Khác'])), h('div', {}, h('b', {}, n), h('s', {}, h('i', { className: `r${Math.min(i + 1, 5)}`, style: `width:${v / cats[0][1] * 100}%` }))), h('b', {}, $$(v)))) : none('Ghi khoản đầu tiên là chỗ này tự hiện.'))),
    h('div', { className: 'lower' },
      h('section', { className: 'card book' }, h('div', { className: 'ch' }, h('h2', {}, 'Mới ghi'), list.length > 8 && h('button', { type: 'button', className: 'quiet', onclick: () => { cashAll = !cashAll; draw(); } }, cashAll ? 'Thu gọn' : `Xem hết ${list.length} khoản`)),
        list.length ? [h('div', { className: 'tx hd', 'aria-hidden': 'true' }, ['Ngày', 'Tên', 'Loại', 'Trả bằng', 'Số tiền'].map((t) => h('span', {}, t))), list.slice(0, cashAll ? undefined : 8).map((x) => h('button', { type: 'button', className: 'tx', 'aria-label': `Sửa ${x.name}, ${label(x)}, ${$$(x.amount)}, ngày ${dm(fromKey(x.day))}`, onclick: () => cashOpen(x) }, h('span', {}, dm(fromKey(x.day))), h('b', {}, x.name), h('span', {}, label(x)), h('span', {}, x.way), h('b', { className: x.kind }, `${x.kind === 'thu' ? '+' : '−'}${$$(x.amount)}`)))] : none(`Tháng này chưa ghi khoản nào bằng ${cur}.`)),
      h('section', { className: 'card', id: 'muon' }, stk('wish', 'sit'), h('h2', {}, 'Muốn mua'), h('ul', {}, db.wishes.map((w) => h('li', { className: 'row' }, h('span', {}, w.name, w.price ? h('small', {}, cash(w.price, w.cur)) : null), h('button', { type: 'button', className: 'ghost', onclick: () => cashOpen({ name: w.name, amount: w.price, cur: w.cur, cat: 'Mua sắm', wish: w.id }) }, 'Mua rồi'), h('button', { type: 'button', className: 'quiet x', 'aria-label': `Xoá ${w.name}`, onclick: () => drop('wishes', w, w.name) }, '×')))),
        !db.wishes.length && none('Thích món gì thì ghi vô đây, để dành từ từ.'),
        h('form', { className: 'cdadd', onsubmit: (e) => { e.preventDefault(); const n = wPrice.value.trim() ? amountOf(wPrice.value, cur) : 0; if (!wName.value.trim()) { toast('Điền tên món giúp em nha.'); return; } if (!(n >= 0)) { toast('Giá này em chưa đọc được.'); return; } db.wishes.push({ id: uid(), name: wName.value.trim(), price: n, cur }); save(); draw(); } }, wName, wPrice, h('button', {}, 'Thêm'))))];
};

const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(`${KEY}-${k}`) || ''; localStorage.setItem(`${KEY}-${k}`, v); } catch {} return ''; };
const root = document.documentElement.dataset;
// The side menu starts as icons only; 'chu' means the person asked for the names
const showPrefs = () => { if (pref('co')) root.size = pref('co'); else delete root.size; root.menu = pref('menu') === 'chu' ? 'chu' : 'gon'; root.bo = themeId(); root.deco = THEMES[themeId()].stickers ? 'co' : 'khong'; };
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
      h('h3', {}, 'Màu'), segment('Màu', mode, [['', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']], (v) => { mode = v; pref('mau', v); applyMode(); draw(); }),
      h('h3', {}, 'Cỡ chữ'), segment('Cỡ chữ', pref('co'), [['', 'Vừa'], ['lon', 'Lớn']], (v) => setPref('co', v)),
      wide.matches && [h('h3', {}, 'Menu bên trái'), segment('Menu bên trái', root.menu, [['gon', 'Chỉ icon'], ['chu', 'Có chữ']], (v) => setPref('menu', v))]),
    !window.claude && driveCard(),
    h('section', { className: 'card', id: 'sao-luu' }, h('h2', {}, 'Sao lưu'), h('p', { className: 'soft' }, link ? 'Drive đã giữ một bản mỗi ngày. Muốn chắc hơn thì chép thêm ở đây.' : 'Dữ liệu đang nằm trong máy này. Muốn đem qua máy khác thì chép bên này, dán bên kia.'),
      h('div', { className: 'btns' }, h('button', { type: 'button', onclick: copy }, 'Chép dữ liệu'), !window.claude && h('button', { type: 'button', className: 'ghost', onclick: file }, 'Tải file sao lưu'),
        h('label', { className: 'ghost pick' }, 'Mở file sao lưu', h('input', { type: 'file', accept: '.json,application/json', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) use(await f.text()); } }))),
      h('label', { htmlFor: 'b-text' }, 'Dán dữ liệu đã chép vào đây'), text, h('div', { className: 'btns' }, h('button', { type: 'button', className: 'ghost', onclick: () => use(text.value) }, 'Dùng dữ liệu vừa dán')), msg),
    h('section', { className: 'card' }, h('h2', {}, 'Dọn sạch'), h('p', { className: 'soft' }, link ? 'Xoá hết việc, lịch, ghi chú và tiền, cả trên Drive.' : 'Xoá hết việc, lịch, ghi chú và tiền trong máy này.'),
      h('div', { className: 'btns' }, sure ? [h('button', { type: 'button', onclick: () => { const old = db; db = { ...structuredClone(EMPTY), name: old.name, fixed: old.fixed }; sure = false; save(); draw(); toast('Đã xoá hết', () => { db = old; save(); draw(); }); } }, 'Xoá thật'), h('button', { type: 'button', className: 'ghost', onclick: () => { sure = false; draw(); } }, 'Thôi, giữ lại')]
        : h('button', { type: 'button', className: 'danger', onclick: () => { sure = true; draw(); } }, 'Xoá hết dữ liệu'))))];
};

const ROOMS = {
  nha: ['Nhà', 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6', home],
  lich: ['Lịch', 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8 3.5v4M16 3.5v4', calendar],
  ghi: ['Ghi chú', 'M6 3.5h12a1 1 0 011 1V15l-5 5.5H6a1 1 0 01-1-1v-15a1 1 0 011-1zM19 15h-5v5.5M8.5 8h7M8.5 12h4', notes],
  hoc: ['Bàn học', 'M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14', soon('Bàn học', 'lam.jpg', '20% 62%', 'Ở đây sẽ có điểm từng bài, điểm môn tự tính và tiến độ cả năm.')],
  pte: ['Lớp PTE', 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5', pte],
  ve: ['Xưởng vẽ', 'M14 4l6 6-9 9H5v-6zM12 6l6 6', soon('Xưởng vẽ', 'cua.jpg', '50% 34%', 'Ở đây sẽ có dự án, artwork và moodboard. Ảnh gốc nằm trong Google Drive của cô chủ.')],
  tien: ['Tiền', 'M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13.5h.01', money],
  'cai-dat': ['Cài đặt', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z', settings],
};
const icon = (path) => { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', path); svg.append(p); return svg; };
const menuBox = $('#menu');
const buildMenu = (small) => {
  const item = ([k, [name, path]]) => { const b = h('button', { type: 'button', className: 'item', title: small ? '' : name, onclick: () => { menuBox.close(); go(k); } }, mark(k), h('span', {}, name)); if (k === room) b.setAttribute('aria-current', 'page'); return b; };
  const all = Object.entries(ROOMS), slim = root.menu === 'gon';
  return h('div', { className: 'menu' },
    h('button', { type: 'button', className: 'me', 'aria-label': `${db.name}, mở cài đặt`, onclick: () => { menuBox.close(); go('cai-dat'); } }, h('img', { src: art('mon.jpg'), alt: '' }), h('span', {}, h('b', {}, db.name), h('small', {}, 'Nhà của Mon & Bèo'))),
    h('nav', { 'aria-label': 'Các phòng' }, all.filter(([k]) => k !== 'cai-dat').map(item), h('hr'), item(all.find(([k]) => k === 'cai-dat'))),
    !small && h('button', { type: 'button', className: 'item', style: 'color:var(--soft)', title: slim ? 'Mở rộng menu' : '', 'aria-label': slim ? 'Mở rộng menu' : 'Thu gọn menu', onclick: () => setPref('menu', slim ? 'chu' : 'gon') }, icon(slim ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'), h('span', {}, 'Thu gọn')),
    h('small', { className: 'ver' }, 'Bản 1.0'));
};
const drawNav = () => { $('#side').replaceChildren(buildMenu(false)); $('#bar-name').textContent = ROOMS[room][0]; $('#bar-me img').src = art('mon.jpg'); };
$('#open-menu').onclick = () => { menuBox.replaceChildren(buildMenu(true)); menuBox.showModal(); $('[aria-current]', menuBox)?.focus(); };
$('#bar-me').onclick = () => go('cai-dat');
menuBox.addEventListener('click', (e) => { if (e.target === menuBox) { const r = menuBox.getBoundingClientRect(); if (e.clientX > r.right) menuBox.close(); } });
let touchX = null;
menuBox.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
menuBox.addEventListener('touchend', (e) => { if (touchX != null && e.changedTouches[0].clientX - touchX < -60) menuBox.close(); touchX = null; });
wide.addEventListener('change', () => menuBox.close());
let drawnDay = '';
const draw = () => { const y = scrollY; drawnDay = dayKey(); drawNav(); $('#main').replaceChildren(...ROOMS[room][2]().filter(Boolean)); scrollTo({ top: y, behavior: 'instant' }); };
const go = (k) => { room = ROOMS[k] ? k : 'nha'; sure = false; calEdit = cashEdit = null; if (location.hash.slice(1) !== room) history.replaceState(null, '', '#' + room); draw(); scrollTo({ top: 0, behavior: 'instant' }); };
addEventListener('hashchange', () => { const k = location.hash.slice(1); if (ROOMS[k] && k !== room) go(k); });

// A half-filled form is never redrawn under someone's hands
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !!$('form.edit') || [...document.querySelectorAll('.keep')].some((e) => e.value);
const wake = () => { if (!typing() && !menuBox.open) draw(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wake);
wide.addEventListener('change', wake);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); if (Date.now() - lastOk > 15000) sync(); } else if (laterTimer) sync(); });
addEventListener('online', sync);
setInterval(() => { if (!document.hidden) sync(); }, 120000);
setInterval(() => { if (drawnDay !== dayKey()) wake(); }, 30000);
addEventListener('storage', (e) => { if (e.key === KEY) { const d = tidy(read()); if (d) { db = d; wake(); } } });

(async () => {
  applyMode();
  showPrefs();
  const kept = tidy(read());
  let file = null;
  try { const r = await fetch('du-lieu.json', { cache: 'no-cache' }); file = r.ok ? await r.json() : null; } catch {}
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
  sync();
  if (!window.claude && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}

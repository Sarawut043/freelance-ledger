import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const SUPABASE_URL = 'https://gudojehzgqekwuxayyak.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_TYmxYKu_GW04AMx8IY5gLw_eKIMwPbx';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const hasConfig = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('YOUR-PROJECT'));
const supabase = hasConfig ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const THB = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 });
const THB0 = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const p = Object.fromEntries(parts.map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const uid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const escapeHtml = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const categories = {
  income: ['ค่าจ้างฟรีแลนซ์', 'ออกแบบ / ครีเอทีฟ', 'พัฒนาเว็บไซต์ / โปรแกรม', 'ถ่ายภาพ / วิดีโอ', 'ค่าที่ปรึกษา', 'คอมมิชชัน', 'ขายสินค้า', 'รายได้อื่น ๆ'],
  expense: ['อาหาร / เครื่องดื่ม', 'เดินทาง', 'อุปกรณ์ทำงาน', 'ซอฟต์แวร์ / Subscription', 'ค่าอินเทอร์เน็ต / โทรศัพท์', 'การตลาด / โฆษณา', 'สำนักงาน', 'ภาษี / ค่าธรรมเนียม', 'สุขภาพ / ส่วนตัว', 'รายจ่ายอื่น ๆ']
};
const categoryColors = ['#a58de9', '#ed9eb3', '#79c5ac', '#e7bd76', '#7eb6d7', '#c9a2df', '#9ebc8d', '#edb48e', '#9da4e8', '#c5bdce'];
let dataLoadInProgress = null;
let user = null, profile = null, entries = [], demoMode = false, currentPage = 'dashboard', activePeriod = 'month', cashChart = null, pieChart = null, publicChart = null, editingEntryId = null, currentPublicData = null, publicPeriod = 'month';

function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function setAuthMessage(message, error = true) { $('#auth-message').textContent = message; $('#auth-message').style.color = error ? '#cf5570' : '#42a17f'; }
function setPage(page) {
  currentPage = page;
  $$('.page-content').forEach(el => el.classList.add('hidden'));
  $('#public-page').classList.add('hidden');
  $(`#page-${page}`)?.classList.remove('hidden');
  $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === page));
  const pageNames = { dashboard: 'ภาพรวม', transactions: 'รายรับ–รายจ่าย', archive: 'คลังใบเสร็จ', works: 'งานของฉัน', profile: 'โปรไฟล์สาธารณะ', settings: 'ตั้งค่า' };
  $('#breadcrumb-page').textContent = pageNames[page] || 'ภาพรวม';
  closeSidebar();
  if (page === 'dashboard') renderDashboard();
  if (page === 'transactions') renderTransactions();
  if (page === 'archive') renderArchive();
  if (page === 'works') renderWorks();
  if (page === 'profile') fillProfileForm();
  if (page === 'settings') fillSettings();
}
function openSidebar() { $('#sidebar').classList.add('open'); $('#sidebar-backdrop').classList.add('show'); }
function closeSidebar() { $('#sidebar').classList.remove('open'); $('#sidebar-backdrop').classList.remove('show'); }
function initials(name = 'F') { return String(name).trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || 'F'; }
function formatDate(value) { if (!value) return '—'; const d = new Date(`${value}T00:00:00`); return Number.isNaN(d.getTime()) ? value : dateFmt.format(d); }
function amount(value) { return THB.format(Number(value || 0)); }
function sum(list, kind) { return list.filter(e => !kind || e.kind === kind).reduce((a, e) => a + Number(e.amount || 0), 0); }
function monthKey(date) { return String(date || '').slice(0, 7); }
function currentMonthEntries() { const m = today().slice(0, 7); return entries.filter(e => monthKey(e.entry_date) === m); }
function demoSeed() {
  const now = new Date();
  const daysAgo = n => { const d = new Date(now); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  return [
    { id: uid(), kind: 'income', title: 'ออกแบบเว็บไซต์ Landing Page', category: 'พัฒนาเว็บไซต์ / โปรแกรม', amount: 18500, entry_date: daysAgo(1), client_name: 'Bloom Studio', project_name: 'Bloom Studio — Landing Page', payment_method: 'โอนเงิน', notes: 'ออกแบบและพัฒนาเว็บไซต์หน้าแรก พร้อม Responsive', receipt_number: 'FF-2026-001' },
    { id: uid(), kind: 'expense', title: 'Adobe Creative Cloud', category: 'ซอฟต์แวร์ / Subscription', amount: 1250, entry_date: daysAgo(2), client_name: 'Adobe', project_name: '', payment_method: 'บัตรเครดิต / เดบิต', notes: 'ค่าสมาชิกรายเดือน', receipt_number: 'FF-2026-002' },
    { id: uid(), kind: 'income', title: 'ออกแบบโลโก้แบรนด์', category: 'ออกแบบ / ครีเอทีฟ', amount: 9500, entry_date: daysAgo(4), client_name: 'Mellow Cafe', project_name: 'Mellow Cafe — Brand Identity', payment_method: 'PromptPay', notes: 'Logo + Color palette + Brand guide', receipt_number: 'FF-2026-003' },
    { id: uid(), kind: 'expense', title: 'ค่าเดินทางพบลูกค้า', category: 'เดินทาง', amount: 460, entry_date: daysAgo(5), client_name: 'Grab', project_name: '', payment_method: 'เงินสด', notes: 'เดินทางไปประชุมงาน', receipt_number: 'FF-2026-004' },
    { id: uid(), kind: 'income', title: 'ถ่ายภาพสินค้า 1 เซต', category: 'ถ่ายภาพ / วิดีโอ', amount: 6800, entry_date: daysAgo(9), client_name: 'Plantory', project_name: 'Plantory — Product Photography', payment_method: 'โอนเงิน', notes: 'ถ่ายภาพสินค้าและตกแต่งภาพ 12 ภาพ', receipt_number: 'FF-2026-005' },
    { id: uid(), kind: 'expense', title: 'ซื้ออุปกรณ์จัดแสง', category: 'อุปกรณ์ทำงาน', amount: 2350, entry_date: daysAgo(12), client_name: 'Camera House', project_name: '', payment_method: 'โอนเงิน', notes: 'ไฟ LED สำหรับถ่ายภาพ', receipt_number: 'FF-2026-006' },
    { id: uid(), kind: 'income', title: 'ดูแลเพจและคอนเทนต์', category: 'ค่าจ้างฟรีแลนซ์', amount: 12000, entry_date: daysAgo(16), client_name: 'Northside Market', project_name: 'Northside — Social Media', payment_method: 'โอนเงิน', notes: 'ดูแลคอนเทนต์ 1 เดือน', receipt_number: 'FF-2026-007' },
    { id: uid(), kind: 'expense', title: 'ค่าอินเทอร์เน็ต', category: 'ค่าอินเทอร์เน็ต / โทรศัพท์', amount: 599, entry_date: daysAgo(20), client_name: 'AIS', project_name: '', payment_method: 'PromptPay', notes: 'แพ็กเกจรายเดือน', receipt_number: 'FF-2026-008' },
    { id: uid(), kind: 'income', title: 'วางแผน UX/UI แอปพลิเคชัน', category: 'ออกแบบ / ครีเอทีฟ', amount: 14500, entry_date: daysAgo(23), client_name: 'Lunar Labs', project_name: 'Lunar Labs — UX/UI', payment_method: 'โอนเงิน', notes: 'User flow และ UI design 8 หน้าจอ', receipt_number: 'FF-2026-009' },
    { id: uid(), kind: 'expense', title: 'อาหารและเครื่องดื่ม', category: 'อาหาร / เครื่องดื่ม', amount: 890, entry_date: daysAgo(25), client_name: 'Local Cafe', project_name: '', payment_method: 'เงินสด', notes: 'ค่าอาหารระหว่างทำงาน', receipt_number: 'FF-2026-010' }
  ];
}
function loadDemo() {
  demoMode = true; user = { id: 'demo-user', email: 'demo@freelanceflow.local' };
  const saved = localStorage.getItem('freelanceflow-demo-entries');
  entries = saved ? JSON.parse(saved) : demoSeed();
  profile = JSON.parse(localStorage.getItem('freelanceflow-demo-profile') || 'null') || { username: 'yourname', display_name: 'Sarawut', bio: 'Freelance Designer & Digital Creator. รับออกแบบเว็บไซต์ งานกราฟิก และคอนเทนต์ดิจิทัล', public_enabled: true, public_show_income: true, public_show_expense: false, public_show_work: true };
  localStorage.setItem('freelanceflow-demo-entries', JSON.stringify(entries));
  openApp();
}
function saveDemo() { localStorage.setItem('freelanceflow-demo-entries', JSON.stringify(entries)); localStorage.setItem('freelanceflow-demo-profile', JSON.stringify(profile)); }
function showAuth() { $('#app-shell').classList.add('hidden'); $('#auth-screen').classList.remove('hidden'); }
function openApp() {
  $('#auth-screen').classList.add('hidden'); $('#app-shell').classList.remove('hidden');
  $('#demo-banner').classList.toggle('hidden', !demoMode);
  const name = profile?.display_name || user?.email?.split('@')[0] || 'คุณ';
  $('#hello-name').textContent = name; $('#side-name').textContent = name; $('#side-email').textContent = demoMode ? 'โหมดตัวอย่าง' : (user?.email || '');
  $('#side-avatar').textContent = initials(name); $('#top-avatar').textContent = initials(name);
  $('#settings-email').textContent = user?.email || '—';
  $('#today-label').textContent = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  setPage('dashboard');
}
async function loadUserData(authUser) {
  if (dataLoadInProgress) return dataLoadInProgress;
  dataLoadInProgress = (async () => {
    user = authUser;
    const [p, e] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('ledger_entries').select('*').eq('user_id', user.id).order('entry_date', { ascending: false }).order('created_at', { ascending: false })
    ]);
    if (p.error) throw p.error;
    if (e.error) throw e.error;
    profile = p.data || { username: '', display_name: user.email?.split('@')[0] || 'Freelancer', bio: '', public_enabled: false, public_show_income: true, public_show_expense: false, public_show_work: true };
    entries = e.data || [];
    demoMode = false; openApp();
  })();
  try { return await dataLoadInProgress; } finally { dataLoadInProgress = null; }
}
async function ensureAuthenticated() {
  if (demoMode) return;
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error('ตรวจสอบเซสชันไม่สำเร็จ: ' + error.message);
  if (!data?.user) throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้งก่อนบันทึกข้อมูล');
  user = data.user;
}
async function refreshEntries() {
  if (demoMode) { saveDemo(); return; }
  await ensureAuthenticated();
  const { data, error } = await supabase.from('ledger_entries').select('*').eq('user_id', user.id).order('entry_date', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw error; entries = data || [];
}
function currentRange() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  if (activePeriod === 'day') return { start: today(), end: today() };
  if (activePeriod === 'year') return { start: `${y}-01-01`, end: `${y}-12-31` };
  return { start: `${y}-${String(m + 1).padStart(2, '0')}-01`, end: today() };
}
function inRange(e, range) { return e.entry_date >= range.start && e.entry_date <= range.end; }
function renderDashboard() {
  if (!entries) return;
  const range = currentRange(), selected = entries.filter(e => inRange(e, range));
  const inc = sum(selected, 'income'), exp = sum(selected, 'expense');
  $('#stat-income').textContent = amount(inc); $('#stat-expense').textContent = amount(exp); $('#stat-balance').textContent = amount(inc - exp);
  $('#income-count').textContent = selected.filter(e => e.kind === 'income').length; $('#expense-count').textContent = selected.filter(e => e.kind === 'expense').length;
  $('#stat-work').innerHTML = `${new Set(selected.filter(e => e.kind === 'income' && e.project_name).map(e => e.project_name)).size} <small>งาน</small>`;
  $('#period-caption').textContent = activePeriod === 'day' ? 'ภาพรวมประจำวันนี้' : activePeriod === 'year' ? 'ภาพรวมประจำปี' : 'ภาพรวมประจำเดือน';
  $$('.filter-pill').forEach(b => b.classList.toggle('active', b.dataset.period === activePeriod));
  renderCashflow(selected); renderCategory(selected); renderRecent(selected); renderRecentWorks(selected);
}
function renderCashflow(list) {
  const ctx = $('#cashflow-chart'); if (!ctx || !window.Chart) return;
  const now = new Date(); let labels = [], income = [], expense = [];
  if (activePeriod === 'year') {
    const names = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    labels = names;
    income = Array(12).fill(0); expense = Array(12).fill(0);
    list.forEach(e => { const idx = Number(e.entry_date.slice(5, 7)) - 1; if (idx >= 0 && idx < 12) (e.kind === 'income' ? income : expense)[idx] += Number(e.amount); });
  } else if (activePeriod === 'day') {
    labels = ['วันนี้']; income = [sum(list, 'income')]; expense = [sum(list, 'expense')];
  } else {
    const year = now.getFullYear(), month = now.getMonth(), count = now.getDate();
    labels = Array.from({ length: count }, (_, i) => String(i + 1)); income = Array(count).fill(0); expense = Array(count).fill(0);
    list.forEach(e => { const d = new Date(`${e.entry_date}T00:00:00`); if (d.getFullYear() === year && d.getMonth() === month) { const idx = d.getDate() - 1; (e.kind === 'income' ? income : expense)[idx] += Number(e.amount); } });
  }
  if (cashChart) cashChart.destroy();
  cashChart = new Chart(ctx, { type: 'bar', data: { labels, datasets: [
    { label: 'รายรับ', data: income, backgroundColor: '#a58de9', borderRadius: 5, maxBarThickness: 15, categoryPercentage: .66, barPercentage: .8 },
    { label: 'รายจ่าย', data: expense, backgroundColor: '#efadc0', borderRadius: 5, maxBarThickness: 15, categoryPercentage: .66, barPercentage: .8 }
  ] }, options: { responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: 'index' }, plugins: { legend: { display: false }, tooltip: { backgroundColor: '#302847', padding: 11, titleFont: { family: 'Prompt' }, bodyFont: { family: 'Prompt' }, callbacks: { label: c => ` ${c.dataset.label}: ${amount(c.raw)}` } } }, scales: { x: { grid: { display: false }, border: { display: false }, ticks: { color: '#aaa3b5', font: { family: 'Prompt', size: 9 }, maxTicksLimit: activePeriod === 'month' ? 10 : 12 } }, y: { beginAtZero: true, grid: { color: '#f2eff6', drawTicks: false }, border: { display: false }, ticks: { color: '#aaa3b5', font: { family: 'DM Sans', size: 9 }, padding: 8, callback: v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v } } } } });
}
function renderCategory(list) {
  const expense = list.filter(e => e.kind === 'expense'); const grouped = {};
  expense.forEach(e => grouped[e.category || 'รายจ่ายอื่น ๆ'] = (grouped[e.category || 'รายจ่ายอื่น ๆ'] || 0) + Number(e.amount));
  const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]).slice(0, 5); const ctx = $('#category-chart');
  $('#donut-total').textContent = THB0.format(sum(expense));
  if (pieChart) pieChart.destroy();
  if (ctx && window.Chart) pieChart = new Chart(ctx, { type: 'doughnut', data: { labels: sorted.map(x => x[0]), datasets: [{ data: sorted.length ? sorted.map(x => x[1]) : [1], backgroundColor: sorted.length ? sorted.map((_, i) => categoryColors[i]) : ['#eeeaf5'], borderWidth: 0, hoverOffset: 3 }] }, options: { cutout: '76%', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: Boolean(sorted.length), callbacks: { label: c => `${c.label}: ${amount(c.raw)}` } } } } });
  $('#category-legend').innerHTML = sorted.length ? sorted.map(([name, value], i) => `<div class="category-line"><i style="background:${categoryColors[i]}"></i><span>${escapeHtml(name)}</span><b>${THB0.format(value)}</b></div>`).join('') : '<div class="category-line" style="justify-content:center;color:#b2acbd">ยังไม่มีรายจ่ายในช่วงนี้</div>';
}
function renderRecent(list) {
  const latest = [...list].sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 4);
  $('#recent-list').innerHTML = latest.length ? latest.map(e => `<div class="recent-row"><div class="row-symbol ${e.kind}">${e.kind === 'income' ? '↗' : '↘'}</div><div class="recent-info"><b>${escapeHtml(e.title)}</b><small>${escapeHtml(e.category || 'ไม่ระบุหมวด')} · ${formatDate(e.entry_date)}</small></div><div class="recent-amount ${e.kind}">${e.kind === 'income' ? '+' : '−'}${THB0.format(Number(e.amount))}</div></div>`).join('') : '<div class="empty-state"><b>ยังไม่มีรายการ</b><p>เพิ่มรายรับหรือรายจ่ายเพื่อเริ่มต้น</p></div>';
}
function renderRecentWorks(list) {
  const works = [...list].filter(e => e.kind === 'income' && e.project_name).sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 3);
  $('#recent-works').innerHTML = works.length ? works.map(e => `<div class="mini-work"><span class="mini-work-icon">✳</span><div><b>${escapeHtml(e.project_name)}</b><small>${escapeHtml(e.client_name || 'ไม่ระบุลูกค้า')} · ${formatDate(e.entry_date)}</small></div><strong>${THB0.format(Number(e.amount))}</strong></div>`).join('') : '<div class="empty-state"><b>ยังไม่มีงานที่บันทึก</b><p>เพิ่มรายรับพร้อมชื่อโปรเจกต์</p></div>';
}
const transactionColumns = ['category','client'];
function applyTransactionColumns() {
  const enabled = new Set(transactionColumns);
  $$('[data-column-toggle]').forEach(input => { input.checked = enabled.has(input.value); });
  $$('[data-column]').forEach(cell => cell.classList.toggle('column-hidden', !enabled.has(cell.dataset.column)));
}
function transactionRow(e) {
  return '<tr><td><div class="table-title"><span class="row-symbol '+e.kind+'">'+(e.kind === 'income' ? '↗' : '↘')+'</span><div><b>'+escapeHtml(e.title)+'</b><small>'+formatDate(e.entry_date)+'</small></div></div></td><td data-column="category"><span class="category-chip">'+escapeHtml(e.category || 'ไม่ระบุ')+'</span></td><td data-column="client">'+escapeHtml(e.client_name || '—')+'</td><td><span class="type-amount '+e.kind+'">'+(e.kind === 'income' ? '+' : '−')+THB0.format(Number(e.amount))+'</span></td><td><div class="table-actions"><button class="table-action" data-detail="'+e.id+'" title="รายละเอียด">⌕</button><button class="table-action" data-receipt="'+e.id+'" title="ออกใบเสร็จ">▤</button>'+(e.kind === 'income' ? '<button class="table-action table-tax-action" data-tax="'+e.id+'" title="ออกใบกำกับภาษี">ใบกำกับภาษี</button>' : '')+'<button class="table-action" data-delete="'+e.id+'" title="ลบรายการ">×</button></div></td></tr>';
}
function renderTransactions() {
  const search = ($('#transaction-search')?.value || '').toLowerCase(), kind = $('#transaction-kind')?.value || 'all', sort = $('#transaction-sort')?.value || 'newest';
  let list = entries.filter(e => (kind === 'all' || e.kind === kind) && [e.title, e.category, e.client_name, e.project_name, e.notes].some(s => String(s || '').toLowerCase().includes(search)));
  list.sort((a, b) => sort === 'oldest' ? a.entry_date.localeCompare(b.entry_date) : sort === 'high' ? Number(b.amount) - Number(a.amount) : sort === 'low' ? Number(a.amount) - Number(b.amount) : b.entry_date.localeCompare(a.entry_date));
  $('#transaction-table').innerHTML = list.map(transactionRow).join(''); $('#transaction-empty').classList.toggle('hidden', list.length > 0); applyTransactionColumns();
}
function renderArchive() {
  const docs = entries.filter(e => e.receipt_path || e.kind === 'income');
  $('#archive-count').textContent = `${docs.length} รายการ`;
  $('#archive-grid').innerHTML = docs.map(e => `<article class="archive-item"><span class="archive-file-icon">${e.receipt_path ? '▤' : '▧'}</span><div><b>${e.receipt_path ? escapeHtml(e.receipt_name || e.title) : 'ใบเสร็จ · ' + escapeHtml(e.title)}</b><small>${formatDate(e.entry_date)} · ${THB0.format(Number(e.amount))} ${e.receipt_path ? '· มีไฟล์แนบ' : '· พร้อมออกใบเสร็จ'}</small></div><button data-archive="${e.id}" title="${e.receipt_path ? 'เปิดไฟล์' : 'ออกใบเสร็จ'}">↗</button></article>`).join('');
  $('#archive-empty').classList.toggle('hidden', docs.length > 0);
}
function renderWorks() {
  const works = entries.filter(e => e.kind === 'income' && e.project_name);
  const years = [...new Set(works.map(e => e.entry_date.slice(0, 4)))].sort().reverse();
  const select = $('#work-period'); const old = select.value; select.innerHTML = '<option value="all">ทุกปี</option>' + years.map(y => `<option value="${y}">${Number(y) + 543}</option>`).join(''); if (years.includes(old)) select.value = old;
  const filter = select.value || 'all', query = ($('#work-search')?.value || '').toLowerCase();
  const filtered = works.filter(e => (filter === 'all' || e.entry_date.startsWith(filter)) && `${e.project_name} ${e.client_name || ''}`.toLowerCase().includes(query)).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  $('#work-total').textContent = new Set(works.map(e => e.project_name)).size; $('#client-total').textContent = new Set(works.map(e => e.client_name).filter(Boolean)).size; $('#work-income').textContent = THB0.format(sum(works));
  $('#works-grid').innerHTML = filtered.map(e => `<article class="work-card"><div class="work-card-top"><span class="work-card-icon">✳</span><span class="work-card-date">${formatDate(e.entry_date)}</span></div><h3>${escapeHtml(e.project_name)}</h3><p>${escapeHtml(e.client_name || 'ไม่ระบุลูกค้า')} · ${escapeHtml(e.category || 'งานฟรีแลนซ์')}</p><div class="work-card-bottom"><small>${escapeHtml(e.payment_method || '—')}</small><b>+${THB0.format(Number(e.amount))}</b></div></article>`).join('');
  $('#works-empty').classList.toggle('hidden', filtered.length > 0);
}
function fillProfileForm() {
  if (!profile) return;
  $('#profile-display').value = profile.display_name || ''; $('#profile-username').value = profile.username || ''; $('#profile-bio').value = profile.bio || '';
  $('#profile-display-preview').textContent = profile.display_name || 'Your Name'; $('#profile-avatar-large').textContent = initials(profile.display_name);
  $('#public-enabled').checked = Boolean(profile.public_enabled); $('#public-income').checked = profile.public_show_income !== false; $('#public-expense').checked = Boolean(profile.public_show_expense); $('#public-work').checked = profile.public_show_work !== false;
  updateShareLink();
}
function updateShareLink() {
  const username = $('#profile-username').value.trim();
  if (!username) { $('#share-url').value = 'ตั้งชื่อผู้ใช้เพื่อสร้างลิงก์'; return; }
  const u = new URL(location.href); u.searchParams.set('u', username.toLowerCase()); $('#share-url').value = u.toString();
}
function fillSettings() {
  $('#settings-email').textContent = user?.email || '—';
  const fields = {'biz-name':'business_name','biz-tax-id':'business_tax_id','biz-address':'business_address','biz-branch':'business_branch','biz-phone':'business_phone','biz-email':'business_email'};
  for (const [id,key] of Object.entries(fields)) if ($('#'+id)) $('#'+id).value = profile?.[key] || (key==='business_email' ? user?.email || '' : '');
  if ($('#biz-vat')) $('#biz-vat').checked = Boolean(profile?.vat_registered);
}
async function saveBusinessSettings(event) {
  event.preventDefault();
  const taxId = $('#biz-tax-id').value.trim();
  if (taxId && !/^\d{13}$/.test(taxId)) { showToast('เลขประจำตัวผู้เสียภาษีต้องมี 13 หลัก'); return; }
  const updated = {...(profile||{}), business_name:$('#biz-name').value.trim(), business_tax_id:taxId, business_address:$('#biz-address').value.trim(), business_branch:$('#biz-branch').value.trim(), business_phone:$('#biz-phone').value.trim(), business_email:$('#biz-email').value.trim(), vat_registered:$('#biz-vat').checked};
  try {
    if (!demoMode) { await ensureAuthenticated(); const {data,error}=await supabase.from('profiles').upsert({id:user.id,...updated,updated_at:new Date().toISOString()},{onConflict:'id'}).select().single(); if(error) throw error; profile=data; }
    else { profile=updated; saveDemo(); }
    showToast('บันทึกข้อมูลผู้ออกเอกสารแล้ว');
  } catch(err) { showToast('บันทึกไม่สำเร็จ: '+err.message); }
}
function populateCategories(kind) { $('#entry-category').innerHTML = categories[kind].map(c => `<option>${escapeHtml(c)}</option>`).join(''); }
function openEntryModal(kind = 'income') {
  editingEntryId = null; $('#entry-form').reset(); $('#entry-date').value = today(); $('#entry-file').value = ''; $('#file-name').textContent = 'ยังไม่ได้เลือกไฟล์';
  $$('input[name="kind"]').forEach(r => r.checked = r.value === kind); populateCategories(kind);
  $('#entry-modal-title').textContent = 'เพิ่มรายการใหม่'; $('#entry-message').textContent = ''; $('#entry-modal').classList.remove('hidden');
}
function closeModal(id) { $(`#${id}`).classList.add('hidden'); }
function selectedKind() { return $('input[name="kind"]:checked')?.value || 'income'; }
function receiptHtml(e) {
  const number = e.receipt_number || `FF-${new Date().getFullYear()}-${String(entries.indexOf(e) + 1).padStart(3, '0')}`;
  const issuer = profile?.display_name || 'Freelance Flow User';
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบเสร็จ ${escapeHtml(number)}</title><style>@page{size:A5;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,'Tahoma',sans-serif;color:#28233a;margin:0;padding:25px}.receipt{max-width:680px;margin:auto;border:1px solid #ddd5ef;padding:28px 32px}.top{display:flex;justify-content:space-between;border-bottom:2px solid #856ad6;padding-bottom:18px}.brand{color:#7256c7;font-size:18px;font-weight:bold}.muted{color:#888;font-size:11px}.title{text-align:right}.title h1{font-size:20px;margin:0 0 5px}.info{display:flex;justify-content:space-between;margin:20px 0;font-size:12px;line-height:1.8}.line{border-top:1px solid #eee;margin:18px 0}table{width:100%;border-collapse:collapse;font-size:12px}td{padding:12px 8px;border-bottom:1px solid #eee}td:last-child{text-align:right}.total{text-align:right;font-size:19px;font-weight:bold;color:#7256c7;margin-top:20px}.foot{text-align:center;color:#999;font-size:10px;margin-top:45px}.no-print{margin:20px auto;text-align:center}.no-print button{background:#8164d9;color:white;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}@media print{.no-print{display:none}}</style></head><body><div class="receipt"><div class="top"><div><div class="brand">✦ freelanceflow</div><p class="muted">ใบเสร็จรับเงิน / RECEIPT</p></div><div class="title"><h1>ใบเสร็จรับเงิน</h1><span class="muted">เลขที่ ${escapeHtml(number)}</span></div></div><div class="info"><div><b>ผู้รับเงิน</b><br>${escapeHtml(issuer)}<br><span class="muted">ฟรีแลนซ์</span></div><div style="text-align:right"><b>วันที่</b><br>${formatDate(e.entry_date)}<br><b>ลูกค้า</b> ${escapeHtml(e.client_name || '—')}</div></div><div class="line"></div><table><tr><td><b>รายการ</b><br>${escapeHtml(e.title)}<br><span class="muted">${escapeHtml(e.project_name || e.category || '')}</span></td><td><b>จำนวนเงิน</b><br>${THB.format(Number(e.amount))}</td></tr><tr><td>ช่องทางชำระเงิน</td><td>${escapeHtml(e.payment_method || '—')}</td></tr></table><div class="total">ยอดรวมทั้งสิ้น ${THB.format(Number(e.amount))}</div><p class="muted">หมายเหตุ: ${escapeHtml(e.notes || '—')}</p><div class="foot">ขอบคุณที่ใช้บริการ · ออกเอกสารโดย Freelance Flow<br>เอกสารนี้จัดทำเพื่อบันทึกข้อมูลส่วนบุคคล ไม่ใช่ใบกำกับภาษี</div></div><div class="no-print"><button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button></div><script>setTimeout(()=>window.print(),500)<\/script></body></html>`;
}
function makeReceipt(e) { const w = window.open('', '_blank'); if (!w) { showToast('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัป'); return; } w.document.open(); w.document.write(receiptHtml(e)); w.document.close(); }
function makeTaxInvoice(e) {
  if (e.kind !== 'income') { showToast('ออกใบกำกับภาษีได้จากรายการรายรับเท่านั้น'); return; }
  if (!profile?.vat_registered) { showToast('ต้องเปิดสถานะจดทะเบียน VAT ในตั้งค่าก่อน จึงจะออกใบกำกับภาษีได้'); return; }
  const seller = profile.business_name || profile.display_name || '', sellerTax = profile.business_tax_id || '';
  if (!seller || !/^\d{13}$/.test(sellerTax)) { showToast('กรุณากรอกชื่อกิจการและเลขผู้เสียภาษี 13 หลักในหน้าตั้งค่าก่อน'); return; }
  const buyer = window.prompt('ชื่อ/บริษัทผู้ซื้อ หรือผู้รับบริการ', e.client_name || '');
  if (buyer === null || !buyer.trim()) return;
  const buyerTax = window.prompt('เลขประจำตัวผู้เสียภาษีผู้ซื้อ (ถ้ามี)', '') || '';
  const buyerAddress = window.prompt('ที่อยู่ผู้ซื้อ/ผู้รับบริการ', '') || '';
  const buyerBranch = window.prompt('สาขาผู้ซื้อ (สำนักงานใหญ่ หรือ 00000)', 'สำนักงานใหญ่') || '—';
  const total = Number(e.amount || 0), base = total / 1.07, vat = total - base;
  const docNo = 'TAX-' + String(e.entry_date || today()).replaceAll('-','') + '-' + String(e.id || '').slice(-6).toUpperCase();
  const html = '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ใบกำกับภาษี '+escapeHtml(docNo)+'</title><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;color:#222;margin:0;font-size:13px}.sheet{max-width:780px;margin:auto;border:1px solid #bbb;padding:28px}.head{display:flex;justify-content:space-between;border-bottom:2px solid #6e55bd;padding-bottom:16px;gap:16px}.muted{color:#666;font-size:11px;line-height:1.7}.party{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:20px 0}.party section{border:1px solid #ddd;padding:12px;line-height:1.8;min-width:0}table{width:100%;border-collapse:collapse;margin-top:15px}th,td{border:1px solid #ccc;padding:10px;text-align:left}th{background:#f3f0fa}.totals{margin:18px 0 0 auto;width:min(100%,320px);line-height:2}.totals div{display:flex;justify-content:space-between}.grand{font-size:17px;font-weight:bold;border-top:2px solid #555;padding-top:8px}.sign{display:flex;justify-content:space-between;margin-top:55px;text-align:center}.sign div{width:42%;border-top:1px solid #888;padding-top:8px}.actions{text-align:center;margin:20px}.actions button{padding:10px 20px;background:#7659c9;color:white;border:0;border-radius:8px}@media(max-width:600px){.sheet{padding:14px}.party{grid-template-columns:1fr}.sign{gap:20px;font-size:10px}}@media print{.actions{display:none}}</style></head><body><main class="sheet"><header class="head"><div><h2>'+escapeHtml(seller)+'</h2><div class="muted">'+escapeHtml(profile.business_address||'')+'<br>เลขประจำตัวผู้เสียภาษี: '+escapeHtml(sellerTax)+' · '+escapeHtml(profile.business_branch||'สำนักงานใหญ่')+'<br>'+escapeHtml(profile.business_phone||'')+' · '+escapeHtml(profile.business_email||'')+'</div></div><div style="text-align:right"><h2>ใบกำกับภาษี / ใบเสร็จรับเงิน</h2><div class="muted">TAX INVOICE / RECEIPT<br>เลขที่ '+escapeHtml(docNo)+'<br>วันที่ '+formatDate(e.entry_date)+'</div></div></header><div class="party"><section><b>ผู้ขาย / ผู้ให้บริการ</b><br>'+escapeHtml(seller)+'<br>'+escapeHtml(profile.business_address||'')+'<br>เลขผู้เสียภาษี: '+escapeHtml(sellerTax)+'<br>สาขา: '+escapeHtml(profile.business_branch||'สำนักงานใหญ่')+'</section><section><b>ผู้ซื้อ / ผู้รับบริการ</b><br>'+escapeHtml(buyer)+'<br>'+escapeHtml(buyerAddress)+'<br>เลขผู้เสียภาษี: '+escapeHtml(buyerTax||'—')+'<br>สาขา: '+escapeHtml(buyerBranch)+'</section></div><table><tr><th>ลำดับ</th><th>รายการ</th><th>มูลค่าก่อน VAT</th></tr><tr><td>1</td><td>'+escapeHtml(e.title)+'<br>'+escapeHtml(e.project_name||e.category||'')+'</td><td style="text-align:right">'+THB.format(base)+'</td></tr></table><div class="totals"><div><span>มูลค่าก่อน VAT</span><b>'+THB.format(base)+'</b></div><div><span>ภาษีมูลค่าเพิ่ม 7%</span><b>'+THB.format(vat)+'</b></div><div class="grand"><span>ยอดรวมสุทธิ</span><b>'+THB.format(total)+'</b></div></div><p class="muted">ชำระโดย: '+escapeHtml(e.payment_method||'—')+' · หมายเหตุ: '+escapeHtml(e.notes||'—')+'</p><div class="sign"><div>ผู้รับเงิน / ผู้มีอำนาจลงนาม</div><div>ผู้ซื้อ / ผู้รับบริการ</div></div></main><div class="actions"><button onclick="window.print()">พิมพ์ / บันทึก PDF</button></div></body></html>';
  const w=window.open('','_blank'); if(!w){showToast('กรุณาอนุญาตป๊อปอัปเพื่อออกเอกสาร');return;} w.document.open(); w.document.write(html); w.document.close();
}
function showDetail(e) {
  $('#detail-content').innerHTML = `<div class="detail-hero"><div><small>${e.kind === 'income' ? 'รายรับ' : 'รายจ่าย'} · ${formatDate(e.entry_date)}</small><b class="${e.kind}">${e.kind === 'income' ? '+' : '−'}${amount(e.amount)}</b></div><span class="row-symbol ${e.kind}">${e.kind === 'income' ? '↗' : '↘'}</span></div><div class="detail-grid"><div class="detail-field"><small>ชื่อรายการ</small><b>${escapeHtml(e.title)}</b></div><div class="detail-field"><small>หมวดหมู่</small><b>${escapeHtml(e.category || '—')}</b></div><div class="detail-field"><small>ลูกค้า / ร้านค้า</small><b>${escapeHtml(e.client_name || '—')}</b></div><div class="detail-field"><small>โปรเจกต์</small><b>${escapeHtml(e.project_name || '—')}</b></div><div class="detail-field"><small>ช่องทางชำระเงิน</small><b>${escapeHtml(e.payment_method || '—')}</b></div><div class="detail-field"><small>เลขที่เอกสาร</small><b>${escapeHtml(e.receipt_number || '—')}</b></div></div><div class="detail-notes">${escapeHtml(e.notes || 'ไม่มีบันทึกเพิ่มเติม')}</div><div class="detail-buttons"><button class="btn btn-soft" id="detail-receipt">▤ ออกใบเสร็จ</button>${e.kind === 'income' ? '<button class="btn btn-primary" id="detail-tax">ใบกำกับภาษี</button>' : ''}${e.receipt_path ? '<button class="btn btn-primary" id="detail-file">↗ เปิดไฟล์แนบ</button>' : ''}</div>`;
  $('#detail-receipt').onclick = () => makeReceipt(e);
  if ($('#detail-tax')) $('#detail-tax').onclick = () => makeTaxInvoice(e);
  if (e.receipt_path) $('#detail-file').onclick = () => openAttachedFile(e);
  $('#detail-modal').classList.remove('hidden');
}
async function openAttachedFile(e) {
  if (demoMode) { showToast('ตัวอย่างนี้ไม่มีไฟล์แนบจริง'); return; }
  await ensureAuthenticated();
  const { data, error } = await supabase.storage.from('receipts').createSignedUrl(e.receipt_path, 60);
  if (error) { showToast('เปิดไฟล์ไม่สำเร็จ: ' + error.message); return; }
  window.open(data.signedUrl, '_blank', 'noopener');
}
async function saveEntry(event) {
  event.preventDefault(); const kind = selectedKind(), file = $('#entry-file').files[0];
  if (file && file.size > 10 * 1024 * 1024) { $('#entry-message').textContent = 'ไฟล์ต้องมีขนาดไม่เกิน 10 MB'; return; }
  const entry = { kind, title: $('#entry-title').value.trim(), category: $('#entry-category').value, amount: Number($('#entry-amount').value), entry_date: $('#entry-date').value, payment_method: $('#entry-method').value, client_name: $('#entry-client').value.trim(), project_name: $('#entry-project').value.trim(), notes: $('#entry-notes').value.trim(), receipt_number: `FF-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}` };
  if (!entry.title || !entry.entry_date || !entry.amount || entry.amount <= 0) return;
  $('#entry-submit').disabled = true; $('#entry-submit').textContent = 'กำลังบันทึก...'; $('#entry-message').textContent = '';
  try {
    if (demoMode) {
      if (file) { entry.receipt_name = file.name; entry.receipt_path = ''; }
      entry.id = uid(); entries.unshift(entry); saveDemo();
      if (file) showToast('บันทึกรายการแล้ว · โหมดตัวอย่างไม่อัปโหลดไฟล์'); else showToast('บันทึกรายการเรียบร้อย');
    } else {
      await ensureAuthenticated();
      if (file) {
        const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_'); const path = `${user.id}/${Date.now()}-${safe}`;
        const { error: uploadError } = await supabase.storage.from('receipts').upload(path, file, { cacheControl: '3600', upsert: false });
        if (uploadError) throw uploadError; entry.receipt_path = path; entry.receipt_name = file.name;
      }
      const { error } = await supabase.from('ledger_entries').insert({ ...entry, user_id: user.id });
      if (error) throw error; await refreshEntries(); showToast('บันทึกรายการเรียบร้อย');
    }
    closeModal('entry-modal'); renderDashboard(); if (currentPage === 'transactions') renderTransactions(); if (currentPage === 'archive') renderArchive(); if (currentPage === 'works') renderWorks();
  } catch (err) { $('#entry-message').textContent = err.message || 'บันทึกรายการไม่สำเร็จ'; }
  finally { $('#entry-submit').disabled = false; $('#entry-submit').textContent = 'บันทึกรายการ'; }
}
async function deleteEntry(id) {
  const entry = entries.find(e => e.id === id); if (!entry) return;
  if (!confirm(`ต้องการลบรายการ “${entry.title}” ใช่หรือไม่?`)) return;
  try {
    if (demoMode) { entries = entries.filter(e => e.id !== id); saveDemo(); }
    else { await ensureAuthenticated(); const { error } = await supabase.from('ledger_entries').delete().eq('id', id).eq('user_id', user.id); if (error) throw error; await refreshEntries(); }
    showToast('ลบรายการแล้ว'); renderDashboard(); if (currentPage === 'transactions') renderTransactions(); if (currentPage === 'archive') renderArchive(); if (currentPage === 'works') renderWorks();
  } catch (err) { showToast('ลบไม่สำเร็จ: ' + err.message); }
}
async function saveProfile() {
  const username = $('#profile-username').value.trim().toLowerCase(); const display_name = $('#profile-display').value.trim(); const bio = $('#profile-bio').value.trim();
  if (!/^[a-z0-9_-]{3,24}$/.test(username)) { showToast('ชื่อผู้ใช้ต้องมี 3–24 ตัว และใช้ a-z, 0-9, _ หรือ -'); return; }
  if (!display_name) { showToast('กรุณาระบุชื่อที่แสดง'); return; }
  const updated = { ...(profile || {}), username, display_name, bio };
  try {
    if (!demoMode) { await ensureAuthenticated(); const { data, error } = await supabase.from('profiles').upsert({ id: user.id, ...updated, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select().single(); if (error) throw error; profile = data; }
    else { profile = updated; saveDemo(); }
    $('#hello-name').textContent = display_name; $('#side-name').textContent = display_name; $('#side-avatar').textContent = initials(display_name); $('#top-avatar').textContent = initials(display_name); $('#profile-display-preview').textContent = display_name; $('#profile-avatar-large').textContent = initials(display_name); updateShareLink(); showToast('บันทึกโปรไฟล์แล้ว');
  } catch (err) { showToast(err.message?.includes('duplicate') ? 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' : 'บันทึกไม่สำเร็จ: ' + err.message); }
}
async function saveSharing() {
  const updated = { ...(profile || {}), public_enabled: $('#public-enabled').checked, public_show_income: $('#public-income').checked, public_show_expense: $('#public-expense').checked, public_show_work: $('#public-work').checked };
  try {
    if (!demoMode) { await ensureAuthenticated(); const { data, error } = await supabase.from('profiles').upsert({ id: user.id, ...updated, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select().single(); if (error) throw error; profile = data; }
    else { profile = updated; saveDemo(); }
    updateShareLink(); showToast('บันทึกการตั้งค่าการแชร์แล้ว');
  } catch (err) { showToast('บันทึกไม่สำเร็จ: ' + err.message); }
}
async function previewPublic() {
  await saveProfile(); await saveSharing();
  if (!profile?.username) return;
  const u = new URL(location.href); u.searchParams.set('u', profile.username); window.open(u.toString(), '_blank', 'noopener');
}
function exportCsv() {
  const cols = ['entry_date', 'kind', 'title', 'category', 'amount', 'client_name', 'project_name', 'payment_method', 'notes', 'receipt_number'];
  const csv = [cols.join(','), ...entries.map(e => cols.map(c => `"${String(e[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `freelanceflow-ledger-${today()}.csv`; a.click(); URL.revokeObjectURL(url); showToast('ดาวน์โหลด CSV แล้ว');
}
async function fetchPublicProfile(username) {
  $('#auth-screen').classList.add('hidden'); $('#app-shell').classList.add('hidden'); $('#public-page').classList.remove('hidden'); $('#public-profile-content').innerHTML = '<div class="empty-state"><span>✧</span><b>กำลังโหลดโปรไฟล์</b><p>โปรดรอสักครู่</p></div>';
  if (!hasConfig) {
    const savedProfile = JSON.parse(localStorage.getItem('freelanceflow-demo-profile') || 'null');
    const savedEntries = JSON.parse(localStorage.getItem('freelanceflow-demo-entries') || '[]');
    if (!savedProfile || savedProfile.username !== username || !savedProfile.public_enabled) { $('#public-profile-content').innerHTML = '<div class="empty-state"><span>🔒</span><b>ยังไม่ได้เชื่อมต่อฐานข้อมูล</b><p>โปรไฟล์สาธารณะจริงจะแสดงได้หลังตั้งค่า Supabase และเปิดใช้งานการแชร์</p></div>'; return; }
    const nowYear = String(new Date().getFullYear()); const yearRows = Array.from({length: 12}, (_, i) => { const key = `${nowYear}-${String(i+1).padStart(2,'0')}`; const rows = savedEntries.filter(e => e.entry_date?.startsWith(key)); return { month:key, label:new Intl.DateTimeFormat('en',{month:'short'}).format(new Date(Number(nowYear),i,1)), income:savedProfile.public_show_income ? sum(rows,'income') : 0, expense:savedProfile.public_show_expense ? sum(rows,'expense') : 0 }; });
    const monthPrefix = today().slice(0,7); const dailyRows = Array.from({length:Number(today().slice(8,10))}, (_, i) => { const day = String(i+1).padStart(2,'0'); const key = `${monthPrefix}-${day}`; const rows = savedEntries.filter(e => e.entry_date === key); return { day:key, label:String(i+1), income:savedProfile.public_show_income ? sum(rows,'income') : 0, expense:savedProfile.public_show_expense ? sum(rows,'expense') : 0 }; });
    const yearKeys = [...new Set(savedEntries.map(e => e.entry_date?.slice(0,4)).filter(Boolean))].sort(); if (!yearKeys.includes(nowYear)) yearKeys.push(nowYear);
    const yearlyRows = yearKeys.map(y => { const rows = savedEntries.filter(e => e.entry_date?.startsWith(y)); return { year:y, label:y, income:savedProfile.public_show_income ? sum(rows,'income') : 0, expense:savedProfile.public_show_expense ? sum(rows,'expense') : 0 }; });
    const workRows = savedProfile.public_show_work ? savedEntries.filter(e => e.kind === 'income' && e.project_name).sort((a,b)=>b.entry_date.localeCompare(a.entry_date)).map(e => ({ project_name:e.project_name, title:e.title, entry_date:e.entry_date, client_name:e.client_name, amount:savedProfile.public_show_income ? e.amount : null })) : [];
    const income = savedProfile.public_show_income ? sum(savedEntries,'income') : null; const expense = savedProfile.public_show_expense ? sum(savedEntries,'expense') : null;
    renderPublicProfile({ profile:savedProfile, totals:{income, expense, net: income !== null && expense !== null ? income-expense : null}, daily:dailyRows, monthly:yearRows, yearly:yearlyRows, work:workRows }); return;
  }
  const { data, error } = await supabase.rpc('get_public_profile', { p_username: username });
  if (error || !data || data.error) { $('#public-profile-content').innerHTML = '<div class="empty-state"><span>⌕</span><b>ไม่พบโปรไฟล์นี้</b><p>ลิงก์อาจไม่ถูกต้อง หรือเจ้าของโปรไฟล์ยังไม่ได้เปิดการแชร์</p></div>'; return; }
  renderPublicProfile(data);
}
function renderPublicProfile(data) {
  currentPublicData = data; const p = data.profile || {}, totals = data.totals || {}, work = data.work || [];
  const stats = [];
  if (p.public_show_income) stats.push(`<div class="public-stat"><small>รายรับทั้งหมด · ALL-TIME INCOME</small><b>${THB0.format(Number(totals.income || 0))}</b></div>`);
  if (p.public_show_expense) stats.push(`<div class="public-stat"><small>รายจ่ายทั้งหมด · ALL-TIME EXPENSE</small><b>${THB0.format(Number(totals.expense || 0))}</b></div>`);
  if (p.public_show_income && p.public_show_expense) stats.push(`<div class="public-stat"><small>ยอดสุทธิ · NET TOTAL</small><b>${THB0.format(Number(totals.net || 0))}</b></div>`);
  $('#public-profile-content').innerHTML = `<div class="public-hero"><div class="public-avatar">${escapeHtml(initials(p.display_name))}</div><div><h1>${escapeHtml(p.display_name || 'Freelancer')}</h1><div class="handle">@${escapeHtml(p.username || '')}</div><p>${escapeHtml(p.bio || 'Freelance creator')}</p></div></div>${stats.length ? `<div class="public-stat-grid">${stats.join('')}</div>` : ''}${(p.public_show_income || p.public_show_expense) ? '<article class="public-chart-panel"><div class="public-chart-head"><h3>สรุปภาพรวมการเงิน</h3><div class="public-period"><button class="active" data-public-period="month">เดือน</button><button data-public-period="day">วัน</button><button data-public-period="year">ปี</button></div></div><div class="public-chart-area"><canvas id="public-chart"></canvas></div></article>' : ''}${p.public_show_work ? `<article class="public-chart-panel"><h3>ผลงานและโปรเจกต์</h3><div class="public-work-list">${work.length ? work.map(w => `<div class="public-work"><b>${escapeHtml(w.project_name || w.title || 'Freelance Project')}</b><small>${formatDate(w.entry_date)} · ${escapeHtml(w.client_name || 'Client not specified')}${w.amount != null ? ' · ' + THB0.format(Number(w.amount)) : ''}</small></div>`).join('') : '<p class="muted">ยังไม่มีรายการผลงานที่เปิดเผย</p>'}</div></article>` : ''}`;
  $$('[data-public-period]').forEach(button => button.addEventListener('click', () => { publicPeriod = button.dataset.publicPeriod; $$('[data-public-period]').forEach(b => b.classList.toggle('active', b === button)); renderPublicChart(); }));
  publicPeriod = 'month'; renderPublicChart();
}
function renderPublicChart() {
  const data = currentPublicData; if (!data || !window.Chart) return;
  const rows = data[publicPeriod === 'day' ? 'daily' : publicPeriod === 'year' ? 'yearly' : 'monthly'] || [];
  const p = data.profile || {}, sets = [];
  if (p.public_show_income) sets.push({ label: 'รายรับ', data: rows.map(x => Number(x.income || 0)), backgroundColor: '#a58de9', borderRadius: 5 });
  if (p.public_show_expense) sets.push({ label: 'รายจ่าย', data: rows.map(x => Number(x.expense || 0)), backgroundColor: '#efadc0', borderRadius: 5 });
  const canvas = $('#public-chart'); if (!canvas) return;
  publicChart?.destroy();
  publicChart = new Chart(canvas, { type: 'bar', data: { labels: rows.map(x => x.label || x.month || x.day || x.year), datasets: sets }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: { family: 'Prompt', size: 10 } } } }, scales: { x: { grid: { display: false }, ticks: { font: { family: 'Prompt', size: 9 } } }, y: { beginAtZero: true, ticks: { callback: v => v >= 1000 ? `${v / 1000}k` : v, font: { family: 'DM Sans', size: 9 } } } } } });
}

function setupAuth() {
  let authTab = 'login';
  function setTab(tab) {
    authTab = tab; $$('.auth-tab').forEach(b => b.classList.toggle('active', b.dataset.authTab === tab));
    $('#auth-title').textContent = tab === 'login' ? 'กลับมาอีกครั้ง ✨' : 'เริ่มต้นพื้นที่ของคุณ ✦';
    $('#auth-subtitle').textContent = tab === 'login' ? 'เข้าสู่ระบบเพื่อดูภาพรวมงานและการเงินของคุณ' : 'สมัครสมาชิกเพื่อจัดการงานและการเงินในที่เดียว';
    $('#auth-name-wrap').classList.toggle('hidden', tab !== 'signup'); $('#auth-submit').innerHTML = tab === 'login' ? 'เข้าสู่ระบบ <span>→</span>' : 'สร้างบัญชี <span>→</span>';
    $('#auth-password').autocomplete = tab === 'login' ? 'current-password' : 'new-password'; setAuthMessage('');
  }
  $$('.auth-tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.authTab)));
  $('#auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!hasConfig) { setAuthMessage('กรุณาเชื่อมต่อ Supabase ก่อนเปิดใช้ระบบบัญชีจริง'); return; }
    const email = $('#auth-email').value.trim(), password = $('#auth-password').value, name = $('#auth-name').value.trim();
    $('#auth-submit').disabled = true; setAuthMessage('กำลังตรวจสอบข้อมูล...', false);
    try {
      if (authTab === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error; if (data.user) await loadUserData(data.user);
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: 'https://sarawut043.github.io/freelance-ledger/', data: { display_name: name || email.split('@')[0] } } }); if (error) throw error;
        if (data.session && data.user) await loadUserData(data.user); else setAuthMessage('สมัครสมาชิกแล้ว กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี จากนั้นกลับมาเข้าสู่ระบบ', false);
      }
    } catch (err) { setAuthMessage(err.message || 'เกิดข้อผิดพลาด กรุณาลองอีกครั้ง'); }
    finally { $('#auth-submit').disabled = false; }
  });
  $('#auth-resend').addEventListener('click', async () => {
    const email = $('#auth-email').value.trim();
    if (!email) { setAuthMessage('กรุณากรอกอีเมลที่ใช้สมัครก่อน'); return; }
    $('#auth-resend').disabled = true;
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: 'https://sarawut043.github.io/freelance-ledger/' } });
      if (error) throw error;
      setAuthMessage('ส่งลิงก์ยืนยันฉบับใหม่แล้ว กรุณาตรวจสอบกล่องจดหมายและ Spam', false);
    } catch (err) { setAuthMessage(err.message || 'ส่งอีเมลยืนยันไม่สำเร็จ'); }
    finally { $('#auth-resend').disabled = false; }
  });
  $('#demo-enter').addEventListener('click', loadDemo);
}
function setupEvents() {
  $$('.nav-item').forEach(b => b.addEventListener('click', () => setPage(b.dataset.page)));
  $('#open-sidebar').addEventListener('click', openSidebar); $('#close-sidebar').addEventListener('click', closeSidebar); $('#sidebar-backdrop').addEventListener('click', closeSidebar);
  $('#quick-add').addEventListener('click', () => openEntryModal('income')); $('#transaction-add').addEventListener('click', () => openEntryModal('income')); $('#archive-add').addEventListener('click', () => openEntryModal('expense')); $('#work-add').addEventListener('click', () => openEntryModal('income'));
  $('#entry-form').addEventListener('submit', saveEntry);
  $$('input[name="kind"]').forEach(r => r.addEventListener('change', () => populateCategories(selectedKind())));
  $('#entry-file').addEventListener('change', e => { $('#file-name').textContent = e.target.files[0]?.name || 'ยังไม่ได้เลือกไฟล์'; });
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));
  $$('.modal-backdrop').forEach(backdrop => backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.classList.add('hidden'); }));
  $$('.filter-pill').forEach(b => b.addEventListener('click', () => { activePeriod = b.dataset.period; renderDashboard(); }));
  ['transaction-search', 'transaction-kind', 'transaction-sort'].forEach(id => $(`#${id}`).addEventListener('input', renderTransactions));
  $$('[data-column-toggle]').forEach(input => input.addEventListener('change', () => { const index = transactionColumns.indexOf(input.value); if (input.checked && index < 0) transactionColumns.push(input.value); else if (!input.checked && index >= 0) transactionColumns.splice(index, 1); applyTransactionColumns(); }));
  ['work-search', 'work-period'].forEach(id => $(`#${id}`).addEventListener('input', renderWorks));
  $('#profile-form').addEventListener('submit', e => { e.preventDefault(); saveProfile(); });
  $('#business-settings-form').addEventListener('submit', saveBusinessSettings); $('#profile-username').addEventListener('input', updateShareLink);
  $('#save-sharing').addEventListener('click', saveSharing); $('#copy-share').addEventListener('click', async () => { if (!$('#profile-username').value.trim()) { showToast('กรุณาตั้งชื่อผู้ใช้ก่อน'); return; } await navigator.clipboard.writeText($('#share-url').value); showToast('คัดลอกลิงก์แล้ว'); });
  $('#workspace-switcher').addEventListener('click', () => { setPage('settings'); showToast('พื้นที่ทำงานส่วนตัว · จัดการบัญชีและการตั้งค่าได้ที่นี่'); });
  $('#user-menu').addEventListener('click', () => { setPage('settings'); showToast('เปิดการตั้งค่าบัญชีแล้ว'); });
  $('#top-avatar').addEventListener('click', () => { setPage('settings'); showToast('เปิดการตั้งค่าบัญชีแล้ว'); });
  $('.notification-btn').addEventListener('click', () => showToast('ยังไม่มีการแจ้งเตือนใหม่'));
  $('#preview-profile').addEventListener('click', previewPublic); $('#export-csv').addEventListener('click', exportCsv);
  $('#logout').addEventListener('click', async () => { if (demoMode) { demoMode = false; user = null; profile = null; entries = []; showAuth(); } else { await supabase.auth.signOut(); user = null; profile = null; entries = []; showAuth(); } });
  $('#demo-exit').addEventListener('click', () => { demoMode = false; user = null; profile = null; entries = []; showAuth(); });
  document.addEventListener('click', e => {
    const detail = e.target.closest('[data-detail]'); if (detail) { const item = entries.find(x => x.id === detail.dataset.detail); if (item) showDetail(item); }
    const receipt = e.target.closest('[data-receipt]'); if (receipt) { const item = entries.find(x => x.id === receipt.dataset.receipt); if (item) makeReceipt(item); }
    const del = e.target.closest('[data-delete]'); if (del) deleteEntry(del.dataset.delete);
    const tax = e.target.closest('[data-tax]'); if (tax) { const item = entries.find(x => x.id === tax.dataset.tax); if (item) makeTaxInvoice(item); }
    const archive = e.target.closest('[data-archive]'); if (archive) { const item = entries.find(x => x.id === archive.dataset.archive); if (item) item.receipt_path ? openAttachedFile(item) : makeReceipt(item); }
    const goto = e.target.closest('[data-goto]'); if (goto) setPage(goto.dataset.goto);
  });
}
async function init() {
  setupAuth(); setupEvents(); populateCategories('income');
  const shareUsername = new URLSearchParams(location.search).get('u');
  if (shareUsername) { await fetchPublicProfile(shareUsername); return; }
  if (!hasConfig) { showAuth(); $('#auth-note').textContent = 'ยังไม่ได้เชื่อม Supabase · เลือก “ลองดูตัวอย่างก่อน” เพื่อทดลองหน้าจอและฟังก์ชัน'; $('#auth-submit').disabled = true; return; }
  $('#demo-enter').textContent = 'ลองดูตัวอย่างก่อน ↗';
  // Keep the auth callback synchronous. Supabase auth callbacks must not await
  // database requests while the auth lock is held.
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      if (!demoMode) { user = null; profile = null; entries = []; showAuth(); }
      return;
    }
    if (session?.user && (!user || user.id !== session.user.id)) {
      const authUser = session.user;
      setTimeout(() => {
        if (!user || user.id !== authUser.id) {
          loadUserData(authUser).catch(err => {
            user = null; profile = null; entries = [];
            showAuth(); setAuthMessage('โหลดข้อมูลไม่สำเร็จ: ' + err.message);
          });
        }
      }, 0);
    }
  });
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) { showAuth(); setAuthMessage(error.message); return; }
  if (session?.user) { try { await loadUserData(session.user); } catch (err) { showAuth(); setAuthMessage('โหลดข้อมูลไม่สำเร็จ: ' + err.message); } }
  else showAuth();
}
init();

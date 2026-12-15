// Dashboard petugas, "Laporan Saya", dan dashboard admin (tahap 7).
// Dimuat SETELAH reports.js. Memakai open dan toast dari index.html.
(function () {
  const el = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const R = () => window.GetPostReports;
  const ROLES = { pelapor: 'Pelapor', satpam: 'Satpam', cleaning: 'Cleaning Service', sarpras: 'Sarpras', admin: 'Admin' };
  let rows = [], onlyMine = false;

  // ---------- Daftar laporan (petugas dan Laporan Saya) ----------
  const supCount = (r) => (r.report_supports && r.report_supports[0] && r.report_supports[0].count) || 0;

  function render() {
    const st = el('list-status').value, pr = el('list-priority').value;
    const rank = { mendesak: 0, sedang: 1, rendah: 2 };
    const list = rows.filter((r) => (!st || r.status === st) && (!pr || r.priority === pr))
      .sort((a, b) => (rank[a.priority] - rank[b.priority]) || (new Date(a.created_at) - new Date(b.created_at)));
    const c = (f) => rows.filter(f).length;
    el('list-summary').textContent = c((r) => r.status === 'menunggu') + ' menunggu - ' + c((r) => r.status === 'diproses') + ' diproses - ' +
      c((r) => r.status === 'konfirmasi') + ' menunggu konfirmasi - ' + c((r) => R().isLate(r)) + ' terlambat';
    const body = el('list-body'); body.replaceChildren();
    if (!list.length) { body.append(mk('p', 'hint', 'Tidak ada laporan yang cocok.')); return; }
    list.forEach((r) => {
      const d = mk('div', 'dash-row'); d.tabIndex = 0;
      d.append(R().tagsFor(r), mk('h3', null, r.title),
        mk('p', 'meta', r.location + (supCount(r) ? ' - ' + supCount(r) + ' dukungan' : '')),
        mk('p', 'meta', 'oleh ' + ((r.profiles && r.profiles.full_name) || 'Pengguna') + ' - ' + R().ago(r.created_at)));
      const go = () => R().openById(r.id);
      d.onclick = go; d.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      body.append(d);
    });
  }

  async function fetchRows() {
    const u = window.GetPostUser; if (!u || !db) return;
    let q = db.from('reports').select('*, profiles!user_id(full_name, role), report_supports(count)').order('created_at', { ascending: true }).limit(200);
    if (onlyMine) q = q.eq('user_id', u.id);
    const { data, error } = await q;
    if (error) { toast('Gagal memuat: ' + error.message); return; }
    rows = data || []; render();
  }

  function openList(title, mine) {
    if (!window.GetPostUser || !db) return;
    onlyMine = mine; el('list-title').textContent = title;
    el('list-status').value = ''; el('list-priority').value = '';
    el('list-body').replaceChildren(mk('p', 'hint', 'Memuat...'));
    open('#modal-list'); fetchRows();
  }
  el('nav-staff').onclick = (e) => { e.preventDefault(); openList('Dashboard Petugas', false); };
  el('nav-mine').onclick = (e) => { e.preventDefault(); openList('Laporan Saya', true); };
  el('list-status').onchange = render; el('list-priority').onchange = render;
  // Segarkan daftar bila ada perubahan (status, hapus, dll) saat dashboard terbuka
  document.addEventListener('getpost:changed', () => { if (!el('modal-list').classList.contains('hidden')) fetchRows(); });

  // ---------- Dashboard admin ----------
  function statRow(label, n) {
    const d = mk('div', 'stat-card'); d.append(mk('strong', null, String(n)), mk('span', null, label)); return d;
  }

  // ---------- Pembersihan foto di Storage (file yatim dari laporan yang sudah terhapus) ----------
  async function cleanPhotos() {
    const { data, error } = await db.from('photo_trash').select('path').limit(500);
    if (error || !data || !data.length) return 0;
    const paths = data.map((x) => x.path);
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      const r = await db.storage.from('report-photos').remove(chunk);
      if (r.error) throw r.error;
      await db.from('photo_trash').delete().in('path', chunk);
    }
    return paths.length;
  }
  document.addEventListener('getpost:auth', (e) => {            // otomatis saat admin masuk
    if (e.detail && e.detail.role === 'admin' && db) cleanPhotos().catch((x) => console.warn('Pembersihan foto:', x));
  });

  async function renderTrash() {
    const box = el('admin-trash'); box.replaceChildren();
    const { count, error } = await db.from('photo_trash').select('path', { count: 'exact', head: true });
    if (error) { box.append(mk('p', 'hint', 'Antrian foto belum tersedia. Jalankan tahap8.sql dulu.')); return; }
    box.append(mk('p', 'meta', (count || 0) + ' foto menunggu dihapus dari penyimpanan. Foto dihapus otomatis setiap admin masuk.'));
    if (count) box.append(Object.assign(mk('button', 'btn btn-soft', 'Bersihkan sekarang'), { onclick: async () => {
      try { const n = await cleanPhotos(); toast(n + ' foto dibersihkan.'); renderTrash(); } catch (x) { toast('Gagal membersihkan: ' + x.message); }
    } }));
  }

  // ---------- Riwayat anonim ----------
  async function renderHistory() {
    const box = el('admin-history'); box.replaceChildren();
    const { data, error } = await db.from('report_history').select('area, outcome, rating, created_at, closed_at').order('closed_at', { ascending: false }).limit(2000);
    if (error) { box.append(mk('p', 'hint', 'Riwayat belum tersedia. Jalankan tahap8.sql dulu.')); return; }
    if (!data.length) { box.append(mk('p', 'hint', 'Belum ada riwayat. Data muncul setelah ada laporan yang selesai atau dihapus.')); return; }
    const done = data.filter((h) => h.outcome === 'selesai');
    const hrs = done.map((h) => (new Date(h.closed_at) - new Date(h.created_at)) / 36e5);
    const avgH = hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null;
    const rated = done.filter((h) => h.rating), avgR = rated.length ? rated.reduce((a, h) => a + h.rating, 0) / rated.length : null;
    const dec = (n) => n.toFixed(1).replace('.', ',');
    const grid = mk('div', 'stat-grid');
    grid.append(statRow('Laporan selesai', done.length),
      statRow('Rata-rata lama penanganan', avgH == null ? '-' : avgH < 48 ? dec(avgH) + ' jam' : dec(avgH / 24) + ' hari'),
      statRow('Rata-rata penilaian', avgR == null ? '-' : dec(avgR) + ' / 5'));
    box.append(grid);
    const byArea = {}; data.forEach((h) => { const a = h.area || 'Tanpa lokasi'; byArea[a] = (byArea[a] || 0) + 1; });
    Object.entries(byArea).sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([a, n]) => {
      const p = mk('p', 'meta'); p.append(mk('strong', null, n + ' laporan: '), document.createTextNode(a)); box.append(p);
    });
  }

  async function openAdmin() {
    const me = window.GetPostUser; if (!me || me.role !== 'admin' || !db) return;
    open('#modal-admin');
    const stats = el('admin-stats'), box = el('admin-users');
    stats.replaceChildren(mk('p', 'hint', 'Memuat...')); box.replaceChildren();
    const [rp, us] = await Promise.all([
      db.from('reports').select('type, status, location, priority').limit(1000),
      db.rpc('admin_list_users')
    ]);
    stats.replaceChildren();
    if (rp.error) stats.append(mk('p', 'form-error', 'Statistik gagal dimuat: ' + rp.error.message));
    else {
      const d = rp.data, c = (f) => d.filter(f).length;
      const grid = mk('div', 'stat-grid');
      grid.append(statRow('Laporan aktif', d.length), statRow('Kehilangan', c((r) => r.type === 'kehilangan')),
        statRow('Kerusakan', c((r) => r.type === 'kerusakan')), statRow('Menunggu', c((r) => r.status === 'menunggu')),
        statRow('Diproses', c((r) => r.status === 'diproses')), statRow('Mendesak', c((r) => r.priority === 'mendesak')));
      stats.append(grid);
      const byArea = {}; d.forEach((r) => { const a = (r.location || 'Tanpa lokasi').split(' - ')[0]; byArea[a] = (byArea[a] || 0) + 1; });
      const top = Object.entries(byArea).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (top.length) {
        stats.append(mk('h3', null, 'Area dengan laporan terbanyak'));
        top.forEach(([a, n]) => { const p = mk('p', 'meta'); p.append(mk('strong', null, n + ' laporan: '), document.createTextNode(a)); stats.append(p); });
      }
      stats.append(mk('p', 'hint', 'Statistik dihitung dari laporan yang masih aktif. Laporan yang sudah selesai terhapus permanen.'));
    }
    renderHistory(); renderTrash();
    if (us.error) { box.append(mk('p', 'form-error', 'Daftar pengguna gagal dimuat: ' + us.error.message)); return; }
    us.data.forEach((p) => {
      const row = mk('div', 'user-row'), info = mk('div');
      info.append(mk('strong', null, p.full_name), mk('p', 'meta', p.email));
      const sel = mk('select'); sel.setAttribute('aria-label', 'Peran ' + p.full_name);
      Object.entries(ROLES).forEach(([v, l]) => { const o = mk('option', null, l); o.value = v; if (v === p.role) o.selected = true; sel.append(o); });
      if (p.id === me.id) { sel.disabled = true; sel.title = 'Peranmu sendiri tidak bisa diubah di sini.'; }
      sel.onchange = async () => {
        const { error } = await db.rpc('set_role', { target: p.id, new_role: sel.value });
        if (error) { toast('Gagal mengubah peran: ' + error.message); sel.value = p.role; return; }
        p.role = sel.value; toast('Peran ' + p.full_name + ' diubah menjadi ' + ROLES[sel.value] + '.');
      };
      row.append(info, sel); box.append(row);
    });
  }
  el('nav-admin').onclick = (e) => { e.preventDefault(); openAdmin(); };
})();

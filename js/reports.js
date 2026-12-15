// Laporan: buat (dengan foto), daftar, filter, detail, hapus, dan komentar (tahap 4-5).
// Dimuat SETELAH auth.js dan upload.js. Memakai $, open, toast dari index.html.
(function () {
  const el = (id) => document.getElementById(id);
  const OFFICER = ['satpam', 'cleaning', 'sarpras'];
  const STATUS = { menunggu: 'Menunggu', diproses: 'Diproses', konfirmasi: 'Menunggu Konfirmasi' };
  let reports = [], picked = [], current = null, cch = null, dupOK = false, pageN = 12;
  const PAGE = 12;                    // jumlah laporan per halaman (hemat kuota data)
  const LATE_MS = 48 * 3600 * 1000;   // laporan 'Menunggu' lebih dari 2 hari dianggap terlambat
  const isLate = (r) => r.status === 'menunggu' && Date.now() - new Date(r.created_at) > LATE_MS;

  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = mk('button', cls, text); b.onclick = fn; return b; };
  const closeModal = (id) => el(id).classList.add('hidden');
  const pubUrl = (p) => GetPostUpload.publicUrl(p);
  const fmt = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  const clean = (s) => s.replace(/[,()%*]/g, ' ');
  function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return 'baru saja';
    const m = s / 60; if (m < 60) return Math.floor(m) + ' menit lalu';
    const h = m / 60; if (h < 24) return Math.floor(h) + ' jam lalu';
    const d = h / 24; if (d < 30) return Math.floor(d) + ' hari lalu';
    return new Date(iso).toLocaleDateString('id-ID');
  }
  function showErr(msg) { const e = el('report-error'); e.textContent = msg; e.classList.remove('hidden'); }

  // ---------- Daftar laporan ----------
  function tagsFor(r) {
    const t = mk('div', 'tags');
    t.append(mk('span', 'tag ' + (r.type === 'kehilangan' ? 'tag-lost' : 'tag-damage'), r.type === 'kehilangan' ? 'Kehilangan' : 'Kerusakan'));
    if (r.priority === 'mendesak') t.append(mk('span', 'tag tag-urgent', 'Mendesak'));
    t.append(mk('span', 'tag tag-status', STATUS[r.status] || r.status));
    if (isLate(r)) t.append(mk('span', 'tag tag-urgent', 'Terlambat'));
    return t;
  }
  function cardFor(r) {
    const c = mk('article', 'card'); c.dataset.id = r.id; c.tabIndex = 0;
    const p = (r.photos || [])[0];
    if (p) { const i = mk('img', 'card-img'); i.src = pubUrl(p.thumb || p.path); i.alt = 'Foto laporan: ' + r.title; i.loading = 'lazy'; c.append(i); }
    else c.append(mk('div', 'card-img placeholder', 'Tanpa foto'));
    const b = mk('div', 'card-body');
    b.append(tagsFor(r), mk('h3', null, r.title), mk('p', 'meta', r.location),
      mk('p', 'meta', 'oleh ' + ((r.profiles && r.profiles.full_name) || 'Pengguna') + ' - ' + ago(r.created_at)));
    const sup = (r.report_supports && r.report_supports[0] && r.report_supports[0].count) || 0;
    if (sup) b.append(mk('p', 'meta', sup + ' orang mendukung'));
    c.append(b); return c;
  }

  async function loadList() {
    const list = el('report-list'), empty = el('empty-state');
    const setEmpty = (h, p) => { empty.querySelector('h3').textContent = h; empty.querySelector('p').textContent = p; };
    if (!db) { list.replaceChildren(); setEmpty('Kunci Supabase belum diisi', 'Isi Publishable key di js/config.js, simpan, lalu muat ulang halaman.'); empty.classList.remove('hidden'); return; }
    let q = db.from('reports').select('*, profiles!user_id(full_name, role), report_supports(count)').order('created_at', { ascending: false }).limit(pageN + 1);
    const type = el('f-type').value, st = el('f-status').value, d = el('f-date').value;
    const loc = clean(el('f-location').value.trim()), s = clean(el('f-search').value.trim());
    if (type) q = q.eq('type', type);
    if (st) q = q.eq('status', st);
    if (loc) q = q.ilike('location', '%' + loc + '%');
    if (s) q = q.or('title.ilike.%' + s + '%,description.ilike.%' + s + '%,location.ilike.%' + s + '%');
    if (d) { const a = new Date(d + 'T00:00:00'); q = q.gte('occurred_at', a.toISOString()).lt('occurred_at', new Date(a.getTime() + 86400000).toISOString()); }
    const { data, error } = await q;
    if (error) { toast('Gagal memuat laporan: ' + error.message); return; }
    const more = (data || []).length > pageN;
    reports = (data || []).slice(0, pageN);
    el('btn-more').classList.toggle('hidden', !more);
    list.replaceChildren(...reports.map(cardFor));
    setEmpty('Belum ada laporan yang cocok', 'Ubah filter pencarian, atau buat laporan baru.');
    empty.classList.toggle('hidden', reports.length > 0);
    document.dispatchEvent(new Event('getpost:changed'));
  }

  async function loadStats() {
    if (!db) return;
    const cnt = (t) => db.from('reports').select('id', { count: 'exact', head: true }).eq('type', t);
    const [a, b, c] = await Promise.all([cnt('kehilangan'), cnt('kerusakan'), db.from('stats').select('completed').eq('id', 1).maybeSingle()]);
    el('stat-lost').textContent = a.count || 0; el('stat-damage').textContent = b.count || 0;
    el('stat-done').textContent = (c.data && c.data.completed) || 0;
  }

  const resetLoad = () => { pageN = PAGE; loadList(); };
  el('btn-more').onclick = () => { pageN += PAGE; loadList(); };
  let timer; const debounce = () => { clearTimeout(timer); timer = setTimeout(resetLoad, 300); };
  ['f-search', 'f-location'].forEach((i) => el(i).addEventListener('input', debounce));
  ['f-type', 'f-status', 'f-date'].forEach((i) => el(i).addEventListener('change', resetLoad));
  el('f-reset').onclick = () => { ['f-search', 'f-type', 'f-status', 'f-location', 'f-date'].forEach((i) => (el(i).value = '')); resetLoad(); };

  // ---------- Buat laporan ----------
  el('btn-new-report').addEventListener('click', () => {
    if (!el('r-datetime').value) {
      const n = new Date(); n.setMinutes(n.getMinutes() - n.getTimezoneOffset());
      el('r-datetime').value = n.toISOString().slice(0, 16);
    }
  });

  el('r-photos').addEventListener('change', () => {
    const files = [...el('r-photos').files], box = el('photo-previews');
    box.replaceChildren(); el('report-error').classList.add('hidden');
    const v = GetPostUpload.validate(files);
    if (v.error) { showErr(v.error); el('r-photos').value = ''; picked = []; return; }
    picked = files;
    files.forEach((f) => {
      if (GetPostUpload.isHeic(f)) box.append(mk('span', 'hint', 'HEIC: ' + f.name));
      else { const i = mk('img'); i.src = URL.createObjectURL(f); i.alt = f.name; box.append(i); }
    });
  });

  el('form-report').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = window.GetPostUser, btn = el('report-submit'), bar = el('upload-bar'), wrap = el('upload-progress');
    el('report-error').classList.add('hidden');
    if (!db) { toast('Kunci Supabase belum diisi.'); return; }
    if (!u) { toast('Masuk dulu untuk membuat laporan.'); return; }
    const type = document.querySelector('input[name="r-type"]:checked').value, title = el('r-title').value.trim();
    if (title.length < 3) { showErr('Judul minimal 3 huruf.'); return; }
    const where = GetPostLocation.value();
    if (!el('r-area').value) { showErr('Pilih area atau gedung dulu.'); return; }
    if (!where) { showErr('Tulis detail lokasinya.'); return; }
    const allText = [title, el('r-desc').value, where, el('r-brand').value, el('r-color').value].join(' ');
    if (!GetPostFilter.check(allText).ok) { showErr('Laporan mengandung kata kasar atau tidak pantas. Ubah kalimatmu lalu coba lagi.'); return; }
    if (type === 'kerusakan' && !dupOK) {
      const found = await findDuplicates(el('r-area').value, type, el('r-category').value);
      if (found.length) { showDup(found); return; }
    }
    const id = crypto.randomUUID();
    btn.disabled = true; btn.textContent = 'Mengirim...';
    try {
      wrap.classList.toggle('hidden', !picked.length); bar.style.width = '0%';
      const photos = picked.length ? await GetPostUpload.uploadAll(u.id, id, picked, (p) => { bar.style.width = p + '%'; }) : [];
      const lost = type === 'kehilangan';
      const { error } = await db.from('reports').insert({
        id, user_id: u.id, type, category: lost ? 'barang' : el('r-category').value, title,
        description: el('r-desc').value.trim(), location: where,
        occurred_at: new Date(el('r-datetime').value).toISOString(), priority: el('r-priority').value,
        brand: lost ? (el('r-brand').value.trim() || null) : null, color: lost ? (el('r-color').value.trim() || null) : null, photos
      });
      if (error) { await GetPostUpload.remove(photos.flatMap((p) => [p.path, p.thumb])); throw error; }
      dupOK = false; el('dup-box').classList.add('hidden');
      closeModal('modal-report'); el('form-report').reset(); el('photo-previews').replaceChildren(); picked = [];
      el('lost-fields').classList.remove('hidden'); el('notify-field').classList.add('hidden');
      toast('Laporan terkirim. Petugas sudah diberi tahu.');
      await Promise.all([loadList(), loadStats()]);
    } catch (ex) { showErr('Gagal mengirim laporan: ' + (ex.message || ex)); }
    finally { btn.disabled = false; btn.textContent = 'Kirim laporan'; wrap.classList.add('hidden'); }
  });

  // ---------- Cegah laporan ganda ----------
  async function findDuplicates(area, type, category) {
    if (!area || area === GetPostLocation.LAINNYA) return [];
    const { data } = await db.from('reports').select('id, title, location, status, created_at')
      .eq('type', type).eq('category', category).ilike('location', clean(area) + '%')
      .order('created_at', { ascending: false }).limit(5);
    return data || [];
  }
  function showDup(found) {
    const box = el('dup-box'); box.replaceChildren();
    box.append(mk('strong', null, 'Sudah ada laporan aktif di area ini'),
      mk('p', 'hint', 'Kalau masalahnya sama, cukup dukung laporan yang ada supaya petugas tidak menerima tiket ganda.'));
    found.forEach((f) => {
      const row = mk('div', 'dup-item'), info = mk('div');
      info.append(mk('strong', null, f.title), mk('p', 'meta', f.location + ' - ' + (STATUS[f.status] || f.status) + ' - ' + ago(f.created_at)));
      row.append(info, btn('Dukung laporan ini', 'btn btn-primary', async () => {
        const { error } = await db.from('report_supports').insert({ report_id: f.id, user_id: window.GetPostUser.id });
        if (error && error.code !== '23505') { toast('Gagal mendukung: ' + error.message); return; }
        toast(error ? 'Kamu sudah mendukung laporan itu.' : 'Terima kasih, dukunganmu tercatat.');
        box.classList.add('hidden'); closeModal('modal-report'); el('form-report').reset(); dupOK = false; loadList();
      }));
      box.append(row);
    });
    box.append(btn('Masalahnya berbeda, tetap buat laporan baru', 'btn btn-soft', () => { dupOK = true; box.classList.add('hidden'); el('form-report').requestSubmit(); }));
    box.classList.remove('hidden'); box.scrollIntoView({ block: 'nearest' });
  }
  ['r-area', 'r-category'].forEach((i) => el(i).addEventListener('change', () => { dupOK = false; el('dup-box').classList.add('hidden'); }));

  // ---------- Detail laporan ----------
  function openDetail(id) {
    const r = reports.find((x) => x.id === id); if (!r) return; current = r;
    const u = window.GetPostUser, box = el('detail-content'); box.replaceChildren();
    const h = mk('h2', null, r.title); h.style.margin = '10px 0 6px'; box.append(tagsFor(r), h);
    const info = [['Lokasi', r.location], ['Kejadian', fmt(r.occurred_at)], ['Pelapor', (r.profiles && r.profiles.full_name) || 'Pengguna']];
    if (r.brand) info.push(['Merek', r.brand]);
    if (r.color) info.push(['Warna', r.color]);
    info.forEach(([k, v]) => { const p = mk('p', 'meta'); p.append(mk('strong', null, k + ': '), document.createTextNode(v)); box.append(p); });
    const supBox = mk('div'); supBox.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0';
    box.append(supBox); renderSupport(r, supBox);
    const d = mk('p', null, r.description); d.style.cssText = 'white-space:pre-wrap;margin:14px 0'; box.append(d);
    if ((r.photos || []).length) {
      const g = mk('div', 'previews gallery');
      r.photos.forEach((ph, i) => {
        const a = mk('a'); a.href = pubUrl(ph.path); a.target = '_blank'; a.rel = 'noopener';
        const im = mk('img'); im.src = pubUrl(ph.thumb || ph.path); im.alt = 'Foto ' + (i + 1); a.append(im); g.append(a);
      });
      box.append(g, mk('p', 'hint', 'Klik foto untuk melihat resolusi penuh.'));
    }
    const isOwner = !!u && u.id === r.user_id, isOfficer = !!u && OFFICER.includes(u.role);
    const acts = mk('div'); acts.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px';
    if (isOfficer && r.status === 'menunggu') acts.append(btn('Proses laporan', 'btn btn-soft', () => setStatus(r, 'diproses', 'Laporan ditandai sedang diproses.')));
    if (isOfficer && r.status !== 'konfirmasi') acts.append(btn('Tandai Sudah Ditangani', 'btn btn-primary', () => setStatus(r, 'konfirmasi', 'Ditandai sudah ditangani. Pelapor diminta mengonfirmasi.')));
    if (isOwner && r.status === 'konfirmasi') {
      const note = mk('p', 'form-error', 'Petugas menandai laporan ini sudah ditangani. Kalau benar sudah beres, silakan konfirmasi selesai.');
      note.style.cssText = 'background:var(--lost-bg);color:var(--amber);margin-top:14px'; box.append(note);
      acts.append(btn('Konfirmasi Selesai', 'btn btn-primary', () => askConfirm(r)));
      acts.append(btn('Belum beres', 'btn btn-soft', () => reopen(r)));
    }
    if (acts.children.length) box.append(acts);
    if (u && (u.id === r.user_id || (u.role === 'admin' && r.status !== 'konfirmasi'))) {
      const b = mk('button', 'btn btn-danger', u.id === r.user_id ? 'Hapus laporanku' : 'Hapus (moderasi)');
      b.style.marginTop = '14px'; b.onclick = () => removeReport(r); box.append(b);
    }
    el('form-comment').classList.toggle('hidden', !u); el('comment-login-hint').classList.toggle('hidden', !!u);
    el('comment-error').classList.add('hidden');
    open('#modal-detail'); loadComments(); watchComments(r.id);
  }

  // Komentar baru dari orang lain muncul langsung selama detail laporan terbuka
  function watchComments(id) {
    if (cch) { db.removeChannel(cch); cch = null; }
    cch = db.channel('cm-' + id).on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'comments', filter: 'report_id=eq.' + id },
      () => { if (current && current.id === id) loadComments(); }).subscribe();
  }

  async function renderSupport(r, box) {
    const { data } = await db.from('report_supports').select('user_id').eq('report_id', r.id);
    if (!current || current.id !== r.id) return;
    const list = data || [], u = window.GetPostUser, mine = !!u && list.some((x) => x.user_id === u.id);
    box.replaceChildren(mk('span', 'meta', list.length ? list.length + ' orang mendukung laporan ini' : 'Belum ada yang mendukung laporan ini'));
    if (u && u.id !== r.user_id) {
      box.append(btn(mine ? 'Batal dukung' : 'Dukung laporan ini', 'btn btn-soft', async () => {
        const q = mine ? db.from('report_supports').delete().eq('report_id', r.id).eq('user_id', u.id)
                       : db.from('report_supports').insert({ report_id: r.id, user_id: u.id });
        const { error } = await q;
        if (error) { toast('Gagal: ' + error.message); return; }
        renderSupport(r, box); loadList();
      }));
    }
  }

  async function reopen(r) {
    if (!confirm('Kirim kembali ke petugas karena masalahnya belum beres?')) return;
    const { error } = await db.rpc('reopen_report', { rid: r.id });
    if (error) { toast('Gagal membuka kembali: ' + error.message); return; }
    toast('Laporan dibuka kembali. Petugas diberi tahu.');
    await Promise.all([loadList(), loadStats()]); openById(r.id);
  }

  async function setStatus(r, status, msg) {
    const { error } = await db.rpc('set_report_status', { rid: r.id, new_status: status });
    if (error) { toast('Gagal mengubah status: ' + error.message); return; }
    toast(msg); await Promise.all([loadList(), loadStats()]); openById(r.id);
  }

  function askConfirm(r) {
    el('confirm-rating').value = '';
    open('#modal-confirm');
    el('confirm-no').onclick = () => closeModal('modal-confirm');
    el('confirm-yes').onclick = async () => {
      const y = el('confirm-yes'); y.disabled = true;
      const { error } = await db.rpc('confirm_report', { rid: r.id, p_rating: el('confirm-rating').value ? +el('confirm-rating').value : null });
      y.disabled = false;
      if (error) { toast('Gagal mengonfirmasi: ' + error.message); return; }
      await GetPostUpload.remove((r.photos || []).flatMap((p) => [p.path, p.thumb]).filter(Boolean));
      closeModal('modal-confirm'); closeModal('modal-detail');
      toast('Laporan selesai dan sudah dihapus permanen. Terima kasih!');
      await Promise.all([loadList(), loadStats()]);
    };
  }

  async function openById(id) {
    if (!reports.find((x) => x.id === id)) {
      const { data } = await db.from('reports').select('*, profiles!user_id(full_name, role)').eq('id', id).maybeSingle();
      if (!data) { toast('Laporan tidak ditemukan atau sudah dihapus.'); return; }
      reports.push(data);
    }
    openDetail(id);
  }

  async function removeReport(r) {
    if (!confirm('Hapus laporan ini beserta semua foto dan komentarnya? Tidak bisa dikembalikan.')) return;
    const { error } = await db.from('reports').delete().eq('id', r.id);
    if (error) { toast('Gagal menghapus: ' + error.message); return; }
    await GetPostUpload.remove((r.photos || []).flatMap((p) => [p.path, p.thumb]).filter(Boolean));
    closeModal('modal-detail'); toast('Laporan dihapus.');
    await Promise.all([loadList(), loadStats()]);
  }

  el('report-list').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) openDetail(c.dataset.id); });
  el('report-list').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = e.target.closest('.card'); if (c) openDetail(c.dataset.id); } });

  // ---------- Komentar ----------
  async function loadComments() {
    const box = el('comment-list'); box.replaceChildren();
    const { data, error } = await db.from('comments').select('id, body, created_at, profiles!user_id(full_name, role)').eq('report_id', current.id).order('created_at');
    if (error) { box.append(mk('p', 'hint', 'Komentar gagal dimuat.')); return; }
    if (!data.length) { box.append(mk('p', 'hint', 'Belum ada komentar. Jadilah yang pertama.')); return; }
    data.forEach((c) => {
      const d = mk('div', 'comment'), h = mk('div', 'c-head'), role = c.profiles && c.profiles.role;
      h.append(mk('strong', null, (c.profiles && c.profiles.full_name) || 'Pengguna'));
      if (role === 'admin') h.append(mk('span', 'c-role', 'Admin')); else if (OFFICER.includes(role)) h.append(mk('span', 'c-role', 'Petugas'));
      h.append(mk('span', 'c-time', ago(c.created_at))); d.append(h, mk('p', null, c.body)); box.append(d);
    });
  }

  el('c-text').addEventListener('input', () => el('comment-error').classList.add('hidden'));
  el('form-comment').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = window.GetPostUser, inp = el('c-text'), er = el('comment-error'), btn = e.target.querySelector('button'), text = inp.value.trim();
    const fail = (msg) => { er.textContent = msg; er.classList.remove('hidden'); er.scrollIntoView({ block: 'nearest' }); toast(msg); };
    if (!text) return;
    if (!u || !current) { fail('Masuk dulu untuk berkomentar.'); return; }
    if (!GetPostFilter.check(text).ok) { fail(GetPostFilter.message); return; }
    btn.disabled = true;
    try {
      const { error } = await db.from('comments').insert({ report_id: current.id, user_id: u.id, body: text });
      if (error) {
        console.error('Komentar gagal:', error);
        fail(String(error.message).includes('KOMENTAR_KASAR') ? GetPostFilter.message : 'Komentar gagal dikirim: ' + error.message);
        return;
      }
      inp.value = ''; er.classList.add('hidden'); toast('Komentar terkirim.');
      await loadComments();
      const last = el('comment-list').lastElementChild; if (last) last.scrollIntoView({ block: 'nearest' });
    } catch (ex) { console.error(ex); fail('Komentar gagal dikirim: ' + (ex.message || ex)); }
    finally { btn.disabled = false; }
  });

  // Tombol Esc menutup jendela yang terbuka (kecuali konfirmasi)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal:not(.hidden):not(#modal-confirm)').forEach((m) => m.classList.add('hidden'));
  });

  window.GetPostReports = { reload: () => { loadList(); loadStats(); }, openById, tagsFor, ago, isLate };
  loadList(); loadStats();
})();

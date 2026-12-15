// Daftar, masuk, keluar, dan pengaturan akun (tahap 3).
// Dimuat SETELAH skrip di index.html, jadi bisa memakai $, open, dan toast dari sana.
(function () {
  const el = (id) => document.getElementById(id);
  let mode = 'login';                       // 'login' atau 'register'
  window.GetPostUser = null;                // diisi saat sudah masuk: {id, email, name, role, nim, phone}

  const OFFICER = ['satpam', 'cleaning', 'sarpras'];
  const ERR = [
    ['Invalid login credentials', 'Email atau kata sandi salah.'],
    ['already registered', 'Email ini sudah terdaftar. Silakan masuk.'],
    ['at least', 'Kata sandi minimal 6 karakter.'],
    ['valid email', 'Format email tidak valid.'],
    ['rate limit', 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'],
    ['Failed to fetch', 'Tidak ada koneksi internet atau alamat Supabase salah.']
  ];
  const friendly = (m) => (ERR.find(([k]) => (m || '').includes(k)) || [0, 'Terjadi kesalahan: ' + m])[1];

  function needKey() {
    if (db) return false;
    toast('Kunci Supabase belum diisi. Buka js/config.js dan tempel Publishable key.');
    return true;
  }

  // ---------- Jendela masuk / daftar ----------
  function setMode(m) {
    mode = m;
    const reg = m === 'register';
    el('auth-title').textContent = reg ? 'Daftar akun GetPost' : 'Masuk ke GetPost';
    el('auth-submit').textContent = reg ? 'Daftar' : 'Masuk';
    el('auth-switch-text').textContent = reg ? 'Sudah punya akun?' : 'Belum punya akun?';
    el('auth-switch').textContent = reg ? 'Masuk' : 'Daftar';
    document.querySelectorAll('[data-register]').forEach((f) => f.classList.toggle('hidden', !reg));
    el('a-name').required = reg; el('a-nim').required = reg;
    el('a-pass').autocomplete = reg ? 'new-password' : 'current-password';
    el('auth-error').classList.add('hidden');
  }
  function openAuth(m) { setMode(m); open('#modal-auth'); }

  el('btn-login').onclick = () => openAuth('login');
  el('btn-register').onclick = () => openAuth('register');
  el('auth-switch').onclick = (e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); };

  el('form-auth').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (needKey()) return;
    const btn = el('auth-submit'), err = el('auth-error');
    const email = el('a-email').value.trim(), pass = el('a-pass').value;
    err.classList.add('hidden'); btn.disabled = true;
    try {
      let res;
      if (mode === 'register') {
        res = await db.auth.signUp({
          email, password: pass,
          options: { data: { full_name: el('a-name').value.trim(), nim: el('a-nim').value.trim(), phone: el('a-phone').value.trim() } }
        });
        if (!res.error && !res.data.session) {   // konfirmasi email masih menyala di Supabase
          document.getElementById('modal-auth').classList.add('hidden');
          toast('Pendaftaran berhasil. Cek email untuk konfirmasi, lalu masuk.'); return;
        }
      } else {
        res = await db.auth.signInWithPassword({ email, password: pass });
      }
      if (res.error) throw res.error;
      el('form-auth').reset();
      document.getElementById('modal-auth').classList.add('hidden');
      toast(mode === 'register' ? 'Akun berhasil dibuat. Selamat datang!' : 'Berhasil masuk.');
    } catch (ex) {
      err.textContent = friendly(ex.message); err.classList.remove('hidden');
    } finally { btn.disabled = false; }
  });

  el('btn-logout').onclick = async () => { if (db) { await db.auth.signOut(); toast('Kamu sudah keluar.'); } };

  // Buat laporan hanya untuk yang sudah masuk
  el('btn-new-report').onclick = () => {
    if (!window.GetPostUser) { toast('Masuk dulu untuk membuat laporan.'); openAuth('login'); return; }
    open('#modal-report');
  };

  // ---------- Tampilan sesuai status login ----------
  function paint(u) {
    const on = !!u;
    ['btn-login', 'btn-register'].forEach((i) => el(i).classList.toggle('hidden', on));
    ['btn-logout', 'btn-bell', 'nav-mine'].forEach((i) => el(i).classList.toggle('hidden', !on));
    el('nav-staff').classList.toggle('hidden', !(on && (OFFICER.includes(u.role) || u.role === 'admin')));
    el('nav-admin').classList.toggle('hidden', !(on && u.role === 'admin'));
    el('s-name').value = u ? u.name : ''; el('s-nim').value = u ? (u.nim || '') : '';
    el('s-phone').value = u ? (u.phone || '') : ''; el('s-email').value = u ? u.email : '';
    el('s-pass').value = '';
    el('acct-section').classList.toggle('hidden', !on);
    const f = el('form-comment'), h = el('comment-login-hint');
    if (f) { f.classList.toggle('hidden', !on); h.classList.toggle('hidden', on); }
    document.dispatchEvent(new CustomEvent('getpost:auth', { detail: u }));   // dipakai tahap berikutnya
  }

  async function loadUser(session) {
    if (!session) { window.GetPostUser = null; paint(null); return; }
    const id = session.user.id;
    const [p, q] = await Promise.all([
      db.from('profiles').select('full_name, role').eq('id', id).maybeSingle(),
      db.from('profile_private').select('nim, phone').eq('id', id).maybeSingle()
    ]);
    window.GetPostUser = {
      id, email: session.user.email,
      name: (p.data && p.data.full_name) || 'Pengguna', role: (p.data && p.data.role) || 'pelapor',
      nim: q.data && q.data.nim, phone: q.data && q.data.phone
    };
    paint(window.GetPostUser);
  }

  // ---------- Pengaturan akun ----------
  el('s-save-acct').onclick = async () => {
    const u = window.GetPostUser; if (!u || needKey()) return;
    const name = el('s-name').value.trim(), pass = el('s-pass').value;
    if (!name) { toast('Nama tidak boleh kosong.'); return; }
    if (pass && pass.length < 6) { toast('Kata sandi baru minimal 6 karakter.'); return; }
    const [a, b] = await Promise.all([
      db.from('profiles').update({ full_name: name }).eq('id', u.id),
      db.from('profile_private').update({ nim: el('s-nim').value.trim(), phone: el('s-phone').value.trim() }).eq('id', u.id)
    ]);
    if (a.error || b.error) { toast('Gagal menyimpan: ' + friendly((a.error || b.error).message)); return; }
    if (pass) {
      const r = await db.auth.updateUser({ password: pass });
      if (r.error) { toast('Data tersimpan, tapi kata sandi gagal diganti: ' + friendly(r.error.message)); }
      else toast('Akun dan kata sandi berhasil diperbarui.');
    } else toast('Perubahan akun tersimpan.');
    const s = (await db.auth.getSession()).data.session; await loadUser(s);
  };
  el('s-delete-acct').onclick = () => toast('Hapus akun akan diaktifkan di tahap berikutnya.');

  // ---------- Mulai ----------
  paint(null);
  if (!db) return;
  db.auth.onAuthStateChange((_event, session) => { setTimeout(() => loadUser(session), 0); });
  db.auth.getSession().then(({ data }) => loadUser(data.session));
})();

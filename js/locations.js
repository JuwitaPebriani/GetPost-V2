// Daftar gedung dan area UTDI untuk pilihan lokasi (form laporan dan filter beranda).
// Mau menambah atau mengubah tempat? Cukup edit daftar di bawah ini, tanpa mengubah file lain.
// Aturan penulisan nama: JANGAN pakai tanda kurung, koma, persen, atau bintang (mengganggu pencarian).
(function () {
  const LOKASI = [
    { grup: 'Gedung', items: [
      'Gedung Rektorat dan Administrasi',
      'Gedung Perkuliahan',
      'Gedung Laboratorium Terpadu',
      'Gedung Pasca Sarjana',
      'Gedung Serbaguna',
      'Gedung Yayasan'
    ] },
    { grup: 'Fasilitas dan area umum', items: [
      'Perpustakaan',
      'Auditorium',
      'Ruang Presentasi',
      'Bale Lantip',
      'Student Center',
      'Student Lounge',
      'Taman Diskusi',
      'Masjid An-Nuur',
      'Klinik UTDI',
      'Koperasi',
      'Parking Hall'
    ] },
    { grup: 'Olahraga', items: ['Lapangan Basket', 'Lapangan Voli', 'Lapangan Futsal'] },
    { grup: 'Lainnya', items: ['Kantin', 'Lainnya - ketik sendiri'] }
  ];
  const LAINNYA = 'Lainnya - ketik sendiri';

  // Saran isian detail (hanya saran; pengguna tetap bebas mengetik sendiri)
  const UMUM = ['Lantai 1', 'Lantai 2', 'Lantai 3', 'Lantai 4', 'Toilet', 'Tangga', 'Lobi', 'Depan pintu masuk', 'Parkiran'];
  const SARAN = {
    'Gedung Laboratorium Terpadu': ['Lantai 1', 'Lantai 2', 'Lantai 3', 'Lantai 4', 'Ruang Presentasi', 'Perpustakaan',
      'Lab Jaringan Komputer dan Sistem Operasi', 'Lab Basis Data', 'Lab Multimedia', 'Lab Sertifikasi', 'Lab Peripheral',
      'Lab Perangkat Keras', 'Lab Bahasa', 'Lab Komputer Dasar', 'Lab Akuntansi', 'Lab Pemrograman', 'Lab Cloud Computing'],
    'Perpustakaan': ['Ruang baca', 'Rak buku', 'Loker', 'Meja diskusi', 'Dekat pintu masuk'],
    'Gedung Perkuliahan': ['Lantai 1', 'Lantai 2', 'Lantai 3', 'Lantai 4', 'Ruang kelas', 'Toilet', 'Tangga', 'Lobi'],
    'Masjid An-Nuur': ['Tempat wudhu', 'Rak sepatu', 'Ruang utama', 'Teras']
  };

  function fillSelect(sel, firstLabel, withOther) {
    sel.replaceChildren();
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = firstLabel; sel.append(o0);
    LOKASI.forEach((g) => {
      const og = document.createElement('optgroup'); og.label = g.grup;
      g.items.forEach((n) => {
        if (n === LAINNYA && !withOther) return;
        const o = document.createElement('option'); o.value = n; o.textContent = n; og.append(o);
      });
      if (og.children.length) sel.append(og);
    });
  }

  const area = document.getElementById('r-area'), filter = document.getElementById('f-location'),
        detail = document.getElementById('r-detail'), list = document.getElementById('detail-suggest');
  if (area) fillSelect(area, 'Pilih area atau gedung...', true);
  if (filter) fillSelect(filter, 'Semua lokasi', false);

  if (area && detail && list) {
    area.addEventListener('change', () => {
      list.replaceChildren();
      (SARAN[area.value] || UMUM).forEach((s) => { const o = document.createElement('option'); o.value = s; list.append(o); });
      detail.required = area.value === LAINNYA;
      detail.placeholder = area.value === LAINNYA ? 'Tulis lokasinya, misalnya: depan gerbang' : 'Contoh: lantai 2, depan Lab Basis Data';
    });
  }

  // Dipakai reports.js untuk menyusun teks lokasi yang disimpan
  window.GetPostLocation = {
    LAINNYA,
    value() {
      const a = area.value, d = detail.value.trim();
      if (!a) return '';
      if (a === LAINNYA) return d;
      return d ? a + ' - ' + d : a;
    }
  };
})();

// Filter kata kasar dan jorok untuk komentar (Bahasa Indonesia, daerah, dan Inggris).
// Catatan: filter di browser bisa dilewati. Saat Supabase terpasang, pengecekan yang sama
// juga dipasang di database (lihat tahap 2) supaya komentar kasar benar-benar ditolak.
(function () {
  // Kata panjang: dicek juga pada teks yang dirapatkan (menangkap "a.n.j i n g").
  const LONG = ['anjing', 'bangsat', 'bajingan', 'brengsek', 'sialan', 'kampret', 'goblok', 'tolol',
    'kontol', 'memek', 'ngentot', 'jembut', 'pepek', 'bokep', 'jancok', 'jancuk', 'perek', 'pelacur',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'pussy', 'cunt', 'porn'];
  // Kata pendek: hanya dicocokkan sebagai kata utuh, supaya kata biasa tidak ikut terblokir.
  const SHORT = ['asu', 'babi', 'monyet', 'idiot', 'dick', 'coli', 'peler', 'bgst', 'ajg', 'kntl', 'mmk'];

  const LEET = { '4': 'a', '@': 'a', '3': 'e', '1': 'i', '!': 'i', '0': 'o', '5': 's', '$': 's', '7': 't' };
  const squash = (s) => s.replace(/(.)\1+/g, '$1');            // "anjiiing" -> "anjing"
  const clean = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[4@31!05$7]/g, (c) => LEET[c]);

  const longSq = LONG.map(squash);
  const shortSq = new Set(SHORT.map(squash));

  function check(text) {
    const base = clean(String(text || ''));
    const tokens = base.split(/[^a-z]+/).filter(Boolean).map(squash);
    if (tokens.some((t) => shortSq.has(t) || longSq.includes(t))) return { ok: false };
    const compact = squash(base.replace(/[^a-z]/g, ''));        // buang spasi, titik, dan simbol
    if (longSq.some((w) => compact.includes(w))) return { ok: false };
    return { ok: true };
  }

  window.GetPostFilter = {
    check,
    message: 'Komentar tidak bisa dikirim karena mengandung kata kasar atau tidak pantas. Gunakan bahasa yang sopan.'
  };
})();

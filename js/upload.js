// Unggah foto: validasi, ubah HEIC ke JPG, buat thumbnail, simpan ke Supabase Storage.
(function () {
  const BUCKET = 'report-photos', MAX_FILES = 5, MAX_BYTES = 20 * 1024 * 1024;
  const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  const isHeic = (f) => /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

  function validate(files) {
    if (files.length > MAX_FILES) return { error: 'Maksimal ' + MAX_FILES + ' foto per laporan.' };
    for (const f of files) {
      if (!OK_TYPES.includes(f.type) && !isHeic(f)) return { error: '"' + f.name + '" bukan foto yang didukung. Gunakan JPG, PNG, WEBP, atau HEIC.' };
      if (f.size > MAX_BYTES) return { error: '"' + f.name + '" lebih dari 20 MB. Pilih foto yang lebih kecil.' };
    }
    return { ok: true };
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = () => rej(new Error('Gagal memuat pengubah format HEIC. Coba foto JPG/PNG.'));
      document.head.appendChild(s);
    });
  }

  async function toJpegIfHeic(f) {
    if (!isHeic(f)) return f;
    if (!window.heic2any) await loadScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
    let out = await window.heic2any({ blob: f, toType: 'image/jpeg', quality: 0.92 });
    if (Array.isArray(out)) out = out[0];
    return new File([out], f.name.replace(/\.(heic|heif)$/i, '') + '.jpg', { type: 'image/jpeg' });
  }

  function makeThumb(file, max) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? res(b) : rej(new Error('Gagal membuat thumbnail.'))), 'image/jpeg', 0.8);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Foto tidak bisa dibaca.')); };
      img.src = url;
    });
  }


  // ---------- Pemeriksaan foto dewasa (di browser, sebelum diunggah) ----------
  const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@3.20.0';
  const NSFW_URL = 'https://cdn.jsdelivr.net/npm/nsfwjs@2.4.2/dist/nsfwjs.min.js';
  let nsfwModel = null, nsfwFailed = false;

  async function getModel() {
    if (nsfwModel) return nsfwModel;
    if (nsfwFailed) return null;
    try {
      if (!window.tf) await loadScript(TF_URL);
      if (!window.nsfwjs) await loadScript(NSFW_URL);
      nsfwModel = await window.nsfwjs.load();
      return nsfwModel;
    } catch (e) { console.warn('Pemeriksaan foto otomatis tidak tersedia:', e); nsfwFailed = true; return null; }
  }

  function toImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => res({ img, url });
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Foto tidak bisa dibaca.')); };
      img.src = url;
    });
  }

  // Melempar error jika ada foto yang terdeteksi berisi konten dewasa.
  async function screen(files) {
    const model = await getModel();
    if (!model) { if (typeof toast === 'function') toast('Pemeriksaan otomatis foto sedang tidak aktif. Laporan tetap bisa dikirim.'); return; }
    for (const f of files) {
      const { img, url } = await toImg(f);
      let preds;
      try { preds = await model.classify(img); } finally { URL.revokeObjectURL(url); }
      const p = (n) => ((preds.find((x) => x.className === n) || {}).probability || 0);
      if (p('Porn') >= 0.5 || p('Hentai') >= 0.5 || p('Sexy') >= 0.85)
        throw new Error('Foto "' + f.name + '" terdeteksi mengandung konten dewasa dan tidak bisa diunggah.');
    }
  }

  // Perkecil foto yang sisi terpanjangnya lebih dari 2560 px (tetap tajam, ukuran file jauh lebih hemat)
  const MAX_DIM = 2560;
  async function shrink(file) {
    const { img, url } = await toImg(file);
    const big = Math.max(img.naturalWidth, img.naturalHeight);
    if (big <= MAX_DIM) { URL.revokeObjectURL(url); return file; }
    const r = MAX_DIM / big, c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  }

  const publicUrl = (path) => db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const remove = (paths) => (paths.length ? db.storage.from(BUCKET).remove(paths) : Promise.resolve());

  // Mengembalikan [{path, thumb}]. Jika gagal di tengah jalan, file yang sudah terunggah dibersihkan.
  async function uploadAll(userId, reportId, files, onProgress) {
    const result = [], uploaded = [], steps = files.length * 2; let done = 0;
    try {
      const prepared = [];
      for (const f of files) prepared.push(await toJpegIfHeic(f));
      await screen(prepared);                 // tolak foto dewasa SEBELUM ada yang diunggah
      for (let i = 0; i < files.length; i++) {
        const f = await shrink(prepared[i]);
        const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
        const base = userId + '/' + reportId + '/' + (i + 1);
        const a = await db.storage.from(BUCKET).upload(base + '.' + ext, f, { contentType: f.type });
        if (a.error) throw a.error;
        uploaded.push(base + '.' + ext); onProgress(Math.round(++done / steps * 100));
        const t = await db.storage.from(BUCKET).upload(base + '_thumb.jpg', await makeThumb(f, 480), { contentType: 'image/jpeg' });
        if (t.error) throw t.error;
        uploaded.push(base + '_thumb.jpg'); onProgress(Math.round(++done / steps * 100));
        result.push({ path: base + '.' + ext, thumb: base + '_thumb.jpg' });
      }
      return result;
    } catch (e) { await remove(uploaded); throw e; }
  }

  window.GetPostUpload = { validate, uploadAll, publicUrl, remove, isHeic };
})();

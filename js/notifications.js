// Notifikasi: lonceng, jumlah belum dibaca, panel daftar, bunyi, dan pembaruan langsung (tahap 6).
// Dimuat SETELAH reports.js. Notifikasinya dibuat otomatis oleh database (lihat schema.sql).
(function () {
  const el = (id) => document.getElementById(id);
  let channel = null, items = [], uid = null;

  function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return 'baru saja';
    const m = s / 60; if (m < 60) return Math.floor(m) + ' menit lalu';
    const h = m / 60; if (h < 24) return Math.floor(h) + ' jam lalu';
    return Math.floor(h / 24) + ' hari lalu';
  }

  function render() {
    const list = el('notif-list'); list.replaceChildren();
    const unread = items.filter((n) => !n.read).length, badge = el('bell-count');
    badge.textContent = unread > 9 ? '9+' : unread; badge.classList.toggle('hidden', unread === 0);
    if (!items.length) {
      const p = document.createElement('p'); p.className = 'hint pad'; p.textContent = 'Belum ada notifikasi.'; list.append(p); return;
    }
    items.forEach((n) => {
      const d = document.createElement('div'); d.className = 'notif-item' + (n.read ? '' : ' unread'); d.tabIndex = 0;
      const m = document.createElement('p'); m.textContent = n.message;
      const t = document.createElement('span'); t.className = 'meta'; t.textContent = ago(n.created_at);
      d.append(m, t); d.onclick = () => openNotif(n);
      d.onkeydown = (e) => { if (e.key === 'Enter') openNotif(n); };
      list.append(d);
    });
  }

  async function markRead(ids) {
    if (!ids.length) return;
    items.forEach((n) => { if (ids.includes(n.id)) n.read = true; });
    render();
    await db.from('notifications').update({ read: true }).in('id', ids);
  }

  function openNotif(n) {
    markRead([n.id]); el('notif-panel').classList.add('hidden');
    if (n.report_id && window.GetPostReports) window.GetPostReports.openById(n.report_id);
  }

  async function load() {
    const { data, error } = await db.from('notifications').select('id, message, read, created_at, report_id')
      .order('created_at', { ascending: false }).limit(30);
    if (error) { console.error('Notifikasi gagal dimuat:', error); return; }
    items = data || []; render();
  }

  function subscribe(u) {
    channel = db.channel('notif-' + u.id).on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + u.id },
      (p) => {
        const n = p.new; if (items.some((x) => x.id === n.id)) return;
        items.unshift(n); items = items.slice(0, 30); render();
        if (window.playNotifSound) window.playNotifSound();
        toast(n.message);
        if (typeof S !== 'undefined' && S.push && window.Notification && Notification.permission === 'granted') {
          try { new Notification('GetPost', { body: n.message }); } catch (e) { /* abaikan */ }
        }
        if (window.GetPostReports) window.GetPostReports.reload();
      }).subscribe();
  }

  document.addEventListener('getpost:auth', (e) => {
    const u = e.detail;
    if (u && uid === u.id && channel) return;           // sudah berlangganan untuk akun ini
    if (channel) { db.removeChannel(channel); channel = null; }
    if (!u || !db) { items = []; uid = null; render(); el('notif-panel').classList.add('hidden'); return; }
    uid = u.id; load(); subscribe(u);
  });

  el('btn-bell').onclick = (e) => { e.stopPropagation(); el('notif-panel').classList.toggle('hidden'); };
  el('notif-readall').onclick = () => markRead(items.filter((n) => !n.read).map((n) => n.id));
  document.addEventListener('click', (e) => {
    const p = el('notif-panel');
    if (!p.classList.contains('hidden') && !p.contains(e.target) && !el('btn-bell').contains(e.target)) p.classList.add('hidden');
  });
  render();
})();

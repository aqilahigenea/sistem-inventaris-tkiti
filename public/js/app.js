// Interaksi kecil: sidebar mobile, dialog konfirmasi, tampil/sembunyi password, auto-hide notifikasi
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const side = $('#sidebar'), scrim = $('#scrim');
  const toggleSide = (open) => { side?.classList.toggle('open', open); scrim?.classList.toggle('open', open); };
  $('#menuBtn')?.addEventListener('click', () => toggleSide(!side.classList.contains('open')));
  scrim?.addEventListener('click', () => toggleSide(false));

  // Dialog konfirmasi: <form data-confirm="Judul|Pesan|Label tombol">
  const dlg = $('#confirmDialog');
  let pending = null;
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-confirm]');
    if (!f || f.dataset.ok || !dlg || !dlg.showModal) return;
    e.preventDefault();
    const [title, msg, label] = f.dataset.confirm.split('|');
    $('#dlgTitle').textContent = title; $('#dlgMsg').textContent = msg || '';
    $('#dlgOk').textContent = label || 'Hapus';
    pending = f; dlg.showModal();
  });
  $('#dlgOk')?.addEventListener('click', () => { if (pending) { pending.dataset.ok = '1'; pending.submit(); } });
  $('#dlgCancel')?.addEventListener('click', () => { pending = null; dlg.close(); });

  // Tampil/sembunyi password
  document.querySelectorAll('[data-toggle-pass]').forEach((b) => b.addEventListener('click', () => {
    const inp = document.getElementById(b.dataset.togglePass);
    const show = inp.type === 'password'; inp.type = show ? 'text' : 'password';
    b.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
    b.style.color = show ? 'var(--brand)' : '';
  }));

  // Toggle tema gelap/terang
  const themeBtn = $('#themeBtn');
  themeBtn?.addEventListener('click', () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    if (next === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    try { localStorage.setItem('tkiti-theme', next); } catch (e) {}
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
  });

  // Auto-submit filter dropdown & live search debounce di halaman tabel
  document.querySelectorAll('form.toolbar select').forEach((sel) => {
    sel.addEventListener('change', () => sel.form?.submit());
  });
  const searchInp = document.querySelector('form.toolbar input[name="q"]');
  if (searchInp) {
    let tmr;
    searchInp.addEventListener('input', () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => searchInp.form?.submit(), 480);
    });
  }

  // Salin kode barang ke clipboard
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const text = btn.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
      const old = btn.innerHTML;
      btn.textContent = 'Tersalin!';
      setTimeout(() => { btn.innerHTML = old; }, 1200);
    } catch (err) {}
  });

  // Modal penyesuaian stok cepat dari daftar barang
  const stokDlg = $('#stokDialog');
  if (stokDlg) {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stok-id]');
      if (!btn || !stokDlg.showModal) return;
      $('#stokForm').action = `/items/${btn.dataset.stokId}/stok?_method=PATCH`;
      $('#stokItemName').textContent = btn.dataset.stokName;
      $('#stokCurrent').textContent = `${btn.dataset.stokVal} ${btn.dataset.stokUnit}`;
      $('#stokJumlah').value = '';
      $('#stokCatatan').value = '';
      stokDlg.showModal();
      setTimeout(() => $('#stokJumlah').focus(), 50);
    });
    $('#stokCancel')?.addEventListener('click', () => stokDlg.close());
  }

  // Notifikasi hilang otomatis
  const t = $('.toast.alert-success'); if (t) setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 450); }, 4500);
})();

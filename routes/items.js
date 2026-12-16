// Modul: Pengelolaan Barang.
// Admin: CRUD penuh, verifikasi usulan, penyesuaian stok.
// User : melihat barang yang sudah disetujui, MENGUSULKAN barang baru (create), melihat usulannya,
//        mengubah (update) dan membatalkan (delete) usulannya selama masih "menunggu" / "ditolak".
const crypto = require('crypto');
const router = require('express').Router();
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { paginate, todayStr } = require('../lib/helpers');
const { sendCsv } = require('../lib/csv');

const PER_PAGE = 10;
const VERIF = ['menunggu', 'disetujui', 'ditolak'];
const isAdmin = (req) => req.session.user.role === 'admin';
const FROM = 'FROM items i JOIN categories c ON c.id=i.category_id JOIN units u ON u.id=i.unit_id LEFT JOIN users us ON us.id=i.created_by';

let logsTableReady = false;
async function ensureLogsTable() {
  if (logsTableReady) return;
  await db.query(`CREATE TABLE IF NOT EXISTS stock_logs (
    id INT AUTO_INCREMENT PRIMARY KEY, item_id INT NOT NULL, user_id INT NULL,
    delta INT NOT NULL, stok_sebelum INT NOT NULL, stok_sesudah INT NOT NULL,
    catatan VARCHAR(255) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  )`);
  logsTableReady = true;
}

const lookups = async () => ({
  categories: (await db.query('SELECT id, nama FROM categories ORDER BY nama'))[0],
  units: (await db.query('SELECT id, nama, singkatan FROM units ORDER BY nama'))[0],
});

// User hanya melihat barang yang disetujui + usulannya sendiri
function filters(req) {
  const { q = '', kategori = '', satuan = '', stok = '', verifikasi = '' } = req.query;
  const params = [];
  let where = '1=1';
  if (!isAdmin(req)) { where += " AND (i.verifikasi='disetujui' OR i.created_by = ?)"; params.push(req.session.user.id); }
  if (q) { where += ' AND (i.nama LIKE ? OR i.kode_barang LIKE ? OR i.merek LIKE ?)'; params.push(...Array(3).fill(`%${q}%`)); }
  if (/^\d+$/.test(kategori)) { where += ' AND i.category_id = ?'; params.push(kategori); }
  if (/^\d+$/.test(satuan)) { where += ' AND i.unit_id = ?'; params.push(satuan); }
  if (VERIF.includes(verifikasi)) { where += ' AND i.verifikasi = ?'; params.push(verifikasi); }
  if (stok === 'habis') where += " AND i.verifikasi='disetujui' AND i.stok <= 0";
  else if (stok === 'menipis') where += " AND i.verifikasi='disetujui' AND i.stok > 0 AND i.stok <= i.stok_minimum";
  else if (stok === 'aman') where += " AND i.verifikasi='disetujui' AND i.stok > i.stok_minimum";
  return { where, params, q, kategori, satuan, stok, verifikasi };
}

// Ambil barang + cek hak akses (admin: semua, user: hanya usulannya yang boleh diubah)
async function load(req, res, { editing = false } = {}) {
  const [[it]] = await db.query(
    `SELECT i.*, c.nama AS kategori, u.nama AS satuan, u.singkatan, us.name AS pengusul ${FROM} WHERE i.id=?`, [req.params.id]);
  if (!it) { res.status(404).render('404', { title: 'Tidak ditemukan' }); return null; }
  if (!isAdmin(req)) {
    const mine = it.created_by === req.session.user.id;
    if (it.verifikasi !== 'disetujui' && !mine) { res.status(403).render('403', { title: 'Akses ditolak' }); return null; }
    if (editing && (!mine || it.verifikasi === 'disetujui')) {
      req.flash('error', 'Hanya usulan Anda yang belum disetujui yang bisa diubah atau dihapus.');
      res.redirect('/items'); return null;
    }
  }
  return it;
}

async function validate(req, id = 0) {
  const b = req.body;
  const t = (k) => (b[k] || '').trim();
  const admin = isAdmin(req);
  const d = { nama: t('nama'), category_id: b.category_id, unit_id: b.unit_id, merek: t('merek'), harga_satuan: t('harga_satuan').replace(/[.\s]/g, ''), keterangan: t('keterangan') };
  const errors = [];
  if (d.nama.length < 3) errors.push('Nama barang wajib diisi (minimal 3 karakter).');
  else if (d.nama.length > 150) errors.push('Nama barang maksimal 150 karakter.');
  if (!d.category_id || !(await db.query('SELECT id FROM categories WHERE id=?', [d.category_id]))[0].length) errors.push('Kategori wajib dipilih.');
  if (!d.unit_id || !(await db.query('SELECT id FROM units WHERE id=?', [d.unit_id]))[0].length) errors.push('Satuan wajib dipilih.');
  if (d.merek.length > 100) errors.push('Merek maksimal 100 karakter.');
  if (d.harga_satuan && (!/^\d+$/.test(d.harga_satuan) || +d.harga_satuan > 100000000000)) errors.push('Harga satuan harus berupa angka (rupiah).');
  if (d.keterangan.length > 1000) errors.push('Keterangan maksimal 1000 karakter.');
  if (admin) {
    Object.assign(d, { kode_barang: t('kode_barang'), stok: t('stok'), stok_minimum: t('stok_minimum'), verifikasi: b.verifikasi, catatan_admin: t('catatan_admin') });
    if (d.kode_barang.length > 50) errors.push('Kode barang maksimal 50 karakter.');
    else if (d.kode_barang && (await db.query('SELECT id FROM items WHERE kode_barang=? AND id<>?', [d.kode_barang, id]))[0].length) errors.push('Kode barang sudah dipakai.');
    if (!/^\d+$/.test(d.stok) || +d.stok > 1000000) errors.push('Stok harus berupa angka 0 atau lebih.');
    if (!/^\d+$/.test(d.stok_minimum) || +d.stok_minimum > 1000000) errors.push('Stok minimum harus berupa angka 0 atau lebih.');
    if (!VERIF.includes(d.verifikasi)) errors.push('Status verifikasi tidak valid.');
    if (d.catatan_admin.length > 255) errors.push('Catatan maksimal 255 karakter.');
  }
  return { d, errors };
}

router.get('/', async (req, res) => {
  const f = filters(req);
  const [[{ n }]] = await db.query(`SELECT COUNT(*) AS n ${FROM} WHERE ${f.where}`, f.params);
  const pg = paginate(req.query, n, PER_PAGE);
  const [rows] = await db.query(
    `SELECT i.*, c.nama AS kategori, u.nama AS satuan, u.singkatan, us.name AS pengusul ${FROM} WHERE ${f.where}
      ORDER BY FIELD(i.verifikasi,'menunggu','ditolak','disetujui'), i.kode_barang LIMIT ? OFFSET ?`, [...f.params, pg.perPage, pg.offset]);
  res.render('items/index', { title: 'Pengelolaan Barang', rows, pg, f, ...(await lookups()) });
});

router.get('/export.csv', requireAdmin, async (req, res) => {
  const f = filters(req);
  const [rows] = await db.query(`SELECT i.*, c.nama AS kategori, u.nama AS satuan ${FROM} WHERE ${f.where} ORDER BY i.kode_barang`, f.params);
  sendCsv(res, `barang-tkiti-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Kode', 'Nama', 'Kategori', 'Satuan', 'Stok', 'Stok Minimum', 'Harga Satuan', 'Merek', 'Verifikasi', 'Keterangan'],
    rows.map((r) => [r.kode_barang, r.nama, r.kategori, r.satuan, r.stok, r.stok_minimum, r.harga_satuan, r.merek, r.verifikasi, r.keterangan]));
});

router.get('/new', async (req, res) =>
  res.render('items/form', { title: isAdmin(req) ? 'Tambah Barang' : 'Usulkan Barang', item: { stok: 0, stok_minimum: 0, verifikasi: 'disetujui' }, errors: [], isNew: true, ...(await lookups()) }));

router.post('/', async (req, res) => {
  const { d, errors } = await validate(req);
  if (errors.length) return res.status(422).render('items/form', { title: isAdmin(req) ? 'Tambah Barang' : 'Usulkan Barang', item: d, errors, isNew: true, ...(await lookups()) });
  const me = req.session.user;
  const admin = isAdmin(req);
  const tmp = (admin && d.kode_barang) || 'TMP-' + crypto.randomBytes(6).toString('hex');
  const [r] = await db.query(
    `INSERT INTO items (kode_barang,nama,category_id,unit_id,stok,stok_minimum,harga_satuan,merek,keterangan,verifikasi,catatan_admin,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [tmp, d.nama, d.category_id, d.unit_id, admin ? d.stok : 0, admin ? d.stok_minimum : 0, d.harga_satuan || null, d.merek || null, d.keterangan || null,
      admin ? d.verifikasi : 'menunggu', admin ? d.catatan_admin || null : null, me.id, todayStr()]);
  if (tmp.startsWith('TMP-')) await db.query("UPDATE items SET kode_barang=CONCAT('BRG-', LPAD(id, 4, '0')) WHERE id=?", [r.insertId]);
  req.flash('success', admin ? 'Barang berhasil ditambahkan.' : 'Usulan barang terkirim. Admin akan memverifikasinya.');
  res.redirect('/items');
});

router.get('/:id', async (req, res) => {
  const it = await load(req, res);
  if (!it) return;
  if (!isAdmin(req) && it.created_by !== req.session.user.id) it.pengusul = null; // nama pengusul hanya untuk admin / pemilik
  await ensureLogsTable();
  const [logs] = await db.query(
    `SELECT l.*, u.name AS user_name FROM stock_logs l LEFT JOIN users u ON u.id=l.user_id
      WHERE l.item_id=? ORDER BY l.id DESC LIMIT 15`, [it.id]);
  res.render('items/show', { title: it.nama, it, logs });
});

router.get('/:id/edit', async (req, res) => {
  const it = await load(req, res, { editing: true });
  if (!it) return;
  res.render('items/form', { title: 'Edit Barang', item: it, errors: [], isNew: false, ...(await lookups()) });
});

router.put('/:id', async (req, res) => {
  const old = await load(req, res, { editing: true });
  if (!old) return;
  const { d, errors } = await validate(req, old.id);
  if (errors.length) return res.status(422).render('items/form', { title: 'Edit Barang', item: { ...old, ...d }, errors, isNew: false, ...(await lookups()) });
  if (isAdmin(req)) {
    await db.query(
      `UPDATE items SET kode_barang=COALESCE(NULLIF(?,''), kode_barang),nama=?,category_id=?,unit_id=?,stok=?,stok_minimum=?,harga_satuan=?,merek=?,keterangan=?,verifikasi=?,catatan_admin=? WHERE id=?`,
      [d.kode_barang, d.nama, d.category_id, d.unit_id, d.stok, d.stok_minimum, d.harga_satuan || null, d.merek || null, d.keterangan || null, d.verifikasi, d.catatan_admin || null, old.id]);
  } else { // mengubah usulan yang ditolak = mengajukan ulang
    await db.query("UPDATE items SET nama=?,category_id=?,unit_id=?,harga_satuan=?,merek=?,keterangan=?,verifikasi='menunggu',catatan_admin=NULL WHERE id=?",
      [d.nama, d.category_id, d.unit_id, d.harga_satuan || null, d.merek || null, d.keterangan || null, old.id]);
  }
  req.flash('success', 'Data barang berhasil diperbarui.');
  res.redirect('/items/' + old.id);
});

// Verifikasi usulan (admin): menunggu -> disetujui / ditolak
router.patch('/:id/verifikasi', requireAdmin, async (req, res) => {
  const [[it]] = await db.query('SELECT * FROM items WHERE id=?', [req.params.id]);
  const next = req.body.verifikasi;
  if (!it || it.verifikasi !== 'menunggu' || !['disetujui', 'ditolak'].includes(next)) { req.flash('error', 'Perubahan status tidak valid.'); return res.redirect('/items'); }
  const catatan = (req.body.catatan || '').trim().slice(0, 255);
  if (next === 'ditolak' && !catatan) { req.flash('error', 'Isi alasan penolakan pada kolom catatan.'); return res.redirect('/items/' + it.id); }
  const stokAwal = /^\d+$/.test(req.body.stok || '') ? +req.body.stok : 0;
  await db.query("UPDATE items SET verifikasi=?, catatan_admin=NULLIF(?,''), stok=IF(?='disetujui', ?, stok) WHERE id=?", [next, catatan, next, stokAwal, it.id]);
  req.flash('success', next === 'disetujui' ? 'Usulan disetujui dan masuk ke daftar barang.' : 'Usulan ditolak.');
  res.redirect('/items/' + it.id);
});

// Penyesuaian stok (admin): + menambah, - mengurangi
router.patch('/:id/stok', requireAdmin, async (req, res) => {
  const [[it]] = await db.query("SELECT * FROM items WHERE id=? AND verifikasi='disetujui'", [req.params.id]);
  const delta = String(req.body.jumlah || '').trim();
  const back = req.body.back === 'list' ? '/items' : `/items/${req.params.id}`;
  if (!it) { req.flash('error', 'Barang tidak ditemukan.'); return res.redirect('/items'); }
  if (!/^-?\d+$/.test(delta) || Math.abs(+delta) > 1000000 || +delta === 0) { req.flash('error', 'Masukkan angka penyesuaian, contoh 10 atau -3.'); return res.redirect(back); }
  const d = +delta;
  if (it.stok + d < 0) { req.flash('error', `Stok tidak cukup. Stok saat ini ${it.stok}.`); return res.redirect(back); }
  const after = it.stok + d;
  const catatan = (req.body.catatan || '').trim().slice(0, 255) || null;
  await ensureLogsTable();
  await db.query('UPDATE items SET stok = ? WHERE id=?', [after, it.id]);
  await db.query('INSERT INTO stock_logs (item_id,user_id,delta,stok_sebelum,stok_sesudah,catatan) VALUES (?,?,?,?,?,?)',
    [it.id, req.session.user.id, d, it.stok, after, catatan]);
  req.flash('success', `Stok ${it.nama} diperbarui (${d > 0 ? '+' : ''}${d} → ${after} unit).`);
  res.redirect(back);
});

router.delete('/:id', async (req, res) => {
  const it = await load(req, res, { editing: true });
  if (!it) return;
  await db.query('DELETE FROM items WHERE id=?', [it.id]);
  req.flash('success', isAdmin(req) ? 'Barang berhasil dihapus.' : 'Usulan dibatalkan.');
  res.redirect('/items');
});

module.exports = router;

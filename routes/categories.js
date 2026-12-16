// Modul: Kategori Barang. Admin: CRUD penuh. User: hanya melihat daftar (read).
const router = require('express').Router();
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { paginate } = require('../lib/helpers');

const PER_PAGE = 10;

function validate(b) {
  const d = { nama: (b.nama || '').trim(), keterangan: (b.keterangan || '').trim() };
  const errors = [];
  if (!d.nama) errors.push('Nama kategori wajib diisi.');
  else if (d.nama.length > 100) errors.push('Nama kategori maksimal 100 karakter.');
  if (d.keterangan.length > 255) errors.push('Keterangan maksimal 255 karakter.');
  return { d, errors };
}
const dup = async (nama, id = 0) => (await db.query('SELECT id FROM categories WHERE nama=? AND id<>?', [nama, id]))[0].length > 0;

router.get('/', async (req, res) => {
  const { q = '' } = req.query;
  const params = [];
  let where = '1=1';
  if (q) { where += ' AND (c.nama LIKE ? OR c.keterangan LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }
  const [[{ n }]] = await db.query(`SELECT COUNT(*) AS n FROM categories c WHERE ${where}`, params);
  const pg = paginate(req.query, n, PER_PAGE);
  const [rows] = await db.query(
    `SELECT c.*, COUNT(i.id) AS jumlah FROM categories c LEFT JOIN items i ON i.category_id=c.id AND i.verifikasi='disetujui'
      WHERE ${where} GROUP BY c.id ORDER BY c.nama LIMIT ? OFFSET ?`, [...params, pg.perPage, pg.offset]);
  res.render('categories/index', { title: 'Kategori Barang', rows, pg, q });
});

router.get('/new', requireAdmin, (req, res) => res.render('categories/form', { title: 'Tambah Kategori', item: {}, errors: [] }));

router.post('/', requireAdmin, async (req, res) => {
  const { d, errors } = validate(req.body);
  if (!errors.length && (await dup(d.nama))) errors.push('Nama kategori sudah ada.');
  if (errors.length) return res.status(422).render('categories/form', { title: 'Tambah Kategori', item: d, errors });
  await db.query('INSERT INTO categories (nama,keterangan) VALUES (?,?)', [d.nama, d.keterangan || null]);
  req.flash('success', 'Kategori berhasil ditambahkan.');
  res.redirect('/categories');
});

router.get('/:id/edit', requireAdmin, async (req, res) => {
  const [[item]] = await db.query('SELECT * FROM categories WHERE id=?', [req.params.id]);
  if (!item) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  res.render('categories/form', { title: 'Edit Kategori', item, errors: [] });
});

router.put('/:id', requireAdmin, async (req, res) => {
  const [[old]] = await db.query('SELECT id FROM categories WHERE id=?', [req.params.id]);
  if (!old) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  const { d, errors } = validate(req.body);
  if (!errors.length && (await dup(d.nama, old.id))) errors.push('Nama kategori sudah ada.');
  if (errors.length) return res.status(422).render('categories/form', { title: 'Edit Kategori', item: { ...d, id: old.id }, errors });
  await db.query('UPDATE categories SET nama=?, keterangan=? WHERE id=?', [d.nama, d.keterangan || null, old.id]);
  req.flash('success', 'Kategori berhasil diperbarui.');
  res.redirect('/categories');
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM items WHERE category_id=?', [req.params.id]);
  if (n > 0) req.flash('error', `Kategori masih dipakai oleh ${n} barang. Pindahkan barangnya terlebih dahulu.`);
  else { await db.query('DELETE FROM categories WHERE id=?', [req.params.id]); req.flash('success', 'Kategori berhasil dihapus.'); }
  res.redirect('/categories');
});

module.exports = router;

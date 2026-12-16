// Modul: Satuan Barang. Admin: CRUD penuh. User: hanya melihat daftar (read).
const router = require('express').Router();
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { paginate } = require('../lib/helpers');

const PER_PAGE = 10;

async function validate(b, id = 0) {
  const d = { nama: (b.nama || '').trim(), singkatan: (b.singkatan || '').trim(), keterangan: (b.keterangan || '').trim() };
  const errors = [];
  if (!d.nama) errors.push('Nama satuan wajib diisi.');
  else if (d.nama.length > 50) errors.push('Nama satuan maksimal 50 karakter.');
  else if ((await db.query('SELECT id FROM units WHERE nama=? AND id<>?', [d.nama, id]))[0].length) errors.push('Nama satuan sudah ada.');
  if (!d.singkatan) errors.push('Singkatan wajib diisi.');
  else if (d.singkatan.length > 20) errors.push('Singkatan maksimal 20 karakter.');
  else if ((await db.query('SELECT id FROM units WHERE singkatan=? AND id<>?', [d.singkatan, id]))[0].length) errors.push('Singkatan sudah dipakai satuan lain.');
  if (d.keterangan.length > 255) errors.push('Keterangan maksimal 255 karakter.');
  return { d, errors };
}

router.get('/', async (req, res) => {
  const { q = '' } = req.query;
  const params = [];
  let where = '1=1';
  if (q) { where += ' AND (u.nama LIKE ? OR u.singkatan LIKE ? OR u.keterangan LIKE ?)'; params.push(...Array(3).fill(`%${q}%`)); }
  const [[{ n }]] = await db.query(`SELECT COUNT(*) AS n FROM units u WHERE ${where}`, params);
  const pg = paginate(req.query, n, PER_PAGE);
  const [rows] = await db.query(
    `SELECT u.*, COUNT(i.id) AS jumlah FROM units u LEFT JOIN items i ON i.unit_id=u.id AND i.verifikasi='disetujui'
      WHERE ${where} GROUP BY u.id ORDER BY u.nama LIMIT ? OFFSET ?`, [...params, pg.perPage, pg.offset]);
  res.render('units/index', { title: 'Satuan Barang', rows, pg, q });
});

router.get('/new', requireAdmin, (req, res) => res.render('units/form', { title: 'Tambah Satuan', item: {}, errors: [] }));

router.post('/', requireAdmin, async (req, res) => {
  const { d, errors } = await validate(req.body);
  if (errors.length) return res.status(422).render('units/form', { title: 'Tambah Satuan', item: d, errors });
  await db.query('INSERT INTO units (nama,singkatan,keterangan) VALUES (?,?,?)', [d.nama, d.singkatan, d.keterangan || null]);
  req.flash('success', 'Satuan berhasil ditambahkan.');
  res.redirect('/units');
});

router.get('/:id/edit', requireAdmin, async (req, res) => {
  const [[item]] = await db.query('SELECT * FROM units WHERE id=?', [req.params.id]);
  if (!item) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  res.render('units/form', { title: 'Edit Satuan', item, errors: [] });
});

router.put('/:id', requireAdmin, async (req, res) => {
  const [[old]] = await db.query('SELECT id FROM units WHERE id=?', [req.params.id]);
  if (!old) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  const { d, errors } = await validate(req.body, old.id);
  if (errors.length) return res.status(422).render('units/form', { title: 'Edit Satuan', item: { ...d, id: old.id }, errors });
  await db.query('UPDATE units SET nama=?, singkatan=?, keterangan=? WHERE id=?', [d.nama, d.singkatan, d.keterangan || null, old.id]);
  req.flash('success', 'Satuan berhasil diperbarui.');
  res.redirect('/units');
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM items WHERE unit_id=?', [req.params.id]);
  if (n > 0) req.flash('error', `Satuan masih dipakai oleh ${n} barang. Ganti satuan barangnya terlebih dahulu.`);
  else { await db.query('DELETE FROM units WHERE id=?', [req.params.id]); req.flash('success', 'Satuan berhasil dihapus.'); }
  res.redirect('/units');
});

module.exports = router;

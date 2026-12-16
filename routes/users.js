// Manajemen User (khusus admin): CRUD akun
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { paginate } = require('../lib/helpers');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PER_PAGE = 10;

async function validate(b, id = 0) {
  const d = { name: (b.name || '').trim(), email: (b.email || '').trim().toLowerCase(), role: b.role };
  const password = String(b.password || '');
  const errors = [];
  if (d.name.length < 3 || d.name.length > 100) errors.push('Nama wajib diisi (3-100 karakter).');
  if (!EMAIL_RE.test(d.email) || d.email.length > 150) errors.push('Format email tidak valid.');
  else if ((await db.query('SELECT id FROM users WHERE email=? AND id<>?', [d.email, id]))[0].length) errors.push('Email sudah dipakai akun lain.');
  if (!['admin', 'user'].includes(d.role)) errors.push('Peran tidak valid.');
  if (!id || password) { // wajib saat membuat akun; saat edit hanya bila ingin mengganti
    if (password.length < 6) errors.push('Password minimal 6 karakter.');
    else if (password.length > 72) errors.push('Password maksimal 72 karakter.');
    else if (password !== String(b.password2 || '')) errors.push('Konfirmasi password tidak cocok.');
  }
  return { d, password, errors };
}

const adminCount = async () => (await db.query("SELECT COUNT(*) AS n FROM users WHERE role='admin'"))[0][0].n;

router.get('/', async (req, res) => {
  const { q = '', role = '' } = req.query;
  const params = [];
  let where = '1=1';
  if (q) { where += ' AND (u.name LIKE ? OR u.email LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }
  if (['admin', 'user'].includes(role)) { where += ' AND u.role = ?'; params.push(role); }
  const [[{ n }]] = await db.query(`SELECT COUNT(*) AS n FROM users u WHERE ${where}`, params);
  const pg = paginate(req.query, n, PER_PAGE);
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.created_at,
        (SELECT COUNT(*) FROM items i WHERE i.created_by=u.id) AS jumlah_laporan
       FROM users u WHERE ${where} ORDER BY u.role, u.name LIMIT ? OFFSET ?`, [...params, pg.perPage, pg.offset]);
  res.render('users/index', { title: 'Manajemen User', rows, pg, q, role });
});

router.get('/new', (req, res) => res.render('users/form', { title: 'Tambah User', item: { role: 'user' }, errors: [] }));

router.post('/', async (req, res) => {
  const { d, password, errors } = await validate(req.body);
  if (errors.length) return res.status(422).render('users/form', { title: 'Tambah User', item: d, errors });
  await db.query('INSERT INTO users (name,email,role,password) VALUES (?,?,?,?)',
    [d.name, d.email, d.role, await bcrypt.hash(password, 10)]);
  req.flash('success', 'Akun berhasil dibuat.');
  res.redirect('/users');
});

router.get('/:id/edit', async (req, res) => {
  const [[item]] = await db.query('SELECT id,name,email,role FROM users WHERE id=?', [req.params.id]);
  if (!item) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  res.render('users/form', { title: 'Edit User', item, errors: [] });
});

router.put('/:id', async (req, res) => {
  const [[old]] = await db.query('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!old) return res.status(404).render('404', { title: 'Tidak ditemukan' });
  const { d, password, errors } = await validate(req.body, old.id);
  if (old.role === 'admin' && d.role !== 'admin' && (await adminCount()) <= 1) errors.push('Tidak bisa menurunkan peran admin terakhir.');
  if (errors.length) return res.status(422).render('users/form', { title: 'Edit User', item: { ...d, id: old.id }, errors });
  if (password) {
    await db.query('UPDATE users SET name=?,email=?,role=?,password=? WHERE id=?', [d.name, d.email, d.role, await bcrypt.hash(password, 10), old.id]);
  } else {
    await db.query('UPDATE users SET name=?,email=?,role=? WHERE id=?', [d.name, d.email, d.role, old.id]);
  }
  req.flash('success', 'Akun berhasil diperbarui.');
  res.redirect('/users');
});

router.delete('/:id', async (req, res) => {
  const [[old]] = await db.query('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!old) return res.redirect('/users');
  if (old.id === req.session.user.id) { req.flash('error', 'Anda tidak bisa menghapus akun yang sedang dipakai.'); return res.redirect('/users'); }
  if (old.role === 'admin' && (await adminCount()) <= 1) { req.flash('error', 'Admin terakhir tidak bisa dihapus.'); return res.redirect('/users'); }
  await db.query('DELETE FROM users WHERE id=?', [old.id]);
  req.flash('success', 'Akun berhasil dihapus.');
  res.redirect('/users');
});

module.exports = router;

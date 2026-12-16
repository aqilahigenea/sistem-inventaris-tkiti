const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');

router.get('/', async (req, res) => {
  const [[u]] = await db.query('SELECT id, name, email, role, created_at FROM users WHERE id=?', [req.session.user.id]);
  res.render('profile', { title: 'Profil Saya', profile: u, errors: [] });
});

router.post('/password', async (req, res) => {
  const { current_password = '', password = '', password2 = '' } = req.body;
  const [[u]] = await db.query('SELECT * FROM users WHERE id=?', [req.session.user.id]);
  const errors = [];
  if (!u || !(await bcrypt.compare(String(current_password), u.password))) {
    errors.push('Password saat ini tidak sesuai.');
  }
  if (String(password).length < 6) errors.push('Password baru minimal 6 karakter.');
  else if (String(password).length > 72) errors.push('Password baru maksimal 72 karakter.');
  if (String(password) !== String(password2)) errors.push('Konfirmasi password baru tidak cocok.');

  if (errors.length) {
    return res.status(422).render('profile', { title: 'Profil Saya', profile: u, errors });
  }
  await db.query('UPDATE users SET password=? WHERE id=?', [await bcrypt.hash(String(password), 10), u.id]);
  req.flash('success', 'Password berhasil diperbarui.');
  res.redirect('/profile');
});

module.exports = router;
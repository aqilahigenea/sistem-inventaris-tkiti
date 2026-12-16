const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { rateLimit } = require('../middleware/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login', { title: 'Masuk', error: null, email: '' });
});

router.post('/login', rateLimit('login', 20), async (req, res) => {
  const { email = '', password = '' } = req.body;
  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [String(email).trim().toLowerCase()]);
  const u = rows[0];
  // bcrypt.compare membandingkan password input dengan hash di database
  if (!u || !(await bcrypt.compare(String(password), u.password))) {
    return res.status(401).render('login', { title: 'Masuk', error: 'Email atau password salah.', email });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).send('Gagal membuat sesi');
    req.session.user = { id: u.id, name: u.name, role: u.role };
    res.redirect('/');
  });
});

// Registrasi mandiri: akun baru SELALU berperan "user" (admin hanya dibuat oleh admin)
router.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('register', { title: 'Daftar', errors: [], item: {} });
});

router.post('/register', rateLimit('register', 10), async (req, res) => {
  const b = req.body;
  const item = { name: (b.name || '').trim(), email: (b.email || '').trim().toLowerCase() };
  const password = String(b.password || '');
  const errors = [];
  if (item.name.length < 3 || item.name.length > 100) errors.push('Nama lengkap wajib diisi (3-100 karakter).');
  if (!EMAIL_RE.test(item.email) || item.email.length > 150) errors.push('Format email tidak valid.');
  else if ((await db.query('SELECT id FROM users WHERE email=?', [item.email]))[0].length) errors.push('Email sudah terdaftar.');
  if (password.length < 6) errors.push('Password minimal 6 karakter.');
  if (password.length > 72) errors.push('Password maksimal 72 karakter.');
  if (password !== String(b.password2 || '')) errors.push('Konfirmasi password tidak cocok.');
  if (errors.length) return res.status(422).render('register', { title: 'Daftar', errors, item });

  await db.query('INSERT INTO users (name,email,role,password) VALUES (?,?,?,?)',
    [item.name, item.email, 'user', await bcrypt.hash(password, 10)]);
  req.flash('success', 'Akun berhasil dibuat. Silakan masuk.');
  res.redirect('/login');
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;

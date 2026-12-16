require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const methodOverride = require('method-override');
const { requireLogin, requireAdmin, verifyCsrf } = require('./middleware/auth');
const h = require('./lib/helpers');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', 1); // aktifkan bila di belakang Nginx/reverse proxy

// File statis (CSS, JS, logo, foto upload, Chart.js lokal) - tanpa sesi
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/vendor/chart', express.static(path.join(__dirname, 'node_modules/chart.js/dist')));

app.use(express.urlencoded({ extended: false }));
app.use(methodOverride('_method')); // form HTML hanya GET/POST, ?_method=PUT/DELETE/PATCH dipetakan di sini
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.TRUST_PROXY ? 'auto' : false, maxAge: 2 * 60 * 60 * 1000 },
}));

// Variabel global untuk view, flash message, dan CSRF
app.use((req, res, next) => {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  if (!verifyCsrf(req)) return res.status(403).send('Token CSRF tidak valid. Muat ulang halaman.');
  req.flash = (type, msg) => { req.session.flash = { type, msg }; };
  res.locals.csrf = req.session.csrf;
  res.locals.user = req.session.user || null;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  res.locals.path = req.path;
  res.locals.title = 'Inventaris TI';
  res.locals.pendingCount = 0;
  res.locals.showDemo = process.env.SHOW_DEMO !== 'false';
  res.locals.fmt = h.fmtDate;
  res.locals.icon = h.icon;
  res.locals.categoryIcon = h.categoryIcon;
  res.locals.initials = h.initials;
  res.locals.rupiah = h.rupiah;
  res.locals.stokInfo = h.stokInfo;
  res.locals.qs = (o) => h.buildQs(req.query, o);
  next();
});

app.use('/', require('./routes/auth'));
app.use(requireLogin); // semua route di bawah ini wajib login
app.use('/', require('./routes/dashboard'));
app.use('/items', require('./routes/items'));
app.use('/categories', require('./routes/categories'));
app.use('/units', require('./routes/units'));
app.use('/users', requireAdmin, require('./routes/users'));
app.use('/profile', require('./routes/profile'));

app.use((req, res) => res.status(404).render('404', { title: 'Tidak ditemukan' }));
app.use((err, req, res, next) => {
  console.error(err);
  if (!req.session?.user) return res.status(500).send('Terjadi kesalahan server.');
  res.status(500).render('500', { title: 'Kesalahan server', message: err.message });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Berjalan di http://localhost:${port}`));

// Penjaga akses: harus login, khusus admin, verifikasi CSRF, dan pembatas percobaan login
const crypto = require('crypto');
const db = require('../db');

// Cek login + sinkronkan data user dari database (akun dihapus / peran diubah langsung berlaku)
exports.requireLogin = async (req, res, next) => {
  if (!req.session.user) return res.redirect('/login');
  const [[u]] = await db.query('SELECT id, name, role FROM users WHERE id=?', [req.session.user.id]);
  if (!u) return req.session.destroy(() => res.redirect('/login'));
  req.session.user = { id: u.id, name: u.name, role: u.role };
  res.locals.user = req.session.user;
  if (u.role === 'admin') {
    const [[p]] = await db.query("SELECT COUNT(*) AS n FROM items WHERE verifikasi='menunggu'");
    res.locals.pendingCount = p.n;
  }
  next();
};

exports.requireAdmin = (req, res, next) => {
  if (req.session.user.role !== 'admin') return res.status(403).render('403', { title: 'Akses ditolak' });
  next();
};

// CSRF: token acak per sesi, dibandingkan dengan timingSafeEqual.
const sameToken = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length &&
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

exports.verifyCsrf = (req) => {
  if (['GET', 'HEAD'].includes(req.method)) return true;
  return sameToken(req.body?._csrf, req.session.csrf);
};

// Pembatas percobaan (in-memory): maks 10 percobaan / 15 menit per IP untuk satu "kunci"
const hits = new Map();
exports.rateLimit = (key, max = 10, windowMs = 15 * 60 * 1000) => (req, res, next) => {
  const id = key + ':' + req.ip;
  const now = Date.now();
  const rec = (hits.get(id) || []).filter((t) => now - t < windowMs);
  if (rec.length >= max) {
    return res.status(429).render('429', { title: 'Terlalu banyak percobaan' });
  }
  rec.push(now);
  hits.set(id, rec);
  next();
};

const router = require('express').Router();
const db = require('../db');

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

router.get('/', async (req, res) => {
  const u = req.session.user;
  const admin = u.role === 'admin';
  const OK = "i.verifikasi='disetujui'";

  const [[s]] = await db.query(`SELECT COUNT(*) AS jenis, COALESCE(SUM(i.stok),0) AS total_stok,
      COALESCE(SUM(i.stok > 0 AND i.stok <= i.stok_minimum),0) AS menipis, COALESCE(SUM(i.stok <= 0),0) AS habis FROM items i WHERE ${OK}`);
  const [[usul]] = await db.query(
    `SELECT COUNT(*) AS n FROM items i WHERE i.verifikasi='menunggu'${admin ? '' : ' AND i.created_by = ?'}`, admin ? [] : [u.id]);

  const [lowStock] = await db.query(
    `SELECT i.id, i.nama, i.kode_barang, i.stok, i.stok_minimum, un.singkatan FROM items i JOIN units un ON un.id=i.unit_id
      WHERE ${OK} AND i.stok <= i.stok_minimum ORDER BY (i.stok - i.stok_minimum), i.nama LIMIT 7`);
  const [proposals] = await db.query(
    `SELECT i.id, i.nama, i.verifikasi, i.created_at, c.nama AS kategori, us.name AS pengusul
       FROM items i JOIN categories c ON c.id=i.category_id LEFT JOIN users us ON us.id=i.created_by
      WHERE i.verifikasi <> 'disetujui' ${admin ? '' : 'AND i.created_by = ?'} ORDER BY FIELD(i.verifikasi,'menunggu','ditolak'), i.id DESC LIMIT 6`, admin ? [] : [u.id]);

  const [perKategori] = await db.query(
    `SELECT c.nama, COUNT(i.id) AS jumlah FROM categories c LEFT JOIN items i ON i.category_id=c.id AND ${OK} GROUP BY c.id ORDER BY jumlah DESC, c.nama`);
  const [perSatuan] = await db.query(
    `SELECT un.nama, COUNT(i.id) AS jumlah FROM units un LEFT JOIN items i ON i.unit_id=un.id AND ${OK} GROUP BY un.id HAVING jumlah > 0 ORDER BY jumlah DESC, un.nama LIMIT 7`);
  const [perBulan] = await db.query(
    `SELECT DATE_FORMAT(i.created_at,'%Y-%m') AS ym, COUNT(*) AS jumlah FROM items i
      WHERE ${OK} AND i.created_at >= DATE_SUB(DATE_FORMAT(CURDATE(),'%Y-%m-01'), INTERVAL 5 MONTH) GROUP BY ym`);

  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ label: BULAN[d.getMonth()], value: Number(perBulan.find((r) => r.ym === ym)?.jumlah || 0) });
  }
  const aman = s.jenis - Number(s.menipis) - Number(s.habis);
  const charts = {
    kategori: { labels: perKategori.map((r) => r.nama), data: perKategori.map((r) => Number(r.jumlah)) },
    satuan: { labels: perSatuan.map((r) => r.nama), data: perSatuan.map((r) => Number(r.jumlah)) },
    stok: { labels: ['Tersedia', 'Terbatas', 'Kosong'], data: [aman, Number(s.menipis), Number(s.habis)] },
    bulan: { labels: months.map((x) => x.label), data: months.map((x) => x.value) },
  };
  const stats = { jenis: s.jenis, totalStok: Number(s.total_stok), menipis: Number(s.menipis), habis: Number(s.habis), usulan: usul.n };
  res.render('dashboard', { title: 'Dashboard', stats, lowStock, proposals, charts });
});

module.exports = router;
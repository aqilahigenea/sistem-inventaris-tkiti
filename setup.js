// Membuat database, tabel, dan data contoh. Jalankan: npm run setup
// PERINGATAN: tabel lama dihapus & dibuat ulang.
require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const day = (off) => { const d = new Date(Date.now() + off * 86400000 - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };

(async () => {
  const name = process.env.DB_NAME || 'tkiti_barang';
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    allowPublicKeyRetrieval: true,
    multipleStatements: true,
  });

  await c.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4`);
  await c.query(`USE \`${name}\``);
  await c.query(`
    SET FOREIGN_KEY_CHECKS = 0;
    DROP TABLE IF EXISTS stock_logs, items, units, categories, users;
    SET FOREIGN_KEY_CHECKS = 1;

    CREATE TABLE users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      role ENUM('admin','user') NOT NULL DEFAULT 'user',
      password VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    -- Modul: Kategori Barang
    CREATE TABLE categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(100) NOT NULL UNIQUE,
      keterangan VARCHAR(255) NULL
    );
    -- Modul: Satuan Barang
    CREATE TABLE units (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(50) NOT NULL UNIQUE,
      singkatan VARCHAR(20) NOT NULL UNIQUE,
      keterangan VARCHAR(255) NULL
    );
    -- Modul: Pengelolaan Barang (verifikasi: barang usulan user harus disetujui admin)
    CREATE TABLE items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      kode_barang VARCHAR(50) NOT NULL UNIQUE,
      nama VARCHAR(150) NOT NULL,
      category_id INT NOT NULL,
      unit_id INT NOT NULL,
      stok INT NOT NULL DEFAULT 0,
      stok_minimum INT NOT NULL DEFAULT 0,
      harga_satuan BIGINT NULL,
      merek VARCHAR(100) NULL,
      keterangan TEXT NULL,
      verifikasi ENUM('menunggu','disetujui','ditolak') NOT NULL DEFAULT 'disetujui',
      catatan_admin VARCHAR(255) NULL,
      created_by INT NULL,
      created_at DATE NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
      FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
    -- Riwayat mutasi stok (masuk / keluar)
    CREATE TABLE stock_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_id INT NOT NULL,
      user_id INT NULL,
      delta INT NOT NULL,
      stok_sebelum INT NOT NULL,
      stok_sesudah INT NOT NULL,
      catatan VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  // Password disimpan dalam bentuk hash bcrypt, bukan teks asli
  const hash = (p) => bcrypt.hashSync(p, 10);
  await c.query('INSERT INTO users (name,email,role,password) VALUES ?', [[
    ['Administrator', 'admin@tkiti.test', 'admin', hash('admin123')],
    ['Mahasiswa Contoh', 'user@tkiti.test', 'user', hash('user123')],
    ['Rizky Pratama', 'rizky@tkiti.test', 'user', hash('user123')],
    ['Annisa Putri', 'annisa@tkiti.test', 'user', hash('user123')],
  ]]);

  await c.query('INSERT INTO categories (nama,keterangan) VALUES ?', [[
    ['Perangkat Jaringan', 'Switch, access point, router, dan perangkat aktif lainnya.'],
    ['Komputer & Periferal', 'Mouse, keyboard, monitor, webcam, dan aksesori komputer.'],
    ['Kabel & Konektor', 'Kabel LAN, HDMI, konektor RJ45, patch cord.'],
    ['Penyimpanan', 'Flashdisk, SSD, harddisk eksternal.'],
    ['Daya & Pendukung', 'Stop kontak, baterai, dan perlengkapan kelistrikan.'],
    ['Perlengkapan Lab', 'Peralatan praktikum dan perawatan perangkat.'],
    ['Alat Tulis & Kantor', 'Kertas, spidol, dan perlengkapan administrasi lab.'],
  ]]);

  await c.query('INSERT INTO units (nama,singkatan,keterangan) VALUES ?', [[
    ['Unit', 'unit', 'Perangkat utuh yang berdiri sendiri.'],
    ['Pieces', 'pcs', 'Satuan buah / potongan.'],
    ['Set', 'set', 'Satu paket berisi beberapa komponen.'],
    ['Meter', 'm', 'Satuan panjang, untuk kabel eceran.'],
    ['Roll', 'roll', 'Gulungan kabel.'],
    ['Box', 'box', 'Kotak / dus.'],
    ['Pack', 'pack', 'Kemasan berisi banyak buah.'],
    ['Rim', 'rim', 'Satuan kertas (500 lembar).'],
    ['Botol', 'btl', 'Cairan dalam botol.'],
  ]]);

  // [nama, kategori, satuan, stok, stok minimum, harga satuan, merek, keterangan, dibuat (hari lalu)]
  const I = [
    ['Kabel LAN UTP Cat6', 3, 5, 6, 3, 1250000, 'Belden', 'Roll 305 m untuk instalasi jaringan lab.', 150],
    ['Konektor RJ45 Cat6', 3, 6, 2, 3, 185000, 'AMP', 'Satu box berisi 100 buah.', 140],
    ['Patch Cord Cat6 1 m', 3, 2, 40, 15, 25000, 'Ugreen', null, 130],
    ['Patch Cord Cat6 3 m', 3, 2, 8, 10, 45000, 'Ugreen', null, 130],
    ['Kabel HDMI 2 m', 3, 2, 12, 5, 60000, 'Baseus', 'Untuk proyektor dan monitor.', 120],
    ['Switch 8 Port Unmanaged', 1, 1, 5, 2, 280000, 'TP-Link TL-SG108', 'Gigabit, cadangan praktikum.', 110],
    ['Access Point Indoor', 1, 1, 2, 2, 1300000, 'TP-Link EAP225', 'Wi-Fi 5 dual band, PoE.', 100],
    ['Mouse USB', 2, 2, 18, 8, 85000, 'Logitech B100', null, 90],
    ['Keyboard USB', 2, 2, 0, 5, 120000, 'Logitech K120', 'Stok habis, menunggu pengadaan.', 90],
    ['Flashdisk 32 GB', 4, 2, 25, 10, 70000, 'SanDisk', null, 80],
    ['SSD SATA 512 GB', 4, 1, 3, 2, 650000, 'Kingston A400', 'Cadangan penggantian SSD PC lab.', 70],
    ['Harddisk Eksternal 1 TB', 4, 1, 4, 2, 850000, 'WD Elements', null, 60],
    ['Stop Kontak 5 Lubang', 5, 2, 10, 4, 95000, 'Broco', 'Kabel 3 m, dengan saklar.', 55],
    ['Baterai CMOS CR2032', 5, 2, 30, 10, 8000, 'Panasonic', null, 50],
    ['Obeng Set Presisi', 6, 3, 6, 2, 120000, 'Krisbow', '24 in 1.', 45],
    ['Tang Crimping RJ45', 6, 1, 3, 2, 175000, 'Lanberg', null, 40],
    ['LAN Tester', 6, 1, 2, 2, 95000, 'Pro\u2019sKit', 'RJ45 dan RJ11.', 35],
    ['Pasta Thermal', 6, 2, 9, 3, 35000, 'Arctic MX-4', null, 30],
    ['Cairan Pembersih Layar', 6, 9, 7, 3, 28000, null, null, 20],
    ['Kertas HVS A4 80 gsm', 7, 8, 4, 5, 55000, 'Sidu', 'Untuk cetak laporan praktikum.', 12],
    ['Spidol Whiteboard', 7, 6, 12, 4, 60000, 'Snowman', 'Satu box berisi 12 buah.', 5],
  ];
  const ins = I.map(([n, cat, un, st, mn, h, m, k, ago], i) =>
    [`BRG-${String(i + 1).padStart(4, '0')}`, n, cat, un, st, mn, h, m, k, 'disetujui', null, 1, day(-ago)]);
  // Usulan dari user: [nama, kategori, satuan, harga, merek, keterangan, status, catatan, pengusul, hari lalu]
  const U = [
    ['Kabel Konsol RJ45 ke USB', 3, 2, 90000, 'Ugreen', 'Dibutuhkan untuk konfigurasi switch dan router.', 'menunggu', null, 2, 2],
    ['Crimping Tool Cadangan', 6, 1, 175000, 'Lanberg', 'Alat crimping lab sering dipakai bergantian.', 'menunggu', null, 3, 1],
    ['Webcam USB Full HD', 2, 1, 350000, 'Logitech C270', 'Untuk kelas daring.', 'ditolak', 'Belum diperlukan, gunakan webcam laptop.', 4, 14],
  ];
  U.forEach(([n, cat, un, h, m, k, st, cat2, by, ago], i) =>
    ins.push([`BRG-${String(I.length + i + 1).padStart(4, '0')}`, n, cat, un, 0, 0, h, m, k, st, cat2, by, day(-ago)]));
  await c.query(`INSERT INTO items (kode_barang,nama,category_id,unit_id,stok,stok_minimum,harga_satuan,merek,keterangan,verifikasi,catatan_admin,created_by,created_at) VALUES ?`, [ins]);
  await c.query(`INSERT INTO stock_logs (item_id,user_id,delta,stok_sebelum,stok_sesudah,catatan) VALUES ?`, [[
    [1, 1, 6, 0, 6, 'Stok awal pengadaan lab'],
    [3, 1, 40, 0, 40, 'Stok awal praktikum jaringan'],
    [8, 1, 20, 0, 20, 'Pengadaan perangkat komputer'],
    [8, 1, -2, 20, 18, 'Penggantian mouse ruang lab 2'],
    [9, 1, -5, 5, 0, 'Dipakai praktikum & rusak'],
  ]]);

  console.log(`Database "${name}" siap. Jalankan: npm start`);
  await c.end();
})().catch((e) => {
  console.error('Setup gagal:', e.message);
  console.error('Pastikan MySQL menyala dan DB_USER/DB_PASS di file .env sudah benar.');
  process.exit(1);
});

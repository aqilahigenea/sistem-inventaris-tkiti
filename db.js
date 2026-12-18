// Koneksi MySQL (connection pool). dateStrings: tanggal dikembalikan sebagai teks 'YYYY-MM-DD'.
require('dotenv').config();
const mysql = require('mysql2/promise');

module.exports = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'tkiti_barang',
  allowPublicKeyRetrieval: true,
  dateStrings: true,
  connectionLimit: 10,
});

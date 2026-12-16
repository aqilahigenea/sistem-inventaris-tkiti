# Barang TKITI — Versi 2 (3 Modul: Pengelolaan Barang, Satuan Barang, Kategori Barang)
Tugas Besar Magang Laboratorium TKITI. Node.js (Express + EJS) + MySQL.

## Cara menjalankan
1. `npm install`
2. Buka `.env`, sesuaikan `DB_USER` / `DB_PASS`
3. `npm run setup` — membuat database `tkiti_barang`, tabel, dan data contoh (**menghapus tabel lama**)
4. `npm start`, lalu buka http://localhost:3000

## Akun demo
| Peran | Email | Password |
|---|---|---|
| Admin | admin@tkiti.test | admin123 |
| User | user@tkiti.test | user123 |

## Modul & hak akses
| Modul | Admin | User |
|---|---|---|
| **1. Pengelolaan Barang** | CRUD penuh, verifikasi usulan, penyesuaian stok (masuk/keluar), ekspor CSV | Lihat barang · **Create**: usulkan barang baru · **Update/Delete**: ubah/batalkan usulannya sendiri selama belum disetujui (usulan ditolak bisa diedit & diajukan ulang) |
| **2. Satuan Barang** | CRUD penuh | Lihat |
| **3. Kategori Barang** | CRUD penuh | Lihat |

Satuan/kategori yang masih dipakai barang tidak bisa dihapus.

### Alur usulan barang (bahan BPMN / Activity Diagram)
`user mengusulkan → menunggu → admin verifikasi → disetujui (stok awal diisi, masuk daftar barang)` atau `ditolak (dengan alasan) → user edit & ajukan ulang`.

### Tabel (bahan ERD)
`users`, `categories`, `units`, `items` (→ categories, units, users sebagai pengusul).

Status stok otomatis: **Aman** (stok > minimum), **Menipis** (stok ≤ minimum), **Habis** (stok = 0).

## Deployment di Proxmox
Sama seperti versi 1: Node.js + MariaDB + Nginx reverse proxy ke port 3000, jalankan dengan pm2, isi `.env` (`SESSION_SECRET` acak, `SHOW_DEMO=false`, `TRUST_PROXY=1`).

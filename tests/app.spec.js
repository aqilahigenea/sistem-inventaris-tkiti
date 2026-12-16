const { test, expect } = require('@playwright/test');

async function login(page, email, password) {
  await page.goto('/login');
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button:has-text("Masuk")');
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Autentikasi', () => {
  test('Halaman login tampil', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h2')).toContainText('Selamat datang kembali');
  });

  test('Admin login & logout berhasil', async ({ page }) => {
    await login(page, 'admin@tkiti.test', 'admin123');
    await expect(page.locator('.hello h2')).toContainText('Halo');
    await page.click('form[action="/logout"] button');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe.serial('Fitur Admin — Dashboard & Modul', () => {
  let page;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await login(page, 'admin@tkiti.test', 'admin123');
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test('Dashboard tampil beserta grafik', async () => {
    await expect(page.locator('#chKategori')).toBeVisible();
    await expect(page.locator('#chStok')).toBeVisible();
  });

  test('Pengelolaan Barang tampil tanpa filter kategori', async () => {
    await page.goto('/items');
    await expect(page.locator('h2')).toContainText('Pengelolaan Barang');
    await expect(page.locator('select[name="kategori"]')).toHaveCount(0);
  });

  test('Detail Barang & Riwayat Mutasi Stok tampil', async () => {
    await page.goto('/items/1');
    await expect(page.locator('text=Riwayat Mutasi Stok')).toBeVisible();
  });

  test('Satuan Barang tampil', async () => {
    await page.goto('/units');
    await expect(page.locator('h2')).toContainText('Satuan Barang');
  });

  test('Kategori Barang tampil', async () => {
    await page.goto('/categories');
    await expect(page.locator('h2')).toContainText('Kategori Barang');
  });

  test('Manajemen User tampil', async () => {
    await page.goto('/users');
    await expect(page.locator('h2')).toContainText('Manajemen User');
  });

  test('Halaman Profil Saya tampil', async () => {
    await page.goto('/profile');
    await expect(page.locator('h2')).toContainText('Profil Saya');
  });
});

test.describe.serial('Fitur User — Hak Akses & Usulan', () => {
  let page;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await login(page, 'user@tkiti.test', 'user123');
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test('User bisa melihat Dashboard', async () => {
    await expect(page.locator('.hello h2')).toContainText('Halo');
  });

  test('User bisa melihat Pengelolaan Barang', async () => {
    await page.goto('/items');
    await expect(page.locator('h2')).toContainText('Pengelolaan Barang');
  });

  test('User bisa melihat Satuan & Kategori Barang', async () => {
    await page.goto('/units');
    await expect(page.locator('h2')).toContainText('Satuan Barang');
    await page.goto('/categories');
    await expect(page.locator('h2')).toContainText('Kategori Barang');
  });

  test('User bisa membuka form Usulkan Barang', async () => {
    await page.goto('/items/new');
    await expect(page.locator('h2')).toContainText('Usulkan Barang');
  });

  test('User ditolak saat mengakses Manajemen User (403)', async () => {
    const res = await page.goto('/users');
    expect(res.status()).toBe(403);
    await expect(page.locator('text=Akses ditolak')).toBeVisible();
  });
});

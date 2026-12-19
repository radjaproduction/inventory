const { test, expect } = require('@playwright/test');

test('aplikasi terbuka tanpa page error dan elemen utama tampil', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/inventory/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toBeVisible();
  await expect(page.locator('body')).toContainText(/Radja|Inventory|Stok/i);

  await page.waitForTimeout(2_000);
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});

test('asset lokal utama dapat dimuat', async ({ request }) => {
  for (const path of ['/inventory/index.html', '/inventory/manifest.json', '/inventory/service-worker.js', '/inventory/icon-192.png']) {
    const response = await request.get(path);
    expect(response.ok(), `${path}: ${response.status()}`).toBeTruthy();
  }
});

test('validasi stok menolak warna kosong dan placeholder', async ({ page }) => {
  await page.goto('/inventory/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => typeof window._isValidStockColor)).toBe('function');

  const results = await page.evaluate(() => [
    window._isValidStockColor(''),
    window._isValidStockColor('   '),
    window._isValidStockColor('Pilih Warna'),
    window._isValidStockColor('ARMY'),
  ]);
  expect(results).toEqual([false, false, false, true]);
});

test('backup Pesanan dapat memetakan URL gambar dan membaca data gambar', async ({ page }) => {
  await page.goto('/inventory/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => typeof window._rewriteCatalogImageUrls)).toBe('function');

  const result = await page.evaluate(() => {
    const sourceUrl = 'https://old.supabase.co/storage/v1/object/public/gambar-pesanan/folder%20one/image.jpg?token=old';
    const rows = [{ model_id: 7, gambar_url: sourceUrl, gambar_warna: { HITAM: sourceUrl } }];
    const urls = new Map([
      ['folder one/image.jpg', 'https://new.supabase.co/storage/v1/object/public/gambar-pesanan/folder%20one/image.jpg'],
    ]);
    const rewritten = window._rewriteCatalogImageUrls(rows, urls, true);
    const blob = window._dataUrlToBlob('data:image/png;base64,aGVsbG8=', 'image/png');
    return {
      referencedPaths: window._collectPesananImagePaths([
        ...rows,
        { overlay_url: sourceUrl, external_image: 'https://example.com/image.jpg' },
      ]),
      path: window._storagePathFromPublicUrl(sourceUrl),
      mainImage: rewritten[0].gambar_url,
      variantImage: rewritten[0].gambar_warna.HITAM,
      blobType: blob.type,
      blobSize: blob.size,
      safePath: window._isSafePesananImagePath('folder/image.jpg'),
      unsafePath: window._isSafePesananImagePath('../outside.jpg'),
      missingObjectError: window._isMissingStorageObjectError({ message: 'Object not found' }),
      permissionError: window._isMissingStorageObjectError({ statusCode: '403', message: 'Forbidden' }),
    };
  });

  expect(result).toEqual({
    referencedPaths: ['folder one/image.jpg'],
    path: 'folder one/image.jpg',
    mainImage: 'https://new.supabase.co/storage/v1/object/public/gambar-pesanan/folder%20one/image.jpg',
    variantImage: 'https://new.supabase.co/storage/v1/object/public/gambar-pesanan/folder%20one/image.jpg',
    blobType: 'image/png',
    blobSize: 5,
    safePath: true,
    unsafePath: false,
    missingObjectError: true,
    permissionError: false,
  });
});

test('koneksi database uji dan navigasi utama berjalan', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/inventory/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#config-screen')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('#loading-overlay')).toHaveCSS('display', 'none', { timeout: 20_000 });
  await expect(page.locator('#tab-stok')).toBeVisible();

  await page.getByRole('button', { name: 'Input Stok' }).click();
  await expect(page.locator('#tab-input')).toBeVisible();
  await page.locator('#rp-back-toggle').click();
  await expect(page.locator('#tab-stok')).toBeVisible();

  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});

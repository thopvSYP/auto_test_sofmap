import { test, expect, firefox } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config();

const email = process.env.TEST_EMAIL!;
const password = process.env.TEST_PASSWORD!;
const baseURL = process.env.BASE_URL!;

const AUTOMATION_PROFILE = path.join(__dirname, '..', '.firefox-profile');
const AUTH_FILE = path.join(__dirname, '..', 'playwright', '.auth', 'user.json');

/**
 * Thực hiện đăng nhập bằng Firefox persistent context (tái sử dụng logic từ login.spec.ts)
 */
async function performLogin(): Promise<void> {
  console.log('🔐 Chưa đăng nhập, thực hiện đăng nhập...');
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });

  const context = await firefox.launchPersistentContext(AUTOMATION_PROFILE, {
    headless: false,
    viewport: { width: 1280, height: 720 },
    httpCredentials: {
      username: 'ad2\\stguser2024',
      password: '24stguser$',
    },
  });

  const page = context.pages()[0] || await context.newPage();

  try {
    await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Kiểm tra đã login sẵn: hover menu → tìm link ログアウト
    const memberMenuArea = page.locator('xpath=/html/body/header/div[1]/div/div[1]/div[2]');
    await memberMenuArea.waitFor({ state: 'visible', timeout: 10000 });
    await memberMenuArea.hover();
    await page.waitForTimeout(1000);

    const logoutLink = page.getByRole('link', { name: 'ログアウト' }).first();
    if (await logoutLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('✅ Đã đăng nhập sẵn từ session trước!');
      await context.storageState({ path: AUTH_FILE });
      return;
    }

    // Đóng dropdown trước khi login
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    while (true) {
      const memberMenu = page.getByText('会員ログイン').first();
      await memberMenu.waitFor({ state: 'visible', timeout: 10000 });
      await memberMenu.hover();

      const loginLinkBtn = page.getByRole('link', { name: 'ログイン' }).first();
      await loginLinkBtn.waitFor({ state: 'visible' });
      await loginLinkBtn.click();
      await page.waitForLoadState('domcontentloaded');

      const emailInput = page.getByPlaceholder('メールアドレス(ID)');
      await expect(emailInput).toBeVisible();
      await emailInput.fill(email);

      const passwordInput = page.getByPlaceholder('パスワード');
      await expect(passwordInput).toBeVisible();
      await passwordInput.fill(password);

      const loginSubmitButton = page.locator('#btn-login');
      await expect(loginSubmitButton).toBeVisible({ timeout: 10000 });

      const currentUrl = page.url();
      await Promise.all([
        page.waitForURL(url => url.toString() !== currentUrl, { timeout: 10000 }),
        loginSubmitButton.click(),
      ]);

      if (await page.getByText('ソフマップ会員ログインはこちら').isVisible({ timeout: 5000 }).catch(() => false)) {
        const randomWait = Math.floor(Math.random() * 7000) + 3000;
        console.log(`⚠️ Login thất bại, chờ ${randomWait}ms rồi thử lại...`);
        await page.waitForTimeout(randomWait);
        await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
        continue;
      }
      break;
    }

    // Xác nhận login thành công: hover menu → kiểm tra ログアウト
    await page.waitForTimeout(2000);
    await memberMenuArea.hover();
    await page.waitForTimeout(1000);

    const finalLogoutLink = page.getByRole('link', { name: 'ログアウト' }).first();
    await expect(finalLogoutLink).toBeVisible({ timeout: 15000 });

    console.log('✅ Login thành công!');
    await context.storageState({ path: AUTH_FILE });
  } finally {
    await context.close();
  }
}

test('Scenario: Order sản phẩm trên Sofmap', async ({ page }) => {
  test.setTimeout(180_000); // 3 phút cho toàn bộ flow order

  // ===== Bước 1: Truy cập website =====
  console.log('📌 Bước 1: Truy cập website...');
  await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // ===== Bước 2: Kiểm tra trạng thái đăng nhập =====
  console.log('📌 Bước 2: Kiểm tra trạng thái đăng nhập...');
  const memberMenuArea = page.locator('xpath=/html/body/header/div[1]/div/div[1]/div[2]');
  await memberMenuArea.waitFor({ state: 'visible', timeout: 10000 });
  await memberMenuArea.hover();

  await page.waitForTimeout(1000);
  const loginLink = page.locator('xpath=/html/body/header/div[1]/div/div[1]/div[2]/div/div[1]/a');
  const needLogin = await loginLink.isVisible({ timeout: 3000 }).catch(() => false);

  if (needLogin) {
    console.log('⚠️ Phát hiện link đăng nhập → cần login trước khi order.');
    await performLogin();

    await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    console.log('✅ Đã đăng nhập thành công, tiếp tục order.');
  } else {
    console.log('✅ Đã đăng nhập sẵn, tiếp tục order.');
  }

  // Đóng overlay sau khi hover menu
  await page.keyboard.press('Escape');
  await page.locator('div.l-overlay.is-visible')
    .waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});

  // ===== Bước 3: Click vào menu danh mục chính =====
  console.log('📌 Bước 3: Mở menu danh mục...');
  const categoryMenuButton = page.locator('xpath=/html/body/header/div[2]/div[1]/div/div/div');
  await categoryMenuButton.waitFor({ state: 'visible', timeout: 10000 });
  await categoryMenuButton.click({ force: true });
  await page.waitForLoadState('domcontentloaded');

  // ===== Bước 4: Click vào danh mục cấp 1 =====
  console.log('📌 Bước 4: Chọn danh mục cấp 1...');
  const categoryLevel1 = page.locator(
    'xpath=/html/body/header/nav[1]/div/div[2]/div/div/div[1]/div/ul/li[1]/a'
  );
  await categoryLevel1.waitFor({ state: 'visible', timeout: 10000 });
  await categoryLevel1.click();

  // ===== Bước 5: Click vào danh mục cấp 2 =====
  console.log('📌 Bước 5: Chọn danh mục cấp 2...');
  const categoryLevel2 = page.locator(
    'xpath=/html/body/header/nav[1]/div/div[2]/div/div/div[2]/div[2]/ul/li[1]/a'
  );
  await categoryLevel2.waitFor({ state: 'visible', timeout: 10000 });
  await categoryLevel2.click();
  await page.waitForLoadState('domcontentloaded');

  // ===== Bước 6 & 7: Chọn sản phẩm và thêm vào giỏ hàng =====
  // Lưu URL danh sách sản phẩm để quay lại nếu cần thử sản phẩm khác
  const productListUrl = page.url();
  const MAX_PRODUCT_ATTEMPTS = 5;
  let addedToCart = false;

  for (let i = 1; i <= MAX_PRODUCT_ATTEMPTS; i++) {
    console.log(`📌 Bước 6: Chọn sản phẩm thứ ${i}...`);
    // Click vào thẻ <a> cha thay vì <img> (tránh lỗi lazy-load nằm ngoài viewport)
    const productLink = page.locator(
      `xpath=/html/body/div[3]/div/main/div/section/ol/li[${i}]/div[1]/div[1]/a`
    );
    await productLink.scrollIntoViewIfNeeded({ timeout: 15000 });
    await productLink.click();
    await page.waitForLoadState('domcontentloaded');

    console.log('📌 Bước 7: Thêm sản phẩm vào giỏ hàng...');
    const addToCartButton = page.locator(
      'xpath=/html/body/div[3]/main/form/div/section[3]/div/div[1]/a/input[2]'
    );

    // Nếu nút "thêm giỏ hàng" không tồn tại trên trang sản phẩm này, bỏ qua
    const cartButtonVisible = await addToCartButton.isVisible({ timeout: 10000 }).catch(() => false);
    if (!cartButtonVisible) {
      console.log(`⚠️ Sản phẩm ${i} không có nút thêm giỏ hàng, bỏ qua...`);
      await page.goto(productListUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      continue;
    }

    await addToCartButton.click();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(2000);

    // Kiểm tra nếu bị redirect sang trang lỗi
    if (page.url().includes('error.aspx')) {
      const errorText = await page.textContent('body');
      console.log(`⚠️ Sản phẩm ${i} gặp lỗi: ${errorText?.match(/E\d+\s+[^\n。]+/)?.[0] || 'Unknown error'}`);
      console.log('↩️ Quay lại danh sách sản phẩm...');

      await page.goto(productListUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      continue;
    }

    addedToCart = true;
    console.log(`✅ Đã thêm sản phẩm ${i} vào giỏ hàng thành công!`);
    break;
  }

  expect(addedToCart, 'Không tìm được sản phẩm nào có thể đặt hàng').toBeTruthy();

  // ===== Bước 8: Xác nhận giỏ hàng =====
  console.log('📌 Bước 8: Xác nhận giỏ hàng...');
  const cartConfirmButton = page.locator('xpath=/html/body/main/article/div/div/input');
  await cartConfirmButton.waitFor({ state: 'visible', timeout: 15000 });
  await cartConfirmButton.click();
  await page.waitForLoadState('domcontentloaded');

  // ===== Bước 9: Xác nhận đơn hàng =====
  console.log('📌 Bước 9: Xác nhận đơn hàng...');
  const orderConfirmButton = page.locator(
    'xpath=/html/body/main/div[3]/article[1]/div[3]/div/div/div[2]/input'
  );
  await orderConfirmButton.waitFor({ state: 'visible', timeout: 10000 });
  await orderConfirmButton.click();
  await page.waitForLoadState('domcontentloaded');

  // ===== Bước 10: Xác nhận đặt hàng cuối cùng =====
  console.log('📌 Bước 10: Đặt hàng...');
  const placeOrderButton = page.locator('xpath=/html/body/main/article/div[2]/div[3]/input');
  await placeOrderButton.waitFor({ state: 'visible', timeout: 10000 });
  await placeOrderButton.click();
  await page.waitForLoadState('domcontentloaded');

  // ===== Bước 11: Kiểm tra đặt hàng thành công =====
  console.log('📌 Bước 11: Kiểm tra kết quả đặt hàng...');
  const successMessage = page.getByText('ありがとうございました。ご注文手続きが完了しました。');
  await expect(successMessage).toBeVisible({ timeout: 15000 });

  console.log('✅ Đặt hàng thành công! Hiển thị: ありがとうございました。ご注文手続きが完了しました。');
});
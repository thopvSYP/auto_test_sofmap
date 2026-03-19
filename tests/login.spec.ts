import { test, firefox, expect } from '@playwright/test';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

import path from 'path';

// Profile riêng cho automation với Firefox (session được lưu tại đây)
const AUTOMATION_PROFILE = path.join(__dirname, '..', '.firefox-profile');

// File lưu auth state để các test EC tái sử dụng (không cần login lại)
const AUTH_FILE = path.join(__dirname, '..', 'playwright', '.auth', 'user.json');

const email = process.env.TEST_EMAIL!;
const password = process.env.TEST_PASSWORD!;
const baseURL = process.env.BASE_URL!;

test('Scenario: Đăng nhập thành công vào website Sofmap', async () => {
  test.setTimeout(120_000); // 2 phút cho login (có thể cần retry)

  // Đảm bảo thư mục auth tồn tại
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });

  // Mở Firefox với persistent context - cookies/session lưu tại .firefox-profile
  const context = await firefox.launchPersistentContext(AUTOMATION_PROFILE, {
    headless: false,
    viewport: { width: 1280, height: 720 },
    httpCredentials: {
      username: 'ad2\\stguser2024',
      password: '24stguser$'
    },
  });

  const page = context.pages()[0] || await context.newPage();

  try {
    // 1. Truy cập website
    console.log('Navigating to /index.aspx ...');
    await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Kiểm tra nếu đã login sẵn: hover vào member menu để xem có "ログアウト" không
    console.log('Checking if already logged in...');
    const memberMenuArea = page.locator('xpath=/html/body/header/div[1]/div/div[1]/div[2]');
    await memberMenuArea.waitFor({ state: 'visible', timeout: 10000 });
    await memberMenuArea.hover();
    await page.waitForTimeout(1000);

    const logoutLink = page.getByRole('link', { name: 'ログアウト' }).first();
    if (await logoutLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('✅ Đã đăng nhập sẵn từ session trước!');
      await context.storageState({ path: AUTH_FILE });
      console.log('✅ Auth state đã được lưu vào', AUTH_FILE);
      await context.close();
      return;
    }

    // Đóng dropdown trước khi thực hiện login
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    while (true) {
      // 2. Di chuột vào menu "会員ログイン"
      console.log('Hovering over "会員ログイン" ...');
      const memberMenu = page.getByText('会員ログイン').first();
      await memberMenu.waitFor({ state: 'visible', timeout: 10000 });
      await memberMenu.hover();

      // 3. Click vào "ログイン"
      console.log('Clicking "ログイン" ...');
      const loginLink = page.getByRole('link', { name: 'ログイン' }).first();
      await loginLink.waitFor({ state: 'visible' });
      await loginLink.click();

      await page.waitForLoadState('domcontentloaded');

      // 4. Nhập tài khoản
      console.log('Entering email...');
      const emailInput = page.getByPlaceholder('メールアドレス(ID)');
      await expect(emailInput).toBeVisible();
      await emailInput.fill(email);

      // 5. Nhập mật khẩu
      console.log('Entering password...');
      const passwordInput = page.getByPlaceholder('パスワード');
      await expect(passwordInput).toBeVisible();
      await passwordInput.fill(password);

      // 6. Click nút "ログイン"
      console.log('Clicking login button...');
      const loginSubmitButton = page.locator('#btn-login');
      await expect(loginSubmitButton).toBeVisible({ timeout: 10000 });

      const currentUrl = page.url();
      await Promise.all([
        page.waitForURL(url => url.toString() !== currentUrl, { timeout: 10000 }),
        loginSubmitButton.click()
      ]);

      // Kiểm tra lỗi đăng nhập
      console.log('Checking login result...');
      if (await page.getByText('ソフマップ会員ログインはこちら').isVisible({ timeout: 5000 }).catch(() => false)) {
        // Đăng nhập thất bại - đợi thời gian ngẫu nhiên (3-10 giây) rồi reload và thử lại
        const randomWait = Math.floor(Math.random() * 7000) + 3000;
        console.log(`Login failed, waiting ${randomWait}ms before retry...`);
        await page.waitForTimeout(randomWait);
        await page.goto(`${baseURL}/index.aspx`, { waitUntil: 'domcontentloaded' });
        continue;
      }
      break;
    }

    // 7. Xác nhận đăng nhập thành công bằng cách hover menu và kiểm tra "ログアウト"
    console.log('Waiting for login confirmation...');
    await page.waitForTimeout(2000);

    await memberMenuArea.hover();
    await page.waitForTimeout(1000);

    const finalLogoutLink = page.getByRole('link', { name: 'ログアウト' }).first();
    await expect(finalLogoutLink).toBeVisible({ timeout: 15000 });

    console.log('✅ Login successful! Element "ログアウト" (Logout) is visible.');

    // 8. Lưu cookies/session để các test EC tái sử dụng (không cần login lại)
    await context.storageState({ path: AUTH_FILE });
    console.log('✅ Auth state đã được lưu vào', AUTH_FILE);
    console.log('✅ Cookies/session đã được lưu vào Firefox profile!');

  } finally {
    await context.close();
  }
});

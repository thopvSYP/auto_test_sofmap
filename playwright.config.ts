import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

// File auth state được tạo bởi login.spec.ts, dùng lại cho các test EC
const authFile = 'playwright/.auth/user.json';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    trace: 'on-first-retry',
  },

  projects: [
    // Project setup: chạy login.spec.ts với Firefox (browser được cấu hình trong test)
    {
      name: 'setup',
      testMatch: '**/login.spec.ts',
    },

    // EC tests: chạy với Chrome, load auth state từ login (không cần login lại)
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: authFile,
        httpCredentials: {
          username: 'ad2\\stguser2024',
          password: '24stguser$',
        },
      },
      testIgnore: '**/login.spec.ts',
      dependencies: ['setup'],
    },
  ],
});

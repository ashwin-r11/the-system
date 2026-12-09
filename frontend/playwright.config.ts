/** Device projects from the device-compat skill. `python tasks.py e2e` builds first, then runs these.
 * The iPhones run in WebKit (Safari's engine); the laptop runs in Chromium at its real zoom levels. */
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const python = process.platform === 'win32' ? path.join(root, '.venv', 'Scripts', 'python.exe') : path.join(root, '.venv', 'bin', 'python');
const iphone = devices['iPhone 13'];

/** A 2560×1600 laptop panel: browser zoom Z gives a CSS viewport of 2560/Z × 1600/Z at DPR Z. */
const legion = (zoom: number) => ({
  ...devices['Desktop Chrome'],
  viewport: { width: Math.round(2560 / zoom), height: Math.round((1600 - 130) / zoom) },
  deviceScaleFactor: zoom,
});

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: { baseURL: 'http://127.0.0.1:8431', trace: 'retain-on-failure' },
  webServer: {
    command: `"${python}" tests/e2e/server.py`,
    url: 'http://127.0.0.1:8431/healthz',
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'iphone-6s', use: { ...iphone, browserName: 'webkit', viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 }, deviceScaleFactor: 2,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.7 Mobile/15E148 Safari/604.1' } },
    { name: 'iphone-17', use: { ...iphone, browserName: 'webkit', viewport: { width: 402, height: 874 }, screen: { width: 402, height: 874 }, deviceScaleFactor: 3 } },
    { name: 'legion-100', use: legion(1) },
    { name: 'legion-125', use: legion(1.25) },
    { name: 'legion-150', use: legion(1.5) },
    { name: 'legion-200', use: legion(2) },
  ],
});

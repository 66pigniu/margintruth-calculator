import { chromium, defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function resolveChromiumExecutable(): string | undefined {
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) return undefined;
  const envPath = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const cacheBase =
    envPath && envPath !== '0'
      ? envPath
      : process.platform === 'win32'
        ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ms-playwright')
        : path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheBase)) return undefined;
  const dirs = fs
    .readdirSync(cacheBase)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)));
  for (const dir of dirs) {
    const candidates = [
      path.join(cacheBase, dir, 'chrome-win64', 'chrome.exe'),
      path.join(cacheBase, dir, 'chrome-linux', 'chrome'),
      path.join(cacheBase, dir, 'chrome-linux64', 'chrome'),
    ];
    const hit = candidates.find((p) => fs.existsSync(p));
    if (hit) return hit;
  }
  return undefined;
}

const fallbackExecutable = resolveChromiumExecutable();

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    headless: true,
    launchOptions: {
      ...(fallbackExecutable ? { executablePath: fallbackExecutable } : {}),
      args: ['--disable-gpu-sandbox'],
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

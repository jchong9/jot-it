import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'browser',
  outputDir: 'results', // pictures and logs of failures
  fullyParallel: true,
  workers: 5,
  use: { actionTimeout: 5000 },
  projects: [
    { name: 'desktop', testMatch: '*.e2e.ts', testIgnore: 'phone.e2e.ts', use: { channel: 'chrome' } },
    { name: 'android', testMatch: 'phone.e2e.ts', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    // The engine iPhones use. Needs `npx playwright install webkit` once.
    { name: 'iphone', testMatch: 'phone.e2e.ts', use: { ...devices['iPhone 15'] } },
    { name: 'android-app', testMatch: 'sync.phone.ts', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'iphone-app', testMatch: 'sync.phone.ts', use: { ...devices['iPhone 15'] } },
  ],
})

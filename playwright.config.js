// Browser tests for dbox (they replace the abandoned PhantomJS setup).
// dbox measures rendered text to fit labels, so it is tested in a real
// browser: headless Chromium through Playwright.
//   npm test                      contract checks + screenshots
//   npm run test:update           re-record the screenshots after a deliberate change
const { defineConfig, devices } = require('@playwright/test');

// The static server is reused when one is already up, so a second checkout
// (a git worktree, say) must use its own port, or it tests the other one's
// files: DBOX_TEST_PORT=8767 npm test.
const port = Number(process.env.DBOX_TEST_PORT || 8766);

module.exports = defineConfig({
  testDir: 'test/visual',
  testMatch: /.*\.spec\.js$/,
  fullyParallel: true,
  reporter: [['list']],
  // Per platform: fonts differ between macOS, Linux and Windows.
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}-{projectName}{ext}',
  expect: {
    // threshold 0.05 per pixel (Playwright's default 0.2 lets a 10% opacity
    // change on every bar through); 0.2% of pixels may differ (anti-aliasing).
    toHaveScreenshot: { threshold: 0.05, maxDiffPixelRatio: 0.002, animations: 'disabled' }
  },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Fixed so screenshots match on any machine. One test checks a real
    // time zone on purpose (see contract.spec.js).
    timezoneId: 'UTC',
    locale: 'en-US'
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } }
  ],
  webServer: {
    command: 'node test/visual/serve.cjs',
    env: { PORT: String(port) },
    url: `http://127.0.0.1:${port}/test/visual/gallery.html`,
    reuseExistingServer: true
  }
});

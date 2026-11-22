// Every chart type's default output, light and dark, at 1280 px (desktop
// project) and 390 px (phone project). A change to dbox's look shows up here
// as a failing screenshot; re-record with `npm run test:update` once the new
// look is the intended one.
const { test, expect } = require('@playwright/test');
const { CASES, openCase } = require('./helpers');

for (const name of CASES) {
  for (const dark of [false, true]) {
    test(`${name} ${dark ? 'dark' : 'light'} screenshot`, async ({ page }) => {
      await openCase(page, name, { dark });
      await expect(page.locator('#chart')).toHaveScreenshot(`${name}-${dark ? 'dark' : 'light'}.png`);
    });
  }
}

const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const out = '.agent/reports/map-panel-redesign-screens';
  fs.mkdirSync(out, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const results = [];

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
    });

    await page.goto('http://127.0.0.1:3002/', { waitUntil: 'domcontentloaded' });
    const skipTutorial = page.locator('.btn-skip').first();
    if (await skipTutorial.count()) {
      await skipTutorial.click({ force: true });
      await page.waitForTimeout(200);
    }
    await page.locator('.nav-item[data-route=planet]').evaluate(el => el.click());
    await page.waitForSelector('.planet-console', { timeout: 5000 });
    await page.addStyleTag({
      content: '.tutorial-highlight,.tutorial-bubble,.tutorial-hint-box{display:none!important}',
    });
    await page.waitForTimeout(500);

    const consoleBox = await page.locator('.planet-console').first().boundingBox();
    const canvasBox = await page.locator('.map-canvas').first().boundingBox();
    const bodyBox = await page.locator('.planet-console-body').first().boundingBox();
    const inspectorBox = await page.locator('.planet-inspector').first().boundingBox();
    const canvasNonBlank = await page.locator('.map-canvas').first().evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] || data[i + 1] || data[i + 2] || data[i + 3]) return true;
      }
      return false;
    });
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    const inspectorBelowMap = bodyBox && inspectorBox && canvasBox
      ? inspectorBox.y >= canvasBox.y + canvasBox.height - 1
      : null;

    await page.screenshot({ path: `${out}/${viewport.name}.png`, fullPage: true });
    results.push({
      viewport,
      consoleVisible: Boolean(consoleBox),
      canvasVisible: Boolean(canvasBox),
      canvasNonBlank,
      noHorizontalOverflow,
      inspectorBelowMap,
    });
    await page.close();
  }

  await browser.close();
  console.log(JSON.stringify(results, null, 2));
})().catch(error => {
  console.error(error);
  process.exit(1);
});

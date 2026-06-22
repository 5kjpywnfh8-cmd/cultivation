import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
await page.screenshot({ path: 'screenshot.png', fullPage: false });
console.log('Screenshot saved to screenshot.png');
const title = await page.title();
console.log('Page title:', title);
await browser.close();

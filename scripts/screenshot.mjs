import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const screenshotPath = 'scripts/artifacts/screenshot.png';
mkdirSync('scripts/artifacts', { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
await page.screenshot({ path: screenshotPath, fullPage: false });
console.log(`Screenshot saved to ${screenshotPath}`);
const title = await page.title();
console.log('Page title:', title);
await browser.close();

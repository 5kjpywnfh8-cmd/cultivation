#!/usr/bin/env node
/**
 * Cultivation Playwright driver.
 * Starts Vite, opens the app, performs a small browser action, then cleans up.
 */

import { chromium } from 'playwright';
import { createServer } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const PORT = 3999;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const args = {
  action: 'screenshot',
  selector: '',
  code: '',
  output: resolve(ROOT, 'screenshot.png'),
};

for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--action') args.action = process.argv[++i];
  else if (a === '--selector') args.selector = process.argv[++i];
  else if (a === '--code') args.code = process.argv[++i];
  else if (a === '--output') args.output = resolve(ROOT, process.argv[++i]);
}

async function startDev() {
  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: {
      host: '127.0.0.1',
      port: PORT,
      strictPort: true,
    },
  });
  await server.listen();
  return server;
}

async function main() {
  console.log('Starting dev server...');
  const devServer = await startDev();
  await new Promise((r) => setTimeout(r, 1000));

  console.log('Launching Playwright...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(500);

    switch (args.action) {
      case 'screenshot':
        await page.screenshot({ path: args.output });
        console.log('Screenshot: ' + args.output);
        break;
      case 'fullpage':
        await page.screenshot({ path: args.output, fullPage: true });
        console.log('Full page screenshot: ' + args.output);
        break;
      case 'click':
        await page.click(args.selector, { timeout: 5000 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: args.output });
        console.log('Clicked: ' + args.selector);
        break;
      case 'wait':
        await page.waitForSelector(args.selector, { timeout: 10000 });
        await page.screenshot({ path: args.output });
        console.log('Waited for: ' + args.selector);
        break;
      case 'eval':
        console.log(JSON.stringify(await page.evaluate(args.code), null, 2));
        break;
      case 'status':
        console.log('Title:', await page.title());
        console.log('URL:', page.url());
        console.log('---');
        console.log(await page.evaluate(() => document.body.innerText.substring(0, 500)));
        break;
      default:
        console.error('Unknown action:', args.action);
        process.exit(1);
    }

    console.log('Done.');
  } finally {
    await browser.close();
    await devServer.close();
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});

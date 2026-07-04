#!/usr/bin/env node
/**
 * 星渊仙途 Playwright 驱动
 * 启动 dev server → 用 Playwright 交互 → 截图 → 清理
 *
 * 用法：
 *   node driver.mjs                              # 默认截图
 *   node driver.mjs --action screenshot          # 截图到 ./screenshot.png
 *   node driver.mjs --action click --selector "text=修炼"
 *   node driver.mjs --action eval --code "document.title"
 *   node driver.mjs --action status              # 页面标题/URL/内容
 */

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const PORT = 3999;
const BASE_URL = `http://localhost:${PORT}`;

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

function startDev() {
  return new Promise((resolvePromise, reject) => {
    const proc = spawn('npx.cmd vite --port ' + PORT + ' --strictPort', [], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], shell: true,
    });
    let resolved = false;
    const onData = (data) => {
      const text = data.toString();
      if (!resolved && text.includes('Local:')) { resolved = true; resolvePromise(proc); }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('error', reject);
    setTimeout(() => { if (!resolved) reject(new Error('Dev server timeout')); }, 30000);
  });
}

async function main() {
  console.log('Starting dev server...');
  const devProc = await startDev();
  await new Promise(r => setTimeout(r, 1000));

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
      case 'click':
        await page.click(args.selector, { timeout: 5000 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: args.output });
        console.log('Clicked: ' + args.selector);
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
    devProc.kill();
  }
}

main().catch(err => { console.error('Error:', err.message); process.exit(1); });

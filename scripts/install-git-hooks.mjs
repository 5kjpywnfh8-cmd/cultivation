import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const hooksDir = '.githooks';

if (!fs.existsSync(path.join(process.cwd(), hooksDir))) {
  console.error(`缺少 hooks 目录：${hooksDir}`);
  process.exit(1);
}

execFileSync('git', ['config', 'core.hooksPath', hooksDir], { stdio: 'inherit' });
console.log(`Git hooks 已启用：core.hooksPath=${hooksDir}`);

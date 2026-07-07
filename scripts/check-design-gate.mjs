import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const errors = [];

function resolvePath(relativePath) {
  return path.join(root, relativePath);
}

function exists(relativePath) {
  return fs.existsSync(resolvePath(relativePath));
}

function readText(relativePath) {
  return fs.readFileSync(resolvePath(relativePath), 'utf8');
}

function addError(message) {
  errors.push(message);
}

function requireFile(relativePath) {
  if (!exists(relativePath)) {
    addError(`缺少必需文件：${relativePath}`);
    return false;
  }
  return true;
}

function requirePhrases(relativePath, phrases) {
  if (!requireFile(relativePath)) return;
  const text = readText(relativePath);
  for (const phrase of phrases) {
    if (!text.includes(phrase)) {
      addError(`${relativePath} 缺少关键短语：${phrase}`);
    }
  }
}

function scanStaleReportStatus(relativePath) {
  if (!requireFile(relativePath)) return;
  const text = readText(relativePath);
  const stalePatterns = [
    /39\/39/,
    /42\/42/,
    /状态：需/,
    /需后续/,
    /需确认/,
    /需文案/,
    /需长流程/,
    /需种子/,
    /已关闭最小/,
    /已关闭基础/,
  ];

  for (const pattern of stalePatterns) {
    if (pattern.test(text)) {
      addError(`${relativePath} 存在过期审查状态或旧测试数量：${pattern}`);
    }
  }
}

function parseConfigJson() {
  const configDir = resolvePath('src/config');
  if (!fs.existsSync(configDir)) {
    addError('缺少配置目录：src/config');
    return;
  }

  for (const fileName of fs.readdirSync(configDir)) {
    if (!fileName.endsWith('.json')) continue;
    const relativePath = path.join('src/config', fileName);
    try {
      JSON.parse(readText(relativePath));
    } catch (error) {
      addError(`${relativePath} JSON 解析失败：${error.message}`);
    }
  }
}

function requireDesignTests() {
  const testDir = resolvePath('tests/design');
  if (!fs.existsSync(testDir)) {
    addError('缺少设计测试目录：tests/design');
    return;
  }

  const testFiles = fs.readdirSync(testDir).filter(fileName => fileName.endsWith('.test.mjs'));
  if (testFiles.length === 0) {
    addError('tests/design 下没有设计测试文件');
  }
}

const requiredFiles = [
  'AGENTS.md',
  '.codex/skills/design-compliance-tdd/SKILL.md',
  '游戏制作/设计方案/总览.md',
  '游戏制作/审查报告/00-索引.md',
  '游戏制作/审查报告/Phase1-4-设计合规修复清单-2026-07-06.md',
  '游戏制作/审查报告/Phase1-5-完成项目准确度审查-2026-07-06.md',
  '游戏制作/审查报告/Phase1-5-完成代码合格性与UI问题审查-2026-07-06.md',
  '游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md',
  '.agent/test-report.md',
];

for (const file of requiredFiles) {
  requireFile(file);
}

requirePhrases('AGENTS.md', [
  '设计方案 > 制作计划 > 当前实现',
  '未读取设计文档不能判定 PASS',
  '设计方案 vs 当前实现',
  '.codex/skills/design-compliance-tdd/SKILL.md',
]);

requirePhrases('.codex/skills/design-compliance-tdd/SKILL.md', [
  '设计方案 > 制作计划 > 当前实现 > skill 方法',
  '设计方案 vs 当前实现',
  'npm run verify:design',
  '设计冲突需决策',
]);

requirePhrases('.agent/test-report.md', [
  '已读取设计文档',
  '设计方案 vs 当前实现',
  '未读取设计文档不能判定 PASS',
  'npm run test:design',
  'npm run build',
]);

for (const report of [
  '游戏制作/审查报告/Phase1-5-完成项目准确度审查-2026-07-06.md',
  '游戏制作/审查报告/Phase1-5-完成代码合格性与UI问题审查-2026-07-06.md',
  '游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md',
]) {
  requirePhrases(report, [
    '已读取',
    '设计方案 vs 当前实现',
    'npm run test:design',
    '符合',
  ]);
}

requirePhrases('游戏制作/审查报告/Phase1-4-设计合规修复清单-2026-07-06.md', [
  '状态：已 PASS',
  'npm run test:design',
  '46/46 PASS',
]);

for (const file of requiredFiles.filter(file =>
  file === '.agent/test-report.md' || file.startsWith('游戏制作/审查报告/'),
)) {
  scanStaleReportStatus(file);
}

parseConfigJson();
requireDesignTests();

if (errors.length > 0) {
  console.error('\n设计合规门禁失败：');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  console.error('\n修复后重新运行：npm run check:design-gate');
  process.exit(1);
}

console.log('设计合规门禁通过');

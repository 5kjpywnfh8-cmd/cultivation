/**
 * 强化曲线验证脚本
 *
 * 验证项目：
 * 1. 强化成功率曲线: max(5%, 100% - level × 0.5%)
 * 2. 强化消耗曲线: 强化石 = 境界等级 × (1 + 强化等级 × 0.1)
 * 3. 强化消耗曲线: 星币 = 100 × 境界等级² × 1.2^强化等级
 * 4. 强化系数曲线: 1.25^level (50级以上衰减)
 * 5. 失败惩罚规则
 *
 * 数据来源：08-数值平衡总表.md 2.3-2.5节
 */

import enhanceConfig from '../src/config/enhance-config.json';

interface TestCase {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestCase[] = [];

function assert(name: string, condition: boolean, detail: string) {
  results.push({ name, passed: condition, detail });
}

// ========== 1. 成功率曲线验证 ==========

function getSuccessRate(level: number): number {
  const { baseRate, decreasePerLevel, minRate } = enhanceConfig.successRateFormula;
  return Math.max(minRate, baseRate - level * decreasePerLevel);
}

// 设计文档表格验证点
assert(
  '成功率 +1',
  Math.abs(getSuccessRate(1) - 0.995) < 0.001,
  `+1: 期望99.5%, 实际${(getSuccessRate(1) * 100).toFixed(1)}%`
);

assert(
  '成功率 +50',
  Math.abs(getSuccessRate(50) - 0.75) < 0.001,
  `+50: 期望75%, 实际${(getSuccessRate(50) * 100).toFixed(1)}%`
);

assert(
  '成功率 +100',
  Math.abs(getSuccessRate(100) - 0.50) < 0.001,
  `+100: 期望50%, 实际${(getSuccessRate(100) * 100).toFixed(1)}%`
);

assert(
  '成功率 +150',
  Math.abs(getSuccessRate(150) - 0.25) < 0.001,
  `+150: 期望25%, 实际${(getSuccessRate(150) * 100).toFixed(1)}%`
);

assert(
  '成功率 +190',
  Math.abs(getSuccessRate(190) - 0.05) < 0.001,
  `+190: 期望5.0%(100%-190×0.5%=5%), 实际${(getSuccessRate(190) * 100).toFixed(1)}%`
);

assert(
  '成功率 +200 保底',
  Math.abs(getSuccessRate(200) - 0.05) < 0.001,
  `+200: 期望5%(保底), 实际${(getSuccessRate(200) * 100).toFixed(1)}%`
);

assert(
  '成功率 +300 保底',
  Math.abs(getSuccessRate(300) - 0.05) < 0.001,
  `+300: 期望5%(保底), 实际${(getSuccessRate(300) * 100).toFixed(1)}%`
);

// ========== 2. 强化系数验证 ==========

function getEnhanceCoefficient(level: number): number {
  const base = enhanceConfig.enhanceCoefficientBase;
  const decayLevel = enhanceConfig.enhanceCoefficientDecayLevel ?? 50;
  const decayRate = enhanceConfig.enhanceCoefficientDecayRate ?? 0.05;

  if (level <= decayLevel) {
    return Math.pow(base, level);
  }
  const baseCoeff = Math.pow(base, decayLevel);
  return baseCoeff * (1 + (level - decayLevel) * decayRate);
}

// 设计文档表格验证点
assert(
  '强化系数 +0',
  Math.abs(getEnhanceCoefficient(0) - 1.0) < 0.01,
  `+0: 期望1.00, 实际${getEnhanceCoefficient(0).toFixed(2)}`
);

assert(
  '强化系数 +3',
  Math.abs(getEnhanceCoefficient(3) - 1.95) < 0.01,
  `+3: 期望1.95, 实际${getEnhanceCoefficient(3).toFixed(2)}`
);

assert(
  '强化系数 +6',
  Math.abs(getEnhanceCoefficient(6) - 3.81) < 0.01,
  `+6: 期望3.81, 实际${getEnhanceCoefficient(6).toFixed(2)}`
);

assert(
  '强化系数 +9',
  Math.abs(getEnhanceCoefficient(9) - 7.45) < 0.02,
  `+9: 期望7.45, 实际${getEnhanceCoefficient(9).toFixed(2)}`
);

assert(
  '强化系数 +12',
  Math.abs(getEnhanceCoefficient(12) - 14.55) < 0.05,
  `+12: 期望14.55, 实际${getEnhanceCoefficient(12).toFixed(2)}`
);

assert(
  '强化系数 +15',
  Math.abs(getEnhanceCoefficient(15) - 28.42) < 0.1,
  `+15: 期望28.42, 实际${getEnhanceCoefficient(15).toFixed(2)}`
);

assert(
  '强化系数 +50',
  Math.abs(getEnhanceCoefficient(50) - 70065) < 100,
  `+50: 期望70065, 实际${getEnhanceCoefficient(50).toFixed(0)}`
);

// +50边界：衰减公式在此级数切换
assert(
  '强化系数 +50 边界（纯指数端）',
  Math.abs(getEnhanceCoefficient(50) - Math.pow(1.25, 50)) < 1,
  `+50: 期望1.25^50=${Math.pow(1.25, 50).toFixed(2)}, 实际${getEnhanceCoefficient(50).toFixed(2)}`
);

assert(
  '强化系数 +51 衰减起始',
  Math.abs(getEnhanceCoefficient(51) - Math.pow(1.25, 50) * 1.05) < 1,
  `+51: 期望1.25^50×1.05=${(Math.pow(1.25, 50) * 1.05).toFixed(2)}, 实际${getEnhanceCoefficient(51).toFixed(2)}`
);

// +50以上使用衰减公式
assert(
  '强化系数 +60 衰减',
  Math.abs(getEnhanceCoefficient(60) - 105097) < 200,
  `+60: 期望105097, 实际${getEnhanceCoefficient(60).toFixed(0)}`
);

assert(
  '强化系数 +100 衰减',
  Math.abs(getEnhanceCoefficient(100) - 245227) < 500,
  `+100: 期望245227, 实际${getEnhanceCoefficient(100).toFixed(0)}`
);

// ========== 3. 消耗曲线验证（金丹30级基准） ==========

function getEnhanceCost(level: number, realmLevel: number) {
  const { stonesBase, stonesPerEnhanceLevel, starCoinsBase, starCoinsRealmPower, starCoinsEnhanceMultiplier } = enhanceConfig.costFormula;
  return {
    stones: Math.ceil(realmLevel * (stonesBase + level * stonesPerEnhanceLevel)),
    starCoins: Math.floor(starCoinsBase * Math.pow(realmLevel, starCoinsRealmPower) * Math.pow(starCoinsEnhanceMultiplier, level)),
  };
}

const REALM_LEVEL_30 = 30; // 金丹10阶

assert(
  '消耗 +3 强化石（金丹30级）',
  getEnhanceCost(3, REALM_LEVEL_30).stones === 39,
  `+3 强化石: 期望39, 实际${getEnhanceCost(3, REALM_LEVEL_30).stones}`
);

assert(
  '消耗 +6 强化石（金丹30级）',
  getEnhanceCost(6, REALM_LEVEL_30).stones === 48,
  `+6 强化石: 期望48, 实际${getEnhanceCost(6, REALM_LEVEL_30).stones}`
);

assert(
  '消耗 +9 强化石（金丹30级）',
  getEnhanceCost(9, REALM_LEVEL_30).stones === 57,
  `+9 强化石: 期望57, 实际${getEnhanceCost(9, REALM_LEVEL_30).stones}`
);

assert(
  '消耗 +12 强化石（金丹30级）',
  getEnhanceCost(12, REALM_LEVEL_30).stones === 66,
  `+12 强化石: 期望66, 实际${getEnhanceCost(12, REALM_LEVEL_30).stones}`
);

assert(
  '消耗 +15 强化石（金丹30级）',
  getEnhanceCost(15, REALM_LEVEL_30).stones === 75,
  `+15 强化石: 期望75, 实际${getEnhanceCost(15, REALM_LEVEL_30).stones}`
);

// 星币消耗验证（设计文档给出近似值）
const starCoinTests = [
  { level: 3, expected: 160000 },
  { level: 6, expected: 270000 },
  { level: 9, expected: 460000 },
  { level: 12, expected: 800000 },
  { level: 15, expected: 1390000 },
];

for (const t of starCoinTests) {
  const actual = getEnhanceCost(t.level, REALM_LEVEL_30).starCoins;
  const tolerance = t.expected * 0.05; // 5%容差
  assert(
    `消耗 +${t.level} 星币（金丹30级）`,
    Math.abs(actual - t.expected) < tolerance,
    `+${t.level} 星币: 期望≈${t.expected}, 实际${actual}`
  );
}

// ========== 4. 失败惩罚验证 ==========

function getFailurePenalty(level: number): number {
  const { safeLevel, penaltyLevels } = enhanceConfig.failurePenalty;
  if (level <= safeLevel) return 0;
  for (const penalty of penaltyLevels) {
    if (level >= penalty.minLevel && level <= penalty.maxLevel) {
      return penalty.downgrade;
    }
  }
  return 0;
}

assert('失败惩罚 +50 无', getFailurePenalty(50) === 0, `+50: 期望0, 实际${getFailurePenalty(50)}`);
assert('失败惩罚 +100 无', getFailurePenalty(100) === 0, `+100: 期望0, 实际${getFailurePenalty(100)}`);
assert('失败惩罚 +101 降1', getFailurePenalty(101) === 1, `+101: 期望1, 实际${getFailurePenalty(101)}`);
assert('失败惩罚 +200 降1', getFailurePenalty(200) === 1, `+200: 期望1, 实际${getFailurePenalty(200)}`);
assert('失败惩罚 +201 降2', getFailurePenalty(201) === 2, `+201: 期望2, 实际${getFailurePenalty(201)}`);
assert('失败惩罚 +300 降2', getFailurePenalty(300) === 2, `+300: 期望2, 实际${getFailurePenalty(300)}`);

// ========== 5. 强化上限验证 ==========

/**
 * 模拟 EnhanceSystem.getMaxEnhanceLevel() 的逻辑
 * endless=-1 表示无上限，返回 MAX_SAFE_INTEGER
 */
function getMaxLevel(cycle: number): number {
  if (cycle === 1) return enhanceConfig.maxEnhanceLevel.cycle1 ?? 15;
  if (cycle <= 5) return enhanceConfig.maxEnhanceLevel.cycle2to5 ?? 30;
  const endless = enhanceConfig.maxEnhanceLevel.endless ?? -1;
  return endless < 0 ? Number.MAX_SAFE_INTEGER : endless;
}

assert('上限 一周目', getMaxLevel(1) === 15, `一周目: 期望15, 实际${getMaxLevel(1)}`);
assert('上限 二周目', getMaxLevel(2) === 30, `二周目: 期望30, 实际${getMaxLevel(2)}`);
assert('上限 五周目', getMaxLevel(5) === 30, `五周目: 期望30, 实际${getMaxLevel(5)}`);
assert('上限 无尽模式(-1)', getMaxLevel(6) === Number.MAX_SAFE_INTEGER, `无尽: 期望MAX_SAFE_INTEGER, 实际${getMaxLevel(6)}`);

// 边界：一周目上限后不可强化
assert('一周目 +15 达上限', getMaxLevel(1) === 15 && 15 >= getMaxLevel(1), '+15应达上限');
assert('一周目 +16 超上限', 16 > getMaxLevel(1), '+16应超上限');

// 边界：二周目上限
assert('二周目 +30 达上限', getMaxLevel(2) === 30 && 30 >= getMaxLevel(2), '+30应达上限');
assert('二周目 +31 超上限', 31 > getMaxLevel(2), '+31应超上限');

// ========== 输出结果 ==========

console.log('=== 强化曲线验证报告 ===\n');

const passed = results.filter(r => r.passed).length;
const failed = results.filter(r => !r.passed).length;

console.log(`总计: ${results.length} 项, 通过: ${passed}, 失败: ${failed}\n`);

if (failed > 0) {
  console.log('--- 失败项 ---');
  for (const r of results.filter(r => !r.passed)) {
    console.log(`  [FAIL] ${r.name}: ${r.detail}`);
  }
  console.log('');
}

console.log('--- 完整曲线表 ---');
console.log('强化等级 | 成功率   | 系数         | 强化石(金丹30) | 星币(金丹30)   | 惩罚');
console.log('---------|----------|-------------|---------------|---------------|------');

for (const level of [0, 1, 3, 5, 6, 9, 10, 12, 15, 20, 30, 50, 60, 100, 150, 190, 200]) {
  const rate = (getSuccessRate(level) * 100).toFixed(1) + '%';
  const coeff = getEnhanceCoefficient(level).toFixed(2);
  const cost = getEnhanceCost(level, REALM_LEVEL_30);
  const penalty = getFailurePenalty(level);
  const penaltyStr = penalty > 0 ? `降${penalty}级` : '无';

  console.log(
    `+${String(level).padEnd(7)} | ${rate.padEnd(8)} | ${coeff.padEnd(11)} | ${String(cost.stones).padEnd(13)} | ${String(cost.starCoins).padEnd(13)} | ${penaltyStr}`
  );
}

// ========== 6. 溢出风险检查 ==========
console.log('\n--- 溢出风险检查 ---');
const maxCoeff = getEnhanceCoefficient(999);
const safeInt = Number.MAX_SAFE_INTEGER;
console.log(`+999系数: ${maxCoeff.toExponential(2)} (MAX_SAFE_INTEGER=${safeInt.toExponential(2)})`);
if (maxCoeff > safeInt) {
  console.log('[WARN] +999系数超过MAX_SAFE_INTEGER，存在精度丢失风险');
} else {
  console.log('[OK] +999系数在安全范围内');
}

// 检查星币消耗是否会溢出
const maxStarCoins = getEnhanceCost(999, 60).starCoins; // 渡劫60级
console.log(`+999星币(渡劫60级): ${maxStarCoins.toExponential(2)}`);
if (maxStarCoins > safeInt) {
  console.log('[WARN] +999星币消耗超过MAX_SAFE_INTEGER');
} else {
  console.log('[OK] +999星币消耗在安全范围内');
}

process.exit(failed > 0 ? 1 : 0);

import { readFileSync } from 'fs';

const data = JSON.parse(readFileSync('./src/config/realm-stats.json', 'utf8'));
const levels = data.levels;

console.log('=== 境界属性表校验 ===\n');

// 1. 验证攻击/防御/生命是否为 r=1.15 几何级数（境界内）
const realmNames = ['练气','筑基','金丹','元婴','化神','渡劫'];
let anomalies = [];

for (const realm of realmNames) {
  const rLevels = levels.filter(l => l.realm === realm);
  console.log('--- ' + realm + ' ---');

  for (let i = 1; i < rLevels.length; i++) {
    const ratio = rLevels[i].attack / rLevels[i-1].attack;
    const defRatio = rLevels[i].defense / rLevels[i-1].defense;
    const hpRatio = rLevels[i].hp / rLevels[i-1].hp;

    const attackOk = Math.abs(ratio - 1.15) < 0.001;
    const defOk = Math.abs(defRatio - 1.15) < 0.001;
    const hpOk = Math.abs(hpRatio - 1.15) < 0.001;

    if (!attackOk || !defOk || !hpOk) {
      console.log('  Lv' + rLevels[i].level + ': atk=' + ratio.toFixed(4) + ' def=' + defRatio.toFixed(4) + ' hp=' + hpRatio.toFixed(4));
      if (!attackOk) anomalies.push({level: rLevels[i].level, field: 'attack', expected: Math.round(rLevels[i-1].attack * 1.15), actual: rLevels[i].attack});
      if (!defOk) anomalies.push({level: rLevels[i].level, field: 'defense', expected: Math.round(rLevels[i-1].defense * 1.15), actual: rLevels[i].defense});
      if (!hpOk) anomalies.push({level: rLevels[i].level, field: 'hp', expected: Math.round(rLevels[i-1].hp * 1.15), actual: rLevels[i].hp});
    }
  }

  const defAtkRatios = [...new Set(rLevels.map(l => (l.defense / l.attack).toFixed(4)))];
  const hpAtkRatios = [...new Set(rLevels.map(l => (l.hp / l.attack).toFixed(4)))];
  console.log('  def/atk: ' + defAtkRatios.join(', '));
  console.log('  hp/atk: ' + hpAtkRatios.join(', '));
}

// 2. 渡劫分段验证
console.log('\n=== 渡劫分段验证 ===');
const dujieLevels = levels.filter(l => l.realm === '渡劫');
console.log('Tiers 1-4 (exponential 1.15):');
for (let i = 0; i < 4; i++) {
  const l = dujieLevels[i];
  const expected_atk = Math.round(250000 * Math.pow(1.15, l.tier - 1));
  const match = l.attack === expected_atk ? 'OK' : 'MISMATCH expected=' + expected_atk;
  console.log('  Lv' + l.level + ' tier' + l.tier + ': atk=' + l.attack + ' ' + match);
}
console.log('Tiers 5-10 (linear):');
for (let i = 4; i < dujieLevels.length; i++) {
  const l = dujieLevels[i];
  const exp_atk = 400000 + (l.tier - 5) * 20000;
  const exp_def = 195000 + (l.tier - 5) * 10000;
  const exp_hp = 1650000 + (l.tier - 5) * 70000;
  console.log('  Lv' + l.level + ' tier' + l.tier + ': atk=' + l.attack + (l.attack===exp_atk?' OK':' MISMATCH exp='+exp_atk)
    + ' def=' + l.defense + (l.defense===exp_def?' OK':' MISMATCH exp='+exp_def)
    + ' hp=' + l.hp + (l.hp===exp_hp?' OK':' MISMATCH exp='+exp_hp));
}

// 3. 与11.1公式对比
console.log('\n=== 与08-数值平衡总表 11.1线性公式对比 ===');
const formulas = [
  {realm:'练气', base:15, step:7.22, offset:1, defRatio:0.55, hpRatio:3.5},
  {realm:'筑基', base:120, step:42.22, offset:11, defRatio:0.55, hpRatio:3.5},
  {realm:'金丹', base:800, step:244.44, offset:21, defRatio:0.55, hpRatio:3.5},
  {realm:'元婴', base:5000, step:1666.67, offset:31, defRatio:0.50, hpRatio:4.0},
  {realm:'化神', base:35000, step:11666.67, offset:41, defRatio:0.50, hpRatio:4.0},
  {realm:'渡劫', base:250000, step:27777.78, offset:51, defRatio:0.50, hpRatio:4.0},
];

for (const f of formulas) {
  const rLevels = levels.filter(l => l.realm === f.realm);
  let maxAtkDiff = 0, maxDefDiff = 0, maxHpDiff = 0;
  for (const l of rLevels) {
    const expAtk = Math.round(f.base + (l.level - f.offset) * f.step);
    const expDef = Math.round(expAtk * f.defRatio);
    const expHp = Math.round(expAtk * f.hpRatio);
    maxAtkDiff = Math.max(maxAtkDiff, Math.abs(l.attack - expAtk));
    maxDefDiff = Math.max(maxDefDiff, Math.abs(l.defense - expDef));
    maxHpDiff = Math.max(maxHpDiff, Math.abs(l.hp - expHp));
  }
  console.log(f.realm + ': maxDiff atk=' + maxAtkDiff + ' def=' + maxDefDiff + ' hp=' + maxHpDiff);
}

// 4. 跨境界跳变
console.log('\n=== 跨境界跳变 ===');
for (let i = 1; i < levels.length; i++) {
  if (levels[i].realm !== levels[i-1].realm) {
    const prev = levels[i-1], cur = levels[i];
    console.log(prev.realm + prev.tier + '->' + cur.realm + cur.tier
      + ': atk=' + (cur.attack/prev.attack).toFixed(2) + 'x'
      + ' def=' + (cur.defense/prev.defense).toFixed(2) + 'x'
      + ' hp=' + (cur.hp/prev.hp).toFixed(2) + 'x'
      + ' cost=' + (cur.starYuanCost/prev.starYuanCost).toFixed(2) + 'x');
  }
}

// 5. 星元需求公式验证
console.log('\n=== 星元需求公式验证 (11.2节) ===');
const costFormulas = [
  {realm:'练气', base:100, r:2, offset:1},
  {realm:'筑基', base:5000, r:1.5, offset:11},
  {realm:'金丹', base:120000, r:1.3, offset:21},
  {realm:'元婴', base:2000000, r:1.2, offset:31},
  {realm:'化神', base:40000000, r:1.15, offset:41},
  {realm:'渡劫', base:800000000, r:1.1, offset:51},
];

for (const f of costFormulas) {
  const rLevels = levels.filter(l => l.realm === f.realm);
  let maxDiff = 0;
  for (const l of rLevels) {
    const exp = Math.round(f.base * Math.pow(f.r, l.level - f.offset));
    maxDiff = Math.max(maxDiff, Math.abs(l.starYuanCost - exp));
  }
  console.log(f.realm + ': maxCostDiff=' + maxDiff);
}

// 6. 1.15几何级数星元需求
console.log('\n=== 星元需求实际增长率 ===');
for (const realm of realmNames) {
  const rLevels = levels.filter(l => l.realm === realm);
  const ratios = [];
  for (let i = 1; i < rLevels.length; i++) {
    ratios.push((rLevels[i].starYuanCost / rLevels[i-1].starYuanCost).toFixed(3));
  }
  console.log(realm + ': ' + ratios.join(', '));
}

console.log('\n=== 异常汇总 ===');
if (anomalies.length === 0) {
  console.log('无 r=1.15 几何级数异常');
} else {
  anomalies.forEach(a => console.log('  Lv' + a.level + ' ' + a.field + ': actual=' + a.actual + ' expected=' + a.expected));
}

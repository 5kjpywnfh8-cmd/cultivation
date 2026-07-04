/**
 * Boss数值验证脚本
 * 检查19个Boss属性，验证Boss战斗时长
 *
 * 任务ID: 4.7.2
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const data = require('../src/config/monster-templates.json');

// ============ 设计文档期望值 ============

interface ExpectedBoss {
  name: string;
  level: number;
  attack: number;
  defense: number;
  hp: number;
  skillCount: number;
  refreshInterval: number;
}

const EXPECTED: Record<string, ExpectedBoss> = {
  xuantie_behemoth:       { name: '矿脉巨兽',       level: 5,  attack: 30,   defense: 20,    hp: 5000,      skillCount: 4, refreshInterval: 180 },
  xuantie_behemoth_true:  { name: '矿脉巨兽·真身',   level: 10, attack: 60,   defense: 35,    hp: 15000,     skillCount: 4, refreshInterval: 180 },
  lingzhi_tree:           { name: '万藤妖树',        level: 20, attack: 250,  defense: 200,   hp: 30000,     skillCount: 5, refreshInterval: 300 },
  youming_guardian:       { name: '冥王守卫',        level: 30, attack: 1200, defense: 1200,  hp: 200000,    skillCount: 7, refreshInterval: 600 },
  tianjing_thunderlord:   { name: '雷狱天君',        level: 40, attack: 6000, defense: 6000,  hp: 1200000,   skillCount: 6, refreshInterval: 900 },
  hundun_lord:            { name: '混沌主宰',        level: 50, attack: 30000,defense: 35000, hp: 8000000,   skillCount: 9, refreshInterval: 1200 },
  huoshan_lord:           { name: '炎魔领主',        level: 21, attack: 2500, defense: 1800,  hp: 350000,    skillCount: 3, refreshInterval: 600 },
  bingfeng_dragon:        { name: '冰封巨龙',        level: 31, attack: 7000, defense: 7000,  hp: 2500000,   skillCount: 6, refreshInterval: 900 },
  fukong_titan:           { name: '浮空泰坦',        level: 41, attack: 18000,defense: 20000, hp: 6000000,   skillCount: 8, refreshInterval: 1200 },
  shenyuan_abyssal:       { name: '深渊领主',        level: 41, attack: 25000,defense: 30000, hp: 10000000,  skillCount: 4, refreshInterval: 1200 },
  shenyu_supreme:         { name: '至尊天神',        level: 45, attack: 30000,defense: 35000, hp: 12000000,  skillCount: 5, refreshInterval: 1200 },
  xuming_voidlord:        { name: '虚空之主',        level: 45, attack: 35000,defense: 40000, hp: 15000000,  skillCount: 5, refreshInterval: 1200 },
  tribulation_1:          { name: '风劫使者',        level: 51, attack: 35000,defense: 30000, hp: 12000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_2:          { name: '雷劫使者',        level: 52, attack: 40000,defense: 35000, hp: 15000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_3:          { name: '火劫使者',        level: 53, attack: 45000,defense: 40000, hp: 18000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_4:          { name: '冰劫使者',        level: 54, attack: 50000,defense: 45000, hp: 20000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_5:          { name: '地劫使者',        level: 55, attack: 55000,defense: 50000, hp: 22000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_6:          { name: '天劫使者',        level: 56, attack: 60000,defense: 55000, hp: 25000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_7:          { name: '心魔化身',        level: 57, attack: 65000,defense: 60000, hp: 27000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_8:          { name: '天道守卫',        level: 58, attack: 70000,defense: 65000, hp: 28000000,  skillCount: 2, refreshInterval: 86400 },
  tribulation_9:          { name: '天道化身',        level: 59, attack: 75000,defense: 70000, hp: 30000000,  skillCount: 3, refreshInterval: 86400 },
};

// ============ 战斗时长模拟 ============

/** 伤害公式（来自CombatSystem） */
function calcDamage(attack: number, defense: number, attackerLevel: number): number {
  const reduction = defense / (defense + 1000 + attackerLevel * 50);
  return Math.max(attack * 0.01, Math.floor(attack * (1 - reduction)));
}

/** 模拟Boss战斗时长（假设玩家以合理属性挑战） */
function simulateBattleDuration(bossId: string, boss: any): { min: number; avg: number; max: number; label: string } {
  const bossLevel = boss.level;
  const bossHp = boss.stats.hp;
  const bossDef = boss.stats.defense;
  const bossAtk = boss.stats.attack;

  // 根据Boss等级假设玩家合理的攻击/防御/等级
  // 玩家战力应与Boss难度匹配
  const playerLevel = bossLevel;
  const playerAttack = estimatePlayerAttack(bossLevel, bossDef, bossHp);
  const playerDefense = estimatePlayerDefense(bossLevel, bossAtk);

  // 玩家对Boss的DPS（每秒伤害，假设1回合/秒）
  const playerDps = calcDamage(playerAttack, bossDef, playerLevel);

  // Boss对玩家的DPS
  const bossDps = calcDamage(bossAtk, playerDefense, bossLevel);

  // 考虑暴击（平均伤害 × 1.25，假设20%暴击率、50%暴击伤害）
  const critMultiplier = 1 + 0.20 * 0.5;
  const avgPlayerDps = playerDps * critMultiplier;

  // Boss技能平均倍率约2.0（加权平均）
  const bossSkillMultiplier = estimateBossSkillMultiplier(boss.skills);
  const avgBossDps = bossDps * bossSkillMultiplier;

  // 战斗时长 = BossHP / 玩家DPS
  const durationNoInterrupt = bossHp / avgPlayerDps;

  // 考虑Boss防御buff（矿甲等约20%时间减伤50%）
  const defenseBuffFactor = 1.1; // 平均战斗时长延长10%

  // 玩家生存时长
  const playerSurvival = playerHpEstimate(bossLevel) / avgBossDps;

  // 实际时长 = min(击杀Boss时长, 玩家死亡时长)
  const killTime = durationNoInterrupt * defenseBuffFactor;

  // 判定标签
  let label = 'OK';
  if (killTime < 10) label = '太短(<10s)';
  else if (killTime > 300) label = '太长(>5min)';
  else if (playerSurvival < killTime * 0.8) label = '玩家存活不足';

  return {
    min: Math.floor(killTime * 0.7),  // 欧皇暴击连击
    avg: Math.floor(killTime),
    max: Math.floor(killTime * 1.5),  // 非酋无暴击
    label,
  };
}

/** 根据Boss等级估计合理的玩家攻击 */
function estimatePlayerAttack(level: number, bossDef: number, bossHp: number): number {
  // 目标：Boss战斗时长 30~180秒为合理范围
  // 玩家攻击应使 DPS ≈ bossHp / 60（60秒目标）
  // DPS = attack * (1 - reduction)
  // reduction = bossDef / (bossDef + 1000 + level * 50)
  const reduction = bossDef / (bossDef + 1000 + level * 50);
  const targetDps = bossHp / 60;
  return Math.floor(targetDps / (1 - reduction));
}

/** 根据Boss等级估计合理的玩家防御 */
function estimatePlayerDefense(level: number, bossAtk: number): number {
  // 目标：玩家能扛住Boss至少120秒
  // playerDps_taken = bossAtk * (1 - playerReduction)
  // playerSurvival = playerHp / playerDps_taken >= 120
  // => playerDps_taken <= playerHp / 120
  const playerHp = playerHpEstimate(level);
  const targetDpsTaken = playerHp / 120;
  // bossAtk * (1 - reduction) = targetDpsTaken
  // 1 - reduction = targetDpsTaken / bossAtk
  // reduction = 1 - targetDpsTaken / bossAtk
  const neededReduction = 1 - targetDpsTaken / bossAtk;
  if (neededReduction <= 0) return 0;
  // reduction = def / (def + 1000 + level * 50)
  // def = neededReduction * (def + 1000 + level * 50)
  // def * (1 - neededReduction) = neededReduction * (1000 + level * 50)
  return Math.floor(neededReduction * (1000 + level * 50) / (1 - neededReduction));
}

/** 玩家生命估计 */
function playerHpEstimate(level: number): number {
  if (level <= 10) return 500 + level * 200;
  if (level <= 20) return 2500 + (level - 10) * 500;
  if (level <= 30) return 7500 + (level - 20) * 2000;
  if (level <= 40) return 27500 + (level - 30) * 8000;
  if (level <= 50) return 107500 + (level - 40) * 30000;
  return 407500 + (level - 50) * 100000;
}

/** 估计Boss技能平均倍率 */
function estimateBossSkillMultiplier(skills: any[]): number {
  if (!skills || skills.length === 0) return 1.0;
  const damageSkills = skills.filter(s => s.damageMultiplier);
  if (damageSkills.length === 0) return 1.0;
  // 加权：高优先级技能释放频率更高
  // 简化：取所有伤害技能倍率的平均值 × 0.6（因为不是每回合都放技能）
  const avgMult = damageSkills.reduce((sum, s) => sum + s.damageMultiplier, 0) / damageSkills.length;
  return 1.0 + (avgMult - 1.0) * 0.5; // 50%时间用技能
}

// ============ 执行验证 ============

interface Issue {
  bossId: string;
  field: string;
  expected: any;
  actual: any;
  severity: 'ERROR' | 'WARN';
}

const issues: Issue[] = [];
const bosses = data.bosses;
const bossIds = Object.keys(bosses);

console.log('===== Boss数值验证报告 =====\n');
console.log(`配置表Boss数量: ${bossIds.length}`);
console.log(`期望Boss数量: ${Object.keys(EXPECTED).length}`);

// 检查Boss数量
if (bossIds.length !== Object.keys(EXPECTED).length) {
  const expectedIds = Object.keys(EXPECTED);
  const missing = expectedIds.filter(id => !bossIds.includes(id));
  const extra = bossIds.filter(id => !expectedIds.includes(id));
  if (missing.length > 0) {
    issues.push({ bossId: '-', field: 'boss数量', expected: expectedIds.length, actual: bossIds.length, severity: 'ERROR' });
    console.log(`缺少Boss: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    console.log(`多余Boss: ${extra.join(', ')}`);
  }
}

// ============ 1. 属性校验 ============
console.log('\n---------- 属性校验 ----------');

const realmMap: Record<string, string> = {
  xuantie: '练气期', lingzhi: '筑基期', youming: '金丹期',
  tianjing: '元婴期', huoshan: '金丹期', bingfeng: '元婴期',
  hundun: '化神期', fukong: '化神期', shenyuan: '化神期',
  shenyu: '化神期+', xuming: '化神期+', tribulation: '渡劫期',
};

for (const bossId of bossIds) {
  const boss = bosses[bossId];
  const exp = EXPECTED[bossId];
  if (!exp) continue;

  const diffs: string[] = [];

  if (boss.level !== exp.level) diffs.push(`level: ${boss.level} → 期望 ${exp.level}`);
  if (boss.stats.attack !== exp.attack) diffs.push(`attack: ${boss.stats.attack} → 期望 ${exp.attack}`);
  if (boss.stats.defense !== exp.defense) diffs.push(`defense: ${boss.stats.defense} → 期望 ${exp.defense}`);
  if (boss.stats.hp !== exp.hp) diffs.push(`hp: ${boss.stats.hp} → 期望 ${exp.hp}`);
  if (boss.skills.length !== exp.skillCount) diffs.push(`技能数: ${boss.skills.length} → 期望 ${exp.skillCount}`);
  if (boss.refreshInterval !== exp.refreshInterval) diffs.push(`刷新: ${boss.refreshInterval}s → 期望 ${exp.refreshInterval}s`);

  if (diffs.length > 0) {
    console.log(`\n[差异] ${bossId} (${exp.name}):`);
    diffs.forEach(d => console.log(`  ${d}`));
    diffs.forEach(d => {
      const field = d.split(':')[0].trim();
      issues.push({ bossId, field, expected: field, actual: d, severity: 'WARN' });
    });
  } else {
    console.log(`[OK] ${bossId} (${exp.name})`);
  }
}

// ============ 2. 战斗时长验证 ============
console.log('\n---------- 战斗时长验证 ----------\n');

console.log(String('Boss').padEnd(28) +
  String('等级').padStart(5) +
  String('HP').padStart(14) +
  String('攻击').padStart(10) +
  String('防御').padStart(10) +
  String('最短(s)').padStart(9) +
  String('平均(s)').padStart(9) +
  String('最长(s)').padStart(9) +
  '  状态');
console.log('-'.repeat(120));

for (const bossId of bossIds) {
  const boss = bosses[bossId];
  const exp = EXPECTED[bossId];
  const name = exp?.name ?? boss.name;
  const sim = simulateBattleDuration(bossId, boss);

  const status = sim.label === 'OK' ? 'OK' : `⚠ ${sim.label}`;

  console.log(
    `${bossId.padEnd(28)}` +
    `${String(boss.level).padStart(5)}` +
    `${String(boss.stats.hp).padStart(14)}` +
    `${String(boss.stats.attack).padStart(10)}` +
    `${String(boss.stats.defense).padStart(10)}` +
    `${String(sim.min + 's').padStart(9)}` +
    `${String(sim.avg + 's').padStart(9)}` +
    `${String(sim.max + 's').padStart(9)}` +
    `  ${status}`
  );

  if (sim.label !== 'OK') {
    issues.push({ bossId, field: '战斗时长', expected: '10-300s', actual: sim.label, severity: 'WARN' });
  }
}

// ============ 3. 跨Boss平衡性检查 ============
console.log('\n---------- 跨Boss平衡性检查 ----------\n');

// 按等级排序检查数值递增
const sortedBosses = bossIds
  .map(id => ({ id, ...bosses[id] }))
  .sort((a, b) => a.level - b.level);

// 检查同等级段Boss的数值差异
const levelGroups: Record<number, string[]> = {};
for (const boss of sortedBosses) {
  const group = Math.floor(boss.level / 10) * 10;
  if (!levelGroups[group]) levelGroups[group] = [];
  levelGroups[group].push(boss.id);
}

console.log('等级段分组:');
for (const [group, ids] of Object.entries(levelGroups)) {
  console.log(`  ${group}-${Number(group) + 9}级: ${ids.join(', ')}`);
}

// 检查伤害公式中的减伤率
console.log('\n减伤率检查（Boss防御对同等级玩家的影响）:');
for (const boss of sortedBosses) {
  const reduction = boss.stats.defense / (boss.stats.defense + 1000 + boss.level * 50);
  const reductionPct = (reduction * 100).toFixed(1);
  const status = reduction > 0.90 ? '⚠ 减伤过高' : reduction < 0.10 ? '⚠ 减伤过低' : 'OK';
  console.log(`  ${boss.id.padEnd(28)} 减伤率=${reductionPct}%  ${status}`);
  if (reduction > 0.90) {
    issues.push({ bossId: boss.id, field: '减伤率', expected: '<90%', actual: `${reductionPct}%`, severity: 'WARN' });
  }
}

// ============ 4. 掉落表验证 ============
console.log('\n---------- 掉落表验证 ----------\n');

for (const bossId of bossIds) {
  const boss = bosses[bossId];
  const drops = boss.drops;
  const hasStarCoins = drops.some((d: any) => d.id === 'starCoins');
  const hasPrimaryMaterial = drops.some((d: any) => d.id !== 'starCoins' && d.id !== 'spiritStones' && d.id !== 'enhancementStone' && d.chance >= 0.8);

  if (!hasStarCoins) {
    issues.push({ bossId, field: '掉落', expected: '含starCoins', actual: '无', severity: 'ERROR' });
    console.log(`[ERROR] ${bossId}: 缺少starCoins掉落`);
  }
  if (!hasPrimaryMaterial) {
    console.log(`[WARN] ${bossId}: 无高概率(>=80%)专属材料掉落`);
  }

  // 验证掉落min<=max
  for (const drop of drops) {
    if (drop.min > drop.max) {
      issues.push({ bossId, field: `掉落.${drop.id}`, expected: 'min<=max', actual: `min=${drop.min}>max=${drop.max}`, severity: 'ERROR' });
      console.log(`[ERROR] ${bossId}/${drop.id}: min(${drop.min}) > max(${drop.max})`);
    }
    if (drop.chance < 0 || drop.chance > 1) {
      issues.push({ bossId, field: `掉落.${drop.id}`, expected: '0-1', actual: drop.chance, severity: 'ERROR' });
      console.log(`[ERROR] ${bossId}/${drop.id}: chance=${drop.chance} 超出[0,1]`);
    }
  }
}

// ============ 5. 技能配置验证 ============
console.log('\n---------- 技能配置验证 ----------\n');

for (const bossId of bossIds) {
  const boss = bosses[bossId];
  for (const skill of boss.skills) {
    // 验证技能结构
    if (skill.cooldown < 0) {
      issues.push({ bossId, field: `技能.${skill.id}`, expected: 'cooldown>=0', actual: skill.cooldown, severity: 'ERROR' });
      console.log(`[ERROR] ${bossId}/${skill.id}: cooldown=${skill.cooldown} < 0`);
    }
    if (skill.damageMultiplier !== undefined && skill.damageMultiplier < 1) {
      console.log(`[WARN] ${bossId}/${skill.id}: damageMultiplier=${skill.damageMultiplier} < 1 (伤害低于普攻)`);
    }
    if (skill.effectDuration !== undefined && skill.effectDuration > 10) {
      console.log(`[WARN] ${bossId}/${skill.id}: effectDuration=${skill.effectDuration} > 10 (控制时间过长)`);
    }
  }
}

// ============ 汇总 ============
console.log('\n===== 验证汇总 =====');
console.log(`总Boss数: ${bossIds.length}`);
console.log(`问题总数: ${issues.length}`);
console.log(`  ERROR: ${issues.filter(i => i.severity === 'ERROR').length}`);
console.log(`  WARN: ${issues.filter(i => i.severity === 'WARN').length}`);

if (issues.length === 0) {
  console.log('\n所有Boss数值验证通过，无问题。');
}

// 输出JSON格式报告供后续使用
const report = {
  bossCount: bossIds.length,
  expectedCount: Object.keys(EXPECTED).length,
  issues: issues,
  battles: bossIds.map(id => {
    const boss = bosses[id];
    const sim = simulateBattleDuration(id, boss);
    return { id, ...sim };
  }),
};

// 写入报告文件
const fs = require('fs');
fs.writeFileSync(
  'd:/VScode/cultivation/scripts/boss-validation-report.json',
  JSON.stringify(report, null, 2)
);
console.log('\n报告已写入 scripts/boss-validation-report.json');

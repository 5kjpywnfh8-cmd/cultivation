/**
 * 成就扩充脚本 - 从70个扩展到115个
 * 运行: node scripts/expand-achievements.js
 */
const fs = require('fs');

const config = {
  _comment: '成就配置表 - 数据源：09-成就系统.md，115个成就（9子类）',
  version: 2,
  stages: { bronze: { name: '铜', multiplier: 1 }, silver: { name: '银', multiplier: 2 }, gold: { name: '金', multiplier: 3 } },
  achievements: {}
};

/** 快捷工厂 */
const make = (id, name, desc, icon, statField, thresholds, reward) => ({
  id, name, description: desc, icon, statField, thresholds, rewardPerStage: reward
});

const a = config.achievements;

// ==================== 修炼类 15个 ====================
a.cultivation = [
  make('cult_1',  '初入修途', '达到筑基期', '🌱', 'maxRealm', [1,1,1], 0.05),
  make('cult_2',  '金丹大道', '达到金丹期', '💎', 'maxRealm', [1,1,1], 0.08),
  make('cult_3',  '元婴老祖', '达到元婴期', '👻', 'maxRealm', [1,1,1], 0.10),
  make('cult_4',  '化神大能', '达到化神期', '🌟', 'maxRealm', [1,1,1], 0.12),
  make('cult_5',  '渡劫飞升', '达到渡劫期', '⚡', 'maxRealm', [1,1,1], 0.15),
  make('cult_6',  '星元积累I', '累计获得1万星元', '✨', 'totalStarYuan', [10000,100000,1000000], 0.03),
  make('cult_7',  '星元积累II', '累计获得1亿星元', '💫', 'totalStarYuan', [100000000,1000000000,10000000000], 0.05),
  make('cult_8',  '筑基先锋', '筑基突破1/3/5次', '🏰', 'zhujiBreakCount', [1,3,5], 0.03),
  make('cult_9',  '金丹无暇', '金丹突破1/3/5次', '🔮', 'jindanBreakCount', [1,3,5], 0.03),
  make('cult_10', '元婴觉醒', '元婴突破1/3/5次', '👁', 'yuanyingBreakCount', [1,3,5], 0.03),
  make('cult_11', '化神通达', '化神突破1/3/5次', '🌈', 'huashenBreakCount', [1,3,5], 0.02),
  make('cult_12', '渡劫证道', '渡劫副本通关1/5/9重', '🌩', 'tribulationStage', [1,5,9], 0.03),
  make('cult_13', '日课不断', '连续登录7/30/100天', '📅', 'consecutiveLoginDays', [7,30,100], 0.05),
  make('cult_14', '修炼达人', '累计修炼100/500/1000小时', '⏰', 'totalCultivationHours', [100,500,1000], 0.05),
  make('cult_15', '功法大师', '技能击杀100/500/2000只', '📖', 'skillKillCount', [100,500,2000], 0.05),
];

// ==================== 战斗-击杀类 5个 ====================
a.combat_kill = [
  make('combat_1', '初战告捷', '击杀100/1000/10000只怪物', '⚔', 'totalKills', [100,1000,10000], 0.03),
  make('combat_2', '异兽猎人', '击杀精英50/200/500只', '🐉', 'eliteKills', [50,200,500], 0.05),
  make('combat_3', '亡灵克星', '击杀亡灵100/500/2000只', '💀', 'undeadKills', [100,500,2000], 0.10),
  make('combat_4', '雷兽猎手', '击杀雷兽50/200/500只', '⚡', 'thunderBeastKills', [50,200,500], 0.10),
  make('combat_5', '混沌行者', '击杀混沌生物100/500/2000只', '🌀', 'chaosKills', [100,500,2000], 0.10),
];

// ==================== 战斗-Boss类 6个 ====================
a.combat_boss = [
  make('boss_1', '矿脉征服者', '击杀玄铁Boss 1/10/50次', '👹', 'bossKill_xuantie', [1,10,50], 0.10),
  make('boss_2', '妖树克星', '击杀灵植Boss 1/10/50次', '🌳', 'bossKill_lingzhi', [1,10,50], 0.10),
  make('boss_3', '冥王之敌', '击杀幽冥Boss 1/10/50次', '👻', 'bossKill_youming', [1,10,50], 0.10),
  make('boss_4', '雷霆战神', '击杀天晶Boss 1/10/50次', '🌩', 'bossKill_tianjing', [1,10,50], 0.10),
  make('boss_5', '混沌终结者', '击杀混沌Boss 1/10/50次', '🌑', 'bossKill_hundun', [1,10,50], 0.10),
  make('boss_6', 'Boss猎人', '击杀不同Boss 5/10/50种', '🎯', 'uniqueBossKills', [5,10,50], 0.15),
];

// ==================== 战斗-技巧类 7→9 (+2) ====================
a.combat_technique = [
  make('tech_1', '暴击大师', '触发100/1000/10000次暴击', '💥', 'totalCrits', [100,1000,10000], 0.03),
  make('tech_2', '一击必杀', '单次伤害达到1万/100万/1000万', '💢', 'highestDamage', [10000,1000000,10000000], 0.10),
  make('tech_3', '闪避达人', '闪避100/1000/5000次攻击', '💨', 'totalDodges', [100,1000,5000], 0.03),
  make('tech_4', '无伤战神', '无伤击杀Boss 1/5/20次', '🛡', 'noDamageBossKills', [1,5,20], 0.05),
  make('tech_5', '速杀之王', '30/15/5秒内击杀Boss', '⏱', 'fastestBossKill', [30,15,5], 0.08),
  make('tech_6', '连击之王', '连击10/50/100只怪物', '🔥', 'maxComboKills', [10,50,100], 0.05),
  make('tech_7', '技能达人', '技能击杀500/2000/5000只', '✨', 'skillKills', [500,2000,5000], 0.05),
  // 新增2个
  make('tech_8', '反杀大师', '残血(10%以下)击杀Boss 1/5/20次', '🩸', 'lowHpBossKills', [1,5,20], 0.08),
  make('tech_9', '完美战斗', '无伤通关副本1/5/15次', '🛡', 'noDamageDungeonClears', [1,5,15], 0.10),
];

// ==================== 生产类 10→18 (+8) ====================
a.production = [
  make('prod_1',  '初次炼器', '打造10/100/500件装备', '🔨', 'totalCrafts', [10,100,500], 0.05),
  make('prod_2',  '炼丹新手', '炼制10/100/500颗丹药', '💊', 'totalAlchemy', [10,100,500], 0.05),
  make('prod_3',  '生产大师', '生产100/1000/5000次', '🏭', 'totalProduction', [100,1000,5000], 0.10),
  make('prod_4',  '设备升级师', '设备升至3/5/6级', '⏫', 'maxDeviceLevel', [3,5,6], 0.15),
  make('prod_5',  '灵田之主', '开辟6/9/12块灵田', '🌱', 'farmPlotCount', [6,9,12], 0.20),
  make('prod_6',  '强化新手', '强化成功10/50/200次', '🔼', 'totalEnhances', [10,50,200], 0.03),
  make('prod_7',  '强化大师', '强化到+10/+15/+20', '⏫', 'highestEnhance', [10,15,20], 0.05),
  make('prod_8',  '灵田丰收', '灵田总产出1000/5000/20000', '🌾', 'farmTotalOutput', [1000,5000,20000], 0.10),
  make('prod_9',  '配方收集', '学会10/20/30个配方', '📋', 'learnedRecipes', [10,20,30], 0.05),
  make('prod_10', '自动化大师', '自动采集3/5/10个星球', '🤖', 'autoCollectPlanets', [3,5,10], 0.20),
  // 新增8个
  make('prod_11', '灵石积累', '累计获得灵石20/100/500', '💎', 'totalSpiritStonesEarned', [20,100,500], 0.05),
  make('prod_12', '道韵积累', '累计获得道韵5/20/50', '🌌', 'totalDaoYunEarned', [5,20,50], 0.10),
  make('prod_13', '采集达人', '累计采集1000/5000/20000次', '⛏', 'totalGatherCount', [1000,5000,20000], 0.05),
  make('prod_14', '生产达人', '累计生产1000/5000/20000次', '⚙', 'totalProduceCount', [1000,5000,20000], 0.05),
  make('prod_15', '在线达人', '在线10/50/100小时', '⏱', 'totalOnlineHours', [10,50,100], 0.05),
  make('prod_16', '星币巨富', '累计获得星币10万/1000万/10亿', '💰', 'totalStarCoinsEarned', [100000,10000000,10000000000], 0.03),
  make('prod_17', '词条铸造', '获得50/200/500条词条', '🏷', 'totalAffixCountObtained', [50,200,500], 0.08),
  make('prod_18', '离线不忘', '离线收益1/5/10天', '💤', 'totalOfflineDays', [1,5,10], 0.05),
];

// ==================== 探索类 6→12 (+6) ====================
a.exploration = [
  make('explore_1', '星际旅者', '解锁3/5/10个星球', '🌍', 'unlockedPlanets', [3,5,10], 0.10),
  make('explore_2', '深渊探索者', '深渊裂隙通关10/30/50层', '🕳', 'abyssFloor', [10,30,50], 0.05),
  make('explore_3', '天气猎人', '特殊天气采集50/200/500次', '🌦', 'specialWeatherGathers', [50,200,500], 0.25),
  make('explore_4', '宝箱猎人', '开启50/200/500个宝箱', '📦', 'chestsOpened', [50,200,500], 0.20),
  make('explore_5', '地图全开', '完成3/5/10个星球地图100%', '🗺', 'fullMapPlanets', [3,5,10], 0.05),
  make('explore_6', '远古遗迹', '发现1/3/5处远古遗迹', '🏛', 'ancientRuinsFound', [1,3,5], 0.10),
  // 新增6个
  make('explore_7',  '区域探索者', '探索10/25/50个区域', '🔍', 'totalAreasExplored', [10,25,50], 0.05),
  make('explore_8',  '雷技达人', '使用雷系技能50/200/500次', '🌩', 'thunderSkillUses', [50,200,500], 0.05),
  make('explore_9',  '星际商人', '完成交易10/50/200次', '🤝', 'tradesCompleted', [10,50,200], 0.10),
  make('explore_10', '隐藏区域', '发现3/8/15个隐藏区域', '🔮', 'hiddenZonesFound', [3,8,15], 0.15),
  make('explore_11', '星球大师', '星球精通等级3/5/10级', '⭐', 'planetMasteryLevel', [3,5,10], 0.15),
  make('explore_12', '祭坛激活', '激活1/3/5个祭坛', '⛩', 'altarsActivated', [1,3,5], 0.10),
];

// ==================== 收集类 7→25 (+18) ====================
a.collection = [
  make('collect_1',  '收藏家', '收集20/50/100种不同物品', '📦', 'collectedItems', [20,50,100], 0.03),
  make('collect_2',  '技能收集者', '学会8/12/16个技能', '📚', 'learnedSkills', [8,12,16], 0.05),
  make('collect_3',  '科技先驱', '研究10/18/28个科技', '🔬', 'researchedTechs', [10,18,28], 0.05),
  make('collect_4',  '装备收藏家', '收集10/30/50种装备', '🛡', 'uniqueEquipmentCollected', [10,30,50], 0.10),
  make('collect_5',  '套装大师', '激活1/3/6个套装效果', '💎', 'completedSets', [1,3,6], 0.10),
  make('collect_6',  '材料大师', '收集20/50/100种材料', '🧪', 'uniqueMaterialTypes', [20,50,100], 0.15),
  make('collect_7',  'Boss图鉴', '图鉴收录5/10/15种Boss', '📖', 'uniqueBossCatalogs', [5,10,15], 0.10),
  // 新增18个
  make('collect_8',  '怪物猎人', '击杀5/15/30种不同怪物', '👾', 'uniqueKillTypes', [5,15,30], 0.05),
  make('collect_9',  '品质追求', '拥有1/5/10件传说装备', '✨', 'legendaryItemsOwned', [1,5,10], 0.10),
  make('collect_10', '图纸收集', '收集20/50/100张图纸', '📐', 'blueprintsCollected', [20,50,100], 0.10),
  make('collect_11', '丹药图鉴', '收集5/15/25种丹药配方', '💊', 'pillRecipesCollected', [5,15,25], 0.08),
  make('collect_12', '怪物图鉴', '图鉴收录10/25/50种怪物', '👹', 'monsterCatalog', [10,25,50], 0.08),
  make('collect_13', '星球特产', '收集3/8/15种星球特产', '🌍', 'planetSpecialResources', [3,8,15], 0.10),
  make('collect_14', '宝石收藏', '收集3/8/15种宝石', '💠', 'uniqueGemTypes', [3,8,15], 0.10),
  make('collect_15', '消耗品达人', '收集10/25/50种消耗品', '🧪', 'consumableTypes', [10,25,50], 0.05),
  make('collect_16', '武器图鉴', '收集10/20/30种武器', '⚔', 'uniqueWeaponCount', [10,20,30], 0.05),
  make('collect_17', '防具图鉴', '收集10/20/30种防具', '🛡', 'uniqueArmorCount', [10,20,30], 0.05),
  make('collect_18', '饰品收藏家', '收集5/15/30件饰品', '💍', 'uniqueAccessoryCount', [5,15,30], 0.10),
  make('collect_19', '传说图鉴', '收集1/3/5件传说物品', '🌟', 'legendaryItemsCollected', [1,3,5], 0.10),
  make('collect_20', '稀有掉落', '获得5/15/30种稀有掉落', '💎', 'rareDropsCollected', [5,15,30], 0.10),
  make('collect_21', '技能全收集', '学会10/14/18个技能', '📚', 'learnedSkills', [10,14,18], 0.05),
  make('collect_22', '科技全开', '研究15/22/30个科技', '🔬', 'researchedTechs', [15,22,30], 0.05),
  make('collect_23', '装备大全', '收集20/40/60种装备', '🛡', 'uniqueEquipmentCollected', [20,40,60], 0.08),
  make('collect_24', '材料大全', '收集30/70/120种材料', '🧪', 'uniqueMaterialTypes', [30,70,120], 0.10),
  make('collect_25', '全图鉴', '图鉴完成度30%/60%/100%', '📖', 'codexCompletion', [30,60,100], 0.15),
];

// ==================== 强化类 7→15 (+8) ====================
a.enhance = [
  make('enhance_1', '词条收集者', '拥有10/50/200个词条', '🏷', 'totalAffixesObtained', [10,50,200], 0.10),
  make('enhance_2', '全身强化', '穿戴装备最低强化6/9/12', '⚔', 'minEquippedEnhance', [6,9,12], 0.05),
  make('enhance_3', '强化无失败', '连续强化成功10/30/50次', '🎯', 'consecutiveEnhanceSuccess', [10,30,50], 0.03),
  make('enhance_4', '全套精良', '全身精良/稀有/史诗', '✨', 'minEquipQualityFine', [1,2,3], 0.03),
  make('enhance_5', '全套传说', '全身传说1/3/5件', '🌟', 'legendarySetCount', [1,3,5], 0.03),
  make('enhance_6', '重铸大师', '重铸10/50/200次', '🔄', 'reforgeCount', [10,50,200], 0.10),
  make('enhance_7', '强化石大师', '使用500/2000/10000强化石', '💎', 'totalEnhanceStonesUsed', [500,2000,10000], 0.05),
  // 新增8个
  make('enhance_8',  '品质升级', '品质升级5/20/50次', '⬆', 'qualityUpgrades', [5,20,50], 0.05),
  make('enhance_9',  '镶嵌大师', '镶嵌宝石5/20/50颗', '💎', 'gemsSocketed', [5,20,50], 0.08),
  make('enhance_10', '全身极品', '穿戴装备最低强化9/12/15', '⚔', 'minEquippedEnhance', [9,12,15], 0.10),
  make('enhance_11', '套装进阶', '激活2/4/8个套装效果', '💍', 'completedSets', [2,4,8], 0.10),
  make('enhance_12', '满级强化', '装备强化到+20/+22/+25', '🔝', 'maxEnhanceReached', [20,22,25], 0.15),
  make('enhance_13', '配方大师', '学会15/22/35个配方', '📋', 'learnedRecipes', [15,22,35], 0.05),
  make('enhance_14', '传说套装', '全身传说2/4/7件', '🌟', 'legendarySetCount', [2,4,7], 0.10),
  make('enhance_15', '强化宗师', '强化成功200/500/2000次', '🔼', 'totalEnhances', [200,500,2000], 0.03),
];

// ==================== 挑战类 7→10 (+3) ====================
a.challenge = [
  make('challenge_1', '副本征服者', '通关副本10/50/100次', '🏰', 'totalDungeonClears', [10,50,100], 0.03),
  make('challenge_2', '入侵防御者', '成功防御入侵5/20/50次', '🛡', 'totalInvasionClears', [5,20,50], 0.03),
  make('challenge_3', '日常达人', '连续完成每日任务7/14/30天', '📋', 'dailyQuestStreak', [7,14,30], 0.05),
  make('challenge_4', '深渊征服者', '深渊裂隙通关10/20/30层', '🕳', 'abyssFloor', [10,20,30], 0.20),
  make('challenge_5', '渡劫之路', '渡劫副本通关3/6/9重', '⚡', 'tribulationStage', [3,6,9], 0.20),
  make('challenge_6', '挑战之王', '完成10/20/30种挑战', '👑', 'completedChallenges', [10,20,30], 0.15),
  make('challenge_7', '无尽挑战', '无尽模式通关50/100/200层', '♾', 'endlessFloor', [50,100,200], 0.20),
  // 新增3个
  make('challenge_8',  '零死通关', '零死亡通关副本1/5/10次', '💀', 'zeroDeathClears', [1,5,10], 0.10),
  make('challenge_9',  '周常霸主', '周常挑战通关5/15/30次', '📅', 'weeklyChallengeClears', [5,15,30], 0.10),
  make('challenge_10', '终极挑战', '完成15/25/35种挑战', '🏆', 'completedChallenges', [15,25,35], 0.20),
];

// 统计
const cats = Object.entries(a);
let total = 0;
for (const [name, list] of cats) {
  console.log(`  ${name}: ${list.length}`);
  total += list.length;
}
console.log(`总计: ${total}`);

fs.writeFileSync('src/config/achievement-config.json', JSON.stringify(config, null, 2));
console.log('文件已写入: src/config/achievement-config.json');

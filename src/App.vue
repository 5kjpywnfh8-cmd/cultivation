<script setup lang="ts">
/**
 * 星渊仙途 - 根组件
 *
 * 负责整体布局：顶栏、侧边导航、内容区、底栏。
 * 集成所有系统，管理游戏状态。
 */
import { ref, reactive, onMounted, onUnmounted, computed } from 'vue';
import { createNewPlayerState } from './core/GameState';
import type { PlayerState, DeviceType } from './core/GameState';
import { EventBus } from './core/EventBus';
import { GameLoop } from './core/GameLoop';

// 系统
import { RealmSystem } from './systems/RealmSystem';
import { PlanetSystem } from './systems/PlanetSystem';
import { ResourceSystem } from './systems/ResourceSystem';
import { EquipmentSystem } from './systems/EquipmentSystem';
import { EnhanceSystem } from './systems/EnhanceSystem';
import { CombatSystem } from './systems/CombatSystem';
import { ShopSystem } from './systems/ShopSystem';
import { SaveSystem } from './systems/SaveSystem';
import { TransportSystem } from './systems/TransportSystem';

// UI
import RealmPanel from './ui/RealmPanel.vue';
import PlanetPanel from './ui/PlanetPanel.vue';
import EquipmentPanel from './ui/EquipmentPanel.vue';
import EnhancePanel from './ui/EnhancePanel.vue';
import CombatPanel from './ui/CombatPanel.vue';
import ShopPanel from './ui/ShopPanel.vue';
import TutorialPanel from './ui/TutorialPanel.vue';
import AdminPanel from './ui/AdminPanel.vue';

// 引导系统
import { TutorialSystem } from './systems/TutorialSystem';
// 天气系统
import { WeatherSystem } from './systems/WeatherSystem';
// 生产系统
import { ProductionSystem } from './systems/ProductionSystem';
import ProductionPanel from './ui/ProductionPanel.vue';
// 管理员系统
import { AdminSystem } from './systems/AdminSystem';
// 词条系统
import { AffixSystem } from './systems/AffixSystem';
// 套装系统
import { SetBonusSystem } from './systems/SetBonusSystem';
// 灵田系统
import { FarmSystem } from './systems/FarmSystem';
import FarmPanel from './ui/FarmPanel.vue';
// 副本系统
import { DungeonSystem } from './systems/DungeonSystem';
import DungeonPanel from './ui/DungeonPanel.vue';
// 任务系统
import { QuestSystem } from './systems/QuestSystem';
import QuestPanel from './ui/QuestPanel.vue';
// 科技树系统
import { TechTreeSystem } from './systems/TechTreeSystem';
import TechTreePanel from './ui/TechTreePanel.vue';
// 技能系统
import { SkillSystem } from './systems/SkillSystem';
import SkillPanel from './ui/SkillPanel.vue';
// 入侵防御系统
import { InvasionSystem } from './systems/InvasionSystem';
import InvasionPanel from './ui/InvasionPanel.vue';
// 每日任务系统
import { DailyQuestSystem } from './systems/DailyQuestSystem';
import DailyQuestPanel from './ui/DailyQuestPanel.vue';
// 防御设施系统
import { DefenseSystem } from './systems/DefenseSystem';
import DefensePanel from './ui/DefensePanel.vue';
// 套装面板
import SetBonusPanel from './ui/SetBonusPanel.vue';
// 成就系统
import { AchievementSystem } from './systems/AchievementSystem';
import AchievementPanel from './ui/AchievementPanel.vue';
// 天气面板
import WeatherPanel from './ui/WeatherPanel.vue';
// 二周目系统
import { CycleSystem } from './systems/CycleSystem';
// 无尽模式系统
import { EndlessSystem } from './systems/EndlessSystem';
import EndlessPanel from './ui/EndlessPanel.vue';
import Toast from './ui/Toast.vue';

// 配置
import realmStatsData from './config/realm-stats.json';
import equipmentTemplates from './config/equipment-templates.json';
import planetConfig from './config/planet-config.json';
import monsterTemplates from './config/monster-templates.json';
import shopConfig from './config/shop-config.json';
import enhanceConfig from './config/enhance-config.json';
import questConfig from './config/quest-config.json';
import techTreeConfig from './config/tech-tree.json';
import skillTemplates from './config/skill-templates.json';
import invasionWavesConfig from './config/invasion-waves.json';
import defenseFacilitiesConfig from './config/defense-facilities.json';
import achievementConfig from './config/achievement-config.json';
import titleConfig from './config/title-config.json';
import setBonusConfig from './config/set-bonus.json';
import type { PlanetConfigData, MonsterTemplatesData, EnhanceConfigData } from './config/types';

// 冻结配置对象，防止意外修改
Object.freeze(realmStatsData);
Object.freeze(equipmentTemplates);
Object.freeze(planetConfig);
Object.freeze(monsterTemplates);
Object.freeze(shopConfig);
Object.freeze(enhanceConfig);

// ==================== 状态初始化 ====================

const state = ref<PlayerState>(createNewPlayerState());
const events = new EventBus();
const gameLoop = new GameLoop();

// ==================== 系统初始化 ====================

const realmSystem = new RealmSystem(state.value, events, realmStatsData.levels);
const planetSystem = new PlanetSystem(state.value, events);
const planetData = planetConfig as unknown as PlanetConfigData;
const monsterData = monsterTemplates as unknown as MonsterTemplatesData;
const enhanceData = enhanceConfig as unknown as EnhanceConfigData;

const resourceSystem = new ResourceSystem(
  state.value, events, planetSystem, realmSystem,
  planetData.planets,
);
const affixSystem = new AffixSystem(state.value, events);
const setBonusSystem = new SetBonusSystem(state.value, {
  setBonuses: setBonusConfig.setBonuses as any,
});
const equipmentSystem = new EquipmentSystem(
  state.value, events,
  equipmentTemplates.templates as Record<string, { id: string; name: string; slot: 'weapon' | 'helmet' | 'armor' | 'gauntlet' | 'boot' | 'talisman'; realm: string; requiredMaterials: Record<string, number>; requiredStarCoins: number }>,
  affixSystem,
  setBonusSystem,
);
const enhanceSystem = new EnhanceSystem(state.value, events, enhanceData, affixSystem);
const combatSystem = new CombatSystem(
  state.value, events,
  monsterData.monsters,
  monsterData.bosses,
);
const shopSystem = new ShopSystem(
  state.value, events,
  shopConfig.categories as Record<string, { name: string; items: Record<string, { id: string; name: string; type: 'resource' | 'skill'; giveItems?: Record<string, number>; skillId?: string; price: { starCoins?: number; spiritStones?: number; daoYun?: number }; unlockCondition?: { level: number } }> }>,
);
const saveSystem = new SaveSystem(state.value, events);
const transportSystem = new TransportSystem(state.value, events);
const weatherSystem = new WeatherSystem(state.value, events);
const tutorialSystem = reactive(new TutorialSystem(state.value, events)) as InstanceType<typeof TutorialSystem>;

// 加载生产配方
import recipeConfigData from './config/recipe-config.json';
const productionSystem = new ProductionSystem(
  state.value, events,
  recipeConfigData.recipes as Record<string, { id: string; name: string; device: DeviceType; inputs: Record<string, number>; output: Record<string, number>; baseTime: number; unlockCondition: { level: number } | null }>,
  recipeConfigData.devices as Record<string, { id: string; name: string; unlockCondition: { level: number } | null; maxLevel: number; speedBonusPerLevel: number }>,
);

// 灵田系统
const farmSystem = new FarmSystem(state.value, events);
// 任务系统
const questSystem = new QuestSystem(
  state.value, events,
  (questConfig as { quests: Record<string, { id: string; chapter: number; name: string; description: string; objectives: { type: string; target: string; count: number }[]; rewards: { starCoins?: number; spiritStones?: number; items?: Record<string, number> }; unlockCondition?: { level?: number; questId?: string } }> }).quests,
);
// 科技树系统
const techTreeSystem = new TechTreeSystem(
  state.value, events,
  (techTreeConfig as { nodes: Record<string, { id: string; name: string; branch: 'gather' | 'produce' | 'explore'; tier: number; cost: number; prerequisites: string[]; effects: Record<string, number> }> }).nodes,
);
// 注入科技树系统到生产系统（用于生产速度加成）
productionSystem.setTechTreeSystem(techTreeSystem);
// 技能系统
const skillSystem = new SkillSystem(
  state.value, events,
  skillTemplates.skills as unknown as Record<string, { id: string; name: string; type: 'active' | 'passive'; description: string; damageMultiplier?: number; cooldown: number; effects?: Record<string, number>; unlockCondition?: { level?: number; item?: string } }>,
);
// 注入被动技能加成到装备系统（用于属性计算）
equipmentSystem.getPassiveBonus = (effectType: string) => skillSystem.getPassiveBonus(effectType);
// 副本系统
const dungeonSystem = new DungeonSystem(state.value, events);
// 入侵防御系统
const invasionSystem = new InvasionSystem(state.value, events, {
  invasionTypes: invasionWavesConfig.invasionTypes as any,
});
// 每日任务系统
const dailyQuestSystem = new DailyQuestSystem(state.value, events);
// 防御设施系统
const defenseSystem = new DefenseSystem(state.value, events, {
  facilityConfigs: defenseFacilitiesConfig.facilityConfigs as any,
});
// 成就系统
const achievementSystem = new AchievementSystem(state.value, events, {
  achievements: Object.values(achievementConfig.achievements).flat() as any,
  titles: titleConfig.titles as any,
});
// 二周目系统
const cycleSystem = new CycleSystem(state.value, events);
// 无尽模式系统
const endlessSystem = new EndlessSystem(state.value, events);

// ==================== UI 状态 ====================

const currentRoute = ref('realm');
const showAdmin = ref(false);
const toastMessages = ref<{ id: number; text: string; type: 'info' | 'success' | 'error' | 'warning' }[]>([]);
let toastId = 0;

// 管理员系统
const adminSystem = new AdminSystem(state.value);

const routes = [
  { id: 'realm', icon: '👤', label: '境界' },
  { id: 'planet', icon: '🌍', label: '星球' },
  { id: 'equipment', icon: '🛡', label: '装备' },
  { id: 'enhance', icon: '🔨', label: '强化' },
  { id: 'setBonus', icon: '💎', label: '套装' },
  { id: 'production', icon: '🏭', label: '生产' },
  { id: 'farm', icon: '🌱', label: '灵田' },
  { id: 'combat', icon: '⚔', label: '战斗' },
  { id: 'dungeon', icon: '🏰', label: '副本' },
  { id: 'invasion', icon: '🏴', label: '入侵' },
  { id: 'defense', icon: '🏗', label: '防御' },
  { id: 'quest', icon: '📜', label: '任务' },
  { id: 'dailyQuest', icon: '📋', label: '每日' },
  { id: 'achievement', icon: '🏆', label: '成就' },
  { id: 'skill', icon: '✨', label: '技能' },
  { id: 'tech', icon: '🔬', label: '科技' },
  { id: 'shop', icon: '🛒', label: '商店' },
  { id: 'weather', icon: '🌤', label: '天气' },
  { id: 'cycle', icon: '🔄', label: '周目' },
  { id: 'endless', icon: '♾', label: '无尽' },
];

// ==================== 计算属性 ====================

const realmDisplay = computed(() => {
  const r = state.value.realm;
  return `${r.realm}${r.tier}阶`;
});

// ==================== 事件处理 ====================

function handleBreakthrough() {
  realmSystem.breakthrough();
}

function handleGather(resourceId: string) {
  resourceSystem.manualGather(resourceId);
}

function handleSwitchPlanet(planetId: string) {
  planetSystem.switchPlanet(planetId as 'origin' | 'xuantie' | 'lingzhi' | 'youming' | 'tianjing' | 'huoshan' | 'bingfeng' | 'hundun' | 'fukong' | 'shenyuan');
}

function handleToggleAutoCollect() {
  const planetId = planetSystem.getCurrentPlanet();
  resourceSystem.toggleAutoCollect(planetId);
}

function handleEquip(equipmentId: string) {
  equipmentSystem.equip(equipmentId);
}

function handleUnequip(slot: string) {
  equipmentSystem.unequip(slot as 'weapon' | 'helmet' | 'armor' | 'gauntlet' | 'boot' | 'talisman');
}

function handleDismantle(equipmentId: string) {
  equipmentSystem.dismantle(equipmentId);
}

function handleSellEquipment(equipmentId: string) {
  equipmentSystem.sell(equipmentId);
}

function handleEnhance(equipmentId: string) {
  const result = enhanceSystem.enhance(equipmentId);
  if (result) {
    showToast(result.message, result.success ? 'success' : 'error');
  }
}

function handleChallengeBoss(bossId: string) {
  combatSystem.challengeBoss(bossId);
}

function handleChallengeDungeon(dungeonId: string) {
  const result = dungeonSystem.challengeDungeon(dungeonId as 'stardustMine' | 'herbGarden' | 'netherTrial' | 'thunderRealm' | 'chaosVision' | 'abyssRift' | 'tribulation' | 'ancientTrial');
  if (result) {
    if (result.victory) {
      showToast(`副本通关！获得 ${result.spiritStones} 灵石`, 'success');
    } else {
      showToast('副本失败，战力不足', 'error');
    }
  }
}

function handleEndlessChallenge() {
  const result = endlessSystem.challengeNextFloor();
  if (result) {
    if (result.victory) {
      showToast(`第 ${result.floor} 层通关！`, 'success');
    } else {
      showToast(`第 ${result.floor} 层失败，从第 ${Math.floor((result.floor - 1) / 10) * 10} 层重新开始`, 'error');
    }
  }
}

function handleShopBuy(itemId: string, count: number) {
  const success = shopSystem.buy(itemId, count);
  if (success) {
    showToast('购买成功', 'success');
  } else {
    showToast('购买失败', 'error');
  }
}

function handleShopSell(itemId: string, count: number) {
  const success = shopSystem.sell(itemId, count);
  if (success) {
    showToast('出售成功', 'success');
  }
}

function handleCraft(templateId: string) {
  const result = equipmentSystem.craft(templateId);
  if (result) {
    showToast(`打造成功：${result.name}`, 'success');
  } else {
    showToast('打造失败：材料不足', 'error');
  }
}

// ==================== Toast ====================

function showToast(text: string, type: 'info' | 'success' | 'error' | 'warning' = 'info', duration = 2000) {
  const id = ++toastId;
  toastMessages.value.push({ id, text, type });
  setTimeout(() => {
    toastMessages.value = toastMessages.value.filter(t => t.id !== id);
  }, duration);
}

function dismissToast(id: number) {
  toastMessages.value = toastMessages.value.filter(t => t.id !== id);
}

// ==================== 生产系统 ====================

function handleProduce(recipeId: string) {
  const success = productionSystem.startProduction(recipeId);
  if (success) {
    showToast('开始生产', 'success');
  } else {
    showToast('生产失败：材料不足或队列已满', 'error');
  }
}

function handleCollect(deviceType: string) {
  productionSystem.collectProduct(deviceType as DeviceType);
  showToast('已收取产物', 'success');
}

function handleUpgradeDevice(deviceType: string) {
  const success = productionSystem.upgradeDevice(deviceType as DeviceType);
  if (success) {
    showToast('设备升级成功', 'success');
  } else {
    showToast('升级失败：星币不足', 'error');
  }
}

// ==================== 灵田系统 ====================

function handlePlantSeed(plotId: number, seedId: string) {
  const success = farmSystem.plantSeed(plotId, seedId);
  if (success) {
    showToast('种植成功', 'success');
  } else {
    showToast('种植失败：种子不足或星币不足', 'error');
  }
}

function handleHarvest(plotId: number) {
  const result = farmSystem.harvest(plotId);
  if (result) {
    showToast(`收获 ${result.name} x${result.amount}`, 'success');
  }
}

function handleUnlockPlot() {
  const success = farmSystem.unlockPlot();
  if (success) {
    showToast('开辟灵田成功', 'success');
  } else {
    showToast('开辟失败：星币不足', 'error');
  }
}

function handleUpgradePlot(plotId: number) {
  const success = farmSystem.upgradePlot(plotId);
  if (success) {
    showToast('灵田升级成功', 'success');
  } else {
    showToast('升级失败：材料不足', 'error');
  }
}

// ==================== 任务系统 ====================

function handleAcceptQuest(questId: string) {
  const success = questSystem.acceptQuest(questId);
  if (success) {
    showToast('接受任务', 'success');
  } else {
    showToast('接受失败', 'error');
  }
}

function handleClaimQuest(questId: string) {
  const success = questSystem.claimReward(questId);
  if (success) {
    showToast('领取奖励成功', 'success');
  } else {
    showToast('领取失败', 'error');
  }
}

function handleNavigateQuest(route: string) {
  currentRoute.value = route;
}

// ==================== 科技树系统 ====================

function handleUnlockTech(nodeId: string) {
  const success = techTreeSystem.unlockTech(nodeId);
  if (success) {
    showToast('科技研发成功', 'success');
  } else {
    showToast('研发失败：研究点不足或前置未解锁', 'error');
  }
}

// ==================== 技能系统 ====================

function handleLearnSkill(skillId: string) {
  const success = skillSystem.learnSkill(skillId);
  if (success) {
    showToast('学习技能成功', 'success');
  } else {
    showToast('学习失败', 'error');
  }
}

function handleUseSkill(skillId: string) {
  const result = skillSystem.useSkill(skillId);
  if (result) {
    showToast(`释放技能，造成 ${result.damage} 伤害`, 'success');
  } else {
    showToast('释放失败：冷却中或未学习', 'error');
  }
}

function handleTrainSkill(skillId: string) {
  const success = skillSystem.trainSkill(skillId);
  if (success) {
    showToast('修炼成功，技能等级提升', 'success');
  } else {
    showToast('修炼失败：残页不足', 'error');
  }
}

// ==================== 新手引导 ====================

function handleTutorialSkip() {
  tutorialSystem.skip();
  showToast('已跳过新手引导', 'info');
}

function handleTutorialNext() {
  tutorialSystem.completeCurrentStep();
  if (tutorialSystem.isCompleted()) {
    showToast('🎉 引导完成！开始你的修仙之旅吧！', 'success', 3000);
  }
}

// ==================== 管理员模式 ====================

function handleAdminExecute(commandId: string) {
  const result = adminSystem.executeCommand(commandId);
  showToast(result, 'info', 3000);
}

function handleAdminClose() {
  showAdmin.value = false;
}

function toggleAdmin() {
  showAdmin.value = !showAdmin.value;
}

// 快捷键 ~ 切换管理员模式
function handleKeydown(e: KeyboardEvent) {
  if (e.key === '`' || e.key === '~') {
    e.preventDefault();
    toggleAdmin();
  }
}

// ==================== 手动保存 ====================

function handleManualSave() {
  state.value.lastOnlineAt = Date.now();
  const success = saveSystem.save();
  if (success) {
    showToast('手动保存成功', 'success');
  } else {
    showToast('保存失败', 'error');
  }
}

// ==================== 存档导入/导出 ====================

function handleExportSave() {
  const json = saveSystem.exportSave();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `xingyan_save_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('存档已导出', 'success');
}

function handleImportSave() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const json = event.target?.result as string;
      const imported = saveSystem.importSave(json);
      if (imported) {
        Object.assign(state.value, imported);
        realmSystem.afterLoad?.();
        equipmentSystem.afterLoad?.();
        showToast('存档导入成功', 'success');
      } else {
        showToast('存档导入失败：格式无效', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ==================== 离线收益 ====================

function calculateAndShowOfflineRewards() {
  const now = Date.now();
  const lastOnline = state.value.lastOnlineAt;
  const offlineSeconds = Math.floor((now - lastOnline) / 1000);

  // 离线不足1分钟不计算
  if (offlineSeconds < 60) return;

  // 限制离线时长
  const maxOffline = state.value.offlineConfig.maxOfflineSeconds;
  const cappedSeconds = Math.min(offlineSeconds, maxOffline);

  const minutes = cappedSeconds / 60;
  const multiplier = state.value.offlineConfig.offlineMultiplier;

  // 计算星元收益（getStarYuanRate 返回/秒，乘以总秒数）
  const starYuanRate = realmSystem.getStarYuanRate();
  const starYuanGain = Math.floor(starYuanRate * cappedSeconds * multiplier);

  // 计算星币收益（离线星币效率为在线的30%）
  const starCoinsRate = 50 + state.value.realm.level * 30;
  const starCoinsGain = Math.floor(starCoinsRate * minutes * 0.3);

  // 应用收益
  state.value.realm.starYuan += starYuanGain;
  state.value.currency.starCoins += starCoinsGain;

  // 更新统计
  state.value.stats_log.totalOfflineSeconds += cappedSeconds;
  state.value.stats_log.totalStarCoinsEarned += starCoinsGain;

  // 显示离线收益
  const hours = Math.floor(cappedSeconds / 3600);
  const mins = Math.floor((cappedSeconds % 3600) / 60);
  const timeStr = hours > 0 ? `${hours}时${mins}分` : `${mins}分钟`;

  showToast(
    `离线${timeStr}，获得 ${starYuanGain} 星元、${starCoinsGain} 星币`,
    'success',
    5000
  );

  // 更新最后在线时间
  state.value.lastOnlineAt = now;
}

// ==================== 生命周期 ====================

onMounted(() => {
  // 监听快捷键
  window.addEventListener('keydown', handleKeydown);

  // 加载存档
  const saved = saveSystem.load();
  if (saved) {
    Object.assign(state.value, saved);
    // 所有系统执行 afterLoad 回调
    realmSystem.afterLoad?.();
    planetSystem.afterLoad?.();
    invasionSystem.afterLoad?.();
    dailyQuestSystem.afterLoad?.();
    resourceSystem.afterLoad?.();
    equipmentSystem.afterLoad?.();
    enhanceSystem.afterLoad?.();
    combatSystem.afterLoad?.();
    shopSystem.afterLoad?.();
    saveSystem.afterLoad?.();
    transportSystem.afterLoad?.();
    tutorialSystem.afterLoad?.();

    // 计算并显示离线收益
    calculateAndShowOfflineRewards();

    showToast('存档已加载', 'info');
  }

  // 注册系统到主循环（按设计文档顺序）
  gameLoop.register(realmSystem);
  gameLoop.register(resourceSystem);
  gameLoop.register(productionSystem);
  gameLoop.register(combatSystem);
  gameLoop.register(farmSystem);
  gameLoop.register(weatherSystem);
  gameLoop.register(techTreeSystem);
  gameLoop.register(questSystem);
  gameLoop.register(transportSystem);
  gameLoop.register(invasionSystem);
  gameLoop.register(dailyQuestSystem);
  gameLoop.register(dungeonSystem);
  gameLoop.register(planetSystem);
  gameLoop.register(achievementSystem);

  // 设置自动保存（每30秒）
  gameLoop.onAutoSave = () => {
    state.value.lastOnlineAt = Date.now();
    saveSystem.save();
  };
  saveSystem.bindAutoSaveEvents();

  // 连接游戏事件到任务进度
  const questData = questConfig as { quests: Record<string, { objectives: { type: string; target: string }[] }> };

  function tryUpdateQuestProgress(objectiveType: string, targetId: string) {
    const activeQuest = state.value.quests.activeQuestId;
    if (!activeQuest) return;
    const qc = questData.quests[activeQuest];
    if (!qc) return;
    for (const obj of qc.objectives) {
      if (obj.type === objectiveType && obj.target === targetId) {
        questSystem.updateProgress(activeQuest, 1);
      }
    }
  }

  events.on('resource:gathered', (data: unknown) => {
    const d = data as { resourceId: string };
    tryUpdateQuestProgress('gather', d.resourceId);
  });

  events.on('equipment:crafted', (data: unknown) => {
    const d = data as { equipment: { templateId: string } };
    tryUpdateQuestProgress('craft', d.equipment.templateId);
  });

  events.on('equipment:equipped', (data: unknown) => {
    const d = data as { equipmentId: string };
    const equip = state.value.allEquipment[d.equipmentId];
    if (equip) tryUpdateQuestProgress('equip', equip.templateId);
  });

  events.on('combat:victory', (data: unknown) => {
    const d = data as { targetId: string };
    tryUpdateQuestProgress('kill', d.targetId);
  });

  // 启动主循环
  gameLoop.start();
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  saveSystem.save();
  gameLoop.stop();
});
</script>

<template>
  <div class="app">
    <!-- 顶栏 -->
    <header class="topbar">
      <h1 class="game-title">星渊仙途</h1>
      <div class="topbar-info">
        <span class="realm-badge">{{ realmDisplay }}</span>
        <span class="currency">💰 {{ state.currency.starCoins }}</span>
        <span class="currency spirit">💎 {{ state.currency.spiritStones }}</span>
        <span class="currency dao">✨ {{ state.currency.daoYun }}</span>
        <button class="btn-save" @click="handleManualSave" title="手动保存">💾</button>
        <button class="btn-admin" @click="toggleAdmin" title="管理员模式 (按`键切换)">🛠</button>
      </div>
    </header>

    <!-- 侧边导航 -->
    <nav class="sidebar">
      <button
        v-for="route in routes"
        :key="route.id"
        class="nav-item"
        :class="{ active: currentRoute === route.id }"
        @click="currentRoute = route.id"
      >
        <span class="nav-icon">{{ route.icon }}</span>
        <span class="nav-label">{{ route.label }}</span>
      </button>
    </nav>

    <!-- 内容区 -->
    <main class="content">
      <RealmPanel
        v-if="currentRoute === 'realm'"
        :state="state"
        :realmSystem="realmSystem"
        @breakthrough="handleBreakthrough"
      />
      <PlanetPanel
        v-if="currentRoute === 'planet'"
        :state="state"
        :planetSystem="planetSystem"
        :resourceSystem="resourceSystem"
        @gather="handleGather"
        @switchPlanet="handleSwitchPlanet"
        @toggleAutoCollect="handleToggleAutoCollect"
        @navigate="handleNavigateQuest"
      />
      <EquipmentPanel
        v-if="currentRoute === 'equipment'"
        :state="state"
        :equipmentSystem="equipmentSystem"
        :equipmentTemplates="equipmentTemplates.templates as Record<string, { id: string; name: string; slot: string; realm: string; requiredMaterials: Record<string, number>; requiredStarCoins: number; requiredBlueprint?: string }>"
        @equip="handleEquip"
        @unequip="handleUnequip"
        @dismantle="handleDismantle"
        @sell="handleSellEquipment"
        @craft="handleCraft"
      />
      <EnhancePanel
        v-if="currentRoute === 'enhance'"
        :state="state"
        :enhanceSystem="enhanceSystem"
        :equipmentSystem="equipmentSystem"
        @enhance="handleEnhance"
      />
      <ProductionPanel
        v-if="currentRoute === 'production'"
        :state="state"
        :productionSystem="productionSystem"
        @produce="handleProduce"
        @collect="handleCollect"
        @upgrade="handleUpgradeDevice"
      />
      <FarmPanel
        v-if="currentRoute === 'farm'"
        :state="state"
        :farmSystem="farmSystem"
        @plant="handlePlantSeed"
        @harvest="handleHarvest"
        @unlockPlot="handleUnlockPlot"
        @upgradePlot="handleUpgradePlot"
      />
      <CombatPanel
        v-if="currentRoute === 'combat'"
        :state="state"
        :combatSystem="combatSystem"
        :bossTemplates="monsterData.bosses"
        @challengeBoss="handleChallengeBoss"
      />
      <DungeonPanel
        v-if="currentRoute === 'dungeon'"
        :state="state"
        :dungeonSystem="dungeonSystem"
        @challenge="handleChallengeDungeon"
      />
      <QuestPanel
        v-if="currentRoute === 'quest'"
        :state="state"
        :questSystem="questSystem"
        @accept="handleAcceptQuest"
        @claim="handleClaimQuest"
        @navigate="handleNavigateQuest"
      />
      <SkillPanel
        v-if="currentRoute === 'skill'"
        :state="state"
        :skillSystem="skillSystem"
        @learn="handleLearnSkill"
        @use="handleUseSkill"
        @train="handleTrainSkill"
      />
      <TechTreePanel
        v-if="currentRoute === 'tech'"
        :state="state"
        :techTreeSystem="techTreeSystem"
        @unlock="handleUnlockTech"
      />
      <ShopPanel
        v-if="currentRoute === 'shop'"
        :state="state"
        :shopSystem="shopSystem"
        @buy="handleShopBuy"
        @sell="handleShopSell"
      />
      <InvasionPanel
        v-if="currentRoute === 'invasion'"
        :status="invasionSystem.getInvasionStatus()"
        :streak="invasionSystem.getInvasionStatus().active ? 1 : 0"
        :isAdmin="showAdmin"
        @forceInvasion="invasionSystem.forceInvasion()"
      />
      <DailyQuestPanel
        v-if="currentRoute === 'dailyQuest'"
        :quests="dailyQuestSystem.getQuests()"
        :streak="dailyQuestSystem.getStreak()"
        :nextRefreshTime="dailyQuestSystem.getNextRefreshTime()"
        @claimReward="(id) => dailyQuestSystem.claimReward(id)"
        @abandonQuest="(id) => dailyQuestSystem.abandonQuest(id)"
      />
      <DefensePanel
        v-if="currentRoute === 'defense'"
        :configs="defenseSystem.getAllConfigs()"
        :facilities="defenseSystem.getFacilities()"
        :inventory="state.inventory.items"
        :starCoins="state.currency.starCoins"
        @place="(type) => defenseSystem.placeFacility(type as any, 0, 0)"
        @upgrade="(id) => defenseSystem.upgradeFacility(id)"
        @repair="(id) => defenseSystem.repairFacility(id)"
      />
      <SetBonusPanel
        v-if="currentRoute === 'setBonus'"
        :activeBonuses="setBonusSystem.getActiveBonuses()"
        :allSets="setBonusSystem.getAllSetConfigs()"
      />
      <AchievementPanel
        v-if="currentRoute === 'achievement'"
        :achievements="achievementSystem.getAchievements()"
        :titles="achievementSystem.getTitles()"
      />
      <WeatherPanel
        v-if="currentRoute === 'weather'"
        :state="state"
        :weatherSystem="weatherSystem"
        :currentPlanet="planetSystem.getCurrentPlanet()"
      />
      <div v-if="currentRoute === 'cycle'" class="cycle-panel">
        <h3>二周目系统</h3>
        <div class="cycle-info">
          <p>当前周目：{{ cycleSystem.getCycleName() }}</p>
          <p>难度：{{ cycleSystem.getCycleDifficulty() }}</p>
          <p v-if="cycleSystem.canStartNewCycle()" class="can-cycle">✨ 可以进入新周目</p>
          <p v-else class="cannot-cycle">通关渡劫副本第9重后解锁</p>
        </div>
      </div>
      <EndlessPanel
        v-if="currentRoute === 'endless'"
        :status="endlessSystem.getEndlessStatus()"
        @challenge="handleEndlessChallenge"
      />
    </main>

    <!-- 底栏 -->
    <footer class="bottombar">
      <span class="bottombar-left">
        <span class="status-item">🌍 {{ state.planets[planetSystem.getCurrentPlanet()]?.name ?? '起源星' }}</span>
        <span class="status-item">⚔ {{ state.realm.realm }}{{ state.realm.tier }}阶</span>
      </span>
      <span class="bottombar-center">
        <span v-if="state.realm.starYuan >= state.realm.starYuanToNext" class="breakthrough-hint">
          ✨ 可突破
        </span>
      </span>
      <span class="bottombar-right">
        <button class="btn-bottombar" @click="handleExportSave" title="导出存档">📤</button>
        <button class="btn-bottombar" @click="handleImportSave" title="导入存档">📥</button>
        <span class="save-status">💾 {{ new Date(state.lastSavedAt).toLocaleTimeString() }}</span>
      </span>
    </footer>

    <!-- 新手引导 -->
    <TutorialPanel
      :tutorialSystem="tutorialSystem"
      @skip="handleTutorialSkip"
      @next="handleTutorialNext"
    />

    <!-- 管理员面板 -->
    <AdminPanel
      v-if="showAdmin"
      :adminSystem="adminSystem"
      @execute="handleAdminExecute"
      @close="handleAdminClose"
    />

    <!-- Toast通知 -->
    <Toast :messages="toastMessages" @dismiss="dismissToast" />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #1a1a2e;
  color: #e0e0e0;
}

.app {
  display: grid;
  grid-template-rows: 48px 1fr 32px;
  grid-template-columns: 200px 1fr;
  height: 100vh;
}

.topbar {
  grid-column: 1 / -1;
  background: #16213e;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid #2a2a4a;
}

.game-title {
  font-size: 18px;
  color: #64ffda;
}

.topbar-info {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.realm-badge {
  background: #2a4a3a;
  padding: 4px 10px;
  border-radius: 4px;
  color: #64ffda;
}

.currency {
  color: #ffd93d;
}

.currency.spirit {
  color: #64ffda;
}

.currency.dao {
  color: #c084fc;
}

.btn-save {
  background: none;
  border: 1px solid #4a4a6a;
  border-radius: 4px;
  padding: 4px 8px;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.2s;
}

.btn-save:hover {
  background: #2a4a3a;
  border-color: #64ffda;
}

.btn-admin {
  background: none;
  border: 1px solid #ff6b6b;
  border-radius: 4px;
  padding: 4px 8px;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.2s;
}

.btn-admin:hover {
  background: #4a2a2a;
  border-color: #ff6b6b;
}

.sidebar {
  grid-row: 2;
  background: #16213e;
  border-right: 1px solid #2a2a4a;
  display: flex;
  flex-direction: column;
  padding: 8px;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: #8892b0;
  cursor: pointer;
  font-size: 14px;
  text-align: left;
  transition: all 0.15s;
}

.nav-item:hover {
  background: #1e2a4a;
  color: #e0e0e0;
}

.nav-item.active {
  background: #64ffda;
  color: #1a1a2e;
  font-weight: bold;
}

.nav-icon {
  font-size: 18px;
}

.content {
  grid-row: 2;
  grid-column: 2;
  overflow-y: auto;
  background: #0f0f23;
}

.bottombar {
  grid-column: 1 / -1;
  background: #16213e;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  font-size: 12px;
  color: #4a4a6a;
  border-top: 1px solid #2a2a4a;
}

.bottombar-left,
.bottombar-center,
.bottombar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.breakthrough-hint {
  color: #ffd93d;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.save-status {
  color: #4a4a6a;
}

.btn-bottombar {
  background: none;
  border: 1px solid #4a4a6a;
  border-radius: 4px;
  padding: 2px 6px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.btn-bottombar:hover {
  background: #2a4a3a;
  border-color: #64ffda;
}

/* 响应式：平板 */
@media (min-width: 769px) and (max-width: 1024px) {
  .app {
    grid-template-columns: 60px 1fr;
  }

  .nav-label {
    display: none;
  }

  .nav-item {
    justify-content: center;
    padding: 10px;
  }
}

/* 响应式：手机 */
@media (max-width: 768px) {
  .app {
    grid-template-columns: 1fr;
    grid-template-rows: 48px 1fr 56px;
  }

  .sidebar {
    grid-row: 3;
    flex-direction: row;
    justify-content: space-around;
    border-right: none;
    border-top: 1px solid #2a2a4a;
    padding: 4px;
  }

  .nav-label {
    display: none;
  }

  .nav-item {
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    font-size: 10px;
  }

  .nav-icon {
    font-size: 20px;
  }

  .content {
    grid-column: 1;
  }
}
</style>

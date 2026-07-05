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
// 全流程试玩测试系统
import { PlaytestSystem } from './systems/PlaytestSystem';
// 地图系统
import { MapSystem } from './systems/MapSystem';
import MapPanel from './ui/MapPanel.vue';
// 随机星球系统
import { RandomPlanetSystem } from './systems/RandomPlanetSystem';
// 交易系统
import { TradeSystem } from './systems/TradeSystem';
// 事件系统
import { EventSystem } from './systems/EventSystem';
// 配置系统
import { ConfigSystem } from './systems/ConfigSystem';
// 图鉴系统
import { CodexSystem } from './systems/CodexSystem';
import CodexPanel from './ui/CodexPanel.vue';
// 战斗日志
import CombatLog from './ui/CombatLog.vue';
// 伤害飘字
import DamageNumbers from './ui/DamageNumbers.vue';
// 掉落面板
import DropPanel from './ui/DropPanel.vue';
// 设置面板
import SettingsPanel from './ui/SettingsPanel.vue';
// 统计面板
import StatsPanel from './ui/StatsPanel.vue';
// 离线收益
import OfflineRewardPanel from './ui/OfflineRewardPanel.vue';
// 加载动画与过渡效果
import LoadingScreen from './ui/LoadingScreen.vue';
import Toast from './ui/Toast.vue';
import CollectAll from './ui/CollectAll.vue';
import './ui/Animations.vue';

// 主题样式
import './styles/theme.css';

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
import achievementConfig from './config/achievement-config.json';
import titleConfig from './config/title-config.json';
import setBonusConfig from './config/set-bonus.json';
import planetMapsConfig from './config/planet-maps.json';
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
const combatSystem = reactive(new CombatSystem(
  state.value, events,
  monsterData.monsters,
  monsterData.bosses,
)) as InstanceType<typeof CombatSystem>;
const shopSystem = new ShopSystem(
  state.value, events,
  shopConfig.categories as Record<string, { name: string; items: Record<string, { id: string; name: string; type: 'resource' | 'skill'; giveItems?: Record<string, number>; skillId?: string; price: { starCoins?: number; spiritStones?: number; daoYun?: number }; unlockCondition?: { level: number } }> }>,
);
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
	const saveSystem = new SaveSystem(state.value, events, resourceSystem, farmSystem);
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
// 注入套装加成到境界系统（用于星元获取速率）
realmSystem.getSetBonus = (effectType: string) => {
  const stats = setBonusSystem.getSetBonusStats();
  return stats[effectType] ?? 0;
};
// 副本系统
const dungeonSystem = new DungeonSystem(state.value, events);
// 入侵防御系统
const invasionSystem = new InvasionSystem(state.value, events, {
  invasionTypes: invasionWavesConfig.invasionTypes as any,
});
// 每日任务系统
const dailyQuestSystem = new DailyQuestSystem(state.value, events);
// 成就系统
const achievementSystem = new AchievementSystem(state.value, events, {
  achievements: Object.values(achievementConfig.achievements).flat() as any,
  titles: titleConfig.titles as any,
});
// 二周目系统
const cycleSystem = new CycleSystem(state.value, events);
// 无尽模式系统
const endlessSystem = new EndlessSystem(state.value, events);
// 地图系统
const mapSystem = reactive(new MapSystem(
  state.value, events,
  (planetMapsConfig as { planetMaps: Record<string, any> }).planetMaps,
)) as InstanceType<typeof MapSystem>;
// 注入地图系统到生产系统（任务4.4.7：生产链架构迁移，底层改为建筑驱动）
productionSystem.setMapSystem(mapSystem);
// 随机星球系统
const randomPlanetSystem = new RandomPlanetSystem(state.value, events, mapSystem);
saveSystem.setRandomPlanetSystem(randomPlanetSystem);
// 交易系统
const tradeSystem = new TradeSystem(state.value, events, equipmentSystem);
// 事件系统
const eventSystem = new EventSystem(state.value, events);
// 配置系统
const configSystem = new ConfigSystem(state.value, events);
// 图鉴系统
const codexSystem = new CodexSystem(state.value, events);
// 全流程试玩测试系统
new PlaytestSystem(state.value, events);

// ==================== UI 状态 ====================

const currentRoute = ref('realm');
const showAdmin = ref(false);
const isLoading = ref(true);
const showPlanetMap = ref(false);
const showOfflineRewards = ref(false);
const offlineRewards = ref<{ offlineMinutes: number; rawOfflineMinutes: number; starCoins: number; starYuan: number; resources: Record<string, number> } | null>(null);
const toastMessages = ref<{ id: number; text: string; type: 'info' | 'success' | 'error' | 'warning' }[]>([]);
let toastId = 0;

// 管理员系统
const adminSystem = new AdminSystem(state.value, shopConfig, monsterTemplates, equipmentTemplates, setBonusConfig);

const routes = [
  { id: 'realm', icon: '👤', label: '境界' },
  { id: 'planet', icon: '🌍', label: '星球' },
  { id: 'equipment', icon: '🛡', label: '装备' },
  { id: 'enhance', icon: '🔨', label: '强化' },
  { id: 'setBonus', icon: '💎', label: '套装' },
  { id: 'production', icon: '🏭', label: '生产' },
  { id: 'farm', icon: '🌱', label: '灵田' },
  { id: 'combat', icon: '⚔', label: '战斗' },
  { id: 'drop', icon: '🎁', label: '掉落' },
  { id: 'dungeon', icon: '🏰', label: '副本' },
  { id: 'invasion', icon: '🏴', label: '入侵' },
  { id: 'quest', icon: '📜', label: '任务' },
  { id: 'dailyQuest', icon: '📋', label: '每日' },
  { id: 'achievement', icon: '🏆', label: '成就' },
  { id: 'skill', icon: '✨', label: '技能' },
  { id: 'tech', icon: '🔬', label: '科技' },
  { id: 'shop', icon: '🛒', label: '商店' },
  { id: 'weather', icon: '🌤', label: '天气' },
  { id: 'cycle', icon: '🔄', label: '周目' },
  { id: 'endless', icon: '♾', label: '无尽' },
  { id: 'randomPlanet', icon: '🪐', label: '探索' },
  { id: 'trade', icon: '🤝', label: '交易' },
  { id: 'event', icon: '🎲', label: '事件' },
  { id: 'config', icon: '⚙', label: '配置' },
  { id: 'codex', icon: '📖', label: '图鉴' },
  { id: 'settings', icon: '⚙', label: '设置' },
  { id: 'stats', icon: '📊', label: '统计' },
];

// ==================== 计算属性 ====================

const realmDisplay = computed(() => {
  const r = state.value.realm;
  return `${r.realm}${r.tier}阶`;
});

// 存档时间追踪
const saveTimeDisplay = ref('');
let saveTimeTimer: ReturnType<typeof setInterval> | null = null;

function updateSaveTimeDisplay() {
  const diff = Date.now() - state.value.lastSavedAt;
  if (diff < 60000) {
    saveTimeDisplay.value = '刚刚';
  } else if (diff < 3600000) {
    saveTimeDisplay.value = `${Math.floor(diff / 60000)}分钟前`;
  } else {
    saveTimeDisplay.value = `${Math.floor(diff / 3600000)}小时前`;
  }
}

// ==================== 事件处理 ====================

function handleBreakthrough() {
  const success = realmSystem.breakthrough();
  if (success) {
    showToast('突破成功！', 'success');
    // 突破后检查星系解锁
    planetSystem.updateGalaxyUnlocks();
  } else {
    showToast('境界不足，无法突破', 'error');
  }
}

function handleSwitchPlanet(planetId: string) {
  const success = planetSystem.switchPlanet(planetId as any);
  if (!success) {
    const galaxy = planetSystem.getPlanetGalaxy(planetId as any);
    const requiredLevel = planetSystem.getGalaxyRequiredLevel(galaxy);
    const galaxyName = planetSystem.getGalaxyName(galaxy);
    if (requiredLevel > 0 && !planetSystem.isGalaxyUnlocked(galaxy)) {
      showToast(`⚠ 需要 ${galaxyName} 已解锁（境界等级 ${requiredLevel} 级）`, 'warning');
    }
  }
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

// ==================== 地图系统 ====================

function handleMapMove(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.movePlayer(planetId, x, y);
  if (!result.success) {
    showToast(result.message, 'error');
  }
}

function handleMapCollect(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.collectResource(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleMapDestroy(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.destroyObstacle(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleMapTeleport(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.teleport(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleMapBuild(x: number, y: number, buildingType: 'miner' | 'farm_building' | 'defense_tower') {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.buildStructure(planetId, x, y, buildingType);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleCollectAll() {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.collectAllResources(planetId);
  if (result.success) {
    const total = Object.values(result.collected).reduce((s, v) => s + v, 0);
    showToast(`收取了 ${total} 个资源`, 'success');
  } else {
    showToast(result.message, 'info');
  }
}

function handleMapDemolish(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.demolishBuilding(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleMapRepair(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.repairBuilding(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

function handleMapCollectBuilding(x: number, y: number) {
  const planetId = planetSystem.getCurrentPlanet();
  const result = mapSystem.collectBuildingResources(planetId, x, y);
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'info');
  }
}

// ==================== 随机星球系统 ====================

function handleRandomExplore() {
  const result = randomPlanetSystem.explore();
  if (result.success) {
    showToast(result.message, 'success');
  } else {
    showToast(result.message, 'error');
  }
}

const randomPlanets = computed(() => randomPlanetSystem.getDiscoveredPlanets());
const explorePoints = computed(() => randomPlanetSystem.getExplorePoints());
const nextAutoDiscoverIn = computed(() => randomPlanetSystem.getNextAutoDiscoverIn());

// ==================== 交易系统 ====================

function handleTrade(npcId: string, itemId: string) {
  const result = tradeSystem.executeTrade(npcId, itemId);
  showToast(result.message, result.success ? 'success' : 'error');
}

function handleRefreshNpc(npcId: string) {
  const result = tradeSystem.refreshNpcInventory(npcId);
  showToast(result.message, result.success ? 'success' : 'error');
}

// ==================== 事件系统 ====================

function handleTriggerEvent(eventId: string) {
  const result = eventSystem.triggerActiveEvent(eventId);
  showToast(result.message, result.success ? 'success' : 'error');
}

// ==================== 配置系统 ====================

function handleSetPreset(mode: string) {
  const success = configSystem.setPreset(mode as 'casual' | 'normal' | 'hardcore' | 'sandbox');
  if (success) {
    showToast(`已切换到${mode === 'casual' ? '休闲' : mode === 'normal' ? '正常' : mode === 'hardcore' ? '硬核' : '沙盒'}模式`, 'success');
  } else {
    showToast('配置已锁定，无法更改', 'error');
  }
}

function handleConfigChange(key: string, event: Event) {
  const target = event.target as HTMLInputElement;
  const value = parseFloat(target.value);
  configSystem.updateConfig(key as keyof import('./systems/ConfigSystem').GameConfig, value);
}

function handleLockConfig() {
  configSystem.lockConfig();
  showToast('配置已锁定，核心设置将不可更改', 'warning');
}

// ==================== 设置系统 ====================

// 转换设置格式以适配SettingsPanel
const settingsForPanel = computed(() => ({
  audio: {
    bgmVolume: state.value.settings.bgmVolume,
    sfxVolume: state.value.settings.sfxVolume,
    bgmEnabled: state.value.settings.bgmVolume > 0,
    sfxEnabled: state.value.settings.sfxVolume > 0,
  },
  combat: {
    autoCombat: state.value.settings.autoCombat,
    autoBossChallenge: state.value.settings.autoBossChallenge,
    combatSpeed: state.value.settings.combatSpeed,
    hpPotionThreshold: state.value.settings.hpPotionThreshold,
    autoUseBuffs: state.value.settings.autoUseBuffs,
  },
  notifications: {
    achievementNotify: true,
    weatherNotify: true,
    invasionNotify: true,
    dailyQuestNotify: true,
  },
  display: {
    showDamageNumbers: state.value.settings.showDamageNumbers,
    compactNumbers: true,
    showAnimations: true,
    colorBlindMode: 'none' as const,
    fontSize: 'medium' as const,
  },
  save: {
    autoSaveInterval: 1,
    autoSaveEnabled: true,
  },
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function handleSettingsUpdate(newSettings: any) {
  if (newSettings.audio) {
    state.value.settings.bgmVolume = newSettings.audio.bgmVolume as number;
    state.value.settings.sfxVolume = newSettings.audio.sfxVolume as number;
  }
  if (newSettings.combat) {
    state.value.settings.autoCombat = newSettings.combat.autoCombat as boolean;
    state.value.settings.autoBossChallenge = newSettings.combat.autoBossChallenge as boolean;
    state.value.settings.combatSpeed = newSettings.combat.combatSpeed as 1 | 2 | 3;
    state.value.settings.hpPotionThreshold = newSettings.combat.hpPotionThreshold as number;
    state.value.settings.autoUseBuffs = newSettings.combat.autoUseBuffs as boolean;
  }
  if (newSettings.display) {
    state.value.settings.showDamageNumbers = newSettings.display.showDamageNumbers as boolean;
  }
  showToast('设置已保存', 'success');
}

// 地图响应式数据（依赖 version 触发更新）
const currentMapTiles = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  mapSystem.version;
  return mapSystem.getMap(planetSystem.getCurrentPlanet());
});
const currentMapPlayerPos = computed(() => {
  mapSystem.version;
  return mapSystem.getPlayerPosition(planetSystem.getCurrentPlanet());
});
const currentMapVisionRange = computed(() => {
  mapSystem.version;
  return mapSystem.getVisionRange();
});
const currentMapTeleports = computed(() => {
  mapSystem.version;
  return mapSystem.getUnlockedTeleports(planetSystem.getCurrentPlanet());
});
const currentAdjacencyLines = computed(() => {
  mapSystem.version;
  return mapSystem.getAdjacencyLines(planetSystem.getCurrentPlanet());
});
const currentBuildingData = computed(() => {
  mapSystem.version;
  const planetId = planetSystem.getCurrentPlanet();
  const buildings = mapSystem.getBuildingsOnPlanet(planetId);
  const result: Record<string, { hp: number; maxHp: number; storedResources: Record<string, number>; type: string; level: number; productionPerMin: Record<string, number> }> = {};
  for (const b of buildings) {
    const config = mapSystem.getBuildingConfig(b.type);
    result[`${planetId}:${b.x}:${b.y}`] = {
      hp: b.hp,
      maxHp: b.maxHp,
      storedResources: { ...b.storedResources },
      type: b.type,
      level: b.level,
      productionPerMin: config?.productionPerMin ?? {},
    };
  }
  return result;
});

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

function handleTutorialReplay() {
  tutorialSystem.reset();
  showToast('重新开始新手引导', 'info');
}

// ==================== 管理员模式 ====================

function handleAdminExecute(commandId: string) {
  if (commandId === 'reset_game') {
    // 清除所有存档并强制刷新
    saveSystem.clearAll();
    window.removeEventListener('keydown', handleKeydown);
    gameLoop.stop();
    location.reload();
    return;
  }
  const result = adminSystem.executeCommand(commandId);
  showToast(result, 'info', 3000);
}

function handleNewSave() {
  // 创建全新存档
  saveSystem.clearAll();
  const fresh = createNewPlayerState();
  Object.assign(state.value, fresh);
  saveSystem.save();
  showToast('新存档已创建', 'success');
}

function handleAdminClose() {
  showAdmin.value = false;
}

function toggleAdmin() {
  showAdmin.value = !showAdmin.value;
}

// ==================== 快捷键系统 ====================

/** 当前是否有弹窗打开 */
function hasOpenOverlay(): boolean {
  return showAdmin.value || showPlanetMap.value || showOfflineRewards.value;
}

/** Esc 关闭弹窗（优先级从高到低） */
function handleCloseEsc() {
  if (showAdmin.value) {
    showAdmin.value = false;
  } else if (showOfflineRewards.value) {
    handleCloseOfflineRewards();
  } else if (showPlanetMap.value) {
    showPlanetMap.value = false;
  }
}

/** 1~5：使用主动技能槽位 */
function handleSkillSlot(slotIndex: number) {
  const skillId = state.value.activeSkillSlots[slotIndex];
  if (!skillId) {
    showToast(`技能槽 ${slotIndex + 1} 为空`, 'warning');
    return;
  }
  const result = skillSystem.useSkill(skillId);
  if (result) {
    const name = state.value.skills[skillId]?.name ?? skillId;
    const critText = result.isCrit ? ' 暴击！' : '';
    showToast(`${name} 造成 ${result.damage} 伤害${critText}`, 'success');
  } else {
    const name = state.value.skills[skillId]?.name ?? skillId;
    showToast(`${name} 冷却中或无法释放`, 'warning');
  }
}

const shortcuts: Record<string, () => void> = {
  '`': () => toggleAdmin(),           // ~ 切换管理员
  '~': () => toggleAdmin(),
  's': () => handleManualSave(),       // S 存档
  'S': () => handleManualSave(),
  'i': () => { currentRoute.value = 'equipment'; },  // I 装备（背包）
  'I': () => { currentRoute.value = 'equipment'; },
  'm': () => { currentRoute.value = 'planet'; showPlanetMap.value = true; },  // M 地图
  'M': () => { currentRoute.value = 'planet'; showPlanetMap.value = true; },
  'Escape': () => handleCloseEsc(),    // Esc 关闭弹窗
  ' ': () => {                         // 空格 暂停/恢复
    if (hasOpenOverlay()) return;      // 有弹窗时不拦截空格
    if (gameLoop.running) {
      gameLoop.pause();
      showToast('游戏已暂停', 'info');
    } else {
      gameLoop.resume();
      showToast('游戏已恢复', 'success');
    }
  },
  '1': () => { if (!hasOpenOverlay()) handleSkillSlot(0); },  // 1~5 使用主动技能
  '2': () => { if (!hasOpenOverlay()) handleSkillSlot(1); },
  '3': () => { if (!hasOpenOverlay()) handleSkillSlot(2); },
  '4': () => { if (!hasOpenOverlay()) handleSkillSlot(3); },
  '5': () => { if (!hasOpenOverlay()) handleSkillSlot(4); },
};

function handleKeydown(e: KeyboardEvent) {
  // 忽略输入框内的按键
  const el = e.target as HTMLElement;
  if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable) return;

  const handler = shortcuts[e.key];
  if (handler) {
    e.preventDefault();
    handler();
  }
}

// ==================== 手动保存 ====================

function handleManualSave() {
  state.value.lastOnlineAt = Date.now();
  gameLoop.notifyBeforeSave();
  const success = saveSystem.save();
  if (success) {
    showToast('手动保存成功', 'success');
  } else {
    showToast('保存失败', 'error');
  }
}

// ==================== 一键收取 ====================

function handleCollectAllResources() {
  let totalItems: Record<string, number> = {};
  let totalCount = 0;

  // 1. 收集所有已解锁星球建筑资源
  const currentPlanetCache = planetSystem.getCurrentPlanet();
  for (const [planetId, planet] of Object.entries(state.value.planets)) {
    if (!planet.unlocked) continue;
    const result = mapSystem.collectAllResources(planetId as any);
    if (result.success) {
      for (const [id, amt] of Object.entries(result.collected)) {
        totalItems[id] = (totalItems[id] ?? 0) + amt;
        totalCount += amt;
      }
    }
  }
  // 恢复当前星球选择（collectAllResources 可能切换 planetId）
  if (planetSystem.getCurrentPlanet() !== currentPlanetCache) {
    planetSystem.switchPlanet(currentPlanetCache);
  }

  // 2. 收集所有灵田中已成熟的作物
  for (const [, planet] of Object.entries(state.value.planets)) {
    if (!planet.unlocked) continue;
    for (const plot of planet.farmPlots ?? []) {
      if (!plot.seedId) continue;
      if (Date.now() < plot.harvestAt) continue;
      const result = farmSystem.harvest(plot.plotId);
      if (result) {
        totalItems[result.id] = (totalItems[result.id] ?? 0) + result.amount;
        totalCount += result.amount;
      }
    }
  }

  // 显示结果
  const summary = Object.entries(totalItems)
    .slice(0, 5)
    .map(([id, amt]) => `${id}×${amt}`)
    .join('、');
  if (totalCount > 0) {
    showToast(`收取完成：${summary}${Object.keys(totalItems).length > 5 ? ' 等' : ''}（共 ${totalCount} 个）`, 'success');
  } else {
    showToast('无可收取的资源', 'info');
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
        // 所有系统执行 afterLoad 回调（与 onMounted 加载路径一致）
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
        mapSystem.afterLoad?.();
        randomPlanetSystem.afterLoad?.();
        tradeSystem.afterLoad?.();
        eventSystem.afterLoad?.();
        configSystem.afterLoad?.();
        codexSystem.afterLoad?.();
        achievementSystem.afterLoad?.();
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
  const rewards = saveSystem.calculateOfflineRewards();
  if (rewards && rewards.offlineMinutes >= 1) {
    offlineRewards.value = rewards;
    showOfflineRewards.value = true;
  }
}

function handleClaimOfflineRewards() {
  saveSystem.claimOfflineRewards();
  showOfflineRewards.value = false;
  offlineRewards.value = null;
  showToast('离线收益已领取', 'success');
}

function handleCloseOfflineRewards() {
  showOfflineRewards.value = false;
  offlineRewards.value = null;
}

// ==================== 生命周期 ====================

onMounted(() => {
  try {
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
      mapSystem.afterLoad?.();
      randomPlanetSystem.afterLoad?.();
      tradeSystem.afterLoad?.();
      eventSystem.afterLoad?.();
      configSystem.afterLoad?.();
      codexSystem.afterLoad?.();
      achievementSystem.afterLoad?.();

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
    gameLoop.register(mapSystem);
    gameLoop.register(randomPlanetSystem);
    gameLoop.register(tradeSystem);
    gameLoop.register(eventSystem);
    gameLoop.register(configSystem);
    gameLoop.register(codexSystem);

    // 设置自动保存（每30秒）
    gameLoop.onAutoSave = () => {
      state.value.lastOnlineAt = Date.now();
      gameLoop.notifyBeforeSave();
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

    // 每日任务进度事件
    events.on('resource:gathered', () => {
      dailyQuestSystem.updateProgress('gather', 'any_gather', 1);
    });
    events.on('combat:victory', () => {
      dailyQuestSystem.updateProgress('combat', 'any_kill', 1);
    });
    events.on('equipment:enhanced', () => {
      dailyQuestSystem.updateProgress('enhance', 'any_enhance', 1);
    });
    events.on('production:completed', () => {
      dailyQuestSystem.updateProgress('produce', 'any_produce', 1);
    });

    // 装备掉落事件：生成随机装备
    events.on('combat:equipDrop', (data: unknown) => {
      const d = data as { quality: string; level: number; count: number };
      for (let i = 0; i < d.count; i++) {
        equipmentSystem.generateRandomEquip(d.quality, d.level);
      }
    });

    // 成就通知
    events.on('achievement:completed', (data: unknown) => {
      const d = data as { achievementId: string };
      const cfg = achievementSystem.getAchievementConfig(d.achievementId);
      if (cfg) {
        showToast(`🏆 成就达成：${cfg.name}`, 'success', 3000);
      }
    });

    events.on('achievement:stageUp', (data: unknown) => {
      const d = data as { achievementId: string; stage: number };
      const cfg = achievementSystem.getAchievementConfig(d.achievementId);
      if (cfg) {
        const stageNames = ['铜', '银', '金'];
        showToast(`${cfg.icon} ${cfg.name} 达成${stageNames[d.stage - 1]}阶段`, 'info', 2500);
      }
    });

    // 星系解锁事件
    events.on('planet:galaxyUnlocked', (data: unknown) => {
      const d = data as { galaxy: string; name: string };
      showToast(`🌟 ${d.name}已开启！可以探索该星系的新星球`, 'success', 3000);
    });

    // 启动主循环
    gameLoop.start();

    // 启动存档时间显示更新
    updateSaveTimeDisplay();
    saveTimeTimer = setInterval(updateSaveTimeDisplay, 10000);
  } catch (err) {
    console.error('[App] 初始化失败:', err);
  } finally {
    // 加载完成后隐藏加载屏
    setTimeout(() => {
      isLoading.value = false;
    }, 800);
  }
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (saveTimeTimer) clearInterval(saveTimeTimer);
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
        <button
          v-if="tutorialSystem.isCompleted()"
          class="btn-replay"
          @click="handleTutorialReplay"
          title="重播新手引导"
        >📖</button>
        <button class="btn-save" @click="handleManualSave" title="手动保存">💾</button>
        <button class="btn-new-save" @click="handleNewSave" title="创建新存档">📄</button>
        <button class="btn-admin" @click="toggleAdmin" title="管理员模式 (按`键切换)">🛠</button>
        <CollectAll :state="state" :farmSystem="farmSystem" @collectAll="handleCollectAllResources" />
      </div>
    </header>

    <!-- 侧边导航 -->
    <nav class="sidebar">
      <button
        v-for="route in routes"
        :key="route.id"
        class="nav-item"
        :class="{ active: currentRoute === route.id }"
        :data-route="route.id"
        @click="currentRoute = route.id"
      >
        <span class="nav-icon">{{ route.icon }}</span>
        <span class="nav-label">{{ route.label }}</span>
      </button>
    </nav>

    <!-- 内容区 -->
    <main class="content">
      <Transition name="page-fade" mode="out-in">
      <div :key="currentRoute" class="page-content">
      <RealmPanel
        v-if="currentRoute === 'realm'"
        :state="state"
        :realmSystem="realmSystem"
        :equipmentSystem="equipmentSystem"
        @breakthrough="handleBreakthrough"
      />
      <MapPanel
        v-if="currentRoute === 'planet'"
        :tiles="currentMapTiles"
        :playerPos="currentMapPlayerPos"
        :visionRange="currentMapVisionRange"
        :unlockedTeleports="currentMapTeleports"
        :selectedPlanet="planetSystem.getCurrentPlanet()"
        :planetName="state.planets[planetSystem.getCurrentPlanet()]?.name ?? '未知星球'"
        :unlockedPlanets="planetSystem.getUnlockedPlanets()"
        :planetNames="Object.fromEntries(Object.entries(state.planets).map(([id, p]) => [id, p.name]))"
        :adjacencyLines="currentAdjacencyLines"
        :buildingData="currentBuildingData"
        @move="handleMapMove"
        @collect="handleMapCollect"
        @destroy="handleMapDestroy"
        @teleport="handleMapTeleport"
        @build="handleMapBuild"
        @switchPlanet="handleSwitchPlanet"
        @collectAll="handleCollectAll"
        @demolish="handleMapDemolish"
        @repair="handleMapRepair"
        @collectBuilding="handleMapCollectBuilding"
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
        :state="state"
        :productionSystem="productionSystem"
        :mapSystem="mapSystem"
        :currentPlanet="planetSystem.getCurrentPlanet()"
        :planetNames="Object.fromEntries(Object.entries(state.planets).map(([id, p]) => [id, p.name]))"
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
      <SetBonusPanel
        v-if="currentRoute === 'setBonus'"
        :activeBonuses="setBonusSystem.getActiveBonuses()"
        :allSets="setBonusSystem.getAllSetConfigs()"
      />
      <AchievementPanel
        v-if="currentRoute === 'achievement'"
        :achievements="achievementSystem.getAchievements()"
        :titles="achievementSystem.getTitles()"
        :trackedIds="achievementSystem.getTrackedIds()"
        @toggleTrack="(id) => achievementSystem.toggleTrack(id)"
        @untrack="(id) => achievementSystem.untrackAchievement(id)"
        @equipTitle="(id) => achievementSystem.equipTitle(id)"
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

      <!-- 随机星球探索 -->
      <div v-if="currentRoute === 'randomPlanet'" class="panel random-planet-panel">
        <h3>🪐 随机星球探索</h3>
        <div class="explore-info">
          <div class="explore-points">
            探索点：{{ explorePoints.current }}/{{ explorePoints.max }}
            <span v-if="explorePoints.current < explorePoints.max" class="regen-timer">
              （{{ Math.ceil(explorePoints.nextRegenIn / 60) }}分钟后恢复）
            </span>
          </div>
          <div class="auto-discover">
            自动发现：{{ Math.ceil(nextAutoDiscoverIn / 60000 / 60) }}小时后
          </div>
          <button class="btn-primary" @click="handleRandomExplore" :disabled="explorePoints.current <= 0">
            🔭 主动探索（消耗1探索点）
          </button>
        </div>
        <div class="planet-list">
          <h4>已发现星球（{{ randomPlanets.length }}）</h4>
          <div v-if="randomPlanets.length === 0" class="empty-hint">尚未发现随机星球，等待自动发现或主动探索</div>
          <div v-for="planet in randomPlanets" :key="planet.id" class="planet-card">
            <div class="planet-header">
              <span class="planet-name">{{ planet.name }}</span>
              <span class="planet-size">{{ planet.width }}x{{ planet.height }}</span>
            </div>
            <div class="planet-detail">
              <span>地形：{{ planet.terrain.name }}</span>
              <span>资源：{{ planet.resources.name }}</span>
            </div>
            <div class="planet-monsters">
              怪物：{{ planet.monsters.map(m => m.name).join('、') }}
            </div>
          </div>
        </div>
      </div>

      <!-- 交易系统 -->
      <div v-if="currentRoute === 'trade'" class="panel trade-panel">
        <h3>🤝 交易系统</h3>

        <!-- 交易统计信息 -->
        <div class="trade-info">
          <div class="pity-info">
            <span class="info-label">保底计数：</span>
            <span class="info-value">{{ tradeSystem.getPityInfo().current }}/{{ tradeSystem.getPityInfo().threshold }}</span>
            <span class="pity-hint">（再交易{{ tradeSystem.getPityInfo().threshold - tradeSystem.getPityInfo().current }}次触发{{ tradeSystem.getPityInfo().nextRewardTier }}保底）</span>
          </div>
          <div class="collection-info">
            <span class="info-label">收集图鉴：</span>
            <span class="info-value">{{ tradeSystem.getCollectionStats().total }} 种物品</span>
            <span v-if="tradeSystem.getTradeDiscount() > 0" class="discount-badge">
              享{{ Math.floor(tradeSystem.getTradeDiscount() * 100) }}%折扣
            </span>
          </div>
        </div>

        <!-- 收集称号 -->
        <div class="collection-titles">
          <h4>收集称号</h4>
          <div class="title-list">
            <div
              v-for="title in tradeSystem.getCollectionTitles()"
              :key="title.id"
              class="title-card"
              :class="{ 'title-unlocked': title.unlocked }"
            >
              <span class="title-icon">{{ title.unlocked ? '🏆' : '🔒' }}</span>
              <div class="title-info">
                <span class="title-name">{{ title.name }}</span>
                <span class="title-desc">{{ title.description }}</span>
              </div>
              <span class="title-progress">
                {{ tradeSystem.getCollectionStats().total }}/{{ title.threshold }}
              </span>
            </div>
          </div>
        </div>

        <!-- 活跃NPC列表 -->
        <div class="npc-list">
          <h4>活跃交易NPC（{{ tradeSystem.getActiveNpcs().length }}）</h4>
          <div v-if="tradeSystem.getActiveNpcs().length === 0" class="empty-hint">
            暂无交易NPC，探索随机星球有机会发现星际商人（10%）或拾荒者（30%）
          </div>
          <div v-for="npc in tradeSystem.getActiveNpcs()" :key="npc.id" class="npc-card">
            <div class="npc-header">
              <span class="npc-name">{{ npc.name }}</span>
              <span class="npc-type">{{ npc.type === 'starMerchant' ? '星际商人' : npc.type === 'scavenger' ? '拾荒者' : npc.type === 'spiritPavilion' ? '灵石阁' : '神秘商人' }}</span>
              <span class="npc-planet">{{ npc.planetId }}</span>
            </div>
            <div class="npc-inventory">
              <div v-for="item in npc.inventory" :key="item.id" class="trade-item">
                <span class="item-rarity" :class="'rarity-' + item.rarity">{{ item.rarity === 'common' ? '普通' : item.rarity === 'uncommon' ? '优秀' : item.rarity === 'rare' ? '稀有' : item.rarity === 'epic' ? '史诗' : '传说' }}</span>
                <span class="item-name">{{ item.name }}</span>
                <span class="item-exchange">
                  {{ item.wantItem === 'starCoins' ? '星币' : item.wantItem === 'spiritStones' ? '灵石' : item.wantItem === 'daoYun' ? '道韵' : item.wantItem }}
                  x{{ Math.floor(item.wantAmount * (1 - tradeSystem.getTradeDiscount())) }}
                  → {{ item.giveItem === 'random_weapon' ? '随机武器' : item.giveItem === 'random_armor' ? '随机防具' : item.giveItem === 'random_talisman' ? '随机法宝' : item.giveItem }}
                  x{{ item.giveAmount }}
                </span>
                <button class="btn-sm" @click="handleTrade(npc.id, item.id)">交易</button>
              </div>
            </div>
            <button class="btn-secondary" @click="handleRefreshNpc(npc.id)">
              刷新物品（{{ Math.max(10, Math.floor((50 + npc.refreshCount * 20) * (1 - tradeSystem.getTradeDiscount()))) }} 灵石）
            </button>
          </div>
        </div>
      </div>

      <!-- 事件系统 -->
      <div v-if="currentRoute === 'event'" class="panel event-panel">
        <h3>🎲 事件系统</h3>
        <div class="event-sections">
          <!-- 活跃效果 -->
          <div class="event-section">
            <h4>活跃效果（{{ eventSystem.getActiveEffects().length }}）</h4>
            <div v-if="eventSystem.getActiveEffects().length === 0" class="empty-hint">暂无活跃效果</div>
            <div v-for="active in eventSystem.getActiveEffects()" :key="active.eventId + active.effect.type" class="effect-card">
              <span class="effect-name">{{ active.eventName }}</span>
              <span class="effect-desc">{{ active.effect.description }}</span>
              <span class="effect-timer">{{ Math.ceil(active.remainingTime / 1000 / 60) }}分钟</span>
            </div>
          </div>

          <!-- 进度事件 -->
          <div class="event-section">
            <h4>进度事件</h4>
            <div v-for="event in eventSystem.getProgressEvents()" :key="event.id" class="progress-event-card">
              <div class="event-header">
                <span class="event-name">{{ event.name }}</span>
                <span class="event-status" :class="event.status">{{ event.status === 'completed' ? '已完成' : '进行中' }}</span>
              </div>
              <div class="event-desc">{{ event.description }}</div>
              <div class="progress-bar">
                <div class="progress-fill" :style="{ width: Math.min(100, (event.progress / event.target) * 100) + '%' }"></div>
                <span class="progress-text">{{ event.progress }}/{{ event.target }}</span>
              </div>
            </div>
          </div>

          <!-- 可主动触发事件 -->
          <div class="event-section">
            <h4>可主动触发事件</h4>
            <div v-for="info in eventSystem.getActiveEventRequirements()" :key="info.eventId" class="active-event-card">
              <div class="event-header">
                <span class="event-name">{{ info.eventName }}</span>
                <button
                  class="btn-sm"
                  @click="handleTriggerEvent(info.eventId)"
                  :disabled="info.status === 'active' || info.cooldownRemaining > 0 || !info.hasItem"
                >
                  {{ info.status === 'active' ? '进行中' : info.cooldownRemaining > 0 ? '冷却中' : !info.hasItem ? '缺少道具' : '触发' }}
                </button>
              </div>
              <div class="event-desc">{{ info.description }}</div>
              <div class="event-requirement" :class="{ 'has-item': info.hasItem }">
                <span>需要道具：{{ info.requiredItem }} x{{ info.requiredItemCount }}</span>
                <span>持有：{{ info.currentCount }}</span>
              </div>
              <div v-if="info.cooldownRemaining > 0" class="event-cooldown">
                冷却剩余：{{ Math.ceil(info.cooldownRemaining / 1000 / 60) }}分钟
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 配置系统 -->
      <div v-if="currentRoute === 'config'" class="panel config-panel">
        <h3>⚙ 游戏配置</h3>
        <div class="config-sections">
          <!-- 预设模式 -->
          <div class="config-section">
            <h4>难度预设</h4>
            <div class="preset-grid">
              <button
                v-for="mode in ['casual', 'normal', 'hardcore', 'sandbox']"
                :key="mode"
                class="preset-btn"
                :class="{ active: configSystem.getConfig().mode === mode }"
                :disabled="configSystem.getConfig().locked"
                @click="handleSetPreset(mode)"
              >
                {{ mode === 'casual' ? '休闲' : mode === 'normal' ? '正常' : mode === 'hardcore' ? '硬核' : '沙盒' }}
              </button>
            </div>
          </div>

          <!-- 自定义配置 -->
          <div class="config-section">
            <h4>自定义配置</h4>
            <div class="config-sliders">
              <div class="config-item">
                <label>资源倍率</label>
                <input type="range" min="0.1" max="10" step="0.1" :value="configSystem.getConfig().resourceMultiplier" @input="handleConfigChange('resourceMultiplier', $event)" :disabled="configSystem.getConfig().locked">
                <span>{{ configSystem.getConfig().resourceMultiplier.toFixed(1) }}x</span>
              </div>
              <div class="config-item">
                <label>怪物倍率</label>
                <input type="range" min="0.1" max="10" step="0.1" :value="configSystem.getConfig().monsterMultiplier" @input="handleConfigChange('monsterMultiplier', $event)" :disabled="configSystem.getConfig().locked">
                <span>{{ configSystem.getConfig().monsterMultiplier.toFixed(1) }}x</span>
              </div>
              <div class="config-item">
                <label>建造消耗</label>
                <input type="range" min="0" max="5" step="0.1" :value="configSystem.getConfig().buildCostMultiplier" @input="handleConfigChange('buildCostMultiplier', $event)" :disabled="configSystem.getConfig().locked">
                <span>{{ configSystem.getConfig().buildCostMultiplier.toFixed(1) }}x</span>
              </div>
              <div class="config-item">
                <label>探索速度</label>
                <input type="range" min="0.1" max="10" step="0.1" :value="configSystem.getConfig().exploreSpeedMultiplier" @input="handleConfigChange('exploreSpeedMultiplier', $event)" :disabled="configSystem.getConfig().locked">
                <span>{{ configSystem.getConfig().exploreSpeedMultiplier.toFixed(1) }}x</span>
              </div>
              <div class="config-item">
                <label>离线效率</label>
                <input type="range" min="0" max="1" step="0.1" :value="configSystem.getConfig().offlineEfficiency" @input="handleConfigChange('offlineEfficiency', $event)" :disabled="configSystem.getConfig().locked">
                <span>{{ (configSystem.getConfig().offlineEfficiency * 100).toFixed(0) }}%</span>
              </div>
            </div>
          </div>

          <!-- 锁定状态 -->
          <div class="config-section">
            <div class="lock-status">
              <span>配置状态：{{ configSystem.getConfig().locked ? '🔒 已锁定' : '🔓 未锁定' }}</span>
              <button v-if="!configSystem.getConfig().locked" class="btn-danger" @click="handleLockConfig">
                锁定配置（不可逆）
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 图鉴系统 -->
      <CodexPanel
        v-if="currentRoute === 'codex'"
        :discoveredMaterials="codexSystem.getDiscoveredMaterials()"
        :discoveredEquipment="codexSystem.getDiscoveredEquipment()"
        :discoveredMonsters="codexSystem.getDiscoveredMonsters()"
        :discoveredSkills="codexSystem.getDiscoveredSkills()"
        :discoveredPlanets="codexSystem.getDiscoveredPlanets()"
        :categoryConfigs="codexSystem.getAllCategoryConfigs()"
        :claimReward="(cat: any, id: string) => codexSystem.claimReward(cat, id)"
        @close="currentRoute = 'realm'"
      />

      <!-- 设置面板 -->
      <SettingsPanel
        v-if="currentRoute === 'settings'"
        :settings="settingsForPanel"
        @update="handleSettingsUpdate"
        @close="currentRoute = 'realm'"
      />

      <!-- 统计面板 -->
      <StatsPanel
        v-if="currentRoute === 'stats'"
        :stats="state.stats_log"
        :endlessHighestFloor="endlessSystem.getEndlessStatus().highestFloor"
        :achievementProgress="{ completed: achievementSystem.getAchievements().filter(a => a.completed).length, total: achievementSystem.getAchievements().length }"
        @close="currentRoute = 'realm'"
      />

      <!-- 战斗日志（仅战斗页面可见） -->
      <CombatLog v-if="currentRoute === 'combat'" :log="combatSystem.structuredLog" />
      <!-- 伤害飘字（仅战斗页面可见，叠加在内容区上层） -->
      <DamageNumbers v-if="currentRoute === 'combat'" :events="events" :visible="state.settings.showDamageNumbers" />
      <DropPanel v-if="currentRoute === 'drop'" :state="state" />
      </div>
      </Transition>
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
        <span class="save-status">💾 {{ saveTimeDisplay }}</span>
      </span>
    </footer>

    <!-- 新手引导 -->
    <TutorialPanel
      :tutorialSystem="tutorialSystem"
      @skip="handleTutorialSkip"
      @next="handleTutorialNext"
    />

    <!-- 管理员面板 -->
    <Transition name="panel-popup">
    <AdminPanel
      v-if="showAdmin"
      :adminSystem="adminSystem"
      @execute="handleAdminExecute"
      @close="handleAdminClose"
    />
    </Transition>

    <!-- Toast通知 -->
    <Toast :messages="toastMessages" @dismiss="dismissToast" />

    <!-- 离线收益面板 -->
    <OfflineRewardPanel
      :visible="showOfflineRewards"
      :offlineMinutes="offlineRewards?.offlineMinutes ?? 0"
      :starCoins="offlineRewards?.starCoins ?? 0"
      :starYuan="offlineRewards?.starYuan ?? 0"
      :resources="offlineRewards?.resources ?? {}"
      :rawOfflineMinutes="offlineRewards?.rawOfflineMinutes"
      :realmName="state.realm.realm"
      :realmLevel="state.realm.level"
      @claim="handleClaimOfflineRewards"
      @close="handleCloseOfflineRewards"
    />

    <!-- 加载动画 -->
    <LoadingScreen :visible="isLoading" progress="初始化游戏系统..." />
  </div>
</template>

<style>
.app {
  display: grid;
  grid-template-rows: 48px 1fr 32px;
  grid-template-columns: 200px 1fr;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.topbar {
  grid-column: 1 / -1;
  background: var(--bg-header);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-default);
  min-width: 0;
  overflow: hidden;
}

.game-title {
  font-size: 18px;
  color: var(--accent-primary);
}

.topbar-info {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.realm-badge {
  background: var(--bg-success-strong);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  color: var(--accent-primary);
}

.currency {
  color: var(--accent-gold);
}

.currency.spirit {
  color: var(--accent-primary);
}

.currency.dao {
  color: var(--accent-purple);
}

/* 顶栏工具按钮统一大小 */
.btn-save,
.btn-admin,
.btn-replay,
.btn-new-save {
  background: none;
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-sm);
  width: 34px;
  height: 28px;
  padding: 0;
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
}

.btn-save:hover {
  background: var(--bg-success-strong);
  border-color: var(--accent-primary);
}

.btn-admin {
  border-color: var(--border-danger);
}

.btn-admin:hover {
  background: var(--bg-danger-strong);
  border-color: var(--border-danger);
}

.btn-replay {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.btn-replay:hover {
  background: var(--bg-success-strong);
}

.btn-new-save {
  border-color: var(--accent-gold);
}

.btn-new-save:hover {
  background: var(--bg-warning);
  border-color: var(--accent-gold);
}

.sidebar {
  grid-row: 2;
  background: var(--bg-header);
  border-right: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  padding: 8px;
  gap: 4px;
  overflow-y: auto;
  overflow-x: hidden;
  min-width: 0;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: transparent;
  border: none;
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  font-size: var(--font-md);
  text-align: left;
  transition: all var(--transition-fast);
}

.nav-item:hover {
  background: var(--bg-card);
  color: var(--text-primary);
}

.nav-item.active {
  background: var(--accent-primary);
  color: var(--text-inverse);
  font-weight: bold;
}

.nav-icon {
  font-size: 18px;
}

.content {
  grid-row: 2;
  grid-column: 2;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--bg-content);
  position: relative;
  min-width: 0;
  min-height: 0;
}

.page-content {
  min-height: 100%;
}

.bottombar {
  grid-column: 1 / -1;
  background: var(--bg-header);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  font-size: var(--font-sm);
  color: var(--text-muted);
  border-top: 1px solid var(--border-default);
}

.bottombar-left,
.bottombar-center,
.bottombar-right {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.breakthrough-hint {
  color: var(--accent-gold);
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.save-status {
  color: var(--text-muted);
}

.btn-bottombar {
  background: none;
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-sm);
  padding: 2px 6px;
  font-size: 14px;
}

.btn-bottombar:hover {
  background: var(--bg-success-strong);
  border-color: var(--accent-primary);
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
    /* 安全区域适配（刘海屏） */
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }

  .sidebar {
    grid-row: 3;
    flex-direction: row;
    justify-content: flex-start;
    border-right: none;
    border-top: 1px solid var(--border-default);
    padding: 4px;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scroll-snap-type: x mandatory;
    /* 底部导航适配安全区域 */
    padding-bottom: max(4px, env(safe-area-inset-bottom));
  }

  .nav-label {
    display: none;
  }

  .nav-item {
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    font-size: 10px;
    /* 最小触摸目标 44px */
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    flex-shrink: 0;
    scroll-snap-align: start;
    white-space: nowrap;
  }

  .nav-icon {
    font-size: 20px;
  }

  .content {
    grid-column: 1;
    /* 平滑滚动 */
    -webkit-overflow-scrolling: touch;
    scroll-behavior: smooth;
  }

  /* 移动端按钮增大触摸区域 */
  .btn-save,
  .btn-admin,
  .btn-replay,
  .btn-new-save,
  .btn-bottombar {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* 移动端隐藏顶栏部分信息 */
  .topbar-info {
    gap: 8px;
  }

  .realm-badge {
    display: none;
  }

  /* 移动端底栏简化 */
  .bottombar {
    font-size: 11px;
  }

  .bottombar-center {
    display: none;
  }
}

/* 触摸设备优化 */
@media (hover: none) and (pointer: coarse) {
  /* 增大所有可点击元素的触摸区域 */
  button,
  .nav-item,
  .planet-tab,
  .toggle-btn {
    min-height: 44px;
  }

  /* 禁用 hover 效果（触摸设备无 hover） */
  button:hover {
    background: inherit;
  }

  /* 长按菜单禁用 */
  * {
    -webkit-touch-callout: none;
  }
}

/* 随机星球探索面板 */
.random-planet-panel {
  padding: 16px;
}

.random-planet-panel h3 {
  margin: 0 0 16px 0;
  color: var(--accent-primary);
}

.explore-info {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.explore-points {
  font-size: 14px;
  color: var(--text-primary);
}

.regen-timer {
  font-size: 12px;
  color: var(--text-secondary);
}

.auto-discover {
  font-size: 14px;
  color: var(--text-secondary);
}

.planet-list h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.empty-hint {
  color: var(--text-secondary);
  font-size: 14px;
  padding: 20px;
  text-align: center;
}

.planet-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
  margin-bottom: 8px;
}

.planet-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.planet-name {
  font-weight: 600;
  color: var(--accent-primary);
}

.planet-size {
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.planet-detail {
  display: flex;
  gap: 16px;
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.planet-monsters {
  font-size: 13px;
  color: var(--text-secondary);
}

/* 交易面板 */
.trade-panel {
  padding: 16px;
}

.trade-panel h3 {
  margin: 0 0 16px 0;
  color: var(--accent-primary);
}

.trade-info {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.pity-info,
.collection-info {
  font-size: 14px;
  color: var(--text-primary);
}

.pity-hint {
  font-size: 12px;
  color: var(--text-secondary);
}

.npc-list h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.npc-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
  margin-bottom: 12px;
}

.npc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.npc-name {
  font-weight: 600;
  color: var(--accent-primary);
}

.npc-type {
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.npc-inventory {
  margin-bottom: 12px;
}

.trade-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-default);
}

.trade-item:last-child {
  border-bottom: none;
}

.item-name {
  font-weight: 500;
  color: var(--text-primary);
  min-width: 100px;
}

.item-exchange {
  font-size: 13px;
  color: var(--text-secondary);
  flex: 1;
}

/* 收集称号区域 */
.collection-titles {
  margin: 16px 0;
  padding: 12px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.collection-titles h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
  font-size: 14px;
}

.title-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.title-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg-header);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  opacity: 0.6;
  transition: all 0.2s;
}

.title-card.title-unlocked {
  opacity: 1;
  border-color: var(--accent-primary);
  background: linear-gradient(135deg, var(--bg-header) 0%, rgba(var(--accent-primary-rgb), 0.1) 100%);
}

.title-icon {
  font-size: 20px;
}

.title-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.title-name {
  font-weight: 600;
  color: var(--text-primary);
  font-size: 13px;
}

.title-desc {
  font-size: 12px;
  color: var(--text-secondary);
}

.title-progress {
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-card);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

/* 物品稀有度颜色 */
.item-rarity {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  min-width: 32px;
  text-align: center;
}

.item-rarity.rarity-common {
  background: #6b7280;
  color: white;
}

.item-rarity.rarity-uncommon {
  background: #10b981;
  color: white;
}

.item-rarity.rarity-rare {
  background: #3b82f6;
  color: white;
}

.item-rarity.rarity-epic {
  background: #8b5cf6;
  color: white;
}

.item-rarity.rarity-legendary {
  background: linear-gradient(135deg, #f59e0b, #ef4444);
  color: white;
}

/* 信息标签样式 */
.info-label {
  font-size: 13px;
  color: var(--text-secondary);
}

.info-value {
  font-weight: 600;
  color: var(--accent-primary);
}

.discount-badge {
  font-size: 11px;
  background: linear-gradient(135deg, #10b981, #059669);
  color: white;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  margin-left: 8px;
}

.npc-planet {
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-card);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

.btn-sm {
  padding: 4px 12px;
  font-size: 12px;
  background: var(--accent-primary);
  color: white;
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.btn-sm:hover {
  opacity: 0.9;
}

.btn-secondary {
  padding: 8px 16px;
  font-size: 13px;
  background: var(--bg-header);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.btn-secondary:hover {
  background: var(--bg-card);
}

/* 事件面板 */
.event-panel {
  padding: 16px;
}

.event-panel h3 {
  margin: 0 0 16px 0;
  color: var(--accent-primary);
}

.event-sections {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.event-section h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.effect-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  margin-bottom: 8px;
}

.effect-name {
  font-weight: 600;
  color: var(--accent-primary);
  min-width: 100px;
}

.effect-desc {
  flex: 1;
  font-size: 13px;
  color: var(--text-secondary);
}

.effect-timer {
  font-size: 12px;
  color: var(--accent-gold);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.progress-event-card,
.active-event-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
  margin-bottom: 8px;
}

.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.event-name {
  font-weight: 600;
  color: var(--text-primary);
}

.event-status {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.event-status.completed {
  background: var(--bg-success-strong);
  color: var(--accent-primary);
}

.event-status.active {
  background: var(--bg-warning-strong);
  color: var(--accent-gold);
}

.event-desc {
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.event-requirement {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--text-danger, #e74c3c);
  padding: 4px 8px;
  background: rgba(231, 76, 60, 0.08);
  border-radius: var(--radius-sm);
  margin-bottom: 4px;
}

.event-requirement.has-item {
  color: var(--text-success, #27ae60);
  background: rgba(39, 174, 96, 0.08);
}

.event-cooldown {
  font-size: 12px;
  color: var(--text-secondary);
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.04);
  border-radius: var(--radius-sm);
}

.progress-bar {
  position: relative;
  height: 20px;
  background: var(--bg-header);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-primary), var(--accent-gold));
  transition: width 0.3s ease;
}

.progress-text {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 11px;
  color: var(--text-primary);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

/* 配置面板 */
.config-panel {
  padding: 16px;
}

.config-panel h3 {
  margin: 0 0 16px 0;
  color: var(--accent-primary);
}

.config-sections {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.config-section h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.preset-btn {
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.preset-btn:hover:not(:disabled) {
  background: var(--bg-header);
  border-color: var(--accent-primary);
}

.preset-btn.active {
  background: var(--accent-primary);
  color: white;
  border-color: var(--accent-primary);
}

.preset-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.config-sliders {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.config-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
}

.config-item label {
  min-width: 80px;
  font-size: 14px;
  color: var(--text-primary);
}

.config-item input[type="range"] {
  flex: 1;
  height: 6px;
  -webkit-appearance: none;
  appearance: none;
  background: var(--bg-header);
  border-radius: 3px;
  outline: none;
}

.config-item input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  background: var(--accent-primary);
  border-radius: 50%;
  cursor: pointer;
}

.config-item input[type="range"]:disabled {
  opacity: 0.5;
}

.config-item span {
  min-width: 50px;
  text-align: right;
  font-size: 14px;
  color: var(--accent-gold);
}

.lock-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
}

.lock-status span {
  font-size: 14px;
  color: var(--text-primary);
}

.btn-danger {
  padding: 8px 16px;
  background: var(--bg-danger);
  color: white;
  border: 1px solid var(--border-danger);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.btn-danger:hover {
  background: var(--bg-danger-strong);
}
</style>

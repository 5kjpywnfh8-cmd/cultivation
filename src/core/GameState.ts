/**
 * 星渊仙途 - 核心状态管理
 *
 * 定义 PlayerState 顶层结构和默认值工厂函数。
 * 数据结构参考：设计方案/补充-存档数据结构.md
 */

// ==================== 境界 ====================

/** 境界名 */
export type RealmName = '练气' | '筑基' | '金丹' | '元婴' | '化神' | '渡劫' | '无限';

/** 境界进度 */
export interface RealmProgress {
  realm: RealmName;
  tier: number;
  level: number;
  starYuan: number;
  starYuanToNext: number;
}

// ==================== 装备 ====================

export type EquipmentSlot = 'weapon' | 'helmet' | 'armor' | 'gauntlet' | 'boot' | 'talisman';

export type EquipmentQuality =
  | 'common'
  | 'fine'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'primordial'
  | 'ancient'
  | 'infinite';

export type AffixType =
  | 'atkPct' | 'defPct' | 'hpPct'
  | 'critRate' | 'critDmg' | 'penetration' | 'dodge'
  | 'starYuanGain' | 'gatherSpeed' | 'prodSpeed'
  | 'dropRate' | 'cdReduction' | 'skillDmg'
  | 'lifeSteal' | 'dmgReduction' | 'allStats'
  | 'berserkerRage' | 'ironWall' | 'lifeDrain'
  | 'critMaster' | 'gatherMaster' | 'prodMaster'
  | 'luckyStar' | 'endlessPower';

export interface Affix {
  type: AffixType;
  value: number;
  isNegative: boolean;
}

export interface Equipment {
  id: string;
  templateId: string;
  name: string;
  slot: EquipmentSlot;
  quality: EquipmentQuality;
  level?: number;
  setId?: string;
  qualityLevel: number;
  enhanceLevel: number;
  affixes: Affix[];
  totalAffixSlots: number;
  sourcePlanet?: string;
  locked: boolean;
  acquiredAt: number;
}

// ==================== 功法 ====================

export type SkillType = 'active' | 'passive';
export type SkillStatus = 'locked' | 'available' | 'learned';

export interface Skill {
  id: string;
  name: string;
  type: SkillType;
  status: SkillStatus;
  trainLevel: number;
  evolutionLevel: number;
  fragmentCount: number;
  fragmentRequired: number;
  cooldownEndsAt: number;
}

// ==================== 生产系统 ====================

export type DeviceType =
  | 'smelter' | 'distiller' | 'extractor'
  | 'alchemyFurnace' | 'refiner' | 'forge' | 'spaceFolder';

export interface ProductionItem {
  recipeId: string;
  outputName: string;
  quantity: number;
  startedAt: number;
  finishAt: number;
}

export interface Device {
  type: DeviceType;
  unlocked: boolean;
  level: number;
  maxLevel: number;
  queue: ProductionItem[];
  queueCapacity: number;
}

export type ManualCraftJobKind = 'recipe' | 'equipment';

export interface ManualCraftJob {
  id: string;
  kind: ManualCraftJobKind;
  recipeId?: string;
  templateId?: string;
  qualityMode?: string;
  quantity: number;
  remaining: number;
  duration: number;
  startedAt: number;
}

export interface ForgeCraftJob {
  id: string;
  templateId: string;
  qualityMode: string;
  planetId: PlanetId;
  remaining: number;
  duration: number;
  startedAt: number;
}

export interface ForgeAutomationState {
  enabled: boolean;
  templateId: string | null;
  qualityMode: string;
  planetId: PlanetId | null;
  lastStopReason: string | null;
}

// ==================== 星球系统 ====================

/** 天气类型 */
export type WeatherType = 'normal' | 'rain' | 'thunderstorm' | 'spatialRift' | 'eruption' | 'blizzard' | 'cloudSea' | 'voidRift' | 'divineDescent' | 'xumingShift';

export type PlanetId =
  | 'origin' | 'xuantie' | 'lingzhi' | 'youming'
  | 'tianjing' | 'huoshan' | 'bingfeng' | 'hundun'
  | 'fukong' | 'shenyuan' | 'shenyu' | 'xuming';

export interface FarmPlot {
  plotId: number;
  seedId: string | null;
  plantedAt: number;
  harvestAt: number;
  level: number;
  autoReplant: boolean;
}

export interface InvasionState {
  active: boolean;
  wave: number;
  totalWaves: number;
  pendingMonsters: { templateId: string; spawnDelay: number }[];
  activeMonsters: unknown[];
  killedCount: number;
  totalCount: number;
  startedAt: number;
  waveInterval: number;
  nextWaveAt: number;
  defenseSuccessCount: number;
}

export interface Planet {
  id: PlanetId;
  name: string;
  unlocked: boolean;
  autoCollect: boolean;
  maxFarmPlots: number;
  farmPlots: FarmPlot[];
  exploredAreas: string[];
  bossLastKilledAt: number;
  hiddenBossUnlocked: boolean;
  hiddenBossProgress: Record<string, number>;
  currentWeather: WeatherType;
  weatherRemaining: number;
  secondaryWeather: WeatherType;
  secondaryWeatherRemaining: number;
  resourceReserves: Record<string, {
    current: number;
    max: number;
    regenRate: number;
  }>;
  mapTiles: unknown[];
  defenseBuildings: unknown[];
  invasion: InvasionState;
}

// ==================== 货币 ====================

export interface Currency {
  starCoins: number;
  spiritStones: number;
  daoYun: number;
}

// ==================== 背包 ====================

export interface InventoryItem {
  id: string;
  name: string;
  type:
    | 'resource' | 'material' | 'consumable' | 'pill'
    | 'protectionCharm' | 'enhancementStone' | 'evolutionStone'
    | 'refiningStone' | 'breakthroughStone' | 'blueprint'
    | 'seed' | 'fragment';
  quantity: number;
  maxStack: number;
  /** 限时物品过期时间戳 */
  expiresAt?: number;
}

export interface Inventory {
  items: Record<string, InventoryItem>;
  capacity: number;
}

// ==================== 任务系统 ====================

export type QuestStatus = 'locked' | 'active' | 'completed' | 'claimed' | 'skipped';

export interface QuestProgress {
  questId: string;
  status: QuestStatus;
  currentProgress: number;
  targetProgress: number;
  completedAt: number;
}

export interface QuestState {
  currentChapter: number;
  activeQuestId: string | null;
  quests: Record<string, QuestProgress>;
}

// ==================== 成就系统 ====================

export type AchievementTier = 'none' | 'bronze' | 'silver' | 'gold';

export interface Achievement {
  id: string;
  name: string;
  tier: AchievementTier;
  currentProgress: number;
  tierThresholds: [number, number, number];
  rewardClaimed: [boolean, boolean, boolean];
}

// ==================== 战斗状态 ====================

export type DungeonId =
  | 'stardustMine' | 'herbGarden' | 'netherTrial'
  | 'thunderRealm' | 'chaosVision' | 'abyssRift'
  | 'tribulation' | 'ancientTrial';

export interface DungeonRecord {
  id: DungeonId;
  dailyUsed: number;
  dailyMax: number;
  lastResetAt: number;
  weeklyUsed: number;
  weeklyMax: number;
  weeklyResetAt: number;
  highestFloor: number;
  tribulationStage: number;
  ancientTrialStage: number;
}

export interface CombatState {
  currentPlanet: PlanetId;
  bossTimers: Record<string, number>;
  dungeons: DungeonRecord[];
  totalKills: number;
  totalCrits: number;
  totalDodges: number;
  bossKillCounts: Record<string, number>;
  /** 最近一次掉落物品列表（用于 UI 展示） */
  lastDropItems: { itemId: string; itemName: string; quantity: number; quality?: string }[];
}

// ==================== 离线系统 ====================

export interface OfflineConfig {
  autoCollectPlanets: PlanetId[];
  autoProduce: boolean;
  autoHarvest: boolean;
  /** 离线收益后置缩放；分档系数仍以设计方案为准 */
  offlineMultiplier: number;
  maxOfflineSeconds: number;
}

export interface OfflineRewardBreakdown {
  coefficients: {
    autoCombat: number;
    autoCollect: number;
    buildingProduction: number;
    farm: number;
    starYuan: number;
  };
  rewardScale: number;
  combatStarCoins: number;
  gatherResources: Record<string, number>;
  buildingProductionItems: Record<string, number>;
  legacyProductionItems: Record<string, number>;
  farmItems: Record<string, number>;
  realmStarYuan: number;
  consumedMaterials: Record<string, number>;
}

export interface OfflineRewards {
  offlineSeconds: number;
  resources: Record<string, number>;
  starCoins: number;
  starYuan: number;
  farmHarvests: Record<string, number>;
  breakdown?: OfflineRewardBreakdown;
  claimed: boolean;
}

// ==================== 周目系统 ====================

export interface CycleInheritance {
  equipmentIds: string[];
  skillIds: string[];
  deviceLevels: Record<string, number>;
  starCoins: number;
  spiritStones: number;
  daoYun: number;
}

export interface CycleState {
  currentCycle: number;
  monsterMultiplier: number;
  monsterHpMultiplier: number;
  bossAttackMultiplier: number;
  bossDefenseMultiplier: number;
  bossHpMultiplier: number;
  dropMultiplier: number;
  starYuanMultiplier: number;
  resourceMultiplier: number;
  endlessUnlocked: boolean;
  inheritance: CycleInheritance | null;
}

// ==================== 无尽模式 ====================

export interface EndlessTalent {
  id: string;
  level: number;
  maxLevel: number;
}

export interface EndlessState {
  currentFloor: number;
  highestFloor: number;
  score: number;
  totalTalentPoints: number;
  spentTalentPoints: number;
  talents: Record<string, EndlessTalent>;
  unlockedSkills: string[];
  inProgress: boolean;
  currentFloorProgress: number;
  checkpoint: number;
}

// ==================== 科技树 ====================

export type ResearchCrystalType = 'cyan' | 'green' | 'blue' | 'purple' | 'gold' | 'red';

export type ResearchCrystalStock = Record<ResearchCrystalType, number>;

export interface ResearchStationState {
  currentRecipe: ResearchCrystalType | null;
  progress: number;
  storedCrystals: Partial<ResearchCrystalStock>;
  hp: number;
  maxHp: number;
}

export interface TechTreeState {
  researchPoints?: number;
  legacyResearchPoints: number;
  crystals: ResearchCrystalStock;
  researchStationLevel: number;
  researchStations: Record<string, ResearchStationState>;
  nodes: Record<string, {
    researched: boolean;
    progress: number;
    level?: number;
  }>;
}

// ==================== 商店 ====================

export interface ShopPurchaseRecord {
  itemId: string;
  purchasedCount: number;
  limitCount: number;
}

export interface ShopState {
  dailyPurchases: ShopPurchaseRecord[];
  dailyRefreshedAt: number;
  weeklyPurchases: ShopPurchaseRecord[];
  weeklyRefreshedAt: number;
}

// ==================== 星舟 ====================

export interface StarShip {
  capacityLevel: number;
  capacity: number;
  autoRouteUnlocked: boolean;
  portalUnlocked: boolean;
  portalFuel: number;
  autoRoute: {
    enabled: boolean;
    sourcePlanet: string;
    targetPlanet: string;
    transportItems: string[];
  } | null;
}

// ==================== 图鉴 ====================

export interface CodexState {
  collectedEquipments: string[];
  collectedMaterials: string[];
  completedSets: string[];
  setProgress: Record<string, number>;
  defeatedBosses: string[];
  exploredAreas: string[];
  learnedSkills: string[];
  discoveredPlanets: string[];
}

// ==================== 天气 ====================

export interface WeatherState {
  currentWeathers: Record<PlanetId, WeatherType>;
  weatherRemaining: Record<PlanetId, number>;
  secondaryWeathers: Record<PlanetId, WeatherType>;
  secondaryWeatherRemaining: Record<PlanetId, number>;
  nextWeatherEventAt: number;
  specialWeatherGatherCount: number;
}

// ==================== 玩家属性 ====================

export interface PlayerStats {
  attack: number;
  defense: number;
  hp: number;
  critRate: number;
  critDamage: number;
  penetration: number;
  dodgeRate: number;
  hpRegen: number;
  currentHp: number;
}

/** 境界基础属性（不含装备加成，用于属性计算基准） */
export interface BaseStats {
  attack: number;
  defense: number;
  hp: number;
}

// ==================== 统计 ====================

export interface GameStats {
  totalOnlineSeconds: number;
  totalOfflineSeconds: number;
  totalStarCoinsEarned: number;
  totalSpiritStonesEarned: number;
  totalDaoYunEarned: number;
  totalGatherCount: number;
  totalProduceCount: number;
  totalCraftCount: number;
  totalAlchemyCount: number;
  totalEnhanceCount: number;
  highestEnhanceLevel: number;
  totalAffixCount: number;
  specialWeatherGatherCount: number;
  totalDungeonClears: number;
  learnedSkillCount: number;
  highestDamage: number;
  consecutiveLoginDays: number;
  skillKillCount: number;
  killByType: Record<string, number>;
  gameCompleted: boolean;
  noHitBossKills: number;
  speedKillBoss: number;
  fastestDungeonClear: number;
  uniqueEquipmentsCollected: number;
  qualityEquipments: Record<string, number>;
  setsCompleted: number;
  uniqueMaterialsCollected: number;
  totalAreasExplored: number;
  areasExploredPerPlanet: Record<string, number>;
  thunderSkillUses: number;
  /** 已开启宝箱数量 */
  chestsOpened: number;
  /** 已发现远古遗迹数量 */
  ancientRuinsFound: number;
  /** 已发现隐藏区域数量 */
  hiddenAreasFound: number;
}

// ==================== 设置 ====================

export interface PlayerSettings {
  autoCombat: boolean;
  showDamageNumbers: boolean;
  equipmentAutoCleanup: {
    enabled: boolean;
    mode: 'sell' | 'dismantle';
    maxQuality: EquipmentQuality;
  };
  sfxVolume: number;
  bgmVolume: number;
  offlineNotify: boolean;
  combatSpeed: 1 | 2 | 3;
  autoBossChallenge: boolean;
  hpPotionThreshold: number;
  autoUseBuffs: boolean;
}

// ==================== 游戏配置 ====================

/** 死亡惩罚类型 */
export type DeathPenalty = 'none' | 'normal' | 'hardcore';

/** 游戏难度模式 */
export type DifficultyMode = 'casual' | 'normal' | 'survival' | 'hardcore' | 'sandbox';

/** 游戏配置（持久化到存档） */
export interface GameConfig {
  /** 当前难度模式 */
  mode: DifficultyMode;
  // === 创建时锁定字段 ===
  /** 资源产出倍率 */
  resourceMultiplier: number;
  /** 离线收益后置缩放，不替代分档系数 */
  offlineMultiplier: number;
  /** 掉落率倍率 */
  dropRateMultiplier: number;
  /** 死亡惩罚 */
  deathPenalty: DeathPenalty;
  /** 成就倍率 */
  achievementMultiplier: number;
  // === 游戏内可调字段 ===
  /** 怪物属性倍率 */
  monsterMultiplier: number;
  /** 建造消耗倍率 */
  buildCostMultiplier: number;
  /** 探索速度倍率 */
  exploreSpeedMultiplier: number;
  /** 事件触发率倍率 */
  eventChanceMultiplier: number;
  /** 商人出现率倍率 */
  merchantAppearanceRate: number;
  /** 自动战斗 */
  autoCombatEnabled: boolean;
  /** 战斗速度 */
  combatSpeed: number;
  /** 离线效率（0-1，作为后置缩放或难度配置使用） */
  offlineEfficiency: number;
  // === 元数据 ===
  /** 配置是否已锁定（创建存档后锁定核心配置） */
  locked: boolean;
}

// ==================== PlayerState 顶层结构 ====================

export interface PlayerState {
  // 元数据
  version: number;
  createdAt: number;
  lastSavedAt: number;
  lastOnlineAt: number;
  playerName?: string;
  /** 新手引导是否已完成/跳过 */
  tutorialCompleted: boolean;
  tutorialCompletedBy?: 'progress' | 'skip' | 'debug-skip';
  /** 新手引导当前步骤索引（用于断点续接） */
  tutorialStep: number;
  /** 已显示过的系统引导气泡 */
  tutorialSystemGuideSeen: string[];
  /** 星系解锁状态 */
  galaxies: {
    /** 凡人星系（初始解锁） */
    mortal: boolean;
    /** 灵修星系（等级21+） */
    spirit: boolean;
    /** 天劫星系（等级41+） */
    tribulation: boolean;
    /** 仙界星系（等级61+） */
    immortal: boolean;
  };

  // 核心数据
  realm: RealmProgress;
  stats: PlayerStats;
  /** 境界基础属性（不含装备加成，用于属性计算基准） */
  baseStats: BaseStats;
  currency: Currency;
  inventory: Inventory;
  equippedGear: Record<EquipmentSlot, string | null>;
  allEquipment: Record<string, Equipment>;
  equipmentOperationLog: Array<{
    action: 'sell' | 'dismantle' | 'autoSell' | 'autoDismantle' | 'batchSell' | 'batchDismantle' | 'batchEnhance';
    equipmentIds: string[];
    rewards: { starCoins: number; items: Record<string, number> };
    message: string;
    createdAt: number;
  }>;
  skills: Record<string, Skill>;
  unlockedActiveSlots: number;
  unlockedPassiveSlots: number;
  activeSkillSlots: (string | null)[];
  passiveSkillSlots: (string | null)[];

  // 生产系统
  devices: Record<DeviceType, Device>;
  manualCraftQueue: ManualCraftJob[];
  forgeCraftJobs: ForgeCraftJob[];
  forgeAutomation: ForgeAutomationState;

  // 星球系统
  planets: Record<PlanetId, Planet>;
  starShip: StarShip;

  // 任务与成就
  quests: QuestState;
  achievements: Record<string, Achievement>;
  unlockedTitles: string[];
  equippedTitle: string | null;
  codex: CodexState;

  // 天气
  weather: WeatherState;

  // 战斗
  combat: CombatState;
  autoChallengeBoss: {
    enabled: boolean;
    targetBossIds: string[];
    retryOnFail: boolean;
    retreatHpThreshold: number;
  };

  // 商店
  shop: ShopState;
  bossChallengeTickets: number;

  // 离线
  offlineConfig: OfflineConfig;
  pendingOfflineRewards: OfflineRewards | null;

  // 周目
  cycle: CycleState;
  endless: EndlessState;

  // 科技树
  techTree: TechTreeState;

  // 每日任务
  dailyQuest: {
    streak: number;
    lastRefreshDate: string;
  };

  // 成就系统持久化（由 AchievementSystem beforeSave/afterLoad 管理）
  _achievements?: Record<string, { progress: number; stage: number; completed: boolean }>;
  _titles?: Record<string, { unlocked: boolean; equipped: boolean }>;
  _equippedTitle?: string | null;
  /** 追踪的成就ID列表（最多3个） */
  _trackedAchievementIds?: string[];

  // 随机星球系统持久化（由 RandomPlanetSystem beforeSave/afterLoad 管理）
  _randomPlanets?: {
    discoveredPlanets: Array<{
      id: string;
      name: string;
      terrainId: string;
      resourceId: string;
      monsterIds: string[];
      discoveredAt: number;
      explored: boolean;
      width: number;
      height: number;
      seed: number;
      quality: string;
      hasBoss: boolean;
    }>;
    explorePoints: number;
    nextAutoDiscoverAt: number;
    lastExplorePointRegen: number;
    /** 探索进度（100/500/1000里程碑） */
    exploreProgress: number;
    /** 已领取的里程碑进度值 */
    milestoneRewardsClaimed: number[];
    /** 藏宝图数量 */
    treasureMapCount: number;
  };

  // 地图系统持久化（由 MapSystem beforeSave/afterLoad 管理）
  _buildings?: Record<string, unknown>;
  _maps?: Record<string, unknown[][]>;
  _playerPositions?: Record<string, { x: number; y: number }>;
  _unlockedTeleports?: Record<string, string[]>;
  _actionPoints?: number;
  _lastAutoProductionAt?: number;
  _lastWeatherDamageAt?: number;
  _lastAutoRepairAt?: number;
  _totalBuildsCompleted?: number;
  _hiddenAreas?: Record<string, unknown[]>;
  _chests?: Record<string, unknown>;
  _ancientRuins?: Record<string, unknown>;
  _nestDefeatCounts?: Record<string, number>;
  _invasionNests?: Record<string, { level: number; destroyed: boolean; respawnAt: number }>;

  // 其他
  stats_log: GameStats;
  settings: PlayerSettings;
  /** 游戏配置（难度模式、倍率等） */
  gameConfig: GameConfig;
}

// ==================== 默认值工厂 ====================

const SAVE_VERSION = 1;

function createDefaultInvasion(): InvasionState {
  return {
    active: false, wave: 0, totalWaves: 0,
    pendingMonsters: [], activeMonsters: [],
    killedCount: 0, totalCount: 0, startedAt: 0,
    waveInterval: 0, nextWaveAt: 0, defenseSuccessCount: 0,
  };
}

function createDefaultPlanet(id: PlanetId, name: string, unlocked: boolean, resources: Record<string, { current: number; max: number; regenRate: number }> = {}): Planet {
  return {
    id, name, unlocked,
    autoCollect: false,
    maxFarmPlots: 0, farmPlots: [], exploredAreas: [],
    bossLastKilledAt: 0, hiddenBossUnlocked: false,
    hiddenBossProgress: {},
    currentWeather: 'normal', weatherRemaining: 0,
    secondaryWeather: 'normal', secondaryWeatherRemaining: 0,
    resourceReserves: resources,
    mapTiles: [], defenseBuildings: [],
    invasion: createDefaultInvasion(),
  };
}

export function createNewPlayerState(): PlayerState {
  const now = Date.now();

  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSavedAt: now,
    lastOnlineAt: now,
    tutorialCompleted: false,
    tutorialStep: 0,
    tutorialSystemGuideSeen: [],
    galaxies: {
      mortal: true,
      spirit: false,
      tribulation: false,
      immortal: false,
    },

    realm: { realm: '练气', tier: 1, level: 1, starYuan: 0, starYuanToNext: 100 },
    stats: {
      attack: 15, defense: 8, hp: 50,
      critRate: 0, critDamage: 0, penetration: 0,
      dodgeRate: 0, hpRegen: 1, currentHp: 50,
    },
    baseStats: { attack: 15, defense: 8, hp: 50 },
    currency: { starCoins: 0, spiritStones: 0, daoYun: 0 },
    inventory: { items: {}, capacity: 0 },
    equippedGear: {
      weapon: null, helmet: null, armor: null,
      gauntlet: null, boot: null, talisman: null,
    },
    allEquipment: {},
    equipmentOperationLog: [],
    skills: {},
    unlockedActiveSlots: 1,
    unlockedPassiveSlots: 0,
    activeSkillSlots: [null, null, null, null, null],
    passiveSkillSlots: [null, null, null],

    devices: {
      smelter:        { type: 'smelter',        unlocked: true,  level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      distiller:      { type: 'distiller',      unlocked: false, level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      extractor:      { type: 'extractor',      unlocked: false, level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      alchemyFurnace: { type: 'alchemyFurnace', unlocked: false, level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      refiner:        { type: 'refiner',        unlocked: false, level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      forge:          { type: 'forge',          unlocked: true,  level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
      spaceFolder:    { type: 'spaceFolder',    unlocked: false, level: 0, maxLevel: 5, queue: [], queueCapacity: 3 },
    },
    manualCraftQueue: [],
    forgeCraftJobs: [],
    forgeAutomation: {
      enabled: false,
      templateId: null,
      qualityMode: 'random',
      planetId: null,
      lastStopReason: null,
    },

    planets: {
      origin: createDefaultPlanet('origin', '起源星', true, {
        iron_ore:      { current: 50000, max: 50000, regenRate: 500 },
        copper_ore:    { current: 50000, max: 50000, regenRate: 500 },
        star_dust:     { current: 50000, max: 50000, regenRate: 500 },
        wood_crystal:  { current: 50000, max: 50000, regenRate: 500 },
        spirit_liquid: { current: 50000, max: 50000, regenRate: 500 },
      }),
      xuantie: createDefaultPlanet('xuantie', '玄铁星', true, {
        refined_iron: { current: 100000, max: 100000, regenRate: 1000 },
        iron_ore:     { current: 100000, max: 100000, regenRate: 1000 },
        copper_ore:   { current: 100000, max: 100000, regenRate: 1000 },
        star_dust:    { current: 100000, max: 100000, regenRate: 1000 },
      }),
      lingzhi: createDefaultPlanet('lingzhi', '灵植星', true, {
        wood_crystal:  { current: 100000, max: 100000, regenRate: 1000 },
        spirit_liquid: { current: 100000, max: 100000, regenRate: 1000 },
        spore:         { current: 30000, max: 30000, regenRate: 0 },
        life_dew:      { current: 20000, max: 20000, regenRate: 0 },
      }),
      youming: createDefaultPlanet('youming', '幽冥星', false, {
        soul_stone: { current: 80000, max: 80000, regenRate: 800 },
        dark_moss:  { current: 80000, max: 80000, regenRate: 800 },
        ghost_fire: { current: 25000, max: 25000, regenRate: 0 },
      }),
      tianjing: createDefaultPlanet('tianjing', '天晶星', false, {
        sky_crystal:    { current: 50000, max: 50000, regenRate: 0 },
        thunder_marrow: { current: 25000, max: 25000, regenRate: 0 },
        arc_stone:      { current: 50000, max: 50000, regenRate: 0 },
      }),
      huoshan: createDefaultPlanet('huoshan', '火山星', false, {
        fire_crystal:  { current: 50000, max: 50000, regenRate: 0 },
        lava_essence:  { current: 30000, max: 30000, regenRate: 0 },
        earth_fire:    { current: 10000, max: 10000, regenRate: 0 },
      }),
      bingfeng: createDefaultPlanet('bingfeng', '冰封星', false, {
        ice_stone:     { current: 50000, max: 50000, regenRate: 0 },
        ice_soul:      { current: 30000, max: 30000, regenRate: 0 },
        frost_essence: { current: 10000, max: 10000, regenRate: 0 },
      }),
      hundun: createDefaultPlanet('hundun', '混沌星', false, {
        chaos_stone:  { current: 10000, max: 10000, regenRate: 0 },
        void_vine:    { current: 10000, max: 10000, regenRate: 0 },
        dao_fragment: { current: 5000, max: 5000, regenRate: 0 },
      }),
      fukong: createDefaultPlanet('fukong', '浮空星', false, {
        wind_stone:    { current: 30000, max: 30000, regenRate: 0 },
        cloud_crystal: { current: 30000, max: 30000, regenRate: 0 },
        sky_water:     { current: 10000, max: 10000, regenRate: 0 },
      }),
      shenyuan: createDefaultPlanet('shenyuan', '深渊星', false, {
        abyss_stone:   { current: 10000, max: 10000, regenRate: 0 },
        chaos_origin:  { current: 5000, max: 5000, regenRate: 0 },
        void_essence:  { current: 3000, max: 3000, regenRate: 0 },
      }),
      shenyu: createDefaultPlanet('shenyu', '神域星', false, {
        divine_crystal:  { current: 8000, max: 8000, regenRate: 0 },
        sacred_essence:  { current: 5000, max: 5000, regenRate: 0 },
        divine_spark:    { current: 2000, max: 2000, regenRate: 0 },
      }),
      xuming: createDefaultPlanet('xuming', '虚明星', false, {
        xuming_stone:   { current: 6000, max: 6000, regenRate: 0 },
        origin_power:   { current: 4000, max: 4000, regenRate: 0 },
        xuming_light:   { current: 1500, max: 1500, regenRate: 0 },
      }),
    },

    starShip: {
      capacityLevel: 1, capacity: 20,
      autoRouteUnlocked: false, portalUnlocked: false, portalFuel: 0,
      autoRoute: null,
    },

    quests: { currentChapter: 1, activeQuestId: '1.1', quests: {} },
    achievements: {},
    unlockedTitles: [],
    equippedTitle: null,
    codex: {
      collectedEquipments: [], collectedMaterials: [],
      completedSets: [], setProgress: {},
      defeatedBosses: [], exploredAreas: [],
      learnedSkills: [], discoveredPlanets: [],
    },

    weather: {
      currentWeathers: {
        origin: 'normal', xuantie: 'normal', lingzhi: 'normal', youming: 'normal',
        tianjing: 'normal', huoshan: 'normal', bingfeng: 'normal',
        hundun: 'normal', fukong: 'normal', shenyuan: 'normal',
        shenyu: 'normal', xuming: 'normal',
      },
      weatherRemaining: {
        origin: 0, xuantie: 0, lingzhi: 0, youming: 0,
        tianjing: 0, huoshan: 0, bingfeng: 0,
        hundun: 0, fukong: 0, shenyuan: 0,
        shenyu: 0, xuming: 0,
      },
      secondaryWeathers: {
        origin: 'normal', xuantie: 'normal', lingzhi: 'normal', youming: 'normal',
        tianjing: 'normal', huoshan: 'normal', bingfeng: 'normal',
        hundun: 'normal', fukong: 'normal', shenyuan: 'normal',
        shenyu: 'normal', xuming: 'normal',
      },
      secondaryWeatherRemaining: {
        origin: 0, xuantie: 0, lingzhi: 0, youming: 0,
        tianjing: 0, huoshan: 0, bingfeng: 0,
        hundun: 0, fukong: 0, shenyuan: 0,
        shenyu: 0, xuming: 0,
      },
      nextWeatherEventAt: now + 300000,
      specialWeatherGatherCount: 0,
    },

    combat: {
      currentPlanet: 'xuantie',
      bossTimers: {},
      dungeons: [
        { id: 'stardustMine',  dailyUsed: 0, dailyMax: 3, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'herbGarden',    dailyUsed: 0, dailyMax: 3, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'netherTrial',   dailyUsed: 0, dailyMax: 3, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'thunderRealm',  dailyUsed: 0, dailyMax: 3, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'chaosVision',   dailyUsed: 0, dailyMax: 3, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'abyssRift',     dailyUsed: 0, dailyMax: 0, lastResetAt: 0,  weeklyUsed: 0, weeklyMax: 3, weeklyResetAt: now, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'tribulation',   dailyUsed: 0, dailyMax: 1, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
        { id: 'ancientTrial',  dailyUsed: 0, dailyMax: 1, lastResetAt: now, weeklyUsed: 0, weeklyMax: 0, weeklyResetAt: 0, highestFloor: 0, tribulationStage: 0, ancientTrialStage: 0 },
      ],
      totalKills: 0, totalCrits: 0, totalDodges: 0, bossKillCounts: {}, lastDropItems: [],
    },

    shop: {
      dailyPurchases: [], dailyRefreshedAt: 0,
      weeklyPurchases: [], weeklyRefreshedAt: 0,
    },
    bossChallengeTickets: 0,
    autoChallengeBoss: {
      enabled: false, targetBossIds: [],
      retryOnFail: false, retreatHpThreshold: 0,
    },

    offlineConfig: {
      autoCollectPlanets: [], autoProduce: false,
      autoHarvest: false, offlineMultiplier: 1.0, maxOfflineSeconds: 28800,
    },
    pendingOfflineRewards: null,

    cycle: {
      currentCycle: 1, monsterMultiplier: 1.0, monsterHpMultiplier: 1.0,
      bossAttackMultiplier: 1.0, bossDefenseMultiplier: 1.0, bossHpMultiplier: 1.0,
      dropMultiplier: 1.0, starYuanMultiplier: 1.0, resourceMultiplier: 1,
      endlessUnlocked: false, inheritance: null,
    },
    endless: {
      currentFloor: 0, highestFloor: 0, score: 0,
      totalTalentPoints: 0, spentTalentPoints: 0,
      talents: {}, unlockedSkills: [],
      inProgress: false, currentFloorProgress: 0, checkpoint: 0,
    },

    techTree: {
      researchPoints: 0,
      legacyResearchPoints: 0,
      crystals: { cyan: 0, green: 0, blue: 0, purple: 0, gold: 0, red: 0 },
      researchStationLevel: 0,
      researchStations: {},
      nodes: {},
    },

    dailyQuest: {
      streak: 0, lastRefreshDate: '',
    },

    stats_log: {
      totalOnlineSeconds: 0, totalOfflineSeconds: 0,
      totalStarCoinsEarned: 0, totalSpiritStonesEarned: 0, totalDaoYunEarned: 0,
      totalGatherCount: 0, totalProduceCount: 0, totalCraftCount: 0,
      totalAlchemyCount: 0, totalEnhanceCount: 0, highestEnhanceLevel: 0,
      totalAffixCount: 0, specialWeatherGatherCount: 0, totalDungeonClears: 0,
      learnedSkillCount: 0, highestDamage: 0,
      consecutiveLoginDays: 0, skillKillCount: 0,
      killByType: {}, noHitBossKills: 0, speedKillBoss: 0, fastestDungeonClear: 999999,
      uniqueEquipmentsCollected: 0, qualityEquipments: {}, setsCompleted: 0, uniqueMaterialsCollected: 0,
      totalAreasExplored: 0, areasExploredPerPlanet: {}, thunderSkillUses: 0,
      chestsOpened: 0, ancientRuinsFound: 0, hiddenAreasFound: 0,
      gameCompleted: false,
    },

    settings: {
      autoCombat: true, showDamageNumbers: true,
      equipmentAutoCleanup: { enabled: false, mode: 'sell', maxQuality: 'common' },
      sfxVolume: 0.8, bgmVolume: 0.5, offlineNotify: true,
      combatSpeed: 1, autoBossChallenge: false,
      hpPotionThreshold: 0.5, autoUseBuffs: true,
    },

    gameConfig: {
      mode: 'normal',
      resourceMultiplier: 1.0,
      offlineMultiplier: 1.0,
      dropRateMultiplier: 1.0,
      deathPenalty: 'normal',
      achievementMultiplier: 1.0,
      monsterMultiplier: 1.0,
      buildCostMultiplier: 1.0,
      exploreSpeedMultiplier: 1.0,
      eventChanceMultiplier: 1.0,
      merchantAppearanceRate: 1.0,
      autoCombatEnabled: true,
      combatSpeed: 1,
      offlineEfficiency: 0.5,
      locked: false,
    },
  };
}

/**
 * 星渊仙途 - 星球地图格子系统
 *
 * 职责：
 * - N×M 格子地图，支持固定/随机布局
 * - 种子随机（确定性生成，存档可重现）
 * - 7 种格子类型（空地、矿脉、灵田、巢穴、障碍物、Boss领地、传送点）
 * - 玩家移动系统（行动力）
 * - 视野系统（按境界扩展）
 * - 传送点系统
 * - 格子采集交互
 * - 建筑系统（建筑通过 buildingId 附着在格子上，不是独立格子类型）
 * - 地图重置规则（新周目）
 *
 * 设计参考：13-建筑系统设计.md、14-探索系统设计.md、17-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId } from '../core/GameState';
import { SeededRandom, hashCode } from '../utils/SeededRandom';
import { getItemName } from '../utils/names';
import { WEATHER_BUILDING_EFFECTS } from './WeatherSystem';
import farmCropsRaw from '../config/farm-crops.json';

// ==================== 格子类型 ====================

/**
 * 7 种格子类型
 * - empty: 空地（可建造）
 * - mine: 矿脉（可采集矿石）
 * - farm: 灵田（可采集灵草）
 * - nest: 怪物巢穴（可清剿）
 * - obstacle: 障碍物（阻挡移动，可破坏）
 * - boss_territory: Boss领地（挑战Boss）
 * - teleport: 传送点（解锁后可快速传送）
 *
 * 建筑通过 tile.buildingId 附着在格子上，不作为独立格子类型。
 */
export type TileType = 'empty' | 'mine' | 'farm' | 'nest' | 'obstacle' | 'boss_territory' | 'teleport';

/** 隐藏区域解锁条件类型 */
export type HiddenAreaUnlockType = 'explore_percent' | 'nests_defeated' | 'boss_defeated' | 'realm_reached' | 'tile_revealed';

/** 隐藏区域 */
export interface HiddenArea {
  id: string;
  name: string;
  description: string;
  planetId: string;
  x: number;
  y: number;
  unlockType: HiddenAreaUnlockType;
  /** 解锁所需数值（如50表示探索50%，或击败5个巢穴） */
  unlockRequirement: number;
  /** 是否已被发现 */
  discovered: boolean;
  /** 发现奖励 */
  rewards: Record<string, { min: number; max: number }>;
}

/** 宝箱 */
export interface TreasureChest {
  id: string;
  planetId: string;
  x: number;
  y: number;
  opened: boolean;
  /** 宝箱品质影响奖励数量 */
  quality: 'common' | 'rare' | 'legendary';
}

/** 远古遗迹 */
export interface AncientRuin {
  id: string;
  name: string;
  description: string;
  planetId: string;
  x: number;
  y: number;
  discovered: boolean;
  /** 遗迹奖励 */
  rewards: Record<string, { min: number; max: number }>;
}

/** 远古遗迹配置（特殊星球独有） */
const ANCIENT_RUIN_CONFIGS: Array<{
  id: string;
  name: string;
  description: string;
  planetId: string;
  rewards: Record<string, { min: number; max: number }>;
}> = [
  {
    id: 'ruin_hundun',
    name: '混沌祖殿',
    description: '混沌星深处的远古神殿，传说藏有混沌本源之力',
    planetId: 'hundun',
    rewards: {
      chaos_stone: { min: 5, max: 15 },
      chaos_origin: { min: 2, max: 5 },
      daoYun: { min: 1, max: 3 },
    },
  },
  {
    id: 'ruin_shenyuan',
    name: '深渊古迹',
    description: '深渊星底部的上古遗迹，刻满失传的符文',
    planetId: 'shenyuan',
    rewards: {
      abyss_stone: { min: 5, max: 15 },
      soul_stone: { min: 3, max: 8 },
      skill_fragment: { min: 2, max: 5 },
    },
  },
  {
    id: 'ruin_youming',
    name: '幽冥古墓',
    description: '幽冥星地下深处的远古帝王陵墓',
    planetId: 'youming',
    rewards: {
      soul_stone: { min: 5, max: 12 },
      dark_moss: { min: 3, max: 10 },
      equipment_core: { min: 1, max: 3 },
    },
  },
];

/** 隐藏区域名称池（生成时随机选取） */
const HIDDEN_AREA_NAMES = [
  { name: '灵石矿洞', description: '废弃的灵石矿脉，仍残留着大量灵石' },
  { name: '灵泉秘洞', description: '灵气浓郁的地下洞穴，生长着稀有灵草' },
  { name: '仙人洞府', description: '上古仙人遗留的洞府，藏有珍贵法宝' },
  { name: '星辰密室', description: '由陨石撞击形成的密室，蕴含星空之力' },
  { name: '天地熔炉', description: '天然形成的熔炉遗迹，可提炼稀有金属' },
  { name: '虚空裂隙', description: '空间裂缝中形成的异度空间' },
  { name: '万兽巢穴', description: '上古妖兽的巢穴，可能藏有妖兽蛋' },
  { name: '灵阵残迹', description: '古老阵法遗迹，残留着传送能量' },
];

/** 格子状态 */
export type TileStatus = 'hidden' | 'revealed' | 'occupied';

/** 格子数据 */
export interface MapTile {
  x: number;
  y: number;
  type: TileType;
  status: TileStatus;
  resourceId?: string;
  resourceAmount?: number;
  /** 资源最大储量（采集后冷却结束时再生至此值） */
  maxResourceAmount?: number;
  wildResourceId?: string;
  wildHarvestsRemaining?: number;
  buildingId?: string;
  cooldownEndsAt?: number;
  /** 建造前的原始格子类型（拆除时恢复用） */
  originalType?: TileType;
  /** 建造前的原始资源ID */
  originalResourceId?: string;
  /** 建造前的原始资源数量 */
  originalResourceAmount?: number;
}

/** 地图配置 */
interface PlanetMapConfig {
  id: string;
  name: string;
  width: number;
  height: number;
  biome: string;
  terrainDistribution: Record<TileType, number>;
  fixedLayout: boolean;
  /** 地图生成种子。固定布局默认用 hashCode(id)，随机布局需外部传入 */
  seed?: number;
  teleportPoints: Array<{ x: number; y: number }>;
  bossPosition: { x: number; y: number };
}

/** 建筑类型（12种，对应设计文档13-建筑系统设计.md） */
export type BuildingType =
  | 'miner'           // 矿机（矿脉上）
  | 'farm_building'   // 灵田设施（灵田上）
  | 'smelter'         // 熔炼炉（空地，加工矿石→锭材）
  | 'distiller'       // 蒸馏器（空地，提纯灵液→精华）
  | 'extractor'       // 萃取机（空地，萃取强化材料）
  | 'alchemy_furnace' // 炼丹炉（空地，炼制丹药）
  | 'refining_station'// 精炼台（空地，精炼高级材料）
  | 'forging_station' // 锻造台（空地，锻造装备核心）
  | 'research_bench'  // 研究台（空地，制造灵晶并打开科技树）
  | 'defense_tower'   // 防御塔（空地）
  | 'teleport_pad'    // 传送阵（空地）
  | 'warehouse'       // 仓库（空地，扩大暂存容量）
  | 'watchtower'      // 瞭望塔（空地，扩大视野范围）
  | 'repair_station'; // 维修站（空地，自动修复范围内受损建筑）

/** 建筑数据 */
export interface Building {
  id: string;
  type: BuildingType;
  x: number;
  y: number;
  level: number;
  planetId: PlanetId;
  hp: number;
  maxHp: number;
  /** 自动生产暂存的资源 */
  storedResources: Record<string, number>;
  /** 不足 1 个产物的生产进度，按产物分别累积 */
  productionProgress?: Record<string, number>;
  /** 上次生产时间 */
  lastProducedAt: number;
  /** 是否因缺少原料而暂停 */
  paused: boolean;
  /** 是否自动转移产品到背包（无需手动收取） */
  autoCollect: boolean;
  /** 建造完成时间戳（undefined 表示已建造完成/无需建造） */
  constructionEndsAt?: number;
  cropId?: string;
  nutrition?: number;
  fertilizerBoostEndsAt?: number;
  fertilizerBoostMultiplier?: number;
  pauseReason?: string;
}

/** 建筑配置 */
export interface BuildingConfig {
  name: string;
  cost: Record<string, number>;
  desc: string;
  maxHp: number;
  /** 每分钟产出 */
  productionPerMin: Record<string, number>;
  /** 需要消耗的原料（每分钟） */
  consumePerMin: Record<string, number>;
}

export interface FarmCropConfig {
  id: string;
  name: string;
  seedId: string;
  outputPerMin?: Record<string, number>;
  output?: Record<string, number>;
  nutritionCostPerMin: number;
  unlockPlanetIds?: string[];
  manualDropFrom?: string[];
}

interface FarmCropsConfig {
  crops: Record<string, FarmCropConfig>;
  wildSeedDrops: Record<string, { seedId: string; chance: number; amount?: number }>;
  fertilizers: Record<string, { nutritionRestore: number }>;
}

const FARM_CROPS_CONFIG = farmCropsRaw as FarmCropsConfig;

export interface InvasionMonsterTarget {
  id: string;
  hp: number;
  maxHp: number;
  attack: number;
}

export interface MapInvasionTickResult {
  source: { x: number; y: number } | null;
  target: { x: number; y: number; type: BuildingType; name: string } | null;
  defenseTowerCount: number;
  livingBuildingCount: number;
  towerDamage: number;
  buildingDamage: number;
  buildingHpPercent: number;
  destroyedBuildings: number;
}

/** 相邻加成规则 */
interface AdjacencyRule {
  /** 触发加成的建筑类型组合 [A, B] */
  pair: [BuildingType, BuildingType];
  /** 加成效果描述 */
  desc: string;
  /** 产出倍率加成 */
  productionMultiplier: number;
}

/** 相邻加成规则表（对应设计文档13-建筑系统设计.md 4.2节） */
const ADJACENCY_RULES: AdjacencyRule[] = [
  // 矿机 ↔ 熔炼炉：采集产出直接进入熔炼炉加工
  { pair: ['miner', 'smelter'], desc: '矿石直供: 产出+20%', productionMultiplier: 1.2 },
  // 灵田设施 ↔ 蒸馏器：收获灵草直接进入蒸馏器提纯
  { pair: ['farm_building', 'distiller'], desc: '灵草直供: 产出+20%', productionMultiplier: 1.2 },
  // 熔炼炉 ↔ 防御塔：加工效率+20%，防御塔消耗-20%
  { pair: ['smelter', 'defense_tower'], desc: '武装熔炼: 产出+20%', productionMultiplier: 1.2 },
  // 蒸馏器 ↔ 灵田设施：提纯效率+20%
  { pair: ['distiller', 'farm_building'], desc: '灵液提纯: 产出+20%', productionMultiplier: 1.2 },
  // 矿机 ↔ 矿机：矿脉共振
  { pair: ['miner', 'miner'], desc: '矿脉共振: 产出+15%', productionMultiplier: 1.15 },
  // 灵田设施 ↔ 灵田设施：灵田连片
  { pair: ['farm_building', 'farm_building'], desc: '灵田连片: 产出+15%', productionMultiplier: 1.15 },
  // 熔炼炉 ↔ 熔炼炉：熔炼集群
  { pair: ['smelter', 'smelter'], desc: '熔炼集群: 产出+15%', productionMultiplier: 1.15 },
  // 蒸馏器 ↔ 蒸馏器：蒸馏集群
  { pair: ['distiller', 'distiller'], desc: '蒸馏集群: 产出+15%', productionMultiplier: 1.15 },
  // 矿机 ↔ 防御塔：武装矿场
  { pair: ['miner', 'defense_tower'], desc: '武装矿场: 产出+20%', productionMultiplier: 1.2 },
  // 灵田设施 ↔ 防御塔：守护灵田
  { pair: ['farm_building', 'defense_tower'], desc: '守护灵田: 产出+20%', productionMultiplier: 1.2 },
  // 防御塔 ↔ 防御塔：联防体系
  { pair: ['defense_tower', 'defense_tower'], desc: '联防体系: 防御+25%', productionMultiplier: 1.0 },
  // 萃取机 ↔ 熔炼炉：原料直供
  { pair: ['extractor', 'smelter'], desc: '原料直供: 产出+20%', productionMultiplier: 1.2 },
  // 炼丹炉 ↔ 蒸馏器：灵液直供
  { pair: ['alchemy_furnace', 'distiller'], desc: '灵液直供: 产出+20%', productionMultiplier: 1.2 },
  // 精炼台 ↔ 锻造台：精锻联动
  { pair: ['refining_station', 'forging_station'], desc: '精锻联动: 产出+20%', productionMultiplier: 1.2 },
  // 仓库 ↔ 任意生产建筑：物流加成
  { pair: ['warehouse', 'miner'], desc: '物流加成: 产出+10%', productionMultiplier: 1.1 },
  { pair: ['warehouse', 'farm_building'], desc: '物流加成: 产出+10%', productionMultiplier: 1.1 },
  { pair: ['warehouse', 'smelter'], desc: '物流加成: 产出+10%', productionMultiplier: 1.1 },
  { pair: ['warehouse', 'distiller'], desc: '物流加成: 产出+10%', productionMultiplier: 1.1 },
];

/** 建筑配置表（12种，对应设计文档13-建筑系统设计.md） */
const BUILDING_CONFIGS: Record<BuildingType | 'repair_station', BuildingConfig> = {
  miner: {
    name: '矿机',
    cost: { iron_ore: 15, copper_ore: 10 },
    desc: '自动采集附近矿脉资源',
    maxHp: 300,
    productionPerMin: { iron_ore: 180, copper_ore: 90 },
    consumePerMin: {},
  },
  farm_building: {
    name: '灵田设施',
    cost: { wood_crystal: 10, spirit_liquid: 5 },
    desc: '自动种植和收获灵草',
    maxHp: 300,
    productionPerMin: {},
    consumePerMin: {},
  },
  smelter: {
    name: '熔炼炉',
    cost: { iron_ore: 20, copper_ore: 15 },
    desc: '加工矿石→锭材',
    maxHp: 500,
    productionPerMin: { alloy_ingot: 1 },
    consumePerMin: { iron_ore: 3, copper_ore: 2 },
  },
  distiller: {
    name: '蒸馏器',
    cost: { wood_crystal: 15, spirit_liquid: 10 },
    desc: '提纯灵液→精华',
    maxHp: 500,
    productionPerMin: { essence: 1 },
    consumePerMin: { spirit_liquid: 5 },
  },
  extractor: {
    name: '萃取机',
    cost: { iron_ore: 25, star_dust: 20 },
    desc: '萃取强化材料',
    maxHp: 500,
    productionPerMin: { enhancement_stone: 0.5 },
    consumePerMin: { essence: 2, dark_moss: 2 },
  },
  alchemy_furnace: {
    name: '炼丹炉',
    cost: { wood_crystal: 20, spirit_liquid: 15 },
    desc: '炼制丹药',
    maxHp: 500,
    productionPerMin: { life_pill: 0.5 },
    consumePerMin: { herb: 3, spirit_liquid: 2 },
  },
  refining_station: {
    name: '精炼台',
    cost: { alloy_ingot: 10, sky_crystal: 5 },
    desc: '精炼高级材料',
    maxHp: 600,
    productionPerMin: { refined_alloy: 0.3 },
    consumePerMin: { alloy_ingot: 1, sky_crystal: 0.5 },
  },
  forging_station: {
    name: '锻造台',
    cost: { alloy_ingot: 15, refined_iron: 10 },
    desc: '锻造装备核心',
    maxHp: 600,
    productionPerMin: { equipment_core: 0.2 },
    consumePerMin: { refined_alloy: 0.5, refined_iron: 1 },
  },
  research_bench: {
    name: '研究台',
    cost: { iron_ore: 20, copper_ore: 15, wood_crystal: 10 },
    desc: '制造灵晶并打开科技树',
    maxHp: 400,
    productionPerMin: {},
    consumePerMin: {},
  },
  defense_tower: {
    name: '防御塔',
    cost: { iron_ore: 20, alloy_ingot: 5 },
    desc: '保护周围3x3区域，攻击靠近的怪物',
    maxHp: 500,
    productionPerMin: {},
    consumePerMin: {},
  },
  repair_station: {
    name: '维修站',
    cost: { iron_ore: 20, copper_ore: 10, wood_crystal: 8 },
    desc: '自动修复范围内受损建筑',
    maxHp: 400,
    productionPerMin: {},
    consumePerMin: {},
  },
  teleport_pad: {
    name: '传送阵',
    cost: { chaos_stone: 3, star_dust: 50 },
    desc: '快速传送到其他传送阵，跨星球物流',
    maxHp: 200,
    productionPerMin: {},
    consumePerMin: {},
  },
  warehouse: {
    name: '仓库',
    cost: { wood_crystal: 15, iron_ore: 10 },
    desc: '扩大资源暂存容量+2小时',
    maxHp: 400,
    productionPerMin: {},
    consumePerMin: {},
  },
  watchtower: {
    name: '瞭望塔',
    cost: { iron_ore: 12, copper_ore: 8 },
    desc: '扩大视野范围+1格',
    maxHp: 300,
    productionPerMin: {},
    consumePerMin: {},
  },
};

/** 暂存基础容量：30分钟产出量（每种资源独立计算） */
const BUILDING_ALLOWED_TILE_TYPES: Record<BuildingType | 'repair_station', TileType[]> = {
  miner: ['mine'],
  farm_building: ['farm'],
  smelter: ['empty'],
  distiller: ['empty'],
  extractor: ['empty'],
  alchemy_furnace: ['empty'],
  refining_station: ['empty'],
  forging_station: ['empty'],
  research_bench: ['empty'],
  defense_tower: ['empty'],
  repair_station: ['empty'],
  teleport_pad: ['empty'],
  warehouse: ['empty'],
  watchtower: ['empty'],
};

const BASE_STORAGE_MINUTES = 30;
const MINE_COLLECT_COOLDOWN_MS = 30 * 1000;
const FARM_COLLECT_COOLDOWN_MS = 30 * 1000;
const FARM_DEFAULT_WILD_HARVESTS = 2;
const MINER_FALLBACK_PRODUCTION_PER_MIN = 90;
const MINER_PRODUCTION_PER_MIN: Record<string, number> = {
  iron_ore: 180,
  copper_ore: 90,
  star_dust: 90,
  refined_iron: 90,
  spore: 90,
  soul_stone: 90,
  sky_crystal: 90,
  thunder_marrow: 90,
  chaos_stone: 90,
  fire_crystal: 90,
  ice_stone: 90,
  wind_stone: 90,
  abyss_stone: 90,
  divine_crystal: 90,
  sacred_essence: 90,
  xuming_stone: 90,
  origin_power: 90,
  xuming_light: 90,
};
const MINE_RESERVE_BASE_MINUTES = 12 * 60;
/** 前N个建筑即时完成，之后有建造时间 */
const INSTANT_BUILD_LIMIT = 10;
/** Lv1 建造时间（毫秒）：1分钟 */
const BUILD_TIME_LV1 = 60 * 1000;
/** 仓库相邻时暂存容量：2小时产出量 */
const WAREHOUSE_STORAGE_MINUTES = 120;

/** 行动力配置 */
const ACTION_POINTS_CONFIG = {
  maxPoints: 10,
  regenRate: 1, // 每分钟恢复1点
  moveCost: 1,
  revealCost: 1,
  destroyObstacleCost: 3,
  collectMineCost: 2,
  collectFarmCost: 1,
  attackNestCost: 5,
  attackBossCost: 10,
};

/** 寻路配置（maxIterations=10000 足够覆盖 14x14 地图的曼哈顿最长路径） */
const PATHFINDING_CONFIG = {
  /** 每格移动耗时（秒） */
  secondsPerGrid: 0.2,
  /** 最大搜索步数（14x14=196 格，10000 次远超实际需要，防止逻辑 BUG 导致无限循环） */
  maxIterations: 10000,
};

/** 各格子类型的移动代价（1=标准，>1=减速，Infinity=不可通行） */
const TILE_MOVE_COST: Record<TileType, number> = {
  empty: 1,
  mine: 1.5,
  farm: 1,
  nest: 1,
  obstacle: Infinity,
  boss_territory: 1,
  teleport: 1,
};

/** A* 寻路结果 */
export interface PathResult {
  /** 路径坐标序列（不含起点） */
  path: Array<{ x: number; y: number }>;
  /** 总行动力消耗 */
  actionCost: number;
  /** 总移动耗时（秒） */
  totalTime: number;
  /** 路径总格数 */
  distance: number;
}

/** A* 内部节点 */
interface AStarNode {
  x: number;
  y: number;
  g: number;  // 从起点到当前的实际代价
  h: number;  // 启发式估计到终点的代价
  f: number;  // g + h
  parent: AStarNode | null;
}

/** 视野范围配置 */
const VISION_CONFIG: Record<string, number> = {
  '练气': 1,  // 3x3
  '筑基': 2,  // 5x5
  '金丹': 3,  // 7x7
  '元婴': 3,  // 7x7
  '化神': 4,  // 9x9 (接近全图)
  '渡劫': 5,  // 11x11
  '无限': 5,  // 11x11
};

/** 星球矿脉资源分布（通用矿+特殊矿） */
const PLANET_MINE_RESOURCES: Record<string, Array<{ id: string; weight: number; min: number; max: number }>> = {
  origin:    [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'star_dust', weight: 20, min: 64800, max: 129600 }],
  xuantie:   [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'refined_iron', weight: 20, min: 64800, max: 129600 }],
  lingzhi:   [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'spore', weight: 20, min: 64800, max: 129600 }],
  youming:   [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'soul_stone', weight: 20, min: 64800, max: 129600 }],
  tianjing:  [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'sky_crystal', weight: 15, min: 64800, max: 129600 }, { id: 'thunder_marrow', weight: 5, min: 64800, max: 129600 }],
  hundun:    [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'chaos_stone', weight: 20, min: 64800, max: 129600 }],
  huoshan:   [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'fire_crystal', weight: 20, min: 64800, max: 129600 }],
  bingfeng:  [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'ice_stone', weight: 20, min: 64800, max: 129600 }],
  fukong:    [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'wind_stone', weight: 20, min: 64800, max: 129600 }],
  shenyuan:  [{ id: 'iron_ore', weight: 50, min: 129600, max: 259200 }, { id: 'copper_ore', weight: 30, min: 64800, max: 129600 }, { id: 'abyss_stone', weight: 20, min: 64800, max: 129600 }],
  shenyu:    [{ id: 'iron_ore', weight: 40, min: 129600, max: 259200 }, { id: 'divine_crystal', weight: 40, min: 64800, max: 129600 }, { id: 'sacred_essence', weight: 20, min: 64800, max: 129600 }],
  xuming:    [{ id: 'xuming_stone', weight: 45, min: 64800, max: 129600 }, { id: 'origin_power', weight: 35, min: 64800, max: 129600 }, { id: 'xuming_light', weight: 20, min: 64800, max: 129600 }],
};

/** 星球灵田资源分布 */
const PLANET_FARM_RESOURCES: Record<string, Array<{ id: string; weight: number; min: number; max: number }>> = {
  origin:    [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'spirit_liquid', weight: 30, min: 10, max: 20 }, { id: 'wood_crystal', weight: 20, min: 8, max: 15 }],
  xuantie:   [{ id: 'herb', weight: 100, min: 10, max: 20 }],
  lingzhi:   [{ id: 'herb', weight: 40, min: 10, max: 20 }, { id: 'spirit_liquid', weight: 30, min: 10, max: 20 }, { id: 'wood_crystal', weight: 20, min: 8, max: 15 }, { id: 'spore', weight: 10, min: 5, max: 10 }],
  youming:   [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'dark_moss', weight: 50, min: 8, max: 15 }],
  tianjing:  [{ id: 'herb', weight: 100, min: 10, max: 20 }],
  hundun:    [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'void_vine', weight: 50, min: 6, max: 12 }],
  huoshan:   [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'lava_essence', weight: 50, min: 5, max: 10 }],
  bingfeng:  [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'ice_soul', weight: 50, min: 5, max: 10 }],
  fukong:    [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'cloud_crystal', weight: 50, min: 5, max: 10 }],
  shenyuan:  [{ id: 'herb', weight: 50, min: 10, max: 20 }, { id: 'chaos_origin', weight: 50, min: 3, max: 6 }],
  shenyu:    [{ id: 'herb', weight: 40, min: 10, max: 20 }, { id: 'sacred_essence', weight: 40, min: 4, max: 8 }, { id: 'divine_spark', weight: 20, min: 2, max: 5 }],
  xuming:    [{ id: 'herb', weight: 40, min: 10, max: 20 }, { id: 'origin_power', weight: 40, min: 4, max: 8 }, { id: 'xuming_light', weight: 20, min: 2, max: 5 }],
};

/** 根据权重随机选择资源 */
function rollResource(resources: Array<{ id: string; weight: number; min: number; max: number }>, rng: SeededRandom): { id: string; amount: number } {
  const totalWeight = resources.reduce((sum, r) => sum + r.weight, 0);
  let roll = rng.next() * totalWeight;
  for (const r of resources) {
    roll -= r.weight;
    if (roll <= 0) {
      return { id: r.id, amount: r.min + rng.nextInt(0, r.max - r.min) };
    }
  }
  const fallback = resources[0]!;
  return { id: fallback.id, amount: fallback.min };
}

export class MapSystem implements GameSystem {
  readonly name = 'Map';

  private state: PlayerState;
  private events: EventBus;
  private mapConfigs: Record<string, PlanetMapConfig>;

  /** 当前地图数据 */
  private maps: Record<string, MapTile[][]> = {};

  /** 玩家位置 */
  private playerPositions: Record<string, { x: number; y: number }> = {};

  /** 建筑数据（按星球→坐标索引） */
  private buildings: Record<string, Building> = {};

  /** 行动力 */
  private actionPoints = ACTION_POINTS_CONFIG.maxPoints;
  private lastActionRegen = Date.now();

  /** 上次自动生产结算时间 */
  private lastAutoProductionAt = Date.now();

  /** 上次天气持续损伤结算时间 */
  private lastWeatherDamageAt = Date.now();
  private lastAutoRepairAt = Date.now();

  /** 已解锁传送点 */
  private unlockedTeleports: Record<string, Set<string>> = {};

  /** 已建造建筑总数（跨星球，用于判断即时建造限额） */
  private totalBuildsCompleted = 0;

  /** 隐藏区域数据（按星球存储） */
  private hiddenAreas: Record<string, HiddenArea[]> = {};

  /** 宝箱数据（按星球+坐标存储） */
  private chests: Record<string, TreasureChest> = {};

  /** 远古遗迹数据 */
  private ancientRuins: Record<string, AncientRuin> = {};

  /** 每个星球已清剿巢穴数（用于解锁条件判定） */
  private nestDefeatCounts: Record<string, number> = {};

  /** 数据版本号（Vue响应式用） */
  public version = 0;

  private techBonusProvider: ((effectType: string) => number) | null = null;

  /**
   * 获取确定性随机数生成器（基于星球+坐标+上下文的种子哈希）
   *
   * 使用此方法替代 Math.random()，确保同一种子、同一坐标、
   * 同一上下文产出的随机序列一致，满足"存档可重现"设计承诺。
   */
  private getDeterministicRng(planetId: string, x: number, y: number, context: string = ''): SeededRandom {
    const config = this.mapConfigs[planetId];
    const baseSeed = config?.seed ?? hashCode(planetId);
    // 用坐标+上下文生成子种子，避免 RNG 状态跨调用耦合
    return new SeededRandom(baseSeed + hashCode(`${x},${y},${context}`));
  }

  constructor(
    state: PlayerState,
    events: EventBus,
    mapConfigs: Record<string, PlanetMapConfig>,
  ) {
    this.state = state;
    this.events = events;
    this.mapConfigs = mapConfigs;

    // 监听受损来源事件
    this.setupDamageListeners();
  }

  setTechBonusProvider(provider: (effectType: string) => number): void {
    this.techBonusProvider = provider;
  }

  private getTechBonus(effectType: string): number {
    return this.techBonusProvider?.(effectType) ?? 0;
  }

  /**
   * 注册建筑受损来源事件监听
   *
   * 三个受损来源：
   * 1. 怪物入侵（invasion:started）→ 对入侵星球的建筑造成伤害
   * 2. 天气灾害（planet:weatherChanged）→ 恶劣天气对建筑造成持续伤害
   * 3. Boss技能（combat:victory isBoss）→ Boss战期间对附近建筑造成伤害
   */
  private setupDamageListeners(): void {
    // 1. 怪物入侵：入侵开始时对入侵星球的建筑造成伤害
    this.events.on('invasion:started', (data: unknown) => {
      const { planetId } = data as { planetId: PlanetId; type: string };
      this.getBuildingsOnPlanet(planetId).forEach(building => this.syncBuildingTechStats(building));
      this.version++;
    });

    // 2. 天气灾害：恶劣天气变化时对建筑造成伤害
    this.events.on('planet:weatherChanged', (data: unknown) => {
      const { planetId, weather } = data as { planetId: PlanetId; weather: string };
      // 恶劣天气类型才造成伤害
      const hazardousWeathers = ['thunderstorm', 'eruption', 'blizzard', 'voidRift'];
      if (!hazardousWeathers.includes(weather)) return;

      const buildings = this.getBuildingsOnPlanet(planetId);
      const damageMap: Record<string, number> = {
        thunderstorm: 15,
        eruption: 25,
        blizzard: 10,
        voidRift: 30,
      };
      const baseDamage = damageMap[weather] ?? 10;

      for (const building of buildings) {
        const protection = this.getProtectionBonus(building);
        const finalDamage = Math.floor(baseDamage / protection);
        this.damageBuilding(planetId, building.x, building.y, finalDamage);
      }
      this.version++;
    });

    // 3. Boss技能：Boss战胜利后对当前星球建筑造成伤害（Boss技能波及）
    this.events.on('combat:victory', (data: unknown) => {
      const { isBoss } = data as { isBoss?: boolean };
      if (!isBoss) return;

      // Boss战胜利时对当前星球建筑造成少量伤害（Boss技能余波）
      const currentPlanet = this.state.combat.currentPlanet as PlanetId;
      if (!currentPlanet) return;

      const buildings = this.getBuildingsOnPlanet(currentPlanet);
      for (const building of buildings) {
        const protection = this.getProtectionBonus(building);
        const finalDamage = Math.floor(10 / protection);
        this.damageBuilding(currentPlanet, building.x, building.y, finalDamage);
      }
      this.version++;
    });

    // 普通怪物胜利：5%概率在当前星球生成可探索宝箱。
    this.events.on('combat:victory', (data: unknown) => {
      const d = data as { isBoss?: boolean; planetId?: PlanetId };
      if (d.isBoss) return;
      if (Math.random() >= 0.05) return;

      const planetId = d.planetId ?? (this.state.combat.currentPlanet as PlanetId);
      if (!planetId) return;
      this.getMap(planetId);
      const pos = this.playerPositions[planetId] ?? { x: 0, y: 0 };
      this.spawnTreasureChest(planetId, pos.x, pos.y);
    });

    this.events.on('tech:unlocked', () => {
      for (const building of Object.values(this.buildings)) {
        this.syncBuildingTechStats(building);
      }
      this.version++;
    });
  }

  /**
   * 获取防御塔对建筑的保护加成（返回伤害倍率，即最终伤害 = 原始伤害 / 返回值）
   *
   * 防御塔保护范围：曼哈顿距离2格内的建筑
   * 每个防御塔减免25%伤害（最高75%）
   *
   * @returns 伤害倍率（1.0 = 无保护即承受100%伤害，2.0 = 50%减伤，4.0 = 75%减伤）
   */
  private getProtectionBonus(building: Building): number {
    let protectionCount = 0;
    const protectionRadius = 2; // 曼哈顿距离

    // 查找范围内的防御塔
    for (const [, other] of Object.entries(this.buildings)) {
      if (other.type !== 'defense_tower') continue;
      if (other.planetId !== building.planetId) continue;
      if (other.hp <= 0) continue; // 损坏的防御塔不提供保护

      const dist = Math.abs(other.x - building.x) + Math.abs(other.y - building.y);
      if (dist <= protectionRadius && dist > 0) { // 排除自身
        protectionCount++;
      }
    }

    // 每个防御塔减免25%伤害，最高75%
    const reduction = Math.min(protectionCount * 0.25, 0.75);
    return 1 / (1 - reduction); // 返回伤害倍率（1.0=无减免，2.0=50%减免，4.0=75%减免）
  }

  private getBuildDurationMs(): number {
    const buildSpeed = Math.max(0, this.getTechBonus('buildSpeed'));
    return Math.max(5000, Math.floor(BUILD_TIME_LV1 / (1 + buildSpeed)));
  }

  private getProductionTechMultiplier(): number {
    return Math.max(0.1, 1 + Math.max(0, this.getTechBonus('produceSpeed')));
  }

  private getExploreSpeedMultiplier(): number {
    return Math.max(0.1, 1 + Math.max(0, this.getTechBonus('exploreSpeed')));
  }

  private getEffectiveBuildingMaxHp(buildingType: BuildingType | 'repair_station'): number {
    const config = BUILDING_CONFIGS[buildingType];
    const hpBonus = Math.max(0, this.getTechBonus('buildingHp'));
    return Math.max(1, Math.floor(config.maxHp * (1 + hpBonus)));
  }

  private syncBuildingTechStats(building: Building): void {
    const nextMaxHp = this.getEffectiveBuildingMaxHp(building.type);
    if (building.maxHp === nextMaxHp) return;

    const hpRatio = building.maxHp > 0 ? building.hp / building.maxHp : 1;
    building.maxHp = nextMaxHp;
    building.hp = Math.min(nextMaxHp, Math.max(1, Math.floor(nextMaxHp * hpRatio)));
  }

  private syncResearchStationState(): void {
    const nextStations: PlayerState['techTree']['researchStations'] = {};
    let maxLevel = 0;

    for (const building of Object.values(this.buildings)) {
      if (building.type !== 'research_bench') continue;
      if (building.constructionEndsAt) continue;
      if (building.hp <= 0) continue;

      const existing = this.state.techTree.researchStations[building.id];
      nextStations[building.id] = {
        currentRecipe: existing?.currentRecipe ?? null,
        progress: existing?.progress ?? 0,
        storedCrystals: existing?.storedCrystals ?? {},
        hp: building.hp,
        maxHp: building.maxHp,
      };
      maxLevel = Math.max(maxLevel, building.level);
    }

    this.state.techTree.researchStations = nextStations;
    this.state.techTree.researchStationLevel = maxLevel;
  }

  getBuildingLimit(planetId: PlanetId): { used: number; limit: number } {
    const tiles = this.maps[planetId] ?? this.getMap(planetId);
    const baseLimit = Math.floor(((tiles[0]?.length ?? 0) * tiles.length) * 0.3);
    const techLimit = Math.max(0, Math.floor(this.getTechBonus('buildingLimit')));
    const exemptTypes: BuildingType[] = ['defense_tower', 'teleport_pad'];
    const used = this.getBuildingsOnPlanet(planetId)
      .filter(building => !exemptTypes.includes(building.type))
      .length;

    return { used, limit: baseLimit + techLimit };
  }

  /**
   * 获取建筑单个资源的暂存上限
   * - 基础：30分钟产出量
   * - 仓库相邻：120分钟产出量
   * - 自动收取建筑不受暂存上限约束（产品直接入背包）
   */
  private getResourceStorageCap(building: Building, itemId: string): number {
    const perMin = this.getBuildingProductionPerMin(building)[itemId] ?? 0;
    if (perMin <= 0) return 0;

    const hasWarehouseNeighbor = this.getNeighborBuildings(building.planetId, building.x, building.y)
      .some(n => n.type === 'warehouse' && n.hp > 0);
    const minutes = hasWarehouseNeighbor ? WAREHOUSE_STORAGE_MINUTES : BASE_STORAGE_MINUTES;

    return Math.ceil(perMin * minutes);
  }

  /**
   * 获取建筑所有产物的暂存上限（UI用）。
   *
   * 暂存容量按已确认规则计算：基础为30分钟产出量，相邻仓库提升为2小时产出量。
   */
  getBuildingStorageCapacities(building: Building): Record<string, number> {
    const result: Record<string, number> = {};
    for (const itemId of Object.keys(this.getBuildingProductionPerMin(building))) {
      result[itemId] = this.getResourceStorageCap(building, itemId);
    }
    return result;
  }

  getBuildingProductionPerMin(building: Building): Record<string, number> {
    if (building.type === 'miner') {
      const itemId = this.getMinerResourceId(building);
      if (!itemId) return {};
      return { [itemId]: this.getMinerProductionPerMin(itemId) };
    }

    if (building.type === 'farm_building') {
      return this.getFarmProductionPerMin(building);
    }

    const config = BUILDING_CONFIGS[building.type];
    return config ? { ...config.productionPerMin } : {};
  }

  getFarmCropConfigs(): Record<string, FarmCropConfig> {
    return FARM_CROPS_CONFIG.crops;
  }

  getFarmProductionPerMin(building: Building): Record<string, number> {
    if (building.type !== 'farm_building' || !building.cropId) return {};
    const crop = FARM_CROPS_CONFIG.crops[building.cropId];
    if (!crop) return {};

    const nutrition = Math.max(0, Math.min(100, building.nutrition ?? 100));
    const nutritionMultiplier = 0.3 + (nutrition / 100) * 0.7;
    const result: Record<string, number> = {};
    const output = crop.outputPerMin ?? crop.output ?? {};
    for (const [itemId, amount] of Object.entries(output)) {
      result[itemId] = Math.floor(amount * nutritionMultiplier);
    }
    return result;
  }

  private getMinerProductionPerMin(itemId: string): number {
    return MINER_PRODUCTION_PER_MIN[itemId] ?? MINER_FALLBACK_PRODUCTION_PER_MIN;
  }

  private getMinimumMineReserve(itemId: string): number {
    return Math.ceil(this.getMinerProductionPerMin(itemId) * MINE_RESERVE_BASE_MINUTES);
  }

  private migrateMineReserveScale(tile: MapTile): void {
    if (tile.type !== 'mine') return;

    const resourceId = tile.resourceId ?? tile.originalResourceId;
    if (!resourceId) return;

    const minimumReserve = this.getMinimumMineReserve(resourceId);
    const oldMax = tile.maxResourceAmount ?? tile.resourceAmount ?? 0;
    if (oldMax >= minimumReserve) return;

    const oldCurrent = tile.resourceAmount ?? oldMax;
    const remainingRatio = oldMax > 0
      ? Math.max(0, Math.min(1, oldCurrent / oldMax))
      : 1;

    tile.maxResourceAmount = minimumReserve;
    tile.resourceAmount = Math.floor(minimumReserve * remainingRatio);
    if (tile.originalResourceId === resourceId && (tile.originalResourceAmount ?? 0) < minimumReserve) {
      tile.originalResourceAmount = tile.resourceAmount;
    }
  }

  private getMinerTile(building: Building): MapTile | null {
    const tiles = this.maps[building.planetId];
    return tiles?.[building.y]?.[building.x] ?? null;
  }

  private getMinerResourceId(building: Building): string | null {
    const tile = this.getMinerTile(building);
    if (!tile || tile.type !== 'mine') return null;

    if (tile.resourceId && tile.resourceId !== building.type) {
      return tile.resourceId;
    }

    return tile.originalResourceId ?? null;
  }

  update(_dt: number): void {
    const now = Date.now();

    // 恢复行动力
    const elapsed = (now - this.lastActionRegen) / 60000;
    const regenRate = ACTION_POINTS_CONFIG.regenRate * this.getExploreSpeedMultiplier();
    if (elapsed * regenRate >= 1) {
      const regen = Math.floor(elapsed * regenRate);
      const newAp = Math.min(ACTION_POINTS_CONFIG.maxPoints, this.actionPoints + regen);
      if (newAp !== this.actionPoints) {
        this.actionPoints = newAp;
        this.version++;
      }
      this.lastActionRegen += (regen / regenRate) * 60000;
    }

    // 资源再生：冷却结束的矿脉/灵田恢复资源量
    for (const tiles of Object.values(this.maps)) {
      if (!tiles) continue;
      for (const row of tiles) {
        for (const tile of row) {
          if (tile.cooldownEndsAt && now >= tile.cooldownEndsAt &&
              (tile.type === 'mine' || tile.type === 'farm')) {
            if (tile.type === 'farm' && tile.maxResourceAmount && tile.maxResourceAmount > 0) {
              tile.resourceAmount = tile.maxResourceAmount;
            }
            tile.cooldownEndsAt = undefined;
            this.version++;
          }
        }
      }
    }

    // 建造队列结算：检查建造中的建筑是否完成
    for (const [, building] of Object.entries(this.buildings)) {
      if (building.constructionEndsAt && now >= building.constructionEndsAt) {
        building.constructionEndsAt = undefined;
        this.version++;
        this.syncResearchStationState();
        this.events.emit('map:buildCompleted', {
          planetId: building.planetId,
          x: building.x,
          y: building.y,
          buildingId: building.type,
        });
      }
    }

    // 自动生产结算（每分钟）
    const prodElapsed = (now - this.lastAutoProductionAt) / 60000;
    if (prodElapsed >= 1) {
      const elapsedMinutes = Math.floor(prodElapsed);
      this.processAutoProduction(elapsedMinutes);
      this.lastAutoProductionAt += elapsedMinutes * 60000;
    }

    const repairElapsed = (now - this.lastAutoRepairAt) / 60000;
    if (repairElapsed >= 1) {
      const elapsedMinutes = Math.floor(repairElapsed);
      this.processAutoRepair(elapsedMinutes);
      this.lastAutoRepairAt += elapsedMinutes * 60000;
    }

    // 天气持续损伤结算（每10秒）
    const weatherDamageElapsed = (now - this.lastWeatherDamageAt) / 1000;
    if (weatherDamageElapsed >= 10) {
      this.applyContinuousWeatherDamage(weatherDamageElapsed);
      this.lastWeatherDamageAt = now;
    }
  }

  /**
   * 获取或生成地图
   */
  getMap(planetId: PlanetId): MapTile[][] {
    if (!this.maps[planetId]) {
      this.generateMap(planetId);
    }
    return this.maps[planetId] ?? [];
  }

  /**
   * 用指定种子生成地图（用于随机星球，确保同一种子产出相同地图）
   * 覆盖 config 中的 seed，返回生成的地图引用。
   */
  generateMapWithSeed(planetId: string, seed: number, config: PlanetMapConfig): MapTile[][] {
    // 使用展开运算符避免修改调用方传入的原始 config 对象
    this.mapConfigs[planetId] = { ...config, seed };
    this.generateMap(planetId as PlanetId);
    return this.maps[planetId] ?? [];
  }

  /**
   * 注册自定义星球的矿脉资源分布（用于随机星球）
   */
  registerPlanetMineResources(planetId: string, resources: Array<{ id: string; weight: number; min: number; max: number }>): void {
    PLANET_MINE_RESOURCES[planetId] = resources;
  }

  /**
   * 注册自定义星球的灵田资源分布（用于随机星球）
   */
  registerPlanetFarmResources(planetId: string, resources: Array<{ id: string; weight: number; min: number; max: number }>): void {
    PLANET_FARM_RESOURCES[planetId] = resources;
  }

  /**
   * 生成地图
   */
  private generateMap(planetId: PlanetId): void {
    const config = this.mapConfigs[planetId];
    if (!config) return;

    const { width, height, teleportPoints, bossPosition } = config;
    const tiles: MapTile[][] = [];

    // 初始化空地图
    for (let y = 0; y < height; y++) {
      tiles[y] = [];
      for (let x = 0; x < width; x++) {
        tiles[y]![x] = { x, y, type: 'empty', status: 'hidden' };
      }
    }

    // 按概率分布放置地形（固定/随机布局逻辑一致，种子来源不同）
    this.placeLayout(tiles, config);

    // 放置传送点
    for (const tp of teleportPoints) {
      const tpTile = tiles[tp.y]?.[tp.x];
      if (tpTile) {
        tpTile.type = 'teleport';
        tpTile.status = 'revealed';
      }
    }

    // 放置Boss领地
    const bossTile = tiles[bossPosition.y]?.[bossPosition.x];
    if (bossTile) {
      bossTile.type = 'boss_territory';
      bossTile.status = 'hidden';
    }

    this.maps[planetId] = tiles;

    // 初始化玩家位置（左上角传送点）
    this.playerPositions[planetId] = { x: 0, y: 0 };

    // 初始化传送点解锁状态
    if (!this.unlockedTeleports[planetId]) {
      this.unlockedTeleports[planetId] = new Set();
      this.unlockedTeleports[planetId].add('0,0'); // 起始传送点默认解锁
    }

    // 生成隐藏区域（1-3个）
    this.generateHiddenAreas(planetId, config);

    // 生成远古遗迹（特殊星球独有）
    this.generateAncientRuins(planetId, config);

    // 揭示起始区域视野
    this.revealArea(planetId, 0, 0);
  }

  /**
   * 布局放置（统一方法，种子确定性，同一种子产出相同地图）
   * 固定布局和随机布局逻辑完全一致，仅种子来源不同（固定布局用 hashCode(id)，随机布局由外部传入）。
   */
  private placeLayout(tiles: MapTile[][], config: PlanetMapConfig): void {
    const { width, height, terrainDistribution } = config;
    const planetId = config.id;

    // 过滤掉会被 generateMap 固定放置的类型（boss_territory / teleport 由 generateMap
    // 在固定坐标放置，不参与概率 roll），避免这些类型占用随机分布的概率质量。
    // 注意：这意味着 terrainDistribution 中 boss_territory/teleport 的配置概率仅作参考，
    // 其余类型的实际出现概率 = 配置概率 / totalProb，会比配置值略高。
    const functionalTypes = Object.entries(terrainDistribution)
      .filter(([type]) => type !== 'boss_territory' && type !== 'teleport');
    const totalProb = functionalTypes.reduce((sum, [, p]) => sum + p, 0);

    const rng = new SeededRandom(config.seed ?? hashCode(config.id));

    const mineResources = PLANET_MINE_RESOURCES[planetId] ?? PLANET_MINE_RESOURCES['origin']!;
    const farmResources = PLANET_FARM_RESOURCES[planetId] ?? PLANET_FARM_RESOURCES['origin']!;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tile = tiles[y]?.[x];
        if (!tile) continue;

        const roll = rng.next() * totalProb;
        let cumulative = 0;

        for (const [type, prob] of functionalTypes) {
          cumulative += prob;
          if (roll < cumulative) {
            tile.type = type as TileType;

            if (type === 'mine') {
              const res = rollResource(mineResources, rng);
              tile.resourceId = res.id;
              tile.resourceAmount = res.amount;
              tile.maxResourceAmount = res.amount;
            } else if (type === 'farm') {
              const res = rollResource(farmResources, rng);
              tile.wildResourceId = res.id;
              tile.wildHarvestsRemaining = FARM_DEFAULT_WILD_HARVESTS;
              tile.resourceId = undefined;
              tile.resourceAmount = undefined;
              tile.maxResourceAmount = undefined;
            } else if (type === 'nest') {
              tile.resourceId = 'monster_drop';
              tile.resourceAmount = 10 + rng.nextInt(0, 15);
              tile.maxResourceAmount = tile.resourceAmount;
            }
            break;
          }
        }
      }
    }
  }

  /**
   * 揭示区域（视野），同时可能发现宝箱
   */
  private revealArea(planetId: PlanetId, centerX: number, centerY: number): void {
    const tiles = this.maps[planetId];
    if (!tiles) return;

    const visionRange = VISION_CONFIG[this.state.realm.realm] ?? 1;
    const weatherVisionBonus = this.getWeatherVisionBonus(planetId);
    const totalVisionRange = visionRange + weatherVisionBonus;
    const config = this.mapConfigs[planetId];
    if (!config) return;

    let newTilesRevealed = 0;

    for (let dy = -totalVisionRange; dy <= totalVisionRange; dy++) {
      for (let dx = -totalVisionRange; dx <= totalVisionRange; dx++) {
        const x = centerX + dx;
        const y = centerY + dy;

        if (x >= 0 && x < config.width && y >= 0 && y < config.height && tiles[y]?.[x]) {
          const tile = tiles[y]![x]!;
          if (tile.status !== 'revealed') {
            tile.status = 'revealed';
            newTilesRevealed++;

            // 宝箱发现：新揭示的空地/矿脉/灵田有2%概率藏有宝箱（确定性种子，存档可重现）
            const chestRng = this.getDeterministicRng(planetId, x, y, 'chest_spawn');
            if ((tile.type === 'empty' || tile.type === 'mine' || tile.type === 'farm') && chestRng.next() < 0.02) {
              this.spawnTreasureChest(planetId, x, y);
            }
          }
        }
      }
    }

    // 揭示新格子后检查隐藏区域解锁（探索百分比条件）
    if (newTilesRevealed > 0) {
      this.checkHiddenAreaUnlock(planetId, 'explore_percent');
    }
  }

  /**
   * 移动玩家
   */
  movePlayer(planetId: PlanetId, targetX: number, targetY: number): {
    success: boolean;
    message: string;
  } {
    const config = this.mapConfigs[planetId];
    if (!config) return { success: false, message: '地图不存在' };

    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    // 检查目标位置是否在地图范围内
    if (targetX < 0 || targetX >= config.width || targetY < 0 || targetY >= config.height) {
      return { success: false, message: '超出地图范围' };
    }

    // 检查是否相邻（只能移动上下左右一格）
    const dx = Math.abs(targetX - pos.x);
    const dy = Math.abs(targetY - pos.y);
    if (dx + dy !== 1) {
      return { success: false, message: '只能移动到相邻格子' };
    }

    // 检查目标格子是否可通行
    const targetTile = tiles[targetY]?.[targetX];
    if (!targetTile) {
      return { success: false, message: '目标格子不存在' };
    }
    if (targetTile.type === 'obstacle') {
      return { success: false, message: '障碍物阻挡，需先破坏' };
    }

    // 移动玩家
    this.playerPositions[planetId] = { x: targetX, y: targetY };

    // 揭示新区域视野
    this.revealArea(planetId, targetX, targetY);

    // 如果是传送点，自动解锁
    if (targetTile.type === 'teleport') {
      this.unlockedTeleports[planetId]?.add(`${targetX},${targetY}`);
    }

    this.version++;
    this.events.emit('map:moved', { planetId, x: targetX, y: targetY });

    return { success: true, message: '移动成功' };
  }

  /**
   * 破坏障碍物
   */
  destroyObstacle(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile || tile.type !== 'obstacle') {
      return { success: false, message: '目标不是障碍物' };
    }

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能破坏' };
    }

    // 破坏障碍物
    tile.type = 'empty';

    this.version++;
    this.events.emit('map:obstacleDestroyed', { planetId, x, y });

    return { success: true, message: '障碍物已破坏' };
  }

  private rollRareResourceBonus(
    planetId: PlanetId,
    x: number,
    y: number,
    itemId: string,
    amount: number,
    context: string,
  ): number {
    const chance = Math.max(0, this.getTechBonus('rareResourceChance'));
    if (chance <= 0 || amount <= 0) return 0;

    const rng = this.getDeterministicRng(planetId, x, y, `${context}_${itemId}_rare_bonus`);
    if (rng.next() >= Math.min(chance, 0.95)) return 0;

    return Math.max(1, Math.ceil(amount * 0.1));
  }

  /**
   * 采集格子资源
   */
  collectResource(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
    rewards?: Record<string, number>;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile) return { success: false, message: '格子不存在' };

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能采集' };
    }

    // 检查冷却
    if (tile.cooldownEndsAt && Date.now() < tile.cooldownEndsAt) {
      const remaining = Math.ceil((tile.cooldownEndsAt - Date.now()) / 1000);
      return { success: false, message: `冷却中，剩余 ${remaining} 秒` };
    }

    // 根据格子类型处理
    switch (tile.type) {
      case 'mine': {
        const itemId = tile.resourceId ?? 'iron_ore';
        const currentReserve = tile.resourceAmount ?? 0;
        if (currentReserve <= 0) {
          return { success: false, message: '矿脉储量不足' };
        }

        const amount = Math.min(currentReserve, this.getMinerProductionPerMin(itemId));
        tile.resourceAmount = currentReserve - amount;
        tile.cooldownEndsAt = Date.now() + MINE_COLLECT_COOLDOWN_MS;

        // 添加到背包
        this.addToInventory(itemId, amount);
        const rareBonus = this.rollRareResourceBonus(planetId, x, y, itemId, amount, 'mine');
        if (rareBonus > 0) {
          this.addToInventory(itemId, rareBonus);
        }

        this.version++;
        this.events.emit('map:collected', { planetId, x, y, type: 'mine', itemId, amount: amount + rareBonus });

        const bonusText = rareBonus > 0 ? `，稀有勘探额外 +${rareBonus}` : '';
        return { success: true, message: `采集 ${amount + rareBonus} 个${getItemName(itemId)}${bonusText}`, rewards: { [itemId]: amount + rareBonus } };
      }

      case 'farm': {
        const wildItemId = tile.wildResourceId;
        const wildRemaining = tile.wildHarvestsRemaining ?? 0;
        if (!wildItemId || wildRemaining <= 0) {
          return { success: false, message: '野生资源已采尽，请建造灵田设施后选择作物' };
        }

        const farmResources = PLANET_FARM_RESOURCES[planetId] ?? PLANET_FARM_RESOURCES['origin']!;
        const resourceConfig = farmResources.find(resource => resource.id === wildItemId);
        const wildAmount = resourceConfig?.min ?? 8;
        tile.wildHarvestsRemaining = Math.max(0, wildRemaining - 1);
        tile.cooldownEndsAt = Date.now() + FARM_COLLECT_COOLDOWN_MS;

        this.addToInventory(wildItemId, wildAmount);
        const wildRareBonus = this.rollRareResourceBonus(planetId, x, y, wildItemId, wildAmount, 'farm');
        if (wildRareBonus > 0) this.addToInventory(wildItemId, wildRareBonus);

        const rewards: Record<string, number> = { [wildItemId]: wildAmount + wildRareBonus };
        const seedDrop = FARM_CROPS_CONFIG.wildSeedDrops[wildItemId];
        if (seedDrop && seedDrop.chance > 0) {
          const seedAmount = seedDrop.amount ?? 1;
          this.addToInventory(seedDrop.seedId, seedAmount);
          rewards[seedDrop.seedId] = (rewards[seedDrop.seedId] ?? 0) + seedAmount;
          this.events.emit('map:seedDropped', { planetId, x, y, resourceId: wildItemId, seedId: seedDrop.seedId, amount: seedAmount });
        }

        this.version++;
        this.events.emit('map:collected', { planetId, x, y, type: 'farm', itemId: wildItemId, amount: wildAmount + wildRareBonus, rewards });
        /*
        return { success: true, message: `采集 ${wildAmount + wildRareBonus} 个${getItemName(wildItemId)}`, rewards };

        const bonusText = rareBonus > 0 ? `，稀有勘探额外 +${rareBonus}` : '';
        return { success: true, message: `采集 ${amount + rareBonus} 个${getItemName(itemId)}${bonusText}`, rewards: { [itemId]: amount + rareBonus } };
      }

        */
        return { success: true, message: `采集 ${wildAmount + wildRareBonus} 个${getItemName(wildItemId)}`, rewards };
      }

      case 'nest': {
        // 战斗判定（简化版）
        const monsterPower = 1000 + this.state.realm.level * 200;
        const playerPower = this.state.stats.attack * 10 + this.state.stats.defense * 5 + this.state.stats.hp;

        if (playerPower >= monsterPower * 0.5) {
          // 胜利：使用确定性种子决定掉落（存档可重现）
          const nestRng = this.getDeterministicRng(planetId, x, y, 'nest_drop');
          const drops: Record<string, number> = {
            starCoins: 500 + this.state.realm.level * 100,
            enhancementStone: 2 + Math.floor(nestRng.next() * 3),
          };

          for (const [id, amount] of Object.entries(drops)) {
            this.addToInventory(id, amount);
          }

          tile.cooldownEndsAt = Date.now() + 2 * 60 * 60 * 1000; // 2小时刷新

          // 追踪巢穴清剿数（用于隐藏区域解锁条件）
          this.nestDefeatCounts[planetId] = (this.nestDefeatCounts[planetId] ?? 0) + 1;

          this.version++;
          this.events.emit('map:nestDefeated', { planetId, x, y, drops });

          // 巢穴清剿后检查隐藏区域解锁
          this.checkHiddenAreaUnlock(planetId, 'nests_defeated');

          return { success: true, message: '巢穴已清剿', rewards: drops };
        } else {
          this.version++;
          return { success: false, message: '战力不足，无法清剿巢穴' };
        }
      }

      case 'boss_territory': {
        this.version++;
        this.events.emit('map:bossChallenge', { planetId, x, y });

        return { success: true, message: '进入Boss领地' };
      }

      default:
        return { success: false, message: '该格子无法采集' };
    }
  }

  /**
   * 传送到已解锁的传送点
   */
  setFarmCrop(planetId: PlanetId, x: number, y: number, cropId: string): {
    success: boolean;
    message: string;
  } {
    const building = this.getBuilding(planetId, x, y);
    if (!building || building.type !== 'farm_building') {
      return { success: false, message: '该位置没有灵田设施' };
    }

    const crop = FARM_CROPS_CONFIG.crops[cropId];
    if (!crop) return { success: false, message: '作物配置不存在' };

    const seedItem = this.state.inventory.items[crop.seedId];
    if (!seedItem || seedItem.quantity < 1) {
      return { success: false, message: `missing seed: ${crop.seedId}` };
    }

    seedItem.quantity -= 1;
    building.cropId = cropId;
    building.nutrition = Math.max(0, Math.min(100, building.nutrition ?? 100));
    building.productionProgress = {};
    building.paused = false;
    building.pauseReason = undefined;

    this.version++;
    this.events.emit('map:farmCropSet', { planetId, x, y, cropId, seedId: crop.seedId });
    return { success: true, message: `已种植 ${crop.name}` };
  }

  applyFertilizer(planetId: PlanetId, x: number, y: number, fertilizerId: string): {
    success: boolean;
    message: string;
  } {
    const building = this.getBuilding(planetId, x, y);
    if (!building || building.type !== 'farm_building') {
      return { success: false, message: '该位置没有灵田设施' };
    }

    const fertilizer = FARM_CROPS_CONFIG.fertilizers[fertilizerId];
    if (!fertilizer) return { success: false, message: '肥料配置不存在' };

    const item = this.state.inventory.items[fertilizerId];
    if (!item || item.quantity < 1) {
      return { success: false, message: `缺少肥料: ${fertilizerId}` };
    }

    item.quantity -= 1;
    building.nutrition = Math.min(100, (building.nutrition ?? 100) + fertilizer.nutritionRestore);
    building.paused = false;
    building.pauseReason = undefined;

    this.version++;
    this.events.emit('map:fertilizerApplied', { planetId, x, y, fertilizerId, nutrition: building.nutrition });
    return { success: true, message: '施肥完成' };
  }

  teleport(planetId: PlanetId, targetX: number, targetY: number): {
    success: boolean;
    message: string;
  } {
    const key = `${targetX},${targetY}`;
    if (!this.unlockedTeleports[planetId]?.has(key)) {
      return { success: false, message: '传送点未解锁' };
    }

    // 传送不消耗行动力
    this.playerPositions[planetId] = { x: targetX, y: targetY };

    // 揭示新区域视野
    this.revealArea(planetId, targetX, targetY);

    this.version++;
    this.events.emit('map:teleported', { planetId, x: targetX, y: targetY });

    return { success: true, message: '传送成功' };
  }

  /**
   * 在空格上建造设施
   */
  buildStructure(planetId: PlanetId, x: number, y: number, buildingType: BuildingType | 'repair_station'): {
    success: boolean;
    message: string;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile) return { success: false, message: '格子不存在' };

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能建造' };
    }

    // 检查格子类型
    if (!BUILDING_ALLOWED_TILE_TYPES[buildingType].includes(tile.type)) {
      return { success: false, message: '该位置无法建造' };
    }

    if (tile.buildingId) {
      return { success: false, message: '该位置已有建筑' };
    }

    const config = BUILDING_CONFIGS[buildingType];
    if (!config) return { success: false, message: '建筑配置不存在' };

    if (buildingType !== 'defense_tower' && buildingType !== 'teleport_pad') {
      const { used, limit } = this.getBuildingLimit(planetId);
      if (used >= limit) {
        return { success: false, message: `建筑上限已满（${used}/${limit}）` };
      }
    }

    // 检查材料
    for (const [matId, needed] of Object.entries(config.cost)) {
      const item = this.state.inventory.items[matId];
      if (!item || item.quantity < needed) {
        return { success: false, message: `材料不足（缺少 ${getItemName(matId)} ×${needed}）` };
      }
    }

    // 消耗材料
    for (const [matId, needed] of Object.entries(config.cost)) {
      this.state.inventory.items[matId]!.quantity -= needed;
    }

    // 保存原始格子信息（拆除时恢复用）
    const overwroteWildFarm = buildingType === 'farm_building'
      && tile.type === 'farm'
      && (tile.wildHarvestsRemaining ?? 0) > 0;

    tile.originalType = tile.type;
    tile.originalResourceId = tile.resourceId;
    tile.originalResourceAmount = tile.resourceAmount;

    if (buildingType === 'farm_building') {
      tile.wildResourceId = undefined;
      tile.wildHarvestsRemaining = 0;
    }

    // 建造
    tile.buildingId = buildingType;

    // 创建建筑数据
    const buildingKey = `${planetId}:${x}:${y}`;
    const isInstant = this.totalBuildsCompleted < INSTANT_BUILD_LIMIT;
    const buildDurationMs = this.getBuildDurationMs();
    const constructionEndsAt = isInstant ? undefined : Date.now() + buildDurationMs;
    const maxHp = this.getEffectiveBuildingMaxHp(buildingType);

    this.buildings[buildingKey] = {
      id: buildingKey,
      type: buildingType,
      x, y,
      level: 1,
      planetId,
      hp: maxHp,
      maxHp,
      storedResources: {},
      productionProgress: {},
      lastProducedAt: Date.now(),
      paused: false,
      autoCollect: false,
      constructionEndsAt,
      ...(buildingType === 'farm_building' ? { nutrition: 100 } : {}),
    };

    this.totalBuildsCompleted++;
    this.version++;
    this.syncResearchStationState();
    this.events.emit('map:built', { planetId, x, y, buildingId: buildingType, instant: isInstant });

    if (isInstant) {
      if (overwroteWildFarm) {
        return { success: true, message: `${config.name} built (wild resource overwritten)` };
      }
      return { success: true, message: `建造${config.name}成功` };
    } else {
      const remainingSec = Math.ceil(buildDurationMs / 1000);
      return { success: true, message: `${config.name}建造中，预计${remainingSec}秒后完成` };
    }
  }

  /**
   * 预览拆除返还资源（UI用，不实际拆除）
   * 设计原则：能拆不能迁，拆除返还50%建造成本
   */
  getDemolishRefundPreview(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
    refunded?: Record<string, number>;
    storedResources?: Record<string, number>;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile || !tile.buildingId) {
      return { success: false, message: '该位置没有建筑' };
    }

    const buildingType = tile.buildingId as BuildingType;
    const config = BUILDING_CONFIGS[buildingType];
    if (!config) return { success: false, message: '建筑配置不存在' };

    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];

    // 计算50%建造成本返还
    const refunded: Record<string, number> = {};
    for (const [matId, cost] of Object.entries(config.cost)) {
      const refund = Math.floor(cost * 0.5);
      if (refund > 0) {
        refunded[matId] = refund;
      }
    }

    // 暂存资源
    const storedResources = building ? { ...building.storedResources } : {};

    return {
      success: true,
      message: `拆除${config.name}可返还`,
      refunded,
      storedResources,
    };
  }

  /**
   * 拆除建筑（返还50%建造成本）
   * 设计原则：能拆不能迁，建筑只能拆除重建，不能迁移位置
   */
  demolishBuilding(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
    refunded?: Record<string, number>;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { success: false, message: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile || !tile.buildingId) {
      return { success: false, message: '该位置没有建筑' };
    }

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能拆除' };
    }

    const buildingType = tile.buildingId as BuildingType;
    const config = BUILDING_CONFIGS[buildingType];
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];

    // 返还暂存资源
    if (building) {
      for (const [itemId, amount] of Object.entries(building.storedResources)) {
        if (amount > 0) this.addToInventory(itemId, amount);
      }
    }

    // 返还50%建造成本
    const refunded: Record<string, number> = {};
    for (const [matId, cost] of Object.entries(config.cost)) {
      const refund = Math.floor(cost * 0.5);
      if (refund > 0) {
        this.addToInventory(matId, refund);
        refunded[matId] = refund;
      }
    }

    // 清除建筑，恢复原始格子类型
    tile.buildingId = undefined;
    tile.type = tile.originalType ?? 'empty';
    if (tile.resourceId === buildingType || (!tile.resourceId && tile.originalResourceId)) {
      tile.resourceId = tile.originalResourceId;
      tile.resourceAmount = tile.originalResourceAmount;
    }
    // 清除保存的原始信息
    tile.originalType = undefined;
    tile.originalResourceId = undefined;
    tile.originalResourceAmount = undefined;
    delete this.buildings[buildingKey];

    this.version++;
    this.syncResearchStationState();
    this.events.emit('map:demolished', { planetId, x, y, refunded });

    return { success: true, message: `拆除${config.name}成功`, refunded };
  }

  /**
   * 检查建筑是否可拆除（UI辅助方法）
   *
   * 前置条件：
   * - 格子上有建筑
   * - 玩家在相邻位置
   */
  canDemolish(planetId: PlanetId, x: number, y: number): {
    allowed: boolean;
    reason?: string;
  } {
    const tiles = this.maps[planetId];
    if (!tiles) return { allowed: false, reason: '地图未初始化' };

    const tile = tiles[y]?.[x];
    if (!tile || !tile.buildingId) {
      return { allowed: false, reason: '该位置没有建筑' };
    }

    const pos = this.playerPositions[planetId];
    if (!pos) return { allowed: false, reason: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { allowed: false, reason: '需要相邻格子才能拆除' };
    }

    return { allowed: true };
  }

  /**
   * 尝试迁移建筑（始终失败）
   *
   * 设计原则：能拆不能迁
   * 建筑只能拆除重建，不能迁移位置。迁移需要：
   * 1. 拆除原建筑（返还50%资源）
   * 2. 在新位置建造新建筑（消耗100%资源）
   * 3. 净损失50%资源
   *
   * 此方法始终返回失败，UI应据此提示玩家"能拆不能迁"。
   */
  moveBuilding(_planetId: PlanetId, _fromX: number, _fromY: number, _toX: number, _toY: number): {
    success: boolean;
    message: string;
  } {
    return {
      success: false,
      message: '建筑无法迁移。设计原则：能拆不能迁——请先拆除原建筑（返还50%成本），再在新位置重新建造。',
    };
  }

  /**
   * 修复建筑（消耗30%建造成本，恢复满血）
   */
  repairBuilding(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
  } {
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];
    if (!building) return { success: false, message: '该位置没有建筑' };
    this.syncBuildingTechStats(building);

    if (building.hp >= building.maxHp) {
      return { success: false, message: '建筑无需修复' };
    }

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能修复' };
    }

    const config = BUILDING_CONFIGS[building.type];

    // 检查材料（30%建造成本）
    for (const [matId, cost] of Object.entries(config.cost)) {
      const needed = Math.max(1, Math.floor(cost * 0.3));
      const item = this.state.inventory.items[matId];
      if (!item || item.quantity < needed) {
        return { success: false, message: `材料不足（缺少 ${matId} ×${needed}）` };
      }
    }

    // 消耗材料
    for (const [matId, cost] of Object.entries(config.cost)) {
      const needed = Math.max(1, Math.floor(cost * 0.3));
      this.state.inventory.items[matId]!.quantity -= needed;
    }

    building.hp = building.maxHp;
    this.version++;
    this.syncResearchStationState();
    this.events.emit('map:repaired', { planetId, x, y });

    return { success: true, message: `${config.name}修复完成` };
  }

  /**
   * 天气持续损伤结算：按%最大生命值对建筑造成持续伤害
   *
   * 设计文档02 §5.5：
   * - 空间裂缝：2%/分钟
   * - 火山喷发：5%/分钟
   * - 虚空裂缝：8%/分钟
   * - 其余天气无持续损伤
   *
   * 防御塔保护可减免持续损伤（与一次性损伤相同的减免公式）
   */
  private applyContinuousWeatherDamage(elapsedSeconds: number): void {
    for (const planetId of Object.keys(this.state.weather.currentWeathers) as PlanetId[]) {
      const weatherType = this.state.weather.currentWeathers[planetId] ?? 'normal';
      const effect = WEATHER_BUILDING_EFFECTS[weatherType];
      if (!effect || effect.damageRatePerMin <= 0) continue;

      // getBuildingsOnPlanet 返回快照数组，即使在 damageBuilding 中 delete 也安全
      const buildings = this.getBuildingsOnPlanet(planetId);
      // 每秒损伤比例 = (每分钟% / 100) / 60
      const damageFractionPerSec = (effect.damageRatePerMin / 100) / 60;

      for (const building of buildings) {
        if (building.hp <= 0) continue;
        const protection = this.getProtectionBonus(building);
        const rawDamage = building.maxHp * damageFractionPerSec * elapsedSeconds;
        const damage = Math.max(1, Math.floor(rawDamage / protection));
        this.damageBuilding(planetId, building.x, building.y, damage);
      }
    }
    this.version++;
  }

  /**
   * 对建筑造成伤害
   *
   * 注意：调用方在迭代建筑列表时需使用快照副本（如 getBuildingsOnPlanet() 返回的是
   * Object.values() 快照数组），确保在 damageBuilding 内部 delete this.buildings[key]
   * 时不会影响外部迭代。
   */
  damageBuilding(planetId: PlanetId, x: number, y: number, damage: number): void {
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];
    if (!building) return;

    this.syncBuildingTechStats(building);
    const finalDamage = Math.max(0, Math.floor(damage));
    if (finalDamage <= 0) return;

    building.hp = Math.max(0, building.hp - finalDamage);
    this.version++;
    this.syncResearchStationState();

    if (building.hp <= 0) {
      // 建筑被摧毁：清理建筑数据，恢复原始格子类型
      const tiles = this.maps[planetId];
      const tile = tiles?.[y]?.[x];
      if (tile) {
        tile.buildingId = undefined;
        tile.type = tile.originalType ?? 'empty';
        if (tile.resourceId === building.type || (!tile.resourceId && tile.originalResourceId)) {
          tile.resourceId = tile.originalResourceId;
          tile.resourceAmount = tile.originalResourceAmount;
        }
        tile.originalType = undefined;
        tile.originalResourceId = undefined;
        tile.originalResourceAmount = undefined;
      }
      delete this.buildings[buildingKey];
      this.syncResearchStationState();
      this.events.emit('map:buildingDestroyed', { planetId, x, y });
    }
  }

  /**
   * 处理自动生产（每分钟调用）
   *
   * 流程：计算有效分钟数 → 消耗原料 → 计算产出（含HP效率+相邻加成）→ 暂存或自动转移
   * - 无原料时建筑暂停
   * - 暂存满时建筑暂停（避免浪费原料）
   * - 原料不足以支撑完整周期时，按可用量部分生产
   */
  processAutoRepair(minutes: number): void {
    const stations = Object.values(this.buildings)
      .filter(building => building.type === 'repair_station' && building.hp > 0);

    for (const station of stations) {
      const range = station.level >= 3 ? 4 : station.level === 2 ? 3 : 2;
      const rate = station.level >= 3 ? 0.20 : station.level === 2 ? 0.15 : 0.10;
      const target = Object.values(this.buildings)
        .filter(building => building.planetId === station.planetId)
        .filter(building => building.id !== station.id && building.hp > 0 && building.hp < building.maxHp)
        .filter(building => Math.abs(building.x - station.x) + Math.abs(building.y - station.y) <= range)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];

      if (!target) {
        station.paused = false;
        station.pauseReason = undefined;
        continue;
      }

      const targetConfig = BUILDING_CONFIGS[target.type];
      if (!targetConfig) continue;

      const repairAmount = Math.min(target.maxHp - target.hp, target.maxHp * rate * minutes);
      if (repairAmount <= 0) continue;

      const costScale = repairAmount / target.maxHp * 0.3;
      const costs: Record<string, number> = {};
      for (const [itemId, cost] of Object.entries(targetConfig.cost)) {
        costs[itemId] = Math.max(1, Math.ceil(cost * costScale));
      }

      const missing = Object.entries(costs)
        .find(([itemId, needed]) => (this.state.inventory.items[itemId]?.quantity ?? 0) < needed);
      if (missing) {
        station.paused = true;
        station.pauseReason = `missing ${missing[0]} x${missing[1]}`;
        continue;
      }

      for (const [itemId, needed] of Object.entries(costs)) {
        this.state.inventory.items[itemId]!.quantity -= needed;
      }

      target.hp = Math.min(target.maxHp, target.hp + Math.floor(repairAmount));
      station.paused = false;
      station.pauseReason = undefined;
      this.events.emit('map:autoRepaired', {
        planetId: station.planetId,
        stationId: station.id,
        targetId: target.id,
        repaired: Math.floor(repairAmount),
        costs,
      });
      this.version++;
    }
  }

  private processAutoProduction(minutes: number): void {
    for (const [, building] of Object.entries(this.buildings)) {
      if (building.hp <= 0) continue; // 损坏建筑不生产
      if (building.constructionEndsAt && Date.now() < building.constructionEndsAt) continue;
      this.syncBuildingTechStats(building);

      const config = BUILDING_CONFIGS[building.type];
      if (!config) continue;

      const productionPerMin = this.getBuildingProductionPerMin(building);
      if (Object.keys(productionPerMin).length === 0) continue;

      const productionConfig: BuildingConfig = { ...config, productionPerMin };

      const minerTile = building.type === 'miner' ? this.getMinerTile(building) : null;
      if (building.type === 'miner' && ((minerTile?.resourceAmount ?? 0) <= 0)) {
        building.paused = true;
        continue;
      }

      // 计算有效生产分钟数（受原料库存和暂存容量双重约束）
      const effectiveMinutes = this.getEffectiveProductionMinutes(building, productionConfig, minutes);
      if (effectiveMinutes <= 0) {
        building.paused = true;
        continue;
      }

      // 消耗原料（仅消耗有效分钟数对应的原料，避免浪费）
      if (Object.keys(productionConfig.consumePerMin).length > 0) {
        this.consumeMaterials(building, productionConfig, effectiveMinutes);
      }
      building.paused = false;

      // HP 效率系数：HP 低于 50% 时线性衰减
      const hpRatio = building.hp / building.maxHp;
      const hpEfficiency = hpRatio >= 0.5 ? 1.0 : hpRatio * 2;

      // 相邻加成倍率
      const adjacencyMultiplier = this.getAdjacencyMultiplier(building);
      const techMultiplier = this.getProductionTechMultiplier();

      // 产出
      let producedAny = false;
      for (const [itemId, perMin] of Object.entries(productionConfig.productionPerMin)) {
        const currentStored = building.storedResources[itemId] ?? 0;
        const remainingCap = this.getResourceStorageCap(building, itemId) - currentStored;
        if (remainingCap <= 0) continue;

        const progress = building.productionProgress ?? {};
        const previousProgress = progress[itemId] ?? 0;
        const rawProduced = previousProgress + perMin * effectiveMinutes * hpEfficiency * adjacencyMultiplier * techMultiplier * this.getWeatherProductionMultiplier(building);
        const remainingReserve = building.type === 'miner' ? Math.max(0, minerTile?.resourceAmount ?? 0) : Infinity;
        const wholeProduced = Math.floor(rawProduced);
        const produced = Math.min(wholeProduced, remainingCap, remainingReserve);
        progress[itemId] = produced === wholeProduced ? rawProduced - wholeProduced : 0;
        building.productionProgress = progress;

        if (produced > 0) {
          producedAny = true;
          if (building.type === 'miner' && minerTile) {
            minerTile.resourceAmount = Math.max(0, (minerTile.resourceAmount ?? 0) - produced);
          }
          if (building.autoCollect) {
            // 自动转移：直接入背包
            this.addToInventory(itemId, produced);
          } else {
            // 暂存在建筑内
            building.storedResources[itemId] = currentStored + produced;
          }
        }
      }

      if (building.type === 'farm_building' && producedAny && building.cropId) {
        const crop = FARM_CROPS_CONFIG.crops[building.cropId];
        if (crop) {
          building.nutrition = Math.max(0, (building.nutrition ?? 100) - crop.nutritionCostPerMin * effectiveMinutes);
        }
      }

      building.lastProducedAt = Date.now();
    }
  }

  /**
   * 计算有效生产分钟数：受原料库存和暂存容量双重约束
   *
   * - 有消耗型建筑：原料不足时按可用量计算（支持部分生产）
   * - 暂存全满时返回 0（暂停，避免浪费原料）
   * - 无消耗型建筑（矿机/灵田设施）：仅受暂存容量约束
   */
  private getEffectiveProductionMinutes(building: Building, config: BuildingConfig, minutes: number): number {
    let effectiveMinutes = minutes;
    const hasConsumption = Object.keys(config.consumePerMin).length > 0;

    // 1. 原料约束：每个原料最多支撑多少分钟
    if (hasConsumption) {
      for (const [matId, perMin] of Object.entries(config.consumePerMin)) {
        if (perMin <= 0) continue;
        const available = this.getAvailableMaterialForBuilding(building, matId);
        const materialMinutes = Math.floor(available / perMin);
        effectiveMinutes = Math.min(effectiveMinutes, materialMinutes);
      }
      if (effectiveMinutes <= 0) return 0;
    }

    // 2. 暂存容量约束：逐产品检查剩余空间，限制最大可生产分钟数
    let hasAnyStorageCapacity = false;
    const hpRatio = building.hp / building.maxHp;
    const hpEfficiency = hpRatio >= 0.5 ? 1.0 : hpRatio * 2;
    const adjacencyMultiplier = this.getAdjacencyMultiplier(building);
    const techMultiplier = this.getProductionTechMultiplier();

    for (const [itemId, perMin] of Object.entries(config.productionPerMin)) {
      if (perMin <= 0) continue;
      const currentStored = building.storedResources[itemId] ?? 0;
      const remainingCap = this.getResourceStorageCap(building, itemId) - currentStored;
      if (remainingCap <= 0) continue;

      hasAnyStorageCapacity = true;
      const effectivePerMin = perMin * hpEfficiency * adjacencyMultiplier * techMultiplier * this.getWeatherProductionMultiplier(building);
      if (effectivePerMin <= 0) continue;
      const storageMinutes = Math.floor(remainingCap / effectivePerMin);
      effectiveMinutes = Math.min(effectiveMinutes, storageMinutes);
    }

    // 所有产品暂存都满了 → 暂停
    if (!hasAnyStorageCapacity) return 0;

    return effectiveMinutes;
  }

  /**
   * 从背包消耗建筑原料
   *
   * 注意：原料消耗按 `perMin * minutes` 精确计算（可能是小数），
   * 使用 `Math.max(0, ...)` 防止浮点误差导致负数。
   * 如果 perMin 极小（如 0.2/min），1 分钟只消耗 0.2 单位，这是有意为之
   * —— 原料约束在 `getEffectiveProductionMinutes` 中由 `Math.floor(available/perMin)`
   * 保证不会超支。
   */
  private consumeMaterials(building: Building, config: BuildingConfig, minutes: number): void {
    for (const [matId, perMin] of Object.entries(config.consumePerMin)) {
      const needed = perMin * minutes;
      if (needed <= 0) continue;
      this.consumeMaterialForBuilding(building, matId, needed);
    }
  }

  private getAvailableMaterialForBuilding(building: Building, itemId: string): number {
    const adjacentStored = this.getNeighborBuildings(building.planetId, building.x, building.y)
      .filter(neighbor => neighbor.hp > 0)
      .reduce((sum, neighbor) => sum + (neighbor.storedResources[itemId] ?? 0), 0);
    const inventoryQuantity = this.state.inventory.items[itemId]?.quantity ?? 0;
    return adjacentStored + inventoryQuantity;
  }

  private consumeMaterialForBuilding(building: Building, itemId: string, needed: number): void {
    let remaining = needed;

    for (const neighbor of this.getNeighborBuildings(building.planetId, building.x, building.y)) {
      if (remaining <= 0) break;
      if (neighbor.hp <= 0) continue;

      const stored = neighbor.storedResources[itemId] ?? 0;
      if (stored <= 0) continue;

      const used = Math.min(stored, remaining);
      const nextStored = stored - used;
      if (nextStored > 0) {
        neighbor.storedResources[itemId] = nextStored;
      } else {
        delete neighbor.storedResources[itemId];
      }
      remaining -= used;
    }

    if (remaining <= 0) return;

    const item = this.state.inventory.items[itemId];
    if (!item) return;

    if (item.quantity < remaining) {
      console.warn(`[MapSystem] consumeMaterials: ${itemId} needed ${remaining} but only ${item.quantity} available, clamping`);
    }
    item.quantity = Math.max(0, item.quantity - remaining);
  }

  /**
   * 获取建筑相邻加成倍率
   *
   * 每个建筑-邻居对只应用倍率最高的规则（避免同一组合被多条规则重复连乘）。
   */
  getAdjacencyMultiplier(building: Building): number {
    let multiplier = 1.0;
    const neighbors = this.getNeighborBuildings(building.planetId, building.x, building.y);
    const adjacencyBonus = Math.max(0, this.getTechBonus('adjacentBonus'));

    for (const neighbor of neighbors) {
      // 找到这对建筑中匹配的最高倍率规则
      let bestMultiplier = 1.0;
      for (const rule of ADJACENCY_RULES) {
        const [a, b] = rule.pair;
        if (
          (building.type === a && neighbor.type === b) ||
          (building.type === b && neighbor.type === a)
        ) {
          const boostedMultiplier = rule.productionMultiplier > 1
            ? rule.productionMultiplier + adjacencyBonus
            : rule.productionMultiplier;
          bestMultiplier = Math.max(bestMultiplier, boostedMultiplier);
        }
      }
      multiplier *= bestMultiplier;
    }

    return Math.min(multiplier, 3);
  }

  /**
   * 获取建筑相邻的其他建筑
   */
  getNeighborBuildings(planetId: PlanetId, x: number, y: number): Building[] {
    const dirs: Array<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const neighbors: Building[] = [];

    for (const [dx, dy] of dirs) {
      const key = `${planetId}:${x + dx}:${y + dy}`;
      if (this.buildings[key]) {
        neighbors.push(this.buildings[key]!);
      }
    }

    return neighbors;
  }

  getInvasionSource(planetId: PlanetId): { x: number; y: number } | null {
    const tiles = this.maps[planetId] ?? this.getMap(planetId);
    for (const row of tiles) {
      for (const tile of row) {
        if (tile.type === 'nest') {
          return { x: tile.x, y: tile.y };
        }
      }
    }
    return null;
  }

  getMapDefenseSummary(planetId: PlanetId): {
    buildingCount: number;
    livingBuildingCount: number;
    defenseTowerCount: number;
    totalTowerDps: number;
    buildingHpPercent: number;
    buildingLimit: { used: number; limit: number };
  } {
    const buildings = this.getBuildingsOnPlanet(planetId);
    const livingBuildings = buildings.filter(building => this.isBuildingOperational(building));
    const totalHp = livingBuildings.reduce((sum, building) => sum + building.maxHp, 0);
    const currentHp = livingBuildings.reduce((sum, building) => sum + building.hp, 0);
    const towers = livingBuildings.filter(building => building.type === 'defense_tower');

    return {
      buildingCount: buildings.length,
      livingBuildingCount: livingBuildings.length,
      defenseTowerCount: towers.length,
      totalTowerDps: Math.round(towers.reduce((sum, tower) => sum + this.getDefenseTowerDps(tower), 0)),
      buildingHpPercent: totalHp > 0 ? currentHp / totalHp : 0,
      buildingLimit: this.getBuildingLimit(planetId),
    };
  }

  resolveInvasionTick(
    planetId: PlanetId,
    monsters: InvasionMonsterTarget[],
    dt: number,
    invasionType: string,
    source: { x: number; y: number } | null,
  ): MapInvasionTickResult {
    const beforeCount = this.getBuildingsOnPlanet(planetId).length;
    const livingBuildings = this.getBuildingsOnPlanet(planetId).filter(building => this.isBuildingOperational(building));
    const towers = livingBuildings.filter(building => building.type === 'defense_tower');

    let towerDamage = 0;
    for (const tower of towers) {
      towerDamage += this.applyTowerDamage(monsters, this.getDefenseTowerDps(tower) * dt);
    }

    let buildingDamage = 0;
    let lastTarget: Building | null = null;
    for (const monster of monsters) {
      if (monster.hp <= 0) continue;

      const target = this.selectInvasionTarget(planetId, source);
      if (!target) break;

      lastTarget = target;
      const typeMultiplier = invasionType === 'boss' ? 1.5 : invasionType === 'elite' ? 1.2 : 1;
      const rawDamage = monster.attack * typeMultiplier * dt;
      const damage = Math.max(1, Math.floor(rawDamage / this.getProtectionBonus(target)));
      buildingDamage += damage;
      this.damageBuilding(planetId, target.x, target.y, damage);
    }

    const afterBuildings = this.getBuildingsOnPlanet(planetId);
    const afterLiving = afterBuildings.filter(building => this.isBuildingOperational(building));
    const totalHp = afterLiving.reduce((sum, building) => sum + building.maxHp, 0);
    const currentHp = afterLiving.reduce((sum, building) => sum + building.hp, 0);
    const targetConfig = lastTarget ? BUILDING_CONFIGS[lastTarget.type] : null;

    if (towerDamage > 0 || buildingDamage > 0) this.version++;

    return {
      source,
      target: lastTarget ? {
        x: lastTarget.x,
        y: lastTarget.y,
        type: lastTarget.type,
        name: targetConfig?.name ?? lastTarget.type,
      } : null,
      defenseTowerCount: towers.length,
      livingBuildingCount: afterLiving.length,
      towerDamage: Math.round(towerDamage),
      buildingDamage: Math.round(buildingDamage),
      buildingHpPercent: totalHp > 0 ? currentHp / totalHp : 0,
      destroyedBuildings: Math.max(0, beforeCount - afterBuildings.length),
    };
  }

  private isBuildingOperational(building: Building): boolean {
    return building.hp > 0 && (!building.constructionEndsAt || Date.now() >= building.constructionEndsAt);
  }

  private getDefenseTowerDps(tower: Building): number {
    this.syncBuildingTechStats(tower);
    const hpRatio = tower.hp / tower.maxHp;
    const hpEfficiency = hpRatio >= 0.5 ? 1.0 : hpRatio * 2;
    const levelMultiplier = 1 + (tower.level - 1) * 0.25;
    const techMultiplier = 1 + Math.max(0, this.getTechBonus('defenseTowerDmg'));
    const baseDps = Math.max(10, this.state.stats.attack * 0.5 + 50 * tower.level);

    return baseDps
      * levelMultiplier
      * techMultiplier
      * this.getAdjacencyMultiplier(tower)
      * this.getWeatherProductionMultiplier(tower)
      * hpEfficiency;
  }

  private applyTowerDamage(monsters: InvasionMonsterTarget[], damage: number): number {
    let remainingDamage = Math.max(0, damage);
    let appliedDamage = 0;

    for (const monster of monsters) {
      if (remainingDamage <= 0) break;
      if (monster.hp <= 0) continue;

      const dealt = Math.min(monster.hp, remainingDamage);
      monster.hp = Math.max(0, monster.hp - dealt);
      remainingDamage -= dealt;
      appliedDamage += dealt;
    }

    return appliedDamage;
  }

  private selectInvasionTarget(planetId: PlanetId, source: { x: number; y: number } | null): Building | null {
    const targets = this.getBuildingsOnPlanet(planetId).filter(building => this.isBuildingOperational(building));
    if (targets.length === 0) return null;

    return targets.sort((a, b) => {
      const priorityDiff = this.getInvasionTargetPriority(a.type) - this.getInvasionTargetPriority(b.type);
      if (priorityDiff !== 0) return priorityDiff;

      const aDist = source ? Math.abs(a.x - source.x) + Math.abs(a.y - source.y) : 0;
      const bDist = source ? Math.abs(b.x - source.x) + Math.abs(b.y - source.y) : 0;
      if (aDist !== bDist) return aDist - bDist;

      return (a.hp / a.maxHp) - (b.hp / b.maxHp);
    })[0] ?? null;
  }

  private getInvasionTargetPriority(type: BuildingType): number {
    if (type === 'defense_tower') return 0;
    if (['miner', 'farm_building', 'smelter', 'distiller', 'extractor', 'alchemy_furnace', 'refining_station', 'forging_station'].includes(type)) {
      return 1;
    }
    return 2;
  }

  /**
   * 获取建筑与邻居之间的加成连线（UI用）
   */
  getAdjacencyLines(planetId: PlanetId): Array<{
    from: { x: number; y: number };
    to: { x: number; y: number };
    desc: string;
    strength: number;
  }> {
    const lines: Array<{
      from: { x: number; y: number };
      to: { x: number; y: number };
      desc: string;
      strength: number;
    }> = [];

    const processed = new Set<string>();

    for (const [key, building] of Object.entries(this.buildings)) {
      if (building.planetId !== planetId) continue;

      const neighbors = this.getNeighborBuildings(planetId, building.x, building.y);
      for (const neighbor of neighbors) {
        const lineKey = [key, `${planetId}:${neighbor.x}:${neighbor.y}`].sort().join('|');
        if (processed.has(lineKey)) continue;
        processed.add(lineKey);

        // 查找匹配的规则
        let matched = false;
        for (const rule of ADJACENCY_RULES) {
          const [a, b] = rule.pair;
          if (
            (building.type === a && neighbor.type === b) ||
            (building.type === b && neighbor.type === a)
          ) {
            lines.push({
              from: { x: building.x, y: building.y },
              to: { x: neighbor.x, y: neighbor.y },
              desc: rule.desc,
              strength: rule.productionMultiplier,
            });
            matched = true;
            break;
          }
        }
        // 不相关建筑相邻：灰色连线
        if (!matched) {
          lines.push({
            from: { x: building.x, y: building.y },
            to: { x: neighbor.x, y: neighbor.y },
            desc: '无加成',
            strength: 1.0,
          });
        }
      }
    }

    return lines;
  }

  /**
   * 收取单个建筑暂存资源
   */
  collectBuildingResources(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
    collected?: Record<string, number>;
  } {
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];
    if (!building) return { success: false, message: '该位置没有建筑' };

    const entries = Object.entries(building.storedResources).filter(([, v]) => v > 0);
    if (entries.length === 0) return { success: false, message: '没有可收取的资源' };

    const collected: Record<string, number> = {};
    for (const [itemId, amount] of entries) {
      this.addToInventory(itemId, amount);
      collected[itemId] = amount;
    }
    building.storedResources = {};

    this.version++;
    this.events.emit('map:collected', { planetId, x, y, collected });

    return { success: true, message: '收取成功', collected };
  }

  /**
   * 一键收取所有建筑暂存资源
   */
  collectAllResources(planetId: PlanetId): {
    success: boolean;
    message: string;
    collected: Record<string, number>;
  } {
    const totalCollected: Record<string, number> = {};

    for (const [, building] of Object.entries(this.buildings)) {
      if (building.planetId !== planetId) continue;

      for (const [itemId, amount] of Object.entries(building.storedResources)) {
        if (amount > 0) {
          this.addToInventory(itemId, amount);
          totalCollected[itemId] = (totalCollected[itemId] ?? 0) + amount;
        }
      }
      building.storedResources = {};
    }

    if (Object.keys(totalCollected).length === 0) {
      return { success: false, message: '没有可收取的资源', collected: {} };
    }

    this.version++;
    this.events.emit('map:collectedAll', { planetId, collected: totalCollected });

    return { success: true, message: '一键收取成功', collected: totalCollected };
  }

  /**
   * 设置建筑自动收取开关
   */
  setBuildingAutoCollect(planetId: PlanetId, x: number, y: number, autoCollect: boolean): {
    success: boolean;
    message: string;
  } {
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];
    if (!building) return { success: false, message: '该位置没有建筑' };

    building.autoCollect = autoCollect;
    this.version++;
    this.events.emit('map:autoCollectChanged', { planetId, x, y, autoCollect });

    return { success: true, message: autoCollect ? '已开启自动收取' : '已关闭自动收取' };
  }

  /**
   * 获取建筑信息（含HP和暂存）
   */
  getBuilding(planetId: PlanetId, x: number, y: number): Building | null {
    const building = this.buildings[`${planetId}:${x}:${y}`];
    if (building) this.syncBuildingTechStats(building);
    return building ?? null;
  }

  /**
   * 获取星球所有建筑
   */
  getBuildingsOnPlanet(planetId: PlanetId): Building[] {
    const buildings = Object.values(this.buildings).filter(b => b.planetId === planetId);
    buildings.forEach(building => this.syncBuildingTechStats(building));
    return buildings;
  }

  /**
   * 获取建筑配置信息
   */
  getBuildingConfig(buildingType: BuildingType | 'repair_station'): BuildingConfig | null {
    return BUILDING_CONFIGS[buildingType] ?? null;
  }

  /**
   * 获取所有建筑配置（UI用）
   */
  getAllBuildingConfigs(): Record<BuildingType | 'repair_station', BuildingConfig> {
    return BUILDING_CONFIGS;
  }

  /**
   * 获取相邻加成规则列表（UI用）
   */
  getAdjacencyRules(): AdjacencyRule[] {
    return ADJACENCY_RULES;
  }

  /**
   * 获取玩家位置
   */
  getPlayerPosition(planetId: PlanetId): { x: number; y: number } | null {
    return this.playerPositions[planetId] ?? null;
  }

  /**
   * 获取行动力信息
   */
  getActionPoints(): { current: number; max: number; regenRate: number } {
    return {
      current: this.actionPoints,
      max: ACTION_POINTS_CONFIG.maxPoints,
      regenRate: ACTION_POINTS_CONFIG.regenRate * this.getExploreSpeedMultiplier(),
    };
  }

  /**
   * 获取视野范围
   */
  getVisionRange(): number {
    return VISION_CONFIG[this.state.realm.realm] ?? 1;
  }

  /**
   * 获取天气对建筑产出的倍率加成
   */
  getWeatherProductionMultiplier(building: Building): number {
    const weatherType = this.state.weather.currentWeathers[building.planetId] ?? 'normal';
    const effect = WEATHER_BUILDING_EFFECTS[weatherType];
    return effect?.productionMultipliers[building.type] ?? 1.0;
  }

  /**
   * 获取天气视野加成（格）
   */
  getWeatherVisionBonus(planetId: PlanetId): number {
    const weatherType = this.state.weather.currentWeathers[planetId] ?? 'normal';
    const effect = WEATHER_BUILDING_EFFECTS[weatherType];
    return effect?.visionBonus ?? 0;
  }

  /**
   * 获取含天气加成的视野范围（UI用）
   */
  getEffectiveVisionRange(planetId: PlanetId): number {
    return this.getVisionRange() + this.getWeatherVisionBonus(planetId);
  }

  /**
   * 获取已解锁传送点
   */
  getUnlockedTeleports(planetId: PlanetId): Array<{ x: number; y: number }> {
    const teleports = this.unlockedTeleports[planetId];
    if (!teleports) return [];

    return Array.from(teleports).map(key => {
      const parts = key.split(',');
      const x = parseInt(parts[0] ?? '0', 10);
      const y = parseInt(parts[1] ?? '0', 10);
      return { x, y };
    });
  }

  /**
   * 获取地图配置
   */
  getMapConfig(planetId: PlanetId): PlanetMapConfig | null {
    return this.mapConfigs[planetId] ?? null;
  }

  // ==================== A* 寻路 ====================

  /**
   * A* 寻路：从当前位置到目标位置的最短路径
   *
   * - 使用曼哈顿距离作为启发函数
   * - 障碍物格不可通行，巢穴/Boss领地可通行
   * - 不同格子类型有不同的移动代价
   * - 最大搜索 10000 步防止卡顿
   *
   * @param planetId 星球ID
   * @param fromX 起点X
   * @param fromY 起点Y
   * @param toX 终点X
   * @param toY 终点Y
   * @returns 寻路结果（含路径、行动力消耗、耗时），不可达时返回 null
   */
  findPath(
    planetId: PlanetId,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): PathResult | null {
    const config = this.mapConfigs[planetId];
    if (!config) return null;

    const tiles = this.maps[planetId];
    if (!tiles) return null;

    // 起点=终点
    if (fromX === toX && fromY === toY) {
      return { path: [], actionCost: 0, totalTime: 0, distance: 0 };
    }

    // 边界检查
    if (toX < 0 || toX >= config.width || toY < 0 || toY >= config.height) {
      return null;
    }

    // 目标格不可通行
    const targetTile = tiles[toY]?.[toX];
    if (!targetTile || !this.isPassable(targetTile)) {
      return null;
    }

    const openSet: AStarNode[] = [];
    const closedSet = new Set<string>();

    // 使用二叉堆优化的 openSet 取最小 f 节点
    const startNode: AStarNode = {
      x: fromX,
      y: fromY,
      g: 0,
      h: this.heuristic(fromX, fromY, toX, toY),
      f: 0,
      parent: null,
    };
    startNode.f = startNode.g + startNode.h;
    openSet.push(startNode);

    let iterations = 0;

    while (openSet.length > 0 && iterations < PATHFINDING_CONFIG.maxIterations) {
      iterations++;

      // 取 f 值最小的节点
      let minIdx = 0;
      for (let i = 1; i < openSet.length; i++) {
        if (openSet[i]!.f < openSet[minIdx]!.f) {
          minIdx = i;
        }
      }
      const current = openSet[minIdx]!;

      // 到达终点：回溯路径
      if (current.x === toX && current.y === toY) {
        return this.buildPath(current);
      }

      // 从 open 移到 closed
      openSet.splice(minIdx, 1);
      closedSet.add(`${current.x},${current.y}`);

      // 四方向邻居
      const dirs: Array<[number, number]> = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      for (const [dx, dy] of dirs) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        const key = `${nx},${ny}`;

        if (closedSet.has(key)) continue;
        if (nx < 0 || nx >= config.width || ny < 0 || ny >= config.height) continue;

        const neighborTile = tiles[ny]?.[nx];
        if (!neighborTile || !this.isPassable(neighborTile)) continue;

        const moveCost = TILE_MOVE_COST[neighborTile.type] ?? 1;
        const tentativeG = current.g + moveCost;

        // 检查是否已在 openSet 中且代价更低
        const existingIdx = openSet.findIndex(n => n.x === nx && n.y === ny);
        if (existingIdx >= 0 && openSet[existingIdx]!.g <= tentativeG) {
          continue;
        }

        const h = this.heuristic(nx, ny, toX, toY);
        const node: AStarNode = {
          x: nx,
          y: ny,
          g: tentativeG,
          h,
          f: tentativeG + h,
          parent: current,
        };

        if (existingIdx >= 0) {
          openSet[existingIdx] = node;
        } else {
          openSet.push(node);
        }
      }
    }

    // 不可达
    return null;
  }

  /**
   * 判断格子是否可通行
   */
  private isPassable(tile: MapTile): boolean {
    if (tile.type === 'obstacle') return false;
    return true;
  }

  /**
   * A* 启发函数：曼哈顿距离
   */
  private heuristic(x1: number, y1: number, x2: number, y2: number): number {
    return Math.abs(x1 - x2) + Math.abs(y1 - y2);
  }

  /**
   * 从终点回溯构建路径
   */
  private buildPath(endNode: AStarNode): PathResult {
    const path: Array<{ x: number; y: number }> = [];
    let current: AStarNode | null = endNode;

    while (current?.parent) {
      path.unshift({ x: current.x, y: current.y });
      current = current.parent;
    }

    // 计算总移动代价（基于格子类型）
    let totalCost = 0;
    for (const _step of path) {
      totalCost += 1; // 每步消耗1行动力
    }

    return {
      path,
      actionCost: totalCost,
      totalTime: path.length * PATHFINDING_CONFIG.secondsPerGrid / this.getExploreSpeedMultiplier(),
      distance: path.length,
    };
  }

  /**
   * 预览路径（不消耗行动力，UI 用）
   *
   * 返回从玩家当前位置到目标的路径信息，包含行动力是否足够。
   */
  previewPath(planetId: PlanetId, toX: number, toY: number): {
    result: PathResult | null;
    canAfford: boolean;
    actionPoints: { current: number; max: number };
  } {
    const pos = this.playerPositions[planetId];
    if (!pos) {
      return { result: null, canAfford: false, actionPoints: this.getActionPoints() };
    }

    const result = this.findPath(planetId, pos.x, pos.y, toX, toY);
    const canAfford = result !== null && result.actionCost <= this.actionPoints;

    return { result, canAfford, actionPoints: this.getActionPoints() };
  }

  /**
   * 沿路径自动移动（消耗行动力，逐格移动）
   *
   * 返回每一步的移动结果，供 UI 做动画播放。
   * 如果中途行动力不足，返回已走完的步骤。
   *
   * 边界情况：当有路径但行动力不足以迈出第一步时，
   * 返回 { success: false, actionCost: 0, steps: [] }，
   * 即未产生任何消耗也未移动。
   */
  moveAlongPath(planetId: PlanetId, toX: number, toY: number): {
    success: boolean;
    message: string;
    steps: Array<{ x: number; y: number }>;
    actionCost: number;
  } {
    const pos = this.playerPositions[planetId];
    if (!pos) {
      return { success: false, message: '玩家位置未初始化', steps: [], actionCost: 0 };
    }

    const result = this.findPath(planetId, pos.x, pos.y, toX, toY);
    if (!result || result.path.length === 0) {
      return { success: false, message: '无法到达目标位置', steps: [], actionCost: 0 };
    }

    // 逐步移动，消耗行动力
    const steps: Array<{ x: number; y: number }> = [];
    let totalApCost = 0;

    for (const step of result.path) {
      const stepCost = ACTION_POINTS_CONFIG.moveCost;

      // 行动力不足时停止
      if (this.actionPoints < stepCost) {
        break;
      }

      this.actionPoints -= stepCost;
      totalApCost += stepCost;

      // 更新玩家位置
      this.playerPositions[planetId] = { x: step.x, y: step.y };

      // 揭示新区域视野
      this.revealArea(planetId, step.x, step.y);

      // 如果是传送点，自动解锁
      const tile = this.maps[planetId]?.[step.y]?.[step.x];
      if (tile?.type === 'teleport') {
        this.unlockedTeleports[planetId]?.add(`${step.x},${step.y}`);
      }

      steps.push({ x: step.x, y: step.y });
    }

    this.version++;

    if (steps.length > 0) {
      const lastStep = steps[steps.length - 1]!;
      this.events.emit('map:moved', { planetId, x: lastStep.x, y: lastStep.y });
    }

    const reachedTarget = steps.length > 0 &&
      steps[steps.length - 1]!.x === toX &&
      steps[steps.length - 1]!.y === toY;

    return {
      success: reachedTarget,
      message: reachedTarget
        ? `移动完成，消耗 ${totalApCost} 行动力`
        : `行动力不足，已移动 ${steps.length}/${result.distance} 格`,
      steps,
      actionCost: totalApCost,
    };
  }

  /**
   * 获取格子移动代价（UI 用于路径预览颜色）
   */
  getTileMoveCost(type: TileType): number {
    return TILE_MOVE_COST[type] ?? 1;
  }

  // ==================== 隐藏区域系统 ====================

  /**
   * 为星球生成隐藏区域（1-3个）
   *
   * - 随机选取 1~3 个名称
   * - 分配到地图上的随机空地位置
   * - 分配随机解锁条件
   */
  private generateHiddenAreas(planetId: PlanetId, config: PlanetMapConfig): void {
    // 已有则不重复生成
    if (this.hiddenAreas[planetId]) return;

    const rng = new SeededRandom(config.seed ?? hashCode(config.id));
    const count = 1 + rng.nextInt(0, 2); // 1~3

    const areas: HiddenArea[] = [];
    // 随机选取不重复的名称
    const shuffledNames = [...HIDDEN_AREA_NAMES].sort(() => rng.next() - 0.5);

    for (let i = 0; i < count; i++) {
      const nameTemplate = shuffledNames[i % shuffledNames.length]!;

      // 在非边缘区域随机选择位置
      const margin = 2;
      const x = margin + rng.nextInt(0, config.width - 2 * margin);
      const y = margin + rng.nextInt(0, config.height - 2 * margin);

      // 随机解锁类型
      const unlockTypes: HiddenAreaUnlockType[] = ['explore_percent', 'nests_defeated', 'boss_defeated', 'realm_reached'];
      const unlockType = unlockTypes[Math.floor(rng.next() * unlockTypes.length)]!;

      // 根据解锁类型设定需求值
      let unlockRequirement: number;
      switch (unlockType) {
        case 'explore_percent':
          unlockRequirement = 30 + rng.nextInt(0, 40); // 30%~70%
          break;
        case 'nests_defeated':
          unlockRequirement = 1 + rng.nextInt(0, 3); // 1~3个
          break;
        case 'boss_defeated':
          unlockRequirement = 1; // 击败Boss
          break;
        case 'realm_reached':
          unlockRequirement = 2 + rng.nextInt(0, 3); // 筑基(2)~化神(5)
          break;
        default:
          unlockRequirement = 50;
      }

      // 根据解锁条件难度决定奖励
      const rewardMultiplier = unlockRequirement / 50;
      const rewards: Record<string, { min: number; max: number }> = {
        starCoins: { min: Math.floor(1000 * rewardMultiplier), max: Math.floor(5000 * rewardMultiplier) },
      };

      // 额外奖励
      if (rng.next() < 0.4) {
        rewards['spiritStones'] = { min: 1, max: 5 };
      }
      if (rng.next() < 0.3) {
        rewards['skill_fragment'] = { min: 1, max: 3 };
      }
      if (rng.next() < 0.2) {
        rewards['enhancementStone'] = { min: 3, max: 10 };
      }

      areas.push({
        id: `${planetId}_hidden_${i + 1}`,
        name: nameTemplate.name,
        description: nameTemplate.description,
        planetId,
        x,
        y,
        unlockType,
        unlockRequirement,
        discovered: false,
        rewards,
      });
    }

    this.hiddenAreas[planetId] = areas;
  }

  /**
   * 为特殊星球生成远古遗迹
   */
  private generateAncientRuins(planetId: PlanetId, config: PlanetMapConfig): void {
    const ruinConfig = ANCIENT_RUIN_CONFIGS.find(r => r.planetId === planetId);
    if (!ruinConfig) return;

    // 已有则不重复生成
    if (this.ancientRuins[ruinConfig.id]) return;

    const rng = new SeededRandom(config.seed ?? hashCode(config.id));
    // 放置在地图较远的角落位置
    const x = config.width - 2 - rng.nextInt(0, 3);
    const y = config.height - 2 - rng.nextInt(0, 3);

    this.ancientRuins[ruinConfig.id] = {
      id: ruinConfig.id,
      name: ruinConfig.name,
      description: ruinConfig.description,
      planetId,
      x,
      y,
      discovered: false,
      rewards: JSON.parse(JSON.stringify(ruinConfig.rewards)),
    };
  }

  /**
   * 在指定位置生成宝箱
   */
  private spawnTreasureChest(planetId: string, x: number, y: number): void {
    // 检查该位置是否已有宝箱
    const key = `${planetId}:${x}:${y}`;
    if (this.chests[key]) return;

    // 使用确定性种子选择品质（存档可重现）
    const rng = this.getDeterministicRng(planetId, x, y, 'chest_quality');
    const qualities: Array<TreasureChest['quality']> = ['common', 'rare', 'legendary'];
    const qualityWeights = [0.70, 0.25, 0.05];
    const roll = rng.next();
    let quality: TreasureChest['quality'] = 'common';
    let cumulative = 0;
    for (let i = 0; i < qualities.length; i++) {
      cumulative += qualityWeights[i]!;
      if (roll < cumulative) {
        quality = qualities[i]!;
        break;
      }
    }

    this.chests[key] = {
      id: key,
      planetId,
      x,
      y,
      opened: false,
      quality,
    };

    this.version++;
    this.events.emit('map:chestSpawned', { planetId, x, y, quality });
  }

  /**
   * 检查并解锁符合条件的隐藏区域
   */
  private checkHiddenAreaUnlock(planetId: string, triggerType: HiddenAreaUnlockType): void {
    const areas = this.hiddenAreas[planetId];
    if (!areas) return;

    const config = this.mapConfigs[planetId];
    if (!config) return;

    for (const area of areas) {
      if (area.discovered) continue;
      if (area.unlockType !== triggerType) continue;

      let conditionMet = false;
      switch (area.unlockType) {
        case 'explore_percent': {
          const tiles = this.maps[planetId];
          if (!tiles) break;
          let totalTiles = 0;
          let revealedTiles = 0;
          for (const row of tiles) {
            for (const tile of row) {
              totalTiles++;
              if (tile.status === 'revealed') revealedTiles++;
            }
          }
          const percent = totalTiles > 0 ? Math.floor((revealedTiles / totalTiles) * 100) : 0;
          conditionMet = percent >= area.unlockRequirement;
          break;
        }
        case 'nests_defeated': {
          const count = this.nestDefeatCounts[planetId] ?? 0;
          conditionMet = count >= area.unlockRequirement;
          break;
        }
        case 'boss_defeated': {
          // Boss被击败的判断：通过 combat:bossDefeated 事件触发
          // 这里检查是否从事件中收到过Boss击杀通知
          conditionMet = (this.nestDefeatCounts[planetId + '__boss'] ?? 0) >= 1;
          break;
        }
        case 'realm_reached': {
          const realmNum = this.getRealmNumber();
          conditionMet = realmNum >= area.unlockRequirement;
          break;
        }
        case 'tile_revealed': {
          // 检查指定坐标是否已揭示
          const tiles = this.maps[planetId];
          const tile = tiles?.[area.y]?.[area.x];
          conditionMet = tile?.status === 'revealed';
          break;
        }
      }

      if (conditionMet) {
        this.discoverHiddenArea(area);
      }
    }
  }

  /** 境界转数字 */
  private getRealmNumber(): number {
    const realmMap: Record<string, number> = {
      '练气': 1, '筑基': 2, '金丹': 3, '元婴': 4, '化神': 5, '渡劫': 6, '无限': 7,
    };
    return realmMap[this.state.realm.realm] ?? 1;
  }

  /**
   * 发现隐藏区域（发放奖励）
   */
  private discoverHiddenArea(area: HiddenArea): void {
    if (area.discovered) return;
    area.discovered = true;

    // 使用确定性种子发放奖励（存档可重现）
    const rng = this.getDeterministicRng(area.planetId, area.x, area.y, 'hidden_reward');
    for (const [itemId, range] of Object.entries(area.rewards)) {
      const amount = range.min + Math.floor(rng.next() * (range.max - range.min + 1));
      this.addToInventory(itemId, amount);
    }

    // 更新统计
    this.state.stats_log.hiddenAreasFound += 1;

    this.version++;
    this.events.emit('map:hiddenAreaDiscovered', {
      planetId: area.planetId,
      hiddenAreaId: area.id,
      name: area.name,
      rewards: area.rewards,
    });

    // 日志
    this.events.emit('log:info', `🔍 发现隐藏区域【${area.name}】：${area.description}`);
  }

  /**
   * 打开宝箱（需要相邻位置）
   */
  openChest(planetId: PlanetId, x: number, y: number): {
    success: boolean;
    message: string;
    rewards?: Record<string, number>;
  } {
    const key = `${planetId}:${x}:${y}`;
    const chest = this.chests[key];
    if (!chest) return { success: false, message: '该位置没有宝箱' };
    if (chest.opened) return { success: false, message: '宝箱已经开启' };

    // 检查是否相邻
    const pos = this.playerPositions[planetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dx = Math.abs(x - pos.x);
    const dy = Math.abs(y - pos.y);
    if (dx + dy > 1) {
      return { success: false, message: '需要相邻格子才能开启宝箱' };
    }

    // 根据品质生成奖励（确定性种子，存档可重现）
    const rng = this.getDeterministicRng(planetId, x, y, 'chest_reward');
    const rewardMultiplier: Record<string, number> = { common: 1, rare: 2, legendary: 4 };
    const mul = rewardMultiplier[chest.quality] ?? 1;

    const rewards: Record<string, number> = {};
    // 基础星币奖励
    rewards['starCoins'] = Math.floor((500 + rng.next() * 2000) * mul);
    // 材料奖励
    if (rng.next() < 0.6) {
      const materials = ['iron_ore', 'copper_ore', 'spirit_liquid', 'herb', 'wood_crystal'];
      const mat = materials[Math.floor(rng.next() * materials.length)]!;
      rewards[mat] = Math.floor((3 + rng.next() * 10) * mul);
    }
    // 灵石
    if (chest.quality === 'rare' || chest.quality === 'legendary') {
      rewards['spiritStones'] = Math.floor((1 + rng.next() * 3) * mul);
    }
    // 功法残页
    if (chest.quality === 'legendary') {
      rewards['skill_fragment'] = 1 + Math.floor(rng.next() * 2);
    }

    // 发放奖励
    for (const [itemId, amount] of Object.entries(rewards)) {
      this.addToInventory(itemId, amount);
    }

    chest.opened = true;
    this.state.stats_log.chestsOpened += 1;

    this.version++;
    this.events.emit('map:chestOpened', { planetId, x, y, quality: chest.quality, rewards });
    this.events.emit('log:info', `📦 打开${chest.quality === 'legendary' ? '传说' : chest.quality === 'rare' ? '稀有' : '普通'}宝箱！`);

    return { success: true, message: '宝箱已开启', rewards };
  }

  /**
   * 发现远古遗迹（需要探索到遗迹所在位置）
   */
  discoverAncientRuin(ruinId: string): {
    success: boolean;
    message: string;
    rewards?: Record<string, number>;
  } {
    const ruin = this.ancientRuins[ruinId];
    if (!ruin) return { success: false, message: '遗迹不存在' };
    if (ruin.discovered) return { success: false, message: '遗迹已经发现' };

    // 检查玩家是否到达遗迹位置（5格范围内）
    const pos = this.playerPositions[ruin.planetId as PlanetId];
    if (!pos) return { success: false, message: '玩家位置未初始化' };

    const dist = Math.abs(pos.x - ruin.x) + Math.abs(pos.y - ruin.y);
    if (dist > 5) {
      return { success: false, message: '需要靠近遗迹才能发现（距离5格内）' };
    }

    ruin.discovered = true;

    // 发放奖励（确定性种子，存档可重现）
    const rng = this.getDeterministicRng(ruin.planetId as PlanetId, ruin.x, ruin.y, 'ruin_reward');
    const rewards: Record<string, number> = {};
    for (const [itemId, range] of Object.entries(ruin.rewards)) {
      const amount = range.min + Math.floor(rng.next() * (range.max - range.min + 1));
      rewards[itemId] = amount;
      this.addToInventory(itemId, amount);
    }

    this.state.stats_log.ancientRuinsFound += 1;

    this.version++;
    this.events.emit('map:ancientRuinDiscovered', { ruinId, planetId: ruin.planetId, rewards });
    this.events.emit('log:info', `🏛 发现远古遗迹【${ruin.name}】：${ruin.description}`);

    return { success: true, message: `发现远古遗迹：${ruin.name}`, rewards };
  }

  /**
   * 手动触发隐藏区域检查（外部调用，如Boss击败后）
   */
  notifyBossDefeated(planetId: PlanetId): void {
    // 记录Boss击败状态
    this.nestDefeatCounts[planetId + '__boss'] = (this.nestDefeatCounts[planetId + '__boss'] ?? 0) + 1;
    this.checkHiddenAreaUnlock(planetId, 'boss_defeated');
  }

  /**
   * 获取星球所有隐藏区域
   */
  getHiddenAreas(planetId: PlanetId): HiddenArea[] {
    return this.hiddenAreas[planetId] ?? [];
  }

  /**
   * 获取星球所有宝箱
   */
  getChests(planetId: PlanetId): TreasureChest[] {
    return Object.values(this.chests).filter(c => c.planetId === planetId);
  }

  /**
   * 获取所有远古遗迹
   */
  getAncientRuins(): AncientRuin[] {
    return Object.values(this.ancientRuins);
  }

  /**
   * 获取远古遗迹详情
   */
  getAncientRuin(ruinId: string): AncientRuin | null {
    return this.ancientRuins[ruinId] ?? null;
  }

  /**
   * 检查指定坐标是否有未开启宝箱
   */
  hasUnopenedChest(planetId: PlanetId, x: number, y: number): boolean {
    const key = `${planetId}:${x}:${y}`;
    const chest = this.chests[key];
    return chest !== undefined && !chest.opened;
  }

  /**
   * 检查远古遗迹是否可发现（玩家在遗迹5格范围内）
   */
  canDiscoverAncientRuin(ruinId: string): {
    allowed: boolean;
    reason?: string;
    ruinName?: string;
  } {
    const ruin = this.ancientRuins[ruinId];
    if (!ruin) return { allowed: false, reason: '遗迹不存在' };
    if (ruin.discovered) return { allowed: false, reason: '遗迹已经发现', ruinName: ruin.name };

    const pos = this.playerPositions[ruin.planetId as PlanetId];
    if (!pos) return { allowed: false, reason: '玩家位置未初始化' };

    const dist = Math.abs(pos.x - ruin.x) + Math.abs(pos.y - ruin.y);
    if (dist > 5) {
      return { allowed: false, reason: `距离遗迹还有 ${dist - 5} 格`, ruinName: ruin.name };
    }

    return { allowed: true, ruinName: ruin.name };
  }

  /**
   * 重置星球地图（新周目/新循环时调用）
   *
   * 清理地图、玩家位置、建筑、隐藏区域、宝箱、远古遗迹及巢穴计数。
   * 注意：调用方应在重置后重新调用 generateMap() 生成新地图。
   */
  resetMap(planetId: string): void {
    delete this.maps[planetId];
    delete this.playerPositions[planetId];
    this.unlockedTeleports[planetId] = new Set(['0,0']);

    // 清理该星球的所有建筑
    for (const key of Object.keys(this.buildings)) {
      if (this.buildings[key]?.planetId === planetId) {
        delete this.buildings[key];
      }
    }

    // 清理该星球的隐藏区域
    delete this.hiddenAreas[planetId];

    // 清理该星球的宝箱
    for (const key of Object.keys(this.chests)) {
      if (this.chests[key]?.planetId === planetId) {
        delete this.chests[key];
      }
    }

    // 清理该星球的远古遗迹
    for (const key of Object.keys(this.ancientRuins)) {
      if (this.ancientRuins[key]?.planetId === planetId) {
        delete this.ancientRuins[key];
      }
    }

    // 清理巢穴清剿计数
    delete this.nestDefeatCounts[planetId];
    delete this.nestDefeatCounts[planetId + '__boss'];

    this.version++;
  }

  /**
   * 添加到背包
   */
  private addToInventory(itemId: string, amount: number): void {
    // 安全整数检查：防止大数值累加超出 JS 精度范围
    if (!Number.isSafeInteger(amount)) {
      console.warn(`[MapSystem] addToInventory: amount ${amount} is not a safe integer, clamping`);
      amount = Number.isFinite(amount) ? Math.min(Math.max(amount, 0), Number.MAX_SAFE_INTEGER) : 0;
    }
    if (amount <= 0) return;

    const item = this.state.inventory.items[itemId];
    if (item) {
      const newQty = item.quantity + amount;
      const cap = item.maxStack > 0 ? item.maxStack : Infinity;
      item.quantity = Math.min(newQty, cap);
      // 安全屏障：确保数量在整数范围内
      if (!Number.isSafeInteger(item.quantity)) {
        console.warn(`[MapSystem] addToInventory: ${itemId} quantity overflow, clamping to MAX_SAFE_INTEGER`);
        item.quantity = Number.MAX_SAFE_INTEGER;
      }
    } else {
      this.state.inventory.items[itemId] = {
        id: itemId,
        name: getItemName(itemId),
        type: 'resource',
        quantity: amount,
        maxStack: 0, // 0 = 无上限
      };
    }
  }

  beforeSave(): void {
    this.syncResearchStationState();
    // 序列化建筑数据到 state，确保存档不丢失
    this.state._buildings = JSON.parse(JSON.stringify(this.buildings)) as Record<string, unknown>;
    this.state._maps = JSON.parse(JSON.stringify(this.maps)) as Record<string, unknown[][]>;
    this.state._playerPositions = { ...this.playerPositions };
    this.state._unlockedTeleports = {};
    for (const [k, v] of Object.entries(this.unlockedTeleports)) {
      this.state._unlockedTeleports[k] = [...v];
    }
    this.state._actionPoints = this.actionPoints;
    this.state._lastAutoProductionAt = this.lastAutoProductionAt;
    this.state._lastWeatherDamageAt = this.lastWeatherDamageAt;
    this.state._lastAutoRepairAt = this.lastAutoRepairAt;
    this.state._totalBuildsCompleted = this.totalBuildsCompleted;
    // 序列化隐藏区域、宝箱、远古遗迹（非JSON-safe数据需要在afterLoad重新构造）
    this.state._hiddenAreas = JSON.parse(JSON.stringify(this.hiddenAreas)) as Record<string, unknown[]>;
    this.state._chests = JSON.parse(JSON.stringify(this.chests)) as Record<string, unknown>;
    this.state._ancientRuins = JSON.parse(JSON.stringify(this.ancientRuins)) as Record<string, unknown>;
    this.state._nestDefeatCounts = { ...this.nestDefeatCounts };
  }

  afterLoad(): void {
    // 优先从 state._buildings 恢复建筑数据（完整持久化）
    const savedBuildings = this.state._buildings as Record<string, Building> | undefined;
    if (savedBuildings && Object.keys(savedBuildings).length > 0) {
      this.buildings = savedBuildings;
    }

    // 恢复地图数据
    const savedMaps = this.state._maps as Record<string, MapTile[][]> | undefined;
    if (savedMaps && Object.keys(savedMaps).length > 0) {
      this.maps = savedMaps;
    }

    // 恢复玩家位置
    const savedPositions = this.state._playerPositions;
    if (savedPositions) {
      this.playerPositions = savedPositions;
    }

    // 恢复传送点解锁状态
    const savedTeleports = this.state._unlockedTeleports;
    if (savedTeleports) {
      this.unlockedTeleports = {};
      for (const [k, v] of Object.entries(savedTeleports)) {
        this.unlockedTeleports[k] = new Set(v);
      }
    }

    // 恢复行动力
    const savedAp = this.state._actionPoints;
    if (savedAp !== undefined) {
      this.actionPoints = savedAp;
    }

    // 恢复上次生产时间
    const savedProdAt = this.state._lastAutoProductionAt;
    if (savedProdAt !== undefined) {
      this.lastAutoProductionAt = savedProdAt;
    }

    // 恢复上次天气损伤结算时间
    const savedWeatherAt = this.state._lastWeatherDamageAt;
    if (savedWeatherAt !== undefined) {
      this.lastWeatherDamageAt = savedWeatherAt;
    }

    const savedRepairAt = this.state._lastAutoRepairAt;
    if (savedRepairAt !== undefined) {
      this.lastAutoRepairAt = savedRepairAt;
    }

    // 恢复建造总数
    const savedBuilds = this.state._totalBuildsCompleted;
    if (savedBuilds !== undefined) {
      this.totalBuildsCompleted = savedBuilds;
    }

    // 恢复隐藏区域
    const savedHidden = this.state._hiddenAreas as Record<string, HiddenArea[]> | undefined;
    if (savedHidden) {
      this.hiddenAreas = savedHidden;
    }

    // 恢复宝箱
    const savedChests = this.state._chests as Record<string, TreasureChest> | undefined;
    if (savedChests) {
      this.chests = savedChests;
    } else {
      this.chests = {};
    }

    // 恢复远古遗迹
    const savedRuins = this.state._ancientRuins as Record<string, AncientRuin> | undefined;
    if (savedRuins) {
      this.ancientRuins = savedRuins;
    } else {
      this.ancientRuins = {};
    }

    // 恢复巢穴清剿计数
    const savedNestCounts = this.state._nestDefeatCounts;
    if (savedNestCounts) {
      this.nestDefeatCounts = savedNestCounts;
    }

    // 重新生成地图（如果不存在）
    for (const planetId of Object.keys(this.mapConfigs)) {
      if (!this.maps[planetId]) {
        this.generateMap(planetId as PlanetId);
      }
    }

    // 从 tile.buildingId 迁移建筑数据（兼容旧存档）
    for (const [planetId, tiles] of Object.entries(this.maps)) {
      if (!tiles) continue;
      for (const row of tiles) {
        for (const tile of row) {
          if (tile.buildingId && tile.originalResourceId && tile.resourceId === tile.buildingId) {
            tile.resourceId = tile.originalResourceId;
            tile.resourceAmount = tile.originalResourceAmount;
          }

          this.migrateMineReserveScale(tile);

          if (tile.type === 'farm' && !tile.buildingId && !tile.wildResourceId && tile.resourceId) {
            tile.wildResourceId = tile.resourceId;
            tile.wildHarvestsRemaining = FARM_DEFAULT_WILD_HARVESTS;
            tile.resourceId = undefined;
            tile.resourceAmount = undefined;
            tile.maxResourceAmount = undefined;
          }

          if (tile.buildingId && !this.buildings[`${planetId}:${tile.x}:${tile.y}`]) {
            const bType = tile.buildingId as BuildingType;
            const cfg = BUILDING_CONFIGS[bType];
            this.buildings[`${planetId}:${tile.x}:${tile.y}`] = {
              id: `${planetId}:${tile.x}:${tile.y}`,
              type: bType,
              x: tile.x, y: tile.y,
              level: 1,
              planetId: planetId as PlanetId,
              hp: cfg.maxHp,
              maxHp: cfg.maxHp,
              storedResources: {},
              productionProgress: {},
              lastProducedAt: Date.now(),
              paused: false,
              autoCollect: false,
              ...(bType === 'farm_building' ? { nutrition: 100 } : {}),
            };
          }
        }
      }
    }

    // 兼容旧存档：为缺少新字段的建筑补充默认值
    for (const building of Object.values(this.buildings)) {
      if (building.paused === undefined) building.paused = false;
      if (building.autoCollect === undefined) building.autoCollect = false;
      if (!building.productionProgress) building.productionProgress = {};
      if (building.type === 'farm_building' && building.nutrition === undefined) building.nutrition = 100;
    }

    // 如果没有恢复到生产时间，使用当前时间
    if (savedProdAt === undefined) {
      this.lastAutoProductionAt = Date.now();
    }
    if (savedRepairAt === undefined) {
      this.lastAutoRepairAt = Date.now();
    }
    this.syncResearchStationState();
    this.version++;
  }
  reset(): void {
    this.maps = {};
    this.playerPositions = {};
    this.buildings = {};
    this.unlockedTeleports = {};
    this.actionPoints = ACTION_POINTS_CONFIG.maxPoints;
    this.lastAutoProductionAt = Date.now();
    this.lastAutoRepairAt = Date.now();
    this.syncResearchStationState();
    this.version++;
  }
}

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

// ==================== 种子随机 ====================

/**
 * 简易 LCG 种子随机数生成器（可序列化，确定性）
 * 用于地图生成，确保同一种子产出相同地图。
 */
export class SeededRandom {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed & 0x7fffffff;
  }

  /** 返回 [0, 1) */
  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  /** 返回 [min, max) 整数 */
  nextInt(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min));
  }

  /** 获取当前种子（用于存档调试） */
  getSeed(): number {
    return this.seed;
  }
}

/** 简单哈希：字符串 → 正整数种子（避免 0） */
export function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & 0xffffffff;
  }
  return Math.abs(hash) || 1;
}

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
  | 'defense_tower'   // 防御塔（空地）
  | 'teleport_pad'    // 传送阵（空地）
  | 'warehouse'       // 仓库（空地，扩大暂存容量）
  | 'watchtower';     // 瞭望塔（空地，扩大视野范围）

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
  /** 上次生产时间 */
  lastProducedAt: number;
  /** 是否因缺少原料而暂停 */
  paused: boolean;
  /** 是否自动转移产品到背包（无需手动收取） */
  autoCollect: boolean;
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
const BUILDING_CONFIGS: Record<BuildingType, BuildingConfig> = {
  miner: {
    name: '矿机',
    cost: { iron_ore: 15, copper_ore: 10 },
    desc: '自动采集附近矿脉资源',
    maxHp: 300,
    productionPerMin: { iron_ore: 2, copper_ore: 1 },
    consumePerMin: {},
  },
  farm_building: {
    name: '灵田设施',
    cost: { wood_crystal: 10, spirit_liquid: 5 },
    desc: '自动种植和收获灵草',
    maxHp: 300,
    productionPerMin: { herb: 2, spirit_liquid: 1 },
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
  defense_tower: {
    name: '防御塔',
    cost: { iron_ore: 20, alloy_ingot: 5 },
    desc: '保护周围3x3区域，攻击靠近的怪物',
    maxHp: 500,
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

/** 暂存资源上限（每种资源） */
const MAX_STORED_PER_RESOURCE = 200;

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
  origin:    [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'star_dust', weight: 20, min: 8, max: 15 }],
  xuantie:   [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'refined_iron', weight: 20, min: 8, max: 15 }],
  lingzhi:   [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'spore', weight: 20, min: 8, max: 15 }],
  youming:   [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'soul_stone', weight: 20, min: 6, max: 12 }],
  tianjing:  [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'sky_crystal', weight: 15, min: 5, max: 10 }, { id: 'thunder_marrow', weight: 5, min: 3, max: 6 }],
  hundun:    [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'chaos_stone', weight: 20, min: 5, max: 10 }],
  huoshan:   [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'fire_crystal', weight: 20, min: 6, max: 12 }],
  bingfeng:  [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'ice_stone', weight: 20, min: 6, max: 12 }],
  fukong:    [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'wind_stone', weight: 20, min: 5, max: 10 }],
  shenyuan:  [{ id: 'iron_ore', weight: 50, min: 15, max: 30 }, { id: 'copper_ore', weight: 30, min: 10, max: 20 }, { id: 'abyss_stone', weight: 20, min: 4, max: 8 }],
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

  /** 已解锁传送点 */
  private unlockedTeleports: Record<string, Set<string>> = {};

  /** 数据版本号（Vue响应式用） */
  public version = 0;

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
      const { planetId, type } = data as { planetId: PlanetId; type: string };
      const buildings = this.getBuildingsOnPlanet(planetId);
      const damageMultiplier = type === 'boss' ? 3 : type === 'elite' ? 2 : 1;

      for (const building of buildings) {
        // 防御塔保护：检查是否有防御塔保护此建筑
        const protection = this.getProtectionBonus(building);
        const baseDamage = 20 * damageMultiplier;
        const finalDamage = Math.floor(baseDamage / protection);
        this.damageBuilding(planetId, building.x, building.y, finalDamage);
      }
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
  }

  /**
   * 获取防御塔对建筑的保护加成
   *
   * 防御塔保护范围：曼哈顿距离2格内的建筑
   * 每个防御塔减免25%伤害（最高75%）
   *
   * @returns 保护倍率（1.0 = 无保护，2.0 = 减免50%伤害）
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

  update(_dt: number): void {
    const now = Date.now();

    // 恢复行动力
    const elapsed = (now - this.lastActionRegen) / 60000;
    if (elapsed >= 1) {
      const regen = Math.floor(elapsed);
      const newAp = Math.min(ACTION_POINTS_CONFIG.maxPoints, this.actionPoints + regen);
      if (newAp !== this.actionPoints) {
        this.actionPoints = newAp;
        this.version++;
      }
      this.lastActionRegen = now;
    }

    // 资源再生：冷却结束的矿脉/灵田恢复资源量
    for (const tiles of Object.values(this.maps)) {
      if (!tiles) continue;
      for (const row of tiles) {
        for (const tile of row) {
          if (tile.cooldownEndsAt && now >= tile.cooldownEndsAt &&
              (tile.type === 'mine' || tile.type === 'farm') &&
              tile.maxResourceAmount && tile.maxResourceAmount > 0) {
            tile.resourceAmount = tile.maxResourceAmount;
            tile.cooldownEndsAt = undefined;
            this.version++;
          }
        }
      }
    }

    // 自动生产结算（每分钟）
    const prodElapsed = (now - this.lastAutoProductionAt) / 60000;
    if (prodElapsed >= 1) {
      this.processAutoProduction(Math.floor(prodElapsed));
      this.lastAutoProductionAt = now;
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

    // 过滤掉会被 generateMap 覆盖的类型，避免浪费概率质量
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
              tile.resourceId = res.id;
              tile.resourceAmount = res.amount;
              tile.maxResourceAmount = res.amount;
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
   * 揭示区域（视野）
   */
  private revealArea(planetId: PlanetId, centerX: number, centerY: number): void {
    const tiles = this.maps[planetId];
    if (!tiles) return;

    const visionRange = VISION_CONFIG[this.state.realm.realm] ?? 1;
    const config = this.mapConfigs[planetId];
    if (!config) return;

    for (let dy = -visionRange; dy <= visionRange; dy++) {
      for (let dx = -visionRange; dx <= visionRange; dx++) {
        const x = centerX + dx;
        const y = centerY + dy;

        if (x >= 0 && x < config.width && y >= 0 && y < config.height && tiles[y]?.[x]) {
          tiles[y]![x]!.status = 'revealed';
        }
      }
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
        const amount = tile.resourceAmount ?? 50;
        tile.resourceAmount = Math.max(0, (tile.resourceAmount ?? 0) - amount);
        tile.cooldownEndsAt = Date.now() + 30 * 60 * 1000; // 30分钟冷却

        // 添加到背包
        const itemId = tile.resourceId ?? 'iron_ore';
        this.addToInventory(itemId, amount);

        this.version++;
        this.events.emit('map:collected', { planetId, x, y, type: 'mine', itemId, amount });

        return { success: true, message: `采集 ${amount} 个矿石`, rewards: { [itemId]: amount } };
      }

      case 'farm': {
        const amount = tile.resourceAmount ?? 30;
        tile.resourceAmount = Math.max(0, (tile.resourceAmount ?? 0) - amount);
        tile.cooldownEndsAt = Date.now() + 15 * 60 * 1000; // 15分钟冷却

        const itemId = tile.resourceId ?? 'herb';
        this.addToInventory(itemId, amount);

        this.version++;
        this.events.emit('map:collected', { planetId, x, y, type: 'farm', itemId, amount });

        return { success: true, message: `采集 ${amount} 个灵草`, rewards: { [itemId]: amount } };
      }

      case 'nest': {
        // 战斗判定（简化版）
        const monsterPower = 1000 + this.state.realm.level * 200;
        const playerPower = this.state.stats.attack * 10 + this.state.stats.defense * 5 + this.state.stats.hp;

        if (playerPower >= monsterPower * 0.5) {
          // 胜利
          const drops: Record<string, number> = {
            starCoins: 500 + this.state.realm.level * 100,
            enhancementStone: 2 + Math.floor(Math.random() * 3),
          };

          for (const [id, amount] of Object.entries(drops)) {
            this.addToInventory(id, amount);
          }

          tile.cooldownEndsAt = Date.now() + 2 * 60 * 60 * 1000; // 2小时刷新

          this.version++;
          this.events.emit('map:nestDefeated', { planetId, x, y, drops });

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
  buildStructure(planetId: PlanetId, x: number, y: number, buildingType: BuildingType = 'miner'): {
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
    if (tile.type !== 'empty' && tile.type !== 'mine' && tile.type !== 'farm') {
      return { success: false, message: '该位置无法建造' };
    }

    if (tile.buildingId) {
      return { success: false, message: '该位置已有建筑' };
    }

    const config = BUILDING_CONFIGS[buildingType];

    // 检查材料
    for (const [matId, needed] of Object.entries(config.cost)) {
      const item = this.state.inventory.items[matId];
      if (!item || item.quantity < needed) {
        return { success: false, message: `材料不足（缺少 ${matId} ×${needed}）` };
      }
    }

    // 消耗材料
    for (const [matId, needed] of Object.entries(config.cost)) {
      this.state.inventory.items[matId]!.quantity -= needed;
    }

    // 保存原始格子信息（拆除时恢复用）
    tile.originalType = tile.type;
    tile.originalResourceId = tile.resourceId;
    tile.originalResourceAmount = tile.resourceAmount;

    // 建造
    tile.buildingId = buildingType;
    tile.resourceId = buildingType;

    // 创建建筑数据
    const buildingKey = `${planetId}:${x}:${y}`;
    this.buildings[buildingKey] = {
      id: buildingKey,
      type: buildingType,
      x, y,
      level: 1,
      planetId,
      hp: config.maxHp,
      maxHp: config.maxHp,
      storedResources: {},
      lastProducedAt: Date.now(),
      paused: false,
      autoCollect: false,
    };

    this.version++;
    this.events.emit('map:built', { planetId, x, y, buildingId: buildingType });

    return { success: true, message: `建造${config.name}成功` };
  }

  /**
   * 拆除建筑（返还50%建造成本）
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
    tile.resourceId = tile.originalResourceId;
    tile.resourceAmount = tile.originalResourceAmount;
    // 清除保存的原始信息
    tile.originalType = undefined;
    tile.originalResourceId = undefined;
    tile.originalResourceAmount = undefined;
    delete this.buildings[buildingKey];

    this.version++;
    this.events.emit('map:demolished', { planetId, x, y, refunded });

    return { success: true, message: `拆除${config.name}成功`, refunded };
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
    this.events.emit('map:repaired', { planetId, x, y });

    return { success: true, message: `${config.name}修复完成` };
  }

  /**
   * 对建筑造成伤害
   */
  damageBuilding(planetId: PlanetId, x: number, y: number, damage: number): void {
    const buildingKey = `${planetId}:${x}:${y}`;
    const building = this.buildings[buildingKey];
    if (!building) return;

    building.hp = Math.max(0, building.hp - damage);
    this.version++;

    if (building.hp <= 0) {
      // 建筑被摧毁：清理建筑数据，恢复原始格子类型
      const tiles = this.maps[planetId];
      const tile = tiles?.[y]?.[x];
      if (tile) {
        tile.buildingId = undefined;
        tile.type = tile.originalType ?? 'empty';
        tile.resourceId = tile.originalResourceId;
        tile.resourceAmount = tile.originalResourceAmount;
        tile.originalType = undefined;
        tile.originalResourceId = undefined;
        tile.originalResourceAmount = undefined;
      }
      delete this.buildings[buildingKey];
      this.events.emit('map:buildingDestroyed', { planetId, x, y });
    }
  }

  /**
   * 处理自动生产（每分钟调用）
   *
   * 流程：检查原料 → 消耗原料 → 计算产出（含HP效率+相邻加成）→ 暂存或自动转移
   * 无原料时建筑暂停，不再产出。
   */
  private processAutoProduction(minutes: number): void {
    for (const [, building] of Object.entries(this.buildings)) {
      if (building.hp <= 0) continue; // 损坏建筑不生产

      const config = BUILDING_CONFIGS[building.type];
      if (!config || Object.keys(config.productionPerMin).length === 0) continue;

      // 检查并消耗原料
      const hasConsumption = Object.keys(config.consumePerMin).length > 0;
      if (hasConsumption) {
        const canConsume = this.canConsumeMaterials(building, config, minutes);
        if (!canConsume) {
          building.paused = true;
          continue; // 原料不足，暂停
        }
        // 消耗原料（按最大可消耗分钟数）
        this.consumeMaterials(building, config, minutes);
      }
      building.paused = false;

      // HP 效率系数：HP 低于 50% 时线性衰减
      const hpRatio = building.hp / building.maxHp;
      const hpEfficiency = hpRatio >= 0.5 ? 1.0 : hpRatio * 2; // 50%HP=100%效率, 25%HP=50%效率

      // 相邻加成倍率
      const adjacencyMultiplier = this.getAdjacencyMultiplier(building);

      // 产出
      for (const [itemId, perMin] of Object.entries(config.productionPerMin)) {
        // 实际可用分钟数受暂存容量限制
        const currentStored = building.storedResources[itemId] ?? 0;
        const remainingCap = MAX_STORED_PER_RESOURCE - currentStored;
        if (remainingCap <= 0) continue; // 暂存已满

        const rawProduced = perMin * minutes * hpEfficiency * adjacencyMultiplier;
        const produced = Math.min(Math.floor(rawProduced), remainingCap);

        if (produced > 0) {
          if (building.autoCollect) {
            // 自动转移：直接入背包
            this.addToInventory(itemId, produced);
          } else {
            // 暂存在建筑内
            building.storedResources[itemId] = currentStored + produced;
          }
        }
      }

      building.lastProducedAt = Date.now();
    }
  }

  /**
   * 检查建筑是否有足够原料供指定分钟数的生产
   */
  private canConsumeMaterials(_building: Building, config: BuildingConfig, minutes: number): boolean {
    for (const [matId, perMin] of Object.entries(config.consumePerMin)) {
      const needed = perMin * minutes;
      const available = this.state.inventory.items[matId]?.quantity ?? 0;
      if (available < needed) return false;
    }
    return true;
  }

  /**
   * 从背包消耗建筑原料
   */
  private consumeMaterials(_building: Building, config: BuildingConfig, minutes: number): void {
    for (const [matId, perMin] of Object.entries(config.consumePerMin)) {
      const needed = perMin * minutes;
      const item = this.state.inventory.items[matId];
      if (item) {
        item.quantity = Math.max(0, item.quantity - needed);
      }
    }
  }

  /**
   * 获取建筑相邻加成倍率
   */
  getAdjacencyMultiplier(building: Building): number {
    let multiplier = 1.0;
    const neighbors = this.getNeighborBuildings(building.planetId, building.x, building.y);

    for (const neighbor of neighbors) {
      for (const rule of ADJACENCY_RULES) {
        const [a, b] = rule.pair;
        if (
          (building.type === a && neighbor.type === b) ||
          (building.type === b && neighbor.type === a)
        ) {
          multiplier *= rule.productionMultiplier;
        }
      }
    }

    return multiplier;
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
    return this.buildings[`${planetId}:${x}:${y}`] ?? null;
  }

  /**
   * 获取星球所有建筑
   */
  getBuildingsOnPlanet(planetId: PlanetId): Building[] {
    return Object.values(this.buildings).filter(b => b.planetId === planetId);
  }

  /**
   * 获取建筑配置信息
   */
  getBuildingConfig(buildingType: BuildingType): BuildingConfig | null {
    return BUILDING_CONFIGS[buildingType] ?? null;
  }

  /**
   * 获取所有建筑配置（UI用）
   */
  getAllBuildingConfigs(): Record<BuildingType, BuildingConfig> {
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
      regenRate: ACTION_POINTS_CONFIG.regenRate,
    };
  }

  /**
   * 获取视野范围
   */
  getVisionRange(): number {
    return VISION_CONFIG[this.state.realm.realm] ?? 1;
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

  /**
   * 重置地图（新周目）
   */
  resetMap(planetId: PlanetId): void {
    delete this.maps[planetId];
    delete this.playerPositions[planetId];
    this.unlockedTeleports[planetId] = new Set(['0,0']);
    this.version++;
  }

  /**
   * 添加到背包
   */
  private addToInventory(itemId: string, amount: number): void {
    const item = this.state.inventory.items[itemId];
    if (item) {
      const cap = item.maxStack > 0 ? item.maxStack : Infinity;
      item.quantity = Math.min(item.quantity + amount, cap);
    } else {
      this.state.inventory.items[itemId] = {
        id: itemId,
        name: itemId,
        type: 'resource',
        quantity: amount,
        maxStack: 0, // 0 = 无上限
      };
    }
  }

  beforeSave(): void {
    // 序列化建筑数据到 state，确保存档不丢失
    (this.state as any)._buildings = JSON.parse(JSON.stringify(this.buildings));
    (this.state as any)._maps = JSON.parse(JSON.stringify(this.maps));
    (this.state as any)._playerPositions = { ...this.playerPositions };
    (this.state as any)._unlockedTeleports = {};
    for (const [k, v] of Object.entries(this.unlockedTeleports)) {
      (this.state as any)._unlockedTeleports[k] = [...v];
    }
    (this.state as any)._actionPoints = this.actionPoints;
    (this.state as any)._lastAutoProductionAt = this.lastAutoProductionAt;
  }

  afterLoad(): void {
    // 优先从 state._buildings 恢复建筑数据（完整持久化）
    const savedBuildings = (this.state as any)._buildings as Record<string, Building> | undefined;
    if (savedBuildings && Object.keys(savedBuildings).length > 0) {
      this.buildings = savedBuildings;
    }

    // 恢复地图数据
    const savedMaps = (this.state as any)._maps as Record<string, MapTile[][]> | undefined;
    if (savedMaps && Object.keys(savedMaps).length > 0) {
      this.maps = savedMaps;
    }

    // 恢复玩家位置
    const savedPositions = (this.state as any)._playerPositions as Record<string, { x: number; y: number }> | undefined;
    if (savedPositions) {
      this.playerPositions = savedPositions;
    }

    // 恢复传送点解锁状态
    const savedTeleports = (this.state as any)._unlockedTeleports as Record<string, string[]> | undefined;
    if (savedTeleports) {
      this.unlockedTeleports = {};
      for (const [k, v] of Object.entries(savedTeleports)) {
        this.unlockedTeleports[k] = new Set(v);
      }
    }

    // 恢复行动力
    const savedAp = (this.state as any)._actionPoints as number | undefined;
    if (savedAp !== undefined) {
      this.actionPoints = savedAp;
    }

    // 恢复上次生产时间
    const savedProdAt = (this.state as any)._lastAutoProductionAt as number | undefined;
    if (savedProdAt !== undefined) {
      this.lastAutoProductionAt = savedProdAt;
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
              lastProducedAt: Date.now(),
              paused: false,
              autoCollect: false,
            };
          }
        }
      }
    }

    // 兼容旧存档：为缺少新字段的建筑补充默认值
    for (const building of Object.values(this.buildings)) {
      if (building.paused === undefined) building.paused = false;
      if (building.autoCollect === undefined) building.autoCollect = false;
    }

    // 如果没有恢复到生产时间，使用当前时间
    if (savedProdAt === undefined) {
      this.lastAutoProductionAt = Date.now();
    }
    this.version++;
  }
  reset(): void {
    this.maps = {};
    this.playerPositions = {};
    this.buildings = {};
    this.unlockedTeleports = {};
    this.actionPoints = ACTION_POINTS_CONFIG.maxPoints;
    this.lastAutoProductionAt = Date.now();
    this.version++;
  }
}

/**
 * 星渊仙途 - 随机星球生成系统
 *
 * 职责：
 * - 模板组合算法生成随机星球
 * - 自动探索（每2-4小时发现一个）
 * - 主动探索（消耗探索点）
 * - 事件触发（击败Boss/完成任务）
 *
 * 设计参考：10-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import type { MapSystem } from './MapSystem';
import { SeededRandom, hashCode } from '../utils/SeededRandom';

/** 已发现星球上限 */
const MAX_DISCOVERED_PLANETS = 20;

/** 探索进度里程碑 */
const EXPLORE_MILESTONES = [
  { progress: 100, titleId: 'explorer_100', titleName: '探索者', icon: '🔍' },
  { progress: 500, titleId: 'explorer_500', titleName: '资深探索者', icon: '🌟' },
  { progress: 1000, titleId: 'explorer_1000', titleName: '传奇探索者', icon: '👑' },
];

/** 探索进度来源倍率 */
const EXPLORE_PROGRESS = {
  /** 发现星球 */
  PLANET_DISCOVERY: 10,
  /** 采集资源 */
  GATHER_RESOURCE: 1,
  /** 击败怪物 */
  MONSTER_KILL: 5,
  /** 击败Boss */
  BOSS_KILL: 50,
} as const;

/** 地形模板 */
interface TerrainTemplate {
  id: string;
  name: string;
  mineRate: number;
  farmRate: number;
  nestRate: number;
  obstacleRate: number;
}

/** 资源模板 */
interface ResourceTemplate {
  id: string;
  name: string;
  minerals: string[];
  herbs: string[];
  special: string;
}

/** 怪物模板 */
interface MonsterTemplate {
  id: string;
  name: string;
  levelRange: [number, number];
  hpMul: number;
  atkMul: number;
}

/** 随机星球数据 */
export interface RandomPlanet {
  id: string;
  name: string;
  terrain: TerrainTemplate;
  resources: ResourceTemplate;
  monsters: MonsterTemplate[];
  discoveredAt: number;
  explored: boolean;
  width: number;
  height: number;
  /** 生成种子，确保同一种子产出相同星球 */
  seed: number;
  /** 星球品质（普通/稀有/史诗/传说） */
  quality: PlanetQuality;
  /** 是否有Boss */
  hasBoss: boolean;
}

/** 可序列化的星球快照（用于持久化） */
interface PlanetSnapshot {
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
}

/** 地形模板池 */
const TERRAIN_TEMPLATES: TerrainTemplate[] = [
  { id: 'plains', name: '平原', mineRate: 0.15, farmRate: 0.20, nestRate: 0.08, obstacleRate: 0.10 },
  { id: 'mountain', name: '山脉', mineRate: 0.35, farmRate: 0.05, nestRate: 0.10, obstacleRate: 0.20 },
  { id: 'forest', name: '森林', mineRate: 0.10, farmRate: 0.30, nestRate: 0.12, obstacleRate: 0.08 },
  { id: 'swamp', name: '沼泽', mineRate: 0.08, farmRate: 0.15, nestRate: 0.20, obstacleRate: 0.15 },
  { id: 'desert', name: '荒漠', mineRate: 0.25, farmRate: 0.02, nestRate: 0.15, obstacleRate: 0.18 },
  { id: 'volcano', name: '火山', mineRate: 0.30, farmRate: 0.00, nestRate: 0.18, obstacleRate: 0.22 },
  { id: 'icefield', name: '冰原', mineRate: 0.20, farmRate: 0.05, nestRate: 0.12, obstacleRate: 0.15 },
  { id: 'ruins', name: '遗迹', mineRate: 0.12, farmRate: 0.08, nestRate: 0.25, obstacleRate: 0.10 },
  { id: 'crystal', name: '晶洞', mineRate: 0.40, farmRate: 0.00, nestRate: 0.15, obstacleRate: 0.12 },
  { id: 'void', name: '虚空', mineRate: 0.10, farmRate: 0.10, nestRate: 0.30, obstacleRate: 0.05 },
];

/** 资源模板池 */
const RESOURCE_TEMPLATES: ResourceTemplate[] = [
  { id: 'iron_rich', name: '铁矿丰富', minerals: ['iron_ore', 'copper_ore'], herbs: ['herb'], special: 'star_dust' },
  { id: 'crystal_rich', name: '晶矿丰富', minerals: ['sky_crystal', 'iron_ore'], herbs: ['spirit_liquid'], special: 'thunder_marrow' },
  { id: 'herb_rich', name: '灵草丰富', minerals: ['iron_ore'], herbs: ['herb', 'spirit_liquid', 'wood_crystal'], special: 'life_dew' },
  { id: 'soul_rich', name: '魂石丰富', minerals: ['soul_stone', 'iron_ore'], herbs: ['dark_moss'], special: 'ghost_fire' },
  { id: 'chaos_rich', name: '混沌丰富', minerals: ['chaos_stone', 'iron_ore'], herbs: ['void_vine'], special: 'dao_fragment' },
  { id: 'fire_rich', name: '火晶丰富', minerals: ['fire_crystal', 'iron_ore'], herbs: ['lava_essence'], special: 'earth_fire' },
  { id: 'ice_rich', name: '玄冰丰富', minerals: ['ice_stone', 'iron_ore'], herbs: ['ice_soul'], special: 'frost_essence' },
  { id: 'wind_rich', name: '风灵丰富', minerals: ['wind_stone', 'iron_ore'], herbs: ['cloud_crystal'], special: 'sky_water' },
  { id: 'abyss_rich', name: '深渊丰富', minerals: ['abyss_stone', 'iron_ore'], herbs: ['chaos_origin'], special: 'void_essence' },
  { id: 'balanced', name: '均衡', minerals: ['iron_ore', 'copper_ore', 'refined_iron'], herbs: ['herb', 'spirit_liquid'], special: 'star_dust' },
];

/** 怪物模板池 */
const MONSTER_TEMPLATES: MonsterTemplate[] = [
  { id: 'slime', name: '变异史莱姆', levelRange: [1, 10], hpMul: 0.5, atkMul: 0.3 },
  { id: 'goblin', name: '虚空哥布林', levelRange: [5, 15], hpMul: 0.8, atkMul: 0.5 },
  { id: 'wolf', name: '幽影狼', levelRange: [10, 25], hpMul: 1.0, atkMul: 0.8 },
  { id: 'golem', name: '岩石傀儡', levelRange: [15, 35], hpMul: 1.5, atkMul: 0.6 },
  { id: 'dragon', name: '幼龙', levelRange: [25, 50], hpMul: 2.0, atkMul: 1.2 },
  { id: 'demon', name: '深渊恶魔', levelRange: [35, 60], hpMul: 2.5, atkMul: 1.5 },
  { id: 'titan', name: '远古泰坦', levelRange: [50, 80], hpMul: 3.5, atkMul: 2.0 },
  { id: 'god', name: '堕神残魂', levelRange: [70, 100], hpMul: 5.0, atkMul: 3.0 },
  { id: 'worm', name: '虚空蠕虫', levelRange: [1, 30], hpMul: 0.3, atkMul: 0.2 },
  { id: 'elemental', name: '混沌元素', levelRange: [20, 60], hpMul: 1.2, atkMul: 1.0 },
];

/** 星球品质等级 */
export type PlanetQuality = 'common' | 'rare' | 'epic' | 'legendary';

/** 星球品质配置：倍率影响采集速度、怪物掉落、资源储量 */
const PLANET_QUALITY_CONFIG: Record<PlanetQuality, {
  name: string;
  weight: number;
  resourceMultiplier: number;
  dropMultiplier: number;
  monsterLevelBonus: number;
  bossChance: number;
}> = {
  common:    { name: '普通', weight: 0.60, resourceMultiplier: 1.0, dropMultiplier: 1.0, monsterLevelBonus: 0,   bossChance: 0.10 },
  rare:      { name: '稀有', weight: 0.25, resourceMultiplier: 1.5, dropMultiplier: 1.5, monsterLevelBonus: 5,   bossChance: 0.25 },
  epic:      { name: '史诗', weight: 0.12, resourceMultiplier: 2.0, dropMultiplier: 2.0, monsterLevelBonus: 10,  bossChance: 0.50 },
  legendary: { name: '传说', weight: 0.03, resourceMultiplier: 3.0, dropMultiplier: 3.0, monsterLevelBonus: 20,  bossChance: 1.00 },
};

/** 藏宝图发现星球品质分布（比普通探索更优质） */
const TREASURE_MAP_QUALITY_WEIGHTS: Record<PlanetQuality, number> = {
  common: 0.20, rare: 0.35, epic: 0.30, legendary: 0.15,
};

/** 模板查找表（用于反序列化） */
const TERRAIN_BY_ID = new Map(TERRAIN_TEMPLATES.map(t => [t.id, t]));
const RESOURCE_BY_ID = new Map(RESOURCE_TEMPLATES.map(r => [r.id, r]));
const MONSTER_BY_ID = new Map(MONSTER_TEMPLATES.map(m => [m.id, m]));

export class RandomPlanetSystem implements GameSystem {
  readonly name = 'RandomPlanet';

  private state: PlayerState;
  private events: EventBus;
  private mapSystem: MapSystem;

  /** 已发现的随机星球 */
  private discoveredPlanets: RandomPlanet[] = [];

  /** 下次自动探索时间 */
  private nextAutoDiscoverAt: number = 0;

  /** 探索点（设计基础上限50） */
  private explorePoints: number = 3;
  private maxExplorePoints: number = 50;
  private lastExplorePointRegen: number = Date.now();

  /** 探索进度（100/500/1000里程碑） */
  private exploreProgress: number = 0;
  /** 已领取的里程碑进度值 */
  private milestoneRewardsClaimed: number[] = [];
  /** 藏宝图数量 */
  private treasureMapCount: number = 0;

  constructor(state: PlayerState, events: EventBus, mapSystem: MapSystem) {
    this.state = state;
    this.events = events;
    this.mapSystem = mapSystem;
    this.nextAutoDiscoverAt = Date.now() + 2 * 60 * 60 * 1000; // 2小时后

    // 注册事件监听：探索点获取途径
    this.registerExplorePointListeners();
    // 注册事件监听：事件触发发现
    this.registerDiscoveryListeners();
    // 注册事件监听：探索进度追踪
    this.registerExploreProgressListeners();
  }

  // ==================== 事件监听注册 ====================

  /**
   * 注册探索点获取事件（设计文档4种途径）
   * - 击败怪物 +1
   * - 完成任务 +3
   * - 商店购买 +10
   * - 每日登录 +5（通过 dailyQuest:completed 模拟）
   */
  private registerExplorePointListeners(): void {
    // 击败怪物/小怪 +1探索点, +5探索进度
    this.events.on('combat:victory', (data: unknown) => {
      const d = data as { isBoss?: boolean };
      if (!d.isBoss) {
        this.addExplorePoints(1, '击败怪物');
        this.addExploreProgress(EXPLORE_PROGRESS.MONSTER_KILL, '击败怪物');
      } else {
        // Boss击杀 +50探索进度（探索点不加，通过 quest:completed 加）
        this.addExploreProgress(EXPLORE_PROGRESS.BOSS_KILL, '击败Boss');
      }
    });

    // 完成任务 +2~5探索点（设计文档范围）
    this.events.on('quest:completed', () => {
      const points = 2 + Math.floor(Math.random() * 4); // 2~5
      this.addExplorePoints(points, '完成任务');
    });

    // 商店购买 +10
    this.events.on('shop:purchased', () => {
      this.addExplorePoints(10, '商店购买');
    });

    // 每日任务完成 +5（模拟每日登录奖励）
    this.events.on('dailyQuest:completed', () => {
      this.addExplorePoints(5, '每日登录');
    });
  }

  /**
   * 注册事件触发发现机制
   * - 击败Boss 10%概率发现新星球
   * - 完成任务 20%概率发现新星球
   */
  private registerDiscoveryListeners(): void {
    this.events.on('combat:victory', (data: unknown) => {
      const d = data as { isBoss?: boolean };
      if (d.isBoss && this.rollDiscovery(0.10)) {
        this.autoDiscover();
      }
    });

    this.events.on('quest:completed', () => {
      if (this.rollDiscovery(0.20)) {
        this.autoDiscover();
      }
    });
  }

  /**
   * 注册探索进度追踪事件
   * - 发现星球 +10
   * - 采集资源 +1
   * - 击败怪物 +5（在 registerExplorePointListeners 中处理）
   * - 击败Boss +50（在 registerExplorePointListeners 中处理）
   */
  private registerExploreProgressListeners(): void {
    // 发现星球 +10（随机星球发现）
    this.events.on('planet:discovered', () => {
      this.addExploreProgress(EXPLORE_PROGRESS.PLANET_DISCOVERY, '发现星球');
    });

    // 采集资源 +1（每次手动/自动采集）
    this.events.on('resource:gathered', () => {
      this.addExploreProgress(EXPLORE_PROGRESS.GATHER_RESOURCE, '采集资源');
    });
  }

  /**
   * 增加探索进度并检查里程碑
   */
  private addExploreProgress(amount: number, reason: string): void {
    const before = this.exploreProgress;
    this.exploreProgress = Math.min(Number.MAX_SAFE_INTEGER, this.exploreProgress + amount);

    // 检查里程碑
    for (const milestone of EXPLORE_MILESTONES) {
      if (
        before < milestone.progress &&
        this.exploreProgress >= milestone.progress &&
        !this.milestoneRewardsClaimed.includes(milestone.progress)
      ) {
        // 自动发放称号奖励
        this.milestoneRewardsClaimed.push(milestone.progress);
        this.events.emit('randomPlanet:milestoneReached', {
          progress: milestone.progress,
          titleId: milestone.titleId,
          titleName: milestone.titleName,
          icon: milestone.icon,
        });

        // 发放称号（通过 achievement/title 事件）
        this.events.emit('title:unlocked', {
          id: milestone.titleId,
          name: milestone.titleName,
          source: 'exploration',
        });
      }
    }

    this.events.emit('randomPlanet:exploreProgressChanged', {
      current: this.exploreProgress,
      delta: amount,
      reason,
    });
  }

  /**
   * 增加探索点（带上限裁剪和日志）
   */
  private addExplorePoints(amount: number, reason: string): void {
    const before = this.explorePoints;
    this.explorePoints = Math.min(this.maxExplorePoints, this.explorePoints + amount);
    const gained = this.explorePoints - before;
    if (gained > 0) {
      this.events.emit('randomPlanet:explorePointsGained', { amount: gained, reason, total: this.explorePoints });
    }
  }

  /**
   * 概率判定：返回 true 表示触发发现
   */
  private rollDiscovery(probability: number): boolean {
    return Math.random() < probability;
  }

  // ==================== 更新循环 ====================

  update(_dt: number): void {
    const now = Date.now();

    // 恢复探索点（每30分钟恢复1点）
    // 修复：累加残余时间，避免长时间挂起后丢失时间
    const elapsed = now - this.lastExplorePointRegen;
    const regenInterval = 30 * 60 * 1000; // 30分钟
    if (elapsed >= regenInterval) {
      const regen = Math.floor(elapsed / regenInterval);
      this.explorePoints = Math.min(this.maxExplorePoints, this.explorePoints + regen);
      // 累加而非重置，保留残余时间
      this.lastExplorePointRegen += regen * regenInterval;
    }

    // 自动探索
    if (now >= this.nextAutoDiscoverAt) {
      this.autoDiscover();
      // 下次2-4小时随机
      const delay = (2 + Math.random() * 2) * 60 * 60 * 1000;
      this.nextAutoDiscoverAt = now + delay;
    }
  }

  // ==================== 星球发现 ====================

  /**
   * 自动发现随机星球
   */
  private autoDiscover(): void {
    if (this.discoveredPlanets.length >= MAX_DISCOVERED_PLANETS) {
      return; // 已达上限，不再发现
    }
    const planet = this.generateRandomPlanet();
    this.discoveredPlanets.push(planet);
    this.registerPlanetResources(planet);
    this.events.emit('planet:discovered', { planetId: planet.id, name: planet.name });
  }

  /**
   * 主动探索（消耗探索点）
   */
  explore(): { success: boolean; planet?: RandomPlanet; message: string } {
    if (this.explorePoints <= 0) {
      return { success: false, message: '探索点不足，每30分钟恢复1点' };
    }

    if (this.discoveredPlanets.length >= MAX_DISCOVERED_PLANETS) {
      return { success: false, message: `已发现${MAX_DISCOVERED_PLANETS}个星球，请先废弃旧星球` };
    }

    this.explorePoints--;
    const planet = this.generateRandomPlanet();
    this.discoveredPlanets.push(planet);
    this.registerPlanetResources(planet);
    this.events.emit('planet:discovered', { planetId: planet.id, name: planet.name });

    return { success: true, planet, message: `发现了新星球：${planet.name}` };
  }

  /**
   * 使用藏宝图探索（品质更高，不消耗探索点）
   *
   * 藏宝图发现星球品质分布：
   * - 普通 20%（远低于普通探索的60%）
   * - 稀有 35%
   * - 史诗 30%
   * - 传说 15%（远高于普通探索的3%）
   */
  exploreWithTreasureMap(): { success: boolean; planet?: RandomPlanet; message: string } {
    if (this.treasureMapCount <= 0) {
      return { success: false, message: '藏宝图不足，可通过打怪掉落（5%概率）获取' };
    }

    if (this.discoveredPlanets.length >= MAX_DISCOVERED_PLANETS) {
      return { success: false, message: `已发现${MAX_DISCOVERED_PLANETS}个星球，请先废弃旧星球` };
    }

    this.treasureMapCount--;

    // 使用藏宝图品质分布生成星球
    const planet = this.generateTreasurePlanet();
    this.discoveredPlanets.push(planet);
    this.registerPlanetResources(planet);
    this.events.emit('planet:discovered', { planetId: planet.id, name: planet.name, treasureMap: true });

    return { success: true, planet, message: `使用藏宝图发现了新星球：${planet.name}` };
  }

  /**
   * 废弃星球（从已发现列表中移除并清理地图数据）
   */
  abandonPlanet(planetId: string): { success: boolean; message: string } {
    const idx = this.discoveredPlanets.findIndex(p => p.id === planetId);
    if (idx < 0) {
      return { success: false, message: '星球不存在' };
    }

    const planet = this.discoveredPlanets[idx]!;
    this.discoveredPlanets.splice(idx, 1);

    // 通知 MapSystem 清理该星球的地图数据
    this.events.emit('randomPlanet:abandoned', { planetId, name: planet.name });
    this.mapSystem.resetMap(planetId);

    return { success: true, message: `已废弃星球：${planet.name}` };
  }

  /**
   * 生成藏宝图星球（使用更高品质分布）
   */
  private generateTreasurePlanet(): RandomPlanet {
    const seed = Date.now() ^ (Math.random() * 0x7fffffff | 0);
    const rng = new SeededRandom(seed);

    const terrain = TERRAIN_TEMPLATES[rng.nextInt(0, TERRAIN_TEMPLATES.length)]!;
    const resources = RESOURCE_TEMPLATES[rng.nextInt(0, RESOURCE_TEMPLATES.length)]!;

    // 使用藏宝图品质分布（偏向高品质）
    const qualityRoll = rng.next();
    let quality: PlanetQuality = 'common';
    let qualityCumulative = 0;
    for (const [q, weight] of Object.entries(TREASURE_MAP_QUALITY_WEIGHTS)) {
      qualityCumulative += weight;
      if (qualityRoll < qualityCumulative) {
        quality = q as PlanetQuality;
        break;
      }
    }
    const qualityCfg = PLANET_QUALITY_CONFIG[quality];

    // 藏宝图星球怪物更多更强
    const monsterCount = 3 + rng.nextInt(0, 2);
    const sortedMonsters = [...MONSTER_TEMPLATES].sort((a, b) => {
      const aScore = a.levelRange[1] + qualityCfg.monsterLevelBonus * 2;
      const bScore = b.levelRange[1] + qualityCfg.monsterLevelBonus * 2;
      return bScore - aScore;
    });
    const monsters = sortedMonsters.slice(0, Math.min(monsterCount, sortedMonsters.length));

    // 藏宝图星球尺寸更大
    const baseWidth = 10;
    const width = baseWidth + rng.nextInt(0, 6);
    const height = baseWidth + rng.nextInt(0, 6);

    // 藏宝图星球必有Boss
    const hasBoss = true;

    const id = `treasure_${seed}_${rng.nextInt(1000, 9999)}`;
    const name = `💎【${qualityCfg.name}】${terrain.name}星-${resources.name}`;

    return {
      id,
      name,
      terrain,
      resources,
      monsters,
      discoveredAt: Date.now(),
      explored: false,
      width,
      height,
      seed,
      quality,
      hasBoss,
    };
  }

  /**
   * 添加藏宝图
   */
  addTreasureMap(amount: number = 1): void {
    const newCount = this.treasureMapCount + amount;
    this.treasureMapCount = Math.max(0, newCount);
    const delta = newCount - this.treasureMapCount;
    this.events.emit('randomPlanet:treasureMapChanged', { count: this.treasureMapCount, delta });
  }

  /**
   * 获取藏宝图数量
   */
  getTreasureMapCount(): number {
    return this.treasureMapCount;
  }

  /**
   * 获取星球品质对应的资源倍率
   */
  getPlanetQualityMultiplier(planetId: string): number {
    const planet = this.discoveredPlanets.find(p => p.id === planetId);
    if (!planet) return 1.0;
    return PLANET_QUALITY_CONFIG[planet.quality].resourceMultiplier;
  }

  // ==================== 星球生成 ====================

  /**
   * 生成随机星球（使用种子随机数确保确定性）
   *
   * 模板组合算法：
   * 1. 随机选取地形模板（10种）→ 决定格子分布
   * 2. 随机选取资源模板（10种）→ 决定矿物/灵草/特殊资源
   * 3. 随机选取2-4种怪物模板 → 副本怪物池
   * 4. 按权重分配品质等级（普通60%/稀有25%/史诗12%/传说3%）
   * 5. 根据品质和玩家境界缩放怪物等级
   * 6. 根据品质概率生成Boss
   */
  private generateRandomPlanet(): RandomPlanet {
    // 用时间戳+随机数生成种子，确保可序列化
    const seed = Date.now() ^ (Math.random() * 0x7fffffff | 0);
    const rng = new SeededRandom(seed);

    const terrain = TERRAIN_TEMPLATES[rng.nextInt(0, TERRAIN_TEMPLATES.length)]!;
    const resources = RESOURCE_TEMPLATES[rng.nextInt(0, RESOURCE_TEMPLATES.length)]!;

    // 按权重分配品质
    const qualityRoll = rng.next();
    let quality: PlanetQuality = 'common';
    let qualityCumulative = 0;
    for (const [q, cfg] of Object.entries(PLANET_QUALITY_CONFIG)) {
      qualityCumulative += cfg.weight;
      if (qualityRoll < qualityCumulative) {
        quality = q as PlanetQuality;
        break;
      }
    }
    const qualityCfg = PLANET_QUALITY_CONFIG[quality];

    // 选择2-4个怪物类型，品质越高越强
    const monsterCount = 2 + rng.nextInt(0, 3);
    // 为每个怪物预计算权重后排序，避免 RNG 在 sort 比较器中的非确定性
    const monsterWeights = MONSTER_TEMPLATES.map(m => ({
      monster: m,
      weight: m.levelRange[1] + qualityCfg.monsterLevelBonus * rng.next(),
    }));
    const sortedMonsters = monsterWeights.sort((a, b) => b.weight - a.weight).map(w => w.monster);
    const monsters = sortedMonsters.slice(0, Math.min(monsterCount, sortedMonsters.length));

    // 地图尺寸：品质越高范围越大
    const baseWidth = quality === 'legendary' ? 12 : quality === 'epic' ? 10 : 8;
    const width = baseWidth + rng.nextInt(0, quality === 'legendary' ? 6 : 4);
    const height = baseWidth + rng.nextInt(0, quality === 'legendary' ? 6 : 4);

    // Boss判定
    const hasBoss = rng.next() < qualityCfg.bossChance;

    const id = `random_${seed}_${rng.nextInt(1000, 9999)}`;
    const qualityLabel = quality === 'common' ? '' : `【${qualityCfg.name}】`;
    const name = `${qualityLabel}${terrain.name}星-${resources.name}`;

    return {
      id,
      name,
      terrain,
      resources,
      monsters,
      discoveredAt: Date.now(),
      explored: false,
      width,
      height,
      seed,
      quality,
      hasBoss,
    };
  }

  /**
   * 向 MapSystem 注册随机星球的资源分布，并生成地图格子
   */
  private registerPlanetResources(planet: RandomPlanet): void {
    const qualityMultiplier = PLANET_QUALITY_CONFIG[planet.quality].resourceMultiplier;

    // 注册矿脉资源（品质倍率影响资源量）
    const mineResources = planet.resources.minerals.map((id, i) => ({
      id,
      weight: 50 - i * 15,
      min: Math.floor(10 * qualityMultiplier),
      max: Math.floor(25 * qualityMultiplier),
    }));
    // 特殊矿物（品质越高概率越高）
    mineResources.push({
      id: planet.resources.special,
      weight: Math.floor(5 * qualityMultiplier),
      min: Math.floor(3 * qualityMultiplier),
      max: Math.floor(8 * qualityMultiplier),
    });
    this.mapSystem.registerPlanetMineResources(planet.id, mineResources);

    // 注册灵田资源
    const farmResources = planet.resources.herbs.map((id, i) => ({
      id,
      weight: 50 - i * 10,
      min: Math.floor(8 * qualityMultiplier),
      max: Math.floor(18 * qualityMultiplier),
    }));
    this.mapSystem.registerPlanetFarmResources(planet.id, farmResources);

    // 调用 MapSystem 生成实际地图格子
    const terrainDist = {
      empty: Math.max(0.1, 1 - planet.terrain.mineRate - planet.terrain.farmRate - planet.terrain.nestRate - planet.terrain.obstacleRate),
      mine: planet.terrain.mineRate,
      farm: planet.terrain.farmRate,
      nest: planet.terrain.nestRate,
      obstacle: planet.terrain.obstacleRate,
      boss_territory: planet.hasBoss ? 0.02 : 0,
      teleport: 0,
    };

    // Boss位置（如果有Boss则放在地图对角位置）
    const bossPos = planet.hasBoss
      ? { x: planet.width - 1, y: planet.height - 1 }
      : { x: 0, y: 0 };

    this.mapSystem.generateMapWithSeed(planet.id, planet.seed, {
      id: planet.id,
      name: planet.name,
      width: planet.width,
      height: planet.height,
      biome: planet.terrain.id,
      terrainDistribution: terrainDist,
      fixedLayout: false,
      seed: planet.seed,
      teleportPoints: [{ x: 0, y: 0 }],
      bossPosition: bossPos,
    });
  }

  // ==================== 查询接口 ====================

  /**
   * 获取已发现的随机星球
   */
  getDiscoveredPlanets(): RandomPlanet[] {
    return [...this.discoveredPlanets];
  }

  /**
   * 获取探索点信息
   */
  getExplorePoints(): { current: number; max: number; nextRegenIn: number } {
    const elapsed = Date.now() - this.lastExplorePointRegen;
    const regenInterval = 30 * 60 * 1000;
    const nextRegenIn = Math.max(0, (regenInterval - elapsed) / 1000);
    return {
      current: this.explorePoints,
      max: this.maxExplorePoints,
      nextRegenIn,
    };
  }

  /**
   * 获取已发现星球数量上限
   */
  getMaxDiscoveredPlanets(): number {
    return MAX_DISCOVERED_PLANETS;
  }

  /**
   * 获取下次自动探索时间
   */
  getNextAutoDiscoverIn(): number {
    return Math.max(0, this.nextAutoDiscoverAt - Date.now());
  }

  /**
   * 获取探索进度信息
   */
  getExploreProgress(): {
    current: number;
    milestones: Array<{
      progress: number;
      titleId: string;
      titleName: string;
      reached: boolean;
      claimed: boolean;
    }>;
  } {
    return {
      current: this.exploreProgress,
      milestones: EXPLORE_MILESTONES.map(m => ({
        progress: m.progress,
        titleId: m.titleId,
        titleName: m.titleName,
        reached: this.exploreProgress >= m.progress,
        claimed: this.milestoneRewardsClaimed.includes(m.progress),
      })),
    };
  }

  /**
   * 计算离线期间的自动探索发现数（纯计算，无副作用）
   *
   * 使用 25%/小时 概率模型模拟离线发现：
   * - 每完整小时 25% 概率发现一个星球
   * - 4小时必定发现至少一个（保底机制）
   *
   * @param offlineSeconds 离线秒数
   * @returns 预计发现的星球数（上限受已发现星球数约束）
   */
  calculateOfflineDiscoveryCount(offlineSeconds: number): number {
    if (this.discoveredPlanets.length >= MAX_DISCOVERED_PLANETS) return 0;

    const offlineHours = offlineSeconds / 3600;
    let discoveries = 0;

    // 保底机制：每4小时至少发现一个
    const guaranteedMin = Math.floor(offlineHours / 4);

    // 概率机制：每完整小时 25% 概率（使用确定性种子避免相同值）
    const fullHours = Math.floor(offlineHours);
    for (let h = 0; h < fullHours; h++) {
      // 使用时间种子确保同一离线时段计算一致
      const seed = hashCode(`offline_explore_${Math.floor((Date.now() - offlineSeconds * 1000) / 3600000) + h}`);
      const rng = new SeededRandom(seed);
      if (rng.next() < 0.25) {
        discoveries++;
      }
    }

    // 取概率值和保底值中的较大者
    discoveries = Math.max(discoveries, guaranteedMin);

    // 受星球上限约束
    discoveries = Math.min(discoveries, MAX_DISCOVERED_PLANETS - this.discoveredPlanets.length);

    return discoveries;
  }

  /**
   * 应用离线发现结果（批量生成星球，触发事件）
   *
   * 与 calculateOfflineDiscoveryCount 分离，确保调用方
   * （SaveSystem）可以在计算和生效之间插入其他逻辑。
   */
  applyOfflineDiscoveries(count: number): void {
    const actualCount = Math.min(count, MAX_DISCOVERED_PLANETS - this.discoveredPlanets.length);
    for (let i = 0; i < actualCount; i++) {
      this.autoDiscover();
    }
  }

  // ==================== 持久化 ====================

  /**
   * 存档前：将内存态同步到 PlayerState
   */
  beforeSave(): void {
    this.state._randomPlanets = {
      discoveredPlanets: this.discoveredPlanets.map(p => ({
        id: p.id,
        name: p.name,
        terrainId: p.terrain.id,
        resourceId: p.resources.id,
        monsterIds: p.monsters.map(m => m.id),
        discoveredAt: p.discoveredAt,
        explored: p.explored,
        width: p.width,
        height: p.height,
        seed: p.seed,
        quality: p.quality,
        hasBoss: p.hasBoss,
      })),
      explorePoints: this.explorePoints,
      nextAutoDiscoverAt: this.nextAutoDiscoverAt,
      lastExplorePointRegen: this.lastExplorePointRegen,
      exploreProgress: this.exploreProgress,
      milestoneRewardsClaimed: [...this.milestoneRewardsClaimed],
      treasureMapCount: this.treasureMapCount,
    };
  }

  /**
   * 读档后：从 PlayerState 恢复内存态
   */
  afterLoad(): void {
    const saved = this.state._randomPlanets;
    if (saved) {
      this.explorePoints = saved.explorePoints;
      this.nextAutoDiscoverAt = saved.nextAutoDiscoverAt;
      this.lastExplorePointRegen = saved.lastExplorePointRegen;
      this.exploreProgress = saved.exploreProgress ?? 0;
      this.milestoneRewardsClaimed = saved.milestoneRewardsClaimed ?? [];
      this.treasureMapCount = saved.treasureMapCount ?? 0;

      // 反序列化星球数据（从 id 恢复模板引用）
      this.discoveredPlanets = saved.discoveredPlanets
        .map(s => this.deserializePlanet(s))
        .filter((p): p is RandomPlanet => p !== null);

      // 重新注册资源和生成地图
      for (const planet of this.discoveredPlanets) {
        this.registerPlanetResources(planet);
      }
    }
  }

  /**
   * 从快照反序列化星球（从模板池恢复引用）
   */
  private deserializePlanet(snapshot: PlanetSnapshot): RandomPlanet | null {
    const terrain = TERRAIN_BY_ID.get(snapshot.terrainId);
    const resources = RESOURCE_BY_ID.get(snapshot.resourceId);
    if (!terrain || !resources) return null;

    const monsters = snapshot.monsterIds
      .map(id => MONSTER_BY_ID.get(id))
      .filter((m): m is MonsterTemplate => m !== undefined);

    if (monsters.length === 0) return null;

    return {
      id: snapshot.id,
      name: snapshot.name,
      terrain,
      resources,
      monsters,
      discoveredAt: snapshot.discoveredAt,
      explored: snapshot.explored,
      width: snapshot.width,
      height: snapshot.height,
      seed: snapshot.seed,
      quality: (snapshot.quality as PlanetQuality) ?? 'common',
      hasBoss: snapshot.hasBoss ?? false,
    };
  }

  reset(): void {
    this.discoveredPlanets = [];
    this.explorePoints = 3;
    this.nextAutoDiscoverAt = Date.now() + 2 * 60 * 60 * 1000;
    this.lastExplorePointRegen = Date.now();
    this.exploreProgress = 0;
    this.milestoneRewardsClaimed = [];
    this.treasureMapCount = 0;
    this.state._randomPlanets = undefined;
  }
}

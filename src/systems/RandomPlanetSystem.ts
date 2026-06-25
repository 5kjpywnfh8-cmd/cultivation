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
import { SeededRandom, hashCode } from './MapSystem';

/** 已发现星球上限 */
const MAX_DISCOVERED_PLANETS = 20;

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

  constructor(state: PlayerState, events: EventBus, mapSystem: MapSystem) {
    this.state = state;
    this.events = events;
    this.mapSystem = mapSystem;
    this.nextAutoDiscoverAt = Date.now() + 2 * 60 * 60 * 1000; // 2小时后

    // 注册事件监听：探索点获取途径
    this.registerExplorePointListeners();
    // 注册事件监听：事件触发发现
    this.registerDiscoveryListeners();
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
    // 击败怪物/小怪 +1
    this.events.on('combat:victory', (data: unknown) => {
      const d = data as { isBoss?: boolean };
      if (!d.isBoss) {
        this.addExplorePoints(1, '击败怪物');
      }
    });

    // 完成任务 +3
    this.events.on('quest:completed', () => {
      this.addExplorePoints(3, '完成任务');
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
   * 使用种子随机数判定是否触发发现
   */
  private rollDiscovery(chance: number): boolean {
    const rng = new SeededRandom(hashCode(`discovery_${Date.now()}_${Math.random()}`));
    return rng.next() < chance;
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

  // ==================== 星球生成 ====================

  /**
   * 生成随机星球（使用种子随机数确保确定性）
   */
  private generateRandomPlanet(): RandomPlanet {
    // 用时间戳+随机数生成种子，确保可序列化
    const seed = Date.now() ^ (Math.random() * 0x7fffffff | 0);
    const rng = new SeededRandom(seed);

    const terrain = TERRAIN_TEMPLATES[rng.nextInt(0, TERRAIN_TEMPLATES.length)]!;
    const resources = RESOURCE_TEMPLATES[rng.nextInt(0, RESOURCE_TEMPLATES.length)]!;

    // 选择2-4个怪物类型
    const monsterCount = 2 + rng.nextInt(0, 3);
    const shuffled = [...MONSTER_TEMPLATES].sort(() => rng.next() - 0.5);
    const monsters = shuffled.slice(0, monsterCount);

    const width = 8 + rng.nextInt(0, 8); // 8-15
    const height = 8 + rng.nextInt(0, 8);

    const id = `random_${seed}_${rng.nextInt(1000, 9999)}`;
    const name = `${terrain.name}星-${resources.name}`;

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
    };
  }

  /**
   * 向 MapSystem 注册随机星球的资源分布，并生成地图格子
   */
  private registerPlanetResources(planet: RandomPlanet): void {
    // 注册矿脉资源
    const mineResources = planet.resources.minerals.map((id, i) => ({
      id,
      weight: 50 - i * 15,
      min: 10,
      max: 25,
    }));
    // 特殊矿物低概率出现
    mineResources.push({ id: planet.resources.special, weight: 5, min: 3, max: 8 });
    this.mapSystem.registerPlanetMineResources(planet.id, mineResources);

    // 注册灵田资源
    const farmResources = planet.resources.herbs.map((id, i) => ({
      id,
      weight: 50 - i * 10,
      min: 8,
      max: 18,
    }));
    this.mapSystem.registerPlanetFarmResources(planet.id, farmResources);

    // 调用 MapSystem 生成实际地图格子
    const terrainDist = {
      empty: Math.max(0.1, 1 - planet.terrain.mineRate - planet.terrain.farmRate - planet.terrain.nestRate - planet.terrain.obstacleRate),
      mine: planet.terrain.mineRate,
      farm: planet.terrain.farmRate,
      nest: planet.terrain.nestRate,
      obstacle: planet.terrain.obstacleRate,
      boss_territory: 0,
      teleport: 0,
    };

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
      bossPosition: { x: planet.width - 1, y: planet.height - 1 },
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
      })),
      explorePoints: this.explorePoints,
      nextAutoDiscoverAt: this.nextAutoDiscoverAt,
      lastExplorePointRegen: this.lastExplorePointRegen,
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
    };
  }

  reset(): void {
    this.discoveredPlanets = [];
    this.explorePoints = 3;
    this.nextAutoDiscoverAt = Date.now() + 2 * 60 * 60 * 1000;
    this.lastExplorePointRegen = Date.now();
    this.state._randomPlanets = undefined;
  }
}

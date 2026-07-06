/**
 * 星渊仙途 - 生产链系统（地图建筑驱动模式）
 *
 * 职责：
 * - 桥接 MapSystem 的建筑自动生产逻辑
 * - 提供配方查询、生产速度计算
 * - 星球生产总览数据聚合
 * - 旧 DeviceType API 兼容层（委托到 MapSystem 建筑）
 *
 * 设计参考：03-生产链系统.md
 *
 * 架构说明：
 * - 所有生产通过地图建筑完成（MapSystem.processAutoProduction）
 * - 本系统不再维护独立的生产队列，仅提供查询和辅助计算
 * - ProductionPanel 改为"星球生产总览"，显示当前星球所有生产建筑
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, DeviceType } from '../core/GameState';
import type { TechTreeSystem } from './TechTreeSystem';
import type { MapSystem, BuildingType, Building } from './MapSystem';

/** 配方配置 */
export interface RecipeConfig {
  id: string;
  name: string;
  device: DeviceType;
  inputs: Record<string, number>;
  output: Record<string, number>;
  baseTime: number;
  unlockCondition: { level: number } | null;
}

/** 设备配置 */
export interface DeviceConfig {
  id: string;
  name: string;
  unlockCondition: { level: number } | null;
  maxLevel: number;
  speedBonusPerLevel: number;
  outputBonusPerLevel?: number;
  successBonusPerLevel?: number;
  qualityBonusPerLevel?: number;
}

/** 生产建筑汇总信息（UI用） */
export interface ProductionBuildingSummary {
  /** 建筑key（planetId:x:y） */
  key: string;
  type: BuildingType;
  name: string;
  x: number;
  y: number;
  level: number;
  hp: number;
  maxHp: number;
  paused: boolean;
  storedResources: Record<string, number>;
  productionPerMin: Record<string, number>;
  consumePerMin: Record<string, number>;
  adjacencyMultiplier: number;
  hpEfficiency: number;
  effectiveRate: Record<string, number>;
}

/** 设备类型 → 建筑类型映射 */
const DEVICE_TO_BUILDING: Partial<Record<DeviceType, BuildingType>> = {
  smelter: 'smelter',
  distiller: 'distiller',
  extractor: 'extractor',
  alchemyFurnace: 'alchemy_furnace',
  refiner: 'refining_station',
  forge: 'forging_station',
};

export class ProductionSystem implements GameSystem {
  readonly name = 'Production';

  private state: PlayerState;
  private events: EventBus;
  private recipes: Record<string, RecipeConfig>;
  private deviceConfigs: Record<string, DeviceConfig>;
  private techTreeSystem: TechTreeSystem | null = null;
  private mapSystem: MapSystem | null = null;

  constructor(
    state: PlayerState,
    events: EventBus,
    recipes: Record<string, RecipeConfig>,
    deviceConfigs: Record<string, DeviceConfig>,
  ) {
    this.state = state;
    this.events = events;
    this.recipes = recipes;
    this.deviceConfigs = deviceConfigs;
  }

  /** 设置科技树系统引用（用于生产速度加成） */
  setTechTreeSystem(techTreeSystem: TechTreeSystem): void {
    this.techTreeSystem = techTreeSystem;
  }

  /** 设置地图系统引用（核心依赖，任务4.4.7迁移后必需） */
  setMapSystem(mapSystem: MapSystem): void {
    this.mapSystem = mapSystem;
  }

  private getTechBonus(effectType: string): number {
    return this.techTreeSystem?.getTechBonus(effectType) ?? 0;
  }

  private getProductionSpeedMultiplier(): number {
    return Math.max(0.1, 1 + this.getTechBonus('produceSpeed'));
  }

  private getProductionOutputMultiplier(): number {
    return Math.max(0.1, 1 + this.getTechBonus('produceOutput') + this.getTechBonus('outputBonus'));
  }

  /**
   * 每帧更新：不再维护独立队列，委托给 MapSystem 的 processAutoProduction
   */
  update(_dt: number): void {
    // MapSystem 已在 GameLoop 中独立注册并处理自动生产
    // 本系统作为查询/聚合层，不需要 update 逻辑
  }

  /**
   * 获取当前星球所有生产建筑的汇总信息
   *
   * 生产建筑类型：矿机、灵田设施、熔炼炉、蒸馏器、萃取机、炼丹炉、精炼台、锻造台
   * 非生产建筑（防御塔、传送阵、仓库、瞭望塔）不显示在生产总览中
   */
  getProductionBuildings(planetId: string): ProductionBuildingSummary[] {
    if (!this.mapSystem) return [];

    const buildings = this.mapSystem.getBuildingsOnPlanet(planetId as any);
    const productionTypes: BuildingType[] = [
      'miner', 'farm_building', 'smelter', 'distiller',
      'extractor', 'alchemy_furnace', 'refining_station', 'forging_station',
    ];

    return buildings
      .filter(b => productionTypes.includes(b.type))
      .map(b => this.buildSummary(b));
  }

  /** 构建单个建筑的汇总信息 */
  private buildSummary(building: Building): ProductionBuildingSummary {
    const config = this.mapSystem!.getBuildingConfig(building.type);
    const adjacencyMultiplier = this.mapSystem!.getAdjacencyMultiplier(building);
    const hpRatio = building.hp / building.maxHp;
    const hpEfficiency = hpRatio >= 0.5 ? 1.0 : hpRatio * 2;
    const techMultiplier = this.getProductionSpeedMultiplier() * this.getProductionOutputMultiplier();

    const effectiveRate: Record<string, number> = {};
    if (config) {
      for (const [itemId, perMin] of Object.entries(config.productionPerMin)) {
        effectiveRate[itemId] = Math.round(perMin * hpEfficiency * adjacencyMultiplier * techMultiplier * 100) / 100;
      }
    }

    return {
      key: building.id,
      type: building.type,
      name: config?.name ?? building.type,
      x: building.x,
      y: building.y,
      level: building.level,
      hp: building.hp,
      maxHp: building.maxHp,
      paused: building.paused,
      storedResources: { ...building.storedResources },
      productionPerMin: config?.productionPerMin ?? {},
      consumePerMin: config?.consumePerMin ?? {},
      adjacencyMultiplier,
      hpEfficiency,
      effectiveRate,
    };
  }

  /**
   * 获取设备→建筑类型映射（UI 兼容用）
   */
  getDeviceToBuildingMap(): Partial<Record<DeviceType, BuildingType>> {
    return DEVICE_TO_BUILDING;
  }

  hasUsableBuildingForDevice(deviceType: DeviceType, planetId: string = this.state.combat.currentPlanet): boolean {
    if (!this.mapSystem) return false;
    const buildingType = DEVICE_TO_BUILDING[deviceType];
    if (!buildingType) return false;

    return this.mapSystem.getBuildingsOnPlanet(planetId as any)
      .some(building =>
        building.type === buildingType &&
        building.hp > 0 &&
        (!building.constructionEndsAt || Date.now() >= building.constructionEndsAt),
      );
  }

  /**
   * 计算生产时间（秒）—— 基于新架构公式
   *
   * 公式：baseTime / (1 + 相邻加成) / (1 + 建筑等级加成) / (1 + 科技加成)
   */
  calculateProductionTime(recipe: RecipeConfig): number {
    const deviceConfig = this.deviceConfigs[recipe.device];
    if (!deviceConfig) return recipe.baseTime;

    // 建筑等级加成（Lv1=0, Lv2=+25%, Lv3=+50%, ...，使用设备配置中的 speedBonusPerLevel）
    const buildingSpeed = 1 + (deviceConfig.speedBonusPerLevel > 0 ? 0.5 * deviceConfig.speedBonusPerLevel * 5 : 0);

    // 科技树生产速度加成
    const techMultiplier = this.getProductionSpeedMultiplier();

    let adjacencyBonus = 1;
    if (this.mapSystem) {
      // 检查当前星球是否有对应建筑类型的建筑
      const buildings = this.mapSystem.getBuildingsOnPlanet(this.state.combat.currentPlanet);
      const matchingBuilding = buildings.find(b => {
        const mappedType = DEVICE_TO_BUILDING[recipe.device];
        return b.type === mappedType;
      });
      if (matchingBuilding) {
        adjacencyBonus = this.mapSystem.getAdjacencyMultiplier(matchingBuilding);
      }
    }

    return recipe.baseTime / adjacencyBonus / buildingSpeed / techMultiplier;
  }

  /**
   * 计算产出数量（含设备产量加成）
   */
  calculateOutputQuantity(recipe: RecipeConfig): number {
    const baseQuantity = Object.values(recipe.output)[0] ?? 1;
    const device = this.state.devices[recipe.device];
    const deviceConfig = this.deviceConfigs[recipe.device];
    const techOutputMultiplier = this.getProductionOutputMultiplier();
    if (!device || !deviceConfig || !deviceConfig.outputBonusPerLevel) {
      return Math.max(1, Math.floor(baseQuantity * techOutputMultiplier));
    }

    const outputMultiplier = 1 + device.level * deviceConfig.outputBonusPerLevel;
    return Math.max(1, Math.floor(baseQuantity * outputMultiplier * techOutputMultiplier));
  }

  /**
   * 开始生产（兼容层，委托到 MapSystem 建筑）
   *
   * 在新架构中，建筑自动生产。此方法只保留兼容入口：
   * 有可用地图建筑时触发对应建筑收取，不再凭空即时生产。
   */
  startProduction(recipeId: string): boolean {
    const recipe = this.recipes[recipeId];
    if (!recipe) return false;

    // 检查解锁条件
    if (recipe.unlockCondition && this.state.realm.level < recipe.unlockCondition.level) return false;

    if (!this.hasUsableBuildingForDevice(recipe.device)) return false;

    const collected = this.collectProduct(recipe.device).collected;
    this.events.emit('production:buildingRequested', {
      recipeId,
      deviceType: recipe.device,
      collected,
    });

    return true;
  }

  /**
   * 收取产物（兼容层，委托到 MapSystem 建筑）
   *
   * 在新架构中，通过 MapSystem.collectAllResources 或 collectBuildingResources 收取。
   * 此处查找所有对应类型建筑的暂存资源并收集。
   */
  collectProduct(deviceType: DeviceType): { collected: Record<string, number> } {
    const collected: Record<string, number> = {};
    if (!this.mapSystem) return { collected };

    const buildingType = DEVICE_TO_BUILDING[deviceType];
    if (!buildingType) return { collected };

    const currentPlanet = this.state.combat.currentPlanet;
    const buildings = this.mapSystem.getBuildingsOnPlanet(currentPlanet);

    for (const building of buildings) {
      if (building.type !== buildingType) continue;

      const result = this.mapSystem.collectBuildingResources(
        currentPlanet,
        building.x,
        building.y,
      );
      if (result.success && result.collected) {
        for (const [itemId, amount] of Object.entries(result.collected)) {
          collected[itemId] = (collected[itemId] ?? 0) + amount;
        }
      }
    }

    return { collected };
  }

  /**
   * 一键收取当前星球所有生产建筑的产物
   */
  collectAllFromBuildings(): { collected: Record<string, number> } {
    if (!this.mapSystem) return { collected: {} };

    const result = this.mapSystem.collectAllResources(this.state.combat.currentPlanet);
    return { collected: result.collected };
  }

  /**
   * 升级设备（兼容层，标记在设备状态中）
   *
   * 在新架构中，建筑升级通过 MapSystem 处理。此处维护 device.level 作为兼容。
   */
  upgradeDevice(deviceType: DeviceType): boolean {
    const device = this.state.devices[deviceType];
    const config = this.deviceConfigs[deviceType];
    if (!device || !config || !device.unlocked) return false;
    if (device.level >= config.maxLevel) return false;

    const cost = 1000 * Math.pow(2, device.level);
    if (this.state.currency.starCoins < cost) return false;

    this.state.currency.starCoins -= cost;
    device.level += 1;
    return true;
  }

  /**
   * 获取可用配方
   */
  getAvailableRecipes(deviceType: DeviceType): RecipeConfig[] {
    return Object.values(this.recipes).filter(recipe => {
      if (recipe.device !== deviceType) return false;
      if (recipe.unlockCondition && this.state.realm.level < recipe.unlockCondition.level) return false;
      return true;
    });
  }

  /**
   * 获取设备信息
   */
  getDeviceInfo(deviceType: DeviceType): {
    name: string;
    level: number;
    maxLevel: number;
    unlocked: boolean;
    queueCount: number;
    queueCapacity: number;
    speedBonus: number;
    outputBonus: number;
  } | null {
    const device = this.state.devices[deviceType];
    const config = this.deviceConfigs[deviceType];
    if (!device || !config) return null;

    return {
      name: config.name,
      level: device.level,
      maxLevel: config.maxLevel,
      unlocked: device.unlocked,
      queueCount: device.queue.length,
      queueCapacity: device.queueCapacity,
      speedBonus: device.level * config.speedBonusPerLevel,
      outputBonus: device.level * (config.outputBonusPerLevel ?? 0),
    };
  }

  /**
   * 获取锻造品质加成
   */
  getForgeQualityBonus(): number {
    const device = this.state.devices['forge'];
    const config = this.deviceConfigs['forge'];
    const techQualityBonus = this.getTechBonus('qualityBonus');
    if (!device || !config || !config.qualityBonusPerLevel) return techQualityBonus;
    return device.level * config.qualityBonusPerLevel + techQualityBonus;
  }
}

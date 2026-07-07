/**
 * Map-building driven production facade.
 *
 * Design source:
 * - 游戏制作/设计方案/核心系统/03-生产链系统.md
 * - 游戏制作/设计方案/玩法系统/13-建筑系统设计.md
 *
 * Production state lives in MapSystem buildings. This system only exposes
 * query/collection helpers and legacy-compatible read APIs.
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { DeviceType, PlanetId, PlayerState } from '../core/GameState';
import type { TechTreeSystem } from './TechTreeSystem';
import type { CraftQualityMode, EquipmentSystem } from './EquipmentSystem';
import type { Building, BuildingType, MapSystem } from './MapSystem';
import { addToInventory } from '../utils/inventory';
import { getItemName } from '../utils/names';

const MANUAL_EQUIPMENT_CRAFT_SECONDS = 10;
const FORGE_EQUIPMENT_CRAFT_SECONDS = 20;
const MANUAL_CRAFT_QUEUE_LIMIT = 10;

export interface RecipeConfig {
  id: string;
  name: string;
  device: DeviceType;
  inputs: Record<string, number>;
  output: Record<string, number>;
  baseTime: number;
  unlockCondition: { level: number } | null;
}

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

export interface ProductionBuildingSummary {
  key: string;
  type: BuildingType;
  name: string;
  x: number;
  y: number;
  level: number;
  hp: number;
  maxHp: number;
  operational: boolean;
  paused: boolean;
  storedResources: Record<string, number>;
  productionPerMin: Record<string, number>;
  consumePerMin: Record<string, number>;
  adjacencyMultiplier: number;
  hpEfficiency: number;
  effectiveRate: Record<string, number>;
}

export interface ProductionDeviceSummary {
  type: DeviceType;
  name: string;
  unlocked: boolean;
  buildingType: BuildingType | null;
  buildingName: string;
  buildingCount: number;
  operationalBuildingCount: number;
}

export interface ProductionActionResult {
  success: boolean;
  message: string;
  collected: Record<string, number>;
}

export interface CraftActionResult {
  success: boolean;
  message: string;
}

const DEVICE_TO_BUILDING: Partial<Record<DeviceType, BuildingType>> = {
  smelter: 'smelter',
  distiller: 'distiller',
  extractor: 'extractor',
  alchemyFurnace: 'alchemy_furnace',
  refiner: 'refining_station',
  forge: 'forging_station',
};

const PRODUCTION_BUILDING_TYPES: BuildingType[] = [
  'miner',
  'farm_building',
  'smelter',
  'distiller',
  'extractor',
  'alchemy_furnace',
  'refining_station',
  'forging_station',
];

export class ProductionSystem implements GameSystem {
  readonly name = 'Production';

  private state: PlayerState;
  private events: EventBus;
  private recipes: Record<string, RecipeConfig>;
  private deviceConfigs: Record<string, DeviceConfig>;
  private techTreeSystem: TechTreeSystem | null = null;
  private mapSystem: MapSystem | null = null;
  private equipmentSystem: EquipmentSystem | null = null;
  private craftJobCounter = 0;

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

  setTechTreeSystem(techTreeSystem: TechTreeSystem): void {
    this.techTreeSystem = techTreeSystem;
  }

  setMapSystem(mapSystem: MapSystem): void {
    this.mapSystem = mapSystem;
  }

  setEquipmentSystem(equipmentSystem: EquipmentSystem): void {
    this.equipmentSystem = equipmentSystem;
  }

  update(dt: number): void {
    this.ensureCraftState();
    this.processManualCraftQueue(dt);
    this.processForgeCraftJobs(dt);
  }

  getProductionBuildings(planetId: string): ProductionBuildingSummary[] {
    if (!this.mapSystem) return [];
    return this.mapSystem
      .getBuildingsOnPlanet(planetId as PlanetId)
      .filter(building => PRODUCTION_BUILDING_TYPES.includes(building.type))
      .map(building => this.buildSummary(building));
  }

  getDeviceSummaries(planetId: string): ProductionDeviceSummary[] {
    return Object.keys(this.state.devices).map(type => {
      const deviceType = type as DeviceType;
      const info = this.getDeviceInfo(deviceType);
      const buildingType = DEVICE_TO_BUILDING[deviceType] ?? null;
      return {
        type: deviceType,
        name: info?.name ?? deviceType,
        unlocked: info?.unlocked ?? false,
        buildingType,
        buildingName: buildingType ? this.getBuildingName(buildingType) : '地图建筑',
        buildingCount: this.getDeviceBuildingCount(deviceType, planetId),
        operationalBuildingCount: this.getDeviceBuildingCount(deviceType, planetId, true),
      };
    });
  }

  getDeviceToBuildingMap(): Partial<Record<DeviceType, BuildingType>> {
    return DEVICE_TO_BUILDING;
  }

  getDeviceBuildingCount(deviceType: DeviceType, planetId: string = this.state.combat.currentPlanet, operationalOnly = false): number {
    if (!this.mapSystem) return 0;
    const buildingType = DEVICE_TO_BUILDING[deviceType];
    if (!buildingType) return 0;
    return this.mapSystem
      .getBuildingsOnPlanet(planetId as PlanetId)
      .filter(building => building.type === buildingType)
      .filter(building => !operationalOnly || this.isBuildingOperational(building))
      .length;
  }

  hasUsableBuildingForDevice(deviceType: DeviceType, planetId: string = this.state.combat.currentPlanet): boolean {
    return this.getDeviceBuildingCount(deviceType, planetId, true) > 0;
  }

  calculateProductionTime(recipe: RecipeConfig, planetId: string = this.state.combat.currentPlanet): number {
    const matchingBuilding = this.getFirstOperationalBuilding(recipe.device, planetId);
    const adjacencyMultiplier = matchingBuilding && this.mapSystem
      ? this.mapSystem.getAdjacencyMultiplier(matchingBuilding)
      : 1;
    return recipe.baseTime / adjacencyMultiplier / this.getProductionSpeedMultiplier();
  }

  calculateOutputQuantity(recipe: RecipeConfig): number {
    const baseQuantity = Object.values(recipe.output)[0] ?? 1;
    return Math.max(1, Math.floor(baseQuantity * this.getProductionOutputMultiplier()));
  }

  startProduction(recipeId: string, planetId: string = this.state.combat.currentPlanet): boolean {
    return this.requestBuildingProduction(recipeId, planetId).success;
  }

  requestBuildingProduction(recipeId: string, planetId: string = this.state.combat.currentPlanet): ProductionActionResult {
    const recipe = this.recipes[recipeId];
    if (!recipe) return { success: false, message: '配方不存在', collected: {} };
    if (recipe.unlockCondition && this.state.realm.level < recipe.unlockCondition.level) {
      return { success: false, message: '配方尚未解锁', collected: {} };
    }
    if (!this.hasUsableBuildingForDevice(recipe.device, planetId)) {
      return { success: false, message: '需要先建造并修复对应地图生产建筑', collected: {} };
    }

    const result = this.collectProduct(recipe.device, planetId);
    this.events.emit('production:buildingRequested', {
      recipeId,
      deviceType: recipe.device,
      planetId,
      collected: result.collected,
    });

    return {
      success: true,
      message: Object.keys(result.collected).length > 0 ? '已收取对应建筑产物' : '对应建筑正在自动生产',
      collected: result.collected,
    };
  }

  collectProduct(deviceType: DeviceType, planetId: string = this.state.combat.currentPlanet): ProductionActionResult {
    const collected: Record<string, number> = {};
    if (!this.mapSystem) return { success: false, message: '地图系统未就绪', collected };

    const buildingType = DEVICE_TO_BUILDING[deviceType];
    if (!buildingType) return { success: false, message: '该设备没有对应地图建筑', collected };

    let matched = 0;
    for (const building of this.mapSystem.getBuildingsOnPlanet(planetId as PlanetId)) {
      if (building.type !== buildingType) continue;
      matched += 1;
      const result = this.mapSystem.collectBuildingResources(planetId as PlanetId, building.x, building.y);
      if (!result.success || !result.collected) continue;
      for (const [itemId, amount] of Object.entries(result.collected)) {
        collected[itemId] = (collected[itemId] ?? 0) + amount;
      }
    }

    if (matched === 0) return { success: false, message: '当前星球没有对应地图建筑', collected };
    return {
      success: Object.keys(collected).length > 0,
      message: Object.keys(collected).length > 0 ? '收取成功' : '对应建筑暂无可收取产物',
      collected,
    };
  }

  collectAllFromBuildings(planetId: string = this.state.combat.currentPlanet): ProductionActionResult {
    if (!this.mapSystem) return { success: false, message: '地图系统未就绪', collected: {} };
    const result = this.mapSystem.collectAllResources(planetId as PlanetId);
    return {
      success: result.success,
      message: result.message,
      collected: result.collected,
    };
  }

  upgradeDevice(_deviceType: DeviceType): boolean {
    // Legacy device upgrades are no longer a formal production path.
    // Building upgrades must be implemented through MapSystem/building state.
    return false;
  }

  getAvailableRecipes(deviceType: DeviceType): RecipeConfig[] {
    return Object.values(this.recipes).filter(recipe => {
      if (recipe.device !== deviceType) return false;
      if (recipe.unlockCondition && this.state.realm.level < recipe.unlockCondition.level) return false;
      return true;
    });
  }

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
      queueCount: 0,
      queueCapacity: 0,
      speedBonus: 0,
      outputBonus: 0,
    };
  }

  getForgeQualityBonus(): number {
    return this.getTechBonus('qualityBonus');
  }

  getManualCraftPendingUnits(): number {
    this.ensureCraftState();
    return this.state.manualCraftQueue.reduce((sum, job) => sum + Math.max(0, job.quantity), 0);
  }

  getManualCraftQueueLimit(): number {
    return MANUAL_CRAFT_QUEUE_LIMIT;
  }

  getManualCraftQueue() {
    this.ensureCraftState();
    return this.state.manualCraftQueue;
  }

  getForgeCraftJobs() {
    this.ensureCraftState();
    return this.state.forgeCraftJobs;
  }

  getForgeAutomation() {
    this.ensureCraftState();
    return this.state.forgeAutomation;
  }

  getManualRecipeFailureReason(recipeId: string, quantity = 1): string | null {
    const recipe = this.recipes[recipeId];
    if (!recipe) return '配方不存在';
    if (recipe.unlockCondition && this.state.realm.level < recipe.unlockCondition.level) return '配方尚未解锁';
    const safeQuantity = this.normalizeManualQuantity(quantity);
    if (safeQuantity < 1 || safeQuantity > 10) return '手作数量需为1-10份';
    if (this.getManualCraftPendingUnits() + safeQuantity > MANUAL_CRAFT_QUEUE_LIMIT) return '手作队列已满';

    for (const [itemId, amount] of Object.entries(recipe.inputs)) {
      if (this.getSpendableAmount(itemId) < amount * safeQuantity) return `${getItemName(itemId)}不足`;
    }
    return null;
  }

  startManualRecipeCraft(recipeId: string, quantity = 1): CraftActionResult {
    const safeQuantity = this.normalizeManualQuantity(quantity);
    const reason = this.getManualRecipeFailureReason(recipeId, safeQuantity);
    if (reason) return { success: false, message: reason };
    const recipe = this.recipes[recipeId];
    if (!recipe) return { success: false, message: '配方不存在' };
    for (const [itemId, amount] of Object.entries(recipe.inputs)) {
      this.spendItem(itemId, amount * safeQuantity);
    }
    this.state.manualCraftQueue.push({
      id: this.generateCraftJobId('manual_recipe'),
      kind: 'recipe',
      recipeId,
      quantity: safeQuantity,
      remaining: recipe.baseTime,
      duration: recipe.baseTime,
      startedAt: Date.now(),
    });
    this.events.emit('production:manualCraftQueued', { kind: 'recipe', recipeId, quantity: safeQuantity });
    return { success: true, message: `已加入手作队列：${recipe.name} ×${safeQuantity}` };
  }

  getManualEquipmentFailureReason(templateId: string, qualityMode: CraftQualityMode = 'random', quantity = 1): string | null {
    if (!this.equipmentSystem) return '装备系统未就绪';
    const safeQuantity = this.normalizeManualQuantity(quantity);
    if (safeQuantity < 1 || safeQuantity > 10) return '手作数量需为1-10份';
    if (this.getManualCraftPendingUnits() + safeQuantity > MANUAL_CRAFT_QUEUE_LIMIT) return '手作队列已满';
    return this.equipmentSystem.getCraftFailureReasonForQuantity(templateId, { qualityMode }, safeQuantity);
  }

  startManualEquipmentCraft(templateId: string, qualityMode: CraftQualityMode = 'random', quantity = 1): CraftActionResult {
    if (!this.equipmentSystem) return { success: false, message: '装备系统未就绪' };
    const safeQuantity = this.normalizeManualQuantity(quantity);
    const reason = this.getManualEquipmentFailureReason(templateId, qualityMode, safeQuantity);
    if (reason) return { success: false, message: reason };
    for (let i = 0; i < safeQuantity; i += 1) {
      const reserveReason = this.equipmentSystem.reserveCraftMaterials(templateId, { qualityMode });
      if (reserveReason) return { success: false, message: reserveReason };
    }
    this.state.manualCraftQueue.push({
      id: this.generateCraftJobId('manual_equipment'),
      kind: 'equipment',
      templateId,
      qualityMode,
      quantity: safeQuantity,
      remaining: MANUAL_EQUIPMENT_CRAFT_SECONDS,
      duration: MANUAL_EQUIPMENT_CRAFT_SECONDS,
      startedAt: Date.now(),
    });
    this.events.emit('production:manualCraftQueued', { kind: 'equipment', templateId, quantity: safeQuantity });
    return { success: true, message: `已加入手作队列：装备 ×${safeQuantity}` };
  }

  getForgeEquipmentFailureReason(templateId: string, qualityMode: CraftQualityMode = 'random', planetId: PlanetId = this.state.combat.currentPlanet): string | null {
    if (!this.equipmentSystem) return '装备系统未就绪';
    if (!this.hasUsableBuildingForDevice('forge', planetId)) return '当前星球缺少可用锻造台';
    if (this.state.forgeCraftJobs.some(job => job.planetId === planetId)) return '当前星球锻造台正在打造';
    return this.equipmentSystem.getCraftFailureReasonForQuantity(templateId, { qualityMode }, 1);
  }

  startForgeEquipmentCraft(templateId: string, qualityMode: CraftQualityMode = 'random', planetId: PlanetId = this.state.combat.currentPlanet): CraftActionResult {
    if (!this.equipmentSystem) return { success: false, message: '装备系统未就绪' };
    this.ensureCraftState();
    const reason = this.getForgeEquipmentFailureReason(templateId, qualityMode, planetId);
    if (reason) return { success: false, message: reason };
    const reserveReason = this.equipmentSystem.reserveCraftMaterials(templateId, { qualityMode });
    if (reserveReason) return { success: false, message: reserveReason };
    this.state.forgeCraftJobs.push({
      id: this.generateCraftJobId('forge_equipment'),
      templateId,
      qualityMode,
      planetId,
      remaining: FORGE_EQUIPMENT_CRAFT_SECONDS,
      duration: FORGE_EQUIPMENT_CRAFT_SECONDS,
      startedAt: Date.now(),
    });
    this.state.forgeAutomation.lastStopReason = null;
    this.events.emit('production:forgeCraftStarted', { templateId, qualityMode, planetId });
    return { success: true, message: '锻造台已开始打造装备' };
  }

  toggleForgeAutomation(
    enabled: boolean,
    templateId: string,
    qualityMode: CraftQualityMode = 'random',
    planetId: PlanetId = this.state.combat.currentPlanet,
  ): CraftActionResult {
    this.ensureCraftState();
    this.state.forgeAutomation.enabled = enabled;
    this.state.forgeAutomation.templateId = enabled ? templateId : null;
    this.state.forgeAutomation.qualityMode = qualityMode;
    this.state.forgeAutomation.planetId = enabled ? planetId : null;
    this.state.forgeAutomation.lastStopReason = null;

    if (!enabled) return { success: true, message: '已关闭自动打造' };
    if (!this.state.forgeCraftJobs.some(job => job.planetId === planetId)) {
      const result = this.startForgeEquipmentCraft(templateId, qualityMode, planetId);
      if (!result.success) {
        this.state.forgeAutomation.enabled = false;
        this.state.forgeAutomation.lastStopReason = result.message;
      }
      return result;
    }
    return { success: true, message: '已开启自动打造' };
  }

  private buildSummary(building: Building): ProductionBuildingSummary {
    const config = this.mapSystem?.getBuildingConfig(building.type);
    const adjacencyMultiplier = this.mapSystem?.getAdjacencyMultiplier(building) ?? 1;
    const hpRatio = building.maxHp > 0 ? building.hp / building.maxHp : 0;
    const hpEfficiency = hpRatio >= 0.5 ? 1 : Math.max(0, hpRatio * 2);
    const techMultiplier = this.getProductionSpeedMultiplier() * this.getProductionOutputMultiplier();
    const operational = this.isBuildingOperational(building);

    const effectiveRate: Record<string, number> = {};
    if (config && operational) {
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
      operational,
      paused: building.paused,
      storedResources: { ...building.storedResources },
      productionPerMin: config?.productionPerMin ?? {},
      consumePerMin: config?.consumePerMin ?? {},
      adjacencyMultiplier,
      hpEfficiency,
      effectiveRate,
    };
  }

  private ensureCraftState(): void {
    this.state.manualCraftQueue ??= [];
    this.state.forgeCraftJobs ??= [];
    this.state.forgeAutomation ??= {
      enabled: false,
      templateId: null,
      qualityMode: 'random',
      planetId: null,
      lastStopReason: null,
    };
  }

  private processManualCraftQueue(dt: number): void {
    this.ensureCraftState();
    let remainingDt = dt;
    while (remainingDt > 0 && this.state.manualCraftQueue.length > 0) {
      const job = this.state.manualCraftQueue[0];
      if (!job) return;
      job.remaining -= remainingDt;
      if (job.remaining > 0) return;

      remainingDt = Math.abs(job.remaining);
      this.completeManualCraftUnit(job);
      job.quantity -= 1;

      if (job.quantity <= 0) {
        this.state.manualCraftQueue.shift();
      } else {
        job.remaining = job.duration;
        job.startedAt = Date.now();
      }
    }
  }

  private processForgeCraftJobs(dt: number): void {
    this.ensureCraftState();
    for (let i = this.state.forgeCraftJobs.length - 1; i >= 0; i -= 1) {
      const job = this.state.forgeCraftJobs[i];
      if (!job) continue;
      job.remaining -= dt;
      if (job.remaining > 0) continue;

      this.equipmentSystem?.completeQueuedCraft(job.templateId, { qualityMode: job.qualityMode as CraftQualityMode });
      this.state.forgeCraftJobs.splice(i, 1);
      this.events.emit('production:forgeCraftCompleted', {
        templateId: job.templateId,
        qualityMode: job.qualityMode,
        planetId: job.planetId,
      });

      const automation = this.state.forgeAutomation;
      if (
        automation.enabled
        && automation.templateId === job.templateId
        && automation.planetId === job.planetId
      ) {
        const result = this.startForgeEquipmentCraft(
          automation.templateId,
          automation.qualityMode as CraftQualityMode,
          automation.planetId,
        );
        if (!result.success) {
          automation.enabled = false;
          automation.lastStopReason = result.message;
        }
      }
    }
  }

  private completeManualCraftUnit(job: NonNullable<PlayerState['manualCraftQueue'][number]>): void {
    if (job.kind === 'equipment' && job.templateId && this.equipmentSystem) {
      this.equipmentSystem.completeQueuedCraft(job.templateId, { qualityMode: (job.qualityMode ?? 'random') as CraftQualityMode });
      this.events.emit('production:manualCraftCompleted', { kind: 'equipment', templateId: job.templateId });
      return;
    }

    if (job.kind === 'recipe' && job.recipeId) {
      const recipe = this.recipes[job.recipeId];
      if (!recipe) return;
      for (const [itemId, amount] of Object.entries(recipe.output)) {
        addToInventory(this.state, itemId, getItemName(itemId), amount, this.guessInventoryType(itemId));
      }
      this.events.emit('production:manualCraftCompleted', { kind: 'recipe', recipeId: job.recipeId });
    }
  }

  private normalizeManualQuantity(quantity: number): number {
    return Math.floor(Number.isFinite(quantity) ? quantity : 1);
  }

  private getSpendableAmount(itemId: string): number {
    if (itemId === 'starCoins') return this.state.currency.starCoins;
    if (itemId === 'spiritStones') return this.state.currency.spiritStones;
    if (itemId === 'daoYun') return this.state.currency.daoYun ?? 0;
    return this.state.inventory.items[itemId]?.quantity ?? 0;
  }

  private spendItem(itemId: string, amount: number): void {
    if (itemId === 'starCoins') {
      this.state.currency.starCoins -= amount;
      return;
    }
    if (itemId === 'spiritStones') {
      this.state.currency.spiritStones -= amount;
      return;
    }
    if (itemId === 'daoYun') {
      this.state.currency.daoYun = (this.state.currency.daoYun ?? 0) - amount;
      return;
    }
    const item = this.state.inventory.items[itemId];
    if (!item) return;
    item.quantity -= amount;
    if (item.quantity <= 0) delete this.state.inventory.items[itemId];
  }

  private guessInventoryType(itemId: string): Parameters<typeof addToInventory>[4] {
    if (itemId.includes('pill')) return 'pill';
    if (itemId.includes('blueprint')) return 'blueprint';
    if (itemId.includes('Stone') || itemId.includes('stone')) return 'material';
    if (itemId.includes('catalyst')) return 'material';
    return 'resource';
  }

  private generateCraftJobId(prefix: string): string {
    this.craftJobCounter += 1;
    return `${prefix}_${Date.now()}_${this.craftJobCounter}`;
  }

  private getFirstOperationalBuilding(deviceType: DeviceType, planetId: string): Building | null {
    if (!this.mapSystem) return null;
    const buildingType = DEVICE_TO_BUILDING[deviceType];
    if (!buildingType) return null;
    return this.mapSystem
      .getBuildingsOnPlanet(planetId as PlanetId)
      .find(building => building.type === buildingType && this.isBuildingOperational(building)) ?? null;
  }

  private isBuildingOperational(building: Building): boolean {
    return building.hp > 0 && (!building.constructionEndsAt || Date.now() >= building.constructionEndsAt);
  }

  private getBuildingName(buildingType: BuildingType): string {
    return this.mapSystem?.getBuildingConfig(buildingType)?.name ?? buildingType;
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
}

/**
 * 星渊仙途 - 天气系统
 *
 * 职责：
 * - 60分钟周期轮转 + 概率触发机制
 * - 每个星球独立天气状态
 * - 天气对采集的影响：特殊天气解锁专属资源
 * - 双天气叠加：混沌星可同时存在 space_rift + thunderstorm
 *
 * 设计参考：02-星球与资源系统.md 天气部分
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId, RealmName } from '../core/GameState';
import planetConfig from '../config/planet-config.json';

/** 天气类型（使用 GameState 中的定义） */
export type WeatherType = import('../core/GameState').WeatherType;

/** 天气干预结果 */
export interface WeatherInterventionResult {
  success: boolean;
  reason?: string;
}

/** 天气干预可行性检查结果 */
export interface WeatherInterventionCheck {
  can: boolean;
  reason?: string;
}


/** 天气-建筑联动效果（设计文档02 §5.5） */
export interface WeatherBuildingEffect {
  /** 建筑产出倍率（按建筑类型名称），1.0=无影响，>1=加成，<1=减产 */
  productionMultipliers: Record<string, number>;
  /** 建筑每分钟受损百分比（按最大生命值），0=无伤害 */
  damageRatePerMin: number;
  /** 视野额外范围（格），0=无加成 */
  visionBonus: number;
}

/** 境界级别索引 */
export const REALM_ORDER: RealmName[] = ['练气', '筑基', '金丹', '元婴', '化神', '渡劫', '无限'];

/** 天气干预消耗 */
export const INTERVENTION_COST = 100; // 星尘×100
export const INTERVENTION_DURATION = 600; // 10分钟（秒）

const WEATHER_CYCLE_SECONDS = 60 * 60;
const WEATHER_CYCLE_MS = WEATHER_CYCLE_SECONDS * 1000;
const LEGACY_INITIAL_WEATHER_DELAY_MS = 5 * 60 * 1000;
const LEGACY_TIMER_TOLERANCE_MS = 30 * 1000;

/** 天气配置 */
interface WeatherConfig {
  type: WeatherType;
  name: string;
  gatherMultiplier: number;
  icon: string;
}

interface WeatherDurationRange {
  min: number;
  max: number;
}

interface WeatherChanceEntry {
  type: WeatherType;
  chance: number;
}

export interface WeatherChanceInfo extends WeatherChanceEntry {
  name: string;
  icon: string;
  gatherMultiplier: number;
}

interface PlanetWeatherConfig {
  weatherTable?: Array<{ type?: string; chance?: number }>;
}

/** 天气定义 */
const WEATHER_CONFIGS: WeatherConfig[] = [
  { type: 'normal',      name: '晴朗',     gatherMultiplier: 1.0, icon: '☀' },
  { type: 'rain',        name: '小雨',     gatherMultiplier: 1.2, icon: '🌧' },
  { type: 'thunderstorm', name: '雷暴',    gatherMultiplier: 1.5, icon: '⛈' },
  { type: 'spatialRift', name: '空间裂缝',  gatherMultiplier: 2.0, icon: '🌀' },
  { type: 'eruption',    name: '火山喷发',  gatherMultiplier: 1.5, icon: '🌋' },
  { type: 'blizzard',    name: '暴风雪',   gatherMultiplier: 1.8, icon: '❄' },
  { type: 'cloudSea',    name: '云海',     gatherMultiplier: 2.5, icon: '☁' },
  { type: 'voidRift',    name: '虚空裂缝',  gatherMultiplier: 3.0, icon: '🕳' },
  { type: 'divineDescent', name: '神陨',     gatherMultiplier: 3.5, icon: '💫' },
  { type: 'xumingShift',  name: '虚明变移',  gatherMultiplier: 4.0, icon: '🌌' },
];


/**
 * 天气-建筑联动效果表（设计文档02 §5.5）
 *
 * | 天气 | 对建筑的影响 |
 * |------|------------|
 * | 小雨 | 灵田设施产出+20% |
 * | 雷暴 | 防御塔攻击+20%，建筑每分钟受损 1.5% 生命 |
 * | 空间裂缝 | 建筑每分钟受损2%生命 |
 * | 火山喷发 | 建筑每分钟受损5%生命 |
 * | 暴风雪 | 生产建筑速度-20% |
 * | 云海 | 瞭望塔视野+2格 |
 * | 虚空裂缝 | 建筑每分钟受损8%生命 |
 */
export const WEATHER_BUILDING_EFFECTS: Record<string, WeatherBuildingEffect> = {
  normal:        { productionMultipliers: {},                                               damageRatePerMin: 0, visionBonus: 0 },
  rain:          { productionMultipliers: { farm_building: 1.2 },                          damageRatePerMin: 0, visionBonus: 0 },
  thunderstorm:  { productionMultipliers: { defense_tower: 1.2 },                          damageRatePerMin: 1.5, visionBonus: 0 },
  spatialRift:   { productionMultipliers: {},                                              damageRatePerMin: 2, visionBonus: 0 },
  eruption:      { productionMultipliers: {},                                              damageRatePerMin: 5, visionBonus: 0 },
  blizzard:      { productionMultipliers: { miner: 0.8, farm_building: 0.8, smelter: 0.8, distiller: 0.8, extractor: 0.8, alchemy_furnace: 0.8, refining_station: 0.8, forging_station: 0.8 }, damageRatePerMin: 0, visionBonus: 0 },
  cloudSea:      { productionMultipliers: {},                                              damageRatePerMin: 0, visionBonus: 2 },
  voidRift:      { productionMultipliers: {},                                              damageRatePerMin: 8, visionBonus: 0 },
  divineDescent: { productionMultipliers: {},                                              damageRatePerMin: 0, visionBonus: 0 },
  xumingShift:   { productionMultipliers: {},                                              damageRatePerMin: 0, visionBonus: 0 },
};

/** 各星球可能出现的天气 */
const PLANET_WEATHERS: Record<PlanetId, WeatherType[]> = {
  origin:   ['normal', 'rain'],
  xuantie:  ['normal', 'rain', 'thunderstorm'],
  lingzhi:  ['normal', 'rain', 'thunderstorm'],
  youming:  ['normal', 'spatialRift'],
  tianjing: ['normal', 'thunderstorm'],
  huoshan:  ['normal', 'eruption'],
  bingfeng: ['normal', 'blizzard'],
  hundun:   ['normal', 'spatialRift', 'voidRift', 'thunderstorm'],
  fukong:   ['normal', 'cloudSea'],
  shenyuan: ['normal', 'voidRift', 'spatialRift'],
  shenyu:   ['normal', 'spatialRift', 'cloudSea'],
  xuming:   ['normal', 'voidRift', 'cloudSea'],
};

const PLANET_SPECIAL_WEATHER_CHANCES: Record<PlanetId, number> = {
  origin: 0.2,
  xuantie: 0.3,
  lingzhi: 0.4,
  youming: 0.15,
  tianjing: 0.2,
  huoshan: 0.15,
  bingfeng: 0.2,
  hundun: 0.3,
  fukong: 0.25,
  shenyuan: 0.1,
  shenyu: 0.2,
  xuming: 0.25,
};

const WEATHER_DURATION_RANGES: Partial<Record<WeatherType, WeatherDurationRange>> = {
  rain: { min: 30 * 60, max: 50 * 60 },
  thunderstorm: { min: 15 * 60, max: 30 * 60 },
  spatialRift: { min: 10 * 60, max: 20 * 60 },
  eruption: { min: 10 * 60, max: 20 * 60 },
  blizzard: { min: 20 * 60, max: 40 * 60 },
  cloudSea: { min: 15 * 60, max: 30 * 60 },
  voidRift: { min: 5 * 60, max: 15 * 60 },
};

const DEFAULT_SPECIAL_WEATHER_DURATION: WeatherDurationRange = {
  min: 10 * 60,
  max: 20 * 60,
};

const PLANET_CONFIG_DATA = planetConfig as { planets: Partial<Record<PlanetId, PlanetWeatherConfig>> };

function getConfiguredWeatherTable(planetId: PlanetId): WeatherChanceEntry[] | undefined {
  const rawTable = PLANET_CONFIG_DATA.planets[planetId]?.weatherTable;
  if (!Array.isArray(rawTable) || rawTable.length === 0) return undefined;

  const allowedWeathers = PLANET_WEATHERS[planetId] ?? ['normal'];
  const table = rawTable
    .filter((entry): entry is WeatherChanceEntry => {
      return typeof entry.type === 'string' &&
        allowedWeathers.includes(entry.type as WeatherType) &&
        typeof entry.chance === 'number' &&
        Number.isFinite(entry.chance) &&
        entry.chance > 0;
    })
    .map(entry => ({ type: entry.type as WeatherType, chance: entry.chance }));

  const totalChance = table.reduce((sum, entry) => sum + entry.chance, 0);
  if (table.length === 0 || totalChance <= 0) return undefined;

  return table.map(entry => ({ ...entry, chance: entry.chance / totalChance }));
}

export class WeatherSystem implements GameSystem {
  readonly name = 'Weather';

  private state: PlayerState;
  private events: EventBus;

  /** 天气更新计时器（秒） */
  private updateTimer = 0;
  /** 天气检查间隔（秒） */
  private readonly CHECK_INTERVAL = 60;

  /** 天气干预中的星球集合（干预期间自然天气暂停） */
  private interventionPlanets: Set<PlanetId> = new Set();

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
    this.normalizeInitialWeatherSchedule();
  }

  private normalizeInitialWeatherSchedule(): void {
    const weather = this.state.weather;
    const nextEventAt = weather.nextWeatherEventAt;

    if (!Number.isFinite(nextEventAt) || nextEventAt <= 0) {
      this.scheduleNextWeatherCycle(Date.now());
      return;
    }

    const legacyInitialEventAt = this.state.createdAt + LEGACY_INITIAL_WEATHER_DELAY_MS;
    const isLegacyInitialTimer = Math.abs(nextEventAt - legacyInitialEventAt) <= LEGACY_TIMER_TOLERANCE_MS;
    if (!isLegacyInitialTimer) return;

    const now = Date.now();
    const firstCycleAt = this.state.createdAt + WEATHER_CYCLE_MS;
    weather.nextWeatherEventAt = firstCycleAt > now ? firstCycleAt : now + WEATHER_CYCLE_MS;
  }

  private scheduleNextWeatherCycle(now: number): void {
    this.state.weather.nextWeatherEventAt = now + WEATHER_CYCLE_MS;
  }

  /**
   * 每帧更新
   */
  update(dt: number): void {
    this.updateTimer += dt;
    if (this.updateTimer >= this.CHECK_INTERVAL) {
      this.updateTimer -= this.CHECK_INTERVAL;
      this.checkWeatherChanges();
    }

    // 更新天气倒计时
    this.updateWeatherDurations(dt);
  }

  /**
   * 更新天气持续时间
   */
  private updateWeatherDurations(dt: number): void {
    const weather = this.state.weather;
    const validPlanetIds = Object.keys(weather.weatherRemaining)
      .filter((k): k is PlanetId => k in this.state.planets);

    for (const planetId of validPlanetIds) {
      const planet = this.state.planets[planetId];
      if (!planet) continue;

      // 更新主天气剩余时间
      const primaryRemaining = weather.weatherRemaining[planetId] ?? 0;
      if (primaryRemaining > 0) {
        const newRemaining = Math.max(0, primaryRemaining - dt);
        weather.weatherRemaining[planetId] = newRemaining;
        planet.weatherRemaining = newRemaining;

        // 主天气结束
        if (newRemaining <= 0) {
          this.interventionPlanets.delete(planetId);
          weather.currentWeathers[planetId] = 'normal';
          planet.currentWeather = 'normal';
        }
      }

      // 更新次天气剩余时间
      const secondaryRemaining = weather.secondaryWeatherRemaining[planetId] ?? 0;
      if (secondaryRemaining > 0) {
        const newSecondary = Math.max(0, secondaryRemaining - dt);
        weather.secondaryWeatherRemaining[planetId] = newSecondary;
        planet.secondaryWeatherRemaining = newSecondary;

        // 次天气结束
        if (newSecondary <= 0) {
          weather.secondaryWeathers[planetId] = 'normal';
          planet.secondaryWeather = 'normal';
        }
      }
    }
  }

  /**
   * 检查天气变化
   */
  private checkWeatherChanges(): void {
    const now = Date.now();
    const weather = this.state.weather;

    // 检查是否到了天气事件触发时间
    if (now < weather.nextWeatherEventAt) return;

    // 设置下次天气事件时间（60分钟后）
    this.scheduleNextWeatherCycle(now);

    // 每个已解锁星球独立判定本周期天气（排除干预中的星球）
    const unlockedPlanets = (Object.keys(this.state.planets) as PlanetId[])
      .filter(id => this.state.planets[id].unlocked && !this.interventionPlanets.has(id));

    for (const planetId of unlockedPlanets) {
      const weatherType = this.rollWeather(planetId);

      if (weatherType === 'normal') {
        this.clearWeather(planetId);
        continue;
      }

      const duration = this.getNaturalWeatherDuration(weatherType);
      this.setWeather(planetId, weatherType, duration);

      // 混沌星有 30% 概率触发双天气（space_rift + thunderstorm 叠加）
      if (this.canDualWeather(planetId) && weatherType === 'spatialRift') {
        if (Math.random() < 0.3) {
          this.setWeather(planetId, 'thunderstorm', duration, 'secondary');
        }
      } else if (this.canDualWeather(planetId) && weatherType === 'thunderstorm') {
        if (Math.random() < 0.3) {
          this.setWeather(planetId, 'spatialRift', duration, 'secondary');
        }
      }
    }
  }

  /**
   * 随机选择天气
   */
  private rollWeather(planetId: PlanetId): WeatherType {
    return this.rollWeatherTable(this.getWeatherChanceTable(planetId));
  }

  private rollWeatherTable(table: WeatherChanceEntry[]): WeatherType {
    const roll = Math.random();
    let cumulative = 0;

    for (const entry of table) {
      cumulative += entry.chance;
      if (roll < cumulative) return entry.type;
    }

    return table[table.length - 1]?.type ?? 'normal';
  }

  private getWeatherChanceTable(planetId: PlanetId): WeatherChanceEntry[] {
    const configuredTable = getConfiguredWeatherTable(planetId);
    if (configuredTable) return configuredTable;

    const possibleWeathers = PLANET_WEATHERS[planetId] ?? ['normal'];
    const specialWeathers = possibleWeathers.filter(weatherType => weatherType !== 'normal');
    if (specialWeathers.length === 0) return [{ type: 'normal', chance: 1 }];

    const specialChance = Math.max(0, Math.min(1, PLANET_SPECIAL_WEATHER_CHANCES[planetId] ?? 0));
    const perSpecialWeatherChance = specialChance / specialWeathers.length;

    return [
      { type: 'normal', chance: 1 - specialChance },
      ...specialWeathers.map(type => ({ type, chance: perSpecialWeatherChance })),
    ];
  }

  private getNaturalWeatherDuration(weatherType: WeatherType): number {
    const range = WEATHER_DURATION_RANGES[weatherType] ?? DEFAULT_SPECIAL_WEATHER_DURATION;
    return range.min + Math.random() * (range.max - range.min);
  }

  private clearWeather(planetId: PlanetId): void {
    const weather = this.state.weather;
    const planet = this.state.planets[planetId];
    const hasPrimaryWeather = this.getCurrentWeather(planetId) !== 'normal' ||
      (weather.weatherRemaining[planetId] ?? 0) > 0;
    const hasSecondaryWeather = this.getSecondaryWeather(planetId) !== 'normal' ||
      (weather.secondaryWeatherRemaining[planetId] ?? 0) > 0;

    if (hasPrimaryWeather) {
      this.setWeather(planetId, 'normal', 0);
    } else {
      weather.weatherRemaining[planetId] = 0;
      if (planet) planet.weatherRemaining = 0;
    }

    if (hasSecondaryWeather) {
      this.clearSecondaryWeather(planetId);
    }
  }

  /**
   * 设置天气
   */
  private setWeather(planetId: PlanetId, weatherType: WeatherType, duration = 0, slot: 'primary' | 'secondary' = 'primary'): void {
    if (slot === 'secondary') {
      this.setSecondaryWeather(planetId, weatherType, duration);
      return;
    }

    const weather = this.state.weather;
    const planet = this.state.planets[planetId];

    weather.currentWeathers[planetId] = weatherType;
    weather.weatherRemaining[planetId] = duration;

    if (planet) {
      planet.currentWeather = weatherType;
      planet.weatherRemaining = duration;
    }

    this.events.emit('planet:weatherChanged', { planetId, weather: weatherType });
  }

  /**
   * 设置次要天气（双天气用）
   */
  private setSecondaryWeather(planetId: PlanetId, weatherType: WeatherType, duration = 0): void {
    const weather = this.state.weather;
    const planet = this.state.planets[planetId];

    weather.secondaryWeathers[planetId] = weatherType;
    weather.secondaryWeatherRemaining[planetId] = duration;

    if (planet) {
      planet.secondaryWeather = weatherType;
      planet.secondaryWeatherRemaining = duration;
    }

    this.events.emit('planet:secondaryWeatherChanged', { planetId, secondaryWeather: weatherType });
  }

  /**
   * 清除次要天气
   */
  private clearSecondaryWeather(planetId: PlanetId): void {
    const weather = this.state.weather;
    const planet = this.state.planets[planetId];

    weather.secondaryWeathers[planetId] = 'normal';
    weather.secondaryWeatherRemaining[planetId] = 0;

    if (planet) {
      planet.secondaryWeather = 'normal';
      planet.secondaryWeatherRemaining = 0;
    }
  }


  // ==================== 双天气逻辑 ====================

  /**
   * 是否支持双天气（仅混沌星）
   */
  private canDualWeather(planetId: PlanetId): boolean {
    return planetId === 'hundun';
  }

  /**
   * 是否为有效的双天气组合（仅 space_rift + thunderstorm）
   */
  private isDualWeatherCombo(w1: WeatherType, w2: WeatherType): boolean {
    return (w1 === 'spatialRift' && w2 === 'thunderstorm') ||
           (w1 === 'thunderstorm' && w2 === 'spatialRift');
  }

  /**
   * 判断当前是否有双天气激活
   */
  hasDualWeather(planetId: PlanetId): boolean {
    if (!this.canDualWeather(planetId)) return false;
    const primary = this.getCurrentWeather(planetId);
    const secondary = this.getSecondaryWeather(planetId);
    return primary !== 'normal' && secondary !== 'normal' &&
           this.isDualWeatherCombo(primary, secondary);
  }

  /**
   * 获取有效采集倍率（双天气时相乘）
   */
  getEffectiveGatherMultiplier(planetId: PlanetId): number {
    const primary = this.getCurrentWeather(planetId);
    const secondary = this.getSecondaryWeather(planetId);

    let multiplier = 1.0;
    const primaryConfig = this.getWeatherConfig(primary);
    if (primaryConfig) multiplier *= primaryConfig.gatherMultiplier;

    if (secondary !== 'normal') {
      const secondaryConfig = this.getWeatherConfig(secondary);
      if (secondaryConfig) multiplier *= secondaryConfig.gatherMultiplier;

    }

    return multiplier;
  }

  /**
   * 获取对道韵产出倍率（双天气时额外×2）
   */
  getDaoYunMultiplier(planetId: PlanetId): number {
    return this.hasDualWeather(planetId) ? 2.0 : 1.0;
  }


  // ==================== 天气-建筑交互（设计文档02 §5.5） ====================

  /**
   * 获取指定星球当前天气对建筑的影响（双天气时合并效果）
   */
  getWeatherBuildingEffects(planetId: PlanetId): WeatherBuildingEffect {
    const primary = this.getCurrentWeather(planetId);
    const secondary = this.getSecondaryWeather(planetId);

    const primaryEffects = WEATHER_BUILDING_EFFECTS[primary] ?? WEATHER_BUILDING_EFFECTS['normal']!;

    if (secondary === 'normal') {
      return primaryEffects;
    }

    // 双天气：合并效果
    const secondaryEffects = WEATHER_BUILDING_EFFECTS[secondary] ?? WEATHER_BUILDING_EFFECTS['normal']!;

    return {
      // productionMultipliers 合并（相同键取最大值）
      productionMultipliers: {
        ...primaryEffects.productionMultipliers,
        ...secondaryEffects.productionMultipliers,
      },
      // damageRatePerMin 相加
      damageRatePerMin: primaryEffects.damageRatePerMin + secondaryEffects.damageRatePerMin,
      // visionBonus 取最大值
      visionBonus: Math.max(primaryEffects.visionBonus, secondaryEffects.visionBonus),
    };
  }

  /**
   * 获取天气对指定建筑类型的产出倍率
   *
   * @param planetId 星球ID
   * @param buildingType 建筑类型（如 'farm_building'）
   * @returns 产出倍率（1.0=无影响，1.2=+20%，0.8=-20%）
   */
  getWeatherProductionMultiplier(planetId: PlanetId, buildingType: string): number {
    const effects = this.getWeatherBuildingEffects(planetId);
    return effects.productionMultipliers[buildingType] ?? 1.0;
  }

  /**
   * 获取天气对建筑的持续损伤速率（%最大生命值/分钟）
   *
   * @returns 0 表示无持续损伤
   */
  getWeatherDamageRatePerMin(planetId: PlanetId): number {
    return this.getWeatherBuildingEffects(planetId).damageRatePerMin;
  }

  /**
   * 获取天气视野加成（格）
   */
  getWeatherVisionBonus(planetId: PlanetId): number {
    return this.getWeatherBuildingEffects(planetId).visionBonus;
  }

  /**
   * 获取天气配置
   */
  getWeatherConfig(weatherType: WeatherType): WeatherConfig | undefined {
    return WEATHER_CONFIGS.find(w => w.type === weatherType);
  }

  /**
   * 获取当前星球主要天气
   */
  getCurrentWeather(planetId: PlanetId): WeatherType {
    return this.state.weather.currentWeathers[planetId] ?? 'normal';
  }

  /**
   * 获取当前星球次要天气
   */
  getSecondaryWeather(planetId: PlanetId): WeatherType {
    return this.state.weather.secondaryWeathers[planetId] ?? 'normal';
  }

  /**
   * 获取天气采集倍率（兼容旧接口，调用 getEffectiveGatherMultiplier）
   */
  getWeatherGatherMultiplier(planetId: PlanetId): number {
    return this.getEffectiveGatherMultiplier(planetId);
  }

  /**
   * 检查资源是否需要特定天气
   */
  isWeatherRequired(planetId: PlanetId, weatherRequired: string): boolean {
    const currentWeather = this.getCurrentWeather(planetId);
    if (currentWeather === weatherRequired) return true;
    // 双天气时也检查次天气
    if (this.hasDualWeather(planetId)) {
      return this.getSecondaryWeather(planetId) === weatherRequired;
    }
    return false;
  }

  /**
   * 获取所有天气配置
   */
  getAllWeatherConfigs(): WeatherConfig[] {
    return WEATHER_CONFIGS;
  }

  /**
   * 获取指定星球可用的天气类型列表
   */
  getAvailableWeathers(planetId: PlanetId): WeatherType[] {
    return PLANET_WEATHERS[planetId] ?? ['normal'];
  }

  getWeatherChanceInfo(planetId: PlanetId): WeatherChanceInfo[] {
    return this.getWeatherChanceTable(planetId).map(entry => {
      const config = this.getWeatherConfig(entry.type);
      return {
        type: entry.type,
        chance: entry.chance,
        name: config?.name ?? entry.type,
        icon: config?.icon ?? '',
        gatherMultiplier: config?.gatherMultiplier ?? 1,
      };
    });
  }

  /**
   * 检查是否可以干预天气（用于 UI 查询）
   */
  canInterveneWeather(planetId: PlanetId, weatherType: WeatherType): WeatherInterventionCheck {
    // 检查境界（化神期及以上）
    const currentRealmIndex = REALM_ORDER.indexOf(this.state.realm.realm);
    const requiredRealmIndex = REALM_ORDER.indexOf('化神');
    if (currentRealmIndex < requiredRealmIndex) {
      return { can: false, reason: '需要化神期及以上境界才能使用天气干预' };
    }

    // 检查星球是否已解锁
    if (!this.state.planets[planetId]?.unlocked) {
      return { can: false, reason: '该星球未解锁' };
    }

    // 检查天气类型在该星球是否可用
    const possibleWeathers = PLANET_WEATHERS[planetId] ?? [];
    if (weatherType !== 'normal' && !possibleWeathers.includes(weatherType)) {
      return { can: false, reason: `该天气在${this.state.planets[planetId]?.name ?? planetId}不可用` };
    }

    // 检查星尘库存
    const starDust = this.state.inventory.items['star_dust'];
    const dustQuantity = starDust?.quantity ?? 0;
    if (dustQuantity < INTERVENTION_COST) {
      return { can: false, reason: `需要星尘×${INTERVENTION_COST}（当前：${dustQuantity}）` };
    }

    return { can: true };
  }

  /**
   * 天气干预：化神期解锁，消耗星尘100主动触发指定天气（持续10分钟）
   *
   * 混沌星干预时，如果已有自然天气且为有效的双天气组合，
   * 不覆盖已有天气，而是将干预天气设为次要天气叠加
   */
  interveneWeather(planetId: PlanetId, weatherType: WeatherType): WeatherInterventionResult {
    const check = this.canInterveneWeather(planetId, weatherType);
    if (!check.can) {
      return { success: false, reason: check.reason };
    }

    // 消耗星尘（canInterveneWeather 已做校验，此处二次安全校验防止竞态）
    const starDust = this.state.inventory.items['star_dust'];
    if (!starDust || (starDust.quantity ?? 0) < INTERVENTION_COST) {
      return { success: false, reason: `星尘不足，需要×${INTERVENTION_COST}，当前×${starDust?.quantity ?? 0}` };
    }
    starDust.quantity -= INTERVENTION_COST;
    if (starDust.quantity <= 0) {
      delete this.state.inventory.items['star_dust'];
    }

    // 检查是否需要在混沌星叠加（已有自然天气且为有效双天气组合）
    const existingWeather = this.getCurrentWeather(planetId);
    if (
      this.canDualWeather(planetId) &&
      existingWeather !== 'normal' &&
      existingWeather !== weatherType &&
      this.isDualWeatherCombo(existingWeather, weatherType)
    ) {
      // 已有自然天气且可叠加：设为次天气
      this.interventionPlanets.add(planetId);
      this.setSecondaryWeather(planetId, weatherType, INTERVENTION_DURATION);

      this.events.emit('weather:intervention', {
        planetId,
        weather: weatherType,
        duration: INTERVENTION_DURATION,
        slot: 'secondary',
      });

      this.events.emit('weather:dualActivated', {
        planetId,
        primaryWeather: existingWeather,
        secondaryWeather: weatherType,
      });

      return { success: true };
    }

    // 普通干预：覆盖主天气
    this.interventionPlanets.add(planetId);

    // 如果有次天气（双天气中的另一个），先清除
    if (this.getSecondaryWeather(planetId) !== 'normal') {
      this.clearSecondaryWeather(planetId);
    }

    // 设置天气持续10分钟（干预优先级高于自然天气）
    this.setWeather(planetId, weatherType, INTERVENTION_DURATION);

    this.events.emit('weather:intervention', {
      planetId,
      weather: weatherType,
      duration: INTERVENTION_DURATION,
      slot: 'primary',
    });

    return { success: true };
  }

  /**
   * 检查星球是否处于天气干预中
   */
  isInterventionActive(planetId: PlanetId): boolean {
    return this.interventionPlanets.has(planetId);
  }

  /**
   * 获取所有干预中的星球
   */
  getInterventionPlanets(): PlanetId[] {
    return Array.from(this.interventionPlanets);
  }

  reset(): void {
    this.updateTimer = 0;
    const weather = this.state.weather;
    for (const planetId of this.interventionPlanets) {
      // 清理主天气
      weather.currentWeathers[planetId] = 'normal';
      weather.weatherRemaining[planetId] = 0;
      // 清理次天气
      weather.secondaryWeathers[planetId] = 'normal';
      weather.secondaryWeatherRemaining[planetId] = 0;

      const planet = this.state.planets[planetId];
      if (planet) {
        planet.currentWeather = 'normal';
        planet.weatherRemaining = 0;
        planet.secondaryWeather = 'normal';
        planet.secondaryWeatherRemaining = 0;
      }
    }
    this.interventionPlanets.clear();
  }
}

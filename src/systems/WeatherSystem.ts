/**
 * 星渊仙途 - 天气系统
 *
 * 职责：
 * - 60分钟周期轮转 + 概率触发机制
 * - 每个星球独立天气状态
 * - 天气对采集的影响：特殊天气解锁专属资源
 *
 * 设计参考：02-星球与资源系统.md 天气部分
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId, RealmName } from '../core/GameState';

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

/** 天气配置 */
interface WeatherConfig {
  type: WeatherType;
  name: string;
  gatherMultiplier: number;
  icon: string;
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
  hundun:   ['normal', 'spatialRift', 'voidRift'],
  fukong:   ['normal', 'cloudSea'],
  shenyuan: ['normal', 'voidRift', 'spatialRift'],
  shenyu:   ['normal', 'spatialRift', 'cloudSea'],
  xuming:   ['normal', 'voidRift', 'cloudSea'],
};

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
      const remaining = weather.weatherRemaining[planetId];
      if (remaining > 0) {
        const newRemaining = Math.max(0, remaining - dt);
        weather.weatherRemaining[planetId] = newRemaining;

        // 同步到星球状态
        const planet = this.state.planets[planetId];
        if (planet) {
          planet.weatherRemaining = newRemaining;
        }

        // 天气结束
        if (newRemaining <= 0) {
          this.interventionPlanets.delete(planetId);
          this.setWeather(planetId, 'normal');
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

    // 设置下次天气事件时间（5-10分钟后）
    weather.nextWeatherEventAt = now + (300 + Math.random() * 300) * 1000;

    // 随机选择一个已解锁星球触发天气（排除干预中的星球）
    const unlockedPlanets = (Object.keys(this.state.planets) as PlanetId[])
      .filter(id => this.state.planets[id].unlocked && !this.interventionPlanets.has(id));

    if (unlockedPlanets.length === 0) return;

    const planetId = unlockedPlanets[Math.floor(Math.random() * unlockedPlanets.length)];
    if (!planetId) return;

    // 获取该星球可能出现的天气
    const possibleWeathers = PLANET_WEATHERS[planetId] ?? ['normal'];
    const weatherType = this.rollWeather(possibleWeathers);

    if (weatherType !== 'normal') {
      // 持续时间 2-5 分钟
      const duration = 120 + Math.random() * 180;
      this.setWeather(planetId, weatherType, duration);
    }
  }

  /**
   * 随机选择天气
   */
  private rollWeather(possibleWeathers: WeatherType[]): WeatherType {
    // 70% 概率保持晴朗
    if (Math.random() < 0.7) return 'normal';

    // 从可能的天气中随机选择
    const index = Math.floor(Math.random() * possibleWeathers.length);
    return possibleWeathers[index] ?? 'normal';
  }

  /**
   * 设置天气
   */
  private setWeather(planetId: PlanetId, weatherType: WeatherType, duration = 0): void {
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


  // ==================== 天气-建筑交互（设计文档02 §5.5） ====================

  /**
   * 获取指定星球当前天气对建筑的影响
   */
  getWeatherBuildingEffects(planetId: PlanetId): WeatherBuildingEffect {
    const weather = this.getCurrentWeather(planetId);
    return WEATHER_BUILDING_EFFECTS[weather] ?? WEATHER_BUILDING_EFFECTS['normal']!;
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
   * 获取当前星球天气
   */
  getCurrentWeather(planetId: PlanetId): WeatherType {
    return this.state.weather.currentWeathers[planetId] ?? 'normal';
  }

  /**
   * 获取天气采集倍率
   */
  getWeatherGatherMultiplier(planetId: PlanetId): number {
    const weatherType = this.getCurrentWeather(planetId);
    const config = this.getWeatherConfig(weatherType);
    return config?.gatherMultiplier ?? 1.0;
  }

  /**
   * 检查资源是否需要特定天气
   */
  isWeatherRequired(planetId: PlanetId, weatherRequired: string): boolean {
    const currentWeather = this.getCurrentWeather(planetId);
    return currentWeather === weatherRequired;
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

    // 标记为干预天气
    this.interventionPlanets.add(planetId);

    // 设置天气持续10分钟（干预优先级高于自然天气）
    this.setWeather(planetId, weatherType, INTERVENTION_DURATION);

    this.events.emit('weather:intervention', {
      planetId,
      weather: weatherType,
      duration: INTERVENTION_DURATION,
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
    // 清理干预状态
    const weather = this.state.weather;
    for (const planetId of this.interventionPlanets) {
      weather.currentWeathers[planetId] = 'normal';
      weather.weatherRemaining[planetId] = 0;
      const planet = this.state.planets[planetId];
      if (planet) {
        planet.currentWeather = 'normal';
        planet.weatherRemaining = 0;
      }
    }
    this.interventionPlanets.clear();
  }
}

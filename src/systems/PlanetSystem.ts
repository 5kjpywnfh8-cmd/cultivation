/**
 * 星渊仙途 - 星球管理系统
 *
 * 职责：
 * - 管理星球列表、解锁状态、当前所在星球
 * - 提供 switchPlanet(planetId) 切换
 * - 天气系统更新
 *
 * 设计参考：02-星球与资源系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId } from '../core/GameState';

export class PlanetSystem implements GameSystem {
  readonly name = 'Planet';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  /**
   * 每帧更新（天气逻辑已移至 WeatherSystem）
   */
  update(_dt: number): void {
    // PlanetSystem 不需要每帧更新
  }

  /**
   * 获取当前星球ID
   */
  getCurrentPlanet(): PlanetId {
    return this.state.combat.currentPlanet;
  }

  /**
   * 获取当前星球数据
   */
  getCurrentPlanetData() {
    return this.state.planets[this.getCurrentPlanet()];
  }

  /**
   * 切换星球
   */
  switchPlanet(planetId: PlanetId): boolean {
    const planet = this.state.planets[planetId];
    if (!planet || !planet.unlocked) return false;

    this.state.combat.currentPlanet = planetId;
    this.events.emit('planet:switched', { planetId });
    return true;
  }

  /**
   * 解锁星球
   */
  unlockPlanet(planetId: PlanetId): boolean {
    const planet = this.state.planets[planetId];
    if (!planet || planet.unlocked) return false;

    planet.unlocked = true;
    this.events.emit('planet:unlocked', { planetId });
    return true;
  }

  /**
   * 检查星球解锁条件
   *
   * 条件来源：02-星球与资源系统.md 0.2节
   * 起源星/玄铁星/灵植星: 初始
   * 幽冥星/火山星: 金丹期（21级）
   * 天晶星/冰封星: 元婴期（31级）
   * 混沌星/浮空星/深渊星: 化神期（41级）
   */
  checkUnlockCondition(planetId: PlanetId): boolean {
    const conditions: Record<string, { level: number }> = {
      origin: { level: 1 },
      xuantie: { level: 1 },
      lingzhi: { level: 1 },
      youming: { level: 21 },
      tianjing: { level: 31 },
      huoshan: { level: 21 },
      bingfeng: { level: 31 },
      hundun: { level: 41 },
      fukong: { level: 41 },
      shenyuan: { level: 41 },
    };

    const cond = conditions[planetId];
    if (!cond) return true;
    return this.state.realm.level >= cond.level;
  }

  /**
   * 获取已解锁的星球列表
   */
  getUnlockedPlanets(): PlanetId[] {
    return (Object.keys(this.state.planets) as PlanetId[])
      .filter(id => this.state.planets[id].unlocked);
  }

  /**
   * 获取当前星球天气对采集的加成倍率
   * 天气逻辑已移至 WeatherSystem，此处读取星球天气返回倍率
   */
  getWeatherGatherMultiplier(): number {
    const planet = this.getCurrentPlanetData();
    const weather = planet?.currentWeather ?? 'normal';
    const multipliers: Record<string, number> = {
      normal: 1.0, rain: 1.2, thunderstorm: 1.5, spatialRift: 2.0,
      eruption: 1.5, blizzard: 1.8, cloudSea: 2.5, voidRift: 3.0,
    };
    return multipliers[weather] ?? 1.0;
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

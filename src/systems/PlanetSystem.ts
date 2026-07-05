/**
 * 星渊仙途 - 星球管理系统
 *
 * 职责：
 * - 管理星球列表、解锁状态、当前所在星球
 * - 提供 switchPlanet(planetId) 切换
 * - 星系解锁逻辑
 *
 * 设计参考：02-星球与资源系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId } from '../core/GameState';

/** 星系键名 */
export type GalaxyKey = 'mortal' | 'spirit' | 'tribulation' | 'immortal';

/** 星系配置 */
interface GalaxyConfig {
  key: GalaxyKey;
  name: string;
  requiredLevel: number;
  requiredQuestId?: string;
  requiresAscension?: boolean;
}

/** 4个星系定义 */
export const GALAXIES: GalaxyConfig[] = [
  { key: 'mortal', name: '凡人星系', requiredLevel: 0 },
  { key: 'spirit', name: '灵修星系', requiredLevel: 21, requiredQuestId: '4.1' },
  { key: 'tribulation', name: '天劫星系', requiredLevel: 41, requiredQuestId: '6.4' },
  { key: 'immortal', name: '仙界星系', requiredLevel: 0, requiresAscension: true },
];

/** 星球→星系映射 */
export const PLANET_GALAXY: Record<PlanetId, GalaxyKey> = {
  origin: 'mortal',
  xuantie: 'mortal',
  lingzhi: 'mortal',
  youming: 'spirit',
  tianjing: 'spirit',
  huoshan: 'spirit',
  bingfeng: 'tribulation',
  hundun: 'tribulation',
  fukong: 'tribulation',
  shenyuan: 'immortal',
  shenyu: 'immortal',
  xuming: 'immortal',
};

export class PlanetSystem implements GameSystem {
  readonly name = 'Planet';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {}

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

    // 检查星系是否已解锁
    const galaxy = this.getPlanetGalaxy(planetId);
    const unlockResult = this.canAccessGalaxy(galaxy);
    if (!unlockResult.can) {
      this.events.emit('planet:galaxyLocked', { planetId, galaxy, reason: unlockResult.reason });
      return false;
    }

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

    // 自动解锁所属星系（如果条件满足）
    const galaxy = this.getPlanetGalaxy(planetId);
    this.checkAndUnlockGalaxy(galaxy);

    planet.unlocked = true;
    this.events.emit('planet:unlocked', { planetId });
    return true;
  }

  /**
   * 检查星系是否已解锁，未解锁且条件满足时自动解锁
   */
  checkAndUnlockGalaxy(galaxy: GalaxyKey): boolean {
    if (this.isGalaxyUnlocked(galaxy)) return true;

    const result = this.canAccessGalaxy(galaxy);
    if (!result.can) return false;

    this.state.galaxies[galaxy] = true;
    const config = GALAXIES.find(g => g.key === galaxy);
    this.events.emit('planet:galaxyUnlocked', { galaxy, name: config?.name ?? galaxy });
    return true;
  }

  /**
   * 判断星系是否可访问（检查全部解锁条件）
   */
  canAccessGalaxy(galaxy: GalaxyKey): { can: boolean; reason?: string } {
    const config = GALAXIES.find(g => g.key === galaxy);
    if (!config) return { can: true };

    // 仙界星系需要飞升
    if (config.requiresAscension) {
      if (!this.state.stats_log.gameCompleted) {
        return { can: false, reason: '需要通关一周目（飞升）后才能进入仙界星系' };
      }
      return { can: true };
    }

    // 检查等级
    if (this.state.realm.level < config.requiredLevel) {
      return { can: false, reason: `需要 ${config.name} 已解锁（境界等级 ${config.requiredLevel} 级）` };
    }

    // 检查前置任务
    if (config.requiredQuestId) {
      const quest = this.state.quests.quests[config.requiredQuestId];
      if (!quest || (quest.status !== 'completed' && quest.status !== 'claimed')) {
        return { can: false, reason: `需要完成前置任务 ${config.name} 后才能进入` };
      }
    }

    return { can: true };
  }

  /**
   * 每帧自动检查星系解锁（境界升级时触发）
   */
  updateGalaxyUnlocks(): void {
    for (const config of GALAXIES) {
      if (!this.state.galaxies[config.key] && this.canAccessGalaxy(config.key).can) {
        this.state.galaxies[config.key] = true;
        this.events.emit('planet:galaxyUnlocked', { galaxy: config.key, name: config.name });
      }
    }
  }

  /**
   * 获取指定星球所在星系
   */
  getPlanetGalaxy(planetId: PlanetId): GalaxyKey {
    return PLANET_GALAXY[planetId] ?? 'mortal';
  }

  /**
   * 判断星系是否已解锁
   */
  isGalaxyUnlocked(galaxy: GalaxyKey): boolean {
    return !!this.state.galaxies[galaxy];
  }

  /**
   * 获取指定星系的显示名称
   */
  getGalaxyName(galaxy: GalaxyKey): string {
    return GALAXIES.find(g => g.key === galaxy)?.name ?? galaxy;
  }

  /**
   * 获取指定星系的解锁等级要求
   */
  getGalaxyRequiredLevel(galaxy: GalaxyKey): number {
    return GALAXIES.find(g => g.key === galaxy)?.requiredLevel ?? 0;
  }

  /**
   * 检查指定星球的星系是否已解锁
   */
  isPlanetGalaxyUnlocked(planetId: PlanetId): boolean {
    return this.isGalaxyUnlocked(this.getPlanetGalaxy(planetId));
  }

  /**
   * 检查星球解锁条件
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
    if (this.state.realm.level < cond.level) return false;

    // 还要检查星系是否解锁
    return this.isPlanetGalaxyUnlocked(planetId);
  }

  /**
   * 获取已解锁的星球列表（含星系锁定检查）
   */
  getUnlockedPlanets(): PlanetId[] {
    return (Object.keys(this.state.planets) as PlanetId[])
      .filter(id => this.state.planets[id].unlocked && this.isPlanetGalaxyUnlocked(id));
  }

  /**
   * 获取当前星球天气对采集的加成倍率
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
  afterLoad(): void {
    // 加载后自动检查星系解锁
    this.updateGalaxyUnlocks();
  }
  reset(): void {
    this.state.galaxies = { mortal: true, spirit: false, tribulation: false, immortal: false };
  }
}

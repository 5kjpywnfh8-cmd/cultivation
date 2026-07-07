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
export type GalaxyKey =
  | 'mortal'
  | 'xuantie'
  | 'lingzhi'
  | 'spirit'
  | 'tianjing'
  | 'frost'
  | 'chaos'
  | 'immortal';

type LegacyGalaxyKey = 'mortal' | 'spirit' | 'tribulation' | 'immortal';
type GalaxyUnlockState = PlayerState['galaxies'] & Partial<Record<GalaxyKey, boolean>>;

/** 星系配置 */
interface GalaxyConfig {
  key: GalaxyKey;
  name: string;
  requiredLevel: number;
  requiredQuestId?: `exp_${number}`;
  requiresAscension?: boolean;
}

/** 7个星系/阶段探索门槛 + 仙界终局门槛 */
export const GALAXIES: GalaxyConfig[] = [
  { key: 'mortal', name: '凡人星系', requiredLevel: 0, requiredQuestId: 'exp_1' },
  { key: 'xuantie', name: '玄铁星域', requiredLevel: 1, requiredQuestId: 'exp_2' },
  { key: 'lingzhi', name: '灵植星域', requiredLevel: 1, requiredQuestId: 'exp_3' },
  { key: 'spirit', name: '灵修星系', requiredLevel: 21, requiredQuestId: 'exp_4' },
  { key: 'tianjing', name: '天晶星域', requiredLevel: 31, requiredQuestId: 'exp_5' },
  { key: 'frost', name: '极寒星系', requiredLevel: 31, requiredQuestId: 'exp_6' },
  { key: 'chaos', name: '混沌星系', requiredLevel: 41, requiredQuestId: 'exp_7' },
  { key: 'immortal', name: '仙界星系', requiredLevel: 0, requiredQuestId: 'exp_7', requiresAscension: true },
];

/** 星球→星系映射 */
export const PLANET_GALAXY: Record<PlanetId, GalaxyKey> = {
  origin: 'mortal',
  xuantie: 'xuantie',
  lingzhi: 'lingzhi',
  youming: 'spirit',
  huoshan: 'spirit',
  tianjing: 'tianjing',
  bingfeng: 'frost',
  hundun: 'chaos',
  fukong: 'chaos',
  shenyuan: 'immortal',
  shenyu: 'immortal',
  xuming: 'immortal',
};

const INITIAL_UNLOCKED_GALAXIES: GalaxyKey[] = ['mortal', 'xuantie', 'lingzhi'];
const DEVELOPMENT_RESERVED_PLANETS = new Set<PlanetId>(['shenyu', 'xuming']);

const LEGACY_GALAXY_MIGRATIONS: Record<LegacyGalaxyKey, GalaxyKey[]> = {
  mortal: ['mortal', 'xuantie', 'lingzhi'],
  spirit: ['spirit', 'tianjing'],
  tribulation: ['frost', 'chaos'],
  immortal: ['immortal'],
};

export class PlanetSystem implements GameSystem {
  readonly name = 'Planet';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  private getGalaxyUnlocks(): GalaxyUnlockState {
    return this.state.galaxies as GalaxyUnlockState;
  }

  private isQuestCompleted(questId: string): boolean {
    const quest = this.state.quests.quests[questId];
    return quest?.status === 'completed' || quest?.status === 'claimed';
  }

  private hasUnlockedPlanetInGalaxy(galaxy: GalaxyKey): boolean {
    return (Object.entries(PLANET_GALAXY) as [PlanetId, GalaxyKey][])
      .some(([planetId, planetGalaxy]) => planetGalaxy === galaxy && !this.isDevelopmentReservedPlanet(planetId) && this.state.planets[planetId]?.unlocked);
  }

  private isDevelopmentReservedPlanet(planetId: PlanetId): boolean {
    return DEVELOPMENT_RESERVED_PLANETS.has(planetId);
  }

  /**
   * 旧存档只有 mortal/spirit/tribulation/immortal 四个键。
   * 读档时把旧键和已解锁星球迁移到新的 7 阶段键，避免老档被重新锁住。
   */
  private ensureGalaxyUnlockState(): void {
    const unlocks = this.getGalaxyUnlocks();
    const needsMigration = !('xuantie' in unlocks)
      || !('lingzhi' in unlocks)
      || !('tianjing' in unlocks)
      || !('frost' in unlocks)
      || !('chaos' in unlocks);

    if (needsMigration) {
      for (const [legacyKey, galaxyKeys] of Object.entries(LEGACY_GALAXY_MIGRATIONS) as [LegacyGalaxyKey, GalaxyKey[]][]) {
        if (unlocks[legacyKey]) {
          for (const galaxy of galaxyKeys) unlocks[galaxy] = true;
        }
      }

      for (const config of GALAXIES) {
        if (this.hasUnlockedPlanetInGalaxy(config.key)) {
          unlocks[config.key] = true;
        }
      }
    }

    for (const config of GALAXIES) {
      if (!(config.key in unlocks)) {
        unlocks[config.key] = INITIAL_UNLOCKED_GALAXIES.includes(config.key);
      }
    }
  }

  private setGalaxyUnlocked(galaxy: GalaxyKey, unlocked: boolean): void {
    this.ensureGalaxyUnlockState();
    this.getGalaxyUnlocks()[galaxy] = unlocked;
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
    if (this.isDevelopmentReservedPlanet(planetId)) {
      this.events.emit('planet:reserved', { planetId, reason: '后续扩展开发预留，当前阶段未开放' });
      return false;
    }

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
    if (this.isDevelopmentReservedPlanet(planetId)) {
      this.events.emit('planet:reserved', { planetId, reason: '后续扩展开发预留，当前阶段未开放' });
      return false;
    }

    const planet = this.state.planets[planetId];
    if (!planet || planet.unlocked) return false;

    const galaxy = this.getPlanetGalaxy(planetId);
    const unlockResult = this.canAccessGalaxy(galaxy);
    if (!unlockResult.can) {
      this.events.emit('planet:galaxyLocked', { planetId, galaxy, reason: unlockResult.reason });
      return false;
    }

    // 自动解锁所属星系（如果条件满足）
    this.setGalaxyUnlocked(galaxy, true);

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

    this.setGalaxyUnlocked(galaxy, true);
    const config = GALAXIES.find(g => g.key === galaxy);
    this.events.emit('planet:galaxyUnlocked', { galaxy, name: config?.name ?? galaxy });
    return true;
  }

  /**
   * 判断星系是否可访问（检查全部解锁条件）
   */
  canAccessGalaxy(galaxy: GalaxyKey): { can: boolean; reason?: string } {
    this.ensureGalaxyUnlockState();

    const config = GALAXIES.find(g => g.key === galaxy);
    if (!config) return { can: true };

    if (this.isGalaxyUnlocked(galaxy)) {
      return { can: true };
    }

    // 仙界星系需要飞升
    if (config.requiresAscension) {
      if (!this.state.stats_log.gameCompleted) {
        return { can: false, reason: '需要通关一周目（飞升）后才能进入仙界星系' };
      }
    }

    // 检查等级
    if (this.state.realm.level < config.requiredLevel) {
      return { can: false, reason: `需要 ${config.name} 已解锁（境界等级 ${config.requiredLevel} 级）` };
    }

    // 检查星系探索支线任务
    if (config.requiredQuestId) {
      if (!this.isQuestCompleted(config.requiredQuestId)) {
        return { can: false, reason: `需要完成星系探索支线 ${config.requiredQuestId} 后才能进入 ${config.name}` };
      }
    }

    return { can: true };
  }

  /**
   * 每帧自动检查星系解锁（境界升级时触发）
   */
  updateGalaxyUnlocks(): void {
    this.ensureGalaxyUnlockState();

    for (const config of GALAXIES) {
      if (!this.getGalaxyUnlocks()[config.key] && this.canAccessGalaxy(config.key).can) {
        this.setGalaxyUnlocked(config.key, true);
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
    this.ensureGalaxyUnlockState();
    return !!this.getGalaxyUnlocks()[galaxy];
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
    if (this.isDevelopmentReservedPlanet(planetId)) return false;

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
      shenyu: { level: 41 },
      xuming: { level: 41 },
    };

    const cond = conditions[planetId];
    if (!cond) return this.isPlanetGalaxyUnlocked(planetId);
    if (this.state.realm.level < cond.level) return false;

    // 还要检查星系是否解锁
    return this.isPlanetGalaxyUnlocked(planetId);
  }

  /**
   * 获取已解锁的星球列表（含星系锁定检查）
   */
  getUnlockedPlanets(): PlanetId[] {
    return (Object.keys(this.state.planets) as PlanetId[])
      .filter(id => !this.isDevelopmentReservedPlanet(id) && this.state.planets[id].unlocked && this.isPlanetGalaxyUnlocked(id));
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
    this.ensureGalaxyUnlockState();
    this.updateGalaxyUnlocks();
    if (this.isDevelopmentReservedPlanet(this.state.combat.currentPlanet)) {
      this.state.combat.currentPlanet = this.state.planets.shenyuan?.unlocked ? 'shenyuan' : 'xuantie';
    }
  }
  reset(): void {
    const galaxies = {
      mortal: true,
      spirit: false,
      tribulation: false,
      immortal: false,
    } as GalaxyUnlockState;

    for (const config of GALAXIES) {
      galaxies[config.key] = INITIAL_UNLOCKED_GALAXIES.includes(config.key);
    }

    this.state.galaxies = galaxies;
  }
}

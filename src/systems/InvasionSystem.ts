/**
 * 星渊仙途 - 入侵防御系统
 *
 * 职责：
 * - 入侵定时器（每30分钟触发一次）
 * - 预警阶段（5分钟预警）
 * - 入侵类型随机抽取（普通70%/精英20%/Boss10%）
 * - 入侵怪物战斗结算
 * - 奖惩机制
 *
 * 设计参考：06-战斗与Boss系统.md 4节
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId } from '../core/GameState';
import type { MapInvasionTickResult, MapSystem } from './MapSystem';

/** 入侵类型 */
type InvasionType = 'normal' | 'elite' | 'boss';

/** 入侵配置 */
interface InvasionConfig {
  type: InvasionType;
  monsterCount: number;
  monsterHpMul: number;
  monsterAtkMul: number;
  rewardMul: number;
}

/** 入侵状态 */
interface InvasionState {
  active: boolean;
  planetId: PlanetId | null;
  type: InvasionType;
  monsters: Array<{ id: string; hp: number; maxHp: number; attack: number }>;
  rewards: Record<string, number>;
  spiritStones: number;
  waveCount: number;
  source: { x: number; y: number } | null;
  lastMapTick: MapInvasionTickResult | null;
}

/** 入侵类型配置（按设计文档 06-战斗与Boss系统.md） */
const INVASION_TYPES: Record<InvasionType, InvasionConfig> = {
  normal: { type: 'normal', monsterCount: 3, monsterHpMul: 1.0, monsterAtkMul: 1.0, rewardMul: 1.0 },
  elite: { type: 'elite', monsterCount: 2, monsterHpMul: 1.5, monsterAtkMul: 1.5, rewardMul: 1.5 },
  boss: { type: 'boss', monsterCount: 1, monsterHpMul: 2.0, monsterAtkMul: 2.0, rewardMul: 3.0 },
};

const NEWBIE_PROTECTED_PLANETS = new Set<PlanetId>(['origin', 'xuantie']);

export class InvasionSystem implements GameSystem {
  readonly name = 'Invasion';

  private state: PlayerState;
  private events: EventBus;

  /** 入侵间隔（秒） */
  private readonly INVASION_INTERVAL = 1800; // 30分钟
  /** 下次入侵时间 */
  private nextInvasionAt = 0;
  /** 当前入侵状态 */
  private currentInvasion: InvasionState | null = null;
  /** 外部配置 */
  private externalTypes: Record< InvasionType, InvasionConfig> | null = null;
  /** 巢穴状态（每星球3个巢穴，1~5级） */
  private nests: Record<string, { level: number; destroyed: boolean; respawnAt: number }> = {};
  private mapSystem: MapSystem | null = null;
  private combatTickAccumulator = 0;

  constructor(state: PlayerState, events: EventBus, config?: { invasionTypes?: Record<InvasionType, InvasionConfig> }) {
    this.state = state;
    this.events = events;
    if (config?.invasionTypes) this.externalTypes = config.invasionTypes;
  }

  setMapSystem(mapSystem: MapSystem): void {
    this.mapSystem = mapSystem;
  }

  /**
   * 每帧更新
   */
  update(dt: number): void {
    const now = Date.now() / 1000;

    // 检查是否触发入侵
    if (!this.currentInvasion && now >= this.nextInvasionAt) {
      this.triggerInvasion();
    }

    // 处理入侵战斗
    if (this.currentInvasion?.active) {
      this.combatTickAccumulator += dt;
      while (this.currentInvasion?.active && this.combatTickAccumulator >= 1) {
        this.processInvasionCombat(1);
        this.combatTickAccumulator -= 1;
      }
    }
  }

  /**
   * 触发入侵
   */
  private triggerInvasion(): void {
    const candidatePlanets = this.getEligibleInvasionPlanets();
    if (candidatePlanets.length === 0) {
      this.nextInvasionAt = Date.now() / 1000 + this.INVASION_INTERVAL;
      return;
    }

    const planetId = candidatePlanets[Math.floor(Math.random() * candidatePlanets.length)];
    if (!planetId) return;

    // 随机入侵类型
    const roll = Math.random();
    let type: InvasionType;
    if (roll < 0.7) type = 'normal';
    else if (roll < 0.9) type = 'elite';
    else type = 'boss';

    const types = this.externalTypes ?? INVASION_TYPES;
    const config = types[type];

    // 生成怪物
    const monsters = [];
    for (let i = 0; i < config.monsterCount; i++) {
      const baseHp = 1000 + this.state.realm.level * 500;
      const baseAtk = 50 + this.state.realm.level * 20;
      monsters.push({
        id: `invasion_${type}_${i}`,
        hp: Math.floor(baseHp * config.monsterHpMul),
        maxHp: Math.floor(baseHp * config.monsterHpMul),
        attack: Math.floor(baseAtk * config.monsterAtkMul),
      });
    }

    this.currentInvasion = {
      active: true,
      planetId,
      type,
      monsters,
      rewards: {},
      spiritStones: 0,
      waveCount: this.state.planets[planetId]?.invasion?.wave ?? 0,
      source: this.mapSystem?.getInvasionSource(planetId) ?? null,
      lastMapTick: null,
    };
    this.combatTickAccumulator = 0;

    const planet = this.state.planets[planetId];
    if (planet) {
      planet.invasion.active = true;
      planet.invasion.startedAt = Date.now();
      planet.invasion.totalCount = monsters.length;
      planet.invasion.killedCount = 0;
    }

    this.events.emit('invasion:started', { planetId, type });
  }

  private getEligibleInvasionPlanets(): PlanetId[] {
    if (!this.mapSystem) return [];

    return Object.entries(this.state.planets)
      .filter(([, planet]) => planet.unlocked)
      .map(([id]) => id as PlanetId)
      .filter(planetId => !NEWBIE_PROTECTED_PLANETS.has(planetId))
      .filter(planetId => this.hasActiveNest(planetId))
      .filter(planetId => this.mapSystem!.getMapDefenseSummary(planetId).livingBuildingCount > 0);
  }

  private ensureNestsForPlanet(planetId: string): void {
    if (!(planetId in this.state.planets)) return;
    if (NEWBIE_PROTECTED_PLANETS.has(planetId as PlanetId)) return;

    for (let i = 0; i < 3; i++) {
      const nestKey = `${planetId}_${i}`;
      const existing = this.nests[nestKey];
      if (!existing) {
        this.nests[nestKey] = { level: i + 1, destroyed: false, respawnAt: 0 };
        continue;
      }

      if (existing.destroyed && existing.respawnAt > 0 && existing.respawnAt <= Date.now()) {
        existing.destroyed = false;
        existing.respawnAt = 0;
      }
    }
  }

  private ensureNestsForUnlockedPlanets(): void {
    for (const [planetId, planet] of Object.entries(this.state.planets)) {
      if (planet.unlocked) this.ensureNestsForPlanet(planetId);
    }
  }

  private hasActiveNest(planetId: string): boolean {
    this.ensureNestsForPlanet(planetId);
    return this.getNestStatus(planetId).some(nest => !nest.destroyed);
  }

  /**
   * 处理入侵战斗
   */
  private processInvasionCombat(dt: number): void {
    if (!this.currentInvasion) return;

    if (this.mapSystem && this.currentInvasion.planetId) {
      const mapTick = this.mapSystem.resolveInvasionTick(
        this.currentInvasion.planetId,
        this.currentInvasion.monsters,
        dt,
        this.currentInvasion.type,
        this.currentInvasion.source,
      );
      this.currentInvasion.lastMapTick = mapTick;

      const supportDamage = Math.max(1, this.state.stats.attack * 0.15) * dt;
      for (const monster of this.currentInvasion.monsters) {
        if (monster.hp <= 0) continue;
        monster.hp = Math.max(0, monster.hp - supportDamage);
        break;
      }

      const allDead = this.currentInvasion.monsters.every(m => m.hp <= 0);
      const planet = this.currentInvasion.planetId ? this.state.planets[this.currentInvasion.planetId] : null;
      if (planet) {
        planet.invasion.killedCount = this.currentInvasion.monsters.filter(m => m.hp <= 0).length;
      }
      if (allDead) {
        this.onInvasionVictory();
      } else if (mapTick.livingBuildingCount <= 0) {
        this.onInvasionDefeat();
      }
      return;
    }

    // 兼容旧流程：未注入地图系统时保留玩家自动战斗
    const playerAttack = this.state.stats.attack;

    for (const monster of this.currentInvasion.monsters) {
      if (monster.hp <= 0) continue;

      // 玩家造成伤害
      const damage = Math.max(1, playerAttack - monster.attack * 0.1);
      monster.hp = Math.max(0, monster.hp - damage * dt);

      // 怪物反击
      if (monster.hp > 0) {
        const monsterDamage = Math.max(1, monster.attack - this.state.stats.defense * 0.5);
        this.state.stats.currentHp = Math.max(0, this.state.stats.currentHp - monsterDamage * dt);
      }
    }

    // 检查胜负（互斥，优先判定胜利）
    const allDead = this.currentInvasion.monsters.every(m => m.hp <= 0);
    if (allDead) {
      this.onInvasionVictory();
    } else if (this.state.stats.currentHp <= 0) {
      this.onInvasionDefeat();
    }
  }

  /**
   * 入侵胜利
   */
  private onInvasionVictory(): void {
    if (!this.currentInvasion) return;

    const waveMultiplier = this.getWaveMultiplier((this.currentInvasion.waveCount ?? 0) + 1);

    // 奖励（按设计文档：starCoins = 境界等级 * 200/500/1000，已按类型区分）
    const baseStarCoins = this.state.realm.level * (this.currentInvasion.type === 'boss' ? 1000 : this.currentInvasion.type === 'elite' ? 500 : 200);
    const rewards: Record<string, number> = {
      starCoins: Math.floor(baseStarCoins * waveMultiplier),
    };

    // 灵石奖励（normal: 1-2, elite: 3-5, boss: 8-12）
    const spiritRanges: Record<InvasionType, [number, number]> = { normal: [1, 2], elite: [3, 5], boss: [8, 12] };
    const [minSS, maxSS] = spiritRanges[this.currentInvasion.type];
    const spiritStones = Math.floor((minSS + Math.floor(Math.random() * (maxSS - minSS + 1))) * waveMultiplier);

    // 发放奖励
    this.state.currency.starCoins += rewards.starCoins ?? 0;
    this.state.currency.spiritStones += spiritStones;

    // 更新波次
    const planet = this.state.planets[this.currentInvasion.planetId!];
    if (planet) {
      planet.invasion.active = false;
      planet.invasion.wave += 1;
      planet.invasion.defenseSuccessCount += 1;
    }

    this.events.emit('invasion:victory', {
      planetId: this.currentInvasion.planetId,
      type: this.currentInvasion.type,
      rewards,
      spiritStones,
      map: this.currentInvasion.lastMapTick,
    });

    this.currentInvasion = null;
    this.combatTickAccumulator = 0;
    this.nextInvasionAt = Date.now() / 1000 + this.INVASION_INTERVAL;
  }

  /**
   * 入侵失败
   */
  private onInvasionDefeat(): void {
    if (!this.currentInvasion) return;

    // 惩罚：损失30%星币（按设计文档）
    const penalty = Math.floor(this.state.currency.starCoins * 0.3);
    this.state.currency.starCoins = Math.max(0, this.state.currency.starCoins - penalty);

    const planet = this.currentInvasion.planetId ? this.state.planets[this.currentInvasion.planetId] : null;
    if (planet) {
      planet.invasion.active = false;
      planet.invasion.defenseSuccessCount = 0;
    }

    // 失败后下次入侵缩短到15分钟（加速报复）
    this.nextInvasionAt = Date.now() / 1000 + 900;

    this.events.emit('invasion:defeat', {
      planetId: this.currentInvasion.planetId,
      type: this.currentInvasion.type,
      penalty,
      map: this.currentInvasion.lastMapTick,
    });

    this.currentInvasion = null;
    this.combatTickAccumulator = 0;
  }

  /**
   * 获取连续防御波次奖励倍率
   */
  private getWaveMultiplier(waveCount: number): number {
    if (waveCount >= 50) return 3.0;
    if (waveCount >= 20) return 2.0;
    if (waveCount >= 10) return 1.5;
    if (waveCount >= 5) return 1.2;
    return 1.0;
  }

  /**
   * 获取入侵状态
   */
  getInvasionStatus(): {
    active: boolean;
    planetId: PlanetId | null;
    type: InvasionType | null;
    monsterCount: number;
    monsterHpPercent: number;
    nextInvasionIn: number;
    source: { x: number; y: number } | null;
    target: { x: number; y: number; type: string; name: string } | null;
    defenseTowerCount: number;
    livingBuildingCount: number;
    towerDamage: number;
    buildingDamage: number;
    buildingHpPercent: number;
    eligiblePlanetCount: number;
    protectedPlanetIds: PlanetId[];
    usesMapDefense: boolean;
  } {
    const eligiblePlanetCount = this.getEligibleInvasionPlanets().length;
    const protectedPlanetIds = [...NEWBIE_PROTECTED_PLANETS];
    const usesMapDefense = this.mapSystem !== null;

    if (this.currentInvasion) {
      const totalHp = this.currentInvasion.monsters.reduce((sum, m) => sum + m.maxHp, 0);
      const currentHp = this.currentInvasion.monsters.reduce((sum, m) => sum + m.hp, 0);
      const mapTick = this.currentInvasion.lastMapTick;
      const defenseSummary = this.currentInvasion.planetId && this.mapSystem
        ? this.mapSystem.getMapDefenseSummary(this.currentInvasion.planetId)
        : null;
      return {
        active: true,
        planetId: this.currentInvasion.planetId,
        type: this.currentInvasion.type,
        monsterCount: this.currentInvasion.monsters.length,
        monsterHpPercent: totalHp > 0 ? currentHp / totalHp : 0,
        nextInvasionIn: 0,
        source: this.currentInvasion.source,
        target: mapTick?.target ?? null,
        defenseTowerCount: mapTick?.defenseTowerCount ?? defenseSummary?.defenseTowerCount ?? 0,
        livingBuildingCount: mapTick?.livingBuildingCount ?? defenseSummary?.livingBuildingCount ?? 0,
        towerDamage: mapTick?.towerDamage ?? 0,
        buildingDamage: mapTick?.buildingDamage ?? 0,
        buildingHpPercent: mapTick?.buildingHpPercent ?? defenseSummary?.buildingHpPercent ?? 0,
        eligiblePlanetCount,
        protectedPlanetIds,
        usesMapDefense,
      };
    }

    return {
      active: false,
      planetId: null,
      type: null,
      monsterCount: 0,
      monsterHpPercent: 0,
      nextInvasionIn: Math.max(0, this.nextInvasionAt - Date.now() / 1000),
      source: null,
      target: null,
      defenseTowerCount: 0,
      livingBuildingCount: 0,
      towerDamage: 0,
      buildingDamage: 0,
      buildingHpPercent: 0,
      eligiblePlanetCount,
      protectedPlanetIds,
      usesMapDefense,
    };
  }

  /**
   * 摧毁巢穴
   *
   * 摧毁后停止刷新入侵24~72小时，永久降低怪物属性10%（5级巢穴）
   */
  destroyNest(planetId: string, nestIndex: number): boolean {
    this.ensureNestsForPlanet(planetId);
    const nestKey = `${planetId}_${nestIndex}`;
    const nest = this.nests[nestKey];

    if (!nest || nest.destroyed) return false;

    // 摧毁巢穴
    nest.destroyed = true;

    // 根据巢穴等级决定停止入侵时间
    const cooldownHours = nest.level * 12; // 1级12h, 5级60h
    nest.respawnAt = Date.now() + cooldownHours * 3600 * 1000;

    this.events.emit('invasion:nestDestroyed', { planetId, nestIndex, level: nest.level });
    return true;
  }

  /**
   * 获取巢穴状态
   */
  getNestStatus(planetId: string): Array<{ index: number; level: number; destroyed: boolean; respawnIn: number }> {
    this.ensureNestsForPlanet(planetId);
    const result = [];
    for (let i = 0; i < 3; i++) {
      const nestKey = `${planetId}_${i}`;
      const nest = this.nests[nestKey];
      if (nest) {
        result.push({
          index: i,
          level: nest.level,
          destroyed: nest.destroyed,
          respawnIn: nest.destroyed ? Math.max(0, nest.respawnAt - Date.now()) / 1000 : 0,
        });
      }
    }
    return result;
  }

  /**
   * 手动触发入侵（管理员命令）
   */
  forceInvasion(): void {
    this.nextInvasionAt = 0;
  }

  beforeSave(): void {
    this.state._invasionNests = JSON.parse(JSON.stringify(this.nests));
    // 入侵状态为临时数据，不持久化
    this.currentInvasion = null;
  }

  afterLoad(): void {
    this.nests = this.state._invasionNests
      ? JSON.parse(JSON.stringify(this.state._invasionNests))
      : {};
    this.ensureNestsForUnlockedPlanets();

    // 离线入侵保护：离线期间最多触发4次入侵，防御效率降低20%
    const now = Date.now() / 1000;
    const lastOnline = this.state.lastOnlineAt / 1000;
    const offlineSeconds = now - lastOnline;
    const eligiblePlanets = this.getEligibleInvasionPlanets();

    if (offlineSeconds > this.INVASION_INTERVAL && eligiblePlanets.length > 0) {
      // 计算离线期间可能触发的入侵次数
      const maxOfflineInvasions = 4;
      const possibleInvasions = Math.min(
        Math.floor(offlineSeconds / this.INVASION_INTERVAL),
        maxOfflineInvasions
      );

      if (possibleInvasions > 0) {
        // 离线防御：成功率80%（效率降低20%）
        const defenseSuccessRate = 0.8;
        let successCount = 0;

        for (let i = 0; i < possibleInvasions; i++) {
          if (Math.random() < defenseSuccessRate) {
            successCount++;
          }
        }

        // 发放离线防御奖励
        if (successCount > 0) {
          const baseReward = 100 + this.state.realm.level * 20;
          this.state.currency.starCoins += baseReward * successCount;
          this.state.currency.spiritStones += successCount;
        }

        this.events.emit('invasion:offlineDefense', {
          invasions: possibleInvasions,
          successes: successCount,
          eligiblePlanetCount: eligiblePlanets.length,
        });
      }
    }

    // 重置入侵计时器（30分钟后触发）
    this.nextInvasionAt = now + this.INVASION_INTERVAL;
  }

  reset(): void {
    this.currentInvasion = null;
    this.nextInvasionAt = 0;
  }
}

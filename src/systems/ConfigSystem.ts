/**
 * 星渊仙途 - 游戏配置系统
 *
 * 职责：
 * - 预设模式（休闲/正常/硬核/沙盒）
 * - 自定义配置（资源/怪物/建造/探索）
 * - 配置锁定（创建后不能修改核心配置）
 * - 游戏内可调（怪物倍率/战斗模式/事件触发率）
 *
 * 设计参考：10-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 游戏难度模式 */
export type DifficultyMode = 'casual' | 'normal' | 'hardcore' | 'sandbox';

/** 游戏配置 */
export interface GameConfig {
  mode: DifficultyMode;
  resourceMultiplier: number;
  monsterMultiplier: number;
  buildCostMultiplier: number;
  exploreSpeedMultiplier: number;
  eventChanceMultiplier: number;
  autoCombatEnabled: boolean;
  combatSpeed: number;
  offlineEfficiency: number;
  locked: boolean;
}

/** 预设配置 */
const PRESET_CONFIGS: Record<DifficultyMode, GameConfig> = {
  casual: {
    mode: 'casual',
    resourceMultiplier: 2.0,
    monsterMultiplier: 0.5,
    buildCostMultiplier: 0.5,
    exploreSpeedMultiplier: 2.0,
    eventChanceMultiplier: 1.5,
    autoCombatEnabled: true,
    combatSpeed: 1,
    offlineEfficiency: 1.0,
    locked: false,
  },
  normal: {
    mode: 'normal',
    resourceMultiplier: 1.0,
    monsterMultiplier: 1.0,
    buildCostMultiplier: 1.0,
    exploreSpeedMultiplier: 1.0,
    eventChanceMultiplier: 1.0,
    autoCombatEnabled: true,
    combatSpeed: 1,
    offlineEfficiency: 0.5,
    locked: false,
  },
  hardcore: {
    mode: 'hardcore',
    resourceMultiplier: 0.5,
    monsterMultiplier: 2.0,
    buildCostMultiplier: 2.0,
    exploreSpeedMultiplier: 0.5,
    eventChanceMultiplier: 0.5,
    autoCombatEnabled: false,
    combatSpeed: 1,
    offlineEfficiency: 0.2,
    locked: false,
  },
  sandbox: {
    mode: 'sandbox',
    resourceMultiplier: 10.0,
    monsterMultiplier: 0.1,
    buildCostMultiplier: 0.0,
    exploreSpeedMultiplier: 5.0,
    eventChanceMultiplier: 3.0,
    autoCombatEnabled: true,
    combatSpeed: 3,
    offlineEfficiency: 1.0,
    locked: false,
  },
};

export class ConfigSystem implements GameSystem {
  readonly name = 'Config';

  private events: EventBus;

  /** 当前配置 */
  private config: GameConfig;

  constructor(_state: PlayerState, events: EventBus) {
    this.events = events;
    this.config = { ...PRESET_CONFIGS.normal };
  }

  update(_dt: number): void {}

  /**
   * 获取当前配置
   */
  getConfig(): GameConfig {
    return { ...this.config };
  }

  /**
   * 设置预设模式
   */
  setPreset(mode: DifficultyMode): boolean {
    if (this.config.locked) return false;
    this.config = { ...PRESET_CONFIGS[mode] };
    this.events.emit('config:changed', { config: this.getConfig() });
    return true;
  }

  /**
   * 更新单项配置
   */
  updateConfig(key: keyof GameConfig, value: number | boolean): boolean {
    if (this.config.locked) return false;
    if (key === 'mode' || key === 'locked') return false;

    (this.config as unknown as Record<string, unknown>)[key] = value;
    this.events.emit('config:changed', { config: this.getConfig() });
    return true;
  }

  /**
   * 锁定配置（创建角色后不可更改核心配置）
   */
  lockConfig(): void {
    this.config.locked = true;
  }

  /**
   * 获取资源倍率
   */
  getResourceMultiplier(): number {
    return this.config.resourceMultiplier;
  }

  /**
   * 获取怪物倍率
   */
  getMonsterMultiplier(): number {
    return this.config.monsterMultiplier;
  }

  /**
   * 获取建造消耗倍率
   */
  getBuildCostMultiplier(): number {
    return this.config.buildCostMultiplier;
  }

  /**
   * 获取探索速度倍率
   */
  getExploreSpeedMultiplier(): number {
    return this.config.exploreSpeedMultiplier;
  }

  /**
   * 获取事件触发率倍率
   */
  getEventChanceMultiplier(): number {
    return this.config.eventChanceMultiplier;
  }

  /**
   * 获取离线效率
   */
  getOfflineEfficiency(): number {
    return this.config.offlineEfficiency;
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    this.config = { ...PRESET_CONFIGS.normal };
  }
}

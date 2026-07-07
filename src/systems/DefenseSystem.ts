/**
 * 星渊仙途 - 旧防御设施兼容系统
 *
 * 职责：
 * - 旧多设施防御数据的只读兼容展示
 * - 阻止旧放置/升级/修复入口继续成为正式玩法
 * - 正式入侵防御由 MapSystem 的统一防御塔、建筑 HP 和巢穴状态结算
 *
 * 设计参考：05-战斗与Boss系统.md 4.4节、13-建筑系统设计.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 设施类型 */
type FacilityType = 'arrow_tower' | 'flame_tower' | 'ice_tower' | 'thunder_tower' | 'shield_generator' | 'wall' | 'trap';

/** 设施配置 */
interface FacilityConfig {
  id: FacilityType;
  name: string;
  description: string;
  maxCount: number;
  baseAttack: number;
  baseRange: number;
  baseFireRate: number;
  baseDurability: number;
  baseCost: Record<string, number>;
  upgradeCostMultiplier: number;
  specialEffect?: string;
}

/** 设施实例 */
interface FacilityInstance {
  id: string;
  type: FacilityType;
  level: number;
  x: number;
  y: number;
  durability: number;
  maxDurability: number;
  attack: number;
  range: number;
  fireRate: number;
  lastFireAt: number;
}

/** 设施配置表（按设计文档 06-战斗与Boss系统.md 4.4节） */
const FACILITY_CONFIGS: Record<FacilityType, FacilityConfig> = {
  arrow_tower: {
    id: 'arrow_tower',
    name: '箭塔',
    description: '基础攻击设施，远程攻击单体目标',
    maxCount: 20,
    baseAttack: 50,
    baseRange: 5,
    baseFireRate: 1.0,
    baseDurability: 2000,
    baseCost: { iron_ore: 50, copper_ore: 30 },
    upgradeCostMultiplier: 1.5,
  },
  flame_tower: {
    id: 'flame_tower',
    name: '火焰塔',
    description: '范围攻击，对区域内敌人造成持续伤害',
    maxCount: 20,
    baseAttack: 80,
    baseRange: 3,
    baseFireRate: 1.5,
    baseDurability: 2500,
    baseCost: { fire_crystal: 40, iron_ore: 30 },
    upgradeCostMultiplier: 1.5,
    specialEffect: 'burn',
  },
  ice_tower: {
    id: 'ice_tower',
    name: '冰冻塔',
    description: '减速敌人移动速度',
    maxCount: 20,
    baseAttack: 40,
    baseRange: 3,
    baseFireRate: 2.0,
    baseDurability: 2000,
    baseCost: { ice_stone: 40, copper_ore: 30 },
    upgradeCostMultiplier: 1.5,
    specialEffect: 'slow',
  },
  thunder_tower: {
    id: 'thunder_tower',
    name: '雷电塔',
    description: '高伤害单体攻击，有几率麻痹',
    maxCount: 20,
    baseAttack: 120,
    baseRange: 5,
    baseFireRate: 2.5,
    baseDurability: 3000,
    baseCost: { sky_crystal: 40, thunder_marrow: 20 },
    upgradeCostMultiplier: 1.5,
    specialEffect: 'paralyze',
  },
  shield_generator: {
    id: 'shield_generator',
    name: '护盾发生器',
    description: '为周围设施提供护盾，吸收伤害',
    maxCount: 5,
    baseAttack: 0,
    baseRange: 3,
    baseFireRate: 0,
    baseDurability: 1500,
    baseCost: { sky_crystal: 30, chaos_stone: 20 },
    upgradeCostMultiplier: 1.5,
    specialEffect: 'shield',
  },
  wall: {
    id: 'wall',
    name: '围墙',
    description: '阻挡怪物前进，高耐久度',
    maxCount: 30,
    baseAttack: 0,
    baseRange: 0,
    baseFireRate: 0,
    baseDurability: 3000,
    baseCost: { iron_ore: 30, refined_iron: 20 },
    upgradeCostMultiplier: 1.3,
  },
  trap: {
    id: 'trap',
    name: '陷阱',
    description: '怪物踩踏时触发，造成高额伤害',
    maxCount: 15,
    baseAttack: 200,
    baseRange: 1,
    baseFireRate: 0,
    baseDurability: 100,
    baseCost: { refined_iron: 20, chaos_stone: 10 },
    upgradeCostMultiplier: 1.2,
    specialEffect: 'burst',
  },
};

export class DefenseSystem implements GameSystem {
  readonly name = 'Defense';

  private events: EventBus;

  /** 已放置的设施 */
  private facilities: FacilityInstance[] = [];
  /** 外部配置 */
  private externalConfigs: Record<string, FacilityConfig> | null = null;

  constructor(_state: PlayerState, events: EventBus, config?: { facilityConfigs?: Record<string, FacilityConfig> }) {
    this.events = events;
    if (config?.facilityConfigs) this.externalConfigs = config.facilityConfigs;
  }

  update(_dt: number): void {}

  /**
   * 旧多设施模型已废弃；正式防御请通过地图建筑中的 defense_tower 完成。
   */
  placeFacility(type: FacilityType, x: number, y: number): FacilityInstance | null {
    this.events.emit('defense:legacyBlocked', { action: 'place', type, x, y });
    return null;
  }

  /**
   * 旧多设施模型只读兼容，不再允许升级。
   */
  upgradeFacility(facilityId: string): boolean {
    this.events.emit('defense:legacyBlocked', { action: 'upgrade', facilityId });
    return false;
  }

  /**
   * 旧多设施模型只读兼容，不再允许修复。
   */
  repairFacility(facilityId: string): boolean {
    this.events.emit('defense:legacyBlocked', { action: 'repair', facilityId });
    return false;
  }

  /**
   * 获取设施数量
   */
  getFacilityCount(type: FacilityType): number {
    return this.facilities.filter(f => f.type === type).length;
  }

  /**
   * 获取设施数量上限
   */
  getFacilityMaxCount(type: FacilityType): number {
    return (this.externalConfigs ?? FACILITY_CONFIGS)[type]?.maxCount ?? 0;
  }

  /**
   * 获取所有设施
   */
  getFacilities(): FacilityInstance[] {
    return this.facilities.map(facility => ({ ...facility }));
  }

  /**
   * 获取设施配置
   */
  getFacilityConfig(type: FacilityType): FacilityConfig | null {
    const config = (this.externalConfigs ?? FACILITY_CONFIGS)[type];
    return config ? { ...config, baseCost: { ...config.baseCost } } : null;
  }

  /**
   * 获取所有设施配置
   */
  getAllConfigs(): FacilityConfig[] {
    return Object.values((this.externalConfigs ?? FACILITY_CONFIGS))
      .map(config => ({ ...config, baseCost: { ...config.baseCost } }));
  }

  isLegacyReadonly(): boolean {
    return true;
  }

  getCompatibilityNotice(): string {
    return '旧多设施防御仅用于旧档兼容展示；正式入侵防御请使用地图建筑中的统一防御塔。';
  }

  reset(): void {
    this.facilities = [];
  }
}

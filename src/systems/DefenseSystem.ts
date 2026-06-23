/**
 * 星渊仙途 - 防御设施系统
 *
 * 职责：
 * - 基地网格上放置设施
 * - 设施自动攻击射程内怪物
 * - 设施升级（5级）
 * - 设施耐久度管理
 *
 * 设计参考：06-战斗与Boss系统.md 4.4节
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

  private state: PlayerState;
  private events: EventBus;

  /** 已放置的设施 */
  private facilities: FacilityInstance[] = [];
  /** 设施ID计数器 */
  private idCounter = 0;
  /** 外部配置 */
  private externalConfigs: Record<string, FacilityConfig> | null = null;

  constructor(state: PlayerState, events: EventBus, config?: { facilityConfigs?: Record<string, FacilityConfig> }) {
    this.state = state;
    this.events = events;
    if (config?.facilityConfigs) this.externalConfigs = config.facilityConfigs;
  }

  update(_dt: number): void {}

  /**
   * 放置设施
   */
  placeFacility(type: FacilityType, x: number, y: number): FacilityInstance | null {
    const config = (this.externalConfigs ?? FACILITY_CONFIGS)[type];
    if (!config) return null;

    // 检查数量上限（攻击设施共享20上限）
    const attackTypes: FacilityType[] = ['arrow_tower', 'flame_tower', 'ice_tower', 'thunder_tower'];
    if (attackTypes.includes(type)) {
      const attackCount = this.facilities.filter(f => attackTypes.includes(f.type)).length;
      if (attackCount >= 20) return null;
    } else {
      const currentCount = this.facilities.filter(f => f.type === type).length;
      if (currentCount >= config.maxCount) return null;
    }

    // 检查资源
    for (const [matId, amount] of Object.entries(config.baseCost)) {
      const item = this.state.inventory.items[matId];
      if (!item || item.quantity < amount) return null;
    }

    // 扣除资源
    for (const [matId, amount] of Object.entries(config.baseCost)) {
      const item = this.state.inventory.items[matId]!;
      item.quantity -= amount;
      if (item.quantity <= 0) {
        delete this.state.inventory.items[matId];
      }
    }

    // 创建设施实例
    const facility: FacilityInstance = {
      id: `facility_${++this.idCounter}`,
      type,
      level: 1,
      x,
      y,
      durability: config.baseDurability,
      maxDurability: config.baseDurability,
      attack: config.baseAttack,
      range: config.baseRange,
      fireRate: config.baseFireRate,
      lastFireAt: 0,
    };

    this.facilities.push(facility);
    this.events.emit('defense:placed', { facilityId: facility.id, type });
    return facility;
  }

  /**
   * 升级设施
   */
  upgradeFacility(facilityId: string): boolean {
    const facility = this.facilities.find(f => f.id === facilityId);
    if (!facility || facility.level >= 5) return false;

    const config = (this.externalConfigs ?? FACILITY_CONFIGS)[facility.type];
    if (!config) return false;

    // 计算升级费用
    const costMultiplier = Math.pow(config.upgradeCostMultiplier, facility.level);
    const starCoinsCost = Math.floor(1000 * costMultiplier);

    // 检查星币
    if (this.state.currency.starCoins < starCoinsCost) return false;

    // 扣除星币
    this.state.currency.starCoins -= starCoinsCost;

    // 升级
    facility.level += 1;
    facility.attack = Math.floor(config.baseAttack * (1 + facility.level * 0.3));
    facility.range = config.baseRange + Math.floor(facility.level / 3);
    facility.fireRate = config.baseFireRate * (1 + facility.level * 0.1);
    facility.maxDurability = Math.floor(config.baseDurability * (1 + facility.level * 0.5));
    facility.durability = facility.maxDurability;

    this.events.emit('defense:upgraded', { facilityId, level: facility.level });
    return true;
  }

  /**
   * 修复设施
   */
  repairFacility(facilityId: string): boolean {
    const facility = this.facilities.find(f => f.id === facilityId);
    if (!facility || facility.durability >= facility.maxDurability) return false;

    const repairCost = Math.floor((facility.maxDurability - facility.durability) * 0.5);
    if (this.state.currency.starCoins < repairCost) return false;

    this.state.currency.starCoins -= repairCost;
    facility.durability = facility.maxDurability;

    return true;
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
    return [...this.facilities];
  }

  /**
   * 获取设施配置
   */
  getFacilityConfig(type: FacilityType): FacilityConfig | null {
    return (this.externalConfigs ?? FACILITY_CONFIGS)[type] ?? null;
  }

  /**
   * 获取所有设施配置
   */
  getAllConfigs(): FacilityConfig[] {
    return Object.values((this.externalConfigs ?? FACILITY_CONFIGS));
  }

  reset(): void {
    this.facilities = [];
    this.idCounter = 0;
  }
}

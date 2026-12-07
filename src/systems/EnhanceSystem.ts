/**
 * 星渊仙途 - 强化系统
 *
 * 职责：
 * - 装备强化（消耗强化石 + 星币）
 * - 强化系数查询：1.25^level
 * - 强化成功率：max(5%, 100% - level × 0.5%)
 * - 一周目上限+15
 * - 失败惩罚：+0~+100无变化，+101~+200降1级，+201+降2级
 *
 * 设计参考：04-装备系统.md 强化部分
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import type { EventSystem } from './EventSystem';

/** 强化配置 */
interface EnhanceConfig {
  enhanceCoefficientBase: number;
  enhanceCoefficientDecayLevel?: number;
  enhanceCoefficientDecayRate?: number;
  maxEnhanceLevel: Record<string, number>;
  successRateFormula: {
    baseRate: number;
    decreasePerLevel: number;
    minRate: number;
  };
  costFormula: {
    stonesBase: number;
    stonesPerEnhanceLevel: number;
    starCoinsBase: number;
    starCoinsRealmPower: number;
    starCoinsEnhanceMultiplier: number;
  };
  failurePenalty: {
    safeLevel: number;
    penaltyLevels: { minLevel: number; maxLevel: number; downgrade: number }[];
  };
}

export interface EnhanceResult {
  success: boolean;
  newLevel: number;
  cost: { stones: number; starCoins: number };
  message: string;
}

export interface BatchEnhancePreview {
  equipmentIds: string[];
  targetLevel: number;
  totalAttempts: number;
  totalCost: { stones: number; starCoins: number };
  failed: Array<{ equipmentId: string; reason: string }>;
  canStart: boolean;
}

export interface BatchEnhanceResult {
  success: boolean;
  equipmentIds: string[];
  processedCount: number;
  successfulAttempts: number;
  failed: Array<{ equipmentId: string; reason: string }>;
  cost: { stones: number; starCoins: number };
  message: string;
}

export class EnhanceSystem implements GameSystem {
  readonly name = 'Enhance';

  private state: PlayerState;
  private events: EventBus;
  private config: EnhanceConfig;
  private eventSystem: EventSystem | null = null;

  constructor(state: PlayerState, events: EventBus, config: EnhanceConfig) {
    this.state = state;
    this.events = events;
    this.config = config;
  }

  /**
   * 设置事件系统引用（用于查询强化成功率事件加成）
   */
  setEventSystem(eventSystem: EventSystem): void {
    this.eventSystem = eventSystem;
  }

  update(_dt: number): void {}

  /**
   * 强化装备
   */
  enhance(equipmentId: string): EnhanceResult | null {
    const equipment = this.state.allEquipment[equipmentId];
    if (!equipment) return null;

    // 检查强化上限
    const maxLevel = this.getMaxEnhanceLevel();
    if (equipment.enhanceLevel >= maxLevel) {
      return {
        success: false,
        newLevel: equipment.enhanceLevel,
        cost: { stones: 0, starCoins: 0 },
        message: `已达强化上限 +${maxLevel}`,
      };
    }

    // 计算消耗
    const cost = this.getEnhanceCost(equipment.enhanceLevel);

    // 检查材料
    const stoneItem = this.state.inventory.items['enhancementStone'];
    if (!stoneItem || stoneItem.quantity < cost.stones) {
      return {
        success: false,
        newLevel: equipment.enhanceLevel,
        cost,
        message: '强化石不足',
      };
    }

    // 检查星币
    if (this.state.currency.starCoins < cost.starCoins) {
      return {
        success: false,
        newLevel: equipment.enhanceLevel,
        cost,
        message: '星币不足',
      };
    }

    // 扣除消耗
    stoneItem.quantity -= cost.stones;
    if (stoneItem.quantity <= 0) {
      delete this.state.inventory.items['enhancementStone'];
    }
    this.state.currency.starCoins -= cost.starCoins;

    // 判定成功/失败
    const successRate = this.getSuccessRate(equipment.enhanceLevel);
    const roll = Math.random();
    const success = roll < successRate;

    if (success) {
      // 强化成功
      equipment.enhanceLevel += 1;

      // 更新统计
      this.state.stats_log.totalEnhanceCount += 1;
      if (equipment.enhanceLevel > this.state.stats_log.highestEnhanceLevel) {
        this.state.stats_log.highestEnhanceLevel = equipment.enhanceLevel;
      }

      this.events.emit('equipment:enhanced', {
        equipment,
        newLevel: equipment.enhanceLevel,
        success: true,
      });

      return {
        success: true,
        newLevel: equipment.enhanceLevel,
        cost,
        message: `强化成功！+${equipment.enhanceLevel}`,
      };
    } else {
      // 强化失败
      const penalty = this.getFailurePenalty(equipment.enhanceLevel);
      const oldLevel = equipment.enhanceLevel;

      // 保护符：仅对+101以上（存在惩罚的区间）生效
      // +101~+200 惩罚降1级 → 保护符效果：不降级（penalty=0）
      // +201+ 惩罚降2级 → 保护符效果：只降1级（penalty-1）
      let protectedPenalty = penalty;
      if (penalty > 0 && equipment.enhanceLevel > this.config.failurePenalty.safeLevel) {
        const protectionCharm = this.state.inventory.items['protection_charm'];
        if (protectionCharm && protectionCharm.quantity > 0) {
          protectionCharm.quantity -= 1;
          if (protectionCharm.quantity <= 0) {
            delete this.state.inventory.items['protection_charm'];
          }
          protectedPenalty = penalty - 1; // 保护符减少1级惩罚
        }
      }

      equipment.enhanceLevel = Math.max(0, equipment.enhanceLevel - protectedPenalty);

      this.events.emit('equipment:enhanceFailed', {
        equipment,
        oldLevel,
        newLevel: equipment.enhanceLevel,
        penalty: protectedPenalty,
      });

      return {
        success: false,
        newLevel: equipment.enhanceLevel,
        cost,
        message: protectedPenalty > 0
          ? `强化失败！+${oldLevel} → +${equipment.enhanceLevel}（降${protectedPenalty}级）`
          : '强化失败！',
      };
    }
  }

  previewBatchEnhance(equipmentIds: string[], targetLevel: number): BatchEnhancePreview {
    const maxLevel = this.getMaxEnhanceLevel();
    const safeTarget = Math.max(0, Math.min(maxLevel, Math.floor(targetLevel)));
    const totalCost = { stones: 0, starCoins: 0 };
    const failed: Array<{ equipmentId: string; reason: string }> = [];
    const plannedIds: string[] = [];
    let totalAttempts = 0;

    for (const equipmentId of [...new Set(equipmentIds)]) {
      const equipment = this.state.allEquipment[equipmentId];
      if (!equipment) {
        failed.push({ equipmentId, reason: '装备不存在' });
        continue;
      }
      if (equipment.locked) {
        failed.push({ equipmentId, reason: '装备已锁定' });
        continue;
      }
      if (equipment.enhanceLevel >= safeTarget) {
        failed.push({ equipmentId, reason: `已达到目标 +${safeTarget}` });
        continue;
      }

      plannedIds.push(equipmentId);
      for (let level = equipment.enhanceLevel; level < safeTarget; level++) {
        const cost = this.getEnhanceCost(level);
        totalCost.stones += cost.stones;
        totalCost.starCoins += cost.starCoins;
        totalAttempts += 1;
      }
    }

    const availableStones = this.state.inventory.items.enhancementStone?.quantity ?? 0;
    const hasMaterials = availableStones >= totalCost.stones && this.state.currency.starCoins >= totalCost.starCoins;
    if (plannedIds.length > 0 && !hasMaterials) {
      failed.push({
        equipmentId: '*',
        reason: `资源不足（强化石 ${availableStones}/${totalCost.stones}，星币 ${this.state.currency.starCoins}/${totalCost.starCoins}）`,
      });
    }

    return {
      equipmentIds: plannedIds,
      targetLevel: safeTarget,
      totalAttempts,
      totalCost,
      failed,
      canStart: plannedIds.length > 0 && hasMaterials,
    };
  }

  batchEnhanceToLevel(equipmentIds: string[], targetLevel: number): BatchEnhanceResult {
    const preview = this.previewBatchEnhance(equipmentIds, targetLevel);
    const cost = { stones: 0, starCoins: 0 };
    const processed = new Set<string>();
    const failed: Array<{ equipmentId: string; reason: string }> = preview.failed.filter(item => item.equipmentId !== '*');
    let successfulAttempts = 0;

    if (!preview.canStart) {
      return {
        success: false,
        equipmentIds: [],
        processedCount: 0,
        successfulAttempts: 0,
        failed: preview.failed,
        cost,
        message: preview.failed[preview.failed.length - 1]?.reason ?? '无法批量强化',
      };
    }

    for (const equipmentId of preview.equipmentIds) {
      const equipment = this.state.allEquipment[equipmentId];
      if (!equipment) continue;

      while (equipment.enhanceLevel < preview.targetLevel) {
        const before = equipment.enhanceLevel;
        const result = this.enhance(equipmentId);
        if (!result) {
          failed.push({ equipmentId, reason: '装备不存在' });
          break;
        }

        cost.stones += result.cost.stones;
        cost.starCoins += result.cost.starCoins;

        if (!result.success) {
          failed.push({ equipmentId, reason: result.message });
          break;
        }

        successfulAttempts += 1;
        processed.add(equipmentId);

        if (equipment.enhanceLevel <= before) {
          failed.push({ equipmentId, reason: '强化未提升等级' });
          break;
        }
      }
    }

    const processedIds = [...processed];
    if (processedIds.length > 0) {
      this.events.emit('equipment:batchEnhanced', {
        equipmentIds: processedIds,
        targetLevel: preview.targetLevel,
        successfulAttempts,
        cost,
      });
      this.state.equipmentOperationLog.unshift({
        action: 'batchEnhance',
        equipmentIds: processedIds,
        rewards: { starCoins: 0, items: {} },
        message: `已批量强化 ${processedIds.length} 件装备至目标 +${preview.targetLevel}`,
        createdAt: Date.now(),
      });
      this.state.equipmentOperationLog.splice(20);
    }

    return {
      success: processedIds.length > 0,
      equipmentIds: processedIds,
      processedCount: processedIds.length,
      successfulAttempts,
      failed,
      cost,
      message: processedIds.length > 0
        ? `已批量强化 ${processedIds.length} 件装备至目标 +${preview.targetLevel}`
        : (failed[0]?.reason ?? '批量强化未完成'),
    };
  }

  /**
   * 获取强化系数
   *
   * +50以下：1.25^level
   * +50以上：1.25^50 × (1 + (level-50) × 0.05)（衰减公式，防止数值溢出）
   */
  getEnhanceCoefficient(level: number): number {
    const decayLevel = this.config.enhanceCoefficientDecayLevel ?? 50;
    const decayRate = this.config.enhanceCoefficientDecayRate ?? 0.05;

    if (level <= decayLevel) {
      return Math.pow(this.config.enhanceCoefficientBase, level);
    }

    // 衰减公式：1.25^50 × (1 + (level-50) × 0.05)
    const baseCoeff = Math.pow(this.config.enhanceCoefficientBase, decayLevel);
    return Math.min(baseCoeff * (1 + (level - decayLevel) * decayRate), Number.MAX_SAFE_INTEGER);
  }

  /**
   * 获取强化成功率（含事件加成）
   *
   * 基础公式：max(5%, 100% - level × 0.5%)
   * 事件加成：来自事件系统的 enhance_success_rate buff
   */
  getSuccessRate(level: number): number {
    const { baseRate, decreasePerLevel, minRate } = this.config.successRateFormula;
    const baseRateValue = Math.max(minRate, baseRate - level * decreasePerLevel);
    const eventBonus = this.eventSystem?.getEnhanceBonusRate() ?? 0;
    return Math.min(1.0, baseRateValue + eventBonus);
  }

  /**
   * 获取强化消耗
   *
   * 公式：强化石 = 境界等级 × (1 + 强化等级 × 0.1)
   *       星币 = 100 × 境界等级² × 1.2^强化等级
   */
  getEnhanceCost(level: number): { stones: number; starCoins: number } {
    const realmLevel = this.state.realm.level;
    const { stonesBase, stonesPerEnhanceLevel, starCoinsBase, starCoinsRealmPower, starCoinsEnhanceMultiplier } = this.config.costFormula;
    const rawStarCoins = starCoinsBase * Math.pow(realmLevel, starCoinsRealmPower) * Math.pow(starCoinsEnhanceMultiplier, level);
    // 防溢出：超过 MAX_SAFE_INTEGER 时截断，确保成本检查不会因 Infinity 绕过
    const starCoins = Math.floor(Math.min(rawStarCoins, Number.MAX_SAFE_INTEGER));
    return {
      stones: Math.ceil(realmLevel * (stonesBase + level * stonesPerEnhanceLevel)),
      starCoins,
    };
  }

  /**
   * 获取失败惩罚（降级数）
   */
  getFailurePenalty(level: number): number {
    const { safeLevel, penaltyLevels } = this.config.failurePenalty;
    if (level <= safeLevel) return 0;

    for (const penalty of penaltyLevels) {
      if (level >= penalty.minLevel && level <= penalty.maxLevel) {
        return penalty.downgrade;
      }
    }
    return 0;
  }

  /**
   * 获取当前强化上限
   */
  getMaxEnhanceLevel(): number {
    const cycle = this.state.cycle.currentCycle;
    if (cycle === 1) return this.config.maxEnhanceLevel.cycle1 ?? 15;
    if (cycle <= 5) return this.config.maxEnhanceLevel.cycle2to5 ?? 30;
    const endless = this.config.maxEnhanceLevel.endless ?? -1;
    return endless < 0 ? Number.MAX_SAFE_INTEGER : endless;
  }

  /**
   * 获取强化信息（用于UI显示）
   */
  getEnhanceInfo(equipmentId: string): {
    currentLevel: number;
    maxLevel: number;
    coefficient: number;
    successRate: number;
    cost: { stones: number; starCoins: number };
    failurePenalty: number;
    canEnhance: boolean;
  } | null {
    const equipment = this.state.allEquipment[equipmentId];
    if (!equipment) return null;

    const maxLevel = this.getMaxEnhanceLevel();
    const coefficient = this.getEnhanceCoefficient(equipment.enhanceLevel);
    const successRate = this.getSuccessRate(equipment.enhanceLevel);
    const cost = this.getEnhanceCost(equipment.enhanceLevel);
    const failurePenalty = this.getFailurePenalty(equipment.enhanceLevel);

    const stoneItem = this.state.inventory.items['enhancementStone'];
    const hasStones = stoneItem ? stoneItem.quantity >= cost.stones : false;
    const hasCoins = this.state.currency.starCoins >= cost.starCoins;

    return {
      currentLevel: equipment.enhanceLevel,
      maxLevel,
      coefficient,
      successRate,
      cost,
      failurePenalty,
      canEnhance: equipment.enhanceLevel < maxLevel && hasStones && hasCoins,
    };
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

/**
 * 星渊仙途 - 图纸系统
 *
 * 职责：
 * - 装备打造需对应图纸
 * - 图纸品质锁定产出品质
 * - 图纸不可消耗（学习后永久可用）
 * - 图纸获取渠道
 *
 * 设计参考：04-装备系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, EquipmentQuality } from '../core/GameState';

/** 图纸配置 */
interface BlueprintConfig {
  id: string;
  name: string;
  description: string;
  equipmentTemplateId: string;
  quality: EquipmentQuality;
  price: number;
  currency: 'starCoins' | 'spiritStones';
  unlockCondition?: { level?: number };
}

/** 图纸配置表 */
const BLUEPRINT_CONFIGS: Record<string, BlueprintConfig> = {
  // 玄铁套装图纸
  bp_xuantie_sword: { id: 'bp_xuantie_sword', name: '玄铁剑图纸', description: '玄铁剑打造图纸', equipmentTemplateId: 'xuantie_sword', quality: 'common', price: 1000, currency: 'starCoins' },
  bp_xuantie_helmet: { id: 'bp_xuantie_helmet', name: '玄铁盔图纸', description: '玄铁盔打造图纸', equipmentTemplateId: 'xuantie_helmet', quality: 'common', price: 1000, currency: 'starCoins' },
  bp_xuantie_armor: { id: 'bp_xuantie_armor', name: '玄铁铠图纸', description: '玄铁铠打造图纸', equipmentTemplateId: 'xuantie_armor', quality: 'common', price: 1000, currency: 'starCoins' },

  // 合金套装图纸
  bp_hejin_sword: { id: 'bp_hejin_sword', name: '合金剑图纸', description: '合金剑打造图纸', equipmentTemplateId: 'hejin_sword', quality: 'fine', price: 8000, currency: 'starCoins', unlockCondition: { level: 11 } },
  bp_hejin_helmet: { id: 'bp_hejin_helmet', name: '合金盔图纸', description: '合金盔打造图纸', equipmentTemplateId: 'hejin_helmet', quality: 'fine', price: 8000, currency: 'starCoins', unlockCondition: { level: 11 } },

  // 幽冥套装图纸
  bp_youming_sword: { id: 'bp_youming_sword', name: '幽冥剑图纸', description: '幽冥剑打造图纸', equipmentTemplateId: 'youming_sword', quality: 'rare', price: 30000, currency: 'starCoins', unlockCondition: { level: 21 } },
  bp_youming_helmet: { id: 'bp_youming_helmet', name: '幽冥盔图纸', description: '幽冥盔打造图纸', equipmentTemplateId: 'youming_helmet', quality: 'rare', price: 30000, currency: 'starCoins', unlockCondition: { level: 21 } },

  // 天晶套装图纸
  bp_tianjing_sword: { id: 'bp_tianjing_sword', name: '天晶剑图纸', description: '天晶剑打造图纸', equipmentTemplateId: 'tianjing_sword', quality: 'epic', price: 100000, currency: 'starCoins', unlockCondition: { level: 31 } },

  // 混沌套装图纸
  bp_hundun_sword: { id: 'bp_hundun_sword', name: '混沌剑图纸', description: '混沌剑打造图纸', equipmentTemplateId: 'hundun_sword', quality: 'legendary', price: 500000, currency: 'starCoins', unlockCondition: { level: 41 } },

  // 天道套装图纸（灵石阁）
  bp_tiandao_sword: { id: 'bp_tiandao_sword', name: '天道剑图纸', description: '天道剑打造图纸', equipmentTemplateId: 'tiandao_sword', quality: 'mythic', price: 80, currency: 'spiritStones', unlockCondition: { level: 51 } },
};

export class BlueprintSystem implements GameSystem {
  readonly name = 'Blueprint';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {}

  /**
   * 是否已学习图纸
   */
  hasBlueprint(blueprintId: string): boolean {
    const item = this.state.inventory.items[blueprintId];
    return (item?.quantity ?? 0) > 0;
  }

  /**
   * 是否有装备图纸
   */
  hasBlueprintForEquipment(equipmentTemplateId: string): boolean {
    const blueprint = Object.values(BLUEPRINT_CONFIGS).find(b => b.equipmentTemplateId === equipmentTemplateId);
    if (!blueprint) return false;
    return this.hasBlueprint(blueprint.id);
  }

  /**
   * 获取图纸品质
   */
  getBlueprintQuality(equipmentTemplateId: string): EquipmentQuality | null {
    const blueprint = Object.values(BLUEPRINT_CONFIGS).find(b => b.equipmentTemplateId === equipmentTemplateId);
    return blueprint?.quality ?? null;
  }

  /**
   * 学习图纸
   */
  learnBlueprint(blueprintId: string): boolean {
    const config = BLUEPRINT_CONFIGS[blueprintId];
    if (!config) return false;

    // 检查解锁条件
    if (config.unlockCondition?.level && this.state.realm.level < config.unlockCondition.level) {
      return false;
    }

    // 检查货币
    if (config.currency === 'starCoins') {
      if (this.state.currency.starCoins < config.price) return false;
      this.state.currency.starCoins -= config.price;
    } else {
      if (this.state.currency.spiritStones < config.price) return false;
      this.state.currency.spiritStones -= config.price;
    }

    // 添加到背包（永久可用）
    const item = this.state.inventory.items[blueprintId];
    if (item) {
      item.quantity += 1;
    } else {
      this.state.inventory.items[blueprintId] = {
        id: blueprintId,
        name: config.name,
        type: 'blueprint',
        quantity: 1,
        maxStack: 1,
      };
    }

    this.events.emit('blueprint:learned', { blueprintId, equipmentTemplateId: config.equipmentTemplateId });
    return true;
  }

  /**
   * 获取可用图纸列表
   */
  getAvailableBlueprints(): Array<BlueprintConfig & { learned: boolean; canAfford: boolean }> {
    return Object.values(BLUEPRINT_CONFIGS).map(config => {
      const learned = this.hasBlueprint(config.id);
      const canAfford = config.currency === 'starCoins'
        ? this.state.currency.starCoins >= config.price
        : this.state.currency.spiritStones >= config.price;

      return { ...config, learned, canAfford };
    });
  }

  /**
   * 获取图纸配置
   */
  getBlueprintConfig(blueprintId: string): BlueprintConfig | null {
    return BLUEPRINT_CONFIGS[blueprintId] ?? null;
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

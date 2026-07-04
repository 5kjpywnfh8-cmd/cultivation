/**
 * 星渊仙途 - 套装效果系统
 *
 * 职责：
 * - 检测已穿戴装备的套装件数
 * - 2/4/6件触发对应效果
 * - 效果叠加到玩家属性
 *
 * 设计参考：04-装备系统.md 五-B节
 */

import type { PlayerState, EquipmentSlot } from '../core/GameState';

/** 套装效果配置 */
interface SetBonusConfig {
  id: string;
  name: string;
  pieces: {
    2: Record<string, number>;
    4: Record<string, number>;
    6: Record<string, number>;
  };
}

/** 套装效果定义（6套） - 按设计文档 04-装备系统.md */
const SET_BONUSES: Record<string, SetBonusConfig> = {
  xuantie: {
    id: 'xuantie',
    name: '玄铁套装',
    pieces: {
      2: { atkPct: 0.10, defPct: 0.10 },
      4: { hpPct: 0.20, gatherSpeed: 0.15 },
      6: { allStatsPct: 0.15, starYuanGain: 0.10 },
    },
  },
  hejin: {
    id: 'hejin',
    name: '合金套装',
    pieces: {
      2: { atkPct: 0.12, defPct: 0.12 },
      4: { hpPct: 0.25, critRate: 0.03 },
      6: { allStatsPct: 0.18, starYuanGain: 0.15, prodSpeed: 0.10 },
    },
  },
  youming: {
    id: 'youming',
    name: '幽冥套装',
    pieces: {
      2: { atkPct: 0.15, defPct: 0.15 },
      4: { hpPct: 0.30, critDmg: 0.15, penetration: 0.05 },
      6: { allStatsPct: 0.20, starYuanGain: 0.20, undeadDmg: 0.20 },
    },
  },
  tianjing: {
    id: 'tianjing',
    name: '天晶套装',
    pieces: {
      2: { atkPct: 0.18, defPct: 0.18 },
      4: { hpPct: 0.35, critRate: 0.05, critDmg: 0.20 },
      6: { allStatsPct: 0.25, starYuanGain: 0.25, cdr: 0.10, thunderDmg: 0.30 },
    },
  },
  hundun: {
    id: 'hundun',
    name: '混沌套装',
    pieces: {
      2: { atkPct: 0.20, defPct: 0.20 },
      4: { hpPct: 0.40, critRate: 0.08, penetration: 0.10 },
      6: { allStatsPct: 0.30, starYuanGain: 0.30, skillDmg: 0.20, dmgReduction: 0.10 },
    },
  },
  tiandao: {
    id: 'tiandao',
    name: '天道套装',
    pieces: {
      2: { atkPct: 0.25, defPct: 0.25 },
      4: { hpPct: 0.50, critRate: 0.10, critDmg: 0.30, penetration: 0.15 },
      6: { allStatsPct: 0.40, starYuanGain: 0.50, cdr: 0.15 },
    },
  },
};

export class SetBonusSystem {
  private state: PlayerState;
  private externalBonuses: Record<string, SetBonusConfig> | null = null;

  constructor(state: PlayerState, config?: { setBonuses?: Record<string, SetBonusConfig> }) {
    this.state = state;
    if (config?.setBonuses) this.externalBonuses = config.setBonuses;
  }

  /**
   * 获取当前套装件数统计
   */
  getSetCounts(): Record<string, number> {
    const counts: Record<string, number> = {};

    for (const slot of ['weapon', 'helmet', 'armor', 'gauntlet', 'boot', 'talisman'] as EquipmentSlot[]) {
      const equipId = this.state.equippedGear[slot];
      if (!equipId) continue;

      const equip = this.state.allEquipment[equipId];
      if (!equip) continue;

      // 从装备模板ID提取套装名（如 xuantie_sword → xuantie）
      const setId = this.extractSetId(equip.templateId);
      if (setId) {
        counts[setId] = (counts[setId] ?? 0) + 1;
      }
    }

    return counts;
  }

  /**
   * 获取套装图纸
   *
   * 套装图纸通过商店购买或Boss掉落获得
   */
  getSetBlueprints(): Array<{ setId: string; name: string; blueprintId: string; price: number; currency: string }> {
    return [
      { setId: 'xuantie', name: '玄铁套装图纸', blueprintId: 'bp_xuantie_set', price: 1000, currency: 'starCoins' },
      { setId: 'hejin', name: '合金套装图纸', blueprintId: 'bp_hejin_set', price: 8000, currency: 'starCoins' },
      { setId: 'youming', name: '幽冥套装图纸', blueprintId: 'bp_youming_set', price: 30000, currency: 'starCoins' },
      { setId: 'tianjing', name: '天晶套装图纸', blueprintId: 'bp_tianjing_set', price: 100000, currency: 'starCoins' },
      { setId: 'hundun', name: '混沌套装图纸', blueprintId: 'bp_hundun_set', price: 500000, currency: 'starCoins' },
      { setId: 'tiandao', name: '天道套装图纸', blueprintId: 'bp_tiandao_set', price: 80, currency: 'spiritStones' },
    ];
  }

  /**
   * 获取套装最低品质（混合品质规则）
   *
   * 同套装6件可混合品质（如3稀有+3史诗），套装效果按最低品质件计算加成
   */
  getSetMinQuality(setId: string): string | null {
    const qualities: string[] = [];

    for (const slot of ['weapon', 'helmet', 'armor', 'gauntlet', 'boot', 'talisman'] as EquipmentSlot[]) {
      const equipId = this.state.equippedGear[slot];
      if (!equipId) continue;

      const equip = this.state.allEquipment[equipId];
      if (!equip) continue;

      const currentSetId = this.extractSetId(equip.templateId);
      if (currentSetId === setId) {
        qualities.push(equip.quality);
      }
    }

    if (qualities.length === 0) return null;

    // 品质排序（从低到高）
    const qualityOrder: Record<string, number> = {
      common: 0, fine: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, ancient: 6, infinite: 7,
    };

    return qualities.reduce((min, q) =>
      (qualityOrder[q] ?? 0) < (qualityOrder[min] ?? 0) ? q : min
    );
  }

  /**
   * 获取当前激活的套装效果（所有层级叠加）
   * 6件 = 2件 + 4件 + 6件 效果全部激活
   * 混合品质时按最低品质计算加成
   */
  getActiveBonuses(): Array<{ setId: string; name: string; pieces: number; bonus: Record<string, number>; minQuality: string | null }> {
    const setCounts = this.getSetCounts();
    const active: Array<{ setId: string; name: string; pieces: number; bonus: Record<string, number>; minQuality: string | null }> = [];
    const bonuses = this.externalBonuses ?? SET_BONUSES;

    for (const [setId, count] of Object.entries(setCounts)) {
      const config = bonuses[setId];
      if (!config) continue;

      const minQuality = this.getSetMinQuality(setId);

      // 2件效果
      if (count >= 2) {
        active.push({ setId, name: config.name, pieces: 2, bonus: config.pieces[2], minQuality });
      }
      // 4件效果
      if (count >= 4) {
        active.push({ setId, name: config.name, pieces: 4, bonus: config.pieces[4], minQuality });
      }
      // 6件效果
      if (count >= 6) {
        active.push({ setId, name: config.name, pieces: 6, bonus: config.pieces[6], minQuality });
      }
    }

    return active;
  }

  /**
   * 获取套装属性加成汇总
   */
  getSetBonusStats(): Record<string, number> {
    const totals: Record<string, number> = {};
    const active = this.getActiveBonuses();

    for (const { bonus } of active) {
      for (const [stat, value] of Object.entries(bonus)) {
        totals[stat] = (totals[stat] ?? 0) + value;
      }
    }

    return totals;
  }

  /**
   * 获取所有套装配置
   */
  getAllSetConfigs(): SetBonusConfig[] {
    return Object.values(SET_BONUSES);
  }

  /**
   * 从装备模板ID提取套装ID
   */
  private extractSetId(templateId: string): string | null {
    // 模板ID格式：套装名_部位，如 xuantie_sword, hejin_helmet
    const parts = templateId.split('_');
    if (parts.length >= 2 && parts[0]) {
      return parts[0];
    }
    return null;
  }
}

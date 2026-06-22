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

/** 套装效果定义（6套） */
const SET_BONUSES: Record<string, SetBonusConfig> = {
  xuantie: {
    id: 'xuantie',
    name: '玄铁套装',
    pieces: {
      2: { atkPct: 0.10, defPct: 0.10 },
      4: { critRate: 0.05, penetration: 0.05 },
      6: { atkPct: 0.20, defPct: 0.15, hpPct: 0.15 },
    },
  },
  hejin: {
    id: 'hejin',
    name: '合金套装',
    pieces: {
      2: { atkPct: 0.12, defPct: 0.12 },
      4: { critRate: 0.08, dodge: 0.05 },
      6: { atkPct: 0.25, defPct: 0.20, hpPct: 0.20 },
    },
  },
  youming: {
    id: 'youming',
    name: '幽冥套装',
    pieces: {
      2: { atkPct: 0.15, penetration: 0.08 },
      4: { critDmg: 0.20, critRate: 0.10 },
      6: { atkPct: 0.30, penetration: 0.15, critDmg: 0.30 },
    },
  },
  tianjing: {
    id: 'tianjing',
    name: '天晶套装',
    pieces: {
      2: { defPct: 0.15, hpPct: 0.15 },
      4: { dodge: 0.10, dmgReduction: 0.05 },
      6: { defPct: 0.30, hpPct: 0.30, dodge: 0.15 },
    },
  },
  hundun: {
    id: 'hundun',
    name: '混沌套装',
    pieces: {
      2: { atkPct: 0.18, defPct: 0.18 },
      4: { critRate: 0.12, penetration: 0.12 },
      6: { atkPct: 0.35, defPct: 0.35, hpPct: 0.35 },
    },
  },
  tiandao: {
    id: 'tiandao',
    name: '天道套装',
    pieces: {
      2: { atkPct: 0.20, defPct: 0.20 },
      4: { critRate: 0.15, critDmg: 0.30 },
      6: { atkPct: 0.40, defPct: 0.40, hpPct: 0.40 },
    },
  },
};

export class SetBonusSystem {
  private state: PlayerState;

  constructor(state: PlayerState) {
    this.state = state;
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
   * 获取当前激活的套装效果
   */
  getActiveBonuses(): Array<{ setId: string; name: string; pieces: number; bonus: Record<string, number> }> {
    const setCounts = this.getSetCounts();
    const active: Array<{ setId: string; name: string; pieces: number; bonus: Record<string, number> }> = [];

    for (const [setId, count] of Object.entries(setCounts)) {
      const config = SET_BONUSES[setId];
      if (!config) continue;

      // 6件效果
      if (count >= 6) {
        active.push({ setId, name: config.name, pieces: 6, bonus: config.pieces[6] });
      }
      // 4件效果
      else if (count >= 4) {
        active.push({ setId, name: config.name, pieces: 4, bonus: config.pieces[4] });
      }
      // 2件效果
      else if (count >= 2) {
        active.push({ setId, name: config.name, pieces: 2, bonus: config.pieces[2] });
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

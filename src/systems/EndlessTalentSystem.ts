/**
 * 星渊仙途 - 无尽天赋系统
 *
 * 职责：
 * - 攻击树/防御树/辅助树 3条分支
 * - 14个天赋节点
 * - 每层通关获3天赋点
 * - 天赋效果永久叠加
 *
 * 设计参考：10-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 天赋节点配置 */
interface TalentNodeConfig {
  id: string;
  name: string;
  description: string;
  branch: 'attack' | 'defense' | 'support';
  maxLevel: number;
  costPerLevel: number;
  effectPerLevel: number;
  effectType: string;
  prerequisites: string[];
}

/** 天赋配置表 */
const TALENT_CONFIGS: TalentNodeConfig[] = [
  // 攻击树（按设计文档 10-二周目与无尽模式.md）
  { id: 'atk_1', name: '攻击强化', description: '攻击+{value}%', branch: 'attack', maxLevel: 50, costPerLevel: 5, effectPerLevel: 2, effectType: 'attackPct', prerequisites: [] },
  { id: 'atk_2', name: '暴击强化', description: '暴击率+{value}%', branch: 'attack', maxLevel: 30, costPerLevel: 8, effectPerLevel: 1, effectType: 'critRate', prerequisites: ['atk_1'] },
  { id: 'atk_3', name: '暴击伤害', description: '暴击伤害+{value}%', branch: 'attack', maxLevel: 30, costPerLevel: 6, effectPerLevel: 3, effectType: 'critDmg', prerequisites: ['atk_2'] },
  { id: 'atk_4', name: '穿透强化', description: '穿透+{value}%', branch: 'attack', maxLevel: 30, costPerLevel: 10, effectPerLevel: 2, effectType: 'penetration', prerequisites: ['atk_1'] },
  { id: 'atk_5', name: '技能伤害', description: '技能伤害+{value}%', branch: 'attack', maxLevel: 25, costPerLevel: 12, effectPerLevel: 3, effectType: 'skillDmg', prerequisites: ['atk_3'] },

  // 防御树
  { id: 'def_1', name: '防御强化', description: '防御+{value}%', branch: 'defense', maxLevel: 50, costPerLevel: 5, effectPerLevel: 2, effectType: 'defensePct', prerequisites: [] },
  { id: 'def_2', name: '生命强化', description: '生命+{value}%', branch: 'defense', maxLevel: 50, costPerLevel: 5, effectPerLevel: 2, effectType: 'hpPct', prerequisites: ['def_1'] },
  { id: 'def_3', name: '减伤强化', description: '减伤+{value}%', branch: 'defense', maxLevel: 25, costPerLevel: 10, effectPerLevel: 1, effectType: 'dmgReduction', prerequisites: ['def_2'] },
  { id: 'def_4', name: '闪避强化', description: '闪避率+{value}%', branch: 'defense', maxLevel: 30, costPerLevel: 8, effectPerLevel: 1, effectType: 'dodge', prerequisites: ['def_1'] },

  // 辅助树
  { id: 'sup_1', name: '采集强化', description: '采集速度+{value}%', branch: 'support', maxLevel: 30, costPerLevel: 5, effectPerLevel: 3, effectType: 'gatherSpeed', prerequisites: [] },
  { id: 'sup_2', name: '生产强化', description: '生产速度+{value}%', branch: 'support', maxLevel: 30, costPerLevel: 5, effectPerLevel: 3, effectType: 'prodSpeed', prerequisites: ['sup_1'] },
  { id: 'sup_3', name: '星元强化', description: '星元获取+{value}%', branch: 'support', maxLevel: 30, costPerLevel: 5, effectPerLevel: 3, effectType: 'starYuanGain', prerequisites: ['sup_1'] },
  { id: 'sup_4', name: '掉落强化', description: '掉落率+{value}%', branch: 'support', maxLevel: 25, costPerLevel: 8, effectPerLevel: 2, effectType: 'dropRate', prerequisites: ['sup_2'] },
  { id: 'sup_5', name: '星币强化', description: '星币获取+{value}%', branch: 'support', maxLevel: 30, costPerLevel: 5, effectPerLevel: 3, effectType: 'starCoinGain', prerequisites: ['sup_1'] },
];

export class EndlessTalentSystem implements GameSystem {
  readonly name = 'EndlessTalent';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {}

  /**
   * 获取天赋节点列表
   */
  getTalentNodes(): Array<TalentNodeConfig & { level: number; canUpgrade: boolean; cost: number }> {
    const talents = this.state.endless?.talents ?? {};
    const totalPoints = this.state.endless?.totalTalentPoints ?? 0;
    const spentPoints = this.state.endless?.spentTalentPoints ?? 0;
    const availablePoints = totalPoints - spentPoints;

    return TALENT_CONFIGS.map(config => {
      const state = talents[config.id];
      const level = state?.level ?? 0;
      const cost = config.costPerLevel;
      const canUpgrade = level < config.maxLevel && availablePoints >= cost && this.arePrerequisitesMet(config);

      return { ...config, level, canUpgrade, cost };
    });
  }

  /**
   * 检查前置条件
   */
  private arePrerequisitesMet(config: TalentNodeConfig): boolean {
    if (config.prerequisites.length === 0) return true;
    const talents = this.state.endless?.talents ?? {};

    return config.prerequisites.every(prereqId => {
      const prereq = talents[prereqId];
      const prereqConfig = TALENT_CONFIGS.find(c => c.id === prereqId);
      return prereq && prereqConfig && prereq.level >= prereqConfig.maxLevel;
    });
  }

  /**
   * 升级天赋
   */
  upgradeTalent(talentId: string): boolean {
    const config = TALENT_CONFIGS.find(c => c.id === talentId);
    if (!config) return false;

    const talents = this.state.endless?.talents ?? {};
    const state = talents[talentId];
    const level = state?.level ?? 0;

    if (level >= config.maxLevel) return false;

    const totalPoints = this.state.endless?.totalTalentPoints ?? 0;
    const spentPoints = this.state.endless?.spentTalentPoints ?? 0;
    const availablePoints = totalPoints - spentPoints;

    if (availablePoints < config.costPerLevel) return false;
    if (!this.arePrerequisitesMet(config)) return false;

    // 升级
    if (!this.state.endless) return false;
    if (!this.state.endless.talents[talentId]) {
      this.state.endless.talents[talentId] = { id: talentId, level: 0, maxLevel: config.maxLevel };
    }
    this.state.endless.talents[talentId]!.level += 1;
    this.state.endless.spentTalentPoints += config.costPerLevel;

    this.events.emit('talent:upgraded', { talentId, level: level + 1 });
    return true;
  }

  /**
   * 获取天赋效果汇总
   */
  getTalentEffects(): Record<string, number> {
    const talents = this.state.endless?.talents ?? {};
    const effects: Record<string, number> = {};

    for (const config of TALENT_CONFIGS) {
      const state = talents[config.id];
      if (!state || state.level <= 0) continue;

      const value = state.level * config.effectPerLevel;
      effects[config.effectType] = (effects[config.effectType] ?? 0) + value;
    }

    return effects;
  }

  /**
   * 获取指定类型天赋加成
   */
  getTalentBonus(effectType: string): number {
    const effects = this.getTalentEffects();
    return effects[effectType] ?? 0;
  }

  /**
   * 获取天赋点信息
   */
  getTalentPointsInfo(): { total: number; spent: number; available: number } {
    const total = this.state.endless?.totalTalentPoints ?? 0;
    const spent = this.state.endless?.spentTalentPoints ?? 0;
    return { total, spent, available: total - spent };
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

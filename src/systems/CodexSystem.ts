/**
 * 星渊仙途 - 图鉴系统
 *
 * 职责：
 * - 星球图鉴（发现所有星球）
 * - 怪物图鉴（击败所有怪物）
 * - 装备图鉴（收集所有装备）
 * - 资源图鉴（采集所有资源）
 * - 进度奖励（称号/特殊道具/成就点数）
 *
 * 设计参考：07-任务与成就系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 图鉴类别 */
export type CodexCategory = 'materials' | 'equipment' | 'monsters' | 'skills' | 'planets';

/** 图鉴条目 */
export interface CodexEntry {
  id: string;
  name: string;
  category: CodexCategory;
  discoveredAt: number;
  count: number; // 收集/击败次数
}

/** 图鉴进度奖励 */
export interface CodexReward {
  threshold: number; // 需要收集的数量
  rewardType: 'title' | 'item' | 'achievement_points';
  rewardId: string;
  rewardAmount?: number;
  claimed: boolean;
}

/** 图鉴类别配置 */
const CATEGORY_CONFIGS: Record<CodexCategory, { name: string; icon: string; rewards: CodexReward[] }> = {
  materials: {
    name: '材料图鉴',
    icon: '📦',
    rewards: [
      { threshold: 10, rewardType: 'title', rewardId: 'collector_10', claimed: false },
      { threshold: 30, rewardType: 'title', rewardId: 'collector_30', claimed: false },
      { threshold: 50, rewardType: 'title', rewardId: 'collector_50', claimed: false },
    ],
  },
  equipment: {
    name: '装备图鉴',
    icon: '🛡',
    rewards: [
      { threshold: 10, rewardType: 'achievement_points', rewardId: 'equip_10', rewardAmount: 50, claimed: false },
      { threshold: 30, rewardType: 'achievement_points', rewardId: 'equip_30', rewardAmount: 100, claimed: false },
      { threshold: 50, rewardType: 'achievement_points', rewardId: 'equip_50', rewardAmount: 200, claimed: false },
    ],
  },
  monsters: {
    name: '怪物图鉴',
    icon: '👾',
    rewards: [
      { threshold: 10, rewardType: 'achievement_points', rewardId: 'monster_10', rewardAmount: 50, claimed: false },
      { threshold: 30, rewardType: 'achievement_points', rewardId: 'monster_30', rewardAmount: 100, claimed: false },
      { threshold: 50, rewardType: 'achievement_points', rewardId: 'monster_50', rewardAmount: 200, claimed: false },
    ],
  },
  skills: {
    name: '功法图鉴',
    icon: '✨',
    rewards: [
      { threshold: 10, rewardType: 'achievement_points', rewardId: 'skill_10', rewardAmount: 50, claimed: false },
      { threshold: 15, rewardType: 'achievement_points', rewardId: 'skill_15', rewardAmount: 100, claimed: false },
    ],
  },
  planets: {
    name: '星球图鉴',
    icon: '🌍',
    rewards: [
      { threshold: 5, rewardType: 'achievement_points', rewardId: 'planet_5', rewardAmount: 50, claimed: false },
      { threshold: 10, rewardType: 'achievement_points', rewardId: 'planet_10', rewardAmount: 100, claimed: false },
    ],
  },
};

export class CodexSystem implements GameSystem {
  readonly name = 'Codex';

  private state: PlayerState;
  private events: EventBus;

  /** 图鉴数据 */
  private entries: Map<string, CodexEntry> = new Map();

  /** 奖励状态 */
  private rewards: Record<CodexCategory, CodexReward[]>;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;

    // 初始化奖励状态
    this.rewards = {} as Record<CodexCategory, CodexReward[]>;
    for (const [category, config] of Object.entries(CATEGORY_CONFIGS)) {
      this.rewards[category as CodexCategory] = config.rewards.map(r => ({ ...r }));
    }

    // 订阅事件，自动记录图鉴
    this.subscribeEvents();
  }

  update(_dt: number): void {}

  /**
   * 订阅事件总线，自动发现图鉴条目
   */
  private subscribeEvents(): void {
    // 资源采集 → 材料图鉴
    this.events.on('resource:gathered', (data) => {
      const { resourceId } = data as { resourceId: string; amount: number; planetId: string };
      this.discoverMaterial(resourceId);
    });

    // 装备打造/掉落 → 装备图鉴
    this.events.on('equipment:crafted', (data) => {
      const { equipment } = data as { equipment: { templateId: string } };
      this.discoverEquipment(equipment.templateId);
    });
    this.events.on('equipment:dropped', (data) => {
      const { equipment } = data as { equipment: { templateId: string } };
      this.discoverEquipment(equipment.templateId);
    });

    // 战斗胜利 → 怪物图鉴
    this.events.on('combat:victory', (data) => {
      const { targetId } = data as { targetId: string };
      this.discoverMonster(targetId);
    });
    this.events.on('combat:defeat', (data) => {
      const { targetId } = data as { targetId: string };
      this.discoverMonster(targetId);
    });

    // Boss战 → 怪物图鉴
    this.events.on('combat:bossStart', (data) => {
      const { bossId } = data as { bossId: string };
      this.discoverMonster(bossId);
    });

    // 功法学习 → 功法图鉴
    this.events.on('skill:learned', (data) => {
      const { skillId } = data as { skillId: string };
      this.discoverSkill(skillId);
    });

    // 星球发现/解锁 → 星球图鉴
    this.events.on('planet:discovered', (data) => {
      const { planetId } = data as { planetId: string };
      this.discoverPlanet(planetId);
    });
    this.events.on('planet:unlocked', (data) => {
      const { planetId } = data as { planetId: string };
      this.discoverPlanet(planetId);
    });
    this.events.on('planet:switched', (data) => {
      const { planetId } = data as { planetId: string };
      this.discoverPlanet(planetId);
    });
  }

  /**
   * 记录发现材料
   */
  discoverMaterial(materialId: string): void {
    this.addEntry(materialId, 'materials');
  }

  /**
   * 记录发现装备
   */
  discoverEquipment(equipmentId: string): void {
    this.addEntry(equipmentId, 'equipment');
  }

  /**
   * 记录击败怪物
   */
  discoverMonster(monsterId: string): void {
    this.addEntry(monsterId, 'monsters');
  }

  /**
   * 记录学习功法
   */
  discoverSkill(skillId: string): void {
    this.addEntry(skillId, 'skills');
  }

  /**
   * 记录发现星球
   */
  discoverPlanet(planetId: string): void {
    this.addEntry(planetId, 'planets');
  }

  /**
   * 添加图鉴条目
   */
  private addEntry(id: string, category: CodexCategory): void {
    const key = `${category}:${id}`;
    const existing = this.entries.get(key);

    if (existing) {
      existing.count++;
    } else {
      this.entries.set(key, {
        id,
        name: id,
        category,
        discoveredAt: Date.now(),
        count: 1,
      });

      // 检查奖励
      this.checkRewards(category);
    }
  }

  /**
   * 检查并领取奖励
   */
  private checkRewards(category: CodexCategory): void {
    const count = this.getCategoryCount(category);
    const rewards = this.rewards[category];

    for (const reward of rewards) {
      if (!reward.claimed && count >= reward.threshold) {
        // 自动领取奖励
        reward.claimed = true;
        this.grantReward(reward);
      }
    }
  }

  /**
   * 发放奖励
   */
  private grantReward(reward: CodexReward): void {
    switch (reward.rewardType) {
      case 'achievement_points': {
        // 成就点数转为灵石奖励（与成就系统对齐）
        const amount = reward.rewardAmount ?? 50;
        this.state.currency.spiritStones += amount;
        break;
      }
      case 'item': {
        // 给予道具
        if (reward.rewardId) {
          this.addToInventory(reward.rewardId, reward.rewardAmount ?? 1);
        }
        break;
      }
      case 'title': {
        // 解锁称号
        if (!this.state.unlockedTitles.includes(reward.rewardId)) {
          this.state.unlockedTitles.push(reward.rewardId);
        }
        break;
      }
    }

    this.events.emit('codex:reward', {
      rewardType: reward.rewardType,
      rewardId: reward.rewardId,
      rewardAmount: reward.rewardAmount,
    });
  }

  /**
   * 获取类别收集数量
   */
  getCategoryCount(category: CodexCategory): number {
    let count = 0;
    this.entries.forEach(entry => {
      if (entry.category === category) count++;
    });
    return count;
  }

  /**
   * 获取类别所有条目
   */
  getCategoryEntries(category: CodexCategory): CodexEntry[] {
    const result: CodexEntry[] = [];
    this.entries.forEach(entry => {
      if (entry.category === category) result.push(entry);
    });
    return result;
  }

  /**
   * 获取已发现的材料ID集合
   */
  getDiscoveredMaterials(): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === 'materials') result.add(entry.id);
    });
    return result;
  }

  /**
   * 获取已发现的装备ID集合
   */
  getDiscoveredEquipment(): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === 'equipment') result.add(entry.id);
    });
    return result;
  }

  /**
   * 获取已发现的怪物ID集合
   */
  getDiscoveredMonsters(): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === 'monsters') result.add(entry.id);
    });
    return result;
  }

  /**
   * 获取已发现的功法ID集合
   */
  getDiscoveredSkills(): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === 'skills') result.add(entry.id);
    });
    return result;
  }

  /**
   * 获取已发现的星球ID集合
   */
  getDiscoveredPlanets(): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === 'planets') result.add(entry.id);
    });
    return result;
  }

  /**
   * 获取奖励状态
   */
  getRewards(category: CodexCategory): CodexReward[] {
    return this.rewards[category] ?? [];
  }

  /**
   * 获取所有奖励状态
   */
  getAllRewards(): Record<CodexCategory, CodexReward[]> {
    return this.rewards;
  }

  /**
   * 获取总收集进度
   */
  getTotalProgress(): { total: number; byCategory: Record<CodexCategory, number> } {
    const byCategory = {} as Record<CodexCategory, number>;
    for (const category of Object.keys(CATEGORY_CONFIGS) as CodexCategory[]) {
      byCategory[category] = this.getCategoryCount(category);
    }
    return {
      total: this.entries.size,
      byCategory,
    };
  }

  /**
   * 添加到背包
   */
  private addToInventory(itemId: string, amount: number): void {
    const item = this.state.inventory.items[itemId];
    if (item) {
      const cap = item.maxStack > 0 ? item.maxStack : Infinity;
      item.quantity = Math.min(item.quantity + amount, cap);
    } else {
      this.state.inventory.items[itemId] = {
        id: itemId,
        name: itemId,
        type: 'consumable',
        quantity: amount,
        maxStack: 0,
      };
    }
  }

  /**
   * 存档前：将 entries Map 同步到 state.codex
   */
  beforeSave(): void {
    const collectedEquipments: string[] = [];
    const collectedMaterials: string[] = [];
    const defeatedBosses: string[] = [];

    this.entries.forEach(entry => {
      switch (entry.category) {
        case 'equipment':
          collectedEquipments.push(entry.id);
          break;
        case 'materials':
          collectedMaterials.push(entry.id);
          break;
        case 'monsters':
          defeatedBosses.push(entry.id);
          break;
      }
    });

    this.state.codex.collectedEquipments = collectedEquipments;
    this.state.codex.collectedMaterials = collectedMaterials;
    this.state.codex.defeatedBosses = defeatedBosses;
  }

  /**
   * 加载后：从 state.codex 恢复 entries Map
   */
  afterLoad(): void {
    // 从 state.codex 恢复
    if (this.state.codex.collectedEquipments) {
      for (const id of this.state.codex.collectedEquipments) {
        const key = `equipment:${id}`;
        if (!this.entries.has(key)) {
          this.entries.set(key, {
            id, name: id, category: 'equipment',
            discoveredAt: Date.now(), count: 1,
          });
        }
      }
    }
    if (this.state.codex.collectedMaterials) {
      for (const id of this.state.codex.collectedMaterials) {
        const key = `materials:${id}`;
        if (!this.entries.has(key)) {
          this.entries.set(key, {
            id, name: id, category: 'materials',
            discoveredAt: Date.now(), count: 1,
          });
        }
      }
    }
    if (this.state.codex.defeatedBosses) {
      for (const id of this.state.codex.defeatedBosses) {
        const key = `monsters:${id}`;
        if (!this.entries.has(key)) {
          this.entries.set(key, {
            id, name: id, category: 'monsters',
            discoveredAt: Date.now(), count: 1,
          });
        }
      }
    }

    // 恢复奖励状态：已收集数量 >= 阈值的奖励自动标记为已领取
    for (const category of Object.keys(CATEGORY_CONFIGS) as CodexCategory[]) {
      const count = this.getCategoryCount(category);
      for (const reward of this.rewards[category]) {
        if (count >= reward.threshold) {
          reward.claimed = true;
        }
      }
    }

    // 将已解锁的星球也加入图鉴
    for (const [planetId, planet] of Object.entries(this.state.planets)) {
      if (planet.unlocked) {
        this.discoverPlanet(planetId);
      }
    }
  }

  reset(): void {
    this.entries.clear();
    for (const category of Object.keys(CATEGORY_CONFIGS) as CodexCategory[]) {
      this.rewards[category] = CATEGORY_CONFIGS[category].rewards.map(r => ({ ...r }));
    }
  }
}

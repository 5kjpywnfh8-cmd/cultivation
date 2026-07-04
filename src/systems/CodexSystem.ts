/**
 * 星渊仙途 - 图鉴系统
 *
 * 职责：
 * - 星球图鉴（发现所有星球）
 * - 怪物图鉴（击败所有怪物）
 * - 装备图鉴（收集所有装备模板）
 * - 资源图鉴（采集所有资源）
 * - 功法图鉴（学习所有功法）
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
  count: number;
}

/** 图鉴进度奖励 */
export interface CodexReward {
  id: string;
  threshold: number;
  rewardType: 'title' | 'item' | 'achievement_points';
  rewardId: string;
  rewardAmount?: number;
  claimed: boolean;
}

/** 图鉴类别配置 */
interface CategoryConfig {
  name: string;
  icon: string;
  rewards: CodexReward[];
}

const CATEGORY_CONFIGS: Record<CodexCategory, CategoryConfig> = {
  materials: {
    name: '资源图鉴',
    icon: '📦',
    rewards: [
      { id: 'mat_5', threshold: 5, rewardType: 'achievement_points', rewardId: 'mat_5', rewardAmount: 30, claimed: false },
      { id: 'mat_10', threshold: 10, rewardType: 'title', rewardId: 'collector_10', claimed: false },
      { id: 'mat_20', threshold: 20, rewardType: 'achievement_points', rewardId: 'mat_20', rewardAmount: 80, claimed: false },
      { id: 'mat_30', threshold: 30, rewardType: 'title', rewardId: 'collector_30', claimed: false },
      { id: 'mat_50', threshold: 50, rewardType: 'title', rewardId: 'collector_50', claimed: false },
    ],
  },
  equipment: {
    name: '装备图鉴',
    icon: '🛡',
    rewards: [
      { id: 'eqp_5', threshold: 5, rewardType: 'achievement_points', rewardId: 'eqp_5', rewardAmount: 30, claimed: false },
      { id: 'eqp_10', threshold: 10, rewardType: 'title', rewardId: 'title_codex_eqp_10', claimed: false },
      { id: 'eqp_20', threshold: 20, rewardType: 'achievement_points', rewardId: 'eqp_20', rewardAmount: 80, claimed: false },
      { id: 'eqp_30', threshold: 30, rewardType: 'title', rewardId: 'title_codex_eqp_30', claimed: false },
      { id: 'eqp_50', threshold: 50, rewardType: 'title', rewardId: 'title_codex_eqp_50', claimed: false },
    ],
  },
  monsters: {
    name: '怪物图鉴',
    icon: '👾',
    rewards: [
      { id: 'mon_5', threshold: 5, rewardType: 'achievement_points', rewardId: 'mon_5', rewardAmount: 30, claimed: false },
      { id: 'mon_10', threshold: 10, rewardType: 'title', rewardId: 'title_codex_mon_10', claimed: false },
      { id: 'mon_20', threshold: 20, rewardType: 'achievement_points', rewardId: 'mon_20', rewardAmount: 80, claimed: false },
      { id: 'mon_30', threshold: 30, rewardType: 'title', rewardId: 'title_codex_mon_30', claimed: false },
      { id: 'mon_50', threshold: 50, rewardType: 'title', rewardId: 'title_codex_mon_50', claimed: false },
    ],
  },
  skills: {
    name: '功法图鉴',
    icon: '✨',
    rewards: [
      { id: 'skl_3', threshold: 3, rewardType: 'achievement_points', rewardId: 'skl_3', rewardAmount: 30, claimed: false },
      { id: 'skl_5', threshold: 5, rewardType: 'achievement_points', rewardId: 'skl_5', rewardAmount: 50, claimed: false },
      { id: 'skl_10', threshold: 10, rewardType: 'title', rewardId: 'title_codex_skl_10', claimed: false },
      { id: 'skl_15', threshold: 15, rewardType: 'title', rewardId: 'title_codex_skl_15', claimed: false },
      { id: 'skl_all', threshold: 20, rewardType: 'title', rewardId: 'title_codex_skl_all', claimed: false },
    ],
  },
  planets: {
    name: '星球图鉴',
    icon: '🌍',
    rewards: [
      { id: 'pln_3', threshold: 3, rewardType: 'achievement_points', rewardId: 'pln_3', rewardAmount: 30, claimed: false },
      { id: 'pln_5', threshold: 5, rewardType: 'title', rewardId: 'title_codex_pln_5', claimed: false },
      { id: 'pln_8', threshold: 8, rewardType: 'achievement_points', rewardId: 'pln_8', rewardAmount: 100, claimed: false },
      { id: 'pln_10', threshold: 10, rewardType: 'title', rewardId: 'title_codex_pln_all', claimed: false },
    ],
  },
};

/** 条目名称映射（ID → 中文名） */
const ENTRY_NAMES: Record<string, string> = {
  // 材料
  iron_ore: '玄铁矿', copper_ore: '赤铜矿', spirit_herb: '灵草', star_dust: '星尘',
  void_crystal: '虚空晶石', refined_iron: '精炼铁', wood_crystal: '木晶',
  spirit_liquid: '灵液', spore: '孢子', life_dew: '生命露', soul_stone: '魂石',
  dark_moss: '暗苔', ghost_fire: '鬼火', sky_crystal: '天晶', thunder_marrow: '雷髓',
  arc_stone: '弧石', fire_crystal: '火晶', lava_essence: '熔岩精华',
  earth_fire: '地火', ice_stone: '冰石', ice_soul: '冰魂', frost_essence: '霜华',
  chaos_stone: '混沌石', void_vine: '虚藤', dao_fragment: '道碎片',
  wind_stone: '风石', cloud_crystal: '云晶', sky_water: '天水',
  abyss_stone: '深渊石', chaos_origin: '混沌本源', void_essence: '虚空精华',
  enhancementStone: '强化石', breakthrough_stone: '突破石',
  evolution_essence: '进化精华', star_core_fragment: '星核碎片',
  nether_stone: '冥界之石', thunder_blood: '雷神之血', life_essence: '生命精华',
  primordial_essence: '太古精华',

  // 怪物
  slime: '星元史莱姆', goblin: '矿脉妖精', wolf: '星狼',
  ghost: '冥火幽魂', thunder_beast: '雷霆兽',
  fire_demon: '炎魔', ice_golem: '冰霜巨人', void_wraith: '虚空亡灵',
  chaos_beast: '混沌兽', abyss_dragon: '深渊龙',
  boss_1: '矿脉巨兽', boss_2: '万藤之母', boss_3: '冥焰领主',
  boss_4: '雷霆之主', boss_5: '混沌古神',
  boss_6: '炎狱魔君', boss_7: '冰霜霸主', boss_8: '虚空领主',
  boss_9: '混沌始祖', boss_10: '深渊主宰',

  // 星球
  origin: '起源星', xuantie: '玄铁星', lingzhi: '碧木星', youming: '幽冥星',
  tianjing: '天晶星', huoshan: '炎狱星', bingfeng: '冰封星',
  hundun: '混沌星', fukong: '浮空星', shenyuan: '深渊星',
  shenyu: '神域星', xuming: '虚明星',

  // 装备模板
  xuantie_sword: '玄铁剑', xuantie_helmet: '玄铁盔', xuantie_armor: '玄铁铠',
  xuantie_gauntlet: '玄铁护腕', xuantie_boot: '玄铁靴', xuantie_talisman: '玄铁法宝',
  alloy_sword: '合金剑', alloy_helmet: '合金盔', alloy_armor: '合金铠',
  alloy_gauntlet: '合金护腕', alloy_boot: '合金靴', alloy_talisman: '合金法宝',
  phantom_sword: '幽冥剑', phantom_helmet: '幽冥盔', phantom_armor: '幽冥铠',
  phantom_gauntlet: '幽冥护腕', phantom_boot: '幽冥靴', phantom_talisman: '幽冥法宝',
  tianjing_sword: '天晶剑', tianjing_helmet: '天晶盔', tianjing_armor: '天晶铠',
  tianjing_gauntlet: '天晶护腕', tianjing_boot: '天晶靴', tianjing_talisman: '天晶法宝',
  chaos_sword: '混沌剑', chaos_helmet: '混沌盔', chaos_armor: '混沌铠',
  chaos_gauntlet: '混沌护腕', chaos_boot: '混沌靴', chaos_talisman: '混沌法宝',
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

    // 订阅事件
    this.subscribeEvents();
  }

  update(_dt: number): void {}

  /**
   * 订阅事件总线，自动发现图鉴条目
   */
  private subscribeEvents(): void {
    // 资源采集 → 资源图鉴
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
    this.events.on('equipment:acquired', (data) => {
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

  /** 获取条目中文名 */
  private getEntryName(id: string): string {
    return ENTRY_NAMES[id] ?? id;
  }

  /** 记录发现材料 */
  discoverMaterial(materialId: string): void {
    this.addEntry(materialId, 'materials');
  }

  /** 记录发现装备 */
  discoverEquipment(equipmentId: string): void {
    this.addEntry(equipmentId, 'equipment');
  }

  /** 记录击败怪物 */
  discoverMonster(monsterId: string): void {
    this.addEntry(monsterId, 'monsters');
  }

  /** 记录学习功法 */
  discoverSkill(skillId: string): void {
    this.addEntry(skillId, 'skills');
  }

  /** 记录发现星球 */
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
        name: this.getEntryName(id),
        category,
        discoveredAt: Date.now(),
        count: 1,
      });

      // 检查奖励
      this.checkRewards(category);
    }
  }

  /**
   * 检查并发放奖励（达到阈值自动发放）
   */
  private checkRewards(category: CodexCategory): void {
    const count = this.getCategoryCount(category);
    const rewards = this.rewards[category];

    for (const reward of rewards) {
      if (!reward.claimed && count >= reward.threshold) {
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
        const amount = reward.rewardAmount ?? 50;
        this.state.currency.spiritStones += amount;
        break;
      }
      case 'item': {
        if (reward.rewardId) {
          this.addToInventory(reward.rewardId, reward.rewardAmount ?? 1);
        }
        break;
      }
      case 'title': {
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
    return result.sort((a, b) => a.discoveredAt - b.discoveredAt);
  }

  /** 获取已发现的材料ID集合 */
  getDiscoveredMaterials(): Set<string> {
    return this.getIdsByCategory('materials');
  }

  /** 获取已发现的装备ID集合 */
  getDiscoveredEquipment(): Set<string> {
    return this.getIdsByCategory('equipment');
  }

  /** 获取已发现的怪物ID集合 */
  getDiscoveredMonsters(): Set<string> {
    return this.getIdsByCategory('monsters');
  }

  /** 获取已发现的功法ID集合 */
  getDiscoveredSkills(): Set<string> {
    return this.getIdsByCategory('skills');
  }

  /** 获取已发现的星球ID集合 */
  getDiscoveredPlanets(): Set<string> {
    return this.getIdsByCategory('planets');
  }

  /** 按类别获取ID集合 */
  private getIdsByCategory(category: CodexCategory): Set<string> {
    const result = new Set<string>();
    this.entries.forEach(entry => {
      if (entry.category === category) result.add(entry.id);
    });
    return result;
  }

  /** 获取奖励状态 */
  getRewards(category: CodexCategory): CodexReward[] {
    return this.rewards[category] ?? [];
  }

  /** 获取所有奖励状态 */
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
   * 获取类别配置
   */
  getCategoryConfig(category: CodexCategory): CategoryConfig {
    return CATEGORY_CONFIGS[category];
  }

  /**
   * 获取所有类别配置
   */
  getAllCategoryConfigs(): Record<CodexCategory, CategoryConfig> {
    return CATEGORY_CONFIGS;
  }

  /**
   * 获取总奖励数和已领取数
   */
  getRewardStats(): { total: number; claimed: number } {
    let total = 0;
    let claimed = 0;
    for (const category of Object.keys(this.rewards) as CodexCategory[]) {
      for (const reward of this.rewards[category]) {
        total++;
        if (reward.claimed) claimed++;
      }
    }
    return { total, claimed };
  }

  /**
   * 手动领取奖励
   * @returns true=领取成功, false=不满足条件或已领取
   */
  claimReward(category: CodexCategory, rewardId: string): boolean {
    const count = this.getCategoryCount(category);
    const rewards = this.rewards[category];
    if (!rewards) return false;

    const reward = rewards.find(r => r.id === rewardId);
    if (!reward || reward.claimed || count < reward.threshold) return false;

    reward.claimed = true;
    this.grantReward(reward);
    return true;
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
        name: this.getEntryName(itemId),
        type: 'consumable',
        quantity: amount,
        maxStack: 0,
      };
    }
  }

  /**
   * 存档前：同步 entries Map 到 state.codex
   */
  beforeSave(): void {
    const collectedEquipments: string[] = [];
    const collectedMaterials: string[] = [];
    const defeatedBosses: string[] = [];
    const learnedSkills: string[] = [];
    const discoveredPlanets: string[] = [];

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
        case 'skills':
          learnedSkills.push(entry.id);
          break;
        case 'planets':
          discoveredPlanets.push(entry.id);
          break;
      }
    });

    this.state.codex.collectedEquipments = collectedEquipments;
    this.state.codex.collectedMaterials = collectedMaterials;
    this.state.codex.defeatedBosses = defeatedBosses;
    this.state.codex.learnedSkills = learnedSkills;
    this.state.codex.discoveredPlanets = discoveredPlanets;
  }

  /**
   * 加载后：从 state.codex 恢复 entries Map
   */
  afterLoad(): void {
    // 从 state.codex 恢复各类别
    this.restoreCategory('equipment', this.state.codex.collectedEquipments);
    this.restoreCategory('materials', this.state.codex.collectedMaterials);
    this.restoreCategory('monsters', this.state.codex.defeatedBosses);
    this.restoreCategory('skills', this.state.codex.learnedSkills);
    this.restoreCategory('planets', this.state.codex.discoveredPlanets);

    // 恢复奖励状态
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

    // 将已学习的功法也加入图鉴
    for (const [skillId, skill] of Object.entries(this.state.skills)) {
      if (skill.status === 'learned') {
        this.discoverSkill(skillId);
      }
    }
  }

  /**
   * 恢复单个类别
   */
  private restoreCategory(category: CodexCategory, ids: string[] | undefined): void {
    if (!ids) return;
    for (const id of ids) {
      const key = `${category}:${id}`;
      if (!this.entries.has(key)) {
        this.entries.set(key, {
          id,
          name: this.getEntryName(id),
          category,
          discoveredAt: Date.now(),
          count: 1,
        });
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

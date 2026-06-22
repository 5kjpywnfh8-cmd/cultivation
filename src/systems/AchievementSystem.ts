/**
 * 星渊仙途 - 成就系统
 *
 * 职责：
 * - 成就状态管理（progress/stage1~3/completed）
 * - 监听各系统事件自动更新进度
 * - 成就奖励发放（属性加成）
 * - 称号系统（解锁条件判定、装备激活）
 *
 * 设计参考：09-成就系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 成就阶段 */
type AchievementStage = 0 | 1 | 2 | 3;

/** 成就配置 */
interface AchievementConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: 'cultivation' | 'combat' | 'production' | 'exploration' | 'collection' | 'enhance' | 'challenge';
  /** 阶段阈值 [铜, 银, 金] */
  thresholds: [number, number, number];
  /** 每阶段奖励属性加成百分比 */
  rewardPerStage: number;
  /** 统计字段名 */
  statField: string;
}

/** 称号配置 */
interface TitleConfig {
  id: string;
  name: string;
  description: string;
  /** 解锁条件：完成的成就ID列表 */
  requiredAchievements: string[];
  /** 属性加成 */
  bonus: Record<string, number>;
}

/** 成就状态 */
interface AchievementState {
  config: AchievementConfig;
  progress: number;
  stage: AchievementStage;
  completed: boolean;
}

/** 称号状态 */
interface TitleState {
  config: TitleConfig;
  unlocked: boolean;
  equipped: boolean;
}

/** 成就配置表 */
const ACHIEVEMENT_CONFIGS: AchievementConfig[] = [
  // 修炼类
  { id: 'cult_1', name: '初入修途', description: '达到筑基期', icon: '🌱', category: 'cultivation', thresholds: [1, 1, 1], rewardPerStage: 0.05, statField: 'maxRealm' },
  { id: 'cult_2', name: '金丹大道', description: '达到金丹期', icon: '💎', category: 'cultivation', thresholds: [1, 1, 1], rewardPerStage: 0.08, statField: 'maxRealm' },
  { id: 'cult_3', name: '元婴老祖', description: '达到元婴期', icon: '👻', category: 'cultivation', thresholds: [1, 1, 1], rewardPerStage: 0.10, statField: 'maxRealm' },
  { id: 'cult_4', name: '化神大能', description: '达到化神期', icon: '🌟', category: 'cultivation', thresholds: [1, 1, 1], rewardPerStage: 0.12, statField: 'maxRealm' },
  { id: 'cult_5', name: '渡劫飞升', description: '达到渡劫期', icon: '⚡', category: 'cultivation', thresholds: [1, 1, 1], rewardPerStage: 0.15, statField: 'maxRealm' },
  { id: 'cult_6', name: '星元积累I', description: '累计获得1万星元', icon: '✨', category: 'cultivation', thresholds: [10000, 100000, 1000000], rewardPerStage: 0.03, statField: 'totalStarYuan' },
  { id: 'cult_7', name: '星元积累II', description: '累计获得1亿星元', icon: '💫', category: 'cultivation', thresholds: [100000000, 1000000000, 10000000000], rewardPerStage: 0.05, statField: 'totalStarYuan' },

  // 战斗类
  { id: 'combat_1', name: '初战告捷', description: '击杀10只怪物', icon: '⚔', category: 'combat', thresholds: [10, 100, 1000], rewardPerStage: 0.03, statField: 'totalKills' },
  { id: 'combat_2', name: '百人斩', description: '击杀100只怪物', icon: '🗡', category: 'combat', thresholds: [100, 500, 5000], rewardPerStage: 0.05, statField: 'totalKills' },
  { id: 'combat_3', name: '千人斩', description: '击杀1000只怪物', icon: '💀', category: 'combat', thresholds: [1000, 5000, 50000], rewardPerStage: 0.08, statField: 'totalKills' },
  { id: 'combat_4', name: 'Boss猎手', description: '击杀5个Boss', icon: '👹', category: 'combat', thresholds: [5, 20, 50], rewardPerStage: 0.05, statField: 'totalBossKills' },
  { id: 'combat_5', name: '暴击大师', description: '触发100次暴击', icon: '💥', category: 'combat', thresholds: [100, 500, 2000], rewardPerStage: 0.03, statField: 'totalCrits' },
  { id: 'combat_6', name: '闪避达人', description: '闪避50次攻击', icon: '💨', category: 'combat', thresholds: [50, 200, 1000], rewardPerStage: 0.03, statField: 'totalDodges' },

  // 生产类
  { id: 'prod_1', name: '初学炼器', description: '打造10件装备', icon: '🔨', category: 'production', thresholds: [10, 50, 200], rewardPerStage: 0.03, statField: 'totalCrafts' },
  { id: 'prod_2', name: '炼器大师', description: '打造100件装备', icon: '⚒', category: 'production', thresholds: [100, 500, 2000], rewardPerStage: 0.05, statField: 'totalCrafts' },
  { id: 'prod_3', name: '强化新手', description: '强化成功10次', icon: '🔼', category: 'production', thresholds: [10, 50, 200], rewardPerStage: 0.03, statField: 'totalEnhances' },
  { id: 'prod_4', name: '强化大师', description: '强化到+10', icon: '⏫', category: 'production', thresholds: [10, 15, 20], rewardPerStage: 0.05, statField: 'highestEnhance' },
  { id: 'prod_5', name: '炼丹师', description: '炼制50颗丹药', icon: '💊', category: 'production', thresholds: [50, 200, 1000], rewardPerStage: 0.03, statField: 'totalAlchemy' },

  // 探索类
  { id: 'explore_1', name: '星际旅者', description: '解锁5个星球', icon: '🌍', category: 'exploration', thresholds: [5, 8, 10], rewardPerStage: 0.03, statField: 'unlockedPlanets' },
  { id: 'explore_2', name: '深渊探索者', description: '深渊裂隙通关10层', icon: '🕳', category: 'exploration', thresholds: [10, 30, 50], rewardPerStage: 0.05, statField: 'abyssFloor' },
  { id: 'explore_3', name: '渡劫成功', description: '通关渡劫副本', icon: '🌩', category: 'exploration', thresholds: [1, 3, 9], rewardPerStage: 0.08, statField: 'tribulationStage' },

  // 收集类
  { id: 'collect_1', name: '收藏家', description: '收集20种不同物品', icon: '📦', category: 'collection', thresholds: [20, 50, 100], rewardPerStage: 0.03, statField: 'collectedItems' },
  { id: 'collect_2', name: '技能收集者', description: '学会8个技能', icon: '📚', category: 'collection', thresholds: [8, 12, 16], rewardPerStage: 0.05, statField: 'learnedSkills' },
  { id: 'collect_3', name: '科技先驱', description: '研究10个科技', icon: '🔬', category: 'collection', thresholds: [10, 18, 28], rewardPerStage: 0.05, statField: 'researchedTechs' },

  // 强化类（与prod_3/4重复，改为套装相关）
  { id: 'enhance_1', name: '套装收集者', description: '激活1个套装效果', icon: '💎', category: 'enhance', thresholds: [1, 3, 6], rewardPerStage: 0.05, statField: 'activeSetBonuses' },
  { id: 'enhance_2', name: '词条大师', description: '拥有5个金色词条', icon: '🏷', category: 'enhance', thresholds: [5, 15, 30], rewardPerStage: 0.05, statField: 'goldAffixes' },

  // 挑战类
  { id: 'challenge_1', name: '副本征服者', description: '通关副本10次', icon: '🏰', category: 'challenge', thresholds: [10, 50, 100], rewardPerStage: 0.03, statField: 'totalDungeonClears' },
  { id: 'challenge_2', name: '入侵防御者', description: '成功防御入侵5次', icon: '🛡', category: 'challenge', thresholds: [5, 20, 50], rewardPerStage: 0.03, statField: 'totalInvasionClears' },
  { id: 'challenge_3', name: '日常达人', description: '连续完成每日任务7天', icon: '📋', category: 'challenge', thresholds: [7, 14, 30], rewardPerStage: 0.05, statField: 'dailyQuestStreak' },
];

/** 称号配置表 */
const TITLE_CONFIGS: TitleConfig[] = [
  { id: 'title_1', name: '矿脉征服者', description: '击杀矿脉巨兽', requiredAchievements: ['combat_4'], bonus: { attackPct: 0.05 } },
  { id: 'title_2', name: '灵植大师', description: '种植100次', requiredAchievements: ['prod_5'], bonus: { hpPct: 0.05 } },
  { id: 'title_3', name: '星际旅者', description: '解锁所有星球', requiredAchievements: ['explore_1'], bonus: { gatherSpeed: 0.10 } },
  { id: 'title_4', name: '装备大师', description: '打造200件装备', requiredAchievements: ['prod_2'], bonus: { defensePct: 0.05 } },
  { id: 'title_5', name: '功法宗师', description: '学会16个技能', requiredAchievements: ['collect_2'], bonus: { attackPct: 0.08 } },
  { id: 'title_6', name: '挑战之王', description: '通关渡劫副本', requiredAchievements: ['explore_3'], bonus: { allStatsPct: 0.10 } },
  { id: 'title_7', name: '修仙传说', description: '达到渡劫期', requiredAchievements: ['cult_5'], bonus: { allStatsPct: 0.15 } },
  { id: 'title_8', name: '日常达人', description: '连续30天每日任务', requiredAchievements: ['challenge_3'], bonus: { starYuanGain: 0.20 } },
];

export class AchievementSystem implements GameSystem {
  readonly name = 'Achievement';

  private state: PlayerState;
  private events: EventBus;

  /** 成就状态 */
  private achievements: Map<string, AchievementState> = new Map();
  /** 称号状态 */
  private titles: Map<string, TitleState> = new Map();
  /** 当前装备的称号 */
  private equippedTitleId: string | null = null;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
    this.initAchievements();
    this.initTitles();
  }

  /**
   * 初始化成就
   */
  private initAchievements(): void {
    for (const config of ACHIEVEMENT_CONFIGS) {
      this.achievements.set(config.id, {
        config,
        progress: 0,
        stage: 0,
        completed: false,
      });
    }
  }

  /**
   * 初始化称号
   */
  private initTitles(): void {
    for (const config of TITLE_CONFIGS) {
      this.titles.set(config.id, {
        config,
        unlocked: false,
        equipped: false,
      });
    }
  }

  /**
   * 每帧更新：检查成就进度
   */
  update(_dt: number): void {
    this.checkAllAchievements();
  }

  /**
   * 检查所有成就进度
   */
  private checkAllAchievements(): void {
    for (const [id, achievement] of this.achievements) {
      if (achievement.completed) continue;

      const newProgress = this.getStatValue(achievement.config.statField);
      if (newProgress === achievement.progress) continue;

      achievement.progress = newProgress;

      // 检查阶段提升
      const thresholds = achievement.config.thresholds;
      let newStage: 0 | 1 | 2 | 3 = 0;
      if (newProgress >= thresholds[2]) newStage = 3;
      else if (newProgress >= thresholds[1]) newStage = 2;
      else if (newProgress >= thresholds[0]) newStage = 1;

      if (newStage > achievement.stage) {
        achievement.stage = newStage;
        this.events.emit('achievement:stageUp', { achievementId: id, stage: newStage });

        // 检查是否完成（金阶段）
        if (newStage === 3) {
          achievement.completed = true;
          this.events.emit('achievement:completed', { achievementId: id });
          this.checkTitleUnlocks();
        }
      }
    }
  }

  /**
   * 获取统计值
   */
  private getStatValue(statField: string): number {
    switch (statField) {
      case 'totalKills': return this.state.combat.totalKills ?? 0;
      case 'totalCrits': return this.state.combat.totalCrits ?? 0;
      case 'totalDodges': return this.state.combat.totalDodges ?? 0;
      case 'totalBossKills': return Object.values(this.state.combat.bossKillCounts ?? {}).reduce((a, b) => a + b, 0);
      case 'totalCrafts': return this.state.stats_log.totalCraftCount ?? 0;
      case 'totalEnhances': return this.state.stats_log.totalEnhanceCount ?? 0;
      case 'highestEnhance': return this.state.stats_log.highestEnhanceLevel ?? 0;
      case 'totalAlchemy': return this.state.stats_log.totalAlchemyCount ?? 0;
      case 'unlockedPlanets': return Object.values(this.state.planets).filter(p => p.unlocked).length;
      case 'abyssFloor': return this.state.combat.dungeons.find(d => d.id === ('abyss_rift' as any))?.highestFloor ?? 0;
      case 'tribulationStage': return this.state.combat.dungeons.find(d => d.id === ('tribulation' as any))?.highestFloor ?? 0;
      case 'collectedItems': return Object.keys(this.state.inventory.items).length;
      case 'learnedSkills': return Object.values(this.state.skills).filter(s => s.status === 'learned').length;
      case 'researchedTechs': return Object.values(this.state.techTree.nodes ?? {}).filter(n => n.researched).length;
      case 'totalDungeonClears': return this.state.stats_log.totalDungeonClears ?? 0;
      case 'totalInvasionClears': return (this.state.stats_log as any).totalInvasionClears ?? 0;
      case 'dailyQuestStreak': return this.state.dailyQuest?.streak ?? 0;
      case 'maxRealm': return this.getRealmNumber(this.state.realm.realm);
      case 'totalStarYuan': return typeof this.state.realm.starYuan === 'number' ? this.state.realm.starYuan : 0;
      default: return 0;
    }
  }

  /**
   * 境界转数字
   */
  private getRealmNumber(realm: string): number {
    const map: Record<string, number> = { '练气': 1, '筑基': 2, '金丹': 3, '元婴': 4, '化神': 5, '渡劫': 6, '无限': 7 };
    return map[realm] ?? 0;
  }

  /**
   * 检查称号解锁
   */
  private checkTitleUnlocks(): void {
    for (const [id, title] of this.titles) {
      if (title.unlocked) continue;

      const allRequired = title.config.requiredAchievements.every(aid => {
        const achievement = this.achievements.get(aid);
        return achievement?.completed ?? false;
      });

      if (allRequired) {
        title.unlocked = true;
        this.events.emit('title:unlocked', { titleId: id });
      }
    }
  }

  /**
   * 装备称号
   */
  equipTitle(titleId: string): boolean {
    const title = this.titles.get(titleId);
    if (!title?.unlocked) return false;

    // 卸下当前称号
    if (this.equippedTitleId) {
      const current = this.titles.get(this.equippedTitleId);
      if (current) current.equipped = false;
    }

    // 装备新称号
    title.equipped = true;
    this.equippedTitleId = titleId;
    this.state.equippedTitle = titleId;

    this.events.emit('title:equipped', { titleId });
    return true;
  }

  /**
   * 获取所有成就
   */
  getAchievements(): AchievementState[] {
    return Array.from(this.achievements.values());
  }

  /**
   * 获取指定分类成就
   */
  getAchievementsByCategory(category: string): AchievementState[] {
    return Array.from(this.achievements.values()).filter(a => a.config.category === category);
  }

  /**
   * 获取所有称号
   */
  getTitles(): TitleState[] {
    return Array.from(this.titles.values());
  }

  /**
   * 获取已装备称号
   */
  getEquippedTitle(): TitleState | null {
    if (!this.equippedTitleId) return null;
    return this.titles.get(this.equippedTitleId) ?? null;
  }

  /**
   * 获取成就总属性加成
   */
  getAchievementBonus(): number {
    let totalBonus = 0;
    for (const achievement of this.achievements.values()) {
      totalBonus += achievement.stage * achievement.config.rewardPerStage;
    }
    return totalBonus;
  }

  /**
   * 获取称号属性加成
   */
  getTitleBonus(): Record<string, number> {
    const bonus: Record<string, number> = {};
    for (const title of this.titles.values()) {
      if (!title.equipped) continue;
      for (const [stat, value] of Object.entries(title.config.bonus)) {
        bonus[stat] = (bonus[stat] ?? 0) + value;
      }
    }
    return bonus;
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    this.achievements.clear();
    this.titles.clear();
    this.equippedTitleId = null;
    this.initAchievements();
    this.initTitles();
  }
}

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
  /** 星球归属：用于“完成某星球全部成就”的组合称号 */
  planet?: string;
  planetId?: string;
  /** 阶段阈值 [铜, 银, 金] */
  thresholds: [number, number, number];
  /** 每阶段奖励属性加成百分比 */
  rewardPerStage: number;
  /** 统计字段名 */
  statField: string;
}

type TitleAchievementGroupCondition = {
  type: 'planet';
  planetId?: string;
  planet?: string;
} | {
  type: 'category';
  category: AchievementConfig['category'];
} | {
  type: 'all';
};

/** 称号配置 */
interface TitleConfig {
  id: string;
  name: string;
  description: string;
  /** 解锁条件：完成的成就ID列表 */
  requiredAchievements?: string[];
  /** 解锁条件：完成某个组合内的全部成就 */
  requiredAchievementGroup?: TitleAchievementGroupCondition;
  /** 属性加成 */
  bonus: Record<string, number>;
  /** 历史称号：仅保留旧档兼容，不作为新正式称号解锁入口 */
  legacy?: boolean;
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
  { id: 'cult_1', name: '初入修途', description: '达到筑基/金丹/元婴', icon: '🌱', category: 'cultivation', thresholds: [2, 3, 4], rewardPerStage: 0.05, statField: 'maxRealm' },
  { id: 'cult_2', name: '金丹大道', description: '达到金丹期', icon: '💎', category: 'cultivation', thresholds: [3, 3, 3], rewardPerStage: 0.08, statField: 'maxRealm' },
  { id: 'cult_3', name: '元婴老祖', description: '达到元婴期', icon: '👻', category: 'cultivation', thresholds: [4, 4, 4], rewardPerStage: 0.10, statField: 'maxRealm' },
  { id: 'cult_4', name: '化神大能', description: '达到化神期', icon: '🌟', category: 'cultivation', thresholds: [5, 5, 5], rewardPerStage: 0.12, statField: 'maxRealm' },
  { id: 'cult_5', name: '渡劫飞升', description: '达到渡劫期', icon: '⚡', category: 'cultivation', thresholds: [6, 6, 6], rewardPerStage: 0.15, statField: 'maxRealm' },
  { id: 'cult_6', name: '星元积累I', description: '累计获得1万星元', icon: '✨', category: 'cultivation', thresholds: [10000, 100000, 1000000], rewardPerStage: 0.03, statField: 'totalStarYuan' },
  { id: 'cult_7', name: '星元积累II', description: '累计获得1亿星元', icon: '💫', category: 'cultivation', thresholds: [100000000, 1000000000, 10000000000], rewardPerStage: 0.05, statField: 'totalStarYuan' },

  // 战斗类
  { id: 'combat_1', name: '初战告捷', description: '击杀10只怪物', icon: '⚔', category: 'combat', thresholds: [10, 100, 1000], rewardPerStage: 0.03, statField: 'totalKills' },
  { id: 'combat_2', name: '百人斩', description: '击杀100只怪物', icon: '🗡', category: 'combat', thresholds: [100, 500, 5000], rewardPerStage: 0.05, statField: 'totalKills' },
  { id: 'combat_3', name: '千人斩', description: '击杀1000只怪物', icon: '💀', category: 'combat', thresholds: [1000, 5000, 50000], rewardPerStage: 0.08, statField: 'totalKills' },
  { id: 'combat_4', name: 'Boss猎手', description: '击杀5个Boss', icon: '👹', category: 'combat', thresholds: [5, 20, 50], rewardPerStage: 0.05, statField: 'totalBossKills' },
  { id: 'combat_5', name: '暴击大师', description: '触发100次暴击', icon: '💥', category: 'combat', thresholds: [100, 500, 2000], rewardPerStage: 0.03, statField: 'totalCrits' },
  { id: 'combat_6', name: '闪避达人', description: '闪避50次攻击', icon: '💨', category: 'combat', thresholds: [50, 200, 1000], rewardPerStage: 0.03, statField: 'totalDodges' },
  { id: 'combat_huoshan', name: '炎狱征服者', description: '击败火山星Boss', icon: '👑', category: 'combat', planet: 'huoshan', planetId: 'huoshan', thresholds: [1, 1, 1], rewardPerStage: 0.03, statField: 'bossKill_huoshan' },
  { id: 'combat_bingfeng', name: '冰封破阵者', description: '击败冰封星Boss', icon: '❄️', category: 'combat', planet: 'bingfeng', planetId: 'bingfeng', thresholds: [1, 1, 1], rewardPerStage: 0.03, statField: 'bossKill_bingfeng' },
  { id: 'combat_fukong', name: '浮空镇守者', description: '击败浮空星Boss', icon: '☁️', category: 'combat', planet: 'fukong', planetId: 'fukong', thresholds: [1, 1, 1], rewardPerStage: 0.08, statField: 'bossKill_fukong' },
  { id: 'combat_shenyuan', name: '深渊平定者', description: '击败深渊星Boss', icon: '🌌', category: 'combat', planet: 'shenyuan', planetId: 'shenyuan', thresholds: [1, 1, 1], rewardPerStage: 0.08, statField: 'bossKill_shenyuan' },
  { id: 'combat_shenyu', name: '神域审判者', description: '击败神域星Boss', icon: '🔮', category: 'combat', planet: 'shenyu', planetId: 'shenyu', thresholds: [1, 1, 1], rewardPerStage: 0.05, statField: 'bossKill_shenyu' },
  { id: 'combat_xuming', name: '虚明定界者', description: '击败虚明星Boss', icon: '🌈', category: 'combat', planet: 'xuming', planetId: 'xuming', thresholds: [1, 1, 1], rewardPerStage: 0.03, statField: 'bossKill_xuming' },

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
  { id: 'title_1', name: '矿脉征服者', description: '完成玄铁星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'xuantie' }, bonus: { planetGather_xuantie: 0.30 } },
  { id: 'title_2', name: '灵植大师', description: '完成灵植星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'lingzhi' }, bonus: { planetGather_lingzhi: 0.30 } },
  { id: 'title_3', name: '幽冥行者', description: '完成幽冥星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'youming' }, bonus: { planetGather_youming: 0.30 } },
  { id: 'title_4', name: '雷域战神', description: '完成天晶星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'tianjing' }, bonus: { planetGather_tianjing: 0.30 } },
  { id: 'title_5', name: '混沌主宰', description: '完成混沌星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'hundun' }, bonus: { planetGather_hundun: 0.30 } },
  { id: 'title_huoshan_master', name: '炎狱镇守', description: '完成火山星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'huoshan' }, bonus: { planetGather_huoshan: 0.30 } },
  { id: 'title_bingfeng_master', name: '冰封破境', description: '完成冰封星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'bingfeng' }, bonus: { planetGather_bingfeng: 0.30 } },
  { id: 'title_fukong_master', name: '浮空巡天', description: '完成浮空星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'fukong' }, bonus: { planetGather_fukong: 0.30 } },
  { id: 'title_shenyuan_master', name: '深渊平定者', description: '完成深渊星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'shenyuan' }, bonus: { planetGather_shenyuan: 0.30 } },
  { id: 'title_shenyu_master', name: '神域审判者', description: '完成神域星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'shenyu' }, bonus: { planetGather_shenyu: 0.30 } },
  { id: 'title_xuming_master', name: '虚明定界者', description: '完成虚明星全部成就', requiredAchievementGroup: { type: 'planet', planetId: 'xuming' }, bonus: { planetGather_xuming: 0.30 } },
  { id: 'title_6', name: '星际旅者', description: '完成全部探索成就', requiredAchievementGroup: { type: 'category', category: 'exploration' }, bonus: { planetGather_all: 0.20 } },
  { id: 'title_equipment_master', name: '装备大师', description: '完成全部强化成就', requiredAchievementGroup: { type: 'category', category: 'enhance' }, bonus: { allStatsPct: 0.10 } },
  { id: 'title_skill_grandmaster', name: '功法宗师', description: '完成全部修炼成就', requiredAchievementGroup: { type: 'category', category: 'cultivation' }, bonus: { starYuanGain: 0.15 } },
  { id: 'title_challenge_king', name: '挑战之王', description: '完成全部挑战成就', requiredAchievementGroup: { type: 'category', category: 'challenge' }, bonus: { allStatsPct: 0.20 } },
  { id: 'title_legend', name: '修仙传说', description: '完成全部成就', requiredAchievementGroup: { type: 'all' }, bonus: { allStatsPct: 0.30, planetGather_all: 0.20 } },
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
  /** 追踪的成就ID列表（最多3个） */
  private trackedIds: Set<string> = new Set();
  /** 追踪的最大数量 */
  static readonly MAX_TRACKED = 3;

  /** 上一帧的追踪成就进度快照（用于检测变化并发提醒） */
  private lastTrackedProgress: Map<string, number> = new Map();
  /** 上一帧的追踪成就阶段快照 */
  private lastTrackedStage: Map<string, number> = new Map();

  /** 外部配置（JSON 导入） */
  private externalAchievements: AchievementConfig[] | null = null;
  private externalTitles: TitleConfig[] | null = null;

  constructor(state: PlayerState, events: EventBus, config?: { achievements?: AchievementConfig[]; titles?: TitleConfig[] }) {
    this.state = state;
    this.events = events;
    if (config?.achievements) this.externalAchievements = config.achievements;
    if (config?.titles) this.externalTitles = config.titles;
    this.initAchievements();
    this.initTitles();
  }

  /**
   * 初始化成就
   */
  private initAchievements(): void {
    const configs = this.externalAchievements ?? ACHIEVEMENT_CONFIGS;
    for (const config of configs) {
      const normalized = this.normalizeAchievementConfig(config);
      this.achievements.set(config.id, {
        config: normalized,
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
    const configs = this.externalTitles ?? TITLE_CONFIGS;
    for (const config of configs) {
      const normalized = this.normalizeTitleConfig(config);
      this.titles.set(normalized.id, {
        config: normalized,
        unlocked: false,
        equipped: false,
      });
    }
  }

  private normalizeAchievementConfig(config: AchievementConfig): AchievementConfig {
    const category = config.category ?? this.inferAchievementCategory(config.id);
    const planetId = config.planetId ?? config.planet;
    return {
      ...config,
      category,
      ...(planetId ? { planetId, planet: planetId } : {}),
    };
  }

  private inferAchievementCategory(id: string): AchievementConfig['category'] {
    if (id.startsWith('cult_')) return 'cultivation';
    if (id.startsWith('combat_')) return 'combat';
    if (id.startsWith('prod_')) return 'production';
    if (id.startsWith('explore_')) return 'exploration';
    if (id.startsWith('collect_')) return 'collection';
    if (id.startsWith('enhance_')) return 'enhance';
    if (id.startsWith('challenge_')) return 'challenge';
    return 'challenge';
  }

  private normalizeTitleConfig(config: TitleConfig): TitleConfig {
    const group = config.requiredAchievementGroup;
    if (group?.type === 'planet') {
      const planetId = group.planetId ?? group.planet;
      return {
        ...config,
        requiredAchievementGroup: { type: 'planet', planetId, planet: planetId },
      };
    }
    return config;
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
          // 自动取消已完成成就的追踪
          if (this.trackedIds.has(id)) {
            this.trackedIds.delete(id);
            this.lastTrackedProgress.delete(id);
            this.lastTrackedStage.delete(id);
          }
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
    const sl = this.state.stats_log as any;
    const combat = this.state.combat;
    const realm = this.state.realm;

    switch (statField) {
      // 修炼
      case 'maxRealm': return this.getRealmNumber(realm.realm);
      case 'totalStarYuan': return typeof realm.starYuan === 'number' ? realm.starYuan : 0;
      case 'zhujiBreakCount': return sl.zhujiBreakCount ?? 0;
      case 'jindanBreakCount': return sl.jindanBreakCount ?? 0;
      case 'yuanyingBreakCount': return sl.yuanyingBreakCount ?? 0;
      case 'huashenBreakCount': return sl.huashenBreakCount ?? 0;
      case 'consecutiveLoginDays': return sl.consecutiveLoginDays ?? 0;
      case 'totalCultivationHours': return sl.totalCultivationHours ?? 0;
      case 'skillKillCount': return sl.skillKillCount ?? 0;

      // 战斗-击杀
      case 'totalKills': return combat.totalKills ?? 0;
      case 'eliteKills': return sl.eliteKills ?? 0;
      case 'undeadKills': return sl.undeadKills ?? 0;
      case 'thunderBeastKills': return sl.thunderBeastKills ?? 0;
      case 'chaosKills': return sl.chaosKills ?? 0;

      // 战斗-Boss
      case 'totalBossKills': return Object.values(combat.bossKillCounts ?? {}).reduce((a: number, b: number) => a + b, 0);
      case 'bossKill_xuantie': return combat.bossKillCounts?.xuantie_behemoth ?? 0;
      case 'bossKill_lingzhi': return combat.bossKillCounts?.lingzhi_tree ?? 0;
      case 'bossKill_youming': return (combat.bossKillCounts?.youming_guardian ?? 0) + (combat.bossKillCounts?.youming_guard ?? 0);
      case 'bossKill_tianjing': return (combat.bossKillCounts?.tianjing_thunderlord ?? 0) + (combat.bossKillCounts?.tianjing_thunder ?? 0);
      case 'bossKill_huoshan': return combat.bossKillCounts?.huoshan_lord ?? 0;
      case 'bossKill_bingfeng': return combat.bossKillCounts?.bingfeng_dragon ?? 0;
      case 'bossKill_fukong': return combat.bossKillCounts?.fukong_titan ?? 0;
      case 'bossKill_shenyuan': return combat.bossKillCounts?.shenyuan_abyssal ?? 0;
      case 'bossKill_shenyu': return combat.bossKillCounts?.shenyu_supreme ?? 0;
      case 'bossKill_xuming': return combat.bossKillCounts?.xuming_voidlord ?? 0;
      case 'bossKill_hundun': return combat.bossKillCounts?.hundun_lord ?? 0;
      case 'uniqueBossKills': return Object.keys(combat.bossKillCounts ?? {}).filter(k => (combat.bossKillCounts ?? {})[k]! > 0).length;

      // 战斗-技巧
      case 'totalCrits': return combat.totalCrits ?? 0;
      case 'totalDodges': return combat.totalDodges ?? 0;
      case 'highestDamage': return sl.highestDamage ?? 0;
      case 'noDamageBossKills': return sl.noDamageBossKills ?? 0;
      case 'fastestBossKill': return sl.fastestBossKill ?? 999;
      case 'maxComboKills': return sl.maxComboKills ?? 0;
      case 'skillKills': return sl.skillKills ?? 0;

      // 生产
      case 'totalCrafts': return sl.totalCraftCount ?? 0;
      case 'totalEnhances': return sl.totalEnhanceCount ?? 0;
      case 'highestEnhance': return sl.highestEnhanceLevel ?? 0;
      case 'totalAlchemy': return sl.totalAlchemyCount ?? 0;
      case 'totalProduction': return sl.totalProduction ?? 0;
      case 'maxDeviceLevel': return sl.maxDeviceLevel ?? 0;
      case 'farmPlotCount': return this.state.planets.lingzhi?.farmPlots?.length ?? 0;
      case 'farmTotalOutput': return sl.farmTotalOutput ?? 0;
      case 'learnedRecipes': return sl.learnedRecipes ?? 0;
      case 'autoCollectPlanets': return Object.values(this.state.planets).filter(p => p.autoCollect).length;

      // 探索
      case 'unlockedPlanets': return Object.values(this.state.planets).filter(p => p.unlocked).length;
      case 'abyssFloor': return combat.dungeons.find(d => d.id === 'abyssRift')?.highestFloor ?? 0;
      case 'tribulationStage': return combat.dungeons.find(d => d.id === 'tribulation')?.highestFloor ?? 0;
      case 'specialWeatherGathers': return sl.specialWeatherGathers ?? 0;
      case 'chestsOpened': return sl.chestsOpened ?? 0;
      case 'fullMapPlanets': return sl.fullMapPlanets ?? 0;
      case 'ancientRuinsFound': return sl.ancientRuinsFound ?? 0;

      // 收集
      case 'collectedItems': return Object.keys(this.state.inventory.items).length;
      case 'learnedSkills': return Object.values(this.state.skills).filter(s => s.status === 'learned').length;
      case 'researchedTechs': return Object.values(this.state.techTree.nodes ?? {}).filter(n => n.researched).length;
      case 'uniqueEquipmentCollected': return sl.uniqueEquipmentCollected ?? 0;
      case 'completedSets': return sl.completedSets ?? 0;
      case 'uniqueMaterialTypes': return sl.uniqueMaterialTypes ?? 0;
      case 'uniqueBossCatalogs': return sl.uniqueBossCatalogs ?? 0;

      // 强化
      case 'totalAffixesObtained': return sl.totalAffixesObtained ?? 0;
      case 'minEquippedEnhance': return sl.minEquippedEnhance ?? 0;
      case 'consecutiveEnhanceSuccess': return sl.consecutiveEnhanceSuccess ?? 0;
      case 'minEquipQualityFine': return sl.minEquipQualityFine ?? 0;
      case 'legendarySetCount': return sl.legendarySetCount ?? 0;
      case 'reforgeCount': return sl.reforgeCount ?? 0;
      case 'totalEnhanceStonesUsed': return sl.totalEnhanceStonesUsed ?? 0;

      // 挑战
      case 'totalDungeonClears': return sl.totalDungeonClears ?? 0;
      case 'totalInvasionClears': return sl.totalInvasionClears ?? 0;
      case 'dailyQuestStreak': return this.state.dailyQuest?.streak ?? 0;
      case 'completedChallenges': return sl.completedChallenges ?? 0;
      case 'endlessFloor': return sl.endlessFloor ?? 0;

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

      if (this.isTitleUnlockConditionMet(title.config)) {
        title.unlocked = true;
        this.events.emit('title:unlocked', { titleId: id });
      }
    }
  }

  private isTitleUnlockConditionMet(config: TitleConfig): boolean {
    if (config.legacy) return false;

    const requiredAchievements = config.requiredAchievements ?? [];
    const hasDirectRequirement = requiredAchievements.length > 0;
    const hasGroupRequirement = !!config.requiredAchievementGroup;

    if (!hasDirectRequirement && !hasGroupRequirement) return false;

    const directComplete = !hasDirectRequirement || requiredAchievements.every(aid => {
      const achievement = this.achievements.get(aid);
      return achievement?.completed ?? false;
    });
    const groupComplete = !config.requiredAchievementGroup
      || this.isAchievementGroupComplete(config.requiredAchievementGroup);

    return directComplete && groupComplete;
  }

  private isAchievementGroupComplete(condition: TitleAchievementGroupCondition): boolean {
    if (condition.type === 'planet') {
      const planetId = condition.planetId ?? condition.planet;
      if (!planetId) return false;

      const planetState = (this.state.planets as Record<string, { unlocked?: boolean }>)[planetId];
      if (!planetState?.unlocked) return false;

      const planetAchievements = Array.from(this.achievements.values())
        .filter(achievement => (achievement.config.planetId ?? achievement.config.planet) === planetId);
      return planetAchievements.length > 0 && planetAchievements.every(achievement => achievement.completed);
    }

    if (condition.type === 'category') {
      const categoryAchievements = Array.from(this.achievements.values())
        .filter(achievement => achievement.config.category === condition.category);
      return categoryAchievements.length > 0 && categoryAchievements.every(achievement => achievement.completed);
    }

    if (condition.type === 'all') {
      const achievements = Array.from(this.achievements.values());
      return achievements.length > 0 && achievements.every(achievement => achievement.completed);
    }

    return false;
  }

  // ==================== 追踪管理 ====================

  /**
   * 追踪成就
   * @returns true=成功, false=已满或已追踪
   */
  trackAchievement(id: string): boolean {
    if (this.trackedIds.has(id)) return false;
    if (this.trackedIds.size >= AchievementSystem.MAX_TRACKED) return false;
    const ach = this.achievements.get(id);
    if (!ach || ach.completed) return false;
    this.trackedIds.add(id);
    this.lastTrackedProgress.set(id, ach.progress);
    this.lastTrackedStage.set(id, ach.stage);
    this.events.emit('achievement:tracked', { achievementId: id });
    return true;
  }

  /**
   * 取消追踪
   */
  untrackAchievement(id: string): boolean {
    if (!this.trackedIds.has(id)) return false;
    this.trackedIds.delete(id);
    this.lastTrackedProgress.delete(id);
    this.lastTrackedStage.delete(id);
    this.events.emit('achievement:untracked', { achievementId: id });
    return true;
  }

  /**
   * 切换追踪状态
   */
  toggleTrack(id: string): boolean {
    if (this.trackedIds.has(id)) {
      this.untrackAchievement(id);
      return false;
    }
    return this.trackAchievement(id);
  }

  /**
   * 是否已追踪
   */
  isTracked(id: string): boolean {
    return this.trackedIds.has(id);
  }

  /**
   * 获取追踪的成就ID列表
   */
  getTrackedIds(): string[] {
    return Array.from(this.trackedIds);
  }

  /**
   * 获取追踪的成就状态列表
   */
  getTrackedAchievements(): AchievementState[] {
    return Array.from(this.trackedIds)
      .map(id => this.achievements.get(id))
      .filter((a): a is AchievementState => !!a && !a.completed);
  }

  /**
   * 获取成就当前阶段的进度信息
   * @returns 当前阶段目标值和进度百分比（基于下一阶段阈值）
   */
  getStageProgress(achievement: AchievementState): { current: number; target: number; pct: number; stageName: string } {
    const thresholds = achievement.config.thresholds;
    const stage = achievement.stage;

    // 已满阶
    if (stage >= 3) {
      return { current: achievement.progress, target: thresholds[2], pct: 100, stageName: '金' };
    }

    // 下一阶段的目标 (stage 已排除 >= 3 的情况，安全范围 0-2)
    const safeIdx = Math.min(stage, 2) as 0 | 1 | 2;
    const nextTarget = thresholds[safeIdx]; // stage=0->铜, stage=1->银, stage=2->金
    const stageNames = ['铜', '银', '金'] as const;
    const stageName = stageNames[safeIdx];

    if (nextTarget <= 0) return { current: achievement.progress, target: 0, pct: 0, stageName };
    const pct = Math.min(100, (achievement.progress / nextTarget) * 100);
    return { current: achievement.progress, target: nextTarget, pct, stageName };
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
   * 获取成就配置（用于通知显示）
   */
  getAchievementConfig(id: string): AchievementConfig | undefined {
    const state = this.achievements.get(id);
    return state?.config;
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

  /**
   * 存档前：同步成就数据到 state
   */
  beforeSave(): void {
    const saved: Record<string, { progress: number; stage: number; completed: boolean }> = {};
    for (const [id, ach] of this.achievements) {
      saved[id] = { progress: ach.progress, stage: ach.stage, completed: ach.completed };
    }
    this.state._achievements = saved;

    const savedTitles: Record<string, { unlocked: boolean; equipped: boolean }> = {};
    for (const [id, title] of this.titles) {
      savedTitles[id] = { unlocked: title.unlocked, equipped: title.equipped };
    }
    this.state._titles = savedTitles;
    this.state.unlockedTitles = Array.from(new Set([
      ...this.state.unlockedTitles,
      ...Array.from(this.titles.entries())
        .filter(([, title]) => title.unlocked)
        .map(([id]) => id),
    ]));
    this.state._equippedTitle = this.equippedTitleId;
    this.state._trackedAchievementIds = Array.from(this.trackedIds);
  }

  /**
   * 读档后：从 state 恢复成就数据
   */
  afterLoad(): void {
    const saved = this.state._achievements;
    if (saved) {
      for (const [id, data] of Object.entries(saved)) {
        const existing = this.achievements.get(id);
        if (existing) {
          existing.progress = data.progress;
          existing.stage = data.stage as AchievementStage;
          existing.completed = data.completed;
        }
      }
    }

    const savedTitles = this.state._titles;
    if (savedTitles) {
      for (const [id, data] of Object.entries(savedTitles)) {
        const existing = this.titles.get(id);
        if (existing) {
          existing.unlocked = data.unlocked;
          existing.equipped = data.equipped;
        }
      }
    }

    for (const id of this.state.unlockedTitles) {
      const existing = this.titles.get(id);
      if (existing) existing.unlocked = true;
    }

    this.equippedTitleId = this.state._equippedTitle ?? this.state.equippedTitle ?? null;
    const equippedTitle = this.equippedTitleId ? this.titles.get(this.equippedTitleId) : null;
    if (equippedTitle?.unlocked) {
      equippedTitle.equipped = true;
      this.state.equippedTitle = this.equippedTitleId;
    } else {
      this.equippedTitleId = null;
      this.state.equippedTitle = null;
    }

    // 恢复追踪列表，过滤已完成或不存在的成就
    this.trackedIds.clear();
    const savedTracked = (this.state as any)._trackedAchievementIds as string[] | undefined;
    if (savedTracked) {
      for (const id of savedTracked) {
        const ach = this.achievements.get(id);
        if (ach && !ach.completed) {
          this.trackedIds.add(id);
          this.lastTrackedProgress.set(id, ach.progress);
          this.lastTrackedStage.set(id, ach.stage);
        }
      }
    }

    this.checkTitleUnlocks();
  }

  reset(): void {
    this.achievements.clear();
    this.titles.clear();
    this.equippedTitleId = null;
    this.trackedIds.clear();
    this.lastTrackedProgress.clear();
    this.lastTrackedStage.clear();
    this.initAchievements();
    this.initTitles();
  }
}

/**
 * 星渊仙途 - 每日任务系统
 *
 * 职责：
 * - 每日06:00刷新3个任务
 * - 7类任务池（采集/生产/战斗/Boss/副本/强化/炼丹）
 * - 连续完成奖励（3天/7天/14天/30天）
 * - 支持放弃1个并重抽
 *
 * 设计参考：08-主线任务系统.md 每日任务节
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 每日任务类型 */
type DailyQuestType = 'gather' | 'produce' | 'combat' | 'boss' | 'dungeon' | 'enhance' | 'alchemy';

/** 每日任务配置 */
interface DailyQuestConfig {
  type: DailyQuestType;
  name: string;
  description: string;
  target: string;
  count: number;
  rewards: { starCoins?: number; spiritStones?: number; items?: Record<string, number> };
}

/** 每日任务状态 */
interface DailyQuest {
  id: string;
  config: DailyQuestConfig;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

/** 任务池（奖励基数，实际奖励 = 基数 * 境界等级） */
const QUEST_POOL: DailyQuestConfig[] = [
  { type: 'gather', name: '采集达人', description: '采集任意资源{count}次', target: 'any_gather', count: 50, rewards: { starCoins: 500 } },
  { type: 'gather', name: '矿石收集', description: '采集矿石{count}个', target: 'ore', count: 30, rewards: { starCoins: 500 } },
  { type: 'gather', name: '灵草采集', description: '采集灵草{count}个', target: 'herb', count: 20, rewards: { starCoins: 500 } },
  { type: 'produce', name: '生产能手', description: '生产物品{count}次', target: 'any_produce', count: 10, rewards: { starCoins: 500 } },
  { type: 'produce', name: '炼丹师', description: '炼制丹药{count}颗', target: 'pill', count: 5, rewards: { starCoins: 500 } },
  { type: 'combat', name: '怪物猎人', description: '击杀怪物{count}只', target: 'any_kill', count: 100, rewards: { starCoins: 500 } },
  { type: 'combat', name: '精英猎杀', description: '击杀精英怪物{count}只', target: 'elite_kill', count: 10, rewards: { starCoins: 500 } },
  { type: 'boss', name: 'Boss猎手', description: '击杀Boss{count}次', target: 'any_boss', count: 3, rewards: { starCoins: 800 } },
  { type: 'boss', name: 'Boss速通', description: '在60秒内击杀Boss', target: 'boss_speed', count: 1, rewards: { starCoins: 800 } },
  { type: 'dungeon', name: '副本探索', description: '通关副本{count}次', target: 'any_dungeon', count: 3, rewards: { starCoins: 800 } },
  { type: 'dungeon', name: '深渊挑战', description: '深渊裂隙通关{count}层', target: 'abyss_floor', count: 5, rewards: { starCoins: 800 } },
  { type: 'enhance', name: '强化大师', description: '强化装备{count}次', target: 'any_enhance', count: 5, rewards: { starCoins: 300 } },
  { type: 'enhance', name: '强化成功', description: '强化成功{count}次', target: 'enhance_success', count: 3, rewards: { starCoins: 300 } },
  { type: 'alchemy', name: '炼丹新手', description: '炼制丹药{count}炉', target: 'any_alchemy', count: 3, rewards: { starCoins: 500 } },
  { type: 'alchemy', name: '丹药收藏', description: '收集{count}种不同丹药', target: 'pill_types', count: 3, rewards: { starCoins: 500 } },
];

/** 连续完成奖励（按设计文档 08-主线任务系统.md） */
const STREAK_REWARDS: Record<number, { spiritStones: number; items?: Record<string, number> }> = {
  3: { spiritStones: 5 },
  7: { spiritStones: 15, items: { enhancementStone: 10 } },
  14: { spiritStones: 30, items: { dao_fragment: 1 } },
  30: { spiritStones: 80, items: { daoYun: 1 } },
};

export class DailyQuestSystem implements GameSystem {
  readonly name = 'DailyQuest';

  private state: PlayerState;
  private events: EventBus;

  /** 当前每日任务 */
  private quests: DailyQuest[] = [];
  /** 今日是否已领取 */
  private claimedToday = false;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  /**
   * 每帧更新
   */
  update(_dt: number): void {
    this.checkRefresh();
  }

  /**
   * 检查是否需要刷新
   */
  private checkRefresh(): void {
    const now = new Date();
    const today = now.toDateString();

    // 检查是否到了新的一天（06:00刷新）
    if (today !== this.state.dailyQuest.lastRefreshDate && now.getHours() >= 6) {
      this.refreshQuests();
      this.state.dailyQuest.lastRefreshDate = today;
      this.claimedToday = false;
    }
  }

  /**
   * 刷新每日任务
   */
  private refreshQuests(): void {
    // 检查连续完成（必须全部领取才算完成）
    if (this.quests.length > 0 && this.quests.every(q => q.claimed)) {
      this.state.dailyQuest.streak += 1;
    } else {
      this.state.dailyQuest.streak = 0;
    }

    // Fisher-Yates 洗牌（均匀分布）
    const shuffled = [...QUEST_POOL];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    this.quests = shuffled.slice(0, 3).map((config, index) => ({
      id: `daily_${Date.now()}_${index}`,
      config,
      progress: 0,
      completed: false,
      claimed: false,
    }));

    this.events.emit('dailyQuest:refreshed', { quests: this.quests });
  }

  /**
   * 更新任务进度
   */
  updateProgress(type: DailyQuestType, target: string, amount = 1): void {
    for (const quest of this.quests) {
      if (quest.completed || quest.claimed) continue;
      if (quest.config.type !== type) continue;

      // 检查目标匹配
      if (quest.config.target === target || quest.config.target === `any_${type}`) {
        quest.progress += amount;
        if (quest.progress >= quest.config.count) {
          quest.completed = true;
          this.events.emit('dailyQuest:completed', { questId: quest.id });
        }
      }
    }
  }

  /**
   * 领取任务奖励
   */
  claimReward(questId: string): boolean {
    const quest = this.quests.find(q => q.id === questId);
    if (!quest || !quest.completed || quest.claimed) return false;

    // 发放奖励（按境界等级缩放）
    const realmLevel = this.state.realm.level;
    if (quest.config.rewards.starCoins) {
      this.state.currency.starCoins += quest.config.rewards.starCoins * realmLevel;
    }
    if (quest.config.rewards.spiritStones) {
      this.state.currency.spiritStones += quest.config.rewards.spiritStones;
    }
    if (quest.config.rewards.items) {
      for (const [id, amount] of Object.entries(quest.config.rewards.items)) {
        const item = this.state.inventory.items[id];
        if (item) {
          item.quantity += amount;
        } else {
          this.state.inventory.items[id] = { id, name: id, type: 'resource', quantity: amount, maxStack: 0 };
        }
      }
    }

    quest.claimed = true;

    // 检查是否全部领取
    if (this.quests.every(q => q.claimed) && !this.claimedToday) {
      this.claimedToday = true;
      this.checkStreakReward();
    }

    this.events.emit('dailyQuest:claimed', { questId, rewards: quest.config.rewards });
    return true;
  }

  /**
   * 放弃任务并重抽
   */
  abandonQuest(questId: string): boolean {
    const index = this.quests.findIndex(q => q.id === questId);
    if (index === -1) return false;

    // 只能放弃未完成的任务
    if (this.quests[index]!.completed) return false;

    // 重抽
    const available = QUEST_POOL.filter(c => !this.quests.some(q => q.config === c));
    if (available.length === 0) return false;

    const newConfig = available[Math.floor(Math.random() * available.length)];
    if (!newConfig) return false;

    this.quests[index] = {
      id: `daily_${Date.now()}_${index}`,
      config: newConfig,
      progress: 0,
      completed: false,
      claimed: false,
    };

    return true;
  }

  /**
   * 检查连续完成奖励
   */
  private checkStreakReward(): void {
    const reward = STREAK_REWARDS[this.state.dailyQuest.streak];
    if (!reward) return;

    // 发放连续完成奖励
    this.state.currency.spiritStones += reward.spiritStones;
    if (reward.items) {
      for (const [id, amount] of Object.entries(reward.items)) {
        const item = this.state.inventory.items[id];
        if (item) {
          item.quantity += amount;
        } else {
          this.state.inventory.items[id] = { id, name: id, type: 'resource', quantity: amount, maxStack: 0 };
        }
      }
    }

    this.events.emit('dailyQuest:streakReward', { streak: this.state.dailyQuest.streak, reward });
  }

  /**
   * 获取每日任务列表
   */
  getQuests(): DailyQuest[] {
    return this.quests;
  }

  /**
   * 获取连续完成天数
   */
  getStreak(): number {
    return this.state.dailyQuest.streak;
  }

  /**
   * 获取下次刷新时间
   */
  getNextRefreshTime(): number {
    const now = new Date();
    const next = new Date(now);
    next.setHours(6, 0, 0, 0);
    if (now.getHours() >= 6) {
      next.setDate(next.getDate() + 1);
    }
    return next.getTime() - now.getTime();
  }

  beforeSave(): void {
    // 每日任务进度不持久化（每天刷新）
  }

  afterLoad(): void {
    // 读档后检查是否需要刷新
    this.checkRefresh();
  }

  reset(): void {
    this.quests = [];
    this.state.dailyQuest.streak = 0;
    this.state.dailyQuest.lastRefreshDate = '';
    this.claimedToday = false;
  }
}

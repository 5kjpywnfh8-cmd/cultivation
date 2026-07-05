/**
 * 星渊仙途 - 主线任务系统
 *
 * 职责：
 * - 任务状态机（locked→active→completed→claimed）
 * - 任务进度追踪
 * - 章节奖励发放
 *
 * 设计参考：08-主线任务系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, QuestStatus } from '../core/GameState';
import { getItemName } from '../utils/names';

/** 任务配置 */
interface QuestConfig {
  id: string;
  chapter: number;
  name: string;
  description: string;
  objectives: { type: string; target: string; count: number }[];
  rewards: { starCoins?: number; spiritStones?: number; items?: Record<string, number> };
  unlockCondition?: { level?: number; questId?: string };
}

export class QuestSystem implements GameSystem {
  readonly name = 'Quest';

  private state: PlayerState;
  private events: EventBus;
  private questConfigs: Record<string, QuestConfig>;

  constructor(state: PlayerState, events: EventBus, questConfigs: Record<string, QuestConfig>) {
    this.state = state;
    this.events = events;
    this.questConfigs = questConfigs;

    // 监听星球切换事件，自动更新探索类任务进度
    events.on('planet:switched', (data: unknown) => {
      const { planetId } = data as { planetId: string };
      this.handlePlanetVisit(planetId);
    });
  }

  /**
   * 处理星球访问事件：更新所有活跃探索任务中匹配该星球的进度
   */
  private handlePlanetVisit(planetId: string): void {
    for (const [questId, quest] of Object.entries(this.state.quests.quests)) {
      if (quest.status !== 'active') continue;

      const config = this.questConfigs[questId];
      if (!config) continue;

      for (const obj of config.objectives) {
        if (obj.type === 'explore' && obj.target === planetId) {
          this.updateProgress(questId, 1);
          break; // 每个任务每个星球只加一次
        }
      }
    }
  }

  update(_dt: number): void {}

  /**
   * 接受任务
   */
  acceptQuest(questId: string): boolean {
    const config = this.questConfigs[questId];
    if (!config) return false;

    const quest = this.state.quests.quests[questId];
    if (quest && quest.status !== 'locked') return false;

    this.state.quests.quests[questId] = {
      questId,
      status: 'active',
      currentProgress: 0,
      targetProgress: config.objectives.reduce((sum, obj) => sum + obj.count, 0),
      completedAt: 0,
    };

    this.state.quests.activeQuestId = questId;
    return true;
  }

  /**
   * 更新任务进度
   */
  updateProgress(questId: string, amount = 1): void {
    const quest = this.state.quests.quests[questId];
    if (!quest || quest.status !== 'active') return;

    quest.currentProgress = Math.min(quest.currentProgress + amount, quest.targetProgress);

    if (quest.currentProgress >= quest.targetProgress) {
      quest.status = 'completed';
      quest.completedAt = Date.now();
      this.events.emit('quest:completed', { questId });
    }
  }

  /**
   * 领取奖励
   */
  claimReward(questId: string): boolean {
    const quest = this.state.quests.quests[questId];
    if (!quest || quest.status !== 'completed') return false;

    const config = this.questConfigs[questId];
    if (!config) return false;

    // 发放奖励
    if (config.rewards.starCoins) {
      this.state.currency.starCoins += config.rewards.starCoins;
    }
    if (config.rewards.spiritStones) {
      this.state.currency.spiritStones += config.rewards.spiritStones;
    }
    if (config.rewards.items) {
      for (const [itemId, amount] of Object.entries(config.rewards.items)) {
        const existing = this.state.inventory.items[itemId];
        if (existing) {
          existing.quantity += amount;
        } else {
          this.state.inventory.items[itemId] = {
            id: itemId,
            name: getItemName(itemId),
            type: 'resource',
            quantity: amount,
            maxStack: 0,
          };
        }
      }
    }

    quest.status = 'claimed';
    this.events.emit('quest:rewardClaimed', { questId, rewards: config.rewards });
    return true;
  }

  /**
   * 获取当前活跃任务
   */
  getActiveQuest(): QuestConfig | null {
    const activeId = this.state.quests.activeQuestId;
    if (!activeId) return null;
    return this.questConfigs[activeId] ?? null;
  }

  /**
   * 获取任务状态
   */
  getQuestStatus(questId: string): QuestStatus {
    return this.state.quests.quests[questId]?.status ?? 'locked';
  }

  /**
   * 飞升系统
   *
   * 通关渡劫第9重→获得飞升丹材料→使用飞升丹→游戏通关→解锁二周目
   */
  ascend(): boolean {
    // 检查是否通关渡劫副本第9重
    const tribulation = this.state.combat.dungeons.find(d => d.id === 'tribulation');
    if (!tribulation || tribulation.highestFloor < 9) return false;

    // 检查是否有飞升丹材料
    const ascensionMaterial = this.state.inventory.items['ascension_material'];
    if (!ascensionMaterial || ascensionMaterial.quantity < 1) return false;

    // 消耗材料
    ascensionMaterial.quantity -= 1;
    if (ascensionMaterial.quantity <= 0) {
      delete this.state.inventory.items['ascension_material'];
    }

    // 标记游戏通关
    this.state.stats_log.gameCompleted = true;

    // 解锁二周目入口
    if (this.state.cycle) {
      this.state.cycle.endlessUnlocked = true;
    }

    this.events.emit('quest:ascended', { cycle: this.state.cycle?.currentCycle ?? 1 });
    return true;
  }

  /**
   * 是否已通关
   */
  isGameCompleted(): boolean {
    return this.state.stats_log.gameCompleted ?? false;
  }

}

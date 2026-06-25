/**
 * 星渊仙途 - 新手引导系统（增强版）
 *
 * 第零章8步引导，逐步解锁采集/打造/战斗/商店功能。
 * 每步高亮对应 UI 元素，引导玩家完成基础操作。
 * 完成引导发放奖励，支持重播。
 *
 * 设计参考：08-主线任务系统.md 第零章
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 引导步骤 */
export interface TutorialStep {
  id: number;
  title: string;
  description: string;
  target: string; // 高亮目标的 CSS 选择器
  action: string; // 提示操作
  completed: boolean;
  /** 步骤完成时的提示文字（可选） */
  hint?: string;
}

/** 引导状态 */
export type TutorialStatus = 'active' | 'completed' | 'skipped';

/** 完成奖励 */
export interface TutorialReward {
  starCoins: number;
  spiritStones: number;
  daoYun: number;
  /** 奖励描述 */
  description: string;
}

/** 引导完成奖励配置 */
const TUTORIAL_REWARD: TutorialReward = {
  starCoins: 5000,
  spiritStones: 50,
  daoYun: 10,
  description: '完成新手引导奖励：星币×5000、灵石×50、道韵×10',
};

export class TutorialSystem implements GameSystem {
  readonly name = 'Tutorial';

  private state: PlayerState;
  private events: EventBus;

  /** 当前引导状态 */
  status: TutorialStatus = 'active';
  /** 当前步骤索引 */
  currentStepIndex = 0;
  /** 引导步骤列表 */
  steps: TutorialStep[] = [];
  /** 是否已领取完成奖励 */
  rewardClaimed = false;
  /** 完成奖励配置 */
  readonly reward: TutorialReward = TUTORIAL_REWARD;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
    this.initSteps();
  }

  /**
   * 初始化引导步骤
   */
  private initSteps(): void {
    this.steps = [
      {
        id: 0,
        title: '欢迎来到星渊仙途',
        description: '你是一名低阶修士，驾驶星舟穿梭各星球。让我们开始修炼之旅！',
        target: '.realm-panel',
        action: '点击"修炼"按钮开始累积星元',
        hint: '星元是修炼的基础资源，自动累积中...',
        completed: false,
      },
      {
        id: 1,
        title: '境界突破',
        description: '当星元累积到足够时，点击"突破"按钮提升境界等级。',
        target: '.btn-breakthrough',
        action: '点击"突破"按钮',
        hint: '突破后属性大幅提升，解锁更多功能',
        completed: false,
      },
      {
        id: 2,
        title: '探索星球',
        description: '前往星球面板，探索不同的星球获取资源。',
        target: '[data-route="planet"]',
        action: '切换到星球面板',
        hint: '不同星球产出不同资源',
        completed: false,
      },
      {
        id: 3,
        title: '采集资源',
        description: '在星球面板选择矿脉/灵田/巢穴格子，点击"采集"按钮获取资源。',
        target: '.btn-collect',
        action: '选择一个资源格子，点击"采集"按钮',
        hint: '资源用于打造装备和炼丹',
        completed: false,
      },
      {
        id: 4,
        title: '打造装备',
        description: '前往装备面板的"锻造台"，消耗材料打造你的第一件装备。',
        target: '[data-route="equipment"]',
        action: '切换到装备面板，打造一件装备',
        hint: '装备品质随机，运气好可出稀有装备',
        completed: false,
      },
      {
        id: 5,
        title: '强化装备',
        description: '前往强化面板，提升装备的属性。',
        target: '[data-route="enhance"]',
        action: '切换到强化面板，强化一件装备',
        hint: '强化有成功率，等级越高越难',
        completed: false,
      },
      {
        id: 6,
        title: '自动战斗',
        description: '前往战斗面板，开启自动战斗获取经验和掉落。',
        target: '[data-route="combat"]',
        action: '切换到战斗面板',
        hint: '战斗自动进行，可获取装备和材料',
        completed: false,
      },
      {
        id: 7,
        title: '商店交易',
        description: '前往商店面板，购买你需要的资源和功法。',
        target: '[data-route="shop"]',
        action: '切换到商店面板',
        hint: '完成引导后可领取丰厚奖励！',
        completed: false,
      },
    ];
  }

  update(_dt: number): void {}

  /**
   * 获取当前引导步骤
   */
  getCurrentStep(): TutorialStep | null {
    if (this.status !== 'active') return null;
    return this.steps[this.currentStepIndex] ?? null;
  }

  /**
   * 完成当前步骤
   */
  completeCurrentStep(): void {
    if (this.status !== 'active') return;
    const step = this.steps[this.currentStepIndex];
    if (step) {
      step.completed = true;
      this.currentStepIndex++;

      // 检查是否全部完成
      if (this.currentStepIndex >= this.steps.length) {
        this.status = 'completed';
        this.state.tutorialCompleted = true;
        this.claimReward();
        this.events.emit('tutorial:completed', { reward: this.reward });
      } else {
        this.events.emit('tutorial:stepCompleted', {
          stepId: step.id,
          nextStep: this.steps[this.currentStepIndex],
        });
      }
    }
  }

  /**
   * 跳过引导（跳过也发放奖励）
   */
  skip(): void {
    this.status = 'skipped';
    this.state.tutorialCompleted = true;
    this.claimReward();
    this.events.emit('tutorial:skipped', { reward: this.reward });
  }

  /**
   * 领取完成奖励
   */
  private claimReward(): void {
    if (this.rewardClaimed) return;
    this.rewardClaimed = true;
    this.state.currency.starCoins += this.reward.starCoins;
    this.state.currency.spiritStones += this.reward.spiritStones;
    this.state.currency.daoYun += this.reward.daoYun;
  }

  /**
   * 检查是否已完成
   */
  isCompleted(): boolean {
    return this.status === 'completed' || this.status === 'skipped';
  }

  /**
   * 获取进度百分比
   */
  getProgress(): number {
    const completed = this.steps.filter(s => s.completed).length;
    return Math.floor((completed / this.steps.length) * 100);
  }

  /**
   * 存档前回调：保存当前引导进度
   */
  beforeSave(): void {
    this.state.tutorialStep = this.currentStepIndex;
  }

  /**
   * 读档后回调：从存档恢复引导状态
   */
  afterLoad(): void {
    if (this.state.tutorialCompleted) {
      this.status = 'completed';
      this.currentStepIndex = this.steps.length;
      this.steps.forEach(s => s.completed = true);
    } else if (this.state.tutorialStep > 0) {
      // 恢复中间进度
      this.status = 'active';
      this.currentStepIndex = Math.min(this.state.tutorialStep, this.steps.length - 1);
      for (let i = 0; i < this.currentStepIndex && i < this.steps.length; i++) {
        this.steps[i]!.completed = true;
      }
    }
  }

  reset(): void {
    this.status = 'active';
    this.currentStepIndex = 0;
    this.initSteps();
  }
}

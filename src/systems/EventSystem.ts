/**
 * 星渊仙途 - 事件系统
 *
 * 职责：
 * - 进度触发事件（击败10个Boss→星际风暴）
 * - 主动触发事件（使用道具→虫洞开启）
 * - 随机触发事件（探索时10%概率→商队来访）
 * - 事件效果（资源翻倍/隐藏星球/限时物品）
 *
 * 设计参考：15-商店与交易系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 事件类型 */
export type EventType = 'progress' | 'active' | 'random';

/** 事件状态 */
export type EventStatus = 'pending' | 'active' | 'completed' | 'expired';

/** 游戏事件 */
export interface GameEvent {
  id: string;
  name: string;
  description: string;
  type: EventType;
  status: EventStatus;
  triggerCondition?: EventTrigger;
  effects: EventEffect[];
  duration?: number; // 毫秒，0表示永久
  startedAt?: number;
  expiresAt?: number;
  completedAt?: number;
  cooldown?: number; // 毫秒冷却
  lastTriggeredAt?: number;
}

/** 事件触发条件 */
export interface EventTrigger {
  type: 'boss_kill' | 'resource_collect' | 'exploration' | 'item_use' | 'time_based' | 'quest_complete';
  target?: string;
  count?: number;
  currentCount?: number;
}

/** 事件效果 */
export interface EventEffect {
  type: 'resource_multiplier' | 'unlock_planet' | 'give_item' | 'spawn_npc' | 'buff' | 'special';
  target?: string;
  value?: number;
  duration?: number;
  description: string;
}

/** 预定义事件 */
const PREDEFINED_EVENTS: GameEvent[] = [
  {
    id: 'stellar_storm',
    name: '星际风暴',
    description: '击败10个Boss后触发，资源采集效率翻倍持续30分钟',
    type: 'progress',
    status: 'pending',
    triggerCondition: {
      type: 'boss_kill',
      count: 10,
      currentCount: 0,
    },
    effects: [
      {
        type: 'resource_multiplier',
        value: 2.0,
        duration: 30 * 60 * 1000,
        description: '资源采集效率x2',
      },
    ],
    duration: 30 * 60 * 1000,
    cooldown: 60 * 60 * 1000,
  },
  {
    id: 'wormhole_open',
    name: '虫洞开启',
    description: '使用特殊道具开启虫洞，发现隐藏星球',
    type: 'active',
    status: 'pending',
    effects: [
      {
        type: 'unlock_planet',
        target: 'hidden_planet',
        description: '解锁隐藏星球',
      },
    ],
  },
  {
    id: 'merchant_caravan',
    name: '商队来访',
    description: '探索时10%概率遇到商队，可进行特殊交易',
    type: 'random',
    status: 'pending',
    effects: [
      {
        type: 'spawn_npc',
        target: 'special_merchant',
        description: '生成特殊商人NPC',
      },
    ],
    cooldown: 30 * 60 * 1000,
  },
  {
    id: 'resource_surge',
    name: '资源潮汐',
    description: '随机触发，所有资源产出+50%持续20分钟',
    type: 'random',
    status: 'pending',
    effects: [
      {
        type: 'resource_multiplier',
        value: 1.5,
        duration: 20 * 60 * 1000,
        description: '资源产出+50%',
      },
    ],
    duration: 20 * 60 * 1000,
    cooldown: 45 * 60 * 1000,
  },
  {
    id: 'lucky_moment',
    name: '幸运时刻',
    description: '随机触发，强化成功率+20%持续10分钟',
    type: 'random',
    status: 'pending',
    effects: [
      {
        type: 'buff',
        target: 'enhance_success_rate',
        value: 0.20,
        duration: 10 * 60 * 1000,
        description: '强化成功率+20%',
      },
    ],
    duration: 10 * 60 * 1000,
    cooldown: 60 * 60 * 1000,
  },
];

export class EventSystem implements GameSystem {
  readonly name = 'Event';

  private events: EventBus;

  /** 所有事件 */
  private gameEvents: Map<string, GameEvent> = new Map();

  /** 活跃效果 */
  private activeEffects: Array<{
    eventId: string;
    effect: EventEffect;
    expiresAt: number;
  }> = [];

  /** 进度追踪 */
  private progress: Record<string, number> = {};

  constructor(_state: PlayerState, events: EventBus) {
    this.events = events;

    // 初始化预定义事件
    for (const event of PREDEFINED_EVENTS) {
      this.gameEvents.set(event.id, { ...event });
    }
  }

  update(_dt: number): void {
    const now = Date.now();

    // 检查过期效果
    this.activeEffects = this.activeEffects.filter(effect => now < effect.expiresAt);

    // 检查随机事件
    this.checkRandomEvents(now);
  }

  /**
   * 更新进度触发事件
   */
  updateProgress(type: EventTrigger['type'], target: string, count: number = 1): void {
    const key = `${type}:${target}`;
    this.progress[key] = (this.progress[key] ?? 0) + count;

    // 检查所有进度触发事件
    for (const [eventId, event] of this.gameEvents) {
      if (event.type !== 'progress' || event.status !== 'pending') continue;
      if (!event.triggerCondition) continue;

      const conditionKey = `${event.triggerCondition.type}:${event.triggerCondition.target ?? ''}`;
      if (conditionKey !== key) continue;

      const currentCount = this.progress[key] ?? 0;
      event.triggerCondition.currentCount = currentCount;

      if (currentCount >= (event.triggerCondition.count ?? 0)) {
        this.triggerEvent(eventId);
      }
    }
  }

  /**
   * 主动触发事件（使用道具）
   */
  triggerActiveEvent(eventId: string): { success: boolean; message: string } {
    const event = this.gameEvents.get(eventId);
    if (!event) return { success: false, message: '事件不存在' };
    if (event.type !== 'active') return { success: false, message: '该事件不能主动触发' };
    if (event.status === 'active') return { success: false, message: '事件已在进行中' };

    // 检查冷却
    if (event.cooldown && event.lastTriggeredAt) {
      const elapsed = Date.now() - event.lastTriggeredAt;
      if (elapsed < event.cooldown) {
        const remaining = Math.ceil((event.cooldown - elapsed) / 1000 / 60);
        return { success: false, message: `事件冷却中，还需${remaining}分钟` };
      }
    }

    this.triggerEvent(eventId);
    return { success: true, message: `事件已触发：${event.name}` };
  }

  /**
   * 触发事件
   */
  private triggerEvent(eventId: string): void {
    const event = this.gameEvents.get(eventId);
    if (!event) return;

    const now = Date.now();
    event.status = 'active';
    event.startedAt = now;
    event.lastTriggeredAt = now;

    if (event.duration) {
      event.expiresAt = now + event.duration;
    }

    // 应用效果
    for (const effect of event.effects) {
      const expiresAt = effect.duration ? now + effect.duration : Infinity;
      this.activeEffects.push({
        eventId,
        effect,
        expiresAt,
      });
    }

    this.events.emit('event:triggered', {
      eventId,
      eventName: event.name,
      effects: event.effects,
    });
  }

  /**
   * 检查随机事件
   */
  private checkRandomEvents(now: number): void {
    for (const [eventId, event] of this.gameEvents) {
      if (event.type !== 'random' || event.status !== 'pending') continue;

      // 检查冷却
      if (event.cooldown && event.lastTriggeredAt) {
        const elapsed = now - event.lastTriggeredAt;
        if (elapsed < event.cooldown) continue;
      }

      // 10%概率触发（每分钟检查一次）
      if (Math.random() < 0.00167) { // 约0.1%/秒
        this.triggerEvent(eventId);
      }
    }
  }

  /**
   * 探索时触发随机事件
   */
  onExploration(): GameEvent | null {
    // 探索时10%概率触发随机事件
    if (Math.random() > 0.10) return null;

    const randomEvents = Array.from(this.gameEvents.values())
      .filter(e => e.type === 'random' && e.status === 'pending');

    if (randomEvents.length === 0) return null;

    const event = randomEvents[Math.floor(Math.random() * randomEvents.length)]!;

    // 检查冷却
    if (event.cooldown && event.lastTriggeredAt) {
      const elapsed = Date.now() - event.lastTriggeredAt;
      if (elapsed < event.cooldown) return null;
    }

    this.triggerEvent(event.id);
    return event;
  }

  /**
   * 获取资源倍率（考虑所有活跃效果）
   */
  getResourceMultiplier(): number {
    let multiplier = 1.0;
    for (const active of this.activeEffects) {
      if (active.effect.type === 'resource_multiplier') {
        multiplier *= active.effect.value ?? 1.0;
      }
    }
    return multiplier;
  }

  /**
   * 获取强化成功率加成
   */
  getEnhanceBonusRate(): number {
    let bonus = 0;
    for (const active of this.activeEffects) {
      if (active.effect.type === 'buff' && active.effect.target === 'enhance_success_rate') {
        bonus += active.effect.value ?? 0;
      }
    }
    return bonus;
  }

  /**
   * 获取所有事件
   */
  getAllEvents(): GameEvent[] {
    return Array.from(this.gameEvents.values());
  }

  /**
   * 获取活跃事件
   */
  getActiveEvents(): GameEvent[] {
    return Array.from(this.gameEvents.values()).filter(e => e.status === 'active');
  }

  /**
   * 获取进度事件的进度
   */
  getProgressEvents(): Array<GameEvent & { progress: number; target: number }> {
    return Array.from(this.gameEvents.values())
      .filter(e => e.type === 'progress' && e.triggerCondition)
      .map(e => ({
        ...e,
        progress: e.triggerCondition?.currentCount ?? 0,
        target: e.triggerCondition?.count ?? 0,
      }));
  }

  /**
   * 获取活跃效果
   */
  getActiveEffects(): Array<{
    eventId: string;
    eventName: string;
    effect: EventEffect;
    remainingTime: number;
  }> {
    const now = Date.now();
    return this.activeEffects.map(active => {
      const event = this.gameEvents.get(active.eventId);
      return {
        eventId: active.eventId,
        eventName: event?.name ?? '未知事件',
        effect: active.effect,
        remainingTime: Math.max(0, active.expiresAt - now),
      };
    });
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    this.gameEvents.clear();
    this.activeEffects = [];
    this.progress = {};

    // 重新初始化预定义事件
    for (const event of PREDEFINED_EVENTS) {
      this.gameEvents.set(event.id, { ...event });
    }
  }
}

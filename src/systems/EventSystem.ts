/**
 * 星渊仙途 - 事件系统
 *
 * 职责：
 * - 进度触发事件（击败10个Boss→星际风暴，采集100次→资源潮汐）
 * - 主动触发事件（使用道具→虫洞开启/风暴号角/商队召唤）
 * - 随机触发事件（探索时10%概率→商队来访/幸运时刻/天降福缘）
 * - 事件效果（资源翻倍/隐藏星球/限时物品/Buff加成）
 * - 存档持久化（事件状态/活跃效果/进度追踪）
 * - EventBus集成（自动监听战斗/探索/采集事件）
 *
 * 设计参考：15-商店与交易系统.md、审查报告-高级设计补充.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import eventConfig from '../config/event-items.json';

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
  /** 主动触发事件所需道具ID */
  requiredItem?: string;
  /** 所需道具数量（默认1） */
  requiredItemCount?: number;
  /** 是否可重复触发（进度事件完成后是否重置） */
  repeatable?: boolean;
  /** 最大触发次数（0=无限） */
  maxTriggers?: number;
  /** 已触发次数 */
  triggerCount?: number;
}

/** 事件触发条件 */
export interface EventTrigger {
  type: 'boss_kill' | 'resource_collect' | 'exploration' | 'item_use' | 'time_based' | 'quest_complete' | 'enhance_success' | 'dungeon_clear';
  target?: string;
  count?: number;
  currentCount?: number;
}

/** 事件效果 */
export interface EventEffect {
  type: 'resource_multiplier' | 'unlock_planet' | 'give_item' | 'spawn_npc' | 'buff' | 'special' | 'limited_item';
  target?: string;
  value?: number;
  duration?: number;
  description: string;
  /** 限时物品的物品ID */
  itemId?: string;
  /** 限时物品数量 */
  itemCount?: number;
  /** 限时物品持续时间（毫秒） */
  itemDuration?: number;
}

/** 活跃效果记录 */
interface ActiveEffectRecord {
  eventId: string;
  effect: EventEffect;
  expiresAt: number;
  startedAt: number;
}

/** 可序列化的事件快照 */
interface EventSnapshot {
  id: string;
  status: EventStatus;
  startedAt?: number;
  expiresAt?: number;
  completedAt?: number;
  lastTriggeredAt?: number;
  triggerCount?: number;
  triggerCurrentCount?: number;
}

/** 可序列化的活跃效果快照 */
interface ActiveEffectSnapshot {
  eventId: string;
  effectType: string;
  effectTarget?: string;
  expiresAt: number;
  startedAt: number;
}

/** 预定义事件（从 event-items.json 加载，附加运行时状态） */
function loadPredefinedEvents(): GameEvent[] {
  return (eventConfig as { events: { id: string; name: string; description: string; type: string; triggerCondition?: { type: string; count?: number }; effects: EventEffect[]; duration?: number; cooldown?: number; repeatable?: boolean; requiredItem?: string; requiredItemCount?: number }[] }).events.map(cfg => ({
    status: 'pending' as const,
    triggerCount: 0,
    triggerCondition: cfg.triggerCondition
      ? { ...cfg.triggerCondition, currentCount: 0 }
      : undefined,
    ...cfg,
    cooldown: cfg.cooldown ?? 0,
    repeatable: cfg.repeatable ?? false,
    duration: cfg.duration ?? 0,
  })) as GameEvent[];
}
const PREDEFINED_EVENTS: GameEvent[] = loadPredefinedEvents();

export class EventSystem implements GameSystem {
  readonly name = 'Event';

  private events: EventBus;
  private state: PlayerState;

  /** 所有事件 */
  private gameEvents: Map<string, GameEvent> = new Map();

  /** 活跃效果 */
  private activeEffects: ActiveEffectRecord[] = [];

  /** 进度追踪 */
  private progress: Record<string, number> = {};

  /** 上次随机事件检查时间 */
  private lastRandomCheckAt: number = Date.now();

  /** 随机事件检查间隔（毫秒） */
  private readonly RANDOM_CHECK_INTERVAL = 60_000; // 每分钟检查一次

  /** 随机事件基础触发概率 */
  private readonly RANDOM_BASE_CHANCE = 0.05; // 5%每次检查

  /** 上次状态变更时间（用于脏标记） */
  private _dirty: boolean = false;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;

    // 初始化预定义事件
    for (const event of PREDEFINED_EVENTS) {
      this.gameEvents.set(event.id, { ...event, triggerCount: 0 });
    }

    // 注册事件监听（自动更新进度）
    this.registerEventListeners();
  }

  /**
   * 注册 EventBus 监听器，自动追踪进度触发事件
   */
  private registerEventListeners(): void {
    // 监听战斗胜利 → boss_kill 进度
    this.events.on('combat:victory', (data: unknown) => {
      const d = data as { isBoss?: boolean; bossId?: string };
      if (d.isBoss) {
        this.updateProgress('boss_kill', 'all', 1);
      }
    });

    // 监听资源采集 → resource_collect 进度
    this.events.on('resource:gathered', () => {
      this.updateProgress('resource_collect', 'all', 1);
    });

    // 监听探索完成 → exploration 进度
    this.events.on('exploration:completed', () => {
      this.updateProgress('exploration', 'all', 1);
    });

    // 监听强化成功 → enhance_success 进度
    this.events.on('equipment:enhanced', (data: unknown) => {
      const d = data as { success?: boolean };
      if (d.success) {
        this.updateProgress('enhance_success', 'all', 1);
      }
    });

    // 监听副本通关 → dungeon_clear 进度
    this.events.on('dungeon:cleared', () => {
      this.updateProgress('dungeon_clear', 'all', 1);
    });
  }

  update(_dt: number): void {
    const now = Date.now();

    // 检查过期效果并清理
    const expiredEffects = this.activeEffects.filter(e => now >= e.expiresAt);
    if (expiredEffects.length > 0) {
      for (const expired of expiredEffects) {
        const event = this.gameEvents.get(expired.eventId);
        this.events.emit('event:effect_expired', {
          eventId: expired.eventId,
          eventName: event?.name ?? '未知事件',
          effectType: expired.effect.type,
          effectDescription: expired.effect.description,
        });
      }
      this.activeEffects = this.activeEffects.filter(e => now < e.expiresAt);
      this._dirty = true;
    }

    // 检查活跃事件是否过期
    for (const [eventId, event] of this.gameEvents) {
      if (event.status === 'active' && event.expiresAt && now >= event.expiresAt) {
        this.expireEvent(eventId);
      }
    }

    // 检查随机事件（按固定间隔，非每帧）
    if (now - this.lastRandomCheckAt >= this.RANDOM_CHECK_INTERVAL) {
      this.checkRandomEvents(now);
      this.lastRandomCheckAt = now;
    }
  }

  /**
   * 更新进度触发事件
   */
  updateProgress(type: EventTrigger['type'], target: string, count: number = 1): void {
    const key = `${type}:${target}`;
    this.progress[key] = (this.progress[key] ?? 0) + count;
    this._dirty = true;

    // 检查所有进度触发事件
    for (const [eventId, event] of this.gameEvents) {
      if (event.type !== 'progress') continue;
      if (event.status !== 'pending' && !(event.repeatable && event.status === 'completed')) continue;
      if (!event.triggerCondition) continue;

      // 可重复事件：完成后重置为pending
      if (event.repeatable && event.status === 'completed') {
        event.status = 'pending';
        event.triggerCondition.currentCount = 0;
      }

      const conditionKey = `${event.triggerCondition.type}:${event.triggerCondition.target ?? 'all'}`;
      if (conditionKey !== key) continue;

      const currentCount = this.progress[key] ?? 0;
      event.triggerCondition.currentCount = currentCount;

      if (currentCount >= (event.triggerCondition.count ?? 0)) {
        this.triggerEvent(eventId);
        // 重置进度计数（可重复事件）
        if (event.repeatable) {
          this.progress[key] = 0;
          event.triggerCondition.currentCount = 0;
        }
      }
    }
  }

  /**
   * 主动触发事件（使用道具）
   */
  triggerActiveEvent(eventId: string): { success: boolean; message: string } {
    const event = this.gameEvents.get(eventId);
    if (event && !event.repeatable && (event.status === 'expired' || event.status === 'completed')) {
      return { success: false, message: 'Event already ended and cannot be triggered again' };
    }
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

    // 检查最大触发次数
    if (event.maxTriggers && (event.triggerCount ?? 0) >= event.maxTriggers) {
      return { success: false, message: '该事件已达最大触发次数' };
    }

    // 检查并消耗所需道具
    if (event.requiredItem) {
      const count = event.requiredItemCount ?? 1;
      const item = this.state.inventory.items[event.requiredItem];
      if (!item || item.quantity < count) {
        return { success: false, message: `缺少道具：${event.requiredItem} x${count}` };
      }
      item.quantity -= count;
      if (item.quantity <= 0) {
        delete this.state.inventory.items[event.requiredItem];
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
    event.triggerCount = (event.triggerCount ?? 0) + 1;

    if (event.duration) {
      event.expiresAt = now + event.duration;
    }

    // 应用效果
    for (const effect of event.effects) {
      const effectDuration = effect.duration ?? event.duration;
      const expiresAt = effectDuration ? now + effectDuration : Infinity;
      this.activeEffects.push({
        eventId,
        effect,
        expiresAt,
        startedAt: now,
      });
    }

    // 处理限时物品效果
    this.processLimitedItemEffects(event);

    this._dirty = true;

    this.events.emit('event:triggered', {
      eventId,
      eventName: event.name,
      eventType: event.type,
      effects: event.effects,
      expiresAt: event.expiresAt,
    });
  }

  /**
   * 处理限时物品效果：给玩家发放限时道具
   */
  private processLimitedItemEffects(event: GameEvent): void {
    for (const effect of event.effects) {
      if (effect.type === 'limited_item' && effect.itemId) {
        const now = Date.now();
        const duration = effect.itemDuration ?? effect.duration ?? 3_600_000;
        const existing = this.state.inventory.items[effect.itemId];
        if (existing) {
          existing.quantity += (effect.itemCount ?? 1);
          // 重置限时过期时间
          existing.expiresAt = now + duration;
        } else {
          this.state.inventory.items[effect.itemId] = {
            id: effect.itemId,
            name: effect.itemId,
            type: 'consumable',
            quantity: effect.itemCount ?? 1,
            maxStack: 99,
            expiresAt: now + duration,
          };
        }
      }
    }
  }

  /**
   * 事件过期处理
   */
  private expireEvent(eventId: string): void {
    const event = this.gameEvents.get(eventId);
    if (!event) return;

    event.status = event.repeatable ? 'pending' : 'expired';
    event.completedAt = Date.now();
    this._dirty = true;

    // 移除该事件的所有活跃效果
    this.activeEffects = this.activeEffects.filter(e => e.eventId !== eventId);

    this.events.emit('event:expired', {
      eventId,
      eventName: event.name,
      eventType: event.type,
    });
  }

  /**
   * 检查随机事件
   */
  private checkRandomEvents(now: number): void {
    // 使用配置系统的事件触发率倍率
    const chanceMultiplier = (this.state as any).gameConfig?.eventChanceMultiplier ?? 1.0;
    const effectiveChance = this.RANDOM_BASE_CHANCE * chanceMultiplier;

    for (const [eventId, event] of this.gameEvents) {
      if (event.type !== 'random' || event.status !== 'pending') continue;

      // 检查冷却
      if (event.cooldown && event.lastTriggeredAt) {
        const elapsed = now - event.lastTriggeredAt;
        if (elapsed < event.cooldown) continue;
      }

      // 概率触发
      if (Math.random() < effectiveChance) {
        this.triggerEvent(eventId);
      }
    }
  }

  /**
   * 探索时触发随机事件
   */
  onExploration(): GameEvent | null {
    const chanceMultiplier = (this.state as any).gameConfig?.eventChanceMultiplier ?? 1.0;
    const explorationChance = 0.10 * chanceMultiplier;

    // 探索时概率触发随机事件
    if (Math.random() > explorationChance) return null;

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
    const now = Date.now();
    for (const active of this.activeEffects) {
      if (active.effect.type === 'resource_multiplier' && now < active.expiresAt) {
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
    const now = Date.now();
    for (const active of this.activeEffects) {
      if (active.effect.type === 'buff' && active.effect.target === 'enhance_success_rate' && now < active.expiresAt) {
        bonus += active.effect.value ?? 0;
      }
    }
    return bonus;
  }

  /**
   * 获取指定Buff类型的加成值
   */
  getBuffValue(buffTarget: string): number {
    let total = 0;
    const now = Date.now();
    for (const active of this.activeEffects) {
      if (active.effect.type === 'buff' && active.effect.target === buffTarget && now < active.expiresAt) {
        total += active.effect.value ?? 0;
      }
    }
    return total;
  }

  /**
   * 检查是否有指定的解锁效果
   */
  hasUnlockEffect(target: string): boolean {
    const now = Date.now();
    return this.activeEffects.some(
      e => e.effect.type === 'unlock_planet' && e.effect.target === target && now < e.expiresAt
    );
  }

  /**
   * 获取主动事件的道具需求信息
   */
  getActiveEventRequirements(): Array<{
    eventId: string;
    eventName: string;
    description: string;
    requiredItem: string;
    requiredItemCount: number;
    hasItem: boolean;
    currentCount: number;
    status: EventStatus;
    cooldownRemaining: number;
  }> {
    const now = Date.now();
    return Array.from(this.gameEvents.values())
      .filter(e => e.type === 'active')
      .map(e => {
        const itemId = e.requiredItem ?? '';
        const count = e.requiredItemCount ?? 1;
        const currentCount = this.state.inventory.items[itemId]?.quantity ?? 0;
        let cooldownRemaining = 0;
        if (e.cooldown && e.lastTriggeredAt) {
          const elapsed = now - e.lastTriggeredAt;
          if (elapsed < e.cooldown) {
            cooldownRemaining = e.cooldown - elapsed;
          }
        }
        return {
          eventId: e.id,
          eventName: e.name,
          description: e.description,
          requiredItem: itemId,
          requiredItemCount: count,
          hasItem: currentCount >= count,
          currentCount,
          status: e.status,
          cooldownRemaining,
        };
      });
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
    return this.activeEffects
      .filter(active => now < active.expiresAt)
      .map(active => {
        const event = this.gameEvents.get(active.eventId);
        return {
          eventId: active.eventId,
          eventName: event?.name ?? '未知事件',
          effect: active.effect,
          remainingTime: Math.max(0, active.expiresAt - now),
        };
      });
  }

  /**
   * 获取随机事件列表（用于UI展示）
   */
  getRandomEvents(): Array<GameEvent & { cooldownRemaining: number }> {
    const now = Date.now();
    return Array.from(this.gameEvents.values())
      .filter(e => e.type === 'random')
      .map(e => {
        let cooldownRemaining = 0;
        if (e.cooldown && e.lastTriggeredAt) {
          const elapsed = now - e.lastTriggeredAt;
          if (elapsed < e.cooldown) {
            cooldownRemaining = e.cooldown - elapsed;
          }
        }
        return { ...e, cooldownRemaining };
      });
  }

  // ==================== 存档持久化 ====================

  beforeSave(): void {
    if (!this._dirty) return;

    // 序列化事件状态
    const eventSnapshots: EventSnapshot[] = [];
    for (const [id, event] of this.gameEvents) {
      eventSnapshots.push({
        id,
        status: event.status,
        startedAt: event.startedAt,
        expiresAt: event.expiresAt,
        completedAt: event.completedAt,
        lastTriggeredAt: event.lastTriggeredAt,
        triggerCount: event.triggerCount,
        triggerCurrentCount: event.triggerCondition?.currentCount,
      });
    }

    // 序列化活跃效果
    const effectSnapshots: ActiveEffectSnapshot[] = this.activeEffects.map(e => ({
      eventId: e.eventId,
      effectType: e.effect.type,
      effectTarget: e.effect.target,
      expiresAt: e.expiresAt,
      startedAt: e.startedAt,
    }));

    // 写入 state 的持久化字段
    (this.state as any)._events = {
      eventSnapshots,
      effectSnapshots,
      progress: { ...this.progress },
      lastRandomCheckAt: this.lastRandomCheckAt,
    };

    this._dirty = false;
  }

  afterLoad(): void {
    const saved = (this.state as any)._events;
    if (!saved) return;

    // 恢复事件状态
    if (saved.eventSnapshots) {
      for (const snap of saved.eventSnapshots as EventSnapshot[]) {
        const event = this.gameEvents.get(snap.id);
        if (event) {
          event.status = snap.status;
          event.startedAt = snap.startedAt;
          event.expiresAt = snap.expiresAt;
          event.completedAt = snap.completedAt;
          event.lastTriggeredAt = snap.lastTriggeredAt;
          event.triggerCount = snap.triggerCount;
          if (event.triggerCondition && snap.triggerCurrentCount !== undefined) {
            event.triggerCondition.currentCount = snap.triggerCurrentCount;
          }
        }
      }
    }

    // 恢复进度追踪
    if (saved.progress) {
      this.progress = saved.progress;
    }

    // 恢复随机事件检查时间
    if (saved.lastRandomCheckAt) {
      this.lastRandomCheckAt = saved.lastRandomCheckAt;
    }

    // 重建活跃效果（从事件状态推导）
    if (saved.effectSnapshots && saved.eventSnapshots) {
      const now = Date.now();
      this.activeEffects = [];
      for (const snap of saved.effectSnapshots as ActiveEffectSnapshot[]) {
        if (now >= snap.expiresAt) continue; // 已过期的不恢复
        const event = this.gameEvents.get(snap.eventId);
        if (!event || event.status !== 'active') continue;
        const effect = event.effects.find(
          e => e.type === snap.effectType && e.target === snap.effectTarget
        );
        if (effect) {
          this.activeEffects.push({
            eventId: snap.eventId,
            effect,
            expiresAt: snap.expiresAt,
            startedAt: snap.startedAt,
          });
        }
      }
    }

    this._dirty = false;
  }

  reset(): void {
    this.gameEvents.clear();
    this.activeEffects = [];
    this.progress = {};
    this.lastRandomCheckAt = Date.now();
    this._dirty = false;

    // 重新初始化预定义事件
    for (const event of PREDEFINED_EVENTS) {
      this.gameEvents.set(event.id, { ...event, triggerCount: 0 });
    }
  }
}

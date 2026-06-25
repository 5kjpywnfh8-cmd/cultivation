/**
 * 星渊仙途 - 交易系统
 *
 * 职责：
 * - 交易NPC生成（随机星球10%概率）
 * - 交易物品池（6类物品）
 * - 交易货币（星币/灵石/道韵/以物易物）
 * - 收集图鉴（10/30/50种称号）
 * - 50次保底机制
 *
 * 设计参考：15-商店与交易系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 交易NPC */
export interface TradeNpc {
  id: string;
  name: string;
  type: 'merchant' | 'blackmarket' | 'collector' | 'wanderer';
  planetId: string;
  discoveredAt: number;
  expiresAt: number;
  inventory: TradeItem[];
  refreshCount: number;
}

/** 交易物品 */
export interface TradeItem {
  id: string;
  name: string;
  type: 'resource' | 'equipment' | 'skill_fragment' | 'special';
  giveItem: string;
  giveAmount: number;
  wantItem: string;
  wantAmount: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
}

/** 交易记录 */
export interface TradeRecord {
  npcId: string;
  itemId: string;
  timestamp: number;
  giveItem: string;
  giveAmount: number;
  wantItem: string;
  wantAmount: number;
}

/** NPC名称池 */
const NPC_NAMES: Record<string, string[]> = {
  merchant: ['行商张三', '货郎李四', '贸易商王五', '行脚商赵六'],
  blackmarket: ['暗影商人', '黑市老鬼', '地下交易者', '神秘商人'],
  collector: ['收藏家', '鉴宝师', '寻宝人', '古董商'],
  wanderer: ['流浪商人', '云游道人', '星际旅者', '时空商人'],
};

/** 交易物品池 */
const TRADE_ITEM_POOLS: Record<string, TradeItem[]> = {
  resource: [
    { id: 'trade_iron', name: '精炼铁矿', type: 'resource', giveItem: 'refined_iron', giveAmount: 10, wantItem: 'iron_ore', wantAmount: 50, rarity: 'common' },
    { id: 'trade_crystal', name: '天晶碎片', type: 'resource', giveItem: 'sky_crystal', giveAmount: 5, wantItem: 'star_dust', wantAmount: 30, rarity: 'uncommon' },
    { id: 'trade_soul', name: '魂石精华', type: 'resource', giveItem: 'soul_stone', giveAmount: 3, wantItem: 'spirit_liquid', wantAmount: 20, rarity: 'rare' },
  ],
  equipment: [
    { id: 'trade_weapon', name: '神秘武器', type: 'equipment', giveItem: 'random_weapon', giveAmount: 1, wantItem: 'starCoins', wantAmount: 50000, rarity: 'uncommon' },
    { id: 'trade_armor', name: '神秘防具', type: 'equipment', giveItem: 'random_armor', giveAmount: 1, wantItem: 'starCoins', wantAmount: 80000, rarity: 'rare' },
  ],
  skill_fragment: [
    { id: 'trade_fragment1', name: '功法残页·上', type: 'skill_fragment', giveItem: 'skill_fragment', giveAmount: 3, wantItem: 'daoYun', wantAmount: 1, rarity: 'uncommon' },
    { id: 'trade_fragment2', name: '功法残页·中', type: 'skill_fragment', giveItem: 'skill_fragment', giveAmount: 5, wantItem: 'daoYun', wantAmount: 2, rarity: 'rare' },
  ],
  special: [
    { id: 'trade_enhance_stone', name: '强化保护符', type: 'special', giveItem: 'protection_charm', giveAmount: 1, wantItem: 'spiritStones', wantAmount: 100, rarity: 'rare' },
    { id: 'trade_evolution', name: '进化精华', type: 'special', giveItem: 'evolution_essence', giveAmount: 2, wantItem: 'spiritStones', wantAmount: 200, rarity: 'epic' },
  ],
};

export class TradeSystem implements GameSystem {
  readonly name = 'Trade';

  private state: PlayerState;
  private events: EventBus;

  /** 已发现的交易NPC */
  private npcs: TradeNpc[] = [];

  /** 交易记录 */
  private tradeHistory: TradeRecord[] = [];

  /** 保底计数器 */
  private pityCounter: number = 0;
  private readonly PITY_THRESHOLD = 50;

  /** 收集图鉴 */
  private collectedItems: Set<string> = new Set();

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {
    const now = Date.now();

    // 清理过期NPC
    this.npcs = this.npcs.filter(npc => now < npc.expiresAt);
  }

  /**
   * 尝试在随机星球上生成交易NPC（10%概率）
   */
  trySpawnNpc(planetId: string): TradeNpc | null {
    if (Math.random() > 0.10) return null;

    const now = Date.now();
    const types: TradeNpc['type'][] = ['merchant', 'blackmarket', 'collector', 'wanderer'];
    const type = types[Math.floor(Math.random() * types.length)]!;
    const names = NPC_NAMES[type]!;
    const name = names[Math.floor(Math.random() * names.length)]!;

    // 生成NPC物品（3-6件）
    const itemCount = 3 + Math.floor(Math.random() * 4);
    const inventory = this.generateInventory(type, itemCount);

    const npc: TradeNpc = {
      id: `npc_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      type,
      planetId,
      discoveredAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000, // 24小时后过期
      inventory,
      refreshCount: 0,
    };

    this.npcs.push(npc);
    this.events.emit('trade:npcDiscovered', { npcId: npc.id, name: npc.name, planetId });

    return npc;
  }

  /**
   * 生成NPC物品池
   */
  private generateInventory(type: TradeNpc['type'], count: number): TradeItem[] {
    const pools: TradeItem[] = [];

    // 根据NPC类型选择物品池
    switch (type) {
      case 'merchant':
        pools.push(...TRADE_ITEM_POOLS.resource!);
        break;
      case 'blackmarket':
        pools.push(...TRADE_ITEM_POOLS.equipment!, ...TRADE_ITEM_POOLS.special!);
        break;
      case 'collector':
        pools.push(...TRADE_ITEM_POOLS.skill_fragment!, ...TRADE_ITEM_POOLS.special!);
        break;
      case 'wanderer':
        // 流浪商人有所有类型的物品
        pools.push(...Object.values(TRADE_ITEM_POOLS).flat());
        break;
    }

    // 随机选择物品
    const shuffled = [...pools].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  /**
   * 执行交易
   */
  executeTrade(npcId: string, itemId: string): { success: boolean; message: string } {
    const npc = this.npcs.find(n => n.id === npcId);
    if (!npc) return { success: false, message: 'NPC不存在或已离开' };

    const item = npc.inventory.find(i => i.id === itemId);
    if (!item) return { success: false, message: '物品不存在' };

    // 检查玩家是否有所需物品
    const haveItem = this.state.inventory.items[item.wantItem];
    if (!haveItem || haveItem.quantity < item.wantAmount) {
      return { success: false, message: `需要 ${item.wantItem} x${item.wantAmount}` };
    }

    // 扣除所需物品
    haveItem.quantity -= item.wantAmount;

    // 给予交易物品
    this.addToInventory(item.giveItem, item.giveAmount);

    // 记录交易
    const record: TradeRecord = {
      npcId,
      itemId,
      timestamp: Date.now(),
      giveItem: item.giveItem,
      giveAmount: item.giveAmount,
      wantItem: item.wantItem,
      wantAmount: item.wantAmount,
    };
    this.tradeHistory.push(record);

    // 更新收集图鉴
    this.collectedItems.add(item.giveItem);

    // 更新保底计数器
    this.pityCounter++;
    if (this.pityCounter >= this.PITY_THRESHOLD) {
      // 保底触发：给予稀有物品
      this.triggerPityReward();
      this.pityCounter = 0;
    }

    // 从NPC库存中移除已交易物品
    npc.inventory = npc.inventory.filter(i => i.id !== itemId);

    this.events.emit('trade:completed', {
      npcId,
      itemId,
      itemName: item.name,
      giveItem: item.giveItem,
      giveAmount: item.giveAmount,
    });

    return { success: true, message: `交易成功：获得 ${item.name} x${item.giveAmount}` };
  }

  /**
   * 保底奖励
   */
  private triggerPityReward(): void {
    // 给予一个传奇物品
    const legendaryItems = [
      { id: 'pity_evolution', name: '进化精华', amount: 5 },
      { id: 'pity_protection', name: '强化保护符', amount: 3 },
      { id: 'pity_daoYun', name: '道韵', amount: 2 },
    ];

    const reward = legendaryItems[Math.floor(Math.random() * legendaryItems.length)]!;
    this.addToInventory(reward.id, reward.amount);

    this.events.emit('trade:pityReward', {
      itemId: reward.id,
      itemName: reward.name,
      amount: reward.amount,
    });
  }

  /**
   * 刷新NPC物品（消耗灵石）
   */
  refreshNpcInventory(npcId: string): { success: boolean; message: string } {
    const npc = this.npcs.find(n => n.id === npcId);
    if (!npc) return { success: false, message: 'NPC不存在或已离开' };

    // 消耗灵石（每次递增）
    const cost = 50 + npc.refreshCount * 20;
    if (this.state.currency.spiritStones < cost) {
      return { success: false, message: `灵石不足，需要 ${cost} 灵石` };
    }

    this.state.currency.spiritStones -= cost;
    npc.refreshCount++;

    // 重新生成物品
    const itemCount = 3 + Math.floor(Math.random() * 4);
    npc.inventory = this.generateInventory(npc.type, itemCount);

    this.events.emit('trade:refreshed', { npcId, cost });

    return { success: true, message: `刷新成功，消耗 ${cost} 灵石` };
  }

  /**
   * 获取所有活跃NPC
   */
  getActiveNpcs(): TradeNpc[] {
    return [...this.npcs];
  }

  /**
   * 获取指定星球的NPC
   */
  getNpcsOnPlanet(planetId: string): TradeNpc[] {
    return this.npcs.filter(n => n.planetId === planetId);
  }

  /**
   * 获取交易历史
   */
  getTradeHistory(): TradeRecord[] {
    return [...this.tradeHistory];
  }

  /**
   * 获取收集图鉴统计
   */
  getCollectionStats(): { total: number; items: string[] } {
    return {
      total: this.collectedItems.size,
      items: Array.from(this.collectedItems),
    };
  }

  /**
   * 获取保底计数
   */
  getPityInfo(): { current: number; threshold: number } {
    return {
      current: this.pityCounter,
      threshold: this.PITY_THRESHOLD,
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
        type: 'resource',
        quantity: amount,
        maxStack: 0, // 0 = 无上限
      };
    }
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    this.npcs = [];
    this.tradeHistory = [];
    this.pityCounter = 0;
    this.collectedItems.clear();
  }
}

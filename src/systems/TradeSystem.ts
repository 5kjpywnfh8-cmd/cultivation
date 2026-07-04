/**
 * 星渊仙途 - 交易系统
 *
 * 职责：
 * - 交易NPC生成：星际商人(10%)/拾荒者(30%)/灵石阁分店(常驻)/神秘商人(特殊事件)
 * - 随机星球交易NPC：发现随机星球时10%概率生成星际商人，30%概率生成拾荒者
 * - 交易物品池（6类物品：资源/装备/功法残页/特殊/稀有材料/以物易物）
 * - 交易货币（星币/灵石/道韵/以物易物）
 * - 货币兑换（星币⇄灵石⇄道韵，按比例互换，星币→灵石每日限5次）
 * - 物品出售（背包物品→货币，按品质30-50%回收）
 * - 收集图鉴（10/30/50种称号，提供折扣和稀有加成）
 * - 50次保底机制（阶梯奖励，3级递增）
 *
 * 设计参考：15-商店与交易系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, EquipmentSlot } from '../core/GameState';
import type { EquipmentSystem } from './EquipmentSystem';

// ==================== 类型定义 ====================

/** 货币类型 */
export type CurrencyType = 'starCoins' | 'spiritStones' | 'daoYun';

/** 交易NPC类型 */
export type TradeNpcType = 'starMerchant' | 'scavenger' | 'spiritPavilion' | 'mysticMerchant';

/** 交易NPC */
export interface TradeNpc {
  id: string;
  name: string;
  type: TradeNpcType;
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
  type: 'resource' | 'equipment' | 'skill_fragment' | 'special' | 'rare_material';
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

/** 出售记录 */
export interface SellRecord {
  itemId: string;
  quantity: number;
  currency: CurrencyType;
  amount: number;
  timestamp: number;
}

/** 兑换记录 */
export interface ExchangeRecord {
  fromCurrency: CurrencyType;
  toCurrency: CurrencyType;
  fromAmount: number;
  toAmount: number;
  timestamp: number;
}

/** 收集称号 */
export interface CollectionTitle {
  id: string;
  name: string;
  description: string;
  threshold: number;
  bonus: Record<string, number>;
  unlocked: boolean;
}

/** 保底奖励等级 */
interface PityReward {
  id: string;
  name: string;
  amount: number;
  rarity: 'epic' | 'legendary';
}

/** 物品出售定价（基于品质的回收比例） */
interface SellPriceConfig {
  currency: CurrencyType;
  basePrice: number;
  sellRatio: number; // 30%-50%
}

// ==================== 配置常量 ====================

/** 货币显示名称 */
export const CURRENCY_NAMES: Record<CurrencyType, string> = {
  starCoins: '星币',
  spiritStones: '灵石',
  daoYun: '道韵',
};

/**
 * 货币兑换汇率（正向：from → to）
 *
 * 设计参考：15-商店与交易系统.md
 * - 星币 → 灵石：100,000 : 1
 * - 灵石 → 道韵：30 : 1（灵石阁道韵碎片8灵石，转化率约30:1含加工）
 * - 星币 → 道韵：通过灵石中转，不直接兑换
 */
export const EXCHANGE_RATES: Record<string, { from: CurrencyType; to: CurrencyType; rate: number; minAmount: number }> = {
  starCoins_to_spiritStones: { from: 'starCoins', to: 'spiritStones', rate: 100000, minAmount: 100000 },
  spiritStones_to_daoYun:    { from: 'spiritStones', to: 'daoYun',    rate: 30,      minAmount: 30 },
  // 反向兑换（亏本回收）
  spiritStones_to_starCoins: { from: 'spiritStones', to: 'starCoins', rate: 50000,   minAmount: 1 },
  daoYun_to_spiritStones:    { from: 'daoYun',       to: 'spiritStones', rate: 15,   minAmount: 1 },
};

/**
 * 物品出售定价表
 *
 * 设计参考：15-商店与交易系统.md 第五章 出售系统
 * - 基础资源：商店价的30%
 * - 中级资源：商店价的40%
 * - 稀有资源：商店价的50%
 * - 装备：按品质定价
 */
const SELL_PRICE_TABLE: Record<string, SellPriceConfig> = {
  // 基础资源（30%回收）
  iron_ore:      { currency: 'starCoins', basePrice: 10,   sellRatio: 0.30 },
  copper_ore:    { currency: 'starCoins', basePrice: 15,   sellRatio: 0.30 },
  star_dust:     { currency: 'starCoins', basePrice: 30,   sellRatio: 0.30 },
  wood_crystal:  { currency: 'starCoins', basePrice: 80,   sellRatio: 0.30 },
  spirit_liquid: { currency: 'starCoins', basePrice: 80,   sellRatio: 0.30 },
  // 中级资源（40%回收）
  spore:         { currency: 'starCoins', basePrice: 120,  sellRatio: 0.40 },
  life_dew:      { currency: 'starCoins', basePrice: 150,  sellRatio: 0.40 },
  soul_stone:    { currency: 'starCoins', basePrice: 500,  sellRatio: 0.40 },
  dark_moss:     { currency: 'starCoins', basePrice: 400,  sellRatio: 0.40 },
  // 稀有资源（50%回收）
  sky_crystal:   { currency: 'starCoins', basePrice: 1500, sellRatio: 0.50 },
  thunder_marrow:{ currency: 'starCoins', basePrice: 2500, sellRatio: 0.50 },
  ghost_fire:    { currency: 'spiritStones', basePrice: 3,   sellRatio: 0.50 },
  arc_stone:     { currency: 'spiritStones', basePrice: 4,   sellRatio: 0.50 },
  void_vine:     { currency: 'spiritStones', basePrice: 3,   sellRatio: 0.50 },
  // 顶级资源（50%回收，灵石/道韵）
  chaos_stone:   { currency: 'starCoins',    basePrice: 5000,  sellRatio: 0.50 },
  dao_fragment:  { currency: 'spiritStones', basePrice: 8,     sellRatio: 0.50 },
  chaos_origin:  { currency: 'daoYun',       basePrice: 5,     sellRatio: 0.50 },
  // 精炼/特殊材料
  refined_iron:  { currency: 'starCoins', basePrice: 100,  sellRatio: 0.40 },
  refined_copper:{ currency: 'starCoins', basePrice: 100,  sellRatio: 0.40 },
  // 功法残页
  skill_fragment:{ currency: 'daoYun',   basePrice: 1,    sellRatio: 0.30 },
  // 特殊物品
  protection_charm:    { currency: 'spiritStones', basePrice: 100, sellRatio: 0.40 },
  evolution_essence:   { currency: 'spiritStones', basePrice: 200, sellRatio: 0.40 },
  spirit_stone_essence:{ currency: 'spiritStones', basePrice: 150, sellRatio: 0.40 },
  soul_crystal:        { currency: 'spiritStones', basePrice: 250, sellRatio: 0.50 },
};

/** 装备出售基础价格（按品质） */
const EQUIPMENT_SELL_PRICES: Record<string, { currency: CurrencyType; basePrice: number }> = {
  common:    { currency: 'starCoins', basePrice: 100 },
  fine:      { currency: 'starCoins', basePrice: 500 },
  rare:      { currency: 'starCoins', basePrice: 2000 },
  epic:      { currency: 'starCoins', basePrice: 8000 },
  legendary: { currency: 'starCoins', basePrice: 50000 },
  mythic:    { currency: 'spiritStones', basePrice: 10 },
  primordial:{ currency: 'spiritStones', basePrice: 30 },
  ancient:   { currency: 'daoYun',       basePrice: 5 },
  infinite:  { currency: 'daoYun',       basePrice: 15 },
};

/** NPC名称池 */
const NPC_NAMES: Record<TradeNpcType, string[]> = {
  starMerchant: ['星际商人', '星河货商', '寰宇商贾', '星辰行商', '星际贸易使', '银河商团'],
  scavenger: ['拾荒者', '废土猎人', '残骸拾取者', '星际流浪汉', '破铜烂铁商', '废墟探索者'],
  spiritPavilion: ['灵石阁掌柜', '灵石阁管事', '灵石阁分店', '灵石阁执事', '灵石阁使者'],
  mysticMerchant: ['神秘商人', '虚空旅者', '时空贩子', '天外来客', '命运商人', '混沌商人'],
};

/** 核心星球列表（灵石阁分店常驻） */
const CORE_PLANETS: string[] = ['origin', 'xuantie', 'lingzhi', 'youming', 'tianjing'];

/** 灵石阁分店固定库存大小 */
const PAVILION_INVENTORY_SIZE = 6;

/** 灵石阁分店永不刷新类型（没有过期时间） */
const PAVILION_EXPIRES_AT = 0;

/** 交易物品池 - 资源类 */
const RESOURCE_POOL: TradeItem[] = [
  { id: 'trade_iron', name: '精炼铁矿', type: 'resource', giveItem: 'refined_iron', giveAmount: 10, wantItem: 'iron_ore', wantAmount: 50, rarity: 'common' },
  { id: 'trade_copper', name: '精炼铜矿', type: 'resource', giveItem: 'refined_copper', giveAmount: 8, wantItem: 'copper_ore', wantAmount: 40, rarity: 'common' },
  { id: 'trade_stardust', name: '浓缩星尘', type: 'resource', giveItem: 'star_dust', giveAmount: 15, wantItem: 'iron_ore', wantAmount: 60, rarity: 'common' },
  { id: 'trade_crystal', name: '天晶碎片', type: 'resource', giveItem: 'sky_crystal', giveAmount: 5, wantItem: 'star_dust', wantAmount: 30, rarity: 'uncommon' },
  { id: 'trade_soul', name: '魂石精华', type: 'resource', giveItem: 'soul_stone', giveAmount: 3, wantItem: 'spirit_liquid', wantAmount: 20, rarity: 'rare' },
  { id: 'trade_spore', name: '珍稀孢子', type: 'resource', giveItem: 'spore', giveAmount: 8, wantItem: 'wood_crystal', wantAmount: 25, rarity: 'uncommon' },
  { id: 'trade_lifedew', name: '生命露水', type: 'resource', giveItem: 'life_dew', giveAmount: 5, wantItem: 'spirit_liquid', wantAmount: 30, rarity: 'uncommon' },
  { id: 'trade_darkmoss', name: '暗苔精华', type: 'resource', giveItem: 'dark_moss', giveAmount: 6, wantItem: 'soul_stone', wantAmount: 15, rarity: 'rare' },
  { id: 'trade_thunder', name: '雷髓结晶', type: 'resource', giveItem: 'thunder_marrow', giveAmount: 3, wantItem: 'sky_crystal', wantAmount: 20, rarity: 'rare' },
  { id: 'trade_chaos', name: '混沌碎石', type: 'resource', giveItem: 'chaos_stone', giveAmount: 2, wantItem: 'spiritStones', wantAmount: 50, rarity: 'epic' },
];

/** 交易物品池 - 装备类 */
const EQUIPMENT_POOL: TradeItem[] = [
  { id: 'trade_weapon', name: '神秘武器', type: 'equipment', giveItem: 'random_weapon', giveAmount: 1, wantItem: 'starCoins', wantAmount: 50000, rarity: 'uncommon' },
  { id: 'trade_armor', name: '神秘防具', type: 'equipment', giveItem: 'random_armor', giveAmount: 1, wantItem: 'starCoins', wantAmount: 80000, rarity: 'rare' },
  { id: 'trade_talisman', name: '神秘法宝', type: 'equipment', giveItem: 'random_talisman', giveAmount: 1, wantItem: 'starCoins', wantAmount: 120000, rarity: 'epic' },
];

/** 交易物品池 - 功法残页类 */
const SKILL_FRAGMENT_POOL: TradeItem[] = [
  { id: 'trade_fragment1', name: '功法残页·上', type: 'skill_fragment', giveItem: 'skill_fragment', giveAmount: 3, wantItem: 'daoYun', wantAmount: 1, rarity: 'uncommon' },
  { id: 'trade_fragment2', name: '功法残页·中', type: 'skill_fragment', giveItem: 'skill_fragment', giveAmount: 5, wantItem: 'daoYun', wantAmount: 2, rarity: 'rare' },
  { id: 'trade_fragment3', name: '功法残页·下', type: 'skill_fragment', giveItem: 'skill_fragment', giveAmount: 8, wantItem: 'daoYun', wantAmount: 3, rarity: 'epic' },
];

/** 交易物品池 - 特殊类 */
const SPECIAL_POOL: TradeItem[] = [
  { id: 'trade_enhance_stone', name: '强化保护符', type: 'special', giveItem: 'protection_charm', giveAmount: 1, wantItem: 'spiritStones', wantAmount: 100, rarity: 'rare' },
  { id: 'trade_evolution', name: '进化精华', type: 'special', giveItem: 'evolution_essence', giveAmount: 2, wantItem: 'spiritStones', wantAmount: 200, rarity: 'epic' },
  { id: 'trade_refining', name: '灵石精华', type: 'special', giveItem: 'spirit_stone_essence', giveAmount: 3, wantItem: 'spiritStones', wantAmount: 150, rarity: 'rare' },
  { id: 'trade_soulcrystal', name: '灵魂结晶', type: 'special', giveItem: 'soul_crystal', giveAmount: 2, wantItem: 'spiritStones', wantAmount: 250, rarity: 'epic' },
];

/** 交易物品池 - 稀有材料类 */
const RARE_MATERIAL_POOL: TradeItem[] = [
  { id: 'trade_ghostfire', name: '幽冥火种', type: 'rare_material', giveItem: 'ghost_fire', giveAmount: 3, wantItem: 'spiritStones', wantAmount: 80, rarity: 'rare' },
  { id: 'trade_arcstone', name: '电弧石', type: 'rare_material', giveItem: 'arc_stone', giveAmount: 3, wantItem: 'spiritStones', wantAmount: 120, rarity: 'rare' },
  { id: 'trade_voidvine', name: '虚空藤蔓', type: 'rare_material', giveItem: 'void_vine', giveAmount: 5, wantItem: 'spiritStones', wantAmount: 100, rarity: 'rare' },
  { id: 'trade_daofragment', name: '道韵碎片', type: 'rare_material', giveItem: 'dao_fragment', giveAmount: 1, wantItem: 'spiritStones', wantAmount: 300, rarity: 'epic' },
  { id: 'trade_chaosorigin', name: '混沌本源', type: 'rare_material', giveItem: 'chaos_origin', giveAmount: 1, wantItem: 'daoYun', wantAmount: 5, rarity: 'legendary' },
];

/** 收集称号配置 */
const COLLECTION_TITLES: CollectionTitle[] = [
  {
    id: 'trade_collector_10',
    name: '交易学徒',
    description: '收集10种交易物品',
    threshold: 10,
    bonus: { tradeDiscount: 0.05 },
    unlocked: false,
  },
  {
    id: 'trade_collector_30',
    name: '交易行家',
    description: '收集30种交易物品',
    threshold: 30,
    bonus: { tradeDiscount: 0.10, rareChance: 0.05 },
    unlocked: false,
  },
  {
    id: 'trade_collector_50',
    name: '交易大师',
    description: '收集50种交易物品',
    threshold: 50,
    bonus: { tradeDiscount: 0.15, rareChance: 0.10, pityBonus: 5 },
    unlocked: false,
  },
];

/** 保底奖励池（按等级递增） */
const PITY_REWARDS: PityReward[][] = [
  // 第1次保底（50次）
  [
    { id: 'pity_evolution_1', name: '进化精华', amount: 3, rarity: 'epic' },
    { id: 'pity_protection_1', name: '强化保护符', amount: 2, rarity: 'epic' },
    { id: 'pity_daoYun_1', name: '道韵', amount: 1, rarity: 'epic' },
  ],
  // 第2次保底（100次）
  [
    { id: 'pity_evolution_2', name: '进化精华', amount: 5, rarity: 'legendary' },
    { id: 'pity_protection_2', name: '强化保护符', amount: 4, rarity: 'legendary' },
    { id: 'pity_daoYun_2', name: '道韵', amount: 3, rarity: 'legendary' },
    { id: 'pity_chaos_2', name: '混沌本源', amount: 1, rarity: 'legendary' },
  ],
  // 第3次及以上保底（150+次）
  [
    { id: 'pity_evolution_3', name: '进化精华', amount: 8, rarity: 'legendary' },
    { id: 'pity_protection_3', name: '强化保护符', amount: 6, rarity: 'legendary' },
    { id: 'pity_daoYun_3', name: '道韵', amount: 5, rarity: 'legendary' },
    { id: 'pity_chaos_3', name: '混沌本源', amount: 2, rarity: 'legendary' },
    { id: 'pity_soulcrystal_3', name: '灵魂结晶', amount: 3, rarity: 'legendary' },
  ],
];

// ==================== 系统实现 ====================

export class TradeSystem implements GameSystem {
  readonly name = 'Trade';

  private state: PlayerState;
  private events: EventBus;
  private equipmentSystem: EquipmentSystem | null = null;

  /** 已发现的交易NPC */
  private npcs: TradeNpc[] = [];

  /** 交易记录 */
  private tradeHistory: TradeRecord[] = [];

  /** 保底计数器 */
  private pityCounter: number = 0;
  private readonly PITY_THRESHOLD = 50;
  /** 保底触发次数（用于递增奖励） */
  private pityTriggerCount: number = 0;

  /** 收集图鉴（已收集的物品ID） */
  private collectedItems: Set<string> = new Set();

  /** 收集称号 */
  private collectionTitles: CollectionTitle[] = COLLECTION_TITLES.map(t => ({ ...t }));

  /** 交易折扣（由称号提供） */
  private tradeDiscount: number = 0;

  /** 稀有物品出现加成（由称号提供） */
  private rareChanceBonus: number = 0;

  /** 出售记录 */
  private sellHistory: SellRecord[] = [];

  /** 兑换记录 */
  private exchangeHistory: ExchangeRecord[] = [];

  /** 每日星币兑换灵石次数（每日限5次） */
  private dailyStarCoinExchangeCount: number = 0;

  /** 上次重置兑换次数的日期 */
  private lastExchangeResetDate: string = '';

  constructor(state: PlayerState, events: EventBus, equipmentSystem?: EquipmentSystem) {
    this.state = state;
    this.events = events;
    this.equipmentSystem = equipmentSystem ?? null;

    // 监听随机星球发现事件，自动尝试生成交易NPC（10%概率星际商人，30%概率拾荒者）
    this.events.on('planet:discovered', (data: unknown) => {
      const d = data as { planetId?: string };
      if (d.planetId) {
        this.trySpawnNpc(d.planetId);
      }
    });
  }

  update(_dt: number): void {
    const now = Date.now();

    // 清理过期NPC（灵石阁分店不过期：expiresAt=0 表示永久）
    const beforeCount = this.npcs.length;
    this.npcs = this.npcs.filter(npc => npc.expiresAt === 0 || now < npc.expiresAt);

    // 如果有NPC过期，发出事件
    if (this.npcs.length < beforeCount) {
      this.events.emit('trade:npcExpired', { expiredCount: beforeCount - this.npcs.length });
    }

    // 确保核心星球灵石阁分店常驻
    this.ensurePavilionBranches();

    // 每日重置兑换次数
    this.checkDailyExchangeReset();
  }

  // ==================== NPC生成 ====================

  /**
   * 尝试在随机星球上生成交易NPC
   *
   * 概率说明：
   * - 星际商人：10%概率，稀有材料
   * - 拾荒者：30%概率，旧装备/配方
   * - 每个星球同时最多1个随机NPC（灵石阁分店除外）
   * - NPC存在24小时
   */
  trySpawnNpc(planetId: string): TradeNpc[] {
    const spawned: TradeNpc[] = [];
    const now = Date.now();

    // 检查该星球是否已有随机NPC（灵石阁分店不计入）
    const hasRandomNpc = this.npcs.some(
      n => n.planetId === planetId && n.type !== 'spiritPavilion',
    );

    if (!hasRandomNpc) {
      // 30%概率生成拾荒者
      if (Math.random() < 0.30) {
        const npc = this.createNpc('scavenger', planetId, now);
        this.npcs.push(npc);
        spawned.push(npc);
        this.events.emit('trade:npcDiscovered', { npcId: npc.id, name: npc.name, planetId, type: npc.type });
      }

      // 10%概率生成星际商人（与拾荒者独立判定）
      if (Math.random() < 0.10) {
        const npc = this.createNpc('starMerchant', planetId, now);
        this.npcs.push(npc);
        spawned.push(npc);
        this.events.emit('trade:npcDiscovered', { npcId: npc.id, name: npc.name, planetId, type: npc.type });
      }
    }

    return spawned;
  }

  /**
   * 确保核心星球上有灵石阁分店（常驻）
   *
   * 核心星球：origin, xuantie, lingzhi, youming, tianjing
   * 灵石阁分店不过期，固定商品，不可刷新
   */
  ensurePavilionBranches(): void {
    const now = Date.now();
    for (const planetId of CORE_PLANETS) {
      const existing = this.npcs.find(
        n => n.planetId === planetId && n.type === 'spiritPavilion',
      );
      if (!existing) {
        const npc = this.createNpc('spiritPavilion', planetId, now);
        this.npcs.push(npc);
        this.events.emit('trade:npcDiscovered', { npcId: npc.id, name: npc.name, planetId, type: npc.type });
      }
    }
  }

  /**
   * 生成神秘商人（特殊事件触发）
   *
   * 神秘商人出现后持续2小时，售卖传说物品
   * @param planetId 出现星球（可选，不传则随机选一个已解锁星球）
   */
  spawnMysticTrader(planetId?: string): TradeNpc | null {
    const now = Date.now();

    // 查找可用星球（没有神秘商人的星球）
    const targetPlanet = planetId ?? this.getRandomUnlockedPlanet();
    if (!targetPlanet) return null;

    // 每个星球同时最多1个神秘商人
    const existing = this.npcs.find(
      n => n.planetId === targetPlanet && n.type === 'mysticMerchant',
    );
    if (existing) return null;

    const npc = this.createNpc('mysticMerchant', targetPlanet, now);
    // 神秘商人持续2小时
    npc.expiresAt = now + 2 * 60 * 60 * 1000;

    this.npcs.push(npc);
    this.events.emit('trade:npcDiscovered', { npcId: npc.id, name: npc.name, planetId: targetPlanet, type: npc.type });
    this.events.emit('trade:mysticTraderAppeared', { npcId: npc.id, name: npc.name, planetId: targetPlanet });

    return npc;
  }

  /**
   * 获取随机已解锁星球
   */
  private getRandomUnlockedPlanet(): string | null {
    const allPlanets = ['origin', 'xuantie', 'lingzhi', 'youming', 'tianjing', 'huoshan', 'bingfeng', 'hundun', 'fukong', 'shenyuan'] as const;
    const unlocked = allPlanets.filter(id => {
      const planet = this.state.planets[id];
      return planet?.unlocked;
    });
    if (unlocked.length === 0) return null;
    return unlocked[Math.floor(Math.random() * unlocked.length)]!;
  }

  /**
   * 创建NPC实例
   */
  private createNpc(type: TradeNpcType, planetId: string, now: number): TradeNpc {
    const names = NPC_NAMES[type];
    const name = names[Math.floor(Math.random() * names.length)]!;
    const itemCount = this.calculateItemCount(type);
    const inventory = this.generateInventory(type, itemCount);

    return {
      id: `npc_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      type,
      planetId,
      discoveredAt: now,
      expiresAt: type === 'spiritPavilion'
        ? PAVILION_EXPIRES_AT  // 灵石阁分店不过期
        : now + 24 * 60 * 60 * 1000, // 其他NPC 24小时后过期
      inventory,
      refreshCount: 0,
    };
  }

  /**
   * 计算NPC物品数量
   */
  private calculateItemCount(type: TradeNpcType): number {
    switch (type) {
      case 'starMerchant': return 3 + Math.floor(Math.random() * 3);   // 3-5件
      case 'scavenger': return 4 + Math.floor(Math.random() * 3);      // 4-6件
      case 'spiritPavilion': return PAVILION_INVENTORY_SIZE;            // 固定6件
      case 'mysticMerchant': return 3 + Math.floor(Math.random() * 2); // 3-4件（少而精）
    }
  }

  /**
   * 生成NPC物品池
   *
   * - 星际商人：稀有材料为主
   * - 拾荒者：旧装备/配方（资源+功法残页）
   * - 灵石阁分店：固定商品（特殊+稀有材料）
   * - 神秘商人：传说物品（顶级稀有材料+特殊）
   */
  private generateInventory(type: TradeNpcType, count: number): TradeItem[] {
    let pools: TradeItem[] = [];

    // 根据NPC类型选择物品池
    switch (type) {
      case 'starMerchant':
        // 星际商人：稀有材料为主，少量特殊
        pools = [...RARE_MATERIAL_POOL, ...SPECIAL_POOL];
        break;
      case 'scavenger':
        // 拾荒者：资源+装备+功法残页
        pools = [...RESOURCE_POOL, ...EQUIPMENT_POOL, ...SKILL_FRAGMENT_POOL];
        break;
      case 'spiritPavilion':
        // 灵石阁分店：固定商品（特殊+稀有材料+功法残页）
        pools = [...SPECIAL_POOL, ...RARE_MATERIAL_POOL, ...SKILL_FRAGMENT_POOL];
        break;
      case 'mysticMerchant':
        // 神秘商人：传说物品（顶级稀有材料+特殊）
        pools = [...RARE_MATERIAL_POOL, ...SPECIAL_POOL, ...EQUIPMENT_POOL];
        break;
    }

    // 稀有度加权洗牌（稀有物品出现概率受称号加成，神秘商人传说权重翻倍）
    const weightedPools = pools.map(item => ({
      item,
      weight: this.getItemWeight(item.rarity, type),
    }));

    // 按权重随机选择
    const selected: TradeItem[] = [];
    const available = [...weightedPools];

    for (let i = 0; i < count && available.length > 0; i++) {
      const totalWeight = available.reduce((sum, p) => sum + p.weight, 0);
      let rand = Math.random() * totalWeight;

      for (let j = 0; j < available.length; j++) {
        rand -= available[j]!.weight;
        if (rand <= 0) {
          selected.push(available[j]!.item);
          available.splice(j, 1);
          break;
        }
      }
    }

    return selected;
  }

  /**
   * 获取物品权重（稀有度越高权重越低，称号加成提高稀有出现率）
   */
  private getItemWeight(rarity: TradeItem['rarity'], npcType?: TradeNpcType): number {
    const baseWeights: Record<string, number> = {
      common: 40,
      uncommon: 30,
      rare: 20,
      epic: 8,
      legendary: 2,
    };

    let base = baseWeights[rarity] ?? 10;

    // 神秘商人：传说物品权重翻倍
    if (npcType === 'mysticMerchant' && (rarity === 'epic' || rarity === 'legendary')) {
      base *= 2;
    }

    // 称号加成：提高稀有物品出现率
    if (rarity === 'epic' || rarity === 'legendary') {
      return base * (1 + this.rareChanceBonus);
    }

    return base;
  }

  // ==================== 交易执行 ====================

  /**
   * 执行交易
   */
  executeTrade(npcId: string, itemId: string): { success: boolean; message: string } {
    const npc = this.npcs.find(n => n.id === npcId);
    if (!npc) return { success: false, message: 'NPC不存在或已离开' };

    const item = npc.inventory.find(i => i.id === itemId);
    if (!item) return { success: false, message: '物品不存在' };

    // 计算折扣后的价格
    const discountedWantAmount = Math.max(1, Math.floor(item.wantAmount * (1 - this.tradeDiscount)));

    // 检查玩家是否有所需物品
    const wantItemKey = item.wantItem;
    let hasEnough = false;

    if (wantItemKey === 'starCoins') {
      hasEnough = this.state.currency.starCoins >= discountedWantAmount;
    } else if (wantItemKey === 'spiritStones') {
      hasEnough = this.state.currency.spiritStones >= discountedWantAmount;
    } else if (wantItemKey === 'daoYun') {
      hasEnough = this.state.currency.daoYun >= discountedWantAmount;
    } else {
      const haveItem = this.state.inventory.items[wantItemKey];
      hasEnough = !!haveItem && haveItem.quantity >= discountedWantAmount;
    }

    if (!hasEnough) {
      const wantName = this.getItemDisplayName(wantItemKey);
      return { success: false, message: `需要 ${wantName} x${discountedWantAmount}` };
    }

    // 扣除所需物品
    if (wantItemKey === 'starCoins') {
      this.state.currency.starCoins -= discountedWantAmount;
    } else if (wantItemKey === 'spiritStones') {
      this.state.currency.spiritStones -= discountedWantAmount;
    } else if (wantItemKey === 'daoYun') {
      this.state.currency.daoYun -= discountedWantAmount;
    } else {
      const haveItem = this.state.inventory.items[wantItemKey]!;
      haveItem.quantity -= discountedWantAmount;
    }

    // 给予交易物品 - 装备类使用EquipmentSystem生成
    const equipResult = this.giveTradeItem(item.giveItem, item.giveAmount, item.rarity);
    const actualGiveItem = equipResult.equipmentId ?? item.giveItem;

    // 记录交易
    const record: TradeRecord = {
      npcId,
      itemId,
      timestamp: Date.now(),
      giveItem: actualGiveItem,
      giveAmount: item.giveAmount,
      wantItem: item.wantItem,
      wantAmount: discountedWantAmount,
    };
    this.tradeHistory.push(record);

    // 更新收集图鉴
    const isNewItem = !this.collectedItems.has(actualGiveItem);
    this.collectedItems.add(actualGiveItem);

    // 检查收集称号
    if (isNewItem) {
      this.checkCollectionTitles();
    }

    // 更新保底计数器
    this.pityCounter++;
    if (this.pityCounter >= this.PITY_THRESHOLD) {
      // 保底触发：给予阶梯奖励
      this.triggerPityReward();
      this.pityCounter = 0;
      this.pityTriggerCount++;
    }

    // 从NPC库存中移除已交易物品
    npc.inventory = npc.inventory.filter(i => i.id !== itemId);

    // 构建成功消息
    const giveName = equipResult.equipmentName ?? this.getItemDisplayName(item.giveItem);
    let message = `交易成功：获得 ${giveName} x${item.giveAmount}`;
    if (this.tradeDiscount > 0) {
      message += `（享受${Math.floor(this.tradeDiscount * 100)}%折扣）`;
    }
    if (isNewItem) {
      message += ' [新物品已收录图鉴]';
    }

    this.events.emit('trade:completed', {
      npcId,
      itemId,
      itemName: item.name,
      giveItem: actualGiveItem,
      giveAmount: item.giveAmount,
      discountedPrice: discountedWantAmount,
      isNewItem,
      collectionTotal: this.collectedItems.size,
      isEquipment: equipResult.isEquipment ?? false,
      equipmentName: equipResult.equipmentName,
    });

    return { success: true, message };
  }

  /**
   * 给予交易物品（处理装备类特殊逻辑）
   *
   * 如果物品是 random_weapon/random_armor/random_talisman，
   * 则使用 EquipmentSystem 生成实际装备，否则添加到背包。
   *
   * @returns 实际给予的物品ID、装备名称等信息
   */
  private giveTradeItem(
    giveItem: string,
    giveAmount: number,
    rarity: TradeItem['rarity'],
  ): { equipmentId?: string; equipmentName?: string; isEquipment?: boolean } {
    const equipSlotMap: Record<string, EquipmentSlot> = {
      random_weapon: 'weapon',
      random_armor: 'armor',
      random_talisman: 'talisman',
    };

    const slot = equipSlotMap[giveItem];
    if (slot && this.equipmentSystem) {
      // 品质映射：交易物品稀有度 → 装备品质
      const qualityMap: Record<string, string> = {
        common: 'common',
        uncommon: 'fine',
        rare: 'rare',
        epic: 'epic',
        legendary: 'legendary',
      };
      const quality = qualityMap[rarity] ?? 'common';

      // 根据玩家境界计算物品等级
      const playerLevel = this.getPlayerLevel();

      // 生成指定部位装备（giveAmount 件）
      const generatedNames: string[] = [];
      for (let i = 0; i < giveAmount; i++) {
        const equip = this.equipmentSystem.generateRandomEquip(quality, playerLevel, slot);
        if (equip) {
          generatedNames.push(equip.name);
        }
      }

      if (generatedNames.length > 0) {
        return {
          equipmentId: giveItem, // 保留原ID用于图鉴收集
          equipmentName: generatedNames.join('、'),
          isEquipment: true,
        };
      }
    }

    // 非装备物品或设备系统不可用时，直接添加到背包
    this.addToInventory(giveItem, giveAmount);
    return {};
  }

  /**
   * 获取玩家当前等级（基于境界计算）
   *
   * 练气: 1-10  筑基: 11-20  金丹: 21-30
   * 元婴: 31-40 化神: 41-50 渡劫: 51-60 无限: 61+
   */
  private getPlayerLevel(): number {
    const realmOffsets: Record<string, number> = {
      '练气': 0,
      '筑基': 10,
      '金丹': 20,
      '元婴': 30,
      '化神': 40,
      '渡劫': 50,
      '无限': 60,
    };
    const offset = realmOffsets[this.state.realm.realm] ?? 0;
    return offset + Math.max(1, this.state.realm.tier);
  }

  /**
   * 获取物品显示名称
   */
  private getItemDisplayName(itemId: string): string {
    const nameMap: Record<string, string> = {
      starCoins: '星币',
      spiritStones: '灵石',
      daoYun: '道韵',
      iron_ore: '铁矿',
      copper_ore: '铜矿',
      star_dust: '星尘',
      wood_crystal: '木晶',
      spirit_liquid: '灵液',
      spore: '孢子',
      life_dew: '生命露',
      soul_stone: '魂石',
      dark_moss: '暗苔',
      ghost_fire: '鬼火',
      sky_crystal: '天晶',
      thunder_marrow: '雷髓',
      arc_stone: '弧石',
      chaos_stone: '混沌石',
      void_vine: '虚藤',
      dao_fragment: '道碎片',
      chaos_origin: '混沌本源',
      refined_iron: '精炼铁',
      skill_fragment: '功法残页',
      protection_charm: '强化保护符',
      evolution_essence: '进化精华',
      spirit_stone_essence: '灵石精华',
      soul_crystal: '灵魂结晶',
      random_weapon: '神秘武器',
      random_armor: '神秘防具',
      random_talisman: '神秘法宝',
    };

    return nameMap[itemId] ?? itemId;
  }

  // ==================== 保底系统 ====================

  /**
   * 保底奖励（阶梯递增）
   */
  private triggerPityReward(): void {
    // 根据保底触发次数选择奖励池
    const poolIndex = Math.min(this.pityTriggerCount, PITY_REWARDS.length - 1);
    const rewardPool = PITY_REWARDS[poolIndex]!;

    const reward = rewardPool[Math.floor(Math.random() * rewardPool.length)]!;
    this.addToInventory(reward.id, reward.amount);

    this.events.emit('trade:pityReward', {
      itemId: reward.id,
      itemName: reward.name,
      amount: reward.amount,
      rarity: reward.rarity,
      pityCount: this.pityTriggerCount + 1,
      message: `【保底奖励】获得 ${reward.name} x${reward.amount}`,
    });
  }

  // ==================== 收集称号 ====================

  /**
   * 检查收集称号解锁
   */
  private checkCollectionTitles(): void {
    const total = this.collectedItems.size;

    for (const title of this.collectionTitles) {
      if (title.unlocked) continue;

      if (total >= title.threshold) {
        title.unlocked = true;

        // 应用称号加成
        if (title.bonus.tradeDiscount) {
          this.tradeDiscount = Math.max(this.tradeDiscount, title.bonus.tradeDiscount);
        }
        if (title.bonus.rareChance) {
          this.rareChanceBonus = Math.max(this.rareChanceBonus, title.bonus.rareChance);
        }

        this.events.emit('trade:titleUnlocked', {
          titleId: title.id,
          titleName: title.name,
          description: title.description,
          bonus: title.bonus,
          message: `【称号解锁】${title.name} - ${title.description}`,
        });
      }
    }
  }

  /**
   * 获取收集称号列表
   */
  getCollectionTitles(): CollectionTitle[] {
    return [...this.collectionTitles];
  }

  // ==================== 刷新系统 ====================

  /**
   * 刷新NPC物品（消耗灵石）
   * 灵石阁分店为固定商品，不可刷新
   */
  refreshNpcInventory(npcId: string): { success: boolean; message: string } {
    const npc = this.npcs.find(n => n.id === npcId);
    if (!npc) return { success: false, message: 'NPC不存在或已离开' };

    // 灵石阁分店固定商品，不可刷新
    if (npc.type === 'spiritPavilion') {
      return { success: false, message: '灵石阁分店为固定商品，不可刷新' };
    }

    // 消耗灵石（每次递增，称号减免）
    const baseCost = 50 + npc.refreshCount * 20;
    const cost = Math.max(10, Math.floor(baseCost * (1 - this.tradeDiscount)));

    if (this.state.currency.spiritStones < cost) {
      return { success: false, message: `灵石不足，需要 ${cost} 灵石` };
    }

    this.state.currency.spiritStones -= cost;
    npc.refreshCount++;

    // 重新生成物品
    const itemCount = this.calculateItemCount(npc.type);
    npc.inventory = this.generateInventory(npc.type, itemCount);

    this.events.emit('trade:refreshed', { npcId, cost });

    return { success: true, message: `刷新成功，消耗 ${cost} 灵石` };
  }

  // ==================== 查询接口 ====================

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
  getCollectionStats(): { total: number; items: string[]; titles: CollectionTitle[] } {
    return {
      total: this.collectedItems.size,
      items: Array.from(this.collectedItems),
      titles: [...this.collectionTitles],
    };
  }

  /**
   * 获取保底计数
   */
  getPityInfo(): { current: number; threshold: number; triggerCount: number; nextRewardTier: string } {
    const nextTier = Math.min(this.pityTriggerCount, PITY_REWARDS.length - 1);
    const tierNames = ['普通', '高级', '顶级'];
    return {
      current: this.pityCounter,
      threshold: this.PITY_THRESHOLD,
      triggerCount: this.pityTriggerCount,
      nextRewardTier: tierNames[nextTier] ?? '顶级',
    };
  }

  /**
   * 获取当前交易折扣
   */
  getTradeDiscount(): number {
    return this.tradeDiscount;
  }

  /**
   * 获取稀有物品加成
   */
  getRareChanceBonus(): number {
    return this.rareChanceBonus;
  }

  // ==================== 出售系统 ====================

  /**
   * 出售物品换取货币
   *
   * 回收比例：基础资源30%，中级资源40%，稀有资源50%
   * 装备按品质定价
   */
  sellItem(itemId: string, quantity: number): { success: boolean; message: string; currency?: CurrencyType; amount?: number } {
    // 检查背包中是否有足够物品
    const item = this.state.inventory.items[itemId];
    if (!item || item.quantity < quantity) {
      return { success: false, message: '物品不足' };
    }

    let sellConfig: SellPriceConfig | undefined;

    // 先查表
    if (SELL_PRICE_TABLE[itemId]) {
      sellConfig = SELL_PRICE_TABLE[itemId];
    }

    // 没有预设价格时，尝试按装备品质定价
    if (!sellConfig) {
      // 查找装备
      const equipment = Object.values(this.state.allEquipment).find(e => e.id === itemId);
      if (equipment) {
        const equipPrice = EQUIPMENT_SELL_PRICES[equipment.quality];
        if (equipPrice) {
          sellConfig = {
            currency: equipPrice.currency,
            basePrice: equipPrice.basePrice,
            sellRatio: 0.50, // 装备统一50%回收
          };
        }
      }
    }

    if (!sellConfig) {
      return { success: false, message: '该物品无法出售' };
    }

    const totalAmount = Math.floor(sellConfig.basePrice * sellConfig.sellRatio * quantity);
    if (totalAmount <= 0) {
      return { success: false, message: '售价过低' };
    }

    // 扣除物品
    item.quantity -= quantity;
    if (item.quantity <= 0) {
      delete this.state.inventory.items[itemId];
    }

    // 添加货币
    if (sellConfig.currency === 'starCoins') {
      this.state.currency.starCoins += totalAmount;
    } else if (sellConfig.currency === 'spiritStones') {
      this.state.currency.spiritStones += totalAmount;
    } else if (sellConfig.currency === 'daoYun') {
      this.state.currency.daoYun += totalAmount;
    }

    // 记录出售
    const record: SellRecord = {
      itemId,
      quantity,
      currency: sellConfig.currency,
      amount: totalAmount,
      timestamp: Date.now(),
    };
    this.sellHistory.push(record);

    // 限制历史记录
    if (this.sellHistory.length > 200) {
      this.sellHistory = this.sellHistory.slice(-200);
    }

    const currencyName = CURRENCY_NAMES[sellConfig.currency];
    const itemName = this.getItemDisplayName(itemId);

    this.events.emit('trade:itemSold', {
      itemId,
      itemName,
      quantity,
      currency: sellConfig.currency,
      amount: totalAmount,
      message: `出售 ${itemName} x${quantity}，获得 ${totalAmount} ${currencyName}`,
    });

    return { success: true, message: `出售成功，获得 ${totalAmount} ${currencyName}`, currency: sellConfig.currency, amount: totalAmount };
  }

  /**
   * 获取物品出售价格（预览）
   */
  getSellPrice(itemId: string): { currency: CurrencyType; unitPrice: number } | null {
    if (SELL_PRICE_TABLE[itemId]) {
      const cfg = SELL_PRICE_TABLE[itemId];
      return { currency: cfg.currency, unitPrice: Math.floor(cfg.basePrice * cfg.sellRatio) };
    }

    // 装备按品质
    const equipment = Object.values(this.state.allEquipment).find((e: any) => e.id === itemId);
    if (equipment) {
      const equipPrice = EQUIPMENT_SELL_PRICES[equipment.quality];
      if (equipPrice) {
        return { currency: equipPrice.currency, unitPrice: Math.floor(equipPrice.basePrice * 0.50) };
      }
    }

    return null;
  }

  /**
   * 获取出售历史
   */
  getSellHistory(): SellRecord[] {
    return [...this.sellHistory];
  }

  // ==================== 兑换系统 ====================

  /**
   * 兑换货币
   *
   * 设计参考：15-商店与交易系统.md
   * - 星币→灵石：100,000:1，每日限5次
   * - 灵石→道韵：30:1
   * - 反向兑换（亏本回收）：灵石→星币50,000:1，道韵→灵石15:1
   */
  exchangeCurrency(fromCurrency: CurrencyType, toCurrency: CurrencyType, fromAmount: number): { success: boolean; message: string; toAmount?: number } {
    // 查找匹配的汇率
    const rateKey = `${fromCurrency}_to_${toCurrency}`;
    const rateConfig = EXCHANGE_RATES[rateKey];

    if (!rateConfig) {
      return { success: false, message: '不支持该兑换方向' };
    }

    // 检查最低兑换数量
    if (fromAmount < rateConfig.minAmount) {
      return { success: false, message: `最低兑换数量为 ${rateConfig.minAmount}` };
    }

    // 检查每日限制（星币→灵石每日限5次）
    if (fromCurrency === 'starCoins' && toCurrency === 'spiritStones') {
      const exchangesNeeded = Math.floor(fromAmount / rateConfig.rate);
      if (this.dailyStarCoinExchangeCount + exchangesNeeded > 5) {
        return { success: false, message: `每日星币兑换灵石限5次，今日已用 ${this.dailyStarCoinExchangeCount} 次` };
      }
    }

    // 检查货币是否足够
    const currentAmount = this.state.currency[fromCurrency];
    if (currentAmount < fromAmount) {
      return { success: false, message: `${CURRENCY_NAMES[fromCurrency]}不足` };
    }

    // 计算兑换数量（必须整除）
    if (fromAmount % rateConfig.rate !== 0) {
      return { success: false, message: `兑换数量必须为 ${rateConfig.rate} 的整数倍` };
    }

    const toAmount = fromAmount / rateConfig.rate;

    // 扣除源货币
    this.state.currency[fromCurrency] -= fromAmount;

    // 增加目标货币
    this.state.currency[toCurrency] += toAmount;

    // 更新每日限制
    if (fromCurrency === 'starCoins' && toCurrency === 'spiritStones') {
      this.dailyStarCoinExchangeCount += toAmount;
    }

    // 记录兑换
    const record: ExchangeRecord = {
      fromCurrency,
      toCurrency,
      fromAmount,
      toAmount,
      timestamp: Date.now(),
    };
    this.exchangeHistory.push(record);

    // 限制历史记录
    if (this.exchangeHistory.length > 200) {
      this.exchangeHistory = this.exchangeHistory.slice(-200);
    }

    const fromName = CURRENCY_NAMES[fromCurrency];
    const toName = CURRENCY_NAMES[toCurrency];

    this.events.emit('trade:currencyExchanged', {
      fromCurrency,
      toCurrency,
      fromAmount,
      toAmount,
      message: `兑换成功：${fromAmount} ${fromName} → ${toAmount} ${toName}`,
    });

    return { success: true, message: `兑换成功：${fromAmount} ${fromName} → ${toAmount} ${toName}`, toAmount };
  }

  /**
   * 获取兑换历史
   */
  getExchangeHistory(): ExchangeRecord[] {
    return [...this.exchangeHistory];
  }

  /**
   * 获取每日星币兑换灵石剩余次数
   */
  getDailyStarCoinExchangeRemaining(): number {
    return Math.max(0, 5 - this.dailyStarCoinExchangeCount);
  }

  /**
   * 每日重置兑换次数
   */
  private checkDailyExchangeReset(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (this.lastExchangeResetDate !== today) {
      this.dailyStarCoinExchangeCount = 0;
      this.lastExchangeResetDate = today;
    }
  }

  // ==================== 内部工具 ====================

  /**
   * 添加到背包
   */
  private addToInventory(itemId: string, amount: number): void {
    // 货币类直接添加
    if (itemId === 'starCoins') {
      this.state.currency.starCoins += amount;
      return;
    }
    if (itemId === 'spiritStones') {
      this.state.currency.spiritStones += amount;
      return;
    }
    if (itemId === 'daoYun') {
      this.state.currency.daoYun += amount;
      return;
    }

    const item = this.state.inventory.items[itemId];
    if (item) {
      const cap = item.maxStack > 0 ? item.maxStack : Infinity;
      item.quantity = Math.min(item.quantity + amount, cap);
    } else {
      this.state.inventory.items[itemId] = {
        id: itemId,
        name: this.getItemDisplayName(itemId),
        type: 'resource',
        quantity: amount,
        maxStack: 0, // 0 = 无上限
      };
    }
  }

  // ==================== 存档接口 ====================

  beforeSave(): void {
    // 将交易系统数据持久化到state
    (this.state as any)._trade = {
      npcs: this.npcs,
      tradeHistory: this.tradeHistory.slice(-100), // 只保留最近100条记录
      pityCounter: this.pityCounter,
      pityTriggerCount: this.pityTriggerCount,
      collectedItems: Array.from(this.collectedItems),
      collectionTitles: this.collectionTitles.map(t => ({
        id: t.id,
        unlocked: t.unlocked,
      })),
      tradeDiscount: this.tradeDiscount,
      rareChanceBonus: this.rareChanceBonus,
      sellHistory: this.sellHistory.slice(-100),
      exchangeHistory: this.exchangeHistory.slice(-100),
      dailyStarCoinExchangeCount: this.dailyStarCoinExchangeCount,
      lastExchangeResetDate: this.lastExchangeResetDate,
    };
  }

  afterLoad(): void {
    const saved = (this.state as any)._trade;
    if (!saved) return;

    // 恢复NPC（过滤已过期的，灵石阁分店不过期）
    const now = Date.now();
    this.npcs = (saved.npcs ?? []).filter((npc: TradeNpc) => npc.expiresAt === 0 || now < npc.expiresAt);

    // 恢复交易历史
    this.tradeHistory = saved.tradeHistory ?? [];

    // 恢复保底计数
    this.pityCounter = saved.pityCounter ?? 0;
    this.pityTriggerCount = saved.pityTriggerCount ?? 0;

    // 恢复收集图鉴
    this.collectedItems = new Set(saved.collectedItems ?? []);

    // 恢复收集称号
    if (saved.collectionTitles) {
      for (const savedTitle of saved.collectionTitles) {
        const title = this.collectionTitles.find(t => t.id === savedTitle.id);
        if (title) {
          title.unlocked = savedTitle.unlocked;
        }
      }
    }

    // 恢复加成
    this.tradeDiscount = saved.tradeDiscount ?? 0;
    this.rareChanceBonus = saved.rareChanceBonus ?? 0;

    // 恢复出售/兑换历史
    this.sellHistory = saved.sellHistory ?? [];
    this.exchangeHistory = saved.exchangeHistory ?? [];
    this.dailyStarCoinExchangeCount = saved.dailyStarCoinExchangeCount ?? 0;
    this.lastExchangeResetDate = saved.lastExchangeResetDate ?? '';
  }

  reset(): void {
    this.npcs = [];
    this.tradeHistory = [];
    this.pityCounter = 0;
    this.pityTriggerCount = 0;
    this.collectedItems.clear();
    this.collectionTitles = COLLECTION_TITLES.map(t => ({ ...t }));
    this.tradeDiscount = 0;
    this.rareChanceBonus = 0;
    this.sellHistory = [];
    this.exchangeHistory = [];
    this.dailyStarCoinExchangeCount = 0;
    this.lastExchangeResetDate = '';
  }
}

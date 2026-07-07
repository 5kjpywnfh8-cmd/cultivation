/**
 * 星渊仙途 - 商店系统
 *
 * 职责：
 * - 商店商品列表管理，按境界解锁过滤
 * - buy(itemId, count) 购买
 * - sell(item) 出售
 * - 货币管理：星币、灵石的 add/spend/getBalance
 *
 * 设计参考：05-商店系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import { addToInventory } from '../utils/inventory';

/** 商品配置 */
interface ShopItemConfig {
  id: string;
  name: string;
  type: 'resource' | 'material' | 'skill' | 'blueprint' | 'consumable';
  giveItems?: Record<string, number>;
  skillId?: string;
  price: { starCoins?: number; spiritStones?: number; daoYun?: number };
  unlockCondition?: { level: number };
  description?: string;
}

/** 境界每小时收入映射表（§8.1） */
interface RealmIncomeEstimate {
  starCoinsPerHour: { min: number; max: number };
  spiritStonesPerHour: { min: number; max: number };
}

const REALM_INCOME_TABLE: Record<string, RealmIncomeEstimate> = {
  '练气': { starCoinsPerHour: { min: 2000, max: 5000 }, spiritStonesPerHour: { min: 0, max: 2 } },
  '筑基': { starCoinsPerHour: { min: 8000, max: 20000 }, spiritStonesPerHour: { min: 2, max: 5 } },
  '金丹': { starCoinsPerHour: { min: 50000, max: 150000 }, spiritStonesPerHour: { min: 10, max: 30 } },
  '元婴': { starCoinsPerHour: { min: 200000, max: 600000 }, spiritStonesPerHour: { min: 30, max: 60 } },
  '化神': { starCoinsPerHour: { min: 2000000, max: 5000000 }, spiritStonesPerHour: { min: 50, max: 100 } },
  '渡劫': { starCoinsPerHour: { min: 10000000, max: 30000000 }, spiritStonesPerHour: { min: 80, max: 150 } },
  '无限': { starCoinsPerHour: { min: 30000000, max: 60000000 }, spiritStonesPerHour: { min: 150, max: 300 } },
};

/** 商店分类配置 */
interface ShopCategoryConfig {
  name: string;
  currency?: 'starCoins' | 'spiritStones' | 'daoYun';
  items: Record<string, ShopItemConfig>;
}

interface DaoYunItemConfig {
  id: string;
  name: string;
  price: number;
  type: 'material' | 'skill' | 'blueprint' | 'consumable';
  description: string;
  skillId?: string;
  amount?: number;
  giveItems?: Record<string, number>;
}

const DAO_YUN_REWARD_NAMES: Record<string, string> = {
  catalyst: '催化剂',
  chaos_origin: '混沌本源',
  dao_crystal: '道韵结晶',
  mythic_blueprint: '神话武器图纸',
  mythic_blueprint_fragment: '神话图纸碎片',
  mythic_set_blueprint: '神话套装图纸',
  tiandao_key: '天道之钥',
};

const FALLBACK_DAO_YUN_ITEMS: DaoYunItemConfig[] = [
  { id: 'chaos_origin', name: '混沌本源×2', price: 1, type: 'material', description: '顶级装备催化剂', amount: 2, giveItems: { chaos_origin: 2 } },
  { id: 'mythic_blueprint_fragment', name: '神话图纸碎片', price: 2, type: 'material', description: '12个可合成神话套装图纸', amount: 1, giveItems: { mythic_blueprint_fragment: 1 } },
  { id: 'dao_crystal', name: '道韵结晶', price: 3, type: 'material', description: '渡劫期装备必备材料', amount: 1, giveItems: { dao_crystal: 1 } },
  { id: 'tiandao_key', name: '天道之钥', price: 5, type: 'material', description: '解锁渡劫副本', amount: 1, giveItems: { tiandao_key: 1 } },
  { id: 'skill_book_immortal_sword_array', name: '诛仙剑阵秘籍', price: 8, type: 'skill', skillId: 'immortal_sword_array', description: '1000%伤害，破防50%' },
  { id: 'skill_book_tian_dao_reincarnation', name: '天道轮回秘籍', price: 10, type: 'skill', skillId: 'tian_dao_reincarnation', description: '死亡复活' },
  { id: 'skill_book_chaos_dao', name: '混沌大道秘籍', price: 15, type: 'skill', skillId: 'chaos_dao', description: '全属性+25%，冷却-20%' },
  { id: 'skill_book_tian_gui_xu', name: '天地归虚秘籍', price: 10, type: 'skill', skillId: 'tian_gui_xu', description: '无敌5秒+回血20%' },
  { id: 'skill_book_wan_fa_gui_zong', name: '万法归宗秘籍', price: 12, type: 'skill', skillId: 'wan_fa_gui_zong', description: '复制上一技能' },
  { id: 'skill_book_jing_hua_zhi_guang', name: '净化之光秘籍', price: 5, type: 'skill', skillId: 'jing_hua_zhi_guang', description: '解控+免疫3秒' },
  { id: 'mythic_blueprint', name: '神话武器图纸', price: 10, type: 'blueprint', description: '化神/渡劫期神话武器图纸', amount: 1, giveItems: { mythic_blueprint: 1 } },
  { id: 'mythic_set_blueprint', name: '神话套装图纸', price: 25, type: 'blueprint', description: '化神/渡劫期神话套装图纸', amount: 1, giveItems: { mythic_set_blueprint: 1 } },
  { id: 'legendary_catalyst', name: '传说品质催化剂', price: 5, type: 'consumable', description: '打造时100%产出传说品质', amount: 1, giveItems: { catalyst: 1 } },
  { id: 'mythic_catalyst', name: '神话品质催化剂', price: 15, type: 'consumable', description: '购买后获得催化剂×3，打造时100%产出神话品质', amount: 3, giveItems: { catalyst: 3 } },
];

export class ShopSystem implements GameSystem {
  readonly name = 'Shop';

  private state: PlayerState;
  private events: EventBus;
  private categories: Record<string, ShopCategoryConfig>;
  private techBonusProvider: ((effectType: string) => number) | null = null;

  constructor(
    state: PlayerState,
    events: EventBus,
    categories: Record<string, ShopCategoryConfig>,
  ) {
    this.state = state;
    this.events = events;
    this.categories = categories;
  }

  update(_dt: number): void {}

  /** afterLoad 回调（GameSystem 接口） */
  afterLoad(): void {}

  setTechBonusProvider(provider: (effectType: string) => number): void {
    this.techBonusProvider = provider;
  }

  private getTechBonus(effectType: string): number {
    return this.techBonusProvider?.(effectType) ?? 0;
  }

  private applyPriceDiscountValue(price: number): number {
    if (price <= 0) return 0;
    const discount = Math.min(0.8, Math.max(0, this.getTechBonus('tradeDiscount')));
    return Math.max(1, Math.floor(price * (1 - discount)));
  }

  private applyPriceDiscount(price: { starCoins?: number; spiritStones?: number; daoYun?: number }): { starCoins: number; spiritStones: number; daoYun: number } {
    return {
      starCoins: this.applyPriceDiscountValue(price.starCoins ?? 0),
      spiritStones: this.applyPriceDiscountValue(price.spiritStones ?? 0),
      daoYun: this.applyPriceDiscountValue(price.daoYun ?? 0),
    };
  }

  /**
   * 获取境界每小时收入估算（§8.1）
   * 根据当前境界名和 tier 在 min-max 区间内线性插值
   */
  getRealmHourlyIncome(): { starCoins: number; spiritStones: number } {
    const realmName = this.state.realm.realm;
    const tier = this.state.realm.tier;
    const maxTier = realmName === '无限' ? 10 : 10;
    const estimate = REALM_INCOME_TABLE[realmName] ?? REALM_INCOME_TABLE['练气'];
    if (!estimate) return { starCoins: 0, spiritStones: 0 };

    // tier 在 1-maxTier 之间线性插值（tier 越高越接近 max）
    const progress = Math.min(1, (tier - 1) / Math.max(1, maxTier - 1));
    const starCoins = Math.floor(estimate.starCoinsPerHour.min + (estimate.starCoinsPerHour.max - estimate.starCoinsPerHour.min) * progress);
    const spiritStones = Math.floor(estimate.spiritStonesPerHour.min + (estimate.spiritStonesPerHour.max - estimate.spiritStonesPerHour.min) * progress);

    return { starCoins, spiritStones };
  }

  /**
   * 获取消耗品动态价格（§7.2）
   * 公式：实际价格 = 基础价 × (1 + 境界等级 × 0.1)
   */
  getDynamicConsumablePrice(basePrice: number): number {
    const level = Math.max(1, this.state.realm.level);
    return Math.floor(basePrice * (1 + level * 0.1));
  }

  /**
   * 获取商品实际价格（包含动态定价）
   */
  getActualPrice(item: ShopItemConfig): { starCoins: number; spiritStones: number; daoYun: number } {
    const base = item.price;

    // 消耗品动态定价（§7.2）
    if (item.type === 'consumable') {
      return this.applyPriceDiscount({
        starCoins: base.starCoins ? this.getDynamicConsumablePrice(base.starCoins) : 0,
        spiritStones: base.spiritStones ? this.getDynamicConsumablePrice(base.spiritStones) : 0,
        daoYun: base.daoYun ?? 0,
      });
    }

    // 基础商品按原价
    return this.applyPriceDiscount({
      starCoins: base.starCoins ?? 0,
      spiritStones: base.spiritStones ?? 0,
      daoYun: base.daoYun ?? 0,
    });
  }

  /**
   * 获取限定商品动态价格（§7.3）
   * - 灵石礼包：价格 = 境界每小时星币收入 × 0.5
   * - 修炼加速丹：价格 = 境界每小时灵石收入 × 0.3
   */
  getDynamicLimitedItemPrice(itemId: string): { starCoins?: number; spiritStones?: number } {
    const income = this.getRealmHourlyIncome();

    switch (itemId) {
      case 'daily_spirit_pack':
        // 灵石礼包：境界每小时星币收入 × 0.5
        return this.applyPriceDiscount({ starCoins: Math.floor(income.starCoins * 0.5) });
      case 'daily_cultivation_pill':
        // 修炼加速丹：境界每小时灵石收入 × 0.3
        return this.applyPriceDiscount({ spiritStones: Math.max(1, Math.floor(income.spiritStones * 0.3)) });
      case 'weekly_spirit_box':
        // 稀有材料箱：略微溢价
        return this.applyPriceDiscount({ spiritStones: Math.max(2, Math.floor(income.spiritStones * 0.15)) });
      case 'weekly_device_ticket':
        // 设备升级券：略低
        return this.applyPriceDiscount({ spiritStones: Math.max(1, Math.floor(income.spiritStones * 0.08)) });
      case 'weekly_fragment':
        // 功法残页：星币购买
        return this.applyPriceDiscount({ starCoins: Math.floor(income.starCoins * 0.005) });
      default:
        return {};
    }
  }

  /**
   * 获取已解锁的商品列表（含动态定价显示价格）
   */
  getAvailableItems(): { category: string; categoryName: string; items: ShopItemConfig[] }[] {
    const result: { category: string; categoryName: string; items: ShopItemConfig[] }[] = [];

    for (const [catId, cat] of Object.entries(this.categories)) {
      if (cat.currency === 'daoYun') continue;

      const availableItems = Object.values(cat.items).filter(item => {
        if (!item.unlockCondition) return true;
        return this.state.realm.level >= item.unlockCondition.level;
      });

      if (availableItems.length > 0) {
        result.push({
          category: catId,
          categoryName: cat.name,
          // 返回克隆对象，消耗品替换为动态定价
          items: availableItems.map(item => {
            const actualPrice = this.getActualPrice(item);
            return {
              ...item,
              price: actualPrice,
            };
          }),
        });
      }
    }

    return result;
  }

  /**
   * 购买商品
   *
   * @param itemId 商品ID
   * @param count 购买数量
   * @returns 是否成功
   */
  buy(itemId: string, count = 1): boolean {
    if (count <= 0) return false;
    // 查找商品配置
    const item = this.findItem(itemId);
    if (!item) return false;

    // 检查解锁条件
    if (item.unlockCondition && this.state.realm.level < item.unlockCondition.level) {
      return false;
    }

    // 一次性商品检查（功法/蓝图只能购买一次）
    if (item.type === 'skill' && item.skillId) {
      const existing = this.state.skills[item.skillId];
      if (existing && existing.status === 'learned') return false;
    }
    if (item.giveItems) {
      // 蓝图类商品检查是否已拥有
      const isBlueprint = Object.keys(item.giveItems).some(id => id.startsWith('blueprint_'));
      if (isBlueprint) {
        for (const giveId of Object.keys(item.giveItems)) {
          if (this.state.inventory.items[giveId]) return false;
        }
      }
    }

    // 计算总价（使用动态定价）
    const actualPrice = this.getActualPrice(item);
    const totalCost = {
      starCoins: actualPrice.starCoins * count,
      spiritStones: actualPrice.spiritStones * count,
      daoYun: actualPrice.daoYun * count,
    };

    // 检查余额
    if (this.state.currency.starCoins < totalCost.starCoins) return false;
    if (this.state.currency.spiritStones < totalCost.spiritStones) return false;
    if (this.state.currency.daoYun < totalCost.daoYun) return false;

    // 扣费
    this.state.currency.starCoins -= totalCost.starCoins;
    this.state.currency.spiritStones -= totalCost.spiritStones;
    this.state.currency.daoYun -= totalCost.daoYun;

    // 发放物品
    if ((item.type === 'resource' || item.type === 'material' || item.type === 'consumable' || item.type === 'blueprint') && item.giveItems) {
      for (const [giveId, giveAmount] of Object.entries(item.giveItems)) {
        this.addToInventory(giveId, giveId, giveAmount * count);
      }
    }

    // 功法购买：获得功法秘籍（需在技能面板学习）
    if (item.type === 'skill' && item.skillId) {
      const bookId = `skill_book_${item.skillId}`;
      this.addToInventory(bookId, `功法秘籍·${item.name}`, count);
    }

    // 更新统计
    this.state.stats_log.totalStarCoinsEarned -= totalCost.starCoins; // 花费

    this.events.emit('shop:purchased', {
      itemId,
      quantity: count,
      cost: totalCost,
    });

    return true;
  }

  /**
   * 出售物品
   */
  sell(itemId: string, count = 1): boolean {
    if (count <= 0) return false;
    const item = this.state.inventory.items[itemId];
    if (!item || item.quantity < count) return false;

    // 出售价格（按物品类型）
    const sellPrice = this.getSellPrice(itemId, item.type);
    const totalGain = sellPrice * count;

    // 扣除物品
    item.quantity -= count;
    if (item.quantity <= 0) {
      delete this.state.inventory.items[itemId];
    }

    // 增加星币
    this.state.currency.starCoins += totalGain;

    this.events.emit('shop:sold', {
      itemId,
      quantity: count,
      gain: totalGain,
    });

    return true;
  }

  /**
   * 获取出售价格
   */
  private getSellPrice(itemId: string, _type: string): number {
    // 资源类物品基础售价
    const basePrices: Record<string, number> = {
      iron_ore: 5,
      copper_ore: 6,
      star_dust: 10,
      stone: 2,
      wood: 2,
      herb: 3,
    };

    const basePrice = basePrices[itemId] ?? 1;
    return Math.max(1, Math.floor(basePrice * (1 + Math.max(0, this.getTechBonus('starCoinGain')))));
  }

  /**
   * 查找商品配置
   */
  private findItem(itemId: string): ShopItemConfig | null {
    for (const cat of Object.values(this.categories)) {
      if (cat.items[itemId]) return cat.items[itemId];
    }
    return null;
  }

  /**
   * 添加物品到背包
   */
  private addToInventory(itemId: string, name: string, amount: number): void {
    addToInventory(this.state, itemId, name, amount, 'resource');
  }

  /**
   * 获取货币余额
   */
  getBalance(): { starCoins: number; spiritStones: number; daoYun: number } {
    return {
      starCoins: this.state.currency.starCoins,
      spiritStones: this.state.currency.spiritStones,
      daoYun: this.state.currency.daoYun,
    };
  }

  /**
   * 获取道韵殿商品
   */
  getDaoYunItems(): DaoYunItemConfig[] {
    const configuredItems = Object.values(this.categories)
      .filter(category => category.currency === 'daoYun')
      .flatMap(category => Object.values(category.items))
      .map(item => this.toDaoYunItem(item))
      .filter((item): item is DaoYunItemConfig => !!item);

    const items = configuredItems.length > 0 ? configuredItems : FALLBACK_DAO_YUN_ITEMS;
    return items.map(item => ({ ...item, price: this.applyPriceDiscountValue(item.price) }));
  }

  /**
   * 购买道韵殿商品
   */
  buyDaoYunItem(itemId: string): boolean {
    const items = this.getDaoYunItems();
    const item = items.find(i => i.id === itemId);
    if (!item) return false;
    const rewardItems = item.giveItems ?? { [item.id]: item.amount ?? 1 };

    if (item.type === 'skill' && item.skillId) {
      const skillId = item.skillId;
      if (this.state.skills[skillId]?.status === 'learned') return false;
      if ((this.state.inventory.items[`skill_book_${skillId}`]?.quantity ?? 0) > 0) return false;
    }
    if (item.type === 'blueprint' && Object.keys(rewardItems).some(id => (this.state.inventory.items[id]?.quantity ?? 0) > 0)) {
      return false;
    }

    if (this.state.currency.daoYun < item.price) return false;

    this.state.currency.daoYun -= item.price;
    if (item.type === 'skill' && item.skillId) {
      addToInventory(this.state, `skill_book_${item.skillId}`, item.name, 1, 'consumable');
      return true;
    }

    for (const [giveId, amount] of Object.entries(rewardItems)) {
      addToInventory(this.state, giveId, this.getDaoYunRewardName(giveId, item), amount, item.type as any);
    }

    return true;
  }

  private toDaoYunItem(item: ShopItemConfig): DaoYunItemConfig | null {
    const price = item.price.daoYun ?? 0;
    if (price <= 0) return null;

    return {
      id: item.id,
      name: item.name,
      price,
      type: this.toDaoYunItemType(item.type),
      description: item.description ?? '',
      skillId: item.skillId,
      amount: this.getSingleGiveAmount(item),
      giveItems: item.giveItems,
    };
  }

  private toDaoYunItemType(type: ShopItemConfig['type']): DaoYunItemConfig['type'] {
    if (type === 'resource') return 'material';
    return type;
  }

  private getSingleGiveAmount(item: ShopItemConfig): number | undefined {
    const entries = Object.entries(item.giveItems ?? {});
    return entries.length === 1 ? entries[0]![1] : undefined;
  }

  private getDaoYunRewardName(itemId: string, item: DaoYunItemConfig): string {
    if (itemId === item.id) return item.name;
    return DAO_YUN_REWARD_NAMES[itemId] ?? item.name;
  }

  /**
   * 获取每周限定商品（含动态定价 §7.3）
   */
  getWeeklyItems(): Array<{ id: string; name: string; price: number; currency: string; limit: number; bought: number }> {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const weeklyPurchases: Record<string, number> = {};
    const lastRefresh = this.state.shop.weeklyRefreshedAt ?? 0;

    // 每周刷新
    if (lastRefresh < weekStart.getTime()) {
      this.state.shop.weeklyRefreshedAt = weekStart.getTime();
    }

    // 动态价格（§7.3）
    const limitedPrices = {
      weekly_spirit_box: this.getDynamicLimitedItemPrice('weekly_spirit_box'),
      weekly_device_ticket: this.getDynamicLimitedItemPrice('weekly_device_ticket'),
      weekly_fragment: this.getDynamicLimitedItemPrice('weekly_fragment'),
    };

    return [
      {
        id: 'weekly_spirit_box',
        name: '稀有材料箱',
        price: limitedPrices.weekly_spirit_box.spiritStones ?? 5,
        currency: 'spiritStones',
        limit: 3,
        bought: weeklyPurchases['weekly_spirit_box'] ?? 0,
      },
      {
        id: 'weekly_device_ticket',
        name: '设备升级券',
        price: limitedPrices.weekly_device_ticket.spiritStones ?? 3,
        currency: 'spiritStones',
        limit: 2,
        bought: weeklyPurchases['weekly_device_ticket'] ?? 0,
      },
      {
        id: 'weekly_fragment',
        name: '功法残页',
        price: limitedPrices.weekly_fragment.starCoins ?? 10000,
        currency: 'starCoins',
        limit: 5,
        bought: weeklyPurchases['weekly_fragment'] ?? 0,
      },
    ];
  }
}

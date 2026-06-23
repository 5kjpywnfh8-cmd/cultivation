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
  type: 'resource' | 'skill';
  giveItems?: Record<string, number>;
  skillId?: string;
  price: { starCoins?: number; spiritStones?: number; daoYun?: number };
  unlockCondition?: { level: number };
}

/** 商店分类配置 */
interface ShopCategoryConfig {
  name: string;
  items: Record<string, ShopItemConfig>;
}

export class ShopSystem implements GameSystem {
  readonly name = 'Shop';

  private state: PlayerState;
  private events: EventBus;
  private categories: Record<string, ShopCategoryConfig>;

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

  /**
   * 获取已解锁的商品列表
   */
  getAvailableItems(): { category: string; categoryName: string; items: ShopItemConfig[] }[] {
    const result: { category: string; categoryName: string; items: ShopItemConfig[] }[] = [];

    for (const [catId, cat] of Object.entries(this.categories)) {
      const availableItems = Object.values(cat.items).filter(item => {
        if (!item.unlockCondition) return true;
        return this.state.realm.level >= item.unlockCondition.level;
      });

      if (availableItems.length > 0) {
        result.push({
          category: catId,
          categoryName: cat.name,
          items: availableItems,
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

    // 计算总价
    const totalCost = {
      starCoins: (item.price.starCoins ?? 0) * count,
      spiritStones: (item.price.spiritStones ?? 0) * count,
      daoYun: (item.price.daoYun ?? 0) * count,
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
    if (item.type === 'resource' && item.giveItems) {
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

    return basePrices[itemId] ?? 1;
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
  getDaoYunItems(): Array<{ id: string; name: string; price: number; type: string; description: string }> {
    return [
      // 顶级材料
      { id: 'chaos_origin', name: '混沌本源', price: 2, type: 'material', description: '顶级合成材料' },
      { id: 'mythic_blueprint_fragment', name: '神话图纸碎片', price: 3, type: 'material', description: '合成神话图纸' },
      { id: 'dao_crystal', name: '道韵结晶', price: 5, type: 'material', description: '道韵凝结体' },
      { id: 'tiandao_key', name: '天道之钥', price: 8, type: 'material', description: '渡劫副本钥匙' },

      // 顶级功法
      { id: 'skill_book_immortal_sword_array', name: '诛仙剑阵秘籍', price: 8, type: 'skill', description: '1000%伤害，破防50%' },
      { id: 'skill_book_tian_dao_reincarnation', name: '天道轮回秘籍', price: 10, type: 'skill', description: '死亡复活' },
      { id: 'skill_book_chaos_dao', name: '混沌大道秘籍', price: 15, type: 'skill', description: '全属性+25%，冷却-20%' },
      { id: 'skill_book_tian_gui_xu', name: '天地归虚秘籍', price: 10, type: 'skill', description: '无敌5秒+回血20%' },
      { id: 'skill_book_wan_fa_gui_zong', name: '万法归宗秘籍', price: 12, type: 'skill', description: '复制上一技能' },
      { id: 'skill_book_jing_hua_zhi_guang', name: '净化之光秘籍', price: 5, type: 'skill', description: '解控+免疫3秒' },

      // 终极装备
      { id: 'mythic_blueprint', name: '神话图纸', price: 10, type: 'blueprint', description: '神话品质装备图纸' },
      { id: 'quality_catalyst', name: '品质催化剂', price: 3, type: 'material', description: '提升打造品质概率' },
    ];
  }

  /**
   * 购买道韵殿商品
   */
  buyDaoYunItem(itemId: string): boolean {
    const items = this.getDaoYunItems();
    const item = items.find(i => i.id === itemId);
    if (!item) return false;

    if (this.state.currency.daoYun < item.price) return false;

    this.state.currency.daoYun -= item.price;
    addToInventory(this.state, item.id, item.name, 1, item.type as any);

    return true;
  }

  /**
   * 获取每周限定商品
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

    return [
      { id: 'weekly_spirit_box', name: '稀有材料箱', price: 5, currency: 'spiritStones', limit: 3, bought: weeklyPurchases['weekly_spirit_box'] ?? 0 },
      { id: 'weekly_device_ticket', name: '设备升级券', price: 3, currency: 'spiritStones', limit: 2, bought: weeklyPurchases['weekly_device_ticket'] ?? 0 },
      { id: 'weekly_fragment', name: '功法残页', price: 10000, currency: 'starCoins', limit: 5, bought: weeklyPurchases['weekly_fragment'] ?? 0 },
    ];
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

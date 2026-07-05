/**
 * 星渊仙途 - 灵田系统
 *
 * 职责：
 * - 灵植星开辟灵田（最多12块）
 * - 种植灵草种子（10分钟/30分钟/2小时生长周期）
 * - 定时收获
 *
 * 设计参考：02-星球与资源系统.md 灵田部分
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, FarmPlot } from '../core/GameState';
import { addToInventory, removeFromInventory } from '../utils/inventory';

/** 种子配置 */
export interface SeedConfig {
  id: string;
  name: string;
  growTime: number;  // 生长周期（秒）
  output: { id: string; name: string; minAmount: number; maxAmount: number };
  cost: { starCoins: number };
  requiredPlotLevel: number; // 需要灵田等级
}

/** 种子配置表 */
const SEED_CONFIGS: Record<string, SeedConfig> = {
  spirit_grass_seed: {
    id: 'spirit_grass_seed',
    name: '灵草种子',
    growTime: 600,  // 10分钟
    output: { id: 'herb', name: '灵草', minAmount: 3, maxAmount: 5 },
    cost: { starCoins: 100 },
    requiredPlotLevel: 0,
  },
  centennial_grass_seed: {
    id: 'centennial_grass_seed',
    name: '百年灵草种子',
    growTime: 1800,  // 30分钟
    output: { id: 'centennial_herb', name: '百年灵草', minAmount: 2, maxAmount: 4 },
    cost: { starCoins: 500 },
    requiredPlotLevel: 2,
  },
  millennial_grass_seed: {
    id: 'millennial_grass_seed',
    name: '千年灵草种子',
    growTime: 7200,  // 2小时
    output: { id: 'millennial_herb', name: '千年灵草', minAmount: 1, maxAmount: 3 },
    cost: { starCoins: 2000 },
    requiredPlotLevel: 4,
  },
  rare_spirit_seed: {
    id: 'rare_spirit_seed',
    name: '稀有灵草种子',
    growTime: 14400,  // 4小时
    output: { id: 'rare_herb', name: '稀有灵草', minAmount: 5, maxAmount: 10 },
    cost: { starCoins: 10000 },
    requiredPlotLevel: 6,
  },
  epic_spirit_seed: {
    id: 'epic_spirit_seed',
    name: '史诗灵草种子',
    growTime: 28800,  // 8小时
    output: { id: 'epic_herb', name: '史诗灵草', minAmount: 8, maxAmount: 15 },
    cost: { starCoins: 50000 },
    requiredPlotLevel: 8,
  },
  legendary_spirit_seed: {
    id: 'legendary_spirit_seed',
    name: '传说灵草种子',
    growTime: 57600,  // 16小时
    output: { id: 'legendary_herb', name: '传说灵草', minAmount: 15, maxAmount: 30 },
    cost: { starCoins: 200000 },
    requiredPlotLevel: 10,
  },
};

export class FarmSystem implements GameSystem {
  readonly name = 'Farm';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
    void this.events; // 保留，后续用于触发事件
  }

  /**
   * 每帧更新：检查作物成熟，自动收获+补种
   */
  update(_dt: number): void {
    const now = Date.now();
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return;

    for (const plot of lingzhi.farmPlots) {
      if (!plot.seedId) continue;
      if (now >= plot.harvestAt) {
        // 自动收获
        this.harvest(plot.plotId);
      }
    }
  }

  /**
   * 种植种子
   */
  plantSeed(plotId: number, seedId: string): boolean {
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return false;

    const plot = lingzhi.farmPlots.find(p => p.plotId === plotId);
    if (!plot || plot.seedId) return false;

    const seedConfig = SEED_CONFIGS[seedId];
    if (!seedConfig) return false;

    // 检查灵田等级
    if (plot.level < seedConfig.requiredPlotLevel) return false;

    // 检查并扣除种子
    if (!removeFromInventory(this.state, seedId, 1)) return false;

    // 种植
    const now = Date.now();
    plot.seedId = seedId;
    plot.plantedAt = now;
    plot.harvestAt = now + seedConfig.growTime * 1000;
    plot.autoReplant = true; // 默认开启自动补种

    return true;
  }

  /**
   * 切换自动补种
   */
  toggleAutoReplant(plotId: number): void {
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return;

    const plot = lingzhi.farmPlots.find(p => p.plotId === plotId);
    if (plot) {
      plot.autoReplant = !plot.autoReplant;
    }
  }

  /**
   * 收获作物
   */
  harvest(plotId: number): { id: string; name: string; amount: number } | null {
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return null;

    const plot = lingzhi.farmPlots.find(p => p.plotId === plotId);
    if (!plot || !plot.seedId) return null;

    // 检查是否成熟
    if (Date.now() < plot.harvestAt) return null;

    const seedConfig = SEED_CONFIGS[plot.seedId];
    if (!seedConfig) return null;

    // 计算产量（随机范围 + 灵田等级加成：每级+10%）
    const levelBonus = 1 + plot.level * 0.1;
    const baseAmount = seedConfig.output.minAmount + Math.floor(Math.random() * (seedConfig.output.maxAmount - seedConfig.output.minAmount + 1));
    const amount = Math.floor(baseAmount * levelBonus);

    // 添加到背包
    addToInventory(this.state, seedConfig.output.id, seedConfig.output.name, amount, 'resource');

    // 清空灵田
    plot.seedId = null;
    plot.plantedAt = 0;
    plot.harvestAt = 0;

    // 自动补种（失败时不影响收获）
    if (plot.autoReplant) {
      this.plantSeed(plotId, seedConfig.id);
    }

    return { id: seedConfig.output.id, name: seedConfig.output.name, amount };
  }

  /**
   * 开辟新灵田
   */
  unlockPlot(): boolean {
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return false;
    if (lingzhi.farmPlots.length >= 12) return false;

    const cost = 1000 * Math.pow(2, lingzhi.farmPlots.length);
    if (this.state.currency.starCoins < cost) return false;

    this.state.currency.starCoins -= cost;
    lingzhi.farmPlots.push({
      plotId: lingzhi.farmPlots.length + 1,
      seedId: null,
      plantedAt: 0,
      harvestAt: 0,
      level: 0,
      autoReplant: false,
    });

    return true;
  }

  /**
   * 升级灵田（每级+10%产量加成，最高10级）
   *
   * Lv1-5：消耗木晶 + 灵液 + 星币
   * Lv6-7：消耗木晶 + 灵液 + 星币 + 星尘（星辰）
   * Lv8-9：消耗木晶 + 灵液 + 星币 + 星尘 + 虚空晶石
   * Lv10：消耗木晶 + 灵液 + 星币 + 星尘 + 虚空晶石（大幅）
   */
  upgradePlot(plotId: number): boolean {
    const lingzhi = this.state.planets.lingzhi;
    if (!lingzhi?.unlocked) return false;

    const plot = lingzhi.farmPlots.find(p => p.plotId === plotId);
    if (!plot || plot.level >= 10) return false;

    const nextLevel = plot.level + 1;

    // 基础消耗（所有等级通用）
    const woodCost = 50 * nextLevel;
    const liquidCost = 30 * nextLevel;
    const coinCost = 2000 * nextLevel;

    // 检查基础物资
    const woodItem = this.state.inventory.items['wood_crystal'];
    const liquidItem = this.state.inventory.items['spirit_liquid'];

    if (!woodItem || woodItem.quantity < woodCost) return false;
    if (!liquidItem || liquidItem.quantity < liquidCost) return false;
    if (this.state.currency.starCoins < coinCost) return false;

    // Lv6+ 额外消耗星尘
    if (nextLevel >= 6) {
      const dustCost = 20 * nextLevel;
      const dustItem = this.state.inventory.items['star_dust'];
      if (!dustItem || dustItem.quantity < dustCost) return false;
    }

    // Lv8+ 额外消耗虚空晶石
    if (nextLevel >= 8) {
      const crystalCost = 5 * nextLevel;
      const crystalItem = this.state.inventory.items['void_crystal'];
      if (!crystalItem || crystalItem.quantity < crystalCost) return false;
    }

    // 扣除消耗
    woodItem.quantity -= woodCost;
    liquidItem.quantity -= liquidCost;
    this.state.currency.starCoins -= coinCost;

    if (nextLevel >= 6) {
      const dustCost = 20 * nextLevel;
      const dustItem = this.state.inventory.items['star_dust'];
      if (dustItem) dustItem.quantity -= dustCost;
    }

    if (nextLevel >= 8) {
      const crystalCost = 5 * nextLevel;
      const crystalItem = this.state.inventory.items['void_crystal'];
      if (crystalItem) crystalItem.quantity -= crystalCost;
    }

    plot.level = nextLevel;
    return true;
  }

  /**
   * 获取灵田列表
   */
  getFarmPlots(): FarmPlot[] {
    const lingzhi = this.state.planets.lingzhi;
    return lingzhi?.farmPlots ?? [];
  }

  /**
   * 获取种子配置
   */
  getSeedConfigs(): SeedConfig[] {
    return Object.values(SEED_CONFIGS);
  }

}

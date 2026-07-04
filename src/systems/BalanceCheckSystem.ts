/**
 * 星渊仙途 - 经济平衡校验系统
 *
 * 职责：
 * - 校验商店商品价格合理性
 * - 验证货币（星币/灵石）产出/消耗平衡
 * - 检测经济异常（价格倒挂、通胀风险等）
 * - 生成平衡报告
 *
 * 设计参考：05-商店系统.md、11-数值平衡总表.md
 * 任务ID：4.7.3
 */

// ==================== 类型定义 ====================

/** 校验结果严重级别 */
type CheckLevel = 'info' | 'warning' | 'error';

/** 单条校验结果 */
interface CheckResult {
  level: CheckLevel;
  category: string;
  message: string;
  detail?: string;
}

/** 商品分析数据 */
interface ShopItemAnalysis {
  id: string;
  name: string;
  category: string;
  currency: 'starCoins' | 'spiritStones' | 'daoYun';
  totalPrice: number;
  giveItems: Record<string, number>;
  perUnitCost: Record<string, number>; // 每个产出物品的单价
  unlockLevel: number;
}

/** 怪物掉落分析 */
interface MonsterDropAnalysis {
  id: string;
  name: string;
  type: 'normal' | 'boss';
  level: number;
  planet: string;
  avgStarCoins: number;
  avgSpiritStones: number;
  refreshInterval?: number;
  coinsPerMinute?: number; // 每分钟平均产出
}

/** 经济指标 */
interface EconomyMetrics {
  levelTier: string;
  levelRange: [number, number];
  avgMonsterStarCoinsPerKill: number;
  avgBossStarCoinsPerKill: number;
  avgBossSpiritStonesPerKill: number;
  bossKillIntervalSec: number;
  estimatedStarCoinsPerMinute: number;
  estimatedSpiritStonesPerHour: number;
  shopItemAvgCost: number;
  /** 需要击杀多少只普通怪才能购买一个平均商品 */
  killsPerShopItem: number;
}

// ==================== 校验系统 ====================

export class BalanceCheckSystem {
  private shopData: any;
  private monsterData: any;

  constructor(shopData: any, monsterData: any) {
    this.shopData = shopData;
    this.monsterData = monsterData;
  }

  /**
   * 执行全部校验，返回结果列表
   */
  runAllChecks(): CheckResult[] {
    const results: CheckResult[] = [];

    results.push(...this.checkShopPriceConsistency());
    results.push(...this.checkResourcePackValue());
    results.push(...this.checkSpiritStoneShopBalance());
    results.push(...this.checkCurrencyFlowBalance());
    results.push(...this.checkUnlockLevelProgression());
    results.push(...this.checkEnhancementCostCurve());
    results.push(...this.checkEquipmentEconomy());
    results.push(...this.checkSetBonusBlueprintPrice());

    return results;
  }

  /**
   * 生成完整平衡报告（文本格式）
   */
  generateReport(): string {
    const results = this.runAllChecks();
    const metrics = this.calculateEconomyMetrics();

    const lines: string[] = [];
    lines.push('╔══════════════════════════════════════════════╗');
    lines.push('║         星渊仙途 - 经济平衡校验报告           ║');
    lines.push('╚══════════════════════════════════════════════╝');
    lines.push('');

    // 统计摘要
    const errors = results.filter(r => r.level === 'error');
    const warnings = results.filter(r => r.level === 'warning');
    const infos = results.filter(r => r.level === 'info');
    lines.push(`校验结果：${errors.length} 错误 | ${warnings.length} 警告 | ${infos.length} 信息`);
    lines.push('');

    // 经济指标
    lines.push('─── 各境界经济指标 ───');
    for (const m of metrics) {
      lines.push(`[${m.levelTier}] Lv${m.levelRange[0]}~${m.levelRange[1]}`);
      lines.push(`  普通怪平均掉落星币: ${m.avgMonsterStarCoinsPerKill.toFixed(0)}`);
      lines.push(`  Boss平均掉落星币: ${m.avgBossStarCoinsPerKill.toFixed(0)}`);
      lines.push(`  估算每分钟星币收入: ${m.estimatedStarCoinsPerMinute.toFixed(0)}`);
      lines.push(`  估算每小时灵石收入: ${m.estimatedSpiritStonesPerHour.toFixed(1)}`);
      lines.push(`  商店商品平均价格: ${m.shopItemAvgCost.toFixed(0)}`);
      lines.push(`  购买一件商品需击杀: ${m.killsPerShopItem.toFixed(1)} 只普通怪`);
      lines.push('');
    }

    // 校验结果明细
    lines.push('─── 校验结果明细 ───');
    for (const r of results) {
      const icon = r.level === 'error' ? '[错误]' : r.level === 'warning' ? '[警告]' : '[信息]';
      lines.push(`${icon} [${r.category}] ${r.message}`);
      if (r.detail) lines.push(`       ${r.detail}`);
    }

    lines.push('');
    lines.push('─── 经济平衡建议 ───');
    lines.push(...this.generateSuggestions(results, metrics));

    return lines.join('\n');
  }

  // ==================== 校验1：商店价格一致性 ====================

  private checkShopPriceConsistency(): CheckResult[] {
    const results: CheckResult[] = [];
    const items = this.analyzeShopItems();

    // 检查同类商品价格是否单调递增（按解锁等级）
    const byCategory = new Map<string, ShopItemAnalysis[]>();
    for (const item of items) {
      const list = byCategory.get(item.category) || [];
      list.push(item);
      byCategory.set(item.category, list);
    }

    for (const [cat, catItems] of byCategory) {
      // 按解锁等级排序
      const sorted = catItems.filter(i => i.currency === 'starCoins').sort((a, b) => a.unlockLevel - b.unlockLevel);

      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1]!;
        const curr = sorted[i]!;

        // 检查：同类资源包，高解锁等级应该更贵
        if (curr.totalPrice < prev.totalPrice) {
          results.push({
            level: 'warning',
            category: '价格一致性',
            message: `${curr.name}(${curr.totalPrice}星币) 比 ${prev.name}(${prev.totalPrice}星币) 便宜，但解锁等级更高`,
            detail: `分类: ${cat}, 解锁等级: ${curr.unlockLevel} vs ${prev.unlockLevel}`,
          });
        }
      }
    }

    // 检查：资源包单价是否合理
    for (const item of items) {
      for (const [giveId, giveAmount] of Object.entries(item.giveItems)) {
        const perUnit = item.totalPrice / giveAmount;
        if (item.currency === 'starCoins' && perUnit > 50000) {
          results.push({
            level: 'warning',
            category: '价格一致性',
            message: `${item.name} 中 ${giveId} 单价过高: ${perUnit.toFixed(0)}星币/个`,
            detail: `总价${item.totalPrice}, 数量${giveAmount}`,
          });
        }
      }
    }

    return results;
  }

  // ==================== 校验2：资源包性价比 ====================

  private checkResourcePackValue(): CheckResult[] {
    const results: CheckResult[] = [];
    const items = this.analyzeShopItems();

    // 检查同境界可购买的资源包之间的性价比
    // 比如：铁矿包 vs 铜矿包，铜矿更稀有但价格差异是否合理
    const resourceItems = items.filter(i =>
      i.category === 'resources' && i.currency === 'starCoins'
    );

    // 检查 per-unit cost 随解锁等级的增长率
    const sorted = resourceItems.sort((a, b) => a.unlockLevel - b.unlockLevel);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const curr = sorted[i]!;

      // 计算两个商品的每单位产出价格
      const prevAvgPerUnit = prev.totalPrice / Object.values(prev.giveItems).reduce((a, b) => a + b, 0);
      const currAvgPerUnit = curr.totalPrice / Object.values(curr.giveItems).reduce((a, b) => a + b, 0);

      const ratio = currAvgPerUnit / prevAvgPerUnit;
      const levelDiff = curr.unlockLevel - prev.unlockLevel;

      // 价格增长率过高（超过10倍但等级差距不超过20级）
      if (ratio > 10 && levelDiff <= 20) {
        results.push({
          level: 'info',
          category: '性价比',
          message: `${curr.name} 相比 ${prev.name} 单价增长 ${ratio.toFixed(1)}倍`,
          detail: `等级差距${levelDiff}级，单价: ${prevAvgPerUnit.toFixed(0)} → ${currAvgPerUnit.toFixed(0)}`,
        });
      }
    }

    // 检查：同一资源在不同包中的单价是否一致
    const resourceUnitCosts = new Map<string, number[]>();
    for (const item of resourceItems) {
      for (const [giveId, giveAmount] of Object.entries(item.giveItems)) {
        const perUnit = item.totalPrice / giveAmount;
        const costs = resourceUnitCosts.get(giveId) || [];
        costs.push(perUnit);
        resourceUnitCosts.set(giveId, costs);
      }
    }

    // 如果同一资源出现在多个包中，检查单价差异
    for (const [resourceId, costs] of resourceUnitCosts) {
      if (costs.length >= 2) {
        const minCost = Math.min(...costs);
        const maxCost = Math.max(...costs);
        const ratio = maxCost / minCost;
        if (ratio > 3) {
          results.push({
            level: 'warning',
            category: '性价比',
            message: `资源 ${resourceId} 在不同包中单价差异过大(${ratio.toFixed(1)}倍)`,
            detail: `最低${minCost.toFixed(0)}星币/个，最高${maxCost.toFixed(0)}星币/个`,
          });
        }
      }
    }

    return results;
  }

  // ==================== 校验3：灵石阁平衡 ====================

  private checkSpiritStoneShopBalance(): CheckResult[] {
    const results: CheckResult[] = [];
    const items = this.analyzeShopItems();

    const spiritItems = items.filter(i => i.currency === 'spiritStones');

    // 检查：灵石商品价格是否随解锁等级递增
    const sorted = spiritItems.sort((a, b) => a.unlockLevel - b.unlockLevel);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const curr = sorted[i]!;

      if (curr.totalPrice < prev.totalPrice) {
        results.push({
          level: 'warning',
          category: '灵石阁',
          message: `${curr.name}(${curr.totalPrice}灵石) 比 ${prev.name}(${prev.totalPrice}灵石) 便宜`,
          detail: `解锁等级: ${curr.unlockLevel} vs ${prev.unlockLevel}`,
        });
      }
    }

    // 检查：灵石商品的价格-数量比
    for (const item of spiritItems) {
      for (const [giveId, giveAmount] of Object.entries(item.giveItems)) {
        const perUnit = item.totalPrice / giveAmount;
        if (perUnit < 0.5) {
          results.push({
            level: 'info',
            category: '灵石阁',
            message: `${item.name} 中 ${giveId} 单价极低(${perUnit.toFixed(2)}灵石/个)，性价比过高`,
            detail: `总价${item.totalPrice}灵石, 数量${giveAmount}`,
          });
        }
      }
    }

    // 检查：强化石包的价值
    const enhanceStoneItem = spiritItems.find(i => i.id === 'enhancement_stone_pack');
    if (enhanceStoneItem) {
      const perStone = enhanceStoneItem.totalPrice / (enhanceStoneItem.giveItems['enhancementStone'] || 1);
      if (perStone < 0.5) {
        results.push({
          level: 'warning',
          category: '灵石阁',
          message: `强化石包价格偏低：${perStone.toFixed(2)}灵石/个，可能影响灵石消耗节奏`,
          detail: `总价${enhanceStoneItem.totalPrice}灵石，获得${enhanceStoneItem.giveItems['enhancementStone']}个强化石`,
        });
      }
    }

    return results;
  }

  // ==================== 校验4：货币产出/消耗平衡 ====================

  private checkCurrencyFlowBalance(): CheckResult[] {
    const results: CheckResult[] = [];
    const metrics = this.calculateEconomyMetrics();

    for (const m of metrics) {
      // 检查：购买一个商品需要的战斗次数是否合理
      // 理想范围：5~30只普通怪
      if (m.killsPerShopItem > 50) {
        results.push({
          level: 'warning',
          category: '货币平衡',
          message: `[${m.levelTier}] 购买一个商品平均需击杀${m.killsPerShopItem.toFixed(0)}只怪，可能过贵`,
          detail: `怪物平均掉落${m.avgMonsterStarCoinsPerKill.toFixed(0)}星币，商品平均价格${m.shopItemAvgCost.toFixed(0)}星币`,
        });
      }

      if (m.killsPerShopItem < 1) {
        results.push({
          level: 'warning',
          category: '货币平衡',
          message: `[${m.levelTier}] 购买一个商品平均仅需击杀${m.killsPerShopItem.toFixed(1)}只怪，可能过便宜`,
          detail: `可能导致货币过剩`,
        });
      }

      // 检查：Boss击杀间隔是否合理（不应该太长导致灵石收入过低）
      if (m.bossKillIntervalSec > 1800) { // 30分钟
        results.push({
          level: 'info',
          category: '货币平衡',
          message: `[${m.levelTier}] Boss刷新间隔${(m.bossKillIntervalSec / 60).toFixed(0)}分钟，灵石收入较慢`,
          detail: `估算每小时灵石收入: ${m.estimatedSpiritStonesPerHour.toFixed(1)}`,
        });
      }
    }

    // 检查：渡劫期Boss的星币掉落是否跳变过大
    const tribBosses = this.getMonsterAnalyses().filter(m =>
      m.type === 'boss' && m.level >= 51
    );
    const lateBosses = this.getMonsterAnalyses().filter(m =>
      m.type === 'boss' && m.level >= 41 && m.level <= 50
    );

    if (tribBosses.length > 0 && lateBosses.length > 0) {
      const maxLate = Math.max(...lateBosses.map(b => b.avgStarCoins));
      const minTrib = Math.min(...tribBosses.map(b => b.avgStarCoins));
      const jumpRatio = minTrib / maxLate;

      if (jumpRatio > 20) {
        results.push({
          level: 'warning',
          category: '货币平衡',
          message: `渡劫Boss星币掉落跳变过大：${jumpRatio.toFixed(0)}倍`,
          detail: `化神/渡劫Boss最高${maxLate}星币 → 渡劫Boss最低${minTrib}星币`,
        });
      }
    }

    return results;
  }

  // ==================== 校验5：解锁等级递进 ====================

  private checkUnlockLevelProgression(): CheckResult[] {
    const results: CheckResult[] = [];
    const items = this.analyzeShopItems();

    // 检查：是否有商品的解锁等级与其价格不匹配
    // 例如：低等级解锁但价格过高（以该等级的收入水平）
    for (const item of items) {
      if (item.currency !== 'starCoins') continue;

      const level = item.unlockLevel;
      const monstersAtLevel = this.getMonsterAnalyses().filter(m =>
        m.type === 'normal' && m.level >= level && m.level <= level + 10
      );

      if (monstersAtLevel.length === 0) continue;

      const avgDrop = monstersAtLevel.reduce((s, m) => s + m.avgStarCoins, 0) / monstersAtLevel.length;
      const killsNeeded = item.totalPrice / avgDrop;

      if (killsNeeded > 100 && level <= 30) {
        results.push({
          level: 'error',
          category: '解锁等级',
          message: `${item.name} 在Lv${level}解锁，但需击杀${killsNeeded.toFixed(0)}只同级怪才能购买`,
          detail: `价格${item.totalPrice}星币，同级怪平均掉落${avgDrop.toFixed(0)}星币`,
        });
      }
    }

    // 检查：商品解锁等级是否覆盖了所有境界阶段
    const unlockLevels = [...new Set(items.map(i => i.unlockLevel))].sort((a, b) => a - b);
    const gaps: string[] = [];
    for (let i = 1; i < unlockLevels.length; i++) {
      const prev = unlockLevels[i - 1]!;
      const curr = unlockLevels[i]!;
      const gap = curr - prev;
      if (gap > 20) {
        gaps.push(`Lv${prev}~Lv${curr}(${gap}级无新商品)`);
      }
    }
    if (gaps.length > 0) {
      results.push({
        level: 'info',
        category: '解锁等级',
        message: `商品解锁存在大段空白: ${gaps.join(', ')}`,
      });
    }

    return results;
  }

  // ==================== 校验6：强化消耗曲线 ====================

  private checkEnhancementCostCurve(): CheckResult[] {
    const results: CheckResult[] = [];

    // 基于 enhance-config.json 的公式：
    // 强化石 = 境界等级 × (1 + 强化等级 × 0.1)
    // 星币 = 100 × 境界等级² × 1.2^强化等级

    const checkLevels = [
      { realm: '练气', level: 5, enhance: 3 },
      { realm: '筑基', level: 15, enhance: 6 },
      { realm: '金丹', level: 25, enhance: 10 },
      { realm: '元婴', level: 35, enhance: 15 },
      { realm: '化神', level: 45, enhance: 20 },
    ];

    for (const { realm, level, enhance } of checkLevels) {
      const stonesCost = level * (1 + enhance * 0.1);
      const coinsCost = 100 * Math.pow(level, 2) * Math.pow(1.2, enhance);

      // 估算该境界Boss的平均星币掉落
      const bossesAtLevel = this.getMonsterAnalyses().filter(m =>
        m.type === 'boss' && m.level >= level - 5 && m.level <= level + 5
      );
      const avgBossDrop = bossesAtLevel.length > 0
        ? bossesAtLevel.reduce((s, m) => s + m.avgStarCoins, 0) / bossesAtLevel.length
        : 0;

      const bossKillsNeeded = avgBossDrop > 0 ? coinsCost / avgBossDrop : Infinity;

      results.push({
        level: 'info',
        category: '强化消耗',
        message: `[${realm}+${enhance}] 强化石${stonesCost.toFixed(0)}个，星币${coinsCost.toFixed(0)}`,
        detail: avgBossDrop > 0
          ? `需击杀${bossKillsNeeded.toFixed(1)}个Boss`
          : '无法估算Boss掉落',
      });

      // 检查：强化+15在元婴期是否过贵
      if (realm === '元婴' && enhance === 15 && bossKillsNeeded > 50) {
        results.push({
          level: 'warning',
          category: '强化消耗',
          message: `元婴期强化+15需击杀${bossKillsNeeded.toFixed(0)}个Boss，消耗偏高`,
          detail: `星币消耗${coinsCost.toFixed(0)}，Boss平均掉落${avgBossDrop.toFixed(0)}`,
        });
      }
    }

    return results;
  }

  // ==================== 校验7：装备打造/出售经济 ====================

  private checkEquipmentEconomy(): CheckResult[] {
    const results: CheckResult[] = [];

    // 装备出售价格表（与 EquipmentSystem 一致）
    const sellPrices: Record<string, number> = {
      common: 100, fine: 500, rare: 2000, epic: 8000,
      legendary: 30000, mythic: 100000, primordial: 300000, ancient: 500000,
    };

    // 打造概率表
    const craftProbs: Record<string, number> = {
      common: 0.40, fine: 0.30, rare: 0.18, epic: 0.09, legendary: 0.025, mythic: 0.005,
    };

    // 计算期望出售价值
    let expectedSellValue = 0;
    for (const [quality, prob] of Object.entries(craftProbs)) {
      expectedSellValue += (sellPrices[quality] ?? 0) * prob;
    }

    // 检查各境界装备打造成本 vs 期望出售价值
    const templates = this.shopData?._equipTemplates ?? {};
    const templateList = Object.values(templates) as Array<{
      id: string; name: string; realm: string;
      requiredMaterials: Record<string, number>; requiredStarCoins: number;
    }>;

    // 按境界分组
    const byRealm = new Map<string, typeof templateList>();
    for (const t of templateList) {
      const list = byRealm.get(t.realm) || [];
      list.push(t);
      byRealm.set(t.realm, list);
    }

    for (const [realm, realmTemplates] of byRealm) {
      const avgCraftCost = realmTemplates.reduce((s, t) => s + t.requiredStarCoins, 0) / realmTemplates.length;

      // 打造成本 vs 期望出售价值
      if (avgCraftCost > expectedSellValue * 5) {
        results.push({
          level: 'warning',
          category: '装备经济',
          message: `[${realm}] 打造成本(${avgCraftCost.toFixed(0)})远高于期望出售价值(${expectedSellValue.toFixed(0)})`,
          detail: `比率 ${(avgCraftCost / expectedSellValue).toFixed(1)}倍，出售回收率低`,
        });
      }

      // 打造成本过低（可能被刷金）
      if (avgCraftCost < expectedSellValue * 0.1 && avgCraftCost > 0) {
        results.push({
          level: 'warning',
          category: '装备经济',
          message: `[${realm}] 打造成本(${avgCraftCost.toFixed(0)})远低于期望出售价值(${expectedSellValue.toFixed(0)})`,
          detail: `可能被利用刷星币`,
        });
      }
    }

    return results;
  }

  // ==================== 校验8：套装蓝图价格 ====================

  private checkSetBonusBlueprintPrice(): CheckResult[] {
    const results: CheckResult[] = [];

    // 套装蓝图价格（从 set-bonus.json 读取）
    const setBonuses = this.shopData?._setBonuses ?? {};
    const setList = Object.values(setBonuses) as Array<{
      id: string; name: string; realm: string;
      blueprintSource?: { shop?: number; spiritStones?: number };
      craftCost?: Record<string, number>;
    }>;

    for (const set of setList) {
      if (!set.blueprintSource?.shop) continue;

      const blueprintPrice = set.blueprintSource.shop;
      const spiritStonePrice = set.blueprintSource.spiritStones ?? 0;

      // 检查蓝图价格是否随境界递增
      const prevSets = setList.filter(s =>
        s.blueprintSource?.shop && s.realm < set.realm
      );
      if (prevSets.length > 0) {
        const maxPrevPrice = Math.max(...prevSets.map(s => s.blueprintSource!.shop!));
        if (blueprintPrice < maxPrevPrice) {
          results.push({
            level: 'warning',
            category: '套装蓝图',
            message: `${set.name}蓝图价格(${blueprintPrice})低于前境界套装蓝图最高价(${maxPrevPrice})`,
            detail: `境界: ${set.realm}`,
          });
        }
      }

      // 检查蓝图价格与打造成本的比例
      if (set.craftCost) {
        const craftStarCoins = set.craftCost['starCoins'] ?? 0;
        if (craftStarCoins > 0) {
          const ratio = blueprintPrice / craftStarCoins;
          if (ratio > 5) {
            results.push({
              level: 'info',
              category: '套装蓝图',
              message: `${set.name}蓝图价格(${blueprintPrice})是打造星币(${craftStarCoins})的${ratio.toFixed(1)}倍`,
              detail: `蓝图可能过贵，影响玩家购买意愿`,
            });
          }
          if (ratio < 0.1) {
            results.push({
              level: 'info',
              category: '套装蓝图',
              message: `${set.name}蓝图价格(${blueprintPrice})仅是打造星币(${craftStarCoins})的${(ratio * 100).toFixed(0)}%`,
              detail: `蓝图过便宜，可能降低套装稀有感`,
            });
          }
        }
      }

      // 检查灵石蓝图价格
      if (spiritStonePrice > 0) {
        const prevSpiritStones = setList
          .filter(s => s.blueprintSource?.spiritStones && s.realm < set.realm)
          .map(s => s.blueprintSource!.spiritStones!);
        if (prevSpiritStones.length > 0) {
          const maxPrev = Math.max(...prevSpiritStones);
          if (spiritStonePrice < maxPrev) {
            results.push({
              level: 'warning',
              category: '套装蓝图',
              message: `${set.name}灵石蓝图价格(${spiritStonePrice})低于前境界最高(${maxPrev})`,
              detail: `境界: ${set.realm}`,
            });
          }
        }
      }
    }

    return results;
  }

  // ==================== 辅助方法 ====================

  /** 分析商店商品 */
  private analyzeShopItems(): ShopItemAnalysis[] {
    const items: ShopItemAnalysis[] = [];
    const categories = this.shopData?.categories ?? {};

    for (const [catId, cat] of Object.entries(categories) as [string, any][]) {
      const catItems = cat.items ?? {};
      for (const [itemId, item] of Object.entries(catItems) as [string, any][]) {
        const currency = cat.currency
          ?? (item.price?.spiritStones ? 'spiritStones'
            : item.price?.daoYun ? 'daoYun'
              : 'starCoins');

        const totalPrice = currency === 'spiritStones'
          ? (item.price?.spiritStones ?? 0)
          : currency === 'daoYun'
            ? (item.price?.daoYun ?? 0)
            : (item.price?.starCoins ?? 0);

        const giveItems = item.giveItems ?? {};
        const perUnitCost: Record<string, number> = {};
        for (const [giveId, giveAmount] of Object.entries(giveItems) as [string, number][]) {
          perUnitCost[giveId] = totalPrice / giveAmount;
        }

        items.push({
          id: itemId,
          name: item.name ?? itemId,
          category: catId,
          currency,
          totalPrice,
          giveItems,
          perUnitCost,
          unlockLevel: item.unlockCondition?.level ?? 0,
        });
      }
    }

    return items;
  }

  /** 获取怪物掉落分析 */
  private getMonsterAnalyses(): MonsterDropAnalysis[] {
    const analyses: MonsterDropAnalysis[] = [];

    // 普通怪物
    const monsters = this.monsterData?.monsters ?? {};
    for (const [id, m] of Object.entries(monsters) as [string, any][]) {
      const drops = m.drops ?? {};
      const avgStarCoins = drops.starCoins
        ? (drops.starCoins.min + drops.starCoins.max) / 2
        : 0;

      analyses.push({
        id,
        name: m.name ?? id,
        type: 'normal',
        level: m.level ?? 0,
        planet: m.planet ?? '',
        avgStarCoins,
        avgSpiritStones: 0,
      });
    }

    // Boss
    const bosses = this.monsterData?.bosses ?? {};
    for (const [id, b] of Object.entries(bosses) as [string, any][]) {
      const drops = b.drops ?? [];
      let avgStarCoins = 0;
      let avgSpiritStones = 0;

      for (const drop of drops) {
        if (drop.id === 'starCoins') {
          avgStarCoins = (drop.min + drop.max) / 2;
        }
        if (drop.id === 'spiritStones') {
          avgSpiritStones = ((drop.min + drop.max) / 2) * (drop.chance ?? 1);
        }
      }

      const refreshSec = b.refreshInterval ?? 300;
      const coinsPerMinute = avgStarCoins / (refreshSec / 60);

      analyses.push({
        id,
        name: b.name ?? id,
        type: 'boss',
        level: b.level ?? 0,
        planet: b.planet ?? '',
        avgStarCoins,
        avgSpiritStones,
        refreshInterval: refreshSec,
        coinsPerMinute,
      });
    }

    return analyses;
  }

  /** 计算各境界经济指标 */
  private calculateEconomyMetrics(): EconomyMetrics[] {
    const monsters = this.getMonsterAnalyses();
    const shopItems = this.analyzeShopItems();

    const tiers: { name: string; range: [number, number] }[] = [
      { name: '练气', range: [1, 10] },
      { name: '筑基', range: [11, 20] },
      { name: '金丹', range: [21, 30] },
      { name: '元婴', range: [31, 40] },
      { name: '化神', range: [41, 50] },
      { name: '渡劫', range: [51, 60] },
    ];

    return tiers.map(tier => {
      const normalMonsters = monsters.filter(m =>
        m.type === 'normal' && m.level >= tier.range[0] && m.level <= tier.range[1]
      );
      const bosses = monsters.filter(m =>
        m.type === 'boss' && m.level >= tier.range[0] && m.level <= tier.range[1]
      );
      const tierShopItems = shopItems.filter(i =>
        i.currency === 'starCoins' && i.unlockLevel >= tier.range[0] && i.unlockLevel <= tier.range[1]
      );

      const avgMonsterStarCoins = normalMonsters.length > 0
        ? normalMonsters.reduce((s, m) => s + m.avgStarCoins, 0) / normalMonsters.length
        : 0;

      const avgBossStarCoins = bosses.length > 0
        ? bosses.reduce((s, m) => s + m.avgStarCoins, 0) / bosses.length
        : 0;

      const avgBossSpiritStones = bosses.length > 0
        ? bosses.reduce((s, m) => s + m.avgSpiritStones, 0) / bosses.length
        : 0;

      const avgBossInterval = bosses.length > 0
        ? bosses.reduce((s, m) => s + (m.refreshInterval ?? 300), 0) / bosses.length
        : 300;

      // 估算每分钟收入：假设每3秒击杀一只普通怪 + 按Boss间隔分摊Boss收入
      const normalCoinsPerMin = avgMonsterStarCoins * 20; // 每分钟20只
      const bossCoinsPerMin = avgBossStarCoins / (avgBossInterval / 60);
      const estimatedStarCoinsPerMinute = normalCoinsPerMin + bossCoinsPerMin;

      const estimatedSpiritStonesPerHour = bosses.length > 0
        ? (avgBossSpiritStones * (3600 / avgBossInterval))
        : 0;

      const avgShopCost = tierShopItems.length > 0
        ? tierShopItems.reduce((s, i) => s + i.totalPrice, 0) / tierShopItems.length
        : 0;

      const killsPerShopItem = avgMonsterStarCoins > 0 ? avgShopCost / avgMonsterStarCoins : 0;

      return {
        levelTier: tier.name,
        levelRange: tier.range,
        avgMonsterStarCoinsPerKill: avgMonsterStarCoins,
        avgBossStarCoinsPerKill: avgBossStarCoins,
        avgBossSpiritStonesPerKill: avgBossSpiritStones,
        bossKillIntervalSec: avgBossInterval,
        estimatedStarCoinsPerMinute,
        estimatedSpiritStonesPerHour,
        shopItemAvgCost: avgShopCost,
        killsPerShopItem,
      };
    });
  }

  /** 生成优化建议 */
  private generateSuggestions(results: CheckResult[], metrics: EconomyMetrics[]): string[] {
    const suggestions: string[] = [];

    // 基于校验结果生成建议
    const errors = results.filter(r => r.level === 'error');
    const warnings = results.filter(r => r.level === 'warning');

    if (errors.length === 0 && warnings.length === 0) {
      suggestions.push('经济体系整体平衡，无需紧急调整。');
    }

    // 基于经济指标的建议
    for (const m of metrics) {
      if (m.killsPerShopItem > 30) {
        suggestions.push(`建议降低${m.levelTier}期商品价格或提高怪物星币掉落，当前需${m.killsPerShopItem.toFixed(0)}次击杀购买一件商品。`);
      }
      if (m.killsPerShopItem < 2 && m.levelRange[0] > 10) {
        suggestions.push(`${m.levelTier}期商品可能过便宜（${m.killsPerShopItem.toFixed(1)}次击杀即可购买），考虑适当提价。`);
      }
    }

    // 渡劫Boss跳变建议
    const tribJump = results.find(r => r.message.includes('跳变'));
    if (tribJump) {
      suggestions.push('建议将渡劫Boss星币掉落分段设置，避免与化神Boss差距过大造成通胀。');
    }

    if (suggestions.length === 0) {
      suggestions.push('无特别建议。');
    }

    return suggestions;
  }
}

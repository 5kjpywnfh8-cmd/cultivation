/**
 * 星渊仙途 - 存档系统
 *
 * 职责：
 * - save(state): 序列化为 JSON 写入 localStorage
 * - load(): 读取 JSON 反序列化，校验版本并执行迁移
 * - 自动存档：每30秒 + 页面关闭前
 * - 离线收益结算：战斗/采集/生产/灵田 四档系数
 * - 离线自动探索：随机星球发现
 * - 存档导入/导出
 *
 * 设计参考：补充-存档数据结构.md、09-存档系统设计.md 第五节"离线收益计算函数"
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import { createNewPlayerState } from '../core/GameState';
import type { ResourceSystem } from './ResourceSystem';
import type { FarmSystem } from './FarmSystem';
import type { RandomPlanetSystem } from './RandomPlanetSystem';

const SAVE_KEY = 'xingyan_xiantu_save';
const BACKUP_PREFIX = 'xingyan_backup_';
const CHECKSUM_KEY = 'xingyan_checksum';
const SAVE_VERSION = 1;

/** 简单 CRC32 校验（用于存档完整性检查） */
function crc32(str: string): string {
  let hash = 0xFFFFFFFF;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    for (let j = 0; j < 8; j++) {
      hash = (hash >>> 1) ^ (hash & 1 ? 0xEDB88320 : 0);
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 离线收益分类系数（设计文档 01-游戏核心设计.md §6 离线收益公式） */
const COMBAT_OFFLINE_COEFF = 0.2;      // 自动战斗：20%
const PRODUCTION_OFFLINE_COEFF = 0.5;  // 建筑生产：50%
const FARM_OFFLINE_COEFF = 1.0;        // 灵田：100%
const STAR_YUAN_OFFLINE_COEFF = 0.3;   // 星元获取：30%

/** 资源 ID → 中文名映射（离线收益物品创建用） */
const RESOURCE_NAME_MAP: Record<string, string> = {
  iron_ore: '玄铁矿',
  copper_ore: '赤铜矿',
  spirit_herb: '灵草',
  star_dust: '星尘',
  void_crystal: '虚空晶石',
  refined_iron: '精炼铁',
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
  fire_crystal: '火晶',
  lava_essence: '熔岩精华',
  earth_fire: '地火',
  ice_stone: '冰石',
  ice_soul: '冰魂',
  frost_essence: '霜华',
  chaos_stone: '混沌石',
  void_vine: '虚藤',
  dao_fragment: '道碎片',
  wind_stone: '风石',
  cloud_crystal: '云晶',
  sky_water: '天水',
  abyss_stone: '深渊石',
  chaos_origin: '混沌本源',
  void_essence: '虚空精华',
};

export class SaveSystem implements GameSystem {
  readonly name = 'Save';

  private state: PlayerState;
  private events: EventBus;
  private resourceSystem?: ResourceSystem;
  private farmSystem?: FarmSystem;
  private randomPlanetSystem?: RandomPlanetSystem;

  constructor(
    state: PlayerState,
    events: EventBus,
    resourceSystem?: ResourceSystem,
    farmSystem?: FarmSystem,
  ) {
    this.state = state;
    this.events = events;
    this.resourceSystem = resourceSystem;
    this.farmSystem = farmSystem;
  }

  /**
   * 注入随机星球系统（用于离线自动探索计算）
   */
  setRandomPlanetSystem(system: RandomPlanetSystem): void {
    this.randomPlanetSystem = system;
  }

  update(_dt: number): void {}

  /**
   * 计算离线收益
   *
   * 公式：收益 = 基础速率 × 离线系数 × 蓝图倍率 × 周目倍率 × min(离线时长, 境界上限)
   *
   * 离线系数（设计文档 01-游戏核心设计.md §6）：
   * - 自动战斗（星币）: 20%
   * - 资源采集: 50%
   * - 建筑生产: 50%
   * - 灵田: 100%
   * - 星元获取: 30%
   *
   * 蓝图倍率：offlineConfig.offlineMultiplier（默认 0.5，蓝图可升级至 1.0）
   * 周目倍率：cycle.dropMultiplier（星币）/ cycle.starYuanMultiplier（星元）
   */
  calculateOfflineRewards(): {
    offlineMinutes: number;
    rawOfflineMinutes: number;
    starCoins: number;
    starYuan: number;
    resources: Record<string, number>;
    farmHarvests: Record<string, number>;
    breakdown: {
      combatStarCoins: number;
      gatherResources: Record<string, number>;
      productionItems: Record<string, number>;
      farmItems: Record<string, number>;
      realmStarYuan: number;
    };
    offlineDiscoveries?: number;
  } | null {
    const lastOnline = this.state.lastOnlineAt;
    if (!lastOnline) return null;

    const now = Date.now();
    const offlineMs = now - lastOnline;
    if (offlineMs <= 0) return null;
    const rawOfflineMinutes = Math.floor(offlineMs / 60000);

    if (rawOfflineMinutes < 1) return null;

    // 离线上限：使用 offlineConfig.maxOfflineSeconds（由 RealmSystem 按境界维护）
    const maxMinutes = Math.floor(this.state.offlineConfig.maxOfflineSeconds / 60);
    const cappedMinutes = Math.min(rawOfflineMinutes, maxMinutes);
    const cappedSeconds = cappedMinutes * 60;

    // 蓝图离线倍率（默认 0.5，蓝图可升级至 1.0）
    const blueprintMultiplier = this.state.offlineConfig.offlineMultiplier;

    // 周目倍率
    const dropMultiplier = this.state.cycle.dropMultiplier;
    const starYuanMultiplier = this.state.cycle.starYuanMultiplier;

    // ========== 1. 战斗星币收益（离线系数 20%）==========
    const baseStarCoinsPerMin = 50 + this.state.realm.level * 30;
    const combatStarCoins = Math.floor(
      baseStarCoinsPerMin * cappedMinutes * COMBAT_OFFLINE_COEFF * blueprintMultiplier * dropMultiplier,
    );

    // ========== 2. 星元收益（离线系数 30%）==========
    const baseStarYuanPerMin = 10 + this.state.realm.level * 5;
    const realmStarYuan = Math.floor(
      baseStarYuanPerMin * cappedMinutes * STAR_YUAN_OFFLINE_COEFF * blueprintMultiplier * starYuanMultiplier,
    );

    // ========== 3. 资源采集收益（由 ResourceSystem 计算，其内部已应用离线系数 50%）==========
    const gatherResources: Record<string, number> = this.resourceSystem
      ? this.resourceSystem.calculateOfflineEarnings(cappedSeconds)
      : {};

    // ========== 4. 生产队列离线完成（离线系数 50%）==========
    const productionItems: Record<string, number> = {};
    if (this.state.offlineConfig.autoProduce) {
      for (const device of Object.values(this.state.devices)) {
        if (device.level === 0) continue;

        const completedIndices: number[] = [];
        for (let i = 0; i < device.queue.length; i++) {
          const item = device.queue[i];
          if (item && item.finishAt <= now) {
            const amount = Math.floor(
              item.quantity * PRODUCTION_OFFLINE_COEFF * blueprintMultiplier,
            );
            if (amount > 0) {
              productionItems[item.outputName] =
                (productionItems[item.outputName] ?? 0) + amount;
            }
            completedIndices.push(i);
          }
        }

        // 从队列中移除已完成的项（倒序删除避免索引错乱）
        for (let i = completedIndices.length - 1; i >= 0; i--) {
          const idx = completedIndices[i];
          if (idx !== undefined) {
            device.queue.splice(idx, 1);
          }
        }
      }
    }

    // ========== 5. 灵田离线收获（离线系数 100%）==========
    const farmItems: Record<string, number> = {};
    if (this.state.offlineConfig.autoHarvest && this.farmSystem) {
      const lingzhi = this.state.planets.lingzhi;
      if (lingzhi?.unlocked) {
        for (const plot of lingzhi.farmPlots) {
          if (!plot.seedId) continue;

          const seedConfig = this.farmSystem.getSeedConfigs().find(s => s.id === plot.seedId);
          if (!seedConfig) continue;

          const growMs = seedConfig.growTime * 1000;
          if (growMs <= 0) continue;

          // 计算离线期间完整成熟了几个周期（基准时间排除已成熟时段）
          const baseTime = Math.max(plot.plantedAt, lastOnline);
          const elapsedMs = now - baseTime;
          const cyclesCompleted = Math.floor(elapsedMs / growMs);
          if (cyclesCompleted <= 0) continue;

          // 灵田等级加成（与 FarmSystem 的设计倍率表保持一致）
          const levelBonus = this.farmSystem.getPlotYieldMultiplier(plot.level);
          // 使用随机产量平均值
          const avgAmount =
            (seedConfig.output.minAmount + seedConfig.output.maxAmount) / 2;
          const totalAmount = Math.floor(
            avgAmount * levelBonus * cyclesCompleted * FARM_OFFLINE_COEFF * blueprintMultiplier,
          );

          if (totalAmount > 0) {
            farmItems[seedConfig.output.id] =
              (farmItems[seedConfig.output.id] ?? 0) + totalAmount;
          }

          // 推进灵田到最后一个完整周期结束后
          const lastCycleStart = plot.plantedAt + cyclesCompleted * growMs;
          plot.plantedAt = lastCycleStart;
          plot.harvestAt = lastCycleStart + growMs;
        }
      }
    }

    // ========== 合并所有资源 ==========
    const resources: Record<string, number> = {};
    for (const [id, amount] of Object.entries(gatherResources)) {
      if (amount > 0) resources[id] = amount;
    }
    for (const [id, amount] of Object.entries(productionItems)) {
      resources[id] = (resources[id] ?? 0) + amount;
    }
    for (const [id, amount] of Object.entries(farmItems)) {
      resources[id] = (resources[id] ?? 0) + amount;
    }

    const breakdown = {
      combatStarCoins,
      gatherResources: { ...gatherResources },
      productionItems: { ...productionItems },
      farmItems: { ...farmItems },
      realmStarYuan,
    };

    // 写入 pendingOfflineRewards 供 UI 展示和断线恢复
    this.state.pendingOfflineRewards = {
      offlineSeconds: cappedSeconds,
      resources,
      starCoins: combatStarCoins,
      starYuan: realmStarYuan,
      farmHarvests: { ...farmItems },
      claimed: false,
    };

    // 离线自动探索：模拟离线期间的星球发现（25%/小时概率）
    let offlineDiscoveries = 0;
    if (this.randomPlanetSystem) {
      offlineDiscoveries = this.randomPlanetSystem.calculateOfflineDiscoveryCount(cappedSeconds);
      this.randomPlanetSystem.applyOfflineDiscoveries(offlineDiscoveries);
    }

    const rewards = {
      offlineMinutes: cappedMinutes,
      rawOfflineMinutes,
      starCoins: combatStarCoins,
      starYuan: realmStarYuan,
      resources,
      farmHarvests: { ...farmItems },
      breakdown,
      ...(offlineDiscoveries > 0 ? { offlineDiscoveries } : {}),
    };

    return rewards;
  }

  /**
   * 领取离线收益
   *
   * 优先使用 calculateOfflineRewards() 写入的 pendingOfflineRewards，
   * 避免重复计算导致展示值和领取值不一致。
   */
  claimOfflineRewards(): boolean {
    // 优先使用已计算的 pendingOfflineRewards，避免重复计算
    const pending = this.state.pendingOfflineRewards;
    if (!pending || pending.claimed) {
      // Fallback：pending 不存在或已领取时重新计算
      const calculated = this.calculateOfflineRewards();
      if (!calculated || !this.state.pendingOfflineRewards) return false;
    }

    const rewards = this.state.pendingOfflineRewards!;
    if (!rewards || rewards.claimed) return false;

    this.state.currency.starCoins += rewards.starCoins;
    this.state.realm.starYuan += rewards.starYuan;

    // 添加离线资源到背包
    for (const [itemId, amount] of Object.entries(rewards.resources)) {
      if (amount <= 0) continue;
      const existing = this.state.inventory.items[itemId];
      if (existing) {
        existing.quantity += amount;
      } else {
        this.state.inventory.items[itemId] = {
          id: itemId, name: RESOURCE_NAME_MAP[itemId] ?? itemId, type: 'resource',
          quantity: amount, maxStack: 0,
        };
      }
    }

    // 更新统计（OfflineRewards 使用 offlineSeconds）
    this.state.stats_log.totalOfflineSeconds += rewards.offlineSeconds;
    this.state.stats_log.totalStarCoinsEarned += rewards.starCoins;

    // 标记已领取
    rewards.claimed = true;

    this.state.lastOnlineAt = Date.now();
    this.events.emit('offline:claimed', rewards);
    return true;
  }

  /**
   * 保存存档到 localStorage
   */
  save(): boolean {
    try {
      this.state.lastSavedAt = Date.now();
      // 保存时更新 lastOnlineAt，防止在线时长被计入离线收益
      this.state.lastOnlineAt = Date.now();
      const serialized = JSON.stringify(this.state);

      // 计算并存储 CRC32 校验和
      const checksum = crc32(serialized);
      localStorage.setItem(CHECKSUM_KEY, checksum);

      // 写入主存档
      localStorage.setItem(SAVE_KEY, serialized);

      // 写入备份
      const backupKey = `${BACKUP_PREFIX}${this.state.lastSavedAt}`;
      localStorage.setItem(backupKey, serialized);

      // 清理旧备份（保留3个）
      this.pruneOldBackups(3);

      this.events.emit('save:completed', { timestamp: this.state.lastSavedAt });
      return true;
    } catch (e) {
      console.error('[存档] 保存失败:', e);
      return false;
    }
  }

  /**
   * 从 localStorage 加载存档
   */
  load(): PlayerState | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;

      // 校验 CRC32 完整性
      const storedChecksum = localStorage.getItem(CHECKSUM_KEY);
      if (storedChecksum) {
        const computedChecksum = crc32(raw);
        if (storedChecksum !== computedChecksum) {
          console.warn('[存档] 校验和不匹配，存档可能已损坏，尝试从备份恢复');
          return this.loadFromBackup();
        }
      }

      const parsed = JSON.parse(raw) as Partial<PlayerState>;
      const migrated = this.migrateIfNeeded(parsed);

      if (!this.validate(migrated)) {
        console.warn('[存档] 数据校验失败，尝试从备份恢复');
        return this.loadFromBackup();
      }

      return migrated;
    } catch (e) {
      console.error('[存档] 加载失败:', e);
      return this.loadFromBackup();
    }
  }

  /**
   * 版本迁移
   *
   * 始终与默认值合并，确保新增字段有默认值
   */
  private migrateIfNeeded(data: Partial<PlayerState>): PlayerState {
    try {
      const defaults = createNewPlayerState();
      const merged = this.deepMerge(defaults, data) as PlayerState;
      merged.version = SAVE_VERSION;
      return merged;
    } catch (e) {
      console.warn('[存档] 迁移失败，尝试从备份恢复:', e);
      const backup = this.loadFromBackup();
      if (backup) return backup;
      // 备份也失败时返回全新的初始状态
      return createNewPlayerState();
    }
  }

  /**
   * 深度合并
   */
  private deepMerge(target: unknown, source: unknown): unknown {
    if (source === null || source === undefined) return target;
    if (typeof source !== 'object' || typeof target !== 'object') return source;
    if (Array.isArray(source)) return source;

    const result: Record<string, unknown> = { ...(target as Record<string, unknown>) };
    const sourceObj = source as Record<string, unknown>;

    for (const key of Object.keys(sourceObj)) {
      if (
        key in result &&
        typeof result[key] === 'object' &&
        !Array.isArray(result[key])
      ) {
        result[key] = this.deepMerge(result[key], sourceObj[key]);
      } else {
        result[key] = sourceObj[key];
      }
    }

    return result;
  }

  /**
   * 数据校验
   *
   * 检查关键字段存在且类型正确，防止损坏存档导致运行时错误
   */
  private validate(state: Partial<PlayerState>): state is PlayerState {
    if (!state || typeof state !== 'object') return false;
    if (typeof state.version !== 'number') return false;

    // 境界
    if (!state.realm || typeof state.realm.level !== 'number') return false;
    if (state.realm.level < 1) return false;

    // 货币
    if (!state.currency || typeof state.currency.starCoins !== 'number') return false;
    if (state.currency.starCoins < 0) return false;

    // 星球
    if (!state.planets) return false;

    // 属性
    if (!state.stats || typeof state.stats.attack !== 'number') return false;

    // 基础属性
    if (!state.baseStats || typeof state.baseStats.attack !== 'number') return false;

    // 背包
    if (!state.inventory) return false;

    // 装备
    if (!state.equippedGear) return false;

    return true;
  }

  /**
   * 从备份恢复
   */
  private loadFromBackup(): PlayerState | null {
    const backups: { key: string; timestamp: number }[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BACKUP_PREFIX)) {
        const ts = parseInt(key.replace(BACKUP_PREFIX, ''), 10);
        if (!isNaN(ts)) backups.push({ key, timestamp: ts });
      }
    }

    if (backups.length === 0) return null;

    // 按时间戳降序
    backups.sort((a, b) => b.timestamp - a.timestamp);

    for (const backup of backups) {
      try {
        const raw = localStorage.getItem(backup.key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<PlayerState>;
        const migrated = this.migrateIfNeeded(parsed);
        if (this.validate(migrated)) {
          console.warn(`[存档] 从备份 ${backup.key} 恢复成功`);
          return migrated;
        }
      } catch {
        // skip invalid backup
      }
    }

    return null;
  }

  /**
   * 清理旧备份
   */
  private pruneOldBackups(keepCount: number): void {
    const backups: { key: string; timestamp: number }[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BACKUP_PREFIX)) {
        const ts = parseInt(key.replace(BACKUP_PREFIX, ''), 10);
        if (!isNaN(ts)) backups.push({ key, timestamp: ts });
      }
    }

    if (backups.length <= keepCount) return;

    backups.sort((a, b) => b.timestamp - a.timestamp);
    for (let i = keepCount; i < backups.length; i++) {
      const backup = backups[i];
      if (backup) localStorage.removeItem(backup.key);
    }
  }

  /**
   * 删除存档
   */
  deleteSave(): void {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(CHECKSUM_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BACKUP_PREFIX)) keysToRemove.push(key);
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  }

  /**
   * 导出存档为 JSON 字符串
   */
  exportSave(): string {
    return JSON.stringify(this.state, null, 2);
  }

  /**
   * 从 JSON 字符串导入存档
   */
  importSave(json: string): PlayerState | null {
    try {
      const parsed = JSON.parse(json);
      const migrated = this.migrateIfNeeded(parsed);
      if (!this.validate(migrated)) return null;
      return migrated;
    } catch {
      return null;
    }
  }

  /**
   * 绑定自动保存事件（页面关闭/切后台）
   * @param onBeforeSave 可选的存档前回调（用于同步各系统内存态到 state）
   */
  bindAutoSaveEvents(onBeforeSave?: () => void): void {
    window.addEventListener('beforeunload', () => {
      onBeforeSave?.();
      this.save();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        onBeforeSave?.();
        this.save();
      }
    });
  }

  /**
   * 清除所有存档数据（主存档+备份）
   */
  clearAll(): void {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(CHECKSUM_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BACKUP_PREFIX)) keysToRemove.push(key);
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {}
}

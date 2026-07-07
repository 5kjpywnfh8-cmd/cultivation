/**
 * 星渊仙途 - 境界修炼系统
 *
 * 职责：
 * - 管理当前境界等级、星元累积、突破逻辑
 * - update(dt) 中按公式累积星元
 * - 突破时校验星元是否足够，触发 realm:changed 事件
 * - 提供境界属性查询接口
 *
 * 设计参考：01-游戏核心设计.md、04-装备系统.md 境界基数
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, RealmName } from '../core/GameState';
import { addCappedStarYuan } from '../utils/realmProgress';

/** 境界属性数据 */
export interface RealmStats {
  level: number;
  realm: RealmName;
  tier: number;
  attack: number;
  defense: number;
  hp: number;
  starYuanCost: number;
}

/** 境界配置表项 */
interface RealmLevelData {
  level: number;
  realm: string;
  tier: number;
  attack: number;
  defense: number;
  hp: number;
  starYuanCost: number;
}

/** 境界名到等级范围的映射 */
const REALM_RANGES: { realm: RealmName; minLevel: number; maxLevel: number }[] = [
  { realm: '练气', minLevel: 1, maxLevel: 10 },
  { realm: '筑基', minLevel: 11, maxLevel: 20 },
  { realm: '金丹', minLevel: 21, maxLevel: 30 },
  { realm: '元婴', minLevel: 31, maxLevel: 40 },
  { realm: '化神', minLevel: 41, maxLevel: 50 },
  { realm: '渡劫', minLevel: 51, maxLevel: 60 },
  { realm: '无限', minLevel: 61, maxLevel: Infinity },
];

export class RealmSystem implements GameSystem {
  readonly name = 'Realm';

  private state: PlayerState;
  private events: EventBus;
  private realmData: RealmLevelData[];

  /** 基础星元获取速率（每秒） */
  private baseStarYuanRate = 1;
  /** 套装加成回调（由外部注入） */
  getSetBonus: ((effectType: string) => number) | null = null;
  /** 称号/成就加成回调（由外部注入） */
  getTitleBonus: ((effectType: string) => number) | null = null;
  /** 科技加成回调（由外部注入） */
  getTechBonus: ((effectType: string) => number) | null = null;
  /** 最终属性重算回调（由装备/套装/称号等聚合系统注入） */
  recalculateFinalStats: (() => void) | null = null;

  constructor(state: PlayerState, events: EventBus, realmData: RealmLevelData[]) {
    this.state = state;
    this.events = events;
    this.realmData = realmData;
  }

  /**
   * 每帧更新：累积星元
   */
  update(dt: number): void {
    const rate = this.getStarYuanRate();
    const gain = rate * dt;

    addCappedStarYuan(this.state.realm, gain);

    // 检查是否可以突破（仅提示，不自动突破）
    if (this.state.realm.starYuan >= this.state.realm.starYuanToNext) {
      this.events.emit('realm:canBreakthrough', {
        level: this.state.realm.level,
        realm: this.state.realm.realm,
        tier: this.state.realm.tier,
      });
    }
  }

  /**
   * 获取当前境界属性
   *
   * 61级及以上使用无限境界公式：
   * 属性 = 基数 × 1.05^(level-61)
   * 星元需求 = 3,000,000,000 × 1.10^(level-61)
   */
  getRealmStats(level: number): RealmStats | null {
    // 先查找固定数据
    const data = this.realmData.find(d => d.level === level);
    if (data) {
      return {
        level: data.level,
        realm: data.realm as RealmName,
        tier: data.tier,
        attack: data.attack,
        defense: data.defense,
        hp: data.hp,
        starYuanCost: data.starYuanCost,
      };
    }

    // 无限境界（61+）：动态计算
    if (level >= 61) {
      const baseLevel = 61;
      const diff = level - baseLevel;
      const baseAttack = 2000000;
      const baseDefense = 1000000;
      const baseHp = 8000000;
      const baseStarYuanCost = 3000000000;

      return {
        level,
        realm: '无限' as RealmName,
        tier: level - 60,
        attack: Math.floor(baseAttack * Math.pow(1.05, diff)),
        defense: Math.floor(baseDefense * Math.pow(1.05, diff)),
        hp: Math.floor(baseHp * Math.pow(1.05, diff)),
        starYuanCost: Math.floor(baseStarYuanCost * Math.pow(1.10, diff)),
      };
    }

    return null;
  }

  /**
   * 获取当前境界属性（快捷方法）
   */
  getCurrentStats(): RealmStats | null {
    return this.getRealmStats(this.state.realm.level);
  }

  /**
   * 获取星元获取速率（每秒）
   *
   * 公式：基础速率 × (1 + 境界加成) × (1 + 功法加成) × (1 + 套装加成)
   *   × (1 + 称号/成就加成) × (1 + 科技加成) × 周目倍率
   */
  getStarYuanRate(): number {
    const realmMultiplier = 1 + this.state.realm.level * 0.5;
    let rate = this.baseStarYuanRate * realmMultiplier;

    // 功法加成（乘法叠加）
    const cultivationSkills = [
      { id: 'gathering_art', bonus: 0.10 },
      { id: 'spirit_focus', bonus: 0.20 },
      { id: 'harmony_art', bonus: 0.30 },
      { id: 'dao_heart', bonus: 0.50 },
    ];

    let skillMultiplier = 1.0;
    for (const skill of cultivationSkills) {
      const s = this.state.skills[skill.id];
      if (s?.status === 'learned') {
        skillMultiplier *= (1 + skill.bonus);
      }
    }
    rate *= skillMultiplier;

    // 套装加成（星元获取词条）
    const starYuanGainBonus = this.getSetBonus ? this.getSetBonus('starYuanGain') : 0;
    rate *= (1 + starYuanGainBonus);

    const titleBonus = this.getTitleBonus ? this.getTitleBonus('starYuanGain') : 0;
    rate *= (1 + titleBonus);

    const techBonus = this.getTechBonus ? this.getTechBonus('starYuanGain') : 0;
    rate *= (1 + techBonus);

    // 周目星元倍率
    rate *= this.state.cycle.starYuanMultiplier;

    return rate;
  }

  /**
   * 境界突破
   *
   * 消耗星元、更新等级、触发事件、校验新境界解锁内容。
   * 返回是否突破成功。
   */
  breakthrough(): boolean {
    const realm = this.state.realm;

    // 检查是否满星元
    if (realm.starYuan < realm.starYuanToNext) {
      return false;
    }

    // 检查是否已达上限（60级渡劫10阶，除非周目解锁）
    if (realm.level >= 60 && !this.state.cycle.endlessUnlocked) {
      return false;
    }

    // 消耗当前进度；星元满额后不保留溢出到下一阶。
    realm.starYuan = 0;

    // 提升等级
    const oldLevel = realm.level;
    const oldRealm = realm.realm;

    realm.level += 1;

    // 更新境界名和阶
    const range = REALM_RANGES.find(r => realm.level >= r.minLevel && realm.level <= r.maxLevel);
    if (range) {
      realm.realm = range.realm;
      realm.tier = realm.level - range.minLevel + 1;
    }

    // 更新下一级星元需求
    const nextStats = this.getRealmStats(realm.level);
    if (nextStats) {
      realm.starYuanToNext = nextStats.starYuanCost;
    }

    // 更新玩家基础属性
    this.updatePlayerStats();

    // 判断是否大境界突破
    const isMajorBreakthrough = oldRealm !== realm.realm;

    // 触发事件
    this.events.emit('realm:levelUp', {
      level: realm.level,
      realm: realm.realm,
      tier: realm.tier,
      oldLevel,
    });

    if (isMajorBreakthrough) {
      this.events.emit('realm:breakthrough', {
        from: oldRealm,
        to: realm.realm,
        level: realm.level,
      });

      // 大境界突破解锁技能槽
      const slotMap: Record<string, { active: number; passive: number }> = {
        '练气': { active: 1, passive: 0 },
        '筑基': { active: 2, passive: 1 },
        '金丹': { active: 3, passive: 1 },
        '元婴': { active: 4, passive: 2 },
        '化神': { active: 4, passive: 2 },
        '渡劫': { active: 5, passive: 3 },
      };
      const slots = slotMap[realm.realm];
      if (slots) {
        this.state.unlockedActiveSlots = slots.active;
        this.state.unlockedPassiveSlots = slots.passive;
      }
    }

    // 更新离线上限
    this.updateOfflineLimit();

    return true;
  }

  /**
   * 更新玩家基础属性（基于境界）
   *
   * 写入 baseStats（境界基础值），然后重算最终属性（含装备加成）
   */
  updatePlayerStats(): void {
    const stats = this.getCurrentStats();
    if (!stats) return;

    // 写入境界基础值
    this.state.baseStats.attack = stats.attack;
    this.state.baseStats.defense = stats.defense;
    this.state.baseStats.hp = stats.hp;

    // 重算最终属性
    this.applyFinalStats();
    this.recalculateFinalStats?.();
  }

  /**
   * 应用最终属性 = 基础属性（由其他系统叠加装备/功法加成）
   *
   * 基础属性先设为 baseStats，装备加成由 EquipmentSystem.recalculatePlayerStats 叠加
   */
  private applyFinalStats(): void {
    this.state.stats.attack = this.state.baseStats.attack;
    this.state.stats.defense = this.state.baseStats.defense;
    this.state.stats.hp = this.state.baseStats.hp;
    this.state.stats.currentHp = this.state.baseStats.hp;
  }

  /**
   * 更新离线收益上限（按境界递增）
   *
   * 练气 28800（8h）/ 筑基 43200（12h）/ 金丹 57600（16h）
   * 元婴 72000（20h）/ 化神 86400（24h）/ 渡劫 100800（28h）
   * 无限 115200（32h）
   */
  private updateOfflineLimit(): void {
    const realm = this.state.realm.realm;
    const limits: Record<RealmName, number> = {
      '练气': 28800,
      '筑基': 43200,
      '金丹': 57600,
      '元婴': 72000,
      '化神': 86400,
      '渡劫': 100800,
      '无限': 115200,
    };
    this.state.offlineConfig.maxOfflineSeconds = limits[realm] ?? 28800;
  }

  /**
   * 存档前回调
   */
  beforeSave(): void {
    // 境界系统无额外缓存数据需要同步
  }

  /**
   * 读档后回调：重新计算属性
   */
  afterLoad(): void {
    this.updatePlayerStats();
    this.updateOfflineLimit();
  }

  /**
   * 重置（新游戏）
   */
  reset(): void {
    this.state.realm = {
      realm: '练气', tier: 1, level: 1,
      starYuan: 0, starYuanToNext: 100,
    };
    this.updatePlayerStats();
    this.updateOfflineLimit();
  }
}

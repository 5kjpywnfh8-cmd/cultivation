/**
 * 星渊仙途 - 二周目系统
 *
 * 职责：
 * - 周目状态管理（currentCycle 1~5）
 * - 通关一周目后解锁二周目入口
 * - 进入新周目时重置境界（从练气1阶开始）
 * - 继承逻辑（装备/功法/成就/货币/材料）
 * - 难度倍率系统
 * - 星元获取倍率
 *
 * 设计参考：10-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, CycleInheritance } from '../core/GameState';

/** 周目难度配置 */
interface CycleConfig {
  monsterHpMul: number;
  monsterAtkMul: number;
  monsterDefMul: number;
  bossHpMul: number;
  bossAtkMul: number;
  bossDefMul: number;
  dropMul: number;
  starYuanMul: number;
  resourceMul: number;
}

/** 周目难度表 */
const CYCLE_CONFIGS: Record<number, CycleConfig> = {
  1: { monsterHpMul: 1.0, monsterAtkMul: 1.0, monsterDefMul: 1.0, bossHpMul: 1.0, bossAtkMul: 1.0, bossDefMul: 1.0, dropMul: 1.0, starYuanMul: 1.0, resourceMul: 1.0 },
  2: { monsterHpMul: 2.0, monsterAtkMul: 2.0, monsterDefMul: 2.0, bossHpMul: 3.0, bossAtkMul: 2.5, bossDefMul: 2.5, dropMul: 1.5, starYuanMul: 2.0, resourceMul: 1.2 },
  3: { monsterHpMul: 4.0, monsterAtkMul: 4.0, monsterDefMul: 4.0, bossHpMul: 6.0, bossAtkMul: 5.0, bossDefMul: 5.0, dropMul: 2.0, starYuanMul: 4.0, resourceMul: 1.5 },
  4: { monsterHpMul: 8.0, monsterAtkMul: 8.0, monsterDefMul: 8.0, bossHpMul: 12.0, bossAtkMul: 10.0, bossDefMul: 10.0, dropMul: 3.0, starYuanMul: 8.0, resourceMul: 2.0 },
  5: { monsterHpMul: 12.0, monsterAtkMul: 12.0, monsterDefMul: 12.0, bossHpMul: 18.0, bossAtkMul: 15.0, bossDefMul: 15.0, dropMul: 5.0, starYuanMul: 16.0, resourceMul: 2.0 },
};

const BASIC_RESERVE_RESOURCE_IDS = new Set([
  'iron_ore',
  'copper_ore',
  'star_dust',
  'wood_crystal',
  'spirit_liquid',
  'refined_iron',
  'dark_moss',
]);

export class CycleSystem implements GameSystem {
  readonly name = 'Cycle';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {}

  /**
   * 获取当前周目
   */
  getCurrentCycle(): number {
    return this.state.cycle?.currentCycle ?? 1;
  }

  /**
   * 获取当前周目难度配置
   */
  getCycleConfig(): CycleConfig {
    const cycle = this.getCurrentCycle();
    return CYCLE_CONFIGS[cycle] ?? CYCLE_CONFIGS[1]!;
  }

  /**
   * 获取怪物属性倍率
   */
  getMonsterMultiplier(): { hp: number; attack: number; defense: number } {
    const config = this.getCycleConfig();
    return { hp: config.monsterHpMul, attack: config.monsterAtkMul, defense: config.monsterDefMul };
  }

  /**
   * 获取Boss属性倍率
   */
  getBossMultiplier(): { hp: number; attack: number; defense: number } {
    const config = this.getCycleConfig();
    return { hp: config.bossHpMul, attack: config.bossAtkMul, defense: config.bossDefMul };
  }

  /**
   * 获取掉落倍率
   */
  getDropMultiplier(): number {
    return this.getCycleConfig().dropMul;
  }

  /**
   * 获取星元倍率
   */
  getStarYuanMultiplier(): number {
    return this.getCycleConfig().starYuanMul;
  }

  /**
   * 是否可以进入新周目（通关当前周目）
   */
  canStartNewCycle(): boolean {
    // 需要通关渡劫副本第9重
    const tribulation = this.state.combat.dungeons.find(d => d.id === 'tribulation');
    return (tribulation?.highestFloor ?? 0) >= 9;
  }

  /**
   * 开始新周目
   */
  startNewCycle(): boolean {
    if (!this.canStartNewCycle()) return false;
    if (this.getCurrentCycle() >= 5) return false;

    // 保存需要继承的数据
    const inheritance = this.calculateInheritance();

    // 重置状态
    this.resetForNewCycle();

    // 应用继承
    this.applyInheritance(inheritance);

    // 更新周目
    if (!this.state.cycle) {
      this.state.cycle = {
        currentCycle: 1,
        monsterMultiplier: 1,
        monsterHpMultiplier: 1,
        bossAttackMultiplier: 1,
        bossDefenseMultiplier: 1,
        bossHpMultiplier: 1,
        dropMultiplier: 1,
        starYuanMultiplier: 1,
        resourceMultiplier: 1,
        endlessUnlocked: false,
        inheritance: null,
      };
    }
    this.state.cycle.currentCycle += 1;

    // 更新难度倍率
    const config = this.getCycleConfig();
    this.state.cycle.monsterHpMultiplier = config.monsterHpMul;
    this.state.cycle.monsterMultiplier = config.monsterAtkMul;
    this.state.cycle.bossHpMultiplier = config.bossHpMul;
    this.state.cycle.bossAttackMultiplier = config.bossAtkMul;
    this.state.cycle.bossDefenseMultiplier = config.bossDefMul;
    this.state.cycle.dropMultiplier = config.dropMul;
    this.state.cycle.starYuanMultiplier = config.starYuanMul;

    // 资源储量周目缩放：按新旧倍率比例缩放各星球资源储量
    this.scaleResourceReserves(config.resourceMul);

    this.events.emit('cycle:started', { cycle: this.state.cycle.currentCycle });
    return true;
  }

  /**
   * 计算继承数据
   */
  private calculateInheritance(): CycleInheritance {
    return {
      equipmentIds: Object.keys(this.state.allEquipment),
      skillIds: Object.keys(this.state.skills),
      deviceLevels: Object.fromEntries(
        Object.entries(this.state.devices).map(([k, v]) => [k, v.level])
      ),
      starCoins: Math.min(Math.floor(this.state.currency.starCoins * 0.5), 50000000),
      spiritStones: this.state.currency.spiritStones,
      daoYun: this.state.currency.daoYun,
    };
  }

  /**
   * 重置状态（新周目）
   */
  private resetForNewCycle(): void {
    // 重置境界到练气1阶
    this.state.realm.realm = '练气';
    this.state.realm.tier = 1;
    this.state.realm.level = 1;
    this.state.realm.starYuan = 0;

    // 重置货币（保留继承的部分）
    this.state.currency.starCoins = 0;
    this.state.currency.spiritStones = 0;
    this.state.currency.daoYun = 0;

    // 重置战斗状态
    this.state.combat.totalKills = 0;
    this.state.combat.totalCrits = 0;
    this.state.combat.totalDodges = 0;
    this.state.combat.bossTimers = {};

    // 重置副本记录
    this.state.combat.dungeons.forEach(d => {
      d.dailyUsed = 0;
      d.weeklyUsed = 0;
      d.highestFloor = 0;
    });

    // 重置任务
    this.state.quests.currentChapter = 1;
    this.state.quests.activeQuestId = '1.1';
    this.state.quests.quests = {};

    // 重置星球（保留解锁状态但重置资源）
    for (const planet of Object.values(this.state.planets)) {
      for (const res of Object.values(planet.resourceReserves)) {
        res.current = res.max;
      }
    }
  }

  /**
   * 应用继承
   */
  private applyInheritance(inheritance: CycleInheritance): void {
    // 继承货币
    this.state.currency.starCoins = inheritance.starCoins;
    this.state.currency.spiritStones = inheritance.spiritStones;
    this.state.currency.daoYun = inheritance.daoYun;

    // 继承生产设备等级（100%）
    for (const [deviceType, level] of Object.entries(inheritance.deviceLevels)) {
      const device = this.state.devices[deviceType as keyof typeof this.state.devices];
      if (device) {
        device.level = level;
      }
    }
  }

  /**
   * 按周目倍率缩放各星球资源储量（max 和 regenRate）
   * 通过 newMul / oldMul 比例缩放，避免跨周目叠加
   */
  private scaleResourceReserves(newMul: number): void {
    const oldMul = this.state.cycle?.resourceMultiplier ?? 1;
    if (oldMul <= 0 || newMul <= 0) return;
    const scaleFactor = newMul / oldMul;
    if (scaleFactor === 1) return;

    for (const planet of Object.values(this.state.planets)) {
      for (const [resourceId, res] of Object.entries(planet.resourceReserves)) {
        if (!BASIC_RESERVE_RESOURCE_IDS.has(resourceId)) {
          res.current = res.max;
          continue;
        }
        res.max = Math.round(res.max * scaleFactor);
        res.regenRate = Math.round(res.regenRate * scaleFactor);
        res.current = res.max;
      }
    }
    this.state.cycle.resourceMultiplier = newMul;
  }

  /**
   * 获取周目名称
   */
  getCycleName(): string {
    const cycle = this.getCurrentCycle();
    const names: Record<number, string> = {
      1: '一周目', 2: '二周目', 3: '三周目', 4: '四周目', 5: '五周目',
    };
    return names[cycle] ?? `${cycle}周目`;
  }

  /**
   * 获取周目难度描述
   */
  getCycleDifficulty(): string {
    const config = this.getCycleConfig();
    return `怪物x${config.monsterHpMul} Boss x${config.bossHpMul} 掉落x${config.dropMul}`;
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    if (this.state.cycle) {
      this.state.cycle.currentCycle = 1;
    }
  }
}

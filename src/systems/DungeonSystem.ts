/**
 * 星渊仙途 - 副本系统
 *
 * 职责：
 * - 日常副本（星尘矿洞/灵药园/冥界试炼/雷域秘境/混沌幻境）
 * - 每日限定次数，通关奖励灵石和材料
 *
 * 设计参考：06-战斗与Boss系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, DungeonId } from '../core/GameState';
import { addToInventory } from '../utils/inventory';

/** 副本配置 */
interface DungeonConfig {
  id: DungeonId;
  name: string;
  description: string;
  reserved?: boolean;
  reservedReason?: string;
  unlockLevel: number;
  dailyMax: number;
  weeklyMax?: number;
  rewards: { id: string; min: number; max: number }[];
  spiritStoneReward: { min: number; max: number };
  bossStats: { attack: number; defense: number; hp: number };
}

/** 副本配置表 */
const DUNGEON_CONFIGS: Record<DungeonId, DungeonConfig> = {
  stardustMine: {
    id: 'stardustMine',
    name: '星尘矿洞',
    description: '蕴含丰富星尘的矿洞',
    unlockLevel: 5,
    dailyMax: 3,
    rewards: [
      { id: 'star_dust', min: 20, max: 50 },
      { id: 'iron_ore', min: 30, max: 60 },
    ],
    spiritStoneReward: { min: 2, max: 3 },
    bossStats: { attack: 25, defense: 15, hp: 3000 },
  },
  herbGarden: {
    id: 'herbGarden',
    name: '灵药园',
    description: '灵气浓郁的药园',
    unlockLevel: 10,
    dailyMax: 3,
    rewards: [
      { id: 'herb', min: 20, max: 40 },
      { id: 'spirit_liquid', min: 15, max: 30 },
    ],
    spiritStoneReward: { min: 2, max: 4 },
    bossStats: { attack: 35, defense: 20, hp: 5000 },
  },
  netherTrial: {
    id: 'netherTrial',
    name: '冥界试炼',
    description: '亡灵聚集的试炼场',
    unlockLevel: 21,
    dailyMax: 3,
    rewards: [
      { id: 'soul_stone', min: 15, max: 30 },
      { id: 'dark_moss', min: 20, max: 40 },
    ],
    spiritStoneReward: { min: 3, max: 5 },
    bossStats: { attack: 80, defense: 50, hp: 15000 },
  },
  thunderRealm: {
    id: 'thunderRealm',
    name: '雷域秘境',
    description: '永恒雷暴的秘境',
    unlockLevel: 31,
    dailyMax: 3,
    rewards: [
      { id: 'sky_crystal', min: 10, max: 25 },
      { id: 'arc_stone', min: 15, max: 30 },
    ],
    spiritStoneReward: { min: 3, max: 5 },
    bossStats: { attack: 150, defense: 100, hp: 40000 },
  },
  chaosVision: {
    id: 'chaosVision',
    name: '混沌幻境',
    description: '空间扭曲的幻境',
    unlockLevel: 41,
    dailyMax: 3,
    rewards: [
      { id: 'chaos_stone', min: 5, max: 15 },
      { id: 'void_vine', min: 8, max: 20 },
    ],
    spiritStoneReward: { min: 4, max: 6 },
    bossStats: { attack: 300, defense: 200, hp: 100000 },
  },
  abyssRift: {
    id: 'abyssRift',
    name: '深渊裂隙',
    description: '深渊裂隙（周常）',
    unlockLevel: 41,
    dailyMax: 0,
    weeklyMax: 3,
    rewards: [],
    spiritStoneReward: { min: 5, max: 10 },
    bossStats: { attack: 500, defense: 300, hp: 200000 },
  },
  tribulation: {
    id: 'tribulation',
    name: '渡劫副本',
    description: '九重天劫挑战',
    unlockLevel: 51,
    dailyMax: 1,
    rewards: [],
    spiritStoneReward: { min: 8, max: 15 },
    bossStats: { attack: 800, defense: 500, hp: 500000 },
  },
  ancientTrial: {
    id: 'ancientTrial',
    name: '太古试炼',
    description: '太古试炼（后续扩展开发预留）',
    reserved: true,
    reservedReason: '后续扩展开发预留，当前阶段未开放',
    unlockLevel: 61,
    dailyMax: 1,
    rewards: [],
    spiritStoneReward: { min: 10, max: 20 },
    bossStats: { attack: 2000, defense: 1000, hp: 2000000 },
  },
};

export class DungeonSystem implements GameSystem {
  readonly name = 'Dungeon';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  /**
   * 每帧更新：检查每日重置
   */
  update(_dt: number): void {
    this.checkDailyReset();
  }

  /**
   * 检查每日重置
   */
  private checkDailyReset(): void {
    const now = Date.now();
    const nowDate = new Date(now);
    const today = nowDate.toDateString();

    for (const record of this.state.combat.dungeons) {
      const lastReset = new Date(record.lastResetAt).toDateString();
      if (lastReset !== today) {
        record.dailyUsed = 0;
        record.lastResetAt = now;
      }

      // 周常重置（周一）
      if (record.weeklyMax > 0) {
        const dayOfWeek = nowDate.getDay();
        if (dayOfWeek === 1 && record.weeklyResetAt > 0) {
          const lastWeeklyReset = new Date(record.weeklyResetAt).toDateString();
          if (lastWeeklyReset !== today) {
            record.weeklyUsed = 0;
            record.weeklyResetAt = now;
          }
        }
      }
    }
  }

  /**
   * 挑战副本
   */
  challengeDungeon(dungeonId: DungeonId): { victory: boolean; rewards: Record<string, number>; spiritStones: number } | null {
    const config = DUNGEON_CONFIGS[dungeonId];
    if (!config) return null;

    if (config.reserved) return null;

    // 检查解锁条件
    if (this.state.realm.level < config.unlockLevel) return null;

    // 检查次数
    const record = this.state.combat.dungeons.find(d => d.id === dungeonId);
    if (!record) return null;

    if (config.dailyMax > 0 && record.dailyUsed >= config.dailyMax) return null;
    if (config.weeklyMax && record.weeklyUsed >= (config.weeklyMax ?? 0)) return null;

    // 简化战斗：直接判定胜利（基于战力对比）
    const playerPower = this.state.stats.attack * 10 + this.state.stats.defense * 5 + this.state.stats.hp;
    const bossPower = config.bossStats.attack * 10 + config.bossStats.defense * 5 + config.bossStats.hp;
    const victory = playerPower >= bossPower * 0.5;

    if (!victory) {
      this.events.emit('combat:defeat', { dungeonId });
      return { victory: false, rewards: {}, spiritStones: 0 };
    }

    // 发放奖励
    const rewards: Record<string, number> = {};
    for (const reward of config.rewards) {
      const amount = reward.min + Math.floor(Math.random() * (reward.max - reward.min + 1));
      rewards[reward.id] = amount;
      addToInventory(this.state, reward.id, reward.id, amount, 'resource');
    }

    // 灵石奖励
    const spiritStones = config.spiritStoneReward.min + Math.floor(Math.random() * (config.spiritStoneReward.max - config.spiritStoneReward.min + 1));
    this.state.currency.spiritStones += spiritStones;

    // 更新次数
    record.dailyUsed += 1;
    if (config.weeklyMax) {
      record.weeklyUsed += 1;
    }

    // 更新统计
    this.state.stats_log.totalDungeonClears += 1;

    this.events.emit('combat:victory', { dungeonId, rewards, spiritStones });
    this.events.emit('dungeon:cleared', { dungeonId, rewards, spiritStones });
    return { victory: true, rewards, spiritStones };
  }

  /**
   * 挑战深渊裂隙（层进模式）
   *
   * 每层怪物属性+10%，每5层小Boss，每10层大Boss
   */
  challengeAbyssRift(floor: number): { victory: boolean; floor: number; rewards: Record<string, number>; spiritStones: number } | null {
    // 检查解锁
    if (this.state.realm.level < 41) return null;

    // 检查是否可挑战（只能挑战下一层）
    const currentFloor = this.state.combat.dungeons.find(d => d.id === 'abyssRift')?.highestFloor ?? 0;
    if (floor > currentFloor + 1) return null;

    // 计算怪物属性（每层+10%）
    const baseStats = DUNGEON_CONFIGS.abyssRift.bossStats;
    const floorMultiplier = Math.pow(1.1, floor - 1);
    const monsterAttack = Math.floor(baseStats.attack * floorMultiplier);
    const monsterDefense = Math.floor(baseStats.defense * floorMultiplier);
    const monsterHp = Math.floor(baseStats.hp * floorMultiplier);

    // 战斗判定
    const playerPower = this.state.stats.attack * 10 + this.state.stats.defense * 5 + this.state.stats.hp;
    const monsterPower = monsterAttack * 10 + monsterDefense * 5 + monsterHp;
    const victory = playerPower >= monsterPower * 0.5;

    if (!victory) {
      this.events.emit('combat:defeat', { dungeonId: 'abyssRift', floor });
      return { victory: false, floor, rewards: {}, spiritStones: 0 };
    }

    // 更新最高层
    const record = this.state.combat.dungeons.find(d => d.id === 'abyssRift');
    if (record && floor > (record.highestFloor ?? 0)) {
      record.highestFloor = floor;
    }

    // 奖励（随层数增加）
    const rewards: Record<string, number> = {};
    const spiritStones = Math.min(5 + Math.floor(floor / 5) * 2, 50);

    // 每5层额外奖励
    if (floor % 5 === 0) {
      rewards.enhancementStone = 3 + Math.floor(floor / 10);
    }

    // 每10层大奖
    if (floor % 10 === 0) {
      rewards.spiritStones = 5 + Math.floor(floor / 20);
    }

    // 基础奖励
    rewards.starCoins = 1000 * floor;

    // 发放奖励
    for (const [id, amount] of Object.entries(rewards)) {
      addToInventory(this.state, id, id, amount, 'resource');
    }
    this.state.currency.spiritStones += spiritStones;

    this.state.stats_log.totalDungeonClears += 1;
    this.events.emit('combat:victory', { dungeonId: 'abyssRift', floor, rewards, spiritStones });
    this.events.emit('dungeon:cleared', { dungeonId: 'abyssRift', floor, rewards, spiritStones });

    return { victory: true, floor, rewards, spiritStones };
  }

  /**
   * 挑战渡劫副本（9重天劫）
   *
   * 化神10阶解锁，每重Boss独特机制
   */
  challengeTribulation(trial: number): { victory: boolean; trial: number; rewards: Record<string, number>; spiritStones: number } | null {
    // 检查解锁
    if (this.state.realm.level < 51) return null;
    if (trial < 1 || trial > 9) return null;

    // 检查是否可挑战
    const currentTrial = this.state.combat.dungeons.find(d => d.id === 'tribulation')?.tribulationStage ?? 0;
    if (trial > currentTrial + 1) return null;

    // 9重天劫Boss属性
    const tribulationBosses = [
      { name: '风劫使者', attack: 35000, defense: 30000, hp: 12000000 },
      { name: '雷劫使者', attack: 40000, defense: 35000, hp: 15000000 },
      { name: '火劫使者', attack: 45000, defense: 40000, hp: 18000000 },
      { name: '冰劫使者', attack: 50000, defense: 45000, hp: 20000000 },
      { name: '地劫使者', attack: 55000, defense: 50000, hp: 22000000 },
      { name: '天劫使者', attack: 60000, defense: 55000, hp: 25000000 },
      { name: '心魔化身', attack: 65000, defense: 60000, hp: 27000000 },
      { name: '天道守卫', attack: 70000, defense: 65000, hp: 28000000 },
      { name: '天道化身', attack: 75000, defense: 70000, hp: 30000000 },
    ];

    const boss = tribulationBosses[trial - 1];
    if (!boss) return null;

    // 战斗判定
    const playerPower = this.state.stats.attack * 10 + this.state.stats.defense * 5 + this.state.stats.hp;
    const bossPower = boss.attack * 10 + boss.defense * 5 + boss.hp;
    const victory = playerPower >= bossPower * 0.5;

    if (!victory) {
      this.events.emit('combat:defeat', { dungeonId: 'tribulation', trial });
      return { victory: false, trial, rewards: {}, spiritStones: 0 };
    }

    // 更新当前重数
    const record = this.state.combat.dungeons.find(d => d.id === 'tribulation');
    if (record && trial > (record.tribulationStage ?? 0)) {
      record.tribulationStage = trial;
    }

    // 奖励
    const rewards: Record<string, number> = {
      starCoins: 1000000 * trial,
      dao_fragment: trial,
    };
    let spiritStones = 10 + trial * 5;

    // 第9重特殊奖励
    if (trial === 9) {
      rewards.tiandao_key = 1;
      spiritStones += 50;
    }

    // 发放奖励
    for (const [id, amount] of Object.entries(rewards)) {
      addToInventory(this.state, id, id, amount, 'resource');
    }
    this.state.currency.spiritStones += spiritStones;

    this.state.stats_log.totalDungeonClears += 1;
    this.events.emit('combat:victory', { dungeonId: 'tribulation', trial, rewards, spiritStones });
    this.events.emit('dungeon:cleared', { dungeonId: 'tribulation', trial, rewards, spiritStones });

    return { victory: true, trial, rewards, spiritStones };
  }

  /**
   * 获取深渊裂隙当前层数
   */
  getAbyssRiftFloor(): number {
    return this.state.combat.dungeons.find(d => d.id === 'abyssRift')?.highestFloor ?? 0;
  }

  /**
   * 获取渡劫副本当前重数
   */
  getTribulationTrial(): number {
    return this.state.combat.dungeons.find(d => d.id === 'tribulation')?.tribulationStage ?? 0;
  }

  /**
   * 获取副本信息
   */
  getDungeonInfo(dungeonId: DungeonId): {
    config: DungeonConfig;
    used: number;
    max: number;
    available: boolean;
    reserved: boolean;
    unavailableReason?: string;
    recommendedPower: number;
  } | null {
    const config = DUNGEON_CONFIGS[dungeonId];
    if (!config) return null;

    const record = this.state.combat.dungeons.find(d => d.id === dungeonId);
    const used = record?.dailyUsed ?? 0;
    const max = config.dailyMax;
    const reserved = config.reserved === true;
    const available = !reserved && this.state.realm.level >= config.unlockLevel && used < max;
    const unavailableReason = reserved
      ? (config.reservedReason ?? '后续扩展开发预留，当前阶段未开放')
      : this.state.realm.level < config.unlockLevel
        ? `需要境界等级 ${config.unlockLevel}`
        : used >= max
          ? '今日次数已用完'
          : undefined;

    return { config, used, max, available, reserved, unavailableReason, recommendedPower: this.getRecommendedPower(config.bossStats) };
  }

  /**
   * 获取所有副本列表
   */
  getDungeonList(): { id: DungeonId; name: string; available: boolean; reserved: boolean; unavailableReason?: string; used: number; max: number; recommendedPower: number }[] {
    return Object.values(DUNGEON_CONFIGS).map(config => {
      const record = this.state.combat.dungeons.find(d => d.id === config.id);
      const used = record?.dailyUsed ?? 0;
      const reserved = config.reserved === true;
      const available = !reserved && this.state.realm.level >= config.unlockLevel && used < config.dailyMax;
      const unavailableReason = reserved
        ? (config.reservedReason ?? '后续扩展开发预留，当前阶段未开放')
        : this.state.realm.level < config.unlockLevel
          ? `需要境界等级 ${config.unlockLevel}`
          : used >= config.dailyMax
            ? '今日次数已用完'
            : undefined;
      return {
        id: config.id,
        name: config.name,
        available,
        reserved,
        unavailableReason,
        used,
        max: config.dailyMax,
        recommendedPower: this.getRecommendedPower(config.bossStats),
      };
    });
  }

  private getRecommendedPower(stats: DungeonConfig['bossStats']): number {
    const bossPower = stats.attack * 10 + stats.defense * 5 + stats.hp;
    return Math.ceil(bossPower * 0.5);
  }

}

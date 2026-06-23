/**
 * 星渊仙途 - 无尽模式系统
 *
 * 职责：
 * - 无限层数挑战
 * - 怪物属性分段公式
 * - Boss属性公式
 * - 层数奖励系统
 * - 死亡与复活
 *
 * 设计参考：10-二周目与无尽模式.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 无尽模式配置 */
interface EndlessConfig {
  /** 怪物属性分段公式 */
  monsterFormula: (floor: number) => { hp: number; attack: number; defense: number };
  /** Boss属性公式 */
  bossFormula: (floor: number) => { hp: number; attack: number; defense: number };
  /** 每层奖励 */
  floorReward: (floor: number) => { points: number; starCoins: number; enhancementStones: number };
  /** Boss层奖励 */
  bossReward: (floor: number) => { points: number; spiritStones: number; items: Record<string, number> };
}

/** 无尽模式配置 */
const ENDLESS_CONFIG: EndlessConfig = {
  monsterFormula: (floor: number) => {
    let hpMul: number, atkMul: number, defMul: number;

    if (floor <= 100) {
      hpMul = 1 + floor * 0.1;
      atkMul = 1 + floor * 0.1;
      defMul = 1 + floor * 0.1;
    } else if (floor <= 500) {
      hpMul = 11 + (floor - 100) * 0.15;
      atkMul = 11 + (floor - 100) * 0.15;
      defMul = 11 + (floor - 100) * 0.15;
    } else if (floor <= 1000) {
      hpMul = 71 + (floor - 500) * 0.2;
      atkMul = 71 + (floor - 500) * 0.2;
      defMul = 71 + (floor - 500) * 0.2;
    } else {
      hpMul = 171 + (floor - 1000) * 0.3;
      atkMul = 171 + (floor - 1000) * 0.3;
      defMul = 171 + (floor - 1000) * 0.3;
    }

    const baseHp = 10000;
    const baseAtk = 500;
    const baseDef = 300;

    return {
      hp: Math.floor(baseHp * hpMul),
      attack: Math.floor(baseAtk * atkMul),
      defense: Math.floor(baseDef * defMul),
    };
  },

  bossFormula: (floor: number) => ({
    hp: Math.floor(2000000 * Math.pow(floor, 1.5)),
    attack: Math.floor(500000 * Math.pow(floor, 1.2)),
    defense: Math.floor(250000 * Math.pow(floor, 1.1)),
  }),

  floorReward: (floor: number) => ({
    points: 1,
    starCoins: floor * 10000,
    enhancementStones: floor * 2,
  }),

  bossReward: (floor: number) => ({
    points: floor,
    spiritStones: Math.floor(floor / 10),
    items: {
      breakthrough_stone: Math.min(5, Math.floor(floor / 20) + 1),
      evolution_stone: Math.min(3, Math.floor(floor / 30) + 1),
      affix_stone: Math.min(2, Math.floor(floor / 50) + 1),
    },
  }),
};

export class EndlessSystem implements GameSystem {
  readonly name = 'Endless';

  private state: PlayerState;
  private events: EventBus;

  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  update(_dt: number): void {}

  /**
   * 是否解锁无尽模式（通关五周目）
   */
  isUnlocked(): boolean {
    return (this.state.cycle?.currentCycle ?? 1) >= 5;
  }

  /**
   * 获取当前层数
   */
  getCurrentFloor(): number {
    return this.state.endless?.currentFloor ?? 0;
  }

  /**
   * 获取历史最高层数
   */
  getHighestFloor(): number {
    return this.state.endless?.highestFloor ?? 0;
  }

  /**
   * 获取无尽积分
   */
  getScore(): number {
    return this.state.endless?.score ?? 0;
  }

  /**
   * 获取怪物属性
   */
  getMonsterStats(floor: number): { hp: number; attack: number; defense: number } {
    return ENDLESS_CONFIG.monsterFormula(floor);
  }

  /**
   * 获取Boss属性
   */
  getBossStats(floor: number): { hp: number; attack: number; defense: number } {
    return ENDLESS_CONFIG.bossFormula(floor);
  }

  /**
   * 挑战下一层
   */
  challengeNextFloor(): { victory: boolean; floor: number; rewards: Record<string, number> } | null {
    if (!this.isUnlocked()) return null;

    const floor = this.getCurrentFloor() + 1;
    const isBoss = floor % 10 === 0;

    // 获取怪物属性
    const monsterStats = isBoss ? this.getBossStats(floor) : this.getMonsterStats(floor);

    // 战斗判定
    const playerAttack = typeof this.state.stats.attack === 'number' ? this.state.stats.attack : 1;
    const playerDefense = typeof this.state.stats.defense === 'number' ? this.state.stats.defense : 0;
    const playerHp = typeof this.state.stats.hp === 'number' ? this.state.stats.hp : 100;

    const playerPower = playerAttack * 10 + playerDefense * 5 + playerHp;
    const monsterPower = monsterStats.attack * 10 + monsterStats.defense * 5 + monsterStats.hp;

    const victory = playerPower >= monsterPower * 0.5;

    if (!victory) {
      // 死亡：从最近的10层重新开始
      const resetFloor = Math.floor((floor - 1) / 10) * 10;
      if (this.state.endless) {
        this.state.endless.currentFloor = resetFloor;
      }

      this.events.emit('endless:defeat', { floor, resetFloor });
      return { victory: false, floor, rewards: {} };
    }

    // 胜利：更新层数
    if (!this.state.endless) {
      this.state.endless = {
        currentFloor: 0,
        highestFloor: 0,
        score: 0,
        totalTalentPoints: 0,
        spentTalentPoints: 0,
        talents: {},
        unlockedSkills: [],
        inProgress: false,
        currentFloorProgress: 0,
        checkpoint: 0,
      };
    }

    this.state.endless.currentFloor = floor;
    if (floor > this.state.endless.highestFloor) {
      this.state.endless.highestFloor = floor;
    }

    // 授予天赋点（每层3点）
    this.state.endless.totalTalentPoints += 3;

    // 发放奖励
    const rewards: Record<string, number> = {};
    if (isBoss) {
      const bossReward = ENDLESS_CONFIG.bossReward(floor);
      this.state.endless.score += bossReward.points;
      this.state.currency.spiritStones += bossReward.spiritStones;
      for (const [id, amount] of Object.entries(bossReward.items)) {
        rewards[id] = amount;
        const item = this.state.inventory.items[id];
        if (item) {
          item.quantity += amount;
        } else {
          this.state.inventory.items[id] = { id, name: id, type: 'resource', quantity: amount, maxStack: 0 };
        }
      }
    } else {
      const floorReward = ENDLESS_CONFIG.floorReward(floor);
      this.state.endless.score += floorReward.points;
      this.state.currency.starCoins += floorReward.starCoins;
      rewards.starCoins = floorReward.starCoins;
      rewards.enhancementStone = floorReward.enhancementStones;
      const item = this.state.inventory.items['enhancementStone'];
      if (item) {
        item.quantity += floorReward.enhancementStones;
      }
    }

    this.events.emit('endless:victory', { floor, isBoss, rewards });
    return { victory: true, floor, rewards };
  }

  /**
   * 获取无尽模式状态
   */
  getEndlessStatus(): {
    unlocked: boolean;
    currentFloor: number;
    highestFloor: number;
    score: number;
    nextFloorMonster: { hp: number; attack: number; defense: number };
    nextFloorIsBoss: boolean;
  } {
    const nextFloor = this.getCurrentFloor() + 1;
    return {
      unlocked: this.isUnlocked(),
      currentFloor: this.getCurrentFloor(),
      highestFloor: this.getHighestFloor(),
      score: this.getScore(),
      nextFloorMonster: this.getMonsterStats(nextFloor),
      nextFloorIsBoss: nextFloor % 10 === 0,
    };
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    if (this.state.endless) {
      this.state.endless.currentFloor = 0;
      this.state.endless.highestFloor = 0;
      this.state.endless.score = 0;
    }
  }
}

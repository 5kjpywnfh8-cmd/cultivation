/**
 * 星渊仙途 - Boss战斗系统
 *
 * 职责：
 * - Boss技能系统：按优先级和冷却自动释放
 * - Boss掉落表：独立掉落表，按概率判定
 * - Boss刷新机制：击败后进入冷却
 * - Boss挑战券：灵石阁购买，立即刷新
 *
 * 设计参考：06-战斗与Boss系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';
import type { StatusEffectSystem, StatusEffectType } from './StatusEffectSystem';
import { addToInventory } from '../utils/inventory';

/** Boss技能配置 */
interface BossSkillConfig {
  id: string;
  name: string;
  damageMultiplier?: number;
  defenseMultiplier?: number;
  attackMultiplier?: number;
  duration?: number;
  cooldown: number;
  effectType?: StatusEffectType;
  effectDuration?: number;
  triggerHpPercent?: number;
  priority: number;
}

/** Boss配置 */
export interface BossConfig {
  id: string;
  name: string;
  planet: string;
  stats: { attack: number; defense: number; hp: number };
  skills: BossSkillConfig[];
  drops: { id: string; chance: number; min: number; max: number }[];
  refreshInterval: number;
  unlockCondition: { level: number };
}

/** Boss战斗状态 */
interface BossBattleState {
  bossId: string;
  currentHp: number;
  maxHp: number;
  attack: number;
  defense: number;
  skillCooldowns: Record<string, number>;
  enrageTriggered: boolean;
  startTime: number;
  /** Boss是否在蓄力（可被打断） */
  charging: boolean;
  /** Boss虚弱状态结束时间（防御-50%） */
  weakenedUntil: number;
}

export class BossSystem implements GameSystem {
  readonly name = 'Boss';

  private state: PlayerState;
  private events: EventBus;
  private statusEffectSystem: StatusEffectSystem;
  private bossConfigs: Record<string, BossConfig>;

  /** 当前Boss战斗状态 */
  currentBattle: BossBattleState | null = null;

  constructor(
    state: PlayerState,
    events: EventBus,
    statusEffectSystem: StatusEffectSystem,
    bossConfigs: Record<string, BossConfig>,
  ) {
    this.state = state;
    this.events = events;
    this.statusEffectSystem = statusEffectSystem;
    this.bossConfigs = bossConfigs;
  }

  update(_dt: number): void {}

  /**
   * 挑战Boss
   */
  challengeBoss(bossId: string): boolean {
    const config = this.bossConfigs[bossId];
    if (!config) return false;

    // 检查解锁条件
    if (this.state.realm.level < config.unlockCondition.level) return false;

    // 检查冷却
    const lastKilled = this.state.combat.bossTimers[bossId] ?? 0;
    if (Date.now() < lastKilled) return false;

    // 初始化Boss战斗
    this.currentBattle = {
      bossId,
      currentHp: config.stats.hp,
      maxHp: config.stats.hp,
      attack: config.stats.attack,
      defense: config.stats.defense,
      skillCooldowns: {},
      enrageTriggered: false,
      startTime: Date.now(),
      charging: false,
      weakenedUntil: 0,
    };

    // 设置Boss属性到状态效果系统（用于DoT计算）
    this.statusEffectSystem.setBossStats(config.stats.hp, config.stats.attack);

    this.events.emit('boss:started', { bossId, bossName: config.name });
    this.events.emit('combat:bossStart', { bossId, bossName: config.name });
    return true;
  }

  /**
   * 执行Boss战斗回合
   */
  executeRound(): { playerDamage: number; bossDamage: number; bossAction: string; drops: Record<string, number> } | null {
    if (!this.currentBattle) return null;

    const battle = this.currentBattle;
    const config = this.bossConfigs[battle.bossId];
    if (!config) return null;

    let bossAction = '普通攻击';
    let bossDamage = battle.attack;

    // Boss技能释放（使用 per-skill triggerHpPercent，无全局狂暴硬编码）
    const skill = this.selectBossSkill(battle, config);
    if (skill) {
      bossAction = skill.name;

      // 高优先级技能（>=3）进入蓄力状态（可被打断）
      if (skill.priority >= 3) {
        battle.charging = true;
      }

      // 攻击倍率加成（狂暴等技能）
      if (skill.attackMultiplier) {
        battle.attack = Math.floor(battle.attack * skill.attackMultiplier);
        bossDamage = battle.attack;
      }
      if (skill.damageMultiplier) {
        bossDamage = Math.floor(battle.attack * skill.damageMultiplier);
      }
      if (skill.effectType && skill.effectDuration) {
        this.statusEffectSystem.applyEffect('player', skill.effectType, skill.effectDuration, 0, battle.bossId);
      }
      if (skill.defenseMultiplier) {
        battle.defense = Math.floor(config.stats.defense * skill.defenseMultiplier);
      }
      battle.skillCooldowns[skill.id] = Date.now() + skill.cooldown * 1000;
    }

    // 虚弱状态：防御-50%
    if (Date.now() < battle.weakenedUntil) {
      battle.defense = Math.floor(battle.defense * 0.5);
      bossAction += '（虚弱）';
    }

    // 蓄力状态结束
    if (battle.charging && !skill) {
      battle.charging = false;
    }

    // 计算玩家伤害（含技能倍率）
    const playerAttack = this.state.stats.attack;
    // 穿透（软上限30%、硬上限75%）
    const effectivePenetration = this.applyCap(this.state.stats.penetration, 0.30, 0.75);
    const effectiveDefense = battle.defense * (1 - effectivePenetration) * this.statusEffectSystem.getDefenseMultiplier('boss');
    const reductionRate = effectiveDefense / (effectiveDefense + 1000 + this.state.realm.level * 50);
    // 暴击率（软上限30%、硬上限80%）
    const effectiveCritRate = this.applyCap(this.state.stats.critRate, 0.30, 0.80);
    const isCrit = Math.random() < effectiveCritRate;
    // 暴击伤害（软上限100%、硬上限300%）
    const effectiveCritDmg = this.applyCap(this.state.stats.critDamage, 1.00, 3.00);
    const critMultiplier = isCrit ? (1.5 + effectiveCritDmg) : 1;
    const skillMultiplier = 1.0; // 默认普攻倍率，技能系统集成后替换
    const playerDamage = Math.max(playerAttack * 0.01, Math.floor(playerAttack * skillMultiplier * (1 - reductionRate) * critMultiplier));

    // 扣除Boss生命
    battle.currentHp = Math.max(0, battle.currentHp - playerDamage);

    // 扣除玩家生命（减伤公式使用Boss等级，与CombatSystem一致）
    const playerDefense = this.state.stats.defense * this.statusEffectSystem.getDefenseMultiplier('player');
    const bossLevel = config.unlockCondition.level ?? 1;
    const playerReduction = playerDefense / (playerDefense + 1000 + bossLevel * 50);
    const playerDamageTaken = Math.max(1, Math.floor(bossDamage * (1 - playerReduction)));
    this.state.stats.currentHp = Math.max(0, this.state.stats.currentHp - playerDamageTaken);

    // 检查Boss是否死亡
    if (battle.currentHp <= 0) {
      const drops = this.rollDrops(config);
      this.onBossDefeated(battle.bossId, drops);
      return { playerDamage, bossDamage: playerDamageTaken, bossAction, drops };
    }

    // 检查玩家是否死亡
    if (this.state.stats.currentHp <= 0) {
      this.events.emit('boss:defeated', { bossId: battle.bossId, bossName: config.name });
      this.events.emit('combat:defeat', { bossId: battle.bossId });
      this.currentBattle = null;
      return { playerDamage, bossDamage: playerDamageTaken, bossAction, drops: {} };
    }

    return { playerDamage, bossDamage: playerDamageTaken, bossAction, drops: {} };
  }

  /**
   * 选择Boss技能
   */
  private selectBossSkill(battle: BossBattleState, config: BossConfig): BossSkillConfig | null {
    const now = Date.now();
    const hpPercent = battle.currentHp / battle.maxHp;

    // 按优先级排序
    const availableSkills = config.skills
      .filter(skill => {
        // 检查冷却
        const cd = battle.skillCooldowns[skill.id] ?? 0;
        if (now < cd) return false;
        // 检查血量触发条件
        if (skill.triggerHpPercent && hpPercent > skill.triggerHpPercent) return false;
        return true;
      })
      .sort((a, b) => b.priority - a.priority);

    return availableSkills[0] ?? null;
  }

  /**
   * 掉落判定
   */
  private rollDrops(config: BossConfig): Record<string, number> {
    const drops: Record<string, number> = {};
    for (const drop of config.drops) {
      if (Math.random() < drop.chance) {
        const amount = drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1));
        drops[drop.id] = amount;
      }
    }
    return drops;
  }

  /**
   * Boss被击败
   */
  private onBossDefeated(bossId: string, drops: Record<string, number>): void {
    const config = this.bossConfigs[bossId];

    // 设置刷新冷却
    this.state.combat.bossTimers[bossId] = Date.now() + (config?.refreshInterval ?? 180) * 1000;

    // 更新统计
    this.state.combat.bossKillCounts[bossId] = (this.state.combat.bossKillCounts[bossId] ?? 0) + 1;

    // 发放掉落
    for (const [itemId, amount] of Object.entries(drops)) {
      if (itemId === 'starCoins') {
        this.state.currency.starCoins += amount;
      } else if (itemId === 'spiritStones') {
        this.state.currency.spiritStones += amount;
      } else {
        addToInventory(this.state, itemId, itemId, amount, 'resource');
      }
    }

    this.currentBattle = null;
    this.events.emit('boss:killed', { bossId, bossName: config?.name ?? bossId, drops });
    this.events.emit('combat:victory', { bossId, drops, isBoss: true });
  }

  /**
   * 检查Boss是否在蓄力状态
   */
  isBossCharging(): boolean {
    return this.currentBattle?.charging ?? false;
  }

  /**
   * 尝试打断Boss蓄力
   *
   * 使用眩晕/麻痹/击退技能可打断蓄力，打断成功Boss进入3秒虚弱（防御-50%）
   */
  tryInterrupt(): boolean {
    if (!this.currentBattle?.charging) return false;

    // 打断成功，Boss进入虚弱状态
    this.currentBattle.charging = false;
    this.currentBattle.weakenedUntil = Date.now() + 3000;
    return true;
  }

  /**
   * 使用Boss挑战券
   */
  useChallengeTicket(bossId: string): boolean {
    // 检查挑战券
    if (this.state.bossChallengeTickets <= 0) return false;

    // 清除冷却
    this.state.combat.bossTimers[bossId] = 0;
    this.state.bossChallengeTickets -= 1;

    return true;
  }

  /**
   * 获取Boss状态
   */
  getBossStatus(bossId: string): {
    available: boolean;
    cooldownRemaining: number;
    killCount: number;
    config: BossConfig | null;
  } {
    const config = this.bossConfigs[bossId] ?? null;
    const lastKilled = this.state.combat.bossTimers[bossId] ?? 0;
    const cooldownRemaining = Math.max(0, lastKilled - Date.now()) / 1000;

    return {
      available: Date.now() >= lastKilled,
      cooldownRemaining,
      killCount: this.state.combat.bossKillCounts[bossId] ?? 0,
      config,
    };
  }

  /**
   * 获取当前战斗状态
   */
  getCurrentBattle(): BossBattleState | null {
    return this.currentBattle;
  }

  /**
   * 属性软硬上限通用方法
   */
  private applyCap(value: number, softCap: number, hardCap: number): number {
    if (value <= softCap) return value;
    const afterSoftCap = softCap + (value - softCap) * 0.5;
    return Math.min(afterSoftCap, hardCap);
  }

  // ==================== 隐藏Boss系统 ====================

  /** 隐藏Boss配置 */
  private static readonly HIDDEN_BOSSES: Record<string, {
    name: string;
    planetId: string;
    trigger: (state: PlayerState) => boolean;
    stats: { hp: number; attack: number; defense: number };
    drops: Record<string, number>;
  }> = {
    hidden_mineral_god: {
      name: '矿脉之神',
      planetId: 'xuantie',
      trigger: (state) => {
        // 连续击杀10次矿脉Boss不死亡
        const killCount = state.combat.bossKillCounts['xuantie_behemoth'] ?? 0;
        return killCount >= 10;
      },
      stats: { hp: 5000000, attack: 150000, defense: 80000 },
      drops: { mythic_blueprint_1: 1, star_core_fragment: 5, spiritStones: 1000 },
    },
    hidden_vine_queen: {
      name: '万藤女皇',
      planetId: 'lingzhi',
      trigger: (state) => {
        // 在灵植星种满12块灵田
        return (state.planets.lingzhi?.farmPlots?.length ?? 0) >= 12;
      },
      stats: { hp: 6000000, attack: 180000, defense: 90000 },
      drops: { mythic_blueprint_2: 1, chaos_origin: 3, spiritStones: 1500 },
    },
    hidden_undead_king: {
      name: '冥王真身',
      planetId: 'youming',
      trigger: (state) => {
        // 收集100幽冥火
        const ghostFire = state.inventory.items['ghost_fire']?.quantity ?? 0;
        return ghostFire >= 100;
      },
      stats: { hp: 7000000, attack: 200000, defense: 100000 },
      drops: { mythic_blueprint_3: 1, nether_stone: 3, spiritStones: 2000 },
    },
    hidden_thunder_god: {
      name: '雷神本尊',
      planetId: 'tianjing',
      trigger: (state) => {
        // 在雷暴天气击杀雷狱天君
        const thunderWeather = state.weather.currentWeathers.tianjing === 'thunderstorm'
          || state.planets.tianjing?.currentWeather === 'thunderstorm';
        const thunderLordKills = state.combat.bossKillCounts['tianjing_thunderlord'] ?? 0;
        return thunderWeather && thunderLordKills >= 1;
      },
      stats: { hp: 8000000, attack: 250000, defense: 120000 },
      drops: { mythic_blueprint_4: 1, thunder_blood: 3, spiritStones: 2500 },
    },
    hidden_chaos_lord: {
      name: '混沌之主',
      planetId: 'hundun',
      trigger: (state) => {
        // 收集50个道韵碎片
        return (state.inventory.items['dao_fragment']?.quantity ?? 0) >= 50;
      },
      stats: { hp: 10000000, attack: 300000, defense: 150000 },
      drops: { mythic_blueprint_5: 1, life_essence: 3, daoYun: 50, spiritStones: 5000 },
    },
  };

  /**
   * 获取所有隐藏Boss状态
   */
  getHiddenBosses(): Array<{
    id: string;
    name: string;
    planetId: string;
    unlocked: boolean;
    defeated: boolean;
  }> {
    return Object.entries(BossSystem.HIDDEN_BOSSES).map(([id, config]) => ({
      id,
      name: config.name,
      planetId: config.planetId,
      unlocked: config.trigger(this.state),
      defeated: (this.state.combat.bossKillCounts[id] ?? 0) > 0,
    }));
  }

  /**
   * 检查隐藏Boss是否可挑战
   */
  canChallengeHiddenBoss(bossId: string): boolean {
    const config = BossSystem.HIDDEN_BOSSES[bossId];
    if (!config) return false;
    return config.trigger(this.state);
  }

  /**
   * 挑战隐藏Boss
   */
  challengeHiddenBoss(bossId: string): boolean {
    const config = BossSystem.HIDDEN_BOSSES[bossId];
    if (!config || !config.trigger(this.state)) return false;

    this.currentBattle = {
      bossId,
      currentHp: config.stats.hp,
      maxHp: config.stats.hp,
      attack: config.stats.attack,
      defense: config.stats.defense,
      skillCooldowns: {},
      enrageTriggered: false,
      startTime: Date.now(),
      charging: false,
      weakenedUntil: 0,
    };

    this.events.emit('boss:started', { bossId, bossName: config.name, isHidden: true });
    this.events.emit('combat:bossStart', { bossId, bossName: config.name, isHidden: true });
    return true;
  }

  /**
   * 获取隐藏Boss掉落
   */
  getHiddenBossDrops(bossId: string): Record<string, number> {
    return BossSystem.HIDDEN_BOSSES[bossId]?.drops ?? {};
  }

  reset(): void {
    this.currentBattle = null;
  }
}

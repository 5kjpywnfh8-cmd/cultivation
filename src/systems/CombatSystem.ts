/**
 * 星渊仙途 - 战斗与掉落系统
 *
 * 职责：
 * - 伤害公式：actualDmg = attack × skillMultiplier × (1 - reductionRate) × critCoeff
 * - 减伤率：def / (def + 1000 + attackerLevel × 50)
 * - 暴击判定：软上限30%、硬上限80%
 * - 自动战斗：普通区域每秒结算一次
 * - Boss战：手动操作，Boss技能按冷却释放
 * - 打怪掉落系统：掉落量 = 基础 × 怪物倍率 × 难度倍率 × 加成
 *   - 普通怪：基础倍率1.0，装备品质偏向白色
 *   - 精英怪：基础倍率1.5，装备品质偏向绿蓝
 *   - Boss：  基础倍率2.0，装备品质偏向蓝紫，额外功法残页/道韵
 *   - 难度倍率：来自周目系统 (state.cycle.dropMultiplier)
 *   - 加成：装备词条 dropRate + 无尽天赋掉落强化
 *
 * 设计参考：06-战斗与Boss系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, PlanetId, PlayerStats } from '../core/GameState';
import { getItemName } from '../utils/names';
import { displayValue } from '../utils/ScientificNumber';
import dropTablesRaw from '../config/drop-tables.json';

/** 怪物模板 */
interface MonsterTemplate {
  id: string;
  name: string;
  planet: string;
  type: 'normal' | 'elite' | 'boss';
  race?: string;
  level: number;
  stats: { attack: number; defense: number; hp: number };
  skills: MonsterSkill[];
  drops: Record<string, { min: number; max: number; chance?: number }> | Array<{ id: string; chance: number; min: number; max: number }>;
  refreshInterval?: number;
  unlockCondition?: { level: number };
}

/** 怪物技能 */
interface MonsterSkill {
  id: string;
  name: string;
  damageMultiplier?: number;
  defenseMultiplier?: number;
  attackMultiplier?: number;
  healPercent?: number;
  lifesteal?: number;
  effectType?: string;
  effectDuration?: number;
  duration?: number;
  cooldown: number;
  triggerHpPercent?: number;
  priority?: number;
  type?: string;
}

/** 战斗实例 */
interface CombatInstance {
  monsterId: string;
  monsterName: string;
  monsterHp: number;
  monsterMaxHp: number;
  monsterAttack: number;
  monsterDefense: number;
  monsterSkills: MonsterSkill[];
  skillCooldowns: Record<string, number>;
  isBoss: boolean;
  startTime: number;
}

/** 战斗结果 */
export interface CombatResult {
  victory: boolean;
  damageDealt: number;
  damageTaken: number;
  isCrit: boolean;
  drops: Record<string, number>;
  duration: number;
}

/** 战斗日志条目类型 */
export type CombatLogType = 'damage' | 'crit' | 'dodge' | 'skill' | 'status' | 'victory' | 'defeat' | 'drop' | 'heal' | 'info';

/** 结构化战斗日志条目 */
export interface CombatLogEntry {
  id: number;
  timestamp: number;
  type: CombatLogType;
  message: string;
  /** 来源：'player' | 怪物名 */
  source?: string;
  /** 目标：'player' | 怪物名 */
  target?: string;
  /** 伤害/治疗数值 */
  value?: number;
  /** 技能/状态名称 */
  effectName?: string;
}

/** 掉落表配置类型 */
interface DropEntryItem {
  id: string; name: string; chance: number;
  min?: number; max?: number; count?: number; category: string;
  qualityBias?: Record<string, number>; note?: string;
}

interface BossDropTable {
  id: string; name: string; monsterType: string; description?: string;
  items: DropEntryItem[];
  starCoinsByRealm?: Record<string, { min: number; max: number }>;
  materialQuantityByRealm?: Record<string, { min: number; max: number }>;
  materialPools?: Record<string, string[]>;
  equipmentQualityBias?: Record<string, number>;
  skillFragmentQuantityByRealm?: Record<string, { min: number; max: number }>;
  skillFragmentPools?: Record<string, string[]>;
  specialItemPools?: Record<string, { id: string; weight: number; min: number; max: number }[]>;
}

export class CombatSystem implements GameSystem {
  readonly name = 'Combat';

  private state: PlayerState;
  private events: EventBus;
  private monsterTemplates: Record<string, MonsterTemplate>;
  private bossTemplates: Record<string, MonsterTemplate>;
  private dropTables: typeof dropTablesRaw.dropTables;
  private techBonusProvider: ((effectType: string) => number) | null = null;

  /** 当前战斗实例 */
  private currentCombat: CombatInstance | null = null;
  /** 自动战斗计时器 */
  private autoCombatTimer = 0;
  /** 自动战斗开关 */
  autoCombatEnabled = true;

  /** 战斗日志 */
  combatLog: string[] = [];
  /** 结构化战斗日志（供 CombatLog.vue 使用） */
  structuredLog: CombatLogEntry[] = [];
  private logIdCounter = 0;
  /** 天道致死免疫冷却时间戳 */
  private deathImmunityCooldown = 0;

  /** 最后一次战斗的怪物信息（供 UI 读取怪物血条） */
  lastCombatMonster: {
    name: string;
    maxHp: number;
    currentHp: number;
    isBoss: boolean;
  } | null = null;

  constructor(
    state: PlayerState,
    events: EventBus,
    monsterTemplates: Record<string, MonsterTemplate>,
    bossTemplates: Record<string, MonsterTemplate>,
  ) {
    this.state = state;
    this.events = events;
    this.monsterTemplates = monsterTemplates;
    this.bossTemplates = bossTemplates;
    this.dropTables = dropTablesRaw.dropTables as unknown as typeof dropTablesRaw.dropTables;
  }

  setTechBonusProvider(provider: (effectType: string) => number): void {
    this.techBonusProvider = provider;
  }

  private getTechBonus(effectType: string): number {
    return this.techBonusProvider?.(effectType) ?? 0;
  }

  private getEffectivePlayerStats(): PlayerStats {
    const stats = this.state.stats;
    const allStatsBonus = Math.max(0, this.getTechBonus('allStatsPct'));
    const attackBonus = Math.max(0, this.getTechBonus('attackPct'));
    const hpMultiplier = 1 + allStatsBonus;

    return {
      ...stats,
      attack: Math.floor(stats.attack * (1 + attackBonus + allStatsBonus)),
      defense: Math.floor(stats.defense * (1 + allStatsBonus)),
      hp: Math.floor(stats.hp * hpMultiplier),
      currentHp: Math.floor(Math.min(stats.currentHp, stats.hp) * hpMultiplier),
      critRate: stats.critRate + this.getTechBonus('critRate'),
      critDamage: stats.critDamage + this.getTechBonus('critDmg'),
      penetration: stats.penetration + this.getTechBonus('penetration'),
    };
  }

  private applyCurrencyGainBonus(itemId: string, amount: number): number {
    if (amount <= 0) return amount;

    const bonus =
      itemId === 'starCoins'
        ? this.getTechBonus('starCoinGain')
        : itemId === 'spiritStones'
          ? this.getTechBonus('spiritStoneGain')
          : 0;

    return bonus > 0 ? Math.max(1, Math.floor(amount * (1 + bonus))) : amount;
  }

  /**
   * 每帧更新：自动战斗
   * 倍速仅影响自动战斗结算频率（Boss战不受影响）
   */
  update(dt: number): void {
    if (!this.autoCombatEnabled) return;
    if (this.currentCombat) return; // 已有战斗进行中

    const speed = this.state.settings.combatSpeed ?? 1;
    this.autoCombatTimer += dt;
    const threshold = 1 / speed;
    if (this.autoCombatTimer >= threshold) {
      this.autoCombatTimer -= threshold;
      this.processAutoCombat();
    }
  }

  /**
   * 处理自动战斗（每秒）
   * 10%概率遇精英怪，精英掉落品质更好
   */
  private processAutoCombat(): void {
    const planetId = this.state.combat.currentPlanet;
    const monsters = this.getMonstersForPlanet(planetId);
    if (monsters.length === 0) return;

    // 随机选一个怪物
    const monster = monsters[Math.floor(Math.random() * monsters.length)];
    if (!monster) return;

    // 设置当前怪物信息供 UI 显示
    this.lastCombatMonster = {
      name: monster.name,
      maxHp: monster.stats.hp,
      currentHp: monster.stats.hp,
      isBoss: monster.type === 'boss',
    };

    // 执行战斗
    const result = this.executeCombat(monster);

    // 更新怪物血条最终状态
    if (this.lastCombatMonster) {
      this.lastCombatMonster.currentHp = result.victory ? 0 : Math.floor(monster.stats.hp * 0.5);
    }

    if (result.victory) {
      // 处理掉落
      this.processDrops(result.drops);
    }
  }

  /**
   * 执行战斗
   */
  executeCombat(monster: MonsterTemplate): CombatResult {
    const playerStats = this.getEffectivePlayerStats();
    const monsterStats = monster.stats;

    let playerHp = playerStats.currentHp;
    let monsterHp = monsterStats.hp;
    let totalDamageDealt = 0;
    let totalDamageTaken = 0;
    const startTime = Date.now();
    const skillCooldowns: Record<string, number> = {};
    let monsterAttackMultiplier = 1;
    let monsterDefenseMultiplier = 1;
    let playerControlRounds = 0;

    // 战斗循环（最多100回合）
    for (let round = 0; round < 100; round++) {
      // 玩家攻击。控制类Boss技能会让玩家跳过若干回合。
      if (playerControlRounds > 0) {
        playerControlRounds -= 1;
        this.addLog('受到控制，跳过本回合行动', 'status', { source: monster.name, target: 'player' });
      } else {
        let playerAttack = playerStats.attack;

        // 幽冥6件套：对亡灵伤害+20%
        if (monster.race === 'undead') {
          const youmingBonus = this.getYoumingSetBonus();
          if (youmingBonus > 0) {
            playerAttack = Math.floor(playerAttack * (1 + youmingBonus));
          }
        }

        const playerDamage = this.calculateDamage(
          playerAttack,
          playerStats.critRate,
          playerStats.critDamage,
          playerStats.penetration,
          Math.floor(monsterStats.defense * monsterDefenseMultiplier),
          this.state.realm.level,
          1 + Math.max(0, this.getTechBonus('skillDmg')),
        );

        monsterHp -= playerDamage.damage;
        totalDamageDealt += playerDamage.damage;

        // 战斗日志：玩家攻击
        const playerLogType: CombatLogType = playerDamage.isCrit ? 'crit' : 'damage';
        this.addLog(
          playerDamage.isCrit
            ? `暴击！对 ${monster.name} 造成 ${displayValue(playerDamage.damage)} 伤害`
            : `攻击 ${monster.name}，造成 ${displayValue(playerDamage.damage)} 伤害`,
          playerLogType,
          { source: 'player', target: monster.name, value: playerDamage.damage },
        );
        this.events.emit('combat:damage', {
          damage: playerDamage.damage,
          isCrit: playerDamage.isCrit,
          target: monster.name,
          source: 'player',
        });

        if (monsterHp <= 0) {
          // 玩家胜利 - Boss优先使用自身配置掉落表，普通怪继续使用通用掉落表
          const drops = monster.type === 'boss'
            ? this.rollConfiguredDrops(monster)
            : this.rollDropTable(monster.type, monster.planet, monster.level);
          this.state.combat.totalKills += 1;
          if (playerDamage.isCrit) this.state.combat.totalCrits += 1;

          // 战斗胜利后恢复生命（简化处理）
          this.state.stats.currentHp = this.state.stats.hp;

          this.addLog(`击败 ${monster.name}！`, 'victory', { source: 'player', target: monster.name });
          this.events.emit('combat:victory', {
            targetId: monster.id,
            targetName: monster.name,
            isBoss: monster.type === 'boss',
            drops,
          });

          return {
            victory: true,
            damageDealt: totalDamageDealt,
            damageTaken: totalDamageTaken,
            isCrit: playerDamage.isCrit,
            drops,
            duration: (Date.now() - startTime) / 1000,
          };
        }
      }

      // 怪物攻击 / Boss技能
      const skill = this.selectMonsterSkill(monster, skillCooldowns, round, monsterHp / monsterStats.hp);
      let monsterAttack = Math.floor(monsterStats.attack * monsterAttackMultiplier);
      let monsterSkillMultiplier = 1.0;
      let monsterAction = `${monster.name} 攻击你`;

      if (skill) {
        skillCooldowns[skill.id] = round + Math.max(1, Math.ceil(skill.cooldown));
        monsterAction = `${monster.name} 释放【${skill.name}】`;

        if (skill.attackMultiplier) {
          monsterAttackMultiplier = Math.max(monsterAttackMultiplier, skill.attackMultiplier);
          monsterAttack = Math.floor(monsterStats.attack * monsterAttackMultiplier);
        }
        if (skill.defenseMultiplier) {
          monsterDefenseMultiplier = Math.max(monsterDefenseMultiplier, skill.defenseMultiplier);
        }
        if (skill.damageMultiplier) {
          monsterSkillMultiplier = skill.damageMultiplier;
        }
        if (skill.healPercent) {
          const heal = Math.floor(monsterStats.hp * skill.healPercent);
          monsterHp = Math.min(monsterStats.hp, monsterHp + heal);
          this.addLog(`${monster.name} 恢复 ${displayValue(heal)} 生命`, 'heal', { source: monster.name, target: monster.name, value: heal, effectName: skill.name });
        }
        if (skill.effectType && this.isControlEffect(skill.effectType)) {
          playerControlRounds = Math.max(playerControlRounds, Math.max(1, Math.ceil(skill.effectDuration ?? 1)));
          this.addLog(`${monster.name} 施加 ${skill.effectType}`, 'status', { source: monster.name, target: 'player', effectName: skill.effectType });
        }
      }

      const monsterDamage = this.calculateDamage(
        monsterAttack,
        0.1, // 怪物暴击率10%
        0.3, // 怪物暴击伤害30%
        0,   // 怪物无穿透
        playerStats.defense,
        monster.level,
        monsterSkillMultiplier,
      );

      // 闪避判定（软上限25%、硬上限50%）
      const effectiveDodge = this.applyCap(playerStats.dodgeRate, 0.25, 0.50);
      if (Math.random() < effectiveDodge) {
        this.state.combat.totalDodges += 1;
        this.addLog(`闪避了 ${monster.name} 的攻击！`, 'dodge', { source: 'player', target: monster.name });
        this.events.emit('combat:dodge', { target: monster.name });
        continue;
      }

      playerHp -= monsterDamage.damage;
      totalDamageTaken += monsterDamage.damage;
      if (skill?.lifesteal && monsterDamage.damage > 0) {
        const heal = Math.floor(monsterDamage.damage * skill.lifesteal);
        monsterHp = Math.min(monsterStats.hp, monsterHp + heal);
        this.addLog(`${monster.name} 汲取 ${displayValue(heal)} 生命`, 'heal', { source: monster.name, target: monster.name, value: heal, effectName: skill.name });
      }

      // 战斗日志：怪物攻击
      this.addLog(
        `${monsterAction}，造成 ${displayValue(monsterDamage.damage)} 伤害`,
        monsterDamage.isCrit ? 'crit' : 'damage',
        { source: monster.name, target: 'player', value: monsterDamage.damage },
      );
      this.events.emit('combat:damage', {
        damage: monsterDamage.damage,
        isCrit: monsterDamage.isCrit,
        target: 'player',
        source: monster.name,
      });

      if (playerHp <= 0) {
        // 天道6件致死免疫：每10分钟触发一次
        if (this.checkDeathImmunity()) {
          const healAmount = Math.floor(playerStats.hp * 0.3);
          playerHp = healAmount; // 恢复30%生命
          this.addLog('【天道护体】致死免疫触发，恢复30%生命！', 'heal', { source: 'player', effectName: '天道护体' });
          this.events.emit('combat:heal', { amount: healAmount, target: 'player' });
          continue;
        }

        // 玩家失败，恢复生命
        this.state.stats.currentHp = this.state.stats.hp;
        this.addLog(`被 ${monster.name} 击败...`, 'defeat', { source: monster.name, target: 'player' });
        this.events.emit('combat:defeat', {
          targetId: monster.id,
          targetName: monster.name,
        });

        return {
          victory: false,
          damageDealt: totalDamageDealt,
          damageTaken: totalDamageTaken,
          isCrit: false,
          drops: {},
          duration: (Date.now() - startTime) / 1000,
        };
      }
    }

    // 超过回合数，视为失败，恢复生命
    this.state.stats.currentHp = this.state.stats.hp;
    this.addLog(`未能在规定回合内击败 ${monster.name}...`, 'defeat', { source: monster.name, target: 'player' });
    this.events.emit('combat:defeat', {
      targetId: monster.id,
      targetName: monster.name,
    });
    return {
      victory: false,
      damageDealt: totalDamageDealt,
      damageTaken: totalDamageTaken,
      isCrit: false,
      drops: {},
      duration: (Date.now() - startTime) / 1000,
    };
  }

  /**
   * 计算伤害
   *
   * 公式：actualDmg = attack × skillMultiplier × (1 - reductionRate) × critCoeff
   * 减伤率：def / (def + 1000 + attackerLevel × 50)
   * 暴击伤害：1.5 + critDamage
   */
  calculateDamage(
    attack: number,
    critRate: number,
    critDamage: number,
    penetration: number,
    defenderDefense: number,
    attackerLevel: number,
    skillMultiplier = 1.0,
  ): { damage: number; isCrit: boolean } {
    // 穿透（软上限30%、硬上限75%）
    const effectivePenetration = this.applyCap(penetration, 0.30, 0.75);
    const effectiveDefense = defenderDefense * (1 - effectivePenetration);

    // 减伤率
    const reductionRate = effectiveDefense / (effectiveDefense + 1000 + attackerLevel * 50);

    // 暴击率（软上限30%、硬上限80%）
    const effectiveCritRate = this.applyCap(critRate, 0.30, 0.80);
    const isCrit = Math.random() < effectiveCritRate;

    // 暴击伤害（软上限100%、硬上限300%）
    const effectiveCritDmg = this.applyCap(critDamage, 1.00, 3.00);
    const critMultiplier = isCrit ? (1.5 + effectiveCritDmg) : 1.0;

    // 基础伤害
    let damage = attack * skillMultiplier * (1 - reductionRate) * critMultiplier;

    // 最低保底
    damage = Math.max(attack * 0.01, damage);

    return { damage: Math.floor(damage), isCrit };
  }

  /**
   * 属性软硬上限通用方法
   * 超出软上限的部分减半，硬上限为绝对上限
   */
  private applyCap(value: number, softCap: number, hardCap: number): number {
    if (value <= softCap) return value;
    const afterSoftCap = softCap + (value - softCap) * 0.5;
    return Math.min(afterSoftCap, hardCap);
  }

  private selectMonsterSkill(
    monster: MonsterTemplate,
    cooldowns: Record<string, number>,
    round: number,
    hpPercent: number,
  ): MonsterSkill | null {
    if (!monster.skills?.length) return null;

    const available = monster.skills
      .filter(skill => (cooldowns[skill.id] ?? -1) <= round)
      .filter(skill => !skill.triggerHpPercent || hpPercent <= skill.triggerHpPercent)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    return available[0] ?? null;
  }

  private isControlEffect(effectType: string): boolean {
    return ['stun', 'paralyze', 'freeze', 'frozen', 'bind', 'fear', 'silence'].includes(effectType);
  }

  private rollConfiguredDrops(monster: MonsterTemplate): Record<string, number> {
    const result: Record<string, number> = {};
    const drops = monster.drops;

    if (Array.isArray(drops)) {
      for (const drop of drops) {
        if (Math.random() >= (drop.chance ?? 1)) continue;
        result[drop.id] = (result[drop.id] ?? 0) + this.rollAmount(drop.min, drop.max);
      }
      return result;
    }

    for (const [itemId, drop] of Object.entries(drops)) {
      if (Math.random() >= (drop.chance ?? 1)) continue;
      result[itemId] = (result[itemId] ?? 0) + this.rollAmount(drop.min, drop.max);
    }
    return result;
  }

  private rollAmount(min = 1, max = 1): number {
    const low = Math.min(min, max);
    const high = Math.max(min, max);
    return low + Math.floor(Math.random() * (high - low + 1));
  }

  /**
   * 检查天道致死免疫
   *
   * 天道6件套效果：致死时免疫1次（10分钟冷却）
   */
  private checkDeathImmunity(): boolean {
    // 检查冷却
    if (Date.now() < this.deathImmunityCooldown) return false;

    // 检查是否有天道6件套效果
    // 通过检查装备的套装件数来判断
    const equipped = Object.values(this.state.equippedGear).filter(Boolean);
    if (equipped.length < 6) return false;

    // 简化判断：检查是否穿戴了6件天道装备
    let tiandaoCount = 0;
    for (const equipId of equipped) {
      const equip = this.state.allEquipment[equipId!];
      if (equip?.templateId.startsWith('tiandao_')) {
        tiandaoCount++;
      }
    }

    if (tiandaoCount >= 6) {
      // 触发免疫，设置10分钟冷却
      this.deathImmunityCooldown = Date.now() + 600000;
      return true;
    }

    return false;
  }

  /**
   * 获取幽冥6件套对亡灵伤害加成
   *
   * 幽冥6件套：对亡灵伤害+20%
   */
  private getYoumingSetBonus(): number {
    const equipped = Object.values(this.state.equippedGear).filter(Boolean);
    let youmingCount = 0;

    for (const equipId of equipped) {
      const equip = this.state.allEquipment[equipId!];
      if (equip?.templateId.startsWith('youming_')) {
        youmingCount++;
      }
    }

    return youmingCount >= 6 ? 0.20 : 0;
  }

  /**
   * 获取星球怪物列表（含普通怪和精英怪）
   */
  private getMonstersForPlanet(planetId: PlanetId): MonsterTemplate[] {
    return Object.values(this.monsterTemplates)
      .filter(m => m.planet === planetId && (m.type === 'normal' || m.type === 'elite'));
  }

  /**
   * 根据掉落表配置判定掉落 - 核心掉落系统
   *
   * 普通怪物：星币100%+材料80%+白色装备30%
   * 精英怪物：星币100%+材料100%+绿色装备50%+功法残页20%
   * Boss：星币100%+材料100%+蓝色装备80%+功法残页50%+特殊道具10%
   *
   * 掉落公式：掉落量 = 基础 x 怪物倍率 x 周目倍率 x (1+加成)
   */
  private rollDropTable(
    monsterType: 'normal' | 'elite' | 'boss',
    planetId: string,
    monsterLevel: number,
  ): Record<string, number> {
    const table = this.dropTables[monsterType] as { items: DropEntryItem[] } | BossDropTable;
    if (!table) return {};

    const result: Record<string, number> = {};

    // 遍历掉落表项目，按概率判定
    for (const item of table.items) {
      if (Math.random() >= (item.chance ?? 1.0)) continue;

      switch (item.id) {
        case 'starCoins':
          // Boss 按境界缩放星币
          if (monsterType === 'boss' && (table as BossDropTable).starCoinsByRealm) {
            const realmScale = this.getBossRealmQuantity((table as BossDropTable).starCoinsByRealm!);
            result['starCoins'] = realmScale.min + Math.floor(Math.random() * (realmScale.max - realmScale.min + 1));
          } else {
            const min = item.min ?? 100;
            const max = item.max ?? 500;
            result['starCoins'] = min + Math.floor(Math.random() * (max - min + 1));
          }
          break;

        case 'material':
          // 按星球材料池选取具体材料
          this.rollMaterialDrop(result, planetId, monsterType, table as BossDropTable);
          break;

        case 'equip':
          // 装备掉落判定
          this.rollEquipmentDropV2(result, monsterType, monsterLevel, item);
          break;

        case 'skill_fragment':
          // 功法残页掉落
          if (monsterType === 'boss' && (table as BossDropTable).skillFragmentPools) {
            this.rollSkillFragmentDrop(result, table as BossDropTable);
          } else {
            const min = item.min ?? 1;
            const max = item.max ?? 1;
            result['skill_fragment'] = min + Math.floor(Math.random() * (max - min + 1));
          }
          break;

        case 'special_item':
          // Boss 特殊道具掉落
          if (monsterType === 'boss' && (table as BossDropTable).specialItemPools) {
            this.rollSpecialItemDrop(result, table as BossDropTable);
          }
          break;

        default:
          // 其他掉落按 min/max 处理
          const iMin = item.min ?? 1;
          const iMax = item.max ?? 1;
          result[item.id] = iMin + Math.floor(Math.random() * (iMax - iMin + 1));
          break;
      }
    }

    // 应用倍率加成到数量型掉落（装备/特殊道具不走倍率）
    const multiplier = this.calculateDropMultiplier(monsterType);
    if (multiplier > 1) {
      for (const key of Object.keys(result)) {
        if (key.startsWith('equip_') || key === 'skill_fragment' || key.startsWith('special_')) continue;
        const baseAmount = result[key];
        if (baseAmount !== undefined) {
          result[key] = Math.max(1, Math.floor(baseAmount * multiplier));
        }
      }
    }

    return result;
  }

  /**
   * 材料掉落：根据怪物所在星球从材料池中选取
   */
  private rollMaterialDrop(
    result: Record<string, number>,
    planetId: string,
    monsterType: 'normal' | 'elite' | 'boss',
    bossTable: BossDropTable,
  ): void {
    let quantity: number;
    let pool: string[] | undefined;

    if (monsterType === 'boss' && bossTable.materialPools) {
      // Boss 按星球材料池 + 境界缩放数量
      pool = bossTable.materialPools[planetId] ?? Object.values(bossTable.materialPools)[0];
      if (!pool) return;

      if (bossTable.materialQuantityByRealm) {
        const q = this.getBossRealmQuantity(bossTable.materialQuantityByRealm);
        quantity = q.min + Math.floor(Math.random() * (q.max - q.min + 1));
      } else {
        quantity = 1 + Math.floor(Math.random() * 3);
      }
    } else {
      // 普通/精英怪：从掉落表 items 中读取材料数量
      const table = this.dropTables[monsterType];
      if (!table) return;
      const matItem = table.items.find(i => i.id === 'material');
      if (!matItem) return;
      const matMin = (matItem as DropEntryItem & { min?: number }).min;
      const matMax = (matItem as DropEntryItem & { max?: number }).max;
      if (matMin === undefined || matMax === undefined) return;

      quantity = matMin + Math.floor(Math.random() * (matMax - matMin + 1));

      // 从怪物模板获取该星球可掉落的材料
      const planetMonsters = Object.values(this.monsterTemplates)
        .filter(m => m.planet === planetId && m.type === 'normal');
      pool = this.extractMaterialIds(planetMonsters);
    }

    if (!pool || pool.length === 0) return;

    // 从材料池中随机选 N 种材料（数量=quantity 时选1种，或按配置随机选择）
    const materialCount = Math.min(quantity, pool.length);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    for (let i = 0; i < materialCount; i++) {
      const matId = shuffled[i];
      if (!matId) continue;
      const count = 1 + Math.floor(Math.random() * Math.max(1, Math.ceil(quantity / materialCount)));
      result[matId] = (result[matId] ?? 0) + count;
    }
  }

  /**
   * 从怪物模板中提取所有可掉落的材料ID
   */
  private extractMaterialIds(monsters: MonsterTemplate[]): string[] {
    const matIds = new Set<string>();
    const currencyIds = new Set(['starCoins', 'spiritStones', 'daoYun']);
    const specialIds = new Set(['enhancementStone', 'skill_fragment', 'blueprint', 'core', 'essence']);

    for (const monster of monsters) {
      if (!Array.isArray(monster.drops) && typeof monster.drops === 'object') {
        // Record 格式
        for (const key of Object.keys(monster.drops)) {
          if (!currencyIds.has(key) && !specialIds.has(key) && !key.endsWith('_blueprint') && !key.endsWith('_core')) {
            matIds.add(key);
          }
        }
      } else if (Array.isArray(monster.drops)) {
        for (const d of monster.drops) {
          if (!currencyIds.has(d.id) && !specialIds.has(d.id) && !d.id.endsWith('_blueprint') && !d.id.endsWith('_core')) {
            matIds.add(d.id);
          }
        }
      }
    }

    // 如果没有找到材料，回退到 materials 池
    if (matIds.size === 0) {
      return ['iron_ore', 'copper_ore', 'herb', 'stone', 'wood_crystal'];
    }

    return [...matIds];
  }

  /**
   * 装备掉落判定 v2 - 使用掉落表配置的品质偏向
   */
  private rollEquipmentDropV2(
    result: Record<string, number>,
    monsterType: 'normal' | 'elite' | 'boss',
    monsterLevel: number,
    itemConfig: DropEntryItem,
  ): void {
    // 获取品质偏向权重
    let qualityWeights: Record<string, number>;

    if (monsterType === 'boss') {
      const bossTable = this.dropTables.boss as BossDropTable;
      qualityWeights = bossTable.equipmentQualityBias ?? {
        common: 5, fine: 15, rare: 45, epic: 25, legendary: 8, mythic: 2,
      };
    } else if (itemConfig.qualityBias) {
      qualityWeights = itemConfig.qualityBias;
    } else {
      // 默认品质权重
      qualityWeights = monsterType === 'normal'
        ? { common: 70, fine: 25, rare: 5 }
        : { common: 20, fine: 35, rare: 30, epic: 10, legendary: 5 };
    }

    const total = Object.values(qualityWeights).reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    let quality = 'common';
    for (const [q, w] of Object.entries(qualityWeights)) {
      roll -= w;
      if (roll <= 0) {
        quality = q;
        break;
      }
    }

    result[`equip_${quality}_${monsterLevel}`] = 1;
  }

  /**
   * 功法残页掉落（Boss专属）- 按境界从技能池选取
   */
  private rollSkillFragmentDrop(result: Record<string, number>, bossTable: BossDropTable): void {
    if (!bossTable.skillFragmentPools) return;

    const realm = this.state.realm.realm;
    const realmKey = realm as string;
    const pool = bossTable.skillFragmentPools[realmKey] ?? Object.values(bossTable.skillFragmentPools)[0];
    if (!pool || pool.length === 0) return;

    // 按境界缩放数量
    let quantity = 1;
    if (bossTable.skillFragmentQuantityByRealm) {
      const q = this.getBossRealmQuantity(bossTable.skillFragmentQuantityByRealm);
      quantity = q.min + Math.floor(Math.random() * (q.max - q.min + 1));
    }

    // 从技能池随机选取
    const skillId = pool[Math.floor(Math.random() * pool.length)];
    if (!skillId) return;

    result[`skill_fragment_${skillId}`] = quantity;
  }

  /**
   * 特殊道具掉落（Boss专属）- 加权随机从特殊道具池选取
   */
  private rollSpecialItemDrop(result: Record<string, number>, bossTable: BossDropTable): void {
    if (!bossTable.specialItemPools) return;

    const realm = this.state.realm.realm;
    const realmKey = realm as string;
    const pool = bossTable.specialItemPools[realmKey] ?? Object.values(bossTable.specialItemPools)[0];
    if (!pool || pool.length === 0) return;

    // 加权随机选择
    const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = Math.random() * totalWeight;
    let selected: { id: string; min: number; max: number } | null = null;

    for (const entry of pool) {
      roll -= entry.weight;
      if (roll <= 0) {
        selected = entry;
        break;
      }
    }

    if (!selected) selected = pool[pool.length - 1]!;
    if (!selected) return;

    const quantity = selected.min + Math.floor(Math.random() * (selected.max - selected.min + 1));
    result[selected.id] = (result[selected.id] ?? 0) + quantity;
  }

  /**
   * Boss掉落境界缩放辅助 - 获取当前境界对应的数量范围
   */
  private getBossRealmQuantity(realmMap: Record<string, { min: number; max: number }>): { min: number; max: number } {
    const realm = this.state.realm.realm as string;
    const entry = realmMap[realm];
    if (entry) return entry;

    // 回退到第一个可用条目
    const keys = Object.keys(realmMap);
    if (keys.length > 0 && realmMap[keys[0]!]) return realmMap[keys[0]!]!;

    return { min: 1, max: 1 };
  }

  /**
   * 计算掉落总倍率
   *
   * 公式：总倍率 = 怪物类型倍率 x (1 + 周目难度倍率 - 1 + 装备词条掉率加成 + 无尽天赋掉率加成) x 难度配置倍率
   * 简化：总倍率 = 怪物类型倍率 x 周目倍率 x (1 + 装备掉率 + 天赋掉率) x 难度配置倍率
   *
   * - 怪物类型：普通1.0 / 精英1.5 / Boss2.0
   * - 周目倍率：state.cycle.dropMultiplier（1周目=1.0, 2周目=1.5, ...）
   * - 装备词条：所有已装备物品的 dropRate 词条之和
   * - 无尽天赋：sup_4 天赋等级 x 2%（最大50%）
   */
  private calculateDropMultiplier(monsterType: 'normal' | 'elite' | 'boss'): number {
    // 怪物类型倍率
    const typeMultiplier: Record<string, number> = { normal: 1.0, elite: 1.5, boss: 2.0 };
    const monsterMul = typeMultiplier[monsterType] ?? 1.0;

    // 周目难度倍率
    const cycleMul = this.state.cycle?.dropMultiplier ?? 1.0;

    // 装备词条掉率加成（从已装备物品的 dropRate 词条累加）
    let equipDropBonus = 0;
    const equipped = Object.values(this.state.equippedGear).filter(Boolean);
    for (const equipId of equipped) {
      const equip = this.state.allEquipment[equipId!];
      if (!equip) continue;
      for (const affix of equip.affixes) {
        if (affix.type === 'dropRate' || affix.type === 'luckyStar') {
          equipDropBonus += affix.isNegative ? -affix.value : affix.value;
        }
      }
    }

    // 无尽天赋掉率加成（sup_4：每级+2%，百分比值转小数）
    const endlessTalents = this.state.endless?.talents ?? {};
    const dropTalentLevel = endlessTalents['sup_4']?.level ?? 0;
    const endlessDropBonus = (dropTalentLevel * 2) / 100; // 2% per level, convert to decimal

    // 总加成系数
    const techDropBonus = this.getTechBonus('dropRate');
    const bonusFactor = 1 + equipDropBonus + endlessDropBonus + techDropBonus;

    return monsterMul * cycleMul * Math.max(0.1, bonusFactor);
  }

  /**
   * 处理掉落物
   */
  private processDrops(drops: Record<string, number>): void {
    // 记录掉落展示
    this.state.combat.lastDropItems = [];

    for (const [itemId, amount] of Object.entries(drops)) {
      const finalAmount = this.applyCurrencyGainBonus(itemId, amount);
      drops[itemId] = finalAmount;

      if (itemId === 'starCoins') {
        this.state.currency.starCoins += finalAmount;
        this.state.stats_log.totalStarCoinsEarned += finalAmount;
        this.state.combat.lastDropItems.push({ itemId, itemName: '星币', quantity: finalAmount, quality: 'common' });
      } else if (itemId === 'spiritStones') {
        this.state.currency.spiritStones += finalAmount;
        this.state.stats_log.totalSpiritStonesEarned += finalAmount;
        this.state.combat.lastDropItems.push({ itemId, itemName: '灵石', quantity: finalAmount, quality: 'rare' });
      } else if (itemId === 'daoYun') {
        this.state.currency.daoYun += finalAmount;
        this.state.combat.lastDropItems.push({ itemId, itemName: '道韵', quantity: finalAmount, quality: 'legendary' });
      } else if (itemId.startsWith('skill_fragment_')) {
        // 功法残页掉落：格式 skill_fragment_{skillId}
        const skillId = itemId.replace('skill_fragment_', '');
        const existing = this.state.inventory.items[itemId];
        if (existing) {
          existing.quantity += finalAmount;
        } else {
          this.state.inventory.items[itemId] = {
            id: itemId,
            name: `${getItemName(skillId)}残页`,
            type: 'resource',
            quantity: finalAmount,
            maxStack: 999,
          };
        }
        this.state.combat.lastDropItems.push({ itemId, itemName: getItemName(skillId) + '残页', quantity: finalAmount, quality: 'rare' });
        // 通知技能系统
        this.events.emit('combat:skillFragmentDrop', { skillId, amount: finalAmount });
      } else if (itemId.startsWith('equip_')) {
        // 装备掉落：解析品质和等级，触发装备生成事件
        // 格式：equip_{quality}_{level}
        const parts = itemId.split('_');
        const quality = parts[1] ?? 'common';
        const level = parseInt(parts[2] ?? '1', 10);
        this.state.combat.lastDropItems.push({ itemId, itemName: `Lv${level}装备`, quantity: finalAmount, quality });
        this.events.emit('combat:equipDrop', { quality, level, count: finalAmount });
      } else {
        // 添加到背包（材料/道具等）
        const existing = this.state.inventory.items[itemId];
        if (existing) {
          existing.quantity += finalAmount;
        } else {
          this.state.inventory.items[itemId] = {
            id: itemId,
            name: getItemName(itemId),
            type: 'resource',
            quantity: finalAmount,
            maxStack: 999,
          };
        }
        this.state.combat.lastDropItems.push({ itemId, itemName: getItemName(itemId), quantity: finalAmount, quality: 'common' });
      }
    }

    if (this.state.combat.lastDropItems.length > 0) {
      const summary = this.state.combat.lastDropItems
        .map(item => `${item.itemName}×${displayValue(item.quantity)}`)
        .join('、');
      this.addLog(`获得掉落：${summary}`, 'drop');
    }
  }

  /**
   * 挑战Boss
   */
  challengeBoss(bossId: string): CombatResult | null {
    const boss = this.bossTemplates[bossId];
    if (!boss) return null;

    // 检查解锁条件
    if (boss.unlockCondition && this.state.realm.level < boss.unlockCondition.level) {
      return null;
    }

    // 检查刷新时间
    const lastKilled = this.state.combat.bossTimers[bossId] ?? 0;
    const now = Date.now();
    if (now < lastKilled) {
      return null; // 还在冷却中
    }

    this.lastCombatMonster = {
      name: boss.name,
      maxHp: boss.stats.hp,
      currentHp: boss.stats.hp,
      isBoss: true,
    };
    this.events.emit('combat:bossStart', { bossId, bossName: boss.name });

    // 执行Boss战（事件已在 executeCombat 内发射）
    const result = this.executeCombat(boss);
    if (this.lastCombatMonster?.name === boss.name) {
      this.lastCombatMonster.currentHp = result.victory ? 0 : Math.floor(boss.stats.hp * 0.5);
    }

    if (result.victory) {
      // 处理掉落
      this.processDrops(result.drops);

      // 设置刷新时间
      const refreshInterval = (boss.refreshInterval ?? 180) * 1000;
      this.state.combat.bossTimers[bossId] = now + refreshInterval;

      // 更新统计
      this.state.combat.bossKillCounts[bossId] =
        (this.state.combat.bossKillCounts[bossId] ?? 0) + 1;
      this.events.emit('boss:killed', { bossId, bossName: boss.name });
      this.events.emit('combat:bossDefeated', { bossId, bossName: boss.name, planet: boss.planet });

      // 道韵掉落（混沌星Boss 60%概率1~2道韵）
      if (bossId.includes('hundun') && Math.random() < 0.6) {
        const daoYunDrop = Math.random() < 0.5 ? 1 : 2;
        this.state.currency.daoYun += daoYunDrop;
        result.drops['daoYun'] = daoYunDrop;
        this.state.combat.lastDropItems.push({ itemId: 'daoYun', itemName: '道韵', quantity: daoYunDrop, quality: 'legendary' });
        this.addLog(`获得掉落：道韵×${displayValue(daoYunDrop)}`, 'drop');
      }
    }

    return result;
  }

  /**
   * 获取Boss状态
   */
  getBossStatus(bossId: string): {
    available: boolean;
    cooldownRemaining: number;
    killCount: number;
  } {
    const lastKilled = this.state.combat.bossTimers[bossId] ?? 0;
    const now = Date.now();
    const cooldownRemaining = Math.max(0, lastKilled - now);

    return {
      available: now >= lastKilled,
      cooldownRemaining: cooldownRemaining / 1000,
      killCount: this.state.combat.bossKillCounts[bossId] ?? 0,
    };
  }

  /**
   * 获取当前战斗实例
   */
  getCurrentCombat(): CombatInstance | null {
    return this.currentCombat;
  }

  /**
   * 添加战斗日志（同时维护纯文本和结构化两条日志）
   */
  addLog(
    message: string,
    type: CombatLogType = 'info',
    extra?: { source?: string; target?: string; value?: number; effectName?: string },
  ): void {
    // 纯文本日志（保持兼容）
    this.combatLog.unshift(message);
    if (this.combatLog.length > 50) {
      this.combatLog.pop();
    }

    // 结构化日志
    this.structuredLog.push({
      id: ++this.logIdCounter,
      timestamp: Date.now(),
      type,
      message,
      source: extra?.source,
      target: extra?.target,
      value: extra?.value,
      effectName: extra?.effectName,
    });
    if (this.structuredLog.length > 200) {
      this.structuredLog.shift();
    }
  }

  beforeSave(): void {}
  afterLoad(): void {}
  reset(): void {
    this.currentCombat = null;
    this.combatLog = [];
    this.structuredLog = [];
  }
}

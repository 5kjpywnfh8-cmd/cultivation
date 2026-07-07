/**
 * 星渊仙途 - 技能系统
 *
 * 职责：
 * - 技能槽管理（练气1主动0被动→筑基2主动1被动→金丹3主动1被动）
 * - 主动技能释放：伤害计算、特效应用、冷却
 * - 被动技能效果：通过 modifier 叠加
 *
 * 设计参考：07-技能系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState } from '../core/GameState';

/** 技能配置 */
interface SkillConfig {
  id: string;
  name: string;
  type: 'active' | 'passive';
  description: string;
  damageMultiplier?: number;
  cooldown: number;
  effects?: Record<string, any>;
  maxEvolutionLevel?: number;
  maxEvolutionEffects?: Record<string, any>;
  unlockCondition?: { level?: number; item?: string; techNode?: string; endlessFloor?: number; cycle?: number };
  /** 元素属性（thunder/fire/ice/chaos） */
  element?: string;
}

const LEGACY_SKILL_ID_MIGRATIONS: Record<string, string> = {
  'endless轮回': 'endless_reincarnation',
};

export class SkillSystem implements GameSystem {
  readonly name = 'Skill';

  private state: PlayerState;
  private events: EventBus;
  private skillConfigs: Record<string, SkillConfig>;
  /** 上一个使用的主动技能ID（用于万法归宗） */
  private lastUsedSkillId: string | null = null;

  constructor(state: PlayerState, events: EventBus, skillConfigs: Record<string, SkillConfig>) {
    this.state = state;
    this.events = events;
    this.skillConfigs = skillConfigs;
    this.migrateLegacySkillIds();
    this.registerTechUnlocks();
  }

  update(_dt: number): void {}

  /**
   * 学习技能（需要功法秘籍）
   */
  learnSkill(skillId: string): boolean {
    const config = this.skillConfigs[skillId];
    if (!config) return false;

    const existing = this.state.skills[skillId];
    if (existing?.status === 'learned') return false;

    // 检查是否有功法秘籍
    const bookId = `skill_book_${skillId}`;
    const bookItem = this.state.inventory.items[bookId];
    if (!bookItem || bookItem.quantity < 1) return false;

    // 消耗秘籍
    bookItem.quantity -= 1;
    if (bookItem.quantity <= 0) {
      delete this.state.inventory.items[bookId];
    }

    return this.unlockSkill(skillId, 'book');
  }

  /**
   * 科技树解锁功法：战斗分支研究成功后直接习得对应基础功法。
   */
  unlockSkillFromTech(skillId: string): boolean {
    return this.unlockSkill(skillId, 'tech');
  }

  private registerTechUnlocks(): void {
    this.events.on('tech:unlocked', (data: unknown) => {
      const nodeId = (data as { nodeId?: string } | undefined)?.nodeId;
      if (!nodeId) return;

      for (const [skillId, config] of Object.entries(this.skillConfigs)) {
        if (config.unlockCondition?.techNode === nodeId) {
          this.unlockSkillFromTech(skillId);
        }
      }
    });
  }

  private unlockSkill(skillId: string, method: 'book' | 'tech' | 'synthesis'): boolean {
    const config = this.skillConfigs[skillId];
    if (!config) return false;

    const existing = this.state.skills[skillId];
    if (existing?.status === 'learned') return false;

    this.state.skills[skillId] = {
      id: skillId,
      name: config.name,
      type: config.type,
      status: 'learned',
      trainLevel: 0,
      evolutionLevel: 0,
      fragmentCount: 0,
      fragmentRequired: 0,
      cooldownEndsAt: 0,
    };

    this.state.stats_log.learnedSkillCount += 1;
    this.events.emit('skill:learned', { skillId, method });
    return true;
  }

  private migrateLegacySkillIds(): void {
    for (const [legacyId, nextId] of Object.entries(LEGACY_SKILL_ID_MIGRATIONS)) {
      const legacySkill = this.state.skills[legacyId];
      const nextConfig = this.skillConfigs[nextId];
      if (!legacySkill || !nextConfig) continue;

      const existingNext = this.state.skills[nextId];
      this.state.skills[nextId] = {
        ...legacySkill,
        ...(existingNext ?? {}),
        id: nextId,
        name: nextConfig.name,
        type: nextConfig.type,
        trainLevel: Math.max(legacySkill.trainLevel ?? 0, existingNext?.trainLevel ?? 0),
        evolutionLevel: Math.max(legacySkill.evolutionLevel ?? 0, existingNext?.evolutionLevel ?? 0),
        fragmentCount: Math.max(legacySkill.fragmentCount ?? 0, existingNext?.fragmentCount ?? 0),
        fragmentRequired: existingNext?.fragmentRequired ?? legacySkill.fragmentRequired ?? 0,
        cooldownEndsAt: Math.max(legacySkill.cooldownEndsAt ?? 0, existingNext?.cooldownEndsAt ?? 0),
      };

      delete this.state.skills[legacyId];
      this.state.activeSkillSlots = this.state.activeSkillSlots.map(id => id === legacyId ? nextId : id);
      this.state.passiveSkillSlots = this.state.passiveSkillSlots.map(id => id === legacyId ? nextId : id);
      this.state.endless.unlockedSkills = this.state.endless.unlockedSkills.map(id => id === legacyId ? nextId : id);
    }
  }

  private getMaxEvolutionLevel(config: SkillConfig): number {
    return config.maxEvolutionLevel ?? Infinity;
  }

  /**
   * 通过残页合成功法
   *
   * 残页需求：御剑术5页/雷霆万钧8页/破空斩10页/诛仙剑阵10页/天道轮回20页
   */
  synthesizeSkill(skillId: string): boolean {
    const config = this.skillConfigs[skillId];
    if (!config) return false;

    const existing = this.state.skills[skillId];
    if (existing?.status === 'learned') return false;

    // 残页需求表
    const fragmentRequirements: Record<string, number> = {
      sword_dance: 5,
      thunder_strike: 8,
      sky_break: 10,
      immortal_sword_array: 10,
      tian_dao_reincarnation: 20,
    };

    const required = fragmentRequirements[skillId] ?? 10;
    const fragmentId = `skill_fragment_${skillId}`;
    const fragmentItem = this.state.inventory.items[fragmentId];

    if (!fragmentItem || fragmentItem.quantity < required) return false;

    // 消耗残页
    fragmentItem.quantity -= required;
    if (fragmentItem.quantity <= 0) {
      delete this.state.inventory.items[fragmentId];
    }

    return this.unlockSkill(skillId, 'synthesis');
  }

  /**
   * 修炼技能（消耗功法残页提升等级）
   *
   * 每次修炼消耗 fragmentRequired 个残页，提升 evolutionLevel
   * 效果：主动技能倍率 +10%/级，被动技能效果 +15%/级
   */
  trainSkill(skillId: string): boolean {
    const config = this.skillConfigs[skillId];
    if (!config) return false;

    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return false;

    // 最高修炼等级 100
    if (skill.trainLevel >= 100) return false;

    // 计算需要的残页数（每级递增：5/10/15/.../500）
    const required = (skill.trainLevel + 1) * 5;

    // 检查残页
    const fragmentId = `skill_fragment_${skillId}`;
    const fragmentItem = this.state.inventory.items[fragmentId];
    if (!fragmentItem || fragmentItem.quantity < required) return false;

    // 消耗残页
    fragmentItem.quantity -= required;
    if (fragmentItem.quantity <= 0) {
      delete this.state.inventory.items[fragmentId];
    }

    // 提升修炼等级
    skill.trainLevel += 1;

    this.events.emit('skill:trained', { skillId, level: skill.trainLevel });
    return true;
  }

  /**
   * 进化技能（消耗进化精华 + 星币）
   *
   * 进化效果：
   * - 主动技能：倍率 +20%/级，冷却 -1%/级（最低50%）
   * - 被动技能：效果 +15%/级
   *
   * 成功率：max(10%, 100% - 进化等级 × 2%)
   */
  evolveSkill(skillId: string): { success: boolean; newLevel: number } | null {
    const config = this.skillConfigs[skillId];
    if (!config) return null;

    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return null;

    const maxEvolutionLevel = this.getMaxEvolutionLevel(config);
    if (skill.evolutionLevel >= maxEvolutionLevel) return null;

    // 计算消耗
    const essenceRequired = (skill.evolutionLevel + 1) * 5;
    const coinRequired = (skill.evolutionLevel + 1) * 1000000;

    // 检查进化精华
    const essenceItem = this.state.inventory.items['evolution_essence'];
    if (!essenceItem || essenceItem.quantity < essenceRequired) return null;

    // 检查星币
    if (this.state.currency.starCoins < coinRequired) return null;

    // 计算成功率
    const successRate = Math.max(0.10, 1.0 - skill.evolutionLevel * 0.02);

    // 消耗精华（无论成败都消耗）
    essenceItem.quantity -= essenceRequired;
    if (essenceItem.quantity <= 0) {
      delete this.state.inventory.items['evolution_essence'];
    }

    // 先扣星币
    this.state.currency.starCoins -= coinRequired;

    // 判定成功
    const success = Math.random() < successRate;

    if (success) {
      skill.evolutionLevel += 1;
      this.events.emit('skill:evolved', { skillId, level: skill.evolutionLevel, success: true });
      return { success: true, newLevel: skill.evolutionLevel };
    } else {
      // 失败退还星币（精华不退还）
      this.state.currency.starCoins += coinRequired;
      this.events.emit('skill:evolveFailed', { skillId, level: skill.evolutionLevel });
      return { success: false, newLevel: skill.evolutionLevel };
    }
  }

  /**
   * 获取进化信息
   */
  getEvolutionInfo(skillId: string): {
    level: number;
    maxLevel: number;
    essenceRequired: number;
    coinRequired: number;
    successRate: number;
    canEvolve: boolean;
  } | null {
    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return null;
    const config = this.skillConfigs[skillId];
    if (!config) return null;

    const essenceRequired = (skill.evolutionLevel + 1) * 5;
    const coinRequired = (skill.evolutionLevel + 1) * 1000000;
    const successRate = Math.max(0.10, 1.0 - skill.evolutionLevel * 0.02);

    const essenceItem = this.state.inventory.items['evolution_essence'];
    const hasEssence = (essenceItem?.quantity ?? 0) >= essenceRequired;
    const hasCoins = this.state.currency.starCoins >= coinRequired;
    const maxLevel = this.getMaxEvolutionLevel(config);
    const belowCap = skill.evolutionLevel < maxLevel;

    return {
      level: skill.evolutionLevel,
      maxLevel,
      essenceRequired,
      coinRequired,
      successRate,
      canEvolve: belowCap && hasEssence && hasCoins,
    };
  }

  /**
   * 获取技能修炼信息
   */
  getTrainingInfo(skillId: string): { level: number; maxLevel: number; fragments: number; required: number; canTrain: boolean } | null {
    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return null;

    const required = (skill.trainLevel + 1) * 5;
    const fragmentId = `skill_fragment_${skillId}`;
    const fragments = this.state.inventory.items[fragmentId]?.quantity ?? 0;

    return {
      level: skill.trainLevel,
      maxLevel: 100,
      fragments,
      required,
      canTrain: skill.trainLevel < 100 && fragments >= required,
    };
  }

  /**
   * 装备技能到槽位
   */
  equipSkill(skillId: string, slotIndex: number): boolean {
    const config = this.skillConfigs[skillId];
    if (!config) return false;

    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return false;

    if (config.type === 'active') {
      if (slotIndex < 0 || slotIndex >= this.state.unlockedActiveSlots) return false;
      this.state.activeSkillSlots[slotIndex] = skillId;
    } else {
      if (slotIndex < 0 || slotIndex >= this.state.unlockedPassiveSlots) return false;
      this.state.passiveSkillSlots[slotIndex] = skillId;
    }

    this.events.emit('skill:equipped', { skillId, slotIndex });
    return true;
  }

  /**
   * 卸下技能
   */
  unequipSkill(slotType: 'active' | 'passive', slotIndex: number): boolean {
    if (slotType === 'active') {
      if (slotIndex < 0 || slotIndex >= this.state.unlockedActiveSlots) return false;
      this.state.activeSkillSlots[slotIndex] = null;
    } else {
      if (slotIndex < 0 || slotIndex >= this.state.unlockedPassiveSlots) return false;
      this.state.passiveSkillSlots[slotIndex] = null;
    }

    this.events.emit('skill:unequipped', { slotType, slotIndex });
    return true;
  }

  /**
   * 获取元素伤害加成
   *
   * 天晶6件套：雷属性伤害+30%
   */
  private getElementDamageBonus(element: string): number {
    let bonus = 1.0;

    // 检查装备的套装效果
    const equipped = Object.values(this.state.equippedGear).filter(Boolean);
    let tianjingCount = 0;

    for (const equipId of equipped) {
      const equip = this.state.allEquipment[equipId!];
      if (equip?.templateId.startsWith('tianjing_')) {
        tianjingCount++;
      }
    }

    // 天晶6件套：雷属性伤害+30%
    if (element === 'thunder' && tianjingCount >= 6) {
      bonus += 0.30;
    }

    return bonus;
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

  /**
   * 计算技能伤害（穿透、减伤、暴击）
   *
   * 提取为独立方法，确保 useSkill 和 useWanfaGuizong 使用一致的战斗公式。
   */
  private calculateSkillDamage(multiplier: number, defenderDefense: number): { damage: number; isCrit: boolean } {
    const attack = this.state.stats.attack;
    const critRate = this.state.stats.critRate ?? 0;
    const critDamage = this.state.stats.critDamage ?? 0;
    const penetration = this.state.stats.penetration ?? 0;

    // 穿透（软上限30%、硬上限75%）
    const effectivePenetration = this.applyCap(penetration, 0.30, 0.75);
    const effectiveDefense = defenderDefense * (1 - effectivePenetration);

    // 减伤率（使用攻击方等级）
    const attackerLevel = this.state.realm.level;
    const reductionRate = effectiveDefense / (effectiveDefense + 1000 + attackerLevel * 50);

    // 暴击率（软上限30%、硬上限80%）
    const effectiveCritRate = this.applyCap(critRate, 0.30, 0.80);
    const isCrit = Math.random() < effectiveCritRate;

    // 暴击伤害（软上限100%、硬上限300%）
    const effectiveCritDmg = this.applyCap(critDamage, 1.00, 3.00);
    const critMultiplier = isCrit ? (1.5 + effectiveCritDmg) : 1.0;

    // 最终伤害
    let damage = attack * multiplier * (1 - reductionRate) * critMultiplier;
    damage = Math.max(attack * 0.01, damage);
    damage = Math.floor(damage);

    return { damage, isCrit };
  }

  /**
   * 使用主动技能
   *
   * @param skillId 技能ID
   * @param defenderDefense 防御方防御力（怪物/Boss）
   */
  useSkill(skillId: string, defenderDefense = 0): { damage: number; isCrit: boolean; effects: string[]; effectData: Array<{ type: string; value: number }> } | null {
    const config = this.skillConfigs[skillId];
    if (!config || config.type !== 'active') return null;

    const skill = this.state.skills[skillId];
    if (!skill || skill.status !== 'learned') return null;

    // 检查是否装备在主动槽位
    const isEquipped = this.state.activeSkillSlots.includes(skillId);
    if (!isEquipped) return null;

    // 检查冷却
    if (Date.now() < skill.cooldownEndsAt) return null;

    // 计算伤害（使用完整战斗公式）
    const baseMultiplier = config.damageMultiplier ?? 1.0;

    // 进化加成：倍率 +20%/级
    const evolutionBonus = 1 + skill.evolutionLevel * 0.2;

    // 元素伤害加成（雷属性+30%来自天晶6件套）
    let elementBonus = 1.0;
    if (config.element === 'thunder') {
      elementBonus = this.getElementDamageBonus('thunder');
    }

    const multiplier = baseMultiplier * evolutionBonus * elementBonus;
    const { damage, isCrit } = this.calculateSkillDamage(multiplier, defenderDefense);

    // 设置冷却（进化减少冷却：-1%/级，最低50%）
    const cdr = this.getCooldownReduction();
    const evolutionCdr = Math.min(skill.evolutionLevel * 0.01, 0.5);
    const finalCd = config.cooldown * (1 - Math.min(cdr + evolutionCdr, 0.5));
    skill.cooldownEndsAt = Date.now() + finalCd * 1000;

    // 收集特效数据（返回结构化数据，由调用方应用到目标）
    const effects: string[] = [];
    const effectData: Array<{ type: string; value: number }> = [];
    if (config.effects) {
      for (const [effect, value] of Object.entries(config.effects)) {
        effects.push(`${effect}: ${value}`);
        effectData.push({ type: effect, value });
      }
    }

    // 记录上一个使用的技能（用于万法归宗）
    this.lastUsedSkillId = skillId;

    this.events.emit('skill:used', { skillId, damage, isCrit, effects });
    return { damage, isCrit, effects, effectData };
  }

  /**
   * 万法归宗：复制上一个主动技能的效果和伤害
   * 倍率上限500%，复制技能冷却减半
   */
  useWanfaGuizong(defenderDefense = 0): { damage: number; isCrit: boolean; effects: string[]; effectData: Array<{ type: string; value: number }> } | null {
    if (!this.lastUsedSkillId) return null;

    const lastConfig = this.skillConfigs[this.lastUsedSkillId];
    if (!lastConfig || lastConfig.type !== 'active') return null;

    // 进化加成：继承被复制技能的进化等级
    const lastSkill = this.state.skills[this.lastUsedSkillId];
    const evolutionBonus = lastSkill ? (1 + lastSkill.evolutionLevel * 0.2) : 1.0;

    // 元素伤害加成（继承被复制技能的元素属性）
    let elementBonus = 1.0;
    if (lastConfig.element === 'thunder') {
      elementBonus = this.getElementDamageBonus('thunder');
    }

    // 复制倍率，上限500%
    const copiedMultiplier = Math.min(lastConfig.damageMultiplier ?? 1.0, 5.0);
    const multiplier = copiedMultiplier * evolutionBonus * elementBonus;

    const { damage, isCrit } = this.calculateSkillDamage(multiplier, defenderDefense);

    const effects: string[] = [`复制: ${lastConfig.name}`, `倍率: ${(copiedMultiplier * 100).toFixed(0)}%`];
    const effectData: Array<{ type: string; value: number }> = [];

    return { damage, isCrit, effects, effectData };
  }

  /**
   * 获取被动技能加成
   *
   * 进化等级：效果 +15%/级，修炼等级：效果 +15%/级。
   */
  getPassiveBonus(effectType: string): number {
    let bonus = 0;
    for (const [skillId, skill] of Object.entries(this.state.skills)) {
      if (skill.status !== 'learned' || skill.type !== 'passive') continue;
      const config = this.skillConfigs[skillId];
      if (config?.effects?.[effectType]) {
        let effectValue = config.effects[effectType];
        // 进化加成：效果 +15%/级
        effectValue *= (1 + skill.evolutionLevel * 0.15);
        // 修炼加成：效果 +15%/级
        effectValue *= (1 + skill.trainLevel * 0.15);
        bonus += effectValue;
      }
    }
    return bonus;
  }

  /**
   * 获取冷却缩减
   */
  getCooldownReduction(): number {
    let cdr = 0;
    // 装备词条
    for (const equipId of Object.values(this.state.equippedGear)) {
      if (!equipId) continue;
      const equip = this.state.allEquipment[equipId];
      if (!equip) continue;
      for (const affix of equip.affixes) {
        if (affix.type === 'cdReduction') cdr += affix.value;
      }
    }
    return cdr;
  }

  /**
   * 获取技能列表
   */
  getSkillList(): { id: string; name: string; type: string; learned: boolean; hasBook: boolean; cooldownRemaining: number; damageMultiplier: number; cooldown: number; effects: Record<string, number> | undefined; description: string; evolutionLevel: number }[] {
    return Object.entries(this.skillConfigs).map(([id, config]) => {
      const skill = this.state.skills[id];
      const learned = skill?.status === 'learned';
      const cooldownRemaining = learned ? Math.max(0, (skill.cooldownEndsAt - Date.now()) / 1000) : 0;
      const bookId = `skill_book_${id}`;
      const hasBook = (this.state.inventory.items[bookId]?.quantity ?? 0) > 0;
      return {
        id,
        name: config.name,
        type: config.type,
        learned,
        hasBook,
        cooldownRemaining,
        damageMultiplier: config.damageMultiplier ?? 0,
        cooldown: config.cooldown,
        effects: config.effects,
        description: config.description,
        evolutionLevel: skill?.evolutionLevel ?? 0,
      };
    });
  }

}

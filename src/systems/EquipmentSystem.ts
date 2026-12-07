/**
 * 星渊仙途 - 装备系统
 *
 * 职责：
 * - 装备打造（消耗材料 + 星币 → 按品质概率产出装备）
 * - 装备穿戴/卸下
 * - 装备分解（返还30%材料）
 * - 装备出售（按品质返回星币）
 * - 装备属性计算
 *
 * 设计参考：04-装备系统.md
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { SetBonusSystem } from './SetBonusSystem';
import type {
  PlayerState, Equipment, EquipmentSlot, EquipmentQuality,
} from '../core/GameState';
import { addToInventory } from '../utils/inventory';
import { getItemName } from '../utils/names';
import type { AffixSystem } from './AffixSystem';

/** 品质系数表 */
const QUALITY_COEFFICIENTS: Record<EquipmentQuality, number> = {
  common: 1.0,
  fine: 1.3,
  rare: 1.7,
  epic: 2.2,
  legendary: 3.0,
  mythic: 4.0,
  primordial: 5.0,
  ancient: 5.0,
  infinite: 10.0, // 基础值，实际按品质等级计算
};

const INFINITE_INITIAL_QUALITY_LEVEL = 1;

/**
 * 计算无限品质系数
 * 公式：1 + 0.5 × min(L, 10) + 0.3 × max(0, L-10)
 */
function getInfiniteQualityCoeff(qualityLevel: number): number {
  const level = Math.max(INFINITE_INITIAL_QUALITY_LEVEL, Math.floor(qualityLevel));
  return 1 + 0.5 * Math.min(level, 10) + 0.3 * Math.max(0, level - 10);
}

/** 打造概率表 */
const CRAFT_PROBABILITIES: { quality: EquipmentQuality; chance: number }[] = [
  { quality: 'common', chance: 0.40 },
  { quality: 'fine', chance: 0.30 },
  { quality: 'rare', chance: 0.18 },
  { quality: 'epic', chance: 0.09 },
  { quality: 'legendary', chance: 0.025 },
  { quality: 'mythic', chance: 0.005 },
];

/** 部位系数表 */
const PART_COEFFICIENTS: Record<EquipmentSlot, { attack: number; defense: number; hp: number }> = {
  weapon:   { attack: 1.0, defense: 0,   hp: 0 },
  helmet:   { attack: 0,   defense: 0.6, hp: 0.5 },
  armor:    { attack: 0,   defense: 0.8, hp: 0.8 },
  gauntlet: { attack: 0.4, defense: 0.3, hp: 0.2 },
  boot:     { attack: 0.2, defense: 0.4, hp: 0.4 },
  talisman: { attack: 0.6, defense: 0.2, hp: 0.5 },
};

const EQUIPMENT_SLOTS: EquipmentSlot[] = ['weapon', 'helmet', 'armor', 'gauntlet', 'boot', 'talisman'];

const EQUIPMENT_REALM_BASES: { minLevel: number; maxLevel: number; base: { attack: number; defense: number; hp: number } }[] = [
  { minLevel: 1, maxLevel: 10, base: { attack: 15, defense: 8, hp: 50 } },
  { minLevel: 11, maxLevel: 20, base: { attack: 120, defense: 60, hp: 400 } },
  { minLevel: 21, maxLevel: 30, base: { attack: 800, defense: 400, hp: 3000 } },
  { minLevel: 31, maxLevel: 40, base: { attack: 5000, defense: 2500, hp: 20000 } },
  { minLevel: 41, maxLevel: 50, base: { attack: 35000, defense: 18000, hp: 150000 } },
  { minLevel: 51, maxLevel: 60, base: { attack: 250000, defense: 120000, hp: 1000000 } },
  { minLevel: 61, maxLevel: Number.MAX_SAFE_INTEGER, base: { attack: 2000000, defense: 1000000, hp: 8000000 } },
];

const REALM_MIN_LEVELS: Record<string, number> = {
  '练气': 1,
  '筑基': 11,
  '金丹': 21,
  '元婴': 31,
  '化神': 41,
  '渡劫': 51,
  '无限': 61,
};

function getEquipmentRealmBase(level: number): { attack: number; defense: number; hp: number } {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  return EQUIPMENT_REALM_BASES.find(range => safeLevel >= range.minLevel && safeLevel <= range.maxLevel)?.base
    ?? EQUIPMENT_REALM_BASES[0]!.base;
}

const QUALITY_RANK: Record<EquipmentQuality, number> = {
  common: 0,
  fine: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
  primordial: 6,
  ancient: 7,
  infinite: 8,
};

/** 出售价格表 */
const SELL_PRICES: Record<EquipmentQuality, number> = {
  common: 100,
  fine: 500,
  rare: 2000,
  epic: 8000,
  legendary: 30000,
  mythic: 100000,
  primordial: 300000,
  ancient: 500000,
  infinite: 2000000,
};

/** 装备模板配置 */
interface EquipmentTemplateConfig {
  id: string;
  name: string;
  slot: EquipmentSlot;
  realm: string;
  requiredMaterials: Record<string, number>;
  requiredStarCoins: number;
  requiredBlueprint?: string;
}

export type CraftQualityMode =
  | 'random'
  | 'boostCatalyst'
  | 'legendaryCatalyst'
  | 'mythicCatalyst'
  | 'mythicBlueprint'
  | 'mythicSetBlueprint';

export interface CraftOptions {
  qualityMode?: CraftQualityMode;
}

export interface EquipmentOperationRewards {
  starCoins: number;
  items: Record<string, number>;
}

export interface EquipmentOperationFailure {
  equipmentId: string;
  reason: string;
}

export interface EquipmentOperationResult {
  success: boolean;
  equipmentIds: string[];
  processedCount: number;
  failed: EquipmentOperationFailure[];
  rewards: EquipmentOperationRewards;
  message: string;
}

const CATALYST_ID = 'catalyst';
const MYTHIC_BLUEPRINT_FRAGMENT_ID = 'mythic_blueprint_fragment';
const MYTHIC_SET_BLUEPRINT_ID = 'mythic_set_blueprint';
const MYTHIC_SET_BLUEPRINT_FRAGMENT_COST = 12;
const MYTHIC_CATALYST_COST = 3;
const INFINITE_QUALITY_MATERIAL_ID = 'chaos_origin';

const MYTHIC_BLUEPRINT_IDS_BY_SLOT: Record<EquipmentSlot, string[]> = {
  weapon: ['mythic_blueprint', 'mythic_blueprint_1'],
  helmet: ['mythic_blueprint_4'],
  armor: ['mythic_blueprint_3'],
  gauntlet: [],
  boot: ['mythic_blueprint_5'],
  talisman: ['mythic_blueprint_2'],
};

const MYTHIC_SET_BASE_BLUEPRINTS = new Set([
  'blueprint_chaos_set',
  'blueprint_tribulation_set',
]);

export class EquipmentSystem implements GameSystem {
  readonly name = 'Equipment';

  private state: PlayerState;
  private events: EventBus;
  private templates: Record<string, EquipmentTemplateConfig>;
  private uuidCounter = 0;
  private affixSystem: AffixSystem | null = null;
  private setBonusSystem: SetBonusSystem | null = null;
  /** 被动技能加成回调（由外部注入） */
  getPassiveBonus: ((effectType: string) => number) | null = null;

  constructor(
    state: PlayerState,
    events: EventBus,
    templates: Record<string, EquipmentTemplateConfig>,
    affixSystem?: AffixSystem,
    setBonusSystem?: SetBonusSystem,
  ) {
    this.state = state;
    this.events = events;
    this.templates = templates;
    this.affixSystem = affixSystem ?? null;
    this.setBonusSystem = setBonusSystem ?? null;
  }

  update(_dt: number): void {}

  private getEquipmentLevel(equipment: Equipment): number {
    if (typeof equipment.level === 'number' && Number.isFinite(equipment.level)) {
      return Math.max(1, Math.floor(equipment.level));
    }

    const dropLevel = equipment.templateId.match(/_(\d+)$/)?.[1];
    if (dropLevel) return Math.max(1, Number.parseInt(dropLevel, 10));

    const templateRealm = this.templates[equipment.templateId]?.realm;
    if (templateRealm && REALM_MIN_LEVELS[templateRealm]) {
      return REALM_MIN_LEVELS[templateRealm];
    }

    return 1;
  }

  /**
   * 打造装备
   *
   * @param templateId 装备模板ID
   * @returns 打造的装备，失败返回 null
   */
  /**
   * 打造装备
   * @param templateId 模板ID
   * @param useCatalyst 是否使用催化剂（提升品质概率）
   */
  craft(templateId: string, modeOrUseCatalyst: boolean | CraftOptions = false): Equipment | null {
    const template = this.templates[templateId];
    if (!template) return null;
    const options = this.normalizeCraftOptions(modeOrUseCatalyst);

    if (this.getCraftFailureReason(templateId, options)) return null;

    // 扣除材料
    for (const [matId, amount] of Object.entries(template.requiredMaterials)) {
      this.spendMaterial(matId, amount);
    }

    // 扣除星币
    this.state.currency.starCoins -= template.requiredStarCoins;

    // 扣除催化剂
    let catalystBonus = 0;
    if (options.qualityMode === 'boostCatalyst') {
      this.spendMaterial(CATALYST_ID, 1);
      catalystBonus = 0.15; // 普通催化剂提升15%品质概率，兼容旧调用
    } else if (options.qualityMode === 'legendaryCatalyst') {
      this.spendMaterial(CATALYST_ID, 1);
    } else if (options.qualityMode === 'mythicCatalyst') {
      this.spendMaterial(CATALYST_ID, MYTHIC_CATALYST_COST);
    }

    const quality = this.resolveCraftQuality(options.qualityMode, catalystBonus);

    // 生成装备
    const equipment: Equipment = {
      id: this.generateId(),
      templateId,
      name: template.name,
      slot: template.slot,
      quality,
      level: Math.max(1, Math.floor(this.state.realm.level)),
      qualityLevel: this.getInitialQualityLevel(quality),
      enhanceLevel: 0,
      affixes: [],
      totalAffixSlots: this.affixSystem?.getSlotCountForQuality(quality) ?? 3,
      sourcePlanet: undefined,
      locked: false,
      acquiredAt: Date.now(),
    };

    // 生成初始词条（不传 slotCount 时由 AffixSystem 根据品质自动计算）
    if (this.affixSystem) {
      this.affixSystem.generateAffixes(equipment);
    }

    // 存入装备库
    this.state.allEquipment[equipment.id] = equipment;
    this.applyAutoCleanup(equipment.id);

    // 更新统计
    this.state.stats_log.totalCraftCount += 1;
    this.state.stats_log.qualityEquipments[quality] =
      (this.state.stats_log.qualityEquipments[quality] ?? 0) + 1;

    // 触发事件
    this.events.emit('equipment:crafted', { equipment: { ...equipment } });

    return equipment;
  }

  reserveCraftMaterials(templateId: string, modeOrUseCatalyst: boolean | CraftOptions = false): string | null {
    const template = this.templates[templateId];
    if (!template) return '装备模板不存在';
    const options = this.normalizeCraftOptions(modeOrUseCatalyst);
    const reason = this.getCraftFailureReason(templateId, options);
    if (reason) return reason;

    for (const [matId, amount] of Object.entries(template.requiredMaterials)) {
      this.spendMaterial(matId, amount);
    }

    this.state.currency.starCoins -= template.requiredStarCoins;

    if (options.qualityMode === 'boostCatalyst' || options.qualityMode === 'legendaryCatalyst') {
      this.spendMaterial(CATALYST_ID, 1);
    } else if (options.qualityMode === 'mythicCatalyst') {
      this.spendMaterial(CATALYST_ID, MYTHIC_CATALYST_COST);
    }

    if (template.requiredBlueprint) {
      this.spendMaterial(template.requiredBlueprint, 1);
    }

    if (options.qualityMode === 'mythicBlueprint') {
      const blueprintId = MYTHIC_BLUEPRINT_IDS_BY_SLOT[template.slot]
        .find(id => this.getMaterialQuantity(id) > 0);
      if (blueprintId) this.spendMaterial(blueprintId, 1);
    } else if (options.qualityMode === 'mythicSetBlueprint') {
      this.spendMaterial(MYTHIC_SET_BLUEPRINT_ID, 1);
    }

    return null;
  }

  completeQueuedCraft(templateId: string, modeOrUseCatalyst: boolean | CraftOptions = false): Equipment | null {
    const template = this.templates[templateId];
    if (!template) return null;
    const options = this.normalizeCraftOptions(modeOrUseCatalyst);
    const catalystBonus = options.qualityMode === 'boostCatalyst' ? 0.15 : 0;
    const quality = this.resolveCraftQuality(options.qualityMode, catalystBonus);

    const equipment: Equipment = {
      id: this.generateId(),
      templateId,
      name: template.name,
      slot: template.slot,
      quality,
      level: Math.max(1, Math.floor(this.state.realm.level)),
      qualityLevel: this.getInitialQualityLevel(quality),
      enhanceLevel: 0,
      affixes: [],
      totalAffixSlots: this.affixSystem?.getSlotCountForQuality(quality) ?? 3,
      sourcePlanet: undefined,
      locked: false,
      acquiredAt: Date.now(),
    };

    if (this.affixSystem) {
      this.affixSystem.generateAffixes(equipment);
    }

    this.state.allEquipment[equipment.id] = equipment;
    this.applyAutoCleanup(equipment.id);
    this.state.stats_log.totalCraftCount += 1;
    this.state.stats_log.qualityEquipments[quality] =
      (this.state.stats_log.qualityEquipments[quality] ?? 0) + 1;
    this.events.emit('equipment:crafted', { equipment: { ...equipment } });

    return equipment;
  }

  canCraft(templateId: string, modeOrUseCatalyst: boolean | CraftOptions = false): boolean {
    return this.getCraftFailureReason(templateId, modeOrUseCatalyst) === null;
  }

  getCraftFailureReasonForQuantity(
    templateId: string,
    modeOrUseCatalyst: boolean | CraftOptions = false,
    quantity = 1,
  ): string | null {
    const template = this.templates[templateId];
    if (!template) return '装备模板不存在';
    const safeQuantity = Math.max(1, Math.floor(quantity));
    const options = this.normalizeCraftOptions(modeOrUseCatalyst);
    const blueprintReason = this.getBlueprintFailureReason(template, options.qualityMode);
    if (blueprintReason) return blueprintReason;

    for (const [matId, amount] of Object.entries(template.requiredMaterials)) {
      if (this.getMaterialQuantity(matId) < amount * safeQuantity) {
        return `${getItemName(matId)}不足`;
      }
    }

    if (this.state.currency.starCoins < template.requiredStarCoins * safeQuantity) return '星币不足';

    if (options.qualityMode === 'boostCatalyst' || options.qualityMode === 'legendaryCatalyst') {
      if (this.getMaterialQuantity(CATALYST_ID) < safeQuantity) return '催化剂不足';
    }

    if (options.qualityMode === 'mythicCatalyst') {
      if (this.getMaterialQuantity(CATALYST_ID) < MYTHIC_CATALYST_COST * safeQuantity) {
        return `神话品质催化剂不足（需要${MYTHIC_CATALYST_COST * safeQuantity}个催化剂）`;
      }
    }

    if (template.requiredBlueprint && this.getMaterialQuantity(template.requiredBlueprint) < safeQuantity) {
      return `${getItemName(template.requiredBlueprint)}不足`;
    }

    if (options.qualityMode === 'mythicBlueprint') {
      const totalBlueprints = MYTHIC_BLUEPRINT_IDS_BY_SLOT[template.slot]
        .reduce((sum, id) => sum + this.getMaterialQuantity(id), 0);
      if (totalBlueprints < safeQuantity) return '缺少神话武器图纸或对应部位神话图纸';
    }

    if (options.qualityMode === 'mythicSetBlueprint' && this.getMaterialQuantity(MYTHIC_SET_BLUEPRINT_ID) < safeQuantity) {
      return '缺少神话套装图纸';
    }

    return null;
  }

  getCraftFailureReason(templateId: string, modeOrUseCatalyst: boolean | CraftOptions = false): string | null {
    const template = this.templates[templateId];
    if (!template) return '装备模板不存在';

    const options = this.normalizeCraftOptions(modeOrUseCatalyst);
    const blueprintReason = this.getBlueprintFailureReason(template, options.qualityMode);
    if (blueprintReason) return blueprintReason;

    for (const [matId, amount] of Object.entries(template.requiredMaterials)) {
      if (this.getMaterialQuantity(matId) < amount) {
        return `${getItemName(matId)}不足`;
      }
    }

    if (this.state.currency.starCoins < template.requiredStarCoins) return '星币不足';

    if (options.qualityMode === 'boostCatalyst' || options.qualityMode === 'legendaryCatalyst') {
      if (this.getMaterialQuantity(CATALYST_ID) < 1) return '催化剂不足';
    }

    if (options.qualityMode === 'mythicCatalyst') {
      if (this.getMaterialQuantity(CATALYST_ID) < MYTHIC_CATALYST_COST) {
        return `神话品质催化剂不足（需要${MYTHIC_CATALYST_COST}个催化剂）`;
      }
    }

    return null;
  }

  canComposeMythicSetBlueprint(): boolean {
    return this.getMaterialQuantity(MYTHIC_BLUEPRINT_FRAGMENT_ID) >= MYTHIC_SET_BLUEPRINT_FRAGMENT_COST;
  }

  composeMythicSetBlueprint(): boolean {
    if (!this.canComposeMythicSetBlueprint()) return false;

    this.spendMaterial(MYTHIC_BLUEPRINT_FRAGMENT_ID, MYTHIC_SET_BLUEPRINT_FRAGMENT_COST);
    addToInventory(this.state, MYTHIC_SET_BLUEPRINT_ID, '神话套装图纸', 1, 'blueprint');
    this.events.emit('equipment:mythicBlueprintComposed', {
      blueprintId: MYTHIC_SET_BLUEPRINT_ID,
      fragmentCost: MYTHIC_SET_BLUEPRINT_FRAGMENT_COST,
    });
    return true;
  }

  getMythicBlueprintStatus(): {
    fragmentId: string;
    setBlueprintId: string;
    fragmentCost: number;
    fragments: number;
    setBlueprints: number;
    canCompose: boolean;
    catalystCount: number;
  } {
    const fragments = this.getMaterialQuantity(MYTHIC_BLUEPRINT_FRAGMENT_ID);
    return {
      fragmentId: MYTHIC_BLUEPRINT_FRAGMENT_ID,
      setBlueprintId: MYTHIC_SET_BLUEPRINT_ID,
      fragmentCost: MYTHIC_SET_BLUEPRINT_FRAGMENT_COST,
      fragments,
      setBlueprints: this.getMaterialQuantity(MYTHIC_SET_BLUEPRINT_ID),
      canCompose: fragments >= MYTHIC_SET_BLUEPRINT_FRAGMENT_COST,
      catalystCount: this.getMaterialQuantity(CATALYST_ID),
    };
  }

  hasMythicBlueprintForSlot(slot: EquipmentSlot): boolean {
    return MYTHIC_BLUEPRINT_IDS_BY_SLOT[slot].some(id => this.getMaterialQuantity(id) > 0);
  }

  canUseMythicBlueprint(templateId: string): boolean {
    const template = this.templates[templateId];
    return !!template
      && this.isTemplateEligibleForMythicBlueprint(template)
      && this.hasMythicBlueprintForSlot(template.slot);
  }

  canUseMythicSetBlueprint(templateId: string): boolean {
    const template = this.templates[templateId];
    return !!template
      && this.isTemplateEligibleForMythicSetBlueprint(template)
      && this.getMaterialQuantity(MYTHIC_SET_BLUEPRINT_ID) > 0;
  }

  getInfiniteQualityLevel(equipmentId: string): number | null {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip || equip.quality !== 'infinite') return null;
    return this.getEffectiveQualityLevel(equip);
  }

  getInfiniteQualityUpgradeCost(equipmentId: string): Record<string, number> | null {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip || equip.quality !== 'infinite') return null;

    const nextLevel = this.getEffectiveQualityLevel(equip) + 1;
    return this.getInfiniteQualityUpgradeCostByLevel(nextLevel);
  }

  canUpgradeInfiniteQuality(equipmentId: string): boolean {
    return this.getInfiniteQualityUpgradeFailureReason(equipmentId) === null;
  }

  getInfiniteQualityUpgradeFailureReason(equipmentId: string): string | null {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return '装备不存在';
    if (equip.quality !== 'infinite') return '仅无限品质装备可升级';
    if (!this.state.cycle?.endlessUnlocked) return '通关五周目解锁无尽模式后可升级';

    const cost = this.getInfiniteQualityUpgradeCost(equipmentId);
    if (!cost) return '无法计算升级消耗';

    for (const [itemId, amount] of Object.entries(cost)) {
      const current = this.getMaterialQuantity(itemId);
      if (current < amount) {
        return `${this.getMaterialDisplayName(itemId)}不足（${current}/${amount}）`;
      }
    }

    return null;
  }

  upgradeInfiniteQuality(equipmentId: string): { success: boolean; newLevel?: number; reason?: string } {
    const reason = this.getInfiniteQualityUpgradeFailureReason(equipmentId);
    if (reason) return { success: false, reason };

    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return { success: false, reason: '装备不存在' };

    const cost = this.getInfiniteQualityUpgradeCost(equipmentId);
    if (!cost) return { success: false, reason: '无法计算升级消耗' };

    for (const [itemId, amount] of Object.entries(cost)) {
      this.spendMaterial(itemId, amount);
    }

    const newLevel = this.getEffectiveQualityLevel(equip) + 1;
    equip.qualityLevel = newLevel;

    this.recalculatePlayerStats();
    this.events.emit('equipment:infiniteQualityUpgraded', { equipmentId, qualityLevel: newLevel });

    return { success: true, newLevel };
  }

  /**
   * 生成随机装备（打怪掉落用）
   *
   * @param quality 品质字符串（common/fine/rare/epic/legendary/mythic）
   * @param level 怪物等级，影响装备基础属性
   * @returns 生成的装备，失败返回 null
   */
  generateRandomEquip(quality: string, level: number, preferredSlot?: EquipmentSlot): Equipment | null {
    // 选择部位（优先指定部位）
    let slot: EquipmentSlot;
    if (preferredSlot) {
      slot = preferredSlot;
    } else {
      const slots: EquipmentSlot[] = ['weapon', 'helmet', 'armor', 'gauntlet', 'boot', 'talisman'];
      slot = slots[Math.floor(Math.random() * slots.length)]!;
    }
    if (!slot) return null;

    // 部位名称映射
    const slotNames: Record<EquipmentSlot, string> = {
      weapon: '剑', helmet: '冠', armor: '甲',
      gauntlet: '护手', boot: '靴', talisman: '符',
    };

    // 品质名称映射
    const qualityNames: Record<string, string> = {
      common: '凡品', fine: '良品', rare: '精品',
      epic: '极品', legendary: '传说', mythic: '神话',
      primordial: '原始', ancient: '太古', infinite: '无限',
    };

    const validQuality = (quality in QUALITY_COEFFICIENTS ? quality : 'common') as EquipmentQuality;
    const qualityName = qualityNames[quality] ?? '凡品';
    const slotName = slotNames[slot];

    const equipment: Equipment = {
      id: this.generateId(),
      templateId: `drop_${quality}_${level}`,
      name: `${qualityName}${slotName}`,
      slot,
      quality: validQuality,
      level: Math.max(1, Math.floor(level)),
      qualityLevel: this.getInitialQualityLevel(validQuality),
      enhanceLevel: 0,
      affixes: [],
      totalAffixSlots: this.affixSystem?.getSlotCountForQuality(validQuality) ?? 3,
      sourcePlanet: undefined,
      locked: false,
      acquiredAt: Date.now(),
    };

    // 生成初始词条
    if (this.affixSystem) {
      this.affixSystem.generateAffixes(equipment);
    }

    // 存入装备库
    this.state.allEquipment[equipment.id] = equipment;
    this.applyAutoCleanup(equipment.id);

    // 更新统计
    this.state.stats_log.qualityEquipments[validQuality] =
      (this.state.stats_log.qualityEquipments[validQuality] ?? 0) + 1;

    // 触发事件
    this.events.emit('equipment:dropped', { equipment: { ...equipment } });

    return equipment;
  }

  /**
   * 穿戴装备
   */
  equip(equipmentId: string): boolean {
    const equipment = this.state.allEquipment[equipmentId];
    if (!equipment) return false;

    const slot = equipment.slot;
    const currentEquipped = this.state.equippedGear[slot];

    // 如果该槽位已有装备，先卸下
    if (currentEquipped) {
      this.unequip(slot);
    }

    // 穿戴
    this.state.equippedGear[slot] = equipmentId;

    // 重算属性
    this.recalculatePlayerStats();

    this.events.emit('equipment:equipped', { slot, equipmentId });
    return true;
  }

  /**
   * 卸下装备
   */
  unequip(slot: EquipmentSlot): boolean {
    const equipmentId = this.state.equippedGear[slot];
    if (!equipmentId) return false;

    this.state.equippedGear[slot] = null;

    // 重算属性
    this.recalculatePlayerStats();

    this.events.emit('equipment:unequipped', { slot });
    return true;
  }

  /**
   * 一键穿戴每个槽位的最优装备。
   *
   * 以系统计算的装备战力为第一排序依据，战力相同再按品质、强化等级、获取时间稳定排序。
   * 当前已穿戴装备参与比较，避免一键操作把强装备降级。
   */
  equipBest(): { success: boolean; equippedCount: number; slots: EquipmentSlot[]; message: string } {
    const equippedSlots: EquipmentSlot[] = [];

    for (const slot of EQUIPMENT_SLOTS) {
      const currentId = this.state.equippedGear[slot];
      const current = currentId ? this.state.allEquipment[currentId] : null;
      let best: Equipment | null = current ?? null;

      for (const equipment of Object.values(this.state.allEquipment)) {
        if (equipment.slot !== slot) continue;
        if (!best || this.compareEquipmentForBest(equipment, best) > 0) {
          best = equipment;
        }
      }

      if (best && best.id !== currentId && (!current || this.compareEquipmentForBest(best, current) > 0)) {
        this.state.equippedGear[slot] = best.id;
        equippedSlots.push(slot);
        this.events.emit('equipment:equipped', { slot, equipmentId: best.id, reason: 'best' });
      }
    }

    if (equippedSlots.length > 0) {
      this.recalculatePlayerStats();
    }

    this.events.emit('equipment:bestEquipped', {
      equippedCount: equippedSlots.length,
      slots: [...equippedSlots],
    });

    return {
      success: true,
      equippedCount: equippedSlots.length,
      slots: equippedSlots,
      message: equippedSlots.length > 0
        ? `已穿戴 ${equippedSlots.length} 件更优装备`
        : '当前已是最优装备',
    };
  }

  previewDismantle(equipmentIds: string[]): EquipmentOperationResult {
    return this.previewEquipmentOperation(equipmentIds, 'dismantle', true);
  }

  dismantleWithResult(equipmentId: string): EquipmentOperationResult {
    return this.batchDismantle([equipmentId], false, 'dismantle');
  }

  batchDismantle(
    equipmentIds: string[],
    protectEquipped = true,
    action: 'dismantle' | 'autoDismantle' | 'batchDismantle' = 'batchDismantle',
  ): EquipmentOperationResult {
    const preview = this.previewEquipmentOperation(equipmentIds, 'dismantle', protectEquipped);
    const processedIds = preview.equipmentIds;

    for (const [itemId, amount] of Object.entries(preview.rewards.items)) {
      if (amount > 0) this.addToInventory(itemId, getItemName(itemId), amount);
    }

    for (const equipmentId of processedIds) {
      this.removeEquipment(equipmentId);
      this.events.emit('equipment:dismantled', { equipmentId });
    }

    if (processedIds.length > 0) {
      this.recalculatePlayerStats();
      this.recordOperation(action, processedIds, preview.rewards, preview.message);
    }

    return {
      ...preview,
      success: processedIds.length > 0,
      message: processedIds.length > 0
        ? `已分解 ${processedIds.length} 件装备`
        : preview.message,
    };
  }

  /**
   * 分解装备
   */
  dismantle(equipmentId: string): boolean {
    return this.dismantleWithResult(equipmentId).success;
  }

  previewSell(equipmentIds: string[]): EquipmentOperationResult {
    return this.previewEquipmentOperation(equipmentIds, 'sell', true);
  }

  sellWithResult(equipmentId: string): EquipmentOperationResult {
    return this.batchSell([equipmentId], false, 'sell');
  }

  batchSell(
    equipmentIds: string[],
    protectEquipped = true,
    action: 'sell' | 'autoSell' | 'batchSell' = 'batchSell',
  ): EquipmentOperationResult {
    const preview = this.previewEquipmentOperation(equipmentIds, 'sell', protectEquipped);
    const processedIds = preview.equipmentIds;

    this.state.currency.starCoins += preview.rewards.starCoins;

    for (const equipmentId of processedIds) {
      const equipment = this.state.allEquipment[equipmentId];
      const price = equipment ? this.getSellPriceForEquipment(equipment) : 0;
      this.removeEquipment(equipmentId);
      this.events.emit('equipment:sold', { equipmentId, price });
    }

    if (processedIds.length > 0) {
      this.recalculatePlayerStats();
      this.recordOperation(action, processedIds, preview.rewards, preview.message);
    }

    return {
      ...preview,
      success: processedIds.length > 0,
      message: processedIds.length > 0
        ? `已出售 ${processedIds.length} 件装备，获得 ${preview.rewards.starCoins} 星币`
        : preview.message,
    };
  }

  /**
   * 出售装备
   */
  sell(equipmentId: string): boolean {
    return this.sellWithResult(equipmentId).success;
  }

  updateAutoCleanupSettings(settings: Partial<PlayerState['settings']['equipmentAutoCleanup']>): void {
    const defaults: PlayerState['settings']['equipmentAutoCleanup'] = {
      enabled: false,
      mode: 'sell',
      maxQuality: 'common',
    };
    this.state.settings.equipmentAutoCleanup = {
      ...defaults,
      ...this.state.settings.equipmentAutoCleanup,
      ...settings,
    };
  }

  applyAutoCleanup(equipmentId: string): EquipmentOperationResult | null {
    const settings = this.state.settings.equipmentAutoCleanup ?? { enabled: false, mode: 'sell', maxQuality: 'common' as EquipmentQuality };
    if (!settings.enabled) return null;
    if (!this.canAutoCleanup(equipmentId, settings.maxQuality)) return null;

    if (settings.mode === 'dismantle') {
      return this.batchDismantle([equipmentId], true, 'autoDismantle');
    }

    return this.batchSell([equipmentId], true, 'autoSell');
  }

  private previewEquipmentOperation(
    equipmentIds: string[],
    operation: 'sell' | 'dismantle',
    protectEquipped: boolean,
  ): EquipmentOperationResult {
    const rewards: EquipmentOperationRewards = { starCoins: 0, items: {} };
    const processedIds: string[] = [];
    const failed: EquipmentOperationFailure[] = [];

    for (const equipmentId of [...new Set(equipmentIds)]) {
      const reason = this.getManualOperationFailureReason(equipmentId, protectEquipped);
      if (reason) {
        failed.push({ equipmentId, reason });
        continue;
      }

      const equipment = this.state.allEquipment[equipmentId]!;
      processedIds.push(equipmentId);

      if (operation === 'sell') {
        rewards.starCoins += this.getSellPriceForEquipment(equipment);
      } else {
        this.mergeItemRewards(rewards.items, this.calculateDismantleRewards(equipment));
      }
    }

    return {
      success: processedIds.length > 0,
      equipmentIds: processedIds,
      processedCount: processedIds.length,
      failed,
      rewards,
      message: processedIds.length > 0
        ? `可处理 ${processedIds.length} 件装备`
        : (failed[0]?.reason ?? '没有可处理的装备'),
    };
  }

  private getManualOperationFailureReason(equipmentId: string, protectEquipped: boolean): string | null {
    const equipment = this.state.allEquipment[equipmentId];
    if (!equipment) return '装备不存在';
    if (equipment.locked) return '装备已锁定';
    if (protectEquipped && this.isEquipped(equipmentId)) return '已穿戴装备不会批量处理';
    return null;
  }

  private calculateDismantleRewards(equipment: Equipment): Record<string, number> {
    const rewards: Record<string, number> = {};
    const template = this.templates[equipment.templateId];

    if (template) {
      for (const [matId, amount] of Object.entries(template.requiredMaterials)) {
        const returnAmount = Math.ceil(amount * 0.3);
        if (returnAmount > 0) rewards[matId] = (rewards[matId] ?? 0) + returnAmount;
      }
    }

    if (equipment.enhanceLevel > 0) {
      const realmLevel = this.state.realm.level;
      let totalStonesSpent = 0;
      for (let i = 1; i <= equipment.enhanceLevel; i++) {
        totalStonesSpent += Math.ceil(realmLevel * (1 + i * 0.1));
      }
      const stoneReturn = Math.floor(totalStonesSpent * 0.5);
      if (stoneReturn > 0) {
        rewards.enhancementStone = (rewards.enhancementStone ?? 0) + stoneReturn;
      }
    }

    return rewards;
  }

  private canAutoCleanup(equipmentId: string, maxQuality: EquipmentQuality): boolean {
    const equipment = this.state.allEquipment[equipmentId];
    if (!equipment) return false;
    if (equipment.locked || this.isEquipped(equipmentId)) return false;
    if (equipment.enhanceLevel > 0) return false;
    if (this.isSetEquipment(equipment)) return false;
    if ((QUALITY_RANK[equipment.quality] ?? 0) > (QUALITY_RANK[maxQuality] ?? 0)) return false;

    const currentId = this.state.equippedGear[equipment.slot];
    const current = currentId ? this.state.allEquipment[currentId] : null;
    if (current && this.compareEquipmentForBest(equipment, current) > 0) return false;

    return true;
  }

  private isSetEquipment(equipment: Equipment): boolean {
    if (equipment.setId) return true;
    const template = this.templates[equipment.templateId];
    if (template?.requiredBlueprint?.includes('_set')) return true;
    return /(xuantie|alloy|phantom|tianjing|chaos|tribulation|hejin|youming|hundun|tiandao)/.test(equipment.templateId);
  }

  private isEquipped(equipmentId: string): boolean {
    return Object.values(this.state.equippedGear).includes(equipmentId);
  }

  private removeEquipment(equipmentId: string): void {
    delete this.state.allEquipment[equipmentId];

    for (const [slot, eqId] of Object.entries(this.state.equippedGear)) {
      if (eqId === equipmentId) {
        this.state.equippedGear[slot as EquipmentSlot] = null;
      }
    }
  }

  private getSellPriceForEquipment(equipment: Equipment): number {
    return SELL_PRICES[equipment.quality] ?? 100;
  }

  private mergeItemRewards(target: Record<string, number>, source: Record<string, number>): void {
    for (const [itemId, amount] of Object.entries(source)) {
      if (amount > 0) target[itemId] = (target[itemId] ?? 0) + amount;
    }
  }

  private recordOperation(
    action: PlayerState['equipmentOperationLog'][number]['action'],
    equipmentIds: string[],
    rewards: EquipmentOperationRewards,
    message: string,
  ): void {
    this.state.equipmentOperationLog.unshift({
      action,
      equipmentIds: [...equipmentIds],
      rewards: { starCoins: rewards.starCoins, items: { ...rewards.items } },
      message,
      createdAt: Date.now(),
    });
    this.state.equipmentOperationLog.splice(20);
  }

  /**
   * 计算装备属性
   *
   * 公式：装备基础属性 = 品质系数 × 部位系数 × 境界基数
   * 境界基数取当前境界的1阶属性（练气=15/8/50，筑基=120/60/400，等）
   */
  calculateEquipStats(quality: EquipmentQuality, slot: EquipmentSlot, qualityLevel = 0, equipmentLevel = this.state.realm.level): {
    attack: number;
    defense: number;
    hp: number;
  } {
    // 无限品质使用动态公式
    const qualityCoeff = quality === 'infinite'
      ? getInfiniteQualityCoeff(qualityLevel)
      : QUALITY_COEFFICIENTS[quality];
    const partCoeff = PART_COEFFICIENTS[slot];

    const realmBase = getEquipmentRealmBase(equipmentLevel);

    return {
      attack: Math.floor(qualityCoeff * partCoeff.attack * realmBase.attack),
      defense: Math.floor(qualityCoeff * partCoeff.defense * realmBase.defense),
      hp: Math.floor(qualityCoeff * partCoeff.hp * realmBase.hp),
    };
  }

  /**
   * 重算玩家属性（境界基础 + 装备加成）
   *
   * 从 baseStats 读取境界基础值，叠加装备加成后写入 stats
   */
  getEquippedStatContribution(): { attack: number; defense: number; hp: number } {
    const baseAttack = this.state.baseStats.attack;
    const baseDefense = this.state.baseStats.defense;
    const baseHp = this.state.baseStats.hp;

    let equipAttack = 0;
    let equipDefense = 0;
    let equipHp = 0;

    for (const equipmentId of Object.values(this.state.equippedGear)) {
      if (!equipmentId) continue;
      const equip = this.state.allEquipment[equipmentId];
      if (!equip) continue;

      const stats = this.calculateEquipStats(equip.quality, equip.slot, this.getEffectiveQualityLevel(equip), this.getEquipmentLevel(equip));
      const decayLevel = 50;
      const decayRate = 0.05;
      const rawCoeff = equip.enhanceLevel <= decayLevel
        ? Math.pow(1.25, equip.enhanceLevel)
        : Math.pow(1.25, decayLevel) * (1 + (equip.enhanceLevel - decayLevel) * decayRate);
      const enhanceCoeff = Math.min(rawCoeff, Number.MAX_SAFE_INTEGER);

      equipAttack += Math.floor(stats.attack * enhanceCoeff);
      equipDefense += Math.floor(stats.defense * enhanceCoeff);
      equipHp += Math.floor(stats.hp * enhanceCoeff);

      for (const affix of equip.affixes) {
        if (affix.type === 'atkPct') equipAttack += Math.floor(baseAttack * affix.value);
        if (affix.type === 'defPct') equipDefense += Math.floor(baseDefense * affix.value);
        if (affix.type === 'hpPct') equipHp += Math.floor(baseHp * affix.value);
      }
    }

    return { attack: equipAttack, defense: equipDefense, hp: equipHp };
  }

  recalculatePlayerStats(): void {
    // 从 baseStats 读取境界基础值（不含装备）
    const baseAttack = this.state.baseStats.attack;
    const baseDefense = this.state.baseStats.defense;
    const baseHp = this.state.baseStats.hp;

    // 装备加成
    let equipAttack = 0;
    let equipDefense = 0;
    let equipHp = 0;

    for (const equipmentId of Object.values(this.state.equippedGear)) {
      if (!equipmentId) continue;
      const equip = this.state.allEquipment[equipmentId];
      if (!equip) continue;

      const stats = this.calculateEquipStats(equip.quality, equip.slot, this.getEffectiveQualityLevel(equip), this.getEquipmentLevel(equip));

      // 强化系数（+50以上使用衰减公式，防止 Infinity）
      const decayLevel = 50;
      const decayRate = 0.05;
      const rawCoeff = equip.enhanceLevel <= decayLevel
        ? Math.pow(1.25, equip.enhanceLevel)
        : Math.pow(1.25, decayLevel) * (1 + (equip.enhanceLevel - decayLevel) * decayRate);
      const enhanceCoeff = Math.min(rawCoeff, Number.MAX_SAFE_INTEGER);

      equipAttack += Math.floor(stats.attack * enhanceCoeff);
      equipDefense += Math.floor(stats.defense * enhanceCoeff);
      equipHp += Math.floor(stats.hp * enhanceCoeff);

      // 词条加成（百分比词条基于基础值计算）
      for (const affix of equip.affixes) {
        if (affix.type === 'atkPct') equipAttack += Math.floor(baseAttack * affix.value);
        if (affix.type === 'defPct') equipDefense += Math.floor(baseDefense * affix.value);
        if (affix.type === 'hpPct') equipHp += Math.floor(baseHp * affix.value);
      }
    }

    // 最终属性 = 境界基础 + 装备加成
    let finalAttack = baseAttack + equipAttack;
    let finalDefense = baseDefense + equipDefense;
    let finalHp = baseHp + equipHp;

    // 被动技能加成（百分比叠加）
    if (this.getPassiveBonus) {
      const atkBonus = this.getPassiveBonus('attackPct') || 0;
      const defBonus = this.getPassiveBonus('defensePct') || 0;
      const hpBonus = this.getPassiveBonus('hpPct') || 0;
      const allBonus = this.getPassiveBonus('allStatsPct') || 0;
      finalAttack = Math.floor(finalAttack * (1 + atkBonus + allBonus));
      finalDefense = Math.floor(finalDefense * (1 + defBonus + allBonus));
      finalHp = Math.floor(finalHp * (1 + hpBonus + allBonus));
    }

    // 套装效果加成
    if (this.setBonusSystem) {
      const setStats = this.setBonusSystem.getSetBonusStats();
      const atkPct = setStats.atkPct ?? 0;
      const defPct = setStats.defPct ?? 0;
      const hpPct = setStats.hpPct ?? 0;
      finalAttack = Math.floor(finalAttack * (1 + atkPct));
      finalDefense = Math.floor(finalDefense * (1 + defPct));
      finalHp = Math.floor(finalHp * (1 + hpPct));
    }

    this.state.stats.attack = finalAttack;
    this.state.stats.defense = finalDefense;
    this.state.stats.hp = finalHp;
    this.state.stats.currentHp = this.state.stats.hp;
  }

  /**
   * 随机品质
   */
  /**
   * 随机品质
   * @param bonus 额外高品质概率加成（催化剂等）
   */
  private rollQuality(bonus = 0): EquipmentQuality {
    const roll = Math.random() - bonus;
    let cumulative = 0;
    for (const entry of CRAFT_PROBABILITIES) {
      cumulative += entry.chance;
      if (roll < cumulative) return entry.quality;
    }
    return 'common';
  }

  private getInitialQualityLevel(quality: EquipmentQuality): number {
    return quality === 'infinite' ? INFINITE_INITIAL_QUALITY_LEVEL : 0;
  }

  private getEffectiveQualityLevel(equip: Equipment): number {
    const storedLevel = Math.floor(equip.qualityLevel ?? this.getInitialQualityLevel(equip.quality));
    if (equip.quality !== 'infinite') return Math.max(0, storedLevel);
    return Math.max(INFINITE_INITIAL_QUALITY_LEVEL, storedLevel);
  }

  private getInfiniteQualityUpgradeCostByLevel(nextLevel: number): Record<string, number> {
    const level = Math.max(INFINITE_INITIAL_QUALITY_LEVEL + 1, Math.floor(nextLevel));
    const cost: Record<string, number> = {
      [INFINITE_QUALITY_MATERIAL_ID]: Math.max(1, Math.ceil(level / 5)),
      [CATALYST_ID]: Math.max(1, Math.ceil(level / 10)),
    };

    if (level % 10 === 0) {
      cost[MYTHIC_BLUEPRINT_FRAGMENT_ID] = Math.max(1, Math.floor(level / 10));
    }

    return cost;
  }

  private getMaterialDisplayName(itemId: string): string {
    if (itemId === MYTHIC_BLUEPRINT_FRAGMENT_ID) return '神话图纸碎片';
    return getItemName(itemId);
  }

  private resolveCraftQuality(mode: CraftQualityMode, catalystBonus: number): EquipmentQuality {
    if (mode === 'legendaryCatalyst') return 'legendary';
    if (mode === 'mythicCatalyst' || mode === 'mythicBlueprint' || mode === 'mythicSetBlueprint') {
      return 'mythic';
    }
    return this.rollQuality(catalystBonus);
  }

  private normalizeCraftOptions(modeOrUseCatalyst: boolean | CraftOptions): { qualityMode: CraftQualityMode } {
    if (typeof modeOrUseCatalyst === 'boolean') {
      return { qualityMode: modeOrUseCatalyst ? 'boostCatalyst' : 'random' };
    }

    return { qualityMode: modeOrUseCatalyst.qualityMode ?? 'random' };
  }

  private getBlueprintFailureReason(template: EquipmentTemplateConfig, mode: CraftQualityMode): string | null {
    if (mode === 'mythicBlueprint') {
      if (!this.isTemplateEligibleForMythicBlueprint(template)) return '神话图纸仅支持化神/渡劫装备';
      return this.hasMythicBlueprintForSlot(template.slot) ? null : '缺少神话武器图纸或对应部位神话图纸';
    }

    if (mode === 'mythicSetBlueprint') {
      if (!this.isTemplateEligibleForMythicSetBlueprint(template)) return '神话套装图纸仅支持化神/渡劫套装';
      if (this.getMaterialQuantity(MYTHIC_SET_BLUEPRINT_ID) < 1) return '缺少神话套装图纸';
      return null;
    }

    if (template.requiredBlueprint && this.getMaterialQuantity(template.requiredBlueprint) < 1) {
      return `缺少${getItemName(template.requiredBlueprint)}`;
    }

    return null;
  }

  private isTemplateEligibleForMythicSetBlueprint(template: EquipmentTemplateConfig): boolean {
    return !!template.requiredBlueprint && MYTHIC_SET_BASE_BLUEPRINTS.has(template.requiredBlueprint);
  }

  private isTemplateEligibleForMythicBlueprint(template: EquipmentTemplateConfig): boolean {
    return this.isTemplateEligibleForMythicSetBlueprint(template);
  }

  private getMaterialQuantity(itemId: string): number {
    if (itemId === 'daoYun') return this.state.currency.daoYun ?? 0;
    return this.state.inventory.items[itemId]?.quantity ?? 0;
  }

  private spendMaterial(itemId: string, amount: number): void {
    if (itemId === 'daoYun') {
      this.state.currency.daoYun -= amount;
      return;
    }

    const item = this.state.inventory.items[itemId];
    if (!item) return;
    item.quantity -= amount;
    if (item.quantity <= 0) {
      delete this.state.inventory.items[itemId];
    }
  }

  /**
   * 生成唯一ID
   */
  private generateId(): string {
    return `equip_${Date.now()}_${++this.uuidCounter}`;
  }

  /**
   * 添加物品到背包
   */
  private addToInventory(itemId: string, name: string, amount: number): void {
    addToInventory(this.state, itemId, name, amount, 'material');
  }

  /**
   * 获取装备属性详情（用于UI显示）
   */
  getEquipmentStats(equipmentId: string): {
    attack: number;
    defense: number;
    hp: number;
    enhanceCoeff: number;
  } | null {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return null;

    const stats = this.calculateEquipStats(equip.quality, equip.slot, this.getEffectiveQualityLevel(equip), this.getEquipmentLevel(equip));
    // 强化系数（+50 后衰减）
    const decayLevel = 50;
    const baseCoeff = Math.pow(1.25, Math.min(equip.enhanceLevel, decayLevel));
    const decayCoeff = equip.enhanceLevel > decayLevel
      ? baseCoeff * (1 + (equip.enhanceLevel - decayLevel) * 0.05)
      : baseCoeff;
    const enhanceCoeff = Math.min(decayCoeff, Number.MAX_SAFE_INTEGER);

    return {
      attack: Math.floor(stats.attack * enhanceCoeff),
      defense: Math.floor(stats.defense * enhanceCoeff),
      hp: Math.floor(stats.hp * enhanceCoeff),
      enhanceCoeff,
    };
  }

  /**
   * 计算单件装备战力
   *
   * 公式：(攻击×1.0 + 防御×0.8 + 生命×0.1) × (1 + 词条加成)
   * 注：品质系数和强化系数已通过 getEquipmentStats → calculateEquipStats 体现
   */
  getEquipmentPower(equipmentId: string): number {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return 0;
    const stats = this.getEquipmentStats(equipmentId);
    if (!stats) return 0;
    const basePower = stats.attack * 1.0 + stats.defense * 0.8 + stats.hp * 0.1;
    // 词条加成：累加攻击/防御/生命百分比词条
    let affixBonus = 0;
    for (const affix of equip.affixes) {
      if (affix.isNegative) continue;
      if (affix.type === 'atkPct' || affix.type === 'defPct' || affix.type === 'hpPct' || affix.type === 'allStats') {
        affixBonus += affix.value;
      }
    }
    return Math.floor(basePower * (1 + affixBonus));
  }

  private compareEquipmentForBest(a: Equipment, b: Equipment): number {
    const powerDiff = this.getEquipmentPower(a.id) - this.getEquipmentPower(b.id);
    if (powerDiff !== 0) return powerDiff;

    const qualityDiff = (QUALITY_RANK[a.quality] ?? 0) - (QUALITY_RANK[b.quality] ?? 0);
    if (qualityDiff !== 0) return qualityDiff;

    const enhanceDiff = a.enhanceLevel - b.enhanceLevel;
    if (enhanceDiff !== 0) return enhanceDiff;

    return a.acquiredAt - b.acquiredAt;
  }

  /**
   * 计算玩家总战力
   */
  getTotalPower(): { total: number; equipment: number; realm: number; skills: number } {
    let equipmentPower = 0;
    for (const eqId of Object.values(this.state.equippedGear)) {
      if (eqId) equipmentPower += this.getEquipmentPower(eqId);
    }

    const realmPower = this.state.realm.level * 1000;
    const skillCount = Object.values(this.state.skills).filter(s => s.status === 'learned').length;
    const skillPower = skillCount * 500;

    return {
      total: equipmentPower + realmPower + skillPower,
      equipment: equipmentPower,
      realm: realmPower,
      skills: skillPower,
    };
  }

  // ==================== 装备进化系统 ====================

  /** 进化材料配置 */
  private static readonly EVOLUTION_MATERIALS: Record<string, {
    name: string;
    slot: string;
    materials: Record<string, number>;
  }> = {
    evolution_weapon: {
      name: '武器进化',
      slot: 'weapon',
      materials: { star_core_fragment: 5, chaos_origin: 1, daoYun: 10 },
    },
    evolution_armor: {
      name: '护甲进化',
      slot: 'armor',
      materials: { star_core_fragment: 5, nether_stone: 1, daoYun: 10 },
    },
    evolution_talisman: {
      name: '灵符进化',
      slot: 'talisman',
      materials: { star_core_fragment: 5, thunder_blood: 1, daoYun: 10 },
    },
    evolution_helmet: {
      name: '头盔进化',
      slot: 'helmet',
      materials: { star_core_fragment: 5, life_essence: 1, daoYun: 10 },
    },
    evolution_boot: {
      name: '灵靴进化',
      slot: 'boot',
      materials: { star_core_fragment: 5, evolution_essence: 1, daoYun: 10 },
    },
  };

  /**
   * 检查装备是否可进化（传说品质+进化材料）
   */
  canEvolve(equipmentId: string): boolean {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return false;
    if (equip.quality !== 'legendary') return false;

    const evolutionConfig = Object.values(EquipmentSystem.EVOLUTION_MATERIALS)
      .find(m => m.slot === equip.slot);
    if (!evolutionConfig) return false;

    // 检查材料
    for (const [itemId, amount] of Object.entries(evolutionConfig.materials)) {
      if (itemId === 'daoYun') {
        if ((this.state.currency.daoYun ?? 0) < amount) return false;
      } else {
        const item = this.state.inventory.items[itemId];
        if (!item || item.quantity < amount) return false;
      }
    }

    return true;
  }

  /**
   * 进化装备（传说→神话，系数4.0）
   */
  evolve(equipmentId: string): { success: boolean; newQuality?: string } {
    if (!this.canEvolve(equipmentId)) return { success: false };

    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return { success: false };

    const evolutionConfig = Object.values(EquipmentSystem.EVOLUTION_MATERIALS)
      .find(m => m.slot === equip.slot);
    if (!evolutionConfig) return { success: false };

    // 消耗材料
    for (const [itemId, amount] of Object.entries(evolutionConfig.materials)) {
      if (itemId === 'daoYun') {
        this.state.currency.daoYun -= amount;
      } else {
        const item = this.state.inventory.items[itemId];
        if (item) {
          item.quantity -= amount;
          if (item.quantity <= 0) delete this.state.inventory.items[itemId];
        }
      }
    }

    // 进化装备
    equip.quality = 'mythic';

    // 重新计算属性（属性会根据品质自动计算）
    this.recalculatePlayerStats();
    this.events.emit('equipment:evolved', { equipmentId, newQuality: 'mythic' });

    return { success: true, newQuality: 'mythic' };
  }

  /**
   * 获取进化材料配置
   */
  getEvolutionMaterials(equipmentId: string): Record<string, number> | null {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return null;

    const evolutionConfig = Object.values(EquipmentSystem.EVOLUTION_MATERIALS)
      .find(m => m.slot === equip.slot);
    return evolutionConfig?.materials ?? null;
  }

  // ==================== 太古品质系统 ====================

  /**
   * 检查装备是否可升级为太古品质（三周目Boss掉落+进化）
   */
  canUpgradeToPrimordial(equipmentId: string): boolean {
    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return false;
    if (equip.quality !== 'mythic') return false;
    if ((this.state.cycle?.currentCycle ?? 1) < 3) return false;

    // 需要太古精华
    const primordialEssence = this.state.inventory.items['primordial_essence'];
    return (primordialEssence?.quantity ?? 0) >= 5;
  }

  /**
   * 升级为太古品质（系数5.0）
   */
  upgradeToPrimordial(equipmentId: string): { success: boolean } {
    if (!this.canUpgradeToPrimordial(equipmentId)) return { success: false };

    const equip = this.state.allEquipment[equipmentId];
    if (!equip) return { success: false };

    // 消耗太古精华
    const primordialEssence = this.state.inventory.items['primordial_essence'];
    if (primordialEssence) {
      primordialEssence.quantity -= 5;
      if (primordialEssence.quantity <= 0) delete this.state.inventory.items['primordial_essence'];
    }

    // 升级装备
    equip.quality = 'primordial';

    // 重新计算属性（属性会根据品质自动计算）
    this.recalculatePlayerStats();
    this.events.emit('equipment:upgraded', { equipmentId, newQuality: 'primordial' });

    return { success: true };
  }

  afterLoad(): void {
    this.recalculatePlayerStats();
  }
}

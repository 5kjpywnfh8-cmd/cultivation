<script setup lang="ts">
/**
 * 装备 UI 面板
 *
 * 功能：装备槽位、背包装备列表、套装效果、穿戴/卸下/分解/出售
 * 设计参考：04-装备系统.md
 */
import { computed, ref } from 'vue';
import type { PlayerState, EquipmentSlot, Equipment, EquipmentQuality, Affix } from '../core/GameState';
import type { EquipmentOperationResult, EquipmentSystem } from '../systems/EquipmentSystem';
import type { BatchEnhanceResult } from '../systems/EnhanceSystem';
import type { EnhanceSystem } from '../systems/EnhanceSystem';
import { displayValue } from '../utils/ScientificNumber';

interface ActiveSetBonus {
  setId: string;
  name: string;
  pieces: number;
  bonus: Record<string, number>;
  minQuality: string | null;
}

interface SetConfig {
  id: string;
  name: string;
  pieces: Record<number, Record<string, number>>;
}

const props = defineProps<{
  state: PlayerState;
  equipmentSystem: EquipmentSystem;
  enhanceSystem: EnhanceSystem;
  activeSetBonuses?: ActiveSetBonus[];
  allSetConfigs?: SetConfig[];
}>();

const emit = defineEmits<{
  equip: [equipmentId: string];
  unequip: [slot: EquipmentSlot];
  dismantle: [equipmentId: string];
  sell: [equipmentId: string];
  enhance: [equipmentId: string];
  equipBest: [];
  openForge: [];
}>();

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  weapon: '武器',
  helmet: '头盔',
  armor: '铠甲',
  gauntlet: '护腕',
  boot: '靴子',
  talisman: '法宝',
};

const SLOT_ICONS: Record<EquipmentSlot, string> = {
  weapon: '⚔',
  helmet: '🪖',
  armor: '🛡',
  gauntlet: '🧤',
  boot: '👢',
  talisman: '📿',
};

const QUALITY_COLORS: Record<EquipmentQuality, string> = {
  common: '#aaaaaa',
  fine: '#6bcb77',
  rare: '#4a9eff',
  epic: '#c084fc',
  legendary: '#ff9800',
  mythic: '#ff4444',
  primordial: '#e91e63',
  ancient: '#ffd700',
  infinite: '#00ffff',
};

const QUALITY_LABELS: Record<EquipmentQuality, string> = {
  common: '普通',
  fine: '精良',
  rare: '稀有',
  epic: '史诗',
  legendary: '传说',
  mythic: '神话',
  primordial: '原始',
  ancient: '太古',
  infinite: '无限',
};

const QUALITY_ORDER: Record<EquipmentQuality, number> = {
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

type InventorySlotFilter = 'all' | EquipmentSlot;
type InventorySortMode = 'quality' | 'level' | 'power' | 'acquiredAt';
type EquipmentOverlayMode = 'detail' | 'compare' | 'growth' | 'sell' | 'dismantle' | null;
type BatchActionMode = 'sell' | 'dismantle' | 'enhance';

const INVENTORY_SLOT_FILTERS: { value: InventorySlotFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...Object.entries(SLOT_LABELS).map(([value, label]) => ({ value: value as EquipmentSlot, label })),
];

const INVENTORY_QUALITY_FILTERS: { value: 'all' | EquipmentQuality; label: string }[] = [
  { value: 'all', label: '全部品质' },
  ...Object.entries(QUALITY_LABELS).map(([value, label]) => ({ value: value as EquipmentQuality, label })),
];

const INVENTORY_SORT_OPTIONS: { value: InventorySortMode; label: string }[] = [
  { value: 'quality', label: '品质↓' },
  { value: 'level', label: '等级↓' },
  { value: 'power', label: '战力↓' },
  { value: 'acquiredAt', label: '获取时间↓' },
];

const selectedForCompare = ref<string | null>(null);
const selectedEquipmentId = ref<string | null>(null);
const activeEquipmentOverlay = ref<EquipmentOverlayMode>(null);
const qualityUpgradeNotice = ref<{ type: 'success' | 'error'; text: string } | null>(null);
const inventorySlotFilter = ref<InventorySlotFilter>('all');
const inventoryQualityFilter = ref<'all' | EquipmentQuality>('all');
const inventorySortMode = ref<InventorySortMode>('quality');
const selectedEquipmentIds = ref<Set<string>>(new Set());
const batchActionMode = ref<BatchActionMode>('sell');
const batchEnhanceTargetLevel = ref(1);
const operationResult = ref<{ type: 'success' | 'error' | 'info'; title: string; lines: string[] } | null>(null);

const autoCleanupSettings = computed(() =>
  props.state.settings.equipmentAutoCleanup ?? { enabled: false, mode: 'sell' as const, maxQuality: 'common' as EquipmentQuality },
);

/** 对比装备 vs 当前穿戴（增强版：含评分、品质、词条差异） */
const comparison = computed(() => {
  if (!selectedForCompare.value) return null;
  const newEq = props.state.allEquipment[selectedForCompare.value];
  if (!newEq) return null;

  const newStats = props.equipmentSystem.getEquipmentStats(newEq.id) ?? { attack: 0, defense: 0, hp: 0 };
  const oldEq = props.state.equippedGear[newEq.slot]
    ? props.state.allEquipment[props.state.equippedGear[newEq.slot]!]
    : null;
  const oldStats = oldEq
    ? (props.equipmentSystem.getEquipmentStats(oldEq.id) ?? { attack: 0, defense: 0, hp: 0 })
    : { attack: 0, defense: 0, hp: 0 };

  const newScore = getEquipmentScore(newEq);
  const oldScore = oldEq ? getEquipmentScore(oldEq) : 0;
  const qualityDiff = QUALITY_ORDER[newEq.quality] - (oldEq ? QUALITY_ORDER[oldEq.quality] : -1);
  const enhanceDiff = newEq.enhanceLevel - (oldEq?.enhanceLevel ?? 0);
  const isBetter = newScore > oldScore || qualityDiff > 0;

  return {
    newEq,
    oldEq,
    attack: newStats.attack - oldStats.attack,
    defense: newStats.defense - oldStats.defense,
    hp: newStats.hp - oldStats.hp,
    scoreDiff: newScore - oldScore,
    qualityDiff,
    enhanceDiff,
    isBetter,
    newAffixes: newEq.affixes,
    oldAffixes: oldEq?.affixes ?? [],
  };
});

function selectEquipment(eqId: string) {
  selectedEquipmentId.value = eqId;
  openEquipmentOverlay('detail');
}

const selectedEquipment = computed(() => {
  if (!selectedEquipmentId.value) return null;
  return props.state.allEquipment[selectedEquipmentId.value] ?? null;
});

const selectedEquipmentEnhanceInfo = computed(() => {
  if (!selectedEquipment.value) return null;
  return props.enhanceSystem.getEnhanceInfo(selectedEquipment.value.id);
});

const selectedIsEquipped = computed(() => {
  if (!selectedEquipment.value) return false;
  const equippedGear = props.state.equippedGear;
  return equippedGear[selectedEquipment.value.slot] === selectedEquipment.value.id;
});

function openEquipmentOverlay(mode: Exclude<EquipmentOverlayMode, null>, equipmentId?: string) {
  if (equipmentId) {
    selectedEquipmentId.value = equipmentId;
  }
  if (!selectedEquipment.value) return;

  if (mode === 'compare') {
    selectedForCompare.value = selectedEquipment.value.id;
  } else {
    selectedForCompare.value = null;
  }

  activeEquipmentOverlay.value = mode;
}

function closeEquipmentOverlay() {
  activeEquipmentOverlay.value = null;
  selectedForCompare.value = null;
}

function handleEnhanceSelected() {
  if (!selectedEquipment.value) return;
  emit('enhance', selectedEquipment.value.id);
  closeEquipmentOverlay();
}

function handleSelectedEquipToggle() {
  if (!selectedEquipment.value) return;
  if (selectedIsEquipped.value) {
    emit('unequip', selectedEquipment.value.slot);
    closeEquipmentOverlay();
    return;
  }
  emit('equip', selectedEquipment.value.id);
  closeEquipmentOverlay();
}

function handleConfirmSellSelected() {
  if (!selectedEquipment.value) return;
  const result = props.equipmentSystem.sellWithResult(selectedEquipment.value.id);
  showEquipmentOperationResult('出售结果', result);
  selectedEquipmentIds.value.delete(selectedEquipment.value.id);
  closeEquipmentOverlay();
}

function handleConfirmDismantleSelected() {
  if (!selectedEquipment.value) return;
  const result = props.equipmentSystem.dismantleWithResult(selectedEquipment.value.id);
  showEquipmentOperationResult('分解结果', result);
  selectedEquipmentIds.value.delete(selectedEquipment.value.id);
  closeEquipmentOverlay();
}

function isBatchSelected(equipmentId: string): boolean {
  return selectedEquipmentIds.value.has(equipmentId);
}

function toggleBatchSelection(equipmentId: string) {
  const next = new Set(selectedEquipmentIds.value);
  if (next.has(equipmentId)) next.delete(equipmentId);
  else next.add(equipmentId);
  selectedEquipmentIds.value = next;
}

function selectAllVisibleEquipment() {
  selectedEquipmentIds.value = new Set(visibleInventoryEquipments.value.map(eq => eq.id));
}

function clearBatchSelection() {
  selectedEquipmentIds.value = new Set();
}

function formatRewards(rewards: { starCoins: number; items: Record<string, number> }): string[] {
  const lines: string[] = [];
  if (rewards.starCoins > 0) lines.push(`星币 +${displayValue(rewards.starCoins)}`);
  for (const [itemId, amount] of Object.entries(rewards.items)) {
    if (amount > 0) lines.push(`${itemId} +${displayValue(amount)}`);
  }
  return lines.length > 0 ? lines : ['无额外获得物品'];
}

function showEquipmentOperationResult(title: string, result: EquipmentOperationResult | BatchEnhanceResult) {
  const failed = result.failed.map(item => `${item.equipmentId}: ${item.reason}`);
  const rewardLines = 'rewards' in result
    ? formatRewards(result.rewards)
    : [`消耗 强化石 ${displayValue(result.cost.stones)} / 星币 ${displayValue(result.cost.starCoins)}`];
  operationResult.value = {
    type: result.success ? 'success' : 'error',
    title,
    lines: [
      result.message,
      `成功处理 ${result.processedCount} 件`,
      ...rewardLines,
      ...failed,
    ],
  };
}

function runBatchOperation() {
  const ids = [...selectedEquipmentIds.value];
  if (ids.length === 0) {
    operationResult.value = { type: 'info', title: '批量操作', lines: ['请先选择要处理的装备'] };
    return;
  }

  if (batchActionMode.value === 'sell') {
    const result = props.equipmentSystem.batchSell(ids);
    showEquipmentOperationResult('批量出售结果', result);
  } else if (batchActionMode.value === 'dismantle') {
    const result = props.equipmentSystem.batchDismantle(ids);
    showEquipmentOperationResult('批量分解结果', result);
  } else {
    const result = props.enhanceSystem.batchEnhanceToLevel(ids, batchEnhanceTargetLevel.value);
    showEquipmentOperationResult('批量强化结果', result);
  }

  selectedEquipmentIds.value = new Set([...selectedEquipmentIds.value].filter(id => props.state.allEquipment[id]));
}

function updateAutoCleanupSettings(settings: Partial<PlayerState['settings']['equipmentAutoCleanup']>) {
  props.equipmentSystem.updateAutoCleanupSettings(settings);
}

/** 每个槽位背包中评分最高的装备 */
const bestForSlot = computed(() => {
  const result: Partial<Record<EquipmentSlot, Equipment>> = {};
  for (const eq of inventoryEquipments.value) {
    const current = result[eq.slot];
    if (!current || getEquipmentScore(eq) > getEquipmentScore(current)) {
      result[eq.slot] = eq;
    }
  }
  return result;
});

/** 判断背包装备相对当前穿戴的推荐等级 */
function getRecommendLevel(eq: Equipment): 'best' | 'upgrade' | 'downgrade' | 'same' {
  const currentId = props.state.equippedGear[eq.slot];
  if (!currentId) return 'best'; // 槽位为空，直接穿戴
  const currentEq = props.state.allEquipment[currentId];
  if (!currentEq) return 'best';
  const newScore = getEquipmentScore(eq);
  const oldScore = getEquipmentScore(currentEq);
  const best = bestForSlot.value[eq.slot];
  if (best && best.id === eq.id && newScore > oldScore) return 'best';
  if (newScore > oldScore) return 'upgrade';
  if (newScore < oldScore) return 'downgrade';
  return 'same';
}

function getRecommendLabel(level: 'best' | 'upgrade' | 'downgrade' | 'same'): string {
  const labels = { best: '最优', upgrade: '提升', downgrade: '降低', same: '持平' };
  return labels[level];
}

/** 装备评分计算 */
const QUALITY_SCORE: Record<string, number> = {
  common: 1, fine: 1.5, rare: 2, epic: 3, legendary: 5,
  mythic: 8, primordial: 12, ancient: 20, infinite: 50,
};

function getEquipmentScore(eq: Equipment): number {
  const coeff = QUALITY_SCORE[eq.quality] || 1;
  const stats = props.equipmentSystem.getEquipmentStats(eq.id) ?? { attack: 0, defense: 0, hp: 0 };
  const base = (stats.attack || 0) + (stats.defense || 0) + (stats.hp || 0) / 10;
  // 词条加分
  const affixBonus = (eq.affixes?.length || 0) * 50;
  return Math.floor((base + affixBonus) * coeff);
}

function getEquipmentPower(eq: Equipment): number {
  return props.equipmentSystem.getEquipmentPower(eq.id);
}

function getEquipmentLevel(eq: Equipment): number {
  if (typeof eq.level === 'number' && Number.isFinite(eq.level)) {
    return Math.max(1, Math.floor(eq.level));
  }

  const dropLevel = eq.templateId.match(/_(\d+)$/)?.[1];
  if (dropLevel) return Math.max(1, Number.parseInt(dropLevel, 10));

  return 1;
}

/** 已穿戴装备 */
const equippedItems = computed(() => {
  const result: Record<EquipmentSlot, Equipment | null> = {
    weapon: null, helmet: null, armor: null,
    gauntlet: null, boot: null, talisman: null,
  };
  for (const [slot, eqId] of Object.entries(props.state.equippedGear)) {
    if (eqId) {
      result[slot as EquipmentSlot] = props.state.allEquipment[eqId] ?? null;
    }
  }
  return result;
});

/** 背包中未穿戴的装备 */
const inventoryEquipments = computed(() => {
  const equippedIds = new Set(Object.values(props.state.equippedGear).filter(Boolean));
  return Object.values(props.state.allEquipment)
    .filter(eq => !equippedIds.has(eq.id));
});

const visibleInventoryEquipments = computed(() => {
  const filtered = inventoryEquipments.value.filter(eq => {
    const slotMatched =
      inventorySlotFilter.value === 'all'
      || inventorySlotFilter.value === eq.slot;
    const qualityMatched = inventoryQualityFilter.value === 'all' || eq.quality === inventoryQualityFilter.value;
    return slotMatched && qualityMatched;
  });

  return [...filtered].sort((a, b) => {
    if (inventorySortMode.value === 'quality') {
      return QUALITY_ORDER[b.quality] - QUALITY_ORDER[a.quality]
        || getEquipmentPower(b) - getEquipmentPower(a)
        || b.acquiredAt - a.acquiredAt;
    }

    if (inventorySortMode.value === 'level') {
      return getEquipmentLevel(b) - getEquipmentLevel(a)
        || b.enhanceLevel - a.enhanceLevel
        || getEquipmentPower(b) - getEquipmentPower(a)
        || QUALITY_ORDER[b.quality] - QUALITY_ORDER[a.quality];
    }

    if (inventorySortMode.value === 'power') {
      return getEquipmentPower(b) - getEquipmentPower(a)
        || QUALITY_ORDER[b.quality] - QUALITY_ORDER[a.quality]
        || b.enhanceLevel - a.enhanceLevel;
    }

    return b.acquiredAt - a.acquiredAt
      || getEquipmentPower(b) - getEquipmentPower(a)
      || QUALITY_ORDER[b.quality] - QUALITY_ORDER[a.quality];
  });
});

const batchSellPreview = computed(() => props.equipmentSystem.previewSell([...selectedEquipmentIds.value]));
const batchDismantlePreview = computed(() => props.equipmentSystem.previewDismantle([...selectedEquipmentIds.value]));
const batchEnhancePreview = computed(() =>
  props.enhanceSystem.previewBatchEnhance([...selectedEquipmentIds.value], batchEnhanceTargetLevel.value),
);

const equippedCount = computed(() => Object.values(equippedItems.value).filter(Boolean).length);
const inventoryCount = computed(() => inventoryEquipments.value.length);
const totalEquippedPower = computed(() =>
  Object.values(equippedItems.value).reduce((sum, eq) => sum + (eq ? getEquipmentPower(eq) : 0), 0),
);

const allSetConfigs = computed(() => props.allSetConfigs ?? []);

function getQualityColor(quality: EquipmentQuality): string {
  return QUALITY_COLORS[quality] ?? '#aaaaaa';
}

function getQualityLabel(quality: EquipmentQuality): string {
  return QUALITY_LABELS[quality] ?? quality;
}

function isInfiniteEquipment(eq: Equipment): boolean {
  return eq.quality === 'infinite';
}

function getInfiniteQualityLevel(eq: Equipment): number {
  return props.equipmentSystem.getInfiniteQualityLevel(eq.id) ?? 1;
}

function getEquipmentQualityLabel(eq: Equipment): string {
  const label = getQualityLabel(eq.quality);
  return isInfiniteEquipment(eq) ? `${label} Lv.${getInfiniteQualityLevel(eq)}` : label;
}

function getMaterialQuantity(itemId: string): number {
  if (itemId === 'daoYun') return props.state.currency.daoYun ?? 0;
  return props.state.inventory.items[itemId]?.quantity ?? 0;
}

function getUpgradeMaterialName(itemId: string): string {
  const names: Record<string, string> = {
    mythic_blueprint_fragment: '神话图纸碎片',
    daoYun: '道韵',
  };
  return names[itemId] ?? itemId;
}

function getInfiniteUpgradeCostText(eq: Equipment): string {
  const cost = props.equipmentSystem.getInfiniteQualityUpgradeCost(eq.id);
  if (!cost) return '无';
  return Object.entries(cost)
    .map(([itemId, amount]) => `${getUpgradeMaterialName(itemId)} ${displayValue(getMaterialQuantity(itemId))}/${displayValue(amount)}`)
    .join(' · ');
}

function getInfiniteUpgradeHint(eq: Equipment): string {
  const reason = props.equipmentSystem.getInfiniteQualityUpgradeFailureReason(eq.id);
  if (reason) return reason;
  return `升级至 Lv.${getInfiniteQualityLevel(eq) + 1}，消耗 ${getInfiniteUpgradeCostText(eq)}`;
}

function canUpgradeInfiniteQuality(eq: Equipment): boolean {
  return props.equipmentSystem.canUpgradeInfiniteQuality(eq.id);
}

function handleEquip(equipmentId: string) {
  emit('equip', equipmentId);
  closeEquipmentOverlay();
}

function getEquipStat(eq: Equipment, stat: 'attack' | 'defense' | 'hp'): number {
  const stats = props.equipmentSystem.getEquipmentStats(eq.id);
  return stats?.[stat] ?? 0;
}

const AFFIX_LABELS: Record<string, string> = {
  atkPct: '攻击', defPct: '防御', hpPct: '生命',
  critRate: '暴击率', critDmg: '暴击伤害', penetration: '穿透',
  dodge: '闪避', starYuanGain: '星元获取', gatherSpeed: '采集速度',
  prodSpeed: '生产速度', dropRate: '掉率', cdReduction: '技能冷却',
  skillDmg: '技能伤害', lifeSteal: '吸血', dmgReduction: '减伤',
  allStats: '全属性', berserkerRage: '狂战士之怒', ironWall: '铁壁守护',
  lifeDrain: '生命汲取', critMaster: '暴击大师', gatherMaster: '采集达人',
  prodMaster: '生产大师', luckyStar: '幸运之星', endlessPower: '无尽之力',
};

interface EquipmentAttributeRow {
  key: string;
  label: string;
  text: string;
}

const ADVANCED_ATTRIBUTE_DEFS: {
  key: string;
  label: string;
  affixTypes: string[];
  cooldownReduction?: boolean;
}[] = [
  { key: 'critRate', label: '暴击率', affixTypes: ['critRate'] },
  { key: 'critDmg', label: '暴击伤害', affixTypes: ['critDmg'] },
  { key: 'penetration', label: '穿透', affixTypes: ['penetration'] },
  { key: 'dodge', label: '闪避率', affixTypes: ['dodge'] },
  { key: 'starYuanGain', label: '星元获取', affixTypes: ['starYuanGain'] },
  { key: 'gatherSpeed', label: '采集速度', affixTypes: ['gatherSpeed'] },
  { key: 'prodSpeed', label: '生产速度', affixTypes: ['prodSpeed'] },
  { key: 'dropRate', label: '掉率', affixTypes: ['dropRate'] },
  { key: 'cdReduction', label: '技能冷却', affixTypes: ['cdReduction'], cooldownReduction: true },
  { key: 'skillDmg', label: '技能伤害', affixTypes: ['skillDmg'] },
  { key: 'allStats', label: '全属性', affixTypes: ['allStats'] },
];

const SET_BONUS_LABELS: Record<string, string> = {
  atkPct: '攻击',
  defPct: '防御',
  hpPct: '生命',
  allStatsPct: '全属性',
  starYuanGain: '星元获取',
  gatherSpeed: '采集速度',
  prodSpeed: '生产速度',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  penetration: '穿透',
  cdr: '技能冷却',
  cdReduction: '技能冷却',
  skillDmg: '技能伤害',
  dmgReduction: '减伤',
  thunderDmg: '雷伤',
  undeadDmg: '亡灵伤害',
};

function formatSignedNumber(value: number): string {
  return `${value >= 0 ? '+' : ''}${displayValue(value)}`;
}

function formatSignedPercent(value: number, cooldownReduction = false): string {
  const displayValue = cooldownReduction ? -value : value;
  const pct = Math.round(displayValue * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

function getAffixTotal(eq: Equipment, types: string[]): number {
  return eq.affixes.reduce((sum, affix) => {
    if (!types.includes(affix.type)) return sum;
    return sum + (affix.isNegative ? -affix.value : affix.value);
  }, 0);
}

function getEquipmentAttributeRows(eq: Equipment): EquipmentAttributeRow[] {
  const rows: EquipmentAttributeRow[] = [];
  const attack = getEquipStat(eq, 'attack');
  const defense = getEquipStat(eq, 'defense');
  const hp = getEquipStat(eq, 'hp');

  if (attack !== 0) rows.push({ key: 'attack', label: '攻击', text: formatSignedNumber(attack) });
  if (defense !== 0) rows.push({ key: 'defense', label: '防御', text: formatSignedNumber(defense) });
  if (hp !== 0) rows.push({ key: 'hp', label: '生命', text: formatSignedNumber(hp) });

  for (const def of ADVANCED_ATTRIBUTE_DEFS) {
    const total = getAffixTotal(eq, def.affixTypes);
    if (total !== 0) {
      rows.push({
        key: def.key,
        label: def.label,
        text: formatSignedPercent(total, def.cooldownReduction),
      });
    }
  }

  return rows;
}

function getMainAttributeRow(eq: Equipment): EquipmentAttributeRow {
  const baseRows = [
    { key: 'attack', label: '攻击', value: getEquipStat(eq, 'attack') },
    { key: 'defense', label: '防御', value: getEquipStat(eq, 'defense') },
    { key: 'hp', label: '生命', value: getEquipStat(eq, 'hp') },
  ].filter(row => row.value !== 0);

  const main = baseRows.sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  if (!main) {
    return { key: 'power', label: '战力', text: displayValue(getEquipmentPower(eq)) };
  }

  return { key: main.key, label: main.label, text: formatSignedNumber(main.value) };
}

function getSecondaryAttributeRows(eq: Equipment): EquipmentAttributeRow[] {
  const mainKey = getMainAttributeRow(eq).key;
  return getEquipmentAttributeRows(eq).filter(row =>
    ['attack', 'defense', 'hp'].includes(row.key) && row.key !== mainKey,
  );
}

function getAffixSlots(eq: Equipment): (Affix | null)[] {
  const slotCount = Math.max(eq.totalAffixSlots || eq.affixes.length || 1, eq.affixes.length);
  return Array.from({ length: slotCount }, (_, index) => eq.affixes[index] ?? null);
}

function formatAffix(affix: Affix): string {
  const label = AFFIX_LABELS[affix.type] ?? affix.type;
  const pct = Math.round(affix.value * 100);
  if (affix.type === 'cdReduction') {
    return `${label} ${affix.isNegative ? '+' : '-'}${pct}%`;
  }
  return `${label} ${affix.isNegative ? '-' : '+'}${pct}%`;
}

function handleUpgradeInfiniteQuality(equipmentId: string) {
  const result = props.equipmentSystem.upgradeInfiniteQuality(equipmentId);
  if (result.success) {
    qualityUpgradeNotice.value = { type: 'success', text: `无限品质已提升至 Lv.${result.newLevel}` };
  } else {
    qualityUpgradeNotice.value = { type: 'error', text: result.reason ?? '无限品质升级失败' };
  }
}

function formatSetBonusValue(stat: string, value: number): string {
  const isReduction = stat === 'cdr' || stat === 'cdReduction';
  const signedValue = isReduction ? -value : value;
  const pct = Math.round(signedValue * 100);
  return `${SET_BONUS_LABELS[stat] ?? stat} ${pct >= 0 ? '+' : ''}${pct}%`;
}

function formatSetBonusLine(bonus: ActiveSetBonus): string {
  return Object.entries(bonus.bonus)
    .map(([stat, value]) => formatSetBonusValue(stat, value))
    .join(' · ');
}

function formatSetConfigBonus(bonus: Record<string, number> | undefined): string {
  if (!bonus || Object.keys(bonus).length === 0) return '无';
  return Object.entries(bonus)
    .map(([stat, value]) => formatSetBonusValue(stat, value))
    .join(' · ');
}

function formatMinQuality(quality: string | null): string {
  if (!quality) return '无';
  return getQualityLabel(quality as EquipmentQuality);
}

function focusSlot(slot: EquipmentSlot) {
  inventorySlotFilter.value = slot;
}
</script>

<template>
  <div class="equipment-panel">
    <header class="equipment-summary">
      <div>
        <h2>装备管理</h2>
        <p>穿戴、筛选、对比和套装效果集中处理</p>
      </div>
      <div class="summary-metrics">
        <span><strong>{{ equippedCount }}/6</strong> 已穿戴</span>
        <span><strong>{{ displayValue(totalEquippedPower) }}</strong> 装备战力</span>
        <span><strong>{{ inventoryCount }}</strong> 背包装备</span>
      </div>
      <button class="btn btn-secondary forge-entry" @click="emit('openForge')">前往生产页锻造</button>
      <button class="btn btn-equip-best" @click="emit('equipBest')">一键穿戴最优</button>
    </header>

    <div v-if="qualityUpgradeNotice" class="craft-notice" :class="qualityUpgradeNotice.type">
      {{ qualityUpgradeNotice.text }}
    </div>

    <div class="equipment-workbench">
    <section class="workbench-loadout">
      <div class="section-head">
        <h3>当前穿戴</h3>
        <span>点击槽位筛选背包</span>
      </div>
      <div class="slots-grid equipment-card-grid loadout-card-grid">
        <div
          v-for="(item, slot) in equippedItems"
          :key="slot"
          class="equip-square-card loadout-square-card"
          :class="{ equipped: !!item, focused: inventorySlotFilter === slot }"
          :style="{ '--quality-color': item ? getQualityColor(item.quality) : 'var(--border-default)' }"
          role="button"
          tabindex="0"
          @click="item ? selectEquipment(item.id) : focusSlot(slot as EquipmentSlot)"
          @keydown.enter.prevent="item ? selectEquipment(item.id) : focusSlot(slot as EquipmentSlot)"
          @keydown.space.prevent="item ? selectEquipment(item.id) : focusSlot(slot as EquipmentSlot)"
        >
          <div class="equip-card-topline">
            <span class="equip-card-slot">{{ SLOT_LABELS[slot as EquipmentSlot] }}</span>
            <span class="equip-card-level">{{ item ? `Lv.${getEquipmentLevel(item)}` : '空' }}</span>
          </div>
          <div class="equip-card-icon">{{ SLOT_ICONS[slot as EquipmentSlot] }}</div>
          <div v-if="item" class="equip-card-main">
            <span class="equip-card-name" :style="{ color: getQualityColor(item.quality) }">{{ item.name }}</span>
            <span class="equip-card-enhance">+{{ item.enhanceLevel }}</span>
          </div>
          <div v-if="item" class="equip-card-metrics">
            <span class="equip-card-power">战力 {{ displayValue(getEquipmentPower(item)) }}</span>
            <span class="equip-card-score">评分 {{ getEquipmentScore(item) }}</span>
          </div>
          <span v-if="item" class="recommend-badge equip-card-recommend equipped-state">已穿戴</span>
          <div v-else class="slot-empty">空槽位</div>
        </div>
      </div>

      <div class="loadout-set-effects">
        <div class="section-head compact">
          <h3>套装效果</h3>
          <span>{{ activeSetBonuses?.length ?? 0 }} 项激活</span>
        </div>
        <div v-if="activeSetBonuses?.length" class="set-effect-list">
          <div v-for="bonus in activeSetBonuses" :key="`${bonus.setId}-${bonus.pieces}`" class="set-effect-row">
            <div class="set-effect-title">
              <strong>{{ bonus.name }}</strong>
              <span>{{ bonus.pieces }}件 · 最低{{ formatMinQuality(bonus.minQuality) }}</span>
            </div>
            <p>{{ formatSetBonusLine(bonus) }}</p>
          </div>
        </div>
        <div v-else class="empty-state compact">暂未激活套装效果</div>
      </div>

      <details class="set-codex-collapse">
        <summary>
          <span>套装图鉴</span>
          <small>{{ allSetConfigs.length }} 套</small>
        </summary>
        <div class="set-codex-list">
          <article v-for="set in allSetConfigs" :key="set.id" class="set-codex-card">
            <h4>{{ set.name }}</h4>
            <div class="set-codex-bonuses">
              <p><strong>2件</strong>{{ formatSetConfigBonus(set.pieces[2]) }}</p>
              <p><strong>4件</strong>{{ formatSetConfigBonus(set.pieces[4]) }}</p>
              <p><strong>6件</strong>{{ formatSetConfigBonus(set.pieces[6]) }}</p>
            </div>
          </article>
        </div>
      </details>
    </section>

    <section class="workbench-inventory">
      <div class="section-head">
        <h3>背包与对比</h3>
        <span>{{ visibleInventoryEquipments.length }} 件匹配</span>
      </div>
      <div class="inventory-toolbar">
        <div class="toolbar-row">
          <span class="toolbar-label">筛选</span>
          <button
            v-for="option in INVENTORY_SLOT_FILTERS"
            :key="option.value"
            class="filter-chip"
            :class="{ active: inventorySlotFilter === option.value }"
            @click="inventorySlotFilter = option.value"
          >
            {{ option.label }}
          </button>
        </div>
        <label class="toolbar-row toolbar-select-row">
          <span class="toolbar-label">品质筛选</span>
          <select v-model="inventoryQualityFilter" class="toolbar-select">
            <option v-for="option in INVENTORY_QUALITY_FILTERS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <div class="toolbar-row">
          <span class="toolbar-label">排序</span>
          <button
            v-for="option in INVENTORY_SORT_OPTIONS"
            :key="option.value"
            class="filter-chip sort-chip"
            :class="{ active: inventorySortMode === option.value }"
            @click="inventorySortMode = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <div class="equipment-batch-toolbar">
        <div class="batch-toolbar-row">
          <strong>批量处理</strong>
          <span>已选 {{ selectedEquipmentIds.size }} 件</span>
          <button class="filter-chip" @click="selectAllVisibleEquipment">全选当前</button>
          <button class="filter-chip" @click="clearBatchSelection">清空</button>
        </div>
        <div class="batch-toolbar-row">
          <label class="batch-control">
            <span>操作</span>
            <select v-model="batchActionMode" class="toolbar-select">
              <option value="sell">批量出售</option>
              <option value="dismantle">批量分解</option>
              <option value="enhance">批量强化</option>
            </select>
          </label>
          <label v-if="batchActionMode === 'enhance'" class="batch-control">
            <span>目标 +</span>
            <input v-model.number="batchEnhanceTargetLevel" class="toolbar-number" type="number" min="1" :max="enhanceSystem.getMaxEnhanceLevel()" />
          </label>
          <span class="batch-preview">
            <template v-if="batchActionMode === 'sell'">
              预计星币 +{{ displayValue(batchSellPreview.rewards.starCoins) }}
            </template>
            <template v-else-if="batchActionMode === 'dismantle'">
              预计返还 {{ Object.keys(batchDismantlePreview.rewards.items).length }} 类材料
            </template>
            <template v-else>
              预计 {{ batchEnhancePreview.totalAttempts }} 次，消耗 {{ displayValue(batchEnhancePreview.totalCost.stones) }} 强化石
            </template>
          </span>
          <button class="btn btn-primary" :disabled="selectedEquipmentIds.size === 0" @click="runBatchOperation">执行</button>
        </div>
        <div class="batch-toolbar-row auto-cleanup-row">
          <label class="batch-control">
            <input
              type="checkbox"
              :checked="autoCleanupSettings.enabled"
              @change="updateAutoCleanupSettings({ enabled: ($event.target as HTMLInputElement).checked })"
            />
            自动清理入包装备
          </label>
          <select
            class="toolbar-select"
            :value="autoCleanupSettings.mode"
            @change="updateAutoCleanupSettings({ mode: ($event.target as HTMLSelectElement).value as 'sell' | 'dismantle' })"
          >
            <option value="sell">自动出售</option>
            <option value="dismantle">自动分解</option>
          </select>
          <select
            class="toolbar-select"
            :value="autoCleanupSettings.maxQuality"
            @change="updateAutoCleanupSettings({ maxQuality: ($event.target as HTMLSelectElement).value as EquipmentQuality })"
          >
            <option value="common">仅普通</option>
            <option value="fine">普通/精良</option>
          </select>
        </div>
      </div>
      <div v-if="operationResult" class="equipment-operation-result" :class="operationResult.type">
        <button class="result-close" @click="operationResult = null">×</button>
        <strong>{{ operationResult.title }}</strong>
        <span v-for="line in operationResult.lines" :key="line">{{ line }}</span>
      </div>
      <div class="equipment-card-grid">
        <div
          v-for="eq in visibleInventoryEquipments"
          :key="eq.id"
          class="equip-square-card"
          :class="{ selected: selectedEquipmentId === eq.id }"
          :style="{ '--quality-color': getQualityColor(eq.quality) }"
          role="button"
          tabindex="0"
          @click="selectEquipment(eq.id)"
          @keydown.enter.prevent="selectEquipment(eq.id)"
          @keydown.space.prevent="selectEquipment(eq.id)"
        >
          <input
            class="equip-card-check"
            type="checkbox"
            :checked="isBatchSelected(eq.id)"
            @click.stop="toggleBatchSelection(eq.id)"
          />
          <div class="equip-card-topline">
            <span class="equip-card-slot">{{ SLOT_LABELS[eq.slot] }}</span>
            <span class="equip-card-level">Lv.{{ getEquipmentLevel(eq) }}</span>
          </div>
          <div class="equip-card-icon">{{ SLOT_ICONS[eq.slot] }}</div>
          <div class="equip-card-main">
            <span class="equip-card-name" :style="{ color: getQualityColor(eq.quality) }">{{ eq.name }}</span>
            <span class="equip-card-enhance">+{{ eq.enhanceLevel }}</span>
          </div>
          <div class="equip-card-metrics">
            <span class="equip-card-power">战力 {{ displayValue(getEquipmentPower(eq)) }}</span>
            <span class="equip-card-score">评分 {{ getEquipmentScore(eq) }}</span>
          </div>
          <span v-if="isInfiniteEquipment(eq)" class="infinite-cost equip-card-cost">
            下级 {{ getInfiniteUpgradeCostText(eq) }}
          </span>
          <span
            class="recommend-badge equip-card-recommend"
            :class="getRecommendLevel(eq)"
          >{{ getRecommendLabel(getRecommendLevel(eq)) }}</span>
        </div>
        <div v-if="visibleInventoryEquipments.length === 0" class="empty-state">
          <span>暂无符合条件的装备</span>
          <button class="btn btn-secondary forge-entry" @click="emit('openForge')">前往生产页锻造</button>
        </div>
      </div>

      <div
        v-if="activeEquipmentOverlay"
        class="equipment-modal-backdrop"
        @click.self="closeEquipmentOverlay"
      >
      <div v-if="activeEquipmentOverlay === 'detail' && selectedEquipment" class="equipment-detail-modal equipment-modal">
        <div class="modal-title-row">
          <div>
            <h4>装备详情</h4>
            <span>{{ SLOT_LABELS[selectedEquipment.slot] }} · {{ getEquipmentQualityLabel(selectedEquipment) }}</span>
          </div>
          <button class="modal-close" @click="closeEquipmentOverlay">×</button>
        </div>

        <div class="equipment-detail-layout">
          <aside
            class="equipment-card-preview"
            :style="{ borderColor: getQualityColor(selectedEquipment.quality), '--quality-color': getQualityColor(selectedEquipment.quality) }"
          >
            <span class="equipment-card-slot">{{ SLOT_LABELS[selectedEquipment.slot] }}</span>
            <span class="equipment-card-icon">{{ SLOT_ICONS[selectedEquipment.slot] }}</span>
            <strong>{{ getEquipmentQualityLabel(selectedEquipment) }}</strong>
            <span>+{{ selectedEquipment.enhanceLevel }} · Lv.{{ getEquipmentLevel(selectedEquipment) }}</span>
            <small v-if="selectedEquipment.sourcePlanet">来源 {{ selectedEquipment.sourcePlanet }}</small>
            <small v-else>套装/词条</small>
          </aside>

          <div class="equipment-detail-body">
            <div class="equipment-detail-heading">
              <div class="equipment-title-main-line">
                <strong :style="{ color: getQualityColor(selectedEquipment.quality) }">{{ selectedEquipment.name }}</strong>
                <span class="main-attribute-row">
                  <span>{{ getMainAttributeRow(selectedEquipment).label }}</span>
                  <strong>{{ getMainAttributeRow(selectedEquipment).text }}</strong>
                </span>
              </div>
              <div class="equipment-level-line">
                <span>强化 +{{ selectedEquipment.enhanceLevel }}</span>
                <span>装备等级 Lv.{{ getEquipmentLevel(selectedEquipment) }}</span>
                <span>{{ SLOT_LABELS[selectedEquipment.slot] }}</span>
                <span>{{ getEquipmentQualityLabel(selectedEquipment) }}</span>
                <span
                  class="recommend-badge"
                  :class="getRecommendLevel(selectedEquipment)"
                >{{ getRecommendLabel(getRecommendLevel(selectedEquipment)) }}</span>
              </div>
              <div class="detail-quality-score-row">
                <span>品质 <strong>{{ getEquipmentQualityLabel(selectedEquipment) }}</strong></span>
                <span>评分 <strong>{{ getEquipmentScore(selectedEquipment) }}</strong></span>
                <span>战力 <strong>{{ displayValue(getEquipmentPower(selectedEquipment)) }}</strong></span>
                <span>部位 <strong>{{ SLOT_LABELS[selectedEquipment.slot] }}</strong></span>
              </div>
            </div>

            <div class="equipment-core-stat-grid">
              <div class="core-stat">
                <span>战力</span>
                <strong>{{ displayValue(getEquipmentPower(selectedEquipment)) }}</strong>
              </div>
              <div class="core-stat">
                <span>评分</span>
                <strong>{{ getEquipmentScore(selectedEquipment) }}</strong>
              </div>
              <div class="core-stat">
                <span>品质</span>
                <strong>{{ getEquipmentQualityLabel(selectedEquipment) }}</strong>
              </div>
              <div class="core-stat">
                <span>部位</span>
                <strong>{{ SLOT_LABELS[selectedEquipment.slot] }}</strong>
              </div>
            </div>

            <section class="secondary-attribute-section">
              <h5>副属性</h5>
              <div v-if="getSecondaryAttributeRows(selectedEquipment).length" class="secondary-attribute-list">
                <div
                  v-for="attr in getSecondaryAttributeRows(selectedEquipment)"
                  :key="attr.key"
                  class="secondary-attribute-row"
                >
                  <span>{{ attr.label }}</span>
                  <strong>{{ attr.text }}</strong>
                </div>
              </div>
              <div v-else class="detail-empty-line">暂无副属性</div>
            </section>

            <section class="extra-affix-section">
              <h5>额外词条</h5>
              <div class="equipment-affix-slots">
              <div
                v-for="attr in getEquipmentAttributeRows(selectedEquipment).filter(attr => !['attack', 'defense', 'hp'].includes(attr.key))"
                :key="attr.key"
                class="extra-affix-summary-row"
              >
                <span>{{ attr.label }}</span>
                <strong>{{ attr.text }}</strong>
              </div>
                <span class="compare-affix-title">词条槽 {{ selectedEquipment.affixes.length }}/{{ getAffixSlots(selectedEquipment).length }}</span>
                <div class="affix-list">
                  <span
                    v-for="(affix, idx) in getAffixSlots(selectedEquipment)"
                    :key="idx"
                    class="affix-tag"
                    :class="{ empty: !affix, negative: affix?.isNegative }"
                  >
                    {{ affix ? formatAffix(affix) : `空槽 ${idx + 1}` }}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div class="selected-equipment-action-grid">
          <button class="btn detail-action btn-compare" @click="openEquipmentOverlay('compare')">对比</button>
          <button class="btn detail-action btn-equip" @click="handleSelectedEquipToggle">
            {{ selectedIsEquipped ? '卸下' : '穿戴' }}
          </button>
          <button class="btn detail-action btn-growth-entry" @click="openEquipmentOverlay('growth')">装备养成</button>
          <button class="btn detail-action btn-sell" @click="openEquipmentOverlay('sell')">出售</button>
          <button class="btn detail-action btn-dismantle" @click="openEquipmentOverlay('dismantle')">分解</button>
        </div>
      </div>
      <div v-else-if="activeEquipmentOverlay === 'compare' && comparison" class="comparison-panel equipment-modal">
        <div class="compare-header-bar">
          <h4>装备对比</h4>
          <span class="compare-verdict" :class="{ better: comparison.isBetter, worse: !comparison.isBetter }">
            {{ comparison.isBetter ? '推荐替换' : '不建议替换' }}
          </span>
        </div>
        <!-- 装备名称与品质 -->
        <div class="compare-names">
          <div class="compare-name-col old">
            <span class="compare-equip-label">当前</span>
            <span :style="{ color: getQualityColor(comparison.oldEq?.quality ?? 'common') }">
              {{ comparison.oldEq?.name ?? '无' }}
            </span>
            <span v-if="comparison.oldEq" class="compare-sub-info">
              {{ getEquipmentQualityLabel(comparison.oldEq) }}
              <span v-if="comparison.oldEq.enhanceLevel > 0">+{{ comparison.oldEq.enhanceLevel }}</span>
            </span>
          </div>
          <div class="compare-arrow">→</div>
          <div class="compare-name-col new">
            <span class="compare-equip-label">新装备</span>
            <span :style="{ color: getQualityColor(comparison.newEq.quality) }">
              {{ comparison.newEq.name }}
            </span>
            <span class="compare-sub-info">
              {{ getEquipmentQualityLabel(comparison.newEq) }}
              <span v-if="comparison.newEq.enhanceLevel > 0">+{{ comparison.newEq.enhanceLevel }}</span>
            </span>
          </div>
        </div>
        <!-- 属性差异 -->
        <div class="compare-stats">
          <div class="compare-row">
            <span class="compare-stat-label">攻击</span>
            <span class="compare-old-val">{{ comparison.oldEq ? displayValue(getEquipStat(comparison.oldEq, 'attack')) : '0' }}</span>
            <span class="compare-arrow-sm">→</span>
            <span class="compare-new-val">{{ displayValue(getEquipStat(comparison.newEq, 'attack')) }}</span>
            <span class="compare-diff" :class="{ positive: comparison.attack > 0, negative: comparison.attack < 0 }">
              {{ comparison.attack > 0 ? '+' : '' }}{{ displayValue(comparison.attack) }}
            </span>
          </div>
          <div class="compare-row">
            <span class="compare-stat-label">防御</span>
            <span class="compare-old-val">{{ comparison.oldEq ? displayValue(getEquipStat(comparison.oldEq, 'defense')) : '0' }}</span>
            <span class="compare-arrow-sm">→</span>
            <span class="compare-new-val">{{ displayValue(getEquipStat(comparison.newEq, 'defense')) }}</span>
            <span class="compare-diff" :class="{ positive: comparison.defense > 0, negative: comparison.defense < 0 }">
              {{ comparison.defense > 0 ? '+' : '' }}{{ displayValue(comparison.defense) }}
            </span>
          </div>
          <div class="compare-row">
            <span class="compare-stat-label">生命</span>
            <span class="compare-old-val">{{ comparison.oldEq ? displayValue(getEquipStat(comparison.oldEq, 'hp')) : '0' }}</span>
            <span class="compare-arrow-sm">→</span>
            <span class="compare-new-val">{{ displayValue(getEquipStat(comparison.newEq, 'hp')) }}</span>
            <span class="compare-diff" :class="{ positive: comparison.hp > 0, negative: comparison.hp < 0 }">
              {{ comparison.hp > 0 ? '+' : '' }}{{ displayValue(comparison.hp) }}
            </span>
          </div>
          <div class="compare-row score-row">
            <span class="compare-stat-label">评分</span>
            <span class="compare-old-val">{{ comparison.oldEq ? getEquipmentScore(comparison.oldEq) : 0 }}</span>
            <span class="compare-arrow-sm">→</span>
            <span class="compare-new-val">{{ getEquipmentScore(comparison.newEq) }}</span>
            <span class="compare-diff" :class="{ positive: comparison.scoreDiff > 0, negative: comparison.scoreDiff < 0 }">
              {{ comparison.scoreDiff > 0 ? '+' : '' }}{{ comparison.scoreDiff }}
            </span>
          </div>
        </div>
        <!-- 词条对比 -->
        <div v-if="comparison.newAffixes.length > 0 || comparison.oldAffixes.length > 0" class="compare-affixes">
          <div class="compare-affix-col">
            <span class="compare-affix-title">当前词条</span>
            <div v-if="comparison.oldAffixes.length > 0" class="affix-list">
              <span v-for="(affix, idx) in comparison.oldAffixes" :key="idx" class="affix-tag" :class="{ negative: affix.isNegative }">
                {{ formatAffix(affix) }}
              </span>
            </div>
            <span v-else class="affix-empty">无词条</span>
          </div>
          <div class="compare-affix-col">
            <span class="compare-affix-title">新装备词条</span>
            <div v-if="comparison.newAffixes.length > 0" class="affix-list">
              <span v-for="(affix, idx) in comparison.newAffixes" :key="idx" class="affix-tag" :class="{ negative: affix.isNegative }">
                {{ formatAffix(affix) }}
              </span>
            </div>
            <span v-else class="affix-empty">无词条</span>
          </div>
        </div>
        <div class="compare-actions">
          <button class="btn btn-equip" @click="handleEquip(comparison.newEq.id)">穿戴此装备</button>
          <button class="btn btn-compare-close" @click="closeEquipmentOverlay">取消</button>
        </div>
      </div>
      <div v-else-if="activeEquipmentOverlay === 'growth' && selectedEquipment" class="equipment-growth-modal equipment-modal">
        <div class="modal-title-row">
          <h4>装备养成</h4>
          <button class="modal-close" @click="closeEquipmentOverlay">×</button>
        </div>
        <div class="selected-equipment-main">
          <strong :style="{ color: getQualityColor(selectedEquipment.quality) }">{{ selectedEquipment.name }}</strong>
          <span>{{ getEquipmentQualityLabel(selectedEquipment) }} · +{{ selectedEquipment.enhanceLevel }}</span>
        </div>
        <div v-if="selectedEquipmentEnhanceInfo" class="enhance-details">
          <span class="detail">成功率 {{ Math.round(selectedEquipmentEnhanceInfo.successRate * 1000) / 10 }}%</span>
          <span class="detail">
            消耗 {{ displayValue(selectedEquipmentEnhanceInfo.cost.stones) }}强化石 + {{ displayValue(selectedEquipmentEnhanceInfo.cost.starCoins) }}星币
          </span>
          <span v-if="selectedEquipmentEnhanceInfo.failurePenalty > 0" class="detail warning">
            失败降{{ selectedEquipmentEnhanceInfo.failurePenalty }}级
          </span>
        </div>
        <div v-if="isInfiniteEquipment(selectedEquipment)" class="enhance-details">
          <span class="detail">无限品质 Lv.{{ getInfiniteQualityLevel(selectedEquipment) }}</span>
          <span class="detail">{{ getInfiniteUpgradeHint(selectedEquipment) }}</span>
        </div>
        <div class="compare-actions">
          <button
            class="btn btn-primary btn-enhance-selected"
            :disabled="!selectedEquipmentEnhanceInfo?.canEnhance"
            @click="handleEnhanceSelected"
          >
            强化选中装备
          </button>
          <button
            v-if="isInfiniteEquipment(selectedEquipment)"
            class="btn btn-infinite-upgrade"
            :disabled="!canUpgradeInfiniteQuality(selectedEquipment)"
            :title="getInfiniteUpgradeHint(selectedEquipment)"
            @click="handleUpgradeInfiniteQuality(selectedEquipment.id)"
          >
            品质+1
          </button>
        </div>
      </div>
      <div v-else-if="activeEquipmentOverlay === 'sell' && selectedEquipment" class="equipment-modal confirm-equipment-modal">
        <div class="modal-title-row">
          <h4>确认出售</h4>
          <button class="modal-close" @click="closeEquipmentOverlay">×</button>
        </div>
        <p>
          出售 <strong :style="{ color: getQualityColor(selectedEquipment.quality) }">{{ selectedEquipment.name }}</strong>
          后将由装备系统按品质结算星币，并从装备库移除。
        </p>
        <div class="operation-preview-list">
          <span v-for="line in formatRewards(equipmentSystem.previewSell([selectedEquipment.id]).rewards)" :key="line">{{ line }}</span>
        </div>
        <div class="compare-actions">
          <button class="btn btn-sell" @click="handleConfirmSellSelected">确认出售</button>
          <button class="btn btn-compare-close" @click="closeEquipmentOverlay">取消</button>
        </div>
      </div>
      <div v-else-if="activeEquipmentOverlay === 'dismantle' && selectedEquipment" class="equipment-modal confirm-equipment-modal">
        <div class="modal-title-row">
          <h4>确认分解</h4>
          <button class="modal-close" @click="closeEquipmentOverlay">×</button>
        </div>
        <p>
          分解 <strong :style="{ color: getQualityColor(selectedEquipment.quality) }">{{ selectedEquipment.name }}</strong>
          后将返还部分打造材料；已强化装备还会按系统规则返还强化石。
        </p>
        <div class="operation-preview-list">
          <span v-for="line in formatRewards(equipmentSystem.previewDismantle([selectedEquipment.id]).rewards)" :key="line">{{ line }}</span>
        </div>
        <div class="compare-actions">
          <button class="btn btn-dismantle" @click="handleConfirmDismantleSelected">确认分解</button>
          <button class="btn btn-compare-close" @click="closeEquipmentOverlay">取消</button>
        </div>
      </div>
      </div>
    </section>
    </div>
  </div>
</template>

<style scoped>
.equipment-panel {
  padding: 16px;
  max-width: 700px;
  margin: 0 auto;
}

.tab-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.tab {
  padding: 8px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
}

.tab.active {
  background: var(--accent-cyan);
  color: var(--bg-body);
  font-weight: bold;
}

.slots-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.slot-item {
  background: var(--bg-card);
  padding: 12px;
  border-radius: 8px;
  text-align: center;
  cursor: pointer;
  border: 2px solid transparent;
  transition: border-color 0.2s;
}

.slot-item.equipped {
  border-color: var(--accent-cyan);
}

.slot-icon {
  font-size: 24px;
  margin-bottom: 4px;
}

.slot-label {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.slot-equip {
  font-size: 14px;
  font-weight: bold;
}

.slot-empty {
  font-size: 14px;
  color: var(--border-alt);
}

.slot-equip-detail {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
}

.slot-equip-name {
  font-size: 14px;
  font-weight: bold;
}

.slot-equip-stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  color: var(--accent-cyan);
}

.infinite-quality-line,
.infinite-cost {
  font-size: 11px;
  color: var(--quality-infinite);
  line-height: 1.45;
}

.slot-equip-affixes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.affix-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--bg-success);
  color: var(--color-success);
}

.affix-tag.negative {
  background: var(--bg-danger);
  color: var(--color-danger);
}

.craft-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mythic-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  padding: 12px 14px;
  background: var(--bg-card);
  border: 1px solid rgba(255, 68, 68, 0.35);
  border-radius: 8px;
}

.mythic-tool-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.mythic-tool-title {
  color: var(--quality-mythic);
  font-size: 15px;
  font-weight: 700;
}

.mythic-tool-detail {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.craft-notice {
  margin-bottom: 12px;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 13px;
}

.craft-notice.success {
  color: var(--color-success);
  background: var(--bg-success);
}

.craft-notice.error {
  color: var(--color-danger);
  background: var(--bg-danger);
}

.craft-item {
  background: var(--bg-card);
  padding: 14px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.craft-item.disabled {
  opacity: 0.6;
}

.craft-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 100px;
}

.craft-name {
  font-size: 16px;
  color: var(--text-light);
  font-weight: bold;
}

.craft-slot {
  font-size: 12px;
  color: var(--text-secondary);
}

.blueprint-state {
  font-size: 11px;
  color: var(--accent-gold);
}

.craft-cost {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1;
}

.cost-item {
  font-size: 13px;
  color: var(--text-secondary);
  background: var(--border-default);
  padding: 2px 8px;
  border-radius: 4px;
}

.btn-craft {
  padding: 8px 20px;
  background: var(--bg-success-strong);
  border: 1px solid var(--accent-cyan);
  border-radius: 6px;
  color: var(--accent-cyan);
  cursor: pointer;
  white-space: nowrap;
}

.btn-craft:hover:not(:disabled) {
  background: var(--bg-success-stronger);
}

.btn-craft:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.craft-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  min-width: 210px;
}

.craft-actions .btn-craft {
  padding: 7px 10px;
  font-size: 12px;
}

.btn-legendary {
  border-color: var(--quality-legendary);
  color: var(--quality-legendary);
  background: rgba(255, 152, 0, 0.12);
}

.btn-mythic,
.btn-mythic-catalyst {
  border-color: var(--quality-mythic);
  color: var(--quality-mythic);
  background: rgba(255, 68, 68, 0.12);
}

.inventory-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.toolbar-label {
  min-width: 60px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.filter-chip,
.toolbar-select {
  min-height: 28px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-body);
  color: var(--text-secondary);
  font-size: 12px;
}

.filter-chip {
  padding: 4px 9px;
  cursor: pointer;
}

.filter-chip.active {
  border-color: var(--accent-cyan);
  background: var(--bg-success-strong);
  color: var(--accent-cyan);
}

.toolbar-select {
  padding: 4px 8px;
}

.toolbar-number {
  width: 72px;
  padding: 4px 8px;
  border: 1px solid var(--border-default);
  border-radius: 5px;
  background: var(--bg-body);
  color: var(--text-light);
}

.equipment-batch-toolbar {
  display: grid;
  gap: 8px;
  margin-bottom: 10px;
  padding: 10px;
  border: 1px solid var(--border-default);
  border-radius: 8px;
  background: rgba(10, 14, 26, 0.42);
}

.batch-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}

.batch-toolbar-row strong {
  color: var(--text-light);
}

.batch-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.batch-preview {
  min-width: 0;
  color: var(--accent-gold);
  font-variant-numeric: tabular-nums;
}

.auto-cleanup-row {
  padding-top: 8px;
  border-top: 1px solid var(--border-default);
}

.equipment-operation-result {
  position: relative;
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
  padding: 10px 34px 10px 10px;
  border: 1px solid var(--border-default);
  border-radius: 8px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-size: 12px;
}

.equipment-operation-result strong {
  color: var(--text-light);
  font-size: 13px;
}

.equipment-operation-result.success {
  border-color: rgba(67, 160, 71, 0.45);
}

.equipment-operation-result.error {
  border-color: rgba(229, 57, 53, 0.5);
}

.equipment-operation-result.info {
  border-color: rgba(0, 188, 212, 0.45);
}

.result-close {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 22px;
  height: 22px;
  border: 1px solid var(--border-default);
  border-radius: 5px;
  background: var(--bg-body);
  color: var(--text-secondary);
  cursor: pointer;
}

.equip-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.equipment-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, 104px);
  justify-content: start;
  align-items: start;
  gap: 10px;
}

.equip-square-card {
  position: relative;
  aspect-ratio: 1 / 1;
  width: 104px;
  min-width: 0;
  padding: 8px;
  border: 1px solid color-mix(in srgb, var(--quality-color, var(--border-default)) 55%, var(--border-default));
  border-radius: 8px;
  background:
    linear-gradient(160deg, color-mix(in srgb, var(--quality-color, #4a90e2) 14%, transparent), transparent 42%),
    var(--bg-card);
  display: grid;
  grid-template-rows: auto 1fr auto auto auto;
  gap: 4px;
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, transform 0.2s;
}

.equip-square-card:hover,
.equip-square-card.selected {
  border-color: var(--quality-color, var(--accent-blue));
  background:
    linear-gradient(160deg, color-mix(in srgb, var(--quality-color, #4a90e2) 22%, transparent), transparent 45%),
    var(--bg-info);
}

.equip-square-card:active {
  transform: translateY(1px);
}

.equip-card-recommend {
  position: static;
  justify-self: stretch;
  text-align: center;
}

.equip-card-check {
  position: absolute;
  top: 6px;
  left: 6px;
  width: 16px;
  height: 16px;
  accent-color: var(--accent-cyan);
}

.equip-card-topline,
.equip-card-main,
.equip-card-metrics {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.equip-card-slot,
.equip-card-level,
.equip-card-score,
.equip-card-power,
.equip-card-enhance {
  color: var(--text-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.equip-card-icon {
  align-self: center;
  justify-self: center;
  color: var(--quality-color, var(--accent-blue));
  font-size: 24px;
  line-height: 1;
}

.equip-card-main {
  align-self: end;
}

.equip-card-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
}

.equip-card-enhance {
  color: var(--accent-gold);
  font-weight: 700;
}

.equip-card-power {
  color: var(--accent-cyan);
  font-weight: 700;
}

.equip-card-score {
  color: var(--accent-gold);
  font-weight: 700;
}

.equip-card-cost {
  grid-column: 1 / -1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--quality-infinite);
  font-size: 10px;
}

.loadout-card-grid {
  max-height: none;
  overflow: visible;
}

.loadout-square-card {
  border-style: dashed;
}

.loadout-square-card.equipped {
  border-style: solid;
}

.loadout-square-card .slot-empty {
  align-self: end;
  justify-self: center;
  color: var(--text-secondary);
  font-size: 12px;
}

.equipped-state {
  color: var(--accent-cyan);
  border: 1px solid rgba(0, 188, 212, 0.35);
  background: rgba(0, 188, 212, 0.12);
}

.equip-item {
  background: var(--bg-card);
  padding: 12px;
  border-radius: 8px;
  border: 1px solid transparent;
  display: block;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.equip-item.selected {
  border-color: var(--accent-blue);
  background: var(--bg-info);
}

.equip-info {
  display: grid;
  grid-template-columns: minmax(150px, 1fr) repeat(4, auto);
  align-items: center;
  gap: 6px 10px;
}

.equip-name {
  font-size: 16px;
  font-weight: bold;
  min-width: 0;
}

.equip-quality {
  font-size: 12px;
  color: var(--text-secondary);
}

.equip-score {
  font-size: 12px;
  color: var(--accent-gold);
  font-weight: 600;
}

.equip-power {
  font-size: 12px;
  color: var(--accent-cyan);
  font-weight: 600;
}

.equip-slot {
  font-size: 12px;
  color: var(--text-secondary);
}

.equip-stats {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--accent-cyan);
}

.attribute-pill {
  line-height: 1.45;
  white-space: nowrap;
}

.btn-sm {
  padding: 4px 10px;
  font-size: 12px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.btn-equip {
  background: var(--bg-success-strong);
  color: var(--accent-cyan);
}

.btn-sell {
  background: var(--bg-warning-strong);
  color: var(--color-warning);
}

.btn-dismantle {
  background: var(--bg-danger-strong);
  color: var(--color-danger);
}

.btn-infinite-upgrade {
  background: rgba(0, 255, 255, 0.12);
  border: 1px solid var(--quality-infinite);
  color: var(--quality-infinite);
}

.btn-infinite-upgrade:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  text-align: center;
  padding: 24px;
  color: var(--text-secondary);
}

/* 推荐徽章 */
.recommend-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 3px;
  font-weight: 600;
  flex-shrink: 0;
}

.recommend-badge.best {
  background: rgba(255, 152, 0, 0.15);
  color: #ff9800;
  border: 1px solid rgba(255, 152, 0, 0.3);
}

.recommend-badge.upgrade {
  background: rgba(76, 175, 80, 0.15);
  color: #4caf50;
  border: 1px solid rgba(76, 175, 80, 0.3);
}

.recommend-badge.downgrade {
  background: rgba(244, 67, 54, 0.1);
  color: #f44336;
  border: 1px solid rgba(244, 67, 54, 0.2);
}

.recommend-badge.same {
  background: rgba(158, 158, 158, 0.1);
  color: #9e9e9e;
  border: 1px solid rgba(158, 158, 158, 0.2);
}

/* 一键穿戴最优 */
.equip-best-bar {
  margin-top: 12px;
  text-align: center;
}

.btn-equip-best {
  padding: 8px 24px;
  background: linear-gradient(135deg, #ff9800, #f57c00);
  border: none;
  border-radius: 6px;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s;
}

.btn-equip-best:hover {
  opacity: 0.9;
}

.btn-secondary.forge-entry {
  padding: 8px 14px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
}

.btn-secondary.forge-entry:hover {
  border-color: var(--accent-cyan);
  color: var(--accent-cyan);
}

/* 对比面板（增强版） */
.comparison-panel {
  padding: 16px;
  background: var(--bg-card);
  border: 1px solid var(--accent-blue);
  border-radius: 10px;
}

.selected-equipment-action-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.detail-action,
.btn-growth-entry {
  min-height: 38px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.btn-growth-entry {
  padding: 8px 14px;
  background: var(--bg-body);
  border-color: var(--border-default);
  color: var(--accent-gold);
}

.selected-equipment-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--text-secondary);
  font-size: 13px;
}

.selected-equipment-stats,
.enhance-details {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.detail {
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--bg-header);
  color: var(--text-secondary);
  font-size: 12px;
}

.detail.warning {
  color: var(--color-warning, #f59e0b);
}

.btn-enhance-selected {
  justify-self: start;
}

.equipment-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 18px;
  background: rgba(0, 0, 0, 0.56);
}

.equipment-modal {
  width: min(840px, calc(100vw - 36px));
  max-height: min(760px, calc(100dvh - 24px));
  overflow: auto;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.36);
}

.equipment-detail-modal,
.equipment-growth-modal,
.confirm-equipment-modal {
  padding: 16px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 10px;
}

.equipment-detail-modal {
  display: grid;
  gap: 14px;
  border-color: rgba(74, 144, 226, 0.45);
}

.equipment-detail-layout {
  display: grid;
  grid-template-columns: 164px minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
}

.equipment-card-preview {
  min-height: 214px;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 8px;
  padding: 14px;
  border: 2px solid var(--quality-color, var(--accent-blue));
  border-radius: 8px;
  background:
    linear-gradient(160deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.02)),
    var(--bg-body);
  color: var(--text-light);
  box-shadow: inset 0 0 24px color-mix(in srgb, var(--quality-color, #4a90e2) 28%, transparent);
}

.equipment-card-slot {
  align-self: start;
  justify-self: stretch;
  text-align: center;
  font-size: 12px;
  color: var(--text-secondary);
}

.equipment-card-icon {
  font-size: 46px;
  line-height: 1;
}

.equipment-card-preview strong {
  color: var(--quality-color, var(--accent-blue));
}

.equipment-card-preview small {
  color: var(--text-secondary);
  text-align: center;
}

.equipment-detail-body {
  min-width: 0;
  display: grid;
  gap: 12px;
}

.selected-equipment-main > div {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.equipment-detail-heading {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border-default);
  border-radius: 8px;
  background: rgba(10, 14, 26, 0.5);
}

.equipment-title-main-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(150px, auto);
  align-items: center;
  gap: 12px;
}

.equipment-title-main-line > strong {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 18px;
  line-height: 1.25;
}

.main-attribute-row {
  display: grid;
  grid-template-columns: auto auto;
  align-items: baseline;
  justify-content: end;
  gap: 8px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.main-attribute-row strong {
  color: var(--accent-gold);
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}

.equipment-level-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}

.equipment-level-line > span:not(.recommend-badge) {
  padding: 3px 7px;
  border: 1px solid var(--border-default);
  border-radius: 5px;
  background: var(--bg-body);
}

.detail-quality-score-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.detail-quality-score-row span {
  min-width: 0;
  display: grid;
  gap: 2px;
  padding: 7px 8px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-body);
  color: var(--text-secondary);
  font-size: 11px;
}

.detail-quality-score-row strong {
  color: var(--text-light);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.equipment-core-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.core-stat {
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--border-default);
  border-radius: 7px;
  background: rgba(10, 14, 26, 0.5);
  display: grid;
  gap: 3px;
}

.core-stat span {
  color: var(--text-secondary);
  font-size: 11px;
}

.core-stat strong {
  color: var(--text-light);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.equipment-affix-slots {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border-default);
  border-radius: 8px;
  background: var(--bg-body);
}

.secondary-attribute-section,
.extra-affix-section {
  display: grid;
  gap: 8px;
}

.secondary-attribute-section h5,
.extra-affix-section h5 {
  margin: 0;
  color: var(--text-light);
  font-size: 13px;
}

.secondary-attribute-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.secondary-attribute-row,
.extra-affix-summary-row {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--border-default);
  border-radius: 7px;
  background: rgba(10, 14, 26, 0.5);
}

.secondary-attribute-row span,
.extra-affix-summary-row span {
  color: var(--text-secondary);
  font-size: 12px;
}

.secondary-attribute-row strong,
.extra-affix-summary-row strong {
  color: var(--text-light);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.detail-empty-line {
  padding: 9px 10px;
  color: var(--text-secondary);
  border: 1px dashed var(--border-default);
  border-radius: 7px;
  background: var(--bg-body);
  font-size: 12px;
}

.affix-tag.empty {
  color: var(--text-secondary);
  border-color: var(--border-default);
  background: transparent;
}

.modal-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.modal-title-row h4 {
  margin: 0;
  color: var(--text-light);
}

.modal-close {
  width: 32px;
  height: 32px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-body);
  color: var(--text-secondary);
  cursor: pointer;
}

.confirm-equipment-modal p {
  margin: 0 0 14px;
  color: var(--text-secondary);
  line-height: 1.65;
}

.operation-preview-list {
  display: grid;
  gap: 6px;
  margin-bottom: 14px;
  padding: 9px 10px;
  border: 1px solid var(--border-default);
  border-radius: 7px;
  background: var(--bg-body);
  color: var(--accent-gold);
  font-size: 12px;
}

.compare-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.compare-header-bar h4 {
  margin: 0;
  color: var(--text-light);
  font-size: 15px;
}

.compare-verdict {
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 10px;
  font-weight: 600;
}

.compare-verdict.better {
  background: rgba(76, 175, 80, 0.15);
  color: #4caf50;
}

.compare-verdict.worse {
  background: rgba(244, 67, 54, 0.1);
  color: #f44336;
}

.compare-names {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.compare-name-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  background: var(--bg-body);
  border-radius: 6px;
  text-align: center;
}

.compare-name-col .compare-equip-label {
  font-size: 10px;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.compare-name-col .compare-sub-info {
  font-size: 11px;
  color: var(--text-secondary);
}

.compare-arrow {
  font-size: 20px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.compare-stats {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}

.compare-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  padding: 4px 0;
}

.compare-row.score-row {
  border-top: 1px solid var(--border-default);
  padding-top: 8px;
  margin-top: 2px;
  font-weight: 600;
}

.compare-stat-label {
  width: 40px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.compare-old-val {
  width: 70px;
  text-align: right;
  color: var(--text-secondary);
  font-size: 12px;
}

.compare-arrow-sm {
  color: var(--text-secondary);
  flex-shrink: 0;
  font-size: 11px;
}

.compare-new-val {
  width: 70px;
  color: var(--text-light);
  font-size: 12px;
}

.compare-diff {
  width: 70px;
  text-align: right;
  font-weight: 600;
  font-size: 13px;
}

.compare-row .positive,
.compare-diff.positive {
  color: #4caf50;
}

.compare-row .negative,
.compare-diff.negative {
  color: #f44336;
}

/* 词条对比 */
.compare-affixes {
  display: flex;
  gap: 12px;
  margin-bottom: 14px;
}

.compare-affix-col {
  flex: 1;
  padding: 8px;
  background: var(--bg-body);
  border-radius: 6px;
}

.compare-affix-title {
  font-size: 11px;
  color: var(--text-secondary);
  display: block;
  margin-bottom: 6px;
}

.affix-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.affix-empty {
  font-size: 11px;
  color: var(--border-alt);
}

.compare-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.btn-compare-close {
  padding: 6px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
}

.btn-compare {
  background: var(--bg-info);
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

.btn-compare.active {
  background: var(--accent-blue);
  color: #fff;
}

/* 对比面板（旧版兼容） */
.compare-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  color: var(--text-light);
}

.equipment-panel {
  max-width: 1180px;
}

.equipment-summary {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) auto auto;
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
  padding: 14px 16px;
  background: linear-gradient(135deg, rgba(74, 144, 226, 0.12), rgba(240, 192, 64, 0.08));
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.equipment-summary h2,
.section-head h3 {
  margin: 0;
  color: var(--text-light);
}

.equipment-summary h2 {
  font-size: 20px;
}

.equipment-summary p {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 12px;
}

.summary-metrics {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.summary-metrics span {
  display: inline-flex;
  flex-direction: column;
  min-width: 86px;
  padding: 7px 10px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 11px;
  background: rgba(10, 14, 26, 0.48);
}

.summary-metrics strong {
  color: var(--accent-gold);
  font-size: 14px;
}

.equipment-workbench {
  display: grid;
  grid-template-columns: minmax(320px, 0.9fr) minmax(460px, 1.35fr);
  gap: 14px;
  align-items: start;
}

.workbench-loadout,
.workbench-inventory {
  min-width: 0;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.section-head h3 {
  font-size: 15px;
}

.section-head span {
  color: var(--text-secondary);
  font-size: 12px;
}

.section-head.compact {
  margin-bottom: 8px;
}

.equipment-workbench .loadout-card-grid {
  grid-template-columns: repeat(auto-fill, 104px);
}

.equipment-workbench .slot-item {
  min-height: 132px;
  padding: 10px;
  text-align: left;
  border-width: 1px;
}

.slot-item.focused {
  border-color: var(--accent-gold);
  background: rgba(240, 192, 64, 0.08);
}

.slot-topline {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 8px;
}

.slot-topline .slot-icon {
  margin: 0;
  font-size: 18px;
}

.slot-topline .slot-label {
  margin: 0;
  color: var(--text-light);
  font-weight: 700;
}

.slot-meta {
  color: var(--text-secondary);
  font-size: 11px;
}

.slot-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.loadout-set-effects {
  margin-top: 14px;
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.set-effect-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.set-effect-row {
  padding: 9px 10px;
  border: 1px solid rgba(240, 192, 64, 0.24);
  border-radius: 6px;
  background: rgba(240, 192, 64, 0.07);
}

.set-effect-title {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.set-effect-title strong {
  color: var(--accent-gold);
  font-size: 13px;
}

.set-effect-title span,
.set-effect-row p {
  color: var(--text-secondary);
  font-size: 11px;
}

.set-effect-row p {
  margin: 0;
  line-height: 1.5;
}

.empty-state.compact {
  padding: 12px;
}

.set-codex-collapse {
  margin-top: 14px;
  background: rgba(15, 15, 35, 0.44);
  border: 1px solid var(--border-default);
  border-radius: 8px;
  overflow: hidden;
}

.set-codex-collapse summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 12px;
  cursor: pointer;
  color: var(--text-light);
  font-weight: 700;
}

.set-codex-collapse summary::marker {
  color: var(--accent-gold);
}

.set-codex-collapse summary small {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 500;
}

.set-codex-list {
  display: grid;
  gap: 8px;
  padding: 0 12px 12px;
}

.set-codex-card {
  padding: 10px;
  border: 1px solid rgba(74, 144, 226, 0.22);
  border-radius: 6px;
  background: rgba(74, 144, 226, 0.06);
}

.set-codex-card h4 {
  margin: 0 0 8px;
  color: var(--accent-cyan);
  font-size: 13px;
}

.set-codex-bonuses {
  display: grid;
  gap: 5px;
}

.set-codex-bonuses p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.set-codex-bonuses strong {
  display: inline-block;
  min-width: 34px;
  color: var(--accent-gold);
}

.workbench-inventory .equipment-card-grid {
  max-height: 520px;
  overflow: auto;
  padding-right: 2px;
}

@media (max-width: 768px) {
  .equipment-summary,
  .equipment-workbench {
    grid-template-columns: 1fr;
  }

  .equipment-summary {
    align-items: stretch;
  }

  .summary-metrics {
    justify-content: stretch;
  }

  .summary-metrics span {
    flex: 1 1 90px;
  }

  .slots-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .toolbar-row,
  .toolbar-select-row {
    align-items: stretch;
  }

  .toolbar-label {
    width: 100%;
  }

  .craft-item {
    flex-direction: column;
    align-items: flex-start;
  }

  .mythic-tools {
    flex-direction: column;
    align-items: stretch;
  }

  .craft-actions {
    justify-content: flex-start;
    min-width: 0;
    width: 100%;
  }

  .equipment-card-grid {
    grid-template-columns: repeat(auto-fill, 92px);
  }

  .equip-square-card {
    width: 92px;
    padding: 7px;
  }

  .equip-card-icon {
    font-size: 26px;
  }

  .selected-equipment-main,
  .compare-header-bar {
    align-items: flex-start;
    flex-direction: column;
  }

  .selected-equipment-action-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .equipment-modal-backdrop {
    padding: 10px;
  }

  .equipment-modal {
    width: calc(100vw - 20px);
    max-height: calc(100dvh - 20px);
  }

  .equipment-detail-layout {
    grid-template-columns: 1fr;
  }

  .equipment-card-preview {
    min-height: 148px;
  }

  .equipment-core-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .detail-quality-score-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .equipment-title-main-line {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .main-attribute-row {
    justify-content: start;
  }

  .secondary-attribute-list {
    grid-template-columns: 1fr;
  }

  .compare-names {
    flex-direction: column;
    gap: 8px;
  }

  .compare-affixes {
    flex-direction: column;
  }

  .compare-old-val,
  .compare-new-val {
    width: 55px;
  }

  .compare-diff {
    width: 60px;
  }
}
</style>

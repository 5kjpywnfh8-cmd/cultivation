<script setup lang="ts">
/**
 * 装备 UI 面板
 *
 * 功能：装备槽位、打造装备、背包装备列表、穿戴/卸下/分解/出售
 * 设计参考：04-装备系统.md
 */
import { computed, ref } from 'vue';
import type { PlayerState, EquipmentSlot, Equipment, EquipmentQuality, Affix } from '../core/GameState';
import type { CraftQualityMode, EquipmentSystem } from '../systems/EquipmentSystem';
import { getItemName } from '../utils/names';
import { displayValue } from '../utils/ScientificNumber';

interface EquipmentTemplateForPanel {
  id: string;
  name: string;
  slot: string;
  realm: string;
  requiredMaterials: Record<string, number>;
  requiredStarCoins: number;
  requiredBlueprint?: string;
}

const props = defineProps<{
  state: PlayerState;
  equipmentSystem: EquipmentSystem;
  /** 装备模板配置 */
  equipmentTemplates?: Record<string, EquipmentTemplateForPanel>;
}>();

const emit = defineEmits<{
  equip: [equipmentId: string];
  unequip: [slot: EquipmentSlot];
  dismantle: [equipmentId: string];
  sell: [equipmentId: string];
  craft: [templateId: string];
  equipBest: [];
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

const activeTab = ref<'equipped' | 'craft' | 'inventory'>('equipped');
const selectedForCompare = ref<string | null>(null);
const craftNotice = ref<{ type: 'success' | 'error'; text: string } | null>(null);
const qualityUpgradeNotice = ref<{ type: 'success' | 'error'; text: string } | null>(null);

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
  const qualityOrder: Record<EquipmentQuality, number> = {
    common: 0, fine: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, primordial: 6, ancient: 7, infinite: 8,
  };
  const qualityDiff = qualityOrder[newEq.quality] - (oldEq ? qualityOrder[oldEq.quality] : -1);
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

function selectForCompare(eqId: string) {
  selectedForCompare.value = selectedForCompare.value === eqId ? null : eqId;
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
    .filter(eq => !equippedIds.has(eq.id))
    .sort((a, b) => {
      const qualityOrder: Record<EquipmentQuality, number> = {
        common: 0, fine: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, primordial: 6, ancient: 7, infinite: 8,
      };
      return qualityOrder[b.quality] - qualityOrder[a.quality];
    });
});

/** 可打造的装备列表（需检查蓝图） */
const craftableItems = computed(() => {
  if (!props.equipmentTemplates) return [];
  return Object.values(props.equipmentTemplates)
    .filter(template => {
      // 无蓝图要求的装备（如玄铁套装）始终显示
      if (!template.requiredBlueprint) return true;
      // 有蓝图要求的装备，检查玩家是否拥有该蓝图
      const hasBaseBlueprint = (props.state.inventory.items[template.requiredBlueprint]?.quantity ?? 0) > 0;
      const hasPartMythicBlueprint = props.equipmentSystem.canUseMythicBlueprint(template.id);
      const hasSetMythicBlueprint = props.equipmentSystem.canUseMythicSetBlueprint(template.id);
      return hasBaseBlueprint || hasPartMythicBlueprint || hasSetMythicBlueprint;
    })
    .map(template => {
      const canCraft = props.equipmentSystem.canCraft(template.id);
      const canLegendaryCatalyst = props.equipmentSystem.canCraft(template.id, { qualityMode: 'legendaryCatalyst' });
      const canMythicCatalyst = props.equipmentSystem.canCraft(template.id, { qualityMode: 'mythicCatalyst' });
      const canMythicBlueprint = props.equipmentSystem.canCraft(template.id, { qualityMode: 'mythicBlueprint' });
      const canMythicSetBlueprint = props.equipmentSystem.canCraft(template.id, { qualityMode: 'mythicSetBlueprint' });
      return {
        ...template,
        canCraft,
        canLegendaryCatalyst,
        canMythicCatalyst,
        canMythicBlueprint,
        canMythicSetBlueprint,
        craftReason: getCraftReason(template.id),
        legendaryReason: getCraftReason(template.id, 'legendaryCatalyst'),
        mythicCatalystReason: getCraftReason(template.id, 'mythicCatalyst'),
        mythicBlueprintReason: getCraftReason(template.id, 'mythicBlueprint'),
        mythicSetReason: getCraftReason(template.id, 'mythicSetBlueprint'),
        showMythicBlueprint: props.equipmentSystem.canUseMythicBlueprint(template.id),
        showMythicSetBlueprint: props.equipmentSystem.canUseMythicSetBlueprint(template.id),
      };
    });
});

const mythicBlueprintStatus = computed(() => props.equipmentSystem.getMythicBlueprintStatus());
const catalystCount = computed(() => mythicBlueprintStatus.value.catalystCount);

function getCraftReason(templateId: string, mode?: CraftQualityMode): string {
  return props.equipmentSystem.getCraftFailureReason(
    templateId,
    mode ? { qualityMode: mode } : false,
  ) ?? '';
}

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
  if (itemId === 'mythic_blueprint_fragment') return '神话图纸碎片';
  return getItemName(itemId);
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
}

function handleUnequip(slot: EquipmentSlot) {
  emit('unequip', slot);
}

function handleDismantle(equipmentId: string) {
  emit('dismantle', equipmentId);
}

function handleSell(equipmentId: string) {
  emit('sell', equipmentId);
}

function getEquipStat(eq: Equipment, stat: 'attack' | 'defense' | 'hp'): number {
  const stats = props.equipmentSystem.getEquipmentStats(eq.id);
  return stats?.[stat] ?? 0;
}

const AFFIX_LABELS: Record<string, string> = {
  atkPct: '攻击', defPct: '防御', hpPct: '生命',
  critRate: '暴击率', critDmg: '暴击伤害', penetration: '穿透',
  dodge: '闪避', starYuanGain: '星元获取', gatherSpeed: '采集速度',
  prodSpeed: '生产速度', dropRate: '掉率', cdReduction: '冷却缩减',
  skillDmg: '技能伤害', lifeSteal: '吸血', dmgReduction: '减伤',
  allStats: '全属性', berserkerRage: '狂战士之怒', ironWall: '铁壁守护',
  lifeDrain: '生命汲取', critMaster: '暴击大师', gatherMaster: '采集达人',
  prodMaster: '生产大师', luckyStar: '幸运之星', endlessPower: '无尽之力',
};

function formatAffix(affix: Affix): string {
  const label = AFFIX_LABELS[affix.type] ?? affix.type;
  const pct = Math.round(affix.value * 100);
  return `${label} ${affix.isNegative ? '-' : '+'}${pct}%`;
}

function handleCraft(templateId: string) {
  emit('craft', templateId);
}

function handleCraftWithMode(templateId: string, mode: CraftQualityMode) {
  const result = props.equipmentSystem.craft(templateId, { qualityMode: mode });
  if (result) {
    craftNotice.value = { type: 'success', text: `打造成功：${result.name}（${getQualityLabel(result.quality)}）` };
  } else {
    craftNotice.value = { type: 'error', text: props.equipmentSystem.getCraftFailureReason(templateId, { qualityMode: mode }) ?? '打造失败' };
  }
}

function handleComposeMythicSetBlueprint() {
  const success = props.equipmentSystem.composeMythicSetBlueprint();
  craftNotice.value = success
    ? { type: 'success', text: '已合成神话套装图纸' }
    : { type: 'error', text: `神话图纸碎片不足（${mythicBlueprintStatus.value.fragments}/${mythicBlueprintStatus.value.fragmentCost}）` };
}

function handleUpgradeInfiniteQuality(equipmentId: string) {
  const result = props.equipmentSystem.upgradeInfiniteQuality(equipmentId);
  if (result.success) {
    qualityUpgradeNotice.value = { type: 'success', text: `无限品质已提升至 Lv.${result.newLevel}` };
  } else {
    qualityUpgradeNotice.value = { type: 'error', text: result.reason ?? '无限品质升级失败' };
  }
}
</script>

<template>
  <div class="equipment-panel">
    <!-- 标签页 -->
    <div class="tab-bar">
      <button class="tab" :class="{ active: activeTab === 'equipped' }" @click="activeTab = 'equipped'">已穿戴</button>
      <button class="tab" :class="{ active: activeTab === 'craft' }" @click="activeTab = 'craft'">锻造台</button>
      <button class="tab" :class="{ active: activeTab === 'inventory' }" @click="activeTab = 'inventory'">背包</button>
    </div>

    <!-- 已穿戴 -->
    <div v-if="activeTab === 'equipped'" class="slots-section">
      <div v-if="qualityUpgradeNotice" class="craft-notice" :class="qualityUpgradeNotice.type">
        {{ qualityUpgradeNotice.text }}
      </div>
      <div class="slots-grid">
        <div
          v-for="(item, slot) in equippedItems"
          :key="slot"
          class="slot-item"
          :class="{ equipped: !!item }"
          @click="item && handleUnequip(slot as EquipmentSlot)"
        >
          <div class="slot-icon">{{ SLOT_ICONS[slot as EquipmentSlot] }}</div>
          <div class="slot-label">{{ SLOT_LABELS[slot as EquipmentSlot] }}</div>
          <div v-if="item" class="slot-equip-detail">
            <span class="slot-equip-name" :style="{ color: getQualityColor(item.quality) }">
              {{ item.name }}<span v-if="item.enhanceLevel > 0">+{{ item.enhanceLevel }}</span>
            </span>
            <span v-if="isInfiniteEquipment(item)" class="infinite-quality-line">
              无限品质 Lv.{{ getInfiniteQualityLevel(item) }}
            </span>
            <span class="equip-score">评分 {{ getEquipmentScore(item) }}</span>
            <span class="slot-equip-stats">
              <span v-if="getEquipStat(item, 'attack') > 0">攻+{{ displayValue(getEquipStat(item, 'attack')) }}</span>
              <span v-if="getEquipStat(item, 'defense') > 0">防+{{ displayValue(getEquipStat(item, 'defense')) }}</span>
              <span v-if="getEquipStat(item, 'hp') > 0">命+{{ displayValue(getEquipStat(item, 'hp')) }}</span>
            </span>
            <button
              v-if="isInfiniteEquipment(item)"
              class="btn btn-sm btn-infinite-upgrade"
              :disabled="!canUpgradeInfiniteQuality(item)"
              :title="getInfiniteUpgradeHint(item)"
              @click.stop="handleUpgradeInfiniteQuality(item.id)"
            >
              品质+1
            </button>
            <div v-if="item.affixes.length > 0" class="slot-equip-affixes">
              <span v-for="(affix, idx) in item.affixes" :key="idx" class="affix-tag" :class="{ negative: affix.isNegative }">
                {{ formatAffix(affix) }}
              </span>
            </div>
          </div>
          <div v-else class="slot-empty">空</div>
        </div>
      </div>
      <!-- 一键穿戴最优 -->
      <div class="equip-best-bar">
        <button class="btn btn-equip-best" @click="emit('equipBest')">一键穿戴最优</button>
      </div>
    </div>

    <!-- 锻造台 -->
    <div v-if="activeTab === 'craft'" class="craft-section">
      <div class="mythic-tools">
        <div class="mythic-tool-info">
          <span class="mythic-tool-title">神话图纸</span>
          <span class="mythic-tool-detail">
            碎片 {{ mythicBlueprintStatus.fragments }}/{{ mythicBlueprintStatus.fragmentCost }}
            · 套装图纸 {{ mythicBlueprintStatus.setBlueprints }}
            · 催化剂 {{ catalystCount }}
          </span>
        </div>
        <button
          class="btn btn-mythic"
          :disabled="!mythicBlueprintStatus.canCompose"
          :title="mythicBlueprintStatus.canCompose ? '消耗碎片合成神话套装图纸' : '神话图纸碎片不足'"
          @click="handleComposeMythicSetBlueprint"
        >
          合成套装图纸
        </button>
      </div>
      <div v-if="craftNotice" class="craft-notice" :class="craftNotice.type">
        {{ craftNotice.text }}
      </div>
      <div class="craft-list">
        <div
          v-for="template in craftableItems"
          :key="template.id"
          class="craft-item"
          :class="{ disabled: !template.canCraft }"
        >
          <div class="craft-info">
            <span class="craft-name">{{ template.name }}</span>
            <span class="craft-slot">{{ SLOT_LABELS[template.slot as EquipmentSlot] }}</span>
            <span v-if="template.requiredBlueprint" class="blueprint-state">
              图纸：{{ getItemName(template.requiredBlueprint) }}
            </span>
          </div>
          <div class="craft-cost">
            <span v-for="(amount, matId) in template.requiredMaterials" :key="matId" class="cost-item">
              {{ getItemName(matId) }}: {{ displayValue(props.state.inventory.items[matId]?.quantity ?? 0) }}/{{ amount }}
            </span>
            <span class="cost-item">💰 {{ displayValue(template.requiredStarCoins) }}</span>
          </div>
          <div class="craft-actions">
            <button
              class="btn btn-craft"
              :disabled="!template.canCraft"
              :title="template.craftReason || '随机品质打造'"
              @click="handleCraft(template.id)"
            >
              随机打造
            </button>
            <button
              class="btn btn-craft btn-legendary"
              :disabled="!template.canLegendaryCatalyst"
              :title="template.legendaryReason || '消耗1个催化剂，100%传说品质'"
              @click="handleCraftWithMode(template.id, 'legendaryCatalyst')"
            >
              传说催化
            </button>
            <button
              class="btn btn-craft btn-mythic-catalyst"
              :disabled="!template.canMythicCatalyst"
              :title="template.mythicCatalystReason || '消耗3个催化剂，100%神话品质'"
              @click="handleCraftWithMode(template.id, 'mythicCatalyst')"
            >
              神话催化
            </button>
            <button
              v-if="template.showMythicBlueprint"
              class="btn btn-craft btn-mythic"
              :disabled="!template.canMythicBlueprint"
              :title="template.mythicBlueprintReason || '使用对应部位神话图纸，100%神话品质'"
              @click="handleCraftWithMode(template.id, 'mythicBlueprint')"
            >
              神话图纸
            </button>
            <button
              v-if="template.showMythicSetBlueprint"
              class="btn btn-craft btn-mythic"
              :disabled="!template.canMythicSetBlueprint"
              :title="template.mythicSetReason || '使用神话套装图纸，100%神话品质'"
              @click="handleCraftWithMode(template.id, 'mythicSetBlueprint')"
            >
              神话套装
            </button>
          </div>
        </div>
        <div v-if="craftableItems.length === 0" class="empty-state">
          暂无可用图纸
        </div>
      </div>
    </div>

    <!-- 背包装备列表 -->
    <div v-if="activeTab === 'inventory'" class="inventory-section">
      <div v-if="qualityUpgradeNotice" class="craft-notice" :class="qualityUpgradeNotice.type">
        {{ qualityUpgradeNotice.text }}
      </div>
      <div class="equip-list">
        <div
          v-for="eq in inventoryEquipments"
          :key="eq.id"
          class="equip-item"
        >
          <div class="equip-info">
            <span class="equip-name" :style="{ color: getQualityColor(eq.quality) }">
              {{ eq.name }}
              <span v-if="eq.enhanceLevel > 0">+{{ eq.enhanceLevel }}</span>
            </span>
            <span class="equip-quality">{{ getEquipmentQualityLabel(eq) }}</span>
            <span v-if="isInfiniteEquipment(eq)" class="infinite-cost">
              下级消耗：{{ getInfiniteUpgradeCostText(eq) }}
            </span>
            <span class="equip-score">评分 {{ getEquipmentScore(eq) }}</span>
            <span class="equip-slot">{{ SLOT_LABELS[eq.slot] }}</span>
            <span
              class="recommend-badge"
              :class="getRecommendLevel(eq)"
            >{{ getRecommendLabel(getRecommendLevel(eq)) }}</span>
            <span class="equip-stats">
              <span v-if="getEquipStat(eq, 'attack') > 0">攻+{{ displayValue(getEquipStat(eq, 'attack')) }}</span>
              <span v-if="getEquipStat(eq, 'defense') > 0">防+{{ displayValue(getEquipStat(eq, 'defense')) }}</span>
              <span v-if="getEquipStat(eq, 'hp') > 0">命+{{ displayValue(getEquipStat(eq, 'hp')) }}</span>
            </span>
          </div>
          <div class="equip-actions">
            <button
              v-if="isInfiniteEquipment(eq)"
              class="btn btn-sm btn-infinite-upgrade"
              :disabled="!canUpgradeInfiniteQuality(eq)"
              :title="getInfiniteUpgradeHint(eq)"
              @click="handleUpgradeInfiniteQuality(eq.id)"
            >
              品质+1
            </button>
            <button class="btn btn-sm btn-compare" :class="{ active: selectedForCompare === eq.id }" @click="selectForCompare(eq.id)">对比</button>
            <button class="btn btn-sm btn-equip" @click="handleEquip(eq.id)">穿戴</button>
            <button class="btn btn-sm btn-sell" @click="handleSell(eq.id)">出售</button>
            <button class="btn btn-sm btn-dismantle" @click="handleDismantle(eq.id)">分解</button>
          </div>
        </div>
        <div v-if="inventoryEquipments.length === 0" class="empty-state">
          暂无装备
        </div>
      </div>

      <!-- 对比面板（增强版） -->
      <div v-if="comparison" class="comparison-panel">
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
          <button class="btn btn-compare-close" @click="selectedForCompare = null">取消</button>
        </div>
      </div>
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

.equip-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.equip-item {
  background: var(--bg-card);
  padding: 12px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.equip-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.equip-name {
  font-size: 16px;
  font-weight: bold;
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

.equip-slot {
  font-size: 12px;
  color: var(--text-secondary);
}

.equip-stats {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: var(--accent-cyan);
}

.equip-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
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

/* 对比面板（增强版） */
.comparison-panel {
  margin-top: 16px;
  padding: 16px;
  background: var(--bg-card);
  border: 1px solid var(--accent-blue);
  border-radius: 10px;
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

@media (max-width: 768px) {
  .slots-grid {
    grid-template-columns: repeat(2, 1fr);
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

  .equip-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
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

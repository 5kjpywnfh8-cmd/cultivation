<script setup lang="ts">
/**
 * 首页角色总览面板
 *
 * 合并修炼、装备负载、完整属性和来源拆分，便于 1.5 装备测试时直接判断装备是否生效。
 * 设计依据：01-游戏核心设计.md、04-装备系统.md、11-UI设计.md
 */
import { computed } from 'vue';
import type { Equipment, EquipmentQuality, EquipmentSlot, PlayerState } from '../core/GameState';
import type { RealmSystem } from '../systems/RealmSystem';
import type { EquipmentSystem } from '../systems/EquipmentSystem';
import { displayValue } from '../utils/ScientificNumber';

type BonusMap = Record<string, number>;

interface ActiveSetBonus {
  setId: string;
  name: string;
  pieces: number;
  bonus: BonusMap;
  minQuality: string | null;
}

interface AttributeRow {
  label: string;
  value: string;
  base?: string;
  equipment?: string;
  set?: string;
  other?: string;
}

const props = defineProps<{
  state: PlayerState;
  realmSystem: RealmSystem;
  equipmentSystem?: EquipmentSystem;
  activeSetBonuses?: ActiveSetBonus[];
}>();

const emit = defineEmits<{
  breakthrough: [];
}>();

const EQUIPMENT_SLOTS: Array<{ slot: EquipmentSlot; label: string; mark: string }> = [
  { slot: 'weapon', label: '武器', mark: '武' },
  { slot: 'helmet', label: '头盔', mark: '盔' },
  { slot: 'armor', label: '铠甲', mark: '甲' },
  { slot: 'gauntlet', label: '护腕', mark: '腕' },
  { slot: 'boot', label: '靴子', mark: '靴' },
  { slot: 'talisman', label: '法宝', mark: '宝' },
];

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

const QUALITY_COLORS: Record<EquipmentQuality, string> = {
  common: 'var(--quality-common)',
  fine: 'var(--quality-fine)',
  rare: 'var(--quality-rare)',
  epic: 'var(--quality-epic)',
  legendary: 'var(--quality-legendary)',
  mythic: 'var(--quality-mythic)',
  primordial: 'var(--quality-primordial)',
  ancient: 'var(--quality-ancient)',
  infinite: 'var(--quality-infinite)',
};

const BONUS_LABELS: Record<string, string> = {
  atkPct: '攻击',
  defPct: '防御',
  hpPct: '生命',
  allStats: '全属性',
  allStatsPct: '全属性',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  critDamage: '暴击伤害',
  penetration: '穿透',
  dodge: '闪避率',
  dodgeRate: '闪避率',
  hpRegen: '生命回复',
  dmgReduction: '减伤率',
  starYuanGain: '星元获取',
  gatherSpeed: '采集速度',
  prodSpeed: '生产速度',
  dropRate: '掉率提升',
  cdReduction: '技能冷却',
  cdr: '技能冷却',
  skillDmg: '技能伤害',
  enhanceSuccess: '强化成功',
  thunderDmg: '雷伤害',
  undeadDmg: '亡灵伤害',
};

const realm = computed(() => props.state.realm);
const stats = computed(() => props.state.stats);

const totalPower = computed(() => {
  if (!props.equipmentSystem) return { total: 0, equipment: 0, realm: 0, skills: 0 };
  return props.equipmentSystem.getTotalPower();
});

const combatPower = computed(() => totalPower.value.total);

const equipmentContribution = computed(() => {
  if (!props.equipmentSystem) return { attack: 0, defense: 0, hp: 0 };
  return props.equipmentSystem.getEquippedStatContribution();
});

const progressPct = computed(() => {
  const { starYuan, starYuanToNext } = realm.value;
  if (starYuanToNext <= 0) return 100;
  return Math.min(100, (starYuan / starYuanToNext) * 100);
});

const canBreakthrough = computed(() => realm.value.starYuan >= realm.value.starYuanToNext);

const starYuanRate = computed(() => props.realmSystem.getStarYuanRate());

const etaSeconds = computed(() => {
  if (canBreakthrough.value) return 0;
  const needed = realm.value.starYuanToNext - realm.value.starYuan;
  const rate = starYuanRate.value;
  if (rate <= 0) return Infinity;
  return needed / rate;
});

const equippedLoadout = computed(() => EQUIPMENT_SLOTS.map(slotDef => {
  const equipmentId = props.state.equippedGear[slotDef.slot];
  const item = equipmentId ? props.state.allEquipment[equipmentId] ?? null : null;
  const itemStats = item && props.equipmentSystem
    ? props.equipmentSystem.getEquipmentStats(item.id)
    : null;
  const power = item && props.equipmentSystem
    ? props.equipmentSystem.getEquipmentPower(item.id)
    : 0;
  return { ...slotDef, item, itemStats, power };
}));

const equippedItems = computed(() => equippedLoadout.value
  .map(entry => entry.item)
  .filter((item): item is Equipment => Boolean(item)));

const equipmentAffixBonuses = computed<BonusMap>(() => {
  const totals: BonusMap = {};
  for (const item of equippedItems.value) {
    for (const affix of item.affixes ?? []) {
      if (affix.isNegative) continue;
      const key = normalizeBonusKey(affix.type);
      totals[key] = (totals[key] ?? 0) + affix.value;
    }
  }
  return totals;
});

const setBonusTotals = computed<BonusMap>(() => {
  const totals: BonusMap = {};
  for (const active of props.activeSetBonuses ?? []) {
    for (const [rawKey, value] of Object.entries(active.bonus)) {
      const key = normalizeBonusKey(rawKey);
      totals[key] = (totals[key] ?? 0) + value;
    }
  }
  return totals;
});

const primaryStatRows = computed<AttributeRow[]>(() => [
  createNumberRow('攻击', stats.value.attack, props.state.baseStats.attack, equipmentContribution.value.attack),
  createNumberRow('防御', stats.value.defense, props.state.baseStats.defense, equipmentContribution.value.defense),
  createNumberRow('生命', stats.value.hp, props.state.baseStats.hp, equipmentContribution.value.hp),
  { label: '当前生命', value: displayValue(stats.value.currentHp ?? stats.value.hp) },
]);

const combatAttributeRows = computed<AttributeRow[]>(() => [
  ...primaryStatRows.value,
  createPercentRow('暴击率', stats.value.critRate, 'critRate'),
  createPercentRow('暴击伤害', stats.value.critDamage, 'critDmg'),
  createPercentRow('穿透', stats.value.penetration, 'penetration'),
  createPercentRow('闪避率', stats.value.dodgeRate ?? 0, 'dodge'),
  createNumberRow('生命回复', stats.value.hpRegen ?? 0, 0, equipmentAffixBonuses.value.hpRegen ?? 0, '/秒'),
  createPercentRow('减伤率', 0, 'dmgReduction'),
  createPercentRow('技能冷却', 0, 'cdReduction'),
  createPercentRow('技能伤害', 0, 'skillDmg'),
]);

const functionalAttributeRows = computed<AttributeRow[]>(() => [
  createPercentRow('星元获取', 0, 'starYuanGain'),
  createPercentRow('采集速度', 0, 'gatherSpeed'),
  createPercentRow('生产速度', 0, 'prodSpeed'),
  createPercentRow('掉率提升', 0, 'dropRate'),
  createPercentRow('强化成功', 0, 'enhanceSuccess'),
]);

const sourceBreakdownRows = computed(() => [
  {
    label: '境界基础',
    attack: displayValue(props.state.baseStats.attack),
    defense: displayValue(props.state.baseStats.defense),
    hp: displayValue(props.state.baseStats.hp),
  },
  {
    label: '装备',
    attack: `+${displayValue(equipmentContribution.value.attack)}`,
    defense: `+${displayValue(equipmentContribution.value.defense)}`,
    hp: `+${displayValue(equipmentContribution.value.hp)}`,
  },
  {
    label: '功法/套装/称号',
    attack: formatSigned(stats.value.attack - props.state.baseStats.attack - equipmentContribution.value.attack),
    defense: formatSigned(stats.value.defense - props.state.baseStats.defense - equipmentContribution.value.defense),
    hp: formatSigned(stats.value.hp - props.state.baseStats.hp - equipmentContribution.value.hp),
  },
]);

function normalizeBonusKey(key: string): string {
  if (key === 'critDamage') return 'critDmg';
  if (key === 'dodgeRate') return 'dodge';
  if (key === 'cdr') return 'cdReduction';
  return key;
}

function createNumberRow(
  label: string,
  total: number,
  base = 0,
  equipment = 0,
  suffix = '',
): AttributeRow {
  const other = total - base - equipment;
  return {
    label,
    value: `${displayValue(total)}${suffix}`,
    base: base > 0 ? displayValue(base) : undefined,
    equipment: equipment > 0 ? `装备 +${displayValue(equipment)}` : undefined,
    other: other > 0 ? `其他 +${displayValue(other)}` : undefined,
  };
}

function createPercentRow(label: string, baseValue: number, bonusKey: string): AttributeRow {
  const equipment = equipmentAffixBonuses.value[bonusKey] ?? 0;
  const set = setBonusTotals.value[bonusKey] ?? 0;
  const total = baseValue + equipment + set;
  return {
    label,
    value: formatPercent(total),
    base: baseValue > 0 ? formatPercent(baseValue) : undefined,
    equipment: equipment > 0 ? `装备 +${formatPercent(equipment)}` : undefined,
    set: set > 0 ? `套装 +${formatPercent(set)}` : undefined,
  };
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSigned(value: number): string {
  if (value > 0) return `+${displayValue(value)}`;
  if (value < 0) return `-${displayValue(Math.abs(value))}`;
  return '0';
}

function formatTime(seconds: number): string {
  if (seconds === 0) return '可突破';
  if (!isFinite(seconds)) return '∞';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

function formatEquipmentStats(entry: { itemStats: { attack: number; defense: number; hp: number } | null }): string {
  if (!entry.itemStats) return '暂无属性';
  const parts = [
    entry.itemStats.attack > 0 ? `攻 ${displayValue(entry.itemStats.attack)}` : '',
    entry.itemStats.defense > 0 ? `防 ${displayValue(entry.itemStats.defense)}` : '',
    entry.itemStats.hp > 0 ? `命 ${displayValue(entry.itemStats.hp)}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' / ') : '词条成长';
}

function formatAffixSummary(item: Equipment): string {
  const affixes = (item.affixes ?? [])
    .filter(affix => !affix.isNegative)
    .slice(0, 2)
    .map(affix => `${BONUS_LABELS[normalizeBonusKey(affix.type)] ?? affix.type} +${formatPercent(affix.value)}`);
  return affixes.length > 0 ? affixes.join(' / ') : '无词条';
}

function getQualityColor(quality: EquipmentQuality): string {
  return QUALITY_COLORS[quality] ?? 'var(--text-secondary)';
}

function handleBreakthrough() {
  emit('breakthrough');
}
</script>

<template>
  <div class="realm-panel character-overview">
    <section class="cultivation-summary overview-panel">
      <div class="summary-main">
        <div>
          <div class="panel-kicker">角色总览</div>
          <h2 class="realm-title">{{ realm.realm }}{{ realm.tier }}阶</h2>
          <div class="realm-meta">
            <span>等级 {{ realm.level }}</span>
            <span>总战力 {{ displayValue(combatPower) }}</span>
          </div>
        </div>
        <button
          class="btn-breakthrough"
          :class="{ 'btn-ready': canBreakthrough }"
          :disabled="!canBreakthrough"
          @click="handleBreakthrough"
        >
          {{ canBreakthrough ? '突破' : '星元不足' }}
        </button>
      </div>

      <div class="star-yuan-section">
        <div class="progress-label">
          <span>星元</span>
          <span>{{ displayValue(realm.starYuan, 1) }} / {{ displayValue(realm.starYuanToNext, 1) }}</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progressPct + '%' }"></div>
          <span class="progress-percent">{{ progressPct.toFixed(1) }}%</span>
        </div>
        <div class="progress-info">
          <span>+{{ displayValue(starYuanRate, 1) }}/秒</span>
          <span>{{ formatTime(etaSeconds) }}</span>
        </div>
      </div>

      <div class="power-strip">
        <div>
          <span>境界</span>
          <strong>{{ displayValue(totalPower.realm) }}</strong>
        </div>
        <div>
          <span>装备</span>
          <strong>{{ displayValue(totalPower.equipment) }}</strong>
        </div>
        <div>
          <span>功法</span>
          <strong>{{ displayValue(totalPower.skills) }}</strong>
        </div>
      </div>
    </section>

    <section class="equipped-loadout overview-panel">
      <div class="section-head">
        <h3>装备负载</h3>
        <span>{{ equippedItems.length }}/6</span>
      </div>
      <div class="loadout-grid">
        <article
          v-for="entry in equippedLoadout"
          :key="entry.slot"
          class="loadout-slot"
          :class="{ empty: !entry.item }"
          :style="entry.item ? { borderColor: getQualityColor(entry.item.quality) } : undefined"
        >
          <div class="slot-mark">{{ entry.mark }}</div>
          <div class="slot-body">
            <div class="slot-topline">
              <span class="slot-label">{{ entry.label }}</span>
              <span v-if="entry.item" class="slot-power">{{ displayValue(entry.power) }}</span>
            </div>
            <template v-if="entry.item">
              <div class="equipment-name" :style="{ color: getQualityColor(entry.item.quality) }">
                {{ entry.item.name }} +{{ entry.item.enhanceLevel }}
              </div>
              <div class="equipment-meta">
                {{ QUALITY_LABELS[entry.item.quality] }} · {{ formatEquipmentStats(entry) }}
              </div>
              <div class="equipment-affix">{{ formatAffixSummary(entry.item) }}</div>
            </template>
            <template v-else>
              <div class="equipment-name muted">未穿戴</div>
              <div class="equipment-meta">可在装备页穿戴或一键最优</div>
            </template>
          </div>
        </article>
      </div>
    </section>

    <section class="attribute-overview overview-panel">
      <div class="section-head">
        <h3>属性总览</h3>
        <span>最终值 / 来源</span>
      </div>

      <div class="attribute-columns">
        <div class="attribute-group">
          <h4>战斗属性</h4>
          <div class="attribute-list">
            <div v-for="row in combatAttributeRows" :key="row.label" class="attribute-row">
              <span class="attr-label">{{ row.label }}</span>
              <strong class="attr-value">{{ row.value }}</strong>
              <span class="attr-sources">
                <template v-if="row.base">境界 {{ row.base }}</template>
                <template v-if="row.equipment"> {{ row.equipment }}</template>
                <template v-if="row.set"> {{ row.set }}</template>
                <template v-if="row.other"> {{ row.other }}</template>
              </span>
            </div>
          </div>
        </div>

        <div class="attribute-group">
          <h4>功能属性</h4>
          <div class="attribute-list compact">
            <div v-for="row in functionalAttributeRows" :key="row.label" class="attribute-row">
              <span class="attr-label">{{ row.label }}</span>
              <strong class="attr-value">{{ row.value }}</strong>
              <span class="attr-sources">
                <template v-if="row.equipment">{{ row.equipment }}</template>
                <template v-if="row.set"> {{ row.set }}</template>
                <template v-if="!row.equipment && !row.set">暂无来源</template>
              </span>
            </div>
          </div>

          <div class="stat-source-breakdown">
            <h4>三围来源</h4>
            <div class="source-table">
              <div class="source-row header">
                <span>来源</span>
                <span>攻</span>
                <span>防</span>
                <span>命</span>
              </div>
              <div v-for="row in sourceBreakdownRows" :key="row.label" class="source-row">
                <span>{{ row.label }}</span>
                <span>{{ row.attack }}</span>
                <span>{{ row.defense }}</span>
                <span>{{ row.hp }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.realm-panel {
  width: min(1180px, 100%);
  margin: 0 auto;
  padding: 18px;
  display: grid;
  grid-template-columns: minmax(280px, 0.95fr) minmax(420px, 1.45fr);
  gap: 14px;
}

.overview-panel {
  background: linear-gradient(180deg, rgba(30, 42, 74, 0.96), rgba(22, 33, 62, 0.96));
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  min-width: 0;
}

.cultivation-summary {
  padding: 16px;
}

.summary-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.panel-kicker {
  font-size: 12px;
  color: var(--accent-gold);
  margin-bottom: 4px;
}

.realm-title {
  margin: 0;
  font-size: 26px;
  line-height: 1.15;
  color: var(--text-primary);
}

.realm-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.btn-breakthrough {
  min-width: 96px;
  padding: 9px 14px;
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-md);
  background: var(--bg-card-alt);
  color: var(--text-secondary);
  font-weight: 700;
  white-space: nowrap;
}

.btn-breakthrough.btn-ready {
  border-color: var(--accent-gold);
  background: var(--color-accent);
  color: var(--text-inverse);
}

.star-yuan-section {
  margin-bottom: 14px;
}

.progress-label,
.progress-info {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--text-secondary);
}

.progress-label {
  color: var(--text-primary);
  margin-bottom: 7px;
}

.progress-bar {
  position: relative;
  height: 18px;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--bg-deep);
  border: 1px solid var(--border-default);
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-primary), var(--accent-cyan));
  transition: width 0.3s ease;
}

.progress-percent {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-primary);
  font-size: 11px;
  line-height: 1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

.progress-info {
  margin-top: 6px;
}

.power-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.power-strip div {
  min-width: 0;
  padding: 8px;
  border-radius: var(--radius-md);
  background: rgba(15, 15, 35, 0.48);
  border: 1px solid var(--border-default);
}

.power-strip span {
  display: block;
  font-size: 11px;
  color: var(--text-secondary);
}

.power-strip strong {
  display: block;
  margin-top: 2px;
  color: var(--accent-gold);
  font-size: 14px;
  overflow-wrap: anywhere;
}

.equipped-loadout,
.attribute-overview {
  padding: 14px;
}

.equipped-loadout {
  grid-column: 1;
}

.attribute-overview {
  grid-column: 2;
  grid-row: 1 / span 2;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.section-head h3 {
  margin: 0;
  font-size: 16px;
  color: var(--text-primary);
}

.section-head span {
  font-size: 12px;
  color: var(--text-secondary);
}

.loadout-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.loadout-slot {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 9px;
  padding: 10px;
  min-height: 118px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  background: rgba(15, 15, 35, 0.44);
}

.loadout-slot.empty {
  border-style: dashed;
  opacity: 0.82;
}

.slot-mark {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background: var(--bg-primary-soft);
  color: var(--accent-primary);
  font-weight: 800;
}

.slot-body {
  min-width: 0;
}

.slot-topline,
.source-row {
  display: grid;
  gap: 8px;
  align-items: center;
}

.slot-topline {
  grid-template-columns: minmax(0, 1fr) auto;
  margin-bottom: 4px;
}

.slot-label,
.slot-power {
  font-size: 11px;
  color: var(--text-secondary);
}

.equipment-name {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.equipment-name.muted {
  color: var(--text-secondary);
}

.equipment-meta,
.equipment-affix {
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.35;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.equipment-affix {
  color: var(--accent-cyan);
}

.attribute-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(260px, 0.9fr);
  gap: 12px;
}

.attribute-group h4,
.stat-source-breakdown h4 {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--accent-gold);
}

.attribute-list {
  display: grid;
  gap: 7px;
}

.attribute-row {
  display: grid;
  grid-template-columns: 72px minmax(78px, 0.7fr) minmax(120px, 1fr);
  gap: 8px;
  align-items: center;
  min-height: 42px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: rgba(15, 15, 35, 0.44);
  border: 1px solid var(--border-default);
}

.attribute-list.compact .attribute-row {
  grid-template-columns: 72px minmax(70px, 0.7fr) minmax(100px, 1fr);
}

.attr-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.attr-value {
  font-size: 15px;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.attr-sources {
  min-width: 0;
  font-size: 11px;
  color: var(--accent-cyan);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.stat-source-breakdown {
  margin-top: 14px;
}

.source-table {
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.source-row {
  grid-template-columns: minmax(86px, 1fr) repeat(3, minmax(54px, 0.7fr));
  padding: 8px 10px;
  background: rgba(15, 15, 35, 0.38);
  border-top: 1px solid var(--border-default);
  font-size: 12px;
  color: var(--text-secondary);
}

.source-row:first-child {
  border-top: none;
}

.source-row.header {
  color: var(--text-primary);
  background: rgba(74, 144, 226, 0.12);
  font-weight: 700;
}

@media (max-width: 1120px) {
  .realm-panel {
    grid-template-columns: 1fr;
  }

  .equipped-loadout,
  .attribute-overview {
    grid-column: 1;
  }

  .attribute-overview {
    grid-row: auto;
  }
}

@media (max-width: 760px) {
  .realm-panel {
    padding: 12px;
    gap: 12px;
  }

  .summary-main,
  .section-head {
    align-items: stretch;
  }

  .summary-main {
    flex-direction: column;
  }

  .btn-breakthrough {
    width: 100%;
  }

  .loadout-grid,
  .attribute-columns {
    grid-template-columns: 1fr;
  }

  .attribute-row,
  .attribute-list.compact .attribute-row {
    grid-template-columns: minmax(70px, 0.8fr) minmax(82px, 1fr);
  }

  .attr-sources {
    grid-column: 1 / -1;
  }

  .source-row {
    grid-template-columns: minmax(82px, 1fr) repeat(3, minmax(48px, 0.7fr));
  }
}
</style>

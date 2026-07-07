<template>
  <div class="defense-panel">
    <h3>旧防御设施</h3>

    <div class="compat-notice">
      旧多设施防御仅用于旧档兼容展示；正式入侵防御请在星球地图建造统一防御塔。
    </div>

    <div class="facility-list">
      <div v-for="config in configs" :key="config.id" class="facility-card">
        <div class="facility-header">
          <span class="facility-name">{{ config.name }}</span>
          <span class="facility-count">旧档数量 {{ getCount(config.id) }}/{{ config.maxCount }}</span>
        </div>
        <div class="facility-desc">{{ config.description }}</div>
        <div class="facility-stats">
          <span v-if="config.baseAttack > 0" class="stat">旧攻击 {{ config.baseAttack }}</span>
          <span v-if="config.baseRange > 0" class="stat">旧射程 {{ config.baseRange }}</span>
          <span class="stat">旧耐久 {{ config.baseDurability }}</span>
        </div>
        <div class="legacy-cost">
          旧建造消耗：
          <span v-for="(amount, matId) in config.baseCost" :key="matId">
            {{ matId }} ×{{ amount }}
          </span>
        </div>
      </div>
    </div>

    <div v-if="facilities.length > 0" class="placed-section">
      <h4>旧档设施快照</h4>
      <div class="placed-list">
        <div v-for="f in facilities" :key="f.id" class="placed-item">
          <span class="placed-name">{{ getFacilityName(f.type) }}</span>
          <span class="placed-level">Lv.{{ f.level }}</span>
          <div class="durability-bar">
            <div class="durability-fill" :style="{ width: getDurabilityPercent(f) + '%' }"></div>
          </div>
          <span class="durability-text">{{ f.durability }}/{{ f.maxDurability }}</span>
          <span class="readonly-tag">只读</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface FacilityConfig {
  id: string;
  name: string;
  description: string;
  maxCount: number;
  baseAttack: number;
  baseRange: number;
  baseDurability: number;
  baseCost: Record<string, number>;
}

interface FacilityInstance {
  id: string;
  type: string;
  level: number;
  durability: number;
  maxDurability: number;
}

const props = defineProps<{
  configs: FacilityConfig[];
  facilities: FacilityInstance[];
}>();

function getCount(type: string): number {
  return props.facilities.filter(f => f.type === type).length;
}

function getDurabilityPercent(facility: FacilityInstance): number {
  if (facility.maxDurability <= 0) return 0;
  return Math.max(0, Math.min(100, (facility.durability / facility.maxDurability) * 100));
}

function getFacilityName(type: string): string {
  const names: Record<string, string> = {
    arrow_tower: '箭塔',
    flame_tower: '火焰塔',
    ice_tower: '冰冻塔',
    thunder_tower: '雷电塔',
    shield_generator: '护盾发生器',
    wall: '围墙',
    trap: '陷阱',
  };
  return names[type] ?? type;
}
</script>

<style scoped>
.defense-panel {
  padding: 12px;
}

.compat-notice {
  margin-bottom: 12px;
  padding: 8px 10px;
  border: 1px solid var(--border-gold);
  border-radius: 6px;
  background: var(--bg-warning-deep);
  color: var(--color-gold);
  font-size: 12px;
  line-height: 1.5;
}

.facility-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.facility-card {
  padding: 10px;
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
}

.facility-header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}

.facility-name {
  font-weight: bold;
  color: var(--text-highlight);
}

.facility-count {
  color: var(--text-dimmer);
  font-size: 12px;
  white-space: nowrap;
}

.facility-desc {
  color: var(--text-dim);
  font-size: 11px;
  margin: 4px 0;
}

.facility-stats,
.legacy-cost {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0;
}

.stat {
  font-size: 11px;
  color: var(--color-success-light);
}

.legacy-cost {
  font-size: 11px;
  color: var(--text-dim);
}

.placed-section {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.placed-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.placed-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  background: var(--bg-success);
  border-radius: 4px;
}

.placed-name {
  font-weight: bold;
  color: var(--text-highlight);
  font-size: 12px;
  min-width: 60px;
}

.placed-level {
  color: var(--color-gold);
  font-size: 11px;
  min-width: 30px;
}

.durability-bar {
  flex: 1;
  height: 6px;
  background: var(--border-subtle);
  border-radius: 3px;
  overflow: hidden;
}

.durability-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--quality-mythic), var(--color-success-light));
  transition: width 0.3s;
}

.durability-text {
  font-size: 10px;
  color: var(--text-dimmer);
  min-width: 50px;
  text-align: right;
}

.readonly-tag {
  padding: 1px 6px;
  border-radius: 3px;
  background: var(--bg-card);
  color: var(--text-dim);
  font-size: 10px;
}
</style>

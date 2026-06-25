<template>
  <div class="defense-panel">
    <h3>防御设施</h3>

    <!-- 设施列表 -->
    <div class="facility-list">
      <div v-for="config in configs" :key="config.id" class="facility-card">
        <div class="facility-header">
          <span class="facility-name">{{ config.name }}</span>
          <span class="facility-count">{{ getCount(config.id) }}/{{ config.maxCount }}</span>
        </div>
        <div class="facility-desc">{{ config.description }}</div>
        <div class="facility-stats">
          <span v-if="config.baseAttack > 0" class="stat">攻击: {{ config.baseAttack }}</span>
          <span v-if="config.baseRange > 0" class="stat">射程: {{ config.baseRange }}</span>
          <span class="stat">耐久: {{ config.baseDurability }}</span>
        </div>
        <div class="facility-cost">
          <span v-for="(amount, matId) in config.baseCost" :key="matId" class="cost-item">
            {{ getItemName(matId) }}: {{ amount }}
          </span>
        </div>
        <button
          class="btn btn-place"
          :disabled="getCount(config.id) >= config.maxCount || !canAfford(config)"
          @click="$emit('place', config.id)"
        >
          放置
        </button>
      </div>
    </div>

    <!-- 已放置设施 -->
    <div v-if="facilities.length > 0" class="placed-section">
      <h4>已放置设施</h4>
      <div class="placed-list">
        <div v-for="f in facilities" :key="f.id" class="placed-item">
          <span class="placed-name">{{ getFacilityName(f.type) }}</span>
          <span class="placed-level">Lv.{{ f.level }}</span>
          <div class="durability-bar">
            <div class="durability-fill" :style="{ width: (f.durability / f.maxDurability * 100) + '%' }"></div>
          </div>
          <span class="durability-text">{{ f.durability }}/{{ f.maxDurability }}</span>
          <button
            v-if="f.level < 5"
            class="btn btn-upgrade"
            :disabled="!canUpgrade(f)"
            @click="$emit('upgrade', f.id)"
          >
            升级
          </button>
          <button
            v-if="f.durability < f.maxDurability"
            class="btn btn-repair"
            @click="$emit('repair', f.id)"
          >
            修复
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getItemName } from '../utils/names';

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
  inventory: Record<string, { quantity: number }>;
  starCoins: number;
}>();

defineEmits<{
  place: [type: string];
  upgrade: [facilityId: string];
  repair: [facilityId: string];
}>();

function getCount(type: string): number {
  return props.facilities.filter(f => f.type === type).length;
}

function canAfford(config: FacilityConfig): boolean {
  for (const [matId, amount] of Object.entries(config.baseCost)) {
    if ((props.inventory[matId]?.quantity ?? 0) < amount) return false;
  }
  return true;
}

function canUpgrade(facility: FacilityInstance): boolean {
  const cost = Math.floor(1000 * Math.pow(1.5, facility.level));
  return props.starCoins >= cost;
}

function getFacilityName(type: string): string {
  const names: Record<string, string> = {
    arrow_tower: '箭塔', flame_tower: '火焰塔', ice_tower: '冰冻塔',
    thunder_tower: '雷电塔', shield_generator: '护盾发生器', wall: '围墙', trap: '陷阱',
  };
  return names[type] ?? type;
}
</script>

<style scoped>
.defense-panel {
  padding: 12px;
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
  align-items: center;
}

.facility-name {
  font-weight: bold;
  color: var(--text-highlight);
}

.facility-count {
  color: var(--text-dimmer);
  font-size: 12px;
}

.facility-desc {
  color: var(--text-dim);
  font-size: 11px;
  margin: 4px 0;
}

.facility-stats {
  display: flex;
  gap: 8px;
  margin: 4px 0;
}

.stat {
  font-size: 11px;
  color: var(--color-success-light);
}

.facility-cost {
  display: flex;
  gap: 6px;
  margin: 4px 0;
}

.cost-item {
  font-size: 11px;
  color: var(--text-dim);
}

.btn {
  padding: 4px 12px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.btn-place {
  background: var(--bg-success-stronger);
  color: var(--color-success-light);
}

.btn-upgrade {
  background: var(--border-alt);
  color: var(--color-mana);
}

.btn-repair {
  background: var(--bg-warning-strong);
  color: var(--color-purity);
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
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
</style>

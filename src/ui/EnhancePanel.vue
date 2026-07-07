<script setup lang="ts">
import { computed } from 'vue';
import type { Equipment, PlayerState } from '../core/GameState';
import type { EnhanceSystem } from '../systems/EnhanceSystem';
import type { EquipmentSystem } from '../systems/EquipmentSystem';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  enhanceSystem: EnhanceSystem;
  equipmentSystem: EquipmentSystem;
}>();

const emit = defineEmits<{
  enhance: [equipmentId: string];
}>();

const maxLevel = computed(() => props.enhanceSystem.getMaxEnhanceLevel());

const equippedForEnhance = computed(() => Object.values(props.state.equippedGear)
  .flatMap(id => {
    if (!id) return [];
    const equipment = props.state.allEquipment[id];
    return equipment ? [equipment as Equipment] : [];
  })
  .map(equipment => {
    const eq = equipment;
    const info = props.enhanceSystem.getEnhanceInfo(eq.id);
    const stats = props.equipmentSystem.getEquipmentStats(eq.id);
    return {
      equipment: eq,
      info,
      stats,
      isMax: eq.enhanceLevel >= maxLevel.value,
    };
  }));
</script>

<template>
  <div class="enhance-panel">
    <header class="enhance-header">
      <h3>装备强化</h3>
      <p>完整的背包选择、对比和强化操作已合并到装备页；这里保留已穿戴装备的快捷强化。</p>
    </header>

    <div class="enhance-list">
      <article v-for="item in equippedForEnhance" :key="item.equipment.id" class="enhance-item">
        <div class="equip-info">
          <strong>{{ item.equipment.name }}<span v-if="item.equipment.enhanceLevel > 0">+{{ item.equipment.enhanceLevel }}</span></strong>
          <span>{{ item.isMax ? '已满级' : '+' + item.equipment.enhanceLevel }}</span>
        </div>
        <div class="equip-stats">
          <span v-if="item.stats?.attack">攻 {{ displayValue(item.stats.attack) }}</span>
          <span v-if="item.stats?.defense">防 {{ displayValue(item.stats.defense) }}</span>
          <span v-if="item.stats?.hp">命 {{ displayValue(item.stats.hp) }}</span>
        </div>
        <div v-if="item.info" class="enhance-details">
          <span>成功率 {{ Math.round(item.info.successRate * 1000) / 10 }}%</span>
          <span>消耗 {{ displayValue(item.info.cost.stones) }}强化石 + {{ displayValue(item.info.cost.starCoins) }}星币</span>
          <span v-if="item.info.failurePenalty > 0">失败降{{ item.info.failurePenalty }}级</span>
        </div>
        <button
          class="btn btn-primary"
          :disabled="!item.info?.canEnhance || item.isMax"
          @click="emit('enhance', item.equipment.id)"
        >
          {{ item.isMax ? '已满级' : '强化' }}
        </button>
      </article>

      <div v-if="equippedForEnhance.length === 0" class="empty-state">
        请先在装备页穿戴或选择装备。
      </div>
    </div>
  </div>
</template>

<style scoped>
.enhance-panel {
  max-width: 760px;
  margin: 0 auto;
  padding: 16px;
}

.enhance-header {
  margin-bottom: 14px;
}

.enhance-header h3 {
  margin: 0 0 4px;
  color: var(--text-light);
  font-size: 18px;
}

.enhance-header p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 13px;
}

.enhance-list {
  display: grid;
  gap: 10px;
}

.enhance-item {
  display: grid;
  gap: 8px;
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.equip-info,
.equip-stats,
.enhance-details {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.equip-info {
  justify-content: space-between;
  color: var(--text-light);
}

.equip-stats span,
.enhance-details span {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--bg-header);
  color: var(--text-secondary);
  font-size: 12px;
}

.empty-state {
  padding: 18px;
  text-align: center;
  color: var(--text-secondary);
  border: 1px dashed var(--border-default);
  border-radius: 8px;
}
</style>

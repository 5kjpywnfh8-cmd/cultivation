<script setup lang="ts">
/**
 * 副本 UI 面板
 *
 * 显示副本列表、挑战按钮、奖励预览。
 * 设计参考：06-战斗与Boss系统.md
 */
import { computed } from 'vue';
import type { PlayerState, DungeonId } from '../core/GameState';
import type { DungeonSystem } from '../systems/DungeonSystem';
import type { EquipmentSystem } from '../systems/EquipmentSystem';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  dungeonSystem: DungeonSystem;
  equipmentSystem: EquipmentSystem;
}>();

const emit = defineEmits<{
  challenge: [dungeonId: DungeonId];
}>();

const dungeonList = computed(() => props.dungeonSystem.getDungeonList());
const currentPower = computed(() => props.equipmentSystem.getTotalPower().total);

function handleChallenge(dungeonId: DungeonId) {
  emit('challenge', dungeonId);
}

function getDungeonIcon(id: DungeonId): string {
  const icons: Record<DungeonId, string> = {
    stardustMine: '⛏',
    herbGarden: '🌿',
    netherTrial: '👻',
    thunderRealm: '⚡',
    chaosVision: '🌀',
    abyssRift: '🕳',
    tribulation: '🌩',
    ancientTrial: '🏛',
  };
  return icons[id] ?? '🏰';
}
</script>

<template>
  <div class="panel dungeon-panel">
    <h2>🏰 副本</h2>

    <div class="dungeon-list">
      <div
        v-for="dungeon in dungeonList"
        :key="dungeon.id"
        class="dungeon-item"
        :class="{ locked: !dungeon.available, reserved: dungeon.reserved }"
      >
        <div class="dungeon-icon">{{ getDungeonIcon(dungeon.id) }}</div>
        <div class="dungeon-info">
          <div class="dungeon-name">{{ dungeon.name }}</div>
          <div class="dungeon-chances">
            <template v-if="dungeon.reserved">未开放：{{ dungeon.unavailableReason }}</template>
            <template v-else>次数：{{ dungeon.used }} / {{ dungeon.max }}</template>
          </div>
          <div class="dungeon-power">
            当前战力 {{ displayValue(currentPower) }} / 推荐战力 {{ displayValue(dungeon.recommendedPower) }}
          </div>
        </div>
        <button
          class="btn btn-challenge"
          :disabled="!dungeon.available"
          @click="handleChallenge(dungeon.id)"
        >
          {{ dungeon.available ? '挑战' : (dungeon.reserved ? '开发预留' : '不可用') }}
        </button>
      </div>
    </div>

    <div v-if="dungeonList.length === 0" class="empty-state">
      暂无可用副本
    </div>
  </div>
</template>

<style scoped>
.dungeon-panel {
  padding: 16px;
}

.dungeon-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dungeon-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  transition: border-color 0.2s;
}

.dungeon-item:hover:not(.locked) {
  border-color: var(--btn-primary-hover);
}

.dungeon-item.locked {
  opacity: 0.5;
}

.dungeon-item.reserved {
  opacity: 0.72;
  border-style: dashed;
}

.dungeon-icon {
  font-size: 32px;
  min-width: 48px;
  text-align: center;
}

.dungeon-info {
  flex: 1;
}

.dungeon-name {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 4px;
}

.dungeon-chances {
  font-size: 13px;
  color: var(--text-dimmer);
}

.dungeon-power {
  margin-top: 4px;
  font-size: 12px;
  color: var(--accent-cyan);
}

.btn-challenge {
  padding: 8px 16px;
  background: var(--btn-primary);
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-challenge:hover:not(:disabled) {
  background: var(--btn-primary-hover);
}

.btn-challenge:disabled {
  background: var(--border-subtle);
  color: var(--text-dimmest);
  cursor: not-allowed;
}

.empty-state {
  text-align: center;
  color: var(--text-dimmest);
  padding: 40px 0;
}
</style>

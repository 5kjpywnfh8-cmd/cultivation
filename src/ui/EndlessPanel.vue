<template>
  <div class="endless-panel">
    <h3>无尽模式</h3>

    <!-- 解锁检查 -->
    <div v-if="!status.unlocked" class="locked-state">
      <p>通关五周目后解锁无尽模式</p>
    </div>

    <template v-else>
      <!-- 当前状态 -->
      <div class="endless-status">
        <div class="status-item">
          <span class="label">当前层数</span>
          <span class="value">{{ status.currentFloor }}</span>
        </div>
        <div class="status-item">
          <span class="label">历史最高</span>
          <span class="value">{{ status.highestFloor }}</span>
        </div>
        <div class="status-item">
          <span class="label">无尽积分</span>
          <span class="value">{{ status.score }}</span>
        </div>
      </div>

      <!-- 下一层信息 -->
      <div class="next-floor">
        <h4>第 {{ status.currentFloor + 1 }} 层 {{ status.nextFloorIsBoss ? '👑 Boss' : '' }}</h4>
        <div class="monster-stats">
          <span>生命: {{ formatNumber(status.nextFloorMonster.hp) }}</span>
          <span>攻击: {{ formatNumber(status.nextFloorMonster.attack) }}</span>
          <span>防御: {{ formatNumber(status.nextFloorMonster.defense) }}</span>
        </div>
        <button
          class="btn btn-challenge"
          @click="$emit('challenge')"
        >
          挑战
        </button>
      </div>

      <!-- 奖励预览 -->
      <div class="reward-preview">
        <h4>通关奖励</h4>
        <div v-if="status.nextFloorIsBoss" class="boss-rewards">
          <span>积分 +{{ status.currentFloor + 1 }}</span>
          <span>灵石 +{{ Math.floor((status.currentFloor + 1) / 10) }}</span>
          <span>突破石/进化石/词条石</span>
        </div>
        <div v-else class="floor-rewards">
          <span>积分 +1</span>
          <span>星币 +{{ formatNumber((status.currentFloor + 1) * 10000) }}</span>
          <span>强化石 +{{ (status.currentFloor + 1) * 2 }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  status: {
    unlocked: boolean;
    currentFloor: number;
    highestFloor: number;
    score: number;
    nextFloorMonster: { hp: number; attack: number; defense: number };
    nextFloorIsBoss: boolean;
  };
}>();

defineEmits<{
  challenge: [];
}>();

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}
</script>

<style scoped>
.endless-panel {
  padding: 12px;
}

.locked-state {
  text-align: center;
  color: var(--text-dimmer);
  padding: 40px;
}

.endless-status {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
}

.status-item {
  flex: 1;
  text-align: center;
  padding: 10px;
  background: var(--bg-body);
  border-radius: 8px;
}

.status-item .label {
  display: block;
  font-size: 11px;
  color: var(--text-dimmer);
  margin-bottom: 4px;
}

.status-item .value {
  font-size: 18px;
  font-weight: bold;
  color: var(--color-gold);
}

.next-floor {
  padding: 12px;
  background: var(--bg-success);
  border: 1px solid var(--border-success);
  border-radius: 8px;
  margin-bottom: 12px;
}

.next-floor h4 {
  margin: 0 0 8px;
  color: var(--color-success-light);
}

.monster-stats {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: var(--text-dim);
  margin-bottom: 10px;
}

.btn-challenge {
  width: 100%;
  padding: 10px;
  background: var(--bg-success-accent);
  color: #fff;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  font-weight: bold;
}

.btn-challenge:hover {
  background: var(--bg-success-accent-hover);
}

.reward-preview {
  padding: 10px;
  background: var(--bg-warning);
  border-radius: 6px;
}

.reward-preview h4 {
  margin: 0 0 6px;
  color: var(--color-gold);
  font-size: 13px;
}

.boss-rewards, .floor-rewards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--text-dim);
}
</style>

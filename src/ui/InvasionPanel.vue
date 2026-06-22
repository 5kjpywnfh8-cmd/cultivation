<template>
  <div class="invasion-panel">
    <h3>入侵防御</h3>

    <!-- 入侵状态 -->
    <div class="invasion-status">
      <div v-if="status.active" class="status-active">
        <span class="status-badge danger">入侵中</span>
        <span class="planet-name">{{ getPlanetName(status.planetId) }}</span>
        <span class="type-badge" :class="status.type">{{ getTypeName(status.type) }}</span>
      </div>
      <div v-else class="status-idle">
        <span class="status-badge safe">安全</span>
        <span class="next-invasion">下次入侵：{{ formatTime(status.nextInvasionIn) }}</span>
      </div>
    </div>

    <!-- 入侵战斗 -->
    <div v-if="status.active" class="invasion-combat">
      <div class="monster-info">
        <span>怪物数量：{{ status.monsterCount }}</span>
        <div class="hp-bar">
          <div class="hp-fill" :style="{ width: (status.monsterHpPercent * 100) + '%' }"></div>
        </div>
      </div>
    </div>

    <!-- 连续防御奖励 -->
    <div class="streak-info">
      <h4>连续防御奖励</h4>
      <div class="streak-bonuses">
        <span :class="{ active: streak >= 5 }">5波 ×1.2</span>
        <span :class="{ active: streak >= 10 }">10波 ×1.5</span>
        <span :class="{ active: streak >= 20 }">20波 ×2.0</span>
        <span :class="{ active: streak >= 50 }">50波 ×3.0</span>
      </div>
    </div>

    <!-- 管理员按钮 -->
    <div v-if="isAdmin" class="admin-actions">
      <button class="btn btn-admin" @click="$emit('forceInvasion')">强制入侵</button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  status: {
    active: boolean;
    planetId: string | null;
    type: string | null;
    monsterCount: number;
    monsterHpPercent: number;
    nextInvasionIn: number;
  };
  streak: number;
  isAdmin: boolean;
}>();

defineEmits<{
  forceInvasion: [];
}>();

function getPlanetName(planetId: string | null): string {
  const names: Record<string, string> = {
    origin: '起源星', xuantie: '玄铁星', lingzhi: '灵植星',
    youming: '幽冥星', tianjing: '天晶星', huoshan: '火山星',
    bingfeng: '冰封星', hundun: '混沌星', fukong: '浮空星', shenyuan: '深渊星',
  };
  return planetId ? names[planetId] ?? planetId : '';
}

function getTypeName(type: string | null): string {
  const names: Record<string, string> = { normal: '普通', elite: '精英', boss: 'Boss' };
  return type ? names[type] ?? type : '';
}

function formatTime(seconds: number): string {
  if (seconds <= 0) return '即将开始';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}分${s}秒`;
}
</script>

<style scoped>
.invasion-panel {
  padding: 12px;
}

.invasion-status {
  margin-bottom: 12px;
}

.status-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: bold;
}

.status-badge.safe { background: #2a5a2a; color: #80ff80; }
.status-badge.danger { background: #5a2a2a; color: #ff8080; }

.type-badge {
  margin-left: 8px;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 11px;
}

.type-badge.normal { background: #333; color: #aaa; }
.type-badge.elite { background: #4a3a00; color: #ffcc00; }
.type-badge.boss { background: #5a0000; color: #ff4444; }

.hp-bar {
  height: 8px;
  background: #333;
  border-radius: 4px;
  margin-top: 4px;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  background: linear-gradient(90deg, #ff4444, #ff8888);
  transition: width 0.3s;
}

.streak-bonuses {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.streak-bonuses span {
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 11px;
  background: #222;
  color: #666;
}

.streak-bonuses span.active {
  background: #2a4a2a;
  color: #80ff80;
}

.admin-actions {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #333;
}

.btn-admin {
  background: #5a3a00;
  color: #ffcc00;
  border: 1px solid #8a6a00;
  padding: 4px 12px;
  border-radius: 4px;
  cursor: pointer;
}
</style>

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
        <div class="map-defense-summary">
          <span>地图防御：{{ status.usesMapDefense ? '已接入' : '未接入' }}</span>
          <span>可入侵星球：{{ status.eligiblePlanetCount }}</span>
          <span>新手保护：{{ status.protectedPlanetIds.map(getPlanetName).join('、') }}</span>
        </div>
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
      <div class="map-defense-info">
        <span v-if="status.source">巢穴：({{ status.source.x }}, {{ status.source.y }})</span>
        <span>防御塔：{{ status.defenseTowerCount }}</span>
        <span>建筑：{{ status.livingBuildingCount }}</span>
        <span v-if="status.target">目标：{{ status.target.name }} ({{ status.target.x }}, {{ status.target.y }})</span>
        <span>塔伤：{{ Math.round(status.towerDamage) }}/秒</span>
        <span>建筑受损：{{ Math.round(status.buildingDamage) }}/秒</span>
      </div>
      <div class="building-hp-bar">
        <span>建筑血线</span>
        <div class="hp-bar">
          <div class="building-hp-fill" :style="{ width: (status.buildingHpPercent * 100) + '%' }"></div>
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
    source: { x: number; y: number } | null;
    target: { x: number; y: number; type: string; name: string } | null;
    defenseTowerCount: number;
    livingBuildingCount: number;
    towerDamage: number;
    buildingDamage: number;
    buildingHpPercent: number;
    eligiblePlanetCount: number;
    protectedPlanetIds: string[];
    usesMapDefense: boolean;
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
    shenyu: '神域星', xuming: '虚明星',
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

.status-badge.safe { background: var(--bg-success-strong); color: var(--color-success-light); }
.status-badge.danger { background: var(--bg-danger-stronger); color: var(--color-danger-light); }

.map-defense-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.map-defense-summary span {
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--bg-card);
}

.type-badge {
  margin-left: 8px;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 11px;
}

.type-badge.normal { background: var(--border-subtle); color: var(--text-dim); }
.type-badge.elite { background: var(--bg-gold); color: var(--color-gold); }
.type-badge.boss { background: var(--bg-danger-deep); color: var(--quality-mythic); }

.hp-bar {
  height: 8px;
  background: var(--border-subtle);
  border-radius: 4px;
  margin-top: 4px;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--quality-mythic), var(--color-danger-light));
  transition: width 0.3s;
}

.map-defense-info {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.map-defense-info span {
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--bg-card);
}

.building-hp-bar {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.building-hp-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-primary), var(--color-success-light));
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
  background: var(--bg-card);
  color: var(--text-dimmest);
}

.streak-bonuses span.active {
  background: var(--bg-success-strong);
  color: var(--color-success-light);
}

.admin-actions {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.btn-admin {
  background: var(--bg-warning-deep);
  color: var(--color-gold);
  border: 1px solid var(--border-gold);
  padding: 4px 12px;
  border-radius: 4px;
  cursor: pointer;
}
</style>

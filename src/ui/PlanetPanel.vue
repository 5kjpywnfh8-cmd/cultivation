<script setup lang="ts">
/**
 * 星球 UI 面板
 *
 * 显示当前星球资源列表、储量百分比、采集按钮、自动采集状态、切换星球入口。
 * 设计参考：02-星球与资源系统.md
 */
import { computed } from 'vue';
import type { PlayerState, PlanetId } from '../core/GameState';
import type { PlanetSystem } from '../systems/PlanetSystem';
import type { ResourceSystem } from '../systems/ResourceSystem';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  planetSystem: PlanetSystem;
  resourceSystem: ResourceSystem;
}>();

const emit = defineEmits<{
  gather: [resourceId: string];
  switchPlanet: [planetId: PlanetId];
  toggleAutoCollect: [];
  navigate: [route: string];
}>();

const currentPlanetId = computed(() => props.planetSystem.getCurrentPlanet());
const currentPlanet = computed(() => props.state.planets[currentPlanetId.value]);

const resources = computed(() =>
  props.resourceSystem.getPlanetResources(currentPlanetId.value)
);

const unlockedPlanets = computed(() =>
  props.planetSystem.getUnlockedPlanets()
);

const weatherLabel = computed(() => {
  const w = currentPlanet.value.currentWeather;
  switch (w) {
    case 'rain': return '🌧 小雨（采集+20%）';
    case 'thunderstorm': return '⛈ 雷暴（采集+50%）';
    case 'spatialRift': return '🌀 空间裂缝（采集+100%）';
    default: return '☀ 晴朗';
  }
});

const weatherClass = computed(() => {
  const w = currentPlanet.value.currentWeather;
  if (w === 'normal') return '';
  return 'weather-active';
});

function handleGather(resourceId: string) {
  emit('gather', resourceId);
}

function handleSwitchPlanet(planetId: PlanetId) {
  emit('switchPlanet', planetId);
}

function handleToggleAutoCollect() {
  emit('toggleAutoCollect');
}

function getPlanetName(planetId: PlanetId): string {
  return props.state.planets[planetId]?.name ?? planetId;
}
</script>

<template>
  <div class="planet-panel">
    <!-- 星球选择 -->
    <div class="planet-selector">
      <button
        v-for="pid in unlockedPlanets"
        :key="pid"
        class="planet-tab"
        :class="{ active: pid === currentPlanetId }"
        @click="handleSwitchPlanet(pid)"
      >
        {{ getPlanetName(pid) }}
      </button>
    </div>

    <!-- 星球信息 -->
    <div class="planet-info">
      <h2>{{ currentPlanet.name }}</h2>
      <div class="weather" :class="weatherClass">{{ weatherLabel }}</div>
      <div class="auto-collect">
        <label>
          <input
            type="checkbox"
            :checked="currentPlanet.autoCollect"
            @change="handleToggleAutoCollect"
          />
          自动采集
        </label>
      </div>
    </div>

    <!-- 资源列表 -->
    <div class="resource-list">
      <div
        v-for="res in resources"
        :key="res.id"
        class="resource-item"
      >
        <div class="resource-header">
          <span class="resource-name">{{ res.name }}</span>
          <span class="resource-type" :class="res.type">
            {{ res.type === 'basic' ? '基础' : '稀有' }}
          </span>
        </div>

        <!-- 储量条 -->
        <div class="reserve-bar">
          <div
            class="reserve-fill"
            :style="{ width: res.reservePct + '%' }"
            :class="{ depleted: res.reservePct <= 0 }"
          ></div>
        </div>
        <div class="reserve-info">
          <span>{{ displayValue(res.reserve) }} / {{ displayValue(res.maxReserve) }}</span>
          <span>{{ res.reservePct.toFixed(1) }}%</span>
        </div>

        <!-- 采集按钮 -->
        <div class="resource-actions">
          <button
            class="btn btn-gather"
            :disabled="res.reserve <= 0"
            @click="handleGather(res.id)"
          >
            采集 ({{ displayValue(res.gatherRate) }}/次)
          </button>
          <span class="auto-rate" v-if="currentPlanet.autoCollect">
            自动 {{ displayValue(res.autoRate) }}/秒
          </span>
        </div>
      </div>

      <div v-if="resources.length === 0" class="empty-state">
        该星球暂无可采集资源
      </div>
    </div>

    <!-- Boss入口 -->
    <div class="boss-entry">
      <button class="btn btn-boss" @click="emit('navigate', 'combat')">
        ⚔ 前往战斗（Boss挑战）
      </button>
    </div>
  </div>
</template>

<style scoped>
.planet-panel {
  padding: 16px;
  max-width: 700px;
  margin: 0 auto;
}

.planet-selector {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  overflow-x: auto;
  padding-bottom: 8px;
}

.planet-tab {
  padding: 8px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  font-size: 14px;
}

.planet-tab.active {
  background: var(--accent-cyan);
  color: var(--bg-body);
  font-weight: bold;
}

.planet-info {
  margin-bottom: 16px;
}

.planet-info h2 {
  font-size: 20px;
  color: var(--text-light);
  margin-bottom: 8px;
}

.weather {
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.weather-active {
  color: var(--color-warning);
}

.auto-collect {
  font-size: 14px;
  color: var(--text-light);
}

.auto-collect input {
  margin-right: 6px;
}

.resource-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.resource-item {
  background: var(--bg-card);
  padding: 14px;
  border-radius: 8px;
}

.resource-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.resource-name {
  font-size: 16px;
  color: var(--text-light);
  font-weight: bold;
}

.resource-type {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
}

.resource-type.basic {
  background: var(--bg-success-strong);
  color: var(--color-success);
}

.resource-type.rare {
  background: var(--bg-info);
  color: var(--quality-epic);
}

.reserve-bar {
  height: 8px;
  background: var(--border-default);
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 4px;
}

.reserve-fill {
  height: 100%;
  background: var(--accent-cyan);
  border-radius: 4px;
  transition: width 0.2s;
}

.reserve-fill.depleted {
  background: var(--color-danger);
}

.reserve-info {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.resource-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.btn-gather {
  padding: 6px 16px;
  background: var(--bg-success-strong);
  border: 1px solid var(--accent-cyan);
  border-radius: 4px;
  color: var(--accent-cyan);
  cursor: pointer;
  font-size: 14px;
}

.btn-gather:hover:not(:disabled) {
  background: var(--bg-success-stronger);
}

.btn-gather:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.auto-rate {
  font-size: 12px;
  color: var(--text-secondary);
}

.empty-state {
  text-align: center;
  padding: 32px;
  color: var(--text-secondary);
}

.boss-entry {
  margin-top: 16px;
  text-align: center;
}

.btn-boss {
  padding: 10px 24px;
  background: var(--bg-danger);
  border: 1px solid var(--quality-mythic);
  border-radius: 6px;
  color: var(--color-danger-light);
  cursor: pointer;
  font-size: 15px;
}

.btn-boss:hover {
  background: var(--bg-danger-stronger);
}

@media (max-width: 768px) {
  .planet-selector {
    flex-wrap: nowrap;
  }
}
</style>

<script setup lang="ts">
/**
 * 星球生产总览面板
 *
 * 从地图建筑获取生产数据，显示当前星球所有生产建筑的状态。
 * 保留配方快速生产入口（手动触发）。
 *
 * 设计参考：03-生产链系统.md §6.2
 */
import { computed, ref } from 'vue';
import type { PlayerState, DeviceType, PlanetId } from '../core/GameState';
import type { ProductionSystem, RecipeConfig, ProductionBuildingSummary } from '../systems/ProductionSystem';
import type { MapSystem } from '../systems/MapSystem';
import { getItemName } from '../utils/names';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  productionSystem: ProductionSystem;
  mapSystem: MapSystem;
  currentPlanet: PlanetId;
  /** 星球名称映射 */
  planetNames: Record<string, string>;
}>();

const emit = defineEmits<{
  produce: [recipeId: string];
  collect: [deviceType: DeviceType];
  upgrade: [deviceType: DeviceType];
  collectAllBuildings: [];
  switchPlanet: [planetId: PlanetId];
}>();

// ==================== 星球选择 ====================

const selectedPlanet = ref<PlanetId>(props.currentPlanet);

const unlockedPlanets = computed(() => {
  return (Object.keys(props.state.planets) as PlanetId[])
    .filter(id => props.state.planets[id]?.unlocked);
});

function handleSwitchPlanet(planetId: PlanetId) {
  selectedPlanet.value = planetId;
  emit('switchPlanet', planetId);
}

// ==================== 生产建筑概览 ====================

const productionBuildings = computed<ProductionBuildingSummary[]>(() => {
  return props.productionSystem.getProductionBuildings(selectedPlanet.value);
});

const totalStoredResources = computed(() => {
  const total: Record<string, number> = {};
  for (const b of productionBuildings.value) {
    for (const [id, amount] of Object.entries(b.storedResources)) {
      total[id] = (total[id] ?? 0) + amount;
    }
  }
  return total;
});

const totalStoredCount = computed(() => {
  return Object.values(totalStoredResources.value).reduce((s, v) => s + v, 0);
});

// ==================== 地图建筑配方入口 ====================

const selectedDevice = ref<DeviceType>('smelter');

const devices = computed(() => {
  const result: { type: DeviceType; name: string; level: number; unlocked: boolean }[] = [];
  for (const type of Object.keys(props.state.devices) as DeviceType[]) {
    const info = props.productionSystem.getDeviceInfo(type);
    if (info) {
      result.push({ type, ...info });
    }
  }
  return result;
});

const availableRecipes = computed(() => {
  return props.productionSystem.getAvailableRecipes(selectedDevice.value);
});

function getActualTime(recipe: RecipeConfig): number {
  return Math.ceil(props.productionSystem.calculateProductionTime(recipe));
}

function getActualOutput(recipe: RecipeConfig): number {
  return props.productionSystem.calculateOutputQuantity(recipe);
}

function getDeviceBuildingCount(deviceType: DeviceType): number {
  if (!props.mapSystem) return 0;
  const map = props.productionSystem.getDeviceToBuildingMap();
  const buildingType = map[deviceType];
  if (!buildingType) return 0;

  const buildings = props.mapSystem.getBuildingsOnPlanet(selectedPlanet.value);
  return buildings.filter(b => b.type === buildingType && b.hp > 0).length;
}

function hasDeviceBuilding(deviceType: DeviceType): boolean {
  return getDeviceBuildingCount(deviceType) > 0;
}

function getDeviceBuildingName(deviceType: DeviceType): string {
  const map = props.productionSystem.getDeviceToBuildingMap();
  const buildingType = map[deviceType];
  if (!buildingType) return '地图建筑';

  return props.mapSystem.getBuildingConfig(buildingType)?.name ?? buildingType;
}

// ==================== 事件处理 ====================

function handleProduce(recipeId: string) {
  emit('produce', recipeId);
}

function handleUpgradeDevice(deviceType: DeviceType) {
  emit('upgrade', deviceType);
}

function handleCollectAll() {
  emit('collectAllBuildings');
}

// ==================== HP颜色 ====================

function hpColor(building: ProductionBuildingSummary): string {
  const ratio = building.hp / building.maxHp;
  if (ratio >= 0.75) return 'var(--accent-primary)';
  if (ratio >= 0.5) return 'var(--color-warning, #f59e0b)';
  return 'var(--color-danger, #ef4444)';
}

function hpPercent(building: ProductionBuildingSummary): number {
  return Math.round((building.hp / building.maxHp) * 100);
}
</script>

<template>
  <div class="production-panel">
    <!-- 星球选择 -->
    <div class="planet-select-row">
      <label class="section-label">当前星球：</label>
      <select
        v-model="selectedPlanet"
        class="planet-select"
        @change="handleSwitchPlanet(($event.target as HTMLSelectElement).value as PlanetId)"
      >
        <option
          v-for="pid in unlockedPlanets"
          :key="pid"
          :value="pid"
        >
          {{ planetNames[pid] ?? pid }}
        </option>
      </select>
    </div>

    <!-- 生产建筑概览 -->
    <section class="section">
      <div class="section-header">
        <h3>生产建筑 ({{ productionBuildings.length }})</h3>
        <button
          v-if="totalStoredCount > 0"
          class="btn-collect-all"
          @click="handleCollectAll"
        >
          一键收取全部 ({{ totalStoredCount }})
        </button>
      </div>

      <!-- 暂存资源汇总 -->
      <div v-if="totalStoredCount > 0" class="stored-summary">
        <span
          v-for="(amount, itemId) in totalStoredResources"
          :key="itemId"
          class="stored-tag"
        >
          {{ getItemName(itemId) }} ×{{ amount }}
        </span>
      </div>

      <!-- 建筑列表 -->
      <div v-if="productionBuildings.length === 0" class="empty-hint">
        当前星球无生产建筑。请到地图页面建造矿机、熔炼炉等建筑。
      </div>
      <div class="building-list">
        <div
          v-for="b in productionBuildings"
          :key="b.key"
          class="building-card"
          :class="{ paused: b.paused }"
        >
          <div class="building-header">
            <span class="building-name">{{ b.name }}</span>
            <span class="building-lv">Lv.{{ b.level }}</span>
            <span v-if="b.paused" class="building-status-paused">暂停</span>
          </div>

          <!-- HP 条 -->
          <div class="building-hp-row">
            <span class="hp-label">HP</span>
            <div class="hp-bar">
              <div
                class="hp-fill"
                :style="{
                  width: hpPercent(b) + '%',
                  background: hpColor(b),
                }"
              ></div>
            </div>
            <span class="hp-text">{{ b.hp }}/{{ b.maxHp }}</span>
          </div>

          <!-- 生产/消耗 -->
          <div class="building-rates">
            <div v-if="Object.keys(b.effectiveRate).length > 0" class="rate-row">
              <span class="rate-label">产出/分：</span>
              <span
                v-for="(rate, itemId) in b.effectiveRate"
                :key="itemId"
                class="rate-tag rate-produce"
              >
                {{ getItemName(itemId) }} {{ rate.toFixed(1) }}
              </span>
            </div>
            <div v-if="Object.keys(b.consumePerMin).length > 0" class="rate-row">
              <span class="rate-label">消耗/分：</span>
              <span
                v-for="(rate, itemId) in b.consumePerMin"
                :key="itemId"
                class="rate-tag rate-consume"
              >
                {{ getItemName(itemId) }} {{ rate }}
              </span>
            </div>
          </div>

          <!-- 加成信息 -->
          <div class="building-bonuses">
            <span v-if="b.adjacencyMultiplier > 1" class="bonus-tag">
              相邻加成 ×{{ b.adjacencyMultiplier.toFixed(2) }}
            </span>
            <span v-if="b.hpEfficiency < 1" class="bonus-tag bonus-hp-warn">
              HP效率 {{ Math.round(b.hpEfficiency * 100) }}%
            </span>
          </div>

          <!-- 暂存资源 -->
          <div v-if="Object.keys(b.storedResources).length > 0" class="building-stored">
            <span class="stored-label">暂存：</span>
            <span
              v-for="(amount, itemId) in b.storedResources"
              :key="itemId"
              class="stored-tag"
            >
              {{ getItemName(itemId) }} ×{{ amount }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 地图建筑配方入口 -->
    <section class="section">
      <h3>建筑配方入口</h3>
      <p class="section-desc">
        配方由地图上的对应建筑自动执行；这里仅用于查看需求和收取建筑暂存产物。
      </p>

      <!-- 设备选择 -->
      <div class="device-tabs">
        <button
          v-for="device in devices"
          :key="device.type"
          class="device-tab"
          :class="{ active: selectedDevice === device.type, locked: !device.unlocked }"
          :disabled="!device.unlocked"
          @click="selectedDevice = device.type"
        >
          {{ device.name }}
          <span v-if="device.unlocked && device.level > 0" class="device-level">Lv.{{ device.level }}</span>
          <span v-else-if="device.unlocked" class="device-level">未升级</span>
          <span v-else class="device-level">未解锁</span>
          <span
            v-if="device.unlocked && getDeviceBuildingCount(device.type) > 0"
            class="building-count"
          >
            {{ getDeviceBuildingCount(device.type) }}建
          </span>
          <span
            v-else-if="device.unlocked"
            class="building-count missing"
          >
            缺建筑
          </span>
        </button>
      </div>

      <!-- 升级按钮 -->
      <div v-if="selectedDevice" class="device-actions">
        <button
          v-if="state.devices[selectedDevice]?.level < (state.devices[selectedDevice]?.maxLevel ?? 5)"
          class="btn-upgrade"
          @click="handleUpgradeDevice(selectedDevice)"
        >
          升级{{ devices.find(d => d.type === selectedDevice)?.name }}
          ({{ 1000 * Math.pow(2, state.devices[selectedDevice]?.level ?? 0) }} 星币)
        </button>
      </div>

      <!-- 配方列表 -->
      <div class="recipe-list">
        <div
          v-for="recipe in availableRecipes"
          :key="recipe.id"
          class="recipe-item"
        >
          <div class="recipe-info">
            <span class="recipe-name">{{ recipe.name }} ×{{ getActualOutput(recipe) }}</span>
            <span class="recipe-time">
              {{ getDeviceBuildingName(recipe.device) }} · 约{{ getActualTime(recipe) }}秒/轮
            </span>
          </div>
          <div class="recipe-inputs">
            <span
              v-for="(amount, matId) in recipe.inputs"
              :key="matId"
              class="recipe-input"
              :class="{ insufficient: (state.inventory.items[matId]?.quantity ?? 0) < amount }"
            >
              {{ getItemName(matId) }}: {{ displayValue(state.inventory.items[matId]?.quantity ?? 0) }}/{{ amount }}
            </span>
          </div>
          <button
            class="btn-produce"
            :disabled="!hasDeviceBuilding(recipe.device)"
            @click="handleProduce(recipe.id)"
          >
            {{ hasDeviceBuilding(recipe.device) ? '同步建筑' : '需先建造' }}
          </button>
        </div>
        <div v-if="availableRecipes.length === 0" class="empty-hint">
          当前设备无可用配方（检查解锁条件）
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.production-panel {
  padding: 16px;
  max-width: 760px;
  margin: 0 auto;
}

/* 星球选择 */
.planet-select-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.section-label {
  color: var(--text-secondary);
  font-size: 14px;
}

.planet-select {
  padding: 6px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 14px;
}

/* Section */
.section {
  margin-bottom: 20px;
}

.section h3 {
  color: var(--text-light);
  margin-bottom: 4px;
}

.section-desc {
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 2px;
  margin-bottom: 12px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.btn-collect-all {
  padding: 8px 16px;
  background: var(--accent-cyan, #00bcd4);
  border: none;
  border-radius: var(--radius-sm);
  color: #000;
  font-weight: bold;
  cursor: pointer;
  font-size: 14px;
}

.btn-collect-all:hover {
  opacity: 0.9;
}

/* 暂存汇总 */
.stored-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 12px;
  background: var(--bg-card);
  border-radius: var(--radius-sm);
  margin-bottom: 12px;
  border: 1px solid var(--border-default);
}

.stored-tag {
  font-size: 12px;
  color: var(--text-primary);
  background: var(--bg-header);
  border: 1px solid var(--border-alt);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

/* 建筑列表 */
.building-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.building-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
}

.building-card.paused {
  opacity: 0.6;
}

.building-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.building-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-light);
}

.building-lv {
  font-size: 12px;
  color: var(--accent-primary);
  background: var(--bg-header);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

.building-status-paused {
  font-size: 11px;
  color: var(--color-warning, #f59e0b);
  background: var(--bg-warning-strong, rgba(245, 158, 11, 0.15));
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

/* HP 条 */
.building-hp-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.hp-label {
  font-size: 12px;
  color: var(--text-secondary);
  min-width: 20px;
}

.hp-bar {
  flex: 1;
  height: 6px;
  background: var(--border-default);
  border-radius: 3px;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.3s;
}

.hp-text {
  font-size: 11px;
  color: var(--text-secondary);
  min-width: 60px;
  text-align: right;
}

/* 产率 */
.building-rates {
  margin-bottom: 4px;
}

.rate-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 12px;
  margin-bottom: 2px;
}

.rate-label {
  color: var(--text-secondary);
}

.rate-tag {
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  font-size: 11px;
}

.rate-produce {
  color: var(--accent-primary);
  background: var(--bg-success-strong, rgba(0, 188, 212, 0.1));
}

.rate-consume {
  color: var(--color-warning, #f59e0b);
  background: var(--bg-warning-strong, rgba(245, 158, 11, 0.1));
}

/* 加成 */
.building-bonuses {
  display: flex;
  gap: 6px;
  margin-bottom: 4px;
  flex-wrap: wrap;
}

.bonus-tag {
  font-size: 11px;
  color: var(--accent-primary);
  background: var(--bg-header);
  padding: 1px 6px;
  border-radius: var(--radius-sm);
}

.bonus-hp-warn {
  color: var(--color-danger, #ef4444);
}

/* 暂存 */
.building-stored {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px solid var(--border-default);
}

.stored-label {
  font-size: 12px;
  color: var(--text-secondary);
}

/* 设备选择 */
.device-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
  overflow-x: auto;
  flex-wrap: wrap;
}

.device-tab {
  padding: 6px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.device-tab.active {
  background: var(--accent-primary);
  color: #000;
  font-weight: bold;
}

.device-tab.locked {
  opacity: 0.5;
  cursor: not-allowed;
}

.device-level {
  font-size: 11px;
  opacity: 0.8;
}

.building-count {
  font-size: 11px;
  background: var(--bg-success-strong);
  color: var(--accent-primary);
  padding: 1px 6px;
  border-radius: var(--radius-sm);
}

/* 设备操作 */
.device-actions {
  margin-bottom: 8px;
}

.btn-upgrade {
  padding: 6px 14px;
  background: var(--bg-warning-strong);
  border: 1px solid var(--color-warning, #f59e0b);
  border-radius: var(--radius-sm);
  color: var(--color-warning, #f59e0b);
  cursor: pointer;
  font-size: 13px;
}

.btn-upgrade:hover {
  opacity: 0.8;
}

/* 配方列表 */
.recipe-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.recipe-item {
  background: var(--bg-card);
  padding: 10px 12px;
  border-radius: var(--radius-md);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.recipe-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 110px;
}

.recipe-name {
  font-size: 14px;
  color: var(--text-light);
  font-weight: 500;
}

.recipe-time {
  font-size: 12px;
  color: var(--text-secondary);
}

.recipe-inputs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  flex: 1;
}

.recipe-input {
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.recipe-input.insufficient {
  color: var(--color-danger, #ef4444);
  background: var(--bg-danger-strong, rgba(239, 68, 68, 0.1));
}

.btn-produce {
  padding: 6px 16px;
  background: var(--bg-success-strong);
  border: 1px solid var(--accent-primary);
  border-radius: var(--radius-sm);
  color: var(--accent-primary);
  cursor: pointer;
  white-space: nowrap;
  font-size: 13px;
}

.btn-produce:hover {
  background: var(--bg-success-stronger);
}

.empty-hint {
  text-align: center;
  padding: 24px;
  color: var(--text-secondary);
  font-size: 14px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
}

/* 响应式 */
@media (max-width: 768px) {
  .recipe-item {
    flex-direction: column;
    align-items: flex-start;
  }

  .planet-select-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>

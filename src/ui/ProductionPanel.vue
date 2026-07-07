<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { DeviceType, EquipmentSlot, PlanetId, PlayerState } from '../core/GameState';
import type {
  ProductionBuildingSummary,
  ProductionDeviceSummary,
  ProductionSystem,
  RecipeConfig,
} from '../systems/ProductionSystem';
import type { CraftQualityMode } from '../systems/EquipmentSystem';
import type { MapSystem } from '../systems/MapSystem';
import { getItemName } from '../utils/names';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  productionSystem: ProductionSystem;
  mapSystem: MapSystem;
  currentPlanet: PlanetId;
  planetNames: Record<string, string>;
  equipmentTemplates: Record<string, EquipmentTemplateForForge>;
}>();

interface EquipmentTemplateForForge {
  id: string;
  name: string;
  slot: string;
  realm: string;
  requiredMaterials: Record<string, number>;
  requiredStarCoins: number;
  requiredBlueprint?: string;
}

const emit = defineEmits<{
  (e: 'goBuild', buildingType: string, planetId: PlanetId): void;
}>();

const selectedPlanet = ref<PlanetId>(props.currentPlanet);
const selectedDevice = ref<DeviceType>('smelter');
const forgeRealmFilter = ref('all');
const forgeSetFilter = ref('all');
const forgeSlotFilter = ref<'all' | EquipmentSlot>('all');
const forgeQualityMode = ref<CraftQualityMode>('random');
const handcraftFilter = ref<'all' | 'recipe' | 'equipment'>('all');
const manualCraftBatchSize = ref(1);
const actionMessage = ref('');
const refreshToken = ref(0);
let refreshTimer: number | undefined;

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  weapon: '武器',
  helmet: '头盔',
  armor: '铠甲',
  gauntlet: '护腕',
  boot: '靴子',
  talisman: '法宝',
};

const SET_LABELS: Record<string, string> = {
  xuantie: '玄铁套装',
  alloy: '合金套装',
  phantom: '幽冥套装',
  tianjing: '天晶套装',
  chaos: '混沌套装',
  tribulation: '天道套装',
};

watch(() => props.currentPlanet, planetId => {
  selectedPlanet.value = planetId;
});

onMounted(() => {
  refreshTimer = window.setInterval(() => {
    refreshToken.value += 1;
  }, 5000);
});

onUnmounted(() => {
  if (refreshTimer !== undefined) window.clearInterval(refreshTimer);
});

const unlockedPlanets = computed(() => {
  return (Object.keys(props.state.planets) as PlanetId[])
    .filter(id => props.state.planets[id]?.unlocked);
});

const productionBuildings = computed<ProductionBuildingSummary[]>(() => {
  refreshToken.value;
  return props.productionSystem.getProductionBuildings(selectedPlanet.value);
});

const deviceSummaries = computed<ProductionDeviceSummary[]>(() => {
  refreshToken.value;
  return props.productionSystem.getDeviceSummaries(selectedPlanet.value)
    .filter(device => device.unlocked);
});

const selectedDeviceSummary = computed(() => {
  return deviceSummaries.value.find(device => device.type === selectedDevice.value) ?? null;
});

const availableRecipes = computed(() => {
  return props.productionSystem.getAvailableRecipes(selectedDevice.value);
});

const hasForgeStation = computed(() => props.productionSystem.hasUsableBuildingForDevice('forge', selectedPlanet.value));

const forgeTemplates = computed(() => Object.values(props.equipmentTemplates)
  .filter(template => template.id && template.slot && template.requiredMaterials)
  .map(template => ({
    ...template,
    setId: getTemplateSetId(template.id),
    setName: getTemplateSetName(template.id),
  })));

const forgeRealmOptions = computed(() => [...new Set(forgeTemplates.value.map(template => template.realm))]);

const forgeSetOptions = computed(() => {
  const setIds = [...new Set(forgeTemplates.value.map(template => template.setId))];
  return setIds.map(setId => ({
    id: setId,
    name: SET_LABELS[setId] ?? setId,
  }));
});

const filteredForgeTemplates = computed(() => forgeTemplates.value.filter(template => {
  const realmMatched = forgeRealmFilter.value === 'all' || template.realm === forgeRealmFilter.value;
  const setMatched = forgeSetFilter.value === 'all' || template.setId === forgeSetFilter.value;
  const slotMatched = forgeSlotFilter.value === 'all' || template.slot === forgeSlotFilter.value;
  return realmMatched && setMatched && slotMatched;
}));

const handcraftRecipes = computed(() => {
  const recipes = new Map<string, RecipeConfig>();
  for (const device of deviceSummaries.value) {
    for (const recipe of props.productionSystem.getAvailableRecipes(device.type)) {
      recipes.set(recipe.id, recipe);
    }
  }
  return [...recipes.values()];
});

const manualCraftQueue = computed(() => {
  refreshToken.value;
  return props.productionSystem.getManualCraftQueue();
});

const forgeCraftJobs = computed(() => {
  refreshToken.value;
  return props.productionSystem.getForgeCraftJobs();
});

const forgeAutomation = computed(() => {
  refreshToken.value;
  return props.productionSystem.getForgeAutomation();
});

const manualCraftPendingUnits = computed(() => {
  refreshToken.value;
  return props.productionSystem.getManualCraftPendingUnits();
});

const totalStoredResources = computed(() => {
  const total: Record<string, number> = {};
  for (const building of productionBuildings.value) {
    for (const [id, amount] of Object.entries(building.storedResources)) {
      if (amount > 0) total[id] = (total[id] ?? 0) + amount;
    }
  }
  return total;
});

const totalStoredCount = computed(() => {
  return Object.values(totalStoredResources.value).reduce((sum, amount) => sum + amount, 0);
});

function handleSwitchPlanet(planetId: PlanetId) {
  selectedPlanet.value = planetId;
  actionMessage.value = '';
}

function handleCollectAll() {
  const result = props.productionSystem.collectAllFromBuildings(selectedPlanet.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleCollectDevice(deviceType: DeviceType) {
  const result = props.productionSystem.collectProduct(deviceType, selectedPlanet.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleRecipeAction(recipe: RecipeConfig) {
  const result = props.productionSystem.requestBuildingProduction(recipe.id, selectedPlanet.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleStartForgeEquipment(templateId: string) {
  const result = props.productionSystem.startForgeEquipmentCraft(templateId, forgeQualityMode.value, selectedPlanet.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleToggleForgeAutomation(templateId: string) {
  const enabled = !(
    forgeAutomation.value.enabled
    && forgeAutomation.value.templateId === templateId
    && forgeAutomation.value.planetId === selectedPlanet.value
  );
  const result = props.productionSystem.toggleForgeAutomation(enabled, templateId, forgeQualityMode.value, selectedPlanet.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleStartManualRecipe(recipeId: string) {
  const result = props.productionSystem.startManualRecipeCraft(recipeId, manualCraftBatchSize.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleStartManualEquipment(templateId: string) {
  const result = props.productionSystem.startManualEquipmentCraft(templateId, forgeQualityMode.value, manualCraftBatchSize.value);
  actionMessage.value = result.message;
  refreshToken.value += 1;
}

function handleGoBuild(deviceType: DeviceType = selectedDevice.value) {
  const summary = deviceSummaries.value.find(device => device.type === deviceType) ?? selectedDeviceSummary.value;
  if (!summary?.buildingType) return;
  emit('goBuild', summary.buildingType, selectedPlanet.value);
}

function getActualTime(recipe: RecipeConfig): number {
  return Math.ceil(props.productionSystem.calculateProductionTime(recipe, selectedPlanet.value));
}

function getActualOutput(recipe: RecipeConfig): number {
  return props.productionSystem.calculateOutputQuantity(recipe);
}

function hasDeviceBuilding(deviceType: DeviceType): boolean {
  return props.productionSystem.hasUsableBuildingForDevice(deviceType, selectedPlanet.value);
}

function getInventoryAmount(itemId: string): number {
  if (itemId === 'starCoins') return props.state.currency.starCoins;
  if (itemId === 'spiritStones') return props.state.currency.spiritStones;
  if (itemId === 'daoYun') return props.state.currency.daoYun ?? 0;
  return props.state.inventory.items[itemId]?.quantity ?? 0;
}

function getCurrencyAmount(currencyId: string): number {
  if (currencyId === 'starCoins') return props.state.currency.starCoins;
  if (currencyId === 'spiritStones') return props.state.currency.spiritStones;
  if (currencyId === 'daoYun') return props.state.currency.daoYun ?? 0;
  return 0;
}

function getTemplateSetId(templateId: string): string {
  return templateId.split('_')[0] ?? templateId;
}

function getTemplateSetName(templateId: string): string {
  const setId = getTemplateSetId(templateId);
  return SET_LABELS[setId] ?? setId;
}

function getSlotLabel(slot: string): string {
  return SLOT_LABELS[slot as EquipmentSlot] ?? slot;
}

function getBlueprintAmount(blueprintId?: string): number {
  if (!blueprintId) return 0;
  return getInventoryAmount(blueprintId);
}

function getForgeFailureReason(template: EquipmentTemplateForForge): string | null {
  return props.productionSystem.getForgeEquipmentFailureReason(template.id, forgeQualityMode.value, selectedPlanet.value);
}

function getManualEquipmentFailureReason(template: EquipmentTemplateForForge): string | null {
  return props.productionSystem.getManualEquipmentFailureReason(template.id, forgeQualityMode.value, manualCraftBatchSize.value);
}

function getManualRecipeFailureReason(recipe: RecipeConfig): string | null {
  return props.productionSystem.getManualRecipeFailureReason(recipe.id, manualCraftBatchSize.value);
}

function isAutomationActive(templateId: string): boolean {
  return Boolean(
    forgeAutomation.value.enabled
    && forgeAutomation.value.templateId === templateId
    && forgeAutomation.value.planetId === selectedPlanet.value,
  );
}

function getProgressPercent(remaining: number, duration: number): number {
  if (duration <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((duration - remaining) / duration) * 100)));
}

function hpColor(building: ProductionBuildingSummary): string {
  const ratio = building.maxHp > 0 ? building.hp / building.maxHp : 0;
  if (ratio >= 0.75) return 'var(--accent-primary)';
  if (ratio >= 0.5) return 'var(--color-warning, #f59e0b)';
  return 'var(--color-danger, #ef4444)';
}

function hpPercent(building: ProductionBuildingSummary): number {
  if (building.maxHp <= 0) return 0;
  return Math.round((building.hp / building.maxHp) * 100);
}
</script>

<template>
  <div class="production-panel">
    <div class="toolbar">
      <label class="field-label" for="production-planet">星球</label>
      <select
        id="production-planet"
        v-model="selectedPlanet"
        class="planet-select"
        @change="handleSwitchPlanet(($event.target as HTMLSelectElement).value as PlanetId)"
      >
        <option v-for="planetId in unlockedPlanets" :key="planetId" :value="planetId">
          {{ planetNames[planetId] ?? planetId }}
        </option>
      </select>
      <button class="btn btn-secondary" :disabled="totalStoredCount <= 0" @click="handleCollectAll">
        收取全部
      </button>
    </div>

    <div v-if="actionMessage" class="action-message">{{ actionMessage }}</div>

    <section class="section equipment-forge-section">
      <div class="section-header">
        <h3>装备锻造</h3>
        <span class="count">{{ forgeCraftJobs.length }} 队列</span>
      </div>

      <div class="forge-toolbar">
        <label class="field-label">
          境界
          <select v-model="forgeRealmFilter" class="planet-select">
            <option value="all">全部</option>
            <option v-for="realm in forgeRealmOptions" :key="realm" :value="realm">{{ realm }}</option>
          </select>
        </label>
        <label class="field-label">
          套装
          <select v-model="forgeSetFilter" class="planet-select">
            <option value="all">全部</option>
            <option v-for="set in forgeSetOptions" :key="set.id" :value="set.id">{{ set.name }}</option>
          </select>
        </label>
        <label class="field-label">
          部位
          <select v-model="forgeSlotFilter" class="planet-select">
            <option value="all">全部</option>
            <option v-for="(label, slot) in SLOT_LABELS" :key="slot" :value="slot">{{ label }}</option>
          </select>
        </label>
        <label class="field-label">
          品质
          <select v-model="forgeQualityMode" class="planet-select">
            <option value="random">随机品质</option>
            <option value="legendaryCatalyst">传说催化</option>
            <option value="mythicCatalyst">神话催化</option>
            <option value="mythicSetBlueprint">神话套装图纸</option>
          </select>
        </label>
      </div>

      <div v-if="!hasForgeStation" class="forge-warning">
        <span>当前星球没有可用锻造台，机器打造已禁用。</span>
        <button class="btn btn-secondary build-on-map" @click="handleGoBuild('forge')">
          去星球建造锻造台
        </button>
      </div>

      <div v-if="forgeCraftJobs.length > 0" class="craft-queue">
        <article v-for="job in forgeCraftJobs" :key="job.id" class="queue-card">
          <div class="queue-title">
            <strong>{{ equipmentTemplates[job.templateId]?.name ?? job.templateId }}</strong>
            <span>{{ Math.ceil(job.remaining) }}秒</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: getProgressPercent(job.remaining, job.duration) + '%' }" />
          </div>
        </article>
      </div>

      <div class="recipe-list forge-list">
        <article v-for="template in filteredForgeTemplates" :key="template.id" class="recipe-card forge-card">
          <div class="recipe-title">
            <strong>{{ template.name }}</strong>
            <span>机器20秒/件</span>
          </div>
          <div class="recipe-inputs">
            <span
              v-for="(amount, itemId) in template.requiredMaterials"
              :key="itemId"
              class="tag"
              :class="{ danger: getInventoryAmount(itemId) < amount }"
            >
              {{ getItemName(itemId) }} {{ displayValue(getInventoryAmount(itemId)) }}/{{ displayValue(amount) }}
            </span>
            <span class="tag" :class="{ danger: getCurrencyAmount('starCoins') < template.requiredStarCoins }">
              星币 {{ displayValue(getCurrencyAmount('starCoins')) }}/{{ displayValue(template.requiredStarCoins) }}
            </span>
            <span
              v-if="template.requiredBlueprint"
              class="tag blueprint"
              :class="{ danger: getBlueprintAmount(template.requiredBlueprint) < 1 }"
            >
              {{ getItemName(template.requiredBlueprint) }} {{ getBlueprintAmount(template.requiredBlueprint) }}/1
            </span>
          </div>
          <div class="forge-meta">
            <span>{{ template.realm }}</span>
            <span>{{ template.setName }}</span>
            <span>{{ getSlotLabel(template.slot) }}</span>
          </div>
          <div class="craft-actions">
            <span v-if="getForgeFailureReason(template)" class="craft-failure-reason">
              {{ getForgeFailureReason(template) }}
            </span>
            <button
              class="btn btn-primary"
              :disabled="Boolean(getForgeFailureReason(template))"
              @click="handleStartForgeEquipment(template.id)"
            >
              机器打造
            </button>
            <button
              class="btn btn-secondary"
              :disabled="Boolean(getForgeFailureReason(template)) && !isAutomationActive(template.id)"
              @click="handleToggleForgeAutomation(template.id)"
            >
              {{ isAutomationActive(template.id) ? '停止自动' : '自动打造' }}
            </button>
          </div>
        </article>
      </div>
    </section>

    <section class="section handcraft-section">
      <div class="section-header">
        <h3>手作</h3>
        <span class="count">{{ manualCraftPendingUnits }}/{{ productionSystem.getManualCraftQueueLimit() }}</span>
      </div>
      <div class="forge-toolbar">
        <label class="field-label">
          类型
          <select v-model="handcraftFilter" class="planet-select">
            <option value="all">全部</option>
            <option value="recipe">材料</option>
            <option value="equipment">装备</option>
          </select>
        </label>
        <label class="field-label">
          份数
          <input v-model.number="manualCraftBatchSize" class="planet-select batch-input" type="number" min="1" max="10" />
        </label>
      </div>

      <div v-if="manualCraftQueue.length > 0" class="craft-queue">
        <article v-for="job in manualCraftQueue" :key="job.id" class="queue-card">
          <div class="queue-title">
            <strong>{{ job.kind === 'equipment' ? (equipmentTemplates[job.templateId ?? '']?.name ?? job.templateId) : job.recipeId }}</strong>
            <span>{{ job.quantity }}份 · {{ Math.ceil(job.remaining) }}秒</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: getProgressPercent(job.remaining, job.duration) + '%' }" />
          </div>
        </article>
      </div>

      <div v-if="handcraftFilter !== 'equipment'" class="recipe-list">
        <article v-for="recipe in handcraftRecipes" :key="'manual-' + recipe.id" class="recipe-card">
          <div class="recipe-title">
            <strong>{{ recipe.name }} ×{{ getActualOutput(recipe) }}</strong>
            <span>{{ recipe.baseTime }}秒/份</span>
          </div>
          <div class="recipe-inputs">
            <span
              v-for="(amount, itemId) in recipe.inputs"
              :key="itemId"
              class="tag"
              :class="{ danger: getInventoryAmount(itemId) < amount * manualCraftBatchSize }"
            >
              {{ getItemName(itemId) }} {{ displayValue(getInventoryAmount(itemId)) }}/{{ displayValue(amount * manualCraftBatchSize) }}
            </span>
          </div>
          <button
            class="btn btn-primary"
            :disabled="Boolean(getManualRecipeFailureReason(recipe))"
            :title="getManualRecipeFailureReason(recipe) ?? '加入手作队列'"
            @click="handleStartManualRecipe(recipe.id)"
          >
            手作{{ manualCraftBatchSize }}份
          </button>
        </article>
      </div>

      <div v-if="handcraftFilter !== 'recipe'" class="recipe-list forge-list">
        <article v-for="template in filteredForgeTemplates" :key="'manual-' + template.id" class="recipe-card forge-card">
          <div class="recipe-title">
            <strong>{{ template.name }}</strong>
            <span>手动10秒/件</span>
          </div>
          <div class="recipe-inputs">
            <span
              v-for="(amount, itemId) in template.requiredMaterials"
              :key="itemId"
              class="tag"
              :class="{ danger: getInventoryAmount(itemId) < amount * manualCraftBatchSize }"
            >
              {{ getItemName(itemId) }} {{ displayValue(getInventoryAmount(itemId)) }}/{{ displayValue(amount * manualCraftBatchSize) }}
            </span>
            <span class="tag" :class="{ danger: getCurrencyAmount('starCoins') < template.requiredStarCoins * manualCraftBatchSize }">
              星币 {{ displayValue(getCurrencyAmount('starCoins')) }}/{{ displayValue(template.requiredStarCoins * manualCraftBatchSize) }}
            </span>
          </div>
          <button
            class="btn btn-primary"
            :disabled="Boolean(getManualEquipmentFailureReason(template))"
            :title="getManualEquipmentFailureReason(template) ?? '加入手作队列'"
            @click="handleStartManualEquipment(template.id)"
          >
            手作{{ manualCraftBatchSize }}件
          </button>
        </article>
      </div>
    </section>

    <section class="section">
      <div class="section-header">
        <h3>生产建筑</h3>
        <span class="count">{{ productionBuildings.length }}</span>
      </div>

      <div v-if="totalStoredCount > 0" class="stored-summary">
        <span v-for="(amount, itemId) in totalStoredResources" :key="itemId" class="tag">
          {{ getItemName(itemId) }} ×{{ amount }}
        </span>
      </div>

      <div v-if="productionBuildings.length === 0" class="empty-state">
        <span>当前星球没有生产建筑。</span>
        <button
          v-if="selectedDeviceSummary?.buildingType"
          class="btn btn-secondary build-on-map"
          @click="handleGoBuild()"
        >
          去星球建造{{ selectedDeviceSummary.buildingName }}
        </button>
      </div>

      <div v-else class="building-list">
        <article
          v-for="building in productionBuildings"
          :key="building.key"
          class="building-card"
          :class="{ disabled: !building.operational || building.paused }"
        >
          <div class="building-title">
            <div>
              <strong>{{ building.name }}</strong>
              <span class="position">({{ building.x }}, {{ building.y }})</span>
            </div>
            <span class="status" :class="{ ok: building.operational, warn: !building.operational || building.paused }">
              {{ building.operational ? (building.paused ? '暂停' : '运行') : '不可用' }}
            </span>
          </div>

          <div class="hp-row">
            <span>HP</span>
            <div class="hp-bar">
              <div class="hp-fill" :style="{ width: hpPercent(building) + '%', background: hpColor(building) }" />
            </div>
            <span class="hp-text">{{ building.hp }}/{{ building.maxHp }}</span>
          </div>

          <div class="rates">
            <div v-if="Object.keys(building.effectiveRate).length > 0" class="rate-line">
              <span class="rate-label">产出</span>
              <span v-for="(rate, itemId) in building.effectiveRate" :key="itemId" class="tag produce">
                {{ getItemName(itemId) }} {{ rate.toFixed(1) }}/分
              </span>
            </div>
            <div v-if="Object.keys(building.consumePerMin).length > 0" class="rate-line">
              <span class="rate-label">消耗</span>
              <span v-for="(rate, itemId) in building.consumePerMin" :key="itemId" class="tag consume">
                {{ getItemName(itemId) }} {{ rate }}/分
              </span>
            </div>
          </div>

          <div class="modifiers">
            <span v-if="building.adjacencyMultiplier > 1" class="tag">
              相邻 ×{{ building.adjacencyMultiplier.toFixed(2) }}
            </span>
            <span v-if="building.hpEfficiency < 1" class="tag danger">
              HP效率 {{ Math.round(building.hpEfficiency * 100) }}%
            </span>
          </div>

          <div v-if="Object.keys(building.storedResources).length > 0" class="stored-line">
            <span v-for="(amount, itemId) in building.storedResources" :key="itemId" class="tag">
              {{ getItemName(itemId) }} ×{{ amount }}
            </span>
          </div>
        </article>
      </div>
    </section>

    <section class="section">
      <div class="section-header">
        <h3>配方视图</h3>
        <span v-if="selectedDeviceSummary" class="count">
          {{ selectedDeviceSummary.operationalBuildingCount }}/{{ selectedDeviceSummary.buildingCount }}
        </span>
      </div>

      <div class="device-tabs">
        <button
          v-for="device in deviceSummaries"
          :key="device.type"
          class="device-tab"
          :class="{ active: selectedDevice === device.type, missing: device.operationalBuildingCount === 0 }"
          @click="selectedDevice = device.type"
        >
          <span>{{ device.name }}</span>
          <small>{{ device.buildingName }} ×{{ device.operationalBuildingCount }}</small>
        </button>
      </div>

      <div v-if="selectedDeviceSummary" class="device-actions">
        <button
          v-if="selectedDeviceSummary.operationalBuildingCount > 0"
          class="btn btn-secondary collect-device"
          @click="handleCollectDevice(selectedDevice)"
        >
          收取{{ selectedDeviceSummary.buildingName }}
        </button>
        <button
          v-else-if="selectedDeviceSummary.buildingType"
          class="btn btn-secondary build-on-map"
          @click="handleGoBuild()"
        >
          去星球建造{{ selectedDeviceSummary.buildingName }}
        </button>
      </div>

      <div class="recipe-list">
        <article v-for="recipe in availableRecipes" :key="recipe.id" class="recipe-card">
          <div class="recipe-title">
            <strong>{{ recipe.name }} ×{{ getActualOutput(recipe) }}</strong>
            <span>{{ getActualTime(recipe) }}秒/轮</span>
          </div>

          <div class="recipe-inputs">
            <span
              v-for="(amount, itemId) in recipe.inputs"
              :key="itemId"
              class="tag"
              :class="{ danger: getInventoryAmount(itemId) < amount }"
            >
              {{ getItemName(itemId) }} {{ displayValue(getInventoryAmount(itemId)) }}/{{ amount }}
            </span>
          </div>

          <button
            v-if="hasDeviceBuilding(recipe.device)"
            class="btn btn-primary"
            @click="handleRecipeAction(recipe)"
          >
            收取对应建筑
          </button>
          <button
            v-else
            class="btn btn-secondary build-on-map"
            @click="handleGoBuild(recipe.device)"
          >
            去星球建造
          </button>
        </article>

        <div v-if="availableRecipes.length === 0" class="empty-state">
          当前设备没有可用配方。
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.production-panel {
  max-width: 860px;
  margin: 0 auto;
  padding: 16px;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.forge-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}

.field-label {
  color: var(--text-secondary);
  font-size: 14px;
}

.planet-select {
  min-width: 140px;
  padding: 7px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
}

.batch-input {
  width: 86px;
  min-width: 86px;
}

.action-message {
  margin-bottom: 12px;
  padding: 8px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  font-size: 13px;
}

.section {
  margin-bottom: 20px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.section-header h3 {
  margin: 0;
  color: var(--text-light);
  font-size: 16px;
}

.count {
  color: var(--text-secondary);
  font-size: 13px;
}

.stored-summary,
.stored-line,
.modifiers,
.recipe-inputs,
.empty-state,
.device-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stored-summary {
  padding: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  margin-bottom: 10px;
}

.building-list,
.recipe-list {
  display: grid;
  gap: 10px;
}

.forge-list {
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.building-card,
.recipe-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
}

.building-card.disabled {
  opacity: 0.72;
}

.building-title,
.recipe-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.building-title strong,
.recipe-title strong {
  color: var(--text-light);
}

.position,
.recipe-title span {
  color: var(--text-secondary);
  font-size: 12px;
}

.status {
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  font-size: 12px;
}

.status.ok {
  background: var(--bg-success-strong);
  color: var(--accent-primary);
}

.status.warn {
  background: var(--bg-warning-strong, rgba(245, 158, 11, 0.15));
  color: var(--color-warning, #f59e0b);
}

.hp-row {
  display: grid;
  grid-template-columns: 28px 1fr 78px;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}

.hp-bar {
  height: 7px;
  background: var(--border-default);
  border-radius: 999px;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  border-radius: 999px;
}

.hp-text {
  text-align: right;
}

.rates {
  display: grid;
  gap: 5px;
  margin-bottom: 8px;
}

.rate-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rate-label {
  color: var(--text-secondary);
  font-size: 12px;
}

.tag {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-header);
  color: var(--text-secondary);
  font-size: 12px;
}

.tag.produce {
  color: var(--accent-primary);
  background: var(--bg-success-strong);
}

.tag.consume {
  color: var(--color-warning, #f59e0b);
  background: var(--bg-warning-strong, rgba(245, 158, 11, 0.12));
}

.tag.blueprint {
  color: var(--accent-gold);
  background: rgba(240, 192, 64, 0.12);
}

.forge-warning,
.craft-queue,
.forge-meta,
.craft-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.forge-warning {
  padding: 10px;
  margin-bottom: 10px;
  border: 1px solid var(--color-warning, #f59e0b);
  border-radius: var(--radius-sm);
  color: var(--color-warning, #f59e0b);
  background: var(--bg-warning-strong, rgba(245, 158, 11, 0.12));
}

.queue-card {
  min-width: 220px;
  flex: 1;
  padding: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
}

.queue-title {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}

.queue-title strong {
  color: var(--text-light);
}

.progress-bar {
  height: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--border-default);
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--accent-primary);
}

.forge-meta {
  margin: 8px 0;
  color: var(--text-secondary);
  font-size: 12px;
}

.craft-failure-reason {
  color: var(--color-danger, #ef4444);
  font-size: 12px;
}

.tag.danger {
  color: var(--color-danger, #ef4444);
  background: var(--bg-danger-strong, rgba(239, 68, 68, 0.12));
}

.device-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}

.device-tab {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  min-height: 40px;
  padding: 8px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  cursor: pointer;
}

.device-tab.active {
  border-color: var(--accent-primary);
  color: var(--text-light);
}

.device-tab.missing {
  opacity: 0.68;
}

.device-tab small {
  color: var(--text-dimmer);
  white-space: nowrap;
}

.collect-device {
  margin-bottom: 10px;
}

.btn {
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  padding: 7px 12px;
  cursor: pointer;
  font-size: 13px;
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.btn-primary {
  background: var(--bg-success-strong);
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.btn-secondary {
  background: var(--bg-card);
  border-color: var(--border-default);
  color: var(--text-primary);
}

.recipe-card {
  display: grid;
  grid-template-columns: minmax(150px, 1fr) minmax(160px, 2fr) auto;
  align-items: center;
  gap: 10px;
}

.recipe-title {
  align-items: flex-start;
  flex-direction: column;
  margin-bottom: 0;
}

.empty-state {
  padding: 20px;
  text-align: center;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  font-size: 14px;
}

@media (max-width: 760px) {
  .toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .device-tabs {
    grid-template-columns: 1fr;
  }

  .recipe-card {
    grid-template-columns: 1fr;
  }

  .building-title,
  .recipe-title {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>

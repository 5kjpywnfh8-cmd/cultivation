<script setup lang="ts">
/**
 * 灵田 UI 面板
 *
 * 灵田格子布局、种植/收获操作、生长进度、灵田升级入口。
 */
import { computed, ref } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { FarmSystem } from '../systems/FarmSystem';

const props = defineProps<{
  state: PlayerState;
  farmSystem: FarmSystem;
}>();

const emit = defineEmits<{
  plant: [plotId: number, seedId: string];
  harvest: [plotId: number];
  unlockPlot: [];
  upgradePlot: [plotId: number];
}>();

const selectedSeed = ref<string>('spirit_grass_seed');

const lingzhi = computed(() => props.state.planets.lingzhi);
const plots = computed(() => props.farmSystem.getFarmPlots());
const seedConfigs = computed(() => props.farmSystem.getSeedConfigs());
const now = ref(Date.now());

// 每秒刷新时间
let timer: ReturnType<typeof setInterval> | null = null;
import { onMounted, onUnmounted } from 'vue';
onMounted(() => { timer = setInterval(() => { now.value = Date.now(); }, 1000); });
onUnmounted(() => { if (timer) clearInterval(timer); });

function getProgress(plot: { seedId: string | null; plantedAt: number; harvestAt: number }) {
  if (!plot.seedId) return 0;
  if (now.value >= plot.harvestAt) return 100;
  const total = plot.harvestAt - plot.plantedAt;
  const elapsed = now.value - plot.plantedAt;
  return Math.min(100, Math.floor((elapsed / total) * 100));
}

function getTimeRemaining(plot: { harvestAt: number }) {
  const remaining = Math.max(0, Math.floor((plot.harvestAt - now.value) / 1000));
  if (remaining <= 0) return '可收获';
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return m > 0 ? `${m}分${s}秒` : `${s}秒`;
}

function getSeedName(seedId: string | null) {
  if (!seedId) return '';
  const config = seedConfigs.value.find(s => s.id === seedId);
  return config?.name ?? seedId;
}

function getSeedCost(seedId: string) {
  const config = seedConfigs.value.find(s => s.id === seedId);
  return config?.cost.starCoins ?? 0;
}

function getSeedGrowTime(seedId: string) {
  const config = seedConfigs.value.find(s => s.id === seedId);
  if (!config) return '';
  const m = Math.floor(config.growTime / 60);
  return m >= 60 ? `${Math.floor(m / 60)}时${m % 60}分` : `${m}分钟`;
}

function getSeedRequirement(seedId: string) {
  const config = seedConfigs.value.find(s => s.id === seedId);
  return config ? `Lv.${config.requiredPlotLevel}` : '';
}

function getPlotLevel(level: number) {
  return props.farmSystem.getNormalizedPlotLevel(level);
}

function canPlant(plot: { level: number }) {
  const config = seedConfigs.value.find(s => s.id === selectedSeed.value);
  if (!config) return false;
  return getPlotLevel(plot.level) >= config.requiredPlotLevel
    && props.state.currency.starCoins >= config.cost.starCoins;
}

const unlockCost = computed(() => {
  const count = plots.value.length;
  return count >= 12 ? 0 : 1000 * Math.pow(2, count);
});

const canUnlock = computed(() => {
  return lingzhi.value?.unlocked && plots.value.length < 12 && props.state.currency.starCoins >= unlockCost.value;
});
</script>

<template>
  <div class="panel farm-panel">
    <h2>🌱 灵田</h2>

    <div v-if="!lingzhi?.unlocked" class="locked-hint">
      灵植星未解锁，无法使用灵田
    </div>

    <template v-else>
      <!-- 种子选择 -->
      <div class="seed-selector">
        <label>选择种子：</label>
        <select v-model="selectedSeed">
          <option v-for="seed in seedConfigs" :key="seed.id" :value="seed.id">
            {{ seed.name }}（{{ getSeedGrowTime(seed.id) }}，{{ seed.cost.starCoins }}星币，{{ getSeedRequirement(seed.id) }}）
          </option>
        </select>
        <span class="seed-cost">播种：{{ getSeedCost(selectedSeed) }} 星币</span>
      </div>

      <!-- 灵田格子 -->
      <div class="plots-grid">
        <div
          v-for="plot in plots"
          :key="plot.plotId"
          class="plot-card"
          :class="{ planted: plot.seedId, ready: plot.seedId && getProgress(plot) >= 100 }"
        >
          <div class="plot-header">田地 #{{ plot.plotId }}</div>
          <div v-if="plot.seedId" class="plot-info">
            <div class="plot-seed">{{ getSeedName(plot.seedId) }}</div>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: getProgress(plot) + '%' }"></div>
            </div>
            <div class="plot-time">{{ getTimeRemaining(plot) }}</div>
            <button
              v-if="getProgress(plot) >= 100"
              class="btn btn-harvest"
              @click="emit('harvest', plot.plotId)"
            >
              🌾 收获
            </button>
          </div>
          <div v-else class="plot-empty">
            <button
              class="btn btn-plant"
              :disabled="!canPlant(plot)"
              @click="emit('plant', plot.plotId, selectedSeed)"
            >
              🌱 种植
            </button>
          </div>
          <div class="plot-level">
            Lv.{{ getPlotLevel(plot.level) }}
            <button
              v-if="getPlotLevel(plot.level) < 10"
              class="btn btn-upgrade-plot"
              @click="emit('upgradePlot', plot.plotId)"
            >
              ⬆
            </button>
          </div>
        </div>
      </div>

      <!-- 开辟新灵田 -->
      <div v-if="plots.length < 12" class="unlock-section">
        <button
          class="btn btn-unlock"
          :disabled="!canUnlock"
          @click="emit('unlockPlot')"
        >
          开辟灵田（{{ unlockCost }} 星币）
        </button>
        <span class="plot-count">{{ plots.length }} / 12</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.farm-panel { padding: 16px; }
.locked-hint { color: var(--text-dimmer); text-align: center; padding: 40px 0; }
.seed-selector { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
.seed-selector select { padding: 4px 8px; border-radius: 4px; border: 1px solid var(--border-strong); background: var(--bg-body); color: var(--text-primary); }
.seed-cost { color: var(--color-gold-warm); font-size: 13px; }
.plots-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; margin-bottom: 16px; }
.plot-card { background: var(--bg-body); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px; text-align: center; position: relative; }
.plot-card.ready { border-color: var(--color-success); box-shadow: 0 0 8px rgba(76, 175, 80, 0.3); }
.plot-header { font-size: 13px; color: var(--text-dim); margin-bottom: 8px; }
.plot-seed { font-size: 14px; margin-bottom: 6px; }
.progress-bar { height: 6px; background: var(--border-subtle); border-radius: 3px; overflow: hidden; margin-bottom: 4px; }
.progress-fill { height: 100%; background: linear-gradient(90deg, var(--color-success), var(--color-lime)); transition: width 0.3s; }
.plot-time { font-size: 12px; color: var(--text-dim); margin-bottom: 8px; }
.plot-level { position: absolute; top: 8px; right: 8px; font-size: 11px; color: var(--text-dimmer); display: flex; align-items: center; gap: 4px; }
.btn-upgrade-plot { padding: 2px 6px; background: var(--btn-primary); color: #fff; border: none; border-radius: 3px; cursor: pointer; font-size: 10px; }
.btn-upgrade-plot:hover { background: var(--btn-primary-hover); }
.btn { padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 13px; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-plant { background: var(--btn-green); color: #fff; }
.btn-plant:hover { background: var(--btn-green-hover); }
.btn-harvest { background: var(--color-gold-warm); color: var(--bg-body); font-weight: 600; }
.btn-harvest:hover { background: var(--color-gold-hover); }
.unlock-section { display: flex; align-items: center; gap: 12px; }
.btn-unlock { background: var(--btn-primary); color: #fff; }
.btn-unlock:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-unlock:hover:not(:disabled) { background: var(--btn-primary-hover); }
.plot-count { color: var(--text-dim); font-size: 13px; }
</style>

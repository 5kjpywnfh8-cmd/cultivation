<script setup lang="ts">
/**
 * 天气 UI 面板
 *
 * 显示当前星球天气状态、倒计时、特殊天气提示。
 * 化神期及以上解锁天气干预功能，消耗星尘主动触发指定天气。
 * 设计参考：02-星球与资源系统.md
 */
import { computed, ref, watch } from 'vue';
import type { PlayerState, PlanetId, WeatherType } from '../core/GameState';
import type { WeatherSystem } from '../systems/WeatherSystem';
import { INTERVENTION_COST, INTERVENTION_DURATION, REALM_ORDER } from '../systems/WeatherSystem';

const props = defineProps<{
  state: PlayerState;
  weatherSystem: WeatherSystem;
  currentPlanet: PlanetId;
}>();

const selectedWeather = ref<WeatherType>('normal');
const interventionMessage = ref('');
const interventionSuccess = ref(false);

const currentWeather = computed(() => {
  return props.weatherSystem.getCurrentWeather(props.currentPlanet);
});

const weatherConfig = computed(() => {
  return props.weatherSystem.getWeatherConfig(currentWeather.value);
});

const weatherChances = computed(() => {
  return props.weatherSystem.getWeatherChanceInfo(props.currentPlanet);
});

const weatherRemaining = computed(() => {
  return props.state.weather.weatherRemaining[props.currentPlanet] ?? 0;
});

const isSpecialWeather = computed(() => {
  return currentWeather.value !== 'normal';
});

const isInterventionActive = computed(() => {
  return props.weatherSystem.isInterventionActive(props.currentPlanet);
});

/** 检查是否达到化神期 */
const canAccessIntervention = computed(() => {
  const currentIndex = REALM_ORDER.indexOf(props.state.realm.realm);
  const requiredIndex = REALM_ORDER.indexOf('化神');
  return currentIndex >= requiredIndex;
});

/** 当前星球可用的天气列表（排除当前已触发的） */
const availableWeathers = computed(() => {
  const allWeathers = props.weatherSystem.getAvailableWeathers(props.currentPlanet);
  const configs = allWeathers
    .map(w => props.weatherSystem.getWeatherConfig(w))
    .filter((c): c is NonNullable<typeof c> => c != null);
  return configs;
});

/** 当前星尘拥有量 */
const starDustCount = computed(() => {
  return props.state.inventory.items['star_dust']?.quantity ?? 0;
});

/** 干预按钮是否可用 */
const canIntervene = computed(() => {
  if (isInterventionActive.value) return false;
  const check = props.weatherSystem.canInterveneWeather(props.currentPlanet, selectedWeather.value);
  return check.can;
});

const interventionTooltip = computed(() => {
  if (isInterventionActive.value) return '天气干预进行中';
  const check = props.weatherSystem.canInterveneWeather(props.currentPlanet, selectedWeather.value);
  return check.reason ?? '';
});

// 切换星球或天气变化时重置选中天气和消息
watch([() => props.currentPlanet, currentWeather], () => {
  selectedWeather.value = 'normal';
  interventionMessage.value = '';
  interventionSuccess.value = false;
});

function triggerIntervention() {
  interventionMessage.value = '';
  interventionSuccess.value = false;

  const result = props.weatherSystem.interveneWeather(props.currentPlanet, selectedWeather.value);
  if (result.success) {
    interventionSuccess.value = true;
    interventionMessage.value = `成功触发天气干预，持续 ${Math.floor(INTERVENTION_DURATION / 60)} 分钟`;
    // 几秒后自动清除消息
    setTimeout(() => {
      if (interventionSuccess.value) {
        interventionMessage.value = '';
      }
    }, 5000);
  } else {
    interventionSuccess.value = false;
    interventionMessage.value = result.reason ?? '干预失败';
  }
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function weatherOptionLabel(weather: { icon: string; name: string; gatherMultiplier: number }) {
  return `${weather.icon} ${weather.name} (采集×${weather.gatherMultiplier.toFixed(1)})`;
}

function formatChance(chance: number): string {
  return `${Math.round(chance * 100)}%`;
}
</script>

<template>
  <div class="weather-panel" :class="{ special: isSpecialWeather }">
    <div class="weather-icon">{{ weatherConfig?.icon ?? '☀' }}</div>
    <div class="weather-info">
      <span class="weather-name">{{ weatherConfig?.name ?? '晴朗' }}</span>
      <span v-if="isSpecialWeather" class="weather-remaining">
        {{ formatTime(weatherRemaining) }}
        <span v-if="isInterventionActive" class="intervention-badge">干预</span>
      </span>
    </div>
    <div v-if="isSpecialWeather" class="weather-bonus">
      采集 +{{ Math.round(((weatherConfig?.gatherMultiplier ?? 1) - 1) * 100) }}%
    </div>
    <div class="weather-chances">
      <span
        v-for="weather in weatherChances"
        :key="weather.type"
        class="weather-chance"
        :class="{ current: weather.type === currentWeather }"
      >
        {{ weather.icon }} {{ weather.name }} {{ formatChance(weather.chance) }}
      </span>
    </div>

    <!-- 天气干预入口（化神期及以上可见） -->
    <div v-if="canAccessIntervention" class="intervention-section">
      <div class="intervention-divider"></div>
      <div class="intervention-controls">
        <select
          v-model="selectedWeather"
          class="weather-select"
          :disabled="isInterventionActive"
        >
          <option
            v-for="w in availableWeathers"
            :key="w.type"
            :value="w.type"
          >
            {{ weatherOptionLabel(w) }}
          </option>
        </select>
        <button
          class="intervene-btn"
          :disabled="!canIntervene"
          :title="interventionTooltip"
          @click="triggerIntervention"
        >
          <template v-if="isInterventionActive">
            干预中（{{ formatTime(weatherRemaining) }}）
          </template>
          <template v-else>
            触发（星尘×{{ INTERVENTION_COST }}，库存{{ starDustCount }}）
          </template>
        </button>
      </div>
      <div
        v-if="interventionMessage"
        class="intervention-message"
        :class="interventionSuccess ? 'success' : 'error'"
      >
        {{ interventionMessage }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.weather-panel {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-card);
  border-radius: 6px;
  border: 1px solid var(--border-default);
  flex-wrap: wrap;
}

.weather-panel.special {
  border-color: var(--color-warning);
  background: var(--bg-warning);
}

.weather-icon {
  font-size: 20px;
}

.weather-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.weather-name {
  font-size: 14px;
  color: var(--text-light);
}

.weather-remaining {
  font-size: 12px;
  color: var(--color-warning);
}

.intervention-badge {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  font-size: 10px;
  background: var(--accent-cyan);
  color: var(--text-inverse);
  border-radius: 3px;
  vertical-align: middle;
}

.weather-bonus {
  font-size: 12px;
  color: var(--accent-cyan);
  margin-left: auto;
}

.weather-chances {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  width: 100%;
}

.weather-chance {
  padding: 2px 6px;
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-card-alt);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
}

.weather-chance.current {
  color: var(--accent-cyan);
  border-color: var(--accent-cyan);
}

/* 天气干预区域 */
.intervention-section {
  width: 100%;
  margin-top: 4px;
}

.intervention-divider {
  height: 1px;
  background: var(--border-default);
  margin-bottom: 8px;
}

.intervention-controls {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}

.weather-select {
  flex: 1;
  min-width: 120px;
  padding: 4px 8px;
  font-size: 12px;
  background: var(--bg-input);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  border-radius: 4px;
  cursor: pointer;
}

.weather-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.intervene-btn {
  padding: 4px 12px;
  font-size: 12px;
  white-space: nowrap;
  background: var(--accent-cyan);
  color: var(--text-inverse);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.intervene-btn:hover:not(:disabled) {
  opacity: 0.85;
}

.intervene-btn:disabled {
  background: var(--bg-disabled);
  color: var(--text-muted);
  cursor: not-allowed;
}

.intervention-message {
  margin-top: 6px;
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 4px;
}

.intervention-message.success {
  color: var(--accent-cyan);
  background: var(--bg-cyan-subtle, rgba(0, 200, 200, 0.1));
}

.intervention-message.error {
  color: var(--color-danger);
  background: var(--bg-danger-subtle, rgba(200, 50, 50, 0.1));
}
</style>

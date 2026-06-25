<template>
  <div class="tooltip-wrapper" @mouseenter="show" @mouseleave="hide" @mousemove="updatePosition">
    <slot />
    <Teleport to="body">
      <div v-if="visible" class="game-tooltip" :style="tooltipStyle">
        <div class="tooltip-title">{{ title }}</div>
        <div v-if="description" class="tooltip-desc">{{ description }}</div>
        <div v-if="stats && stats.length > 0" class="tooltip-stats">
          <div v-for="stat in stats" :key="stat" class="tooltip-stat">{{ stat }}</div>
        </div>
        <div v-if="usage" class="tooltip-usage">{{ usage }}</div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

defineProps<{
  title: string;
  description?: string;
  stats?: string[];
  usage?: string;
}>();

const visible = ref(false);
const mouseX = ref(0);
const mouseY = ref(0);

const tooltipStyle = computed(() => ({
  left: `${mouseX.value + 12}px`,
  top: `${mouseY.value - 10}px`,
}));

function show() { visible.value = true; }
function hide() { visible.value = false; }
function updatePosition(e: MouseEvent) {
  mouseX.value = e.clientX;
  mouseY.value = e.clientY;
}
</script>

<style scoped>
.tooltip-wrapper {
  display: inline-block;
  position: relative;
}

.game-tooltip {
  position: fixed;
  z-index: 9999;
  background: rgba(20, 20, 40, 0.95);
  border: 1px solid rgba(100, 150, 255, 0.4);
  border-radius: 6px;
  padding: 8px 12px;
  max-width: 280px;
  pointer-events: none;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
}

.tooltip-title {
  font-weight: bold;
  color: var(--text-highlight);
  margin-bottom: 4px;
  font-size: 13px;
}

.tooltip-desc {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.4;
  margin-bottom: 4px;
}

.tooltip-stats {
  border-top: 1px solid rgba(100, 150, 255, 0.2);
  padding-top: 4px;
  margin-bottom: 4px;
}

.tooltip-stat {
  color: var(--color-success-light);
  font-size: 12px;
  line-height: 1.5;
}

.tooltip-usage {
  color: var(--color-gold);
  font-size: 11px;
  font-style: italic;
  border-top: 1px solid rgba(100, 150, 255, 0.2);
  padding-top: 4px;
}
</style>

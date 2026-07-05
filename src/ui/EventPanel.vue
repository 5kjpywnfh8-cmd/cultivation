<script setup lang="ts">
/**
 * 事件系统面板
 *
 * 展示活跃效果、进度事件、可主动触发事件
 */
import type { EventSystem } from '../systems/EventSystem';

defineProps<{
  eventSystem: EventSystem;
}>();

const emit = defineEmits<{
  triggerEvent: [eventId: string];
}>();

function handleTrigger(eventId: string) {
  emit('triggerEvent', eventId);
}
</script>

<template>
  <div class="panel event-panel">
    <h3>🎲 事件系统</h3>
    <div class="event-sections">
      <!-- 活跃效果 -->
      <div class="event-section">
        <h4>活跃效果（{{ eventSystem.getActiveEffects().length }}）</h4>
        <div v-if="eventSystem.getActiveEffects().length === 0" class="empty-hint">暂无活跃效果</div>
        <div v-for="active in eventSystem.getActiveEffects()" :key="active.eventId + active.effect.type" class="effect-card">
          <span class="effect-name">{{ active.eventName }}</span>
          <span class="effect-desc">{{ active.effect.description }}</span>
          <span class="effect-timer">{{ Math.ceil(active.remainingTime / 1000 / 60) }}分钟</span>
        </div>
      </div>

      <!-- 进度事件 -->
      <div class="event-section">
        <h4>进度事件</h4>
        <div v-for="event in eventSystem.getProgressEvents()" :key="event.id" class="progress-event-card">
          <div class="event-header">
            <span class="event-name">{{ event.name }}</span>
            <span class="event-status" :class="event.status">{{ event.status === 'completed' ? '已完成' : '进行中' }}</span>
          </div>
          <div class="event-desc">{{ event.description }}</div>
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: Math.min(100, (event.progress / event.target) * 100) + '%' }"></div>
            <span class="progress-text">{{ event.progress }}/{{ event.target }}</span>
          </div>
        </div>
      </div>

      <!-- 可主动触发事件 -->
      <div class="event-section">
        <h4>可主动触发事件</h4>
        <div v-for="info in eventSystem.getActiveEventRequirements()" :key="info.eventId" class="active-event-card">
          <div class="event-header">
            <span class="event-name">{{ info.eventName }}</span>
            <button
              class="btn-sm"
              @click="handleTrigger(info.eventId)"
              :disabled="info.status === 'active' || info.cooldownRemaining > 0 || !info.hasItem"
            >
              {{ info.status === 'active' ? '进行中' : info.cooldownRemaining > 0 ? '冷却中' : !info.hasItem ? '缺少道具' : '触发' }}
            </button>
          </div>
          <div class="event-desc">{{ info.description }}</div>
          <div class="event-requirement" :class="{ 'has-item': info.hasItem }">
            <span>需要道具：{{ info.requiredItem }} x{{ info.requiredItemCount }}</span>
            <span>持有：{{ info.currentCount }}</span>
          </div>
          <div v-if="info.cooldownRemaining > 0" class="event-cooldown">
            冷却剩余：{{ Math.ceil(info.cooldownRemaining / 1000 / 60) }}分钟
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.event-panel {
  padding: 16px;
  color: var(--text, #eee);
}
.event-panel h3 {
  margin: 0 0 16px;
  font-size: 16px;
}
.event-sections {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.event-section h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--text-dim, #aaa);
}
.empty-hint {
  font-size: 13px;
  color: var(--text-muted, #888);
  padding: 8px;
}
.effect-card {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 8px 12px;
  background: rgba(255,255,255,0.04);
  border-radius: 6px;
  margin-bottom: 4px;
}
.effect-name { font-weight: 600; font-size: 13px; }
.effect-desc { flex: 1; font-size: 12px; color: var(--text-dim); }
.effect-timer { font-size: 12px; color: var(--color-accent); }
.progress-event-card, .active-event-card {
  padding: 10px 12px;
  background: rgba(255,255,255,0.04);
  border-radius: 6px;
  margin-bottom: 6px;
}
.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}
.event-name { font-weight: 600; font-size: 13px; }
.event-status { font-size: 11px; padding: 2px 6px; border-radius: 4px; }
.event-status.active { background: rgba(52,152,219,0.2); color: #3498db; }
.event-status.completed { background: rgba(46,204,113,0.2); color: #2ecc71; }
.event-desc { font-size: 12px; color: var(--text-dim); margin-bottom: 6px; }
.progress-bar {
  height: 20px; background: rgba(255,255,255,0.08); border-radius: 10px;
  position: relative; overflow: hidden;
}
.progress-fill {
  height: 100%; background: var(--accent, #e8b84b); border-radius: 10px;
  transition: width 0.3s;
}
.progress-text {
  position: absolute; inset: 0; display: flex; align-items: center;
  justify-content: center; font-size: 11px; font-weight: 600; color: #fff;
}
.btn-sm {
  background: var(--accent, #e8b84b); color: #1a1a2e;
  border: none; border-radius: 4px; padding: 4px 10px;
  cursor: pointer; font-size: 12px; font-weight: 600;
}
.btn-sm:disabled { opacity: 0.4; cursor: default; }
.event-requirement { font-size: 12px; color: var(--text-muted); display: flex; gap: 16px; }
.event-requirement.has-item { color: var(--color-success); }
.event-cooldown { font-size: 11px; color: var(--color-warning); margin-top: 4px; }
</style>

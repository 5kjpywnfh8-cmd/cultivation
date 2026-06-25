<script setup lang="ts">
/**
 * Toast 通知组件
 *
 * 支持 info/success/error/warning 四种类型，
 * 自动消失，可手动关闭，支持堆叠。
 */

interface ToastItem {
  id: number;
  text: string;
  type: 'info' | 'success' | 'error' | 'warning';
}

defineProps<{
  messages: ToastItem[];
}>();

const emit = defineEmits<{
  (e: 'dismiss', id: number): void;
}>();

function typeIcon(type: ToastItem['type']): string {
  switch (type) {
    case 'success': return '✓';
    case 'error': return '✕';
    case 'warning': return '⚠';
    default: return 'ℹ';
  }
}
</script>

<template>
  <div class="toast-container" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="msg in messages"
        :key="msg.id"
        :class="['toast', `toast-${msg.type}`]"
        role="alert"
        @click="emit('dismiss', msg.id)"
      >
        <span class="toast-icon">{{ typeIcon(msg.type) }}</span>
        <span class="toast-text">{{ msg.text }}</span>
        <button class="toast-close" @click.stop="emit('dismiss', msg.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 60px;
  right: 16px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  transition: opacity 0.2s;
}

.toast:hover {
  opacity: 0.9;
}

.toast-icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: bold;
  border-radius: 50%;
}

.toast-text {
  flex: 1;
  line-height: 1.4;
}

.toast-close {
  flex-shrink: 0;
  background: none;
  border: none;
  color: inherit;
  opacity: 0.5;
  cursor: pointer;
  font-size: 16px;
  padding: 0 2px;
  line-height: 1;
}

.toast-close:hover {
  opacity: 1;
}

/* 类型样式 */
.toast-info {
  background: var(--bg-card);
  color: var(--text-light);
  border: 1px solid var(--border-default);
}

.toast-info .toast-icon {
  background: var(--bg-info-strong);
  color: var(--accent-blue-light);
}

.toast-success {
  background: var(--bg-success);
  color: var(--color-success);
  border: 1px solid var(--bg-success-strong);
}

.toast-success .toast-icon {
  background: var(--bg-success-strong);
  color: var(--color-success);
}

.toast-error {
  background: var(--bg-danger);
  color: var(--color-danger);
  border: 1px solid var(--bg-danger-stronger);
}

.toast-error .toast-icon {
  background: var(--bg-danger-stronger);
  color: var(--color-danger);
}

.toast-warning {
  background: var(--bg-warning);
  color: var(--color-warning);
  border: 1px solid var(--bg-warning-strong);
}

.toast-warning .toast-icon {
  background: var(--bg-warning-strong);
  color: var(--color-warning);
}

/* 动画 */
.toast-enter-active {
  animation: toast-in 0.3s ease;
}

.toast-leave-active {
  animation: toast-out 0.2s ease forwards;
}

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateX(20px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes toast-out {
  from {
    opacity: 1;
    transform: translateX(0);
  }
  to {
    opacity: 0;
    transform: translateX(20px);
  }
}

/* 响应式：手机 */
@media (max-width: 768px) {
  .toast-container {
    top: auto;
    bottom: 70px;
    right: 8px;
    left: 8px;
    max-width: none;
  }
}
</style>

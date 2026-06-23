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
  duration?: number;
}

defineProps<{
  messages: ToastItem[];
}>();

const emit = defineEmits<{
  (e: 'dismiss', id: number): void;
}>();

function typeIcon(type: string): string {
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
  background: #1e2a4a;
  color: #e0e0e0;
  border: 1px solid #2a2a4a;
}

.toast-info .toast-icon {
  background: #3a5a8a;
  color: #a0c4ff;
}

.toast-success {
  background: #1a3a2a;
  color: #6bcb77;
  border: 1px solid #2a5a3a;
}

.toast-success .toast-icon {
  background: #2a5a3a;
  color: #6bcb77;
}

.toast-error {
  background: #3a1a1a;
  color: #ff6b6b;
  border: 1px solid #5a2a2a;
}

.toast-error .toast-icon {
  background: #5a2a2a;
  color: #ff6b6b;
}

.toast-warning {
  background: #3a3a1a;
  color: #ffd93d;
  border: 1px solid #5a5a2a;
}

.toast-warning .toast-icon {
  background: #5a5a2a;
  color: #ffd93d;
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

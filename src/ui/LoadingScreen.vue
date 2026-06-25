<script setup lang="ts">
/**
 * 加载动画组件
 *
 * 全屏加载遮罩，带旋转星辰动画和进度提示。
 */
defineProps<{
  progress?: string;
  visible: boolean;
}>();
</script>

<template>
  <Transition name="loading">
    <div v-if="visible" class="loading-screen">
      <div class="loading-content">
        <div class="loading-spinner">
          <div class="spinner-ring"></div>
          <div class="spinner-icon">✦</div>
        </div>
        <h2 class="loading-title">星渊仙途</h2>
        <p class="loading-text">{{ progress ?? '正在加载...' }}</p>
        <div class="loading-bar">
          <div class="loading-bar-fill"></div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.loading-screen {
  position: fixed;
  inset: 0;
  background: var(--bg-deep);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.loading-content {
  text-align: center;
}

.loading-spinner {
  position: relative;
  width: 80px;
  height: 80px;
  margin: 0 auto 24px;
}

.spinner-ring {
  position: absolute;
  inset: 0;
  border: 3px solid transparent;
  border-top: 3px solid var(--accent-cyan);
  border-right: 3px solid var(--quality-epic);
  border-radius: 50%;
  animation: spin 1.2s linear infinite;
}

.spinner-icon {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  color: var(--color-warning);
  animation: pulse-icon 2s ease-in-out infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@keyframes pulse-icon {
  0%, 100% { opacity: 0.6; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.1); }
}

.loading-title {
  font-size: 28px;
  color: var(--accent-cyan);
  margin-bottom: 12px;
  letter-spacing: 4px;
  text-shadow: 0 0 20px rgba(100, 255, 218, 0.4);
}

.loading-text {
  color: var(--text-secondary);
  font-size: 14px;
  margin-bottom: 20px;
}

.loading-bar {
  width: 200px;
  height: 3px;
  background: var(--bg-card);
  border-radius: 2px;
  margin: 0 auto;
  overflow: hidden;
}

.loading-bar-fill {
  width: 40%;
  height: 100%;
  background: linear-gradient(90deg, var(--accent-cyan), var(--quality-epic), var(--accent-cyan));
  background-size: 200% 100%;
  border-radius: 2px;
  animation: loading-slide 1.5s ease-in-out infinite;
}

@keyframes loading-slide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(350%); }
}

/* 过渡动画 */
.loading-enter-active {
  transition: opacity 0.3s ease;
}

.loading-leave-active {
  transition: opacity 0.5s ease;
}

.loading-enter-from,
.loading-leave-to {
  opacity: 0;
}
</style>

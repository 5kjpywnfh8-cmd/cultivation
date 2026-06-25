<script setup lang="ts">
/**
 * 新手引导 UI 面板（增强版）
 *
 * 功能：
 * - 引导气泡高亮对应 UI 元素
 * - 进度条和步骤指示
 * - 可跳过、可重播
 * - 首次进入系统时自动弹出
 */
import { computed, watch, ref, nextTick } from 'vue';
import type { TutorialSystem } from '../systems/TutorialSystem';

const props = defineProps<{
  tutorialSystem: TutorialSystem;
}>();

const emit = defineEmits<{
  skip: [];
  next: [];
  replay: [];
}>();

const currentStep = computed(() => props.tutorialSystem.getCurrentStep());
const progress = computed(() => props.tutorialSystem.getProgress());
const isCompleted = computed(() => props.tutorialSystem.isCompleted());
const steps = computed(() => props.tutorialSystem.steps);

const highlightStyle = ref<Record<string, string>>({});

/** 计算高亮位置 */
function updateHighlight() {
  if (!currentStep.value || isCompleted.value) {
    highlightStyle.value = { display: 'none' };
    return;
  }

  const target = currentStep.value.target;
  if (!target) {
    highlightStyle.value = { display: 'none' };
    return;
  }

  nextTick(() => {
    const el = document.querySelector(target);
    if (el) {
      const rect = el.getBoundingClientRect();
      highlightStyle.value = {
        position: 'fixed',
        left: `${rect.left - 4}px`,
        top: `${rect.top - 4}px`,
        width: `${rect.width + 8}px`,
        height: `${rect.height + 8}px`,
        border: '2px solid #64ffda',
        borderRadius: '6px',
        boxShadow: '0 0 12px rgba(100, 255, 218, 0.4)',
        pointerEvents: 'none',
        zIndex: '999',
        transition: 'all 0.3s ease',
      };
    } else {
      highlightStyle.value = { display: 'none' };
    }
  });
}

watch(currentStep, updateHighlight, { immediate: true });
watch(isCompleted, (val) => {
  if (val) {
    highlightStyle.value = { display: 'none' };
  }
});

function handleSkip() {
  emit('skip');
  highlightStyle.value = { display: 'none' };
}

function handleNext() {
  emit('next');
}

/** 步骤完成状态 */
function isStepDone(index: number): boolean {
  return steps.value[index]?.completed ?? false;
}
</script>

<template>
  <!-- 高亮框 -->
  <div v-if="!isCompleted" :style="highlightStyle"></div>

  <!-- 引导面板 -->
  <Transition name="tutorial">
    <div v-if="!isCompleted && currentStep" class="tutorial-panel">
      <div class="tutorial-header">
        <span class="tutorial-title">📖 新手引导</span>
        <button class="btn-skip" @click="handleSkip">跳过引导</button>
      </div>

      <!-- 步骤指示器 -->
      <div class="step-indicators">
        <div
          v-for="(step, i) in steps"
          :key="step.id"
          class="step-dot"
          :class="{
            done: isStepDone(i),
            current: i === props.tutorialSystem.currentStepIndex,
          }"
          :title="step.title"
        >
          {{ isStepDone(i) ? '✓' : i + 1 }}
        </div>
      </div>

      <div class="tutorial-progress">
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progress + '%' }"></div>
        </div>
        <span class="progress-text">{{ progress }}%</span>
      </div>

      <div class="tutorial-content">
        <h3 class="step-title">{{ currentStep.title }}</h3>
        <p class="step-description">{{ currentStep.description }}</p>
        <div class="step-action">
          <span class="action-icon">👉</span>
          <span class="action-text">{{ currentStep.action }}</span>
        </div>
      </div>

      <button class="btn-next" @click="handleNext">
        {{ currentStep.id === 7 ? '🎉 完成引导' : '下一步 →' }}
      </button>
    </div>
  </Transition>

</template>

<style scoped>
.tutorial-panel {
  position: fixed;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--bg-card, var(--bg-card));
  border: 2px solid var(--accent-primary, var(--accent-cyan));
  border-radius: var(--radius-xl, 12px);
  padding: var(--space-lg, 16px);
  min-width: 340px;
  max-width: 480px;
  z-index: 1000;
  box-shadow: var(--shadow-lg, 0 8px 32px rgba(0, 0, 0, 0.5));
}

.tutorial-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-md, 12px);
}

.tutorial-title {
  font-size: var(--font-lg, 16px);
  color: var(--accent-primary, var(--accent-cyan));
  font-weight: bold;
}

.btn-skip {
  background: none;
  border: 1px solid var(--border-default, var(--border-default));
  border-radius: var(--radius-sm, 4px);
  padding: 4px 12px;
  color: var(--text-secondary, var(--text-secondary));
  font-size: var(--font-sm, 12px);
}

.btn-skip:hover {
  border-color: var(--border-danger, var(--color-danger));
  color: var(--border-danger, var(--color-danger));
}

.step-indicators {
  display: flex;
  gap: 6px;
  margin-bottom: var(--space-sm, 8px);
  justify-content: center;
}

.step-dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: bold;
  background: var(--border-default, var(--border-default));
  color: var(--text-muted, var(--text-muted));
  transition: all var(--transition-normal, 0.2s);
}

.step-dot.done {
  background: var(--color-success, var(--color-success));
  color: #fff;
}

.step-dot.current {
  background: var(--accent-primary, var(--accent-cyan));
  color: var(--text-inverse, var(--bg-body));
  box-shadow: 0 0 8px rgba(100, 255, 218, 0.4);
}

.tutorial-progress {
  display: flex;
  align-items: center;
  gap: var(--space-sm, 8px);
  margin-bottom: var(--space-md, 12px);
}

.progress-bar {
  flex: 1;
  height: 6px;
  background: var(--border-default, var(--border-default));
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent-primary, var(--accent-cyan));
  border-radius: 3px;
  transition: width 0.3s;
}

.progress-text {
  font-size: var(--font-sm, 12px);
  color: var(--text-secondary, var(--text-secondary));
  min-width: 36px;
  text-align: right;
}

.tutorial-content {
  margin-bottom: var(--space-md, 12px);
}

.step-title {
  font-size: 18px;
  color: var(--text-primary, var(--text-light));
  margin-bottom: var(--space-sm, 8px);
}

.step-description {
  font-size: var(--font-md, 14px);
  color: var(--text-secondary, var(--text-secondary));
  margin-bottom: var(--space-sm, 8px);
  line-height: 1.5;
}

.step-action {
  display: flex;
  align-items: center;
  gap: var(--space-sm, 8px);
  background: var(--bg-success-strong);
  padding: 8px 12px;
  border-radius: var(--radius-md, 6px);
}

.action-icon {
  font-size: 16px;
}

.action-text {
  font-size: var(--font-md, 14px);
  color: var(--accent-primary, var(--accent-cyan));
}

.btn-next {
  width: 100%;
  padding: 10px;
  background: var(--accent-primary, var(--accent-cyan));
  border: none;
  border-radius: var(--radius-md, 6px);
  color: var(--text-inverse, var(--bg-body));
  font-size: var(--font-md, 14px);
  font-weight: bold;
}

.btn-next:hover {
  background: var(--accent-cyan);
}

/* 过渡动画 */
.tutorial-enter-active {
  transition: all 0.3s ease;
}

.tutorial-leave-active {
  transition: all 0.2s ease;
}

.tutorial-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}

.tutorial-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(10px);
}
</style>

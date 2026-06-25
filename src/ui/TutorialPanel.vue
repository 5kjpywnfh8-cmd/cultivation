<script setup lang="ts">
/**
 * 新手引导 UI 面板（增强版）
 *
 * 功能：
 * - 引导气泡高亮对应 UI 元素（遮罩层只显示目标区域）
 * - 气泡自动定位到目标元素附近（上方/下方）
 * - 目标不在视口时自动导航到对应面板
 * - 进度条和步骤指示
 * - 可跳过、可重播
 */
import { computed, watch, ref, nextTick, onUnmounted } from 'vue';
import type { TutorialSystem } from '../systems/TutorialSystem';

const props = defineProps<{
  tutorialSystem: TutorialSystem;
}>();

const emit = defineEmits<{
  skip: [];
  next: [];
  replay: [];
  navigate: [routeId: string];
}>();

const currentStep = computed(() => props.tutorialSystem.getCurrentStep());
const progress = computed(() => props.tutorialSystem.getProgress());
const isCompleted = computed(() => props.tutorialSystem.isCompleted());
const steps = computed(() => props.tutorialSystem.steps);

const highlightStyle = ref<Record<string, string>>({});
const bubbleStyle = ref<Record<string, string>>({});
const bubbleArrowClass = ref('');
const isPositioned = ref(false);

/** 目标元素到面板的映射，用于自动导航 */
const TARGET_TO_ROUTE: Record<string, string> = {
  '.realm-panel': 'realm',
  '.btn-breakthrough': 'realm',
  '[data-route="planet"]': 'planet',
  '.btn-collect': 'planet',
  '.btn-build': 'planet',
  '[data-route="equipment"]': 'equipment',
  '.craft-section': 'equipment',
  '.btn-craft': 'equipment',
  '[data-route="enhance"]': 'enhance',
  '.btn-enhance': 'enhance',
  '[data-route="combat"]': 'combat',
  '[data-route="shop"]': 'shop',
  '[data-route="skill"]': 'skill',
  '[data-route="dungeon"]': 'dungeon',
};

/** 尝试自动导航到目标所在面板 */
function tryAutoNavigate(target: string) {
  const route = TARGET_TO_ROUTE[target];
  if (route) {
    emit('navigate', route);
  }
}

/** 计算高亮和气泡位置 */
function updatePositions() {
  if (!currentStep.value || isCompleted.value) {
    highlightStyle.value = { display: 'none' };
    isPositioned.value = false;
    return;
  }

  const target = currentStep.value.target;
  if (!target) {
    highlightStyle.value = { display: 'none' };
    isPositioned.value = false;
    return;
  }

  nextTick(() => {
    const el = document.querySelector(target);
    if (!el) {
      highlightStyle.value = { display: 'none' };
      isPositioned.value = false;
      tryAutoNavigate(target);
      return;
    }

    // 确保目标元素在可视区域内
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });

    const rect = el.getBoundingClientRect();
    const gap = 4;
    const bubbleHeight = 220;
    const padding = 12;

    // 高亮框 + 遮罩层
    highlightStyle.value = {
      position: 'fixed',
      left: `${rect.left - gap}px`,
      top: `${rect.top - gap}px`,
      width: `${rect.width + gap * 2}px`,
      height: `${rect.height + gap * 2}px`,
      border: '2px solid #64ffda',
      borderRadius: '6px',
      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45), 0 0 12px rgba(100, 255, 218, 0.4)',
      pointerEvents: 'none',
      zIndex: '999',
      transition: 'all 0.3s ease',
    };

    // 智能定位气泡
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom - padding;
    const spaceAbove = rect.top - padding;

    let bubbleTop: number;
    let arrowClass: string;

    if (spaceBelow >= bubbleHeight) {
      bubbleTop = rect.bottom + padding + 10;
      arrowClass = 'arrow-top';
    } else if (spaceAbove >= bubbleHeight) {
      bubbleTop = rect.top - bubbleHeight - padding - 10;
      arrowClass = 'arrow-bottom';
    } else {
      bubbleTop = Math.max(padding, viewportH / 2 - bubbleHeight / 2);
      arrowClass = '';
    }

    const bubbleWidth = 380;
    let bubbleLeft = rect.left + rect.width / 2 - bubbleWidth / 2;
    bubbleLeft = Math.max(padding, Math.min(bubbleLeft, window.innerWidth - bubbleWidth - padding));

    bubbleArrowClass.value = arrowClass;
    isPositioned.value = true;
    bubbleStyle.value = {
      position: 'fixed',
      left: `${bubbleLeft}px`,
      top: `${bubbleTop}px`,
      width: `${bubbleWidth}px`,
      zIndex: '1001',
    };
  });
}

watch(currentStep, updatePositions, { immediate: true });

watch(isCompleted, (val) => {
  if (val) {
    highlightStyle.value = { display: 'none' };
    isPositioned.value = false;
  }
});

function handleResize() {
  updatePositions();
}
window.addEventListener('resize', handleResize);
onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
});

function handleSkip() {
  emit('skip');
  highlightStyle.value = { display: 'none' };
}

function handleNext() {
  emit('next');
}

function isStepDone(index: number): boolean {
  return steps.value[index]?.completed ?? false;
}
</script>

<template>
  <!-- 高亮遮罩框 -->
  <div v-if="!isCompleted && currentStep" :style="highlightStyle"></div>

  <!-- 引导气泡（单实例，根据是否有定位切换样式） -->
  <Transition name="tutorial">
    <div
      v-if="!isCompleted && currentStep"
      class="tutorial-bubble"
      :class="[bubbleArrowClass, { 'tutorial-center': !isPositioned }]"
      :style="isPositioned ? bubbleStyle : undefined"
    >
      <div class="tutorial-header">
        <span class="tutorial-title">📖 新手引导</span>
        <button class="btn-skip" @click="handleSkip">跳过</button>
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
        <p v-if="currentStep.hint" class="step-hint">{{ currentStep.hint }}</p>
      </div>

      <button class="btn-next" @click="handleNext">
        {{ currentStep.id === 7 ? '🎉 完成引导' : '下一步 →' }}
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.tutorial-bubble {
  background: var(--bg-card);
  border: 2px solid var(--accent-primary, #64ffda);
  border-radius: var(--radius-xl, 12px);
  padding: var(--space-lg, 16px);
  box-shadow: var(--shadow-lg, 0 8px 32px rgba(0, 0, 0, 0.5));
}

/* 无定位时居中 */
.tutorial-center {
  position: fixed;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  min-width: 340px;
  max-width: 480px;
}

/* 气泡箭头 */
.tutorial-bubble.arrow-top::before {
  content: '';
  position: absolute;
  top: -8px;
  left: 24px;
  width: 0;
  height: 0;
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-bottom: 8px solid var(--accent-primary, #64ffda);
}

.tutorial-bubble.arrow-bottom::before {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 24px;
  width: 0;
  height: 0;
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-top: 8px solid var(--accent-primary, #64ffda);
}

.tutorial-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-md, 12px);
}

.tutorial-title {
  font-size: var(--font-lg, 16px);
  color: var(--accent-primary, #64ffda);
  font-weight: bold;
}

.btn-skip {
  background: none;
  border: 1px solid var(--border-default, #3a3a5c);
  border-radius: var(--radius-sm, 4px);
  padding: 4px 12px;
  color: var(--text-secondary, #9a9ab0);
  font-size: var(--font-sm, 12px);
  cursor: pointer;
}

.btn-skip:hover {
  border-color: var(--color-danger, #e74c3c);
  color: var(--color-danger, #e74c3c);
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
  background: var(--border-default, #3a3a5c);
  color: var(--text-muted, #6a6a8a);
  transition: all 0.2s;
}

.step-dot.done {
  background: var(--color-success, #2ecc71);
  color: #fff;
}

.step-dot.current {
  background: var(--accent-primary, #64ffda);
  color: var(--bg-body, #1a1a2e);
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
  background: var(--border-default, #3a3a5c);
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent-primary, #64ffda);
  border-radius: 3px;
  transition: width 0.3s;
}

.progress-text {
  font-size: var(--font-sm, 12px);
  color: var(--text-secondary, #9a9ab0);
  min-width: 36px;
  text-align: right;
}

.tutorial-content {
  margin-bottom: var(--space-md, 12px);
}

.step-title {
  font-size: 18px;
  color: var(--text-primary, #ecf0f1);
  margin-bottom: var(--space-sm, 8px);
}

.step-description {
  font-size: var(--font-md, 14px);
  color: var(--text-secondary, #9a9ab0);
  margin-bottom: var(--space-sm, 8px);
  line-height: 1.5;
}

.step-action {
  display: flex;
  align-items: center;
  gap: var(--space-sm, 8px);
  background: rgba(100, 255, 218, 0.08);
  padding: 8px 12px;
  border-radius: var(--radius-md, 6px);
  border: 1px solid rgba(100, 255, 218, 0.15);
}

.action-icon {
  font-size: 16px;
}

.action-text {
  font-size: var(--font-md, 14px);
  color: var(--accent-primary, #64ffda);
}

.step-hint {
  font-size: var(--font-sm, 12px);
  color: var(--text-muted, #6a6a8a);
  margin-top: var(--space-sm, 8px);
  font-style: italic;
}

.btn-next {
  width: 100%;
  padding: 10px;
  background: var(--accent-primary, #64ffda);
  border: none;
  border-radius: var(--radius-md, 6px);
  color: var(--bg-body, #1a1a2e);
  font-size: var(--font-md, 14px);
  font-weight: bold;
  cursor: pointer;
  transition: opacity 0.2s;
}

.btn-next:hover {
  opacity: 0.85;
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
  transform: translateY(12px);
}

.tutorial-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.tutorial-center.tutorial-enter-from {
  transform: translateX(-50%) translateY(12px);
}

.tutorial-center.tutorial-leave-to {
  transform: translateX(-50%) translateY(6px);
}
</style>

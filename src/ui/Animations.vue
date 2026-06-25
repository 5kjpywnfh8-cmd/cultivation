<script setup lang="ts">
/**
 * 动画与过渡效果组件库
 *
 * 提供：
 * - 骨架屏（SkeletonBlock / SkeletonText / SkeletonCircle）
 * - 全局过渡动画 CSS（页面切换 300ms / 面板弹出 200ms）
 *
 * 用法：
 * 1. 骨架屏：直接引入 SkeletonBlock/SkeletonText/SkeletonCircle 组件
 * 2. 过渡动画：引入后使用 <Transition name="page-fade"> 或 <Transition name="panel-popup">
 */

interface Props {
  /** 骨架屏模式：展示不同类型的骨架屏示例 */
  variant?: 'block' | 'text' | 'circle' | 'card' | 'list' | 'panel';
  /** 行数（text/list 模式下） */
  lines?: number;
  /** 宽度（支持 CSS 值） */
  width?: string;
  /** 高度（支持 CSS 值） */
  height?: string;
}

withDefaults(defineProps<Props>(), {
  variant: 'block',
  lines: 3,
  width: '100%',
  height: '20px',
});
</script>

<template>
  <!-- 基础块状骨架 -->
  <div v-if="variant === 'block'" class="skeleton-block" :style="{ width, height }" />

  <!-- 文本行骨架 -->
  <div v-else-if="variant === 'text'" class="skeleton-text-group">
    <div
      v-for="i in lines"
      :key="i"
      class="skeleton-text"
      :style="{ width: i === lines ? '60%' : width }"
    />
  </div>

  <!-- 圆形骨架（头像等） -->
  <div v-else-if="variant === 'circle'" class="skeleton-circle" :style="{ width, height: width }" />

  <!-- 卡片骨架 -->
  <div v-else-if="variant === 'card'" class="skeleton-card">
    <div class="skeleton-card-header">
      <div class="skeleton-circle" style="width: 40px; height: 40px" />
      <div class="skeleton-text-group" style="flex: 1; gap: 6px">
        <div class="skeleton-text" style="width: 50%" />
        <div class="skeleton-text" style="width: 30%" />
      </div>
    </div>
    <div class="skeleton-block" style="width: 100%; height: 120px" />
    <div class="skeleton-text-group" style="gap: 6px">
      <div class="skeleton-text" style="width: 100%" />
      <div class="skeleton-text" style="width: 80%" />
      <div class="skeleton-text" style="width: 65%" />
    </div>
  </div>

  <!-- 列表骨架 -->
  <div v-else-if="variant === 'list'" class="skeleton-list">
    <div v-for="i in lines" :key="i" class="skeleton-list-item">
      <div class="skeleton-circle" style="width: 32px; height: 32px" />
      <div class="skeleton-text-group" style="flex: 1; gap: 4px">
        <div class="skeleton-text" style="width: 70%" />
        <div class="skeleton-text" style="width: 45%; height: 12px" />
      </div>
    </div>
  </div>

  <!-- 面板骨架（完整面板占位） -->
  <div v-else-if="variant === 'panel'" class="skeleton-panel">
    <div class="skeleton-panel-header">
      <div class="skeleton-text" style="width: 120px; height: 24px" />
    </div>
    <div class="skeleton-panel-body">
      <div class="skeleton-card">
        <div class="skeleton-card-header">
          <div class="skeleton-circle" style="width: 36px; height: 36px" />
          <div class="skeleton-text-group" style="flex: 1; gap: 6px">
            <div class="skeleton-text" style="width: 55%" />
            <div class="skeleton-text" style="width: 35%" />
          </div>
        </div>
        <div class="skeleton-block" style="width: 100%; height: 80px" />
      </div>
      <div class="skeleton-card">
        <div class="skeleton-block" style="width: 100%; height: 60px" />
        <div class="skeleton-text-group" style="gap: 6px">
          <div class="skeleton-text" style="width: 90%" />
          <div class="skeleton-text" style="width: 70%" />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* ============================================================
 * 骨架屏基础样式（非 scoped，供子组件复用）
 * ============================================================ */

.skeleton-block {
  background: linear-gradient(
    90deg,
    var(--bg-card) 25%,
    var(--bg-card-hover) 37%,
    var(--bg-card) 63%
  );
  background-size: 400% 100%;
  border-radius: var(--radius-md);
  animation: skeleton-shimmer 1.4s ease-in-out infinite;
}

.skeleton-text {
  height: 16px;
  background: linear-gradient(
    90deg,
    var(--bg-card) 25%,
    var(--bg-card-hover) 37%,
    var(--bg-card) 63%
  );
  background-size: 400% 100%;
  border-radius: var(--radius-sm);
  animation: skeleton-shimmer 1.4s ease-in-out infinite;
}

.skeleton-circle {
  border-radius: 50%;
  background: linear-gradient(
    90deg,
    var(--bg-card) 25%,
    var(--bg-card-hover) 37%,
    var(--bg-card) 63%
  );
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.4s ease-in-out infinite;
  flex-shrink: 0;
}

.skeleton-text-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-card-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton-list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
}

.skeleton-panel {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.skeleton-panel-header {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-default);
}

.skeleton-panel-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@keyframes skeleton-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

/* ============================================================
 * 页面切换过渡动画（300ms）
 *
 * 用法：<Transition name="page-fade" mode="out-in">...</Transition>
 * ============================================================ */

.page-fade-enter-active,
.page-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.page-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.page-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ============================================================
 * 面板弹出过渡动画（200ms）
 *
 * 用法：<Transition name="panel-popup">...</Transition>
 * 适用于：弹窗、下拉菜单、悬浮面板等
 * ============================================================ */

.panel-popup-enter-active,
.panel-popup-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.panel-popup-enter-from {
  opacity: 0;
  transform: scale(0.95) translateY(6px);
}

.panel-popup-leave-to {
  opacity: 0;
  transform: scale(0.95) translateY(6px);
}

/* ============================================================
 * 遮罩层淡入淡出（200ms）
 *
 * 用法：<Transition name="overlay-fade">...</Transition>
 * 适用于：半透明遮罩层
 * ============================================================ */

.overlay-fade-enter-active,
.overlay-fade-leave-active {
  transition: opacity 0.2s ease;
}

.overlay-fade-enter-from,
.overlay-fade-leave-to {
  opacity: 0;
}

/* ============================================================
 * 列表项动画（TransitionGroup 用）
 *
 * 用法：<TransitionGroup name="list-item" tag="div">...</TransitionGroup>
 * ============================================================ */

.list-item-enter-active {
  transition: all 0.3s ease;
}

.list-item-leave-active {
  transition: all 0.2s ease;
}

.list-item-enter-from {
  opacity: 0;
  transform: translateX(-12px);
}

.list-item-leave-to {
  opacity: 0;
  transform: translateX(12px);
}

.list-item-move {
  transition: transform 0.3s ease;
}

/* ============================================================
 * 数值跳动动画
 *
 * 用法：<span class="anim-value-bump">123</span>
 * 适用于：数值变化时的视觉反馈
 * ============================================================ */

.anim-value-bump {
  animation: value-bump 0.3s ease;
}

@keyframes value-bump {
  0% { transform: scale(1); }
  40% { transform: scale(1.15); }
  100% { transform: scale(1); }
}
</style>

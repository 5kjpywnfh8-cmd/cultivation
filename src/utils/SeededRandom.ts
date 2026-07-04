/**
 * 星渊仙途 - 种子随机数生成器
 *
 * 简易 LCG 实现：可序列化、确定性，同一种子必然产出相同序列。
 * 用于地图生成等需要"存档可重现"的随机场景。
 *
 * 设计参考：14-探索系统设计.md
 */

/** 简易 LCG 种子随机数生成器 */
export class SeededRandom {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed & 0x7fffffff;
  }

  /** 返回 [0, 1) */
  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  /** 返回 [min, max) 整数 */
  nextInt(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min));
  }

  /** 获取当前种子（用于存档调试） */
  getSeed(): number {
    return this.seed;
  }
}

/** 简单哈希：字符串 → 正整数种子（避免 0） */
export function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & 0xffffffff;
  }
  return Math.abs(hash) || 1;
}

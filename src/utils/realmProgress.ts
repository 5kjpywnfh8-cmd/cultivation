import type { RealmProgress } from '../core/GameState';

type StarYuanProgress = Pick<RealmProgress, 'starYuan' | 'starYuanToNext'>;

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function getRemainingStarYuanRoom(realm: StarYuanProgress): number {
  const cap = finiteNonNegative(realm.starYuanToNext);
  const current = Math.min(cap, finiteNonNegative(realm.starYuan));
  return Math.max(0, cap - current);
}

export function addCappedStarYuan(realm: StarYuanProgress, amount: number): number {
  const cap = finiteNonNegative(realm.starYuanToNext);
  const before = Math.min(cap, finiteNonNegative(realm.starYuan));
  const gain = finiteNonNegative(amount);

  realm.starYuan = Math.min(cap, before + gain);
  return realm.starYuan - before;
}

export function progressPercent(actual: number, target: number): number {
  if (!Number.isFinite(actual) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.max(0, Math.min(100, (actual / target) * 100));
}

export function remainingTarget(actual: number, target: number): number {
  if (!Number.isFinite(actual) || !Number.isFinite(target) || target < 0) throw new Error('Actual and target must be finite numbers; target cannot be negative.');
  return Math.max(0, target - actual);
}

export function requiredPerOccurrence(remaining: number, eligibleOccurrences: number): number {
  if (!Number.isFinite(remaining) || remaining < 0) throw new Error('Remaining target must be a non-negative finite number.');
  if (!Number.isInteger(eligibleOccurrences) || eligibleOccurrences < 0) throw new Error('Eligible occurrences must be a non-negative integer.');
  if (eligibleOccurrences === 0) return remaining === 0 ? 0 : Number.POSITIVE_INFINITY;
  return remaining / eligibleOccurrences;
}

export function projectedDaysToCompletion(remaining: number, averagePerDay: number): number | null {
  if (!Number.isFinite(remaining) || remaining <= 0) return 0;
  if (!Number.isFinite(averagePerDay) || averagePerDay <= 0) return null;
  return Math.ceil(remaining / averagePerDay);
}

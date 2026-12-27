import { describe, expect, it } from 'vitest';
import { progressPercent, remainingTarget, requiredPerOccurrence, projectedDaysToCompletion } from '../lib/calculations/progress';

describe('goal progress calculations', () => {
  it('calculates percentage and caps visual completion at 100', () => { expect(progressPercent(25,100)).toBe(25); expect(progressPercent(120,100)).toBe(100); });
  it('returns zero for invalid target denominator', () => { expect(progressPercent(20,0)).toBe(0); });
  it('calculates remaining target without going below zero', () => { expect(remainingTarget(35,100)).toBe(65); expect(remainingTarget(120,100)).toBe(0); });
  it('rejects invalid numeric inputs', () => { expect(() => remainingTarget(1,-2)).toThrow(); });
  it('redistributes remaining amount across eligible occurrences', () => { expect(requiredPerOccurrence(400000,20)).toBe(20000); });
  it('handles no remaining eligible occurrences', () => { expect(requiredPerOccurrence(0,0)).toBe(0); expect(requiredPerOccurrence(10,0)).toBe(Infinity); });
  it('projects completion only when a positive rate exists', () => { expect(projectedDaysToCompletion(100,30)).toBe(4); expect(projectedDaysToCompletion(100,0)).toBeNull(); });
});

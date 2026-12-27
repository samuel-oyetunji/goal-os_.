import { describe, expect, it } from 'vitest';
import { countMonthlyPlanSessions, generateMonthlyPlanDates, getMonthlyPlanPerSessionTarget, type MonthlyPlan } from '../lib/planning/monthly-plan';

const januaryWeekdays: MonthlyPlan = {
  year: 2027, month: 1, title: 'Read every weekday',
  startDate: '2027-01-01', endDate: '2027-01-31',
  weekdays: [1, 2, 3, 4, 5], targetTotal: 20,
};

describe('monthly plans', () => {
  it('generates Monday-Friday dates for January 2027 only', () => {
    const dates = generateMonthlyPlanDates(januaryWeekdays);
    expect(dates).toHaveLength(21);
    expect(dates[0]).toBe('2027-01-01'); // Friday
    expect(dates.at(-1)).toBe('2027-01-29'); // Friday
    expect(dates.every(d => new Date(`${d}T00:00:00Z`).getUTCDay() >= 1 && new Date(`${d}T00:00:00Z`).getUTCDay() <= 5)).toBe(true);
  });

  it('supports an arbitrary date window within a month', () => {
    expect(generateMonthlyPlanDates({ ...januaryWeekdays, startDate: '2027-01-11', endDate: '2027-01-15' })).toEqual([
      '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15',
    ]);
  });

  it('uses every date when no weekdays are selected', () => {
    expect(countMonthlyPlanSessions({ ...januaryWeekdays, weekdays: [], targetTotal: null })).toBe(31);
  });

  it('calculates target-per-session from the selected total and schedule', () => {
    expect(getMonthlyPlanPerSessionTarget(januaryWeekdays)).toBeCloseTo(20 / 21);
  });

  it('rejects dates outside the selected month', () => {
    expect(() => generateMonthlyPlanDates({ ...januaryWeekdays, endDate: '2027-02-01' })).toThrow(/inside the selected month/);
  });

  it('rejects duplicate or invalid weekdays', () => {
    expect(() => generateMonthlyPlanDates({ ...januaryWeekdays, weekdays: [1, 1] })).toThrow(/unique/);
    expect(() => generateMonthlyPlanDates({ ...januaryWeekdays, weekdays: [7 as never] })).toThrow(/Weekdays/);
  });
});

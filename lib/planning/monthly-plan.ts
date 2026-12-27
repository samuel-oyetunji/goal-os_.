export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Sunday=0

export type MonthlyPlan = {
  year: number;
  month: number; // 1-12
  title: string;
  startDate: string; // inclusive YYYY-MM-DD
  endDate: string; // inclusive YYYY-MM-DD
  weekdays: Weekday[]; // [] means every day in date range
  targetPerSession?: number | null;
  targetTotal?: number | null;
};

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(value: string): Date {
  const match = DATE_RE.exec(value);
  if (!match) throw new Error(`Invalid date: ${value}`);
  const [, ys, ms, ds] = match;
  const date = new Date(Date.UTC(Number(ys), Number(ms) - 1, Number(ds)));
  if (date.getUTCFullYear() !== Number(ys) || date.getUTCMonth() + 1 !== Number(ms) || date.getUTCDate() !== Number(ds)) {
    throw new Error(`Invalid calendar date: ${value}`);
  }
  return date;
}

export function validateMonthlyPlan(plan: MonthlyPlan): void {
  if (!Number.isInteger(plan.year) || plan.year < 1970 || plan.year > 9999) throw new Error('Year must be a valid four-digit year.');
  if (!Number.isInteger(plan.month) || plan.month < 1 || plan.month > 12) throw new Error('Month must be between 1 and 12.');
  if (!plan.title.trim()) throw new Error('Plan title is required.');
  const start = parseDate(plan.startDate);
  const end = parseDate(plan.endDate);
  if (end < start) throw new Error('End date must be on or after start date.');
  const monthStart = new Date(Date.UTC(plan.year, plan.month - 1, 1));
  const monthEnd = new Date(Date.UTC(plan.year, plan.month, 0));
  if (start < monthStart || start > monthEnd || end < monthStart || end > monthEnd) {
    throw new Error('Plan dates must fall inside the selected month.');
  }
  if (new Set(plan.weekdays).size !== plan.weekdays.length || plan.weekdays.some(d => !Number.isInteger(d) || d < 0 || d > 6)) {
    throw new Error('Weekdays must be unique values from 0 (Sunday) to 6 (Saturday).');
  }
  for (const value of [plan.targetPerSession, plan.targetTotal]) {
    if (value != null && (!Number.isFinite(value) || value < 0)) throw new Error('Targets must be non-negative finite numbers.');
  }
}

/** Generate dates in the selected local calendar month; weekdays use JS numbering (Sun=0..Sat=6). */
export function generateMonthlyPlanDates(plan: MonthlyPlan): string[] {
  validateMonthlyPlan(plan);
  const start = parseDate(plan.startDate).getTime();
  const end = parseDate(plan.endDate).getTime();
  const selected = new Set(plan.weekdays);
  const dates: string[] = [];
  for (let ts = start; ts <= end; ts += DAY_MS) {
    const day = new Date(ts);
    if (selected.size === 0 || selected.has(day.getUTCDay() as Weekday)) {
      dates.push(day.toISOString().slice(0, 10));
    }
  }
  return dates;
}

export function countMonthlyPlanSessions(plan: MonthlyPlan): number {
  return generateMonthlyPlanDates(plan).length;
}

export function getMonthlyPlanPerSessionTarget(plan: MonthlyPlan): number | null {
  const sessions = countMonthlyPlanSessions(plan);
  if (plan.targetTotal == null || sessions === 0) return plan.targetPerSession ?? null;
  return plan.targetTotal / sessions;
}

import { addDays, addMonths, addWeeks, endOfDay, isAfter, isBefore, startOfDay } from 'date-fns';

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RecurrenceRule = { frequency: Frequency; interval?: number; weekdays?: number[]; startDate: Date; endDate?: Date | null; maxOccurrences?: number };

function clampMonthDate(date: Date, monthOffset: number): Date {
  const target = addMonths(new Date(date.getFullYear(), date.getMonth(), 1), monthOffset);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), lastDay), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
}

/** Generate deterministic local-calendar occurrences. Call with the user's configured timezone at the service boundary. */
export function generateOccurrences(rule: RecurrenceRule, rangeStart: Date, rangeEnd: Date): Date[] {
  const interval = rule.interval ?? 1;
  if (!Number.isInteger(interval) || interval < 1) throw new Error('Recurrence interval must be a positive integer.');
  if (isAfter(startOfDay(rangeStart), endOfDay(rangeEnd))) return [];
  const start = startOfDay(rule.startDate);
  const from = startOfDay(rangeStart);
  const to = endOfDay(rangeEnd);
  const until = rule.endDate ? endOfDay(rule.endDate) : to;
  const limit = rule.maxOccurrences ?? 1000;
  const output: Date[] = [];
  const push = (date: Date) => { if (!isBefore(date, from) && !isAfter(date, to) && !isAfter(date, until)) output.push(date); };

  if (rule.frequency === 'daily') {
    let cursor = start;
    while (isBefore(cursor, from)) cursor = addDays(cursor, interval);
    while (!isAfter(cursor, to) && !isAfter(cursor, until) && output.length < limit) { push(cursor); cursor = addDays(cursor, interval); }
  } else if (rule.frequency === 'weekly') {
    const weekdays = [...new Set(rule.weekdays?.length ? rule.weekdays : [start.getDay()])].sort((a, b) => a - b);
    if (weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) throw new Error('Weekdays must be integers from 0 (Sunday) to 6 (Saturday).');
    // Align weeks to the Sunday containing the rule start date. Starting from
    // the requested range's week avoids skipping remaining weekdays in that week.
    const anchor = new Date(start.getFullYear(), start.getMonth(), start.getDate() - start.getDay());
    const rangeWeek = new Date(from.getFullYear(), from.getMonth(), from.getDate() - from.getDay());
    let cursorWeek = isBefore(rangeWeek, anchor) ? anchor : rangeWeek;
    while (!isAfter(cursorWeek, to) && output.length < limit) {
      const weekNumber = Math.round((cursorWeek.getTime() - anchor.getTime()) / (7 * 86400000));
      if (weekNumber % interval === 0) for (const day of weekdays) {
        const candidate = addDays(cursorWeek, day);
        if (!isBefore(candidate, start)) push(candidate);
      }
      cursorWeek = addWeeks(cursorWeek, 1);
    }
  } else if (rule.frequency === 'monthly') {
    let offset = 0;
    let cursor = clampMonthDate(start, offset);
    while (isBefore(cursor, from)) { offset += interval; cursor = clampMonthDate(start, offset); }
    while (!isAfter(cursor, to) && !isAfter(cursor, until) && output.length < limit) { push(cursor); offset += interval; cursor = clampMonthDate(start, offset); }
  } else {
    let offset = 0;
    let cursor = new Date(start);
    while (isBefore(cursor, from)) { offset += interval; cursor = new Date(start.getFullYear() + offset, start.getMonth(), Math.min(start.getDate(), new Date(start.getFullYear() + offset, start.getMonth() + 1, 0).getDate()), start.getHours(), start.getMinutes()); }
    while (!isAfter(cursor, to) && !isAfter(cursor, until) && output.length < limit) { push(cursor); offset += interval; cursor = new Date(start.getFullYear() + offset, start.getMonth(), Math.min(start.getDate(), new Date(start.getFullYear() + offset, start.getMonth() + 1, 0).getDate()), start.getHours(), start.getMinutes()); }
  }
  return output.sort((a, b) => a.getTime() - b.getTime());
}

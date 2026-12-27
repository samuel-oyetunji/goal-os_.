import { createClient } from '@supabase/supabase-js';

const DAY_MS = 86_400_000;
const formatterCache = new Map();

function datePartsInZone(date, timeZone) {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return Object.fromEntries(formatter.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
}

function localMidnightToUtc({ year, month, day }, timeZone) {
  const desired = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guess = desired;
  for (let i = 0; i < 3; i += 1) {
    const p = datePartsInZone(new Date(guess), timeZone);
    const represented = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += desired - represented;
  }
  return new Date(guess).toISOString();
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function matchesRule(rule, date) {
  const start = new Date(`${rule.start_date}T00:00:00.000Z`);
  const day = Date.UTC(date.year, date.month - 1, date.day);
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const days = Math.round((day - startDay) / DAY_MS);
  if (days < 0) return false;
  if (rule.end_date && `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}` > rule.end_date) return false;
  const interval = Math.max(1, Number(rule.interval || 1));
  if (rule.frequency === 'daily') return days % interval === 0;
  if (rule.frequency === 'weekly') {
    const weekdays = rule.weekdays?.length ? rule.weekdays : [start.getUTCDay()];
    const startWeek = Math.floor((startDay - new Date(startDay).getUTCDay() * DAY_MS) / (7 * DAY_MS));
    const currentWeek = Math.floor((day - new Date(day).getUTCDay() * DAY_MS) / (7 * DAY_MS));
    return (currentWeek - startWeek) % interval === 0 && weekdays.includes(new Date(day).getUTCDay());
  }
  const monthDelta = (date.year - start.getUTCFullYear()) * 12 + (date.month - (start.getUTCMonth() + 1));
  if (rule.frequency === 'monthly') {
    const expectedDay = Math.min(start.getUTCDate(), daysInMonth(date.year, date.month));
    return monthDelta >= 0 && monthDelta % interval === 0 && date.day === expectedDay;
  }
  const yearDelta = date.year - start.getUTCFullYear();
  const expectedDay = Math.min(start.getUTCDate(), daysInMonth(date.year, start.getUTCMonth() + 1));
  return yearDelta >= 0 && yearDelta % interval === 0 && date.month === start.getUTCMonth() + 1 && date.day === expectedDay;
}

export default async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Missing Supabase URL or SUPABASE_SERVICE_ROLE_KEY.');

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: rules, error: rulesError } = await db.from('recurrence_rules')
    .select('id,user_id,goal_id,frequency,interval,weekdays,start_date,end_date,target_per_occurrence,redistribution_policy')
    .eq('is_active', true);
  if (rulesError) throw rulesError;
  if (!rules?.length) return { generated: 0, message: 'No active recurrence rules.' };

  const userIds = [...new Set(rules.map(rule => rule.user_id))];
  const { data: profiles, error: profilesError } = await db.from('profiles').select('id,timezone').in('id', userIds);
  if (profilesError) throw profilesError;
  const zones = new Map((profiles ?? []).map(profile => [profile.id, profile.timezone || 'Africa/Lagos']));
  const now = new Date();
  const occurrences = [];

  for (const rule of rules) {
    const timeZone = zones.get(rule.user_id) || 'Africa/Lagos';
    const localNow = datePartsInZone(now, timeZone);
    const today = Date.UTC(localNow.year, localNow.month - 1, localNow.day);
    const start = new Date(`${rule.start_date}T00:00:00.000Z`).getTime();
    const first = Math.max(today, start);
    for (let cursor = first; cursor <= today + 90 * DAY_MS; cursor += DAY_MS) {
      const d = new Date(cursor);
      const date = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
      if (!matchesRule(rule, date)) continue;
      occurrences.push({ user_id: rule.user_id, goal_id: rule.goal_id, recurrence_rule_id: rule.id, due_at: localMidnightToUtc(date, timeZone), planned_value: rule.target_per_occurrence });
    }
  }

  let inserted = 0;
  for (let i = 0; i < occurrences.length; i += 500) {
    const { data, error } = await db.from('scheduled_occurrences')
      .upsert(occurrences.slice(i, i + 500), { onConflict: 'recurrence_rule_id,due_at', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    inserted += data?.length ?? 0;
  }

  let missed = 0;
  let redistributed = 0;
  for (const rule of rules) {
    const timeZone = zones.get(rule.user_id) || 'Africa/Lagos';
    const localNow = datePartsInZone(now, timeZone);
    const todayStart = localMidnightToUtc(localNow, timeZone);
    const { data: overdue, error: overdueError } = await db.from('scheduled_occurrences')
      .select('id,planned_value').eq('recurrence_rule_id', rule.id).eq('status', 'pending').lt('due_at', todayStart);
    if (overdueError) throw overdueError;
    if (!overdue?.length) continue;
    const missedValue = overdue.reduce((sum, row) => sum + Number(row.planned_value || 0), 0);
    const { error: markError } = await db.from('scheduled_occurrences')
      .update({ status: 'missed' }).in('id', overdue.map(row => row.id));
    if (markError) throw markError;
    missed += overdue.length;

    if (rule.redistribution_policy === 'redistribute' && missedValue > 0) {
      const lastDay = daysInMonth(localNow.year, localNow.month);
      const nextMonth = new Date(Date.UTC(localNow.year, localNow.month - 1, lastDay + 1));
      const monthEndExclusive = localMidnightToUtc({ year: nextMonth.getUTCFullYear(), month: nextMonth.getUTCMonth() + 1, day: nextMonth.getUTCDate() }, timeZone);
      const { data: future, error: futureError } = await db.from('scheduled_occurrences')
        .select('id,planned_value').eq('recurrence_rule_id', rule.id).eq('status', 'pending').gte('due_at', todayStart).lt('due_at', monthEndExclusive);
      if (futureError) throw futureError;
      if (future?.length) {
        const extra = missedValue / future.length;
        for (const row of future) {
          const { error } = await db.from('scheduled_occurrences').update({ planned_value: Number(row.planned_value || 0) + extra }).eq('id', row.id);
          if (error) throw error;
        }
        redistributed += missedValue;
      }
    }
  }
  return { generated: inserted, considered: occurrences.length, rules: rules.length, missed, redistributed };
};

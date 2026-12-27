'use client';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarCheck2, TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getSupabase } from '@/lib/supabase/client';

type Entry = { value: number; occurred_at: string; goal_id: string };
const ranges = [{ label: '7 days', days: 7 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }, { label: '1 year', days: 365 }];

export default function AnalyticsPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [range, setRange] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const db = getSupabase(); const { data: { user } } = await db.auth.getUser();
        if (!user) throw new Error('Sign in to view your analytics.');
        const since = new Date(); since.setDate(since.getDate() - (range - 1)); since.setHours(0, 0, 0, 0);
        const { data, error } = await db.from('progress_entries').select('value,occurred_at,goal_id').gte('occurred_at', since.toISOString()).order('occurred_at');
        if (error) throw error; if (live) setEntries((data ?? []) as Entry[]);
      } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Could not load analytics.'); }
      finally { if (live) setLoading(false); }
    })();
    return () => { live = false; };
  }, [range]);
  const chart = useMemo(() => Array.from({ length: range }, (_, i) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (range - 1 - i));
    const key = date.toDateString();
    return { date: date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), entries: entries.filter(e => new Date(e.occurred_at).toDateString() === key).length };
  }), [entries, range]);
  const activeDays = new Set(entries.map(e => new Date(e.occurred_at).toDateString())).size;
  const totalEntries = entries.length;
  const days = Math.max(1, range);
  const average = totalEntries / days;
  const dailyPeak = Math.max(0, ...chart.map(d => d.entries));
  return <div>
    <p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Performance intelligence</p>
    <h1 className="mt-2 text-3xl font-extrabold">Your progress, in context.</h1>
    <p className="mt-2 text-sm text-muted">Track consistency and review how often you record real progress.</p>
    <div className="mt-6 flex flex-wrap gap-2">{ranges.map(item => <button key={item.days} onClick={() => setRange(item.days)} className={`rounded-lg border px-3 py-2 text-xs font-bold ${range === item.days ? 'border-brand bg-indigo-50 text-brand' : 'border-line bg-white text-muted'}`}>{item.label}</button>)}</div>
    {error && <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-700">{error}</p>}
    <div className="mt-5 grid gap-4 sm:grid-cols-3">
      <Metric label="Active days" value={loading ? '—' : activeDays.toLocaleString()} detail={`Days with an update in the last ${range} days`} icon={<CalendarCheck2 size={17} />} />
      <Metric label="Progress records" value={loading ? '—' : totalEntries.toLocaleString()} detail="Actual progress updates saved" icon={<BarChart3 size={17} />} />
      <Metric label="Daily average" value={loading ? '—' : average.toFixed(2)} detail={`Peak: ${dailyPeak} records in one day`} icon={<TrendingUp size={17} />} />
    </div>
    <section className="mt-5 rounded-2xl border border-line bg-white p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">Daily recording activity</h2><p className="mt-1 text-xs text-muted">Number of actual progress records saved each day.</p></div><span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-[10px] font-bold text-brand">{range === 365 ? 'YEAR' : `${range} DAYS`}</span></div>
      <div className="mt-6 h-[320px]">{loading ? <div className="h-full animate-pulse rounded-xl bg-slate-50" /> : <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart}><defs><linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6258E8" stopOpacity={.2} /><stop offset="100%" stopColor="#6258E8" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#EEF0F5" vertical={false} /><XAxis dataKey="date" interval={range > 90 ? 29 : range > 30 ? 9 : range > 7 ? 4 : 0} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#98A1B3' }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#98A1B3' }} /><Tooltip /><Area dataKey="entries" name="Progress records" type="monotone" stroke="#6258E8" strokeWidth={2.5} fill="url(#analyticsFill)" /></AreaChart></ResponsiveContainer>}</div>
      {!loading && entries.length === 0 && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-center text-xs text-muted">No progress records in this period yet. Start recording updates to build your history.</p>}
    </section>
    <p className="mt-4 text-[11px] leading-5 text-muted">This chart counts entries across goals. It deliberately does not add together unlike units such as naira, books and hours. Open an individual goal to see its cumulative measured progress.</p>
  </div>;
}
function Metric({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: ReactNode }) { return <div className="rounded-2xl border border-line bg-white p-5 shadow-soft"><div className="flex items-center gap-2 text-xs font-semibold text-muted">{icon}{label}</div><p className="mt-3 text-3xl font-extrabold">{value}</p><p className="mt-1 text-[11px] text-muted">{detail}</p></div>; }

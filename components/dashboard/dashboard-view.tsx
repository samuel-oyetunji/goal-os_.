'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, ArrowUpRightFromSquare, CalendarClock, CheckCircle2, CircleDashed, Clock3, Plus, Target, TrendingUp, Wallet } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getSupabase } from '@/lib/supabase/client';
import { progressPercent } from '@/lib/calculations/progress';

type Goal = { id: string; title: string; category: string; unit: string; target_value: number; starting_value: number; status: string; due_date: string | null; color: string };
type Entry = { goal_id: string; value: number; occurred_at: string };
type ChildGoal = { id:string; parent_goal_id:string; target_value:number; starting_value:number };
type Occurrence = { id: string; title?: string; due_at: string; status: string; planned_value: number | null; goal_id: string };
type Habit = { id:string; name:string; weekdays:number[]; start_time:string; end_time:string; start_date:string; end_date:string|null };

const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);

export function DashboardView() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [children, setChildren] = useState<ChildGoal[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [dueSoon, setDueSoon] = useState<Goal[]>([]);
  const [tomorrowHabits, setTomorrowHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const supabase = getSupabase();
        const { data: auth } = await supabase.auth.getUser();
        if (!alive) return;
        if (!auth.user) { setAuthenticated(false); setLoading(false); return; }
        setAuthenticated(true);
        const todayKey = [new Date().getFullYear(),String(new Date().getMonth()+1).padStart(2,'0'),String(new Date().getDate()).padStart(2,'0')].join('-');
        const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate()+1); const tomorrowKey = [tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');
        const monthLimit = new Date(); monthLimit.setDate(monthLimit.getDate()+30); const monthLimitKey = [monthLimit.getFullYear(),String(monthLimit.getMonth()+1).padStart(2,'0'),String(monthLimit.getDate()).padStart(2,'0')].join('-');
        const [goalResult, entryResult, occurrenceResult, dueResult, habitResult] = await Promise.all([
          supabase.from('goals').select('id,title,category,unit,target_value,starting_value,status,due_date,color').eq('status', 'active').is('parent_goal_id', null).order('due_date', { ascending: true }).limit(8),
          supabase.from('progress_entries').select('goal_id,value,occurred_at').order('occurred_at', { ascending: true }),
          supabase.from('scheduled_occurrences').select('id,due_at,status,planned_value,goal_id').gte('due_at', new Date().toISOString()).lte('due_at', new Date(Date.now() + 7 * 86400000).toISOString()).order('due_at').limit(6),
          supabase.from('goals').select('id,title,category,unit,target_value,starting_value,status,due_date,color').eq('status','active').is('parent_goal_id',null).gte('due_date',todayKey).lte('due_date',monthLimitKey).order('due_date').limit(20),
          supabase.from('habits').select('id,name,weekdays,start_time,end_time,start_date,end_date').eq('is_active',true).lte('start_date',tomorrowKey)
        ]);
        if (goalResult.error) throw goalResult.error;
        if (entryResult.error) throw entryResult.error;
        if (occurrenceResult.error) throw occurrenceResult.error;
        if (dueResult.error) throw dueResult.error;
        if (habitResult.error) throw habitResult.error;
        const rootIds = (goalResult.data ?? []).map(goal => goal.id);
        let childRows: ChildGoal[] = [];
        if (rootIds.length) { const { data, error } = await supabase.from('goals').select('id,parent_goal_id,target_value,starting_value').in('parent_goal_id', rootIds); if (error) throw error; childRows = (data ?? []) as ChildGoal[]; }
        if (alive) { setGoals((goalResult.data ?? []) as Goal[]); setChildren(childRows); setEntries((entryResult.data ?? []) as Entry[]); setOccurrences((occurrenceResult.data ?? []) as Occurrence[]); setDueSoon((dueResult.data ?? []) as Goal[]); setTomorrowHabits(((habitResult.data ?? []) as Habit[]).filter(h=>h.weekdays.includes(tomorrow.getDay()) && (!h.end_date || h.end_date>=tomorrowKey))); }
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : 'Unable to load your dashboard.'); }
      finally { if (alive) setLoading(false); }
    }
    load();
    return () => { alive = false; };
  }, []);

  const actualByGoal = useMemo(() => entries.reduce<Record<string, number>>((acc, entry) => { acc[entry.goal_id] = (acc[entry.goal_id] ?? 0) + Number(entry.value); return acc; }, {}), [entries]);
  const chartData = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => { const date = new Date(); date.setDate(date.getDate() - (6 - i)); date.setHours(0, 0, 0, 0); return date; });
    return days.map(day => { const key = day.toDateString(); const total = entries.filter(e => new Date(e.occurred_at).toDateString() === key).length; return { day: day.toLocaleDateString('en', { weekday: 'short' }), progress: total }; });
  }, [entries]);
  const childProgressByParent = useMemo(() => children.reduce<Record<string,{total:number;count:number}>>((acc, child) => { const current=acc[child.parent_goal_id]??{total:0,count:0}; current.total+=progressPercent(Number(child.starting_value)+(actualByGoal[child.id]??0),Number(child.target_value)); current.count+=1; acc[child.parent_goal_id]=current; return acc; },{}),[children,actualByGoal]);
  const weightedProgress = (goal:Goal) => { const direct=progressPercent(Number(goal.starting_value)+(actualByGoal[goal.id]??0),Number(goal.target_value)); const child=childProgressByParent[goal.id]; return child ? direct*0.5+(child.total/child.count)*0.5 : direct; };
  const totalProgress = goals.reduce((sum, goal) => sum + weightedProgress(goal), 0);
  const averageProgress = goals.length ? Math.round(totalProgress / goals.length) : 0;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
  const completedThisMonth = entries.filter(entry => new Date(entry.occurred_at) >= monthStart).length;

  if (!loading && !authenticated) return <div className="mx-auto max-w-xl rounded-3xl border border-line bg-white p-8 text-center shadow-soft"><div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-brand"><Target size={26}/></div><h1 className="text-2xl font-extrabold">Your goals start here.</h1><p className="mt-2 text-sm leading-6 text-muted">Sign in to access your private Goal OS workspace. Your goals and progress are stored in your own account.</p><Link href="/auth" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white">Sign in or create account <ArrowUpRight size={16}/></Link><p className="mt-4 text-xs text-slate-400">Connect Supabase and configure authentication to get started.</p></div>;

  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[.15em] text-brand">Your personal command centre</p><h1 className="mt-2 text-[28px] font-extrabold tracking-tight sm:text-[34px]">Good things take consistency.</h1><p className="mt-1 text-sm text-muted">A clear view of what matters and how you're moving forward.</p></div><Link href="/new-goal" className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700"><Plus size={17}/> New goal</Link></div>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {loading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><div key={i} className="h-32 animate-pulse rounded-2xl border border-line bg-white"/>)}</div> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<Target size={18}/>} label="Active goals" value={String(goals.length)} hint="Goals currently in progress" tint="violet"/>
        <Metric icon={<TrendingUp size={18}/>} label="Average progress" value={`${averageProgress}%`} hint="Across your active goals" tint="green"/>
        <Metric icon={<CheckCircle2 size={18}/>} label="Progress entries" value={String(completedThisMonth)} hint="Actual progress updates this month" tint="blue"/>
        <Metric icon={<CalendarClock size={18}/>} label="Upcoming actions" value={String(occurrences.length)} hint="Scheduled in the next 7 days" tint="amber"/>
      </div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-base font-extrabold">Progress activity</h2><p className="mt-1 text-xs text-muted">Number of progress updates recorded over the last 7 days</p></div><span className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">Last 7 days</span></div><div className="mt-6 h-[230px]">{entries.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:8,right:8,left:-22,bottom:0}}><defs><linearGradient id="progressFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7469F3" stopOpacity={0.2}/><stop offset="95%" stopColor="#7469F3" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#EEF0F5" strokeDasharray="3 3" vertical={false}/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{fill:'#98A1B3',fontSize:11}}/><YAxis tickLine={false} axisLine={false} tick={{fill:'#98A1B3',fontSize:10}}/><Tooltip contentStyle={{border:'1px solid #E9ECF2',borderRadius:12,fontSize:12}}/><Area type="monotone" dataKey="progress" stroke="#6258E8" strokeWidth={2.5} fill="url(#progressFill)"/></AreaChart></ResponsiveContainer> : <EmptyChart text="Your activity chart will appear when you record progress."/>}</div></section>
        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-base font-extrabold">Coming up</h2><p className="mt-1 text-xs text-muted">Your next scheduled commitments</p></div><Clock3 size={18} className="text-slate-400"/></div><div className="mt-5 space-y-3">{occurrences.length ? occurrences.map(item => <div key={item.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand"><CircleDashed size={17}/></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">Scheduled commitment</p><p className="mt-1 text-[11px] text-muted">{new Date(item.due_at).toLocaleString()}</p></div>{item.planned_value !== null && <span className="text-xs font-bold">{Number(item.planned_value).toLocaleString()}</span>}</div>) : <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center"><CalendarClock className="mx-auto text-slate-300" size={24}/><p className="mt-2 text-xs font-semibold text-slate-500">Nothing scheduled yet</p><p className="mt-1 text-[11px] text-slate-400">Recurring commitments will show here.</p></div>}</div></section>
      </div>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-soft"><div className="flex items-center justify-between gap-2"><div><h2 className="text-base font-extrabold">Goals due in the next 30 days</h2><p className="mt-1 text-xs text-muted">Deadlines coming up over the next month</p></div><Link href="/goals" className="shrink-0 text-xs font-bold text-brand">All goals</Link></div>{dueSoon.length?<div className="mt-4 space-y-2">{dueSoon.map(g=><Link key={g.id} href={`/goals/${g.id}`} className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 p-3"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:g.color}}/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{g.title}</span><span className="mt-1 block text-[11px] text-muted">Due {new Date(g.due_date+'T00:00:00').toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'})}</span></span><span className="shrink-0 text-[10px] font-bold text-amber-600">{Math.max(0,Math.ceil((new Date(g.due_date+'T00:00:00').getTime()-new Date(new Date().toDateString()).getTime())/86400000))}d</span></Link>)}</div>:<p className="py-8 text-center text-xs text-muted">No active goal deadlines in the next 30 days.</p>}</section>
        <section className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-soft"><div className="flex items-center justify-between gap-2"><div><h2 className="text-base font-extrabold">Tomorrow's habits</h2><p className="mt-1 text-xs text-muted">{new Date(Date.now()+86400000).toLocaleDateString([], {weekday:'long',month:'short',day:'numeric'})}</p></div><Link href="/habits" className="shrink-0 text-xs font-bold text-brand">Habit tracker</Link></div>{tomorrowHabits.length?<div className="mt-4 space-y-2">{[...tomorrowHabits].sort((a,b)=>a.start_time.localeCompare(b.start_time)).map(h=><div key={h.id} className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-brand"><Clock3 size={15}/></span><span className="min-w-0 flex-1 truncate text-xs font-bold">{h.name}</span><span className="shrink-0 text-[10px] text-muted">{h.start_time.slice(0,5)}–{h.end_time.slice(0,5)}</span></div>)}</div>:<p className="py-8 text-center text-xs text-muted">No habits scheduled for tomorrow. Enjoy the breathing room.</p>}</section>
      </div>
      <section><div className="mb-4 flex items-center justify-between"><div><h2 className="text-base font-extrabold">Goals in motion</h2><p className="mt-1 text-xs text-muted">Your active priorities and their current progress</p></div><Link href="/goals" className="text-xs font-bold text-brand">View all <ArrowUpRightFromSquare size={13} className="ml-1 inline"/></Link></div>{goals.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{goals.map(goal => { const actual = Number(goal.starting_value) + (actualByGoal[goal.id] ?? 0); const percent = weightedProgress(goal); return <Link href={`/goals/${goal.id}`} key={goal.id} className="rounded-2xl border border-line bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between"><span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[10px] font-bold capitalize text-brand">{goal.category}</span><span className="text-[11px] text-muted">{goal.due_date ? `Due ${new Date(`${goal.due_date}T00:00:00`).toLocaleDateString()}` : 'No deadline'}</span></div><h3 className="mt-4 line-clamp-1 text-sm font-extrabold">{goal.title}</h3><div className="mt-4 flex items-end justify-between"><span className="text-2xl font-extrabold">{Math.round(percent)}<span className="text-sm text-muted">%</span></span><span className="text-[11px] text-muted">{actual.toLocaleString()} / {Number(goal.target_value).toLocaleString()} {goal.unit}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{width:`${percent}%`,background:goal.color}}/></div></Link>; })}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-brand"><Target size={22}/></div><h3 className="mt-4 text-sm font-extrabold">No active goals yet</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted">Create your first goal and Goal OS will give you a place to define the target, plan the work and record real progress.</p><Link href="/new-goal" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-white"><Plus size={15}/> Create your first goal</Link></div>}</section>
    </>}
  </div>;
}
function Metric({icon,label,value,hint,tint}:{icon:React.ReactNode;label:string;value:string;hint:string;tint:string}) { const styles:Record<string,string>={violet:'bg-indigo-50 text-brand',green:'bg-emerald-50 text-emerald-600',blue:'bg-sky-50 text-sky-600',amber:'bg-amber-50 text-amber-600'}; return <div className="rounded-2xl border border-line bg-white p-5 shadow-soft"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-muted">{label}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${styles[tint]}`}>{icon}</span></div><p className="mt-4 text-[29px] font-extrabold tracking-tight">{value}</p><p className="mt-1 text-[11px] text-muted">{hint}</p></div>; }
function EmptyChart({text}:{text:string}) { return <div className="flex h-full flex-col items-center justify-center rounded-xl bg-slate-50/70 text-center"><div className="grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-300"><TrendingUp size={19}/></div><p className="mt-3 text-xs text-slate-400">{text}</p></div>; }

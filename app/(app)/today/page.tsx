'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CheckCircle2, Circle, Clock3, ListTodo } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

type Task = { id: string; title: string; due_at: string | null; completed_at: string | null };
type Commitment = { id: string; goal_id: string; due_at: string; planned_value: number | null; status: string };
export default function TodayPage() {
  const [tasks, setTasks] = useState<Task[]>([]); const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [goalNames, setGoalNames] = useState<Record<string, string>>({}); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); const [busyId, setBusyId] = useState<string | null>(null);
  async function load() {
    const db = getSupabase(); const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to see your daily actions.');
    const start = new Date(); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1);
    const [t, c] = await Promise.all([
      db.from('tasks').select('id,title,due_at,completed_at').gte('due_at', start.toISOString()).lt('due_at', end.toISOString()).order('due_at'),
      db.from('scheduled_occurrences').select('id,goal_id,due_at,planned_value,status').gte('due_at', start.toISOString()).lt('due_at', end.toISOString()).order('due_at'),
    ]);
    if (t.error) throw t.error; if (c.error) throw c.error;
    const rows = (c.data ?? []) as Commitment[]; const ids = [...new Set(rows.map(r => r.goal_id))];
    let names: Record<string, string> = {};
    if (ids.length) { const { data, error } = await db.from('goals').select('id,title').in('id', ids); if (error) throw error; names = (data ?? []).reduce<Record<string, string>>((acc, g) => { acc[g.id] = g.title; return acc; }, {}); }
    setTasks((t.data ?? []) as Task[]); setCommitments(rows); setGoalNames(names);
  }
  useEffect(() => { let live = true; (async () => { try { await load(); } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Could not load today.'); } finally { if (live) setLoading(false); } })(); return () => { live = false; }; }, []);
  async function toggleTask(task: Task) { const next = task.completed_at ? null : new Date().toISOString(); const { error } = await getSupabase().from('tasks').update({ completed_at: next }).eq('id', task.id); if (error) { setError(error.message); return; } setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed_at: next } : t)); }
  async function toggleCommitment(item: Commitment) { setBusyId(item.id); setError(''); const completed = item.status !== 'completed'; const { error } = await getSupabase().from('scheduled_occurrences').update({ status: completed ? 'completed' : 'pending', completed_at: completed ? new Date().toISOString() : null }).eq('id', item.id); if (error) setError(error.message); else setCommitments(prev => prev.map(row => row.id === item.id ? { ...row, status: completed ? 'completed' : 'pending' } : row)); setBusyId(null); }
  const completedTasks = tasks.filter(t => t.completed_at).length; const completedCommitments = commitments.filter(c => c.status === 'completed').length;
  return <div className="mx-auto max-w-4xl"><p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Daily execution</p><h1 className="mt-2 text-3xl font-extrabold">Today, made actionable.</h1><p className="mt-2 text-sm text-muted">Your tasks and recurring commitments for the local day.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    <section className="mt-7 rounded-2xl border border-line bg-white p-6 shadow-soft"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Recurring commitments</h2><p className="mt-1 text-xs text-muted">{completedCommitments} of {commitments.length} marked complete</p></div><CalendarCheck className="text-brand" /></div>
      {loading ? <p className="mt-6 text-sm text-muted">Loading…</p> : commitments.length ? <div className="mt-5 divide-y divide-slate-100">{commitments.map(item => <div key={item.id} className="flex items-center gap-3 py-4"><button disabled={busyId === item.id} onClick={() => toggleCommitment(item)} aria-label={item.status === 'completed' ? 'Mark commitment pending' : 'Mark commitment complete'} className={item.status === 'completed' ? 'text-emerald-500' : 'text-slate-300'}>{item.status === 'completed' ? <CheckCircle2 size={20} /> : <Circle size={20} />}</button><div className="min-w-0 flex-1"><Link href={`/goals/${item.goal_id}`} className={`text-sm font-semibold hover:text-brand ${item.status === 'completed' ? 'text-slate-400 line-through' : 'text-ink'}`}>{goalNames[item.goal_id] ?? 'Goal commitment'}</Link><p className="mt-1 text-[11px] text-muted">{item.planned_value !== null ? `Planned: ${Number(item.planned_value).toLocaleString()}` : 'No planned amount'} · {new Date(item.due_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${item.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{item.status}</span></div>)}</div> : <p className="mt-5 rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-muted">No recurring commitments today. Set a recurring plan from one of your goals.</p>}
      <p className="mt-3 rounded-lg bg-indigo-50 p-3 text-[11px] leading-5 text-indigo-800">Marking a commitment complete updates its schedule status only. To update your actual goal score, open the goal and record the real amount or work completed.</p>
    </section>
    <section className="mt-5 rounded-2xl border border-line bg-white p-6 shadow-soft"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Today's tasks</h2><p className="mt-1 text-xs text-muted">{completedTasks} of {tasks.length} completed</p></div><ListTodo className="text-brand" /></div>{loading ? <p className="mt-6 text-sm text-muted">Loading…</p> : tasks.length ? <div className="mt-5 divide-y divide-slate-100">{tasks.map(task => <button onClick={() => toggleTask(task)} key={task.id} className="flex w-full items-center gap-3 py-4 text-left"><span className={task.completed_at ? 'text-emerald-500' : 'text-slate-300'}>{task.completed_at ? <CalendarCheck size={19} /> : <Circle size={19} />}</span><span className={`flex-1 text-sm font-semibold ${task.completed_at ? 'text-slate-400 line-through' : 'text-ink'}`}>{task.title}</span><span className="flex items-center gap-1 text-[11px] text-muted"><Clock3 size={13} />{task.due_at ? new Date(task.due_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Anytime'}</span></button>)}</div> : <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-muted">No tasks scheduled for today. Add tasks to your goals to build your daily plan.</div>}</section>
  </div>;
}

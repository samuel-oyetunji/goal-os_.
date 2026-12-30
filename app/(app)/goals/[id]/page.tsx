'use client';

import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, CalendarDays, CheckCircle2, Edit3, LoaderCircle, Plus, Save, Target, Trash2, TrendingUp, X } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { progressPercent, remainingTarget } from '@/lib/calculations/progress';

type Goal = { id: string; parent_goal_id: string | null; title: string; description: string | null; category: string; unit: string; target_value: number; starting_value: number; status: string; due_date: string | null; start_date: string; color: string };
type Entry = { id: string; value: number; note: string | null; occurred_at: string; occurrence_id: string | null };
type Occurrence = { id: string; due_at: string; planned_value: number | null; status: string };
type ChildGoal = { id: string; title: string; unit: string; target_value: number; starting_value: number; status: string; due_date: string | null; color: string };
function toLocalDateTimeInput(value: Date) { const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000); return local.toISOString().slice(0, 16); }
function incompleteOccurrenceStatus(occurrence?: Occurrence) { if (!occurrence) return 'pending'; const today = new Date(); today.setHours(0, 0, 0, 0); return new Date(occurrence.due_at) < today ? 'missed' : 'pending'; }

export default function GoalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [childGoals, setChildGoals] = useState<ChildGoal[]>([]);
  const [childActual, setChildActual] = useState<Record<string, number>>({});
  const [selectedOccurrence, setSelectedOccurrence] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [occurredAt, setOccurredAt] = useState(toLocalDateTimeInput(new Date()));
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState({ title: '', description: '', target: '', starting: '', unit: '', due: '', status: 'active' });
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [entryDraft, setEntryDraft] = useState({ value: '', note: '', occurred_at: '' });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function load() {
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to view this goal.');
    const [g, e, o, childResult] = await Promise.all([
      db.from('goals').select('*').eq('id', id).single(),
      db.from('progress_entries').select('id,value,note,occurred_at,occurrence_id').eq('goal_id', id).order('occurred_at', { ascending: false }),
      db.from('scheduled_occurrences').select('id,due_at,planned_value,status').eq('goal_id', id).order('due_at', { ascending: true }).limit(150),
      db.from('goals').select('id,title,unit,target_value,starting_value,status,due_date,color').eq('parent_goal_id', id).order('created_at', { ascending: false }),
    ]);
    if (g.error) throw g.error;
    if (e.error) throw e.error;
    if (o.error) throw o.error;
    if (childResult.error) throw childResult.error;
    const nextGoal = g.data as Goal;
    const children = (childResult.data ?? []) as ChildGoal[];
    const childIds = children.map(child => child.id);
    let childSums: Record<string, number> = {};
    if (childIds.length) {
      const { data: childEntries, error: childEntriesError } = await db.from('progress_entries').select('goal_id,value').in('goal_id', childIds);
      if (childEntriesError) throw childEntriesError;
      childSums = (childEntries ?? []).reduce<Record<string, number>>((acc, row) => {
        acc[row.goal_id] = (acc[row.goal_id] ?? 0) + Number(row.value);
        return acc;
      }, {});
    }
    setGoal(nextGoal);
    setEntries((e.data ?? []) as Entry[]);
    setOccurrences((o.data ?? []) as Occurrence[]);
    setChildGoals(children);
    setChildActual(childSums);
    setGoalDraft({ title: nextGoal.title, description: nextGoal.description ?? '', target: String(nextGoal.target_value), starting: String(nextGoal.starting_value), unit: nextGoal.unit, due: nextGoal.due_date ?? '', status: nextGoal.status });
  }

  useEffect(() => {
    let live = true;
    (async () => { try { await load(); } catch (err) { if (live) setError(err instanceof Error ? err.message : 'Unable to load goal.'); } finally { if (live) setLoading(false); } })();
    return () => { live = false; };
  }, [id]);

  async function addProgress(e: FormEvent) {
    e.preventDefault(); setError(''); setSuccess('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) { setError('Enter a value greater than zero.'); return; }
    setBusy(true);
    try {
      const db = getSupabase();
      const { data: { user } } = await db.auth.getUser();
      if (!user) throw new Error('Your session has expired. Sign in again.');
      const { data, error } = await db.from('progress_entries').insert({ user_id: user.id, goal_id: id, occurrence_id: selectedOccurrence || null, value, note: note.trim() || null, occurred_at: new Date(occurredAt).toISOString() }).select('id,value,note,occurred_at,occurrence_id').single();
      if (error) throw error;
      setEntries(prev => [data as Entry, ...prev].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
      if (selectedOccurrence) { const occurrence = occurrences.find(row => row.id === selectedOccurrence); const { data: linked, error: linkedError } = await db.from('progress_entries').select('value').eq('occurrence_id', selectedOccurrence); if (linkedError) throw linkedError; const recorded = (linked ?? []).reduce((sum, row) => sum + Number(row.value), 0); const complete = occurrence?.planned_value == null || recorded >= Number(occurrence.planned_value); const { error: occurrenceError } = await db.from('scheduled_occurrences').update({ status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence), completed_at: complete ? new Date().toISOString() : null }).eq('id', selectedOccurrence); if (occurrenceError) throw occurrenceError; setOccurrences(prev => prev.map(row => row.id === selectedOccurrence ? { ...row, status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence) } : row)); }
      setAmount(''); setNote(''); setSelectedOccurrence(''); setSuccess('Progress entry recorded.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not record progress.'); }
    finally { setBusy(false); }
  }

  async function saveGoal(e: FormEvent) {
    e.preventDefault(); setError(''); setSuccess('');
    const target = Number(goalDraft.target); const starting = Number(goalDraft.starting);
    if (!goalDraft.title.trim() || !Number.isFinite(target) || target <= 0 || !Number.isFinite(starting) || starting < 0) { setError('Enter a title, a positive target and a non-negative starting value.'); return; }
    if (goal && goalDraft.due && goalDraft.due < goal.start_date) { setError('The deadline cannot be before the start date.'); return; }
    setBusy(true);
    try {
      const { data, error } = await getSupabase().from('goals').update({ title: goalDraft.title.trim(), description: goalDraft.description.trim() || null, target_value: target, starting_value: starting, unit: goalDraft.unit.trim() || 'units', due_date: goalDraft.due || null, status: goalDraft.status }).eq('id', id).select('*').single();
      if (error) throw error;
      setGoal(data as Goal); setEditingGoal(false); setSuccess('Goal updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update goal.'); }
    finally { setBusy(false); }
  }

  function beginEditEntry(entry: Entry) {
    setEditingEntry(entry.id);
    setEntryDraft({ value: String(entry.value), note: entry.note ?? '', occurred_at: toLocalDateTimeInput(new Date(entry.occurred_at)) });
  }

  async function saveEntry(e: FormEvent) {
    e.preventDefault(); if (!editingEntry) return;
    const value = Number(entryDraft.value);
    if (!Number.isFinite(value) || value <= 0) { setError('Progress value must be greater than zero.'); return; }
    setBusy(true); setError(''); setSuccess('');
    try {
      const { data, error } = await getSupabase().from('progress_entries').update({ value, note: entryDraft.note.trim() || null, occurred_at: new Date(entryDraft.occurred_at).toISOString() }).eq('id', editingEntry).eq('goal_id', id).select('id,value,note,occurred_at,occurrence_id').single();
      if (error) throw error;
      setEntries(prev => prev.map(row => row.id === editingEntry ? data as Entry : row).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
      if (data.occurrence_id) { const occurrence = occurrences.find(row => row.id === data.occurrence_id); const { data: linked, error: linkedError } = await getSupabase().from('progress_entries').select('value').eq('occurrence_id', data.occurrence_id); if (linkedError) throw linkedError; const recorded = (linked ?? []).reduce((sum, row) => sum + Number(row.value), 0); const complete = occurrence?.planned_value == null || recorded >= Number(occurrence.planned_value); const { error: occurrenceError } = await getSupabase().from('scheduled_occurrences').update({ status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence), completed_at: complete ? new Date().toISOString() : null }).eq('id', data.occurrence_id); if (occurrenceError) throw occurrenceError; setOccurrences(prev => prev.map(row => row.id === data.occurrence_id ? { ...row, status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence) } : row)); }
      setEditingEntry(null); setSuccess('Progress record updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update progress.'); }
    finally { setBusy(false); }
  }

  async function deleteEntry(entryId: string) {
    if (!window.confirm('Delete this progress record? The goal total and charts will be recalculated.')) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      const entry = entries.find(row => row.id === entryId);
      const { error } = await getSupabase().from('progress_entries').delete().eq('id', entryId).eq('goal_id', id);
      if (error) throw error;
      if (entry?.occurrence_id) { const { data: linked, error: linkedError } = await getSupabase().from('progress_entries').select('value').eq('occurrence_id', entry.occurrence_id); if (linkedError) throw linkedError; const recorded = (linked ?? []).reduce((sum, row) => sum + Number(row.value), 0); const occurrence = occurrences.find(row => row.id === entry.occurrence_id); const complete = occurrence?.planned_value == null ? recorded > 0 : recorded >= Number(occurrence.planned_value); const { error: occurrenceError } = await getSupabase().from('scheduled_occurrences').update({ status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence), completed_at: complete ? new Date().toISOString() : null }).eq('id', entry.occurrence_id); if (occurrenceError) throw occurrenceError; setOccurrences(prev => prev.map(row => row.id === entry.occurrence_id ? { ...row, status: complete ? 'completed' : incompleteOccurrenceStatus(occurrence) } : row)); }
      setEntries(prev => prev.filter(row => row.id !== entryId)); setSuccess('Progress record deleted.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete progress.'); }
    finally { setBusy(false); }
  }

  const chart = useMemo(() => {
    if (!goal) return [];
    const chronological = [...entries].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    let total = Number(goal.starting_value);
    return [{ date: new Date(`${goal.start_date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), total }, ...chronological.map(entry => {
      total += Number(entry.value);
      return { date: new Date(entry.occurred_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), total };
    })];
  }, [entries, goal]);

  if (loading) return <div className="h-48 animate-pulse rounded-2xl bg-white" />;
  if (!goal) return <div className="rounded-2xl bg-white p-8 text-sm text-red-600">{error || 'Goal not found.'}</div>;
  const actual = Number(goal.starting_value) + entries.reduce((sum, entry) => sum + Number(entry.value), 0);
  const target = Number(goal.target_value); const directPct = progressPercent(actual, target); const subgoalPct = childGoals.length ? childGoals.reduce((sum, child) => { const childValue = Number(child.starting_value) + (childActual[child.id] ?? 0); return sum + progressPercent(childValue, Number(child.target_value)); }, 0) / childGoals.length : 0; const pct = childGoals.length ? (directPct * 0.5) + (subgoalPct * 0.5) : directPct; const remaining = remainingTarget(actual, target);
  const input = 'mt-2 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand';

  return <div className="mx-auto max-w-5xl">
    <Link href="/goals" className="inline-flex items-center gap-2 text-xs font-semibold text-muted"><ArrowLeft size={15} /> All goals</Link>
    <div className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-[10px] font-bold capitalize text-brand">{goal.category}</span><div className="flex items-center gap-3"><span className="text-xs capitalize text-muted">{goal.status}</span><button onClick={() => setEditingGoal(v => !v)} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-bold text-brand"><Edit3 size={14} /> Edit goal</button></div></div>
      <h1 className="mt-5 text-3xl font-extrabold">{goal.title}</h1>{goal.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{goal.description}</p>}
      <div className="mt-8 grid gap-4 sm:grid-cols-3"><Stat label="Current progress" value={`${Math.round(pct)}%`} icon={<TrendingUp size={17} />} /><Stat label="Direct progress" value={`${actual.toLocaleString()} ${goal.unit}`} icon={<CheckCircle2 size={17} />} /><Stat label="Remaining" value={`${remaining.toLocaleString()} ${goal.unit}`} icon={<Target size={17} />} /></div>
      <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
      <div className="mt-2 flex justify-between text-[11px] text-muted"><span>Start: {new Date(`${goal.start_date}T00:00:00`).toLocaleDateString()}</span><span>Target: {target.toLocaleString()} {goal.unit}</span></div>{childGoals.length > 0 && <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold text-slate-700">Overall progress is weighted equally</p><div className="mt-3 grid grid-cols-2 gap-3"><div><p className="text-[10px] text-muted">Main goal · 50%</p><p className="mt-1 text-sm font-extrabold">{Math.round(directPct)}%</p><div className="mt-1.5 h-1.5 rounded-full bg-slate-200"><div className="h-1.5 rounded-full bg-brand" style={{width:`${directPct}%`}}/></div></div><div><p className="text-[10px] text-muted">Subgoals · 50%</p><p className="mt-1 text-sm font-extrabold">{Math.round(subgoalPct)}%</p><div className="mt-1.5 h-1.5 rounded-full bg-slate-200"><div className="h-1.5 rounded-full bg-emerald-500" style={{width:`${subgoalPct}%`}}/></div></div></div><p className="mt-2 text-[10px] leading-4 text-muted">Each subgoal shares the subgoal half equally. The overall score combines your main-goal progress and the average completion of its subgoals.</p></div>}
      {goal.due_date && <p className="mt-3 flex items-center gap-2 text-xs text-muted"><CalendarDays size={14} /> Deadline: {new Date(`${goal.due_date}T00:00:00`).toLocaleDateString()}</p>}
    </div>

    {!goal.parent_goal_id && (\n    <section className="mt-5 rounded-2xl border border-line bg-white p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-extrabold">Smaller goals</h2><p className="mt-1 text-xs text-muted">Break this outcome into smaller goals. Each child keeps its own score and history.</p></div><Link href={`/new-goal?parent=${id}`} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-white"><Plus size={14}/> Add subgoal</Link></div>
      {childGoals.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2">{childGoals.map(child => { const value = Number(child.starting_value) + (childActual[child.id] ?? 0); const childPct = progressPercent(value, Number(child.target_value)); return <Link key={child.id} href={`/goals/${child.id}`} className="rounded-xl border border-line p-4 transition hover:border-indigo-200 hover:shadow-soft"><div className="flex items-start justify-between gap-3"><h3 className="text-sm font-bold">{child.title}</h3><span className="text-[10px] capitalize text-muted">{child.status}</span></div><div className="mt-4 flex items-center justify-between gap-2"><span className="text-lg font-extrabold">{Math.round(childPct)}%</span><span className="text-[10px] text-muted">{value.toLocaleString()} / {Number(child.target_value).toLocaleString()} {child.unit}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${childPct}%`, background: child.color }} /></div>{child.due_date && <p className="mt-2 text-[10px] text-muted">Due {new Date(`${child.due_date}T00:00:00`).toLocaleDateString()}</p>}</Link>; })}</div> : <p className="mt-5 rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-muted">No smaller goals yet. Create subgoals to break this outcome into manageable parts.</p>}
    </section>\n    )}

    {editingGoal && <form onSubmit={saveGoal} className="mt-5 rounded-2xl border border-line bg-white p-6 shadow-soft"><div className="flex items-center justify-between"><h2 className="font-extrabold">Edit goal details</h2><button type="button" onClick={() => setEditingGoal(false)} aria-label="Close edit form"><X size={18} /></button></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold">Goal title<input className={input} value={goalDraft.title} onChange={e => setGoalDraft({ ...goalDraft, title: e.target.value })} required /></label><label className="text-xs font-bold">Measurement unit<input className={input} value={goalDraft.unit} onChange={e => setGoalDraft({ ...goalDraft, unit: e.target.value })} /></label><label className="text-xs font-bold">Target value<input className={input} type="number" min="0.0001" step="any" value={goalDraft.target} onChange={e => setGoalDraft({ ...goalDraft, target: e.target.value })} required /></label><label className="text-xs font-bold">Starting value<input className={input} type="number" min="0" step="any" value={goalDraft.starting} onChange={e => setGoalDraft({ ...goalDraft, starting: e.target.value })} required /></label><label className="text-xs font-bold">Deadline<input className={input} type="date" min={goal.start_date} value={goalDraft.due} onChange={e => setGoalDraft({ ...goalDraft, due: e.target.value })} /></label><label className="text-xs font-bold">Status<select className={input} value={goalDraft.status} onChange={e => setGoalDraft({ ...goalDraft, status: e.target.value })}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option><option value="archived">Archived</option></select></label><label className="text-xs font-bold sm:col-span-2">Description<textarea className={input} rows={3} value={goalDraft.description} onChange={e => setGoalDraft({ ...goalDraft, description: e.target.value })} /></label></div><button disabled={busy} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-bold text-white"><Save size={14} /> Save changes</button></form>}

  <div className="mt-5 flex flex-wrap gap-3"><Link href={`/goals/${id}/edit`} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-bold text-brand"><Edit3 size={15}/> Edit goal</Link><Link href={`/goals/${id}/recurrence`} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-bold text-brand"><CalendarDays size={15} /> Set recurring schedule</Link></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}{success && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">{success}</p>}

    <section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft"><h2 className="text-base font-extrabold">Progress over time</h2><p className="mt-1 text-xs text-muted">Cumulative actual progress. Editing or deleting a record recalculates this chart.</p><div className="mt-5 h-[260px]">{chart.length > 1 ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart}><defs><linearGradient id="goalProgressFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6258E8" stopOpacity={.2} /><stop offset="100%" stopColor="#6258E8" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#EEF0F5" vertical={false} /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#98A1B3' }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#98A1B3' }} /><Tooltip /><Area dataKey="total" type="monotone" stroke="#6258E8" strokeWidth={2.5} fill="url(#goalProgressFill)" /></AreaChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center rounded-xl bg-slate-50 text-xs text-muted">Record progress to start your chart.</div>}</div></section>

    <div className="mt-6 grid gap-6 lg:grid-cols-[.9fr_1.1fr]"><section className="rounded-2xl border border-line bg-white p-6 shadow-soft"><h2 className="text-base font-extrabold">Record actual progress</h2><p className="mt-1 text-xs leading-5 text-muted">Only values recorded here count toward actual progress.</p><form onSubmit={addProgress} className="mt-5 space-y-4"><label className="block text-xs font-bold">Amount completed<input type="number" min="0.0001" step="any" required value={amount} onChange={e => setAmount(e.target.value)} placeholder={`Value in ${goal.unit}`} className={input} /></label><label className="block text-xs font-bold">Link to a scheduled commitment <span className="font-normal text-muted">(optional)</span><select value={selectedOccurrence} onChange={e => setSelectedOccurrence(e.target.value)} className={input}><option value="">No scheduled commitment</option>{occurrences.map(item => <option key={item.id} value={item.id}>{new Date(item.due_at).toLocaleDateString()} · {item.planned_value == null ? "No planned value" : Number(item.planned_value).toLocaleString()} · {item.status}</option>)}</select><span className="mt-1 block text-[11px] font-normal text-muted">Linked entries count toward completing the selected commitment.</span></label><label className="block text-xs font-bold">When did it happen?<input type="datetime-local" required value={occurredAt} onChange={e => setOccurredAt(e.target.value)} className={input} /></label><label className="block text-xs font-bold">Note <span className="font-normal text-muted">(optional)</span><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} className={input} placeholder="What did you accomplish?" /></label><button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />} Record progress</button></form></section>
    <section className="rounded-2xl border border-line bg-white p-6 shadow-soft"><h2 className="text-base font-extrabold">Progress history</h2><p className="mt-1 text-xs text-muted">Edit a score or remove a record. All totals and charts update from saved records.</p><div className="mt-5 space-y-3">{entries.length ? entries.map(entry => <div key={entry.id} className="border-b border-slate-100 pb-3 last:border-0">{editingEntry === entry.id ? <form onSubmit={saveEntry} className="space-y-3"><label className="block text-xs font-bold">Value<input className={input} type="number" min="0.0001" step="any" value={entryDraft.value} onChange={e => setEntryDraft({ ...entryDraft, value: e.target.value })} required /></label><label className="block text-xs font-bold">Date<input className={input} type="datetime-local" value={entryDraft.occurred_at} onChange={e => setEntryDraft({ ...entryDraft, occurred_at: e.target.value })} required /></label><label className="block text-xs font-bold">Note<textarea className={input} rows={2} value={entryDraft.note} onChange={e => setEntryDraft({ ...entryDraft, note: e.target.value })} /></label><div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white">Save record</button><button type="button" onClick={() => setEditingEntry(null)} className="rounded-lg border border-line px-3 py-2 text-xs font-bold">Cancel</button></div></form> : <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-bold">+{Number(entry.value).toLocaleString()} {goal.unit}</p><p className="mt-1 text-[11px] text-muted">{new Date(entry.occurred_at).toLocaleString()}</p>{entry.note && <p className="mt-1 text-xs text-slate-500">{entry.note}</p>}</div><div className="flex shrink-0 items-center gap-1"><button onClick={() => beginEditEntry(entry)} aria-label="Edit progress record" className="rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-brand"><Edit3 size={15} /></button><button onClick={() => deleteEntry(entry.id)} aria-label="Delete progress record" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></div></div>}</div>) : <p className="rounded-xl bg-slate-50 p-5 text-center text-xs text-muted">No progress entries yet.</p>}</div></section></div>
  </div>;
}

function Stat({ label, value, icon }: { label: string; value: string; icon: ReactNode }) { return <div className="rounded-xl bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs text-muted">{icon}{label}</div><p className="mt-2 break-words text-xl font-extrabold">{value}</p></div>; }

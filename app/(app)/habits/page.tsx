'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, Clock3, Flame, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

type Habit = {
  id: string; name: string; description: string | null; weekdays: number[];
  start_time: string; end_time: string; start_date: string; end_date: string | null;
  color: string; is_active: boolean;
};
type Completion = { id: string; habit_id: string; completed_date: string };
type Draft = {
  name: string; description: string; weekdays: number[]; start_time: string;
  end_time: string; start_date: string; end_date: string; color: string;
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#6258E8', '#0F9F78', '#E58B35', '#D65B83', '#3979C9', '#7B61A8'];
const todayKey = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const emptyDraft = (): Draft => ({
  name: '', description: '', weekdays: [1, 2, 3, 4, 5], start_time: '07:00',
  end_time: '08:00', start_date: todayKey(), end_date: '', color: COLORS[0],
});
const timeLabel = (value: string) => new Date(`2000-01-01T${value.slice(0, 5)}:00`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function HabitsPage() {
  const [tab, setTab] = useState<'tracker' | 'builder'>('tracker');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const today = todayKey();
  const weekday = new Date().getDay();

  const load = useCallback(async () => {
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to manage your habits.');
    const [h, c] = await Promise.all([
      db.from('habits').select('id,name,description,weekdays,start_time,end_time,start_date,end_date,color,is_active').order('created_at', { ascending: true }),
      db.from('habit_completions').select('id,habit_id,completed_date').eq('completed_date', today),
    ]);
    if (h.error) throw h.error;
    if (c.error) throw c.error;
    setHabits((h.data ?? []) as Habit[]);
    setCompletions((c.data ?? []) as Completion[]);
  }, [today]);

  useEffect(() => {
    let active = true;
    (async () => {
      try { await load(); }
      catch (e) { if (active) setError(e instanceof Error ? e.message : 'Could not load habits.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [load]);

  const todayHabits = useMemo(() => habits.filter(h =>
    h.is_active && h.weekdays.includes(weekday) && h.start_date <= today && (!h.end_date || h.end_date >= today)
  ), [habits, weekday, today]);
  const doneIds = useMemo(() => new Set(completions.map(c => c.habit_id)), [completions]);
  const doneCount = todayHabits.filter(h => doneIds.has(h.id)).length;
  const completionRate = todayHabits.length ? Math.round(doneCount / todayHabits.length * 100) : 0;

  function openCreate() {
    setEditingId(null); setDraft(emptyDraft()); setError(''); setShowForm(true); setTab('builder');
  }
  function openEdit(h: Habit) {
    setEditingId(h.id);
    setDraft({ name: h.name, description: h.description ?? '', weekdays: [...h.weekdays], start_time: h.start_time.slice(0, 5), end_time: h.end_time.slice(0, 5), start_date: h.start_date, end_date: h.end_date ?? '', color: h.color });
    setError(''); setShowForm(true); setTab('builder');
  }
  async function saveHabit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('');
    if (!draft.name.trim()) { setError('Give this habit a name.'); return; }
    if (!draft.weekdays.length) { setError('Choose at least one day.'); return; }
    if (draft.end_time <= draft.start_time) { setError('End time must be later than start time.'); return; }
    if (draft.end_date && draft.end_date < draft.start_date) { setError('End date cannot be before start date.'); return; }
    setSaving(true);
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) { setSaving(false); setError('Your session has expired. Please sign in again.'); return; }
    const payload = {
      user_id: user.id, name: draft.name.trim(), description: draft.description.trim() || null,
      weekdays: [...draft.weekdays].sort((a, b) => a - b), start_time: draft.start_time,
      end_time: draft.end_time, start_date: draft.start_date, end_date: draft.end_date || null,
      color: draft.color, is_active: true,
    };
    const result = editingId
      ? await db.from('habits').update(payload).eq('id', editingId)
      : await db.from('habits').insert(payload);
    if (result.error) setError(result.error.message);
    else {
      await load(); setShowForm(false); setEditingId(null); setDraft(emptyDraft());
    }
    setSaving(false);
  }
  async function toggleComplete(habit: Habit) {
    setBusyId(habit.id); setError('');
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) { setError('Please sign in again.'); setBusyId(null); return; }
    if (doneIds.has(habit.id)) {
      const { error } = await db.from('habit_completions').delete().eq('habit_id', habit.id).eq('completed_date', today);
      if (error) setError(error.message);
      else setCompletions(prev => prev.filter(c => c.habit_id !== habit.id));
    } else {
      const { data, error } = await db.from('habit_completions').insert({ user_id: user.id, habit_id: habit.id, completed_date: today }).select('id,habit_id,completed_date').single();
      if (error) setError(error.message);
      else setCompletions(prev => [...prev, data as Completion]);
    }
    setBusyId(null);
  }
  async function archiveHabit(habit: Habit) {
    if (!window.confirm(`Archive "${habit.name}"? Your previous check-ins will be kept.`)) return;
    const { error } = await getSupabase().from('habits').update({ is_active: false }).eq('id', habit.id);
    if (error) setError(error.message); else setHabits(prev => prev.map(h => h.id === habit.id ? { ...h, is_active: false } : h));
  }

  return <div className="mx-auto max-w-5xl">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Consistency system</p><h1 className="mt-2 text-3xl font-extrabold">Habits that move you forward.</h1><p className="mt-2 text-sm text-muted">Build a routine, choose your days and time blocks, then track each completion.</p></div>
      <button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-bold text-white"><Plus size={16}/> Build a habit</button>
    </div>
    <div className="mt-7 flex gap-2 rounded-xl bg-slate-100 p-1">
      <button onClick={() => setTab('tracker')} className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-bold ${tab === 'tracker' ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}>Habit tracker</button>
      <button onClick={() => setTab('builder')} className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-bold ${tab === 'builder' ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}>Habit builder</button>
    </div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    {tab === 'tracker' ? <>
      <section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold text-muted">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p><h2 className="mt-1 text-xl font-extrabold">Today's habits</h2><p className="mt-1 text-xs text-muted">{doneCount} of {todayHabits.length} completed</p></div><div className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-lg font-extrabold text-brand">{completionRate}%</div></div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${completionRate}%` }}/></div>
        {loading ? <p className="py-12 text-center text-sm text-muted">Loading habits…</p> : todayHabits.length ? <div className="mt-4 divide-y divide-slate-100">{todayHabits.map(h => {
          const done = doneIds.has(h.id);
          return <div key={h.id} className="flex items-center gap-3 py-4">
            <button disabled={busyId === h.id} onClick={() => toggleComplete(h)} aria-label={done ? `Undo ${h.name}` : `Complete ${h.name}`} className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${done ? 'border-emerald-200 bg-emerald-50 text-emerald-600' : 'border-slate-200 text-slate-300 hover:border-brand hover:text-brand'}`}>{done ? <Check size={18}/> : <span className="h-2 w-2 rounded-full bg-current"/>}</button>
            <div className="min-w-0 flex-1"><p className={`text-sm font-bold ${done ? 'text-slate-400 line-through' : 'text-ink'}`}>{h.name}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-muted"><Clock3 size={12}/>{timeLabel(h.start_time)} – {timeLabel(h.end_time)}</p>{h.description && <p className="mt-1 text-xs text-muted">{h.description}</p>}</div>
            {done && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">Done</span>}
          </div>;
        })}</div> : <div className="py-12 text-center"><CalendarDays className="mx-auto text-slate-300" size={28}/><p className="mt-3 text-sm font-bold">Nothing scheduled for today</p><p className="mt-1 text-xs text-muted">Build a habit and choose the days you want to practise it.</p><button onClick={openCreate} className="mt-4 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-white">Create your first habit</button></div>}
      </section>
      <div className="mt-5 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-line bg-white p-5"><div className="flex items-center gap-2 text-brand"><Flame size={18}/><span className="text-xs font-bold">Active habits</span></div><p className="mt-3 text-2xl font-extrabold">{habits.filter(h => h.is_active).length}</p><p className="mt-1 text-xs text-muted">Your current routines</p></div><div className="rounded-2xl border border-line bg-white p-5"><div className="flex items-center gap-2 text-brand"><CheckCircle2 size={18}/><span className="text-xs font-bold">Today's completion</span></div><p className="mt-3 text-2xl font-extrabold">{doneCount}/{todayHabits.length}</p><p className="mt-1 text-xs text-muted">Check in as you complete each habit</p></div></div>
    </> : <section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft">
      <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Your habit library</h2><p className="mt-1 text-xs text-muted">Create as many habits as you need. Archived habits keep their history.</p></div><button onClick={openCreate} className="rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white"><Plus size={14} className="mr-1 inline"/>Add habit</button></div>
      {loading ? <p className="py-10 text-center text-sm text-muted">Loading…</p> : habits.length ? <div className="mt-4 divide-y divide-slate-100">{habits.map(h => <div key={h.id} className="flex flex-wrap items-center gap-3 py-4"><span className="h-3 w-3 rounded-full" style={{ background: h.color }}/><div className="min-w-0 flex-1"><p className="text-sm font-bold">{h.name} {!h.is_active && <span className="ml-1 text-[10px] font-semibold text-slate-400">ARCHIVED</span>}</p><p className="mt-1 text-[11px] text-muted">{h.weekdays.map(d => DAYS[d]).join(', ')} · {timeLabel(h.start_time)}–{timeLabel(h.end_time)}</p></div>{h.is_active && <><button onClick={() => openEdit(h)} className="rounded-lg border border-line p-2 text-slate-500 hover:text-brand" aria-label={`Edit ${h.name}`}><Pencil size={15}/></button><button onClick={() => archiveHabit(h)} className="rounded-lg border border-line p-2 text-slate-500 hover:text-red-600" aria-label={`Archive ${h.name}`}><Trash2 size={15}/></button></>}</div>)}</div> : <p className="py-12 text-center text-sm text-muted">No habits yet. Add your first routine.</p>}
    </section>}
    {showForm && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={editingId ? 'Edit habit' : 'Create habit'}><form onSubmit={saveHabit} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
      <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-brand">Habit builder</p><h2 className="mt-1 text-xl font-extrabold">{editingId ? 'Edit habit' : 'Create a habit'}</h2></div><button type="button" onClick={() => setShowForm(false)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100" aria-label="Close"><X size={20}/></button></div>
      <label className="mt-6 block text-xs font-bold">Habit name<input required maxLength={120} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Read, exercise, study Python" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-brand"/></label>
      <label className="mt-4 block text-xs font-bold">Description (optional)<textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} rows={2} placeholder="What does completing this habit mean?" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-brand"/></label>
      <div className="mt-5"><p className="text-xs font-bold">Repeat on</p><div className="mt-2 grid grid-cols-7 gap-1.5">{DAYS.map((day, i) => <button key={day} type="button" onClick={() => setDraft(d => ({ ...d, weekdays: d.weekdays.includes(i) ? d.weekdays.filter(x => x !== i) : [...d.weekdays, i] }))} className={`rounded-xl py-2.5 text-[11px] font-bold ${draft.weekdays.includes(i) ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>{day}</button>)}</div><div className="mt-2 flex gap-2"><button type="button" onClick={() => setDraft(d => ({ ...d, weekdays: [1,2,3,4,5] }))} className="text-[11px] font-semibold text-brand">Weekdays</button><button type="button" onClick={() => setDraft(d => ({ ...d, weekdays: [0,6] }))} className="text-[11px] font-semibold text-brand">Weekends</button><button type="button" onClick={() => setDraft(d => ({ ...d, weekdays: [0,1,2,3,4,5,6] }))} className="text-[11px] font-semibold text-brand">Every day</button></div></div>
      <div className="mt-5 grid grid-cols-2 gap-3"><label className="text-xs font-bold">Start time<input type="time" required value={draft.start_time} onChange={e => setDraft({ ...draft, start_time: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label><label className="text-xs font-bold">End time<input type="time" required value={draft.end_time} onChange={e => setDraft({ ...draft, end_time: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label></div>
      <div className="mt-5 grid grid-cols-2 gap-3"><label className="text-xs font-bold">Start date<input type="date" required value={draft.start_date} onChange={e => setDraft({ ...draft, start_date: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label><label className="text-xs font-bold">End date (optional)<input type="date" min={draft.start_date} value={draft.end_date} onChange={e => setDraft({ ...draft, end_date: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label></div>
      <div className="mt-5"><p className="text-xs font-bold">Colour</p><div className="mt-2 flex gap-3">{COLORS.map(color => <button type="button" key={color} onClick={() => setDraft({ ...draft, color })} className={`h-8 w-8 rounded-full ${draft.color === color ? 'ring-2 ring-offset-2 ring-slate-500' : ''}`} style={{ background: color }} aria-label={`Choose ${color}`}/>)}</div></div>
      <button disabled={saving} type="submit" className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{saving ? 'Saving…' : <><Sparkles size={16}/>{editingId ? 'Save changes' : 'Create habit'}</>}</button>
    </form></div>}
  </div>;
}

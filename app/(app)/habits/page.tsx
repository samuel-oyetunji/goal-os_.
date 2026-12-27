'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, Clock3, Flame, Pencil, Plus, Sparkles, Trash2, X, Pause, Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

type Habit = {
  id: string; name: string; description: string | null; weekdays: number[];
  start_time: string; end_time: string; start_date: string; end_date: string | null;
  color: string; is_active: boolean;
};
type Checkin = { id: string; habit_id: string; completed_date: string; status: 'completed' | 'missed' | 'skipped' };
type Draft = {
  name: string; description: string; weekdays: number[]; start_time: string;
  end_time: string; start_date: string; end_date: string; color: string;
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#6258E8', '#0F9F78', '#E58B35', '#D65B83', '#3979C9', '#7B61A8'];
const dateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const shiftDate = (key: string, n: number) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dateKey(d); };
const emptyDraft = (): Draft => ({ name: '', description: '', weekdays: [1,2,3,4,5], start_time: '07:00', end_time: '08:00', start_date: dateKey(new Date()), end_date: '', color: COLORS[0] });
const timeLabel = (v: string) => new Date('2000-01-01T' + v.slice(0,5) + ':00').toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function HabitsPage() {
  const [tab, setTab] = useState<'tracker'|'builder'>('tracker');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [selectedDate, setSelectedDate] = useState(dateKey(new Date()));
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [editingId, setEditingId] = useState<string|null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string|null>(null);
  const [error, setError] = useState('');
  const today = dateKey(new Date());
  const historyStart = shiftDate(today, -27);

  const load = useCallback(async () => {
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to manage your habits.');
    const [h,c] = await Promise.all([
      db.from('habits').select('id,name,description,weekdays,start_time,end_time,start_date,end_date,color,is_active').order('created_at', {ascending:true}),
      db.from('habit_completions').select('id,habit_id,completed_date,status').gte('completed_date', historyStart).lte('completed_date', today),
    ]);
    if (h.error) throw h.error;
    if (c.error) throw c.error;
    setHabits((h.data ?? []) as Habit[]);
    setCheckins((c.data ?? []) as Checkin[]);
  }, [historyStart, today]);

  useEffect(() => {
    let alive = true;
    (async () => { try { await load(); } catch(e) { if(alive) setError(e instanceof Error ? e.message : 'Could not load habits.'); } finally { if(alive) setLoading(false); } })();
    return () => { alive = false; };
  }, [load]);

  const scheduled = useMemo(() => habits.filter(h =>
    h.weekdays.includes(new Date(selectedDate + 'T12:00:00').getDay()) &&
    h.start_date <= selectedDate && (!h.end_date || h.end_date >= selectedDate) &&
    (selectedDate === today ? h.is_active : true)
  ), [habits, selectedDate, today]);
  const selectedCheckins = useMemo(() => new Map(checkins.filter(c => c.completed_date === selectedDate).map(c => [c.habit_id,c])), [checkins,selectedDate]);
  const completedCount = scheduled.filter(h => selectedCheckins.get(h.id)?.status === 'completed').length;
  const rate = scheduled.length ? Math.round(completedCount / scheduled.length * 100) : 0;
  const weekDates = useMemo(() => Array.from({length:7},(_,i)=>shiftDate(selectedDate, i - new Date(selectedDate+'T12:00:00').getDay())),[selectedDate]);
  const weekStats = useMemo(() => weekDates.map(day => {
    const dayOfWeek = new Date(day+'T12:00:00').getDay();
    const due = habits.filter(h => h.weekdays.includes(dayOfWeek) && h.start_date <= day && (!h.end_date || h.end_date >= day) && (day <= today ? true : h.is_active));
    const done = due.filter(h => checkins.some(c => c.habit_id === h.id && c.completed_date === day && c.status === 'completed')).length;
    return {day,due:due.length,done};
  }),[weekDates,habits,checkins,today]);

  function streakFor(h: Habit) {
    let cursor = today;
    if (selectedDate < today) cursor = selectedDate;
    else if (h.weekdays.includes(new Date(today + 'T12:00:00').getDay()) && !checkins.some(c => c.habit_id === h.id && c.completed_date === today && c.status === 'completed')) cursor = shiftDate(today, -1);
    let streak = 0;
    for (let i=0; i<366; i++) {
      const d = new Date(cursor+'T12:00:00');
      if (!h.weekdays.includes(d.getDay()) || cursor < h.start_date || (h.end_date && cursor > h.end_date)) { cursor = shiftDate(cursor,-1); continue; }
      const hit = checkins.find(c => c.habit_id === h.id && c.completed_date === cursor && c.status === 'completed');
      if (!hit) break;
      streak++;
      cursor = shiftDate(cursor,-1);
    }
    return streak;
  }

  function openCreate() { setEditingId(null); setDraft(emptyDraft()); setError(''); setShowForm(true); setTab('builder'); }
  function openEdit(h: Habit) {
    setEditingId(h.id);
    setDraft({name:h.name,description:h.description??'',weekdays:[...h.weekdays],start_time:h.start_time.slice(0,5),end_time:h.end_time.slice(0,5),start_date:h.start_date,end_date:h.end_date??'',color:h.color});
    setError(''); setShowForm(true);
  }
  async function saveHabit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('');
    if (!draft.name.trim()) return setError('Give this habit a name.');
    if (!draft.weekdays.length) return setError('Choose at least one day.');
    if (draft.end_time <= draft.start_time) return setError('End time must be later than start time.');
    if (draft.end_date && draft.end_date < draft.start_date) return setError('End date cannot be before start date.');
    setSaving(true);
    const db = getSupabase();
    const {data:{user}} = await db.auth.getUser();
    if (!user) { setSaving(false); return setError('Your session has expired. Sign in again.'); }
    const payload = {user_id:user.id,name:draft.name.trim(),description:draft.description.trim()||null,weekdays:[...draft.weekdays].sort((a,b)=>a-b),start_time:draft.start_time,end_time:draft.end_time,start_date:draft.start_date,end_date:draft.end_date||null,color:draft.color};
    const result = editingId ? await db.from('habits').update(payload).eq('id',editingId) : await db.from('habits').insert(payload);
    if(result.error) setError(result.error.message);
    else { await load(); setShowForm(false); setEditingId(null); setDraft(emptyDraft()); }
    setSaving(false);
  }

  async function setStatus(h: Habit, status: Checkin['status'] | null) {
    setBusyId(h.id); setError('');
    const db = getSupabase();
    const {data:{user}} = await db.auth.getUser();
    if(!user) { setBusyId(null); return setError('Please sign in again.'); }
    const existing = selectedCheckins.get(h.id);
    const result = status === null
      ? await db.from('habit_completions').delete().eq('habit_id',h.id).eq('completed_date',selectedDate)
      : await db.from('habit_completions').upsert({user_id:user.id,habit_id:h.id,completed_date:selectedDate,status},{onConflict:'habit_id,completed_date'}).select('id,habit_id,completed_date,status').single();
    if(result.error) setError(result.error.message);
    else if(status === null) setCheckins(prev=>prev.filter(c=>!(c.habit_id===h.id&&c.completed_date===selectedDate)));
    else if(result.data) setCheckins(prev=>[...prev.filter(c=>!(c.habit_id===h.id&&c.completed_date===selectedDate)),result.data as Checkin]);
    setBusyId(null);
  }

  async function setActive(h: Habit, active: boolean) {
    setBusyId(h.id); setError('');
    const {error:e} = await getSupabase().from('habits').update({is_active:active}).eq('id',h.id);
    if(e) setError(e.message); else setHabits(prev=>prev.map(x=>x.id===h.id?{...x,is_active:active}:x));
    setBusyId(null);
  }
  async function deleteHabit(h: Habit) {
    if(!window.confirm('Permanently delete "'+h.name+'" and its habit check-in history? This cannot be undone.')) return;
    setBusyId(h.id);
    const {error:e}=await getSupabase().from('habits').delete().eq('id',h.id);
    if(e) setError(e.message); else { setHabits(prev=>prev.filter(x=>x.id!==h.id)); setCheckins(prev=>prev.filter(x=>x.habit_id!==h.id)); }
    setBusyId(null);
  }

  return <div className="mx-auto max-w-5xl">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Consistency system</p><h1 className="mt-2 text-3xl font-extrabold">Habits that move you forward.</h1><p className="mt-2 text-sm text-muted">Build routines. Track the work. See your consistency.</p></div>
      <button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-bold text-white"><Plus size={16}/> Build a habit</button>
    </div>
    <div className="mt-7 flex gap-2 rounded-xl bg-slate-100 p-1">
      <button onClick={()=>setTab('tracker')} className={'flex-1 rounded-lg px-4 py-2.5 text-xs font-bold '+(tab==='tracker'?'bg-white text-brand shadow-sm':'text-slate-500')}>Habit tracker</button>
      <button onClick={()=>setTab('builder')} className={'flex-1 rounded-lg px-4 py-2.5 text-xs font-bold '+(tab==='builder'?'bg-white text-brand shadow-sm':'text-slate-500')}>Habit builder</button>
    </div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    {tab==='tracker' ? <>
      <section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-semibold text-muted">Daily check-in</p><h2 className="mt-1 text-xl font-extrabold">{new Date(selectedDate+'T12:00:00').toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</h2><p className="mt-1 text-xs text-muted">{completedCount} of {scheduled.length} completed · {rate}%</p></div>
          <div className="flex items-center gap-2"><button onClick={()=>setSelectedDate(d=>shiftDate(d,-1))} className="rounded-lg border border-line p-2" aria-label="Previous day"><ChevronLeft size={16}/></button><input type="date" value={selectedDate} max={today} onChange={e=>setSelectedDate(e.target.value)} className="rounded-lg border border-line px-2 py-2 text-xs"/><button disabled={selectedDate>=today} onClick={()=>setSelectedDate(d=>shiftDate(d,1))} className="rounded-lg border border-line p-2 disabled:opacity-30" aria-label="Next day"><ChevronRight size={16}/></button><button onClick={()=>setSelectedDate(today)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold">Today</button></div>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{width:rate+'%'}}/></div>
        {loading ? <p className="py-12 text-center text-sm text-muted">Loading habits…</p> : scheduled.length ? <div className="mt-4 divide-y divide-slate-100">{scheduled.map(h=>{
          const checkin=selectedCheckins.get(h.id); const status=checkin?.status;
          return <div key={h.id} className="flex flex-wrap items-center gap-3 py-4">
            <span className="h-3 w-3 rounded-full" style={{background:h.color}}/>
            <div className="min-w-0 flex-1"><p className="text-sm font-bold">{h.name}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-muted"><Clock3 size={12}/>{timeLabel(h.start_time)} – {timeLabel(h.end_time)}</p>{h.description&&<p className="mt-1 text-xs text-muted">{h.description}</p>}<p className="mt-1 text-[10px] font-semibold text-brand"><Flame size={11} className="mr-1 inline"/> {streakFor(h)} day streak</p></div>
            <div className="flex items-center gap-1.5">
              <button disabled={busyId===h.id||selectedDate>today} onClick={()=>setStatus(h,status==='completed'?null:'completed')} className={'rounded-lg px-2.5 py-2 text-[10px] font-bold '+(status==='completed'?'bg-emerald-100 text-emerald-700':'bg-slate-100 text-slate-600')}><Check size={13} className="mr-1 inline"/>Done</button>
              <button disabled={busyId===h.id||selectedDate>=today} onClick={()=>setStatus(h,status==='missed'?null:'missed')} className={'rounded-lg px-2.5 py-2 text-[10px] font-bold '+(status==='missed'?'bg-rose-100 text-rose-700':'bg-slate-100 text-slate-600')}>Missed</button>
            </div>
          </div>;
        })}</div>:<div className="py-12 text-center"><CalendarDays className="mx-auto text-slate-300" size={28}/><p className="mt-3 text-sm font-bold">Nothing scheduled for this day</p><p className="mt-1 text-xs text-muted">Choose another date or build a habit for this day.</p><button onClick={openCreate} className="mt-4 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-white">Create a habit</button></div>}
      </section>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5 shadow-soft">
        <div className="flex items-center justify-between"><div><h3 className="font-extrabold">Weekly progress</h3><p className="mt-1 text-xs text-muted">Completed habits against scheduled habits</p></div><span className="text-xs font-bold text-brand">{weekStats.reduce((a,x)=>a+x.done,0)}/{weekStats.reduce((a,x)=>a+x.due,0)}</span></div>
        <div className="mt-5 grid grid-cols-7 gap-2">{weekStats.map(x=><button key={x.day} onClick={()=>setSelectedDate(x.day)} className={'rounded-xl p-2 text-center '+(x.day===selectedDate?'bg-indigo-50 ring-1 ring-brand':'bg-slate-50')}><span className="block text-[10px] text-muted">{DAYS[new Date(x.day+'T12:00:00').getDay()]}</span><span className="my-2 block text-sm font-extrabold">{x.done}/{x.due}</span><span className="block h-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full bg-brand" style={{width:(x.due?x.done/x.due*100:0)+'%'}}/></span></button>)}</div>
      </section>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5">
        <div className="flex items-center gap-2"><CalendarDays size={17} className="text-brand"/><h3 className="font-extrabold">Last 28 days</h3></div>
        <div className="mt-4 grid grid-cols-7 gap-2">{Array.from({length:28},(_,i)=>shiftDate(today,i-27)).map(day=>{
          const n=checkins.filter(c=>c.completed_date===day&&c.status==='completed').length;
          const m=checkins.filter(c=>c.completed_date===day&&c.status==='missed').length;
          return <button key={day} onClick={()=>setSelectedDate(day)} title={day+' · '+n+' completed · '+m+' missed'} className={'rounded-lg border p-2 text-center '+(day===selectedDate?'border-brand bg-indigo-50':'border-slate-100 bg-white')}><span className="block text-[10px] text-muted">{Number(day.slice(-2))}</span><span className="mt-1 block text-[10px] font-bold">{n? '✓ '+n : m? '– '+m : '·'}</span></button>;
        })}</div>
        <p className="mt-3 text-[10px] text-muted">✓ completed · – missed · select a date to review its check-ins</p>
      </section>
      <div className="mt-5 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-line bg-white p-5"><div className="flex items-center gap-2 text-brand"><Flame size={18}/><span className="text-xs font-bold">Active habits</span></div><p className="mt-3 text-2xl font-extrabold">{habits.filter(h=>h.is_active).length}</p></div><div className="rounded-2xl border border-line bg-white p-5"><div className="flex items-center gap-2 text-brand"><CheckCircle2 size={18}/><span className="text-xs font-bold">Completion rate</span></div><p className="mt-3 text-2xl font-extrabold">{rate}%</p></div></div>
    </>:<section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-soft">
      <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Your habit library</h2><p className="mt-1 text-xs text-muted">Create, edit, pause, resume or remove routines.</p></div><button onClick={openCreate} className="rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white"><Plus size={14} className="mr-1 inline"/>Add habit</button></div>
      {loading?<p className="py-10 text-center text-sm text-muted">Loading…</p>:habits.length?<div className="mt-4 divide-y divide-slate-100">{habits.map(h=><div key={h.id} className="flex flex-wrap items-center gap-3 py-4"><span className="h-3 w-3 rounded-full" style={{background:h.color}}/><div className="min-w-0 flex-1"><p className="text-sm font-bold">{h.name} {!h.is_active&&<span className="ml-1 text-[10px] font-semibold text-amber-600">PAUSED</span>}</p><p className="mt-1 text-[11px] text-muted">{h.weekdays.map(d=>DAYS[d]).join(', ')} · {timeLabel(h.start_time)}–{timeLabel(h.end_time)} · from {h.start_date}{h.end_date?' to '+h.end_date:''}</p>{h.description&&<p className="mt-1 text-xs text-muted">{h.description}</p>}</div><button onClick={()=>openEdit(h)} className="rounded-lg border border-line p-2 text-slate-500 hover:text-brand" aria-label={'Edit '+h.name}><Pencil size={15}/></button><button disabled={busyId===h.id} onClick={()=>setActive(h,!h.is_active)} className="rounded-lg border border-line p-2 text-slate-500 hover:text-brand" aria-label={h.is_active?'Pause '+h.name:'Resume '+h.name}>{h.is_active?<Pause size={15}/>:<Play size={15}/>}</button><button disabled={busyId===h.id} onClick={()=>deleteHabit(h)} className="rounded-lg border border-line p-2 text-slate-500 hover:text-red-600" aria-label={'Delete '+h.name}><Trash2 size={15}/></button></div>)}</div>:<p className="py-12 text-center text-sm text-muted">No habits yet. Add your first routine.</p>}
    </section>}
    {showForm&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={editingId?'Edit habit':'Create habit'}><form onSubmit={saveHabit} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
      <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-brand">Habit builder</p><h2 className="mt-1 text-xl font-extrabold">{editingId?'Edit habit':'Create a habit'}</h2></div><button type="button" onClick={()=>setShowForm(false)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100" aria-label="Close"><X size={20}/></button></div>
      <label className="mt-6 block text-xs font-bold">Habit name<input required maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})} placeholder="e.g. Read, exercise, study Python" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-brand"/></label>
      <label className="mt-4 block text-xs font-bold">Description (optional)<textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} rows={2} placeholder="What does completing this habit mean?" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-brand"/></label>
      <div className="mt-5"><p className="text-xs font-bold">Repeat on</p><div className="mt-2 grid grid-cols-7 gap-1.5">{DAYS.map((day,i)=><button key={day} type="button" onClick={()=>setDraft(d=>({...d,weekdays:d.weekdays.includes(i)?d.weekdays.filter(x=>x!==i):[...d.weekdays,i]}))} className={'rounded-xl py-2.5 text-[11px] font-bold '+(draft.weekdays.includes(i)?'bg-brand text-white':'bg-slate-100 text-slate-500')}>{day}</button>)}</div><div className="mt-2 flex gap-3"><button type="button" onClick={()=>setDraft(d=>({...d,weekdays:[1,2,3,4,5]}))} className="text-[11px] font-semibold text-brand">Weekdays</button><button type="button" onClick={()=>setDraft(d=>({...d,weekdays:[0,6]}))} className="text-[11px] font-semibold text-brand">Weekends</button><button type="button" onClick={()=>setDraft(d=>({...d,weekdays:[0,1,2,3,4,5,6]}))} className="text-[11px] font-semibold text-brand">Every day</button></div></div>
      <div className="mt-5 grid grid-cols-2 gap-3"><label className="text-xs font-bold">Start time<input type="time" required value={draft.start_time} onChange={e=>setDraft({...draft,start_time:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label><label className="text-xs font-bold">End time<input type="time" required value={draft.end_time} onChange={e=>setDraft({...draft,end_time:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label></div>
      <div className="mt-5 grid grid-cols-2 gap-3"><label className="text-xs font-bold">Start date<input type="date" required value={draft.start_date} onChange={e=>setDraft({...draft,start_date:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label><label className="text-xs font-bold">End date (optional)<input type="date" min={draft.start_date} value={draft.end_date} onChange={e=>setDraft({...draft,end_date:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label></div>
      <div className="mt-5"><p className="text-xs font-bold">Colour</p><div className="mt-2 flex gap-3">{COLORS.map(color=><button type="button" key={color} onClick={()=>setDraft({...draft,color})} className={'h-8 w-8 rounded-full '+(draft.color===color?'ring-2 ring-offset-2 ring-slate-500':'')} style={{background:color}} aria-label={'Choose '+color}/>)}</div></div>
      <button disabled={saving} type="submit" className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{saving?'Saving…':<><Sparkles size={16}/>{editingId?'Save changes':'Create habit'}</>}</button>
    </form></div>}
  </div>;
}

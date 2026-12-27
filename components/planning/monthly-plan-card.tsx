'use client';
import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Pencil, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { generateMonthlyPlanDates, type MonthlyPlan } from '@/lib/planning/monthly-plan';

type Plan = MonthlyPlan & { id: string; goalId: string; status: string; notes?: string | null };
type Occurrence = { id: string; due_date: string; planned_value: number | null; actual_value: number; status: string; note: string | null };
export function MonthlyPlanCard({ plan, goalTitle, onEdit, onDelete }: { plan: Plan; goalTitle: string; onEdit: (plan: Plan) => void; onDelete: (id: string) => void }) {
  const [items, setItems] = useState<Occurrence[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function load() {
    const { data, error: queryError } = await getSupabase().from('monthly_plan_occurrences').select('id,due_date,planned_value,actual_value,status,note').eq('monthly_plan_id', plan.id).order('due_date');
    if (queryError) setError(queryError.message); else setItems((data ?? []) as Occurrence[]);
  }
  useEffect(() => { void load(); }, [plan.id]);
  async function update(item: Occurrence, complete: boolean) {
    setBusyId(item.id); setError('');
    try {
      const actual = complete ? (Number(item.planned_value ?? 1)) : 0;
      const { error: updateError } = await getSupabase().from('monthly_plan_occurrences').update({
        status: complete ? 'completed' : 'pending', actual_value: actual,
        completed_at: complete ? new Date().toISOString() : null,
      }).eq('id', item.id);
      if (updateError) throw updateError;
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update session.'); }
    finally { setBusyId(null); }
  }
  async function editScore(item: Occurrence) {
    const current = String(item.actual_value ?? 0);
    const raw = window.prompt(`Actual score/value for ${item.due_date}:`, current);
    if (raw === null) return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) { setError('Enter a valid non-negative number.'); return; }
    setBusyId(item.id); setError('');
    try {
      const { error: updateError } = await getSupabase().from('monthly_plan_occurrences').update({ actual_value: value, status: value > 0 ? 'completed' : 'pending', completed_at: value > 0 ? new Date().toISOString() : null }).eq('id', item.id);
      if (updateError) throw updateError;
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not edit score.'); }
    finally { setBusyId(null); }
  }
  const total = items.reduce((sum, item) => sum + Number(item.actual_value || 0), 0);
  const completed = items.filter(item => item.status === 'completed').length;
  const dates = generateMonthlyPlanDates(plan);
  return <article className="rounded-xl border border-line p-4">
    <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-extrabold">{plan.title}</h3><p className="mt-1 text-[11px] text-muted">{goalTitle} · {dates.length} planned sessions</p></div><span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold capitalize text-emerald-700">{plan.status}</span></div>
    <p className="mt-3 text-xs text-slate-600">{plan.startDate} – {plan.endDate}</p>
    <div className="mt-2 flex flex-wrap gap-1">{plan.weekdays.length ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].filter((_,i)=>plan.weekdays.includes(i as 0|1|2|3|4|5|6)).map(d=><span key={d} className="rounded-md bg-indigo-50 px-2 py-1 text-[10px] font-bold text-brand">{d}</span>) : <span className="text-[10px] text-muted">Every day</span>}</div>
    <div className="mt-4 grid grid-cols-3 gap-2"><div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted">Sessions</p><p className="mt-1 text-sm font-extrabold">{items.length}</p></div><div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted">Completed</p><p className="mt-1 text-sm font-extrabold">{completed}</p></div><div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted">Actual score</p><p className="mt-1 truncate text-sm font-extrabold">{total.toLocaleString()}</p></div></div>
    <div className="mt-4 flex flex-wrap justify-between gap-2"><button onClick={()=>setExpanded(v=>!v)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-bold">{expanded?'Hide sessions':'Track sessions'} {expanded?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</button><div className="flex gap-2"><button onClick={()=>onEdit(plan)} className="rounded-lg border border-line px-3 py-2 text-[11px] font-bold"><Pencil size={13}/></button><button onClick={()=>onDelete(plan.id)} className="rounded-lg border border-red-100 px-3 py-2 text-[11px] font-bold text-red-600"><Trash2 size={13}/></button></div></div>
    {error&&<p role="alert" className="mt-3 text-[11px] text-red-600">{error}</p>}
    {expanded&&<div className="mt-4 max-h-80 space-y-2 overflow-y-auto border-t border-line pt-3">{items.length?items.map(item=><div key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"><div className="min-w-0"><p className="text-xs font-bold">{new Date(`${item.due_date}T00:00:00`).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</p><p className="text-[10px] text-muted">Actual: {Number(item.actual_value).toLocaleString()} · Planned: {Number(item.planned_value??0).toLocaleString()}</p></div><div className="flex shrink-0 gap-1"><button disabled={busyId===item.id} onClick={()=>void editScore(item)} className="rounded-md border border-line bg-white px-2 py-1 text-[10px] font-bold">Edit score</button><button disabled={busyId===item.id} onClick={()=>void update(item,item.status!=='completed')} aria-label={item.status==='completed'?'Mark incomplete':'Mark complete'} className={`rounded-md px-2 py-1 text-[10px] font-bold ${item.status==='completed'?'bg-emerald-100 text-emerald-700':'bg-white border border-line text-slate-600'}`}>{item.status==='completed'?<Check size={13}/>: 'Done'}</button></div></div>):<p className="text-xs text-muted">No session dates generated yet. Re-save the plan to generate them.</p>}</div>}
  </article>;
}

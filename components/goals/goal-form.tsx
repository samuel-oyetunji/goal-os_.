'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, LoaderCircle, Target } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

type ParentGoal = { id: string; title: string; status: string };

export function GoalForm() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('personal');
  const [unit, setUnit] = useState('units');
  const [target, setTarget] = useState('');
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [due, setDue] = useState('');
  const [priority, setPriority] = useState('2');
  const [parentGoalId, setParentGoalId] = useState('');
  const [parentGoals, setParentGoals] = useState<ParentGoal[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const supabase = getSupabase();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) return;
        const { data, error: goalsError } = await supabase
          .from('goals')
          .select('id,title,status')
          .neq('status', 'archived')
          .is('parent_goal_id', null)
          .order('created_at', { ascending: false });
        if (goalsError) throw goalsError;
        if (!live) return;
        const rows = (data ?? []) as ParentGoal[];
        setParentGoals(rows);
        const requestedParent = new URLSearchParams(window.location.search).get('parent');
        if (requestedParent && rows.some(goal => goal.id === requestedParent)) setParentGoalId(requestedParent);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Could not load parent goals.');
      }
    })();
    return () => { live = false; };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const numericTarget = Number(target);
    if (!title.trim()) { setError('Enter a goal name.'); return; }
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) { setError('Enter a target greater than zero.'); return; }
    if (due && due < start) { setError('The deadline cannot be before the start date.'); return; }
    setBusy(true);
    try {
      const supabase = getSupabase();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) { router.push('/auth'); return; }
      const { data, error: insertError } = await supabase.from('goals').insert({
        user_id: user.id,
        parent_goal_id: parentGoalId || null,
        title: title.trim(),
        description: description.trim() || null,
        category,
        unit: unit.trim() || 'units',
        target_value: numericTarget,
        starting_value: 0,
        start_date: start,
        due_date: due || null,
        priority: Number(priority),
      }).select('id').single();
      if (insertError) throw insertError;
      router.push(`/goals/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create goal.');
    } finally {
      setBusy(false);
    }
  }

  const input = 'mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink outline-none transition placeholder:text-slate-300 focus:border-brand focus:ring-4 focus:ring-indigo-50';
  return <div className="mx-auto max-w-3xl">
    <Link href="/goals" className="inline-flex items-center gap-2 text-xs font-semibold text-muted hover:text-ink"><ArrowLeft size={15}/> Back to goals</Link>
    <div className="mt-6 flex items-start gap-4">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-brand"><Target size={23}/></div>
      <div><p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Goal builder</p><h1 className="mt-1 text-3xl font-extrabold">Create a meaningful goal.</h1><p className="mt-2 text-sm text-muted">Define the outcome first. You can add smaller goals and recurring actions beneath it.</p></div>
    </div>
    <form onSubmit={submit} className="mt-8 space-y-6 rounded-2xl border border-line bg-white p-6 shadow-soft sm:p-8">
      <div><label className="text-xs font-bold">Goal name *</label><input required maxLength={140} value={title} onChange={e=>setTitle(e.target.value)} className={input} placeholder="e.g. Build a ₦6 million investment portfolio"/></div>
      <div><label className="text-xs font-bold">Why does this matter? <span className="font-normal text-muted">(optional)</span></label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} className={input} placeholder="Describe the outcome you want and why it matters."/></div>
      <div><label className="text-xs font-bold">Parent goal <span className="font-normal text-muted">(optional)</span></label><select value={parentGoalId} onChange={e=>setParentGoalId(e.target.value)} className={input}><option value="">Standalone goal</option>{parentGoals.map(goal=><option key={goal.id} value={goal.id}>{goal.title} · {goal.status}</option>)}</select><p className="mt-1.5 text-[11px] text-muted">Choose a main goal to make this a subgoal. Subgoals are kept one level below main goals.</p></div>
      <div className="grid gap-5 sm:grid-cols-2"><div><label className="text-xs font-bold">Category</label><select value={category} onChange={e=>setCategory(e.target.value)} className={input}>{['personal','financial','career','learning','academic','health','fitness','other'].map(v=><option key={v} value={v}>{v[0].toUpperCase()+v.slice(1)}</option>)}</select></div><div><label className="text-xs font-bold">Measurement unit</label><input value={unit} onChange={e=>setUnit(e.target.value)} className={input} placeholder="e.g. NGN, books, hours, kg"/></div></div>
      <div><label className="text-xs font-bold">Target value *</label><input required type="number" min="0.0001" step="any" value={target} onChange={e=>setTarget(e.target.value)} className={input} placeholder="e.g. 500000"/><p className="mt-1.5 text-[11px] text-muted">Enter the numeric outcome. Currency and units are specified separately.</p></div>
      <div className="grid gap-5 sm:grid-cols-3"><div><label className="text-xs font-bold">Start date *</label><input required type="date" value={start} onChange={e=>setStart(e.target.value)} className={input}/></div><div><label className="text-xs font-bold">Deadline</label><input type="date" min={start} value={due} onChange={e=>setDue(e.target.value)} className={input}/></div><div><label className="text-xs font-bold">Priority</label><select value={priority} onChange={e=>setPriority(e.target.value)} className={input}><option value="1">High</option><option value="2">Medium</option><option value="3">Low</option></select></div></div>
      {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      <div className="flex flex-col-reverse justify-end gap-3 border-t border-line pt-5 sm:flex-row"><Link href="/goals" className="rounded-xl border border-line px-5 py-3 text-center text-xs font-bold text-slate-600">Cancel</Link><button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-xs font-bold text-white disabled:opacity-60">{busy&&<LoaderCircle size={15} className="animate-spin"/>}Create goal</button></div>
    </form>
  </div>;
}

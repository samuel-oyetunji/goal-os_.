'use client';
import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

type Item = {
  id: string;
  due_at: string;
  status: string;
  planned_value: number | null;
  goal_id: string;
};
type GoalName = { id: string; title: string };

export default function CalendarPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const db = getSupabase();
        const { data: { user } } = await db.auth.getUser();
        if (!user) throw new Error('Sign in to view your calendar.');

        const from = new Date();
        from.setDate(1);
        from.setHours(0, 0, 0, 0);
        const to = new Date(from);
        to.setMonth(to.getMonth() + 1);

        const { data, error: queryError } = await db
          .from('scheduled_occurrences')
          .select('id,due_at,status,planned_value,goal_id')
          .gte('due_at', from.toISOString())
          .lt('due_at', to.toISOString())
          .order('due_at');
        if (queryError) throw queryError;

        const rows = (data ?? []) as Item[];
        const ids = [...new Set(rows.map((row) => row.goal_id))];
        let map: Record<string, string> = {};

        if (ids.length) {
          const { data: goals, error: goalsError } = await db
            .from('goals')
            .select('id,title')
            .in('id', ids);
          if (goalsError) throw goalsError;

          // Supabase's untyped client can infer this query result as never[].
          // Narrow it to the exact projection used by this page.
          const goalRows = (goals ?? []) as unknown as GoalName[];
          map = goalRows.reduce<Record<string, string>>((acc, goal) => {
            acc[goal.id] = goal.title;
            return acc;
          }, {});
        }

        if (live) {
          setItems(rows);
          setNames(map);
        }
      } catch (cause) {
        if (live) setError(cause instanceof Error ? cause.message : 'Could not load calendar.');
      } finally {
        if (live) setLoading(false);
      }
    })();

    return () => { live = false; };
  }, []);

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Planning</p>
      <h1 className="mt-2 text-3xl font-extrabold">Your calendar.</h1>
      <p className="mt-2 text-sm text-muted">Scheduled goal commitments for this month.</p>
      <section className="mt-7 rounded-2xl border border-line bg-white p-6 shadow-soft">
        <div className="flex items-center gap-3">
          <CalendarDays className="text-brand" />
          <h2 className="text-sm font-extrabold">This month's commitments</h2>
        </div>
        {error && <p className="mt-4 text-xs text-red-600">{error}</p>}
        {loading ? (
          <p className="mt-5 text-sm text-muted">Loading…</p>
        ) : items.length ? (
          <div className="mt-5 divide-y divide-slate-100">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-bold">{names[item.goal_id] ?? 'Goal commitment'}</p>
                  <p className="mt-1 text-xs text-muted">{new Date(item.due_at).toLocaleString()}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold capitalize text-slate-600">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-5 rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-muted">
            No commitments generated for this month yet. Add a recurring plan to one of your goals.
          </p>
        )}
      </section>
    </div>
  );
}

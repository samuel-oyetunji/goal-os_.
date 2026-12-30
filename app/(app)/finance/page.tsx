'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { progressPercent } from '@/lib/calculations/progress';

type Goal = { id:string; title:string; unit:string; target_value:number; starting_value:number; status:string };
type ChildGoal = { id:string; parent_goal_id:string; target_value:number; starting_value:number };

export default function FinancePage() {
  const [goals,setGoals]=useState<Goal[]>([]);
  const [children,setChildren]=useState<ChildGoal[]>([]);
  const [values,setValues]=useState<Record<string,number>>({});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');

  useEffect(()=>{
    let live=true;
    (async()=>{
      try {
        const db=getSupabase();
        const {data:{user}}=await db.auth.getUser();
        if(!user) throw new Error('Sign in to view financial goals.');
        const {data,error:goalError}=await db.from('goals').select('id,title,unit,target_value,starting_value,status').eq('category','financial').is('parent_goal_id',null).order('created_at',{ascending:false});
        if(goalError) throw goalError;
        const rows=(data??[]) as Goal[];
        const parentIds=rows.map(goal=>goal.id);
        const {data:childData,error:childError}=parentIds.length
          ? await db.from('goals').select('id,parent_goal_id,target_value,starting_value').in('parent_goal_id',parentIds)
          : {data:[],error:null};
        if(childError) throw childError;
        const childRows=(childData??[]) as ChildGoal[];
        const ids=[...parentIds,...childRows.map(child=>child.id)];
        const {data:entries,error:entryError}=ids.length
          ? await db.from('progress_entries').select('goal_id,value').in('goal_id',ids)
          : {data:[],error:null};
        if(entryError) throw entryError;
        const totals=(entries??[]).reduce<Record<string,number>>((acc,entry)=>{
          acc[entry.goal_id]=(acc[entry.goal_id]??0)+Number(entry.value);
          return acc;
        },{});
        if(live){setGoals(rows);setChildren(childRows);setValues(totals);}
      } catch(e) {
        if(live)setError(e instanceof Error?e.message:'Could not load financial goals.');
      } finally {if(live)setLoading(false);}
    })();
    return ()=>{live=false;};
  },[]);

  return <div>
    <p className="text-xs font-bold uppercase tracking-[.14em] text-brand">Money goals</p>
    <h1 className="mt-2 text-3xl font-extrabold">Financial progress.</h1>
    <p className="mt-2 text-sm text-muted">Track targets separately from actual savings and investments.</p>
    {error&&<p className="mt-5 text-sm text-red-600">{error}</p>}
    <div className="mt-7 grid gap-4 md:grid-cols-2">
      {loading?<div className="h-36 animate-pulse rounded-2xl bg-white"/>:goals.length?goals.map(goal=>{
        const actual=Number(goal.starting_value)+(values[goal.id]??0);
        const directPercent=progressPercent(actual,Number(goal.target_value));
        const goalChildren=children.filter(child=>child.parent_goal_id===goal.id);
        const childPercent=goalChildren.length?goalChildren.reduce((sum,child)=>sum+progressPercent(Number(child.starting_value)+(values[child.id]??0),Number(child.target_value)),0)/goalChildren.length:0;
        const percent=goalChildren.length?directPercent*0.5+childPercent*0.5:directPercent;
        return <Link key={goal.id} href={`/goals/${goal.id}`} className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Wallet size={18}/></span><span className="text-sm font-extrabold">{goal.title}</span></div>
          <div className="mt-5 flex items-end justify-between"><span className="text-2xl font-extrabold">{Math.round(percent)}%</span><span className="text-xs text-muted">{actual.toLocaleString()} / {Number(goal.target_value).toLocaleString()} {goal.unit}</span></div>
          <div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500" style={{width:`${percent}%`}}/></div>
          {goalChildren.length>0&&<p className="mt-2 text-[10px] text-muted">{goalChildren.length} subgoal{goalChildren.length===1?'':'s'} included in weighted progress</p>}
        </Link>;
      }):<div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Wallet className="mx-auto text-slate-300" size={26}/><p className="mt-3 text-sm font-bold">No financial goals yet</p><p className="mt-1 text-xs text-muted">Create a goal with the Financial category to track it here.</p></div>}
    </div>
  </div>;
}

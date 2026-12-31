'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, CalendarDays, CalendarClock, CheckSquare, ChevronDown, Command, Settings, LayoutDashboard, Plus, Sparkles, Target, Wallet, UserRound } from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import Image from 'next/image';
import { getSupabase } from '@/lib/supabase/client';

const primary = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/goals', label: 'My goals', icon: Target },
  { href: '/today', label: 'Today', icon: CheckSquare },
  { href: '/habits', label: 'Habits', icon: CalendarClock },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
];
const manage = [
  { href: '/reminders', label: 'Reminders', icon: Bell },
  { href: '/monthly', label: 'Monthly planner', icon: CalendarDays },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/recurring', label: 'Recurring plans', icon: Activity },
  { href: '/finance', label: 'Financial goals', icon: Wallet },
  { href: '/settings', label: 'Profile & account', icon: UserRound },
];
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [canUseAi, setCanUseAi] = useState(false);
  const [moreOpen,setMoreOpen]=useState(false);
  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data }) => setCanUseAi(data.user?.id === '28608e6b-0c9e-4dc9-81e8-1479cc5f7530'));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setCanUseAi(session?.user.id === '28608e6b-0c9e-4dc9-81e8-1479cc5f7530'));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(()=>{let alive=true;const check=async()=>{if(typeof window==='undefined'||!('Notification'in window)||Notification.permission!=='granted')return;try{const db=getSupabase();const {data:{user}}=await db.auth.getUser();if(!user)return;const {data,error}=await db.from('reminders').select('id,title,notes').eq('status','pending').is('notified_at',null).lte('remind_at',new Date().toISOString()).limit(10);if(error||!alive)return;for(const item of data??[]){try{new Notification(item.title,{body:item.notes||'Your Goal OS reminder is due.',tag:item.id});await db.from('reminders').update({notified_at:new Date().toISOString()}).eq('id',item.id).is('notified_at',null);}catch{/* Keep reminder available in the list if browser notifications fail. */}}}catch{/* Notification delivery is best-effort. */}};void check();const timer=window.setInterval(check,30000);return()=>{alive=false;window.clearInterval(timer)}},[]);
  const visiblePrimary = canUseAi ? [...primary, { href: '/ai', label: 'AI Assistant', icon: Sparkles }] : primary;
  const [profile,setProfile] = useState({name:'My profile',avatar:'',email:''});
  useEffect(()=>{let alive=true;const load=async()=>{try{const db=getSupabase();const {data:{user}}=await db.auth.getUser();if(!user)return;const {data}=await db.from('profiles').select('display_name,avatar_url').eq('id',user.id).maybeSingle();if(alive)setProfile({name:data?.display_name||String(user.user_metadata?.full_name||'My profile'),avatar:data?.avatar_url||'',email:user.email||''});}catch{/* Keep profile navigation available even if profile lookup fails. */}};void load();const refresh=()=>void load();window.addEventListener('goal-os:profile-updated',refresh);return()=>{alive=false;window.removeEventListener('goal-os:profile-updated',refresh)}},[]);
  const initials=(profile.name||profile.email||'ME').split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(part=>part[0].toUpperCase()).join('')||'ME';
  return <div className="min-h-screen lg:flex">
    <aside className="hidden lg:flex w-[248px] shrink-0 flex-col border-r border-line bg-white px-5 py-6 fixed inset-y-0">
      <Link href="/dashboard" className="flex items-center gap-3 px-2 mb-10">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-indigo-200"><Command size={21}/></span>
        <span><span className="block font-[Manrope] text-[17px] font-extrabold tracking-tight">Goal OS</span><span className="text-[11px] text-muted">PERSONAL OPERATING SYSTEM</span></span>
      </Link>
      <Link href="/new-goal" className="mb-8 flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700"><Plus size={17}/> Create a goal</Link>
      <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Workspace</p>
      <nav className="space-y-1">{visiblePrimary.map(item => { const Icon = item.icon; const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href)); return <Link key={item.href} href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${active ? 'bg-indigo-50 text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'}`}><Icon size={17}/>{item.label}{item.href === '/today' && <span className="ml-auto h-2 w-2 rounded-full bg-emerald-500"/>}</Link>; })}</nav>
      <p className="mb-3 mt-9 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Manage</p>
      <nav className="space-y-1">{manage.map(item => { const Icon = item.icon; const active = pathname === item.href; return <Link key={item.href} href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold ${active ? 'bg-indigo-50 text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'}`}><Icon size={17}/>{item.label}</Link>; })}</nav>
      <div className="mt-auto rounded-2xl bg-[#F6F5FF] p-4"><div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-brand"><Sparkles size={16}/></div><p className="text-sm font-bold">Make progress visible.</p><p className="mt-1 text-xs leading-5 text-slate-500">Small actions, consistently completed, create meaningful change.</p></div>
      <Link href="/settings" aria-label="Open your profile" className="mt-5 flex items-center gap-3 rounded-xl border-t border-line pt-5 hover:bg-slate-50"><span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#EAE8FF] text-xs font-bold text-brand">{profile.avatar?<Image src={profile.avatar} alt="" fill unoptimized sizes="40px" className="object-cover"/>:initials}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{profile.name}</span><span className="block truncate text-[11px] text-muted">{profile.email||"Profile & account"}</span></span><ChevronDown size={15} className="text-slate-400"/></Link>
    </aside>
    <main className="min-h-screen min-w-0 w-full flex-1 overflow-x-clip lg:ml-[248px]">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line bg-white/90 px-5 backdrop-blur-xl sm:px-8"><div className="flex items-center gap-2 text-xs text-muted"><span className="font-semibold text-ink">Workspace</span><span>/</span><span className="capitalize">{pathname.split('/')[1]?.replace('-', ' ') || 'Overview'}</span></div><div className="flex items-center gap-3"><span className="hidden rounded-lg border border-line px-3 py-2 text-[11px] text-slate-400 sm:inline-flex">GOAL OS <span className="ml-2">Personal workspace</span></span><Link href="/settings" aria-label="Open your profile" className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-indigo-50 text-xs font-bold text-brand">{profile.avatar?<Image src={profile.avatar} alt="" fill unoptimized sizes="36px" className="object-cover"/>:initials}</Link></div></header>
      <div className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-5 pb-28 sm:px-8 sm:py-7 lg:py-9">{children}</div>
      <>{moreOpen&&<><button aria-label="Close navigation menu" onClick={()=>setMoreOpen(false)} className="fixed inset-0 z-30 bg-slate-950/20 lg:hidden"/><div className="fixed inset-x-3 bottom-[76px] z-40 grid grid-cols-2 gap-2 rounded-2xl border border-line bg-white p-3 shadow-xl lg:hidden">{[...manage.filter(x=>x.href!=='/settings'),{href:'/analytics',label:'Analytics',icon:BarChart3},...(canUseAi?[{href:'/ai',label:'AI Assistant',icon:Sparkles}]:[])].map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} onClick={()=>setMoreOpen(false)} className={'flex min-w-0 items-center gap-2 rounded-xl p-3 text-xs font-semibold '+(pathname===item.href?'bg-indigo-50 text-brand':'bg-slate-50 text-slate-600')}><Icon size={16}/><span className="truncate">{item.label}</span></Link>})}</div></>}
      <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 flex w-full items-stretch gap-0 border-t border-line bg-white px-1 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] lg:hidden">{primary.slice(0,4).map(item=>{const Icon=item.icon;const active=pathname===item.href||pathname.startsWith(item.href+'/');return <Link key={item.href} href={item.href} className={'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[9px] font-semibold '+(active?'text-brand':'text-slate-400')}><Icon size={18}/><span className="max-w-full truncate">{item.label}</span></Link>})}<button onClick={()=>setMoreOpen(v=>!v)} aria-expanded={moreOpen} className={'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[9px] font-semibold '+(moreOpen||pathname==='/reminders'||pathname==='/analytics'||pathname==='/ai'?'text-brand':'text-slate-400')}><MoreHorizontal size={18}/><span>More</span></button></nav></>
    </main>
  </div>;
}

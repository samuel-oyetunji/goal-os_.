'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Command, LoaderCircle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
export default function ResetPasswordPage(){
 const [ready,setReady]=useState(false),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');const router=useRouter();
 useEffect(()=>{const supabase=getSupabase();if(window.location.hash.includes('type=recovery'))setReady(true);const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==='PASSWORD_RECOVERY')setReady(true);});return()=>subscription.unsubscribe();},[]);
 async function submit(event:FormEvent){event.preventDefault();setError('');setMessage('');if(password.length<8){setError('Use at least 8 characters for your new password.');return;}if(password!==confirm){setError('The passwords do not match.');return;}setBusy(true);try{const {error:updateError}=await getSupabase().auth.updateUser({password});if(updateError)throw updateError;setMessage('Your password has been updated. You can now sign in with your new password.');await getSupabase().auth.signOut();window.setTimeout(()=>router.replace('/auth'),1400);}catch(err){setError(err instanceof Error?err.message:'Unable to update your password. Request a new reset link and try again.');}finally{setBusy(false);}}
 return <main className="flex min-h-screen items-center justify-center bg-canvas px-5 py-12"><section className="w-full max-w-md rounded-3xl border border-line bg-white p-8 shadow-soft">
 <Link href="/auth" className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white"><Command size={21}/></span><span className="font-[Manrope] text-lg font-extrabold">Goal OS</span></Link><h1 className="text-2xl font-extrabold">Choose a new password</h1><p className="mt-2 text-sm text-muted">Your new password must be at least 8 characters.</p>
 {!ready?<div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Open this page using the password reset link sent to your email. If the link expired, <Link className="font-semibold underline" href="/auth/forgot-password">request another one</Link>.</div>:<form onSubmit={submit} className="mt-7 space-y-4">
 <label className="block text-sm font-semibold">New password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-line px-4 py-3 outline-none focus:border-brand"/></label>
 <label className="block text-sm font-semibold">Confirm new password<input required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} className="mt-2 w-full rounded-xl border border-line px-4 py-3 outline-none focus:border-brand"/></label>
 {message&&<p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCircle2 size={18}/>{message}</p>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={18}/>:null}Update password</button></form>}</section></main>;
}

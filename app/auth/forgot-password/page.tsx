'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Command, LoaderCircle, Mail } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://goal-os-zeta.vercel.app';

export default function ForgotPasswordPage() {
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setMessage('');setError('');try{const {error:resetError}=await getSupabase().auth.resetPasswordForEmail(email.trim(),{redirectTo:`${SITE_URL}/auth/reset-password`});if(resetError)throw resetError;setMessage('If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.');}catch(err){setError(err instanceof Error?err.message:'Unable to send the reset email. Please try again.');}finally{setBusy(false);}}
 return <main className="flex min-h-screen items-center justify-center bg-canvas px-5 py-12"><section className="w-full max-w-md rounded-3xl border border-line bg-white p-8 shadow-soft">
 <Link href="/auth" className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white"><Command size={21}/></span><span className="font-[Manrope] text-lg font-extrabold">Goal OS</span></Link>
 <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-brand"><Mail size={22}/></div><h1 className="text-2xl font-extrabold">Reset your password</h1><p className="mt-2 text-sm text-muted">Enter the email connected to your Goal OS account. We’ll send a secure reset link.</p>
 <form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm font-semibold">Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-line px-4 py-3 outline-none focus:border-brand" placeholder="you@example.com"/></label>
 {message&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={18}/>:null}Send reset link</button></form>
 <Link href="/auth" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-brand"><ArrowLeft size={16}/> Back to sign in</Link></section></main>;
}

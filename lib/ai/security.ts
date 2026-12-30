import { createClient } from '@supabase/supabase-js';
export const OWNER_ID = '28608e6b-0c9e-4dc9-81e8-1479cc5f7530';
export async function requireOwner(request: Request) {
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim();
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!token||!url||!key)return {ok:false as const,response:Response.json({error:'Please sign in again to use Goal OS AI.'},{status:401})};
  const supabase=createClient<any>(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:{user},error}=await supabase.auth.getUser(token);
  if(error||!user||user.id!==OWNER_ID)return {ok:false as const,response:Response.json({error:'This AI assistant is private and unavailable for this account.'},{status:403})};
  return {ok:true as const,supabase,user};
}
function keyBytes(){const hex=process.env.GOAL_OS_AI_ENCRYPTION_KEY;if(!hex||!/^[0-9a-f]{64}$/i.test(hex))throw new Error('AI encryption is not configured.');return Uint8Array.from(hex.match(/.{2}/g)!,x=>parseInt(x,16));}
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)),un64=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0));
export async function encryptKey(secret:string){const iv=crypto.getRandomValues(new Uint8Array(12)),k=await crypto.subtle.importKey('raw',keyBytes(),'AES-GCM',false,['encrypt']),out=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(secret)));return [b64(iv),b64(out.slice(-16)),b64(out.slice(0,-16))].join('.');}
export async function decryptKey(value:string){const [a,b,c]=value.split('.'),iv=un64(a),tag=un64(b),cipher=un64(c),combined=new Uint8Array(cipher.length+tag.length);combined.set(cipher);combined.set(tag,cipher.length);const k=await crypto.subtle.importKey('raw',keyBytes(),'AES-GCM',false,['decrypt']);return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},k,combined));}

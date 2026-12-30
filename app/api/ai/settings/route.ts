import { encryptKey, requireOwner } from '@/lib/ai/security';
const providers=['openai','anthropic','google','openrouter'];
export async function GET(req:Request) {
  const a=await requireOwner(req);if(!a.ok)return a.response;
  const {data,error}=await a.supabase.from('ai_provider_settings').select('provider,model,updated_at').eq('user_id',a.user.id).maybeSingle();
  if(error)return Response.json({error:'Could not load settings.'},{status:500});
  const {data:conversations}=await a.supabase.from('ai_conversations').select('id,title,updated_at').eq('user_id',a.user.id).order('updated_at',{ascending:false}).limit(30);
  return Response.json({settings:data?{...data,connected:true}:{connected:false},conversations:conversations??[]});
}
export async function POST(req:Request) {
  const a=await requireOwner(req);if(!a.ok)return a.response;
  try {
    const b=await req.json(),provider=String(b.provider??''),model=String(b.model??'').trim(),apiKey=String(b.apiKey??'').trim();
    if(!providers.includes(provider)||!model||model.length>160||!apiKey||apiKey.length>1000)return Response.json({error:'Enter a supported provider, model ID and API key.'},{status:400});
    const encrypted_api_key=await encryptKey(apiKey);
    const {error}=await a.supabase.from('ai_provider_settings').upsert({user_id:a.user.id,provider,model,encrypted_api_key,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error)return Response.json({error:'Could not save provider settings.'},{status:500});
    return Response.json({ok:true,provider,model,connected:true});
  } catch(e) { return Response.json({error:e instanceof Error?e.message:'Invalid settings.'},{status:400}); }
}
export async function DELETE(req:Request) {
  const a=await requireOwner(req);if(!a.ok)return a.response;
  const {error}=await a.supabase.from('ai_provider_settings').delete().eq('user_id',a.user.id);
  if(error)return Response.json({error:'Could not disconnect provider.'},{status:500});
  return Response.json({ok:true});
}

import { requireOwner } from '@/lib/ai/security';
export async function GET(req:Request) {
  const a=await requireOwner(req);if(!a.ok)return a.response;
  const {data,error}=await a.supabase.from('ai_conversations').select('id,title,updated_at').eq('user_id',a.user.id).order('updated_at',{ascending:false}).limit(50);
  if(error)return Response.json({error:'Could not load conversations.'},{status:500});
  return Response.json({conversations:data??[]});
}
export async function POST(req:Request) {
  const a=await requireOwner(req);if(!a.ok)return a.response;
  const {data,error}=await a.supabase.from('ai_conversations').insert({user_id:a.user.id,title:'New conversation'}).select('id,title,updated_at').single();
  if(error)return Response.json({error:'Could not create conversation.'},{status:500});
  return Response.json({conversation:data});
}

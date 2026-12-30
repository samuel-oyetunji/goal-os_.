import { requireOwner } from '@/lib/ai/security';
const text=(v:unknown,n=180)=>typeof v==='string'?v.trim().slice(0,n):'';
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const time=(v:unknown)=>typeof v==='string'&&/^\d{2}:\d{2}(:\d{2})?$/.test(v);
export async function POST(req:Request){
 const a=await requireOwner(req);if(!a.ok)return a.response;
 try{
  const x=await req.json(),type=String(x.type??'');
  if(type==='create_goal'){
   const title=text(x.title,120);if(!title)return Response.json({error:'Goal title required.'},{status:400});
   const parent=x.parent_goal_id?String(x.parent_goal_id):null;
   if(parent){const {data}=await a.supabase.from('goals').select('id,parent_goal_id').eq('id',parent).eq('user_id',a.user.id).maybeSingle();if(!data||data.parent_goal_id)return Response.json({error:'Invalid parent goal.'},{status:400});}
   const kind=['numeric','boolean','milestone'].includes(x.kind)?x.kind:'numeric';
   const {data,error}=await a.supabase.from('goals').insert({user_id:a.user.id,title,description:text(x.description,1000)||null,category:text(x.category,40)||'personal',kind,unit:text(x.unit,30)||'units',target_value:Number(x.target_value)>0?Number(x.target_value):1,starting_value:0,status:'active',priority:[1,2,3].includes(Number(x.priority))?Number(x.priority):2,parent_goal_id:parent,due_date:date(x.due_date)?x.due_date:null}).select('id,title').single();
   if(error)throw error;return Response.json({ok:true,message:'Created goal: '+data.title});
  }
  if(type==='create_habit'){
   const name=text(x.name,100);if(!name)return Response.json({error:'Habit name required.'},{status:400});
   if(!time(x.start_time)||!time(x.end_time))return Response.json({error:'Habit start and end times are required.'},{status:400});
   if(x.end_time<=x.start_time)return Response.json({error:'Habit end time must be after start time.'},{status:400});
   const weekdays=Array.isArray(x.weekdays)?x.weekdays.map(Number).filter((n:number)=>Number.isInteger(n)&&n>=0&&n<=6):[0,1,2,3,4,5,6];
   if(!weekdays.length)return Response.json({error:'Choose at least one weekday.'},{status:400});
   const {data,error}=await a.supabase.from('habits').insert({user_id:a.user.id,name,description:text(x.description,1000)||null,weekdays,start_time:x.start_time,end_time:x.end_time,is_active:true}).select('id,name').single();
   if(error)throw error;return Response.json({ok:true,message:'Created habit: '+data.name});
  }
  if(type==='create_task'){
   const title=text(x.title,160);if(!title)return Response.json({error:'Task title required.'},{status:400});
   const goal=x.goal_id?String(x.goal_id):null;if(goal){const {data}=await a.supabase.from('goals').select('id').eq('id',goal).eq('user_id',a.user.id).maybeSingle();if(!data)return Response.json({error:'Goal not found.'},{status:404});}
   const {data,error}=await a.supabase.from('tasks').insert({user_id:a.user.id,title,notes:text(x.notes,1000)||null,goal_id:goal,due_at:x.due_at&&Number.isFinite(Date.parse(x.due_at))?new Date(x.due_at).toISOString():null,estimated_minutes:Number.isFinite(Number(x.estimated_minutes))?Math.max(1,Math.min(1440,Number(x.estimated_minutes))):null}).select('id,title').single();
   if(error)throw error;return Response.json({ok:true,message:'Created task: '+data.title});
  }
  if(type==='add_progress'){
   const goalId=String(x.goal_id??''),value=Number(x.value);if(!goalId||!Number.isFinite(value)||value<0)return Response.json({error:'Valid goal and progress value required.'},{status:400});
   const {data:goal}=await a.supabase.from('goals').select('id,title').eq('id',goalId).eq('user_id',a.user.id).maybeSingle();if(!goal)return Response.json({error:'Goal not found.'},{status:404});
   const {error}=await a.supabase.from('progress_entries').insert({user_id:a.user.id,goal_id:goalId,value,note:text(x.note,1000)||'Added by Goal OS AI after confirmation.'});if(error)throw error;
   return Response.json({ok:true,message:'Added progress to '+goal.title+'.'});
  }
  if(type==='update_goal'){
   const id=String(x.goal_id??''),updates:any={updated_at:new Date().toISOString()};
   if(x.title)updates.title=text(x.title,120);if(x.description!==undefined)updates.description=text(x.description,1000)||null;
   if(['active','paused','completed','archived'].includes(x.status))updates.status=x.status;if(date(x.due_date))updates.due_date=x.due_date;
   if(Object.keys(updates).length===1)return Response.json({error:'No valid changes.'},{status:400});
   const {data,error}=await a.supabase.from('goals').update(updates).eq('id',id).eq('user_id',a.user.id).select('title').maybeSingle();if(error)throw error;if(!data)return Response.json({error:'Goal not found.'},{status:404});
   return Response.json({ok:true,message:'Updated goal: '+data.title+'.'});
  }
  return Response.json({error:'Unsupported AI action.'},{status:400});
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Could not apply action.'},{status:400});}
}

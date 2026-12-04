import { cleanJobs, cleanPhoto, cleanText, PublicError, safeEqual, scoreRecords, uuid, verifyTelegram } from './core.js';

const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type, authorization, x-lumi-cron','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,'Content-Type':'application/json'}});
type Json = Record<string, any>;

Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return reply({ok:false,error:'Только POST.'},405);
  const token=Deno.env.get('TELEGRAM_BOT_TOKEN');
  const url=Deno.env.get('SUPABASE_URL');
  const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!token||!url||!service)return reply({ok:false,error:'Сервис не настроен.'},503);
  async function db(path:string,settings:RequestInit={}){
    const headers=new Headers(settings.headers);
    headers.set('apikey',service!);headers.set('Authorization','Bearer '+service);headers.set('Content-Type','application/json');
    const r=await fetch(url+'/rest/v1/'+path,{...settings,headers,signal:AbortSignal.timeout(7000)});
    if(!r.ok){
      const err=await r.json().catch(()=>({}));
      if(err.message==='invalid_cron_secret')throw new PublicError('Недостаточно прав.',403);
      const known:Record<string,string>={challenge_limit:'Достигнут лимит активных вызовов.',invalid_invite:'Код не найден или соревнование завершилось.',room_full:'В этом вызове уже 12 участников.'};
      if(Object.hasOwn(known,err.message))throw new PublicError(known[err.message],409);
      throw new Error('Database request failed: '+r.status);
    }
    const raw=await r.text();
    return raw?JSON.parse(raw):null;
  }
  const rpc=(name:string,args:Json={})=>db('rpc/'+name,{method:'POST',body:JSON.stringify(args)});
  try{
    if(Number(req.headers.get('content-length')||0)>220000)throw new PublicError('Слишком большой запрос.',413);
    const raw=await req.text();
    if(raw.length>220000)throw new PublicError('Слишком большой запрос.',413);
    let b:Json;try{b=JSON.parse(raw);}catch{throw new PublicError('Некорректный запрос.');}
    if(!b||typeof b!=='object')throw new PublicError('Некорректный запрос.');
    if(b.action==='dispatch'){
      const secret=Deno.env.get('LUMI_CONNECTED_CRON_SECRET');
      const presented=req.headers.get('x-lumi-cron');
      if(secret ? secret.length<32||!safeEqual(secret,presented) : !presented||!(/^[a-f0-9]{64}$/).test(presented))
        throw new PublicError('Недостаточно прав.',403);
      const claimed=(secret?await rpc('lumi_timed_claim'):await rpc('lumi_timed_claim_authorized',{p_secret:presented}))||[];
      await Promise.allSettled(claimed.map(async (job:Json)=>{
        let outcome='uncertain';
        try{
          const answer=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
            method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(5500),
            body:JSON.stringify({chat_id:job.telegram_id,text:'Скоро событие в LUMI. Открой приложение, чтобы увидеть детали.'})
          });
          const payload=await answer.json().catch(()=>null);
          if(answer.ok&&payload?.ok===true)outcome='sent';
          else if(payload?.ok===false&&answer.status>=400&&answer.status<500)outcome='failed';
        }catch{/* Delivery may have happened. Do not retry an uncertain request. */}
        await db('lumi_timed_deliveries?telegram_id=eq.'+job.telegram_id+'&event_key=eq.'+encodeURIComponent(job.event_key),{
          method:'PATCH',body:JSON.stringify({outcome})});
      }));
      return reply({ok:true,claimed:claimed.length});
    }
    const user=await verifyTelegram(b.initData,token);
    if(b.action==='profile_get'){
      const rows=await db('lumi_connected_profiles?telegram_id=eq.'+user+'&select=name,photo&limit=1');
      return reply({ok:true,profile:rows?.[0]||null});
    }
    if(b.action==='profile_save'){
      const profile={name:cleanText(b.name,40),photo:cleanPhoto(b.photo)};
      await db('lumi_connected_profiles?on_conflict=telegram_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
        body:JSON.stringify({telegram_id:user,...profile,updated_at:new Date().toISOString()})});
      return reply({ok:true,profile});
    }
    if(b.action==='reminders_replace'){
      if(typeof b.enabled!=='boolean')throw new PublicError('Проверьте настройки.');
      const count=await rpc('lumi_timed_replace',{p_user:user,p_jobs:b.enabled?cleanJobs(b.jobs):[],p_enabled:b.enabled});
      return reply({ok:true,count});
    }
    if(b.action==='challenge_create'||b.action==='challenge_join'){
      const nick=cleanText(b.nickname,30,true);
      const id=b.action==='challenge_create'
        ?await rpc('lumi_challenge_create',{p_user:user,p_title:cleanText(b.title,60,true),p_nick:nick})
        :await rpc('lumi_challenge_join',{p_user:user,p_code:uuid(b.code),p_nick:nick});
      return reply({ok:true,id});
    }
    if(b.action==='challenges_list'){
      const rows=await db('lumi_friend_members?telegram_id=eq.'+user+'&select=lumi_friend_challenges(id,title,start_day,end_day)&order=joined_at.desc&limit=30');
      return reply({ok:true,challenges:(rows||[]).map((row:Json)=>row.lumi_friend_challenges).filter(Boolean)});
    }
    if(b.action==='challenge_detail'||b.action==='challenge_leave'){
      const id=uuid(b.id);
      const memberRows=await db('lumi_friend_members?challenge_id=eq.'+id+'&telegram_id=eq.'+user+'&select=telegram_id&limit=1');
      if(!memberRows?.length)throw new PublicError('Соревнование доступно только участникам.',403);
      const record=(await db('lumi_friend_challenges?id=eq.'+id+'&select=id,owner_id,invite_code,title,start_day,end_day&limit=1'))?.[0];
      if(!record)throw new PublicError('Соревнование не найдено.',404);
      if(b.action==='challenge_leave'){
        if(record.owner_id===user)throw new PublicError('Организатор не может выйти из своего вызова.');
        await db('lumi_friend_members?challenge_id=eq.'+id+'&telegram_id=eq.'+user,{method:'DELETE'});
        return reply({ok:true});
      }
      const members=await db('lumi_friend_members?challenge_id=eq.'+id+'&select=telegram_id,nickname,joined_at&limit=12');
      const ids=members.map((m:Json)=>m.telegram_id).filter((x:string)=>/^[1-9][0-9]{0,15}$/.test(x)).join(',');
      const rows=ids ? await db('lumi_user_data?telegram_id=in.('+ids+')&data_key=in.(lumi-items,lumi-habits-v1)&select=telegram_id,data_key,data_value') : [];
      const nowDay=new Date().toISOString().slice(0,10);
      const last=nowDay<record.end_day?nowDay:record.end_day;
      const scores=members.map((m:Json)=>{
        const find=(key:string)=>rows.find((row:Json)=>String(row.telegram_id)===m.telegram_id&&row.data_key===key)?.data_value;
        const joined=m.joined_at.slice(0,10);
        const first=joined>record.start_day?joined:record.start_day;
        return {nickname:m.nickname,points:first<=last?scoreRecords(find('lumi-items'),find('lumi-habits-v1'),first,last):0,self:m.telegram_id===user};
      }).sort((a:Json,c:Json)=>c.points-a.points||a.nickname.localeCompare(c.nickname,'ru'));
      return reply({ok:true,challenge:{id,title:record.title,start_day:record.start_day,end_day:record.end_day,
        owner:record.owner_id===user,invite:record.owner_id===user&&record.end_day>=nowDay?record.invite_code:null},scores});
    }
    throw new PublicError('Неизвестная команда.',404);
  }catch(error){
    if(error instanceof PublicError)return reply({ok:false,error:error.message},error.status);
    console.error('LUMI connected request failed'); // Never log tokens, profile images, scores, or input.
    return reply({ok:false,error:'Сервис временно недоступен.'},503);
  }
});

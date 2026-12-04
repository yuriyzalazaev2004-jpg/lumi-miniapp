const enc=new TextEncoder();
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const uuidPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export class PublicError extends Error {
  constructor(message,status=400){super(message);this.status=status;}
}
export async function hmac(key,value){
  const imported=await crypto.subtle.importKey('raw',typeof key==='string'?enc.encode(key):key,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',imported,enc.encode(value)));
}
export function safeEqual(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
export async function verifyTelegram(raw,token,now=Date.now()){
  const fail=()=>new PublicError('Откройте LUMI заново через Telegram.',401);
  if(typeof raw!=='string'||raw.length>6000||!token)throw fail();
  const p=new URLSearchParams(raw);
  if(new Set(p.keys()).size!==[...p.keys()].length)throw fail();
  const hash=p.get('hash')||'',date=Number(p.get('auth_date'));
  if(!/^[a-f0-9]{64}$/.test(hash)||!Number.isFinite(date)||now/1000-date>86400||date-now/1000>90)throw fail();
  p.delete('hash');p.sort();
  const data=[...p.entries()].map(([key,value])=>key+'='+value).join('\n');
  const bytes=await hmac(await hmac('WebAppData',token),data);
  const expected=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  if(!safeEqual(hash,expected))throw fail();
  let user;try{user=JSON.parse(p.get('user')||'null');}catch{throw fail();}
  if(!Number.isSafeInteger(user?.id)||user.id<1)throw fail();
  return String(user.id);
}
export function cleanText(value,max,required=false){
  if(typeof value!=='string')throw new PublicError('Проверьте текст.');
  const result=value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  if(Array.from(result).length>max||(required&&!result))throw new PublicError('Проверьте длину текста.');
  return result;
}
export function cleanPhoto(value){
  if(value==='')return value;
  if(typeof value!=='string'||value.length>150000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw new PublicError('Нужно фото JPEG.');
  let bytes;try{bytes=atob(value.slice(23));}catch{throw new PublicError('Некорректное фото.');}
  if(bytes.length<4||bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216||bytes.charCodeAt(2)!==255||bytes.charCodeAt(bytes.length-2)!==255||bytes.charCodeAt(bytes.length-1)!==217)throw new PublicError('Некорректное фото.');
  return value;
}
export function uuid(value){
  if(typeof value!=='string'||!uuidPattern.test(value))throw new PublicError('Неверный код приглашения.');
  return value.toLowerCase();
}
export function scoreRecords(items,habits,from,to){
  const inside=v=>typeof v==='string'&&dayPattern.test(v)&&v>=from&&v<=to;
  const points=new Set();
  for(const row of Array.isArray(items)?items:[]){
    if(!row?.id||!(row.kind==='task'||(!row.kind&&(!row.type||row.type==='general')))||row.icon==='birthday')continue;
    if(row.done&&inside(row.date))points.add('t:'+row.id+':'+row.date);
    for(const d of Array.isArray(row.completedDates)?row.completedDates:[])if(inside(d))points.add('t:'+row.id+':'+d);
  }
  for(const row of Array.isArray(habits)?habits:[]){
    if(!row?.id)continue;
    for(const d of Array.isArray(row.dates)?row.dates:[])if(inside(d))points.add('h:'+row.id+':'+d);
  }
  return points.size;
}
export function cleanJobs(rows){
  if(!Array.isArray(rows)||rows.length>300)throw new PublicError('Слишком много напоминаний.');
  return rows.map(row=>{
    if(!row||typeof row.event_key!=='string'||!(/^[A-Za-z0-9:_-]{1,220}$/).test(row.event_key)||
      typeof row.due_at!=='string'||typeof row.event_at!=='string'||!Number.isFinite(Date.parse(row.due_at))||!Number.isFinite(Date.parse(row.event_at)))
      throw new PublicError('Некорректное напоминание.');
    return {event_key:row.event_key,due_at:new Date(row.due_at).toISOString(),event_at:new Date(row.event_at).toISOString()};
  });
}

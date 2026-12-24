import React,{useEffect,useMemo,useRef,useState} from 'react';
import { Award, Copy, RefreshCw, UsersRound } from 'lucide-react';
import { connectedApi } from './connected-api.js';
import { createReminderQueue } from './reminder-queue.js';
import { savingsReminderJobs } from './finance-core.js';
import { dayLabel, keys } from './model.js';
import { scheduledReminders, reminderOptions, timedReminderKey } from './timed-reminders.js';
import { Dialog, Section } from './ui.jsx';
import { localProfileKey } from './profile-card.jsx';

export function useCloudProfile(initData,store){
  const [status,setStatus]=useState('local');
  const revision=useRef(0);
  const saving=useRef(false);
  useEffect(()=>{
    if(!initData){setStatus('local');return;}
    let current=true,lastRefresh=0;
    async function refresh(initial=false){
      if(saving.current||(!initial&&(document.hidden||Date.now()-lastRefresh<5000)))return;
      lastRefresh=Date.now();
      const seq=++revision.current;
      if(initial)setStatus('loading');
      try{
        const {profile}=await connectedApi(initData,'profile_get');
        if(!current||seq!==revision.current)return;
        if(profile)store.update(localProfileKey,()=>profile);
        setStatus('ready');
      }catch{if(current&&seq===revision.current)setStatus('error');}
    }
    const reopen=()=>refresh();
    refresh(true);
    window.addEventListener('focus',reopen);
    document.addEventListener('visibilitychange',reopen);
    return()=>{current=false;window.removeEventListener('focus',reopen);document.removeEventListener('visibilitychange',reopen);};
  },[initData,store]);
  async function save(profile){
    if(!initData){store.update(localProfileKey,()=>profile);return;}
    saving.current=true;
    revision.current++;
    try{
      const response=await connectedApi(initData,'profile_save',profile);
      store.update(localProfileKey,()=>response.profile);
      setStatus('ready');
    }finally{saving.current=false;}
  }
  return {save,status};
}

export function useTimedTelegram({initData,sync,items,goals=[],settings,today}){
  const [status,setStatus]=useState('');
  const queue=useMemo(()=>createReminderQueue(snapshot=>connectedApi(snapshot.initData,'reminders_replace',{enabled:snapshot.enabled,jobs:snapshot.jobs}),
    (error,result,snapshot)=>setStatus(error?(error.message||'Не удалось сохранить уведомления.'):
      snapshot.enabled?`В общей очереди: ${result.count} уведомлений на ближайшие 60 дней (не более 300). Откройте чат бота и разрешите уведомления.`:'Уведомления по времени в Telegram отключены.')),[]);
  useEffect(()=>()=>queue.stop(),[queue]);
  const offset=Number(settings.timedOffset)||0;
  const taskEnabled=settings.timedTelegram===true&&offset>0;
  const goalEnabled=goals.some(g=>g.reminder?.channel==='telegram'&&g.reminder.frequency!=='off');
  const enabled=taskEnabled||goalEnabled;
  const goalsSource=JSON.stringify(goals);
  const itemsSource=JSON.stringify(items);
  const hasSetting=typeof settings.timedTelegram==='boolean'||settings.savingsRemindersManaged===true;
  const encoded=useMemo(()=>JSON.stringify([...(taskEnabled?scheduledReminders(JSON.parse(itemsSource),new Date(),offset):[]),...savingsReminderJobs(JSON.parse(goalsSource),new Date())].sort((a,b)=>a.due_at.localeCompare(b.due_at)).slice(0,300)),
    [taskEnabled,itemsSource,goalsSource,offset,today]);
  useEffect(()=>{
    if(!initData||!hasSetting||sync!=='synced'){queue.pause();return;}
    setStatus('Сохраняю настройки в Telegram…');
    const snapshot={version:initData+'|'+enabled+'|'+encoded,initData,enabled,jobs:JSON.parse(encoded)};
    const timer=setTimeout(()=>queue.publish(snapshot),500);
    // Retry an unavailable service without requiring a settings change.
    const retry=setInterval(()=>queue.publish(snapshot),30000);
    return()=>{clearTimeout(timer);clearInterval(retry);};
  },[initData,sync,enabled,hasSetting,encoded,queue]);
  return hasSetting?status:'';
}

export function TimedPreferences({initData,tg,sync,store,actions,settings,status}){
  const enabled=settings.timedTelegram===true;
  const preference=Number(settings.timedOffset ?? store.read(timedReminderKey))||0;
  function setOffset(value){
    actions.attempt(()=>{store.update(timedReminderKey,()=>value);if(initData)store.update(keys.reminders,row=>({...row,timedOffset:value,timedTelegram:enabled&&value>0}));});
  }
  const opts=reminderOptions;
  return <Section title="Напоминания по времени" className="card timed-settings">
    <label>Для записей с указанным временем<select aria-label="Напоминать заранее" value={preference} onChange={event=>setOffset(Number(event.target.value))}>
      {opts.map(([minutes,label])=><option key={minutes} value={minutes}>{label}</option>)}</select></label>
    {initData ? <>
      <label className="notify-check"><input type="checkbox" checked={enabled} disabled={sync==='loading'||(!preference&&!enabled)}
        onChange={e=>{const on=e.target.checked;actions.attempt(()=>store.update(keys.reminders,row=>({...row,timedOffset:preference,timedTelegram:on})));}}/> Получать в Telegram, даже когда LUMI закрыта</label>
      {enabled&&typeof tg?.requestWriteAccess==='function'&&<button type="button" className="secondary" onClick={()=>actions.attempt(()=>tg.requestWriteAccess())}>Разрешить сообщения от бота</button>}
      {status&&<p className="muted" role="status">{status}</p>}
      <p className="muted">Уведомления не показывают названия дел. Очередь обновляется после синхронизации, на ближайшие 60 дней.</p>
    </>:<p className="muted">Без Telegram напоминания появляются, пока LUMI открыта.</p>}
  </Section>;
}

export function FriendsChallenges({initData}){
  const [rows,setRows]=useState([]);
  const [mode,setMode]=useState(null);
  const [detail,setDetail]=useState(null);
  const [nick,setNick]=useState('');
  const [title,setTitle]=useState('');
  const [code,setCode]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [toast,setToast]=useState('');
  const list=async()=>setRows((await connectedApi(initData,'challenges_list')).challenges||[]);
  useEffect(()=>{
    if(!initData)return;
    let live=true;
    connectedApi(initData,'challenges_list').then(r=>{if(live)setRows(r.challenges||[]);}).catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[initData]);
  function start(next){setError('');setToast('');setNick('');setTitle('');setCode('');setMode(next);}
  async function perform(task){
    setBusy(true);setError('');setToast('');
    try{await task();}catch(e){setError(e.message||'Попробуйте ещё раз.');}finally{setBusy(false);}
  }
  const open=id=>perform(async()=>{setDetail(await connectedApi(initData,'challenge_detail',{id}));setMode('detail');});
  function submit(e){
    e.preventDefault();
    perform(async()=>{
      const result=await connectedApi(initData,mode==='create'?'challenge_create':'challenge_join',
        {nickname:nick,title,code:code.trim()});
      setDetail(await connectedApi(initData,'challenge_detail',{id:result.id}));
      setMode('detail');
      await list();
    });
  }
  return <Section title="Соревнования с друзьями" className="card friend-challenge" action={<span className="glyph"><Award size={19}/></span>}>
    <p>Закрытый вызов на семь дней. Он начинается завтра, по UTC. Баллы начисляются за выполненные задачи и отметки привычек.</p>
    {!initData?<small>Чтобы создать вызов или присоединиться по коду, откройте LUMI в Telegram.</small>:<>
      <div className="button-row"><button type="button" className="primary" onClick={()=>start('create')}><UsersRound size={17}/> Создать вызов</button>
        <button type="button" className="secondary" onClick={()=>start('join')}>Ввести код</button>
        <button type="button" className="icon-button" disabled={busy} aria-label="Обновить список" onClick={()=>perform(list)}><RefreshCw size={17}/></button></div>
      {rows.length>0&&<ul className="ranking-list">{rows.map(row=><li key={row.id}><b>{row.title}</b><button type="button" className="secondary" disabled={busy} onClick={()=>open(row.id)}>Открыть</button></li>)}</ul>}
      {!mode&&error&&<p className="error">{error}</p>}
    </>}
    {mode&&<Dialog title={mode==='create'?'Недельный вызов':mode==='join'?'Код приглашения':detail?.challenge?.title||'Результаты'} close={()=>{if(!busy){setMode(null);setError('');}}}>
      {mode==='detail'&&detail?<><p>{dayLabel(detail.challenge.start_day)} — {dayLabel(detail.challenge.end_day)} · по UTC</p>
        <ol className="ranking-list">{detail.scores.map((entry,i)=><li key={i}><span>{i+1}</span><b>{entry.nickname}{entry.self?' · вы':''}</b><small>{entry.points} баллов</small></li>)}</ol>
        {detail.challenge.invite&&<div className="friend-invite"><label>Код для друзей<input readOnly value={detail.challenge.invite}/></label>
          <button type="button" className="secondary" onClick={()=>perform(async()=>{await navigator.clipboard.writeText(detail.challenge.invite);setToast('Код скопирован');})}><Copy size={16}/>Копировать код</button></div>}
        <div className="button-row"><button type="button" className="secondary" disabled={busy} onClick={()=>open(detail.challenge.id)}>Обновить счёт</button>
        {!detail.challenge.owner&&<button type="button" className="secondary" disabled={busy} onClick={()=>perform(async()=>{
          await connectedApi(initData,'challenge_leave',{id:detail.challenge.id});setMode(null);await list();
        })}>Выйти из вызова</button>}</div>
      </>:<form className="form" onSubmit={submit}>
        <label>Ник для этого вызова<input value={nick} required maxLength={30} onChange={e=>setNick(e.target.value)}/></label>
        {mode==='create'?<label>Название<input value={title} required maxLength={60} onChange={e=>setTitle(e.target.value)}/></label>:
          <label>Код<input value={code} required maxLength={36} autoCapitalize="none" onChange={e=>setCode(e.target.value)}/></label>}
        <p className="muted">Другие участники видят только ник и сумму баллов. Записи, фото профиля, финансы и здоровье не раскрываются.</p>
        <button className="primary" type="submit" disabled={busy}>{mode==='create'?'Создать':'Присоединиться'}</button>
      </form>}
      {error&&<p className="error" role="status">{error}</p>}{toast&&<p role="status">{toast}</p>}
    </Dialog>}
  </Section>;
}

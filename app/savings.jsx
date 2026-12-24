import React,{useState} from 'react';
import { ArrowDownToLine, Bell, CalendarDays, ChevronRight, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { dayLabel, keys, money, titleOf } from './model.js';
import { isSavings, ledgerGoal, percentLabel, rubles, savingsPlan } from './finance-core.js';
import { cancelContribution, contributionEditor, reminderEditor, savingsEditor } from './savings-actions.js';
import { Dialog, Empty, IconButton, Section } from './ui.jsx';
import './finance-system.css';
const cash=n=>money(rubles(n));
const frequencies={off:'Выключено',daily:'Ежедневно',weekly:'Раз в неделю',monthly:'Раз в месяц'};
export default function Savings({goals,actions,store,today,initData,timedStatus,tg,compact=false}) {
  const [detailId,setDetailId]=useState(null);
  const savings=goals.filter(isSavings),detail=savings.find(g=>g.id===detailId);
  function edit(goal){setDetailId(null);savingsEditor(actions,store,goal,today);}
  function deposit(goal){setDetailId(null);contributionEditor(actions,store,goal,today);}
  function remind(goal){setDetailId(null);reminderEditor(actions,store,goal,today,Boolean(initData));}
  const plans=savings.map(g=>savingsPlan(g,today));
  return <section className="saving-system">
    <Section title="Цели накоплений" action={<button className="primary" onClick={()=>edit(null)}><Plus size={16}/>Цель</button>}>
      <p className="muted finance-note">Откладывайте на несколько целей одновременно. Пополнение цели не записывается повторно в расходы.</p>
      {!savings.length?<div className="card saving-empty"><Target size={34}/><h3>Большие планы начинаются с малого</h3><Empty>Создайте цель, задайте сумму и срок. LUMI рассчитает посильный шаг.</Empty><button className="primary" onClick={()=>edit(null)}>Создать накопление</button></div>:
      <div className="saving-grid">{savings.map((goal,index)=>{
        const plan=plans[index];return <article className="card saving-card" key={goal.id}>
          <div className="saving-card-top"><span className="glyph"><Target size={19}/></span><span className={'saving-status '+(!plan.remaining?'complete':plan.overdue?'late':'')}>{!plan.remaining?'Цель достигнута':plan.overdue?'Срок прошёл':plan.deadline?dayLabel(plan.deadline,{day:'numeric',month:'short',year:'numeric'}):'Без срока'}</span><IconButton icon={Pencil} label={'Изменить: '+titleOf(goal)} onClick={()=>edit(goal)}/></div>
          <h3><button className="saving-title" onClick={()=>setDetailId(goal.id)}>{titleOf(goal)}<ChevronRight size={17}/></button></h3>
          <div className="saving-amount"><strong>{cash(plan.saved)}</strong><small>из {cash(plan.target)}</small></div>
          <div className="saving-progress" role="progressbar" aria-label={'Накоплено: '+titleOf(goal)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={plan.percent}><i style={{width:plan.percent+'%'}}/></div>
          <div className="saving-meta"><b>{percentLabel(plan.percent)}</b><span>Осталось {cash(plan.remaining)}</span></div>
          {plan.remaining>0&&<div className="saving-step"><CalendarDays size={16}/><span>{plan.daily!==null?<><strong>{cash(plan.daily)}</strong> {plan.overdue?'нужно внести сейчас':'в день до срока'}</>:'Укажите срок для расчёта'}</span></div>}
          <div className="saving-actions"><button className="primary" onClick={()=>deposit(goal)}><Plus size={16}/>Пополнить</button><button className="secondary" onClick={()=>setDetailId(goal.id)}>План и история</button></div>
        </article>;
      })}</div>}
    </Section>
    {detail&&<Dialog title={titleOf(detail)} close={()=>setDetailId(null)}><SavingsDetail {...{goal:detail,today,store,actions,initData,timedStatus,tg}} deposit={()=>deposit(detail)} edit={()=>edit(detail)} remind={()=>remind(detail)} remove={()=>{actions.remove(keys.goals,detail);setDetailId(null);}}/></Dialog>}
  </section>;
}
function SavingsDetail({goal,today,store,actions,deposit,edit,remind,remove,initData,timedStatus,tg}) {
  const plan=savingsPlan(goal,today),clean=ledgerGoal(goal);
  const entries=[...clean.contributions].sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt).localeCompare(String(a.createdAt)));
  return <div className="flow saving-detail">
    <div className="saving-detail-hero"><span>Накоплено</span><strong>{cash(plan.saved)}</strong><small>Цель {cash(plan.target)} · {percentLabel(plan.percent)}</small><div className="saving-progress"><i style={{width:plan.percent+'%'}}/></div></div>
    {goal.notes&&<p>{goal.notes}</p>}
    {!!plan.remaining&&<><Section title="Ваш план"><p className="muted">{plan.overdue?'Срок цели прошёл. Перенесите его или внесите оставшуюся сумму.':'Выберите один ритм, а не все сразу. Первый взнос сегодня, последний не позднее срока.'}</p>
      <div className="saving-plan">{[['Ежедневно',plan.daily,plan.days],['Еженедельно',plan.weekly,plan.weeks],['Ежемесячно',plan.monthly,plan.months]].map(([label,amount,count])=><div key={label}><small>{label}</small><strong>{amount!==null?cash(amount):'—'}</strong><small>{count!==null?`Платежей: ${count}`:'Нужен срок'}</small></div>)}</div>
      <p className="muted finance-note">Расчёт обновляется по остатку и оставшимся дням. Пропущенные взносы не считаются внесёнными. Суммы округляются вверх до копейки.</p></Section>
      <div className={'saving-forecast '+(plan.forecastLate?'warn':'')}><strong>{plan.forecast?'Прогноз: '+dayLabel(plan.forecast,{day:'numeric',month:'long',year:'numeric'}):'Прогноз пока не рассчитан'}</strong><p>{plan.forecast?`${plan.forecastLate?'При таком темпе срок будет пропущен. ':''}Оценка по фактическим пополнениям за последние ${Math.min(30,plan.recentDays)} дней, без начальной суммы. Это не гарантия.`:'Нужно хотя бы два пополнения и семь дней истории. Начальная сумма не считается скоростью накопления.'}</p></div></>}
    <Section title="Напоминания" action={<button className="secondary" onClick={remind}><Bell size={16}/>Настроить</button>}>
      <p>{frequencies[goal.reminder?.frequency]||'Выключено'}{goal.reminder?.frequency&&goal.reminder.frequency!=='off'?' · '+goal.reminder.time:''}</p>
      <p className="muted finance-note">{goal.reminder?.channel==='telegram'?'Telegram и открытое приложение. В сообщении бота нет названия цели или суммы.':'Без включённого Telegram уведомления видны только в открытом LUMI.'} Время по часовому поясу устройства. Пополнили в день напоминания? Повтор не нужен.</p>
      {goal.reminder?.channel==='telegram'&&(!initData?<p className="muted">Для обновления очереди откройте LUMI в Telegram.</p>:<><p className="muted" role="status">{timedStatus||'Очередь обновится после синхронизации.'}</p>{tg?.requestWriteAccess&&<button className="secondary" onClick={()=>tg.requestWriteAccess()}>Разрешить сообщения бота</button>}<small>Очередь формируется на ближайшие 60 дней; продлевается при открытии LUMI.</small></>)}
    </Section>
    <Section title="История пополнений" action={<button className="primary" onClick={deposit}><Plus size={16}/>Пополнить</button>}>
      <ul className="saving-ledger">{entries.map(entry=><li key={entry.id} className={entry.voided?'voided':''}><ArrowDownToLine size={17}/><div><strong>{cash(entry.amountCents)}{entry.voided?' · отменено':''}</strong><small>{dayLabel(entry.date,{day:'numeric',month:'long',year:'numeric'})}{entry.note?' · '+entry.note:''}</small></div>{!entry.voided&&<IconButton icon={Trash2} label={'Отменить пополнение '+cash(entry.amountCents)} onClick={()=>cancelContribution(actions,store,goal,entry)}/>}</li>)}
        <li><Target size={17}/><div><strong>{cash(clean.openingBalanceCents)}</strong><small>Начальная сумма · сохранена из записи цели</small></div></li></ul>
      {!entries.length&&<p className="muted">Новые пополнения появятся здесь. История до обновления не выдумывается.</p>}
    </Section>
    <div className="saving-actions"><button className="secondary" onClick={edit}>Изменить цель</button><button className="secondary danger" onClick={remove}>Удалить цель</button></div>
  </div>;
}

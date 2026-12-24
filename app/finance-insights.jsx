import React,{useState} from 'react';
import { ArrowLeft, ArrowRight, BellRing, ChartNoAxesCombined, CircleHelp, Lightbulb, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { dayLabel, kindOf, money, titleOf, uid } from './model.js';
import { addMonths, cents, financeCategories, financeInsights, financePreferences, incomeCategories, monthRange, monthlyReport, rubles } from './finance-core.js';
import { updateFinancePreference } from './savings-actions.js';
import { Empty, IconButton, Section } from './ui.jsx';
const cash=n=>money(rubles(n));
function difference(now,before) {
  if(!before)return now?'Нет базы для процентов':'Без изменений';
  const percent=(now-before)/before*100;
  return `${percent>0?'+':''}${percent.toLocaleString('ru-RU',{maximumFractionDigits:1})}%`;
}
export function MonthlyReport({items,today}) {
  const [month,setMonth]=useState(today.slice(0,7));
  const report=monthlyReport(items,month,today);
  return <Section title="Отчёт за месяц" className="card lf-panel finance-report" action={<ChartNoAxesCombined size={19}/>}>
    <div className="finance-month"><IconButton icon={ArrowLeft} label="Предыдущий месяц" onClick={()=>setMonth(addMonths(report.start,-1).slice(0,7))}/><label><span className="sr-only">Месяц отчёта</span><input aria-label="Месяц отчёта" type="month" value={month} max={today.slice(0,7)} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></label><IconButton icon={ArrowRight} label="Следующий месяц" disabled={month>=today.slice(0,7)} onClick={()=>setMonth(addMonths(report.start,1).slice(0,7))}/></div>
    <div className="finance-ledger-summary">{[['Заработано',report.income,report.prior.income,'positive'],['Потрачено',report.expense,report.prior.expense,'negative'],['Остаток за месяц',report.balance,report.prior.income-report.prior.expense,'']].map(([label,value,prior,cls],i)=><div key={label}><span>{label}</span><strong className={cls}>{cash(value)}</strong><small>{i<2?difference(value,prior):`${value-prior>=0?'+':''}${cash(value-prior)}`}</small></div>)}</div>
    <p className="muted finance-note">Сравнение с предыдущим месяцем ({dayLabel(monthRange(report.previous).start,{month:'long',year:'numeric'})}). {report.incomplete?'Текущий месяц ещё идёт: здесь только фактические операции по сегодня; предыдущий показан целиком. ':''}Остаток равен доходам минус расходам, не банковскому балансу.</p>
    <div className="finance-report-chart" role="img" aria-label="Расходы по категориям">{report.categories.length?report.categories.map(([category,value],i)=><div className="finance-category-bar" key={category}><div><span>{category}</span><strong>{cash(value)}</strong><small>{Math.round(value/report.expense*100)}%</small></div><div className="finance-bar-track"><i style={{width:Math.max(1,value/report.expense*100)+'%', '--category-color':['#8678e3','#69bbac','#e0ad7b','#73aee0','#c28eae'][i%5]}}/></div></div>):<Empty>За этот месяц расходов пока нет.</Empty>}</div>
    <details className="finance-previous"><summary>Предыдущий месяц в цифрах</summary><p>Доходы {cash(report.prior.income)} · расходы {cash(report.prior.expense)} · остаток {cash(report.prior.income-report.prior.expense)}</p></details>
  </Section>;
}
export function Insights({items,goals,settings,today}) {
  const preferences=financePreferences(settings),data=financeInsights(items,goals,preferences,today);
  return <Section title="Подсказки для ваших денег" className="card lf-panel finance-insights" action={<Lightbulb size={19}/>}>
    <p className="muted finance-note">Расчёты только по вашим записям. Доходы и расходы, которых нет в LUMI, не учитываются.</p>
    {data.alerts.map(alert=><div key={alert.id} className={'finance-insight '+alert.tone} role="status"><BellRing size={18}/><div><strong>{alert.title}</strong><p>{alert.text} Потрачено {cash(alert.spent)} из {cash(alert.limit)}.</p></div></div>)}
    {!!data.requiredDaily&&<div className={'finance-insight '+(data.availableDaily!==null&&data.requiredDaily>data.availableDaily?'warn':'')}><ChartNoAxesCombined size={18}/><div><strong>Все цели вместе: {cash(data.requiredDaily)} в день</strong><p>{data.enoughData?`По операциям этого месяца средний остаток составляет ${cash(data.availableDaily)} в день. ${data.requiredDaily>data.availableDaily?'При сохранении этого темпа денег на все сроки не хватит. Проверьте сроки и запланированные доходы.':'Текущий темп покрывает план, если учтены все обязательные расходы.'}`:'Для сопоставления с доходами нужно минимум 7 дней месяца и 3 операции. Пока оценка достижимости недостаточно надёжна.'}</p></div></div>}
    {data.suggestion&&<div className="finance-insight"><Lightbulb size={18}/><div><strong>Вариант экономии: {data.suggestion.category}</strong><p>Если сократить эту категорию на 10% от уже записанных трат, получится {cash(data.suggestion.amount)}. Это сценарий, а не обязательный лимит: сначала сохраните необходимые расходы.</p></div></div>}
    {!data.report.rows.length?<Empty>Добавьте доходы и расходы, чтобы увидеть личный разбор.</Empty>:!data.alerts.length&&!data.requiredDaily&&!data.suggestion&&<div className="finance-insight"><CircleHelp size={18}/><p>Больше всего расходов: {data.report.categories[0]?.[0]||'пока нет'}. Задайте бюджеты категорий и сроки целей, чтобы получать предметные подсказки.</p></div>}
    {!!preferences.budgets.length&&<small>Бюджетные предупреждения появляются здесь при 80% лимита и при его достижении.</small>}
  </Section>;
}
export function FinanceSettings({items,settings,store,actions}) {
  const preferences=financePreferences(settings);
  const categories=[...new Set([...financeCategories,...preferences.categories.filter(c=>c.kind!=='income').map(c=>c.name),...items.filter(i=>kindOf(i)==='expense').map(i=>i.category).filter(Boolean)])];
  function categoryEditor() {
    actions.setEditor({title:'Своя категория',initial:{name:'',kind:'expense'},fields:[{name:'name',label:'Название',required:true},{name:'kind',label:'Тип',options:[['expense','Расход'],['income','Доход']]}],save:values=>{
      const name=values.name.trim();
      if(!name||name.length>60)throw new Error('Название должно содержать от 1 до 60 символов.');
      updateFinancePreference(store,current=>{
        const existing=[...(values.kind==='income'?incomeCategories:financeCategories),...current.categories.filter(c=>c.kind===values.kind).map(c=>c.name)];
        if(existing.some(c=>c.toLocaleLowerCase()===name.toLocaleLowerCase()))throw new Error('Такая категория уже существует.');
        return {...current,categories:[...current.categories,{id:uid(),name,kind:values.kind}]};
      });
    }});
  }
  function budgetEditor(original) {
    actions.setEditor({title:original?'Изменить бюджет':'Бюджет на каждый месяц',initial:{category:original?.category||'*',amount:original?rubles(original.limitCents):''},fields:[{name:'category',label:'Категория',options:[['*','Все расходы за месяц'],...categories.map(c=>[c,c])]},{name:'amount',label:'Лимит, ₽ в месяц',type:'number',required:true,min:.01,max:1e12,step:.01}],save:value=>{
      if(cents(value.amount)<=0)throw new Error('Укажите положительный лимит.');
      updateFinancePreference(store,current=>{
        const duplicate=current.budgets.find(b=>b.category===value.category&&b.id!==original?.id);
        if(duplicate)throw new Error('Для этой категории уже есть бюджет. Измените его.');
        const row={id:original?.id||uid(),category:value.category,limitCents:cents(value.amount)};
        return {...current,budgets:[...current.budgets.filter(b=>b.id!==row.id),row]};
      });
    }});
  }
  return <div className="flow">
    <Section title="Месячные бюджеты" className="card lf-panel" action={<button className="primary" onClick={()=>budgetEditor(null)}><Plus size={16}/>Лимит</button>}><p className="muted">Общий бюджет и лимиты категорий повторяются каждый календарный месяц. Общий лимит не складывается с отдельными.</p>
      <ul className="finance-setting-list">{preferences.budgets.map(b=><li key={b.id}><div><strong>{b.category==='*'?'Все расходы':b.category}</strong><small>{cash(b.limitCents)} в месяц</small></div><IconButton icon={Pencil} label={'Изменить бюджет: '+b.category} onClick={()=>budgetEditor(b)}/><IconButton icon={Trash2} label={'Удалить бюджет: '+b.category} onClick={()=>{if(window.confirm('Удалить этот лимит? Операции останутся.'))actions.attempt(()=>updateFinancePreference(store,c=>({...c,budgets:c.budgets.filter(x=>x.id!==b.id)})));}}/></li>)}</ul>{!preferences.budgets.length&&<Empty>Лимитов пока нет. Можно начать с общей суммы.</Empty>}</Section>
    <Section title="Категории" className="card lf-panel" action={<button className="secondary" onClick={categoryEditor}><Plus size={16}/>Своя</button>}><p className="muted">Стандартные категории уже доступны при добавлении операции. Название можно ввести и вручную.</p><div className="finance-category-chips">{financeCategories.map(c=><span key={c}><Tag size={12}/>{c}</span>)}</div>
      <ul className="finance-setting-list">{preferences.categories.map(c=><li key={c.id}><div><strong>{c.name}</strong><small>{c.kind==='income'?'Доход':'Расход'}</small></div><IconButton icon={Trash2} label={'Убрать категорию: '+c.name} onClick={()=>{if(window.confirm('Убрать категорию из подсказок? История операций не изменится.'))actions.attempt(()=>updateFinancePreference(store,p=>({...p,categories:p.categories.filter(x=>x.id!==c.id)})));}}/></li>)}</ul>
    </Section>
    <div className="card lf-panel"><strong>Ваши данные остаются вашими</strong><p className="muted">Без Telegram данные сохраняются только в этом браузере. В подтверждённом Telegram-аккаунте используется существующая синхронизация LUMI. Ни суммы, ни названия целей не попадают в публичный рейтинг.</p></div>
  </div>;
}

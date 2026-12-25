import React, { useEffect, useId, useRef, useState } from 'react';
import { Briefcase, Palette, Dumbbell, ShoppingCart, Heart, Car, BookOpen, Wallet, Users, Coffee, House, Plane, Gamepad2, Pill, CalendarDays, Star, Camera, Music, Phone, Code, ListTodo, Check, Circle, Pencil, Plus, Trash2, X } from 'lucide-react';
import { titleOf } from './model.js';

const taskIcons = { work:[Briefcase,'Работа'], art:[Palette,'Дизайн'], sport:[Dumbbell,'Спорт'], shop:[ShoppingCart,'Покупки'], heart:[Heart,'Личное'], car:[Car,'Транспорт'], study:[BookOpen,'Учёба'], wallet:[Wallet,'Финансы'], people:[Users,'Встреча'], coffee:[Coffee,'Отдых'], home:[House,'Дом'], plane:[Plane,'Поездка'], game:[Gamepad2,'Игры'], health:[Pill,'Здоровье'], calendar:[CalendarDays,'Событие'], star:[Star,'Важное'], camera:[Camera,'Фото'], music:[Music,'Музыка'], phone:[Phone,'Звонок'], code:[Code,'Разработка'] };
export function TaskIcon({row, size=16, fallback:Fallback=ListTodo}) {
  const Icon=taskIcons[row.taskIcon]?.[0] || Fallback;
  return <Icon size={size} style={{color:row.iconColor||undefined}} aria-hidden="true"/>;
}
export function timeRange(row) {
  if (!row.time) return '';
  if (!row.endTime || row.endTime<=row.time) return row.time;
  return row.time+' — '+row.endTime;
}
function IconPicker({name, initial}) {
  const [value,setValue]=useState(initial||'');
  return <div role="group" aria-label="Иконка задачи" style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:6}}>
    <input type="hidden" name={name} value={value}/>
    {[['', [ListTodo,'По умолчанию']],...Object.entries(taskIcons)].map(([key,[Icon,label]])=><button type="button" key={key} title={label} aria-label={label} aria-pressed={value===key} className="secondary" style={{minWidth:0,padding:10,outline:value===key?'2px solid var(--lumi-accent)':undefined}} onClick={()=>setValue(key)}><Icon size={20}/></button>)}
  </div>;
}
export function Heading({ title, subtitle, icon: Icon }) {
  return <header className="heading">{Icon && <span className="glyph"><Icon size={22}/></span>}
    {subtitle && <p>{subtitle}</p>}<h1>{title}</h1>
  </header>;
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
export function Section({ title, action, children, className = '' }) {
  return <section className={className}><div className="section-head"><h2>{title}</h2>{action}</div>{children}</section>;
}
export function Add({ onClick, children = 'Добавить' }) {
  return <button className="primary" onClick={onClick}><Plus size={17}/>{children}</button>;
}
export function IconButton({ icon: Icon, label, ...props }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} {...props}><Icon size={18}/></button>;
}
export function Tabs({ options, value, onChange, label }) {
  return <div className="tabs" role="group" aria-label={label}>{options.map(([key, title]) =>
    <button key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{title}</button>)}</div>;
}
export function Ring({ value, label }) {
  return <div className="ring" style={{ '--progress': Math.max(0, Math.min(100, value)) + '%' }}>
    <div><strong>{value}%</strong>{label && <small>{label}</small>}</div>
  </div>;
}
export function Rows({ rows, empty, edit, remove, toggle, detail, amount, leading }) {
  if (!rows.length) return <div className="card"><Empty>{empty || 'Записей пока нет.'}</Empty></div>;
  return <ul className="card rows">{rows.map((row, index) => <li key={row.id ?? index}>
    {leading?.(row)}
    {toggle && <IconButton icon={row.done ? Check : Circle} label={row.done ? 'Снять отметку' : 'Отметить выполнение'}
      aria-pressed={Boolean(row.done)} onClick={() => toggle(row)}/>}
    <div className="row-copy"><strong>{titleOf(row)}</strong>{detail && <small>{detail(row)}</small>}</div>
    {amount && <span className="row-amount">{amount(row)}</span>}
    {edit && <IconButton icon={Pencil} label={'Изменить: ' + titleOf(row)} onClick={() => edit(row)}/>}
    {remove && <IconButton icon={Trash2} label={'Удалить: ' + titleOf(row)} onClick={() => remove(row)}/>}
  </li>)}</ul>;
}
export function Dialog({ title, close, children }) {
  const dialog = useRef(null);
  const closeTimer = useRef();
  const closeLatest = useRef(close);
  useEffect(() => { closeLatest.current = close; }, [close]);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { clearTimeout(closeTimer.current); element.close(); };
  }, []);
  function finishClose() {
    clearTimeout(closeTimer.current);
    if (!dialog.current?.open) return;
    dialog.current.close();
    closeLatest.current();
  }
  function requestClose() {
    const element = dialog.current;
    if (element.hasAttribute('data-closing')) return;
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      finishClose();
      return;
    }
    element.setAttribute('data-closing', '');
    closeTimer.current = setTimeout(finishClose, 200);
  }
  return <dialog className="sheet" ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); requestClose(); }}
    onAnimationEnd={event => {
      if (event.target !== dialog.current || event.animationName !== 'lumi-sheet-out' || event.nativeEvent.pseudoElement) return;
      finishClose();
    }}
    onClick={event => { if (event.target === dialog.current) requestClose(); }}>
    <div className="sheet-body"><div className="section-head"><h2>{title}</h2><IconButton icon={X} label="Закрыть" onClick={requestClose}/></div>{children}</div>
  </dialog>;
}

// Keep financial category selection inside the WebView: native select popups
// can blank the Telegram Mini App on some mobile clients.
function CategoryPicker({ field, initial }) {
  const id = useId();
  const options = field.options.filter(([key, label]) => typeof key === 'string' && typeof label === 'string');
  const [value, setValue] = useState(() => options.some(([key]) => key === initial) ? initial : '');
  const [expanded, setExpanded] = useState(false);
  const selected = options.find(([key]) => key === value);
  return <div style={{display:'grid', gap:6}}>
    <span id={id}>{field.label}</span>
    <input type="hidden" name={field.name} value={value}/>
    <button type="button" className="secondary" aria-labelledby={id+' '+id+'-value'} aria-expanded={expanded}
      aria-controls={id+'-choices'} onClick={()=>setExpanded(open=>!open)}
      style={{width:'100%',justifyContent:'space-between',textAlign:'left'}}>
      <span id={id+'-value'}>{selected?.[1] || 'Выберите категорию'}</span><span aria-hidden="true">{expanded?'▴':'▾'}</span>
    </button>
    {expanded && <div id={id+'-choices'} role="group" aria-labelledby={id}
      style={{display:'grid',gap:4,maxHeight:'min(30vh,240px)',overflowY:'auto',overscrollBehavior:'contain'}}>
      {options.filter(([key])=>key!==''||!field.required).map(([key,label])=><button type="button" className="secondary"
        key={key} aria-pressed={key===value} style={{width:'100%',justifyContent:'space-between',textAlign:'left'}}
        onClick={()=>{setValue(key);setExpanded(false);}}>
        <span>{label}</span>{key===value&&<Check size={16} aria-hidden="true"/>}
      </button>)}
    </div>}
  </div>;
}

export function Editor({ config, close }) {
  const [error, setError] = useState('');
  const [timing,setTiming]=useState({time:config.initial.time||'',endTime:config.initial.endTime||''});
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const duration=timing.time&&timing.endTime?minutes(timing.endTime)-minutes(timing.time):0;
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = {};
    for (const field of config.fields) {
      const raw = String(form.get(field.name) ?? '').trim();
      if (field.required && !raw) { setError('Заполните поле «' + field.label + '»'); return; }
      values[field.name] = field.type === 'number' && raw !== '' ? Number(raw) : raw;
    }
    try { config.save(config.keepInitial ? { ...config.initial, ...values } : values); close(); }
    catch (failure) { setError(failure.message || 'Не удалось сохранить запись'); }
  }
  return <Dialog title={config.title} close={close}><form className="form" onSubmit={submit}>
    {config.fields.map(field => field.name === 'category' && field.options ? <CategoryPicker key={field.name} field={field} initial={config.initial[field.name]}/> : <label key={field.name}>{field.label}
      {field.type === 'task-icon' ? <IconPicker name={field.name} initial={config.initial[field.name]}/> : field.options ? <select name={field.name} required={field.required} defaultValue={config.initial[field.name] ?? ''}>
        {field.options.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select> : field.type === 'textarea' ? <textarea required={field.required} name={field.name} defaultValue={config.initial[field.name] ?? ''} maxLength={1000}/>
        : <input name={field.name} type={field.type || 'text'} required={field.required} defaultValue={config.initial[field.name] ?? ''}
          onChange={['time','endTime'].includes(field.name)?e=>setTiming(prev=>({...prev,[field.name]:e.target.value})):undefined} min={field.min} max={field.max} step={field.step} list={field.list} maxLength={160}/>}
    </label>)}
    {config.fields.some(f=>f.name==='endTime') && duration>0 && <p>Продолжительность: {Math.floor(duration/60)} ч {duration%60} мин</p>}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" type="submit">Сохранить</button>
  </form></Dialog>;
}

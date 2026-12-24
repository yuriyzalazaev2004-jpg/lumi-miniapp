import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Bell, ArrowDownLeft, ArrowLeft, ArrowUpRight, CalendarDays, ChevronRight, CircleCheck, Cloud, CloudOff, Grid2X2, House, Moon, Plus, Sparkles, Sun, UserRound, Wallet } from 'lucide-react';
import { useCloudProfile, useTimedTelegram } from './app/connected-extras.jsx';
import { localProfileKey } from './app/profile-card.jsx';
import { dueSavingsReminders, financePreferences, incomeCategories, visibleGoal } from './app/finance-core.js';
import { dueReminders, timedDismissedKey, timedReminderKey } from './app/timed-reminders.js';
import { dayKey, dayLabel, keys, list } from './app/model.js';
import { appearance, tones } from './app/appearance.js';
import { openStorage, readLocal } from './app/storage.js';
import { actions as recordActions, categories } from './app/records.js';
import { Dialog, Editor, IconButton } from './app/ui.jsx';
import { Planner } from './app/planner.jsx';
import Home from './app/home.jsx';
import { OrbitMark } from './app/orbit.jsx';
import Finance from './app/finance.jsx';
import Kitchen from './app/kitchen.jsx';
import { Cycle, Goals, Habits } from './app/wellbeing.jsx';
import { Activity, defaultReminder, Directory, Journal, Profile, services, syncText, useReminders } from './app/services.jsx';
import './app.css';
import './lumi-shell.css';
import './reference-pass.css';
import './signature.css';
import './motion.css';

const AUTH = 'https://umdoukuwhnzdywytcmun.supabase.co/functions/v1/telegram-auth';
const NAV = [['home', 'Главная', House], ['calendar', 'Мой день', CalendarDays], ['finance', 'Финансы', Wallet],
  ['services', 'Сервисы', Grid2X2], ['profile', 'Профиль', UserRound]];

function useTheme(tg) {
  const [style,setStyle]=useState(()=>appearance(readLocal('lumi-appearance')));
  const [theme, setTheme] = useState(() => readLocal('lumi-theme', 'system'));
  const [system, setSystem] = useState(() => tg?.colorScheme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  const resolved = theme === 'system' ? system : theme === 'light' ? 'light' : 'dark';
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: light)');
    const refresh = () => setSystem(tg?.colorScheme || (query.matches ? 'light' : 'dark'));
    if (query.addEventListener) query.addEventListener('change', refresh); else query.addListener?.(refresh);
    tg?.onEvent?.('themeChanged', refresh);
    return () => { if (query.removeEventListener) query.removeEventListener('change', refresh); else query.removeListener?.(refresh); tg?.offEvent?.('themeChanged', refresh); };
  }, [tg]);
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    const root=document.documentElement;
    root.dataset.palette=style.palette;
    const colorIndex=resolved==='light'?3:1;
    root.style.setProperty('--lumi-accent',tones[style.primary][colorIndex]);
    root.style.setProperty('--lumi-solid',tones[style.primary][2]);
    root.style.setProperty('--lumi-secondary',tones[style.secondary][colorIndex]);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    for (const method of ['setHeaderColor', 'setBackgroundColor', 'setBottomBarColor']) {
      try { tg?.[method]?.(color); } catch { /* Older Telegram versions. */ }
    }
  }, [resolved, style, tg]);
  const change = value => {
    try { localStorage.setItem('lumi-theme', JSON.stringify(value)); } catch { /* Theme is still applied in RAM. */ }
    setTheme(value);
  };
  function changeStyle(next) {
    const clean=appearance(next);
    try { localStorage.setItem('lumi-appearance',JSON.stringify(clean)); } catch { /* Local preference is optional. */ }
    setStyle(clean);
  }
  return [theme, resolved, change, style, changeStyle];
}

function Root() {
  const tg = window.Telegram?.WebApp;
  const [auth, setAuth] = useState(() => ({ status: tg?.initData ? 'checking' : 'local' }));
  const [retry, setRetry] = useState(0);
  const [theme, resolved, changeTheme, style, changeStyle] = useTheme(tg);
  useEffect(() => {
    tg?.ready?.();
    tg?.expand?.();
    if (!tg?.initData) return;
    const controller = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    fetch(AUTH, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData: tg.initData }),
      signal: controller.signal,
    }).then(async response => {
      const value = await response.json();
      if (!response.ok || !value.success || !/^\d+$/.test(String(value.user?.id))) throw new Error('Auth');
      if (mounted) setAuth({ status: 'verified', user: value.user });
    }).catch(() => {
      if (mounted) setAuth({ status: 'failed' });
    }).finally(() => clearTimeout(timeout));
    return () => { mounted = false; clearTimeout(timeout); controller.abort(); };
  }, [retry, tg]);

  if (auth.status === 'checking' || auth.status === 'failed') return <div className="shell auth-screen">
    <div className="card"><span className="glyph"><Sparkles size={22}/></span><h1>LUMI</h1>
      <p role="status">{auth.status === 'checking' ? 'Проверяем вход через Telegram…' : 'Не удалось подтвердить вход через Telegram.'}</p>
      {auth.status === 'failed' && <button className="primary" onClick={() => {
        setAuth({ status: 'checking' }); setRetry(value => value + 1);
      }}>Повторить</button>}</div>
  </div>;
  return <App key={auth.user?.id || 'guest'} {...{ auth, tg, theme, resolved, changeTheme, style, changeStyle }}/>;
}

function App({ auth, tg, theme, resolved, changeTheme, style, changeStyle }) {
  const owner = auth.user?.id ? String(auth.user.id) : 'guest';
  const store = useMemo(() => openStorage(owner), [owner]);
  const [sync, setSync] = useState(owner === 'guest' ? 'local' : 'loading');
  const [, refresh] = useState(0);
  const [route, setRoute] = useState({ page: 'home', motion: 'idle' });
  const { page, motion } = route;
  const [kitchenMode,setKitchenMode]=useState('fridge');
  const [now,setNow]=useState(()=>new Date());
  const today=dayKey(now);
  const [selected, setSelected] = useState(dayKey);
  const [quickAdd, setQuickAdd] = useState(false);
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState('');
  const [importOpen, setImportOpen] = useState(() => store.canImport());
  const actions = recordActions(store, setEditor, setError);

  useEffect(() => store.subscribe(() => refresh(value => value + 1)), [store]);
  useEffect(() => {
    if (auth.status === 'verified' && tg?.initData) return store.connect(tg.initData, setSync);
  }, [auth.status, store, tg]);
  useEffect(() => {
    const tick=()=>setNow(new Date());
    const clock=setInterval(tick,12000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(clock);document.removeEventListener('visibilitychange',tick);};
  }, []);

  function navigate(next, day) {
    if (page !== next) { try { tg?.HapticFeedback?.selectionChanged?.(); } catch { /* Optional Telegram capability. */ } }
    if(next==='kitchen') setKitchenMode(day||'fridge');
    if (next === 'calendar' && (day || page === 'home')) setSelected(day || today);
    if (page !== next) {
      const sectionIndex = value => NAV.findIndex(([key]) => key === value || key === 'services' && services[value]);
      const from = sectionIndex(page), to = sectionIndex(next);
      const direction = from === to ? (next === 'services' ? 'back' : 'forward') : to < from ? 'back' : 'forward';
      setRoute({ page: next, motion: direction });
    }
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const back = tg?.BackButton;
    if (!back) return;
    const goBack = () => editor ? setEditor(null) : quickAdd ? setQuickAdd(false) : navigate(services[page] ? 'services' : 'home');
    if (page !== 'home' || editor || quickAdd) back.show();
    else back.hide();
    back.onClick(goBack);
    return () => back.offClick(goBack);
  }, [editor, page, quickAdd, tg]);

  const items = list(store.read(keys.items));
  const habits = list(store.read(keys.habits));
  const initData=auth.status==='verified'?tg?.initData:null;
  const rawGoals=list(store.read(keys.goals));
  const goals=rawGoals.map(goal=>visibleGoal(goal,today));
  const meals=list(store.read(keys.meals));
  const reminderSettings={...defaultReminder,...store.read(keys.reminders)};
  const reminderStatus=useReminders({auth,tg,items,habits,settings:reminderSettings,today,sync});
  const timedStatus=useTimedTelegram({initData,sync,items,goals:rawGoals,settings:reminderSettings,today});
  const cloudProfile=useCloudProfile(initData,store);
  const timing=Number(reminderSettings.timedOffset ?? store.read(timedReminderKey))||0;
  const dismissed=store.read(timedDismissedKey)||{};
  const timed=[...dueReminders(items,now,timing,dismissed),...dueSavingsReminders(rawGoals,now,dismissed)][0];
  const dismissTimed=()=>store.update(timedDismissedKey,current=>Object.fromEntries([...Object.entries(current||{}).slice(-99),[timed.key,true]]));
  const profile=store.read(localProfileKey);
  const props = { user: auth.user, profile, items, habits, goals, meals, today, selected, setSelected, navigate, actions, store, initData, reminderSettings, timedStatus, tg };
  let screen;
  switch (page) {
    case 'home': screen = <Home {...props}/>; break;
    case 'calendar': screen = <Planner {...props}/>; break;
    case 'finance': screen = <Finance {...props}/>; break;
    case 'services': screen = <Directory navigate={navigate}/>; break;
    case 'kitchen': screen = <Kitchen {...props} kitchenMode={kitchenMode}/>; break;
    case 'habits': screen = <Habits {...props}/>; break;
    case 'goals': screen = <Goals {...props}/>; break;
    case 'stats': screen = <Activity {...props} initData={auth.status==='verified'?tg?.initData:null}/>; break;
    case 'cycle': screen = <Cycle {...props}/>; break;
    case 'profile': screen = <Profile {...props} {...{ theme, changeTheme, style, changeStyle, auth, sync, reminderSettings, reminderStatus, tg, initData, timedStatus, cloudProfile }} onImport={() => setImportOpen(true)}/>; break;
    default: screen = <Journal key={page} {...props} page={page}/>;
  }
  return <div className="shell">
    <header className="topbar">
      {services[page] ? <button className="top-back" onClick={()=>navigate('services')}><ArrowLeft size={17}/> Сервисы</button>
        : <button className="wordmark" aria-label="LUMI, главная" onClick={() => navigate('home')}><span className="brand-icon"><OrbitMark size={24}/></span><strong>LUMI</strong></button>}
      <div className="top-actions">
        <span className={'cloud ' + sync} role="status" aria-label={syncText(sync)} title={syncText(sync)}>
          {sync === 'local' || sync === 'error' ? <CloudOff size={16}/> : <Cloud size={16}/>}<span className="sync-led" aria-hidden="true"/></span>
        <IconButton icon={resolved === 'dark' ? Sun : Moon} label="Переключить тему" onClick={() => changeTheme(resolved === 'dark' ? 'light' : 'dark')}/>
      </div>
    </header>
    {timed && <aside className="card timed-nudge" aria-label="Напоминание" role="status"><Bell size={20}/><span><strong>{timed.title}</strong><small>{dayLabel(timed.date)} · {timed.time}</small></span><button className="secondary" onClick={dismissTimed}>Закрыть</button></aside>}
    <main key={page} tabIndex={-1} data-page={page} data-motion={motion} id="main" aria-busy={sync === 'loading' || undefined}>{screen}</main>
    <nav className="bottom-nav" aria-label="Главная навигация">{NAV.map(([key, label, Icon]) => {
      const active = page === key || key === 'services' && services[page];
      return <React.Fragment key={key}>{key === 'finance' && <button className="dock-add" aria-label="Быстро добавить" onClick={() => setQuickAdd(true)}><Plus size={23}/></button>}
        <button aria-current={active ? 'page' : undefined} onClick={() => navigate(key)}><Icon size={20}/><span>{label}</span></button></React.Fragment>;
    })}</nav>
    <datalist id="finance-categories">{[...new Set([...categories,...financePreferences(reminderSettings).categories.filter(c=>c.kind!=='income').map(c=>c.name),...items.filter(i=>i.kind==='expense').map(i=>i.category).filter(Boolean)])].map(value => <option value={value} key={value}/>)}</datalist>
    <datalist id="income-categories">{[...new Set([...incomeCategories,...financePreferences(reminderSettings).categories.filter(c=>c.kind==='income').map(c=>c.name),...items.filter(i=>i.kind==='income').map(i=>i.category).filter(Boolean)])].map(value => <option value={value} key={value}/>)}</datalist>
    {importOpen && <Dialog title="Перенос локальных записей" close={() => setImportOpen(false)}>
      <p>На этом устройстве есть записи из предыдущей версии LUMI. Переносите их, только если они принадлежат вам.</p>
      <button className="primary" onClick={() => {
        try { store.importLegacy(); setImportOpen(false); }
        catch { setError('Не удалось перенести записи.'); }
      }}>Перенести в мой аккаунт</button>
      <button className="secondary" onClick={() => setImportOpen(false)}>Позже</button>
    </Dialog>}
    {quickAdd && <Dialog title="Быстро добавить" close={() => setQuickAdd(false)}>
      <div className="quick-sheet-list">{[
        ['task','Задача',CircleCheck,'Запланировать дело'],
        ['event','Событие',CalendarDays,'Добавить в расписание'],
        ['income','Доход',ArrowDownLeft,'Записать поступление'],
        ['expense','Расход',ArrowUpRight,'Записать трату'],
      ].map(([kind,label,Icon,detail])=><button type="button" className={'quick-sheet-row '+kind} key={kind}
        onClick={()=>{setQuickAdd(false);actions.item(kind,null,page==='calendar'?selected:today);}}>
        <span className="glyph"><Icon size={19}/></span><span><strong>{label}</strong><small>{detail}</small></span><ChevronRight size={17}/></button>)}</div>
    </Dialog>}
    {editor && <Editor config={editor} close={() => setEditor(null)}/>}
    {error && <div className="toast" role="alert">{error} <button className="link" onClick={() => setError('')}>Закрыть</button></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<Root/>);

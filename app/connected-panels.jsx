import React,{useEffect,useState} from 'react';
import { Crown, Megaphone } from 'lucide-react';
import { adminApi } from '../lumi-admin.js';
import { Section } from './ui.jsx';

export function RankingPanel({ initData, personal }) {
  const [data,setData]=useState(null);
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!initData)return;
    let live=true;
    Promise.all([adminApi(initData,'game_profile'),adminApi(initData,'leaderboard')]).then(([a,b])=>{
      if(live)setData({profile:a.profile,users:b.users||[]});
    }).catch(()=>{if(live)setError(true);});
    return()=>{live=false;};
  },[initData]);
  async function toggle(){
    setBusy(true);setError(false);
    try{
      const visible=!data.profile?.ranking_visible;
      await adminApi(initData,'ranking_opt_in',{visible});
      setData(current=>({...current,profile:{...current.profile,ranking_visible:visible}}));
      const next=await adminApi(initData,'leaderboard');
      setData(current=>({...current,users:next.users||[]}));
    }catch{setError(true);}
    finally{setBusy(false);}
  }
  return <Section title="Общий топ" className="card ranking-panel" action={<span className="glyph"><Crown size={18}/></span>}>
    {!initData ? <><small>Ваши выполненные задачи и отметки привычек за 7 дней</small><strong>{personal}</strong>
      <p className="muted">Откройте LUMI в Telegram, чтобы увидеть рейтинг и настроить своё участие.</p></> :
    data ? <><small>Ваши очки в рейтинге</small><strong>{Number(data.profile?.xp)||0} XP</strong>
      <button type="button" className="secondary" disabled={busy} onClick={toggle}>{data.profile?.ranking_visible?'Убрать себя из топа':'Участвовать в топе'}</button>
      <small>В списке отображаются имя, уровень и очки. Записи, финансы и здоровье здесь не показываются.</small>
      {data.users.length>0 ? <ol className="ranking-list">{data.users.map((row,index)=><li key={index}><span>{index+1}</span><b>{row.display_name||'Участник'}</b><small>{row.xp} XP</small></li>)}</ol> :
      <p className="muted">В рейтинге пока никто не отображается.</p>}
    </> : !error && <p role="status">Загружаем рейтинг…</p>}
    {error && <p className="error" role="status">Не удалось обновить рейтинг. Попробуйте открыть раздел заново.</p>}
  </Section>;
}

const newCampaign={id:'',title:'',url:'',image_url:'',start_date:'',until_date:'',active:false};
export function AdvertisingPanel({ initData }) {
  const [campaigns,setCampaigns]=useState(null);
  const [selected,setSelected]=useState(null);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!initData)return;
    let live=true;
    adminApi(initData,'campaigns').then(result=>{if(live)setCampaigns(result.campaigns||[]);}).catch(()=>{});
    return()=>{live=false;};
  },[initData]);
  if(!campaigns)return null;
  const change=(key,value)=>setSelected(row=>({...row,[key]:value}));
  async function save(event){
    event.preventDefault();setBusy(true);setStatus('');
    try{
      if(!/^https:\/\//i.test(selected.url))throw new Error('https');
      await adminApi(initData,'save_campaign',selected);
      const result=await adminApi(initData,'campaigns');
      setCampaigns(result.campaigns||[]);setSelected(null);setStatus('Кампания сохранена');
    }catch{setStatus('Не удалось сохранить. Проверьте ссылку HTTPS и даты.');}
    finally{setBusy(false);}
  }
  async function upload(event){
    const file=event.target.files?.[0];
    if(!file)return;
    if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){
      setStatus('Нужно изображение JPG, PNG или WebP до 2 МБ.');return;
    }
    setBusy(true);setStatus('');
    try{
      const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(reader.error);reader.onload=()=>resolve(reader.result);reader.readAsDataURL(file);});
      const result=await adminApi(initData,'upload_banner_image',{image});
      change('image_url',result.image_url);
      setStatus('Изображение загружено.');
    }catch{setStatus('Не удалось загрузить изображение.');}
    finally{setBusy(false);}
  }
  return <Section className="card advertising-panel" title="Реклама · управление" action={<span className="glyph"><Megaphone size={18}/></span>}>
    <p className="muted">Доступ подтверждён сервером для аккаунта владельца.</p>
    {!selected && <><button type="button" className="primary" onClick={()=>setSelected({...newCampaign})}>Создать кампанию</button>
      {campaigns.length>0 && <ul className="ranking-list">{campaigns.map(row=><li key={row.id}><b>{row.title}</b><small>{row.active?'Активна':'Выключена'} · {row.views||0} показов</small>
        <button type="button" className="secondary" onClick={()=>setSelected({...newCampaign,...row})}>Изменить</button></li>)}</ul>}</>}
    {selected && <form className="form" onSubmit={save}>
      <label>Название<input required maxLength={100} value={selected.title} onChange={event=>change('title',event.target.value)}/></label>
      <label>Ссылка HTTPS<input required type="url" maxLength={2048} value={selected.url} onChange={event=>change('url',event.target.value)}/></label>
      <label>Начало<input type="date" value={selected.start_date||''} onChange={event=>change('start_date',event.target.value)}/></label>
      <label>Окончание<input type="date" value={selected.until_date||''} min={selected.start_date||undefined} onChange={event=>change('until_date',event.target.value)}/></label>
      <label>Изображение баннера<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/></label>
      {selected.image_url && <button className="secondary" disabled={busy} type="button" onClick={()=>change('image_url','')}>Убрать изображение</button>}
      <label className="ad-toggle"><input type="checkbox" checked={selected.active} onChange={event=>change('active',event.target.checked)}/> Активна</label>
      <div className="button-row"><button type="submit" className="primary" disabled={busy}>Сохранить</button><button type="button" className="secondary" disabled={busy} onClick={()=>setSelected(null)}>Отмена</button></div>
    </form>}
    {status && <p role="status">{status}</p>}
  </Section>;
}

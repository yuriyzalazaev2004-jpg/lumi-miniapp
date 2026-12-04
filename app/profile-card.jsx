import React,{useState} from 'react';
import { Camera, Pencil, ShieldCheck, UserRound } from 'lucide-react';
import { Dialog } from './ui.jsx';

export const localProfileKey='lumi-device-profile';
const avatarInput=['image/jpeg','image/png','image/webp'];
const ownAvatar=value=>typeof value==='string'&&value.length<=150000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);

export function ProfileAvatar({ profile, name, size=22 }) {
  return ownAvatar(profile?.photo) ? <img className="lumi-avatar-image" src={profile.photo} alt=""/> :
    name ? Array.from(name.trim())[0]?.toLocaleUpperCase('ru') : <UserRound size={size}/>;
}

async function makeAvatar(file) {
  if(!avatarInput.includes(file.type)||file.size>8*1024*1024||!file.size)throw Error('Выберите JPG, PNG или WebP до 8 МБ.');
  const url=URL.createObjectURL(file);
  try {
    const source=await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Не удалось открыть выбранное фото.'));img.src=url;
    });
    const side=Math.min(source.naturalWidth,source.naturalHeight);
    if(!side)throw Error('Не удалось открыть выбранное фото.');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#242238';ctx.fillRect(0,0,256,256);
    ctx.drawImage(source,(source.naturalWidth-side)/2,(source.naturalHeight-side)/2,side,side,0,0,256,256);
    return canvas.toDataURL('image/jpeg',.84);
  } finally { URL.revokeObjectURL(url); }
}

export default function ProfileCard({ auth, profile, cloudProfile }) {
  const name=profile?.name||auth.user?.first_name||'';
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  async function pick(event) {
    const file=event.target.files?.[0];
    if(!file)return;
    setBusy(true);setNote('');
    try {
      const photo=await makeAvatar(file);
      setDraft(current=>current?{...current,photo}:null);
    } catch(error) {setNote(error.message);}
    finally{setBusy(false);}
  }
  async function save(event) {
    event.preventDefault();setNote('');setBusy(true);
    try {
      const name=Array.from(draft.name.trim().replace(/\s+/g,' ')).slice(0,40).join('');
      await cloudProfile.save({name,photo:ownAvatar(draft.photo)?draft.photo:''});
      setDraft(null);
    } catch(err) {setNote(err.message||'Профиль не удалось сохранить.');} finally {setBusy(false);}
  }
  return <><section className="card profile-cover"><span className="avatar-chip"><ProfileAvatar profile={profile} name={name} size={28}/></span><span>
    <strong>{name||'Гость'}</strong><small><ShieldCheck size={14}/>{auth.status==='verified'?'Вход через Telegram подтверждён':'Данные на этом устройстве'}</small>{cloudProfile.status==='error'&&<small>Не удалось загрузить облачный профиль.</small>}
  </span><button disabled={cloudProfile.status==='loading'} type="button" className="icon-button profile-edit" aria-label="Изменить профиль" onClick={()=>{setNote('');setDraft({name:profile?.name||'',photo:profile?.photo||''});}}><Pencil size={18}/></button></section>
  {draft && <Dialog title="Изменить профиль" close={()=>{if(!busy)setDraft(null);}}>
    <form className="form" onSubmit={save}>
      <div className="profile-edit-preview"><span className="avatar-chip"><ProfileAvatar profile={draft} name={draft.name||auth.user?.first_name} size={28}/></span></div>
      <label>Имя<input value={draft.name} maxLength={40} placeholder={auth.user?.first_name||'Как к вам обращаться'} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <label><Camera size={16}/> Загрузить фото<input aria-label="Загрузить фото" disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick}/></label>
      {draft.photo && <button type="button" className="secondary" disabled={busy} onClick={()=>setDraft({...draft,photo:''})}>Убрать фото</button>}
      <p className="muted">{auth.status==='verified'?'Имя и фото привязаны к вашему аккаунту Telegram. В рейтинг они не отправляются.':'В режиме гостя имя и фото сохраняются только на этом устройстве.'}</p>
      {note && <p className="error" role="status">{note}</p>}
      <button type="submit" className="primary" disabled={busy}>Сохранить профиль</button>
    </form>
  </Dialog>}
  </>;
}

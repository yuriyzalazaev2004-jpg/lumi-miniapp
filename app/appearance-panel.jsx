import React from 'react';
import { Check, Palette, RotateCcw } from 'lucide-react';
import { defaults, palettes, tones } from './appearance.js';
import { Section, Tabs } from './ui.jsx';

export default function AppearancePanel({ theme, changeTheme, style, changeStyle }) {
  return <Section className="card appearance-panel" title="Оформление" action={<span className="glyph"><Palette size={18}/></span>}>
    <Tabs options={[[ 'dark', 'Тёмная'], ['light', 'Светлая'], ['system', 'Системная']]} value={theme} onChange={changeTheme} label="Тема оформления"/>
    <div className="palette-options" role="group" aria-label="Палитра фона">
      {Object.entries(palettes).map(([key,label])=><button type="button" className="palette-choice" aria-pressed={style.palette===key} data-color={key} key={key} onClick={()=>changeStyle({...style,palette:key})}><i/>{label}</button>)}
    </div>
    {[['primary','Основной цвет'],['secondary','Дополнительный цвет']].map(([key,label])=><div key={key} className="appearance-colors">
      <strong>{label}</strong><div role="group" aria-label={label}>{Object.entries(tones).map(([id,[name,color]])=><button type="button" key={id}
        title={name} aria-label={label+': '+name} aria-pressed={style[key]===id} style={{'--swatch':color}}
        onClick={()=>changeStyle({...style,[key]:id})}>{style[key]===id && <Check size={18}/>}</button>)}</div>
    </div>)}
    <button className="link" onClick={()=>changeStyle(defaults)}><RotateCcw size={15}/> Сбросить цвета</button>
  </Section>;
}

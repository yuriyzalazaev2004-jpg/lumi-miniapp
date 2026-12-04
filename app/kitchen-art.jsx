import React from 'react';
import { BookOpen, CalendarDays, Coffee, CookingPot, Moon, Sandwich } from 'lucide-react';

export default function KitchenArt({ kind }) {
  const Mark = { recipes:BookOpen, plan:CalendarDays, 'Завтрак':Coffee, 'Обед':CookingPot, 'Ужин':Moon, 'Перекус':Sandwich }[kind];
  return <span aria-hidden="true" className="k-art" data-art={kind}>
    {kind==='fridge' ? <svg viewBox="0 0 64 64" fill="none">
      <path d="M17 53v5m28-5v5" stroke="#90d5d4" strokeWidth="4" strokeLinecap="round"/>
      <rect x="14" y="6" width="36" height="49" rx="8" fill="#55aca7" stroke="#bcf8ec" strokeWidth="2"/>
      <path d="M17 23h30" stroke="#ddfff5" strokeWidth="2"/><path d="M22 13v5m0 12v10" stroke="#fffbea" strokeWidth="3" strokeLinecap="round"/>
      <path d="M38 31v12m-5-9 10 6m0-6-10 6" stroke="#bcf8ec" strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="53" cy="12" r="3" fill="#ecfdf5"/><circle cx="10" cy="43" r="2" fill="#a2e8de"/>
    </svg> : kind==='shopping' ? <svg viewBox="0 0 64 64" fill="none">
      <path d="M18 28l5-16c2-7 12-4 12 2l-1 16" fill="#ebbb72" stroke="#fff0b8" strokeWidth="1.6"/>
      <path d="M34 30c-4-10 9-16 13-9 8-7 13 3 6 9" fill="#a8d88c" stroke="#e9ffd5" strokeWidth="1.7"/>
      <path d="M11 28h45l-6 22a5 5 0 0 1-5 4H21a5 5 0 0 1-5-4Z" fill="#ca8b59" stroke="#ffe0a8" strokeWidth="2"/>
      <path d="M9 29h49M23 37l2 10m8-10v10m9-10-2 10" stroke="#fff1cd" strokeWidth="2.4" strokeLinecap="round"/>
    </svg> : Mark ? <Mark size={30} strokeWidth={1.7}/> : null}
  </span>;
}

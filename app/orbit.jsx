import React,{useId} from 'react';

const cx=120,cy=114,r=82,circumference=2*Math.PI*r;
const clamp=value=>Math.max(0,Math.min(100,Number(value)||0));
export function OrbitMark({ size=22 }) {
  return <svg viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="10.35" stroke="currentColor" strokeWidth="1.45" opacity=".58"/>
    <ellipse cx="16" cy="16" rx="14.2" ry="5.9" transform="rotate(-32 16 16)" stroke="currentColor" strokeWidth="1.4"/>
    <circle cx="16" cy="16" r="3.1" fill="currentColor"/><circle cx="24.9" cy="8.3" r="2.15" fill="currentColor"/>
  </svg>;
}
export function DailyOrbit({ progress, hasTasks }) {
  const gradient=useId();
  const amount=clamp(progress);
  const theta=amount/100*2*Math.PI-Math.PI/2;
  const x=cx+Math.cos(theta)*r,y=cy+Math.sin(theta)*r;
  return <div className="daily-orbit" role={hasTasks?'img':undefined} aria-label={hasTasks?`Выполнено ${amount}% задач на сегодня`:undefined} aria-hidden={hasTasks?undefined:true}>
    <div className="daily-orbit-art"/>
    <svg viewBox="0 0 240 228" className="orbit-tracks" aria-hidden="true">
      <defs><linearGradient id={gradient} x1="20%" x2="95%" y1="0%" y2="100%"><stop stopColor="#f4dcff"/><stop offset=".46" stopColor="#b194ff"/><stop offset="1" stopColor="#69e1eb"/></linearGradient></defs>
      <ellipse cx={cx} cy={cy} rx="111" ry="40" transform="rotate(-31 120 114)" className="orbit-plane"/>
      <ellipse cx={cx} cy={cy} rx="101" ry="103" className="orbit-shell"/>
      {Array.from({length:24},(_,i)=>{
        const a=i/24*Math.PI*2;
        return <line key={i} x1={cx+Math.cos(a)*91} y1={cy+Math.sin(a)*91} x2={cx+Math.cos(a)*(i%6===0?98:94)} y2={cy+Math.sin(a)*(i%6===0?98:94)} className={i%6===0?'orbit-tick major':'orbit-tick'}/>;
      })}
      <circle cx={cx} cy={cy} r={r} className="orbit-track"/>
      {hasTasks && amount>0 && <><circle cx={cx} cy={cy} r={r} className="orbit-progress" stroke={`url(#${gradient})`}
        transform="rotate(-90 120 114)" strokeDasharray={`${circumference*amount/100} ${circumference}`}/>
        <circle cx={x} cy={y} r="7" className="orbit-node-glow"/><circle cx={x} cy={y} r="3.5" className="orbit-node"/></>}
      <circle cx="33" cy="167" r="2" className="orbit-pin"/><circle cx="204" cy="62" r="1.5" className="orbit-pin"/>
    </svg>
    {hasTasks && <div className="orbit-number" aria-hidden="true"><strong>{amount}<small>%</small></strong></div>}
  </div>;
}

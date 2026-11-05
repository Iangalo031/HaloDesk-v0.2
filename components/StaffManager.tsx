'use client';
import { useCallback,useEffect,useState } from 'react';
type Schedule={day:number;start:string;end:string};type Staff={id:string;name:string;active:boolean;schedule:Schedule[]};
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const defaultHours=(days:number[],open:string,close:string)=>days.map(day=>({day,start:open,end:close}));
function StaffEditor({initial,onSave}:{initial:Staff,onSave:(s:Staff)=>Promise<void>}){
  const [edit,setEdit]=useState(initial),[busy,setBusy]=useState(false);
  useEffect(()=>setEdit(initial),[initial]);
  const setDay=(day:number,enabled:boolean)=>setEdit(s=>({...s,schedule:enabled?[...s.schedule,{day,start:'09:00',end:'17:00'}].sort((a,b)=>a.day-b.day):s.schedule.filter(x=>x.day!==day)}));
  return <div className="v3-staff-card"><div className="v3-inline"><input aria-label="Staff name" value={edit.name} maxLength={90} onChange={e=>setEdit({...edit,name:e.target.value})}/><label className="v3-check"><input type="checkbox" checked={edit.active} onChange={e=>setEdit({...edit,active:e.target.checked})}/>Active</label></div>
    <div className="v3-hours">{weekdays.map((label,index)=>{const day=index+1,row=edit.schedule.find(s=>s.day===day);return <div className="v3-hour" key={day}><label className="v3-check"><input type="checkbox" checked={!!row} onChange={e=>setDay(day,e.target.checked)}/>{label}</label><input aria-label={`${label} start`} type="time" disabled={!row} value={row?.start||'09:00'} onChange={e=>setEdit({...edit,schedule:edit.schedule.map(s=>s.day===day?{...s,start:e.target.value}:s)})}/><input aria-label={`${label} end`} type="time" disabled={!row} value={row?.end||'17:00'} onChange={e=>setEdit({...edit,schedule:edit.schedule.map(s=>s.day===day?{...s,end:e.target.value}:s)})}/></div>;})}</div>
    <button className="btn btn-primary" disabled={busy} onClick={async()=>{setBusy(true);try{await onSave(edit);}finally{setBusy(false);}}} type="button">Save staff schedule</button>
  </div>;
}
export default function StaffManager({slug,openDays,open,close}:{slug:string;openDays:number[];open:string;close:string}){
  const [staff,setStaff]=useState<Staff[]>([]),[name,setName]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [schedule,setSchedule]=useState<Schedule[]>(defaultHours(openDays,open,close));
  const load=useCallback(async()=>{try{const r=await fetch(`/api/owner/staff?slug=${encodeURIComponent(slug)}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error);setStaff(j.staff||[]);}catch(e){setNotice(e instanceof Error?e.message:'Staff unavailable.');}},[slug]);
  useEffect(()=>{void load();},[load]);
  async function save(body:Record<string,unknown>,method:'PATCH'|'POST'){
    setNotice('Saving…');const r=await fetch('/api/owner/staff',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})});const j=await r.json();if(!r.ok)throw new Error(j.error||'Could not save.');setNotice('Staff schedule saved.');await load();
  }
  return <section className="v3-panel"><div className="eyebrow">STAFF AVAILABILITY</div><h2>Team & weekly schedules</h2><p>Each active staff member can accept their own appointments. Uncheck a weekday to mark it closed.</p>
    <div className="v3-staff-grid">{staff.map(s=><StaffEditor key={s.id} initial={s} onSave={async edit=>{try{await save({id:edit.id,name:edit.name,active:edit.active,schedule:edit.schedule},'PATCH');}catch(e){setNotice(e instanceof Error?e.message:'Unable to save.');}}}/>)}</div>
    <h3>Add a team member</h3><div className="v3-form"><label>Staff name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Anna - Stylist"/></label><div className="v3-inline"><button className="btn btn-secondary" type="button" onClick={()=>setSchedule(defaultHours(openDays,open,close))}>Use business hours</button>{weekdays.map((day,index)=><label key={day} className="v3-check"><input type="checkbox" checked={schedule.some(s=>s.day===index+1)} onChange={e=>{setSchedule(old=>e.target.checked?[...old,{day:index+1,start:open,end:close}].sort((a,b)=>a.day-b.day):old.filter(s=>s.day!==index+1));}}/>{day}</label>)}</div><button className="btn btn-primary" disabled={busy||name.trim().length<2} type="button" onClick={async()=>{setBusy(true);try{await save({name,schedule},'POST');setName('');}catch(e){setNotice(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}}}>Add staff</button></div>
    <p className="v3-hint">Changes to the weekly schedule affect future availability. Previously confirmed appointments are not automatically cancelled.</p>
    {notice&&<p role="status" className="v3-status">{notice}</p>}
  </section>;
}

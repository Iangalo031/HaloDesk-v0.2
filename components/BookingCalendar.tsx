'use client';
import { useCallback,useEffect,useMemo,useState,useRef } from 'react';
import {monthCalendar} from '@/lib/calendar';
type Appointment={id:string;starts_at:string;ends_at:string;status:string;customer_name:string;customer_phone:string;customer_email:string|null;service_name:string;staff_name:string};
type Service={name:string};type Staff={name:string;active:boolean};
function iso(d:Date){return d.toISOString().slice(0,10);}
function startMonth(year:number,month:number){return new Date(Date.UTC(year,month,1));}
function dateInZone(v:string,tz:string){return new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));}
function timeInZone(v:string,tz:string){return new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v));}
export default function BookingCalendar({slug,timezone,services}:{slug:string;timezone:string;services:Service[]}){
  const initialDate=dateInZone(new Date().toISOString(),timezone);const [initialYear,initialMonth]=initialDate.split('-').map(Number);
  const [year,setYear]=useState(initialYear),[month,setMonth]=useState(initialMonth-1),[selected,setSelected]=useState(initialDate);
  const submitting=useRef(false),[saving,setSaving]=useState(false);
  const [items,setItems]=useState<Appointment[]>([]),[staff,setStaff]=useState<Staff[]>([]),[loading,setLoading]=useState(false),[notice,setNotice]=useState('');
  const [service,setService]=useState(services[0]?.name||''),[staffName,setStaffName]=useState('');
  const [time,setTime]=useState('10:00'),[customer,setCustomer]=useState(''),[phone,setPhone]=useState(''),[email,setEmail]=useState('');
  const [editing,setEditing]=useState<string|null>(null),[actionDate,setActionDate]=useState(''),[actionTime,setActionTime]=useState('10:00');
  const first=iso(startMonth(year,month)),last=iso(startMonth(year,month+1));
  const refresh=useCallback(async()=>{
    setLoading(true);
    try{const [a,s]=await Promise.all([
      fetch(`/api/owner/appointments?slug=${encodeURIComponent(slug)}&start=${first}&end=${last}`,{cache:'no-store'}),
      fetch(`/api/owner/staff?slug=${encodeURIComponent(slug)}`,{cache:'no-store'})
    ]);
      const aJson=await a.json(),sJson=await s.json();if(!a.ok)throw new Error(aJson.error||'Unable to load calendar.');
      setItems(aJson.appointments||[]);if(s.ok)setStaff(sJson.staff||[]);
    }catch(e){setNotice(e instanceof Error?e.message:'Calendar unavailable.');}finally{setLoading(false);}
  },[slug,first,last]);
  useEffect(()=>{void refresh();},[refresh]);
  const active=items.filter(x=>x.status==='confirmed');
  const counts=useMemo(()=>{const map=new Map<string,number>();for(const b of active){const k=dateInZone(b.starts_at,timezone);map.set(k,(map.get(k)||0)+1);}return map;},[active,timezone]);
  const selectedItems=items.filter(x=>dateInZone(x.starts_at,timezone)===selected);
  function advance(delta:number){const next=startMonth(year,month+delta);setYear(next.getUTCFullYear());setMonth(next.getUTCMonth());setSelected(iso(next));setNotice('');}
  async function send(method:'POST'|'PATCH',body:Record<string,unknown>){
    if(submitting.current)return false;submitting.current=true;setSaving(true);
    setNotice('Saving…');
    try{const r=await fetch('/api/owner/appointments',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})});const j=await r.json();
      if(!r.ok||!j.success)throw new Error(j.error||'Action failed.');
      setNotice(`Saved successfully. Email notification: ${j.email_notification||'not configured'}.`);setEditing(null);await refresh();
      return true;
    }catch(e){setNotice(e instanceof Error?e.message:'Request failed.');return false;}finally{submitting.current=false;setSaving(false);}
  }
  const weeks=monthCalendar(year,month);
  return <section className="v3-panel" aria-label="Appointment calendar">
    <div className="v3-between"><div><div className="eyebrow">APPOINTMENT CALENDAR</div><h2>{new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(startMonth(year,month))}</h2><p>Business timezone: {timezone} · {active.length} confirmed bookings this month</p></div><div className="v3-inline"><button className="btn btn-secondary" onClick={()=>advance(-1)} type="button">← Previous</button><button className="btn btn-secondary" onClick={()=>advance(1)} type="button">Next →</button><button className="btn btn-secondary" onClick={()=>void refresh()} type="button">Refresh</button></div></div>
    <div className="v3-calendar">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><div className="v3-weekday" key={x}>{x}</div>)}
      {weeks.map(d=><button key={d.date} className={`v3-calendar-day ${!d.same?'muted':''} ${selected===d.date?'selected':''}`} onClick={()=>{if(d.same)setSelected(d.date);}} type="button" disabled={!d.same}><span>{d.day}</span>{counts.get(d.date)?<small>{counts.get(d.date)} bookings</small>:null}</button>)}
    </div>
    {loading&&<p className="v3-hint">Loading calendar…</p>}
    <div className="v3-split"><div>
      <h3>Appointments — {selected}</h3>
      {selectedItems.length===0?<p className="v3-hint">No appointments for this day.</p>:selectedItems.map(a=><article key={a.id} className="v3-booking"><div className="v3-between"><strong>{timeInZone(a.starts_at,timezone)} · {a.service_name}</strong><span className={`v3-pill ${a.status}`}>{a.status}</span></div><p>{a.customer_name} · {a.customer_phone}</p><p>Staff: {a.staff_name}{a.customer_email?` · ${a.customer_email}`:''}</p>
        {a.status==='confirmed'&&<div className="v3-inline"><button className="btn btn-secondary" type="button" onClick={()=>{setEditing(a.id);setActionDate(dateInZone(a.starts_at,timezone));setActionTime(timeInZone(a.starts_at,timezone));}}>Reschedule</button><button className="btn btn-secondary" type="button" onClick={()=>{if(window.confirm('Cancel this appointment?'))void send('PATCH',{action:'cancel',id:a.id});}}>Cancel</button></div>}
        {editing===a.id&&<div className="v3-form"><label>New date<input type="date" value={actionDate} onChange={e=>setActionDate(e.target.value)}/></label><label>New time<input type="time" step="1800" value={actionTime} onChange={e=>setActionTime(e.target.value)}/></label><label>Staff<select value={staffName} onChange={e=>setStaffName(e.target.value)}><option value="">Any available</option>{staff.filter(s=>s.active).map(s=><option key={s.name} value={s.name}>{s.name}</option>)}</select></label><div className="v3-inline"><button className="btn btn-primary" type="button" disabled={saving} onClick={()=>void send('PATCH',{action:'reschedule',id:a.id,date:actionDate,start_time:actionTime,staff_name:staffName})}>Save new time</button><button className="btn btn-secondary" type="button" onClick={()=>setEditing(null)}>Close</button></div></div>}
      </article>)}
    </div><div><h3>Create appointment</h3><form className="v3-form" onSubmit={async e=>{e.preventDefault();const ok=await send('POST',{service_name:service,date:selected,start_time:time,customer_name:customer,customer_phone:phone,customer_email:email||null,staff_name:staffName});if(ok){setCustomer('');setPhone('');setEmail('');}}}>
      <label>Service<select required value={service} onChange={e=>setService(e.target.value)}>{services.map(s=><option value={s.name} key={s.name}>{s.name}</option>)}</select></label>
      <label>Staff<select value={staffName} onChange={e=>setStaffName(e.target.value)}><option value="">Any available</option>{staff.filter(s=>s.active).map(s=><option key={s.name} value={s.name}>{s.name}</option>)}</select></label>
      <label>Date<input type="date" required value={selected} onChange={e=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))return;setSelected(e.target.value);const d=new Date(e.target.value+'T12:00:00Z');setYear(d.getUTCFullYear());setMonth(d.getUTCMonth());}}/></label>
      <label>Time<input type="time" step="1800" value={time} required onChange={e=>setTime(e.target.value)}/></label>
      <label>Customer name<input required minLength={2} maxLength={100} value={customer} onChange={e=>setCustomer(e.target.value)}/></label>
      <label>Phone<input required minLength={7} maxLength={32} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <label>Email (optional)<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <button className="btn btn-primary" type="submit" disabled={saving||!services.length}>Confirm booking</button>
    </form></div></div>
    {notice&&<p role="status" className="v3-status">{notice}</p>}
  </section>;
}

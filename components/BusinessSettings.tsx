'use client';
import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import {profileForCategory,receptionistProfiles} from '@/lib/receptionist-style';

type Settings={slug:string;name:string;category:string;description:string;instructions:string;timezone:string;open_time:string;close_time:string;open_days:number[]};
type Service={id:string;name:string;description:string;duration_minutes:number;price:string;currency:string;active:boolean};
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export default function BusinessSettings({initial,initialServices,apiBase="/api/admin"}:{initial:Settings;initialServices:Service[];apiBase?:"/api/admin"|"/api/owner"}){
  const router=useRouter(),instructionsId=useId();const [form,setForm]=useState(initial);const [services,setServices]=useState(initialServices);
  const preset=receptionistProfiles[profileForCategory(form.category)];
  const categoryOptions=Object.values(receptionistProfiles).map(profile=>profile.label);
  useEffect(()=>{setServices(initialServices);},[initialServices]);
  const [saving,setSaving]=useState(false),[message,setMessage]=useState(''),[newService,setNewService]=useState({name:'',description:'',duration_minutes:'',price:'',currency:''});
  function update<K extends keyof Settings>(field:K,value:Settings[K]){setForm(prev=>({...prev,[field]:value}));}
  async function saveSettings(receptionistOnly=false){setSaving(true);setMessage('');try{
    const payload=receptionistOnly?{section:'receptionist',category:form.category,instructions:form.instructions}:form;
    const res=await fetch(`${apiBase}/businesses/${form.slug}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');
    setMessage(receptionistOnly?'AI receptionist settings saved.':'Business settings saved.');router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Save failed');}finally{setSaving(false);}}
  async function addService(e:React.FormEvent){e.preventDefault();setSaving(true);setMessage('');try{
    const res=await fetch(`${apiBase}/services`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...newService,slug:form.slug})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');setMessage('Service added.');setNewService({name:'',description:'',duration_minutes:'',price:'',currency:''});router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Save failed');}finally{setSaving(false);}}
  function updateService(id:string,changes:Partial<Service>){setServices(prev=>prev.map(s=>s.id===id?{...s,...changes}:s));}
  async function saveService(service:Service){setSaving(true);setMessage('');try{
    const res=await fetch(`${apiBase}/services`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...service,slug:form.slug})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');setMessage('Service updated.');router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Save failed');}finally{setSaving(false);}}
  return <div className="settings-stack"><form onSubmit={e=>{e.preventDefault();void saveSettings();}} className="settings-card"><h2>Business profile and hours</h2><div className="form-row"><div><label>Business name</label><input value={form.name} onChange={e=>update('name',e.target.value)} required maxLength={100}/></div><div><label htmlFor={instructionsId+'-category'}>Category</label><input id={instructionsId+'-category'} list={instructionsId+'-categories'} value={form.category} onChange={e=>update('category',e.target.value)} required maxLength={60}/><datalist id={instructionsId+'-categories'}>{categoryOptions.map(category=><option key={category} value={category}/>)}</datalist></div></div>
    <label>Public description</label><textarea value={form.description} onChange={e=>update('description',e.target.value)} maxLength={1000} rows={2}/><label id="receptionist-instructions" htmlFor={instructionsId}>AI receptionist instructions</label>
    <p id={instructionsId+'-help'} className="v4-fineprint"><strong>{preset.label} preset.</strong> {preset.guidance} You can add preferences for your business below.</p>
    <textarea id={instructionsId} value={form.instructions} onChange={e=>update('instructions',e.target.value)} placeholder="For example, use po and opo when greeting customers." maxLength={2500} rows={3} aria-describedby={instructionsId+'-help'}/>
    <button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>void saveSettings(true)}>Save AI receptionist settings</button>
    <div className="form-row"><div><label>Timezone (IANA)</label><input value={form.timezone} onChange={e=>update('timezone',e.target.value)} placeholder="Asia/Manila"/></div><div><label>Opening to closing</label><div className="time-pair"><input type="time" value={form.open_time} onChange={e=>update('open_time',e.target.value)} required/><input type="time" value={form.close_time} onChange={e=>update('close_time',e.target.value)} required/></div></div></div>
    <label>Open weekdays</label><div className="day-buttons">{weekdays.map((day,i)=><button type="button" className={form.open_days.includes(i+1)?'day-active':''} key={day} onClick={()=>{const d=i+1;update('open_days',form.open_days.includes(d)?form.open_days.filter(x=>x!==d):[...form.open_days,d].sort());}}>{day}</button>)}</div>
    <button className="btn" type="submit" disabled={saving}>Save business settings</button></form>
    <section id="services" className="settings-card"><h2>Service catalog</h2><p>The AI uses these actual services and prices when answering and booking.</p>{services.map(s=><div className="service-editor" key={s.id}><div className="form-row"><div><label>Service name</label><input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></div><div><label>Description</label><input value={s.description} onChange={e=>updateService(s.id,{description:e.target.value})}/></div></div><div className="form-row"><div><label>Duration (minutes)</label><input type="number" min={15} max={240} step={15} value={s.duration_minutes} onChange={e=>updateService(s.id,{duration_minutes:Number(e.target.value)})}/></div><div><label>Price</label><input type="number" min={0} step={0.01} value={s.price} onChange={e=>updateService(s.id,{price:e.target.value})}/></div><div><label>Currency</label><input required maxLength={3} value={s.currency} onChange={e=>updateService(s.id,{currency:e.target.value.toUpperCase()})}/></div></div><label className="checkline"><input type="checkbox" checked={s.active} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Active service</label><button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>saveService(s)}>Save service</button></div>)}
    <form className="add-service" onSubmit={addService}><h3>＋ Add service</h3><div className="form-row"><div><label>Name</label><input required minLength={2} value={newService.name} onChange={e=>setNewService({...newService,name:e.target.value})}/></div><div><label>Description</label><input value={newService.description} onChange={e=>setNewService({...newService,description:e.target.value})}/></div></div><div className="form-row"><div><label>Duration (min)</label><input type="number" step={15} min={15} max={240} required value={newService.duration_minutes} onChange={e=>setNewService({...newService,duration_minutes:e.target.value})}/></div><div><label>Price</label><input type="number" step={.01} min={0} required value={newService.price} onChange={e=>setNewService({...newService,price:e.target.value})}/></div><div><label>Currency</label><input required placeholder="e.g. PHP" maxLength={3} value={newService.currency} onChange={e=>setNewService({...newService,currency:e.target.value.toUpperCase()})}/></div></div><button type="submit" className="btn" disabled={saving}>Add service →</button></form></section>
    {message&&<div className="settings-message" role="status">{message}</div>}</div>;
}

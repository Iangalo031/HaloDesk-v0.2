'use client';
import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import {profileForCategory,receptionistProfiles} from '@/lib/receptionist-style';
import type {ImportDraft} from '@/lib/import-draft';
import styles from './workspace-settings.module.css';

export type BusinessSettingsInitial={slug:string;name:string;category:string;description:string;instructions:string;timezone:string;open_time:string;close_time:string;open_days:number[];revision?:number};
export type BusinessServiceSettings={id:string;name:string;description:string;duration_minutes:number;price:string;currency:string;active:boolean};
export type BusinessSettingsSection='profile'|'hours'|'receptionist'|'services';
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const emptyService={name:'',description:'',duration_minutes:'',price:'',currency:''};
function serviceFields(service:ImportDraft['services'][number]){
  return {name:service.name,description:service.description,duration_minutes:service.duration_minutes?.toString()??'',
    price:service.price?.toString()??'',currency:service.currency??''};
}
export default function BusinessSettings({initial,initialServices,apiBase="/api/admin",section='all',websiteServices,preferredService}:{
  initial:BusinessSettingsInitial;initialServices:BusinessServiceSettings[];apiBase?:"/api/admin"|"/api/owner";section?:BusinessSettingsSection|'all';
  websiteServices?:ImportDraft['services'];preferredService?:string;
}){
  const router=useRouter(),instructionsId=useId();const [form,setForm]=useState(initial);const [services,setServices]=useState(initialServices);
  const preset=receptionistProfiles[profileForCategory(form.category)];
  const categoryOptions=Object.values(receptionistProfiles).map(profile=>profile.label);
  useEffect(()=>{setServices(initialServices);},[initialServices]);
  const [saving,setSaving]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
  const ownerServices=apiBase==='/api/owner'&&section==='services';
  const activeIds=new Set(initialServices.filter(service=>service.active).map(service=>service.id));
  const knownNames=new Set(initialServices.map(service=>service.name.toLowerCase().trim()));
  const suggestions=ownerServices?(websiteServices??[]).filter(service=>!knownNames.has(service.name.toLowerCase().trim())):[];
  const initiallySelected=suggestions.find(service=>service.name===preferredService)??(!activeIds.size?suggestions[0]:undefined);
  const [newService,setNewService]=useState(()=>initiallySelected?serviceFields(initiallySelected):emptyService);
  const [suggestionName,setSuggestionName]=useState(initiallySelected?.name??'');
  const selectedSuggestion=suggestions.find(service=>service.name===suggestionName);
  const inactive=ownerServices?services.filter(service=>!activeIds.has(service.id)):[];
  const active=ownerServices?services.filter(service=>activeIds.has(service.id)):services;
  const show=(value:BusinessSettingsSection)=>section==='all'||section===value;
  function update<K extends keyof BusinessSettingsInitial>(field:K,value:BusinessSettingsInitial[K]){setForm(prev=>({...prev,[field]:value}));}
  function startSaving(){setSaving(true);setMessage('');setFailed(false);}
  function saveError(error:unknown){setFailed(true);setMessage(error instanceof Error?error.message:'Save failed');}
  async function saveSettings(receptionistOnly=false){startSaving();try{
    const {name,category,description,instructions,timezone,open_time,close_time,open_days}=form;
    const payload=section==='profile'?{section,name,category,description}:section==='hours'?{section,timezone,open_time,close_time,open_days}:
      receptionistOnly?{section:'receptionist',...(section==='all'?{category}:{}),instructions}:form;
    const res=await fetch(`${apiBase}/businesses/${form.slug}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,revision:form.revision})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');
    setMessage(receptionistOnly?'AI receptionist settings saved.':'Business settings saved.');router.refresh();
  }catch(e){saveError(e);}finally{setSaving(false);}}
  async function addService(e:React.FormEvent){e.preventDefault();startSaving();try{
    const res=await fetch(`${apiBase}/services`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...newService,slug:form.slug,revision:form.revision})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');
    setMessage('Service added.');setNewService(emptyService);setSuggestionName('');
    router.refresh();
  }catch(e){saveError(e);}finally{setSaving(false);}}
  function pickService(service:ImportDraft['services'][number]){
    setSuggestionName(service.name);
    setNewService(serviceFields(service));
  }
  function updateService(id:string,changes:Partial<BusinessServiceSettings>){setServices(prev=>prev.map(s=>s.id===id?{...s,...changes}:s));}
  async function saveService(service:BusinessServiceSettings){startSaving();try{
    const res=await fetch(`${apiBase}/services`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...service,slug:form.slug})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');setMessage('Service updated.');router.refresh();
  }catch(e){saveError(e);}finally{setSaving(false);}}
  function serviceEditor(s:BusinessServiceSettings){
    return <div className="service-editor" key={s.id}>
      <div className="form-row">
        <label>Service name<input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></label>
        <label>Description<input value={s.description} onChange={e=>updateService(s.id,{description:e.target.value})}/></label>
      </div>
      <div className="form-row">
        <label>Duration (minutes)<input type="number" min={15} max={240} step={15} value={s.duration_minutes} onChange={e=>updateService(s.id,{duration_minutes:Number(e.target.value)})}/></label>
        <label>Price<input type="number" min={0} step={0.01} value={s.price} onChange={e=>updateService(s.id,{price:e.target.value})}/></label>
        <label>Currency<input required maxLength={3} value={s.currency} onChange={e=>updateService(s.id,{currency:e.target.value.toUpperCase()})}/></label>
      </div>
      <label className="checkline"><input type="checkbox" checked={s.active} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Active service</label>
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>saveService(s)}>Save service</button>
    </div>;
  }
  return <div className={section==='all'?'settings-stack':undefined}>
    {section!=='services'&&<form onSubmit={e=>{e.preventDefault();void saveSettings(section==='receptionist');}} className="settings-card">
      {section==='all'&&<h2>Business profile and hours</h2>}
      {show('profile')&&<>
        <div className="form-row">
          <div><label htmlFor={instructionsId+'-name'}>Business name</label><input id={instructionsId+'-name'} value={form.name} onChange={e=>update('name',e.target.value)} required minLength={2} maxLength={100}/></div>
          <div><label htmlFor={instructionsId+'-category'}>Category</label><input id={instructionsId+'-category'} list={instructionsId+'-categories'} value={form.category} onChange={e=>update('category',e.target.value)} required minLength={2} maxLength={60}/>
            <datalist id={instructionsId+'-categories'}>{categoryOptions.map(category=><option key={category} value={category}/>)}</datalist></div>
        </div>
        <label htmlFor={instructionsId+'-description'}>Public description</label>
        <textarea id={instructionsId+'-description'} value={form.description} onChange={e=>update('description',e.target.value)} maxLength={1000} rows={3}/>
      </>}
      {show('receptionist')&&<>
        <label id="receptionist-instructions" htmlFor={instructionsId}>AI receptionist instructions</label>
        <p id={instructionsId+'-help'} className="v4-fineprint"><strong>{preset.label} preset.</strong> {preset.guidance}</p>
        <textarea id={instructionsId} value={form.instructions} onChange={e=>update('instructions',e.target.value)} placeholder="For example, use po and opo when greeting customers." maxLength={2500} rows={4} aria-describedby={instructionsId+'-help'}/>
        {section==='all'&&<button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>void saveSettings(true)}>Save AI receptionist settings</button>}
      </>}
      {show('hours')&&<>
        <label htmlFor={instructionsId+'-timezone'}>Time zone</label>
        <input id={instructionsId+'-timezone'} value={form.timezone} onChange={e=>update('timezone',e.target.value)} required placeholder="Asia/Manila"/>
        <div className="form-row">
          <div><label htmlFor={instructionsId+'-opens'}>Opening time</label><input id={instructionsId+'-opens'} type="time" value={form.open_time} onChange={e=>update('open_time',e.target.value)} required/></div>
          <div><label htmlFor={instructionsId+'-closes'}>Closing time</label><input id={instructionsId+'-closes'} type="time" value={form.close_time} onChange={e=>update('close_time',e.target.value)} required/></div>
        </div>
        <div className="day-buttons" role="group" aria-label="Open weekdays">{weekdays.map((day,i)=>{
          const d=i+1,open=form.open_days.includes(d);
          return <button type="button" className={open?'day-active':''} aria-pressed={open} key={day} onClick={()=>update('open_days',open?form.open_days.filter(x=>x!==d):[...form.open_days,d].sort())}>{day}</button>;
        })}</div>
      </>}
      <button className="btn" type="submit" disabled={saving}>{saving?'Saving…':section==='receptionist'?'Save AI receptionist settings':section==='hours'?'Save hours':section==='profile'?'Save profile':'Save business settings'}</button>
    </form>}
    {show('services')&&<section id="services" className="settings-card">
      {section==='all'&&<h2>Service catalog</h2>}
      {ownerServices&&suggestions.length>0&&<div className={styles.serviceImport}>
        <div className={styles.serviceImportHeader}>
          <h3>Website booking drafts</h3><p>Choose a service captured from your site to fill the form.</p>
        </div>
        <label>Website service
          <select value={suggestionName} disabled={saving} onChange={event=>{
            const picked=suggestions.find(service=>service.name===event.target.value);
            if(picked)pickService(picked);else setSuggestionName('');
          }}>
            <option value="" disabled>Choose a service</option>
            {suggestions.map(service=><option key={service.name} value={service.name}>{service.name}</option>)}
          </select>
        </label>
        {selectedSuggestion&&<p className={styles.sourceServiceDetails}>
          {[selectedSuggestion.price_text,selectedSuggestion.duration_text].filter(Boolean).join(' · ')}
          {(selectedSuggestion.duration_minutes===null||selectedSuggestion.price===null||!selectedSuggestion.currency)&&
            <span>Confirm the missing booking details in the form.</span>}
        </p>}
      </div>}
      {!ownerServices&&<p>Active services supply prices and booking options to your AI.</p>}
      {ownerServices&&!active.length&&!suggestions.length&&<p>
        <a href={`/owner/${form.slug}/brain`}>Sync your website in Business Brain</a> to prepare drafts, or add a service below.
      </p>}
      {active.map(serviceEditor)}
      <form className="add-service" onSubmit={addService}><h3>{ownerServices?'Add a bookable service':'Add service'}</h3>
       <fieldset className={styles.serviceFields} disabled={saving}>
        <div className="form-row">
          <label>Name<input required minLength={2} value={newService.name} onChange={e=>setNewService({...newService,name:e.target.value})}/></label>
          <label>Description<input value={newService.description} onChange={e=>setNewService({...newService,description:e.target.value})}/></label>
        </div>
        <div className="form-row">
          <label>Duration (minutes)<input type="number" step={15} min={15} max={240} required value={newService.duration_minutes} onChange={e=>setNewService({...newService,duration_minutes:e.target.value})}/></label>
          <label>Price<input type="number" step={.01} min={0} required value={newService.price} onChange={e=>setNewService({...newService,price:e.target.value})}/></label>
          <label>Currency<input required placeholder="PHP" maxLength={3} value={newService.currency} onChange={e=>setNewService({...newService,currency:e.target.value.toUpperCase()})}/></label>
        </div>
        <button type="submit" className="btn">{ownerServices?'Save bookable service':'Add service'}</button>
       </fieldset>
      </form>
      {ownerServices&&<div className={styles.calendarLinks}>
        <a href={`/owner/${form.slug}/settings#hours`}>Confirm business hours</a>
        <a href={`/owner/${form.slug}/staff`}>Set staff hours</a>
      </div>}
      {inactive.length>0&&<details className={styles.inactiveServices}>
        <summary>Inactive services ({inactive.length})</summary>
        <div>{inactive.map(serviceEditor)}</div>
      </details>}
    </section>}
    {message&&<p className={section==='all'?'settings-message':failed?styles.formError:styles.formStatus} role={failed?'alert':'status'}>{message}</p>}
  </div>;
}

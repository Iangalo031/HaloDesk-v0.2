'use client';
import { useEffect, useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {profileForCategory,receptionistProfiles} from '@/lib/receptionist-style';
import type {ImportDraft} from '@/lib/import-draft';
import type {BookingCalendarStatus} from '@/lib/booking';
import {servicePriceLabel} from '@/lib/booking-setup';
import WebsiteBookingSetup from './WebsiteBookingSetup';
import styles from './workspace-settings.module.css';

export type BusinessSettingsInitial={slug:string;name:string;category:string;description:string;instructions:string;timezone:string;open_time:string;close_time:string;open_days:number[];revision?:number};
type PricingFields={price:string;currency:string;pricing:'fixed'|'quote';price_note:string};
export type BusinessServiceSettings=PricingFields&{id:string;name:string;description:string;duration_minutes:number;active:boolean};
export type BusinessSettingsSection='profile'|'hours'|'receptionist'|'services';
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const emptyService={name:'',description:'',duration_minutes:'',price:'',currency:'',pricing:'fixed' as PricingFields['pricing'],price_note:''};
function ServicePricingFields({service,onChange}:{service:PricingFields;onChange:(changes:Partial<PricingFields>)=>void}){
  return <>
    <label>Pricing<select value={service.pricing} onChange={event=>onChange({pricing:event.target.value==='quote'?'quote':'fixed'})}>
      <option value="fixed">Fixed price</option><option value="quote">Confirm price with customer</option>
    </select></label>
    {service.pricing==='quote' ? <label>Price shown to customers (optional)<input maxLength={140} value={service.price_note}
      onChange={event=>onChange({price_note:event.target.value})} placeholder="For example, starting at USD 150"/></label>
      : <div className="form-row">
        <label>Price<input type="number" min={0} step={0.01} required value={service.price} onChange={event=>onChange({price:event.target.value})}/></label>
        <label>Currency<input required maxLength={3} value={service.currency} onChange={event=>onChange({currency:event.target.value.toUpperCase()})}/></label>
      </div>}
  </>;
}
export default function BusinessSettings({initial,initialServices,apiBase="/api/admin",section='all',websiteServices,preferredService,bookingCalendar}:{
  initial:BusinessSettingsInitial;initialServices:BusinessServiceSettings[];apiBase?:"/api/admin"|"/api/owner";section?:BusinessSettingsSection|'all';
  websiteServices?:ImportDraft['services'];preferredService?:string;bookingCalendar?:BookingCalendarStatus;
}){
  const router=useRouter(),instructionsId=useId();const [form,setForm]=useState(initial);const [services,setServices]=useState(initialServices);
  const preset=receptionistProfiles[profileForCategory(form.category)];
  const categoryOptions=Object.values(receptionistProfiles).map(profile=>profile.label);
  useEffect(()=>{setServices(initialServices);},[initialServices]);
  const [saving,setSaving]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
  const [refreshing,startRefresh]=useTransition();
  const [enabledNames,setEnabledNames]=useState<string[]>([]);
  const ownerServices=apiBase==='/api/owner'&&section==='services';
  const activeIds=new Set(initialServices.filter(service=>service.active).map(service=>service.id));
  const knownNames=new Set([...initialServices.map(service=>service.name),...enabledNames].map(name=>name.toLowerCase().trim()));
  const suggestions=ownerServices?(websiteServices??[]).filter(service=>!knownNames.has(service.name.toLowerCase().trim())):[];
  const [newService,setNewService]=useState(emptyService);
  const [openedServiceId]=useState(()=>initialServices.find(service=>service.name===preferredService)?.id);
  const [reviewWebsite,setReviewWebsite]=useState(!openedServiceId);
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
    setMessage('Service added.');setNewService(emptyService);
    router.refresh();
  }catch(e){saveError(e);}finally{setSaving(false);}}
  function bookingEnabled(saved:string[]){
    setEnabledNames(names=>[...names,...saved]);
    setFailed(false);
    setMessage(saved.length===1?`${saved[0]} is ready for customer bookings.`:`${saved.length} services are ready for customer bookings.`);
    startRefresh(()=>router.refresh());
  }
  function updateService(id:string,changes:Partial<BusinessServiceSettings>){setServices(prev=>prev.map(s=>s.id===id?{...s,...changes}:s));}
  async function saveService(service:BusinessServiceSettings){startSaving();try{
    const res=await fetch(`${apiBase}/services`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...service,slug:form.slug})});
    const data=await res.json();if(!res.ok) throw new Error(data.error||'Save failed');setMessage('Service updated.');router.refresh();
  }catch(e){saveError(e);}finally{setSaving(false);}}
  function serviceEditor(s:BusinessServiceSettings){
    return <div className={`service-editor ${styles.serviceEditor}`} key={s.id}>
      <div className="form-row">
        <label>Service name<input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></label>
        <label>Description<input value={s.description} onChange={e=>updateService(s.id,{description:e.target.value})}/></label>
      </div>
      <label>Time to reserve (minutes)<input type="number" min={15} max={240} step={15} value={s.duration_minutes} onChange={e=>updateService(s.id,{duration_minutes:Number(e.target.value)})}/></label>
      <ServicePricingFields service={s} onChange={changes=>updateService(s.id,changes)}/>
      <label className="checkline"><input type="checkbox" checked={s.active} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Active service</label>
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>saveService(s)}>Save service</button>
    </div>;
  }
  const manualService=<form className="add-service" onSubmit={addService}>
    {!ownerServices&&<h3>Add service</h3>}
    <fieldset className={styles.serviceFields} disabled={saving}>
      <div className="form-row">
        <label>Name<input required minLength={2} maxLength={90} value={newService.name} onChange={e=>setNewService({...newService,name:e.target.value})}/></label>
        <label>Description<input maxLength={350} value={newService.description} onChange={e=>setNewService({...newService,description:e.target.value})}/></label>
      </div>
      <label>Time to reserve (minutes)<input type="number" step={15} min={15} max={240} required value={newService.duration_minutes} onChange={e=>setNewService({...newService,duration_minutes:e.target.value})}/></label>
      <ServicePricingFields service={newService} onChange={changes=>setNewService(current=>({...current,...changes}))}/>
      <button type="submit" className="btn">Add service</button>
    </fieldset>
  </form>;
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
      {ownerServices ? <>
        {suggestions.length>0&&bookingCalendar&&(reviewWebsite ? <WebsiteBookingSetup initial={initial} calendar={bookingCalendar} services={suggestions}
          preferredService={preferredService} onEnabled={bookingEnabled} refreshing={refreshing}/>
          : <button type="button" className="btn btn-secondary" onClick={()=>setReviewWebsite(true)}>Set up another service</button>)}
        {!active.length&&!suggestions.length&&!enabledNames.length&&<p>
          <a href={`/owner/${form.slug}/brain`}>Import services from your website</a> or add a service manually.
        </p>}
        {active.length>0&&<details className={styles.inactiveServices} open={active.some(service=>service.id===openedServiceId)||undefined}>
          <summary>Manage services ({active.length})</summary>
          <div>{active.map(service=><details key={service.id} className={styles.savedService} open={service.id===openedServiceId||undefined}>
            <summary><strong>{service.name}</strong><small>{service.duration_minutes} minutes · {servicePriceLabel({
              price:service.pricing==='quote'?null:service.price,currency:service.currency,price_note:service.price_note,
            })}</small></summary>
            {serviceEditor(service)}
          </details>)}</div>
        </details>}
        <details className={styles.inactiveServices}><summary>Add a service manually</summary>{manualService}</details>
        {!suggestions.length&&(!bookingCalendar?.hours||!bookingCalendar.staff)&&<div className={styles.calendarLinks}>
          {!bookingCalendar?.hours&&<a href={`/owner/${form.slug}/settings#hours`}>Set business hours</a>}
          {!bookingCalendar?.staff&&<a href={`/owner/${form.slug}/staff`}>Team schedules</a>}
        </div>}
      </> : <>
        <p>Active services supply prices and booking options to your AI.</p>
        {active.map(serviceEditor)}
        {manualService}
      </>}
      {inactive.length>0&&<details className={styles.inactiveServices} open={inactive.some(service=>service.id===openedServiceId)||undefined}>
        <summary>Inactive services ({inactive.length})</summary>
        <div>{inactive.map(serviceEditor)}</div>
      </details>}
    </section>}
    {message&&<p className={section==='all'?'settings-message':failed?styles.formError:styles.formStatus} role={failed?'alert':'status'}>{message}</p>}
  </div>;
}

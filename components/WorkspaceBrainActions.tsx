'use client';
import {useId,useState} from 'react';
import {useRouter} from 'next/navigation';
import {receptionistProfiles} from '@/lib/receptionist-style';
import WorkspaceDialog from './WorkspaceDialog';
import styles from './workspace-settings.module.css';

export type InformationalService={
  id:string;name:string;description:string;price_mode:string;price_text:string;duration_mode:string;duration_text:string;
};
type Action='remove-sources'|'replace-business'|'edit-note'|'remove-note';
const labels:Record<Action,string>={
  'remove-sources':'Remove imported sources', 'replace-business':'Replace business',
  'edit-note':'Edit listing', 'remove-note':'Delete listing',
};

export default function WorkspaceBrainActions({slug,revision,action,listing,businessName,row=false}:{
  slug:string;revision:number;action:Action;listing?:InformationalService;businessName?:string;row?:boolean;
}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [form,setForm]=useState({name:'',category:'',description:'',price_text:'',duration_text:''});
  const id=useId(),router=useRouter(),replace=action==='replace-business',editing=action==='edit-note',destructive=!editing;
  function start(){
    setError('');setConfirmed(false);
    setForm({name:listing?.name??'',category:'',description:listing?.description??'',
      price_text:listing?.price_text??'',duration_text:listing?.duration_text??''});
    setOpen(true);
  }
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||(destructive&&!confirmed))return;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/owner/brain',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({slug,revision,action,id:listing?.id,confirmed:true,...form})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'The change could not be saved.');
      setOpen(false);router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'The change could not be saved.');}
    finally{setBusy(false);}
  }
  return <>
    <button type="button" aria-haspopup="dialog" className={row?styles.settingRow:styles.actionLink} onClick={start}>
      {row?<><span><strong className={styles.danger}>{labels[action]}</strong><small>Set up a different business in this workspace.</small></span><span aria-hidden="true" className={styles.chevron}>›</span></>:labels[action]}
    </button>
    {open&&<WorkspaceDialog title={labels[action]} busy={busy} onDismiss={()=>setOpen(false)}>
      <form className="settings-card" onSubmit={submit}>
        {replace&&<>
          <p>This clears the current AI knowledge and disconnects customer channels and Live Chat agents from <strong>{businessName}</strong>. This workspace keeps its plan, usage, chat history, and bookings.</p>
          <div className="form-row">
            <label>New business name<input required minLength={2} maxLength={100} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
            <label>New business category<input required minLength={2} maxLength={60} list={id+'-categories'} value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label>
          </div>
          <datalist id={id+'-categories'}>{Object.values(receptionistProfiles).map(profile=><option key={profile.label} value={profile.label}/>)}</datalist>
          <label>Public description<textarea rows={3} maxLength={1000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        </>}
        {action==='remove-sources'&&<p>This removes imported pages, product catalogs, drafts, and the sync schedule. You can manage the business profile, saved answers, and service listings in their own sections.</p>}
        {action==='remove-note'&&<p>Remove <strong>{listing?.name}</strong> from the service listings your AI uses.</p>}
        {editing&&<>
          <label>Service name<input required minLength={2} maxLength={90} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
          <label>Description<textarea rows={3} maxLength={350} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
          <div className="form-row">
            <label>Price information<input maxLength={120} value={form.price_text} onChange={e=>setForm({...form,price_text:e.target.value})}/></label>
            <label>Duration information<input maxLength={120} value={form.duration_text} onChange={e=>setForm({...form,duration_text:e.target.value})}/></label>
          </div>
        </>}
        {destructive&&<label className={styles.check}><input type="checkbox" checked={confirmed} disabled={busy}
          onChange={e=>setConfirmed(e.target.checked)}/>I confirm this change.</label>}
        {error&&<div className={styles.formError} role="alert">{error}</div>}
        <div className={styles.dialogActions}>
          <button type="submit" className={destructive?'btn '+styles.dangerButton:'btn'} disabled={busy||(destructive&&!confirmed)}>
            {busy?'Saving…':editing?'Save listing':labels[action]}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button>
        </div>
      </form>
    </WorkspaceDialog>}
  </>;
}

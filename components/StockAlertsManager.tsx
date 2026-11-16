'use client';
import {useCallback,useEffect,useState} from 'react';
import WorkspaceDialog from './WorkspaceDialog';
import styles from './workspace-settings.module.css';

type Row={id:string;product:string;variant:string;status:string;expires_at:string;consent_at:string;
  delivery_channel:'web'|'messenger'|'legacy_email';reply_window_open:boolean;error_code:string|null};
type Data={setupRequired:boolean;enabled:boolean;requests:Row[]};
const channels={web:'Website chat',messenger:'Messenger',legacy_email:'Legacy email request'};
const statuses:Record<string,string>={pending:'Waiting for stock',posted:'Posted in chat',cancelled:'Closed',
  queued:'Queued',sending:'Sending',sent:'Accepted by Meta',delivery_unknown:'Delivery unconfirmed',failed:'Failed'};
const item=(row:Row)=>row.product+(row.variant?' · '+row.variant:'');

export default function StockAlertsManager({slug}:{slug:string}){
  const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [dialog,setDialog]=useState<'settings'|Row|null>(null),[enabled,setEnabled]=useState(false),[confirmed,setConfirmed]=useState(false);
  const [error,setError]=useState('');
  const refresh=useCallback(async()=>{
    const response=await fetch('/api/owner/stock-alerts?slug='+encodeURIComponent(slug),{cache:'no-store'});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Could not load stock alerts.');
    setData(result);
  },[slug]);
  useEffect(()=>{void refresh().catch(e=>setMessage(e.message));},[refresh]);
  function open(target:'settings'|Row){
    setError('');setConfirmed(false);setEnabled(data?.enabled??false);setDialog(target);
  }
  async function action(body:Record<string,unknown>,success:string){
    setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch('/api/owner/stock-alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'Could not update the request.');
      setDialog(null);setMessage(result.status==='queued'?'Queued for Messenger. Refresh to check delivery.':success);
      await refresh().catch(()=>setMessage('Saved. Refresh to see the latest status.'));
    }catch(e){
      const problem=e instanceof Error?e.message:'Could not update the request.';
      if(dialog)setError(problem);else setMessage(problem);
    }finally{setBusy(false);}
  }
  return <div className={styles.groups}>
    <section className="settings-card">
      <div className={styles.alertIntro}><h2>Customer requests</h2>
        <div className={styles.alertToolbar}>
          {data&&<span className={styles.channelLabel}>{data.enabled?'Alerts on':'Alerts off'}</span>}
          <button type="button" className="btn btn-secondary" aria-haspopup="dialog" disabled={busy||!data||data.setupRequired} onClick={()=>open('settings')}>Alert settings</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void refresh().catch(e=>setMessage(e.message))}>Refresh</button>
        </div>
      </div>
      <p>Check the exact item or variant, then send the update in the customer’s original chat.</p>
      {data?.setupRequired&&<p role="alert">Apply the v0.9.27 database migration to use chat alerts.</p>}
      {message&&<div role="status">{message}</div>}
      {data?.requests.length===0&&<p>No customer requests yet.</p>}
      {data?.requests.map(row=>{
        const expired=row.status==='pending'&&new Date(row.expires_at).getTime()<=Date.now();
        const legacy=row.delivery_channel==='legacy_email';
        const windowClosed=row.delivery_channel==='messenger'&&!row.reply_window_open&&row.status==='pending'&&!expired;
        const pending=row.status==='pending'&&!legacy&&!expired;
        const status=legacy?'Archived':expired?'Expired':windowClosed?'Reply window closed or channel unavailable':statuses[row.status]??row.status;
        return <article className={styles.request} key={row.id}>
          <div><h3>{item(row)}</h3><p>{channels[row.delivery_channel]} · {status}</p>
            <small>Requested {new Date(row.consent_at).toLocaleString()}</small>
            {row.error_code&&<p>{row.error_code}</p>}
          </div>
          <div className={styles.requestActions}>
            {pending&&<button className="btn" type="button" aria-haspopup="dialog" disabled={busy||!data.enabled||windowClosed}
              onClick={()=>open(row)}>Send in chat</button>}
            {row.status==='pending'&&!legacy&&<button type="button" className="btn btn-secondary" disabled={busy}
              onClick={()=>void action({action:'close',id:row.id},'Request closed.')}>Close request</button>}
          </div>
        </article>;
      })}
    </section>
    {dialog&&<WorkspaceDialog title={dialog==='settings'?'Stock alert settings':'Confirm stock'} busy={busy} onDismiss={()=>setDialog(null)}>
      <div className="settings-card">
        {dialog==='settings'?<>
          <label className={styles.check}>
            <input type="checkbox" checked={enabled} disabled={busy} onChange={e=>setEnabled(e.target.checked)}/>
            Let customers request a stock alert in website chat or Messenger
          </label>
          <p>Send one alert after confirming stock. Messenger delivery depends on Meta’s 24-hour reply window.</p>
        </>:<>
          <p><strong>{item(dialog)}</strong> · {channels[dialog.delivery_channel]}</p>
          <label className={styles.check}>
            <input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>
            I checked stock and this exact item or variant is available now.
          </label>
        </>}
        {error&&<div className={styles.formError} role="alert">{error}</div>}
        <div className={styles.dialogActions}>
          {dialog==='settings'?<button type="button" className="btn" disabled={busy}
            onClick={()=>void action({action:'settings',enabled},'Alert settings saved.')}>{busy?'Saving…':'Save settings'}</button>:
            <button type="button" className="btn" disabled={busy||!confirmed}
              onClick={()=>void action({action:'notify',id:dialog.id,confirmed:true},'Posted in the customer’s chat.')}>{busy?'Sending…':'Send alert'}</button>}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setDialog(null)}>Cancel</button>
        </div>
      </div>
    </WorkspaceDialog>}
  </div>;
}

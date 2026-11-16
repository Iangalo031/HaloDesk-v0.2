'use client';
import {useState} from 'react';
type Offer={token:string;product:string;variant:string;language:'en'|'fil'};
export default function StockAlertForm({offer,slug,session,onDismiss,onSaved}:{
  offer:Offer;slug:string;session:string;onDismiss:()=>void;onSaved?:(expiresAt:string)=>void;
}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState<{cancel_token:string;expires_at:string}|null>(null),[cancelled,setCancelled]=useState(false);
 const fil=offer.language==='fil';
 async function submit(cancel=false){
  if(busy)return;
  setBusy(true);setError('');try{
   const r=await fetch('/api/chat/stock-alert',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify(cancel?{action:'cancel',token:saved?.cancel_token}:{action:'subscribe',slug,session_id:session,token:offer.token,consent:true})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed.');
   if(cancel)setCancelled(true);else{setSaved(d);onSaved?.(d.expires_at);}
  }catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}
 }
 return <section className="usage-notice stock-alert-form" aria-label="Availability alert">
  <strong>{fil?'Abiso kapag available':'Availability alert'} · {offer.product}{offer.variant?' — '+offer.variant:''}</strong>
  {cancelled?<><p role="status">{fil?'Kinansela ang request.':'Request cancelled.'}</p>
   <button type="button" className="btn btn-secondary" onClick={onDismiss}>{fil?'Isara':'Close'}</button></>:saved?<>
   <p role="status">{fil?'Naka-save ang request. Dito lalabas ang abiso kapag kinumpirma ng staff na available ang item. Buksan ulit ang chat sa device na ito para makita ito.':'Request saved. Staff can post one alert here after they confirm stock. Return to this chat on this device to see it.'}</p>
   <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void submit(true)}>{fil?'Kanselahin ang alert':'Cancel alert'}</button>{' '}
   <button type="button" className="btn btn-secondary" disabled={busy} onClick={onDismiss}>{fil?'Tapos na':'Done'}</button>
  </>:<form onSubmit={e=>{e.preventDefault();void submit();}}>
   <p>{fil?'Humiling ng isang abiso sa chat na ito kapag kinumpirma ng staff na may stock. Naka-save ang chat sa device na ito nang hanggang 30 araw.':'Request one alert in this chat if staff confirm availability. This device remembers the chat for up to 30 days.'}</p>
   <button className="btn" disabled={busy}>{busy?(fil?'Sine-save…':'Saving…'):fil?'Abisuhan ako dito':'Notify me in this chat'}</button>{' '}
   <button className="btn btn-secondary" type="button" onClick={onDismiss} disabled={busy}>{fil?'Huwag muna':'Not now'}</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}

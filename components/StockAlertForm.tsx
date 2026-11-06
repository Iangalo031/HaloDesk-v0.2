'use client';
import {useState} from 'react';
type Offer={token:string;product:string;variant:string;language:'en'|'fil'};
export default function StockAlertForm({offer,slug,session,onDismiss}:{offer:Offer;slug:string;session:string;onDismiss:()=>void}){
 const [email,setEmail]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState<{cancel_token:string}|null>(null),[cancelled,setCancelled]=useState(false);
 const fil=offer.language==='fil';
 async function submit(cancel=false){
  if(!cancel&&(!consent||!email))return;
  setBusy(true);setError('');try{
   const r=await fetch('/api/chat/stock-alert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cancel?{action:'cancel',token:saved?.cancel_token}:{slug,session_id:session,token:offer.token,email,consent})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed.');
   if(cancel)setCancelled(true);else setSaved(d);
  }catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}
 }
 return <section className="usage-notice stock-alert-form" aria-label="Availability alert">
  <strong>{fil?'Abiso kapag available':'Availability alert'} · {offer.product}{offer.variant?' — '+offer.variant:''}</strong>
  {cancelled?<p role="status">{fil?'Kinansela ang request.':'Request cancelled.'}</p>:saved?<>
   <p role="status">{fil?'Naka-save na ang request. Kapag kinumpirma ng staff na available sa loob ng 30 araw, maaari silang magpadala ng isang email. Hindi ito reservation.':'Request saved. Staff can send one email if they confirm availability within 30 days. This is not a reservation.'}</p>
   <button type="button" disabled={busy} onClick={()=>void submit(true)}>{fil?'Kanselahin ang alert':'Cancel alert'}</button>
  </>:<form onSubmit={e=>{e.preventDefault();void submit();}}>
   <p>{fil?'Owner ang magkukumpirma ng stock. Walang garantisadong restock date o reserved item.':'Staff confirm availability. There is no guaranteed restock date or reserved item.'}</p>
   <label>{fil?'Iyong email':'Your email'}<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label>
   <label style={{display:'flex',gap:8,alignItems:'start',margin:'12px 0'}}><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/><span>{fil?'Pumapayag akong ibigay ang email ko sa negosyong ito para sa isang availability alert sa item na ito sa loob ng 30 araw. Hindi para sa marketing.':'I agree to share my email with this business for one availability alert for this item within 30 days, not marketing.'}</span></label>
   <button className="btn" disabled={busy||!consent||!email}>{busy?'Saving…':fil?'I-save ang alert':'Save alert'}</button>{' '}
   <button className="btn btn-secondary" type="button" onClick={onDismiss} disabled={busy}>{fil?'Huwag muna':'Not now'}</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}

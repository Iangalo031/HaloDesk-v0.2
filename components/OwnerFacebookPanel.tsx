'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
type Page={id:string;name:string;category:string};
type State={configured:boolean;connected:boolean;identityLinked:boolean;pages:Page[];reviewedPreview:{revision:number;name:string;hasWorkspace:boolean}|null};
export default function OwnerFacebookPanel({initialMessage=''}:{initialMessage?:string}){
 const [data,setData]=useState<State|null>(null),[error,setError]=useState(initialMessage),[busy,setBusy]=useState(false),[pageId,setPageId]=useState(''),[consent,setConsent]=useState(false),[name,setName]=useState(''),[timezone,setTimezone]=useState('Asia/Manila'),[confirmed,setConfirmed]=useState(false);
 const refresh=useCallback(async()=>{try{const response=await fetch('/api/owner/facebook',{cache:'no-store'}),result=await response.json();if(!response.ok)throw Error(result.error||'Connection status unavailable.');setData(result);setName(result.reviewedPreview?.name||'');}catch(e){setError(e instanceof Error?e.message:'Connection unavailable.');}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function analyze(e:React.FormEvent){e.preventDefault();if(!pageId||!consent)return;setBusy(true);setError('');try{
  const response=await fetch('/api/owner/facebook/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId,consent})}),result=await response.json();if(!response.ok)throw Error(result.error||'Page analysis unavailable.');window.location.assign('/?review=facebook');
 }catch(e){setError(e instanceof Error?e.message:'Page analysis unavailable.');setBusy(false);}}
 async function createWorkspace(e:React.FormEvent){e.preventDefault();if(!confirmed||!data?.reviewedPreview)return;setBusy(true);setError('');try{
  const response=await fetch('/api/owner/facebook/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,timezone,confirmed,revision:data.reviewedPreview.revision})}),result=await response.json();if(!response.ok)throw Error(result.error||'Could not create workspace.');window.location.assign('/owner/'+encodeURIComponent(result.slug));
 }catch(e){setError(e instanceof Error?e.message:'Could not create workspace.');setBusy(false);}}
 async function disconnect(){if(!window.confirm('Disconnect Facebook Page access? This stops Messenger and linked Instagram connections and clears stored Page tokens and private Page previews. Your owner sign-in and published business records stay available.'))return;setBusy(true);setError('');try{const response=await fetch('/api/owner/facebook',{method:'DELETE'}),result=await response.json();if(!response.ok)throw Error(result.error);setPageId('');setConsent(false);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not disconnect.');}finally{setBusy(false);}}
 return <div className="facebook-owner-grid">
  <section className="settings-card"><div className="eyebrow">OWNER IDENTITY &amp; PAGE ACCESS</div><h2>Facebook connection</h2><p>Your verified Facebook identity signs you in to this owner account. Only Pages authorized for this account can be imported.</p>
   {!data?<p>Checking connection…</p>:<><p className="v4-fineprint">Owner sign-in: {data.identityLinked?'Facebook linked':'Facebook not linked'} · Page access: {data.connected?'Connected':'Not connected'}</p>
    {!data.configured&&<p className="v4-warning">Facebook needs server setup on this installation. Existing owner/password access still works.</p>}
    <div className="facebook-actions"><form action="/api/auth/facebook/start" method="post"><input type="hidden" name="intent" value="pages"/><button className="btn" type="submit" disabled={!data.configured||busy}>{data.connected?'Reconnect / choose Pages':'Connect Facebook Page'}</button></form>
    {!data.identityLinked&&<form action="/api/auth/facebook/start" method="post"><input type="hidden" name="intent" value="link"/><button className="btn btn-secondary" disabled={!data.configured||busy} type="submit">Link Facebook login only</button></form>}
    {data.connected&&<button className="btn btn-secondary" type="button" disabled={busy} onClick={()=>void disconnect()}>Disconnect Page access</button>}</div>
    <p className="v4-fineprint">Connecting a Page does not assign you to an existing HaloDesk business. Existing business access still requires its HaloDesk owner membership.</p></>}
   {error&&<p className="error-message" role="alert">{error}</p>}
  </section>
  <section className="settings-card"><div className="eyebrow">CHOOSE → ANALYZE → REVIEW</div><h2>Import your Page</h2><p>Select the business Page you intended to connect. Review services, prices, hours, and policies against the source before using them.</p>
   {data?.pages.length?<form className="facebook-import-form" onSubmit={analyze}><label htmlFor="facebook-page">Authorized Facebook Page</label><select id="facebook-page" value={pageId} required disabled={busy} onChange={e=>{setPageId(e.target.value);setConsent(false);}}><option value="">Choose a Page…</option>{data.pages.map(p=><option value={p.id} key={p.id}>{p.name}{p.category?' · '+p.category:''}</option>)}</select>
    <label className="knowledge-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>I may send this Page's profile and recent Page-authored posts to AI for business analysis. I will check dated promotions and missing details.</label><button className="btn" disabled={busy||!pageId||!consent} type="submit">{busy?'Working…':'Analyze selected Page for review'}</button></form>:<p>No authorized Pages loaded. Connect or reconnect Facebook and allow access to a Page you manage.</p>}
   <p className="v4-fineprint">Some Page fields may be unavailable. You can supply your own menu, screenshots, or documents for missing information.</p><Link className="table-link" href="/?upload=1">Upload business files instead ↗</Link>
  </section>
  {data?.reviewedPreview&&!data.reviewedPreview.hasWorkspace&&<section className="settings-card facebook-workspace-card"><div className="eyebrow">AFTER YOUR PRIVATE REVIEW</div><h2>Create your business workspace</h2><p>Your reviewed Page information will be staged in Smart Import. Review and approve it there before publishing it to customers. The trial lasts 14 days with 30 AI conversations total. One trial workspace per owner; no billing is activated.</p>
   <form className="facebook-import-form" onSubmit={createWorkspace}><label htmlFor="facebook-business-name">Business name</label><input id="facebook-business-name" value={name} minLength={2} maxLength={100} required onChange={e=>setName(e.target.value)}/><label htmlFor="facebook-timezone">Business timezone</label><input id="facebook-timezone" value={timezone} required maxLength={80} onChange={e=>setTimezone(e.target.value)} placeholder="Asia/Manila"/>
    <label className="knowledge-consent"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>I confirm this business name and timezone and want to create its workspace. Services and hours will still need approval.</label><button className="btn" type="submit" disabled={busy||!confirmed}>Create workspace &amp; continue review</button></form>
  </section>}
  <p className="v4-fineprint">Already have a HaloDesk business? After reviewing the Page, open that business's AI Setup Copilot and choose “Use reviewed website / file preview”.</p>
 </div>;
}

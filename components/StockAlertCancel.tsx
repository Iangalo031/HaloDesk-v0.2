'use client';
import {useState} from 'react';
export default function StockAlertCancel({token}:{token:string}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
 async function cancel(){setBusy(true);try{const r=await fetch('/api/chat/stock-alert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'cancel',token})}),d=await r.json();if(!r.ok)throw new Error(d.error||'Could not cancel.');setDone(true);setMessage('The request is closed. An email already sent cannot be recalled.');}catch(e){setMessage(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}}
 return <main className="settings-card" style={{maxWidth:560,margin:'60px auto',padding:24}}><h1>Cancel availability alert</h1><p>This closes the request linked to this email. Opening this page alone does not change it.</p><button className="btn" disabled={busy||done||!token} onClick={()=>void cancel()}>Cancel this alert</button><p role="status">{message||(!token?'Invalid link.':'')}</p></main>;
}

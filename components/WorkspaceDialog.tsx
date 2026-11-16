'use client';
import {useEffect,useId,useRef,type ReactNode} from 'react';
import styles from './workspace-settings.module.css';

export default function WorkspaceDialog({title,description,onDismiss,busy=false,children}:{
  title:string;description?:string;onDismiss:()=>void;busy?:boolean;children:ReactNode;
}){
  const dialog=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{
    const element=dialog.current;
    if(!element)return;
    element.showModal();
    return ()=>element.close();
  },[]);
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={id}
    aria-describedby={description?id+'-description':undefined}
    onCancel={event=>{event.preventDefault();if(!busy)onDismiss();}}>
    <header className={styles.dialogHeader}>
      <div><h2 id={id}>{title}</h2>{description&&<p id={id+'-description'}>{description}</p>}</div>
      <button type="button" className={styles.dismiss} aria-label="Close dialog" disabled={busy} onClick={onDismiss}>×</button>
    </header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}

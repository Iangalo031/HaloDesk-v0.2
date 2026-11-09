'use client';
import {useEffect,useId,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import styles from './side-panel.module.css';

export default function SidePanel({open,onClose,title,description,children}:{
  open:boolean;onClose:()=>void;title:string;description?:string;children:ReactNode;
}) {
  const id=useId(),panel=useRef<HTMLElement>(null),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    if(!open)return;
    const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    const backdrop=panel.current?.parentElement;
    const blocked=Array.from(document.body.children).filter(node=>node!==backdrop).map(node=>({node,wasInert:node.hasAttribute('inert')}));
    blocked.forEach(({node})=>node.setAttribute('inert',''));
    document.body.style.overflow='hidden';
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    function keyboard(event:KeyboardEvent){
      if(event.key==='Escape'){event.preventDefault();close.current();return;}
      if(event.key!=='Tab')return;
      const items=Array.from(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,[tabindex="0"]')??[])
        .filter(node=>!node.closest('[hidden]')&&!Array.from(panel.current?.querySelectorAll('details:not([open])')??[])
          .some(details=>details.contains(node)&&!details.querySelector('summary')?.contains(node)));
      const first=items[0],last=items.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }
    document.addEventListener('keydown',keyboard);
    return ()=>{
      document.body.style.overflow=overflow;
      blocked.forEach(({node,wasInert})=>{if(!wasInert)node.removeAttribute('inert');});
      document.removeEventListener('keydown',keyboard);
      if(previous?.isConnected)previous.focus();
      else document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    };
  },[open]);
  if(!open||typeof document==='undefined')return null;
  return createPortal(<div className={styles.backdrop} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section ref={panel} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby={id} aria-describedby={description?id+'-description':undefined}>
      <header className={styles.header}>
        <div><span className={styles.eyebrow}>HALODESK</span><h2 id={id}>{title}</h2>{description&&<p id={id+'-description'}>{description}</p>}</div>
        <button className={styles.close} type="button" onClick={onClose} aria-label={'Close '+title}>×</button>
      </header>
      <div className={styles.content}>{children}</div>
    </section>
  </div>,document.body);
}

'use client';
import {useState,type ReactNode} from 'react';
import Link from 'next/link';
import OwnerControls from './OwnerControls';
import WorkspaceDialog from './WorkspaceDialog';
import styles from './workspace-settings.module.css';

export default function OwnerAccountSettings({canChangePassword,googleAction}:{canChangePassword:boolean;googleAction?:ReactNode}){
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="btn btn-secondary" aria-haspopup="dialog" onClick={()=>setOpen(true)}>Account settings</button>
    {open&&<WorkspaceDialog title="Account settings" onDismiss={()=>setOpen(false)}>
      <div className={styles.accountActions}>
        <Link className="btn btn-secondary" href="/owner/facebook">Facebook sign-in &amp; Pages</Link>
        {googleAction}
        {canChangePassword&&<Link className="btn btn-secondary" href="/owner/change-password">Change password</Link>}
        <OwnerControls/>
      </div>
    </WorkspaceDialog>}
  </>;
}

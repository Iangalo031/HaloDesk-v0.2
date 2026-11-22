'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import BusinessSettings,{type BusinessServiceSettings,type BusinessSettingsInitial,type BusinessSettingsSection} from './BusinessSettings';
import OwnerNotificationSettings from './OwnerNotificationSettings';
import WorkspaceBrainActions from './WorkspaceBrainActions';
import WorkspaceDialog from './WorkspaceDialog';
import AIUsageSettings from './AIUsageSettings';
import type {ImportDraft} from '@/lib/import-draft';
import type {BookingCalendarStatus} from '@/lib/booking';
import styles from './workspace-settings.module.css';

const settings={
  profile:{title:'Business profile',description:'Name, category, and public description.',anchor:'profile'},
  hours:{title:'Business hours',description:'Opening times, workdays, and time zone.',anchor:'hours'},
  receptionist:{title:'AI receptionist',description:'Review the preset and set instructions for replies.',anchor:'receptionist-instructions'},
  services:{title:'Booking setup',description:'Choose which services customers can book.',anchor:'services'},
  notifications:{title:'Owner notifications',description:'Choose which workspace events email you.',anchor:'notifications'},
  usage:{title:'AI usage & limits',description:'See what you’ve used and control daily and monthly AI requests.',anchor:'usage'},
};
type Section=BusinessSettingsSection|'notifications'|'usage';
const businessSections:Section[]=['profile','hours','receptionist','services'];

export default function WorkspaceSettings({initial,services,websiteServices,preferredService,bookingCalendar}:{
  initial:BusinessSettingsInitial;services:BusinessServiceSettings[];
  websiteServices:ImportDraft['services'];preferredService?:string;bookingCalendar?:BookingCalendarStatus;
}){
  const [section,setSection]=useState<Section|null>(null),[savingUsage,setSavingUsage]=useState(false);
  useEffect(()=>{
    const sync=()=>{
      const current=window.location.hash.slice(1);
      setSection((Object.keys(settings) as Section[]).find(key=>settings[key].anchor===current)??null);
    };
    const timer=window.setTimeout(sync,0);
    window.addEventListener('hashchange',sync);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('hashchange',sync);};
  },[]);
  function select(key:Section|null){
    setSection(key);
    window.history.replaceState(window.history.state,'',key?'#'+settings[key].anchor:window.location.pathname+window.location.search);
  }
  function settingButton(key:Section){
    const item=settings[key];
    return <button type="button" key={key} className={styles.settingRow} aria-haspopup="dialog" onClick={()=>select(key)}>
      <span><strong>{item.title}</strong><small>{item.description}</small></span><span className={styles.chevron} aria-hidden="true">›</span>
    </button>;
  }
  return <div className={styles.groups}>
    <section className={styles.group}><h2>Business and receptionist</h2>{businessSections.map(settingButton)}</section>
    <section className={styles.group}><h2>Team and notifications</h2>
      {settingButton('notifications')}
      <Link className={styles.settingRow} href={'/owner/'+initial.slug+'/staff'}>
        <span><strong>Staff</strong><small>Manage your team and booking schedules.</small></span><span className={styles.chevron} aria-hidden="true">›</span>
      </Link>
      <Link className={styles.settingRow} href="/owner">
        <span><strong>My businesses</strong><small>Switch workspaces or manage your account.</small></span><span className={styles.chevron} aria-hidden="true">›</span>
      </Link>
    </section>
    <section className={styles.group}><h2>Workspace</h2>
      {settingButton('usage')}
      <WorkspaceBrainActions slug={initial.slug} revision={initial.revision??0} action="replace-business" businessName={initial.name} row/>
    </section>
    {section&&<WorkspaceDialog key={section} title={settings[section].title} busy={savingUsage} onDismiss={()=>select(null)}>
      {section==='usage'?<AIUsageSettings slug={initial.slug} onBusyChange={setSavingUsage}/>:section==='notifications'?<OwnerNotificationSettings slug={initial.slug} inDialog/>:
        <BusinessSettings apiBase="/api/owner" initial={initial} initialServices={services} section={section}
          websiteServices={websiteServices} preferredService={preferredService} bookingCalendar={bookingCalendar}/>}
    </WorkspaceDialog>}
  </div>;
}

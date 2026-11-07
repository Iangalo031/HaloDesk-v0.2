import type {ReactNode} from 'react';
import Link from 'next/link';
import styles from './owner-workspace.module.css';

const tabs = [
  {id:'today', label:'Today', short:'Today', icon:'⌂', path:''},
  {id:'inbox', label:'Inbox', short:'Inbox', icon:'◌', path:'/conversations'},
  {id:'calendar', label:'Calendar', short:'Calendar', icon:'▦', path:'/bookings'},
  {id:'brain', label:'Business Brain', short:'Brain', icon:'✧', path:'/brain'},
  {id:'channels', label:'Channels', short:'Channels', icon:'↔', path:'/channels'},
  {id:'alerts', label:'Stock alerts', short:'Alerts', icon:'♧', path:'/stock-alerts'},
  {id:'settings', label:'Settings', short:'Settings', icon:'⚙', path:'/settings'},
] as const;

type Props = {
  business: {slug:string;name:string};
  ownerName: string;
  section: typeof tabs[number]['id'];
  title: string;
  description: string;
  children: ReactNode;
};

export default function OwnerWorkspace({business,ownerName,section,title,description,children}:Props){
  const base='/owner/'+business.slug;
  const initials=ownerName.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase()||'O';
  function navigation(mobile:boolean){
    return tabs.map(tab=><Link key={tab.id} href={base+tab.path} aria-current={section===tab.id?'page':undefined}>
      <span aria-hidden="true">{tab.icon}</span>{mobile?tab.short:tab.label}
    </Link>);
  }
  return <div className={styles.workspace}>
    <aside className={styles.sidebar}>
      <Link href="/owner" className={styles.brand}><span className={styles.brandMark} aria-hidden="true">✳</span><span><strong>HaloDesk</strong><small>BUSINESS COPILOT</small></span></Link>
      <nav className={styles.navigation} aria-label="Workspace">{navigation(false)}</nav>
      <div className={styles.switcher}><Link href="/owner">← My businesses</Link></div>
    </aside>
    <div className={styles.body}>
      <header className={styles.top}>
        <Link href="/owner" className={styles.business} title="Switch business"><span aria-hidden="true">◈</span> {business.name} <span aria-hidden="true">▾</span></Link>
        <div className={styles.actions}>
          <Link href={`/b/${business.slug}`} target="_blank" rel="noopener" className={styles.testLink}>Test chatbot ↗</Link>
          <span className={styles.avatar} title={ownerName} aria-label={ownerName}>{initials}</span>
        </div>
      </header>
      <main className={styles.content}>
        <header className={styles.heading}><h1>{title}</h1><p>{description}</p></header>
        {children}
      </main>
    </div>
    <nav className={styles.mobile} aria-label="Workspace mobile">{navigation(true)}</nav>
  </div>;
}

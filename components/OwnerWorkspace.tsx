import type {ReactNode} from 'react';
import Link from 'next/link';
import styles from './owner-workspace.module.css';
import WorkspaceGuide from './WorkspaceGuide';

function NavIcon({name}:{name:string}) {
  const paths:Record<string,string>={today:'m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
    inbox:'M4 4h16v12H15l-3 4-3-4H4Z M8 8h8 M8 11h5',calendar:'M4 5h16v16H4Z M8 3v4 M16 3v4 M4 10h16',
    brain:'M8 4a4 4 0 0 0-4 4v2a4 4 0 0 0 0 7v1a3 3 0 0 0 8 2V5a3 3 0 0 0-4-1 M16 4a4 4 0 0 1 4 4v2a4 4 0 0 1 0 7v1a3 3 0 0 1-8 2 M7 10h2 M15 10h2 M6 16h3 M15 16h3',
    channels:'M10 8 8 6a4 4 0 0 0-6 6l4 4a4 4 0 0 0 6 0 M14 16l2 2a4 4 0 0 0 6-6l-4-4a4 4 0 0 0-6 0 M8 12h8',
    alerts:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Z M10 21h4',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6 7 7 M17 17l1.4 1.4 M5.6 18.4 7 17 M17 7l1.4-1.4'};
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]??'M5 12h14'}/></svg>;
}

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
    return (mobile?tabs.filter(tab=>['today','inbox','brain','channels'].includes(tab.id)):tabs).map(tab=><Link key={tab.id} href={base+tab.path} aria-current={section===tab.id?'page':undefined}>
      <NavIcon name={tab.id}/>{mobile?tab.short:tab.label}
    </Link>);
  }
  return <div className={styles.workspace}>
    <aside className={styles.sidebar}>
      <Link href="/owner" className={styles.brand}><span className={styles.brandMark} aria-hidden="true">✳</span><span><strong>HaloDesk</strong><small>YOUR AI WORKSPACE</small></span></Link>
      <nav className={styles.navigation} aria-label="Workspace">{navigation(false)}</nav>
      <div className={styles.switcher}><Link href="/owner">← My businesses</Link></div>
    </aside>
    <div className={styles.body}>
      <header className={styles.top}>
        <Link href="/owner" className={styles.business} title="Switch business"><span aria-hidden="true">◈</span> {business.name} <span aria-hidden="true">▾</span></Link>
        <div className={styles.actions}>
          <WorkspaceGuide slug={business.slug} section={section}/>
          <Link href={`/b/${business.slug}`} target="_blank" rel="noopener" className={styles.testLink}>Test chatbot ↗</Link>
          <span className={styles.avatar} title={ownerName} aria-label={ownerName}>{initials}</span>
        </div>
      </header>
      <main className={styles.content}>
        <header className={styles.heading}><h1>{title}</h1><p>{description}</p></header>
        {children}
      </main>
    </div>
    <nav className={styles.mobile} aria-label="Workspace mobile">{navigation(true)}
      <details className={styles.mobileMore}><summary aria-label="More workspace pages"><span aria-hidden="true">•••</span>More</summary>
        <div>{tabs.filter(tab=>['calendar','alerts','settings'].includes(tab.id)).map(tab=><Link key={tab.id} href={base+tab.path} aria-current={section===tab.id?'page':undefined}><NavIcon name={tab.id}/>{tab.label}</Link>)}</div>
      </details>
    </nav>
  </div>;
}

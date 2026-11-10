'use client';
import {lazy,Suspense,useState,type CSSProperties} from 'react';
import BrainKnowledgeLights from './BrainKnowledgeLights';
import {showcaseBrainArt} from './showcase-brain-art';
import styles from './landing-cleanup.module.css';

const Walkthrough=lazy(()=>import('./BusinessBrainShowcase'));
const benefits=[
  {title:'Keep business details up to date.',description:'Refresh information from connected sources.',label:'Business Data Sync',color:'#55b6d0'},
  {title:'Reuse answers your team approves.',description:'Turn helpful staff replies into reviewed knowledge.',label:'Team answers',color:'#b786cf'},
  {title:'Fill the gaps customers ask about.',description:'Review missing details and strengthen future answers.',label:'Continuous improvement',color:'#79b89e'},
] as const;

export default function BusinessBrainOverview(){
  const [selected,setSelected]=useState(0),[expanded,setExpanded]=useState(false);
  return <section id="businessBrainOverview" className={styles.brain} aria-labelledby="brainOverviewTitle">
    <div className="landing-content">
    <header className={styles.brainHeader}><span className={styles.eyebrow}>THE HALODESK BUSINESS BRAIN</span><h2 id="brainOverviewTitle">A Business Brain.<br/><span>Built to keep up.</span></h2><p>Your information, connected. Your team, in control.</p></header>
    <div className={styles.brainGrid}>
      <div className={styles.brainFigure}><div className={styles.brainVisual}><img src={showcaseBrainArt.src} width={showcaseBrainArt.width} height={showcaseBrainArt.height} alt="HaloDesk’s connected neural brain" loading="lazy" decoding="async"/><BrainKnowledgeLights active={selected} beat={2}/></div><p className={styles.brainCaption}><i style={{background:benefits[selected].color}}/>{benefits[selected].label}</p></div>
      <div className={styles.brainBenefits} role="group" aria-label="Explore Business Brain benefits">{benefits.map((item,index)=><button key={item.label} type="button" aria-pressed={selected===index} onClick={()=>setSelected(index)} style={{'--benefit-color':item.color} as CSSProperties}><span className={styles.benefitIndex}>0{index+1}</span><span><strong>{item.title}</strong><small>{item.description}</small></span><i aria-hidden="true"/></button>)}
        <button className={styles.walkthroughButton} type="button" aria-expanded={expanded} aria-controls="brainWalkthrough" onClick={()=>setExpanded(!expanded)}>{expanded?'Close the walkthrough':'Watch how it works'} <span aria-hidden="true">{expanded?'−':<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.arrow}><path d="M3 13 13 3M4 3h9v9"/></svg>}</span></button>
      </div>
    </div>
    <p className={styles.brainReview}>You choose what gets published. Staff-answer learning is optional.</p>
    </div>
    <div id="brainWalkthrough" className={styles.walkthrough}>{expanded&&<Suspense fallback={<p role="status">Loading the walkthrough…</p>}><Walkthrough compact/></Suspense>}</div>
  </section>;
}

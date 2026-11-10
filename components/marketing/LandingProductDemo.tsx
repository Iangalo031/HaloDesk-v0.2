'use client';
import {useState,type ReactNode} from 'react';
import styles from './landing-cleanup.module.css';

const examples=[
  {label:'Prices',question:'How much is a haircut?',answer:'A haircut starts at $25. What kind of style do you have in mind?',source:'Service price list'},
  {label:'Opening hours',question:'What are your opening hours?',answer:'We’re open daily, from 10 AM to 8 PM. How can I help you plan your visit?',source:'Business hours'},
  {label:'Human help',question:'Can I talk to someone from your team?',answer:'Yes—our team can help with requests that need a personal response.',source:'Human takeover workflow'},
] as const;

export default function LandingProductDemo({tour}:{tour:ReactNode}){
  const [selected,setSelected]=useState(0),example=examples[selected];
  return <section id="productDemo" className={styles.product} aria-labelledby="productDemoTitle">
    <div className="landing-content">
    <div className={styles.productGrid}>
      <div className={styles.productCopy}><span className={styles.eyebrow}>SEE THE EXPERIENCE</span>
        <h2 id="productDemoTitle">Helpful answers.<br/><span>Your team in control.</span></h2>
        <p>Let customers ask. Give your team a clear place to step in.</p>
        <a className={styles.textLink} href="#urlCard">Try it with your website <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.arrow}><path d="M3 13 13 3M4 3h9v9"/></svg></a>
      </div>
      <div className={styles.sample}>
        <div className={styles.sampleHeader}><span className={styles.sampleAvatar}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M5 19L19 5"/></svg></span><div><strong>HaloDesk AI</strong><small>Scripted sample · Fictional salon</small></div><span className={styles.online} aria-hidden="true"/></div>
        <div role="group" aria-label="Choose a sample question" className={styles.sampleTopics}>{examples.map((item,index)=><button key={item.label} type="button" aria-pressed={selected===index} onClick={()=>setSelected(index)}>{item.label}</button>)}</div>
        <div className={styles.sampleConversation} aria-live="polite" aria-atomic="true"><p className={styles.customer}>{example.question}</p><div className={styles.answer}><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M5 19L19 5"/></svg></span><p>{example.answer}</p></div><small className={styles.sampleSource}>{example.source}</small></div>
        <p className={styles.sampleNote}>Use your website for a real AI preview.</p>
      </div>
    </div>
    <details className={styles.productTour}><summary>Explore setup, human takeover and summaries <span aria-hidden="true">+</span></summary>{tour}</details>
    </div>
  </section>;
}

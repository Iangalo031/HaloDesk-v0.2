'use client';
import BusinessBrainShowcase from './BusinessBrainShowcase';
import styles from './landing-design-review.module.css';

/** A focused feature preview. The rejected A/B/C story chooser is retired. */
export default function LandingDesignReview({standalone=false}:{standalone?:boolean}){
  const landing=standalone?'https://halodesk-ai.com/':'/';
  return <main className={styles.review}><header className={styles.bar}><a className={styles.brand} href={landing}><span aria-hidden="true">✳</span>HaloDesk <small>BUSINESS BRAIN</small></a><span>Interactive feature preview</span></header>
    <BusinessBrainShowcase compact ctaHref={landing+'#urlCard'}/>
    <footer className={styles.footer}><strong>Your original hero and story stay.</strong><p>This preview focuses on Business Data Sync, verified staff answers from chats, and a reviewed improvement cycle. The examples use sample data. The brain animates first. Scroll to switch features; each source flow, conversation and knowledge cycle plays automatically, one at a time. Scroll back to replay a previous feature.</p><a href={landing}>Visit HaloDesk ↗</a></footer>
  </main>;
}

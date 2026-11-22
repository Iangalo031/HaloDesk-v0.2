import Link from 'next/link';
import type {BrainSummary} from '@/lib/business-brain';
import type {BookingCalendarStatus} from '@/lib/booking';
import styles from './setup-checklist.module.css';

export default function SetupChecklist({slug,summary,calendar,aiPaused=false}:{slug:string;summary:BrainSummary;calendar?:BookingCalendarStatus;aiPaused?:boolean}){
 const base='/owner/'+slug,hasInfo=summary.products+summary.services+summary.answers+summary.pages>0;
 const needsReview=summary.pending>0,bookingReady=calendar?.hours&&calendar.service&&calendar.staff;
 const next=aiPaused?{title:'Review your AI usage limits',text:'Your request limit has been reached. Review usage before testing or starting a new AI task.',label:'Review usage limits',href:base+'/settings#usage'}
   :needsReview?{title:'Review the information we found',text:'Your draft is waiting for approval. Check the details before your AI uses them.',label:'Review business information',href:base+'/brain#sources'}
   :!hasInfo?{title:'Let’s teach your AI about your business',text:'Add your website or a file. We’ll prepare the information for you to review.',label:'Add business information',href:base+'/brain#sources'}
   :{title:'Try a question your customer would ask',text:'Check services, prices, photos and contact details. Correct anything missing in Business Brain.',label:'Test your chatbot',href:'/b/'+slug};
 return <section className={styles.setup} aria-label="Business setup checklist">
  <div className={styles.next}><div><span className={styles.eyebrow}>YOUR NEXT STEP</span><h2>{next.title}</h2><p>{next.text}</p></div>
   <Link className="btn" href={next.href} {...(next.href.startsWith('/b/')?{target:'_blank',rel:'noopener noreferrer'}:{})}>{next.label}</Link></div>
  <details open={!hasInfo||needsReview}><summary>Setup guide <span>{hasInfo?'Review your setup':'Start here'}</span></summary>
   <ol className={styles.steps}>
    <li><span className={styles.number} aria-hidden="true">1</span><div><strong>Add and review business information</strong><p>{needsReview?'A draft needs your review.':hasInfo?'Your saved information is available to the AI.':'Use your business website, a catalog, documents or photos.'}</p><Link href={base+'/brain#sources'}>{needsReview?'Review draft':'Open Business Brain'}</Link></div><small>{needsReview?'Needs review':hasInfo?'Information saved':'To do'}</small></li>
    <li><span className={styles.number} aria-hidden="true">2</span><div><strong>Check the answers yourself</strong><p>Try “What do you offer?”, “Can I see photos?” and a question about your hours. Test again after changing information.</p><Link href={'/b/'+slug} target="_blank" rel="noopener noreferrer">Open test chat</Link></div><small>Owner check</small></li>
    <li><span className={styles.number} aria-hidden="true">3</span><div><strong>Choose where customers can chat</strong><p>A connected account still needs AI replies enabled. Test one real incoming message before inviting customers.</p><Link href={base+'/channels'}>Review connections</Link></div><small>{summary.channels?'Connection added':'When ready'}</small></li>
   </ol>
   <div className={styles.optional}><div><strong>Accept appointments?</strong><p>{bookingReady?'Your calendar is set up. Check a sample booking before offering appointments.':'Booking setup is optional. If customers book your time, review services and availability once.'}</p><Link href={base+'/settings#services'}>Review booking setup</Link></div><div><strong>Control AI usage</strong><p>Check requests used and choose daily and monthly limits.</p><Link href={base+'/settings#usage'}>Manage usage limits</Link></div></div>
  </details>
 </section>;
}

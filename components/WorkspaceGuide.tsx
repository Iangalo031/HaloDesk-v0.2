'use client';
import {useState} from 'react';
import SidePanel from './SidePanel';
import styles from './workspace-guide.module.css';

export default function WorkspaceGuide({slug,section}:{slug:string;section:string}) {
  const [open,setOpen]=useState(false),base='/owner/'+slug;
  const tips:Record<string,{title:string;text:string;href:string;label:string}>= {
    today:{title:'Start with your next step',text:'Use the setup guide on Today. Add information, review the answers, then connect a customer channel when you are ready. Booking setup is optional.',href:base,label:'Open your setup guide'},
    brain:{title:'Give your AI useful business information',text:'Start with a website or file. Review the draft, publish it, then test a few customer questions. Saved answers handle details your source does not include.',href:base+'/brain#sources',label:'Add or refresh a source'},
    inbox:{title:'Review the AI’s answers',text:'Open a transcript to see what the AI told a customer, make a summary or save a follow-up.',href:base+'/conversations',label:'Open AI Chats'},
    live:{title:'Receive Live Chat requests',text:'Go available to accept a request. HaloDesk brings the existing conversation into Live Chat for the assigned agent.',href:base+'/live-chat',label:'Open Live Chat'},
    channels:{title:'Connect when your answers are ready',text:'Test the web chatbot first, then choose a supported channel. Each account must grant the required permissions before HaloDesk can use it.',href:base+'/channels',label:'Review channel connections'},
    settings:{title:'Keep control of your AI usage',text:'Choose daily and monthly request limits. See your remaining allowance and when it resets. These limits apply across your workspace’s AI tasks.',href:base+'/settings#usage',label:'Review AI usage & limits'},
    calendar:{title:'Set your availability once',text:'Booking setup brings together your services, appointment length and working hours. Customers can then choose a real available time and confirm the booking.',href:base+'/settings#services',label:'Review booking setup'},
    'follow-ups':{title:'Keep track of what needs a reply',text:'Save an action from a conversation so your team knows what to do next. A follow-up is a staff task; it does not automatically message a customer.',href:base+'/follow-ups',label:'Review follow-ups'},
    alerts:{title:'Notify customers about stock',text:'Customers must request an alert first. Review the exact product and option before confirming stock. Messaging availability depends on the customer’s channel.',href:base+'/stock-alerts',label:'Review stock alerts'},
  };
  const tip=tips[section]??tips.brain;
  return <>
    <button className={styles.guideButton} type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog"><span aria-hidden="true">?</span> Guide</button>
    <SidePanel open={open} onClose={()=>setOpen(false)} title="Make HaloDesk work for you" description="A short guide. You stay in control of what your AI can use.">
      <div className={styles.context}><h3>{tip.title}</h3><p>{tip.text}</p><a href={tip.href} onClick={()=>setOpen(false)}>{tip.label} →</a></div>
      <h3 className={styles.heading}>From first setup to first customer</h3>
      <ol className={styles.steps}>
        <li><strong>Add your business information</strong><p>Use a public website, catalog CSV, document or photos.</p><a href={base+'/brain#sources'} onClick={()=>setOpen(false)}>Open sources →</a></li>
        <li><strong>Review before your AI uses it</strong><p>Correct the draft, then use Publish to approve it for your AI. Enabled channels can use these saved details. Missing facts can stay unknown.</p><a href={base+'/brain#sources'} onClick={()=>setOpen(false)}>Review your imports</a></li>
        <li><strong>Test a real customer question</strong><p>Try products, services, prices and contact details. Check that each photo belongs to its item.</p><a href={'/b/'+slug} target="_blank" rel="noopener noreferrer">Test your chatbot ↗</a></li>
        <li><strong>Connect a customer channel</strong><p>Choose where customers can reach your receptionist.</p><a href={base+'/channels'} onClick={()=>setOpen(false)}>Connect a channel →</a></li>
      </ol>
      <div className={styles.note}><strong>Missing an answer?</strong><p>Add a verified answer in Business Brain → Saved answers. You can also review optional staff suggestions in Improve answers.</p><a href={base+'/brain#answers'} onClick={()=>setOpen(false)}>Add a customer answer →</a></div>
    </SidePanel>
  </>;
}

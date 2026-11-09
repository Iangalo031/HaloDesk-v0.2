'use client';

import {useCallback,useEffect,useId,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import {showcaseBrainArt,showcaseNeuronRoutes} from './showcase-brain-art';
import {SyncDataScene,KnowledgeCycleScene} from './BrainVisualStories';
import BrainKnowledgeLights,{brainKnowledgeZones} from './BrainKnowledgeLights';
import {useBrainChapters} from './use-brain-chapters';
import {useBrainScene} from './use-brain-scene';
import styles from './business-brain-showcase.module.css';

const features=[
  {name:'Business Data Sync',short:'Sync your data',description:'Connect your sources. Refresh on your schedule.',beats:['A detail changes on your website.','HaloDesk reads the updated source.','Review the new business detail.','Refreshed knowledge, ready for the next chat.']},
  {name:'Adopt answers from chats',short:'Adopt staff answers',description:'A helpful staff answer becomes reviewed business knowledge.',beats:['A customer asks your team a question.','A human staff member shares the answer.','You review the answer before adopting it.','The verified answer can help future customers.']},
  {name:'Continuous improvement',short:'Keep improving',description:'Close a knowledge gap. Strengthen the next answer.',beats:['Notice a missing detail in a conversation.','Add the verified information.','Review and publish your correction.','The next reply has better business context.']},
] as const;
type IconName='sync'|'chat'|'improve'|'check'|'source'|'shirt'|'arrow'|'play'|'pause'|'review';
function Icon({name}:{name:IconName}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name==='sync'?<><path d="M19 8A7 7 0 0 0 7 5L4 8m0-5v5h5M5 16a7 7 0 0 0 12 3l3-3m0 5v-5h-5"/></>:name==='chat'?<><path d="M4 4h16v12h-7l-5 4v-4H4Z M8 8h8 M8 12h5"/></>:name==='improve'?<><path d="M5 18v-7m7 7V6m7 12v-5M3 21h18M4 6l7-3 7 5 3-2"/></>:name==='check'?<path d="m5 12 4 4L19 6"/>:name==='source'?<><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 6.5h.01m3 0h.01M7 13h10m-10 3h6"/></>:name==='shirt'?<path d="m8 4-6 4 3 4 2-1v10h10V11l2 1 3-4-6-4c0 4-8 4-8 0Z"/>:name==='arrow'?<path d="M4 12h15m-6-6 6 6-6 6"/>:name==='play'?<path d="m8 5 11 7-11 7Z"/>:name==='pause'?<><path d="M8 5v14M16 5v14"/></>:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 9h6m-6 4h3m-3 4 2 2 5-5"/></>}
  </svg>;
}
function HiDefNeuralBrain({active,highlighted,beat,onReady}:{active:number;highlighted:number|null;beat:number;onReady:()=>void}){
  const image=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const node=image.current;if(!node)return;
    let disposed=false,pending=false;
    const ready=()=>{if(pending)return;pending=true;const finish=()=>{if(!disposed)onReady();};if(typeof node.decode==='function')void node.decode().then(finish,finish);else finish();};
    node.addEventListener('load',ready);node.addEventListener('error',ready);if(node.complete)ready();
    return()=>{disposed=true;node.removeEventListener('load',ready);node.removeEventListener('error',ready);};
  },[onReady]);
  return <>
    <img ref={image} data-brain-art src={showcaseBrainArt.src} width={showcaseBrainArt.width} height={showcaseBrainArt.height} className={styles.brainArtwork} alt="HaloDesk neural brain with luminous connected pathways" loading="lazy" decoding="async"/>
    <BrainKnowledgeLights active={highlighted} beat={beat}/>
    <svg className={styles.neuronMap} viewBox={`0 0 ${showcaseBrainArt.width} ${showcaseBrainArt.height}`} aria-hidden="true" focusable="false">
      {showcaseNeuronRoutes[active].map(([x,y],index)=><circle key={index} cx={x} cy={y} r="5" className={styles.neuronSignal} style={{animationDelay:`${index*.10}s`}}/>)}
    </svg>
  </>;
}
function Badge({text,review=false}:{text:string;review?:boolean}){return <span className={styles.badge} data-review={review}><Icon name={review?'review':'check'}/>{text}</span>;}
function AdoptExample({beat}:{beat:number}){
  return <div className={styles.demo}><div className={styles.conversationTop}><span className={styles.onlineDot}/><strong>A conversation with your team</strong><small>Example</small></div>
    <div className={styles.chatScene}><div className={styles.customerBubble}><small>Customer</small><p>What styles do you create?</p></div>
      {beat>=1?<div className={styles.staffBubble}><small>Human staff reply</small><p>We create natural, glamour and creative looks.</p></div>:<div className={styles.waiting}><span/><span/><span/><small>Your team is replying</small></div>}
    </div>
    <div className={styles.beatCanvas} key={beat}>
      {beat===0?<p className={styles.graphicCaption}>Start with the knowledge of your team.</p>:
       beat===1?<div className={styles.changedDetail}><span className={styles.smallIcon}><Icon name="chat"/></span><div><strong>A reusable answer is suggested.</strong><p>Human reply kept as supporting context.</p></div></div>:
       beat===2?<div className={styles.reviewTile}><div><span className={styles.smallIcon}><Icon name="review"/></span><strong>Owner review</strong><Badge text="Check first" review/></div><p>Is this accurate and useful for future customers?</p><span className={styles.reviewHint}><Icon name="check"/>Review is the default.</span></div>:
       <><Badge text="Verified answer adopted"/><div className={styles.savedAnswer}><span className={styles.smallIcon}><Icon name="chat"/></span><div><strong>Saved to business knowledge</strong><p>A helpful answer, ready for reuse.</p></div></div></>}
    </div>
  </div>;
}
export default function BusinessBrainShowcase({compact=false,ctaHref='#urlCard'}:{compact?:boolean;ctaHref?:string}){
  const [cadence,setCadence]=useState('daily'),[artReady,setArtReady]=useState(false);
  const markArtReady=useCallback(()=>setArtReady(true),[]);
  const runway=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null),id=useId();
  const {chapter,mode,quiet,visible,goTo}=useBrainChapters(runway,stage);
  const clip=useBrainScene(chapter,visible,artReady,quiet);
  const detail=chapter>0,index=Math.max(0,chapter-1),feature=features[index],zone=brainKnowledgeZones[index];
  function keyboard(event:KeyboardEvent<HTMLButtonElement>,current:number){const target=event.key==='ArrowRight'?(current+1)%3:event.key==='ArrowLeft'?(current+2)%3:event.key==='Home'?0:event.key==='End'?2:null;if(target===null)return;event.preventDefault();goTo(target+1);document.getElementById(id+'-feature-'+target)?.focus();}
  return <section id="businessBrain" className={styles.section+(compact?' '+styles.compact:'')} aria-labelledby={id+'-title'} data-view={detail?'feature':'intro'} data-chapter={chapter} data-mode={mode} data-quiet={quiet} data-art-ready={artReady} data-moving={clip.ambient} data-active-knowledge={detail?zone.id:undefined} style={{'--zone-light':zone.light,'--zone-ink':zone.ink} as CSSProperties} data-transferring={detail&&clip.beat===3} data-clip-status={quiet?'static':clip.done?'complete':clip.running?'playing':'paused'}>
    <header className={styles.heading}><span className={styles.eyebrow}><i/> THE HALODESK BUSINESS BRAIN</span><h2 id={id+'-title'}>A Business Brain.<br/><span>Built to keep up.</span></h2><p>Fresh sources. Knowledge from your team.<br/>Better answers through reviewed updates.</p></header>
    <div className={styles.runway} ref={runway} data-brain-runway>
    <div className={styles.stage} ref={stage} data-brain-stage>
      <div className={styles.stageTop}><span><i/>{mode==='scroll'?'SCROLL FOR THE NEXT SCENE':'EXPLORE AT YOUR PACE'}</span><div className={styles.topControls}>{!quiet&&<><button type="button" className={styles.motionToggle} disabled={!artReady} aria-pressed={clip.paused} onClick={clip.togglePause}><Icon name={clip.paused?'play':'pause'}/>{clip.paused?'Resume':'Pause'}</button><button type="button" className={styles.replay} disabled={!artReady} aria-label="Replay current scene" title="Replay current scene" onClick={clip.replay}><Icon name="sync"/></button></>}<a className={styles.skip} href="#businessBrain-end">Skip <Icon name="arrow"/></a></div></div>
      <div className={styles.chapters} data-revealed={detail} role="tablist" aria-label="Explore Business Brain features">{features.map((item,i)=><button key={item.name} id={id+'-feature-'+i} role="tab" type="button" aria-selected={detail&&index===i} aria-controls={detail&&index===i?id+'-panel-'+i:undefined} tabIndex={index===i?0:-1} onClick={()=>goTo(i+1)} onKeyDown={event=>keyboard(event,i)} data-done={i<index}><span className={styles.chapterNumber}>{i<index?<Icon name="check"/>:'0'+(i+1)}</span><span><small>{['FRESH SOURCES','TEAM KNOWLEDGE','BETTER CONTEXT'][i]}</small><strong>{item.short}</strong></span><span className={styles.chapterTrack} aria-hidden="true"><i style={{width:i<index?'100%':i===index&&detail?`${(clip.beat+1)*25}%`:'0%'}}/></span></button>)}</div>
      <div className={styles.sceneLens} data-dolly-lens>
      <div className={styles.aura} aria-hidden="true"/>

      <div className={styles.brainField}><div className={styles.brainCamera}><div className={styles.brainFloat}><HiDefNeuralBrain active={index} highlighted={detail?index:null} beat={clip.beat} onReady={markArtReady}/></div></div><div className={styles.brainShadow} aria-hidden="true"/><div className={styles.brainCaption}><span aria-hidden="true">✳</span><strong>Business Brain</strong><small>{detail?<span className={styles.zoneLegend}><i/>{zone.label}</span>:'One connected business memory.'}</small></div>
        <div className={styles.brainNote} key={chapter}>{!detail?<p>Your knowledge.<br/><strong>Connected, one step at a time.</strong></p>:<p>{['Keep your sources fresh.','Let verified team knowledge help.','Improve the knowledge.'][index]}<br/><strong>{['Stay in control of the updates.','Keep review in your hands.','Keep the conversation natural.'][index]}</strong></p>}</div>
      </div>
      {detail&&<article key={chapter+'-'+clip.run} className={styles.feature} data-treatment={index===0?'source':index===1?'conversation':'cycle'} id={id+'-panel-'+index} role="tabpanel" aria-labelledby={id+'-feature-'+index}>
        <header className={styles.featureHeader}><span className={styles.featureIcon}><Icon name={(['sync','chat','improve']as const)[index]}/></span><div><small>0{index+1} / {['CONNECTED SOURCES','TEAM KNOWLEDGE','REVIEWED IMPROVEMENT'][index]}</small><h3>{feature.name}</h3></div></header><p className={styles.featureDescription}>{feature.description}</p>
        {index===0?<SyncDataScene beat={clip.beat} running={clip.running} cadence={cadence} onCadence={setCadence}/>:index===1?<div className={styles.chatCanvas} data-visual="conversation"><AdoptExample beat={clip.beat}/></div>:<KnowledgeCycleScene beat={clip.beat} running={clip.running}/>}
        <div className={styles.beatProgress} role="progressbar" aria-label={feature.name+' example progress'} aria-valuemin={0} aria-valuemax={3} aria-valuenow={clip.beat} aria-valuetext={feature.beats[clip.beat]}>{[0,1,2,3].map(beat=><span key={beat} data-done={beat<=clip.beat}/>)}</div>
        <div className={styles.narration} key={clip.beat} aria-live={clip.running?'off':'polite'}><span>0{clip.beat+1}</span><p>{feature.beats[clip.beat]}</p></div>
        <div className={styles.stepControls}><button className={styles.previous} type="button" onClick={()=>goTo(chapter-1)}><Icon name="arrow"/>Previous scene</button>{chapter<3?<button className={styles.next} type="button" onClick={()=>goTo(chapter+1)}>Next scene<Icon name="arrow"/></button>:<a className={styles.next} href="#businessBrain-end">Continue<Icon name="arrow"/></a>}</div>
      </article>}
      {!detail&&<div className={styles.introPrompt}><span aria-hidden="true">↓</span><p>{mode==='scroll'?'Scroll to discover Business Data Sync.':'Choose a feature to see it in motion.'}</p><button type="button" onClick={()=>goTo(1)} disabled={!artReady}>{artReady?'Explore Business Sync':'Loading graphic…'} <Icon name="arrow"/></button></div>}
      </div>
      <nav className={styles.sceneRail} aria-label="Business Brain scenes"><span>{mode==='scroll'?'Scroll to change scenes.':'Choose a scene.'}<small>{quiet?'Static overview':clip.done?'Replay anytime.':'The animation plays on its own.'}</small></span><div>{['Brain','Data Sync','Staff answers','Improve'].map((name,i)=><button key={name} type="button" aria-label={'Show '+name+' scene'} aria-current={chapter===i?'step':undefined} onClick={()=>goTo(i)}><i/><span>0{i+1}</span><small>{name}</small></button>)}</div></nav>
    </div>
    </div>
    <div className={styles.bottom} id="businessBrain-end"><p>Staff-answer learning is opt-in and uses new human replies after activation. Owner review is the default. Website refreshes capture source snapshots.</p><a href={ctaHref}>Try it with your business <Icon name="arrow"/></a></div>
  </section>;
}

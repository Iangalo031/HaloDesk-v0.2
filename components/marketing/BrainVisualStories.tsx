'use client';
import {useId} from 'react';
import styles from './brain-visual-stories.module.css';

function Glyph({kind}:{kind:'sync'|'check'|'review'|'clock'|'notice'|'edit'}){
  return <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {kind==='sync'?<><path d="M19 8A7 7 0 0 0 7 5L4 8m0-5v5h5M5 16a7 7 0 0 0 12 3l3-3m0 5v-5h-5"/></>:kind==='check'?<path d="m5 12 4 4L19 6"/>:kind==='clock'?<><circle cx="12" cy="12" r="8"/><path d="M12 7v5l4 2"/></>:kind==='notice'?<><path d="M5 4h14v13h-6l-5 4v-4H5Z M12 8v4m0 2h.01"/></>:kind==='edit'?<><path d="m5 16-1 5 5-1L20 9l-4-4ZM14 7l4 4M4 4h8M4 8h5"/></>:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 9h6m-6 4h3m-3 4 2 2 5-5"/></>}
  </g>;
}

/** Source-to-knowledge motion, deliberately expressed as a data system rather than a chat. */
export function SyncDataScene({beat,running,cadence,onCadence}:{beat:number;running:boolean;cadence:string;onCadence:(value:string)=>void}){
  const id=useId().replace(/:/g,'');
  return <div className={styles.visual} data-beat={beat} data-running={running} data-visual="source-flow">
    <svg className={styles.diagram} viewBox="0 0 460 310" role="img" aria-label="Website source pages pass through review and refresh Business Brain knowledge">
      <defs>
        <linearGradient id={id+'paper'} x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#eee5ff"/></linearGradient>
        <linearGradient id={id+'violet'} x2="1" y2="1"><stop stopColor="#ab8bff"/><stop offset="1" stopColor="#6540d6"/></linearGradient>
        <linearGradient id={id+'scan'} x1="0" x2="1"><stop stopColor="#a283fc" stopOpacity="0"/><stop offset=".5" stopColor="#a283fc" stopOpacity=".55"/><stop offset="1" stopColor="#a283fc" stopOpacity="0"/></linearGradient>
        <filter id={id+'shadow'} x="-50%" y="-30%" width="200%" height="190%"><feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#7652ae" floodOpacity=".13"/></filter>
        <clipPath id={id+'page'}><rect x="20" y="40" width="125" height="134" rx="13"/></clipPath>
      </defs>
      <ellipse cx="229" cy="265" rx="208" ry="17" fill="#b6a1df" opacity=".08"/>
      <path d="M175 167H209M271 167H321" stroke="#cabbdf" strokeWidth="1.2" strokeDasharray="3 5"/>
      {beat>=1&&<path className={styles.packet} d="M175 167H209" pathLength="1" stroke="#9565eb" strokeWidth="2.8" fill="none"/>}
      {beat===3&&<path className={styles.packet} d="M271 167H321" pathLength="1" stroke="#9565eb" strokeWidth="2.8" fill="none"/>}
      <g className={styles.sourceFan}>
        <g transform="translate(13 57) rotate(-8 82 106)" filter={'url(#'+id+'shadow)'}>
          <rect x="2" y="22" width="123" height="134" rx="13" fill="#e5d9f8" stroke="#d8c8ef"/>
          <rect x="11" y="31" width="123" height="134" rx="13" fill="#f2eafa" stroke="#ddcff1"/>
          <rect x="20" y="40" width="125" height="134" rx="13" fill={'url(#'+id+'paper)'} stroke="#d8c8ed"/>
          <path d="M20 65h125" stroke="#e4d8f2"/><circle cx="32" cy="53" r="2" fill="#c2ade3"/><circle cx="40" cy="53" r="2" fill="#c2ade3"/><circle cx="48" cy="53" r="2" fill="#c2ade3"/>
          <rect x="34" y="78" width="96" height="25" rx="5" fill="#e6dcf7"/><rect x="34" y="113" width="78" height="4" rx="2" fill="#d8c7ed"/><rect x="34" y="124" width="95" height="4" rx="2" fill="#e0d2ef"/>
          <rect className={styles.newSourceFact} x="34" y="142" width="97" height="18" rx="5" fill={'url(#'+id+'violet)'}/><path d="M42 151h24m7 0h20" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".85"/>
          {beat===1&&<g clipPath={'url(#'+id+'page)'}><rect className={styles.sourceScan} x="20" y="65" width="125" height="13" fill={'url(#'+id+'scan)'}/></g>}
        </g>
      </g>
      <g className={styles.clock} data-active={beat===1}>
        <path d="M240 95v29" stroke="#d6c6ed" strokeWidth="1" strokeDasharray="2 5"/><circle cx="240" cy="77" r="18" fill="#faf7ff" stroke="#dfd0f1"/>
        <g transform="translate(228 65)" color="#9472bb"><Glyph kind="clock"/></g>
      </g>
      <g className={styles.reviewHub} data-active={beat===2} data-done={beat===3}>
        <circle className={styles.hubHalo} cx="240" cy="167" r="45" fill="none" stroke="#d8c7ef" strokeWidth="1" strokeDasharray="2 7"/>
        <ellipse cx="240" cy="208" rx="35" ry="6" fill="#8f6aba" opacity=".08"/>
        <circle cx="240" cy="167" r="30" fill={beat===3?'url(#'+id+'violet)':'#fcfaff'} stroke={beat===2?'#b08bdf':'#ddcef0'} strokeWidth="1.4"/>
        <g transform="translate(228 155)" color={beat===3?'#fff':'#9b75bd'}><Glyph kind={beat===3?'check':beat===2?'review':'sync'}/></g>
      </g>
      <g className={styles.knowledgeStack} data-filled={beat===3} transform="translate(329 117) rotate(-8 40 49)" filter={'url(#'+id+'shadow)'}>
        <path d="M-7 94 85 94 96 104 3 104Z" fill="#d7c4ef"/><path d="M-7 94 3 104 3 109-7 100Z" fill="#c5afe4"/><path d="M3 104h93v5H3Z" fill="#e5d7f7"/>
        {Array.from({length:12},(_,index)=>{const x=index%3*29,y=Math.floor(index/3)*23;return <g key={index} className={styles.memoryCell} data-new={index<6}><path d={`M${x} ${y}l6-5h22l-6 5Z`} fill={beat===3&&index<6?'#bea5f2':'#ece3f7'}/><rect x={x} y={y} width="22" height="15" rx="3" fill={beat===3&&index<6?'url(#'+id+'violet)':'#f9f5ff'} stroke={beat===3&&index<6?'#9870d8':'#ddcfed'}/><path d={`M${x+22} ${y}l6-5v15l-6 5Z`} fill={beat===3&&index<6?'#7650bf':'#dfd1ef'}/></g>;})}
      </g>
      <text x="92" y="272" textAnchor="middle" className={styles.nodeLabel}>Your source</text>
      <text x="240" y="243" textAnchor="middle" className={styles.nodeLabel}>{beat===3?'Reviewed':'Read & review'}</text>
      <text x="369" y="250" textAnchor="middle" className={styles.nodeLabel}>Business Brain</text>
      <g className={styles.changeTag} transform="translate(36 43)"><rect width="104" height="24" rx="12" fill="#f1e8ff" stroke="#e2d3f5"/><circle cx="14" cy="12" r="3" fill="#a075de"/><text x="61" y="16" textAnchor="middle">{beat===3?'SOURCE READ':'SOURCE UPDATED'}</text></g>
    </svg>
    <div className={styles.syncCaption} key={beat}><i data-done={beat===3}/><strong>{['A source has new information.','Reading the latest source.','New facts pass through review.','Latest snapshot refreshed.'][beat]}</strong></div>
    <label className={styles.schedule}><svg viewBox="0 0 24 24" aria-hidden="true"><Glyph kind="clock"/></svg><span>Sample refresh schedule</span><select aria-label="Sample sync schedule" value={cadence} onChange={event=>onCadence(event.target.value)}><option value="manual">Manual</option><option value="daily">Daily</option><option value="every_other_day">Every other day</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>
  </div>;
}

const network=[[176,157],[197,122],[237,125],[280,151],[282,195],[237,214],[192,202],[226,168]] as const;
const edges=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,0],[1,7],[2,7],[3,7],[5,7],[6,7]] as const;
/** A reviewed correction fills a knowledge gap and closes the improvement loop. */
export function KnowledgeCycleScene({beat,running}:{beat:number;running:boolean}){
  const id=useId().replace(/:/g,'');
  return <div className={styles.visual} data-beat={beat} data-running={running} data-visual="knowledge-cycle">
    <svg className={styles.diagram} viewBox="0 0 460 330" role="img" aria-label={beat===3?'Reviewed knowledge fills a missing connection in the business knowledge network':'A knowledge gap is noticed, corrected and reviewed before the missing connection is filled'}>
      <defs><radialGradient id={id+'field'}><stop stopColor="#d6c1fb" stopOpacity=".46"/><stop offset="1" stopColor="#eee5fd" stopOpacity="0"/></radialGradient><linearGradient id={id+'new'} x2="1" y2="1"><stop stopColor="#b492f2"/><stop offset="1" stopColor="#7950ca"/></linearGradient><linearGradient id={id+'crystal'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#eee4ff"/><stop offset=".5" stopColor="#d6bdf7"/><stop offset="1" stopColor="#ad86da"/></linearGradient><filter id={id+'depth'} x="-60%" y="-40%" width="220%" height="210%"><feDropShadow dx="0" dy="9" stdDeviation="8" floodColor="#8b63b9" floodOpacity=".15"/></filter><marker id={id+'arrow'} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M2 2 7 5 2 8" fill="none" stroke="#b49bcc" strokeWidth="1.4"/></marker></defs>
      <ellipse cx="230" cy="170" rx="154" ry="139" fill={'url(#'+id+'field)'}/>
      <g fill="none" stroke="#d5c4e8" strokeWidth="1.3" markerEnd={'url(#'+id+'arrow)'}>
        <path d="M136 106C184 35 282 34 326 104"/><path d="M351 136C348 216 301 264 256 279"/><path d="M204 279C136 256 91 199 105 137"/>
      </g>
      {beat>=1&&<path className={styles.cycleSignal} d={beat===1?'M136 106C184 35 282 34 326 104':beat===2?'M351 136C348 216 301 264 256 279':'M204 279C136 256 91 199 105 137'} pathLength="1" fill="none" stroke="#a37cdb" strokeWidth="2.5"/>}
      <g className={styles.network} data-complete={beat===3} transform="translate(230 170) scale(1.08) translate(-230 -170)">
        <ellipse cx="230" cy="225" rx="59" ry="8" fill="#b093d1" opacity=".1"/>
        <polygon className={styles.crystalBody} points={network.slice(0,7).map(([x,y])=>`${x},${y}`).join(' ')} fill={'url(#'+id+'crystal)'} stroke="#c8a9e2" strokeWidth=".8" filter={'url(#'+id+'depth)'}/>
        {network.slice(0,7).map(([x,y],index)=><polygon key={index} className={styles.crystalFacet} points={`${x},${y} ${network[(index+1)%7][0]},${network[(index+1)%7][1]} 226,168`} fill={index%2===0?'#fff':'#b18bda'}/>)}
        {edges.map(([a,b],index)=><line key={index} x1={network[a][0]} y1={network[a][1]} x2={network[b][0]} y2={network[b][1]} className={b===7?styles.gapEdge:styles.knownEdge}/>)}
        {network.map(([x,y],index)=>index===7?<g key={index}><circle className={styles.gapHalo} cx={x} cy={y} r="20"/><circle className={styles.gapNode} cx={x} cy={y} r="11"/>{beat===3?<path d={`m${x-5} ${y} 3 3 7-7`} stroke="#fff" strokeWidth="1.6" fill="none"/>:<text x={x} y={y+4} textAnchor="middle" className={styles.questionMark}>?</text>}</g>:<g key={index}><circle cx={x} cy={y} r="9" fill="#f7f0ff" opacity=".7"/><circle cx={x} cy={y} r="4.5" fill="#aa8bcd" stroke="#fff" strokeWidth="1.5"/></g>)}
      </g>
      <text x="229" y="95" textAnchor="middle" className={styles.mapLabel}>Business knowledge</text>
      {[{x:111,y:111,label:'Notice a gap',kind:'notice' as const,active:beat===0},{x:350,y:111,label:'Add a correction',kind:'edit' as const,active:beat===1},{x:230,y:286,label:beat===3?'Knowledge improved':'Owner review',kind:beat===3?'check' as const:'review' as const,active:beat>=2}].map((node,index)=><g key={index} className={styles.cycleNode} data-active={node.active} data-done={beat===3}><circle cx={node.x} cy={node.y} r="26"/><g transform={`translate(${node.x-12} ${node.y-12})`} color={node.active?'#8b5bc1':'#af92c7'}><Glyph kind={node.kind}/></g><text x={node.x} y={index===2?327:63} textAnchor="middle" className={styles.nodeLabel}>{node.label}</text></g>)}
      {beat===1&&<g className={styles.factArrives} transform="translate(290 163)"><rect x="-6" y="-6" width="45" height="40" rx="9" fill="#fbf8ff" stroke="#dac5ed"/><path d="M4 5h23M4 12h18M4 19h23" stroke="#b08bd1" strokeWidth="2" strokeLinecap="round"/></g>}
    </svg>
    <div className={styles.cycleCaption} key={beat}><small>{['A CONVERSATION REVEALS A GAP','ADD A VERIFIED DETAIL','REVIEW. THEN PUBLISH.','KNOWLEDGE IMPROVED'][beat]}</small><strong>{beat===0?'“Where can I find the size guide?”':beat<3?'Size guide → product page':'The next answer has better context.'}</strong></div>
  </div>;
}

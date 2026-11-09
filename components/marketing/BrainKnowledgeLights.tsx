'use client';
import {useId} from 'react';
import styles from './business-brain-showcase.module.css';

/** Illustrative knowledge areas, calibrated to visible nodes in the approved artwork. */
export const brainKnowledgeZones=[
  {id:'sources',name:'Business Data Sync',label:'Source knowledge',light:'#99eaff',ink:'#397c98',center:[473,530],radius:[220,155],
    points:[[333,548],[438,432],[512,369],[577,463],[638,557],[551,665],[447,613],[473,530]],
    leader:'M473 530C360 500 330 355 250 310H143',tag:[58,245],align:'start'},
  {id:'team',name:'Adopt answers from chats',label:'Team answers',light:'#f1bbff',ink:'#945699',center:[779,293],radius:[220,155],
    points:[[608,190],[733,175],[845,227],[779,293],[668,305],[563,281],[488,271]],
    leader:'M779 293C910 225 1080 174 1230 160H1440',tag:[1560,92],align:'end'},
  {id:'updates',name:'Continuous improvement',label:'Reviewed updates',light:'#aef6d2',ink:'#477e68',center:[1087,735],radius:[210,135],
    points:[[951,572],[1045,599],[1138,654],[1087,735],[937,684],[935,777],[1114,819]],
    leader:'M1087 735C1170 780 1260 850 1390 860H1510',tag:[1580,790],align:'end'},
] as const;

export default function BrainKnowledgeLights({active,beat}:{active:number|null;beat:number}){
  const id=useId().replace(/:/g,'');
  return <svg className={styles.knowledgeLights} data-brain-zones viewBox="0 0 1659 948" role="img"
    aria-label={active===null?'Illustrative Business Brain areas for source knowledge, team answers and reviewed updates':`${brainKnowledgeZones[active].name}: the ${brainKnowledgeZones[active].label.toLowerCase()} area is illuminated in the illustrative brain`}>
    <defs>{brainKnowledgeZones.map(zone=><radialGradient id={id+'-wash-'+zone.id} key={zone.id}><stop stopColor={zone.light} stopOpacity=".85"/><stop offset=".38" stopColor={zone.light} stopOpacity=".55"/><stop offset="1" stopColor={zone.light} stopOpacity="0"/></radialGradient>)}
      <filter id={id+'-glow'} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="13"/></filter>
    </defs>
    {brainKnowledgeZones.map((zone,index)=>{
      const selected=active===index,[x,y]=zone.center;
      return <g key={zone.id} className={styles.knowledgeZone} data-zone={zone.id} data-active={selected} data-overview={active===null} data-received={selected&&beat===3} color={zone.light}>
        <ellipse className={styles.zoneWash} cx={x} cy={y} rx={zone.radius[0]} ry={zone.radius[1]} fill={`url(#${id}-wash-${zone.id})`}/>
        <circle className={styles.zoneBloom} cx={x} cy={y} r="61" fill="currentColor" filter={`url(#${id}-glow)`}/>
        <polyline className={styles.zoneEdges} points={zone.points.map(point=>point.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5"/>
        {zone.points.map(([nx,ny],i)=><circle key={i} className={styles.zoneNode} cx={nx} cy={ny} r="8" fill="currentColor"/>)}
        <circle className={styles.zoneHalo} cx={x} cy={y} r="34" fill="none" stroke="currentColor" strokeWidth="3"/>
        <circle className={styles.zoneCore} data-zone-anchor={zone.id} cx={x} cy={y} r="14" fill="#fff" stroke="currentColor" strokeWidth="5"/>
        {selected&&<g className={styles.zoneAnnotation} aria-hidden="true"><path d={zone.leader} fill="none" stroke={zone.ink} strokeWidth="1.5" strokeOpacity=".62"/><text x={zone.tag[0]} y={zone.tag[1]} textAnchor={zone.align} className={styles.zoneTagTitle}>{index===1?'STAFF ANSWERS':zone.name.toUpperCase()}</text><text x={zone.tag[0]} y={zone.tag[1]+33} textAnchor={zone.align} className={styles.zoneTagLabel}>{zone.label}</text></g>}
      </g>;
    })}
  </svg>;
}

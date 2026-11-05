import {brainArtwork,brainRoutes,type BrainPoint} from './brain-paths';
const SVG_NS='http://www.w3.org/2000/svg';
const routeMs=2400,travelMs=2100;
const measured=brainRoutes.map(route=>{
 const lengths=[0];for(let i=1;i<route.points.length;i++)lengths.push(lengths[i-1]+Math.hypot(route.points[i][0]-route.points[i-1][0],route.points[i][1]-route.points[i-1][1]));
 return {...route,lengths,total:lengths[lengths.length-1]};
});
function atDistance(route:typeof measured[number],distance:number):BrainPoint{
 const d=Math.max(0,Math.min(route.total,distance));
 let i=1;while(i<route.lengths.length-1&&route.lengths[i]<d)i++;
 const from=route.points[i-1],to=route.points[i],fraction=(d-route.lengths[i-1])/(route.lengths[i]-route.lengths[i-1]);
 return [from[0]+(to[0]-from[0])*fraction,from[1]+(to[1]-from[1])*fraction];
}
/** One pulse at a time, measured along the actual raster ridge rather than node-to-node chords. */
export function brainPulse(elapsed:number){
 const cycle=((elapsed%(routeMs*measured.length))+routeMs*measured.length)%(routeMs*measured.length);
 const routeIndex=Math.floor(cycle/routeMs),local=cycle%routeMs,route=measured[routeIndex];
 const distance=Math.min(1,local/travelMs)*route.total;
 const point=atDistance(route,distance),trail:BrainPoint[]=[];
 for(let d=Math.max(0,distance-10);d<distance;d+=1)trail.push(atDistance(route,d));trail.push(point);
 return {routeIndex,point,trail,visible:local<travelMs+100,opacity:local<=travelMs?1:Math.max(0,1-(local-travelMs)/100)};
}
function svg<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string|number>={}){
 const el=document.createElementNS(SVG_NS,tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));return el;
}
let circuitId=0;
export function createBrainCircuit(root:HTMLElement){
 const host=root.querySelector<HTMLElement>('.hero-visual');if(!host)return null;
 // The SVG and CSS background both use contain/meet in the SAME floating element.
 const layer=svg('svg',{viewBox:`0 0 ${brainArtwork.width} ${brainArtwork.height}`,preserveAspectRatio:'xMidYMid meet','aria-hidden':'true',focusable:'false',class:'hd-brain-circuit'});
 const haloId=`hd-brain-halo-${++circuitId}`;
 const defs=svg('defs'),filter=svg('filter',{id:haloId,x:'-180%',y:'-180%',width:'460%',height:'460%'});
 filter.append(svg('feGaussianBlur',{stdDeviation:'1.6'}));defs.append(filter);layer.append(defs);
 const highlights=svg('g');layer.append(highlights);
 const nodes=new Map<string,{point:BrainPoint;el:SVGCircleElement}>();
 for(const route of brainRoutes)for(const point of route.nodes){
  const key=point.join(',');if(nodes.has(key))continue;
  const el=svg('circle',{cx:point[0],cy:point[1],r:2.2,fill:'#e0e9ff',opacity:0});nodes.set(key,{point,el});highlights.append(el);
 }
 const trail=svg('path',{fill:'none',stroke:'#dceaff','stroke-width':.9,'stroke-linecap':'round','stroke-linejoin':'round'});
 const halo=svg('circle',{r:3.6,fill:'#bfdbff',filter:`url(#${haloId})`});
 const head=svg('circle',{r:1.1,fill:'#ffffff'});layer.append(trail,halo,head);host.append(layer);
 return {layer,paint(elapsed:number,quiet=false){
  if(quiet){layer.setAttribute('visibility','hidden');return;}
  layer.removeAttribute('visibility');const state=brainPulse(elapsed);
  layer.setAttribute('opacity',state.visible?String(state.opacity):'0');
  trail.setAttribute('d',state.trail.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' '));
  for(const el of [head,halo]){el.setAttribute('cx',String(state.point[0]));el.setAttribute('cy',String(state.point[1]));}
  for(const {point,el} of nodes.values())el.setAttribute('opacity',String(Math.max(0,1-Math.hypot(point[0]-state.point[0],point[1]-state.point[1])/5)*.8));
 },destroy(){layer.remove();}};
}

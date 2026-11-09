import Lenis from 'lenis';

type Engine=Pick<Lenis,'scrollTo'|'destroy'|'stop'|'start'>;
type Factory=(options:NonNullable<ConstructorParameters<typeof Lenis>[0]>)=>Engine;
const activeScrollers=new WeakMap<HTMLElement,Engine>();

/** Keep native document coordinates: sticky stages, forms and anchor URLs still work. */
export function scrollLandingTo(node:HTMLElement,top:number){
  const root=node.closest<HTMLElement>('#hd-marketing'),engine=root&&activeScrollers.get(root);
  if(engine)engine.scrollTo(top,{immediate:true});
  else window.scrollTo({top,behavior:'instant'});
}

export function startLandingDolly(root:HTMLElement,createEngine:Factory=options=>new Lenis(options)){
  const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const surfaces=[...root.querySelectorAll<HTMLElement>('[data-landing-dolly-surface]')];
  let engine:Engine|undefined,observer:IntersectionObserver|undefined,disposed=false;
  function suspend(){if(document.hidden||document.body.style.overflow==='hidden')engine?.stop();else engine?.start();}
  function configure(){
    observer?.disconnect();observer=undefined;engine?.destroy();activeScrollers.delete(root);engine=undefined;
    for(const node of surfaces){delete node.dataset.dollyEntered;delete node.dataset.dollyFrom;}
    if(disposed||!media||media.matches){root.dataset.dollyScroll='native';return;}
    if(typeof ResizeObserver!=='undefined'){
      engine=createEngine({autoRaf:true,lerp:.12,smoothWheel:true,syncTouch:false,anchors:true,
        respectReducedMotion:true,stopInertiaOnNavigate:true,
        prevent:node=>document.body.style.overflow==='hidden'||Boolean(node.closest('[role="dialog"],textarea,input,select,[data-native-scroll]'))});
      activeScrollers.set(root,engine);root.dataset.dollyScroll='smooth';suspend();
    }else root.dataset.dollyScroll='native';
    if(typeof IntersectionObserver==='undefined')return;
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const node=entry.target as HTMLElement;
        if(entry.isIntersecting){
          if(node.dataset.dollyEntered)continue;
          node.dataset.dollyFrom=entry.boundingClientRect.top<0?'above':'below';node.dataset.dollyEntered='true';
        }else if(entry.boundingClientRect.bottom<0||entry.boundingClientRect.top>window.innerHeight){
          delete node.dataset.dollyEntered;
        }
      }
    },{threshold:.12,rootMargin:'0px 0px -7% 0px'});
    surfaces.forEach(node=>observer?.observe(node));
  }
  configure();media?.addEventListener('change',configure);
  document.addEventListener('visibilitychange',suspend);
  const bodyObserver=typeof MutationObserver==='undefined'?undefined:new MutationObserver(suspend);
  bodyObserver?.observe(document.body,{attributes:true,attributeFilter:['style']});
  return()=>{
    disposed=true;media?.removeEventListener('change',configure);document.removeEventListener('visibilitychange',suspend);
    bodyObserver?.disconnect();observer?.disconnect();engine?.destroy();activeScrollers.delete(root);delete root.dataset.dollyScroll;
    for(const node of surfaces){delete node.dataset.dollyEntered;delete node.dataset.dollyFrom;}
  };
}

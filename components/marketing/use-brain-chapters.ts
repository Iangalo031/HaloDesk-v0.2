'use client';
import {useCallback,useEffect,useRef,useState,type RefObject} from 'react';
import {boundBrainChapter,brainChapterAtScroll,brainChapterOffset} from './business-brain-chapters';
import {scrollLandingTo} from './landing-dolly';

export function useBrainChapters(runway:RefObject<HTMLDivElement|null>,stage:RefObject<HTMLDivElement|null>){
  const [chapter,setChapter]=useState(0),[mode,setMode]=useState<'scroll'|'steps'>('scroll');
  const [quiet,setQuiet]=useState(false),[visible,setVisible]=useState(false);
  const chapterRef=useRef(0),modeRef=useRef(mode);
  const select=useCallback((value:number)=>{const next=boundBrainChapter(value);chapterRef.current=next;setChapter(next);},[]);
  useEffect(()=>{
    const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');let request=0,disposed=false;
    function measure(){
      request=0;if(disposed)return;
      const reduced=media?.matches??false,nextMode=reduced||window.innerHeight<680?'steps':'scroll';
      modeRef.current=nextMode;setMode(nextMode);setQuiet(reduced);
      const rail=runway.current,screen=stage.current;if(!rail||!screen)return;
      const railRect=rail.getBoundingClientRect(),screenRect=screen.getBoundingClientRect();
      setVisible(!document.hidden&&screenRect.bottom>60&&screenRect.top<window.innerHeight-60);
      if(nextMode!=='scroll')return;
      const inset=parseFloat(window.getComputedStyle(screen).top)||0;
      select(brainChapterAtScroll(inset-railRect.top,railRect.height-screenRect.height,chapterRef.current));
    }
    function schedule(){if(!request&&!document.hidden)request=window.requestAnimationFrame(measure);}
    function visibility(){if(document.hidden){window.cancelAnimationFrame(request);request=0;setVisible(false);}else schedule();}
    window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
    document.addEventListener('visibilitychange',visibility);media?.addEventListener('change',schedule);
    const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(schedule);
    if(runway.current)observer?.observe(runway.current);if(stage.current)observer?.observe(stage.current);
    measure();
    return()=>{disposed=true;window.cancelAnimationFrame(request);observer?.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('visibilitychange',visibility);media?.removeEventListener('change',schedule);};
  },[runway,stage,select]);
  const goTo=useCallback((value:number)=>{
    const next=boundBrainChapter(value),rail=runway.current,screen=stage.current;select(next);
    if(modeRef.current!=='scroll'||!rail||!screen)return;
    const railRect=rail.getBoundingClientRect(),screenRect=screen.getBoundingClientRect();
    const inset=parseFloat(window.getComputedStyle(screen).top)||0;
    scrollLandingTo(screen,window.scrollY+railRect.top-inset+brainChapterOffset(next,railRect.height-screenRect.height));
  },[runway,stage,select]);
  return {chapter,mode,quiet,visible,goTo};
}

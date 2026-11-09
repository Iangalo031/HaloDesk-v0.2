'use client';
import {useEffect,useState} from 'react';
import {brainSceneDurations} from './business-brain-chapters';

/** Each selected scene plays once, holds its result, and never selects another chapter. */
export function useBrainScene(chapter:number,visible:boolean,ready:boolean,quiet:boolean){
  const [clip,setClip]=useState({chapter,beat:0,done:false,run:0}),[paused,setPaused]=useState(false);
  const same=clip.chapter===chapter;
  const beat=quiet&&chapter>0?3:same?clip.beat:0;
  const done=quiet||same&&clip.done;
  const running=visible&&ready&&!quiet&&!paused&&!done;
  useEffect(()=>{if(!same){setPaused(false);setClip(old=>({chapter,beat:0,done:false,run:old.run+1}));}},[chapter,same]);
  useEffect(()=>{
    if(!same||!running)return;
    const timer=window.setTimeout(()=>setClip(old=>{
      if(old.chapter!==chapter)return old;
      return chapter===0||old.beat===3?{...old,done:true}:{...old,beat:old.beat+1};
    }),chapter===0?900:brainSceneDurations[beat]);
    return()=>window.clearTimeout(timer);
  },[chapter,same,running,beat,clip.run]);
  const replay=()=>{setPaused(false);setClip(old=>({chapter,beat:0,done:false,run:old.run+1}));};
  return {beat,done,running,paused,run:same?clip.run:clip.run+1,replay,togglePause:()=>setPaused(old=>!old),
    ambient:visible&&ready&&!quiet&&!paused};
}

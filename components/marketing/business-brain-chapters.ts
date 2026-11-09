/** Scroll selects a chapter. Time, not scroll position, plays that chapter's animation. */
export const brainSceneDurations=[800,1100,1450,1650] as const;
export function boundBrainChapter(value:number){return Number.isFinite(value)?Math.min(3,Math.max(0,Math.round(value))):0;}
export function brainChapterThresholds(distance:number){
  const span=Math.max(240,Number.isFinite(distance)?distance:240);
  return [Math.min(80,span*.12),span*.36,span*.69] as const;
}
/** Small hysteresis keeps trackpad jitter around a boundary from restarting a scene. */
export function brainChapterAtScroll(travel:number,distance:number,current=0){
  if(!Number.isFinite(travel))return 0;
  const thresholds=brainChapterThresholds(distance),old=boundBrainChapter(current);
  const next=thresholds.reduce((chapter,threshold)=>travel>=threshold?chapter+1:chapter,0);
  if(next>old&&travel<thresholds[old]+14)return old;
  if(next<old&&travel>thresholds[old-1]-14)return old;
  return next;
}
export function brainChapterOffset(chapter:number,distance:number){
  const value=boundBrainChapter(chapter);if(value===0)return 0;
  const thresholds=brainChapterThresholds(distance);
  return thresholds[value-1]+Math.min(60,Math.max(25,distance*.025));
}

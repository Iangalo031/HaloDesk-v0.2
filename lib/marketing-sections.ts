/** Balanced HTML islands preserve the approved hero while React renders new sections. */
export function marketingSections(markup:string){
  const shell='<div class="site-shell">',mainStart='<main>',mainEnd='</main>',footerEnd='</div>\n<input accept=';
  const shellAt=markup.indexOf(shell),mainAt=markup.indexOf(mainStart),endMainAt=markup.indexOf(mainEnd),endShellAt=markup.indexOf(footerEnd);
  const storyAt=markup.indexOf('<section aria-labelledby="storyTitle"'),pricingAt=markup.indexOf('<section aria-labelledby="pricingTitle"');
  if([shellAt,mainAt,endMainAt,endShellAt,storyAt,pricingAt].some(index=>index<0)||!(shellAt<mainAt&&mainAt<storyAt&&storyAt<pricingAt&&pricingAt<endMainAt&&endMainAt<endShellAt))throw new Error('The approved landing sections could not be located.');
  return {background:markup.slice(0,shellAt),navigation:markup.slice(shellAt+shell.length,mainAt),
    hero:markup.slice(mainAt+mainStart.length,storyAt),story:markup.slice(storyAt,pricingAt),
    closing:markup.slice(pricingAt,endMainAt),footer:markup.slice(endMainAt+mainEnd.length,endShellAt),overlays:markup.slice(endShellAt+'</div>'.length)};
}

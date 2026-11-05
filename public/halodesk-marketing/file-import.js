(() => {
  window.haloDeskImportCleanup?.();const controller=new AbortController();window.haloDeskImportCleanup=()=>controller.abort();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
  const $=s=>document.querySelector(s),input=$('#businessFileInput'),drawer=$('#importDrawer'),backdrop=$('#importBackdrop'),zone=$('#importDropZone'),results=$('#importResults');let previousFocus=null;
  function open(){previousFocus=document.activeElement;backdrop.hidden=drawer.hidden=false;document.body.style.overflow='hidden';zone.focus();}
  function close(){backdrop.hidden=drawer.hidden=true;document.body.style.overflow='';previousFocus?.focus?.();}
  function browse(e){e?.stopPropagation();input.click();}
  on($('#fileDropTarget'),'click',()=>{open();browse();});on($('#openFileFromHero'),'click',()=>{open();browse();});on($('#closeImportDrawer'),'click',close);on(backdrop,'click',close);on(zone,'click',browse);on($('#browseFiles'),'click',browse);
  on(zone,'keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();browse();}});
  on(document,'keydown',e=>{if(e.key==='Escape'&&!drawer.hidden)close();});on(document,'halodesk:review',()=>{results.hidden=true;});on(document,'halodesk:open-import',open);on(document,'halodesk:close-import',close);
  on(document,'halodesk:import-error',e=>{const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=e.detail.message;if(e.detail.signIn){const link=document.createElement('a');link.href='/owner/login';link.textContent='Sign in to HaloDesk';p.append(document.createTextNode(' '),link);}results.append(p);});
  [$('#fileDropTarget'),zone].forEach(el=>{for(const type of ['dragenter','dragover','dragleave','drop'])on(el,type,e=>{e.preventDefault();e.stopPropagation();el.classList.toggle('drag-active',type==='dragenter'||type==='dragover');if(type==='drop'){open();select(e.dataTransfer.files);}});});
  on(input,'change',e=>{select(e.target.files);input.value='';});
  function select(files){if(!files?.length)return;document.dispatchEvent(new CustomEvent('halodesk:clear-review'));results.hidden=false;results.replaceChildren();const list=[...files];
    const p=document.createElement('p');p.textContent=list.map(f=>`${f.name} (${Math.round(f.size/1024)} KB)`).join(' · ');results.append(p);
    const label=document.createElement('label');label.className='knowledge-consent';const consent=document.createElement('input');consent.type='checkbox';label.append(consent,document.createTextNode('I may submit these business files to AI for analysis. They contain no private customer records.'));results.append(label);
    const button=document.createElement('button');button.type='button';button.className='btn primary';button.textContent='Analyze files';button.disabled=true;on(consent,'change',()=>button.disabled=!consent.checked);
    on(button,'click',async()=>{button.disabled=true;const form=new FormData();list.forEach(f=>form.append('files',f));form.append('consent','true');await window.HaloDeskPreview.analyze(form);button.disabled=!consent.checked;});results.append(button);$('#filePanelStatus').textContent=`${list.length} file(s) selected · awaiting analysis`;
  }
  // Keep keyboard focus in whichever dialog is open.
  on(document,'keydown',e=>{if(e.key!=='Tab')return;const active=!drawer.hidden?drawer:!$('#demoDrawer').hidden?$('#demoDrawer'):null;if(!active)return;
    const nodes=[...active.querySelectorAll('button,input,textarea,select,a[href],[tabindex="0"]')].filter(n=>!n.disabled&&n.getClientRects().length);
    const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
  });
  document.dispatchEvent(new CustomEvent('halodesk:import-ready'));
})();

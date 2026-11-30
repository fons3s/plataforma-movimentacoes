import {icon} from './icons.mjs';
import {searchQuickAccess} from './quick-access.mjs';
import {createMotion} from './motion.mjs';
export const THEME_KEY='movimentacoes-ui-theme';
export const resolveTheme=(saved,systemDark=false)=>['light','dark'].includes(saved)?saved:systemDark?'dark':'light';
export function readTheme(){let saved;try{saved=globalThis.localStorage?.getItem(THEME_KEY);}catch{}return resolveTheme(saved,globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches===true);}
export function applyTheme(theme,{persist=false}={}){const value=resolveTheme(theme);if(globalThis.document?.documentElement){document.documentElement.dataset.theme=value;document.documentElement.style.colorScheme=value;}document.querySelector('meta[name="theme-color"]')?.setAttribute?.('content',value==='dark'?'#10151e':'#f6f7fa');if(persist)try{localStorage.setItem(THEME_KEY,value);}catch{}return value;}
export const themeButton=theme=>`<button type="button" class="theme-toggle icon-btn" data-action="toggle-theme" aria-label="${theme==='dark'?'Ativar tema claro':'Ativar tema escuro'}" title="${theme==='dark'?'Ativar tema claro':'Ativar tema escuro'}" aria-pressed="${theme==='dark'}">${icon(theme==='dark'?'sun':'moon')}<i class="theme-track" aria-hidden="true"><i class="theme-drop"></i></i><span>${theme==='dark'?'Escuro':'Claro'}</span></button>`;

export function createUIExperience({state,records,esc,navigate,openRecord,createRequest,isBlocked}){
 const dialog=document.querySelector('#quick-access'),motion=createMotion();
 let items=[],active=0,returnFocus=null,previousNavTop=null,previousPage=null;
 const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 function afterRender(){
   const sidebar=document.querySelector('.sidebar-nav'),current=sidebar?.querySelector('.nav.active'),rail=sidebar?.querySelector('.navigation-indicator');
   if(sidebar?.getBoundingClientRect&&current?.getBoundingClientRect&&rail){const top=current.getBoundingClientRect().top-sidebar.getBoundingClientRect().top+sidebar.scrollTop;rail.style.top=top+'px';rail.style.height=current.getBoundingClientRect().height+'px';rail.hidden=false;if(previousNavTop!==null&&previousPage!==state.page&&!reduced())rail.animate?.([{transform:`translateY(${previousNavTop-top}px)`},{transform:'translateY(0)'}],{duration:300,easing:'cubic-bezier(.4,0,.2,1)'});previousNavTop=top;}
   if(previousPage!==null&&previousPage!==state.page&&!reduced())document.querySelector('.content')?.animate?.([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
   previousPage=state.page;
   motion.afterPaint(state.page);
   if(dialog?.open)close({restore:false});
 }
 function toggleTheme(){state.theme=applyTheme(state.theme==='dark'?'light':'dark',{persist:true});const button=document.querySelector('[data-action="toggle-theme"]');if(button){const label=state.theme==='dark'?'Ativar tema claro':'Ativar tema escuro';button.querySelector('svg').outerHTML=icon(state.theme==='dark'?'sun':'moon');button.querySelector('span').textContent=state.theme==='dark'?'Escuro':'Claro';button.setAttribute('aria-label',label);button.setAttribute('title',label);button.setAttribute('aria-pressed',String(state.theme==='dark'));motion.themeChanged(button);}}
 const available=query=>searchQuickAccess(query,state.profile,records());
 function select(index){active=items.length?(index+items.length)%items.length:0;dialog?.querySelectorAll('[role="option"]').forEach((row,i)=>row.setAttribute('aria-selected',String(i===active)));const input=dialog?.querySelector('input');if(items[active])input.setAttribute('aria-activedescendant','quick-result-'+active);else input?.removeAttribute('aria-activedescendant');}
 function refresh(){if(!dialog)return;const input=dialog.querySelector('input');items=available(input.value);active=0;dialog.querySelector('#quick-results').innerHTML=items.length?items.map((item,i)=>`<button type="button" id="quick-result-${i}" class="quick-result" role="option" aria-selected="${i===0}" tabindex="-1" data-quick-index="${i}">${icon(item.icon)}<span><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></span><kbd aria-hidden="true">↵</kbd></button>`).join(''):'<div class="quick-empty"><strong>Nenhum resultado no seu acesso</strong><p>Busque uma tela, um nome, um RE ou um protocolo.</p></div>';dialog.querySelector('#quick-status').textContent=items.length+' resultado(s) no seu acesso';select(0);}
 function open(){if(!dialog?.showModal||dialog.open||isBlocked()||state.profile.active===false)return;returnFocus=document.activeElement;dialog.innerHTML=`<header class="quick-head"><div><span class="eyebrow">Navegação</span><h2 id="quick-title">Acesso rápido</h2></div><button type="button" class="icon-btn" data-quick-close aria-label="Fechar acesso rápido">${icon('close')}</button></header><div class="quick-search">${icon('search')}<input id="quick-query" type="search" autocomplete="off" maxlength="120" placeholder="Busque uma tela, colaborador ou chamado…" aria-label="Buscar telas ou chamados" role="combobox" aria-controls="quick-results" aria-expanded="true" aria-autocomplete="list"></div><p id="quick-status" role="status" aria-live="polite"></p><div id="quick-results" role="listbox" aria-label="Resultados do acesso rápido"></div><footer class="quick-help"><span><kbd>↑</kbd> <kbd>↓</kbd> navegar <kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></footer>`;dialog.showModal();refresh();motion.quickOpened(dialog);dialog.querySelector('input').focus();}
 function close({restore=true}={}){if(!dialog?.open)return;dialog.close();if(restore&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true});}
 function pick(index){const item=items[index];if(!item)return;const current=available(dialog.querySelector('input').value).find(i=>i.id===item.id);if(!current)return refresh();close({restore:false});if(current.kind==='page')navigate(current.page);else if(current.kind==='record')openRecord(current.recordId);else if(current.action==='new')createRequest();}
 if(dialog?.addEventListener){
   dialog.addEventListener('input',e=>{if(e.target.id==='quick-query')refresh();});
   dialog.addEventListener('click',e=>{if(e.target.closest('[data-quick-close]'))return close();const row=e.target.closest('[data-quick-index]');if(row)return pick(Number(row.dataset.quickIndex));if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close();}});
   dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
   dialog.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();select(active+(e.key==='ArrowDown'?1:-1));dialog.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});}else if(e.key==='Enter'&&e.target.id==='quick-query'){e.preventDefault();pick(active);}});
   document.addEventListener('keydown',e=>{if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();dialog.open?close():open();}});
 }
 return {afterRender,toggleTheme,open,close,overlayShown:motion.overlayShown,overlayClosing:motion.overlayClosing};
}

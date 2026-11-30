// Shared formatters. Intl instances are expensive to build, so each one is created once.
const TZ='America/Sao_Paulo';
const isoFormat=new Intl.DateTimeFormat('en-CA',{timeZone:TZ});
const moneyFormat=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const dateFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric'});
const dateTimeFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const monthFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,month:'short',year:'numeric'});
const valid=d=>Number.isFinite(d.getTime());
const parse=v=>new Date(v.length===10?v+'T12:00:00Z':v);
export const isoDate=d=>isoFormat.format(d);
export const isoToday=()=>isoDate(new Date());
export const compareText=(a,b)=>a<b?-1:a>b?1:0;
export const money=v=>moneyFormat.format(Number(v||0));
export const date=v=>{if(!v)return '—';const d=parse(v);return valid(d)?dateFormat.format(d):'—';};
export const dateTime=v=>{const d=new Date(v);return valid(d)?dateTimeFormat.format(d):'—';};
export const month=v=>{if(!v)return '—';const d=new Date(v+'-01T12:00:00Z');return valid(d)?monthFormat.format(d).replace('.',''):'—';};
// Page numbers around the current page; null marks a gap. Keeps the pager small at any volume.
export function pageWindow(current,total,radius=2){const out=[];for(let n=1;n<=total;n++){if(n===1||n===total||Math.abs(n-current)<=radius)out.push(n);else if(out.at(-1)!==null)out.push(null);}return out;}

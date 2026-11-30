import {areaDependency} from './workflow.mjs';
import {calculationResult} from './calculation.mjs';
import {isoToday} from './format.mjs';
import {processingMonth,ANALYST_NOTES} from './processing.mjs';
import {REGIONAL_STATUS} from './regional.mjs';
import {hasPermission,inScope,defaultRecordAccess,taskAreas,taskArea} from './access.mjs';
import {isMovementType,TYPES,DEFAULT_RULES,EXPORT_FIELDS,REQUIRED_DISTRIBUTION} from './config.mjs';
export {isoToday};
export function monthShift(date,months){const [y,m]=date.slice(0,7).split('-').map(Number);const d=new Date(Date.UTC(y,m-1+months,1));return d.toISOString().slice(0,7);}
export function competenceFor(date,emergency=false,job='',subtype='',rules=DEFAULT_RULES){return processingMonth(date,job,rules);}
export function addWorkdays(date,days){const d=new Date(date+'T12:00:00Z');let n=0;while(n<days){d.setUTCDate(d.getUTCDate()+1);if(![0,6].includes(d.getUTCDay()))n++;}return d.toISOString().slice(0,10);}
export function canSee(r,profile){
 if(!r||profile.active===false||!hasPermission(profile,'module.overview')||!inScope(r,profile))return false;
 if(r.group==='Administrativo'&&!hasPermission(profile,'data.admin'))return false;
 const access=profile.recordAccess||defaultRecordAccess(profile.role);
 if(access==='own')return r.owner===(profile.userId||'demo-requester');
 if(access==='assigned')return r.regionalApproval?.assigneeId===profile.userId;
 if(access==='tasks')return taskAreas(profile).some(area=>!!r.tasks?.[area]);
 return access==='all';
}
export const canSalary=p=>hasPermission(p,'data.salary');
export function docVisible(d,p){
 if(!hasPermission(p,'module.documents'))return false;
 const audience=d.audience||['DHO','ADP','REQUISITANTE'],roles=[p.role,...taskAreas(p)];
 if(hasPermission(p,'module.studies'))roles.push('DHO');
 const isFinancial=!d.audience||audience.every(role=>['DHO','ADP','REQUISITANTE','REGIONAL'].includes(role));
 return (!isFinancial||canSalary(p))&&audience.some(role=>roles.includes(role));
}
export function projectRecord(r,p){
 if(!canSee(r,p))return null;const out=structuredClone(r);
 const study=hasPermission(p,'module.studies'),regional=hasPermission(p,'module.approvals')&&r.regionalApproval?.assigneeId===p.userId;
 out.documents=(out.documents||[]).filter(d=>docVisible(d,p));
 if(!canSalary(p))for(const k of [...ANALYST_NOTES,'calculation','calculationSnapshot','calculationSummary','salary','proposedSalary','retroStart','retroDays','retroValue','difference','vr','va','transport','budget','opinion','researchedSalary','salaryRange','queryObservation','appliedSalary','appliedRetro'])delete out[k];
 if(!hasPermission(p,'action.message'))delete out.messages;
 out.tasks=Object.fromEntries(Object.entries(out.tasks||{}).map(([k,t])=>study||taskAreas(p).includes(k)?[k,t]:[k,{done:t.done,state:t.state,date:t.date,completedAt:t.completedAt,due:t.due,assignee:t.assignee,startedAt:t.startedAt,scheduledDate:t.scheduledDate}]));
 if(out.regionalApproval&&(!(study||regional)||!canSalary(p))){const a=out.regionalApproval;out.regionalApproval={state:a.state,assigneeName:a.assigneeName,due:a.due,requestedAt:a.requestedAt,requestedBy:a.requestedBy,decidedAt:a.decidedAt};}
 if(!(study||regional)){delete out.approvalWarnings;delete out.distributionExceptions;}
 if(!study&&!regional&&!taskAreas(p).includes('ADP')){
  for(const k of ANALYST_NOTES)delete out[k];delete out.opinion;delete out.exceptionReason;delete out.routeReason;
  delete out.appliedSalary;delete out.appliedRetro;
  if(!hasPermission(p,'module.letters')){if(canSalary(p)){const c=calculationResult(r);out.calculationSummary={salaryDelta:c.salary.delta,retroTotal:c.retro.total};}delete out.calculation;delete out.calculationSnapshot;}
 }
 return out;
}
export function adminEligibility(r,rules=DEFAULT_RULES){const errors=[];if(r.type==='administrativa'&&!r.exception){if(Number(r.tenure||0)<rules.minTenure)errors.push(`Mínimo de ${rules.minTenure} meses no cargo atual.`);if(!rules.windows.includes(+r.competence?.slice(5,7)))errors.push('Promoções administrativas fora de abril/setembro exigem exceção aprovada ou substituição.');}if(r.exception&&!r.exceptionReason?.trim())errors.push('Registre a justificativa e referência da aprovação da exceção.');return errors;}
export function validateDistribution(r,dest){const errs=[];if(!isMovementType(r.type))errs.push('Este processo exige devolutiva e conclusão do atendimento DHO.');if(!['Aprovado','Em processamento','Aguardando aprovação regional'].includes(r.status))errs.push('A solicitação deve estar aprovada.');for(const k of REQUIRED_DISTRIBUTION)if(!String(r[k]??'').trim())errs.push(`Campo obrigatório: ${k}`);const dependency=areaDependency(r,dest);if(dependency)errs.push(dependency);if(r.tasks?.[dest])errs.push(`Já encaminhado para ${dest}.`);if(dest==='ADP'){if(!r.tasks?.PCO?.done)errs.push('PCO deve confirmar a alocação.');if(!r.tasks?.SESMT?.done)errs.push('SESMT deve liberar o ASO.');if(!Number(r.proposedSalary)||!Number(r.salary))errs.push('Preencha os salários atual e proposto.');}return errs;}
export function exportRow(r,dest){const calc=dest==='ADP'?calculationResult(r):null;return Object.fromEntries(EXPORT_FIELDS[dest].map(k=>[k,k==='regionalStatus'?(r.regionalApproval?REGIONAL_STATUS[r.regionalApproval.state]:'Não solicitada'):k==='difference'?(calc.salary.delta===null?'':calc.salary.delta/100):k==='retroValue'?(calc.retro.total===null?'':calc.retro.total/100):r[k]??'']));}
export function newId(type,records,date=isoToday()){const p=TYPES[type].prefix,y=date.slice(0,4);const seq=records.filter(r=>r.id.startsWith(`${p}-${y}-`)).map(r=>Number(r.id.split('-')[2])).filter(Number.isFinite);return `${p}-${y}-${String(Math.max(0,...seq)+1).padStart(4,'0')}`;}
export function canAct(r,p,action){
 const perm={analyse:'study',approve:'approve',reject:'approve',route:'approve',distribute:'distribute',archive:'archive',letter:'letter',complete:'complete',message:'message',attach:'attach'}[action];
 const module={analyse:'studies',approve:'studies',reject:'studies',route:'studies',distribute:'studies',letter:'letters',complete:'requests',attach:'documents'}[action];
 if(!perm||!hasPermission(p,'action.'+perm)||(module&&!hasPermission(p,'module.'+module))||!canSee(r,p))return false;
 if(['analyse','approve','reject','route','letter'].includes(action)&&!canSalary(p))return false;
 if(['analyse','approve','reject','route'].includes(action))return ['Recebido','Em análise','Aguardando documentos','Aprovado'].includes(r.status);
 if(action==='distribute')return ['Aprovado','Em processamento','Aguardando aprovação regional'].includes(r.status);
 if(action==='archive')return r.status==='Concluído';
 if(action==='letter')return !!r.letterReady&&['Concluído','Arquivado'].includes(r.status);
 if(action==='complete'){const area=taskArea(p);return !!area&&!(area==='ADP'&&!canSalary(p))&&!['Concluído','Reprovado','Arquivado'].includes(r.status)&&!!r.tasks?.[area]&&!r.tasks[area].done&&!areaDependency(r,area);}
 return ['message','attach'].includes(action);
}

import {isMovementType} from './config.mjs';
import {createLocalId} from './identity.mjs';
import {isoToday} from './format.mjs';
import {hasPermission,inScope,resolveUser} from './access.mjs';
import {ANALYST_NOTES} from './processing.mjs';

export const REGIONAL_STATUS={pending:'Aguardando aprovação regional',approved:'Aprovado pelo regional',returned:'Devolvido pelo regional'};
export const regionalPending=r=>r.regionalApproval?.state==='pending';
export const regionalBlocked=r=>!!r.regionalApproval&&!['approved'].includes(r.regionalApproval.state);
export function eligibleRegionals(db,r){return db.users.map(u=>resolveUser(db,u.id)).filter(p=>p&&hasPermission(p,'action.regionalDecide')&&hasPermission(p,'data.salary')&&hasPermission(p,'module.approvals')&&inScope(r,p)&&(r.group!=='Administrativo'||hasPermission(p,'data.admin')));}
export function mayRequestRegional(r,p){return !!r&&hasPermission(p,'action.regionalRequest')&&inScope(r,p)&&(r.group!=='Administrativo'||hasPermission(p,'data.admin'))&&['Aprovado','Em processamento',REGIONAL_STATUS.pending].includes(r.status)&&isMovementType(r.type)&&!r.tasks?.SESMT&&!r.tasks?.ADP&&r.regionalApproval?.state!=='approved';}
export function mayDecideRegional(r,p){return !!r&&hasPermission(p,'action.regionalDecide')&&hasPermission(p,'data.salary')&&hasPermission(p,'module.approvals')&&inScope(r,p)&&(r.group!=='Administrativo'||hasPermission(p,'data.admin'))&&regionalPending(r)&&r.regionalApproval.assigneeId===p.userId&&r.status===REGIONAL_STATUS.pending&&!r.tasks?.SESMT&&!r.tasks?.ADP&&r.regionalApproval.revision===(r.analysisRevision||0);}
export function regionalSnapshot(r){return structuredClone(Object.fromEntries(['type','group','analysisRevision','calculation','calculationSnapshot','id','name','re','currentJob','proposedJob','currentCompany','proposedCompany','currentSite','proposedSite','salary','proposedSalary','competence','created','requester','area','subtype','reason','admission','tenure','vr','va','transport','exception','exceptionReason','approvalWarnings','retroStart','retroDays','budget','opinion',...ANALYST_NOTES].map(k=>[k,r[k]??null])));}
export function requestRegional(r,p,db,{assigneeId,due='',sesmtDue='',note=''}){
  if(!mayRequestRegional(r,p))throw Error('Este caso não está disponível para encaminhamento regional.');
  const recipient=eligibleRegionals(db,r).find(u=>u.userId===assigneeId);
  if(!recipient)throw Error('Escolha um regional ativo e autorizado para a coligada e a área deste caso.');
  if(regionalPending(r)&&r.regionalApproval.assigneeId===assigneeId)throw Error('Este caso já está com esse regional. Escolha outro responsável para reatribuir.');
  if(!note.trim())throw Error('Registre a orientação do analista para o regional.');
  if((due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))||(sesmtDue&&!/^\d{4}-\d{2}-\d{2}$/.test(sesmtDue)))throw Error('Confira os prazos informados.');
  const now=new Date().toISOString(),old=r.regionalApproval;
  r.regionalApproval={id:createLocalId(),state:'pending',assigneeId:recipient.userId,assigneeName:recipient.name,requestedAt:now,requestedBy:p.name,requestedByEmail:p.email,due,sesmtDue,note:note.trim(),revision:r.analysisRevision||0,snapshot:regionalSnapshot(r),history:[...(old?.history||[]),...(old?[{state:old.state,assigneeId:old.assigneeId,assigneeName:old.assigneeName,requestedAt:old.requestedAt,decidedAt:old.decidedAt,decisionNote:old.decisionNote,note:old.note,revision:old.revision,snapshot:structuredClone(old.snapshot)}]:[])]};
  r.manager=recipient.name;r.status=REGIONAL_STATUS.pending;
  return r;
}
export function decideRegional(r,p,decision,note=''){
  if(!mayDecideRegional(r,p))throw Error('A decisão não está disponível. Confira o responsável e a versão do estudo.');
  if(!['approved','returned'].includes(decision))throw Error('Escolha uma decisão válida.');
  if(decision==='returned'&&!note.trim())throw Error('Explique o que precisa ser ajustado pelo DHO.');
  const now=new Date().toISOString();
  r.regionalApproval={...r.regionalApproval,state:decision,decisionNote:note.trim(),decidedAt:now,decidedBy:p.name,decidedById:p.userId};
  if(decision==='approved'){
    // One state transition creates one SESMT task. Repeated decisions are rejected.
    r.tasks={...r.tasks,SESMT:{done:false,state:'pending',due:r.regionalApproval.sesmtDue||'',assignee:'',date:isoToday(),createdAt:now,source:'regional-approval',approvalId:r.regionalApproval.id}};
    r.status='Em processamento';
  }else r.status='Em análise';
  return r;
}

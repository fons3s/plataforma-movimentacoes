import {isMovementType} from './config.mjs';
// Shared sequential workflow rules, independent of UI and persistence.
export const AREA_SEQUENCE=['SESMT','PCO','ADP'];
export const asoReleased=r=>r?.tasks?.SESMT?.done===true&&['Liberado','Não se aplica'].includes(r.aso);
export function areaDependency(r,area){
 if(r?.regionalApproval&&r.regionalApproval.state!=='approved')return 'Aguardar aprovação do gestor regional.';
 if(['PCO','ADP'].includes(area)&&!asoReleased(r))return 'Aguardar realização e liberação do ASO pelo SESMT.';
 if(area==='ADP'&&!r?.tasks?.PCO?.done)return 'Aguardar confirmação da alocação pelo PCO.';
 return '';
}
export function releasePco(r,{now=new Date().toISOString(),due=''}={}){
 if(!isMovementType(r?.type)||!['Aprovado','Em processamento'].includes(r.status))throw Error('Este caso não está disponível para encaminhamento ao PCO.');
 const error=areaDependency(r,'PCO');if(error||!asoReleased(r))throw Error(error||'O SESMT deve liberar o ASO.');
 if(r.tasks.PCO)return false;
 r.tasks.PCO={done:false,state:'pending',due,assignee:'',date:now.slice(0,10),createdAt:now,source:'aso-release',asoCompletedAt:r.tasks.SESMT.completedAt||now};
 return true;
}
export function migrateSequentialWorkflow(db){
 if(db.migrations?.sequentialAsoV7)return;
 for(const r of db.records){
  if(['Concluído','Reprovado','Arquivado'].includes(r.status)||asoReleased(r)||!r.tasks?.PCO?.done)continue;
  const old=structuredClone(r.tasks.PCO);
  r.tasks.PCO={...r.tasks.PCO,done:false,state:'blocked',needsRevalidation:true,legacyValidation:old,blockReason:'Alocação anterior preservada. Revalidar após a liberação do ASO.'};
  r.events=[{date:new Date().toISOString(),actor:'Atualização de regra do protótipo',action:'PCO aguarda ASO; validação anterior preservada para revalidação.'},...(r.events||[])];
 }
 db.migrations={...db.migrations,sequentialAsoV7:true};
}

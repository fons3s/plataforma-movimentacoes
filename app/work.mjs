import {AREA_SEQUENCE,areaDependency,asoReleased} from './workflow.mjs';
import {calculateMovement} from './calculation.mjs';
import {isMovementType,ANALYSIS_FIELDS,NUMERIC_FIELDS,FIELD_LABELS} from './config.mjs';
import {canAct,adminEligibility} from './domain.mjs';
import {isoToday,compareText} from './format.mjs';
export const AREA_ROLES=AREA_SEQUENCE;
export const CLOSED=['Concluído','Reprovado','Arquivado'];
export const AREA_ACTIONS={PCO:{pending:'Conferir alocação',progress:'Concluir alocação',done:'Alocação confirmada'},SESMT:{pending:'Agendar ASO',progress:'Conferir ASO',done:'ASO liberado'},ADP:{pending:'Conferir folha',progress:'Confirmar aplicação',done:'Aplicação confirmada'}};
export function areaTask(r,role,today=isoToday()){
  const task=r.tasks?.[role];
  if(!task)return null;
  const closed=CLOSED.includes(r.status),done=!!task.done;
  const dependency=areaDependency(r,role);
  const blocked=!closed&&!done&&(task.state==='blocked'||!!dependency);
  const progress=!closed&&!done&&!blocked&&(task.state==='in_progress'||!!task.startedAt||!!task.scheduledDate);
  const key=done?'done':closed?'closed':blocked?'blocked':progress?'in_progress':'pending';
  const labels={pending:'A tratar',in_progress:'Em andamento',blocked:'Com pendência',done:'Etapa concluída',closed:'Chamado encerrado'};
  return {key,label:dependency&&!closed&&!done?(role==='PCO'?'Aguardando ASO':role==='ADP'&&!asoReleased(r)?'Aguardando ASO':role==='ADP'?'Aguardando PCO':'Aguardando regional'):labels[key],color:{pending:'blue',in_progress:'purple',blocked:'amber',done:'green',closed:'gray'}[key],action:dependency&&!closed&&!done?'Aguardar etapa anterior':done?AREA_ACTIONS[role].done:closed?'Consultar histórico':blocked?'Resolver pendência':AREA_ACTIONS[role][progress?'progress':'pending'],reason:dependency||task.blockReason||'',due:task.due||'',overdue:!closed&&!done&&!!task.due&&task.due<today,assignee:task.assignee||'Não atribuído',scheduledDate:task.scheduledDate||'',canWork:!closed&&!done&&!dependency};
}
export function sortAreaRows(rows,role,today=isoToday()){
  const rank={pending:0,in_progress:1,blocked:2,done:3,closed:4};
  const tasks=new Map(rows.map(r=>[r,areaTask(r,role,today)]));
  return [...rows].sort((a,b)=>{const x=tasks.get(a),y=tasks.get(b);return Number(y.overdue)-Number(x.overdue)||(rank[x.key]-rank[y.key])||compareText(x.due||'9999',y.due||'9999')||compareText(a.created,b.created);});
}
export function matchesAreaQueue(r,role,queue,today=isoToday()){
  const t=areaTask(r,role,today);if(!t)return false;
  return queue==='Todos'||(queue==='A trabalhar'&&t.canWork&&t.key!=='blocked')||(queue==='Com pendência'&&t.key==='blocked')||(queue==='Concluídas pela área'&&t.key==='done')||(queue==='Prazo vencido'&&t.overdue);
}
export function studyReadiness(r,rules){
  if(r.status==='Em processamento'&&(!r.tasks?.SESMT||asoReleased(r)&&(!r.tasks?.PCO||r.tasks.PCO.done&&!r.tasks?.ADP)))return {key:'ready',label:asoReleased(r)&&r.tasks?.PCO?.done?'Pronto para ADP':'Encaminhamento incompleto',color:'green',action:'Preparar encaminhamento'};
  if(r.status==='Aguardando aprovação regional')return {key:'regional',label:'Aguardando regional',color:'amber',action:'Acompanhar aprovação'};
  if(CLOSED.includes(r.status)||r.status==='Em processamento')return {key:'outside',label:'Fora da análise',color:'gray',action:'Consultar'};
  if(r.status==='Aguardando documentos')return {key:'documents',label:'Aguardando documentos',color:'amber',action:'Conferir anexos'};
  if(r.status==='Aprovado')return {key:'ready',label:'Pronto para encaminhar',color:'green',action:'Preparar encaminhamento'};
  const issues=analysisErrors(r,rules);
  return {key:issues.length?'incomplete':'review',label:issues.length?'Estudo incompleto':'Pronto para decisão',color:issues.length?'purple':'blue',action:issues.length?'Completar estudo':'Revisar parecer',issues};
}
export function analysisKeys(type){
  if(type==='consulta')return ['researchedSalary','salaryRange','queryObservation','opinion'];
  if(['revisao','outros'].includes(type))return ['opinion'];
  if(type==='desligamento')return ['hk','currentCompany','admission','employeeStatus','opinion'];
  if(type==='escala')return ['hk','currentCompany','currentSite','manager','opinion'];
  return ANALYSIS_FIELDS.filter(k=>!['researchedSalary','salaryRange','queryObservation'].includes(k));
}
export function applyAnalysisValues(r,values){
  const out=structuredClone(r);
  for(const k of analysisKeys(r.type))if(k in values){out[k]=NUMERIC_FIELDS.includes(k)?(values[k]===''?null:Number(values[k])):values[k].trim();}
  if(isMovementType(r.type)){
    if('budget'in values)out.budget=values.budget;
    if('exception'in values)out.exception=values.exception==='Sim';
    if('exceptionReason'in values)out.exceptionReason=values.exceptionReason.trim();
  }
  return out;
}
export function analysisErrors(r,rules){
  const errors=[];
  const required=['opinion'];
  if(isMovementType(r.type))required.push('hk','currentCompany','proposedCompany','admission','currentSite','proposedSite','manager','currentJob','proposedJob');
  for(const k of required)if(!String(r[k]??'').trim())errors.push(`Preencha ${FIELD_LABELS[k]||k}.`);
  for(const k of analysisKeys(r.type).filter(k=>NUMERIC_FIELDS.includes(k)))if(r[k]!=null&&(!Number.isFinite(Number(r[k]))||Number(r[k])<0))errors.push(`${FIELD_LABELS[k]} deve ser um número não negativo.`);
  for(const k of ['tenure','retroDays'])if(r[k]!=null&&!Number.isInteger(Number(r[k])))errors.push(`${FIELD_LABELS[k]} deve ser um número inteiro.`);
  if(isMovementType(r.type)){
    if(!r.documents?.some(d=>d.kind==='Ficha de movimentação'))errors.push('Anexe a ficha de movimentação.');
    if((r.cnv==='Sim'||/solicitar/i.test(r.cnv||''))&&!r.documents?.some(d=>d.kind==='Documento de identificação'))errors.push('Anexe o documento de identificação para solicitar a CNV.');
    if(!(Number(r.salary)>0)||!(Number(r.proposedSalary)>0))errors.push('Informe salários atual e proposto maiores que zero.');
    if(Number(r.retroDays)>0&&!r.retroStart)errors.push('Informe a data inicial do retroativo.');
  }
  if(r.type==='consulta'&&!(Number(r.researchedSalary)>0))errors.push('Informe o salário pesquisado maior que zero.');
  if(r.type==='desligamento'&&(!r.dismissalDate||r.directorsApproved!=='Sim'))errors.push('Informe a data de desligamento e a validação entre diretorias.');
  if(r.type==='escala'&&(!r.currentScale||!r.proposedScale))errors.push('Informe as escalas atual e proposta.');
  if(r.admission&&r.admission>isoToday())errors.push('A data de admissão não pode ser futura.');
  if(r.retroStart&&r.retroStart>isoToday())errors.push('A data inicial do retroativo não pode ser futura.');
  if(r.calculation&&isMovementType(r.type))errors.push(...calculateMovement(r).issues);
  return [...errors,...adminEligibility(r,rules)];
}
export function stageErrors(r,role,data,today=isoToday()){
  const errors=[];const dependency=areaDependency(r,role);if(dependency)errors.push(dependency);const required=role==='PCO'?['allocation','company','note']:role==='SESMT'?['aso','asoDate','clinic','note']:['appliedDate','salaryCheck','retroCheck','allocation','note'];
  for(const k of required)if(!String(data[k]??'').trim())errors.push('Preencha todos os campos obrigatórios da validação.');
  if(role==='SESMT'&&!['Liberado','Não se aplica'].includes(data.aso))errors.push('Informe a liberação ou dispensa do ASO.');
  if((data.asoDate&&data.asoDate>today)||(data.appliedDate&&data.appliedDate>today))errors.push('A data de realização ou aplicação não pode ser futura.');
  if(role==='ADP'){
    if(!r.tasks.PCO?.done||!r.tasks.SESMT?.done)errors.push('Aguarde a liberação de PCO e SESMT.');
    if(Number(data.salaryCheck)!==Number(r.proposedSalary))errors.push('O salário aplicado diverge do estudo aprovado. Solicite reanálise ao DHO.');
    if(!Number.isFinite(Number(data.retroCheck))||Number(data.retroCheck)<0)errors.push('O retroativo aplicado deve ser um número não negativo.');
  }
  return [...new Set(errors)];
}
export function canEditTask(r,profile){return canAct(r,profile,'complete');}

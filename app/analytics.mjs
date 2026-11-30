import {asoReleased} from './workflow.mjs';
import {hasPermission} from './access.mjs';
import {isoDate,isoToday} from './format.mjs';
import {areaTask,CLOSED} from './work.mjs';
import {isMovementType,TYPES} from './config.mjs';
export const DIMENSIONS={regional:{label:'Regional responsável',help:'Agrupa pelo regional escolhido pelo DHO; casos sem encaminhamento aparecem como Não solicitado.'},status:{label:'Status do chamado',help:'Agrupa pela situação atual do processo.'},type:{label:'Tipo de processo',help:'Compara movimentações, consultas e outros atendimentos.'},area:{label:'Área solicitante',help:'Compara as áreas registradas na solicitação.'},company:{label:'Coligada de origem',help:'Usa a coligada atual do colaborador, antes da movimentação.'},competence:{label:'Competência',help:'Agrupa pelo mês previsto de aplicação.',temporal:true},createdMonth:{label:'Mês de abertura',help:'Agrupa pelo mês em que o chamado foi recebido.',temporal:true},responsible:{label:'Próxima etapa / área',help:'Identifica a próxima etapa: SESMT, depois PCO e por último ADP.'}};
const finite=v=>v!==null&&v!==''&&v!==undefined&&Number.isFinite(Number(v));
export const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export function finishedDate(r){const v=r.completedAt||r.tasks?.ADP?.completedAt;if(!v)return null;const d=new Date(v.length===10?v+'T12:00:00Z':v);if(!Number.isFinite(d.getTime()))return null;return isoDate(d);}
export function elapsedDays(r,today=isoToday()){const start=r.created?.slice(0,10),end=finishedDate(r);if(!validDate(start)||!validDate(end)||end<start||end>today||!['Concluído','Arquivado'].includes(r.status))return null;return Math.round((Date.parse(end+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000);}
export const isCompleted=r=>['Concluído','Arquivado'].includes(r.status);
export const isOpen=r=>!CLOSED.includes(r.status);
export const isOverdue=(r,today)=>isOpen(r)&&validDate(r.due)&&r.due<today;
export const isBlocked=r=>r.status==='Aguardando documentos'||['PCO','SESMT','ADP'].some(role=>areaTask(r,role)?.key==='blocked');
export function processPosition(r){if(isCompleted(r))return 'Processo concluído';if(r.regionalApproval?.state==='pending')return 'Regional · aprovação';if(r.regionalApproval?.state==='returned')return 'DHO · ajustes do regional';if(r.status==='Reprovado')return 'Reprovado';if(['Recebido','Em análise','Aguardando documentos','Aprovado'].includes(r.status))return r.status==='Aguardando documentos'?'Requisitante · documentos':r.status==='Aprovado'?'DHO · encaminhamento':'DHO · análise';if(!r.tasks?.SESMT)return 'DHO · envio ao SESMT';if(!asoReleased(r))return 'SESMT';if(!r.tasks?.PCO||!r.tasks.PCO.done)return 'PCO';return r.tasks?.ADP&&!r.tasks.ADP.done?'ADP':'DHO · envio ao ADP';}
export const METRICS={
 regionalPending:{label:'Aguardando aprovação regional',unit:'chamados',description:'Casos atualmente aguardando decisão do regional. Não soma tarefas das áreas.'},
 total:{label:'Quantidade de chamados',unit:'chamados',description:'Cada chamado conta uma vez, inclusive concluídos, arquivados e reprovados.'},
 open:{label:'Chamados em aberto',unit:'chamados',description:'Exclui Concluído, Arquivado e Reprovado.'},
 completed:{label:'Chamados concluídos',unit:'chamados',description:'Inclui Concluído e Arquivado; a contagem não exige data de conclusão.'},
 overdue:{label:'Chamados com prazo vencido',unit:'chamados',description:'Chamados abertos com prazo geral definido anterior à data de hoje. Não usa o prazo de cada área.'},
 blocked:{label:'Chamados com pendência',unit:'chamados',description:'Aguardando documentos ou com pelo menos uma tarefa bloqueada. Cada chamado conta uma vez.'},
 avgDays:{label:'Tempo médio de conclusão',unit:'dias corridos',description:'Média entre abertura e conclusão. Apenas concluídos com datas válidas; dias de espera estão incluídos.'},
 completionRate:{label:'Taxa de conclusão',unit:'%',description:'Concluídos e arquivados ÷ todos os chamados filtrados × 100.'},
 onTimeRate:{label:'Conclusões dentro do prazo',unit:'%',description:'Concluídos até o prazo geral ÷ concluídos com prazo e data válidos × 100. Não é SLA por área.'},
 impact:{label:'Variação salarial mensal estimada',unit:'R$',finance:true,description:'Soma de salário proposto menos atual das movimentações aprovadas pelo DHO, aguardando regional, em processamento ou concluídas/arquivadas. Não inclui encargos, benefícios ou retroativo; não representa custo realizado.'}
};
export const allowedMetrics=p=>Object.entries(METRICS).filter(([,m])=>!m.finance||hasPermission(p,'data.finance'));
export function analyticsFilter(records,f={}){return records.filter(r=>{const raw=f.dateBasis==='competence'?r.competence:r.created?.slice(0,10);if(f.from||f.to){if(!raw)return false;const val=f.dateBasis==='competence'?raw.slice(0,7):raw;const from=f.dateBasis==='competence'?f.from?.slice(0,7):f.from,to=f.dateBasis==='competence'?f.to?.slice(0,7):f.to;if(from&&val<from||to&&val>to)return false;}return (!f.type||r.type===f.type)&&(!f.status||r.status===f.status)&&(!f.area||r.area===f.area)&&(!f.company||r.currentCompany===f.company);});}
export function filterErrors(f){const errors=[];if(f.from&&!validDate(f.from))errors.push('Data inicial inválida.');if(f.to&&!validDate(f.to))errors.push('Data final inválida.');if(f.from&&f.to&&f.from>f.to)errors.push('A data inicial deve ser anterior ou igual à data final.');return errors;}
export function measure(rows,key,today=isoToday()){
 let value=0,n=rows.length,excluded=0,numerator=null,denominator=null;
 switch(key){
 case 'regionalPending':value=rows.filter(r=>r.regionalApproval?.state==='pending').length;break;
 case 'total':value=n;break;
 case 'open':value=rows.filter(isOpen).length;break;
 case 'completed':value=rows.filter(isCompleted).length;break;
 case 'overdue':value=rows.filter(r=>isOverdue(r,today)).length;excluded=rows.filter(r=>isOpen(r)&&!validDate(r.due)).length;break;
 case 'blocked':value=rows.filter(isBlocked).length;break;
 case 'avgDays':{const concluded=rows.filter(isCompleted),values=concluded.map(r=>elapsedDays(r,today)).filter(v=>v!==null);n=values.length;excluded=concluded.length-n;value=n?values.reduce((a,b)=>a+b,0)/n:null;break;}
 case 'completionRate':numerator=rows.filter(isCompleted).length;denominator=n;value=n?numerator/n*100:null;break;
 case 'onTimeRate':{const concluded=rows.filter(isCompleted),valid=concluded.filter(r=>elapsedDays(r,today)!==null&&validDate(r.due));numerator=valid.filter(r=>finishedDate(r)<=r.due).length;denominator=valid.length;n=denominator;excluded=concluded.length-n;value=n?numerator/n*100:null;break;}
 case 'impact':{const eligible=rows.filter(r=>isMovementType(r.type)&&['Aprovado','Aguardando aprovação regional','Em processamento','Concluído','Arquivado'].includes(r.status));const valid=eligible.filter(r=>finite(r.salary)&&finite(r.proposedSalary)&&Number(r.salary)>=0&&Number(r.proposedSalary)>=0);n=valid.length;excluded=eligible.length-n;value=n?valid.reduce((sum,r)=>sum+Number(r.proposedSalary)-Number(r.salary),0):null;break;}
 default:throw Error('Métrica inválida.');
 }
 return {value,sample:n,excluded,numerator,denominator};
}
export function dimensionValue(r,key){return ({regional:r.regionalApproval?.assigneeName||'Não solicitado',status:r.status,type:TYPES[r.type]?.label,area:r.area,company:r.currentCompany,competence:r.competence,createdMonth:r.created?.slice(0,7),responsible:processPosition(r)})[key]||'Não informado';}
export function reportErrors(c,p){const e=[];if(!hasPermission(p,'module.analytics'))e.push('Indicadores disponíveis somente para Master e Lideranças autorizados.');if(!DIMENSIONS[c.dimension])e.push('Escolha uma dimensão.');if(!METRICS[c.metric]||!allowedMetrics(p).some(([k])=>k===c.metric))e.push('Métrica não autorizada.');if(!['bars','line','donut','table','card'].includes(c.chart))e.push('Escolha uma visualização válida.');if(c.chart==='line'&&!DIMENSIONS[c.dimension]?.temporal)e.push('Linhas exigem Competência ou Mês de abertura.');if(c.chart==='donut'&&!['total','open','completed','overdue','blocked'].includes(c.metric))e.push('Use barras, tabela ou indicador para médias, taxas e valores monetários.');return e;}
export function aggregateReport(records,c,p,today=isoToday()){const errors=reportErrors(c,p);if(errors.length)return {errors,rows:[],total:null};const groups=new Map();for(const r of records){const key=dimensionValue(r,c.dimension);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}const rows=[...groups].map(([label,items])=>({label,records:items.length,...measure(items,c.metric,today)}));rows.sort(DIMENSIONS[c.dimension].temporal?(a,b)=>a.label.localeCompare(b.label):(a,b)=>(b.value??-Infinity)-(a.value??-Infinity)||a.label.localeCompare(b.label));return {errors:[],rows,total:measure(records,c.metric,today)};}
export const defaultReport=()=>({name:'Chamados por status',dimension:'status',metric:'total',chart:'bars'});

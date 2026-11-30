import {hasPermission,pagePermitted} from './access.mjs';
import {canSee} from './domain.mjs';
export const normalizeQuery=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim().slice(0,120);
const pages=[
 ['overview','Visão geral','Resumo dos processos do seu acesso','grid','inicio resumo tarefas'],
 ['requests','Requisições','Consultar chamados e tarefas da equipe','list','solicitacoes fila pedidos'],
 ['studies','Mesa de análise','Conferir estudos e preparar encaminhamentos','flask','dho parecer calcular salario'],
 ['approvals','Aprovações regionais','Revisar os casos direcionados a você','check','gestor aprovar regional'],
 ['workflow','Esteira de processos','Acompanhar as etapas dos chamados','move','fluxo etapas kanban'],
 ['control','Controle de processos','Consultar andamento e pendências','layers','gestao lideranca prazos'],
 ['analytics','Indicadores e relatórios','Explorar os resultados e montar indicadores','grid','graficos metricas analytics'],
 ['documents','Documentos','Consultar os anexos autorizados','folder','arquivos fichas anexos'],
 ['letters','Cartas de promoção','Preparar cartas após a movimentação','letter','cartas promover'],
 ['users','Gestão de usuários','Cadastrar pessoas e seus acessos','users','master email cadastro'],
 ['access','Perfis e permissões','Configurar telas, ações e dados','shield','master permissoes acesso'],
 ['history','Histórico e auditoria','Rever as alterações dos chamados','clock','eventos auditoria'],
 ['settings','Configurações','Consultar os parâmetros do ambiente','settings','regras ajustes tema']
];
export function searchQuickAccess(query,profile,records=[]){
 if(!profile||profile.active===false)return [];
 const q=normalizeQuery(query),match=text=>!q||normalizeQuery(text).includes(q);
 const result=pages.filter(([page])=>pagePermitted(page,profile)).filter(([,title,detail,,words])=>match(title+' '+detail+' '+words)).map(([page,title,detail,icon])=>({id:'page:'+page,kind:'page',page,title,detail,icon}));
 if(hasPermission(profile,'action.create')&&pagePermitted('requests',profile)&&match('Nova solicitação criar chamado formulário'))result.unshift({id:'action:new',kind:'action',action:'new',title:'Nova solicitação',detail:'Abrir um formulário de requisição',icon:'plus'});
 if(!q)return result.slice(0,6);
 const mayOpen=['requests','studies','approvals','control','workflow'].some(page=>pagePermitted(page,profile));
 const cases=mayOpen?records.filter(r=>canSee(r,profile)&&match([r.id,r.name,r.re].join(' '))).slice(0,8).map(r=>({id:'record:'+r.id,kind:'record',recordId:r.id,title:r.name,detail:r.id+' · RE '+r.re+' · '+r.status,icon:'file'})):[];
 return [...cases,...result].slice(0,12);
}

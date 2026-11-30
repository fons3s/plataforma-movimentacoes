import {ROLES} from './config.mjs';
// roles describes the usual area and seeds defaults; explicit grants are independent of role.
const operational=['DHO','ADP','SESMT','PCO','REQUISITANTE'],management=['MASTER','LIDERANCAS'];
export const PERMISSIONS={
 'module.overview':{label:'Visão geral',group:'Telas',roles:[...operational,...management,'REGIONAL']},
 'module.approvals':{label:'Aprovações regionais',group:'Telas',roles:['REGIONAL']},
 'action.regionalRequest':{label:'Encaminhar para aprovação regional',group:'Ações',roles:['DHO']},
 'action.regionalDecide':{label:'Aprovar ou devolver casos atribuídos',group:'Ações',roles:['REGIONAL']},
 'module.requests':{label:'Requisições',group:'Telas',roles:operational},
 'module.studies':{label:'Mesa de análise',group:'Telas',roles:['DHO']},
 'module.workflow':{label:'Esteira de processos',group:'Telas',roles:[...operational,'REGIONAL']},
 'module.documents':{label:'Documentos',group:'Telas',roles:[...operational,'REGIONAL']},
 'module.letters':{label:'Cartas de promoção',group:'Telas',roles:['DHO']},
 'module.history':{label:'Histórico dos chamados',group:'Telas',roles:[...operational,'REGIONAL']},
 'module.control':{label:'Controle de processos',group:'Telas',roles:management},
 'module.analytics':{label:'Indicadores e relatórios',group:'Telas',roles:management},
 'module.users':{label:'Gestão de usuários',group:'Telas',roles:['MASTER']},
 'module.access':{label:'Perfis e permissões',group:'Telas',roles:['MASTER']},
 'module.settings':{label:'Configurações',group:'Telas',roles:['MASTER']},
 'action.create':{label:'Criar solicitações',group:'Ações',roles:['DHO','REQUISITANTE']},
 'action.study':{label:'Editar estudos',group:'Ações',roles:['DHO']},
 'action.approve':{label:'Aprovar, reprovar e encaminhar internamente',group:'Ações',roles:['DHO']},
 'action.distribute':{label:'Distribuir para as áreas',group:'Ações',roles:['DHO']},
 'task.PCO':{label:'Tratar alocação PCO',group:'Ações',roles:['PCO']},
 'task.SESMT':{label:'Tratar agendamento e liberação ASO',group:'Ações',roles:['SESMT']},
 'task.ADP':{label:'Tratar processamento em folha',group:'Ações',roles:['ADP']},
 'action.complete':{label:'Concluir tarefas da própria área',group:'Ações',roles:['ADP','SESMT','PCO']},
 'action.message':{label:'Registrar devolutivas',group:'Ações',roles:['DHO','REQUISITANTE']},
 'action.attach':{label:'Adicionar e remover anexos',group:'Ações',roles:['DHO','REQUISITANTE']},
 'action.archive':{label:'Arquivar e restaurar chamados',group:'Ações',roles:['DHO']},
 'action.letter':{label:'Preparar cartas',group:'Ações',roles:['DHO']},
 'action.export':{label:'Exportar dados autorizados',group:'Ações',roles:[...operational,...management]},
 'action.buildReport':{label:'Criar e salvar indicadores personalizados',group:'Ações',roles:management},
 'data.admin':{label:'Visualizar processos administrativos',group:'Dados',roles:[...operational,...management,'REGIONAL']},
 'data.salary':{label:'Visualizar informações salariais',group:'Dados',roles:['DHO','ADP','REQUISITANTE','REGIONAL']},
 'data.finance':{label:'Visualizar indicadores financeiros agregados',group:'Dados',roles:management}
};
export const defaultPermissions=role=>Object.entries(PERMISSIONS).filter(([k,p])=>p.roles.includes(role)&&!(k==='data.finance'&&role==='LIDERANCAS')).map(([k])=>k);
export function hasPermission(p,key){const def=PERMISSIONS[key];if(!p||p.active===false||!def||!ROLES[p.role])return false;if(key==='data.admin'&&p.admin===false)return false;return (p.permissions||defaultPermissions(p.role)).includes(key);}
export const isManagement=p=>management.includes(p?.role);
export const pagePermitted=(page,p)=>hasPermission(p,`module.${page}`);
export function inScope(r,p){const s=p.scope||{};return (!s.companies?.length||s.companies.includes(r.currentCompany))&&(!s.areas?.length||s.areas.includes(r.area));}
export function accessSeed(){const profiles=Object.keys(ROLES).map(role=>({id:`base-${role}`,name:ROLES[role].label,role,permissions:defaultPermissions(role),builtIn:true}));profiles.push({id:'dho-operacional',name:'DHO · somente operacional',role:'DHO',permissions:defaultPermissions('DHO').filter(k=>k!=='data.admin'),builtIn:true});const users=Object.keys(ROLES).map(role=>({id:role==='REQUISITANTE'?'demo-requester':`demo-${role.toLowerCase()}`,name:role==='REQUISITANTE'?'Marina Costa':`${ROLES[role].label} · exemplo`,email:`${role.toLowerCase()}@exemplo.com.br`,profileId:`base-${role}`,active:true,scope:{companies:[],areas:[]},createdAt:new Date().toISOString()}));users.push({id:'demo-dho-operacional',name:'DHO Operacional · exemplo',email:'dho.operacional@exemplo.com.br',profileId:'dho-operacional',active:true,scope:{companies:[],areas:[]}});users.find(u=>u.id==='demo-regional').name='Mariana Rocha · Regional SP';users.push({id:'demo-regional-sul',name:'Bruno Lima · Regional Sul',email:'regional.sul@exemplo.com.br',profileId:'base-REGIONAL',active:true,scope:{companies:[],areas:[]}});return {profiles,users,accessEvents:[],reports:[]};}
export function resolveUser(db,id){const u=db.users?.find(x=>x.id===id),p=db.profiles?.find(x=>x.id===u?.profileId);if(!u?.active||!p||!ROLES[p.role])return null;return {userId:u.id,email:u.email,name:u.name,profileId:p.id,profileName:p.name,role:p.role,recordAccess:p.recordAccess||defaultRecordAccess(p.role),active:true,permissions:p.permissions.filter(k=>PERMISSIONS[k]),admin:p.permissions.includes('data.admin'),scope:structuredClone(u.scope||{})};}
export function validateUser(candidate,db,editingId=null){const e=[],email=String(candidate.email||'').trim().toLowerCase();if(!String(candidate.name||'').trim())e.push('Informe o nome.');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))e.push('Informe um e-mail válido.');if(db.users.some(u=>u.id!==editingId&&u.email.toLowerCase()===email))e.push('Este e-mail já está cadastrado, inclusive entre usuários inativos.');if(!db.profiles.some(p=>p.id===candidate.profileId))e.push('Escolha um perfil cadastrado.');const current=db.users.find(u=>u.id===editingId);if(current){const role=id=>db.profiles.find(p=>p.id===id)?.role;const losesMaster=current.active&&role(current.profileId)==='MASTER'&&(!candidate.active||role(candidate.profileId)!=='MASTER');if(losesMaster&&!db.users.some(u=>u.id!==editingId&&u.active&&role(u.profileId)==='MASTER'))e.push('Mantenha pelo menos um usuário Master ativo.');}return e;}
export const defaultRecordAccess=role=>role==='REQUISITANTE'?'own':role==='REGIONAL'?'assigned':['PCO','SESMT','ADP'].includes(role)?'tasks':'all';
export const taskAreas=p=>['PCO','SESMT','ADP'].filter(area=>hasPermission(p,'task.'+area));
export const taskArea=p=>taskAreas(p).includes(p?.workArea)?p.workArea:taskAreas(p)[0]||null;
export const PERMISSION_DEPENDENCIES={
 'module.studies':['data.salary'],'module.letters':['data.salary'],
 'action.study':['module.studies'],'action.approve':['module.studies','action.study'],
 'action.distribute':['module.studies'],'action.regionalRequest':['module.studies'],
 'action.regionalDecide':['module.approvals','data.salary'],
 'action.letter':['module.letters','data.salary'],'action.buildReport':['module.analytics'],
 'action.create':['module.requests'],'action.attach':['module.documents'],
 'action.complete':['module.requests'],
 'task.PCO':['module.requests','action.complete'],
 'task.SESMT':['module.requests','action.complete'],
 'task.ADP':['module.requests','action.complete','data.salary']
};
export function togglePermission(permissions,key,checked){
 const set=new Set(permissions);if(!PERMISSIONS[key])return [...set];
 if(checked){const add=k=>{set.add(k);for(const dep of PERMISSION_DEPENDENCIES[k]||[])if(!set.has(dep))add(dep);};add(key);}
 else{set.delete(key);let changed=true;while(changed){changed=false;for(const k of [...set])if((PERMISSION_DEPENDENCIES[k]||[]).some(dep=>!set.has(dep))){set.delete(k);changed=true;}}}
 return [...set];
}
export function validateProfile(candidate,db,editingId=null){
 const e=[],permissions=candidate.permissions||[];
 if(!candidate.name?.trim())e.push('Informe o nome do perfil.');
 if(db.profiles.some(p=>p.id!==editingId&&p.name.toLowerCase()===candidate.name?.trim().toLowerCase()))e.push('Este nome de perfil já existe.');
 if(!ROLES[candidate.role])e.push('Escolha um perfil de referência válido.');
 if(permissions.some(k=>!PERMISSIONS[k]))e.push('A lista contém permissões desconhecidas.');
 if(!permissions.includes('module.overview'))e.push('Mantenha a Visão geral habilitada.');
 if(permissions.includes('action.complete')&&!taskAreas(candidate).length)e.push('Selecione pelo menos uma área de trabalho: PCO, SESMT ou ADP.');
 if(candidate.recordAccess&&!['all','own','assigned','tasks'].includes(candidate.recordAccess))e.push('Escolha uma abrangência de chamados válida.');
 for(const k of permissions)for(const dep of PERMISSION_DEPENDENCIES[k]||[])if(!permissions.includes(dep))e.push(`Habilite ${PERMISSIONS[dep].label} para permitir ${PERMISSIONS[k].label.toLowerCase()}.`);
 if(candidate.role==='MASTER'&&['module.users','module.access'].some(k=>!permissions.includes(k)))e.push('Master deve manter Gestão de usuários e Perfis e permissões habilitados.');
 return [...new Set(e)];
}

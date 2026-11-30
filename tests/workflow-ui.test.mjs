import test from 'node:test';
import assert from 'node:assert/strict';
import {isoToday} from '../app/domain.mjs';
const nodes=Object.fromEntries(['#app','#overlay','#toast'].map(k=>[k,{innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelector:()=>null,querySelectorAll:()=>[]}]));
const handlers={},downloads=[];let saved;
globalThis.document={querySelector:s=>nodes[s]||null,body:{classList:{add(){},remove(){}}},activeElement:null,addEventListener:(event,fn)=>handlers[event]=fn,createElement:()=>({click(){downloads.push(this.download);}})};
globalThis.localStorage={getItem:()=>null,setItem:(k,v)=>saved=JSON.parse(v)};
globalThis.setTimeout=()=>0;
globalThis.FormData=class{constructor(form){this.data=form.values;}get(k){return this.data[k];}[Symbol.iterator](){return Object.entries(this.data)[Symbol.iterator]();}};
await import('../app/app.mjs');
function click(dataset){handlers.click({target:{closest:()=>({dataset,disabled:false})}});}
function change(id,value,extra={}){handlers.change({target:{id,value,dataset:{},...extra}});}
function form(id,values){nodes[id]={values,reportValidity:()=>true};}
function record(id){return saved.records.find(r=>r.id===id);}
test('salvar rascunho incompleto preserva zero e aprovação informa pendências',()=>{
 click({page:'studies'});click({studyId:'MOV-2026-0048'});
 form('#analysis-form',{hk:'',salary:'',vr:'0',opinion:'Análise inicial'});
 click({action:'save-analysis'});
 assert.equal(record('MOV-2026-0048').salary,null);assert.equal(record('MOV-2026-0048').vr,0);assert.equal(record('MOV-2026-0048').status,'Em análise');
 click({action:'approve'});assert.notEqual(record('MOV-2026-0048').status,'Aprovado');assert.ok(nodes['#app'].innerHTML.includes('Informe salários'));
});
test('anexo local pode ser consultado na página documentos sem erro de dependência',()=>{
 click({open:'MOV-2026-0048'});click({detailTab:'Documentos'});
 const file=new File(['documento fictício'],'apoio.pdf',{type:'application/pdf'});
 change('attach-file','',{files:[file]});
 assert.ok(record('MOV-2026-0048').documents.some(d=>d.name==='apoio.pdf'));
 click({action:'close'});click({page:'documents'});
 assert.ok(nodes['#app'].innerHTML.includes('apoio.pdf'));assert.ok(nodes['#app'].innerHTML.includes('Disponível nesta sessão'));
});
test('SESMT registra agendamento sem concluir e depois libera ASO',()=>{
 change('profile','SESMT');click({action:'area-open',id:'MOV-2026-0045'});
 assert.ok(nodes['#overlay'].innerHTML.includes('id="task-form"'));
 form('#task-form',{state:'Em andamento',assignee:'Analista SESMT',due:isoToday(),scheduledDate:isoToday(),clinic:'Clínica fictícia',blockReason:''});
 click({action:'save-task'});
 assert.equal(record('MOV-2026-0045').tasks.SESMT.done,false);assert.equal(record('MOV-2026-0045').aso,'Agendado');assert.equal(record('MOV-2026-0045').tasks.PCO,undefined);
 click({action:'stage-form'});form('#stage-form',{aso:'Liberado',asoDate:isoToday(),clinic:'Clínica fictícia',note:'ASO conferido'});click({action:'confirm-stage'});
 assert.equal(record('MOV-2026-0045').tasks.SESMT.done,true);assert.equal(record('MOV-2026-0045').tasks.PCO.source,'aso-release');assert.equal(record('MOV-2026-0045').tasks.PCO.done,false);assert.equal(record('MOV-2026-0045').status,'Em processamento');
 click({action:'close'});click({page:'requests'});assert.ok(!nodes['#app'].innerHTML.includes('Beatriz Santos'));
 click({queue:'Concluídas pela área'});assert.ok(nodes['#app'].innerHTML.includes('Beatriz Santos'));
});
test('PCO exige motivo de pendência e conclui a própria tarefa sem encerrar o chamado',()=>{
 change('profile','PCO');click({open:'MOV-2026-0038'});click({action:'task-dialog'});
 form('#task-form',{state:'Com pendência',assignee:'PCO teste',due:'',blockReason:''});click({action:'save-task'});
 assert.equal(record('MOV-2026-0038').tasks.PCO.state,'pending');assert.match(nodes['#toast'].textContent,/motivo/);
 form('#task-form',{state:'Com pendência',assignee:'PCO teste',due:isoToday(),blockReason:'Confirmar centro de custo'});click({action:'save-task'});
 assert.equal(record('MOV-2026-0038').tasks.PCO.state,'blocked');
 click({action:'stage-form'});form('#stage-form',{allocation:'Posto de demonstração',company:'Empresa Alfa',note:'Centro de custo validado'});click({action:'confirm-stage'});
 assert.equal(record('MOV-2026-0038').tasks.PCO.done,true);assert.equal(record('MOV-2026-0038').status,'Em processamento');assert.equal(record('MOV-2026-0038').proposedSite,'Posto de demonstração');
});
test('ADP rejeita divergência salarial, aceita retroativo zero e registra conclusão',()=>{
 change('profile','ADP');click({open:'MOV-2026-0043'});click({action:'stage-form'});
 const values={appliedDate:isoToday(),salaryCheck:'2500',retroCheck:'0',allocation:'Contrato Aurora',note:'Referência de demonstração'};
 form('#stage-form',values);click({action:'confirm-stage'});assert.equal(record('MOV-2026-0043').tasks.ADP.done,false);assert.match(nodes['#toast'].textContent,/diverge/);
 form('#stage-form',{...values,salaryCheck:'2680'});click({action:'confirm-stage'});
 assert.equal(record('MOV-2026-0043').status,'Concluído');assert.equal(record('MOV-2026-0043').appliedRetro,0);assert.equal(record('MOV-2026-0043').letterReady,true);
});
test('consulta salarial usa resultado próprio e não pode ser distribuída como movimentação',()=>{
 change('profile','DHO');click({page:'studies'});click({studyId:'CNS-2026-0012'});
 assert.ok(nodes['#app'].innerHTML.includes('name="researchedSalary"'));assert.ok(!nodes['#app'].innerHTML.includes('name="hk"'));
 form('#analysis-form',{researchedSalary:'4500',salaryRange:'4000–5000',queryObservation:'Referência demonstrativa',opinion:'Consulta validada'});click({action:'approve'});
 assert.equal(record('CNS-2026-0012').status,'Aprovado');assert.ok(nodes['#app'].innerHTML.includes('Concluir atendimento'));assert.ok(!nodes['#app'].innerHTML.includes('data-action="study-batch"'));
});
test('carta mantém benefícios zero e impede alterar cargo e salário aprovado',()=>{
 click({open:'MOV-2026-0042'});click({detailTab:'Carta'});
 assert.ok(nodes['#overlay'].innerHTML.includes('readonly name="transport" type="number" value="0"'));
 assert.ok(nodes['#overlay'].innerHTML.includes('readonly name="proposedSalary"'));
 form('#letter-form',{manager:'Gestor teste',director:'Diretor teste',effectiveDate:'2026-11-01',proposedJob:'Outro cargo',proposedSalary:'9999',vr:'0',va:'0',transport:'0'});
 click({action:'save-letter'});assert.equal(record('MOV-2026-0042').proposedSalary,2680);assert.match(nodes['#toast'].textContent,/estudo aprovado/);
});
test('formulário recebe ficha PDF declarada e mantém campos do processo escolhido',()=>{
 click({action:'close'});click({action:'new'});click({type:'operacional'});click({action:'form-next'});
 form('#request-form',{name:'Colaborador fictício',re:'008811',requester:'Marina Costa',email:'marina@example.com',requesterJob:'Gestora',phone:'',currentCompany:'Empresa Alfa',area:'Operações',manager:'Gestor teste',created:isoToday(),subtype:'Promoção',currentJob:'Vigilante',proposedJob:'Vigilante Líder',currentSite:'Posto A',proposedSite:'Posto B',salary:'2250',proposedSalary:'2680',budget:'Sim',period:'1º período',retroStart:'',cnv:'Não',reason:'Justificativa de demonstração'});
 click({action:'form-next'});change('wizard-kind','Ficha de movimentação');change('wizard-files','',{files:[new File(['ficha fictícia'],'ficha.pdf',{type:'application/pdf'})]});
 assert.ok(!nodes['#overlay'].innerHTML.includes('undefined'));click({action:'submit-request'});
 const r=saved.records.find(r=>r.name==='Colaborador fictício');assert.ok(r);assert.equal(r.re,'008811');assert.equal(r.documents[0].kind,'Ficha de movimentação');assert.equal(r.documents[0].name,'ficha.pdf');assert.equal(r.status,'Recebido');assert.equal(r.requesterJob,'Gestora');assert.equal(r.managerJob,undefined);
});

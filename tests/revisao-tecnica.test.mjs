import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../app/seed.mjs';
import {accessSeed} from '../app/access.mjs';
import {docVisible} from '../app/domain.mjs';
import {calculateMovement} from '../app/calculation.mjs';
import {createLocalId} from '../app/identity.mjs';
import {date,dateTime,month,money,pageWindow,compareText,isoDate} from '../app/format.mjs';

const initial={...seed(),...accessSeed()};
initial.lastUserId='demo-master';
const payload='<img/src=x/onerror=alert(1)>@a.b';
initial.users.find(u=>u.id==='demo-pco').email=payload;
const nodes=Object.fromEntries(['#app','#overlay','#toast'].map(k=>[k,{innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelector:()=>null,querySelectorAll:()=>[]}]));
const handlers={};let saved,writes=0;
globalThis.document={querySelector:s=>nodes[s]||null,body:{classList:{add(){},remove(){}}},activeElement:null,addEventListener:(name,fn)=>handlers[name]=fn,createElement:()=>({click(){}})};
globalThis.localStorage={getItem:()=>JSON.stringify(initial),setItem:(k,v)=>{writes++;saved=JSON.parse(v);}};
globalThis.setTimeout=()=>0;
const {safeCell}=await import('../app/export.mjs');
const {LocalRepository}=await import('../app/repository.mjs');
await import('../app/app.mjs');
const click=dataset=>handlers.click({target:{closest:()=>({dataset,disabled:false})}});
const change=(id,value,extra={})=>handlers.change({target:{id,value,dataset:{},...extra}});

test('e-mail e nome informados pelo usuário não viram HTML nas janelas de confirmação',()=>{
 click({page:'users'});click({action:'user-toggle',id:'demo-pco'});
 assert.ok(!nodes['#overlay'].innerHTML.includes('<img/src'));
 assert.ok(nodes['#overlay'].innerHTML.includes('&lt;img/src'));
 click({action:'close'});
});
test('anexo restrito a DHO e ADP não fica visível ao requisitante',()=>{
 change('profile','DHO');click({open:'MOV-2026-0048'});click({detailTab:'Documentos'});
 nodes['#doc-audience']={value:'private'};
 change('attach-file','',{files:[new File(['x'],'interno.pdf',{type:'application/pdf'})]});
 const doc=saved.records.find(r=>r.id==='MOV-2026-0048').documents.find(d=>d.name==='interno.pdf');
 assert.deepEqual(doc.audience,['DHO','ADP']);
 assert.equal(docVisible(doc,{role:'REQUISITANTE'}),false);
 assert.equal(docVisible(doc,{role:'ADP'}),true);
 delete nodes['#doc-audience'];click({action:'close'});
});
test('retroativo informado pelo requisitante fica pendente em vez de ser tratado como inexistente',()=>{
 const c=calculateMovement({type:'operacional',salary:1000,proposedSalary:1100,retroStart:'2026-10-01',retroDays:null});
 assert.equal(c.retro.enabled,null);assert.equal(c.retro.total,null);
 assert.equal(calculateMovement({type:'operacional',salary:1000,proposedSalary:1100,retroDays:0}).retro.total,0);
});
test('números negativos seguem numéricos no CSV; texto com cara de fórmula é neutralizado',()=>{
 assert.equal(safeCell(-10),'-10');assert.equal(safeCell('=SOMA(A1)'),"'=SOMA(A1)");assert.equal(safeCell('-5'),"'-5");assert.equal(safeCell(null),'');
});
test('agrupar gravações produz uma única escrita no armazenamento',()=>{
 const repo=new LocalRepository();writes=0;
 repo.batch(()=>{repo.persist();repo.batch(()=>repo.persist());repo.persist();assert.equal(writes,0);});
 assert.equal(writes,1);
});
test('o registro técnico local tem limite e os eventos do chamado são preservados',()=>{
 const repo=new LocalRepository(),r=repo.records[0],before=r.events.length;
 repo.batch(()=>{for(let i=0;i<600;i++)repo.event(r,'carga','teste');});
 assert.equal(repo.state.logs.length,500);assert.equal(r.events.length,before+600);
});
test('paginação mostra só as páginas próximas, em qualquer volume',()=>{
 assert.deepEqual(pageWindow(1,1),[1]);
 assert.deepEqual(pageWindow(1,100),[1,2,3,null,100]);
 assert.deepEqual(pageWindow(50,100),[1,null,48,49,50,51,52,null,100]);
 assert.deepEqual(pageWindow(100,100),[1,null,98,99,100]);
});
test('formatadores mantêm o padrão brasileiro e não exibem data inválida',()=>{
 assert.equal(date('2026-11-05'),'05/11/2026');assert.equal(date(''),'—');assert.equal(date('sem-data'),'—');
 assert.equal(dateTime('sem-data'),'—');assert.equal(month('2026-11'),'nov de 2026');assert.equal(month('xx'),'—');
 assert.equal(money(1234.5).replace(/\s/g,' '),'R$ 1.234,50');assert.equal(money(null).replace(/\s/g,' '),'R$ 0,00');
 assert.equal(isoDate(new Date('2026-11-01T02:00:00Z')),'2026-10-31');assert.equal(compareText('a','b'),-1);
});
test('identificador local usa criptografia e recusa navegador sem geração segura',()=>{
 assert.equal(createLocalId({randomUUID:()=>'abc'}),'abc');
 const id=createLocalId({getRandomValues:b=>b.fill(171)});
 assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.throws(()=>createLocalId({}),/segura/);
});

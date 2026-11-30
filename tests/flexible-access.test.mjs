import test from 'node:test';
import assert from 'node:assert/strict';
import {ROLES} from '../app/config.mjs';
import {PERMISSIONS,accessSeed,resolveUser,defaultPermissions,validateProfile,hasPermission,togglePermission,taskAreas} from '../app/access.mjs';
import {seed} from '../app/seed.mjs';
import {canAct,canSee,projectRecord} from '../app/domain.mjs';
import {mayDecideRegional} from '../app/regional.mjs';
const data=()=>({...seed(),...accessSeed()});
test('todas as permissões podem ser concedidas a todas as referências, sem alterar padrões',()=>{
 for(const role of Object.keys(ROLES)){
  for(const permission of Object.keys(PERMISSIONS))assert.equal(hasPermission({role,permissions:[permission]},permission),true,role+':'+permission);
  const permissions=Object.keys(PERMISSIONS);
  assert.deepEqual(validateProfile({name:'Completo '+role,role,permissions},accessSeed()),[]);
 }
 assert.equal(defaultPermissions('LIDERANCAS').includes('module.letters'),false);
 assert.equal(defaultPermissions('SESMT').includes('data.salary'),false);
 assert.equal(defaultPermissions('PCO').includes('data.salary'),false);
});
test('produção de cartas em Lideranças habilita tela e salários, sem conceder análise',()=>{
 const db=data(),p=db.profiles.find(p=>p.role==='LIDERANCAS');p.permissions=togglePermission(p.permissions,'action.letter',true);
 const user=resolveUser(db,'demo-liderancas'),r=db.records.find(r=>r.id==='MOV-2026-0042');
 assert.equal(hasPermission(user,'module.letters'),true);assert.equal(hasPermission(user,'data.salary'),true);
 assert.equal(canAct(r,user,'letter'),true);assert.equal(projectRecord(r,user).proposedSalary,2680);
 assert.equal(hasPermission(user,'module.studies'),false);assert.equal(canAct(db.records[0],user,'approve'),false);
 p.permissions=togglePermission(p.permissions,'data.salary',false);const revoked=resolveUser(db,'demo-liderancas');
 assert.equal(canAct(r,revoked,'letter'),false);assert.equal(projectRecord(r,revoked).salary,undefined);
});
test('escopo e abrangência continuam valendo com funções de outras áreas',()=>{
 const db=data(),p=db.profiles.find(p=>p.role==='LIDERANCAS');p.permissions=togglePermission(p.permissions,'action.letter',true);
 const user=resolveUser(db,'demo-liderancas'),r=db.records.find(r=>r.id==='MOV-2026-0042');
 assert.equal(canAct(r,{...user,scope:{areas:['Outra área']}},'letter'),false);
 assert.equal(canSee(r,{...user,recordAccess:'own'}),false);
 assert.equal(canSee({...r,owner:user.userId},{...user,recordAccess:'own'}),true);
});
test('filas e decisões delegadas seguem tarefa e atribuição, não o nome do perfil',()=>{
 const db=data(),base=resolveUser(db,'demo-liderancas');let permissions=togglePermission(base.permissions,'task.PCO',true);
 permissions=togglePermission(permissions,'task.SESMT',true);const user={...base,permissions,workArea:'PCO'};
 const r=db.records.find(r=>r.id==='MOV-2026-0038');assert.deepEqual(taskAreas(user),['PCO','SESMT']);assert.equal(canAct(r,user,'complete'),true);
 assert.equal(canAct(db.records.find(r=>r.id==='MOV-2026-0045'),{...user,workArea:'SESMT'},'complete'),true);
 const revoked={...user,permissions:togglePermission(user.permissions,'action.complete',false)};assert.deepEqual(taskAreas(revoked),[]);assert.equal(canAct(r,revoked,'complete'),false);
 const pending=db.records.find(r=>r.id==='MOV-2026-0036');const regional={...base,permissions:togglePermission(base.permissions,'action.regionalDecide',true)};
 assert.equal(mayDecideRegional(pending,regional),false);pending.regionalApproval.assigneeId=regional.userId;assert.equal(mayDecideRegional(pending,regional),true);
});

const initial=data();initial.lastUserId='demo-master';let saved;
const nodes=Object.fromEntries(['#app','#overlay','#toast'].map(k=>[k,{innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelector:()=>null,querySelectorAll:()=>[]}]));
const handlers={};
globalThis.document={querySelector:s=>nodes[s]||null,body:{classList:{add(){},remove(){}}},activeElement:null,addEventListener:(name,fn)=>handlers[name]=fn};
globalThis.localStorage={getItem:()=>JSON.stringify(initial),setItem:(k,v)=>saved=JSON.parse(v)};
globalThis.setTimeout=()=>0;
globalThis.FormData=class{constructor(f){this.values=f.values;}get(k){return this.values[k]??null;}getAll(k){const v=this.values[k];return v==null?[]:Array.isArray(v)?v:[v];}[Symbol.iterator](){return Object.entries(this.values)[Symbol.iterator]();}};
await import('../app/app.mjs');
const click=dataset=>handlers.click({target:{closest:()=>({dataset,disabled:false})}});
const change=(id,value)=>handlers.change({target:{id,value,dataset:{}}});
const form=(id,values)=>nodes[id]={values,reportValidity:()=>true};
test('Master vê catálogo completo ao copiar Lideranças e pode salvar produção de cartas',()=>{
 click({page:'access'});click({action:'profile-copy',id:'base-LIDERANCAS'});
 for(const key of Object.keys(PERMISSIONS))assert.ok(nodes['#overlay'].innerHTML.includes('value="'+key+'"'),key);
 assert.match(nodes['#overlay'].innerHTML,/Uso habitual: DHO/);assert.match(nodes['#overlay'].innerHTML,/Uso habitual: SESMT/);
 form('#profile-form',{name:'Liderança com cartas',permissions:defaultPermissions('LIDERANCAS'),recordAccess:'all'});
 handlers.change({target:{id:'',dataset:{permission:'action.letter'},checked:true}});
 assert.match(nodes['#overlay'].innerHTML,/value="action.letter" checked/);assert.match(nodes['#overlay'].innerHTML,/value="module.letters" checked/);assert.match(nodes['#overlay'].innerHTML,/value="data.salary" checked/);
 form('#profile-form',{name:'Liderança com cartas',permissions:[...defaultPermissions('LIDERANCAS'),'module.letters','data.salary','action.letter'],recordAccess:'all'});
 click({action:'profile-save'});assert.ok(saved.profiles.find(p=>p.name==='Liderança com cartas'));
});
test('usuário Lideranças com o perfil novo prepara carta, sem receber a mesa de análise',()=>{
 const profile=saved.profiles.find(p=>p.name==='Liderança com cartas');click({page:'users'});click({action:'user-edit',id:'demo-liderancas'});
 form('#user-form',{name:'Líder de teste',email:'liderancas@exemplo.com.br',profileId:profile.id,active:'true',companiesMode:'all',areasMode:'all'});click({action:'user-save'});
 change('profile','demo-liderancas');assert.match(nodes['#app'].innerHTML,/data-page="letters"/);assert.ok(!nodes['#app'].innerHTML.includes('data-page="studies"'));
 click({page:'letters'});click({action:'open-letter',id:'MOV-2026-0042'});assert.match(nodes['#overlay'].innerHTML,/id="letter-form"/);
 form('#letter-form',{manager:'Gestor fictício',director:'Diretor fictício',effectiveDate:'2026-10-01',proposedJob:'Vigilante Líder',proposedSalary:'2680',vr:'32',va:'205.91',transport:'0'});
 click({action:'save-letter'});assert.equal(saved.records.find(r=>r.id==='MOV-2026-0042').letterGenerated,true);assert.match(nodes['#overlay'].innerHTML,/Imprimir \/ salvar PDF/);
});

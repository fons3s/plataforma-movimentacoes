import test from 'node:test';
import assert from 'node:assert/strict';
const nodes=Object.fromEntries(['#app','#overlay','#toast','#calc-live','#calc-simulation-results','#calc-simulation-breakdown'].map(k=>[k,{innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelector:()=>null,querySelectorAll:()=>[]}]));
const handlers={};let saved;
globalThis.document={querySelector:s=>nodes[s]||null,body:{classList:{add(){},remove(){}}},activeElement:null,addEventListener:(name,fn)=>handlers[name]=fn};
globalThis.localStorage={getItem:()=>null,setItem:(k,v)=>saved=JSON.parse(v)};
globalThis.setTimeout=()=>0;
globalThis.FormData=class{constructor(form){this.data=form.values;}get(k){return this.data[k]??null;}[Symbol.iterator](){return Object.entries(this.data)[Symbol.iterator]();}};
await import('../app/app.mjs');
const click=dataset=>handlers.click({target:{closest:()=>({dataset,disabled:false})}});
const change=(id,value)=>handlers.change({target:{id,value,dataset:{}}});
const form=(id,values)=>nodes[id]={id:id.slice(1),values,reportValidity:()=>true};
const record=()=>saved.records.find(r=>r.demoCalculation);
test('atalho abre exemplo; simulação recalcula e fechar não grava nos registros',()=>{
  click({page:'studies'});click({action:'calc-demo'});assert.match(nodes['#app'].innerHTML,/Helena Costa/);assert.match(nodes['#app'].innerHTML,/Memória de cálculo/);
  const before=structuredClone(saved);click({action:'calc-simulate'});assert.match(nodes['#overlay'].innerHTML,/Esta simulação não salva/);
  form('#calculation-simulation',{proposedSalary:'3100','calc.retro.enabled':'true','calc.retro.divisor':'30'});
  handlers.input({target:{name:'proposedSalary',closest:()=>nodes['#calculation-simulation']}});
  assert.match(nodes['#calc-simulation-results'].innerHTML,/776,09/);assert.match(nodes['#calc-simulation-results'].innerHTML,/382,05/);
  click({action:'close'});assert.deepEqual(saved,before);delete nodes['#calculation-simulation'];
});
test('rascunho registra base e origem; aprovação preserva o cálculo e exibe a memória',()=>{
  form('#analysis-form',{proposedSalary:'3000','calc.retro.enabled':'true','calc.retro.divisor':'30'});
  click({action:'save-analysis'});assert.equal(record().proposedSalary,3000);assert.equal(record().calculation.sources.salary.kind,'manual');
  assert.equal(record().calculationSnapshot,undefined);assert.equal(record().analysisRevision,2);
  click({action:'approve'});assert.equal(record().status,'Aprovado');assert.equal(record().calculationSnapshot.result.monthlyDelta,67609);assert.equal(record().calculationSnapshot.result.retro.total,33205);
  assert.match(nodes['#app'].innerHTML,/Versão 3 preservada/);assert.match(nodes['#app'].innerHTML,/Memória de cálculo/);
});
test('revisão de rascunho invalida aprovação e não mantém fotografia antiga',()=>{
  form('#analysis-form',{proposedSalary:'3200','calc.retro.enabled':'true','calc.retro.divisor':'30'});
  click({action:'save-analysis'});assert.equal(record().status,'Em análise');assert.equal(record().calculationSnapshot,undefined);assert.equal(record().approvalRevision,undefined);
  delete nodes['#analysis-form'];
});
test('PCO e SESMT não recebem memória nem conseguem abrir simulação por ação direta',()=>{
  for(const role of ['PCO','SESMT']){change('profile',role);click({open:'MOV-2026-0038'});assert.ok(!nodes['#overlay'].innerHTML.includes('Memória de cálculo'));assert.ok(!nodes['#overlay'].innerHTML.includes('calc-simulate'));const before=nodes['#overlay'].innerHTML;click({action:'calc-simulate'});assert.equal(nodes['#overlay'].innerHTML,before);assert.match(nodes['#toast'].textContent,/indisponível/);click({action:'close'});}
});

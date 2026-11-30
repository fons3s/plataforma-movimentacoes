import test from 'node:test';
import assert from 'node:assert/strict';
import {cents,prorate,calculateMovement,calculationInputs,calculationResult,applyCalculationValues,freezeCalculation} from '../app/calculation.mjs';
import {seed} from '../app/seed.mjs';
import {projectRecord,exportRow} from '../app/domain.mjs';
import {accessSeed,resolveUser} from '../app/access.mjs';
import {requestRegional,decideRegional} from '../app/regional.mjs';
import {LocalRepository} from '../app/repository.mjs';
const example=()=>structuredClone(seed().records.find(r=>r.demoCalculation));

test('exemplo: salário 400, benefícios 176,09, mensal 576,09 e retroativo 282,05',()=>{
  const c=calculateMovement(example());
  assert.equal(c.salary.delta,40000);assert.equal(c.salary.percent,16);
  assert.deepEqual(c.benefits.map(b=>b.delta),[13200,4409,0]);
  assert.equal(c.benefitDelta,17609);assert.equal(c.monthlyDelta,57609);
  assert.deepEqual(c.retro.items.map(i=>i.value),[20000,6000,2205]);
  assert.equal(c.retro.total,28205);assert.deepEqual(c.issues,[]);
});
test('arredonda centavos por item sem erro de ponto flutuante e preserva redução',()=>{
  assert.equal(cents('205.91'),20591);assert.equal(cents('0'),0);assert.equal(cents(''),null);assert.equal(cents('-1'),null);assert.equal(cents('1.001'),null);
  assert.equal(prorate(4409,15,30),2205);assert.equal(prorate(-4409,15,30),-2205);
  const r=example();r.proposedSalary=2400;const c=calculateMovement(r);assert.equal(c.salary.delta,-10000);assert.equal(c.salary.percent,-4);assert.equal(c.retro.items[0].value,-5000);
});
test('ausência não vira zero, salário base zero não gera percentual infinito',()=>{
  const r=example();r.calculation.benefits.va.current=null;
  let c=calculateMovement(r);assert.equal(c.benefitDelta,null);assert.equal(c.monthlyDelta,null);assert.equal(c.retro.total,null);
  r.salary=0;c=calculateMovement(r);assert.equal(c.salary.percent,null);assert.equal(c.salary.delta,290000);
  r.salary=null;c=calculateMovement(r);assert.equal(c.salary.delta,null);assert.equal(c.retro.total,null);
});
test('benefício diário leva em conta valores e quantidades distintos',()=>{
  const r=example();r.calculation.benefits.vr.proposedQuantity=20;
  const b=calculateMovement(r).benefits[0];assert.equal(b.currentTotal,57200);assert.equal(b.proposedTotal,64000);assert.equal(b.delta,6800);
});
test('retroativo sem aplicação é zero; aplicação desconhecida permanece pendente',()=>{
  let r=example();r.calculation.retro.enabled=false;assert.equal(calculateMovement(r).retro.total,0);
  r=applyCalculationValues(r,{'calc.retro.enabled':''});assert.equal(calculationInputs(r).retro.enabled,null);assert.equal(calculateMovement(r).retro.total,null);
});
test('retroativo rejeita divisor vazio, período invertido e dias fora do período',()=>{
  for(const changes of [{'calc.retro.divisor':''},{'calc.retro.end':'2026-09-30'},{retroDays:'16'},{'calc.retro.benefitDays':'16'},{retroDays:'1.5'}]){
    const r=applyCalculationValues(example(),changes),c=calculateMovement(r);assert.equal(c.retro.total,null);assert.ok(c.issues.length);
  }
});
test('retirar benefícios do retroativo não altera o cálculo mensal',()=>{
  const r=example();r.calculation.benefits.vr.includeRetro=false;r.calculation.benefits.va.includeRetro=false;
  const c=calculateMovement(r);assert.equal(c.retro.total,20000);assert.equal(c.monthlyDelta,57609);
});
test('adaptador mantém ausência, preserva dados fora do formulário e atualiza origem',()=>{
  const r=example(),copy=structuredClone(r),updated=applyCalculationValues(r,{proposedSalary:'3000','calc.va.current':'','calc.retro.divisor':'30'},'2026-10-21T13:00:00Z');
  assert.deepEqual(r,copy);assert.equal(updated.vr,32);assert.equal(updated.proposedSalary,3000);assert.equal(updated.calculation.benefits.va.current,null);
  assert.equal(updated.calculation.sources.salary.kind,'manual');assert.equal(updated.calculation.sources.benefits.kind,'manual');assert.equal(updated.calculation.sources.retro.kind,'simulation');
});
test('fotografia da aprovação é imutável e uma nova versão calcula novamente',()=>{
  const r=example();r.calculationSnapshot=freezeCalculation(r);const snapshot=structuredClone(r.calculationSnapshot);
  r.proposedSalary=3100;assert.equal(calculationResult(r).salary.proposed,290000);
  r.analysisRevision++;assert.equal(calculationResult(r).salary.proposed,310000);assert.deepEqual(r.calculationSnapshot,snapshot);
});
test('regional recebe fotografia profunda da memória e devolução permite nova versão',()=>{
  const db={...seed(),...accessSeed()},r=db.records.find(r=>r.demoCalculation),dho=resolveUser(db,'demo-dho'),regional=resolveUser(db,'demo-regional');
  r.status='Aprovado';r.calculationSnapshot=freezeCalculation(r);requestRegional(r,dho,db,{assigneeId:regional.userId,note:'Conferir a memória.'});
  const s=structuredClone(r.regionalApproval.snapshot);
  r.calculation.benefits.vr.current=1;assert.deepEqual(r.regionalApproval.snapshot,s);
  decideRegional(r,regional,'returned','Conferir dias');assert.equal(r.status,'Em análise');assert.equal(r.tasks.SESMT,undefined);
});
test('projeções e exportações removem memória, origens e valores de PCO, SESMT e liderança',()=>{
  const db={...seed(),...accessSeed()},r=example();r.tasks={PCO:{done:false},SESMT:{done:false},ADP:{done:false}};r.calculationSnapshot=freezeCalculation(r);
  r.calculation.sources.benefits.reference='REFERENCIA_FINANCEIRA_RESTRITA';
  for(const role of ['pco','sesmt','master','liderancas']){const p=projectRecord(r,resolveUser(db,'demo-'+role));assert.ok(p);assert.equal(p.calculation,undefined);assert.equal(p.calculationSnapshot,undefined);assert.equal(p.salary,undefined);assert.ok(!JSON.stringify(p).includes('REFERENCIA_FINANCEIRA_RESTRITA'));}
  for(const dest of ['PCO','SESMT']){const e=exportRow(r,dest);assert.equal(e.retroValue,undefined);assert.equal(e.salary,undefined);assert.equal(e.calculation,undefined);}
  assert.equal(exportRow(r,'ADP').retroValue,282.05);assert.equal(exportRow(r,'ADP').difference,400);
  const requester=projectRecord(r,resolveUser(db,'demo-requester'));assert.equal(requester.calculation,undefined);assert.equal(requester.calculationSummary.retroTotal,28205);
});
test('migração acrescenta apenas exemplo novo, respeita colisão de ID e não duplica',()=>{
  const old={...seed(),...accessSeed(),migrations:{regionalV4:true}};old.records=old.records.filter(r=>!r.demoCalculation);old.records.push({id:'MOV-2026-0049',name:'Registro já existente',status:'Concluído',salary:7777});const before=structuredClone(old.records);
  let persisted=JSON.stringify(old);globalThis.localStorage={getItem:()=>persisted,setItem:(k,v)=>persisted=v};
  let repo=new LocalRepository();assert.deepEqual(repo.records.filter(r=>!r.demoCalculation),before);assert.equal(repo.records.find(r=>r.demoCalculation).id,'MOV-2026-0050');
  repo=new LocalRepository();assert.equal(repo.records.filter(r=>r.demoCalculation).length,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../app/seed.mjs';
import {accessSeed,resolveUser} from '../app/access.mjs';
import {canAct,validateDistribution,projectRecord} from '../app/domain.mjs';
import {areaTask,stageErrors} from '../app/work.mjs';
import {asoReleased,areaDependency,releasePco,migrateSequentialWorkflow} from '../app/workflow.mjs';
import {requestRegional,decideRegional} from '../app/regional.mjs';
import {processPosition} from '../app/analytics.mjs';
const fixture=()=>{const db={...seed(),...accessSeed()};return {db,r:db.records.find(r=>r.id==='MOV-2026-0044'),dho:resolveUser(db,'demo-dho'),sesmt:resolveUser(db,'demo-sesmt'),pco:resolveUser(db,'demo-pco'),regional:resolveUser(db,'demo-regional')};};
test('regional aprova somente para SESMT; PCO aguarda ASO mesmo com exceção aprovada',()=>{
 const {db,r,dho,regional}=fixture();requestRegional(r,dho,db,{assigneeId:regional.userId,note:'Análise aprovada'});decideRegional(r,regional,'approved');
 assert.equal(r.tasks.SESMT.source,'regional-approval');assert.equal(r.tasks.PCO,undefined);assert.equal(processPosition(r),'SESMT');
 r.exception=true;assert.ok(validateDistribution(r,'PCO').some(e=>e.includes('ASO')));assert.throws(()=>releasePco(r),/ASO/);
});
test('agendamento e conclusão sem liberação não abrem PCO',()=>{
 const {r}=fixture();r.status='Em processamento';r.tasks.SESMT={done:false,scheduledDate:'2026-10-22'};r.aso='Agendado';
 assert.equal(asoReleased(r),false);assert.throws(()=>releasePco(r));
 r.tasks.SESMT.done=true;assert.equal(asoReleased(r),false);assert.throws(()=>releasePco(r));
});
test('liberação cria uma única tarefa PCO e permite atuar sem informações salariais',()=>{
 const {r,pco}=fixture();r.status='Em processamento';r.tasks.SESMT={done:true,completedAt:'2026-10-21T15:00:00Z'};r.aso='Liberado';
 assert.equal(releasePco(r,{now:'2026-10-21T15:00:00Z'}),true);assert.equal(releasePco(r),false);
 assert.equal(r.tasks.PCO.source,'aso-release');assert.equal(canAct(r,pco,'complete'),true);assert.equal(processPosition(r),'PCO');
 const projected=projectRecord(r,pco);assert.equal(projected.salary,undefined);assert.equal(projected.calculation,undefined);
});
test('PCO legado não pode iniciar, editar ou concluir antes do ASO',()=>{
 const {r,pco}=fixture();r.status='Em processamento';r.tasks={PCO:{done:false,state:'pending'},SESMT:{done:false}};
 assert.equal(areaTask(r,'PCO').key,'blocked');assert.equal(areaTask(r,'PCO').canWork,false);assert.equal(canAct(r,pco,'complete'),false);
 assert.ok(stageErrors(r,'PCO',{allocation:'Posto',company:'Empresa Alfa',note:'Conferido'}).some(e=>e.includes('ASO')));
 assert.equal(processPosition(r),'SESMT');
});
test('ADP depende da confirmação do PCO depois da liberação do ASO',()=>{
 const {r}=fixture();r.status='Em processamento';r.tasks={SESMT:{done:true}};r.aso='Liberado';releasePco(r);
 assert.ok(validateDistribution(r,'ADP').some(e=>e.includes('PCO')));r.tasks.PCO.done=true;
 assert.deepEqual(validateDistribution(r,'ADP'),[]);assert.equal(processPosition(r),'DHO · envio ao ADP');
 r.tasks.ADP={done:false};assert.equal(processPosition(r),'ADP');
});
test('migração preserva validação antiga e histórico sem alterar casos encerrados',()=>{
 const {r}=fixture();r.status='Em processamento';r.tasks={PCO:{done:true,completedAt:'2026-10-19T15:00:00Z',allocation:'Posto anterior'},SESMT:{done:false}};
 const closed={...structuredClone(r),id:'concluido',status:'Concluído'},before=structuredClone(closed),oldPco=structuredClone(r.tasks.PCO),db={records:[r,closed]};
 migrateSequentialWorkflow(db);assert.equal(r.tasks.PCO.done,false);assert.equal(r.tasks.PCO.needsRevalidation,true);assert.deepEqual(r.tasks.PCO.legacyValidation,oldPco);assert.deepEqual(closed,before);
 const migrated=structuredClone(db);migrateSequentialWorkflow(db);assert.deepEqual(db,migrated);
 assert.throws(()=>releasePco(closed));
});

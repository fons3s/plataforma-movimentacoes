import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../app/seed.mjs';
import {accessSeed,resolveUser,togglePermission} from '../app/access.mjs';
import {searchQuickAccess} from '../app/quick-access.mjs';
import {resolveTheme} from '../app/ui-experience.mjs';
const db={...seed(),...accessSeed()},user=id=>resolveUser(db,id),search=(q,p)=>searchQuickAccess(q,p,db.records);
test('busca não revela processos administrativos para DHO operacional',()=>{
 assert.equal(search('Camila',user('demo-dho-operacional')).length,0);
 assert.ok(search('Camila',user('demo-dho')).some(x=>x.recordId==='MOV-2026-0047'));
});
test('regionais só encontram casos atribuídos ao próprio usuário',()=>{
 assert.equal(search('Carlos',user('demo-regional')).length,0);
 assert.ok(search('Aline',user('demo-regional')).some(x=>x.recordId==='MOV-2026-0036'));
 assert.equal(search('Aline',user('demo-regional-sul')).length,0);
 assert.ok(search('Carlos',user('demo-regional-sul')).some(x=>x.recordId==='MOV-2026-0035'));
});
test('PCO não encontra caso que ainda não foi encaminhado à área',()=>{
 assert.equal(search('Beatriz',user('demo-pco')).length,0);
 assert.ok(search('Marcos',user('demo-pco')).some(x=>x.kind==='record'));
});
test('requisitante não encontra chamados de outro solicitante e escopos são respeitados',()=>{
 assert.equal(search('Camila',user('demo-requester')).length,0);
 assert.ok(search('Lucas',user('demo-requester')).some(x=>x.kind==='record'));
 const p={...user('demo-dho'),scope:{companies:['Outra empresa'],areas:[]}};
 assert.equal(search('Lucas',p).length,0);
});
test('lideranças recebem atalhos somente das funções concedidas, inclusive cartas delegadas',()=>{
 const p=user('demo-liderancas');
 assert.ok(search('indicadores',p).some(x=>x.page==='analytics'));
 for(const q of ['Mesa de análise','Nova solicitação','Gestão de usuários'])assert.equal(search(q,p).length,0);
 const custom={...p,permissions:togglePermission(p.permissions,'action.letter',true)};
 assert.ok(search('Cartas',custom).some(x=>x.page==='letters'));
 assert.equal(search('Mesa de análise',custom).length,0);
});
test('resultados expõem apenas identificação e status, sem pesquisar valores financeiros',()=>{
 const items=search('MOV-2026',user('demo-dho')).filter(x=>x.kind==='record');
 assert.ok(items.length>0);
 for(const item of items){assert.deepEqual(Object.keys(item).sort(),['id','kind','recordId','title','detail','icon'].sort());assert.doesNotMatch(item.detail,/R\$|2680|2250/);}
 assert.equal(search('2680',user('demo-sesmt')).length,0);
 assert.equal(search('Lucas',{...user('demo-dho'),active:false}).length,0);
});
test('acentos não impedem encontrar uma função e RE encontra o colaborador correto',()=>{
 assert.ok(search('analise',user('demo-dho')).some(x=>x.page==='studies'));
 assert.ok(search('104836',user('demo-dho')).some(x=>x.recordId==='MOV-2026-0036'));
});
test('tema explícito prevalece sobre o sistema e preferências inválidas são ignoradas',()=>{
 assert.equal(resolveTheme('dark',false),'dark');assert.equal(resolveTheme('light',true),'light');
 assert.equal(resolveTheme(null,true),'dark');assert.equal(resolveTheme('{invalid}',false),'light');
});

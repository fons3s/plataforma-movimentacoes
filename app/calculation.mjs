import {isMovementType} from './config.mjs';
// Pure calculation domain. Monetary operations use integer cents; adapters supply evidence.
export const CALCULATION_VERSION = '1.0.0';
export const BENEFITS = [
  {key:'vr',label:'Vale-refeição',unit:'day'},
  {key:'va',label:'Vale-alimentação',unit:'month'},
  {key:'transport',label:'Vale-transporte',unit:'month'}
];
export const isMovement = r => isMovementType(r?.type);
export function cents(value) {
  if(value===null||value===undefined||value==='')return null;
  const s=String(value).trim();
  if(!/^\d+(\.\d{1,2})?$/.test(s))return null;
  const [whole,fraction='']=s.split('.'), n=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
  return n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):null;
}
const integer=(v,min=0,max=36600)=>v!==null&&v!==undefined&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
export function prorate(value,numerator,denominator=1) {
  if(!Number.isSafeInteger(value)||!Number.isSafeInteger(numerator)||!Number.isSafeInteger(denominator)||denominator<=0)return null;
  const n=BigInt(value)*BigInt(numerator),d=BigInt(denominator),sign=n<0n?-1n:1n,a=n<0n?-n:n;
  const result=sign*((a+d/2n)/d);
  return result<=BigInt(Number.MAX_SAFE_INTEGER)&&result>=BigInt(-Number.MAX_SAFE_INTEGER)?Number(result):null;
}
const sum=xs=>{if(xs.some(v=>v===null))return null;const n=xs.reduce((a,b)=>a+b,0);return Number.isSafeInteger(n)?n:null;};
const diff=(a,b)=>a===null||b===null?null:b-a;
export function calendarDays(start,end) {
  const valid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  return valid(start)&&valid(end)&&end>=start?(Date.parse(end)-Date.parse(start))/86400000+1:null;
}
export function calculationInputs(r) {
  const c=r.calculation||{},retro=c.retro||{};
  return {
    salary:{current:cents(r.salary),proposed:cents(r.proposedSalary)},
    benefits:BENEFITS.map(b=>{const v=c.benefits?.[b.key]||{},unit=v.unit||b.unit;
      return {...b,unit,current:cents(v.current),proposed:cents(r[b.key]),currentQuantity:unit==='month'?1:integer(v.currentQuantity),proposedQuantity:unit==='month'?1:integer(v.proposedQuantity),includeRetro:v.includeRetro===true};}),
    retro:{enabled:Object.hasOwn(retro,'enabled')?(typeof retro.enabled==='boolean'?retro.enabled:null):r.retroDays===0?false:Number(r.retroDays)>0?true:null,start:r.retroStart||'',end:retro.end||'',days:integer(r.retroDays),divisor:integer(Object.hasOwn(retro,'divisor')?retro.divisor:30,1,366),benefitDays:integer(retro.benefitDays),legacy:!c.schemaVersion},
    sources:structuredClone(c.sources||{}),os:structuredClone(c.os||null)
  };
}
export function calculateMovement(r) {
  const input=calculationInputs(r),issues=[];
  const salary={...input.salary,delta:diff(input.salary.current,input.salary.proposed)};
  const percent=salary.current>0&&salary.delta!==null?prorate(salary.delta,10000,salary.current):null;
  salary.percent=percent===null?null:percent/100;
  if(salary.delta===null)issues.push('Informe os dois salários para calcular a variação.');
  const benefits=input.benefits.map(b=>{
    const currentTotal=prorate(b.current,b.currentQuantity),proposedTotal=prorate(b.proposed,b.proposedQuantity);
    if(!['day','month'].includes(b.unit)||currentTotal===null||proposedTotal===null)issues.push(`${b.label}: complete os valores e as quantidades para comparar.`);
    return {...b,currentTotal,proposedTotal,delta:['day','month'].includes(b.unit)?diff(currentTotal,proposedTotal):null,unitDelta:diff(b.current,b.proposed)};
  });
  const benefitDelta=sum(benefits.map(b=>b.delta));
  const retro={...input.retro,items:[],total:null};
  if(retro.enabled===false)retro.total=0;
  else if(retro.enabled===true) {
    const range=retro.end?calendarDays(retro.start,retro.end):null;
    const validPeriod=!!retro.start&&calendarDays(retro.start,retro.start)!==null&&retro.days!==null&&retro.days>0&&retro.divisor!==null&&(!retro.end||(range!==null&&retro.days<=range));
    if(!validPeriod)issues.push('Retroativo: confira o período, os dias considerados e o divisor.');
    retro.items.push({key:'salary',label:'Salário',base:salary.delta,days:retro.days,divisor:retro.divisor,value:validPeriod?prorate(salary.delta,retro.days,retro.divisor):null});
    for(const b of benefits.filter(b=>b.includeRetro)) {
      const days=b.unit==='day'?retro.benefitDays:retro.days,divisor=b.unit==='day'?1:retro.divisor;
      const valid=validPeriod&&days!==null&&(b.unit!=='day'||days<=retro.days);
      if(!valid)issues.push(`${b.label}: confira os dias de benefício no retroativo.`);
      retro.items.push({key:b.key,label:b.label,base:b.unitDelta,days,divisor,value:valid?prorate(b.unitDelta,days,divisor):null});
    }
    retro.total=sum(retro.items.map(i=>i.value));
    if(retro.total===null&&!issues.some(i=>i.startsWith('Retroativo:')))issues.push('Retroativo incompleto: faltam bases para algum item selecionado.');
  } else issues.push('Informe se esta movimentação tem retroativo.');
  return {version:CALCULATION_VERSION,input,salary,benefits,benefitDelta,monthlyDelta:sum([salary.delta,benefitDelta]),retro,issues:[...new Set(issues)]};
}
export function freezeCalculation(r) {
  return {schemaVersion:1,engineVersion:CALCULATION_VERSION,revision:r.analysisRevision||0,result:calculateMovement(r)};
}
export function calculationResult(r) {
  const snapshot=r.calculationSnapshot;
  return snapshot?.revision===(r.analysisRevision||0)&&snapshot?.result?structuredClone(snapshot.result):calculateMovement(r);
}
// Dedicated form adapter. Future O.S./RM adapters must supply values plus field-level origin.
export function applyCalculationValues(r,values,updatedAt=new Date().toISOString()) {
  const out=structuredClone(r),before=calculationInputs(r);
  const numeric=v=>v===''?null:Number(v);
  for(const k of ['salary','proposedSalary','vr','va','transport','retroDays'])if(k in values)out[k]=numeric(values[k]);
  if('retroStart'in values)out.retroStart=String(values.retroStart);
  if(!Object.keys(values).some(k=>k.startsWith('calc.')))return out;
  out.calculation={schemaVersion:1,...out.calculation,benefits:structuredClone(out.calculation?.benefits||{}),retro:structuredClone(out.calculation?.retro||{}),sources:structuredClone(out.calculation?.sources||{})};
  const c=out.calculation;
  for(const b of BENEFITS){const v=c.benefits[b.key]||{};
    for(const key of ['current','currentQuantity','proposedQuantity','unit','includeRetro']){
      const field=`calc.${b.key}.${key}`;if(!(field in values))continue;
      v[key]=key==='includeRetro'?values[field]==='true':key==='unit'?values[field]:numeric(values[field]);
    }c.benefits[b.key]=v;
  }
  for(const key of ['enabled','divisor','end','benefitDays']){const field=`calc.retro.${key}`;if(field in values)c.retro[key]=key==='enabled'?(values[field]===''?null:values[field]==='true'):key==='end'?values[field]:numeric(values[field]);}
  const after=calculationInputs(out);
  for(const key of ['salary','benefits','retro'])if(JSON.stringify(before[key])!==JSON.stringify(after[key]))c.sources[key]={kind:'manual',updatedAt};
  return out;
}

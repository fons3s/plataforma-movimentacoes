import {BENEFITS,isMovement,calculationInputs,calculateMovement,calculationResult,applyCalculationValues} from './calculation.mjs';
import {hasPermission,taskAreas} from './access.mjs';
import {canSee,canAct} from './domain.mjs';
import {money} from './format.mjs';

export function createCalculationUI(ctx) {
  const {state,repo,esc,btn,date,dateTime,modal,toast,currentRaw}=ctx;
  const $=s=>document.querySelector(s);
  const allowed=r=>isMovement(r)&&(hasPermission(state.profile,'module.studies')||hasPermission(state.profile,'module.letters')||taskAreas(state.profile).includes('ADP')||hasPermission(state.profile,'module.approvals')&&r.regionalApproval?.assigneeId===state.profile.userId)&&hasPermission(state.profile,'data.salary')&&canSee(r,state.profile);
  const currency=n=>n===null||n===undefined?'Não informado':money(n/100);
  const delta=n=>n===null?'Pendente':`${n>0?'+ ':n<0?'− ':''}${currency(Math.abs(n))}`;
  const number=n=>n===null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const input=(name,label,value,type='number',step='0.01',help='')=>`<label class="form-field">${label}<input name="${name}" aria-label="${label}" type="${type}" value="${esc(value??'')}" ${type==='number'?`min="0" step="${step}"`:''}>${help?`<small>${help}</small>`:''}</label>`;
  const select=(name,label,options,value)=>`<label class="form-field">${label}<select name="${name}" aria-label="${label}">${options.map(([v,l])=>`<option value="${v}" ${String(value??'')===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
  const section=(title,html)=>`<div class="calc-section"><h4>${title}</h4>${html}</div>`;
  function results(c,{frozen=false,revision=0,compact=false}={}) {
    const {salary,benefits,retro}=c;
    const totals=[['Variação salarial',salary.delta,salary.percent===null?'Percentual indisponível com base zero ou ausente':`${number(salary.percent)}% sobre o salário atual`],['Variação de benefícios / mês',c.benefitDelta,'Considera as quantidades informadas'],['Variação mensal estimada',c.monthlyDelta,'Salário + benefícios; sem encargos'],['Retroativo estimado',retro.total,retro.enabled===false?'Sem retroativo':retro.enabled===true?`${number(retro.days)} dia(s) considerados`:'Aplicação ainda não informada']];
    const header = `<div class="calc-status"><span class="badge ${frozen?'green':c.issues.length?'amber':'blue'}">${frozen?`Versão ${revision} preservada`:c.issues.length?'Base incompleta':'Cálculo atualizado'}</span><span>Valores em reais · cálculo ${esc(c.version)}</span></div><div class="calc-totals">${totals.map(([label,value,help])=>`<div class="calc-total"><small>${label}</small><strong>${delta(value)}</strong><span>${help}</span></div>`).join('')}</div>`;
    if(compact)return header;
    return header+`
    ${section('Variação salarial',`<div class="calc-equation"><span>Proposto <b>${currency(salary.proposed)}</b></span><span aria-hidden="true">−</span><span>Atual <b>${currency(salary.current)}</b></span><span aria-hidden="true">=</span><span>Diferença mensal <b>${delta(salary.delta)}</b></span></div><p class="calc-help">Percentual = diferença ÷ salário atual × 100. ${salary.current===0?'Com salário atual zero, o percentual não se aplica.':''}</p>`)}
    ${section('Benefícios: antes e depois',`<div class="table-wrap calc-table"><table><caption class="sr-only">Comparação mensal dos benefícios</caption><thead><tr><th>Benefício</th><th>Atual</th><th>Proposto</th><th>Variação / mês</th></tr></thead><tbody>${benefits.map(b=>`<tr><th scope="row">${b.label}<small>${b.unit==='day'?'Valor por dia':'Valor mensal'}</small></th><td>${currency(b.current)}${b.unit==='day'?` × ${number(b.currentQuantity)} dias`:''}<small>Mensal: ${currency(b.currentTotal)}</small></td><td>${currency(b.proposed)}${b.unit==='day'?` × ${number(b.proposedQuantity)} dias`:''}<small>Mensal: ${currency(b.proposedTotal)}</small></td><td><strong>${b.delta===0?'Sem alteração':delta(b.delta)}</strong></td></tr>`).join('')}</tbody></table></div>`)}
    ${section('Retroativo',retro.enabled===false?'<p class="calc-help">Esta movimentação foi marcada como sem retroativo. Total: R$ 0,00.</p>':`<p class="calc-help">${retro.start?date(retro.start):'Início não informado'} até ${retro.end?date(retro.end):'fim não informado'} · ${number(retro.days)} dia(s) de salário · divisor ${number(retro.divisor)}.</p><div class="calc-lines">${retro.items.map(i=>`<div><span><strong>${i.label}</strong><small>${currency(i.base)} × ${number(i.days)} dia(s) ÷ ${number(i.divisor)}</small></span><b>${delta(i.value)}</b></div>`).join('')}<div class="calc-line-total"><strong>Total do retroativo</strong><b>${delta(retro.total)}</b></div></div><p class="calc-help">Entram somente os benefícios selecionados. Benefício diário usa dias de direito; benefício mensal usa dias considerados ÷ divisor. Arredondamento por item para centavos.</p>`)}
    <p class="calc-help calc-assumption">Estimativa do estudo. Divisor e dias são premissas informadas; não definem uma regra de folha. Sem impostos, encargos ou desconto de vale-transporte. Valores negativos representam redução e exigem conferência.</p>
    ${c.issues.length?`<details class="calc-issues"><summary>${c.issues.length} informação(ões) a conferir</summary><ul>${c.issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul></details>`:''}`;
  }
  function origins(r,c) {
    const labels={simulation:'Exemplo fictício',manual:'Informado no estudo',os:'O.S. importada',rm:'RM importado',legacy:'Registro anterior'};
    return `<details class="calc-origins"><summary>Origem dos dados e futura conexão com O.S.</summary><div class="calc-sources">${[['salary','Salários'],['benefits','Benefícios'],['retro','Premissas do retroativo']].map(([k,label])=>{const s=c.input.sources[k]||{kind:'legacy'};return `<div><strong>${label}</strong><span>${esc(labels[s.kind]||'Origem não identificada')}${s.reference?' · '+esc(s.reference):''}${s.version?' · versão '+esc(s.version):''}</span>${s.updatedAt?`<small>${esc(dateTime(s.updatedAt))}</small>`:''}</div>`;}).join('')}</div><p class="calc-help">A conexão automática com RM e Tech Team ainda não está ativa. A estrutura reserva origem, referência, versão e data da informação. A importação deverá conferir contrato, posto, função e vigência antes de preencher os valores.</p></details>`;
  }
  function fields(r) {
    const i=calculationInputs(r),c=r.calculation||{};
    return `<div class="calc-section"><h4>Salários</h4><div class="form-grid">${input('salary','Salário atual (R$)',r.salary)}${input('proposedSalary','Salário proposto (R$)',r.proposedSalary)}</div></div>
    <div class="calc-section"><h4>Base dos benefícios</h4><p class="calc-help">Informe zero quando não houver benefício. Deixe em branco se ainda não tiver a informação. Quantidades são usadas apenas em benefícios diários.</p>${BENEFITS.map(b=>{const v=c.benefits?.[b.key]||{};return `<fieldset class="calc-benefit"><legend>${b.label}</legend><div class="form-grid">${input(`calc.${b.key}.current`,`${b.label} atual (R$)`,v.current)}${input(b.key,`${b.label} proposto (R$)`,r[b.key])}${select(`calc.${b.key}.unit`,'Unidade',[['day','Por dia'],['month','Por mês']],v.unit||b.unit)}${select(`calc.${b.key}.includeRetro`,'Incluir no retroativo?',[['false','Não'],['true','Sim']],v.includeRetro===true)}${input(`calc.${b.key}.currentQuantity`,'Dias de benefício atuais / mês',v.currentQuantity,'number','1')}${input(`calc.${b.key}.proposedQuantity`,'Dias de benefício propostos / mês',v.proposedQuantity,'number','1')}</div></fieldset>`;}).join('')}</div>
    <div class="calc-section"><h4>Premissas do retroativo</h4><div class="form-grid">${select('calc.retro.enabled','Há retroativo?',[['','Não informado'],['false','Não'],['true','Sim']],i.retro.enabled)}${input('calc.retro.divisor','Divisor do salário e benefícios mensais',i.retro.divisor,'number','1','30 é a premissa inicial do protótipo. Confirme a regra aplicável.')}${input('retroStart','Início do período retroativo',r.retroStart,'date')}${input('calc.retro.end','Fim do período retroativo',i.retro.end,'date')}${input('retroDays','Dias de salário considerados',r.retroDays,'number','1','Dias de direito no período; não são derivados da data de envio.')}${input('calc.retro.benefitDays','Dias de benefício no retroativo',i.retro.benefitDays,'number','1','Usado somente para benefícios diários selecionados.')}</div></div>`;
  }
  function editor(r) {
    if(!allowed(r))return '';
    const c=calculateMovement(r);
    return `<section class="calc-panel" aria-label="Memória de cálculo"><div class="calc-heading"><div><span class="eyebrow">Base da movimentação</span><h3>Memória de cálculo</h3><p>Confira como os valores da proposta foram calculados.</p></div>${btn('Simular valores','calc-simulate','flask','small')}</div><div id="calc-live" aria-live="polite" aria-atomic="true">${results(c)}</div><details class="calc-edit"><summary>Editar valores e premissas do estudo</summary><p class="calc-help">As contas mudam ao preencher os campos. Use “Salvar rascunho” para registrar as alterações.</p>${fields(r)}</details>${origins(r,c)}</section>`;
  }
  function view(r,{record=r,frozen=!!record.calculationSnapshot,simulate=true}={}) {
    if(!allowed(r))return '';
    const c=calculationResult(record);
    return `<section class="calc-panel" aria-label="Memória de cálculo"><div class="calc-heading"><div><span class="eyebrow">Base da movimentação</span><h3>Memória de cálculo</h3><p>${frozen?'Base preservada na aprovação do estudo.':'Base disponível neste registro.'}</p></div>${simulate&&hasPermission(state.profile,'module.studies')?btn('Simular valores','calc-simulate','flask','small'):''}</div>${results(c,{frozen,revision:record.analysisRevision??r.regionalApproval?.revision??0})}${origins(record,c)}</section>`;
  }
  let simulation=null;
  function startSimulation() {
    const raw=currentRaw();if(!allowed(raw)||!hasPermission(state.profile,'module.studies'))return;
    const form=$('#analysis-form');
    const r=form&&canAct(raw,state.profile,'analyse')?applyCalculationValues(raw,Object.fromEntries(new FormData(form))):structuredClone(raw);
    simulation={id:raw.id,baseline:structuredClone(r)};
    modal('Simular valores',`${esc(raw.id)} · ${esc(raw.name)}`,`<p class="calc-simulation-note">Altere os valores para comparar cenários. Esta simulação não salva mudanças no estudo nem na aprovação.</p><form id="calculation-simulation"><div id="calc-simulation-results" class="calc-sim-sticky" aria-live="polite">${results(calculateMovement(r),{compact:true})}</div><details class="calc-edit" open><summary>Ajustar o cenário</summary>${fields(r)}</details><details class="calc-origins"><summary>Ver fórmulas do cenário</summary><div id="calc-simulation-breakdown">${results(calculateMovement(r))}</div></details></form>`,btn('Restaurar valores do estudo','calc-reset','','small')+btn('Fechar simulação','close'));
    syncFields($('#calculation-simulation'));
  }
  function inputChanged(el) {
    const form=el.closest?.('form');if(!form||!['analysis-form','calculation-simulation'].includes(form.id))return false;
    const raw=currentRaw();if(!allowed(raw))return false;
    if(form.id==='analysis-form'&&!canAct(raw,state.profile,'analyse'))return false;
    if(form.id==='calculation-simulation'&&simulation?.id!==raw.id)return false;
    if(!['salary','proposedSalary','vr','va','transport','retroDays','retroStart'].includes(el.name)&&!el.name?.startsWith('calc.'))return false;
    const r=applyCalculationValues(form.id==='calculation-simulation'?simulation.baseline:raw,Object.fromEntries(new FormData(form)));
    const target=$(form.id==='calculation-simulation'?'#calc-simulation-results':'#calc-live');
    if(target)target.innerHTML=results(calculateMovement(r),{compact:form.id==='calculation-simulation'});
    const breakdown=$('#calc-simulation-breakdown');if(form.id==='calculation-simulation'&&breakdown)breakdown.innerHTML=results(calculateMovement(r));
    syncFields(form);
    return true;
  }
  function syncFields(form) {
    if(!form?.querySelector)return;
    for(const b of BENEFITS){const unit=form.querySelector(`[name="calc.${b.key}.unit"]`)?.value;
      for(const suffix of ['currentQuantity','proposedQuantity']){const el=form.querySelector(`[name="calc.${b.key}.${suffix}"]`);if(el)el.disabled=unit==='month';}
    }
  }
  function resetSimulation() {
    if(!simulation||!allowed(currentRaw())||!hasPermission(state.profile,'module.studies'))return;
    const form=$('#calculation-simulation');if(!form)return;
    form.innerHTML=`<div id="calc-simulation-results" class="calc-sim-sticky" aria-live="polite">${results(calculateMovement(simulation.baseline),{compact:true})}</div><details class="calc-edit" open><summary>Ajustar o cenário</summary>${fields(simulation.baseline)}</details><details class="calc-origins"><summary>Ver fórmulas do cenário</summary><div id="calc-simulation-breakdown">${results(calculateMovement(simulation.baseline))}</div></details>`;
    syncFields(form);toast('Valores da simulação restaurados.');
  }
  const focus=()=>{if(allowed(currentRaw()))$('.study-workspace .calc-panel')?.scrollIntoView?.({behavior:'smooth',block:'start'});};
  const actions={'calc-focus':focus,'calc-simulate':startSimulation,'calc-reset':resetSimulation,'calc-demo':()=>{const r=repo.records.find(r=>r.demoCalculation&&allowed(r));if(!r)return;if(!['Recebido','Em análise','Aguardando documentos','Aprovado','Aguardando aprovação regional'].includes(r.status))return ctx.detailRecord(r.id,'Memória de cálculo');state.error='';state.page='studies';state.studyId=r.id;state.studyQueue='Todos';state.studySearch='';state.detail=null;ctx.render();focus();}};
  return {allowed,editor,view,results,inputChanged,syncFields,actions};
}

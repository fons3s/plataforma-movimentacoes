// Business calendar: request date in São Paulo, never the date of forwarding.
export function processingMonth(created,job,rules={cutoff:15,emergencyCutoff:8}) {
  const day=String(created||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T12:00:00Z'))||new Date(day+'T12:00:00Z').toISOString().slice(0,10)!==day)throw Error('Confira a data original da solicitação.');
  const text=String(job||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  if(!text||text==='outros')throw Error('Informe o cargo proposto para calcular o período de processamento.');
  const special=/\bvigilantes?\b|\bv[.\s]*s[.\s]*p[.\s]*p\b/.test(text);
  const [y,m,d]=day.split('-').map(Number);
  const shift=special?(d<=rules.emergencyCutoff?0:1):(d<=rules.cutoff?1:2);
  return new Date(Date.UTC(y,m-1+shift,1)).toISOString().slice(0,7);
}
export function processingInfo(r,rules) {
  if(r.processing?.source==='manual'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(r.competence))return {value:r.competence,manual:true};
  try{return {value:processingMonth(r.created,r.proposedJob,rules),manual:false};}catch(e){return {value:null,error:e.message};}
}
export const ANALYST_NOTES=['vacationReview','disciplinaryReview','osReview','analysisObservations'];

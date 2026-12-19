import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-admin';
import { SOURCES,HISTORY,MODEL_VERSION,boliviaDay,addDays,parseEia,parseBcb,parseFred,reconstruction,makeForecast,evaluate,type Point,type ForecastRun } from '@/lib/diesel-model';
export const maxDuration=60;
export const dynamic='force-dynamic';
async function sourceHtml(url:string){const r=await fetch(url,{signal:AbortSignal.timeout(25000),next:{revalidate:3600}});if(!r.ok)throw Error(`HTTP ${r.status}`);return r.text();}
export async function GET(){
 try {
 const db=createAdminClient(), today=boliviaDay(), warnings:string[]=[];
 let price:number|null=null, checkedAt:string|null=null, live=false;
 const [anh,eiaResponse,bcbResponse,fredResponse]=await Promise.allSettled([sourceHtml(SOURCES.anh),sourceHtml(SOURCES.eia),sourceHtml(SOURCES.bcb),sourceHtml(SOURCES.fred)]);
 if(anh.status==='fulfilled'){
  const match=anh.value.match(/<td\b[^>]*>\s*Diesel Oil\s*<\/td>\s*<td\b[^>]*>\s*(\d+[.,]\d{2})\s*<\/td>/i);
  if(match){const n=Number(match[1].replace(',','.'));if(n>0&&n<100){price=n;checkedAt=new Date().toISOString();live=true;}}
 }
 if(live){
  const tick=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
  const results=await Promise.all([
   db.from('fuel_price_observations').upsert({observed_day:today,price_bob:price,source_url:SOURCES.anh,checked_at:checkedAt}),
   db.from('fuel_price_ticks').upsert({observed_at:tick,price_bob:price},{onConflict:'observed_at',ignoreDuplicates:true})
  ]);
  if(results.some(r=>r.error))warnings.push('No se pudo guardar toda la observación oficial.');
 }else warnings.push('ANH no respondió: se muestra la última observación guardada, no una confirmación de vigencia.');
 const directEia=eiaResponse.status==='fulfilled'?parseEia(eiaResponse.value):[];
 const fredEia=fredResponse.status==='fulfilled'?parseFred(fredResponse.value):[];
 const eiaVia=directEia.length?'EIA':fredEia.length?'EIA vía FRED':'Historial guardado';
 const parsed={eia:directEia.length?directEia:fredEia,bcb:bcbResponse.status==='fulfilled'?parseBcb(bcbResponse.value):[]};
 await Promise.all((['eia','bcb'] as const).map(async series=>{
  const values=parsed[series].filter(p=>p.day>=addDays(today,-120)&&p.day<=today);
  if(!values.length){const result=series==='eia'?eiaResponse:bcbResponse;const reason=result.status==='rejected'?(result.reason?.name==='TimeoutError'?'tiempo de espera agotado':String(result.reason?.message??'conexión fallida')):'formato no reconocido';warnings.push(`No se pudo actualizar ${series.toUpperCase()} (${reason}); se usará su historial guardado.`);return;}
  const {error}=await db.from('fuel_price_market').upsert(values.map(p=>({...p,series,fetched_at:new Date().toISOString()})),{onConflict:'series,day'});
  if(error)warnings.push(`No se pudo guardar ${series.toUpperCase()}.`);
 }));
 const [market,obs,archived,ticks]=await Promise.all([
  db.from('fuel_price_market').select('series,day,value').gte('day',addDays(today,-120)).order('day'),
  db.from('fuel_price_observations').select('observed_day,price_bob,checked_at').gte('observed_day',addDays(today,-180)).order('observed_day'),
  db.from('fuel_price_forecasts').select('*').gte('issued_day',addDays(today,-90)).order('issued_at',{ascending:false}).limit(2200),
  db.from('fuel_price_ticks').select('observed_at,price_bob').gte('observed_at',addDays(today,-90)).order('observed_at',{ascending:false}).limit(2200)
 ]);
 const history=obs.data??[],latest=history.at(-1);
 if(!live&&latest){price=Number(latest.price_bob);checkedAt=latest.checked_at;}
 const series=(name:string):Point[]=>(market.data??[]).filter(r=>r.series===name).map(r=>({day:r.day,value:Number(r.value)}));
 const eia=series('eia'),bcb=series('bcb');
 let runs=(archived.data??[]) as ForecastRun[];
 const hour=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
 const hasHour=runs.some(r=>new Date(r.issued_hour).toISOString()===hour&&r.model_version===MODEL_VERSION);
 if(!hasHour&&live&&price!==null&&!archived.error&&!obs.error){
  const run=makeForecast(eia,bcb,today,price,runs,history);
  if(run){const {error}=await db.from('fuel_price_forecasts').upsert(run,{onConflict:'issued_hour,model_version',ignoreDuplicates:true});
   if(error)warnings.push('No se pudo guardar la estimación; no se publica una previsión sin registro.');
   else {const saved=await db.from('fuel_price_forecasts').select('*').eq('issued_hour',hour).eq('model_version',MODEL_VERSION).single();if(saved.data)runs=[saved.data as ForecastRun,...runs];}
  }else warnings.push('Faltan datos recientes suficientes de EIA o BCB para emitir una nueva estimación.');
 }
 if(archived.error)warnings.push('No se pudo leer el archivo de estimaciones.');
 const current=runs.find(r=>r.model_version===MODEL_VERSION)??null;
 const official=[...HISTORY,...history.map(r=>({day:r.observed_day,value:Number(r.price_bob),kind:'observed' as const,source:SOURCES.anh}))];
 const scores=Object.fromEntries([1,3,7].map(h=>{const rows=evaluate(runs,history,today,h);return [h,{count:rows.length,mae:rows.length?rows.reduce((s,r)=>s+Math.abs(r.error),0)/rows.length:null,baselineMae:rows.length?rows.reduce((s,r)=>s+r.baselineError,0)/rows.length:null,rows:rows.slice(-10)}];}));
 const recent=history.filter(r=>r.observed_day>=addDays(today,-7));
 const change=recent.length>=2&&price!==null?Number((price-Number(recent[0].price_bob)).toFixed(2)):null;
 return NextResponse.json({today,price,checkedAt,live,source:SOURCES.anh,history,historyAvailable:!obs.error,change,signal:change===null?'Historial insuficiente':change>0?'Subida observada':change<0?'Bajada observada':'Sin cambio observado',forecastAvailable:!!current,official,reconstruction:reconstruction(eia,bcb,today),forecast:current,scores,
  // Full inputs stay in the audit table; only the latest run exposes them here.
  runs:runs.slice(0,240).map(({inputs:_,...r})=>r),ticks:ticks.data??[],market:{eiaVia,eiaLast:eia.at(-1)?.day??null,bcbLast:bcb.at(-1)?.day??null},warnings}, {headers:{'Cache-Control':'public, s-maxage=300'}});
 }catch{ return NextResponse.json({error:'No se pudo preparar el observatorio. Intenta nuevamente.'},{status:503}); }
}

export const MODEL_VERSION = 'eia-bcb-v1';
export const SOURCES = {
  anh: 'https://www.anh.gob.bo/w2026/contenido.php?s=522',
  eia: 'https://www.eia.gov/dnav/pet/hist/eer_epd2dxl0_pf4_rgc_dpgD.htm',
  fred: 'https://fred.stlouisfed.org/series/DDFUELUSGULF',
  bcb: 'https://www.bcb.gob.bo/bcb_tco_publico_ultima_cotizacion.php',
};
export type Point = { day: string; value: number };
export type OfficialPoint = { day: string; value: number; kind: 'effective' | 'observed'; source: string };
export type ForecastPoint = { day: string; horizon: number; value: number; raw: number; low: number; high: number; adjustment: number };
export type ForecastRun = { issued_day: string; issued_at: string; issued_hour: string; model_version: string; official_base: number; points: ForecastPoint[]; inputs: { eia: Point[]; bcb: Point[]; eiaMean: number; bcbMean: number; eiaSlope: number; bcbSlope: number } };
export type Observation = { observed_day: string; price_bob: number | string };
export const HISTORY: OfficialPoint[] = [
  { day: '2026-11-30', value: 18.86, kind: 'effective', source: 'https://estaticos.unitel.bo/binrepository/500x667/0c0/0d0/none/246276540/KCOT/el-desgloce-de-las-variables-que-con_101-18850281_20261201142513.jpg' },
  { day: '2026-12-04', value: 18.55, kind: 'effective', source: 'https://oxigeno.bo/wp-content/uploads/2026/12/comunicado_hidrocabruros_diesel_precio.jpg' },
  { day: '2026-12-10', value: 17.83, kind: 'effective', source: 'https://es.linkedin.com/posts/agencia-nacional-de-hidrocarburos-bolivia_waltersegovia-activity-7538998709489995776-4UHR' },
  { day: '2026-12-15', value: 17.67, kind: 'effective', source: 'https://es.linkedin.com/posts/agencia-nacional-de-hidrocarburos-bolivia_waltersegovia-activity-7538998709489995776-4UHR' },
];
export const round = (n: number) => Math.round(n * 100) / 100;
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const dayDiff = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86400000;
export const boliviaDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const clean = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
export function parseEia(html: string): Point[] {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const out: Point[] = [];
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c => clean(c[1]));
    const m = cells[0]?.match(/^(\d{4})\s+(\w{3})-\s*(\d{1,2})\s+to/);
    if (!m || months.indexOf(m[2]) < 0) continue;
    const start = `${m[1]}-${String(months.indexOf(m[2]) + 1).padStart(2,'0')}-${m[3].padStart(2,'0')}`;
    cells.slice(1,6).forEach((v,i) => { if (/^\d+\.\d+$/.test(v) && +v > 0 && +v < 30) out.push({day: addDays(start,i), value: +v / 3.785411784}); });
  }
  return out.sort((a,b) => a.day.localeCompare(b.day));
}
// FRED republishes the same EIA series; recent observations complement persisted history.
export function parseFred(html: string): Point[] {
  const table=html.match(/<table\b[^>]*id=["']recent-obs["'][^>]*>([\s\S]*?)<\/table>/i)?.[1]??'';
  const out:Point[]=[];
  for(const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c=>clean(c[1]));
    const day=cells[0]?.match(/^(\d{4}-\d{2}-\d{2}):/)?.[1];
    if(day&&/^\d+\.\d+$/.test(cells[1]??'')&&+cells[1]>0&&+cells[1]<30)out.push({day,value:+cells[1]/3.785411784});
  }
  return out.sort((a,b)=>a.day.localeCompare(b.day));
}
export function parseBcb(html: string): Point[] {
  const months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const out: Point[] = [];
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c => clean(c[1]));
    const m = cells[0]?.match(/(\d{1,2}) de (\w+) de (\d{4})/);
    if (!m || months.indexOf(m[2]) < 0 || !/^\d+[,.]\d+$/.test(cells[1] ?? '')) continue;
    const value = Number(cells[1].replace(',','.'));
    if (value > 0 && value < 100) out.push({day:`${m[3]}-${String(months.indexOf(m[2])+1).padStart(2,'0')}-${m[1].padStart(2,'0')}`, value});
  }
  return out.sort((a,b) => a.day.localeCompare(b.day));
}
// A trailing 7-observation proxy, not the Argus regulatory calculation.
export function inputsAt(eia: Point[], bcb: Point[], day: string) {
  const e = eia.filter(p => p.day <= day).slice(-14);
  const b = bcb.filter(p => p.day <= day && ![0,6].includes(new Date(p.day+'T12:00:00Z').getUTCDay())).slice(-14);
  if (e.length < 7 || b.length < 7 || dayDiff(day,e.slice(-7)[0].day)>25 || dayDiff(day,e.at(-1)!.day) > 10 || dayDiff(day,b.at(-1)!.day) > 4) return null;
  return { eia:e, bcb:b, eiaMean:mean(e.slice(-7).map(p=>p.value)), bcbMean:mean(b.slice(-7).map(p=>p.value)), eiaSlope:slope(e,0.015), bcbSlope:slope(b,0.10) };
}
function slope(points: Point[], limit: number) {
  const x = points.map(p=>dayDiff(p.day,points[0].day)), y = points.map(p=>p.value);
  const xm=mean(x), ym=mean(y), denom=x.reduce((s,v)=>s+(v-xm)**2,0);
  return clamp(denom ? x.reduce((s,v,i)=>s+(v-xm)*(y[i]-ym),0)/denom : 0,-limit,limit);
}
export function reconstruction(eia: Point[], bcb: Point[], today: string): Point[] {
  const result: Point[]=[];
  for(let day=HISTORY[0].day;day<=today;day=addDays(day,1)) {
    const input=inputsAt(eia,bcb,day); if(!input)continue;
    // Historical rounded cost references from ministry graphics, dated and never fitted to a target.
    const other=day<'2026-12-04'?3.94:4.13;
    result.push({day,value:round((input.eiaMean*input.bcbMean+other+0.80)/0.87)});
  }
  return result;
}
export function evaluate(runs: ForecastRun[], observations: Observation[], today: string, horizon: number) {
  const actual = new Map(observations.filter(o=>o.observed_day<today).map(o=>[o.observed_day,Number(o.price_bob)]));
  // One first-issued forecast per day/horizon: hourly snapshots must not inflate learning.
  const daily = new Map<string, ForecastRun>();
  for(const r of [...runs].sort((a,b)=>a.issued_at.localeCompare(b.issued_at))) if(r.model_version===MODEL_VERSION&&!daily.has(r.issued_day))daily.set(r.issued_day,r);
  return [...daily.values()].flatMap(r=>r.points.filter(p=>p.horizon===horizon && p.day>r.issued_day && p.day<today && actual.has(p.day)).map(p=>({issued:r.issued_day,issuedAt:r.issued_at,day:p.day,forecast:p.value,actual:actual.get(p.day)!,error:round(actual.get(p.day)!-p.value),rawError:actual.get(p.day)!-p.raw,baselineError:Math.abs(actual.get(p.day)!-r.official_base)}))).sort((a,b)=>a.day.localeCompare(b.day)).slice(-60);
}
export function makeForecast(eia: Point[],bcb: Point[],today:string,official:number,runs:ForecastRun[],observations:Observation[]):ForecastRun|null {
  const inputs=inputsAt(eia,bcb,today);if(!inputs)return null;
  const initial=(inputs.eiaMean*inputs.bcbMean+4.13+0.80)/0.87;
  const points:ForecastPoint[]=[];
  for(let h=1;h<=7;h++) {
    const futureE=Math.max(.05,inputs.eiaMean+inputs.eiaSlope*h);
    const futureB=Math.max(.1,inputs.bcbMean+inputs.bcbSlope*h);
    const raw=official+((futureE*futureB+4.13+.80)/.87-initial);
    const scores=evaluate(runs,observations,today,h).slice(-30);
    const adjustment=scores.length>=5?clamp(mean(scores.map(s=>s.rawError))*scores.length/(scores.length+10),-1,1):0;
    const value=round(Math.max(.01,raw+adjustment));
    // Sensitivity envelope, NOT a statistically calibrated confidence interval.
    const radius=Math.max(.5, scores.length>=5?mean(scores.map(s=>Math.abs(s.error)))*2:.5)+.10*h;
    points.push({day:addDays(today,h),horizon:h,value,raw:round(raw),low:round(Math.max(.01,value-radius)),high:round(value+radius),adjustment:round(adjustment)});
  }
  return {issued_day:today,issued_at:new Date().toISOString(),issued_hour:new Date(Math.floor(Date.now()/3600000)*3600000).toISOString(),model_version:MODEL_VERSION,official_base:official,inputs,points};
}

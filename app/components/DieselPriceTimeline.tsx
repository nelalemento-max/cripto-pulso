'use client';
import {useState} from 'react';
import PriceCrosshair,{type CrosshairSample} from './PriceCrosshair';
import {addDays,dayDiff,type Point,type OfficialPoint,type ForecastRun,type ForecastPoint} from '@/lib/diesel-model';
type Run=Omit<ForecastRun,'inputs'>;
type Score={count:number;mae:number|null;baselineMae:number|null;rows:{issued:string;day:string;forecast:number;actual:number;error:number}[]};
export type TimelineData={today:string;price:number|null;live:boolean;official:OfficialPoint[];reconstruction:Point[];forecast:ForecastRun|null;runs:Run[];scores:Record<string,Score>;market:{eiaVia:string;eiaLast:string|null;bcbLast:string|null};warnings:string[]};
const money=(n:number)=>n.toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('es-BO',{day:'2-digit',month:'short'});
const time=(d:string)=>new Date(d).toLocaleString('es-BO',{timeZone:'America/La_Paz',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const colors={official:'#42e6a4',reconstruction:'#53baff',forecast:'#ffba49'};
export default function DieselPriceTimeline({data}:{data:TimelineData}){
 const [days,setDays]=useState(30),[view,setView]=useState('timeline'),[group,setGroup]=useState(10),[targetDay,setTargetDay]=useState(addDays(data.today,1)),[horizon,setHorizon]=useState('1');
 const [tip,setTip]=useState('Mueve la cruz o toca la gráfica para consultar datos. La etiqueta lateral indica el precio bajo el cursor; el recuadro muestra los registros de la fecha seleccionada.');
 const start=addDays(data.today,-days),end=addDays(data.today,7);
 const actual=data.official.filter(p=>p.day<=data.today).sort((a,b)=>a.day.localeCompare(b.day));
 const anchor=actual.filter(p=>p.day<start).at(-1);
 const official=[...(anchor?[{...anchor,day:start}]:[]),...actual.filter(p=>p.day>=start)];
 const officialMarkers=actual.filter(p=>p.day>=start);
 const recon=data.reconstruction.filter(p=>p.day>=start&&p.day<=data.today);
 const future=data.forecast?.points.filter(p=>p.day>data.today)??[];
 const projected=data.forecast?[{day:data.forecast.issued_day,value:data.forecast.official_base},...data.forecast.points]:[];
 const all=[...official.map(p=>p.value),...recon.map(p=>p.value),...projected.map(p=>p.value),...future.flatMap(p=>[p.low,p.high])];
 const min=all.length?Math.floor((Math.min(...all)-.4)*2)/2:0,max=all.length?Math.ceil((Math.max(...all)+.4)*2)/2:1;
 const x=(day:string)=>70+dayDiff(day,start)/dayDiff(end,start)*870;
 const y=(value:number)=>300-(value-min)/(max-min||1)*245;
 const line=(rows:Point[])=>rows.map((p,i)=>`${i?'L':'M'}${x(p.day)},${y(p.value)}`).join(' ');
 const step=official.map((p,i)=>i?`H${x(p.day)} V${y(p.value)}`:`M${x(p.day)},${y(p.value)}`).join(' ');
 const score=data.scores[horizon];
 const target=targetDay;
 const hourly=data.runs.flatMap(r=>{const p=r.points.find(p=>p.day===target);return p?[{at:r.issued_at,value:p.value}]:[];}).sort((a,b)=>a.at.localeCompare(b.at));
 const buckets=new Map<number,{at:number;open:number;close:number;low:number;high:number;count:number}>();
 for(const r of hourly){const key=Math.floor(Date.parse(r.at)/(group*3600000))*group*3600000;const b=buckets.get(key);if(b){b.close=r.value;b.low=Math.min(b.low,r.value);b.high=Math.max(b.high,r.value);b.count++;}else buckets.set(key,{at:key,open:r.value,close:r.value,low:r.value,high:r.value,count:1});}
 const candles=[...buckets.values()].slice(-48);
 const cmin=candles.length?Math.min(...candles.map(c=>c.low))-.2:0,cmax=candles.length?Math.max(...candles.map(c=>c.high))+.2:1;
 const cy=(v:number)=>285-(v-cmin)/(cmax-cmin||1)*230;
 const candleTooltip=(c:typeof candles[number])=>`${time(new Date(c.at).toISOString())} · Apertura Bs ${money(c.open)} · Máximo ${money(c.high)} · Mínimo ${money(c.low)} · Cierre ${money(c.close)} · ${c.count} lectura(s). Estimaciones para ${date(target)}.`;
 const timelineSamples:CrosshairSample[]=[];
 for(let day=start;day<=end;day=addDays(day,1)){
  const a=day<=data.today&&day<=(actual.at(-1)?.day??'')?actual.filter(p=>p.day<=day).at(-1):undefined;
  const r=recon.find(p=>p.day===day),f=data.forecast?.points.find(p=>p.day===day);
  const rows:CrosshairSample['rows']=[];
  if(a)rows.push({label:a.day===day?'ANH registrado':'ANH último registro',value:`Bs ${money(a.value)}`,color:colors.official,y:y(a.value)});
  if(r)rows.push({label:'Reconstrucción',value:`Bs ${money(r.value)}`,color:colors.reconstruction,y:y(r.value)});
  if(f){rows.push({label:'Estimación no oficial',value:`Bs ${money(f.value)}`,color:colors.forecast,y:y(f.value)});rows.push({label:'Sensibilidad',value:`${money(f.low)} – ${money(f.high)}`});}
  if(a&&r)rows.push({label:'Reconstr. − ANH',value:`${r.value-a.value>=0?'+':''}${money(r.value-a.value)} Bs/L`});
  if(!rows.length)rows.push({label:'Datos',value:'Sin registro'});
  timelineSamples.push({x:x(day),label:date(day)+' '+day.slice(0,4),rows});
 }
 const candleSamples:CrosshairSample[]=candles.map((c,i)=>({x:80+(i+.5)*850/candles.length,label:time(new Date(c.at).toISOString()),rows:[
  {label:'Apertura',value:`Bs ${money(c.open)}`,y:cy(c.open)},
  {label:'Máximo',value:`Bs ${money(c.high)}`,color:'#42e6a4',y:cy(c.high)},
  {label:'Mínimo',value:`Bs ${money(c.low)}`,color:'#ff747b',y:cy(c.low)},
  {label:'Cierre estimado',value:`Bs ${money(c.close)}`,color:colors.forecast,y:cy(c.close)},
  {label:'Lecturas / objetivo',value:`${c.count} / ${date(target)}`},
 ]}));
 return <article className="diesel-section price-observatory"><div className="price-chart-heading"><div><small>ANH + MODELO CRIPTOPULSO</small><h2>La trayectoria del diésel</h2></div><div className="price-controls"><button aria-pressed={view==='timeline'} onClick={()=>setView('timeline')}>Línea de tiempo</button><button aria-pressed={view==='candles'} onClick={()=>setView('candles')}>Velas de estimaciones</button></div></div>
 <div className="price-legend"><span style={{color:colors.official}}>━ Oficial ANH</span><span style={{color:colors.reconstruction}}>━ Reconstrucción con EIA</span><span style={{color:colors.forecast}}>┄ Estimación futura</span></div>
 {data.warnings.map(w=><p className="price-warning" key={w}>{w}</p>)}
 {view==='timeline'?<><div className="price-controls"><label>Historial<select value={days} onChange={e=>setDays(+e.target.value)}><option value={30}>30 días</option><option value={60}>60 días</option></select></label></div><div className="price-chart-scroll"><svg viewBox="0 0 1000 350" role="img" aria-label="Precio oficial histórico, reconstrucción retrospectiva y estimación experimental a siete días">
 <rect x={x(data.today)} y="35" width={940-x(data.today)} height="265" fill="#ffba49" opacity=".035"/>
 {[0,1,2,3,4].map(i=>{const v=min+(max-min)*i/4;return <g key={i}><line x1="70" x2="940" y1={y(v)} y2={y(v)} stroke="#294638"/><text x="60" y={y(v)+4} textAnchor="end" fill="#b5c9bf" fontSize="12">{money(v)}</text></g>})}
 <text x="70" y="23" fill="#b5c9bf" fontSize="12">Bs/L · escala ajustada al rango visible</text>
 {future.length>0&&<path d={line(future.map(p=>({day:p.day,value:p.high})))+' '+future.slice().reverse().map(p=>`L${x(p.day)},${y(p.low)}`).join(' ')+' Z'} fill={colors.forecast} opacity=".13"/>}
 <path d={line(recon)} fill="none" stroke={colors.reconstruction} strokeWidth="2.5"/>
 <path d={step} fill="none" stroke={colors.official} strokeWidth="3"/>
 <path d={line(projected)} fill="none" stroke={colors.forecast} strokeWidth="3" strokeDasharray="7 5"/>
 <line x1={x(data.today)} x2={x(data.today)} y1="35" y2="300" stroke="#bdcabf" strokeDasharray="3 5"/>
 {[start,addDays(data.today,-Math.floor(days/2)),data.today,end].map(d=><text key={d} x={x(d)} y="327" textAnchor="middle" fill="#b5c9bf" fontSize="12">{d===data.today?'Hoy':date(d)}</text>)}
 {officialMarkers.map((p,i)=><circle key={'o'+i} cx={x(p.day)} cy={y(p.value)} r="4" fill={colors.official} tabIndex={0} onFocus={()=>setTip(`${date(p.day)} · ANH Bs ${money(p.value)} · ${p.kind==='effective'?'Fecha de vigencia documentada':'Observación de la tabla ANH; no acredita la hora de entrada en vigencia'}`)} onMouseEnter={()=>setTip(`${date(p.day)} · ANH Bs ${money(p.value)} · ${p.kind==='effective'?'Vigencia documentada':'Observación de la tabla'}`)}><title>{date(p.day)} ANH {money(p.value)}</title></circle>)}
 {recon.map(p=><circle key={'r'+p.day} cx={x(p.day)} cy={y(p.value)} r="5" fill={colors.reconstruction} fillOpacity=".3" tabIndex={0} onFocus={()=>setTip(`${date(p.day)} · Reconstrucción retrospectiva: Bs ${money(p.value)}. No fue una predicción emitida entonces.`)} onMouseEnter={()=>setTip(`${date(p.day)} · Reconstrucción retrospectiva: Bs ${money(p.value)}.`)}><title>Reconstrucción {date(p.day)}: {money(p.value)}</title></circle>)}
 {data.forecast?.points.map(p=><circle key={'f'+p.day} cx={x(p.day)} cy={y(p.value)} r="5" fill={colors.forecast} tabIndex={0} onFocus={()=>setTip(`${date(p.day)} · Estimación Bs ${money(p.value)} · Sensibilidad ${money(p.low)}–${money(p.high)} · Emitida ${time(data.forecast!.issued_at)}`)} onMouseEnter={()=>setTip(`${date(p.day)} · Estimación Bs ${money(p.value)} · Sensibilidad ${money(p.low)}–${money(p.high)}`)}><title>{date(p.day)} estimación {money(p.value)}</title></circle>)}
 <PriceCrosshair key={`timeline-${days}`} samples={timelineSamples} top={35} bottom={300} priceAt={py=>min+(300-py)/245*(max-min)}/>
 </svg></div><p className="price-tooltip" aria-live="polite">{tip}</p><p>La línea verde termina en las observaciones disponibles. La franja naranja es un rango de sensibilidad, no un intervalo de confianza validado ni una fecha de ajuste anunciada por ANH.</p></>:<><div className="price-controls"><label>Agrupar lecturas<select value={group} onChange={e=>setGroup(+e.target.value)}><option value={1}>1 hora</option><option value={10}>10 horas</option><option value={24}>24 horas</option></select></label><label>Precio estimado para<input type="date" value={targetDay} min={addDays(data.today,-9)} max={addDays(data.today,7)} onChange={e=>{if(e.target.value)setTargetDay(e.target.value)}}/></label></div>
 <p>Cada vela agrupa estimaciones emitidas para <b>la misma fecha objetivo</b>. Verde: cierre mayor o igual a la apertura; rojo: cierre menor. Estos colores describen la vela, no precios oficiales.</p>
 {candles.length?<div className="price-chart-scroll"><svg viewBox="0 0 1000 340" role="img" aria-label="Velas OHLC de las estimaciones archivadas para una misma fecha objetivo">
 {[0,1,2,3,4].map(i=>{const v=cmin+(cmax-cmin)*i/4;return <g key={i}><line x1="70" x2="940" y1={cy(v)} y2={cy(v)} stroke="#294638"/><text x="60" y={cy(v)+4} textAnchor="end" fill="#b5c9bf" fontSize="12">{money(v)}</text></g>})}
 {candles.map((c,i)=>{const cx=80+(i+.5)*850/candles.length,w=Math.min(32,600/candles.length),color=c.close>=c.open?'#42e6a4':'#ff747b';return <g key={c.at} tabIndex={0} role="img" aria-label={candleTooltip(c)} onFocus={()=>setTip(candleTooltip(c))} onMouseEnter={()=>setTip(candleTooltip(c))} onClick={()=>setTip(candleTooltip(c))}><title>{candleTooltip(c)}</title><rect x={cx-w} y="40" width={w*2} height="250" fill="transparent"/><line x1={cx} x2={cx} y1={cy(c.high)} y2={cy(c.low)} stroke={color} strokeWidth="2"/><rect x={cx-w/2} y={Math.min(cy(c.open),cy(c.close))} width={w} height={Math.max(2,Math.abs(cy(c.open)-cy(c.close)))} fill={color}/>{(i===0||i===candles.length-1||i===Math.floor(candles.length/2))&&<text x={cx} y="315" textAnchor="middle" fill="#b5c9bf" fontSize="11">{time(new Date(c.at).toISOString())}</text>}</g>})}
 <PriceCrosshair key={`candles-${group}-${target}`} samples={candleSamples} top={55} bottom={285} priceAt={py=>cmin+(285-py)/230*(cmax-cmin)}/>
 </svg></div>:<p>Las velas aparecerán cuando se guarde la primera estimación.</p>}<p className="price-tooltip" aria-live="polite">{tip}</p><p>Revisión cada hora. Si EIA, BCB y los datos de calibración no cambian, la vela permanece plana. Una lectura forma una vela sin recorrido; diez horas no garantizan diez lecturas si hubo interrupciones.</p></>}
 {data.forecast&&<p>Última emisión: <b>{time(data.forecast.issued_at)}</b> (Bolivia). Datos: {data.market.eiaVia} hasta {data.market.eiaLast??'—'}; BCB hasta {data.market.bcbLast??'—'}. {data.forecast.issued_day!==data.today?'Esta previsión es de una fecha anterior; revisa su antigüedad.':''}</p>}
 <div className="price-chart-heading"><h3>Aprendizaje comprobable</h3><label>Plazo evaluado<select value={horizon} onChange={e=>setHorizon(e.target.value)}><option value="1">1 día</option><option value="3">3 días</option><option value="7">7 días</option></select></label></div>
 <div className="diesel-cards"><div><small>DÍAS EVALUADOS</small><h2>{score?.count??0}</h2></div><div><small>ERROR ABSOLUTO MEDIO</small><h2>{score?.mae!=null?`Bs ${money(score.mae)}/L`:'Por medir'}</h2></div><div><small>ERROR SI SE MANTIENE EL PRECIO ANH</small><h2>{score?.baselineMae!=null?`Bs ${money(score.baselineMae)}/L`:'Por medir'}</h2></div></div>
 <p>Se evalúa la primera emisión de cada día contra la última observación ANH guardada en el día objetivo ya cerrado. Las lecturas horarias no multiplican las muestras. Con cinco días evaluados por plazo comienza una corrección gradual del sesgo; no garantiza mejorar cada pronóstico.</p>
 {score?.rows.length>0&&<div className="price-table-scroll"><table><thead><tr><th>Objetivo</th><th>Estimado</th><th>ANH observado</th><th>ANH − estimación</th></tr></thead><tbody>{score.rows.map(r=><tr key={r.day}><td>{r.day}</td><td>{money(r.forecast)}</td><td>{money(r.actual)}</td><td>{money(r.error)}</td></tr>)}</tbody></table></div>}
 <details><summary>Ver valores y fuentes de la gráfica</summary><div className="price-table-scroll"><table><thead><tr><th>Fecha</th><th>Serie</th><th>Bs/L</th><th>Fuente / condición</th></tr></thead><tbody>{data.official.map((p,i)=><tr key={'t'+i}><td>{p.day}</td><td>ANH</td><td>{money(p.value)}</td><td><a href={p.source} target="_blank" rel="noreferrer">{p.kind==='effective'?'Vigencia documentada':'Consulta de tabla'} ↗</a></td></tr>)}{data.forecast?.points.map(p=><tr key={p.day}><td>{p.day}</td><td>Estimación</td><td>{money(p.value)}</td><td>No oficial · rango {money(p.low)}–{money(p.high)}</td></tr>)}</tbody></table></div></details>
 <details><summary>Cómo calculamos y qué no puede anticipar el modelo</summary><p>Modelo experimental EIA–BCB v1. Usa el promedio de las últimas siete observaciones EIA y siete fechas de lunes a viernes BCB. EIA es una aproximación al mercado del diésel estadounidense: no es la cotización Argus exigida por la norma. Los datos tienen retraso de publicación.</p><p>La reconstrucción azul aplica (EIA en USD/L × tipo de cambio + costos de referencia + 0,80) ÷ 0,87. Los costos son 3,94 Bs/L desde el 30/11 y 4,13 desde el 04/12, tomados de los desgloses históricos. No se dividen artificialmente entre inspección, financiamiento y otros conceptos. Es retrospectiva, puede incorporar revisiones de las fuentes y no se usa para demostrar precisión predictiva.</p><p>La proyección naranja parte del último precio ANH observado al emitirse y le suma el cambio estimado de EIA × BCB. Extrapola la tendencia lineal de hasta 14 observaciones, limitada a ±0,015 USD/L por día para EIA y ±0,10 Bs/USD por día para BCB. Los costos se mantienen constantes en el escenario. La corrección usa errores anteriores, se reduce cuando hay pocas muestras y se limita a ±1 Bs/L.</p><p>La franja tiene un mínimo de ±0,50 Bs/L más 0,10 por día de horizonte, y se amplía si los errores observados lo requieren. Es una sensibilidad de diseño, no una probabilidad. No reproduce el disparador legal de la banda Argus, cambios de contratos, costos extraordinarios ni decisiones regulatorias. Puede señalar presión de mercado aunque la tarifa oficial permanezca igual.</p><p>Cada emisión queda archivada durante 180 días sin reescribirse. La vista de velas consulta las últimas 240 emisiones horarias. La tabla ANH se consulta por hora; la detección de un cambio no establece su hora legal de vigencia. El historial documentado comienza el 30/11/2026 y no pretende cubrir todos los precios anteriores.</p><p><a href="https://www.eia.gov/dnav/pet/hist/eer_epd2dxl0_pf4_rgc_dpgD.htm" target="_blank" rel="noreferrer">Serie EIA ↗</a> · <a href="https://fred.stlouisfed.org/series/DDFUELUSGULF" target="_blank" rel="noreferrer">Misma serie en FRED ↗</a> · <a href="https://www.bcb.gob.bo/bcb_tco_publico_ultima_cotizacion.php" target="_blank" rel="noreferrer">Tipo de cambio BCB ↗</a></p></details>
 </article>;
}

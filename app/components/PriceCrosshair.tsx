'use client';
import {useState,type PointerEvent,type KeyboardEvent} from 'react';
export type CrosshairSample={x:number;label:string;rows:{label:string;value:string;color?:string;y?:number}[]};
type Props={samples:CrosshairSample[];top:number;bottom:number;priceAt:(y:number)=>number};
const bounded=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
const money=(n:number)=>n.toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function PriceCrosshair({samples,top,bottom,priceAt}:Props){
 const [cursor,setCursor]=useState<{x:number;y:number}|null>(null);
 if(!samples.length)return null;
 const nearest=(px:number)=>samples.reduce((a,b)=>Math.abs(b.x-px)<Math.abs(a.x-px)?b:a);
 const sample=cursor?nearest(cursor.x):null;
 const move=(event:PointerEvent<SVGRectElement>)=>{
  const svg=event.currentTarget.ownerSVGElement,matrix=svg?.getScreenCTM();if(!svg||!matrix)return;
  const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const local=p.matrixTransform(matrix.inverse());
  setCursor({x:bounded(local.x,70,940),y:bounded(local.y,top,bottom)});
 };
 const keyboard=(event:KeyboardEvent<SVGRectElement>)=>{
  if(event.key==='Escape'){setCursor(null);return;}
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();const current=cursor??{x:samples[0].x,y:(top+bottom)/2};
  let index=samples.indexOf(nearest(current.x));
  if(event.key==='ArrowLeft')index--;if(event.key==='ArrowRight')index++;
  if(event.key==='Home')index=0;if(event.key==='End')index=samples.length-1;
  setCursor({x:samples[bounded(index,0,samples.length-1)].x,y:bounded(current.y+(event.key==='ArrowUp'?-5:event.key==='ArrowDown'?5:0),top,bottom)});
 };
 const boxHeight=sample?48+sample.rows.length*22:0;
 const boxX=cursor?bounded(cursor.x>600?cursor.x-300:cursor.x+18,76,646):0;
 const boxY=cursor?bounded(cursor.y+18,top+5,Math.max(top+5,bottom-boxHeight-5)):0;
 return <g className="price-crosshair-layer">
 <rect x="70" y={top} width="870" height={bottom-top} fill="transparent" className="price-crosshair-hit" tabIndex={0} role="group" aria-label="Explorar gráfica con cruz: mueve el mouse, toca o usa las flechas. Escape oculta la cruz." onPointerMove={move} onPointerDown={move} onPointerLeave={e=>{if(e.pointerType!=='touch')setCursor(null)}} onFocus={()=>setCursor({x:samples[0].x,y:(top+bottom)/2})} onBlur={()=>setCursor(null)} onKeyDown={keyboard}/>
 {cursor&&sample&&<g pointerEvents="none" className="price-crosshair-readout">
 <line x1={cursor.x} x2={cursor.x} y1={top} y2={bottom} stroke="#e3eee8" strokeDasharray="4 3" strokeWidth="1"/>
 <line x1="70" x2="940" y1={cursor.y} y2={cursor.y} stroke="#e3eee8" strokeDasharray="4 3" strokeWidth="1"/>
 <rect x={cursor.x-4} y={cursor.y-4} width="8" height="8" fill="none" stroke="white"/>
 {sample.rows.filter(r=>r.y!==undefined&&r.y>=top&&r.y<=bottom).map(r=><circle key={r.label} cx={sample.x} cy={r.y} r="5" fill={r.color??'#fff'} stroke="#071710" strokeWidth="2"/>)}
 <rect x="1" y={cursor.y-11} width="66" height="22" rx="3" fill="#dcebe3"/>
 <text x="62" y={cursor.y+4} textAnchor="end" fontSize="12" fill="#06140d">{money(priceAt(cursor.y))}</text>
 <rect x={bounded(cursor.x-85,70,770)} y={bottom+2} width="170" height="24" rx="3" fill="#dcebe3"/>
 <text x={bounded(cursor.x-85,70,770)+85} y={bottom+18} textAnchor="middle" fontSize="12" fill="#06140d">{sample.label}</text>
 <rect x={boxX} y={boxY} width="290" height={boxHeight} rx="8" fill="#081b14" stroke="#769e88" opacity=".97"/>
 <text x={boxX+12} y={boxY+21} fill="white" fontWeight="600" fontSize="13">{sample.label}</text>
 {sample.rows.map((r,i)=><g key={r.label}><text x={boxX+12} y={boxY+45+i*22} fill={r.color??'#c7d8cf'} fontSize="12">{r.label}</text><text x={boxX+278} y={boxY+45+i*22} fill="white" textAnchor="end" fontSize="12">{r.value}</text></g>)}
 </g>}
 </g>;
}

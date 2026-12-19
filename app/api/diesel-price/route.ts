import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
export const maxDuration=30;
const source="https://www.anh.gob.bo/w2026/contenido.php?s=522";
export async function GET(){
 const db=createAdminClient(); let price:number|null=null; let checkedAt:string|null=null; let live=false;
 try{
  const response=await fetch(source,{signal:AbortSignal.timeout(15000),next:{revalidate:3600}});
  if(!response.ok)throw new Error("ANH unavailable");
  const html=await response.text();
  const match=html.match(/<td\b[^>]*>\s*Diesel Oil\s*<\/td>\s*<td\b[^>]*>\s*(\d+[.,]\d{2})\s*<\/td>/i);
  if(!match)throw new Error("ANH price format changed");
  price=Number(match[1].replace(",",".")); if(!Number.isFinite(price)||price<=0||price>100)throw new Error("Invalid price");
  checkedAt=new Date().toISOString(); live=true;
  const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/La_Paz",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const {error}=await db.from("fuel_price_observations").upsert({observed_day:day,price_bob:price,source_url:source,checked_at:checkedAt});
  if(error)console.error("Price history write",error.code);
 }catch{live=false;}
 const {data,error}=await db.from("fuel_price_observations").select("observed_day,price_bob,checked_at").gte("observed_day",new Date(Date.now()-60*86400000).toISOString().slice(0,10)).order("observed_day");
 const history=data??[];const latest=history.at(-1);
 if(!live&&latest){price=Number(latest.price_bob);checkedAt=latest.checked_at;}
 const recent=history.filter(r=>r.observed_day>=new Date(Date.now()-7*86400000).toISOString().slice(0,10));
 const change=recent.length>=2&&price!==null?Number((price-Number(recent[0].price_bob)).toFixed(2)):null;
 return NextResponse.json({price,checkedAt,live,source,history,historyAvailable:!error,change,signal:change===null?"Historial insuficiente":change>0?"Subida observada":change<0?"Bajada observada":"Sin cambio observado",forecastAvailable:false},{headers:{"Cache-Control":"public, s-maxage=300"}});
}

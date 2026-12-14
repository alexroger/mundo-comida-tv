// Weather forecast for the city centre. Rounded hourly values from MET Norway.
export function hourly(data,now){
 const series=data?.properties?.timeseries||[]
 let best=null,delta=3600001
 for(const x of series){
  const gap=Math.abs(Date.parse(x.time)-now),value=x.data?.instant?.details?.air_temperature
  if(gap<delta&&Number.isFinite(value)){best={value:Math.round(value),time:Date.parse(x.time)};delta=gap}
 }
 return best
}
let cached=null,expires=0,fetchedAt=0,pending=null
export async function weather(){
 const now=Date.now()
 if(now>=expires&&!pending)pending=(async()=>{
  try{
   const r=await fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=36.7213&lon=-4.4214',{headers:{'User-Agent':'MundoComidaTV/1.2 https://gestiontv.bebyte.net/'},signal:AbortSignal.timeout(6000)})
   if(!r.ok)throw Error('Weather unavailable')
   const data=await r.json()
   if(!hourly(data,now))throw Error('Outdated')
   cached=data;fetchedAt=now;expires=Math.max(now+1800000,Date.parse(r.headers.get('expires'))||0)
  }catch{expires=now+600000}
 })().finally(()=>{pending=null})
 if(pending)await pending
 return now-fetchedAt<5400000?hourly(cached,now):null
}

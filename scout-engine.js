(function scoutEngine(){
"use strict";
const costs=["subtotal","shipping","tax","fees"], stocks=["in_stock","preorder","backorder","out_of_stock","unknown"], quotes=["verified","estimated","incomplete"], statuses=["checked","partial","blocked","not_attempted"];
const stores={electronics:["Amazon","AliExpress","eBay","Temu","Walmart","Newegg","Mouser","DigiKey","Newark","LCSC","Adafruit","SparkFun","Seeed Studio","DFRobot","Waveshare","RobotShop"],filament:["Amazon","AliExpress","eBay","Walmart","Temu","ELEGOO","SUNLU","JAYO","eSUN","Bambu Lab","Polymaker","Slickdeals","Reddit"]};
const observationKey=o=>stable(Object.fromEntries(Object.entries(o).filter(([k])=>!["task_id","evidence_method","consumer_eligible"].includes(k))));
function stable(x){if(Array.isArray(x))return "["+x.map(stable).join(",")+"]";if(x&&typeof x==="object")return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stable(x[k])).join(",")+"}";return JSON.stringify(x)}
const money=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const str=x=>typeof x==="string"&&x.trim().length>0;
const utc=x=>typeof x==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const https=x=>typeof x==="string"&&/^https:\/\/[^/@\s?#]+(?:[/?#]|$)/i.test(x)&&!/\s/.test(x);
const integer=x=>Number.isInteger(x)&&x>0;
function assert(b,m){if(!b)throw Error(m)}
function publicText(x){assert(typeof x==="string","Expected public text");assert(!/\b(?:zip|postal)(?:\s*code)?\s*[:=]?\s*\d{5}(?:-\d{4})?\b/i.test(x)&&!/[?&](?:zip|zipcode|postal|postalcode|token|session|email|address|signature|key)=/i.test(x)&&!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(x),"Potential private data");return x}
function redactError(e){return String(e?.message||e||"Unknown error").replace(/https?:\/\/\S+/gi,"[URL redacted]").replace(/\b\d{5}(?:-\d{4})?\b/g,"[number redacted]").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,"[email redacted]").slice(0,300)}

function catalog(d){assert(d&&d.version===1&&Array.isArray(d.projects)&&Array.isArray(d.items)&&Array.isArray(d.observations),"Invalid v1 catalog");assert(d.research_runs===undefined||Array.isArray(d.research_runs),"Invalid research_runs");const m=new Map();for(const i of d.items){assert(str(i.id)&&!m.has(i.id)&&d.projects.includes(i.project)&&str(i.name)&&["kg","unit","camera"].includes(i.basis)&&(i.target===null||money(i.target)),"Invalid catalog item "+i.id);m.set(i.id,i)}return m}
function validate(o,items,now=Date.now(),fresh=true){
const item=items.get(o?.item_id);assert(item,"Unknown item");for(const k of ["seller","variant","notes"])assert(str(o[k]),"Missing "+k);
assert(utc(o.checked_at),"Invalid UTC checked_at");if(fresh)assert(Date.parse(o.checked_at)<=now+300000&&Date.parse(o.checked_at)>=now-48*3600000,"Observation timestamp outside current run window");
assert(https(o.url),"Non-HTTPS or malformed listing");assert(integer(o.quantity),"Invalid quantity");assert(item.basis==="kg"?money(o.kg)&&o.kg>0:o.kg===null,"Incorrect kg");
for(const k of costs)assert(o[k]===null||money(o[k]),"Invalid "+k);
assert(stocks.includes(o.stock)&&quotes.includes(o.quote_status),"Invalid enum");
assert(o.delivery===null||str(o.delivery),"Invalid delivery");assert(o.thumbnail_url===undefined||https(o.thumbnail_url),"Invalid image URL");
assert(o.quote_status==="incomplete"||costs.every(k=>money(o[k])),"Complete quote has missing costs");
if(fresh){const allowed=["item_id","checked_at","seller","variant","url","quantity","kg","subtotal","shipping","tax","fees","stock","quote_status","delivery","notes","thumbnail_url","task_id","consumer_eligible","evidence_method","cost_evidence"];assert(Object.keys(o).every(k=>allowed.includes(k)),"Unknown observation field");for(const k of ["seller","variant","notes","url","thumbnail_url","delivery"])if(typeof o[k]==="string")publicText(o[k]);assert(o.consumer_eligible===true,"Consumer eligibility not affirmed");assert(["direct_listing","public_estimator","anonymous_cart","indexed_listing"].includes(o.evidence_method),"Missing evidence method");assert(o.quote_status!=="verified"||["public_estimator","anonymous_cart"].includes(o.evidence_method),"Verified quote lacks delivered evidence");assert(!/neweggbusiness\.com/i.test(o.url),"Restricted seller URL");
const evidence=o.cost_evidence;assert(evidence&&typeof evidence==="object"&&!Array.isArray(evidence)&&Object.keys(evidence).length===costs.length,"Missing four cost evidence records");
for(const k of costs){const v=evidence[k];assert(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(x=>["status","basis","source_url"].includes(x))&&str(v.basis),"Missing cost evidence for "+k);publicText(v.basis);if(o[k]===null){assert(v.status==="unknown","Unknown amount must be labeled unknown: "+k);if(v.source_url!==undefined){assert(https(v.source_url),"Invalid evidence URL");publicText(v.source_url)}}else{assert(["confirmed","estimated"].includes(v.status)&&https(v.source_url),"Known amount requires evidence source: "+k);publicText(v.source_url)}}
const unknown=costs.some(k=>o[k]===null),estimated=costs.some(k=>evidence[k].status==="estimated");assert(o.quote_status==="incomplete"?unknown:o.quote_status==="estimated"?(!unknown&&estimated):(!unknown&&!estimated),"Quote status does not match component evidence");
}
return o
}
function plan(d){
const items=catalog(d), tasks=[],seen=new Set();
for(const o of d.observations){if(!items.has(o.item_id)||!https(o.url)||/neweggbusiness\.com/i.test(o.url))continue;const key=stable([o.item_id,o.seller,o.url,o.quantity,o.kg]);if(seen.has(key))continue;seen.add(key);tasks.push({kind:"tracking",store:o.seller,item_ids:[o.item_id],url:o.url,quantity:o.quantity,kg:o.kg})}
for(const group of ["electronics","filament"]){const ids=d.items.filter(i=>group==="filament"?i.basis==="kg":i.basis!=="kg").map(i=>i.id);if(ids.length)for(const store of stores[group])tasks.push({kind:"discovery",store,item_ids:ids})}
// Rotate by recorded attempts, not by success alone: permanently blocked sites
// must not keep winning the queue. Never remove an assignment from the plan.
const key=(store,id)=>stable([String(store).toLowerCase(),id]), last=new Map(), itemLast=new Map(), storeLast=new Map();
const record=(store,id,time)=>{if(!str(store)||!items.has(id)||!Number.isFinite(time))return;for(const [map,k] of [[last,key(store,id)],[itemLast,id],[storeLast,String(store).toLowerCase()]])map.set(k,Math.max(map.get(k)||0,time))};
for(const r of d.research_runs||[]){
 const time=Date.parse(r.checked_at);
 if(Array.isArray(r.item_coverage)){
  for(const c of r.item_coverage)for(const a of c.results||[])if(a.outcome!=="not_attempted")record(a.store,c.item_id,time);
 }else for(const a of r.sources||[])if(a.status!=="not_attempted")for(const id of a.item_ids||[])record(a.store,id,time);
}
const hasPrice=new Set(d.observations.filter(o=>money(o.subtotal)).map(o=>o.item_id));
const rank=(store,id)=>[last.get(key(store,id))||0,hasPrice.has(id)?1:0,itemLast.get(id)||0];
const cmp=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]-b[i]}return 0};
const ordered=tasks.map((t,i)=>{
 const item_ids=[...t.item_ids].sort((a,b)=>cmp(rank(t.store,a),rank(t.store,b))||a.localeCompare(b));
 return {...t,item_ids,task_id:"task-"+String(i+1).padStart(3,"0"),priority:rank(t.store,item_ids[0]),last_store_attempt:storeLast.get(String(t.store).toLowerCase())||0};
}).sort((a,b)=>cmp(a.priority,b.priority)||a.last_store_attempt-b.last_store_attempt||(a.kind==="discovery"?0:1)-(b.kind==="discovery"?0:1)||a.task_id.localeCompare(b.task_id));
return ordered.map((t,i)=>({...t,priority_order:i+1}))
}
const itemOutcomes=["not_found","found_no_price","blocked","searched_uncertain","price_found"];
function validateSource(s,t){assert(s&&Object.keys(s).every(k=>["task_id","store","scope","status","method","offers_recorded","quote_attempts","notes","item_ids","item_results"].includes(k)),"Unknown source field");assert(s&&s.task_id===t.task_id&&s.store===t.store,"Unknown source task");assert(statuses.includes(s.status)&&str(s.scope)&&str(s.method)&&str(s.notes),"Invalid source record");for(const k of ["offers_recorded","quote_attempts"])assert(s[k]===null||(Number.isInteger(s[k])&&s[k]>=0),"Invalid "+k);assert(Array.isArray(s.item_ids)&&new Set(s.item_ids).size===s.item_ids.length&&s.item_ids.every(x=>t.item_ids.includes(x)),"Invalid source item scope");assert(s.status!=="checked"||t.item_ids.every(x=>s.item_ids.includes(x)),"Checked source missing items");if(s.item_results!==undefined){assert(Array.isArray(s.item_results),"Invalid item_results");const seen=new Set();for(const r of s.item_results){assert(r&&Object.keys(r).every(k=>["item_id","outcome","notes"].includes(k))&&s.item_ids.includes(r.item_id)&&!seen.has(r.item_id)&&itemOutcomes.includes(r.outcome)&&str(r.notes),"Invalid per-item result");publicText(r.notes);seen.add(r.item_id)}assert(s.item_ids.every(id=>seen.has(id)),"Missing per-item result");assert(s.status!=="not_attempted"||s.item_results.length===0,"Unattempted task cannot contain results");assert(s.status!=="blocked"||s.item_results.every(r=>r.outcome==="blocked"),"Blocked task cannot claim search results");assert(s.status!=="checked"||s.item_results.every(r=>!["blocked","searched_uncertain"].includes(r.outcome)),"Checked task has incomplete search results")}return s}
function summarizeItems(d,tasks,sources,rows){
 return d.items.map(item=>{
  const planned=tasks.filter(t=>t.item_ids.includes(item.id)), results=[];
  for(const t of planned){const s=sources.find(s=>s.task_id===t.task_id),r=s?.item_results?.find(r=>r.item_id===item.id);
   const priced=rows.some(o=>o.task_id===t.task_id&&o.item_id===item.id&&money(o.subtotal));
   let outcome=priced?"price_found":!s||s.status==="not_attempted"?"not_attempted":r?(r.outcome==="price_found"?"found_no_price":r.outcome):s.item_ids.includes(item.id)?s.status==="blocked"?"blocked":"searched_uncertain":"not_attempted";
   if(outcome==="not_found"&&s.status!=="checked"&&s.status!=="partial")outcome="searched_uncertain";
   results.push({task_id:t.task_id,store:t.store,outcome,notes:priced?"Accepted price observation":r?.notes|| (outcome==="not_attempted"?"No search recorded for this item":s?.notes||"No explicit item outcome recorded")});
  }
  const counts=Object.fromEntries(["price_found","found_no_price","not_found","blocked","searched_uncertain","not_attempted"].map(k=>[k,results.filter(r=>r.outcome===k).length]));
  const status=counts.price_found?"price_found":counts.found_no_price?"found_no_price":counts.searched_uncertain?"searched_uncertain":counts.not_found?"not_found":counts.blocked?"blocked":"not_attempted";
  return {item_id:item.id,status,planned:planned.length,counts,results};
 });
}
function merge(d,rows,runs){const out={...d,observations:[...d.observations],research_runs:[...(d.research_runs||[])]};for(const [field,arr] of [["observations",rows],["research_runs",runs]]){const keyOf=field==="observations"?observationKey:stable;const seen=new Set(out[field].map(keyOf));for(const r of arr){const key=keyOf(r);if(!seen.has(key)){out[field].push(r);seen.add(key)}}}return out}
function verify(before,expected,actual){for(const key of Object.keys(before).filter(k=>!["observations","research_runs"].includes(k)))assert(stable(actual[key])===stable(before[key]),"Existing catalog metadata changed: "+key);for(const k of ["observations","research_runs"]){const old=before[k]||[], got=actual[k]||[];assert(old.every((x,i)=>stable(x)===stable(got[i])),"History changed: "+k);const keyOf=k==="observations"?observationKey:stable;const found=new Set(got.map(keyOf));assert((expected[k]||[]).every(x=>found.has(keyOf(x))),"Readback missing "+k)}return true}
function prepare(d,tasks,batch,now=Date.now(),privateTokens=[]){
const safe=x=>{const serialized=JSON.stringify(x);assert(privateTokens.every(token=>!token||!serialized.includes(token)),"Private delivery detail detected")};
const items=catalog(d), tm=new Map(tasks.map(t=>[t.task_id,t])), sources=[], rows=[], rejected=[], seen=new Set();
assert(str(batch.run_id)&&utc(batch.checked_at),"Invalid batch identity");publicText(batch.run_id);safe(batch.run_id);assert(Date.parse(batch.checked_at)<=now+300000&&Date.parse(batch.checked_at)>=now-48*3600000,"Batch timestamp outside run window");
for(const s of batch.sources||[]){try{assert(!seen.has(s.task_id),"Duplicate source task");validateSource(s,tm.get(s.task_id)||{});safe(s);for(const k of ["scope","method","notes"])publicText(s[k]);seen.add(s.task_id);sources.push({...s})}catch(e){rejected.push("source: "+redactError(e))}}
for(const o of batch.observations||[]){try{validate(o,items,now);safe(o);const t=tm.get(o.task_id),s=sources.find(s=>s.task_id===o.task_id);assert(t&&s&&["checked","partial"].includes(s.status)&&t.item_ids.includes(o.item_id)&&s.item_ids.includes(o.item_id),"No matching research coverage");assert(t.kind!=="tracking"||(o.url===t.url&&o.quantity===t.quantity),"Tracking listing mismatch");rows.push(o)}catch(e){rejected.push("observation: "+redactError(e))}}
const unique=[...new Map(rows.map(o=>[observationKey(o),o])).values()];
for(const s of sources){s.offers_recorded=unique.filter(o=>o.task_id===s.task_id).length}
for(const t of tasks)if(!seen.has(t.task_id))sources.push({task_id:t.task_id,store:t.store,scope:t.item_ids.join(", "),item_ids:[],status:"not_attempted",method:"none",offers_recorded:0,quote_attempts:0,notes:"No coverage submitted for this task"});
const item_coverage=summarizeItems(d,tasks,sources,rows);const missingNewItems=d.items.filter(i=>!tasks.some(t=>t.item_ids.includes(i.id)));if(missingNewItems.length)rejected.push("Catalog changed during run; newly added items require coverage");const complete=batch.phase!=="checkpoint"&&sources.every(s=>s.status==="checked"&&Array.isArray(s.item_results))&&!rejected.length;
const outcome=complete?"complete":sources.some(s=>["checked","partial"].includes(s.status))||unique.length?"partial":"failed";
let notes="";try{notes=batch.notes?publicText(batch.notes):"";safe(notes)}catch{notes="Private or invalid run notes omitted";rejected.push("Run notes rejected")}const run={checked_at:batch.checked_at,run_id:batch.run_id,phase:batch.phase==="checkpoint"?"checkpoint":"final",outcome:rejected.length&&outcome==="complete"?"partial":outcome,notes:"Mission "+outcome+"; "+unique.length+" accepted observations; "+rejected.length+" rejected records. "+notes,sources,item_coverage,rejected};
return {rows:unique,run,outcome:run.outcome,rejected}
}
async function publish(io,batch,{now=Date.now(),maxAttempts=3,privateTokens=[]}={}){
let last;const stages=[];
for(let attempt=1;attempt<=maxAttempts;attempt++){
let old, expected, write;
try{old=await io.read();stages.push({stage:"read",attempt,status:"pass"});const prepared=prepare(old.data,batch.tasks||plan(old.data),batch,now,privateTokens);expected=merge(old.data,prepared.rows,[prepared.run]);verify(old.data,expected,expected);stages.push({stage:"validate",attempt,status:"pass",rejected:prepared.rejected.length});
if(stable(expected)===stable(old.data)){const got=await io.read();verify(old.data,expected,got.data);return {...prepared,stages,commit:null,verified:true}}
try{write=await io.write(old.sha,expected);stages.push({stage:"publish",attempt,status:"pass"})}catch(e){stages.push({stage:"publish",attempt,status:"error",error:redactError(e)});last=e;continue}
try{const got=await io.read();verify(old.data,expected,got.data);stages.push({stage:"verify",attempt,status:"pass"});return {...prepared,stages,commit:write.commit_sha,verified:true}}catch(e){stages.push({stage:"verify",attempt,status:"error",error:redactError(e)});return {...prepared,outcome:"partial",stages,commit:write.commit_sha,verified:false}}
}catch(e){last=e;stages.push({stage:"preflight_or_validation",attempt,status:"error",error:redactError(e)});if(old)break;continue}
}
return {outcome:"failed",verified:false,stages,error:redactError(last),unpublished:batch.observations||[]}
}
return {catalog,validate,plan,prepare,merge,verify,publish,stable,stores,redactError}
})()

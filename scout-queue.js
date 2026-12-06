(function scoutQueue(){
"use strict";
const outcomes=new Set(["price_found","found_no_price","not_found","blocked","searched_uncertain"]);
const clone=x=>JSON.parse(JSON.stringify(x));
const key=(t,i)=>JSON.stringify([t,i]);
const assert=(x,m)=>{if(!x)throw Error(m)};
function start(plan){
 assert(plan?.run_id&&plan.base_sha&&Array.isArray(plan.tasks),"Missing pinned plan");
 const assignments=plan.tasks.flatMap(t=>t.item_ids.map((i,order)=>({key:key(t.task_id,i),task_id:t.task_id,item_id:i,store:t.store,kind:t.kind,order,priority:t.priority_order??0,url:t.url??null,quantity:t.quantity??null,kg:t.kg??null}))).sort((a,b)=>a.order-b.order||a.priority-b.priority);
 assert(new Set(assignments.map(a=>a.key)).size===assignments.length,"Duplicate assignments");
 return {version:1,plan:clone(plan),assignments,results:{},publication:null,dirty:false};
}
function pending(s){return s.assignments.filter(a=>!Object.hasOwn(s.results,a.key))}
function status(s){
 const counts={price_found:0,found_no_price:0,not_found:0,blocked:0,searched_uncertain:0,not_attempted:0};
 for(const a of s.assignments)counts[s.results[a.key]?.outcome??"not_attempted"]++;
 const remaining=counts.not_attempted,unresolved=counts.blocked+counts.searched_uncertain;
 const verified=!s.dirty&&s.publication?.verified===true;
 return {run_id:s.plan.run_id,total:s.assignments.length,counts,remaining,verified,engine_outcome:s.publication?.outcome??null,mission:remaining?"incomplete":!verified?"publication_pending":unresolved?"accounted_with_blockers":s.publication?.outcome==="complete"?"complete":"validation_incomplete"};
}
function record(s,a,r){
 assert(pending(s).some(x=>x.key===a.key),"Unknown or already resolved assignment");
 assert(outcomes.has(r?.outcome)&&typeof r.notes==="string"&&r.notes.trim()&&typeof r.method==="string"&&r.method.trim(),"Missing actual research evidence");
 assert(Number.isInteger(r.quote_attempts)&&r.quote_attempts>=0,"Missing quote attempts");
 assert(Array.isArray(r.observations),"Missing observation array");
 assert(r.outcome==="price_found"?r.observations.length>0:r.observations.length===0,"Price outcome disagrees with evidence");
 for(const o of r.observations)assert(o.task_id===a.task_id&&o.item_id===a.item_id&&typeof o.subtotal==="number","Observation does not match assignment");
 s.results[a.key]=clone(r);s.dirty=true;return s;
}
function reopen(s,a,reason){
 const previous=s.results[a?.key];
 assert(previous&&typeof reason==="string"&&reason.trim(),"Retry requires a saved result and reason");
 const rejected=s.publication?.rejected?.length>0;
 assert(rejected||["blocked","searched_uncertain","found_no_price"].includes(previous.outcome),"Already-accounted assignment has no retriable evidence");
 (s.superseded??=[]).push({key:a.key,reason:reason.trim(),at:new Date().toISOString(),result:clone(previous)});
 delete s.results[a.key];s.dirty=true;return s;
}
function submission(s,phase){
 const sources=[],observations=[];
 for(const t of s.plan.tasks){
  const entries=t.item_ids.map(i=>[i,s.results[key(t.task_id,i)]]).filter(x=>x[1]);
  if(!entries.length)continue;
  const rows=entries.flatMap(x=>x[1].observations);observations.push(...rows);
  const all=entries.length===t.item_ids.length;
  const blocked=entries.every(x=>x[1].outcome==="blocked");
  const clean=entries.every(x=>!["blocked","searched_uncertain"].includes(x[1].outcome));
  sources.push({task_id:t.task_id,store:t.store,scope:t.kind,item_ids:entries.map(x=>x[0]),status:all&&clean?"checked":blocked?"blocked":"partial",method:[...new Set(entries.map(x=>x[1].method))].join("; "),offers_recorded:rows.length,quote_attempts:entries.reduce((n,x)=>n+x[1].quote_attempts,0),notes:"Persistent mission; "+entries.length+" of "+t.item_ids.length+" assignments recorded.",item_results:entries.map(([item_id,r])=>({item_id,outcome:r.outcome,notes:r.notes}))});
 }
 return {plan:s.plan,sources,observations,phase,notes:"Persistent mission; "+pending(s).length+" individual assignments remain unattempted."};
}
async function checkpoint(s,io,phase="checkpoint"){
 const result=await io.publish(submission(s,phase));
 s.publication={verified:result.verified===true,outcome:result.outcome??"failed",commit:result.commit??null,rejected:result.rejected??[],phase};
 // A rejected price must be corrected, not silently counted as complete.
 if(result.verified&&!(result.rejected||[]).length)s.dirty=false;
 await io.save(clone(s));
 if(!result.verified||(result.rejected||[]).length)throw Error("Publication not verified or evidence rejected; inspect saved state");
 return result;
}
async function drain(s,io,{checkpointEvery=5,shouldStop=()=>false}={}){
 assert(Number.isInteger(checkpointEvery)&&checkpointEvery>0,"Invalid checkpoint interval");
 assert(typeof io.research==="function"&&typeof io.save==="function"&&typeof io.publish==="function","Research, durable storage and publisher adapters required");
 let since=0;
 if(s.dirty)await checkpoint(s,io);
 for(const a of pending(s)){
  if(await shouldStop())break;
  // Provider errors are not retailer blockers. Retain unresolved assignment and surface error.
  let r;
  try{r=await io.research(clone(a),clone(s.plan));record(s,a,r);await io.save(clone(s));}
  catch(e){if(s.dirty)await checkpoint(s,io);throw e;}
  since++;
  if(since>=checkpointEvery||!s.publication){await checkpoint(s,io);since=0;}
 }
 if(s.dirty||!pending(s).length&&s.publication?.phase!=="final")await checkpoint(s,io,pending(s).length?"checkpoint":"final");
 return status(s);
}
return {start,pending,status,record,reopen,submission,checkpoint,drain};
})()

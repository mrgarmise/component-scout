(async function scoutTests(engine,data){
const tests=[];const assert=(v,m)=>{if(!v)throw Error(m||"assertion failed")};
async function test(name,fn){try{await fn();tests.push({name,pass:true})}catch(e){tests.push({name,pass:false,error:String(e)})}}
const tasks=engine.plan(data),t=tasks.find(x=>x.kind==="tracking"),ts=new Date().toISOString();
const previous=data.observations.find(o=>o.url===t.url&&o.item_id===t.item_ids[0]&&o.quantity===t.quantity);
const row={...previous,shipping:null,checked_at:ts,task_id:t.task_id,consumer_eligible:true,evidence_method:"direct_listing",quote_status:"incomplete"};
row.cost_evidence=Object.fromEntries(["subtotal","shipping","tax","fees"].map(k=>[k,row[k]===null?{status:"unknown",basis:"Synthetic unknown"}:{status:"confirmed",basis:"Synthetic evidence",source_url:row.url}]));

const source={task_id:t.task_id,store:t.store,scope:t.item_ids.join(", "),item_ids:t.item_ids,status:"partial",method:"fixture",notes:"Synthetic test only",offers_recorded:1,quote_attempts:0};
const batch={run_id:"fixture",checked_at:ts,tasks,sources:[source],observations:[row]};
const prep=(b=batch,tokens=[])=>engine.prepare(data,tasks,b,Date.now(),tokens);
await test("historical schema",()=>data.observations.forEach(o=>engine.validate(o,engine.catalog(data),Date.now(),false)));
await test("deterministic plan covers all items",()=>{assert(engine.stable(tasks)===engine.stable(engine.plan(data)));assert(data.items.every(i=>tasks.some(t=>t.item_ids.includes(i.id))))});
await test("partial coverage",()=>{const p=prep();assert(p.rows.length===1&&p.outcome==="partial"&&p.run.sources.length===tasks.length)});
await test("invalid price quarantined",()=>{const p=prep({...batch,observations:[row,{...row,subtotal:-1}]});assert(p.rows.length===1&&p.rejected.length===1)});
await test("missing mandatory cost never verified",()=>assert(prep({...batch,observations:[{...row,shipping:null,quote_status:"verified"}]}).rows.length===0));
await test("consumer eligibility enforced",()=>assert(prep({...batch,observations:[{...row,consumer_eligible:false}]}).rows.length===0));
await test("private delivery detail rejected",()=>assert(prep({...batch,observations:[{...row,notes:"destination 12345"}]},["12345"]).rows.length===0));
await test("unknown field rejected",()=>assert(prep({...batch,observations:[{...row,private_address:"fixture"}]}).rows.length===0));
await test("append-only and idempotent",()=>{const p=prep();const m=engine.merge(data,p.rows,[p.run]);assert(engine.verify(data,m,m));assert(engine.stable(m)===engine.stable(engine.merge(m,p.rows,[p.run])))});
await test("cross-task duplicate suppressed",()=>{const p=prep(),m=engine.merge(data,p.rows,[p.run]);assert(engine.merge(m,[{...row,task_id:"other"}],[]).observations.length===m.observations.length)});
await test("readback detects missing history",()=>{let failed=false;try{engine.verify(data,data,{...data,observations:[]})}catch{failed=true}assert(failed)});
await test("transient read recovered",async()=>{let n=0,state=data;const r=await engine.publish({read:async()=>{if(++n===1)throw Error("fixture");return{sha:"a",data:state}},write:async(_,d)=>{state=d;return{commit_sha:"fixture"}}},batch);assert(r.verified&&n===3)});
await test("concurrent change preserved after write conflict",async()=>{let n=0,state=data,sha="a";const r=await engine.publish({read:async()=>({sha,data:state}),write:async(s,d)=>{if(++n===1){state={...state,external_test_metadata:true};sha="b";throw Error("fixture conflict")};assert(s==="b");state=d;return{commit_sha:"fixture"}}},batch);assert(r.verified&&n===2&&state.external_test_metadata)});
await test("readback failure does not claim verified",async()=>{let n=0;const r=await engine.publish({read:async()=>{if(++n>1)throw Error("fixture readback failure");return{sha:"a",data}},write:async()=>({commit_sha:"fixture"})},batch);assert(r.verified===false&&r.outcome==="partial")});
await test("known shipping needs evidence",()=>assert(prep({...batch,observations:[{...row,shipping:4}]}).rows.length===0));
await test("documented partial estimate retained",()=>{const x={...row,shipping:4,tax:null,cost_evidence:{...row.cost_evidence,shipping:{status:"estimated",basis:"Synthetic published shipping rate",source_url:row.url},tax:{status:"unknown",basis:"Tax unavailable"}}};assert(prep({...batch,observations:[x]}).rows.length===1)});
await test("all known costs with estimated component cannot be verified",()=>{const x={...row,subtotal:10,shipping:4,tax:0.84,fees:0,quote_status:"verified",evidence_method:"public_estimator",cost_evidence:{subtotal:{status:"confirmed",basis:"Fixture listing",source_url:row.url},shipping:{status:"estimated",basis:"Fixture rate",source_url:row.url},tax:{status:"confirmed",basis:"Fixture tax",source_url:row.url},fees:{status:"confirmed",basis:"Fixture fees",source_url:row.url}}};assert(prep({...batch,observations:[x]}).rows.length===0);assert(prep({...batch,observations:[{...x,quote_status:"estimated"}]}).rows.length===1)});
await test("unsupported zero cannot be treated as free",()=>assert(prep({...batch,observations:[{...row,shipping:0}]}).rows.length===0));
await test("no cost evidence rejected",()=>{const x={...row};delete x.cost_evidence;assert(prep({...batch,observations:[x]}).rows.length===0)});
return tests;
})

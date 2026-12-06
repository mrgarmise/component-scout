(async function scoutRunner(tools,command,input={},privateTokens=[]){

const repo="mrgarmise/component-scout", ref="1a26fa0cb3dad03f78dad1342b8ce581a1794c7f";
const engineSha="fc46fb658b171a5cebe2e3078ff42aa7fec2f18a",policySha="57a4bf34207868ac2364f87668f0b0c77d7b15f4";
async function get(path,ref){const x=await tools.mcp__GitHub__fetch_file({repository_full_name:repo,path,ref});if(!x?.result?.content||!x.result.sha)throw Error("GitHub read failed for "+path);return x.result}
const eng=await get("scout-engine.js",ref);if(eng.sha!==engineSha)throw Error("Pinned engine integrity mismatch");const engine=eval(eng.content);
const pol=await get("scout-policy.json",ref);if(pol.sha!==policySha)throw Error("Pinned policy integrity mismatch");const policy=JSON.parse(pol.content);
const io={read:async()=>{const f=await get("data.json","main");return{sha:f.sha,data:JSON.parse(f.content)}},write:async(sha,data)=>{const w=await tools.mcp__GitHub__update_file({repository_full_name:repo,path:"data.json",branch:"main",sha,content:JSON.stringify(data,null,2)+"\n",message:"Scout append verified research and coverage"});if(!w?.result?.commit_sha)throw Error("GitHub write not confirmed");return w.result}};

function amazonDifferences(data, policy, now=Date.now()){
 const p=policy.amazon.price_difference, fields=["subtotal","shipping","tax","fees"], money=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
 const amazon=o=>/^(?:https:\/\/)(?:[^/]+\.)?amazon\.com(?:[/:?#]|$)/i.test(o.url||"");
 const latest=new Map();
 for(const o of data.observations){
  const age=now-Date.parse(o.checked_at);
  if(!Number.isFinite(age)||age< -300000||age>48*3600000)continue;
  const key=JSON.stringify([o.item_id,o.seller,o.url,o.quantity,o.kg]);
  if(!latest.has(key)||Date.parse(o.checked_at)>=Date.parse(latest.get(key).checked_at))latest.set(key,o);
 }
 const results=[];
 for(const item of data.items){
  const divisor=o=>item.basis==="kg"?o.kg:o.quantity;
  const offers=[...latest.values()].filter(o=>o.item_id===item.id&&money(o.subtotal)&&["in_stock","unknown"].includes(o.stock)&&money(divisor(o))&&divisor(o)>0&&(item.basis!=="unit"||o.quantity===1));
  const am=offers.filter(amazon), other=offers.filter(o=>!amazon(o));
  if(!am.length||!other.length)continue;
  const stockPreferred=os=>os.some(o=>o.stock==="in_stock")?os.filter(o=>o.stock==="in_stock"):os;
  const a=stockPreferred(am),b=stockPreferred(other);
  const complete=o=>o.quote_status!=="incomplete"&&fields.every(k=>money(o[k]));
  const mode=a.some(complete)&&b.some(complete)?"delivered":"advertised";
  const value=o=>(mode==="delivered"?fields.reduce((n,k)=>n+o[k],0):o.subtotal)/divisor(o);
  const pick=os=>os.filter(o=>mode==="advertised"||complete(o)).sort((x,y)=>value(x)-value(y)||x.url.localeCompare(y.url))[0];
  const x=pick(a),y=pick(b);if(!x||!y)continue;
  const ax=value(x),by=value(y),difference=ax-by,percent=by>0?difference/by*100:null;
  if(Math.abs(difference)<p.minimum_usd_per_basis||percent===null||Math.abs(percent)<p.percent)continue;
  const describe=o=>({seller:o.seller,url:o.url,variant:o.variant,quantity:o.quantity,kg:o.kg,normalized_usd:Math.round(value(o)*100)/100,subtotal:o.subtotal,shipping:o.shipping,tax:o.tax,fees:o.fees,stock:o.stock,quote_status:o.quote_status,checked_at:o.checked_at,unknown_costs:fields.filter(k=>!money(o[k]))});
  results.push({item_id:item.id,name:item.name,basis:item.basis,comparison:mode,amazon:describe(x),other:describe(y),difference_usd:Math.round(difference*100)/100,percent:Math.round(percent*10)/10,direction:difference<0?"Amazon lower":"Amazon higher",qualification:"Catalog-matched candidates; verify exact variant, package contents and eligibility before relying on the difference. Advertised comparisons exclude shipping, tax and fees."});
 }
 return results.sort((x,y)=>Math.abs(y.percent)-Math.abs(x.percent)||x.item_id.localeCompare(y.item_id));
}

if(command==="preflight"){const readme=await get("README.md","main");if(!readme.content.includes("Data contract (v1)"))throw Error("Unsupported README contract");const {sha,data}=await io.read();const catalog=engine.catalog(data);for(const row of data.observations)engine.validate(row,catalog,Date.now(),false);const now=new Date().toISOString();return{run_id:"scout-"+now,started_at:now,base_sha:sha,items:data.items,tasks:engine.plan(data),policy,observations:data.observations.length}}
if(command==="amazon_compare"){const {data}=await io.read();return{amazon_price_differences:amazonDifferences(data,policy),camel_status:policy.amazon.camel.status,threshold:policy.amazon.price_difference};}
if(command==="publish"||command==="dry_run"){
const {plan,sources,observations,phase,notes}=input;if(!plan?.tasks||!plan.run_id||!plan.base_sha)throw Error("Preflight plan required");
if(policy.amazon.camel.status==="manual_only_pending_permission"&&(observations||[]).some(o=>/(?:^|[./])camelcamelcamel\.com(?:[/:?#]|$)/i.test(o.url||"")||Object.values(o.cost_evidence||{}).some(e=>/(?:^|[./])camelcamelcamel\.com(?:[/:?#]|$)/i.test(e?.source_url||""))))throw Error("Camel data ingestion not authorized; do not publish this source");
const batch={run_id:plan.run_id,checked_at:new Date().toISOString(),tasks:plan.tasks,sources:sources||[],observations:observations||[],phase,notes};
if(command==="dry_run"){const {data}=await io.read();const p=engine.prepare(data,batch.tasks,batch,Date.now(),privateTokens);return{outcome:p.outcome,accepted:p.rows.length,rejected:p.rejected,coverage:p.run.sources.reduce((a,s)=>(a[s.status]=(a[s.status]||0)+1,a),{}),item_coverage:p.run.item_coverage.map(({item_id,status,counts,planned})=>({item_id,status,counts,planned})),published:false}}
const result=await engine.publish(io,batch,{privateTokens});if(!result.verified)return result;
const {data}=await io.read();const items=engine.catalog(data);const rows=result.rows;const best=[];
for(const id of new Set(rows.map(r=>r.item_id))){const item=items.get(id),offers=rows.filter(r=>r.item_id===id),total=o=>["subtotal","shipping","tax","fees"].every(k=>typeof o[k]==="number")?o.subtotal+o.shipping+o.tax+o.fees:null,norm=o=>total(o)/(item.basis==="kg"?o.kg:o.quantity);const eligible=offers.filter(o=>o.stock==="in_stock"&&o.quote_status!=="incomplete"&&total(o)!==null&&(item.basis!=="unit"||o.quantity===1));eligible.sort((a,b)=>(a.quote_status==="verified"?0:1)-(b.quote_status==="verified"?0:1)||norm(a)-norm(b));const fallback=offers.filter(o=>o.subtotal!==null).sort((a,b)=>(a.stock==="in_stock"?0:1)-(b.stock==="in_stock"?0:1)||a.subtotal/(item.basis==="kg"?a.kg:a.quantity)-b.subtotal/(item.basis==="kg"?b.kg:b.quantity))[0];const chosen=eligible[0]||fallback;if(chosen)best.push({id,target:item.target,basis:item.basis,seller:chosen.seller,url:chosen.url,quantity:chosen.quantity,kg:chosen.kg,subtotal:chosen.subtotal,shipping:chosen.shipping,tax:chosen.tax,fees:chosen.fees,total:total(chosen),known_cost_sum:["subtotal","shipping","tax","fees"].reduce((sum,k)=>sum+(typeof chosen[k]==="number"?chosen[k]:0),0),unknown_costs:["subtotal","shipping","tax","fees"].filter(k=>chosen[k]===null),cost_evidence:chosen.cost_evidence,normalized:eligible.length?norm(chosen):null,quote_status:chosen.quote_status,stock:chosen.stock,at_target:eligible.length>0&&item.target!==null&&norm(chosen)<=item.target})}
return{outcome:result.outcome,verified:true,commit:result.commit,stages:result.stages,accepted:rows.length,rejected:result.rejected,coverage:result.run.sources.reduce((a,s)=>(a[s.status]=(a[s.status]||0)+1,a),{}),missing:result.run.sources.filter(s=>s.status!=="checked").map(s=>({task_id:s.task_id,store:s.store,status:s.status,notes:s.notes})),item_coverage:result.run.item_coverage.map(({item_id,status,counts,planned})=>({item_id,status,counts,planned})),best,amazon_price_differences:amazonDifferences(data,policy),camel_status:policy.amazon.camel.status,observations_after:data.observations.length}
}
throw Error("Unknown Scout command");
})

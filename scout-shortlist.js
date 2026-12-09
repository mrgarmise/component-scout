(async function shortlist(tools, command, evidence) {
  "use strict";
  // Run fixed SKUs only. Pass observations, never invoke retailer code.
  const watch=[
  {
    "id": "bulk-pla",
    "seller": "ELEGOO",
    "variant": "Black Standard PLA 1.75 mm, 10 × 1 kg spools",
    "url": "https://us.elegoo.com/collections/elegoo-3d-printer-filaments-for-fdm-3d-printing/products/elegoo-10kg-pla-filament-1-75mm-fdm-3d-printer-filament-1",
    "quantity": 10,
    "kg": 10,
    "target": 100
  },
  {
    "id": "bulk-petg",
    "seller": "ELEGOO",
    "variant": "White Rapid PETG 1.75 mm, 10 × 1 kg spools",
    "url": "https://us.elegoo.com/collections/10kg-filament-bundles/products/rapid-petg-filament-white-10-kg",
    "quantity": 10,
    "kg": 10,
    "target": 100
  },
  {
    "id": "esp32-cam-five-pack",
    "seller": "Newegg",
    "variant": "Halo Electronics 0X6-0FA5-03SJ3, five ESP32-CAM-MB boards with OV2640 and Micro-USB programmer boards",
    "url": "https://www.newegg.com/p/0X6-0FA5-03SJ3",
    "quantity": 5,
    "kg": null,
    "target": 50
  },
  {
    "id": "esp32-microusb-cable-five",
    "seller": "Monoprice",
    "variant": "Five Monoprice 5457 USB-A to Micro-B 3 ft 28/24 AWG data and power cables",
    "url": "https://www.monoprice.com/product?p_id=5457",
    "quantity": 1,
    "kg": null,
    "target": 10
  },
  {
    "id": "esp32-powered-data-hub",
    "seller": "Monoprice",
    "variant": "Monoprice 21672 externally powered seven-port USB 3.0 data hub with AC adapter",
    "url": "https://www.monoprice.com/Product?p_id=21672",
    "quantity": 1,
    "kg": null,
    "target": 40
  }
];
  if (command==="watch") return watch;
  if (command!=="publish") throw Error("Unknown command");
  const repo="mrgarmise/component-scout";
  const unwrap=r=>r.structuredContent?.structuredContent??r.structuredContent??r;
  async function get(args) {
    const f=unwrap(await tools.mcp__codex_apps__github_fetch_file(args));
    if(!f?.sha||typeof f.content!=="string")throw Error("GitHub read failed: "+args.path);
    return f;
  }
  const runnerRef="0f439910b7406cb3da8e5dbf23e87f718d1709e3";
  const runnerBlob=await get({repository_full_name:repo,path:"scout-runner.js",ref:runnerRef});
  if(runnerBlob.sha!=="b8a8d932e1145134c40ec9ca15a3a9ac3c26dff8")throw Error("Runner pin mismatch");
  const runner=eval(runnerBlob.content);
  async function readData(o) {
    let parts=[], sha=null;
    for(let start=1;start<=480001;start+=24000) {
      const batch=await Promise.all([0,1,2].map(i=>get({...o,start_line:start+i*8000,end_line:start+(i+1)*8000-1})));
      for (const f of batch) {
        sha??=f.sha;
        if(f.sha!==sha)throw Error("Data changed during range read; retry this read");
        if(f.content)parts.push(f.content);
      }
      const content=parts.join("\n");
      let d;
      try {d=JSON.parse(content);} catch(e) {}
      if(d && Array.isArray(d.items) && Array.isArray(d.observations) && Array.isArray(d.research_runs))return {sha,content,data:d};
      if(batch.some(f=>!f.content))break;
    }
    throw Error("Incomplete catalog and history read");
  }
  const now=new Date().toISOString(), run_id="scout-fixed-"+now.slice(0,10);
  const query={repository_full_name:repo,path:"data.json",ref:"main"};
  const before=await readData(query);
  if(before.data.research_runs.some(r=>r.run_id===run_id))
    return {outcome:"already_published",verified:true,run_id};
  if(!Array.isArray(evidence)||evidence.length!==watch.length||new Set(evidence.map(x=>x.id)).size!==watch.length)
    throw Error("Supply one real result for each watched SKU");
  const tasks=[],sources=[],observations=[];
  for(const [i,w] of watch.entries()){
    const x=evidence.find(x=>x.id===w.id), task_id="fixed-"+(i+1);
    if(!before.data.items.some(c=>c.id===w.id)||!x||typeof x.notes!=="string"||!x.notes.trim()||x.notes.length>420||!["price_found","above_target","found_no_price","blocked","searched_uncertain"].includes(x.outcome))throw Error("Invalid evidence for "+w.id);
    tasks.push({task_id,kind:"tracking",store:w.seller,item_ids:[w.id],url:w.url,quantity:w.quantity,kg:w.kg});
    if(x.outcome==="price_found"){
      if(typeof x.subtotal!=="number"||!Number.isFinite(x.subtotal)||x.subtotal<=0||!["in_stock","out_of_stock","unknown"].includes(x.stock)||!["indexed_listing","direct_listing"].includes(x.method))throw Error("Invalid price: "+w.id);
      if(w.id.startsWith("esp32-cam-")&&x.subtotal>w.target)throw Error("Use above_target for over-budget camera packs");
      const unknown={status:"unknown",basis:"Not verified on this public listing; no checkout performed."};
      observations.push({...Object.fromEntries(["seller","variant","url","quantity","kg"].map(k=>[k,w[k]])),item_id:w.id,task_id,checked_at:now,subtotal:x.subtotal,shipping:null,tax:null,fees:null,stock:x.stock,quote_status:"incomplete",delivery:null,notes:x.notes,consumer_eligible:true,evidence_method:x.method,cost_evidence:{subtotal:{status:"confirmed",basis:"Advertised price for the fixed SKU and physical quantity from the linked merchant listing.",source_url:w.url},shipping:unknown,tax:unknown,fees:unknown}});
    }
    sources.push({task_id,store:w.seller,scope:w.id,item_ids:[w.id],status:x.outcome==="blocked"?"blocked":x.outcome==="searched_uncertain"?"partial":"checked",method:"Fixed-SKU authorized product feed or public search index",offers_recorded:Number(x.outcome==="price_found"),quote_attempts:0,notes:x.notes,item_results:[{item_id:w.id,outcome:x.outcome==="above_target"?"found_no_price":x.outcome,notes:x.notes}]});
  }
  let first=before;
  const io={
     mcp__GitHub__fetch_file:async o=>{
       if(o.path!=="data.json")return {result:await get(o)};
       if(first){const f=first;first=null;return {result:{sha:f.sha,content:f.content}};}
       return {result:await readData(o)};
     },
     mcp__GitHub__update_file:async o=>({result:unwrap(await tools.mcp__codex_apps__github_update_file(o))})
  };
  const proof=await runner(io,"publish",{plan:{run_id,base_sha:before.sha,tasks},sources,observations,phase:"final",notes:"Fixed watch: 5 of 5 listings accounted for. Old catalog categories are outside this watch; the legacy publisher may flag these intentional omissions. This run is not a broad market scan. Advertised prices only; taxes, shipping and fees are not verified."});
  return {...proof,run_id,attempted:watch.length,priced:observations.length,results:evidence.map(({id,outcome,subtotal})=>({id,outcome,subtotal}))};
})

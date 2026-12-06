#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),{execFileSync,spawnSync}=require("node:child_process");
const repo="mrgarmise/component-scout",pin="0f439910b7406cb3da8e5dbf23e87f718d1709e3",sha="b8a8d932e1145134c40ec9ca15a3a9ac3c26dff8";
const q=eval(fs.readFileSync(path.join(__dirname,"scout-queue.js"),"utf8"));
const dir=path.join(process.env.XDG_STATE_HOME||path.join(os.homedir(),".local","state"),"component-scout");
const file=path.join(dir,"mission.json");
function gh(args,input){return JSON.parse(execFileSync("gh",["api",...args],{input:input===undefined?undefined:JSON.stringify(input),encoding:"utf8",maxBuffer:64*1024*1024}));}
const gitBlobSha=bytes=>crypto.createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
const endpoint=p=>"/repos/"+repo+"/contents/"+p.split("/").map(encodeURIComponent).join("/");
const tools={
 async mcp__GitHub__fetch_file(a){if(a.repository_full_name!==repo)throw Error("Unexpected repository");const bytes=execFileSync("gh",["api",endpoint(a.path),"-X","GET","-f","ref="+(a.ref||"main"),"-H","Accept: application/vnd.github.raw+json"],{maxBuffer:64*1024*1024});return{result:{sha:gitBlobSha(bytes),content:bytes.toString("utf8")}};},
 async mcp__GitHub__update_file(a){if(a.repository_full_name!==repo||a.path!=="data.json"||a.branch!=="main")throw Error("Publisher scope denied");const r=gh([endpoint(a.path),"-X","PUT","--input","-"],{message:a.message,branch:a.branch,sha:a.sha,content:Buffer.from(a.content).toString("base64")});return{result:{commit_sha:r.commit.sha,content_sha:r.content.sha}};}
};
const load=()=>JSON.parse(fs.readFileSync(file,"utf8"));
const save=async s=>{const tmp=file+".tmp";fs.writeFileSync(tmp,JSON.stringify(s,null,2),{mode:0o600});fs.renameSync(tmp,file);};
async function main(){
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const cmd=process.argv[2]||"status";
 if(cmd==="status"){console.log(JSON.stringify(q.status(load()),null,2));return;}
 if(cmd==="next"){console.log(JSON.stringify(q.pending(load())[0]||null,null,2));return;}
 // flock releases on exit, including a crash. Never unlink a live lock inode.
 if(process.env.SCOUT_WORKER_LOCKED!=="yes"){
  const attempt=spawnSync("flock",["-n",path.join(dir,"worker.flock"),"env","SCOUT_WORKER_LOCKED=yes",process.execPath,__filename,...process.argv.slice(2)],{stdio:"inherit"});
  if(attempt.error)throw attempt.error;
  process.exitCode=attempt.status??1;return;
 }

 const f=await tools.mcp__GitHub__fetch_file({repository_full_name:repo,path:"scout-runner.js",ref:pin});
 const bytes=Buffer.from(f.result.content);const actual=gitBlobSha(bytes);
 if(f.result.sha!==sha||actual!==sha)throw Error("Pinned runner verification failed");
 const run=eval(f.result.content);
 const publish=input=>run(tools,"publish",input,process.env.SCOUT_PRIVATE_ZIP?[process.env.SCOUT_PRIVATE_ZIP]:[]);
 if(!process.env.SCOUT_PRIVATE_ZIP)throw Error("Set SCOUT_PRIVATE_ZIP privately; required for publisher privacy filter");
 if(cmd==="start"){
  if(fs.existsSync(file)){const old=load();if(q.status(old).mission!=="complete")throw Error("Existing unfinished mission; resume it rather than replacing it");fs.copyFileSync(file,path.join(dir,"archive-"+Date.now()+".json"));}
  const s=q.start(await run(tools,"preflight"));await save(s);console.log(JSON.stringify(q.status(s),null,2));return;
 }
 const s=load();
 if(cmd==="retry"){
  const [task,item,reason]=process.argv.slice(3);const a=s.assignments.find(x=>x.task_id===task&&x.item_id===item);
  if(!a||!reason)throw Error("retry needs TASK_ID ITEM_ID REASON");
  q.reopen(s,a,reason);await save(s);console.log(JSON.stringify(q.status(s),null,2));return;
 }
 if(cmd==="run"){
  const adapter=process.argv[3];if(!adapter)throw Error("Supply a trusted, authorized retailer research adapter module; no provider bundled");
  const research=require(path.resolve(adapter));if(typeof research!=="function")throw Error("Adapter must export research(assignment,plan)");
  const result=await q.drain(s,{research,save,publish});
  console.log(JSON.stringify(result,null,2));if(result.mission!=="complete")process.exitCode=2;return;
 }
 if(cmd==="submit"){
  const a=q.pending(s)[0];if(!a)throw Error("No pending assignment");
  const r=JSON.parse(fs.readFileSync(0,"utf8"));q.record(s,a,r);await save(s);
  const result=await q.checkpoint(s,{save,publish},q.pending(s).length?"checkpoint":"final");
  console.log(JSON.stringify({status:q.status(s),publication:result},null,2));return;
 }
 throw Error("Commands: start, status, next, submit, retry TASK_ID ITEM_ID REASON, run");
}
main().catch(e=>{console.error("Scout failed: "+String(e.message).replace(/\b\d{5}(?:-\d{4})?\b/g,"[redacted]"));process.exitCode=1;});

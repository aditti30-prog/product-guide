import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadApprovedMap,validateScenarios,createPlayground } from './playground.mjs';
import { fixture } from './playground-fixture.mjs';
import { createAgUiHandler } from '../ag-ui.mjs';

test('approved loader rebuilds and rejects stale review inputs, not cached runtime artifacts',()=>{
  const f=fixture();
  try {
    const maps=loadApprovedMap(f.dir);
    assert.ok(maps.runtimeMap.elements.some(x=>x.id==='cancel-invoice'));
    writeFileSync(join(f.dir,'runtime-map.json'),'{}');
    assert.ok(loadApprovedMap(f.dir).runtimeMap.elements.length>0);
    const path=join(f.dir,'product-map.json');
    writeFileSync(path,readFileSync(path,'utf8')+'\n');
    assert.throws(()=>loadApprovedMap(f.dir));
  }finally{f.cleanup()}
});
test('scenario contract rejects forged shapes, ambiguous routes, foreign fields and unknown element IDs',()=>{
  const f=fixture();
  try {
    const {runtimeMap}=loadApprovedMap(f.dir);
    assert.equal(validateScenarios(f.scenarios,runtimeMap).length,3);
    const s=f.scenarios[1];
    for(const bad of [
      {...s,routeParams:{id:'42'}},{...s,route:'/admin/risk-queue'},
      {...s,elementAvailability:{'cancel-invoice':'true'}},{...s,elementAvailability:{bogus:true}},
      {...s,screenContext:{internalScore:42}},{...s,anchorsPresent:['create-invoice-button']},
      {...s,entitlements:['a','a']},{...s,role:undefined},{...s,id:'x'.repeat(201)},
    ]) assert.throws(()=>validateScenarios([bad],runtimeMap));
    assert.throws(()=>validateScenarios([s,s],runtimeMap));
  }finally{f.cleanup()}
});
test('same guide engine enforces simulated record state, isolates history and projects only allowed diagnostics',async()=>{
  const f=fixture();
  try {
    const maps=loadApprovedMap(f.dir);
    const prompts=[];
    const playground=createPlayground({...maps,scenarios:f.scenarios,token:'test',mode:'offline',model:{call:async({user})=>{
      const p=JSON.parse(user);prompts.push(p);
      return JSON.stringify({status:'answered',answer:'Select Cancel invoice.',sources:['cancel-invoice'],steps:{type:'element',id:'cancel-invoice'}});
    }}});
    const agent=createAgUiHandler({guide:playground.guide,getGuideContext:playground.getGuideContext,projectDiagnostics:playground.projectDiagnostics});
    const ask=(scenario,auth='Bearer test',session='one')=>agent(new Request('http://local/agent',{method:'POST',headers:{authorization:auth},body:JSON.stringify({threadId:'thread',runId:'run',state:{productGuideScenario:scenario,productGuideSession:session,role:'admin',elementAvailability:{'cancel-invoice':true}},messages:[{role:'user',content:'earlier question'},{role:'user',content:'How do I cancel this invoice?'}]})}));
    assert.equal((await ask('paid','wrong')).status,401);
    assert.equal((await ask('invalid')).status,400);
    assert.equal(prompts.length,0);
    const paid=await (await ask('paid')).text();
    assert.match(paid,/Paid invoices cannot be cancelled/);
    assert.match(paid,/"status":"unavailable"/);
    assert.deepEqual(prompts[0].earlierQuestions,[]);
    assert.equal(prompts[0].screen['screen:invoiceStatus'].value,'Paid');
    const unpaid=await (await ask('unpaid')).text();
    assert.match(unpaid,/Select Cancel invoice/);
    assert.match(unpaid,/"status":"answered"/);
    assert.deepEqual(prompts[1].earlierQuestions,[]);
    const followUp=await (await ask('unpaid')).text();assert.deepEqual(prompts[2].earlierQuestions,['How do I cancel this invoice?']);
    assert.match(followUp,/"historyCount":1/);
    const reset=await (await ask('unpaid','Bearer test','two')).text();assert.deepEqual(prompts[3].earlierQuestions,[]);
    assert.match(reset,/"historyCount":0/);
    assert.ok(!unpaid.includes('"raw"')&&!unpaid.includes('CANARY-7f3a')&&!unpaid.includes('"anchor"'));
    assert.ok(!JSON.stringify(playground.config).includes('risk-override'));
  }finally{f.cleanup()}
});

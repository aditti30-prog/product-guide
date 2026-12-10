import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRuntimeMap, deriveDenylist, approvalManifest, sha256File } from '../../../skills/product-guide/scripts/lib.mjs';
import { createAgUiHandler } from '../ag-ui.mjs';
import { createPlayground, validateScenarios, loadApprovedGuide, openPlayground } from './playground.mjs';

const fixture = fileURLToPath(new URL('../../../test/fixtures/invoicing/', import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const source = read(join(fixture, 'product-guide/product-map.json'));
const runtimeMap = buildRuntimeMap(source, 'fixture');
const denylist = deriveDenylist(source, read(join(fixture,'product-guide/denylist-extra.json')));
const basic = { role: 'member', plan: 'basic', entitlements: [] };
const scenarios = [
  { id: 'list', label: 'Basic list', user: basic, route: '/invoices' },
  { id: 'paid', label: 'Pro edit', user: {role:'admin',plan:'pro',entitlements:['recurring-invoices']}, route:'/invoices/:id/edit',routeParams:{id:'42'},screenContext:{invoiceStatus:'Paid'} }
];
const make = options => createPlayground({ runtimeMap,denylist,scenarios,token:'test-token',mode:'test',model:{call:async () => JSON.stringify({status:'answered',answer:'Select New invoice.',sources:['create-invoice-button'],steps:{type:'element',id:'create-invoice-button'}})},...options });
const request = (body, token='test-token') => new Request('http://local/agent', {method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
const input = (id='list',threadId='thread',message='new invoice') => ({threadId,runId:'run',state:{productGuideRoute:id},messages:[{role:'user',content:message}]});
const events = async res => (await res.text()).trim().split('\n\n').map(x=>JSON.parse(x.slice(6)));

test('scenario contract accepts arbitrary products, rejects invalid combinations and unresolved dynamic routes',()=>{
  const [a,b]=validateScenarios(runtimeMap,scenarios);
  assert.equal(a.input.route,'/invoices');assert.equal(b.input.route,'/invoices/42/edit');
  for(const invalid of [
    {...scenarios[0],id:'bad id'}, {...scenarios[0],route:'/admin/risk-queue'},
    {...scenarios[1],routeParams:{}}, {...scenarios[1],routeParams:{id:'../x'}},
    {...scenarios[1],screenContext:{privateValue:'secret'}},
    {...scenarios[1],elementAvailability:{'recurring-invoice-toggle':true}},
    {...scenarios[0],anchorsPresent:['recurring-invoice-toggle']},
    {...scenarios[0],user:{...basic,entitlements:'recurring-invoices'}}
  ]) assert.throws(()=>validateScenarios(runtimeMap,[invalid]));
  assert.throws(()=>validateScenarios(runtimeMap,[scenarios[0],scenarios[0]]));
  const other={routes:[{path:'/orders',label:'Orders'}],elements:[{id:'ship',route:'/orders',label:'Ship',requiresStateCheck:true,anchor:{type:'testid',value:'ship'}}]};
  const sample={id:'order',label:'Order',user:{role:'operator',plan:'standard',entitlements:['unused']},route:'/orders',elementAvailability:{ship:false}};
  assert.equal(validateScenarios(other,[sample])[0].user.elementAvailability.ship,false);
  assert.throws(()=>validateScenarios(other,[{...sample,elementAvailability:{ship:'true'}}]));
  assert.throws(()=>validateScenarios(other,[{...sample,anchorsPresent:['ship']}]));
});
test('approval gate recompiles instead of trusting cached or stale runtime artifacts',()=>{
  const dir=mkdtempSync(join(tmpdir(),'guide-playground-'));
  try{
    cpSync(fixture,dir,{recursive:true});
    const root=join(dir,'product-guide'),path=join(root,'product-map.json'),map=read(path);
    map.outsideRepo.forEach(x=>x.acknowledged=true);
    writeFileSync(path,JSON.stringify(map));
    // Synthetic approval record for testing only; never generated for an operator's private map.
    assert.throws(()=>loadApprovedGuide(root),/could not be compiled/);
    writeFileSync(join(root,'approval-record.json'),JSON.stringify({approved:true,mapSha256:sha256File(path),manifest:approvalManifest(root,map)}));
    writeFileSync(join(root,'runtime-map.json'),'{"tampered":true}');
    assert.ok(loadApprovedGuide(root).runtimeMap.routes.length>0);
    writeFileSync(join(root,'denylist-extra.json'),'{}');
    assert.throws(()=>loadApprovedGuide(root),/could not be compiled/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('thread binding rejects scenario changes, and invalid or unauthorized input consumes no calls',async()=>{
  const pg=make({maxCalls:1});
  const handler=createAgUiHandler({guide:pg.guide,getGuideContext:pg.context,projectInspection:pg.inspection});
  assert.equal((await handler(request(input('bad')))).status,502);
  assert.equal((await handler(request(input(),'wrong'))).status,502);
  assert.equal(pg.config().remaining,1);
  const answer=await events(await handler(request(input())));
  const inspect=answer.find(e=>e.name==='product-guide.inspection').value;
  assert.equal(inspect.status,'answered');assert.equal(inspect.remaining,0);
  assert.ok(inspect.supplied.includes('create-invoice-button'));
  assert.ok(inspect.cited.includes('create-invoice-button'));
  assert.ok(!Object.hasOwn(inspect,'raw'));
  assert.equal((await handler(request(input('paid')))).status,502);
  assert.equal((await handler(request(input('list','new-thread')))).status,429);
});
test('malicious model answer and invented citation never reach inspection or chat',async()=>{
  const pg=make({model:{call:async()=>JSON.stringify({status:'answered',answer:'CANARY-7f3a',sources:['CANARY-7f3a'],steps:null})}});
  const handler=createAgUiHandler({guide:pg.guide,getGuideContext:pg.context,projectInspection:pg.inspection});
  const e=await events(await handler(request(input())));
  assert.ok(!JSON.stringify(e).includes('CANARY-7f3a'));
  assert.equal(e.find(x=>x.name==='product-guide.inspection').value.invalidCitationCount,1);
  assert.equal(e.find(x=>x.name==='product-guide.inspection').value.status,'unknown');
});
test('private mode requires explicit live consent and configuration; fixture cannot be combined with private map',()=>{
  assert.equal(openPlayground({env:{},token:'x'}),null);
  assert.throws(()=>openPlayground({env:{GUIDE_PLAYGROUND_DIR:'/private',GUIDE_PLAYGROUND_FIXTURE:'1'},token:'x'}));
  assert.throws(()=>openPlayground({env:{GUIDE_PLAYGROUND_DIR:'/private',GUIDE_PLAYGROUND_SCENARIOS:'/private/scenarios.json',GUIDE_MODEL_KEY:'x'},token:'x'}),/Explicit live opt-in/);
});

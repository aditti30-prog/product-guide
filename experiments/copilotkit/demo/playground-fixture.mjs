// Synthetic fixture setup shared by Node and browser tests; never used for private maps.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
export function fixture() {
  const root=mkdtempSync(join(tmpdir(),'guide-playground-'));
  const dir=join(root,'product-guide');
  const original=fileURLToPath(new URL('../../../test/fixtures/invoicing/',import.meta.url));
  cpSync(original,root,{recursive:true});
  const mapPath=join(dir,'product-map.json');
  const map=JSON.parse(readFileSync(mapPath,'utf8'));
  map.outsideRepo.forEach(x=>x.acknowledged=true);
  map.elements.push({id:'cancel-invoice',label:'Cancel invoice',purpose:'Cancels an unpaid invoice',route:'/invoices/:id/edit',anchor:null,visibility:'customer',status:'observed',evidence:['src/i18n/en.json'],requiresStateCheck:true,stateUnavailableReason:'Paid invoices cannot be cancelled.',discloseWhenUnavailable:true});
  map.knowledge.push({id:'kb-cancel-invoice',type:'how',questions:['How do I cancel this invoice?'],answer:'Select Cancel invoice.',elements:['cancel-invoice'],routes:['/invoices/:id/edit'],visibility:'customer',status:'observed',evidence:['src/i18n/en.json']});
  writeFileSync(mapPath,JSON.stringify(map));
  writeFileSync(join(dir,'tests.json'),JSON.stringify({cases:[{id:'t1',question:'What does overdue mean?',asker:{role:'member',plan:'basic'},expect:'answer',got:{knowledge:'kb-invoice-overdue'},verdict:'pass'}]}));
  const run=(script,...args)=>execFileSync(process.execPath,[fileURLToPath(new URL('../../../skills/product-guide/scripts/'+script,import.meta.url)),dir,...args],{stdio:'inherit'});
  run('check-tests.mjs','--record');run('approve.mjs','--reviewer','Synthetic CI fixture');
  const scenarios=[
    {id:'basic',label:'Basic member — invoices',role:'member',plan:'basic',entitlements:[],route:'/invoices'},
    {id:'paid',label:'Pro admin — paid invoice',role:'admin',plan:'pro',entitlements:['recurring-invoices'],route:'/invoices/43/edit',routeParams:{id:'43'},elementAvailability:{'cancel-invoice':false},screenContext:{invoiceStatus:'Paid'}},
    {id:'unpaid',label:'Pro admin — unpaid invoice',role:'admin',plan:'pro',entitlements:['recurring-invoices'],route:'/invoices/42/edit',routeParams:{id:'42'},elementAvailability:{'cancel-invoice':true},screenContext:{invoiceStatus:'Overdue'}}
  ];
  const scenarioFile=join(root,'scenarios.json');
  writeFileSync(scenarioFile,JSON.stringify(scenarios));
  return {root,dir,scenarios,scenarioFile,cleanup:()=>rmSync(root,{recursive:true,force:true})};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const f=fixture();
  const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{stdio:'inherit',env:{...process.env,GUIDE_PLAYGROUND_DIR:f.dir,GUIDE_PLAYGROUND_SCENARIOS:f.scenarioFile,GUIDE_PLAYGROUND_OFFLINE:'1',GUIDE_DEMO_LIVE:'0',GUIDE_MODEL_KEY:''}});
  const stop=()=>{child.kill();};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
  child.on('exit',code=>{f.cleanup();process.exit(code??0)});
}

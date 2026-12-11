import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuidancePolicy,approvedAnchor,safePath} from '../src/guidance.mjs';
const runtimeMap={routes:[{path:'/list',label:'List'},{path:'/item/:id',label:'Item'}],elements:[
 {id:'open',label:'Open',route:'/list',anchor:{type:'guide-id',value:'open'}},
 {id:'edit',label:'Edit',route:'/item/:id',anchor:{type:'role',role:'button',name:'Edit'},requiresRole:['admin'],requiresEntitlement:['edit'],requiresStateCheck:true},
 {id:'pending',label:'Pending',route:'/list',anchor:{type:'guide-id',value:'pending',proposed:true}}
]};
const policy=createGuidancePolicy({runtimeMap,allowPath:p=>['/list','/item/42','/item/43'].includes(p)});
const user={role:'admin',entitlements:['edit'],routeParams:{id:'42'}};
const context={route:'/item/42',routeParams:{id:'42'},elementAvailability:{edit:true}};
test('projection requires canonical IDs, concrete approved paths and complete sequences',()=>{
 const good={elementId:'edit',route:'/item/:id',path:'/item/42',anchor:{type:'id',value:'forged'}};
 assert.deepEqual(policy.project({steps:[good]}),{highlights:[{id:'edit',label:'Edit',route:'/item/:id',path:'/item/42'}],navigation:null});
 for(const bad of [{...good,path:'/item/99'},{...good,route:'/list'},{...good,elementId:'__proto__'}])assert.equal(policy.project({steps:[good,bad]}),null);
 assert.equal(policy.project({steps:[{elementId:'pending',route:'/list',path:'/list'}]}),null);
 assert.equal(policy.project({link:{path:'//evil.test'}}),null);
});
test('fresh authorization rejects state, role, entitlement, record and context mismatches',()=>{
 const input={id:'edit',path:'/item/42',user,context};
 assert.deepEqual(policy.authorize(input),{id:'edit',label:'Edit',route:'/item/:id',path:'/item/42',anchor:{type:'role',role:'button',name:'Edit'}});
 for(const bad of [{user:null},{user:{...user,role:'viewer'}},{user:{...user,entitlements:[]}},{context:{...context,elementAvailability:{}}},{context:{...context,elementAvailability:{edit:false}}},{context:{...context,route:'/item/43'}},{context:{...context,routeParams:{id:'43'}}},{path:'/item/43'},{id:'open'},{id:'__proto__'}])assert.equal(policy.authorize({...input,...bad}),null);
});
test('only literal approved anchor forms and safe internal paths',()=>{
 for(const bad of [null,{type:'css',value:'*'},{type:'id',value:''},{type:'id',value:'x',proposed:true},{type:'role',role:'button'}])assert.equal(approvedAnchor(bad),null);
 for(const bad of ['//evil.test','/a/../b','/a/%2e%2e','/a/%2f','/a/%5c','/a?x=1','/a#x','/a\\b','https://evil.test','/a/%xx'])assert.equal(safePath(bad),false,bad);
 assert.equal(safePath('/item/42'),true);
});

test('deferred steps retain the canonical route but never fabricate a record link', () => {
  const open = { elementId: 'open', route: '/list', path: '/list' };
  const edit = { elementId: 'edit', route: '/item/:id', path: null };
  assert.deepEqual(policy.project({ steps: [open, edit] }).highlights, [
    { id: 'open', label: 'Open', route: '/list', path: '/list' },
    { id: 'edit', label: 'Edit', route: '/item/:id', path: null },
  ]);
  assert.equal(policy.project({ steps: [{ ...open, path: null }] }), null);
  assert.equal(policy.project({ steps: [open, { ...edit, path: '/item/99' }] }), null);
  assert.equal(policy.authorize({ id: 'edit', path: '/item/42', user, context: { ...context, routeParams: undefined } }), null);
  assert.equal(policy.authorize({ id: 'edit', path: '/item/43', user, context }), null);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bubblePosition,guidanceNotice} from './guidance.mjs';
const viewport={width:320,height:220};
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
test('positioning tries safe edges, shifts within viewport, and omits impossible bubbles',()=>{
 for(const target of [rect(0,0,50,30),rect(270,190,50,30),rect(130,95,60,30),rect(0,90,40,30)]){
   const p=bubblePosition(target,100,40,viewport);
   assert.ok(p);
   assert.ok(p.left>=8&&p.top>=8&&p.left+100<=312&&p.top+40<=212);
   assert.ok(p.left>=target.right||p.left+100<=target.left||p.top>=target.bottom||p.top+40<=target.top);
 }
 assert.equal(bubblePosition(rect(0,0,320,220),100,40,viewport),null);
 assert.equal(bubblePosition(rect(100,100,40,40),100,40,viewport,[rect(0,0,320,220)]),null);
 assert.equal(bubblePosition(rect(100,100,40,40),400,40,viewport),null);
});
test('only target states say the option is unavailable; checking and outcomes read plainly',()=>{
 for(const s of ['checking','denied','error','route'])assert.doesNotMatch(guidanceNotice(s),/not visible or available/,s);
 for(const s of ['missing','hidden','disabled','obstructed'])assert.match(guidanceNotice(s),/not visible or available/,s);
 assert.match(guidanceNotice('visible'),/No action was taken/);
 assert.equal(guidanceNotice('unknown-state'),'');
});

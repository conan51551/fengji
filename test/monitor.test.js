import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SignalGate} from '../monitor/gate.js';
import {frameSignals} from '../monitor/detection.js';
test('短暂命中不触发提醒，连续命中 600ms 后确认，消失 1500ms 后解除',()=>{
 const g=new SignalGate();
 assert.deepEqual(g.update(['game'],false,0),[]);
 assert.deepEqual(g.update([],false,500),[]);
 assert.deepEqual(g.update(['game'],false,1000),[]);
 assert.deepEqual(g.update(['game'],false,1599),[]);
 assert.deepEqual(g.update(['game'],false,1600),['game']);
 assert.deepEqual(g.update([],false,3099),['game']);
 assert.deepEqual(g.update([],false,3100),[]);
});
test('黑屏持续 3 秒才提醒，恢复后可重新确认',()=>{
 const g=new SignalGate();
 assert.deepEqual(g.update([],true,0),[]);
 assert.deepEqual(g.update([],true,2999),[]);
 assert.deepEqual(g.update([],true,3000),['black']);
 g.reset();assert.deepEqual(g.update([],true,9000),[]);
});
test('各类信号独立确认，不把交替闪现累计成持续命中',()=>{
 const g=new SignalGate();
 assert.deepEqual(g.update(['game'],false,0),[]);
 assert.deepEqual(g.update(['indicator'],false,500),[]);
 assert.deepEqual(g.update(['game'],false,1000),[]);
 assert.deepEqual(g.update(['game','indicator'],false,1600),['game']);
 assert.deepEqual(g.update(['game','indicator'],false,2200),['game','indicator']);
});
test('纯黑画面判为黑屏候选，纯灰画面判为灰屏候选',()=>{
 const frame=value=>{const data=new Uint8ClampedArray(128*72*4);for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=value;data[i+3]=255}return {width:128,height:72,data}};
 assert(frameSignals(frame(0)).black);
 assert(!frameSignals(frame(150)).black);
 assert(frameSignals(frame(150)).kinds.includes('unresponsive'));
 assert(!frameSignals(frame(255)).kinds.includes('game'));
});

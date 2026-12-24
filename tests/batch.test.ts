import test from 'node:test';
import assert from 'node:assert/strict';
import {StablePage,defaultEdit,scanLook,copyTone} from '../src/model.ts';
test('stable capture waits for removal before next page',()=>{
 const t=new StablePage(),q=defaultEdit().corners;
 assert.equal(t.observe(q,0),false);assert.equal(t.observe(q,1000),true);
 assert.equal(t.observe(q,4000),false);
 for(let i=0;i<3;i++)t.observe(null,5000+i*350);
 assert.equal(t.observe(q,6200),false);assert.equal(t.observe(q,7300),true);
});
test('50 pages retain individual geometry and sources when applying tone',()=>{
 const tone=scanLook(defaultEdit(),'clear');
 for(let i=0;i<50;i++){const p=defaultEdit();p.rotation=i%4*90;p.corners[0]=i/500;
 const next=copyTone(p,tone);assert.deepEqual(next.corners,p.corners);assert.equal(next.rotation,p.rotation);assert.equal(next.filter,'clear');assert.equal(p.filter,'original')}
});
test('writing is mild and auto responds to low light',()=>{const p=defaultEdit();assert.ok(scanLook(p,'writing').sharpness<scanLook(p,'clear').sharpness);assert.ok(scanLook(p,'auto',90).shadow);assert.equal(scanLook(p,'auto',200).shadow,false)});

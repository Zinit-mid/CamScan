import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultEdit,scanLook} from '../src/model.ts';

test('sharp and clear looks activate high sharpness and shadow normalization while keeping corners and rotation',()=>{
 const base={...defaultEdit(),corners:[0.05,0.06,0.95,0.04,0.94,0.96,0.06,0.95],rotation:90};
 const sharp=scanLook(base,'sharp');
 assert.equal(sharp.filter,'clear');
 assert.equal(sharp.shadow,true);
 assert.ok(sharp.sharpness>=0.85);
 assert.equal(sharp.rotation,90);
 assert.deepEqual(sharp.corners,base.corners);

 const clear=scanLook(base,'clear');
 assert.equal(clear.filter,'clear');
 assert.equal(clear.shadow,true);
 assert.ok(clear.sharpness>=0.65);

 const bw=scanLook(base,'bw');
 assert.equal(bw.filter,'bw');
 assert.equal(bw.shadow,true);
 assert.ok(bw.sharpness>=0.5);

 const orig=scanLook(sharp,'original');
 assert.equal(orig.filter,'original');
 assert.equal(orig.sharpness,0);
 assert.equal(orig.shadow,false);
 assert.equal(orig.rotation,90);
 assert.deepEqual(orig.corners,base.corners);
});

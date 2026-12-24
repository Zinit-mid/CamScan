import test from 'node:test';
import assert from 'node:assert/strict';
import {exportStem,presets} from '../src/model.ts';
test('Vietnamese filename, no duplicate extension or path traversal',()=>{
 assert.equal(exportStem(' Hóa đơn 9173.PDF '),'Hóa đơn 9173');
 assert.equal(exportStem('...'),'');assert.equal(exportStem('.pdf'),'');
 assert.equal(exportStem('a/b:c'),'a_b_c');assert.ok(presets.standard.quality>=90);
});

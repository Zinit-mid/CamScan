import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultEdit,validCorners,reorder,searchDocs,presets,scanPageLimit,type Doc} from '../src/model.ts';
test('default edit retains the full page and is non-destructive',()=>{const a=defaultEdit(),b=defaultEdit();a.corners[0]=.15;assert.equal(b.corners[0],0);assert.equal(b.filter,'original');assert.equal(b.rotation,0);assert.ok(validCorners(b.corners))});
test('valid convex quadrilateral',()=>assert.ok(validCorners([.11,.1,.9,.15,.86,.9,.06,.8])));
test('reject crossing, inverted, tiny, invalid and out-of-bounds corners',()=>{for(const q of [[0,0,1,1,1,0,0,1],[1,0,0,0,0,1,1,1],[0,0,.00001,0,.00001,.00001,0,.00001],[-1,0,1,0,1,1,0,1],[0,NaN,1,0,1,1,0,1],[0,1]])assert.equal(validCorners(q),false)});
test('reorder 20 pages without altering input or losing identity',()=>{const input=Array.from({length:20},(_,i)=>i+1);const out=reorder(input,0,19);assert.deepEqual(out,[...input.slice(1),1]);assert.equal(new Set(out).size,20);assert.equal(input[0],1);assert.deepEqual(reorder(input,-1,2),input)});
test('Vietnamese unsign search and folder filtering',()=>{const a:Doc={id:'a',name:'Đề toán lớp 8',folder:'Học',updated:10,pages:[]};const b:Doc={...a,id:'b',name:'Đề toán lớp 9',folder:'',updated:12};assert.deepEqual(searchDocs([a,b],'de toan',null).map(d=>d.id),['b','a']);assert.deepEqual(searchDocs([a,b],'de toan','Học').map(d=>d.id),['a']);assert.equal(searchDocs([a,b],'không có',null).length,0)});
test('quality presets have decreasing resolution and JPEG quality',()=>{assert.ok(presets.high.maxSide>presets.standard.maxSide&&presets.standard.maxSide>presets.small.maxSide);assert.ok(presets.high.quality>presets.standard.quality&&presets.standard.quality>presets.small.quality)});

test('native scan supports one page or continuous pages and retakes never append extra pages',()=>{assert.equal(scanPageLimit('single'),1);assert.equal(scanPageLimit('batch'),60);assert.equal(scanPageLimit('batch',true),1)});

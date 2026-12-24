import test from 'node:test';
import assert from 'node:assert/strict';
import {toggleDoc,searchDocs,type Doc} from '../src/model.ts';
test('bulk selection is unique, reversible and limited to visible results',()=>{
 const docs:Doc[]=['A','A','B'].map((folder,i)=>({folder,id:String(i),name:'Hóa đơn '+i,pages:[],updated:i}));
 const ids=searchDocs(docs,'hoa don','A').map(x=>x.id);
 assert.deepEqual(ids,['1','0']);
 assert.deepEqual(toggleDoc(ids,'1'),['0']);
 assert.deepEqual(toggleDoc(toggleDoc([],'0'),'0'),[]);
 assert.equal(ids.length,2);
});

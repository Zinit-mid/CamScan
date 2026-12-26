import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultEdit,isOrphanPreview,referencedPaths,type Doc} from '../src/model.ts';

test('orphan preview cleanup preserves active sources, previews, and previous retake chain',()=>{
 const docs:Doc[]=[{
  id:'doc1',name:'Test',folder:'',updated:1,
  pages:[{
   id:'p1',
   source:'doc1/p1/original.image',
   sourcePreview:'doc1/p1/source.jpg',
   preview:'doc1/p1/preview-new.jpg',
   width:100,height:100,sourceWidth:100,sourceHeight:100,
   edit:defaultEdit(),
   previous:{
    id:'p0',
    source:'doc1/p0/original.image',
    sourcePreview:'doc1/p0/source.jpg',
    preview:'doc1/p0/preview-prev.jpg',
    width:100,height:100,sourceWidth:100,sourceHeight:100,
    edit:defaultEdit(),
   }
  }]
 }];
 const keep=referencedPaths(docs);
 assert.equal(isOrphanPreview('doc1/p1/original.image',keep),false);
 assert.equal(isOrphanPreview('doc1/p1/source.jpg',keep),false);
 assert.equal(isOrphanPreview('doc1/p1/preview-new.jpg',keep),false);
 assert.equal(isOrphanPreview('doc1/p0/preview-prev.jpg',keep),false);
 assert.equal(isOrphanPreview('doc1/p1/preview.jpg',keep),false);
 assert.equal(isOrphanPreview('doc1/p1/preview-stale123.jpg',keep),true);
});

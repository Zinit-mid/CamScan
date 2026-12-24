import test from 'node:test';
import assert from 'node:assert/strict';
import {detectPaperCorners} from '../src/paperDetection.ts';
import {validCorners} from '../src/model.ts';
const w=120,h=160;
function fixture(poly:number[][],background=35,paper=220){
 const pixels=new Uint8Array(w*h).fill(background);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(poly.every((a,i)=>{const b=poly[(i+1)%poly.length];return (b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])>=0})){
   // fine dark text inside the document
   pixels[y*w+x]=(x>30&&x<84&&y>36&&y<125&&y%9===0)?30:paper;
  }
 }
 return pixels;
}
test('rectangular light document on darker desk is detected without clipping paper',()=>{const q=detectPaperCorners(fixture([[18,15],[102,15],[102,140],[18,140]]),w,h)!;assert.ok(q&&validCorners(q));assert.ok(q[0]<18/(w-1)&&q[1]<15/(h-1));assert.ok(q[4]>102/(w-1)&&q[5]>140/(h-1))});
test('tilted document with writing has four valid estimated corners',()=>{const poly=[[24,14],[103,29],[94,143],[12,129]];const q=detectPaperCorners(fixture(poly),w,h)!;assert.ok(q&&validCorners(q));for(let i=0;i<4;i++){assert.ok(Math.abs(q[2*i]-poly[i][0]/(w-1))<.05);assert.ok(Math.abs(q[2*i+1]-poly[i][1]/(h-1))<.05)}});
test('flat, low contrast, tiny or cut-off paper is not guessed',()=>{for(const p of [new Uint8Array(w*h).fill(190),fixture([[18,15],[102,15],[102,140],[18,140]],180,195),fixture([[45,60],[65,60],[65,85],[45,85]]),fixture([[0,12],[100,12],[100,140],[0,140]])])assert.equal(detectPaperCorners(p,w,h),null)});
test('invalid image dimensions are rejected',()=>assert.equal(detectPaperCorners([1,2,3],w,h),null));

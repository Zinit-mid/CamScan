import {validCorners} from './model.ts';
type Point={x:number;y:number};
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const polygonArea=(p:Point[])=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y},0))/2;
function hull(points:Point[]):Point[]{
 const sorted=[...points].sort((a,b)=>a.x-b.x||a.y-b.y);
 const half=(ps:Point[])=>{const h:Point[]=[];for(const p of ps){while(h.length>1&&cross(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p)}return h};
 const lo=half(sorted),hi=half([...sorted].reverse());return [...lo.slice(0,-1),...hi.slice(0,-1)];
}
// Conservative bright-paper detector: operates on a small EXIF-oriented grayscale preview.
// Return null instead of guessing if contrast, area, edge margins or quadrilateral support are weak.
export function detectPaperCorners(gray:ArrayLike<number>,w:number,h:number):number[]|null{
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w>256||h>256||gray.length!==w*h)return null;
 const n=w*h, hist=new Uint32Array(256);let sum=0;
 for(let i=0;i<n;i++){const v=gray[i];if(!Number.isInteger(v)||v<0||v>255)return null;hist[v]++;sum+=v}
 let lowCount=0,lowSum=0,best=-1,threshold=0,bestLow=0,bestHigh=0;
 for(let t=0;t<255;t++){lowCount+=hist[t];lowSum+=t*hist[t];const highCount=n-lowCount;if(lowCount<.04*n||highCount<.04*n)continue;
  const lo=lowSum/lowCount,hi=(sum-lowSum)/highCount;const variance=lowCount*highCount*(hi-lo)**2;
  if(variance>best){best=variance;threshold=t;bestLow=lo;bestHigh=hi}
 }
 if(best<0||bestHigh-bestLow<35||bestHigh<125)return null;
 const cut=Math.max(threshold+1,Math.round(bestLow+(bestHigh-bestLow)*.42));
 const seen=new Uint8Array(n),queue=new Int32Array(n);
 let maxCount=0,bestPoints:Point[]=[];
 for(let s=0;s<n;s++){
  if(seen[s]||gray[s]<cut)continue;
  let head=0,tail=1;queue[0]=s;seen[s]=1;
  const minX=new Int32Array(h).fill(w),maxX=new Int32Array(h).fill(-1);
  const add=(j:number)=>{if(!seen[j]&&gray[j]>=cut){seen[j]=1;queue[tail++]=j}};
  while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);minX[y]=Math.min(minX[y],x);maxX[y]=Math.max(maxX[y],x);
   if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w)
  }
  if(tail>maxCount){maxCount=tail;bestPoints=[];for(let y=0;y<h;y++){if(maxX[y]>=0){bestPoints.push({x:minX[y],y});if(maxX[y]!==minX[y])bestPoints.push({x:maxX[y],y})}}}
 }
 if(maxCount<.17*n||maxCount>.88*n||bestPoints.length<4)return null;
 const boundary=hull(bestPoints),area=polygonArea(boundary);
 if(boundary.length<4||area<.20*n||area>.88*n||maxCount/area<.58)return null;
 const margin=Math.max(2,Math.round(Math.min(w,h)*.025));
 if(boundary.some(p=>p.x<margin||p.y<margin||p.x>w-1-margin||p.y>h-1-margin))return null;
 const corners=[...boundary];
 while(corners.length>4){let index=0,loss=Infinity;for(let i=0;i<corners.length;i++){const v=Math.abs(cross(corners[(i+corners.length-1)%corners.length],corners[i],corners[(i+1)%corners.length]));if(v<loss){loss=v;index=i}}corners.splice(index,1)}
 if(polygonArea(corners)/area<.90)return null;
 // Extend the detected crop a small amount to protect text near edges.
 const cx=corners.reduce((s,p)=>s+p.x,0)/4,cy=corners.reduce((s,p)=>s+p.y,0)/4;
 const expanded=corners.map(p=>({x:Math.max(0,Math.min(w-1,cx+(p.x-cx)*1.035)),y:Math.max(0,Math.min(h-1,cy+(p.y-cy)*1.035))}));
 const first=expanded.reduce((k,p,i)=>p.x/w+p.y/h<expanded[k].x/w+expanded[k].y/h?i:k,0);
 const quad=[...expanded.slice(first),...expanded.slice(0,first)].flatMap(p=>[p.x/(w-1),p.y/(h-1)]);
 return validCorners(quad)?quad:null;
}

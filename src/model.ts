export type Filter = 'original' | 'color' | 'gray' | 'bw' | 'clear';
export type Edit = {corners:number[];rotation:number;filter:Filter;brightness:number;contrast:number;sharpness:number;shadow:boolean};
export type Page = {id:string;previous?:Page;source:string;preview:string;sourcePreview:string;width:number;height:number;sourceWidth:number;sourceHeight:number;edit:Edit};
export type Doc = {id:string;name:string;folder:string;updated:number;pages:Page[]};
export const defaultEdit=():Edit=>({corners:[0,0,1,0,1,1,0,1],rotation:0,filter:'original',brightness:0,contrast:0,sharpness:0,shadow:false});
export function id(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11)}
export function validCorners(q:number[]){
  if(q.length!==8 || q.some(n=>!Number.isFinite(n)||n<0||n>1)) return false;
  for(let i=0;i<4;i++){const a=i*2,b=((i+1)%4)*2,c=((i+2)%4)*2;
    if((q[b]-q[a])*(q[c+1]-q[b+1])-(q[b+1]-q[a+1])*(q[c]-q[b])<0.0003) return false;
  }
  return true;
}
export function reorder<T>(items:T[],from:number,to:number):T[]{
  if(from<0||to<0||from>=items.length||to>=items.length||from===to)return items;
  const next=[...items]; const [v]=next.splice(from,1);next.splice(to,0,v);return next;
}
export function searchDocs(docs:Doc[],term:string,folder:string|null){
  const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
  return docs.filter(d=>(folder===null||d.folder===folder)&&norm(d.name).includes(norm(term))).sort((a,b)=>b.updated-a.updated);
}
export const presets={high:{maxSide:3500,quality:96},standard:{maxSide:2800,quality:93},small:{maxSide:1600,quality:70}} as const;

// Native scanner remains available; retakes are always single-page.
export function scanPageLimit(mode:'single'|'batch',replace=false):number{return replace||mode==='single'?1:60}

// Captures append to the current document, without closing the batch session.
export function appendCapturedPage(doc:Doc,created:Page,replace?:Page):{doc:Doc;page:Page}{
 const page=replace?{...created,previous:replace}:created;
 return {page,doc:{...doc,pages:replace?doc.pages.map(p=>p.id===replace.id?page:p):[...doc.pages,page]}};
}
export function shouldFinishCapture(mode:'single'|'batch'):boolean{return mode==='single'}

export type Look=Filter|'auto'|'writing'|'sharp';
export const looks:Record<Look,string>={auto:'Tự động',sharp:'Làm nét mạnh',clear:'Rõ chữ',writing:'Viết tay',color:'Màu',gray:'Xám',bw:'Trắng đen',original:'Ảnh gốc'};
export function scanLook(edit:Edit,look:Look,mean=180):Edit{
 const base={...defaultEdit(),rotation:edit.rotation,corners:[...edit.corners]};
 if(look==='sharp')return {...base,filter:'clear',contrast:.08,sharpness:.9,shadow:true};
 if(look==='auto')return {...base,filter:'color',brightness:mean<140?.06:0,contrast:.04,sharpness:.55,shadow:mean<195};
 if(look==='writing')return {...base,contrast:.04,sharpness:.42};
 if(look==='clear')return {...base,filter:'clear',contrast:.05,sharpness:.72,shadow:true};
 if(look==='color')return {...base,filter:'color',contrast:.05,sharpness:.45,shadow:true};
 if(look==='gray')return {...base,filter:'gray',contrast:.06,sharpness:.55,shadow:true};
 if(look==='bw')return {...base,filter:'bw',contrast:.1,sharpness:.65,shadow:true};
 return {...base,filter:'original'};
}
export function copyTone(target:Edit,source:Edit):Edit{
 return {...source,rotation:target.rotation,corners:[...target.corners]};
}
export class StablePage {
 last:number[]=[]; since=0; blocked=false; absent=0;
 captured(){this.blocked=true;this.absent=0;this.last=[]}
 observe(q:number[]|null,now:number){
  if(!q){this.last=[];if(++this.absent>=3)this.blocked=false;return false}
  this.absent=0;
  if(this.blocked)return false;
  if(!this.last.length||q.some((v,i)=>Math.abs(v-this.last[i])>.022)){this.last=q.slice();this.since=now;return false}
  if(now-this.since<950)return false;
  this.captured();return true;
 }
}

export function exportStem(value:string){
 return value.trim().replace(/\.(pdf|png|jpe?g)$/i,'').normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu,'_').slice(0,65).replace(/^[ .]+|[ .]+$/g,'');
}

export function toggleDoc(ids:string[],id:string):string[]{
 return ids.includes(id)?ids.filter(v=>v!==id):[...ids,id];
}

export function referencedPaths(docs:Doc[]):Set<string>{
 const keep=new Set<string>();
 const visit=(page:Page|undefined)=>{
  let cur=page;
  while(cur){
   keep.add(cur.source);
   keep.add(cur.sourcePreview);
   keep.add(cur.preview);
   cur=cur.previous;
  }
 };
 for(const doc of docs)for(const page of doc.pages)visit(page);
 return keep;
}

export function isOrphanPreview(relativePath:string,keep:Set<string>):boolean{
 const name=relativePath.slice(relativePath.lastIndexOf('/')+1);
 return /^preview-[a-z0-9-]+\.jpg$/i.test(name)&&!keep.has(relativePath);
}

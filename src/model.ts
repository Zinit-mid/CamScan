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
export const presets={high:{maxSide:3500,quality:96},standard:{maxSide:2400,quality:87},small:{maxSide:1600,quality:70}} as const;

// Native scanner remains available; retakes are always single-page.
export function scanPageLimit(mode:'single'|'batch',replace=false):number{return replace||mode==='single'?1:60}

// Captures append to the current document, without closing the batch session.
export function appendCapturedPage(doc:Doc,created:Page,replace?:Page):{doc:Doc;page:Page}{
 const page=replace?{...created,previous:replace}:created;
 return {page,doc:{...doc,pages:replace?doc.pages.map(p=>p.id===replace.id?page:p):[...doc.pages,page]}};
}
export function shouldFinishCapture(mode:'single'|'batch'):boolean{return mode==='single'}

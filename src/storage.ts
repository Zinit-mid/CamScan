import {Platform} from 'react-native';
import * as FS from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import ScanImage from '../modules/scan-image';
import {detectPaperCorners} from './paperDetection';
import {exportStem,isOrphanPreview,referencedPaths,scanLook,type Look,defaultEdit,id,validCorners,presets,type Doc,type Page,type Edit} from './model';
const base=FS.documentDirectory+'scanviet/';
const db=SQLite.openDatabaseSync('scanviet.db');
db.execSync('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS folders(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);');
export function getSetting(key:string,fallback:string){return db.getFirstSync<{value:string}>('SELECT value FROM settings WHERE key=?',key)?.value??fallback}
export function setSetting(key:string,value:string){db.runSync('INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)',key,value)}
export const viewPdf=(uri='')=>ScanImage.viewPdf(uri);
export const copyToUri=(from:string,to:string)=>ScanImage.copyToUri(from,to);
export function listDocs():Doc[]{return db.getAllSync<{data:string}>('SELECT data FROM docs').map(x=>JSON.parse(x.data));}
export function folders():string[]{return db.getAllSync<{name:string}>('SELECT name FROM folders ORDER BY name').map(x=>x.name)}
export function addFolder(name:string){db.runSync('INSERT OR IGNORE INTO folders(name) VALUES (?)',name.trim())}
export function saveDoc(doc:Doc){db.runSync('INSERT OR REPLACE INTO docs(id,data) VALUES (?,?)',doc.id,JSON.stringify(doc))}
export async function removeDoc(doc:Doc){db.runSync('DELETE FROM docs WHERE id=?',doc.id);await FS.deleteAsync(base+doc.id,{idempotent:true})}
export function newDoc(folder=''):Doc{return {id:id(),name:'Tài liệu '+new Date().toLocaleString('vi-VN'),folder,updated:Date.now(),pages:[]}}
export function resolve(relative:string){return base+relative}
async function ensure(dir:string){await FS.makeDirectoryAsync(dir,{intermediates:true})}
async function render(path:string,dest:string,edit:Edit,maxSide:number,quality:number,format='jpg'){
 if(!validCorners(edit.corners)) throw Error('Bốn góc phải tạo thành vùng hợp lệ.');
 return ScanImage.render(resolve(path),dest,JSON.stringify({...edit,maxSide,quality,format}));
}
export async function addPage(doc:Doc,uri:string,autoCrop=false):Promise<Page>{
 const pid=id();const root=doc.id+'/'+pid+'/';await ensure(resolve(root));
 const source=root+'original.image';const sourcePreview=root+'source.jpg';const preview=root+'preview.jpg';
 try{
 await FS.copyAsync({from:uri.startsWith('/')?'file://'+uri:uri,to:resolve(source)});
 const size=await render(source,resolve(sourcePreview),defaultEdit(),1200,93);
 let edit=defaultEdit(),output=size;
 if(autoCrop){
   try{
     const gray=await ScanImage.grayPreview(resolve(source));
     const corners=detectPaperCorners(gray.gray,gray.width,gray.height);
     if(corners){edit={...edit,corners};output=await render(source,resolve(preview),edit,1200,93)}
   }catch{edit=defaultEdit();output=size;await FS.deleteAsync(resolve(preview),{idempotent:true}).catch(()=>{})}
 }
 if(edit.corners.every((v,i)=>v===defaultEdit().corners[i]))await FS.copyAsync({from:resolve(sourcePreview),to:resolve(preview)});
 return {id:pid,source,sourcePreview,preview,width:output.width,height:output.height,sourceWidth:size.width,sourceHeight:size.height,edit};
 }catch(e){await FS.deleteAsync(resolve(root),{idempotent:true});throw e;}
}
export async function changePage(page:Page,edit:Edit):Promise<Page>{
 const preview=page.source.slice(0,page.source.lastIndexOf('/')+1)+'preview-'+id()+'.jpg';
 const size=await render(page.source,resolve(preview),edit,1200,93);
 return {...page,preview,edit,...size};
}
export async function cleanupOldPreview(page:Page){await FS.deleteAsync(resolve(page.preview),{idempotent:true})}
export async function erasePage(page:Page){await FS.deleteAsync(resolve(page.source.slice(0,page.source.lastIndexOf('/')+1)),{idempotent:true});if(page.previous)await erasePage(page.previous)}
export async function exportDoc(doc:Doc,fmt:'pdf'|'jpg'|'png',paper:'A4'|'A5'|'original',quality:keyof typeof presets,progress:(i:number)=>void){
 if(!doc.pages.length)throw Error('Tài liệu chưa có trang.');
 const dir=FS.cacheDirectory+'exports/'+id()+'/';await ensure(dir);
 const name=exportStem(doc.name);if(!name)throw Error('Nhập tên tệp hợp lệ.');
 const paths:string[]=[];
 try{
 for(let i=0;i<doc.pages.length;i++){
   const p=doc.pages[i], path=dir+name+'-'+String(i+1).padStart(3,'0')+'.'+(fmt==='png'?'png':'jpg');
   await render(p.source,path,p.edit,presets[quality].maxSide,presets[quality].quality,fmt==='png'?'png':'jpg');
   paths.push(path);progress(i+1);
 }
 if(fmt==='pdf'){
   const out=dir+name+'.pdf';await ScanImage.pdf(paths,out,paper);
   for(const p of paths)await FS.deleteAsync(p,{idempotent:true});
   return [out];
 }
 return paths;
 }catch(e){await FS.deleteAsync(dir,{idempotent:true});throw e;}
}
export async function storageInfo(){
 let bytes=0;async function walk(uri:string){const info=await FS.getInfoAsync(uri);if(!info.exists)return;if(info.isDirectory){for(const child of await FS.readDirectoryAsync(uri))await walk(uri+'/'+child)}else bytes+=info.size??0;}
 await walk(base);return {bytes,free:await FS.getFreeDiskStorageAsync()};
}
export async function clearExports(){await FS.deleteAsync(FS.cacheDirectory+'exports/',{idempotent:true})}

export async function finishScan(page:Page,look:Look){
 const img=await ScanImage.grayPreview(resolve(page.source));
 const edges=Platform.OS==='android'?await ScanImage.paperEdges(resolve(page.source)).catch(()=>[]):[];
 const corners=validCorners(edges)?edges:detectPaperCorners(img.gray,img.width,img.height)??page.edit.corners;
 const width=img.width*(corners[2]-corners[0]+corners[4]-corners[6]);
 const height=img.height*(corners[5]-corners[3]+corners[7]-corners[1]);
 const rotation=validCorners(edges)&&width>height*1.18&&getSetting('portraitBatch','off')==='on'?270:page.edit.rotation;
 const mean=img.gray.reduce((a,b)=>a+b,0)/img.gray.length;
 const tone=scanLook({...page.edit,corners,rotation},look,mean);
 if(look==='auto'&&validCorners(edges)&&Platform.OS==='android')tone.shadow=true;
 return changePage(page,tone);
}

export function moveMany(items:Doc[],folder:string){
 db.withTransactionSync(()=>{
  if(folder)addFolder(folder);
  for(const item of items){
   const current=db.getFirstSync<{data:string}>('SELECT data FROM docs WHERE id=?',item.id);
   if(!current)throw Error('Danh sách đã thay đổi. Hãy chọn lại tài liệu.');
   saveDoc({...JSON.parse(current.data),folder});
  }
 });
}

export async function cleanupOrphans():Promise<number>{
 const info=await FS.getInfoAsync(base);
 if(!info.exists||!info.isDirectory)return 0;
 const docs=listDocs();
 const keep=referencedPaths(docs);
 const activeDocIds=new Set(docs.map(d=>d.id));
 let removed=0;
 for(const docDir of await FS.readDirectoryAsync(base)){
  if(!activeDocIds.has(docDir))continue;
  const docUri=base+docDir+'/';
  const docInfo=await FS.getInfoAsync(docUri);
  if(!docInfo.exists||!docInfo.isDirectory)continue;
  for(const pageDir of await FS.readDirectoryAsync(docUri)){
   const pageUri=docUri+pageDir+'/';
   const pageInfo=await FS.getInfoAsync(pageUri);
   if(!pageInfo.exists||!pageInfo.isDirectory)continue;
   for(const file of await FS.readDirectoryAsync(pageUri)){
    const rel=docDir+'/'+pageDir+'/'+file;
    if(isOrphanPreview(rel,keep)){
     await FS.deleteAsync(base+rel,{idempotent:true});
     removed++;
    }
   }
  }
 }
 return removed;
}

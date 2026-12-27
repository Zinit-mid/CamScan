import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Alert,BackHandler,FlatList,Modal,PanResponder,Platform,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,useColorScheme,useWindowDimensions,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {PaperProvider,MD3LightTheme,MD3DarkTheme,Button,IconButton,Searchbar,ProgressBar,Checkbox} from 'react-native-paper';
import {exportStem,copyTone,id as makeId,looks,scanLook,type Look} from './model';
import BatchCamera,{type CaptureMode} from './BatchCamera';
import ConnectModal from './ConnectModal';
import {getPairedPc,pickDeviceFiles,uploadBatchToPc,uploadFileToPc} from './connectClient';
import type {PairedPc,SentHistoryItem} from './connectModel';
import {APP_VERSION,checkUpdate,downloadAndInstall} from './updater';
import type {UpdateAsset} from './updateModel';
import * as Picker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as FS from 'expo-file-system/legacy';
import DocumentScanner,{ResponseType} from 'react-native-document-scanner-plugin';
import {defaultEdit,reorder,searchDocs,toggleDoc,validCorners,presets,scanPageLimit,appendCapturedPage,type Doc,type Page,type Edit,type Filter} from './model';
import * as store from './storage';
type Choice = 'system'|'light'|'dark';
type Format = 'pdf'|'jpg'|'png';
type Paper = 'A4'|'A5'|'original';
type Quality = keyof typeof presets;
const labels:Record<Filter,string>={original:'Ảnh gốc',color:'Màu',gray:'Xám',bw:'Trắng đen',clear:'Rõ chữ'};
const err=(e:unknown)=>e instanceof Error?e.message:String(e);
const mb=(n:number)=>(n/1024/1024).toFixed(1)+' MB';
function AppContent(){
 const sys=useColorScheme();
 const {height:screenHeight}=useWindowDimensions();
 const editorScroll=useRef<ScrollView>(null);
 const [theme,setTheme]=useState<Choice>(()=>store.getSetting('theme','system') as Choice);
 const dark=theme==='dark'||(theme==='system'&&sys==='dark');
 const c=dark?{bg:'#101a25',panel:'#1c2936',ink:'#edf5fa',muted:'#a4b7c8',line:'#314454',primary:'#71dfc8',on:'#092d35',soft:'#253b48'}:{bg:'#f3f6fa',panel:'#ffffff',ink:'#132a3d',muted:'#61758a',line:'#dbe5ed',primary:'#087d72',on:'#ffffff',soft:'#e4efef'};
 const paperTheme={...(dark?MD3DarkTheme:MD3LightTheme),colors:{...(dark?MD3DarkTheme:MD3LightTheme).colors,primary:c.primary,onPrimary:c.on,surface:c.panel,onSurface:c.ink,background:c.bg,onBackground:c.ink,outline:c.line,secondaryContainer:c.soft,onSecondaryContainer:c.ink}};
 const [docs,setDocs]=useState<Doc[]>(()=>store.listDocs());
 const [folders,setFolders]=useState(()=>store.folders());
 const [folder,setFolder]=useState<string|null>(null);
 const [query,setQuery]=useState('');
 const [ids,select]=useState<string[]>([]);
 const [moveOpen,setMoveOpen]=useState(false);
 const [destination,setDestination]=useState('');
 const visibleDocs=useMemo(()=>searchDocs(docs,query,folder),[docs,query,folder]);
 const selected=useMemo(()=>visibleDocs.filter(doc=>ids.includes(doc.id)),[visibleDocs,ids]);
 const toggle=(id:string)=>select(old=>toggleDoc(old,id));
 const changeFolder=(value:string|null)=>{select([]);setFolder(value)};

 const [current,setCurrent]=useState<string|null>(null);
 const [pageId,setPageId]=useState<string|null>(null);
 const [docName,setDocName]=useState('');
 const nameTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [busy,setBusy]=useState('');
 const lock=useRef(false);
 const [portrait,setPortrait]=useState(()=>store.getSetting('portraitBatch','off')==='on');
 const [settings,setSettings]=useState(false);
 const [connectOpen,setConnectOpen]=useState(false);
 const [pairedPc,setPairedPc]=useState<PairedPc|null>(()=>getPairedPc());
 const [recentSent,setRecentSent]=useState<SentHistoryItem[]>([]);
 const recordSent=(items:SentHistoryItem[])=>{if(!items.length)return;setRecentSent(old=>[...items,...old].slice(0,30))};
 const [space,setSpace]=useState({bytes:0,free:0});
 const [folderDialog,setFolderDialog]=useState(false);
 const [newFolder,setNewFolder]=useState('');
 const [filename,setFilename]=useState('');
 const [exportOpen,setExportOpen]=useState(false);
 const [format,setFormat]=useState<Format>('pdf');const [paper,setPaper]=useState<Paper>('A4');const [quality,setQuality]=useState<Quality>('high');
 const [exports,setExports]=useState<string[]>([]);
 const [editing,setEditing]=useState<Edit|null>(null);
 const [crop,setCrop]=useState(false);
 const [panel,setPanel]=useState({w:1,h:1});
 const [dragIndex,setDragIndex]=useState<number|null>(null);
 const [cameraOpen,setCameraOpen]=useState(false);
 const [cameraMode,setCameraMode]=useState<CaptureMode>('batch');
 const [cameraAutoCrop,setCameraAutoCrop]=useState(false);
 const cameraDoc=useRef<Doc|null>(null);
 const pending=useRef(new Map<string,Look>());
 const cameraFirst=useRef<Page|null>(null);
 const cameraReplace=useRef<Page|null>(null);
 const [cornerDragging,setCornerDragging]=useState(false);
 const [update,setUpdate]=useState<UpdateAsset|null>(null);
 const [updateBusy,setUpdateBusy]=useState(false);
 const [updateProgress,setUpdateProgress]=useState(0);
 const [updateStatus,setUpdateStatus]=useState('');
 const updating=useRef(false);
 const d=docs.find(x=>x.id===current);
 const p=d?.pages.find(x=>x.id===pageId)??d?.pages[0];
 const refresh=()=>setDocs(store.listDocs());
 const commit=(doc:Doc)=>{store.saveDoc({...doc,updated:Date.now()});refresh()};
 const flushName=(targetDoc?:Doc,value?:string)=>{
  if(nameTimer.current){clearTimeout(nameTimer.current);nameTimer.current=null;}
  const doc=targetDoc??d;
  const nextName=value??docName;
  if(doc&&nextName!==doc.name)commit({...doc,name:nextName});
 };
 const changeDocName=(value:string)=>{
  setDocName(value);
  if(nameTimer.current)clearTimeout(nameTimer.current);
  const snap=d;
  if(!snap)return;
  nameTimer.current=setTimeout(()=>{nameTimer.current=null;if(value!==snap.name)commit({...snap,name:value})},400);
 };
 useEffect(()=>{setDocName(d?.name??'')},[d?.id]);
 useEffect(()=>{return ()=>{if(nameTimer.current)clearTimeout(nameTimer.current)}},[]);
 useEffect(()=>{void store.cleanupOrphans().catch(()=>{})},[]);
 const run=async(label:string,fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(label);try{await fn()}catch(e){Alert.alert('Không thể thực hiện',err(e))}finally{lock.current=false;setBusy('')}};
 const reviewPage=(page:Page,manual:boolean)=>{
  setPageId(page.id);setEditing(manual?{...page.edit,corners:[...page.edit.corners]}:null);setCrop(manual);setCornerDragging(false);
  requestAnimationFrame(()=>editorScroll.current?.scrollTo({y:0,animated:false}));
 };
 useEffect(()=>{if(current||cameraOpen)select([])},[current,cameraOpen]);
 const moveSelected=(target:string)=>{
  if(!selected.length)return;
  setMoveOpen(false);
  void run('Đang chuyển tài liệu…',async()=>{
   store.moveMany(selected,target);
   setFolders(store.folders());refresh();select([]);setDestination('');
   Alert.alert('Đã chuyển '+selected.length+' tài liệu',target||'Chưa phân loại');
  });
 };
 const deleteSelected=()=>{
  if(!selected.length)return;
  Alert.alert('Xóa '+selected.length+' tài liệu?', 'Tất cả trang và ảnh gốc trong các tài liệu đã chọn sẽ bị xóa khỏi ứng dụng. Không thể hoàn tác.',[
   {text:'Hủy',style:'cancel'},
   {text:'Xóa',style:'destructive',onPress:()=>void run('Đang xóa…',async()=>{
    let failed=0;
    try{for(const [i,item] of selected.entries()){
     setBusy('Đang xóa '+(i+1)+' / '+selected.length);
     try{await store.removeDoc(item)}catch{failed++}
    }}finally{select([]);refresh()}
    if(failed)throw Error('Không thể xóa đầy đủ '+failed+' tài liệu. Hãy kiểm tra lại bộ nhớ.');
   })}
  ]);
 };
 const openCamera=(mode:CaptureMode,replace?:Page,autoCrop=false)=>{
  if(lock.current)return;
  pending.current.clear();cameraDoc.current=d??store.newDoc(folder??'');cameraFirst.current=null;cameraReplace.current=replace??null;
  setCameraMode(replace?'single':mode);setCameraAutoCrop(autoCrop);setCameraOpen(true);
 };
 const finishCamera=()=>{
  const first=cameraFirst.current,doc=cameraDoc.current,queue=new Map(pending.current);
  setCameraOpen(false);cameraDoc.current=null;cameraFirst.current=null;cameraReplace.current=null;
  if(!first||!doc)return;
  if(!queue.size){reviewPage(first,true);return}
  void run('Đang xử lý bản scan…',async()=>{
   let currentDoc=doc,failed=0,i=0;
   for(const page of doc.pages){
    const look=queue.get(page.id);if(!look)continue;
    setBusy('Đang lọc trang '+(++i)+' / '+queue.size);
    try{
     const next=await store.finishScan(page,look);
     const updated={...currentDoc,pages:currentDoc.pages.map(x=>x.id===page.id?next:x)};
     store.saveDoc({...updated,updated:Date.now()});currentDoc=updated;
     await store.cleanupOldPreview(page).catch(()=>{});
    }catch{failed++}
   }
   refresh();reviewPage(currentDoc.pages.find(x=>x.id===first.id)??first,false);
   if(failed)Alert.alert('Đã giữ ảnh gốc',failed+' trang chưa xử lý được. Hãy kiểm tra dung lượng và chỉnh lại các trang này.');
  });
 };
 async function saveCameraPage(uri:string,look:Look){
  const doc=cameraDoc.current;
  if(!doc)throw Error('Phiên chụp đã kết thúc.');
  const created=await store.addPage(doc,uri,false);
  const {page,doc:next}=appendCapturedPage(doc,created,cameraReplace.current??undefined);
  commit(next);cameraDoc.current=next;cameraReplace.current=null;
  if(cameraAutoCrop)pending.current.set(page.id,look);
  if(!cameraFirst.current)cameraFirst.current=page;
  setCurrent(next.id);setPageId(page.id);
  await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
  return {preview:store.resolve(page.preview),detected:page.edit.corners.some((v,i)=>v!==defaultEdit().corners[i])};
 }
 async function checkVersion(){
  if(updating.current)return;updating.current=true;setUpdateBusy(true);setUpdateStatus('Đang kiểm tra GitHub…');setUpdateProgress(0);
  try{const result=await checkUpdate();setUpdate(result);setUpdateStatus(result?'Có phiên bản '+result.version:'Bạn đang dùng phiên bản mới nhất.')}
  catch(e){setUpdate(null);setUpdateStatus(err(e))}
  finally{updating.current=false;setUpdateBusy(false)}
 }
 async function installVersion(){
  if(!update||updating.current)return;updating.current=true;setUpdateBusy(true);setUpdateStatus('Đang tải APK…');setUpdateProgress(0);
  try{const result=await downloadAndInstall(update,p=>{setUpdateProgress(p);setUpdateStatus('Đang tải và kiểm tra: '+p+'%')});
   setUpdateStatus(result==='permission'?'Cho phép CAMSCAN cài ứng dụng từ nguồn này, quay lại rồi bấm Cài đặt cập nhật lần nữa.':'Trình cài đặt Android đã mở. Xác nhận để cài đè, không gỡ bản hiện tại.');
  }catch(e){setUpdateStatus(err(e))}
  finally{updating.current=false;setUpdateBusy(false)}
 }
 async function capture(mode:'scan'|'import'|'camera',replace?:Page,scanMode:CaptureMode='batch'){
  await run('',async()=>{
   let uris:string[]=[];
   if(mode==='scan'){
     if(Platform.OS==='android'){const permission=await Picker.requestCameraPermissionsAsync();if(!permission.granted)throw Error('Hãy cấp quyền camera trong cài đặt điện thoại.')}
     try{const result=await DocumentScanner.scanDocument({responseType:ResponseType.ImageFilePath, croppedImageQuality:100,maxNumDocuments:scanPageLimit(scanMode,!!replace)});uris=result.scannedImages??[];}
     catch(e){Alert.alert('Máy scan native chưa sẵn sàng','Hãy kết nối mạng một lần để tải tài nguyên Google Play Services (Android) hoặc dùng camera thường. '+err(e),[{text:'Đóng'},{text:'Camera thường',onPress:()=>openCamera(scanMode,replace,true)}]);return;}
   }else if(mode==='import'){
     const res=await Picker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:!replace,selectionLimit:replace?1:0,quality:1});
     if(!res.canceled)uris=res.assets.map(x=>x.uri);
   }else {
     const permission=await Picker.requestCameraPermissionsAsync();if(!permission.granted)throw Error('Chưa cấp quyền camera.');
     const res=await Picker.launchCameraAsync({mediaTypes:['images'],quality:1});
     if(!res.canceled)uris=res.assets.map(x=>x.uri);
   }
   if(!uris.length)return;
   let doc=d??store.newDoc(folder??'');
   let first:Page|null=null;
   for(const [i,uri] of uris.entries()){
     setBusy('Đang lưu trang '+(i+1)+'/'+uris.length);
     const created=await store.addPage(doc,uri);
     const old=replace&&i===0?replace:undefined;
     const page=old?{...created,previous:old}:created;
     doc={...doc,pages:old?doc.pages.map(x=>x.id===old.id?page:x):[...doc.pages,page]};
     commit(doc);setCurrent(doc.id);setPageId(page.id);
     if(!first)first=page;
     if(mode==='scan'&&Platform.OS==='ios'&&uri.startsWith(FS.documentDirectory??'INVALID')&&/DOCUMENT_SCAN_.*\.jpg$/.test(uri)) await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
     // Retakes replace the active page but retain the prior source on disk for recovery.
   }
   if(first)reviewPage(first,mode!=='scan');
  });
 }
 const open=(doc:Doc)=>{setCurrent(doc.id);setPageId(doc.pages[0]?.id??null);setEditing(null);setCrop(false)};
 const done=()=>{flushName();setCurrent(null);setEditing(null);setCrop(false);setExports([])};
 useEffect(()=>{
  if(Platform.OS!=='android')return;
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
   if(busy)return true;
   if(cameraOpen)return false;
   if(connectOpen){setConnectOpen(false);return true}
   if(exportOpen){setExportOpen(false);return true}
   if(settings){setSettings(false);return true}
   if(moveOpen){setMoveOpen(false);return true}
   if(folderDialog){setFolderDialog(false);return true}
   if(editing){setEditing(null);setCrop(false);setCornerDragging(false);return true}
   if(current){done();return true}
   if(ids.length){select([]);return true}
   return false;
  });
  return ()=>sub.remove();
 },[busy,cameraOpen,connectOpen,exportOpen,settings,moveOpen,folderDialog,editing,current,ids.length,d,docName]);
 async function apply(edit:Edit){if(!p||!d)return;await run('Đang xử lý ảnh…',async()=>{const next=await store.changePage(p,edit);commit({...d,pages:d.pages.map(x=>x.id===p.id?next:x)});setEditing(null);setCrop(false);await store.cleanupOldPreview(p);});}
 const applyAll=(tone:Edit)=>{
  if(!d)return;
  void run('Đang áp dụng bộ lọc…',async()=>{
   const pages:Page[]=[];
   try{
    for(const page of d.pages){
     setBusy('Đang lọc '+(pages.length+1)+' / '+d.pages.length);
     pages.push(await store.changePage(page,copyTone(page.edit,tone)));
    }
    store.saveDoc({...d,pages,updated:Date.now()});
   }catch(e){for(const page of pages)await store.cleanupOldPreview(page).catch(()=>{});throw e}
   refresh();setEditing(null);setCrop(false);
   for(const page of d.pages)await store.cleanupOldPreview(page).catch(()=>{});
  });
 };
 const removePage=()=>{if(!d||!p)return;Alert.alert('Xóa trang?','Trang sẽ bị xóa khỏi tài liệu.',[{text:'Hủy'},{text:'Xóa',style:'destructive',onPress:()=>void run('Đang xóa…',async()=>{const pages=d.pages.filter(x=>x.id!==p.id);commit({...d,pages});setPageId(pages[0]?.id??null);setEditing(null);await store.erasePage(p);})}])};
 const remove=()=>{if(!d)return;Alert.alert('Xóa tài liệu?','Thao tác này xóa toàn bộ ảnh gốc của tài liệu.',[{text:'Hủy'},{text:'Xóa',style:'destructive',onPress:()=>void run('Đang xóa…',async()=>{await store.removeDoc(d);refresh();done()})}])};
 const move=(from:number,to:number)=>{if(d)commit({...d,pages:reorder(d.pages,from,to)})};
 const share=async(uri:string)=>{await run('',async()=>{if(!await Sharing.isAvailableAsync())throw Error('Thiết bị không hỗ trợ chia sẻ');await Sharing.shareAsync(uri)})};
 const saveFiles=async()=>{await run('Đang lưu tệp…',async()=>{
   if(Platform.OS!=='android')throw Error('Trên iPhone/iPad hãy chọn Chia sẻ rồi Lưu vào Tệp.');
   const perm=await FS.StorageAccessFramework.requestDirectoryPermissionsAsync();if(!perm.granted)return;
   for(const uri of exports){const filename=decodeURIComponent(uri.split('/').pop()??'scan');const ext=filename.split('.').pop();const out=await FS.StorageAccessFramework.createFileAsync(perm.directoryUri,filename,ext==='pdf'?'application/pdf':ext==='png'?'image/png':'image/jpeg');
     await store.copyToUri(uri,out);}
   Alert.alert('Đã lưu','Đã lưu '+exports.length+' tệp vào thư mục đã chọn.');
 })};
 const sendDocAsPdfToPc=async(doc:Doc,onProgress:(msg:string)=>void):Promise<SentHistoryItem>=>{
  if(!pairedPc)throw Error('Chưa ghép nối với máy tính.');
  const safeDoc={...doc,name:exportStem(doc.name)||'tai-lieu-camscan'};
  const [pdfUri]=await store.exportDoc(safeDoc,'pdf','A4','high',i=>onProgress('Đang xuất PDF ('+i+'/'+safeDoc.pages.length+')…'));
  try{
   const name=decodeURIComponent(pdfUri.split('/').pop()??(safeDoc.name+'.pdf'));
   onProgress('Đang gửi sang '+pairedPc.pcName+': '+name);
   const res=await uploadFileToPc(pairedPc,pdfUri,name,'application/pdf');
   const item:SentHistoryItem={id:makeId(),name:res.savedName,size:res.size,sha256:res.sha256,sentAt:Date.now()};
   recordSent([item]);
   return item;
  }finally{
   await FS.deleteAsync(pdfUri,{idempotent:true}).catch(()=>{});
  }
 };
 const quickSendFilesToPc=async()=>{
  if(!pairedPc){setConnectOpen(true);return}
  await run('',async()=>{
   const picked=await pickDeviceFiles();
   if(!picked.length)return;
   setBusy('Đang gửi '+picked.length+' tệp sang '+pairedPc.pcName+'…');
   const {sent,failed}=await uploadBatchToPc(pairedPc,picked,(i,total,name)=>setBusy('Đang gửi ('+i+'/'+total+'): '+name));
   if(sent.length)recordSent(sent);
   if(sent.length&&!failed.length){
    Alert.alert('Đã gửi sang '+pairedPc.pcName,'Đã truyền '+sent.length+' tệp (đã xác minh SHA-256):\n'+sent.map(s=>'• '+s.name).join('\n'));
   }else if(sent.length&&failed.length){
    Alert.alert('Gửi xong một phần','Thành công: '+sent.length+' tệp.\nThất bại ('+failed.length+'):\n'+failed.map(f=>'• '+f.name+': '+f.error).join('\n'),[
     {text:'Đóng',style:'cancel'},
     {text:'Mở Kết nối PC',onPress:()=>setConnectOpen(true)},
    ]);
   }else if(failed.length){
    Alert.alert('Gửi tệp thất bại',failed.map(f=>'• '+f.name+': '+f.error).join('\n'),[
     {text:'Đóng',style:'cancel'},
     {text:'Mở Kết nối PC',onPress:()=>setConnectOpen(true)},
    ]);
   }
  });
 };
 const quickSendCurrentDocToPc=async()=>{
  if(!d||!d.pages.length)return;
  flushName();
  if(!pairedPc){setConnectOpen(true);return}
  const snap={...d,name:docName||d.name};
  await run('Đang xuất & gửi sang PC…',async()=>{
   try{
    const item=await sendDocAsPdfToPc(snap,msg=>setBusy(msg));
    Alert.alert('Đã gửi sang '+pairedPc.pcName,'Đã truyền PDF "'+item.name+'" (đã xác minh SHA-256).');
   }catch(e){
    Alert.alert('Không gửi được sang PC',err(e),[
     {text:'Đóng',style:'cancel'},
     {text:'Mở Kết nối PC',onPress:()=>setConnectOpen(true)},
    ]);
   }
  });
 };
 const sendSelectedDocsToPc=async()=>{
  if(!selected.length)return;
  if(!pairedPc){setConnectOpen(true);return}
  const targets=selected.filter(doc=>doc.pages.length>0);
  if(!targets.length){Alert.alert('Chưa có trang','Các tài liệu đã chọn chưa có trang nào để gửi.');return}
  await run('Đang gửi '+targets.length+' tài liệu sang PC…',async()=>{
   const sent:string[]=[];
   const failed:string[]=[];
   for(let i=0;i<targets.length;i++){
    const doc=targets[i];
    try{
     const item=await sendDocAsPdfToPc(doc,msg=>setBusy('('+String(i+1)+'/'+targets.length+') '+msg));
     sent.push(item.name);
    }catch(e){
     failed.push(doc.name+': '+err(e));
    }
   }
   select([]);
   if(sent.length&&!failed.length){
    Alert.alert('Đã gửi sang '+pairedPc.pcName,'Đã truyền '+sent.length+' tài liệu PDF (đã xác minh SHA-256):\n'+sent.map(s=>'• '+s).join('\n'));
   }else if(sent.length&&failed.length){
    Alert.alert('Gửi xong một phần','Thành công: '+sent.length+' tệp.\nLỗi:\n'+failed.join('\n'),[
     {text:'Đóng',style:'cancel'},
     {text:'Mở Kết nối PC',onPress:()=>setConnectOpen(true)},
    ]);
   }else if(failed.length){
    Alert.alert('Gửi thất bại',failed.join('\n'),[
     {text:'Đóng',style:'cancel'},
     {text:'Mở Kết nối PC',onPress:()=>setConnectOpen(true)},
    ]);
   }
  });
 };
 const sendExportsToPc=async()=>{
  if(!pairedPc){setExportOpen(false);setConnectOpen(true);return}
  await run('Đang gửi sang PC…',async()=>{
   const sent:SentHistoryItem[]=[];
   for(const [i,uri] of exports.entries()){
    const name=decodeURIComponent(uri.split('/').pop()??'scan');
    setBusy('Đang gửi sang PC ('+(i+1)+'/'+exports.length+'): '+name);
    const res=await uploadFileToPc(pairedPc,uri,name);
    sent.push({id:makeId(),name:res.savedName,size:res.size,sha256:res.sha256,sentAt:Date.now()});
   }
   recordSent(sent);
   Alert.alert('Đã gửi sang '+pairedPc.pcName,'Đã truyền '+sent.length+' tệp (đã xác minh SHA-256):\n'+sent.map(s=>s.name).join('\n'));
  });
 };
 const btn=(label:string,onPress:()=>void,primary=false,small=false,disabled=false)=><Button mode={primary?'contained':'contained-tonal'} buttonColor={primary?c.primary:c.soft} textColor={primary?c.on:c.ink} compact={small} disabled={disabled} onPress={onPress} style={{borderRadius:12}} contentStyle={{minHeight:44}} labelStyle={{fontWeight:'700',fontSize:small?13:15}}>{label}</Button>;
 const heading=(t:string)=><Text style={{color:c.ink,fontSize:22,fontWeight:'800'}}>{t}</Text>;
 const muted=(t:string)=><Text style={{color:c.muted,fontSize:14,lineHeight:21}}>{t}</Text>;
 const card={backgroundColor:c.panel,borderRadius:18,padding:16,borderWidth:1,borderColor:c.line};
 const row={flexDirection:'row' as const,alignItems:'center' as const,gap:8,flexWrap:'wrap' as const};
 const input={borderWidth:1,borderColor:c.line,backgroundColor:c.panel,color:c.ink,borderRadius:12,padding:12,fontSize:16};
 const choice=<T extends string>(values:T[],value:T,set:(v:T)=>void,display?:(v:T)=>string)=><View style={row}>{values.map(x=><React.Fragment key={x}>{btn(display?display(x):x,()=>set(x),x===value,true)}</React.Fragment>)}</View>;
 const adjust=(label:string,key:'brightness'|'contrast'|'sharpness',min:number,max:number)=>editing&&<View style={{...row,justifyContent:'space-between'}}><Text style={{color:c.ink,flex:1}}>{label}</Text>{btn('−',()=>setEditing({...editing,[key]:Math.max(min,Math.round((editing[key]-.1)*10)/10)}),false,true)}<Text style={{color:c.ink,minWidth:44,textAlign:'center'}}>{Math.round(editing[key]*100)}%</Text>{btn('+',()=>setEditing({...editing,[key]:Math.min(max,Math.round((editing[key]+.1)*10)/10)}),false,true)}</View>;
 useEffect(()=>{if(settings)store.storageInfo().then(setSpace).catch(e=>Alert.alert('Dung lượng',err(e)))},[settings]);
 const photoRatio=p?(crop?p.sourceWidth/p.sourceHeight:p.width/p.height):1;
 const fitW=Math.max(1,Math.min(panel.w-40,(panel.h-40)*photoRatio)),fitH=fitW/photoRatio;
 const selectPage=(id:string)=>{setPageId(id);setEditing(null);setCrop(false)};
 const homeHeader=<View style={{gap:14,marginBottom:18}}>
   <View style={{flexDirection:'row',gap:10}}>
    {Platform.OS==='android'&&<Button style={{flex:1}} mode="contained-tonal" icon="file-pdf-box" onPress={()=>void run('',()=>store.viewPdf())}>Mở PDF</Button>}
    <Button style={{flex:1}} mode="contained-tonal" icon="laptop" onPress={()=>setConnectOpen(true)}>{pairedPc?'PC: '+pairedPc.pcName:'Kết nối PC'}</Button>
   </View>
   {Platform.OS==='android'&&<Button mode="contained" buttonColor={c.primary} textColor={c.on} icon="send" contentStyle={{minHeight:46}} style={{borderRadius:14}} labelStyle={{fontWeight:'800',fontSize:15}} onPress={()=>void quickSendFilesToPc()}>{pairedPc?'Gửi nhanh tệp sang '+pairedPc.pcName:'Gửi nhanh tệp sang PC'}</Button>}
   <Searchbar value={query} onChangeText={s=>{select([]);setQuery(s)}} placeholder="Tìm tài liệu của bạn" style={{backgroundColor:c.panel,borderWidth:1,borderColor:c.line,borderRadius:16}} inputStyle={{fontSize:15}}/>
   <View style={{backgroundColor:dark?'#183744':'#133a52',borderRadius:22,padding:20,gap:16}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><View style={{flex:1}}><Text style={{color:'#9ae5d6',fontSize:12,fontWeight:'700'}}>QUÉT TÀI LIỆU</Text><Text style={{color:'#fff',fontSize:24,fontWeight:'800',marginTop:4}}>Tạo bản scan</Text></View><IconButton icon="scanner" iconColor="#9ae5d6" size={36}/></View>
    <View style={{flexDirection:'row',gap:10}}>
      <Pressable onPress={()=>void capture('scan',undefined,'single')} style={{flex:1,backgroundColor:'#f2fcfa',padding:13,borderRadius:14,gap:5}} accessibilityRole="button"><Text style={{color:'#076e66',fontWeight:'800',fontSize:17}}>Một trang</Text><Text style={{color:'#345769',fontSize:12}}>Tự căn mép · 1 trang</Text></Pressable>
      <Pressable onPress={()=>openCamera('batch',undefined,true)} style={{flex:1,backgroundColor:'#73dec8',padding:13,borderRadius:14,gap:5}} accessibilityRole="button"><Text style={{color:'#0b3943',fontWeight:'800',fontSize:17}}>Nhiều trang</Text><Text style={{color:'#155458',fontSize:12}}>Chụp liên tục · không quay lại</Text></Pressable>
    </View>
    <Button mode="outlined" textColor="#edf9f8" icon="auto-fix" style={{borderColor:'#648899',borderRadius:12}} onPress={()=>void capture('scan',undefined,'batch')}>Máy scan tự động (native)</Button><Button mode="text" textColor="#edf9f8" icon="camera-outline" onPress={()=>openCamera('batch')}>Camera thủ công (giữ nguyên khung)</Button>
   </View>
   <View style={{flexDirection:'row',gap:10}}>
    <Button style={{flex:1}} mode="contained-tonal" icon="image-multiple-outline" onPress={()=>void capture('import')}>Nhập ảnh</Button>
    <Button style={{flex:1}} mode="contained-tonal" icon="folder-plus-outline" onPress={()=>setFolderDialog(true)}>Thư mục mới</Button>
   </View>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
    {btn('Tất cả',()=>changeFolder(null),folder===null,true)}{btn('Chưa phân loại',()=>changeFolder(''),folder==='',true)}
    {folders.map(f=><React.Fragment key={f}>{btn(f,()=>changeFolder(f),folder===f,true)}</React.Fragment>)}
   </ScrollView>
   <View style={{...row,justifyContent:'space-between'}}>{heading('Tài liệu gần đây')}{muted(visibleDocs.length+' tài liệu')}</View>
 </View>;
 return <PaperProvider theme={paperTheme}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
  <View style={{paddingHorizontal:20,paddingTop:8,paddingBottom:12,...row,justifyContent:'space-between'}}>
   {d?<Button icon="arrow-left" onPress={done} textColor={c.ink}>Tài liệu</Button>:<View style={{flexDirection:'row',alignItems:'center',gap:11}}><Image source={require('../assets/icon.png')} style={{width:46,height:46,borderRadius:13}}/><View><Text style={{fontSize:22,color:c.ink,fontWeight:'900'}}>CAMSCAN</Text><Text style={{fontSize:12,color:c.muted}}>Tài liệu của tôi</Text></View></View>}
   {d?<View style={{flexDirection:'row',alignItems:'center',gap:8}}>{Platform.OS==='android'&&<Button mode="contained-tonal" compact icon="send" onPress={()=>void quickSendCurrentDocToPc()} disabled={!d.pages.length}>Gửi PC</Button>}<Button mode="contained" compact icon="file-pdf-box" onPress={()=>{flushName();setFilename(exportStem(docName||d.name));setFormat('pdf');setExports([]);setExportOpen(true)}} disabled={!d.pages.length}>Xuất tệp</Button></View>:<IconButton icon="cog-outline" iconColor={c.ink} mode="contained-tonal" onPress={()=>setSettings(true)} accessibilityLabel="Cài đặt"/>}
  </View>
  {!d?<FlatList
    data={visibleDocs}
    keyExtractor={doc=>doc.id}
    contentContainerStyle={{paddingHorizontal:18,paddingTop:4,paddingBottom:30}}
    ItemSeparatorComponent={()=><View style={{height:12}}/>}
    ListHeaderComponent={homeHeader}
    ListEmptyComponent={<View style={card}><View style={{alignItems:'center',paddingVertical:20,gap:8}}><IconButton icon="file-document-outline" size={34} iconColor={c.primary} mode="contained-tonal"/><Text style={{color:c.ink,fontWeight:'700',fontSize:17}}>Chưa có tài liệu</Text>{muted('Chụp một trang hoặc nhiều trang để bắt đầu.')}</View></View>}
    renderItem={({item:doc})=><View style={{...card,padding:10,...row,gap:2,flexWrap:'nowrap',borderColor:ids.includes(doc.id)?c.primary:c.line}}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={'Chọn '+doc.name} accessibilityState={{checked:ids.includes(doc.id)}} onPress={()=>toggle(doc.id)} style={{width:44,minHeight:60,alignItems:'center',justifyContent:'center'}}><View pointerEvents="none"><Checkbox.Android status={ids.includes(doc.id)?'checked':'unchecked'} color={c.primary} uncheckedColor={c.muted}/></View></Pressable>
    <Pressable onPress={()=>selected.length?toggle(doc.id):open(doc)} onLongPress={()=>toggle(doc.id)} style={{...row,flex:1,flexWrap:'nowrap'}}>
    {doc.pages[0]?<Image source={store.resolve(doc.pages[0].preview)} style={{width:66,height:88,backgroundColor:'#dce5e2',borderRadius:7}} contentFit="contain"/>:<View style={{width:66,height:88,backgroundColor:c.soft,borderRadius:7}}/>}
    <View style={{flex:1,gap:6}}><Text style={{fontSize:17,color:c.ink,fontWeight:'700'}} numberOfLines={2}>{doc.name}</Text>{muted(doc.pages.length+' trang · '+(doc.folder||'Chưa phân loại'))}{muted(new Date(doc.updated).toLocaleDateString('vi-VN'))}</View><Text style={{color:c.primary,fontSize:24}}>›</Text>
   </Pressable></View>}
  />:<ScrollView ref={editorScroll} scrollEnabled={!cornerDragging} contentContainerStyle={{padding:12,gap:10}}>
   <TextInput style={input} value={docName} onChangeText={changeDocName} onEndEditing={()=>flushName()} placeholder="Tên tài liệu" placeholderTextColor={c.muted}/>
   <ScrollView horizontal contentContainerStyle={{gap:7}}>{btn('Chưa phân loại',()=>commit({...d,folder:''}),d.folder==='',true)}{folders.map(f=><React.Fragment key={f}>{btn(f,()=>commit({...d,folder:f}),d.folder===f,true)}</React.Fragment>)}</ScrollView>
   {p?<>
    <View style={{...card,padding:10,gap:8}}>{!editing?<><View style={row}><Button mode="contained" compact icon="crop" onPress={()=>{setEditing({...p.edit,corners:[...p.edit.corners]});setCrop(true)}}>Chỉnh khung</Button><Button mode="contained-tonal" compact icon="tune" onPress={()=>{setEditing({...p.edit});setCrop(false)}}>Làm nét / Bộ lọc</Button><Button mode="text" compact icon="rotate-right" onPress={()=>void apply({...p.edit,rotation:(p.edit.rotation+90)%360})}>Xoay</Button></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{(['sharp','clear','color','gray','bw','writing','original'] as Look[]).map(lk=>{const active=lk==='sharp'?(p.edit.filter==='clear'&&p.edit.sharpness>=.85):lk==='writing'?(p.edit.filter==='original'&&p.edit.sharpness>0):lk==='clear'?(p.edit.filter==='clear'&&p.edit.sharpness<.85):lk==='original'?(p.edit.filter==='original'&&p.edit.sharpness===0&&!p.edit.shadow):p.edit.filter===lk;return <React.Fragment key={lk}>{btn(looks[lk],()=>void apply(scanLook(p.edit,lk)),active,true)}</React.Fragment>})}</ScrollView></>:<><View style={row}>{btn('Hủy',()=>{setEditing(null);setCrop(false);setCornerDragging(false)},false,true)}{crop&&btn('Đặt lại góc',()=>setEditing({...editing,corners:defaultEdit().corners}),false,true)}{btn('Áp dụng',()=>void apply(editing),true,true,!validCorners(editing.corners))}</View>{crop&&muted('Kéo 4 góc xanh sát mép giấy rồi bấm Áp dụng.')}</>}</View>
    <View style={{height:Math.max(235,Math.min(440,screenHeight*.42)),borderRadius:14,backgroundColor:dark?'#0a1013':'#e0e9e6',alignItems:'center',justifyContent:'center'}} onLayout={e=>setPanel({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})}>
    <View style={{width:fitW,height:fitH}}><Image source={store.resolve(crop?p.sourcePreview:p.preview)} style={StyleSheet.absoluteFill} contentFit="contain"/>
     {crop&&editing&&<CropOutline q={editing.corners} w={fitW} h={fitH}/>}
      {crop&&editing&&editing.corners.map((_,k)=>k%2===0?<Corner key={k} index={k} q={editing.corners} w={fitW} h={fitH} onDrag={setCornerDragging} onMove={q=>setEditing(old=>old?{...old,corners:q}:null)}/>:null)}
    </View>
   </View>
   <View style={{...row,justifyContent:'space-between'}}>{muted('Trang '+(d.pages.findIndex(x=>x.id===p.id)+1)+' / '+d.pages.length+' · 1 tài liệu PDF')}{btn('‹',()=>move(d.pages.indexOf(p),d.pages.indexOf(p)-1),false,true,d.pages.indexOf(p)===0)}{btn('›',()=>move(d.pages.indexOf(p),d.pages.indexOf(p)+1),false,true,d.pages.indexOf(p)===d.pages.length-1)}</View>
   {!editing?<View style={row}>{btn('Khôi phục ảnh gốc',()=>void apply(defaultEdit()),false,true)}{btn('Chụp lại',()=>void capture('scan',p,'single'),false,true)}{btn('Chụp lại thủ công',()=>openCamera('single',p),false,true)}{p.previous&&btn('Lần chụp trước',()=>void run('Đang khôi phục…',async()=>{const previous=p.previous!;commit({...d,pages:d.pages.map(x=>x.id===p.id?previous:x)});setPageId(previous.id);await store.erasePage({...p,previous:undefined})}),false,true)}{btn('Xóa trang',removePage,false,true)}</View>:<View style={{...card,gap:12}}>
    {crop?muted('Kéo 4 điểm xanh đến đúng góc giấy. Thứ tự: trên trái, trên phải, dưới phải, dưới trái.'): <>
     <View style={row}>{btn('Làm nét mạnh (ảnh gửi/mờ)',()=>setEditing(scanLook(editing,'sharp')),editing.filter==='clear'&&editing.sharpness>=.85,true)}</View>
     {choice(Object.keys(labels) as Filter[],editing.filter,filter=>setEditing(scanLook(editing,filter)),f=>labels[f])}
     {d.pages.length>1&&btn('Áp dụng bộ lọc cho tất cả trang',()=>Alert.alert('Lọc toàn bộ tài liệu?', 'Thay bộ lọc và độ sáng, nét, tương phản của '+d.pages.length+' trang. Giữ góc cắt và xoay riêng.',[{text:'Hủy'},{text:'Áp dụng',onPress:()=>applyAll(editing)}]))}
      {adjust('Độ sáng','brightness',-.4,.4)}{adjust('Tương phản','contrast',-.5,.7)}{adjust('Độ nét','sharpness',0,1)}
     <View style={{...row,justifyContent:'space-between'}}><Text style={{color:c.ink}}>Tách nền / Giảm bóng giấy</Text><Switch value={editing.shadow} onValueChange={shadow=>setEditing({...editing,shadow})}/></View>
     {muted('Bản xem trước cập nhật khi bấm Áp dụng. Dùng "Làm nét mạnh" hoặc tăng Độ nét tới 100% cho ảnh gửi từ Zalo/thư viện bị mờ.')}
    </>}
    <View style={row}>{btn('Hủy',()=>{setEditing(null);setCrop(false)})}{crop&&btn('Đặt lại góc',()=>setEditing({...editing,corners:defaultEdit().corners}))}{btn('Áp dụng',()=>void apply(editing),true,false,!validCorners(editing.corners))}</View>
   </View>}
   <ScrollView horizontal scrollEnabled={dragIndex===null} contentContainerStyle={{gap:8}}>{d.pages.map((page,i)=><View key={page.id}><Pressable key={page.id} onPress={()=>selectPage(page.id)}  style={{borderWidth:2,borderColor:page.id===p.id?c.primary:dragIndex===i?'#e29c35':c.line,padding:3,borderRadius:9,backgroundColor:c.panel,alignItems:'center'}}><Image source={store.resolve(page.preview)} style={{width:64,height:80}} contentFit="contain"/><Text style={{color:c.ink,fontSize:12}}>{i+1}</Text></Pressable><DragHandle index={i} onStart={()=>setDragIndex(i)} onEnd={delta=>{setDragIndex(null);move(i,Math.max(0,Math.min(d.pages.length-1,i+Math.round(delta/82))))}} color={c.muted}/></View>)}</ScrollView>
   {dragIndex!==null&&muted('Kéo ngang để đổi thứ tự trang.')}
   </>:muted('Tài liệu trống. Hãy thêm trang.')}
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Button mode="contained" icon="camera-plus-outline" onPress={()=>openCamera('batch',undefined,true)}>Chụp liên tục</Button><Button mode="contained-tonal" icon="auto-fix" onPress={()=>void capture('scan',undefined,'batch')}>Quét tự động</Button><Button mode="contained-tonal" icon="camera-outline" onPress={()=>openCamera('batch')}>Camera thủ công</Button><Button mode="contained-tonal" icon="image-plus" onPress={()=>void capture('import')}>Nhập ảnh</Button></View>
   {btn('Xóa tài liệu',remove,false,true)}
  </ScrollView>}
  {!d&&selected.length>0&&<View style={{backgroundColor:c.panel,paddingHorizontal:14,paddingVertical:8,borderTopWidth:1,borderColor:c.line}}>
   <View style={{...row,justifyContent:'space-between'}}><Text style={{color:c.ink,fontWeight:'700'}}>Đã chọn {selected.length}/{visibleDocs.length}</Text>
    {selected.length<visibleDocs.length&&<Button compact onPress={()=>select(visibleDocs.map(x=>x.id))}>Chọn tất cả</Button>}
    <Button compact onPress={()=>select([])}>Bỏ chọn</Button></View>
   <View style={row}>{Platform.OS==='android'&&<Button mode="contained" buttonColor={c.primary} textColor={c.on} icon="send" onPress={()=>void sendSelectedDocsToPc()}>Gửi PC</Button>}<Button mode="contained-tonal" icon="folder-move" onPress={()=>{setDestination('');setMoveOpen(true)}}>Chuyển thư mục</Button>
   <Button mode="contained" buttonColor="#b32636" textColor="#fff" icon="delete-outline" onPress={deleteSelected}>Xóa</Button></View>
  </View>}
  <Modal visible={moveOpen} transparent animationType="fade" onRequestClose={()=>setMoveOpen(false)}>
   <View style={styles.overlay}><View style={{...card,width:'100%',maxWidth:480,maxHeight:'85%',gap:10}}>
    {heading('Chuyển '+selected.length+' tài liệu')}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8}}>
     {['',...folders].map(target=><Pressable key={target} accessibilityRole="button" onPress={()=>moveSelected(target)} style={{padding:14,backgroundColor:c.soft,borderRadius:12}}><Text style={{color:c.ink,fontSize:16}}>{target||'Chưa phân loại'}</Text></Pressable>)}
     <TextInput value={destination} onChangeText={setDestination} style={input} placeholder="Tên thư mục mới" placeholderTextColor={c.muted}/>
     {btn('Tạo và chuyển',()=>moveSelected(destination.trim()),true,false,!destination.trim())}
    </ScrollView>
    {btn('Hủy',()=>setMoveOpen(false))}
   </View></View>
  </Modal>
  <Modal visible={folderDialog} transparent animationType="fade" onRequestClose={()=>setFolderDialog(false)}><View style={styles.overlay}><View style={{...card,gap:14,width:'90%',maxWidth:480}}>{heading('Thư mục mới')}<TextInput style={input} value={newFolder} onChangeText={setNewFolder} placeholder="Tên thư mục" placeholderTextColor={c.muted}/><View style={row}>{btn('Hủy',()=>setFolderDialog(false))}{btn('Tạo',()=>{store.addFolder(newFolder);setFolders(store.folders());changeFolder(newFolder.trim());setNewFolder('');setFolderDialog(false)},true,false,!newFolder.trim())}</View></View></View></Modal>
  <Modal visible={settings} animationType="slide" onRequestClose={()=>setSettings(false)}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><ScrollView contentContainerStyle={{padding:20,gap:18}}>{heading('Cài đặt')}{btn('‹ Quay lại',()=>setSettings(false))}<View style={{...card,gap:12}}>{heading('Phiên bản ứng dụng')}{muted('CAMSCAN '+APP_VERSION+' · Bản thử nghiệm')}{Platform.OS==='android'?<><Button mode="contained" icon="update" loading={updateBusy} disabled={updateBusy} onPress={()=>void checkVersion()}>Kiểm tra cập nhật</Button>{updateStatus?muted(updateStatus):null}{updateBusy&&<ProgressBar progress={updateProgress/100} indeterminate={updateProgress===0} color={c.primary}/>}
 {update&&<><Text style={{color:c.ink,fontWeight:'700'}}>Phiên bản mới {update.version} · {mb(update.size)}</Text>{update.notes?muted(update.notes):null}<Button mode="contained-tonal" icon="download" disabled={updateBusy} onPress={()=>void installVersion()}>Tải và cài đặt cập nhật</Button></>}</>:muted('iOS cập nhật qua kênh phân phối phù hợp.')}</View><View style={{...card,gap:12}}>{Platform.OS==='android'&&<View style={row}><Text style={{flex:1,color:c.ink}}>Chụp nhiều trang: xoay trái 90° khi nhận diện giấy nằm ngang</Text><Switch value={portrait} onValueChange={v=>{setPortrait(v);store.setSetting('portraitBatch',v?'on':'off')}}/></View>}{heading('Giao diện')}{choice(['system','light','dark'] as Choice[],theme,v=>{setTheme(v);store.setSetting('theme',v)},v=>({system:'Hệ thống',light:'Sáng',dark:'Tối'}[v]))}</View><View style={{...card,gap:12}}>{heading('Dung lượng')}{muted('Tài liệu: '+mb(space.bytes))}{muted('Còn trống: '+mb(space.free))}{btn('Dọn tệp xuất tạm',()=>void run('Đang dọn…',async()=>{await store.clearExports();setExports([]);setSpace(await store.storageInfo())}))}</View><View style={card}>{heading('Quyền riêng tư')}{muted('Không tài khoản. Không OCR. Tài liệu nằm trong bộ nhớ riêng của ứng dụng. Gỡ ứng dụng có thể làm mất tài liệu chưa xuất. Máy scan native Android có thể cần kết nối lần đầu.')}</View></ScrollView></SafeAreaView></Modal>
  <Modal visible={exportOpen} animationType="slide" onRequestClose={()=>!busy&&setExportOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><ScrollView contentContainerStyle={{padding:20,gap:16}}>{heading('Xuất tài liệu')}{btn('‹ Quay lại',()=>setExportOpen(false))}{muted((d?.pages.length??0)+' trang theo thứ tự hiện tại')}
   {d&&<ScrollView horizontal contentContainerStyle={{gap:8}}>{d.pages.map((page,i)=><View key={page.id} style={{alignItems:'center'}}><Image source={store.resolve(page.preview)} style={{width:70,height:92,backgroundColor:c.panel}} contentFit="contain"/>{muted(String(i+1))}</View>)}</ScrollView>}
   <View style={{...card,gap:12}}>{heading('Tên tệp xuất')}<TextInput style={input} editable={!busy} maxLength={69} selectTextOnFocus value={filename} onChangeText={v=>{setFilename(v);setExports([])}} placeholder="Nhập tên tệp" placeholderTextColor={c.muted}/>{muted(exportStem(filename)?exportStem(filename)+(format==='pdf'?'.pdf':'-001.'+format):'Hãy nhập tên tệp')}{heading('Định dạng')}{choice(['pdf','jpg','png'] as Format[],format,v=>{setFormat(v);setExports([])},v=>v.toUpperCase())}{format==='pdf'&&<>{heading('Khổ giấy')}{choice(['A4','A5','original'] as Paper[],paper,v=>{setPaper(v);setExports([])},v=>v==='original'?'Tỉ lệ gốc':v)}</>}{heading('Chất lượng')}{choice(['high','standard','small'] as Quality[],quality,v=>{setQuality(v);setExports([])},v=>({high:'Cao',standard:'Tiêu chuẩn',small:'Dung lượng nhỏ'}[v]))}{btn('Tạo tệp',()=>{if(d)void run('Đang xuất…',async()=>setExports(await store.exportDoc({...d,name:filename},format,paper,quality,i=>setBusy('Đang xuất '+i+'/'+d.pages.length))))},true,false,!!busy||!exportStem(filename))}</View>
   {exports.length>0&&<View style={{...card,gap:10}}>{heading('Đã tạo '+exports.length+' tệp')}{Platform.OS==='android'&&btn(pairedPc?'Gửi sang PC ('+pairedPc.pcName+')':'Kết nối PC để gửi',()=>void sendExportsToPc(),true)}{Platform.OS==='android'&&format==='pdf'&&btn('Xem PDF',()=>void run('',()=>store.viewPdf(exports[0])),true)}{Platform.OS==='android'&&btn('Lưu tất cả vào thư mục',()=>void saveFiles(),true)}{exports.map(uri=><React.Fragment key={uri}>{btn('Chia sẻ '+decodeURIComponent(uri.split('/').pop()??''),()=>void share(uri))}</React.Fragment>)}</View>}
  </ScrollView></SafeAreaView></Modal>
  <ConnectModal
   visible={connectOpen}
   colors={c}
   pairedPc={pairedPc}
   docs={docs}
   recentSent={recentSent}
   onPairedChange={setPairedPc}
   onSentItems={recordSent}
   onSendDoc={sendDocAsPdfToPc}
   onReceiveImage={async(uri,name)=>{
    store.addFolder('Từ máy tính');setFolders(store.folders());
    const doc={...store.newDoc('Từ máy tính'),name:exportStem(name)||name};
    const page=await store.addPage(doc,uri,false);
    const next={...doc,pages:[page]};
    commit(next);
   }}
   onReceivePdf={async(uri,name)=>{
    Alert.alert('Đã tải PDF từ PC',name,[
     {text:'Đóng',style:'cancel'},
     {text:'Chia sẻ',onPress:()=>void share(uri)},
     ...(Platform.OS==='android'?[{text:'Xem PDF',onPress:()=>void run('',()=>store.viewPdf(uri))}]:[]),
    ]);
   }}
   onReceiveOther={async(uri,name)=>{
    Alert.alert('Đã tải tệp từ PC',`Đã lưu nguyên dạng "${name}" vào hộp thư CAMSCAN.`,[
     {text:'Đóng',style:'cancel'},
     {text:'Chia sẻ / Lưu',onPress:()=>void share(uri)},
    ]);
   }}
   onClose={()=>setConnectOpen(false)}
  />
  {cameraOpen&&<BatchCamera mode={cameraMode} autoCrop={cameraAutoCrop} onMode={m=>{if(!cameraReplace.current)setCameraMode(m)}} onSave={saveCameraPage} onClose={finishCamera} onDone={finishCamera}/>}
  <Modal visible={!!busy} transparent animationType="fade" onRequestClose={()=>{}}><View style={styles.overlay}><View style={{...card,alignItems:'center',gap:12}}><ActivityIndicator size="large" color={c.primary}/><Text style={{color:c.ink,fontWeight:'600'}}>{busy}</Text></View></View></Modal>
 </SafeAreaView></PaperProvider>;
}
function DragHandle({index,onStart,onEnd,color}:{index:number;onStart:()=>void;onEnd:(delta:number)=>void;color:string}){
 const ref=useRef({onStart,onEnd});ref.current={onStart,onEnd};const [dx,setDx]=useState(0);
 const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:()=>ref.current.onStart(),onPanResponderMove:(_,g)=>setDx(g.dx),onPanResponderRelease:(_,g)=>{setDx(0);ref.current.onEnd(g.dx)},onPanResponderTerminate:()=>{setDx(0);ref.current.onEnd(0)}})).current;
 return <View {...pan.panHandlers} accessibilityLabel={'Kéo trang '+(index+1)} style={{padding:6,alignItems:'center',transform:[{translateX:dx}]}}><Text style={{color,fontSize:12}}>≡ Kéo</Text></View>
}
function CropOutline({q,w,h}:{q:number[];w:number;h:number}){
 return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{[0,2,4,6].map(i=>{const j=(i+2)%8;const x1=q[i]*w,y1=q[i+1]*h,x2=q[j]*w,y2=q[j+1]*h;const len=Math.hypot(x2-x1,y2-y1);return <View key={i} style={{position:'absolute',height:2,width:len,left:(x1+x2-len)/2,top:(y1+y2)/2-1,backgroundColor:'#008d78',transform:[{rotate:Math.atan2(y2-y1,x2-x1)+'rad'}]}}/>})}</View>
}
function Corner({index,q,w,h,onMove,onDrag}:{index:number;q:number[];w:number;h:number;onMove:(q:number[])=>void;onDrag:(dragging:boolean)=>void}){
 const ref=useRef({q,w,h,onMove,onDrag});ref.current={q,w,h,onMove,onDrag};const initial=useRef(q);
 const responder=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:()=>{initial.current=[...ref.current.q];ref.current.onDrag(true)},onPanResponderTerminationRequest:()=>false,onPanResponderRelease:()=>ref.current.onDrag(false),onPanResponderTerminate:()=>ref.current.onDrag(false),onPanResponderMove:(_,g)=>{const a=[...initial.current];a[index]=Math.max(0,Math.min(1,a[index]+g.dx/ref.current.w));a[index+1]=Math.max(0,Math.min(1,a[index+1]+g.dy/ref.current.h));if(validCorners(a))ref.current.onMove(a)}})).current;
 return <View {...responder.panHandlers} style={{position:'absolute',left:q[index]*w-17,top:q[index+1]*h-17,width:34,height:34,borderRadius:17,backgroundColor:'#008d78',borderWidth:3,borderColor:'#fff',zIndex:10,alignItems:'center',justifyContent:'center'}}><Text style={{color:'#fff',fontWeight:'800'}}>{index/2+1}</Text></View>
}
export default function App(){return <SafeAreaProvider><AppContent/></SafeAreaProvider>}
const styles=StyleSheet.create({overlay:{flex:1,backgroundColor:'#0008',justifyContent:'center',alignItems:'center',padding:20}});

import {Platform} from 'react-native';
import * as FS from 'expo-file-system/legacy';
import ScanImage from '../modules/scan-image';
import {chooseUpdate,type UpdateAsset} from './updateModel';
import config from '../app.json';
export const APP_VERSION=config.expo.version;
const API='https://api.github.com/repos/Zinit-mid/CamScan/releases?per_page=20';
const dir=()=>FS.cacheDirectory+'scan-updates/';
export async function checkUpdate():Promise<UpdateAsset|null>{
 if(Platform.OS!=='android')throw Error('Bản cập nhật trực tiếp hiện dành cho Android.');
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),15000);
 try{
 const response=await fetch(API,{headers:{Accept:'application/vnd.github+json'},signal:controller.signal});
 if(!response.ok)throw Error('GitHub trả lỗi '+response.status+'. Hãy thử lại sau.');
 const releases=await response.json();
 if(!Array.isArray(releases))throw Error('Danh sách phiên bản không hợp lệ.');
 return chooseUpdate(releases,APP_VERSION);
 }finally{clearTimeout(timeout)}
}
export async function downloadAndInstall(update:UpdateAsset,onProgress:(p:number)=>void){
 if(Platform.OS!=='android')throw Error('Chưa hỗ trợ cài APK trên iOS.');
 if(!FS.cacheDirectory)throw Error('Không mở được bộ nhớ tạm.');
 await FS.makeDirectoryAsync(dir(),{intermediates:true});
 const path=dir()+'ScanViet-'+update.version+'-arm64.apk';
 const info=await FS.getInfoAsync(path);
 if(!info.exists||info.size!==update.size){
  await FS.deleteAsync(path,{idempotent:true});
  try{
   const download=FS.createDownloadResumable(update.url,path,{},p=>onProgress(Math.max(0,Math.min(100,Math.round(p.totalBytesWritten/update.size*100)))));
   const result=await download.downloadAsync();
   if(!result||result.status!==200)throw Error('Không tải được APK.');
   const complete=await FS.getInfoAsync(path);
   if(!complete.exists||complete.size!==update.size)throw Error('Tệp tải bị thiếu.');
  }catch(e){await FS.deleteAsync(path,{idempotent:true});throw e}
 }
 onProgress(100);
 try{return await ScanImage.installUpdate(path,update.digest)}
 catch(e){await FS.deleteAsync(path,{idempotent:true});throw e}
}

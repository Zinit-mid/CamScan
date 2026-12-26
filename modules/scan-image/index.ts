import { requireNativeModule } from 'expo-modules-core';
export default requireNativeModule<{
  sampleCamera(tag:number):Promise<{width:number;height:number;gray:number[]}>;
  paperEdges(source:string):Promise<number[]>;
  grayPreview(source:string):Promise<{width:number;height:number;gray:number[]}>;
  viewPdf(source:string):Promise<void>;
  render(source:string,target:string,options:string):Promise<{width:number;height:number}>;
  installUpdate(source:string,digest:string):Promise<"permission"|"installer">;
  copyToUri(source:string,target:string):Promise<void>;
  pdf(sources:string[],target:string,paper:string):Promise<void>;
  pickFiles():Promise<{uri:string;name:string;size:number;mime:string}[]>;
  lanRequest(host:string,port:number,method:string,path:string,token:string,jsonBody:string):Promise<{status:number;body:string}>;
  lanUpload(host:string,port:number,token:string,source:string,fileName:string,mime:string):Promise<{status:number;body:string;sha256:string;size:number}>;
  lanDownload(host:string,port:number,token:string,path:string,target:string,expectedSha256:string):Promise<{status:number;size:number;sha256:string}>;
}>('ScanImage');

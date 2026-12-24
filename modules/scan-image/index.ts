import { requireNativeModule } from 'expo-modules-core';
export default requireNativeModule<{
  render(source:string,target:string,options:string):Promise<{width:number;height:number}>;
  installUpdate(source:string,digest:string):Promise<"permission"|"installer">;
  copyToUri(source:string,target:string):Promise<void>;
  pdf(sources:string[],target:string,paper:string):Promise<void>;
}>('ScanImage');

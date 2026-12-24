export type UpdateAsset={version:string;url:string;digest:string;size:number;notes:string};
type Release={tag_name?:unknown;draft?:boolean;body?:string;assets?:Array<{name?:string;browser_download_url?:string;digest?:string;size?:number}>};
const prefix='https://github.com/Zinit-mid/CamScan/releases/download/';
export function compareVersion(a:string,b:string){
 const x=a.replace(/^v/,'').split('.').map(Number),y=b.replace(/^v/,'').split('.').map(Number);
 for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d)}return 0;
}
export function chooseUpdate(releases:Release[],installed:string):UpdateAsset|null{
 const options:UpdateAsset[]=[];
 for(const r of releases){
  if(r.draft||typeof r.tag_name!=='string'||!/^v\d+\.\d+\.\d+$/.test(r.tag_name))continue;
  const version=r.tag_name.slice(1);
  if(compareVersion(version,installed)<=0)continue;
  const filename='ScanViet-'+version+'-arm64.apk';
  const expectedUrl=prefix+r.tag_name+'/'+filename;
  const asset=r.assets?.find(a=>a.name===filename&&a.browser_download_url===expectedUrl&&/^sha256:[a-f0-9]{64}$/i.test(a.digest??'')&&typeof a.size==='number'&&a.size>0&&a.size<500_000_000);
  if(asset)options.push({version,url:expectedUrl,digest:asset.digest!.slice(7),size:asset.size!,notes:typeof r.body==='string'?r.body.slice(0,400):''});
 }
 return options.sort((a,b)=>compareVersion(b.version,a.version))[0]??null;
}

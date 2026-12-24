import React,{useRef,useState} from 'react';
import {AppState,Platform,findNodeHandle,ScrollView,Alert,Modal,Pressable,StyleSheet,View,Text,ActivityIndicator} from 'react-native';
import {CameraView,useCameraPermissions} from 'expo-camera';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {IconButton,Button,SegmentedButtons} from 'react-native-paper';
import ScanImage from '../modules/scan-image';
import {detectPaperCorners} from './paperDetection';
import {looks,StablePage,type Look,shouldFinishCapture} from './model';

export type CaptureMode='single'|'batch';
export default function BatchCamera({mode,autoCrop,onMode,onSave,onClose,onDone}:{mode:CaptureMode;autoCrop:boolean;onMode:(m:CaptureMode)=>void;onSave:(uri:string,look:Look)=>Promise<{preview:string;detected:boolean}>;onClose:()=>void;onDone:()=>void}){
 const camera=useRef<CameraView>(null);
 const [permission,request]=useCameraPermissions();
 const [ready,setReady]=useState(false);
 const [working,setWorking]=useState(false);
 const [torch,setTorch]=useState(false);
 const [shots,setShots]=useState<string[]>([]);
 const [notice,setNotice]=useState('');
 const host=useRef<View>(null);
 const [look,setLook]=useState<Look>('auto');
 const [auto,setAuto]=useState(false);
 const [quad,setQuad]=useState<number[]|null>(null);
 const [guide,setGuide]=useState('');
 const [size,setSize]=useState({w:1,h:1});
 const tracker=useRef(new StablePage());
 const gate=useRef(false);
 const close=()=>{if(gate.current)return;shots.length?onDone():onClose()};
 const shoot=async()=>{
   if(!camera.current||!ready||gate.current)return;
   gate.current=true;setWorking(true);
   try{
    const pic=await camera.current.takePictureAsync({quality:0.96,skipProcessing:false});
    if(!pic?.uri)throw Error('Camera chưa trả ảnh.');
    tracker.current.captured();
    const saved=await onSave(pic.uri,look);
    setShots(a=>[...a,saved.preview]);
    setNotice(autoCrop?'Đã lưu · lọc khi kết thúc':'Đã lưu · chụp trang tiếp theo');
    if(shouldFinishCapture(mode))onDone();
   }catch(e){setAuto(false);Alert.alert('Không chụp được',e instanceof Error?e.message:String(e))}
   finally{gate.current=false;setWorking(false)}
 };
 const latest=useRef(shoot);latest.current=shoot;
 React.useEffect(()=>{
  if(!ready||!autoCrop||Platform.OS!=='android')return;
  let alive=true,busy=false;
  const timer=setInterval(async()=>{
   if(!alive||busy||gate.current||AppState.currentState!=='active')return;
   const tag=findNodeHandle(host.current);if(!tag)return;
   busy=true;
   try{
    const img=await ScanImage.sampleCamera(tag);
    if(!alive||gate.current)return;
    const q=detectPaperCorners(img.gray,img.width,img.height);
    setQuad(q);
    const t=tracker.current;
    const fire=auto&&t.observe(q,Date.now());
    setGuide(t.blocked&&auto?'Đưa tờ cũ ra khỏi khung':q?(auto?'Giữ yên để chụp':'Đã nhận diện giấy'):'Đặt giấy trên nền tương phản');
    if(fire&&AppState.currentState==='active')await latest.current();
   }catch{if(alive){setQuad(null);setGuide('Hãy bấm chụp · căn mép sau khi kết thúc')}}
   finally{busy=false}
  },320);
  return ()=>{alive=false;clearInterval(timer)};
 },[ready,autoCrop,auto]);
 return <Modal visible animationType="slide" onRequestClose={close}>
 <SafeAreaView style={styles.root}>
  <View style={styles.bar}><IconButton icon="close" iconColor="#fff" disabled={working} onPress={close} accessibilityLabel="Đóng camera"/><View style={{flex:1}}><Text style={styles.title}>{mode==='batch'?'Chụp liên tục':'Chụp một trang'}</Text><Text style={styles.sub}>{shots.length} trang đã lưu</Text></View><IconButton icon={torch?'flashlight-off':'flashlight'} iconColor="#fff" onPress={()=>setTorch(t=>!t)} disabled={working}/></View>
  {!permission?<ActivityIndicator color="#81e4ce"/>:!permission.granted?<View style={styles.center}><Text style={styles.title}>Cần quyền camera</Text><Text style={styles.sub}>Các ảnh được lưu trực tiếp trên thiết bị.</Text><Button mode="contained" onPress={()=>void request()}>Cấp quyền camera</Button><Button textColor="#fff" onPress={close}>Quay lại</Button></View>:
 <View ref={host} collapsable={false} style={styles.preview} onLayout={e=>setSize({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})}>
   <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" mode="picture" enableTorch={torch} onCameraReady={()=>setReady(true)} onMountError={e=>Alert.alert('Camera',e.message)}/>
   {quad?<View pointerEvents="none" style={StyleSheet.absoluteFill}>{[0,2,4,6].map(i=>{
    const j=(i+2)%8,x=quad[i]*size.w,y=quad[i+1]*size.h,dx=quad[j]*size.w-x,dy=quad[j+1]*size.h-y,len=Math.hypot(dx,dy);
    return <View key={i} style={{position:'absolute',height:3,width:len,backgroundColor:'#60ffca',left:x+(dx-len)/2,top:y+dy/2,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>
   })}</View>:<View pointerEvents="none" style={styles.frame}>
      {['tl','tr','bl','br'].map(k=><View key={k} style={[styles.corner,k.includes('t')?{top:0,borderTopWidth:3}:{bottom:0,borderBottomWidth:3},k.includes('l')?{left:0,borderLeftWidth:3}:{right:0,borderRightWidth:3}]}/>)}
   </View>}
   <View pointerEvents="none" style={styles.hint}><Text style={styles.hintText}>{working?'Đang lưu trang…':guide||notice|| (autoCrop?'Đặt giấy trong khung · tự căn mép sau khi chụp':'Đặt giấy trong khung · chỉnh góc sau khi chụp')}</Text></View>
 </View>}
 <View style={{paddingHorizontal:18,paddingTop:12,gap:12}}>
 {autoCrop&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
 {Platform.OS==='android'&&<Button disabled={working} textColor="#fff" buttonColor={auto?'#087d72':'#374858'} onPress={()=>{tracker.current=new StablePage();setAuto(!auto)}}>{auto?'Tự chụp: Bật':'Tự chụp: Tắt'}</Button>}
 {(Object.keys(looks) as Look[]).map(k=><Button key={k} compact disabled={working} textColor={look===k?'#102631':'#fff'} buttonColor={look===k?'#81e4ce':'#263d4b'} onPress={()=>setLook(k)}>{looks[k]}</Button>)}
 </ScrollView>}
 <SegmentedButtons value={mode} onValueChange={v=>onMode(v as CaptureMode)} buttons={[{value:'single',label:'Một trang',icon:'file-outline',disabled:working||shots.length>0},{value:'batch',label:'Nhiều trang',icon:'file-multiple-outline',disabled:working||shots.length>0}]} theme={{colors:{secondaryContainer:'#1c655c',onSecondaryContainer:'#fff',onSurface:'#e5efef',outline:'#577178'}}}/>
 <View style={styles.controls}>
  <View style={{width:66,alignItems:'center',gap:4}}>{shots.length>0?<Image source={shots[shots.length-1]} style={{width:48,height:55,borderRadius:6,backgroundColor:'#fff'}} contentFit="contain"/>:<View style={styles.thumbnail}/>}<Text style={styles.sub}>{shots.length} trang</Text></View>
  <Pressable accessibilityRole="button" accessibilityLabel="Chụp trang tiếp theo" disabled={!ready||working||!permission?.granted} onPress={()=>void shoot()} style={[styles.shutter,(!ready||working||!permission?.granted)&&{opacity:.5}]}>{working?<ActivityIndicator color="#071e27"/>:<View style={styles.shutterInner}/>}</Pressable>
  <Pressable onPress={close} disabled={!shots.length||working} accessibilityRole="button" style={{width:84,alignItems:'center',opacity:!shots.length||working?.4:1}}><Text style={{color:'#81e4ce',fontWeight:'800',fontSize:15}}>Kết thúc</Text></Pressable>
 </View>
 </View>
 </SafeAreaView></Modal>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#101d27'},bar:{flexDirection:'row',alignItems:'center',paddingHorizontal:8,paddingVertical:6,gap:4},title:{color:'#fff',fontWeight:'800',fontSize:19},sub:{color:'#b4c6cf',fontSize:12},preview:{flex:1,overflow:'hidden',backgroundColor:'#14252e',justifyContent:'center',alignItems:'center'},frame:{width:'82%',height:'74%',maxWidth:440},corner:{position:'absolute',borderColor:'#6cf5d4',height:34,width:34,borderRadius:4},hint:{position:'absolute',bottom:12,backgroundColor:'#0009',borderRadius:20,padding:10},hintText:{color:'#fff',fontSize:12},controls:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingBottom:12},thumbnail:{width:48,height:48,borderWidth:1,borderColor:'#68828b',borderRadius:8},shutter:{width:78,height:78,borderRadius:39,borderWidth:4,borderColor:'#e0f8f1',backgroundColor:'#d8f2e9',alignItems:'center',justifyContent:'center'},shutterInner:{width:62,height:62,borderRadius:31,borderWidth:2,borderColor:'#152f35',backgroundColor:'#fff'},center:{flex:1,alignItems:'center',justifyContent:'center',gap:14,padding:24}});

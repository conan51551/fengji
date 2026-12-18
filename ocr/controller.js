import {parseExperience,parseLevel,parseResource,parseBalance,normalizeRegion,ReadingGate} from './parsers.js';
let scriptPromise;
function loadScript(){if(window.Tesseract)return Promise.resolve();if(scriptPromise)return scriptPromise;scriptPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./vendor/tesseract.min.js',import.meta.url).href;script.onload=resolve;script.onerror=()=>{script.remove();scriptPromise=null;reject(Error('文字识别脚本加载失败'))};document.head.append(script)});return scriptPromise}
export function createReader({getRegions,onRead,onState}){
 const state={status:'未连接',error:'',ready:false,running:false,busy:false,lastRead:0,raw:{},confirmed:{},updated:{},progress:0};
 const video=document.createElement('video');video.muted=true;video.playsInline=true;
 const snapshot=document.createElement('canvas'),crop=document.createElement('canvas'),gate=new ReadingGate();
 let worker,initPromise,timer,generation=0,cycle=0,stream;
 function changed(){onState({...state})}
 async function init(){if(worker)return worker;if(initPromise)return initPromise;state.status='正在加载本地文字识别组件…';state.error='';changed();initPromise=(async()=>{await loadScript();const base=new URL('./vendor/',import.meta.url).href;worker=await window.Tesseract.createWorker(['eng','chi_sim'],1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',workerBlobURL:false,logger:m=>{if(!worker){state.progress=m.progress||0;state.status=m.status==='loading language traineddata'?'正在加载本地语言模型…':'正在准备文字识别…';changed()}}});await worker.setParameters({preserve_interword_spaces:'1',user_defined_dpi:'150'});state.ready=true;state.status='本地识别已就绪';changed();return worker})().catch(e=>{initPromise=null;state.error=e.message;state.status='文字识别加载失败，可重试';changed();throw e});return initPromise}
 async function recognize(r,{digits=false,single=false,binary=false}={}){const normalized=normalizeRegion(r);if(!normalized)return{text:'',confidence:0};const x=Math.floor(normalized.x*snapshot.width),y=Math.floor(normalized.y*snapshot.height),w=Math.max(1,Math.floor(normalized.w*snapshot.width)),h=Math.max(1,Math.floor(normalized.h*snapshot.height));const scale=Math.min(3,2400/w,700/h);crop.width=Math.max(1,Math.round(w*scale));crop.height=Math.max(1,Math.round(h*scale));const c=crop.getContext('2d',{willReadFrequently:true});c.imageSmoothingEnabled=false;c.drawImage(snapshot,x,y,w,h,0,0,crop.width,crop.height);if(binary){const img=c.getImageData(0,0,crop.width,crop.height);for(let i=0;i<img.data.length;i+=4){const bright=Math.max(img.data[i],img.data[i+1],img.data[i+2])>145;img.data[i]=img.data[i+1]=img.data[i+2]=bright?0:255}c.putImageData(img,0,0)}await worker.setParameters({tessedit_pageseg_mode:single?'7':'11',tessedit_char_whitelist:digits?'0123456789.,%[]()/ EXPexpLVlvHPMP:':''});const result=await worker.recognize(crop);return{text:result.data.text.trim(),confidence:result.data.confidence}}
 function candidate(key,value,result,reading){state.raw[key]=result.text;const accepted=gate.accept(key,value,result.confidence);if(accepted!==null){state.confirmed[key]=accepted;state.updated[key]=Date.now();reading[key]=accepted;state.lastRead=Date.now()}}
 async function analyze(gen){if(gen!==generation||!state.running)return;state.busy=true;changed();try{
  const rois=getRegions(),reading={};const bottom={x:0,y:Math.max(0,1-140/snapshot.height),w:1,h:Math.min(1,140/snapshot.height)};
  const xpResult=await recognize(rois['经验值']||bottom,{digits:true,binary:true});if(gen!==generation)return;
  let xp=parseExperience(xpResult.text);let result=xpResult;
  if(!xp){result=await recognize(rois['经验值']||bottom,{digits:true,single:!!rois['经验值']});xp=parseExperience(result.text)}
  candidate('经验值',xp,result,reading);
  for(const [label,parser] of [['等级',t=>parseLevel(t,true)],['金币',parseBalance],['HP',t=>parseResource(t,'HP',true)],['MP',t=>parseResource(t,'MP',true)]]){
   if(gen!==generation)return;
   if(rois[label]){const r=await recognize(rois[label],{digits:true,single:true});candidate(label,parser(r.text),r,reading)}
   else if(label!=='金币'){const value=label==='等级'?parseLevel(xpResult.text):parseResource(xpResult.text,label);candidate(label,value,xpResult,reading)}
  }
  if(rois['地图']&&cycle%3===0){const r=await recognize(rois['地图'],{single:true});const value=r.text.replace(/\s+/g,' ').trim();candidate('地图',value.length>=2&&value.length<=60?value:null,r,reading)}
  if(gen!==generation)return;cycle++;if(Object.keys(reading).length)onRead(reading,{...state});state.status=reading['经验值']?'正在自动读取游戏数据':state.confirmed['经验值']?'经验区域待读取，保留上次读数':'等待识别经验，请保持 EXP 数字和百分比可见';state.error='';
 }catch(e){if(gen===generation){state.error=e.message;state.status='本次识别失败，可重试'}}finally{state.busy=false;if(gen===generation)changed()}}
 async function tick(gen){if(gen!==generation||!state.running)return;if(state.busy){timer=setTimeout(()=>tick(gen),300);return}if(stream?.getVideoTracks()[0]?.readyState==='ended'){stop();return}if(video.readyState>=2&&video.videoWidth>0){snapshot.width=video.videoWidth;snapshot.height=video.videoHeight;snapshot.getContext('2d').drawImage(video,0,0);await analyze(gen)}if(gen===generation&&state.running)timer=setTimeout(()=>tick(gen),1000)}
 async function start(next){stop();const gen=++generation;stream=next;state.running=true;state.raw={};state.confirmed={};state.updated={};state.lastRead=0;gate.reset();cycle=0;try{video.srcObject=next;await video.play();await init();if(gen!==generation)return;tick(gen)}catch(e){if(gen===generation){state.running=false;state.error=e.message;state.status='文字识别启动失败，请重试';changed()}}}
 function stop(){generation++;clearTimeout(timer);state.running=false;video.pause();video.srcObject=null;stream=null;state.status='未连接';gate.reset();changed()}
 function recalibrate(){gate.reset();state.raw={};state.confirmed={};state.updated={};state.lastRead=0;cycle=0;state.status='校准已更新，等待两次独立读数确认';changed()}
 function refresh(){if(state.running){clearTimeout(timer);tick(generation)}}
 async function testImage(file){if(state.running||state.busy)throw Error('请先断开窗口共享，再测试截图');const image=await createImageBitmap(file);try{await init();snapshot.width=image.width;snapshot.height=image.height;snapshot.getContext('2d').drawImage(image,0,0);state.running=true;const gen=++generation;gate.reset();state.raw={};state.confirmed={};state.updated={};await analyze(gen);await analyze(gen);state.running=false;state.status='截图识别完成（仅测试，不用于实时统计）';changed();return {...state}}finally{state.running=false;image.close()}}
 return{state,start,stop,refresh,recalibrate,testImage};
}

/* Detection integration: https://mxdhjf.top; see SOURCES.md. All frames stay in this browser. */
let vision, frameSignals;
let initializing;
async function init(){
 if(initializing)return initializing;
 initializing=(async()=>{
  const [{Vision}, detection, title, indicator]=await Promise.all([
   import('./vision.js'),import('./detection.js'),
   fetch('./data/dialog-title-signature.json').then(checkJSON),
   fetch('./data/indicator-signature.json').then(checkJSON)
  ]);
  importScripts('./vendor/opencv.js');
  const cv=await self.cv;
  if(!cv?.Mat)throw new Error('OpenCV 初始化失败');
  vision=new Vision(cv,title,indicator);frameSignals=detection.frameSignals;
  postMessage({type:'ready'});
 })();return initializing;
}
function checkJSON(r){if(!r.ok)throw Error('识别特征加载失败');return r.json()}
onmessage=async({data})=>{
 try{
  if(data.type==='init'){await init();return}
  if(data.type==='frame'){
   if(!vision)throw Error('识别组件尚未就绪');
   const frame={width:data.width,height:data.height,data:new Uint8ClampedArray(data.buffer)};
   const dialog=vision.dialogs(frame,data.options.loose);
   const kinds=[...dialog.kinds],boxes=[...dialog.boxes];let score=null;
   if(data.options.indicator){const hit=vision.indicator(frame);score=hit.score;if(hit.visible){kinds.push('indicator');boxes.push(hit)}}
   const signals=data.options.abnormal?frameSignals(frame):{kinds:[],boxes:[],black:false};
   for(const kind of signals.kinds)if(!kinds.includes(kind))kinds.push(kind);
   boxes.push(...signals.boxes);
   postMessage({type:'result',id:data.id,kinds,boxes,black:signals.black,score,width:data.width,height:data.height});
  }
 }catch(error){postMessage({type:'error',id:data.id,message:error.message||String(error)})}
};

const clean=text=>String(text??'').replace(/[，,]/g,'').replace(/％/g,'%').replace(/[【（]/g,'[').replace(/[】）]/g,']').replace(/(?<=\d)[Oo](?=\d)/g,'0');
export function parseExperience(text){
 const s=clean(text);let m=s.match(/(?:EXP\s*[:：]?\s*)?(\d{1,12})\s*\[?\s*(\d{1,3}(?:\.\d{1,4})?)\s*%/i);
 if(m){const exp=Number(m[1]),percent=Number(m[2]);if(!Number.isSafeInteger(exp)||percent<0||percent>=100||exp<0||(!exp&&percent!==0)||(exp>0&&percent===0))return null;return{exp,percent,maxExp:percent>0?Math.round(exp*100/percent):null,estimated:true}}
 m=s.match(/(?:EXP\s*[:：]?\s*)(\d{1,12})\s*\/\s*(\d{1,12})/i);if(!m)return null;
 const exp=Number(m[1]),maxExp=Number(m[2]);if(!Number.isSafeInteger(exp)||!Number.isSafeInteger(maxExp)||maxExp<=exp||exp<0)return null;return{exp,maxExp,percent:exp/maxExp*100,estimated:false};
}
export function parseLevel(text,region=false){const s=clean(text).trim(),m=s.match(/(?:LV\.?|LEVEL)\s*[:：]?\s*(\d{1,3})\b/i)||region&&s.match(/^\s*(\d{1,3})\s*$/);const n=m?Number(m[1]):null;return n>=1&&n<=300?n:null}
export function parseResource(text,label,region=false){const s=clean(text),m=s.match(new RegExp(label+'\\s*[:：]?\\s*(\\d{1,9})\\s*[/|]\\s*(\\d{1,9})','i'))||region&&s.match(/^\s*(\d{1,9})\s*[/|]\s*(\d{1,9})\s*$/);if(!m)return null;const current=Number(m[1]),max=Number(m[2]);return max>0&&current>=0&&current<=max?{current,max}:null}
export function parseBalance(text){const s=clean(text).replace(/MESOS?|金币|金幣|楓幣|枫币|持有|余额|餘額|[:：]/gi,'').trim();return /^\d{1,12}$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):null}
export function normalizeRegion(r){if(!r||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0)return null;const x=Math.max(0,Math.min(.999,r.x)),y=Math.max(0,Math.min(.999,r.y));return{x,y,w:Math.min(r.w,1-x),h:Math.min(r.h,1-y)}}
export function selectionRegion(selection,media){const left=Math.max(selection.x,media.x),top=Math.max(selection.y,media.y),right=Math.min(selection.x+selection.w,media.x+media.w),bottom=Math.min(selection.y+selection.h,media.y+media.h);if(right-left<5||bottom-top<5||media.w<=0||media.h<=0)return null;return normalizeRegion({x:(left-media.x)/media.w,y:(top-media.y)/media.h,w:(right-left)/media.w,h:(bottom-top)/media.h})}
export class ReadingGate{
 constructor(){this.candidates=new Map()}
 reset(){this.candidates.clear()}
 accept(key,value,confidence=100){if(value===null||confidence<30){this.candidates.delete(key);return null}const prev=this.candidates.get(key);this.candidates.set(key,value);if(prev===undefined)return null;
  if(key==='经验值'){const compatible=value.maxExp&&prev.maxExp?Math.abs(value.maxExp-prev.maxExp)/Math.max(value.maxExp,prev.maxExp)<.02:value.exp===prev.exp;return compatible?value:null}
  if(key==='HP'||key==='MP')return value.max===prev.max?value:null;
  return value===prev?value:null;
 }
}

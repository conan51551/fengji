// Time-based confirmation prevents single-frame flashes from starting an alarm.
export class SignalGate{
 constructor(){this.reset()}
 reset(){this.first=new Map();this.last=new Map();this.active=new Set()}
 update(kinds,black,now){
  const seen=new Set(kinds);if(black)seen.add('black');
  for(const key of this.first.keys())if(!seen.has(key))this.first.delete(key);
  for(const key of seen){if(!this.first.has(key))this.first.set(key,now);this.last.set(key,now);if(now-this.first.get(key)>=(key==='black'?3000:600))this.active.add(key)}
  for(const key of this.active)if(!seen.has(key)&&now-(this.last.get(key)??now)>=1500)this.active.delete(key);
  return [...this.active];
 }
}

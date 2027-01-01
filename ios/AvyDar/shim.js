// Connects AvyDar to the iPhone app around it: location, background tracking, sharing and updates.
(()=>{const post=(n,b)=>webkit.messageHandlers.avy.postMessage({n,...b}),W=new Map();let id=0,fix=null;
const geo={watchPosition(ok,bad){W.set(++id,[ok,bad]);post('geo',{on:true});return id},
 clearWatch(i){W.delete(i);if(!W.size)post('geo',{on:false})},
 getCurrentPosition(ok,bad){const i=geo.watchPosition(p=>{geo.clearWatch(i);ok(p)},e=>{geo.clearWatch(i);bad&&bad(e)})}};
Object.defineProperty(navigator,'geolocation',{value:geo,configurable:true});
const pos=p=>({timestamp:p[0],coords:{latitude:p[1],longitude:p[2],accuracy:p[3],altitude:p[4]>-9999?p[4]:null,altitudeAccuracy:p[5]>0?p[5]:null,speed:p[6]>=0?p[6]:null,heading:null}});
Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
Object.defineProperty(navigator,'share',{value:async o=>{const f=o.files&&o.files[0];return post('share',f?{file:f.name,data:await f.text()}:{text:o.text||'',url:o.url||''})},configurable:true});
addEventListener('error',e=>post('log',{t:'error '+(e.message||(e.target&&(e.target.src||e.target.href)))+' '+(e.lineno||'')}),true);addEventListener('unhandledrejection',e=>post('log',{t:'rejected '+(e.reason&&e.reason.message||e.reason)}));
window.AvyNative={v:1,site:'https://nomatting.github.io/Jones-pass/',pos,onUpdate:null,
 start:i=>post('start',{id:String(i)}),pause:()=>post('pause'),stop:()=>post('stop'),since:(i,from)=>post('since',{id:String(i),from}),reload:()=>post('reload'),
 _pos(p){fix=pos(p);for(const w of[...W.values()])w[0](fix)},_err(){for(const w of[...W.values()])w[1]&&w[1]({code:1,message:'Location is off'})},
 _update(){this.ready=true;this.onUpdate&&this.onUpdate()}}})();

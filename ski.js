// Ski runs and lifts from OpenStreetMap, through the free Overpass service at overpass.private.coffee.
// One request per area, never repeated by itself: that server blocks callers who retry straight after a busy answer.
const Ski=(()=>{
const URL0='https://overpass.private.coffee/api/interpreter',AB='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// North American signs: green circle, blue square, black diamond, double black diamond
const LEVEL={novice:'g',easy:'g',intermediate:'b',advanced:'k',expert:'x',extreme:'x',freeride:'x'};
const LIFT=/^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet)$/;
let last=0;
async function ask(get,geo,gap=60000){if(Date.now()-last<gap)throw Error('Wait a minute before asking again');last=Date.now();
 const b=[geo[1],geo[0],geo[3],geo[2]].map(v=>v.toFixed(4)).join(),q=`[out:json][timeout:60];(way["piste:type"~"downhill|connection"](${b});way["aerialway"](${b}););out tags geom;`;
 let j;try{const r=await get(URL0,{method:'POST',body:new URLSearchParams({data:q})},75000);j=await r.json()}catch(e){const c=+(/\d{3}/.exec(e.message)||[0])[0];throw Error(c===429||c===503||c===504?'The ski map server is busy':c?`The ski map server refused the request (error ${c})`:e.name==='AbortError'?'The ski map server took too long':e.name==='SyntaxError'?'The ski map server sent something unreadable':'No answer from the ski map server')}
 if(!Array.isArray(j.elements)||j.remark&&/error/i.test(j.remark))throw Error('The ski map server could not finish the request');return read(j.elements)}
// t: g, b, k, x run levels, n run with no level, l lift. n: name. p: [lon, lat] points, top to bottom for runs
function read(E){const o=[];for(const e of E){const t=e.tags||{},p=(e.geometry||[]).filter(Boolean).map(g=>[g.lon,g.lat]);if(p.length<2)continue;const name=String(t['piste:name']||t.name||t['piste:ref']||t.ref||'').trim().slice(0,40);
 if(t.aerialway){if(LIFT.test(t.aerialway))o.push({t:'l',n:name,p});continue}
 // outlines of wide runs are skipped: the run itself is mapped as a line down the middle
 if(t.area==='yes'||t['piste:abandoned']==='yes'||t.abandoned==='yes')continue;o.push({t:LEVEL[t['piste:difficulty']]||'n',n:name,p})}return o}
const enc=v=>{v=v<0?~(v<<1):v<<1;let s='';while(v>=32){s+=AB[32|v&31];v>>=5}return s+AB[v]};
const pack=L=>L.map(l=>{let a=0,b=0;return l.t+'|'+l.n.replace(/\|/g,'/')+'|'+l.p.map(([x,y])=>{const u=Math.round(x*1e5),v=Math.round(y*1e5),s=enc(u-a)+enc(v-b);a=u;b=v;return s}).join('')}).join('\n');
function unpack(s){return s.split('\n').filter(Boolean).map(r=>{const [t,n,c]=r.split('|'),p=[];let i=0,a=0,b=0;const num=()=>{let v=0,k=0,d;do{d=AB.indexOf(c[i++]);v|=(d&31)<<k;k+=5}while(d&32);return v&1?~(v>>1):v>>1};while(i<c.length){a+=num();b+=num();p.push([a/1e5,b/1e5])}return {t,n,p}})}
return {ask,read,pack,unpack}})();

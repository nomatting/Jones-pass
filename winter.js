// Winter satellite photo: Sentinel-2 (10 m), served free by Microsoft's Planetary Computer.
// Picks the clearest, snowiest February or March day of the last four winters for one area, checking cloud inside the area itself.
const Winter=(()=>{
const API='https://planetarycomputer.microsoft.com/api/',COL='sentinel-2-l2a';
const crop=(id,box,w,h,ext,zone,more)=>`${API}data/v1/item/bbox/${box.map(v=>v.toFixed(2)).join()}/${w}x${h}.${ext}?collection=${COL}&item=${id}&nodata=0&coord_crs=EPSG:${zone}&dst_crs=EPSG:${zone}&${more}`;
// the free server asks callers to go slowly: requests go one after another with a pause, and wait longer each time it says no
let line=Promise.resolve(),busy=()=>{};const nap=ms=>new Promise(q=>setTimeout(q,ms));
function ask(get,url){const go=async()=>{for(let t=0;;t++)try{const q=await get(url,{},45000);await nap(250);return q}catch(e){if(t>3||!navigator.onLine)throw e;busy(t);await nap([2000,8000,20000,40000][t])}};const p=line.then(go);line=p.catch(()=>{});return p}
async function image(get,url){for(let t=0;;t++)try{const b=await(await ask(get,url)).blob();if(!/^image/.test(b.type))throw Error('No winter photo here');const u=URL.createObjectURL(b),m=new Image();m.src=u;await m.decode();URL.revokeObjectURL(u);return m}catch(e){if(t>0||e.name!=='EncodingError')throw e}}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const touches=(b,g)=>b[0]<g[2]&&b[2]>g[0]&&b[1]<g[3]&&b[3]>g[1];
// share of the area that is snow, cloud or missing, from the scene map that comes with every photo
async function grade(get,p,box,geo,zone){const w=120,h=Math.max(20,Math.round(w*(box[3]-box[1])/(box[2]-box[0]))),c=canvas(w,h),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;
 for(const i of p.items)if(touches(i.bbox,geo))g.drawImage(await image(get,crop(i.id,box,w,h,'png',zone,'assets=SCL&rescale=0,15&resampling=nearest')),0,0);
 const d=g.getImageData(0,0,w,h).data,n=w*h;let snow=0,cloud=0,gone=0;for(let e=0;e<d.length;e+=4){const k=Math.round(d[e]/17);if(d[e+3]<128||k<2)gone++;else if(k===11)snow++;else if(k===3||k>=8&&k<=10)cloud++}
 return Object.assign(p,{snow:snow/n,cloud:cloud/n,gone:gone/n,score:snow/n-2.5*cloud/n-4*gone/n})}
async function pick(get,box,geo,zone,tell){const now=new Date(),y1=now.getUTCFullYear()-(now.getUTCMonth()<3?1:0),ok=[];let bad=null,n=0;
 // the last two full winters first, and older ones only if neither had a clear day
 for(let k=0;k<4;k++){if(k>1&&ok.some(p=>p.cloud<.06&&p.gone<.02))break;const y=y1-k;
  try{const j=await(await ask(get,`${API}stac/v1/search?collections=${COL}&bbox=${geo.map(v=>v.toFixed(4)).join()}&datetime=${y}-02-01T00:00:00Z/${y}-04-01T00:00:00Z&limit=250&fields=id,bbox,properties.eo:cloud_cover,-links,-geometry,-assets`)).json(),by={};
   for(const f of j.features||[]){const t=f.id.split('_');if(!/^[\w-]+$/.test(f.id)||!Array.isArray(f.bbox))continue;const key=t[0]+t[2]+t[3];(by[key]=by[key]||{day:t[2].slice(0,8),items:[]}).items.push({id:f.id,bbox:f.bbox,c:+f.properties['eo:cloud_cover']})}
   const L=Object.values(by);for(const p of L)p.c=Math.max(...p.items.map(i=>i.c));
   for(const p of L.filter(p=>p.c<45).sort((a,b)=>a.c-b.c).slice(0,5)){ok.push(await grade(get,p,box,geo,zone));tell(Math.min(60,++n*6))}}catch(e){bad=e;break}}
 ok.sort((a,b)=>b.score-a.score);const b=ok[0];
 if(!b||b.cloud>.12||b.gone>.05){if(bad)throw Error('The winter photo server is busy');throw Error('No clear winter photo here')}b.all=ok;return b}
// the chosen day at one dot per map square, as a canvas
async function fetchDay(get,p,box,geo,W,H,zone,tell){const c=canvas(W,H),g=c.getContext('2d'),S=1024,jobs=[],mx=(box[2]-box[0])/W,my=(box[3]-box[1])/H;
 for(const i of p.items)if(touches(i.bbox,geo))for(let y=0;y<H;y+=S)for(let x=0;x<W;x+=S)jobs.push([i,x,y,Math.min(S,W-x),Math.min(S,H-y)]);let n=0;const tot=jobs.length;
 for(const [i,x,y,w,h] of jobs){const m=await image(get,crop(i.id,[box[0]+x*mx,box[3]-(y+h)*my,box[0]+(x+w)*mx,box[3]-y*my],w,h,'webp',zone,'assets=B04&assets=B03&assets=B02&rescale=900,11500&resampling=bilinear&color_formula='+encodeURIComponent('gamma RGB 1.5')));g.drawImage(m,x,y);tell(60+Math.round(++n/tot*35))}return c}
// Colours come from the winter photo. Where it is dark (trees, rock) the finer summer photo adds texture; open snow is left exactly as it was.
function fuse(win,sx,sy,sw,sh,fine,OW,OH,LW,LH){const out=canvas(OW,OH),o=out.getContext('2d'),low=canvas(LW,LH),l=low.getContext('2d');l.imageSmoothingQuality='high';if(fine)l.drawImage(fine,0,0,LW,LH);
 const B=256,mk=()=>{const g=canvas(OW,B).getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';return g},a=mk(),f=mk(),s=mk();
 for(let y=0;y<OH;y+=B){const h=Math.min(B,OH-y);a.drawImage(win,sx,sy,sw,sh,0,-y,OW,OH);const A=a.getImageData(0,0,OW,h),d=A.data;
  if(fine){f.drawImage(fine,0,-y,OW,OH);s.drawImage(low,0,-y,OW,OH);const F=f.getImageData(0,0,OW,h).data,S=s.getImageData(0,0,OW,h).data;
   for(let e=0;e<d.length;e+=4){const v=(d[e]*.3+d[e+1]*.6+d[e+2]*.1)/255,m=v<.45?1:v>.8?0:(.8-v)/.35;if(!m)continue;const q=(F[e]*.3+F[e+1]*.6+F[e+2]*.1+14)/(S[e]*.3+S[e+1]*.6+S[e+2]*.1+14),k=1+(Math.min(1.7,Math.max(.5,q))-1)*m;d[e]*=k;d[e+1]*=k;d[e+2]*=k}}
  o.putImageData(A,0,y)}
 for(const g of[a,f,s,l])g.canvas.width=0;return out}
return {pick,fetchDay,fuse,onBusy:f=>{busy=f}}})();

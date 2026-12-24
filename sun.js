// Direct sun on the terrain, run in a worker. Clear sky, bare ground, and only the hills inside the map cast shadows.
let z,w,h,c,st,GX,GY,NN,S,out,acc,at=0,day='';
// strength of direct sun, kW per square metre facing it, for an elevation angle and height in km
function beam(sinE,km){if(sinE<=0)return 0;const e=Math.asin(sinE)*180/Math.PI,am=1/(sinE+.50572*Math.pow(e+6.07995,-1.6364)),a=.14*Math.min(5,km);return 1.353*((1-a)*Math.pow(.7,Math.pow(am,.678))+a)}
// one moment: [x, y, up] is the direction to the sun, x east and y south on the grid. 200 = 1 kW/m2, 0 = shade
function light([sx,sy,up],km){out.fill(0);const I=beam(up,km);if(!I)return;const hz=Math.hypot(sx,sy),ux=sx/hz,uy=sy/hz,tan=up/hz,big=Math.abs(ux)>=Math.abs(uy),K=I*200;
 // walk away from the sun one row or column at a time, carrying the height of the shadow
 const n=big?w:h,m=big?h:w,a=big?ux:uy,b=big?uy:ux,dir=a>0?-1:1,slide=b/Math.abs(a),drop=c/Math.abs(a)*tan,di=big?1:w,dj=big?w:1,f=Math.floor(slide),q=slide-f;
 for(let i=0,p=a>0?n-1:0;i<n;i++,p+=dir){const up0=p-dir;for(let j=0;j<m;j++){const k=p*di+j*dj;let s=-1e9;if(i){const j0=j+f,j1=j0+1;if(j0>=0&&j1<m)s=S[up0*di+j0*dj]*(1-q)+S[up0*di+j1*dj]*q-drop}
   const zz=z[k];S[k]=s>zz?s:zz;const lit=s<=zz?1:s-zz>=3?0:1-(s-zz)/3;if(!lit)continue;const v=(up-GX[k]*sx-GY[k]*sy)*NN[k];if(v>0)out[k]=Math.min(255,v*K*lit+.5)}}}
onmessage=e=>{const d=e.data;
 if(d.z){({z,w,h,c,st}=d);const N=w*h;GX=new Float32Array(N);GY=new Float32Array(N);NN=new Float32Array(N);S=new Float32Array(N);out=new Uint8Array(N);acc=new Uint16Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const l=Math.max(0,x-1),r=Math.min(w-1,x+1),u=Math.max(0,y-1),b=Math.min(h-1,y+1),k=y*w+x;GX[k]=(z[y*w+r]-z[y*w+l])/((r-l)*c);GY[k]=(z[b*w+x]-z[u*w+x])/((b-u)*c);NN[k]=1/Math.hypot(GX[k],GY[k],1)}return}
 let res;if(d.sum){if(day!==d.day){day=d.day;at=0;acc.fill(0)}
  // add or take away ten-minute steps until the total matches the slider
  if(at-d.n>d.n){at=0;acc.fill(0)}
  const add=(i,g)=>{light(d.dirs[i],d.km);const f=d.wt?d.wt[i]:1;for(let k=0;k<acc.length;k++)acc[k]+=g*Math.round(out[k]*f)};
  while(at<d.n)add(at++,1);while(at>d.n)add(--at,-1);
  res=new Uint8Array(acc.length);for(let k=0;k<res.length;k++)res[k]=Math.min(255,acc[k]*.03+.5)}
 light(d.now,d.km);let a=0,b=0;for(let k=0;k<out.length;k++)if(st[k]){a++;if(out[k]>4)b++}
 if(!res)res=out.slice();postMessage({v:res,pc:a?b/a:null,id:d.id},[res.buffer])};

// Ski day tracker: turns a list of GPS points into runs, lift rides and totals. No drawing or storage here, so it can be tested alone.
// A point: {t: ms, la, lo, z: metres above sea level, v: metres a second, b: true on the first point after a pause}
const Track=(()=>{
const H=15,MINRUN=30,GAP=45,K=111195;
const dist=(a,b)=>Math.hypot((b.la-a.la)*K,(b.lo-a.lo)*K*Math.cos(a.la*Math.PI/180));
// Phone height and map height both jump about, so each point takes the average of its neighbours within 6 seconds
function calm(P,a,b){const Z=new Float64Array(b-a+1);for(let i=a;i<=b;i++){let s=0,n=0;for(let k=i;k>=a&&P[i].t-P[k].t<=6000;k--){s+=P[k].z;n++}for(let k=i+1;k<=b&&P[k].t-P[i].t<=6000;k++){s+=P[k].z;n++}Z[i-a]=s/n}return Z}
// ups and downs of at least H metres
function legs(P,a,b){const Z=calm(P,a,b),z=i=>Z[i-a],o=[];let lo=a,hi=a,dir=0,st=a;for(let i=a+1;i<=b;i++){if(z(i)>z(hi))hi=i;if(z(i)<z(lo))lo=i;
  if(dir>=0&&z(hi)-z(i)>=H){if(dir>0||hi>st)o.push({a:st,b:hi});st=hi;lo=i;dir=-1}else if(dir<=0&&z(i)-z(lo)>=H){if(dir<0||lo>st)o.push({a:st,b:lo});st=lo;hi=i;dir=1}}
 if(b>st)o.push({a:st,b});for(const l of o)l.dz=z(l.b)-z(l.a);return o}
// leave out waiting at the top or bottom, such as lunch: start at the last point near one end and stop at the first point near the other
function trim(P,l){const Z=calm(P,l.a,l.b),n=Z.length-1,s=Math.sign(l.dz),A=Z[0],B=Z[n];let a=0,b=n;for(let i=0;i<=n;i++)if((Z[i]-A)*s<=4)a=i;else if((Z[i]-A)*s>25)break;for(let i=a;i<=n;i++)if((B-Z[i])*s<=4){b=i;break}return b>a?{a:l.a+a,b:l.a+b,dz:l.dz}:l}
function shape(P,l){let d=0,t=0,sv=0,sq=0,n=0;for(let i=l.a+1;i<=l.b;i++){const s=dist(P[i-1],P[i]),dt=(P[i].t-P[i-1].t)/1000;d+=s;if(dt>0&&dt<=GAP&&s/dt>.7){const v=s/dt;t+=dt;sv+=v*dt;sq+=v*v*dt;n++}}
 const m=t?sv/t:0;return {d,s:dist(P[l.a],P[l.b]),m,cv:m?Math.sqrt(Math.max(0,sq/t-m*m))/m:9,n}}
// a lift goes in a straight line at a steady speed, even where the ground under it dips
const straight=(P,l,k)=>{const q=shape(P,l);return q.s>200&&q.n>8&&q.d<q.s*k&&q.m>1&&q.m<13&&q.cv<.45};
// riding a lift down: dead straight, very steady, and no faster than a gondola
const ride=(P,l)=>{if(!straight(P,l,1.025))return false;const q=shape(P,l);return q.cv<.2&&q.m<7};
function join(P,L){let go=true;while(go){go=false;for(let i=1;i<L.length-1;i++){const p=L[i-1],q=L[i],r=L[i+1],all={a:p.a,b:r.b,dz:p.dz+q.dz+r.dz};
   // a dip in a lift line, or a short rise in the middle of a run
   if(q.dz<0&&p.dz>0&&r.dz>0&&(-q.dz<MINRUN||straight(P,all,1.05))||q.dz>0&&p.dz<0&&r.dz<0&&q.dz<30&&P[q.b].t-P[q.a].t<18e4){L.splice(i-1,3,all);go=true;break}}}return L}
function analyse(P){const runs=[],lifts=[],S={vert:0,runs:0,lifts:0,dist:0,top:0,avg:0,move:0,lift:0,max:-1e9,gaps:0,gapT:0,time:0};if(P.length<2)return {runs,lifts,s:{...S,max:P.length?P[0].z:0}};
 const cut=[0];for(let i=1;i<P.length;i++){if(P[i].b)cut.push(i);else{const dt=(P[i].t-P[i-1].t)/1000;S.time+=dt;if(dt>GAP){S.gaps++;S.gapT+=dt}}}cut.push(P.length);for(const p of P)if(p.z>S.max)S.max=p.z;
 for(let c=0;c<cut.length-1;c++){const a=cut[c],b=cut[c+1]-1;if(b<=a)continue;for(const k of join(P,legs(P,a,b))){const l=trim(P,k);
   if(l.dz<0){if(-l.dz<MINRUN||ride(P,l))continue;const r={a:l.a,b:l.b,drop:-l.dz,dist:0,flat:0,move:0,top:0,gap:false};
    for(let i=l.a+1;i<=l.b;i++){const dt=(P[i].t-P[i-1].t)/1000,d=dist(P[i-1],P[i]);r.dist+=Math.hypot(d,P[i].z-P[i-1].z>0?0:P[i].z-P[i-1].z);if(dt>GAP){r.gap=true;continue}if(dt>0&&d/dt>.7){r.move+=dt;r.flat+=d}
     // a top speed has to hold for three readings, so one bad GPS point cannot set it
     if(i<l.b&&P[i+1].t-P[i-1].t<12e3)r.top=Math.max(r.top,Math.min(P[i-1].v,P[i].v,P[i+1].v))}
    r.t0=P[l.a].t;r.t1=P[l.b].t;runs.push(r);S.vert+=r.drop;S.dist+=r.dist;S.move+=r.move;S.top=Math.max(S.top,r.top)}
   else if(l.dz>=MINRUN){lifts.push({a:l.a,b:l.b,rise:l.dz,t0:P[l.a].t,t1:P[l.b].t});S.lift+=(P[l.b].t-P[l.a].t)/1000}}}
 S.runs=runs.length;S.lifts=lifts.length;let d=0;let m=0;for(const r of runs)if(!r.gap){d+=r.flat;m+=r.move}
 // GPS speed is measured over the ground, so the average is too, and it can never beat the top speed
 S.avg=m?S.top?Math.min(d/m,S.top):d/m:0;return {runs,lifts,s:S}}
// six whole numbers a point, so a long day stays under a few hundred KB
function pack(P,t0){const o=new Int32Array(P.length*6);P.forEach((p,i)=>o.set([(p.t-t0)/100,Math.round(p.la*1e6),Math.round(p.lo*1e6),Math.round(p.z*10),Math.round(p.v*100),p.b?1:0],i*6));return o.buffer}
function unpack(buf,t0){const q=new Int32Array(buf),o=[];for(let i=0;i+5<q.length;i+=6)o.push({t:t0+q[i]*100,la:q[i+1]/1e6,lo:q[i+2]/1e6,z:q[i+3]/10,v:q[i+4]/100,b:q[i+5]===1});return o}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function gpx(name,P){const seg=[];for(const p of P){if(p.b||!seg.length)seg.push([]);seg[seg.length-1].push(`<trkpt lat="${p.la.toFixed(6)}" lon="${p.lo.toFixed(6)}"><ele>${p.z.toFixed(1)}</ele><time>${new Date(p.t).toISOString()}</time></trkpt>`)}
 return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="AvyDar" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(name)}</name><type>AlpineSki</type>${seg.map(s=>`<trkseg>${s.join('\n')}</trkseg>`).join('\n')}</trk></gpx>`}
return {analyse,pack,unpack,gpx,dist,GAP}})();

// Avalanche terrain model, run in a worker. In: heights in metres. Out: bit 1 = possible start zone, bit 2 = possible runout.
onmessage=e=>{const {z,W,H,C}=e.data,N=W*H,out=new Uint8Array(N),st=new Uint8Array(N);
 for(let y=0;y<H;y++){const u=Math.max(0,y-1)*W,m=y*W,d=Math.min(H-1,y+1)*W;for(let x=0;x<W;x++){const l=Math.max(0,x-1),r=Math.min(W-1,x+1),
  gx=(z[u+r]+2*z[m+r]+z[d+r]-z[u+l]-2*z[m+l]-z[d+l])/(8*C),gy=(z[d+l]+2*z[d+x]+z[d+r]-z[u+l]-2*z[u+x]-z[u+r])/(8*C),s=Math.atan(Math.hypot(gx,gy))*180/Math.PI;st[m+x]=s>=28&&s<=60?1:0}}
 // drop patches under 8 cells
 let seen=new Uint8Array(N),q=new Int32Array(1<<16);
 for(let i=0;i<N;i++){if(!st[i]||seen[i])continue;let a=0,b=1;q[0]=i;seen[i]=1;while(a<b){const k=q[a++],x=k%W,y=k/W|0;for(let j=-1;j<=1;j++)for(let g=-1;g<=1;g++){const X=x+g,Y=y+j;if(X<0||Y<0||X>=W||Y>=H)continue;const n=Y*W+X;if(st[n]&&!seen[n]){seen[n]=1;if(b===q.length){const g2=new Int32Array(b*2);g2.set(q);q=g2}q[b++]=n}}}
  if(b<8)for(let k=0;k<b;k++)st[q[k]]=0}
 seen=q=null;
 // spread downhill, highest energy first, losing height at 22 degrees
 const al=Math.tan(22*Math.PI/180),E=new Float32Array(N).fill(-1e9),done=new Uint8Array(N);let cap=1<<20,he=new Float32Array(cap),hi=new Int32Array(cap),n=0;
 const push=(v,i)=>{if(n===cap){cap*=2;const a=new Float32Array(cap),b=new Int32Array(cap);a.set(he);b.set(hi);he=a;hi=b}let k=n++;while(k){const p=(k-1)>>1;if(he[p]>=v)break;he[k]=he[p];hi[k]=hi[p];k=p}he[k]=v;hi[k]=i};
 const nb=[];for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)if(Math.abs(a)===1||Math.abs(b)===1)nb.push([a,b,C*Math.hypot(a,b)*al]);
 for(let i=0;i<N;i++)if(st[i]){E[i]=z[i];push(E[i],i)}
 while(n){const v=he[0],i=hi[0];n--;if(n){const lv=he[n],li=hi[n];let k=0;for(;;){let c=2*k+1;if(c>=n)break;if(c+1<n&&he[c+1]>he[c])c++;if(he[c]<=lv)break;he[k]=he[c];hi[k]=hi[c];k=c}he[k]=lv;hi[k]=li}
  if(done[i]||v<E[i])continue;done[i]=1;const x=i%W,y=i/W|0;for(const [a,b,l] of nb){const X=x+a,Y=y+b;if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X,w=v-l;if(w<=z[j]||z[j]>z[i]+.5||w<=E[j])continue;E[j]=w;push(E[j],j)}}
 for(let i=0;i<N;i++)out[i]=st[i]|(E[i]>-1e8?2:0);postMessage(out,[out.buffer])};

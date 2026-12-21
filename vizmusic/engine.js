// VizMusic engine: audio analysis + stateless frame renderer.
// Every frame depends only on (state, time), so scrubbing, preview and export always match.
(function(){
'use strict';
const mk=()=>document.createElement('canvas');
const BANDS=64, FPS=60, TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const rgba=(h,a)=>{const n=parseInt(h.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`};
const mix=(a,b,t)=>{const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16),f=s=>Math.round(lerp(x>>s&255,y>>s&255,t));return '#'+((1<<24)|(f(16)<<16)|(f(8)<<8)|f(0)).toString(16).slice(1)};

/* ---------- analysis ---------- */
function fft(re,im,cos,sin,rev){
  const n=re.length;
  for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let s=2;s<=n;s<<=1){const h=s>>1,st=n/s;
    for(let i=0;i<n;i+=s)for(let k=0,j=i;k<h;k++,j++){
      const c=cos[k*st],w=sin[k*st],a=re[j+h]*c+im[j+h]*w,b=im[j+h]*c-re[j+h]*w;
      re[j+h]=re[j]-a;im[j+h]=im[j]-b;re[j]+=a;im[j]+=b}}
}
async function analyse(buf,onProgress){
  const sr=buf.sampleRate/2,len=buf.length>>1,mono=new Float32Array(len),C=buf.numberOfChannels;
  for(let c=0;c<C;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++)mono[i]+=(d[2*i]+d[2*i+1])/(2*C)}
  const N=2048,cos=new Float32Array(N/2),sin=new Float32Array(N/2),rev=new Uint16Array(N),win=new Float32Array(N);
  for(let i=0;i<N/2;i++){cos[i]=Math.cos(TAU*i/N);sin[i]=Math.sin(TAU*i/N)}
  for(let i=0;i<N;i++){let r=0;for(let b=0;b<11;b++)r|=(i>>b&1)<<(10-b);rev[i]=r;win[i]=.5-.5*Math.cos(TAU*i/N)}
  const frames=Math.max(2,Math.ceil(buf.duration*FPS)+1),raw=new Float32Array(frames*BANDS),low=new Float32Array(frames),loud=new Float32Array(frames);
  const lo=38,hi=Math.min(11000,sr/2*.95),edge=[];for(let b=0;b<=BANDS;b++)edge[b]=lo*Math.pow(hi/lo,b/BANDS)/sr*N;
  const re=new Float32Array(N),im=new Float32Array(N),mag=new Float32Array(N/2);
  for(let f=0;f<frames;f++){
    const o=Math.round(f/FPS*sr)-N/2;let e=0;
    for(let i=0;i<N;i++){const v=mono[o+i]||0;re[i]=v*win[i];im[i]=0;e+=v*v}
    loud[f]=Math.sqrt(e/N);
    fft(re,im,cos,sin,rev);
    for(let i=1;i<N/2;i++)mag[i]=Math.hypot(re[i],im[i])/N;
    for(let b=0;b<BANDS;b++){
      const a=edge[b],z=edge[b+1];let m=0;
      if(z-a<1.5){const p=(a+z)/2,i=Math.floor(p);m=lerp(mag[i],mag[i+1],p-i)}
      else for(let i=Math.floor(a);i<=z;i++)if(mag[i]>m)m=mag[i];
      raw[f*BANDS+b]=20*Math.log10(m+1e-7)+b*.42; // tilt so highs stay visible
    }
    let s=0,n=0;for(let i=Math.floor(40/sr*N);i<=140/sr*N;i++){s+=mag[i];n++}
    low[f]=s/n;
    if(f%400==399){onProgress&&onProgress(f/frames);await new Promise(r=>setTimeout(r))}
  }
  const pct=(arr,p)=>{const s=[],st=Math.max(1,arr.length>>14);for(let i=0;i<arr.length;i+=st)s.push(arr[i]);s.sort((a,b)=>a-b);return s[Math.floor((s.length-1)*p)]};
  const top=pct(raw,.985),range=36,bands=new Uint8Array(frames*BANDS),bass=new Float32Array(frames),beat=new Float32Array(frames),cum=new Float32Array(frames);
  const prev=new Float32Array(BANDS),lm=pct(low,.97)||1e-6,ld=pct(loud,.95)||1e-6;let pb=0,env=0,c=0,slow=0;
  for(let f=0;f<frames;f++){
    for(let b=0;b<BANDS;b++){const v=Math.pow(clamp((raw[f*BANDS+b]-top+range)/range,0,1.15),1.9);
      prev[b]=v>prev[b]?lerp(prev[b],v,.62):Math.max(v,prev[b]*.9-.004);bands[f*BANDS+b]=clamp(prev[b]/1.2)*255}
    const l=clamp(low[f]/lm,0,1.2);pb=l>pb?lerp(pb,l,.7):lerp(pb,l,.16);bass[f]=pb;
    slow=lerp(slow,l,.05);const on=clamp((l-slow-.18)*2.2);env=Math.max(on,env*.88);beat[f]=env;
    loud[f]=clamp(loud[f]/ld,0,1.2);c+=(.25+loud[f]*.9+env*1.4)/FPS;cum[f]=c;
  }
  const PK=2400,peaks=new Float32Array(PK);for(let i=0;i<PK;i++){const a=Math.floor(i*len/PK),z=Math.floor((i+1)*len/PK),st=Math.max(1,(z-a)>>6);let m=0;for(let j=a;j<z;j+=st){const v=Math.abs(mono[j]);if(v>m)m=v}peaks[i]=m}
  return {frames,bands,bass,beat,loud,cum,peaks,mono,sr,duration:buf.duration};
}
const at=(arr,t)=>{const x=clamp(t*FPS,0,arr.length-1),i=Math.floor(x);return lerp(arr[i],arr[Math.min(i+1,arr.length-1)],x-i)};
const out=new Float32Array(BANDS),tmp=new Float32Array(BANDS);
function spec(A,t,to=out){
  if(t<0){to.fill(0);return to}
  const x=clamp(t*FPS,0,A.frames-1),i=Math.floor(x),j=Math.min(i+1,A.frames-1),k=x-i;
  for(let b=0;b<BANDS;b++)to[b]=lerp(A.bands[i*BANDS+b],A.bands[j*BANDS+b],k)/255*1.2;return to}
const smp=(s,x)=>{x=clamp(x,0,BANDS-1);const i=Math.floor(x),k=x-i,e=k*k*(3-2*k);return lerp(s[i],s[Math.min(i+1,BANDS-1)],e)};

/* ---------- shapes: drawn around 0,0; R = base radius, u = unit pixel at 1080 ---------- */
const SHAPES={}, PARTS={}, BGS={};
const ringPath=(c,r,s,amp,n=180)=>{ // left/right mirrored so the bass meets at the bottom
  c.beginPath();for(let i=0;i<n;i++){const a=i/n*TAU,m=Math.abs(((a/Math.PI)%2)-1),q=1-m,v=smp(s,q*50)*(.42+.58*clamp(q*3.2)),rr=r+v*amp,x=Math.sin(a)*rr,y=Math.cos(a)*rr;i?c.lineTo(x,y):c.moveTo(x,y)}c.closePath()};

// Shapes stay flat and thin on purpose: one ink, no gradients, so they sit inside a photo instead of on top of it.
SHAPES.skyline={name:'Horizon bars',flat:true,draw(c,k){
  const {A,t,v,R,W,u}=k,s=spec(A,t),n=v.wide>.99?120:Math.round(110*v.wide)+10,w=W*v.wide,g=w/n,h=R*1.25*v.react,bw=Math.max(1.4*u,g*.34*v.thick);
  c.fillStyle=v.c1;for(let i=0;i<n;i++){const m=Math.abs(i-(n-1)/2)/(n/2),x=smp(s,m*56),X=-w/2+(i+.5)*g-bw/2,H=2*u+x*h;c.fillRect(X,-H,bw,H)}
  if(v.mirror){const gr=c.createLinearGradient(0,0,0,h*.75);gr.addColorStop(0,rgba(v.c1,.5));gr.addColorStop(1,rgba(v.c1,0));c.fillStyle=gr;
    for(let i=0;i<n;i++){const m=Math.abs(i-(n-1)/2)/(n/2),x=smp(s,m*56),H=2*u+x*h*.8;for(let y=0,q=0;y<H;y+=7*u,q++){const o=Math.sin(q*1.7+t*3+i*.6)*q*.28*u;c.fillRect(-w/2+(i+.5)*g-bw/2+o,y+3*u,bw,4.4*u)}}}
}};
SHAPES.ticks={name:'Dial',draw(c,k){
  const {A,t,v,R,u}=k,s=spec(A,t),n=200,r0=R*1.12;c.lineCap='butt';c.lineWidth=Math.max(1.2*u,TAU*R/n*.3*v.thick);c.strokeStyle=v.c1;c.beginPath();
  for(let i=0;i<n;i++){const a=(i+.5)/n*TAU,m=Math.abs(a/Math.PI-1),x=smp(s,Math.pow(1-m,.72)*56)*(.4+.6*clamp((1-m)*2.6)),r1=r0+R*(.03+x*.95*v.react),S=Math.sin(a),C=Math.cos(a);c.moveTo(S*r0,C*r0);c.lineTo(S*r1,C*r1)}c.stroke()
}};
SHAPES.blocks={name:'Blocks',flat:true,draw(c,k){
  const {A,t,v,R,W,u}=k,s=spec(A,t),w=W*v.wide,n=Math.max(8,Math.round(w/(46*u*v.size))),g=w/n,bw=g*(.5+.38*clamp(v.thick*.8)),sh=g*.3,gp=g*.13,L=26;
  for(let i=0;i<n;i++){const x=(smp(s,i/n*58)+smp(s,i/n*58+1))/2,q=Math.max(1,Math.round(x*L*v.react)),X=-w/2+i*g+(g-bw)/2;let pk=0;for(let d=0;d<14;d++)pk=Math.max(pk,Math.round(smp(spec(A,t-d*.045,tmp),i/n*58)*L*v.react)-Math.max(0,d-5));
    c.fillStyle=v.c1;for(let j=0;j<q;j++)c.fillRect(X,-(j+1)*(sh+gp),bw,sh);c.fillStyle=v.c2;c.fillRect(X,-(Math.max(pk,q)+1)*(sh+gp),bw,sh)}
}};
SHAPES.string={name:'Line',flat:true,draw(c,k){
  const {A,t,v,R,W,u}=k,w=W*v.wide,n=300,o=Math.round(t*A.sr);c.lineJoin='round';c.lineCap='round';c.beginPath();
  for(let i=0;i<=n;i++){let y=0;for(let q=-5;q<=5;q++)y+=A.mono[o+Math.round((i-n/2)*4+q*3)]||0;y/=11;const e=Math.sin(i/n*Math.PI);y=Math.tanh(y*2.8*v.react)*R*.9*e*e;const x=-w/2+i/n*w;i?c.lineTo(x,y):c.moveTo(x,y)}
  c.lineWidth=5*u*v.thick;c.strokeStyle=v.c1;c.stroke()
}};


/* ---------- photo library: anchors are fractions of the photo, so shapes stay glued to it in every video shape ---------- */
const PHOTOS={
 pier:{name:'Pier',by:'Unsplash (CC0)',fx:.5,fy:.45,a:[.5,.449,.13],line:1,c:['#2a2f45','#c77c86']},
 tower:{name:'Tower',by:'Viktor Forgacs',fx:.5,fy:.6,a:[.5,1,.16],fg:1,c:['#8fcfd3','#f0c4d4']},
 moon:{name:'Moon',by:'Tim McCartney',fx:.492,fy:.498,a:[.4919,.4977,.0943],c:['#04324a','#04324a']},
 ridge:{name:'Granite ridge',by:'Benjamin Voros',fx:.4,fy:.55,a:[.4,.72,.15],fg:1,c:['#b9b4b0','#4a3a30']},
 dune:{name:'Dune',by:'Jared Evans',fx:.5,fy:.6,a:[.5,.74,.14],fg:1,c:['#1b3f78','#c98f63']},
 lake:{name:'Mountain lake',by:'Sean Afnan',fx:.45,fy:.5,a:[.5,.52,.13],line:1,c:['#5b7d8c','#7a4a2e']},
 fern:{name:'Ferns',by:'elementary OS set, Unsplash',fx:.55,fy:.45,a:[.5,.5,.12],c:['#0d1a14','#1f4a2c']},

};
const place=(P,im,W,H,z,dx=0,dy=0)=>{const iw=im?im.width:3,ih=im?im.height:2,s=Math.max(W/iw,H/ih)*z,w=iw*s,h=ih*s,x=clamp(W/2-P.fx*w+dx,W-w,0),y=clamp(H/2-P.fy*h+dy,H-h,0);return {x,y,w,h}};

/* ---------- backgrounds ---------- */
const cover=(c,im,W,H,z)=>{const iw=im.videoWidth||im.naturalWidth||im.width,ih=im.videoHeight||im.naturalHeight||im.height;if(!iw)return;const s=Math.max(W/iw,H/ih)*z;c.drawImage(im,(W-iw*s)/2,(H-ih*s)/2,iw*s,ih*s)};
BGS.fade={name:'Fade',draw(c,k){const {W,H,v}=k,g=c.createLinearGradient(0,0,W*.3,H);g.addColorStop(0,v.b1);g.addColorStop(1,v.b2);c.fillStyle=g;c.fillRect(0,0,W,H)}};
BGS.image={name:'Image',media:'image'};BGS.photo={name:'Photo library',draw(c,k){const P=PHOTOS[k.v.photo]||PHOTOS.pier;BGS.fade.draw(c,{...k,v:{b1:P.c[0],b2:P.c[1]}})}};
BGS.flat={name:'One colour',draw(c,k){c.fillStyle=k.v.b1;c.fillRect(0,0,k.W,k.H)}};


/* ---------- particles ---------- */
const each=(v,n,f)=>{n=Math.round(n*v.pamt);for(let i=0;i<n;i++)f(i,hash(i),hash(i+.37),hash(i+.71),hash(i+.13))};
const dot=(c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
const soft={};const speck=(c,col,x,y,r,a)=>{let q=soft[col];if(!q){q=soft[col]=mk();q.width=q.height=64;const g=q.getContext('2d'),e=g.createRadialGradient(32,32,0,32,32,32);e.addColorStop(0,rgba(col,1));e.addColorStop(.35,rgba(col,.75));e.addColorStop(1,rgba(col,0));g.fillStyle=e;g.fillRect(0,0,64,64)}c.globalAlpha=a;c.drawImage(q,x-r,y-r,r*2,r*2);c.globalAlpha=1};
PARTS.none={name:'None',draw(){}};
PARTS.dust={name:'Dust',draw(c,k){const {W,H,v,u,cum}=k;each(v,150,(i,a,b,d,e)=>{const x=((a+cum*.012*(d-.3)*v.pspd)%1+1)%1*W,y=((b-cum*.03*(.3+d)*v.pspd)%1+1)%1*H;speck(c,v.pc,x,y,(1.6+Math.pow(d,6)*26+d*3)*u,(.15+.55*Math.abs(Math.sin(k.t*(.3+e*.5)+i)))*(1-Math.pow(d,6)*.75))})}};
PARTS.sparks={name:'Embers',draw(c,k){const {W,H,v,u,cum}=k,M=Math.hypot(W,H)*.6;each(v,170,(i,a,b,d)=>{const p=(b+cum*(.05+d*.13)*v.pspd)%1,g=a*TAU+Math.floor(b+cum*(.05+d*.13)*v.pspd)*2.4,r=k.R*.7+Math.pow(p,1.5)*M,x=k.cx+Math.cos(g)*r,y=k.cy+Math.sin(g)*r,l=(2+p*26)*u*(.4+d);
  c.strokeStyle=rgba(v.pc,clamp(p*5)*(1-p*.6));c.lineWidth=(.8+p*2.6)*u;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(g)*l,y+Math.sin(g)*l);c.stroke()})}};


/* ---------- frame ---------- */
class Renderer{
  // Two-ink print: the photo becomes dots of ink on paper. Bass swells the dots; results are cached per swell step.
  print(im,p,v,W,H,u,bass){
    const g=Math.max(3,11*u*v.dotsize),st=Math.round(clamp(bass)*6*v.bgreact),key=[W,H,v.b1,v.c1,v.c2,g,v.photo,v.bgm].join();
    if(this.pk!=key){this.pk=key;this.pc=new Map()}
    let o=this.pc.get(st);if(!o){o=mk();o.width=W;o.height=H;const c=o.getContext('2d');c.fillStyle=v.b1;c.fillRect(0,0,W,H);
      const sw=Math.ceil(W/g*1.5),shh=Math.ceil(H/g*1.5),q=mk();q.width=sw;q.height=shh;const x=q.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';const b=place({fx:p.fx||.5,fy:.5},im,W,H,1.02);
      const kx=sw/W,ky=shh/H,half=mk();half.width=sw*3;half.height=shh*3;half.getContext('2d').drawImage(im,b.x*kx*3,b.y*ky*3,b.w*kx*3,b.h*ky*3);x.drawImage(half,0,0,sw,shh);const d=x.getImageData(0,0,sw,shh).data;
      const hs=new Uint32Array(256);for(let i=0;i<d.length;i+=4)hs[(d[i]*77+d[i+1]*150+d[i+2]*29)>>8]++;let a=0,lo=0,hi=255;while(a<sw*shh*.03)a+=hs[lo++];a=0;while(a<sw*shh*.03)a+=hs[hi--];
      const L=(X,Y)=>{const i=(clamp(Y*ky|0,0,shh-1)*sw+clamp(X*kx|0,0,sw-1))*4;return clamp(((d[i]*77+d[i+1]*150+d[i+2]*29)/256-lo)/(hi-lo||1))};
      const ink=(col,ang,f,ox)=>{c.fillStyle=col;c.beginPath();const C=Math.cos(ang),S=Math.sin(ang),M=Math.ceil(Math.hypot(W,H)/2/g)+1;for(let j=-M;j<=M;j++)for(let i=-M;i<=M;i++){const X=W/2+(i*C-j*S)*g,Y=H/2+(i*S+j*C)*g;if(X<-g||Y<-g||X>W+g||Y>H+g)continue;const r=Math.sqrt(f(L(X,Y)))*g*.74*(1+st*.022);if(r>g*.08){c.moveTo(X+ox+r,Y);c.arc(X+ox,Y,r,0,TAU)}}c.fill()};
      c.globalCompositeOperation='multiply';ink(v.c2,.26,l=>clamp(1.05-l*1.15),2.5*u);ink(v.c1,.785,l=>clamp((.5-l)*1.7),0);this.pc.set(st,o)}
    this.c.drawImage(o,0,0)}

  constructor(canvas){this.cv=canvas;this.c=canvas.getContext('2d',{alpha:false});this.b=[mk(),mk(),mk()];this.fxc=mk();this.tint=mk();this.hits={}}
  buf(cv,w,h){w=Math.max(1,w|0);h=Math.max(1,h|0);if(cv.width!=w||cv.height!=h){cv.width=w;cv.height=h}const x=cv.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,w,h);return x}
  draw(S,A,t,media,opt={}){
    const c=this.c,W=this.cv.width,H=this.cv.height,u=Math.min(W,H)/1080,sc=sceneAt(S,t),v=sc.v,bass=at(A.bass,t),beat=at(A.beat,t),cum=at(A.cum,t);
    const P=v.bg=='photo'?PHOTOS[v.photo]:null,ph=P&&media&&media.get('p:'+v.photo),fg=P&&P.fg&&v.depth&&media&&media.get('f:'+v.photo);
    const z=1+(.012*beat+.012*bass)*v.bgreact+(v.drift?.03+.022*Math.sin(t*.07):0),dx=v.drift?Math.sin(t*.09)*W*.012:0,dy=v.drift?Math.cos(t*.06)*H*.008:0;
    const pl=P?place(P,ph,W,H,z,dx,dy):null,locked=!!(P&&v.lock);
    const R=locked&&(P.a[2]>.9||!SHAPES[v.shape]||!SHAPES[v.shape].flat)&&!P.fg?P.a[2]*pl.w*(P.a[2]>.9?1:v.size):u*250*v.size*(1+(bass*.08+beat*.03)*v.pulse);
    const cx=locked?(SHAPES[v.shape]&&SHAPES[v.shape].flat?W/2:pl.x+P.a[0]*pl.w):v.x*W,cy=locked?Math.min(pl.y+P.a[1]*pl.h,SHAPES[v.shape]&&SHAPES[v.shape].flat?H*1.02:1e9):v.y*H,base=v.b1;
    const k={A,t,v,W,H,u,R,cx,cy,bass,beat,cum,base,locked};this.at=[cx/W,cy/H];
    c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.fillStyle='#000';c.fillRect(0,0,W,H);
    c.save();
    if(v.shake){const q=beat*beat*v.shake*9*u,f=t*17;c.translate(Math.sin(f)*q,Math.cos(f*1.3)*q);const y=1+q*2.6/Math.min(W,H);c.translate(W/2,H/2);c.scale(y,y);c.translate(-W/2,-H/2)}
    const bg=BGS[v.bg]||BGS.fade,im=bg.media&&media&&media.get(v.bgm);
    c.imageSmoothingQuality='high';
    if(P&&ph){if(v.print)this.print(ph,pl,v,W,H,u,bass);else if(v.blur>0){const q=1/(1+v.blur*14),b=this.buf(this.b[0],W*q,H*q);b.drawImage(ph,pl.x*q,pl.y*q,pl.w*q,pl.h*q);const b2=this.buf(this.b[1],W*q/2,H*q/2);b2.imageSmoothingQuality='high';b2.drawImage(this.b[0],0,0,W*q/2,H*q/2);c.drawImage(this.b[1],0,0,W,H)}else c.drawImage(ph,pl.x,pl.y,pl.w,pl.h)}
    else if(bg.media){if(im){const iw=im.videoWidth||im.width,ih=im.videoHeight||im.height,q0=place({fx:.5,fy:.5},{width:iw,height:ih},W,H,z,dx,dy);
        if(v.print&&bg.media=='image')this.print(im,q0,v,W,H,u,bass);
        else if(v.blur>0){const q=1/(1+v.blur*14),b=this.buf(this.b[0],W*q,H*q);b.drawImage(im,q0.x*q,q0.y*q,q0.w*q,q0.h*q);const b2=this.buf(this.b[1],W*q/2,H*q/2);b2.drawImage(this.b[0],0,0,W*q/2,H*q/2);c.drawImage(this.b[1],0,0,W,H)}
        else c.drawImage(im,q0.x,q0.y,q0.w,q0.h)}
      else BGS.fade.draw(c,k)}
    else bg.draw(c,k);
    if(v.lift){c.globalCompositeOperation='soft-light';c.fillStyle=`rgba(255,255,255,${clamp(beat*v.lift*.5)})`;c.fillRect(-W,-H,W*3,H*3);c.globalCompositeOperation='source-over'}
    if(v.dim){c.fillStyle=`rgba(0,0,0,${v.dim})`;c.fillRect(-W,-H,W*3,H*3)}
    const l=this.buf(this.fxc,W,H),sh=SHAPES[v.shape];
    if(sh){l.save();l.translate(cx,cy);l.rotate(v.rot*Math.PI/180+(sh.flat||sh.arc?0:cum*v.spin*.25));sh.draw(l,k);l.restore()}
    if(v.glow){const g1=this.buf(this.b[0],W/4,H/4);g1.drawImage(this.fxc,0,0,W/4,H/4);const g2=this.buf(this.b[1],W/20,H/20);g2.imageSmoothingQuality='high';g2.drawImage(this.b[0],0,0,W/20,H/20);c.save();c.globalCompositeOperation='screen';c.globalAlpha=clamp(v.glow*.6);c.drawImage(this.b[1],0,0,W,H);c.restore()}
    c.save();c.globalCompositeOperation=v.blend||'source-over';c.drawImage(this.fxc,0,0);c.restore();
    if(v.art&&media&&media.get(v.artm)&&sh&&!sh.flat&&!sh.arc){const a=media.get(v.artm),r=R;c.save();c.translate(cx,cy);if(v.artspin)c.rotate(cum*v.artspin*.4);c.beginPath();c.arc(0,0,r,0,TAU);c.clip();const q=Math.max(2*r/a.width,2*r/a.height);c.drawImage(a,-a.width*q/2,-a.height*q/2,a.width*q,a.height*q);c.restore()}
    if(fg&&!v.print){c.drawImage(fg,pl.x,pl.y,pl.w,pl.h);if(v.dim){const f=this.buf(this.fxc,W,H);f.drawImage(fg,pl.x,pl.y,pl.w,pl.h);f.globalCompositeOperation='source-in';f.fillStyle=`rgba(0,0,0,${v.dim})`;f.fillRect(0,0,W,H);c.drawImage(this.fxc,0,0)}}
    if(v.part!='none'){const q=this.buf(this.fxc,W,H);(PARTS[v.part]||PARTS.none).draw(q,k);c.drawImage(this.fxc,0,0)}
    this.hits.shape=[cx-R*1.3,cy-R*1.3,R*2.6,R*2.6];
    c.restore();
    if(v.vig){const g=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.35,W/2,H/2,Math.hypot(W,H)*.56);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${v.vig})`);c.fillStyle=g;c.fillRect(0,0,W,H)}
    const ic=S.icon,ii=ic&&ic.m&&media&&media.get(ic.m);this.hits.icon=null;
    if(ii){const h=260*u*ic.size*(1+(bass*.05+beat*.05)*ic.pulse),q=ic.round?h/Math.min(ii.width,ii.height):h/Math.max(ii.width,ii.height),w=ii.width*q,g=ii.height*q,x=ic.x*W,y=ic.y*H;c.save();c.globalAlpha=ic.op;c.translate(x,y);if(ic.round){c.beginPath();c.arc(0,0,h/2,0,TAU);c.clip()}c.drawImage(ii,-w/2,-g/2,w,g);c.restore();this.hits.icon=[x-Math.min(w,ic.round?h:w)/2,y-Math.min(g,ic.round?h:g)/2,ic.round?h:w,ic.round?h:g]}
    this.text(S,t,W,H,u,beat);
    
    const T=S.trim[1]-S.trim[0],q=t-S.trim[0],f=Math.min(S.fadeIn?q/S.fadeIn:1,S.fadeOut?(T-q)/S.fadeOut:1);
    if(f<1){c.fillStyle=`rgba(0,0,0,${1-clamp(f)})`;c.fillRect(0,0,W,H)}
    if(opt.mark){c.font=`600 ${22*u}px Figtree, sans-serif`;c.textAlign='right';c.textBaseline='alphabetic';c.fillStyle='rgba(255,255,255,.62)';c.fillText('Made with VizMusic',W-26*u,H-24*u);c.textAlign='left'}
  }
  text(S,t,W,H,u,beat){
    const c=this.c,x=S.text,wt=f=>f=='Barlow Condensed'?600:f=='Instrument Serif'||f=='Anton'?400:700;this.hits.title=this.hits.lyric=null;
    const fam=f=>`"${f}", Figtree, sans-serif`;
    if(x.show&&(x.title||x.artist)){
      const al=x.align,px=x.x*W,py=x.y*H,fit=(s,w,f)=>{c.font=`${w} ${s}px ${fam(f)}`;return c};
      let s=72*x.size*u;fit(s,wt(x.font),x.font);let w=c.measureText(x.title).width,mx=al=='center'?2*Math.min(px,W-px)*.94:al=='left'?W-px-30*u:px-30*u;if(w>mx&&mx>0){s*=mx/w;fit(s,wt(x.font),x.font);w=mx}
      c.textAlign=al;c.textBaseline='alphabetic';c.fillStyle=x.color;c.fillText(x.title,px,py);
      const af=x.font=='Anton'?'Barlow Condensed':x.font;let s2=s*.46;fit(s2,wt(af),af);let w2=c.measureText(x.artist).width;if(w2>mx&&mx>0){s2*=mx/w2;fit(s2,wt(af),af);w2=mx}
      c.fillStyle=x.color2;c.fillText(x.artist,px,py+s2*1.35);
      w=Math.max(w,w2);this.hits.title=[al=='center'?px-w/2:al=='left'?px:px-w,py-s,w,s+s2*1.7]}
    const L=S.lyr,cue=S.lyrics.find(q=>t>=q.s&&t<q.e);
    if(cue&&cue.text){const a=clamp((t-cue.s)/.18),z=clamp((cue.e-t)/.18),o=Math.min(a,z);let s=64*L.size*u;c.save();c.font=`${wt(L.font)} ${s}px ${fam(L.font)}`;c.textAlign='center';c.textBaseline='middle';
      const lines=[];for(const part of cue.text.split('\n')){let ln='';for(const w of part.split(' ')){const n=ln?ln+' '+w:w;if(ln&&c.measureText(n).width>W*.86){lines.push(ln);ln=w}else ln=n}lines.push(ln)}
      const lh=s*1.2,y0=L.y*H-(lines.length-1)*lh/2;let mw=0;
      c.globalAlpha=o;c.translate(W/2,L.y*H);
      
      c.translate(-W/2,-L.y*H);
      lines.forEach((ln,i)=>{const w=c.measureText(ln).width;mw=Math.max(mw,w);const y=y0+i*lh;
        if(L.box){c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.roundRect(W/2-w/2-s*.3,y-lh/2,w+s*.6,lh,s*.16);c.fill()}
        else{c.lineJoin='round';c.lineWidth=s*.13;c.strokeStyle='rgba(0,0,0,.6)';c.strokeText(ln,W/2,y)}
        c.fillStyle=L.color;c.fillText(ln,W/2,y);
        
      });c.restore();this.hits.lyric=[W/2-mw/2,y0-lh/2,mw,lh*lines.length]}
  }
  
}
function sceneAt(S,t){let r=S.scenes[0];for(const s of S.scenes)if(t>=s.t-1e-4)r=s;return r}

/* ---------- looks ---------- */
const V={shape:'skyline',size:1,react:1,thick:1,wide:1,mirror:true,rot:0,spin:0,x:.5,y:.5,lock:true,pulse:1,c1:'#ffffff',c2:'#ffffff',c3:'#ffffff',blend:'source-over',bg:'photo',photo:'pier',depth:true,drift:true,bgm:null,b1:'#1c2436',b2:'#8a5a63',blur:0,dim:0,bgreact:1,lift:.5,print:false,dotsize:1,art:true,artm:null,artspin:0,part:'none',pc:'#ffffff',pamt:1,pspd:1,glow:0,shake:0,vig:.2,split:0,flash:0,scan:0,grain:0};
// tx = lettering that belongs to the look
const LOOKS=[
 {id:'pier',name:'Pier',v:{photo:'pier',shape:'skyline',wide:.72,c1:'#fff1e6',size:.78},tx:{font:'Instrument Serif',align:'center',x:.5,y:.17,size:1.15,color:'#fff4ea',color2:'#fff4ea'}},
 {id:'tower',name:'Tower',v:{photo:'tower',shape:'blocks',wide:1,c1:'#ffffff',c2:'#e2564a',vig:0,size:1.25,react:1.1},tx:{font:'Barlow Condensed',align:'left',x:.05,y:.17,size:1.35,color:'#1f3d46',color2:'#1f3d46'}},
 {id:'moon',name:'Moonrise',v:{photo:'moon',shape:'ticks',c1:'#f3dcb4',vig:.35,thick:.8},tx:{font:'Instrument Serif',align:'left',x:.05,y:.88,size:1.1,color:'#f3dcb4',color2:'#f3dcb4'}},
 {id:'print',name:'Two-ink print',v:{photo:'ridge',print:true,shape:'string',lock:false,y:.36,wide:1,thick:2.2,blend:'multiply',b1:'#f6d9d5',c1:'#1d3f8f',c2:'#f0604d',vig:0,lift:0,drift:false,react:.9},tx:{font:'Anton',align:'left',x:.05,y:.19,size:1.7,color:'#1d3f8f',color2:'#1d3f8f'}},
 
];
const newState=()=>({ratio:'16:9',trim:[0,1],fadeIn:0,fadeOut:1.5,text:{show:true,title:'',artist:'',...LOOKS[0].tx},lyr:{font:'Figtree',size:1,y:.76,color:'#ffffff',color2:'#ffd36e',box:false,anim:'fade'},lyrics:[],icon:{m:null,x:.5,y:.5,size:1,round:false,pulse:1,op:1},scenes:[{t:0,v:{...V,...LOOKS[0].v}}]});

/* ---------- built-in demo track (original, generated on the device) ---------- */
async function demoTrack(){
  const SR=48000,bpm=126,b=60/bpm,bars=14,dur=bars*4*b+1.2,o=new OfflineAudioContext(2,Math.ceil(dur*SR),SR);
  const comp=o.createDynamicsCompressor(),m=o.createGain();m.gain.value=.62;m.connect(comp).connect(o.destination);
  const pad=o.createGain(),fl=o.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(500,0);fl.frequency.exponentialRampToValueAtTime(6500,16*b);fl.frequency.setValueAtTime(7500,16*b);fl.connect(pad).connect(m);
  const hz=n=>440*Math.pow(2,(n-69)/12),drop=16*b,ch=[[57,60,64,71],[53,57,60,67],[60,64,67,74],[55,59,62,69]];
  const osc=(ty,f,t,d,g,to,de=0)=>{const x=o.createOscillator(),y=o.createGain();x.type=ty;x.frequency.value=f;x.detune.value=de;y.gain.setValueAtTime(0,t);y.gain.linearRampToValueAtTime(g,t+.008);y.gain.setValueAtTime(g,t+Math.max(.01,d-.05));y.gain.linearRampToValueAtTime(0,t+d);x.connect(y).connect(to);x.start(t);x.stop(t+d+.02)};
  const nb=o.createBuffer(1,SR,SR),nd=nb.getChannelData(0);for(let i=0;i<SR;i++)nd[i]=Math.random()*2-1;
  const noise=(t,d,g,hp)=>{const s=o.createBufferSource(),f=o.createBiquadFilter(),y=o.createGain();s.buffer=nb;f.type='highpass';f.frequency.value=hp;y.gain.setValueAtTime(g,t);y.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(f).connect(y).connect(m);s.start(t,Math.random()*.4,d)};
  const lead=[76,79,81,79,76,74,72,74, 72,76,79,76,74,72,69,72, 79,83,84,83,79,76,74,76, 74,79,81,79,74,71,74,76];
  pad.gain.setValueAtTime(.8,0);
  for(let bar=0;bar<bars;bar++){const t=bar*4*b,c=ch[bar%4],on=bar>=4&&bar<bars-1;
    for(const n of c)for(const d of[-9,0,9])osc('sawtooth',hz(n),t,4*b,.045,fl,d);
    if(bar==3)for(let i=0;i<16;i++)noise(t+i*b/4,.09,.05+i*.012,1800);
    for(let q=0;q<4;q++){const k=t+q*b;
      if(on||(bar>1&&bar<3)){const x=o.createOscillator(),y=o.createGain();x.frequency.setValueAtTime(170,k);x.frequency.exponentialRampToValueAtTime(46,k+.11);y.gain.setValueAtTime(on?1:.6,k);y.gain.exponentialRampToValueAtTime(.001,k+.32);x.connect(y).connect(m);x.start(k);x.stop(k+.34)}
      if(on){pad.gain.setValueAtTime(.22,k);pad.gain.linearRampToValueAtTime(1,k+b*.8);noise(k+b/2,.07,.2,7000);if(q%2)noise(k,.17,.36,1500);osc('sawtooth',hz(c[0]-24),k+b*.3,b*.65,.2,fl);osc('sine',hz(c[0]-24),k+b*.25,b*.7,.42,m)}}
    if(bar>=2&&bar<bars-1)for(let i=0;i<8;i++){const n=lead[(bar%4)*8+i];osc('square',hz(n),t+i*b/2,b*.42,on?.07:.035,m,4);osc('sawtooth',hz(n+12),t+i*b/2,b*.3,on?.045:.02,m,-6)}
  }
  noise(drop,1,.4,900);osc('triangle',hz(57),bars*4*b-4*b,4*b,.2,m);
  return o.startRendering();
}
window.VM={PHOTOS,BANDS,FPS,V,LOOKS,SHAPES,PARTS,BGS,Renderer,analyse,at,sceneAt,newState,demoTrack,clamp,cover};
})();

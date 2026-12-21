(function(){
'use strict';
let APP=false;
const SITE='https://haz33mn.is-a.dev/vizmusic/#app', PARTS_DL=['../downloads/VizMusic-Windows.zip.part00','../downloads/VizMusic-Windows.zip.part01'];
// The Windows zip is stored in two parts on the site and joined here, like the other downloads there.
const onSite=/(^|\.)haz33mn\.is-a\.dev$/.test(location.hostname)||location.hash=='#local';
async function getZip(b){b.disabled=true;try{const got=[];let n=0,total=0;const rs=await Promise.all(PARTS_DL.map(u=>fetch(u)));for(const r of rs){if(!r.ok)throw 0;total+=+r.headers.get('content-length')||0}
    for(const r of rs){const rd=r.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;got.push(value);n+=value.length;b.textContent='Downloading '+(total?Math.min(100,Math.floor(n/total*100))+'%':Math.round(n/1048576)+' MB')}}
    const a=el('a',{href:URL.createObjectURL(new Blob(got,{type:'application/zip'})),download:'VizMusic-Windows.zip'});document.body.append(a);a.click();a.remove();b.textContent='Downloaded'}
  catch(e){b.textContent='Download again';b.disabled=false;toast('The download stopped. Check your connection and try again.')}}
const WEB_LINES=8,$=i=>document.getElementById(i),clamp=VM.clamp;
const el=(tag,p={},...kids)=>{const e=document.createElement(tag);for(const k in p){if(k=='class')e.className=p[k];else if(k.startsWith('on'))e[k]=p[k];else if(k in e&&k!='list')e[k]=p[k];else e.setAttribute(k,p[k])}e.append(...kids.filter(x=>x!=null));return e};
const LOCK='<svg class="lk" viewBox="0 0 24 24" aria-label="App only"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
const lock=()=>{const s=el('span');s.innerHTML=LOCK;return s.firstChild};
const fmt=t=>{t=Math.max(0,t);return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')};
const fmt1=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');
const toast=m=>{const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),3600)};

/* catalogue shown in both versions; app-only entries carry no drawing code on the web */
const LOOKS=[['pier','Pier'],['tower','Tower'],['moon','Moonrise'],['print','Two-ink print'],['dome','Half Dome',1],['earth','Night side',1],['nebula','Hubble',1],['gate','Light gate',1]];
const SHAPES=[['skyline','Horizon bars'],['ticks','Dial'],['blocks','Blocks'],['string','Line'],['arc','Planet edge',1],['ring','Ring',1],['ridges','Ridges',1],['dots','Dot board',1]];
const BGS=[['photo','Photo library'],['image','Your image'],['fade','Two-colour fade'],['flat','One colour'],['video','Your video',1]];
const PHOTOS=[['pier','Pier'],['tower','Tower'],['moon','Moon'],['ridge','Granite ridge'],['dune','Dune'],['lake','Mountain lake'],['fern','Ferns'],['dome','Half Dome',1],['earth','Earth at night',1],['nebula','Bubble nebula',1],['gate','Light gate',1],['shore','Shore from above',1],['canyon','Canyon',1],['dahlia','Dahlia',1],['facade','Facade',1],['dish','Radio dish',1]];
const PARTS=[['none','None'],['dust','Dust'],['sparks','Embers'],['snow','Snow',1],['bokeh','Out-of-focus lights',1],['confetti','Confetti',1]];
const FONTS=['Instrument Serif','Barlow Condensed','Anton','Figtree','Unbounded','Caveat'];
const BLENDS=[['source-over','Normal'],['screen','Screen'],['overlay','Overlay'],['soft-light','Soft light'],['multiply','Multiply'],['difference','Difference']];

/* ---------- state ---------- */
let S=VM.newState(),A=null,audio=null,songBlob=null,songName='Demo track',isDemo=true,cur=0,playing=false,tab='looks',zoom=1,exporting=false;
const media=new Map(),mediaInfo=new Map(); // id -> drawable, id -> {blob,name,type}
const hist=[],fut=[];let snap='';
const KEY='vizmusic-v2';
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify({...S,icon:{...S.icon,m:null},scenes:S.scenes.map(s=>({t:s.t,v:{...s.v,bgm:null,artm:null}}))}))}catch(e){}};
const commit=()=>{const j=JSON.stringify(S);if(j===snap)return;hist.push(snap);if(hist.length>120)hist.shift();fut.length=0;snap=j;store();syncUndo()};
const syncUndo=()=>{$('undo').disabled=!hist.length;$('redo').disabled=!fut.length};
const restore=j=>{snap=j;S=JSON.parse(j);store();syncUndo();fitStage();timeline();panel();dirty=true};
$('undo').onclick=()=>{if(hist.length){fut.push(snap);restore(hist.pop())}};
$('redo').onclick=()=>{if(fut.length){hist.push(snap);restore(fut.pop())}};
const scene=()=>VM.sceneAt(S,cur), v=()=>scene().v;

/* ---------- audio ---------- */
let ac=null,src=null,gain=null,startAt=0,startPos=0;
const ctx=()=>ac||(ac=new AudioContext({sampleRate:48000}));
async function loadSong(blob,name){
  stop();busy('Reading '+name);
  try{const b=await ctx().decodeAudioData(await blob.arrayBuffer());songBlob=blob;await setAudio(b,name,false);
    if(!S.text.title){const m=name.replace(/\.[^.]+$/,'').split(' - ');S.text.artist=m.length>1?m.shift():'';S.text.title=m.join(' - ')}
    snap=JSON.stringify(S);hist.length=0;syncUndo();panel();store()}
  catch(e){busy('');toast('That file could not be read as audio. Try MP3, WAV, FLAC, OGG or M4A.')}
}
async function setAudio(b,name,demo){
  busy('Listening to the song');const a=await VM.analyse(b,p=>busy('Listening to the song: '+Math.round(p*100)+'%'));
  audio=b;A=a;songName=name;isDemo=demo;S.trim=[0,b.duration];S.scenes=S.scenes.filter(s=>s.t<b.duration);cur=0;
  if(!demo){S.lyrics=[];if(S.text.title=='Night Window'){S.text.title='';S.text.artist=''}}
  $('songname').textContent=demo?'Demo track, made for VizMusic':name;busy('');timeline();dirty=true}
const busy=m=>{$('busy').hidden=!m;$('busy').textContent=m};
function play(){if(!A||playing)return;ctx().resume();if(cur>=S.trim[1]-.05||cur<S.trim[0])cur=S.trim[0];
  src=ac.createBufferSource();gain=ac.createGain();src.buffer=audio;src.connect(gain).connect(ac.destination);
  const n=ac.currentTime,T=S.trim[1]-S.trim[0],q=cur-S.trim[0];
  if(S.fadeIn&&q<S.fadeIn){gain.gain.setValueAtTime(q/S.fadeIn,n);gain.gain.linearRampToValueAtTime(1,n+S.fadeIn-q)}
  if(S.fadeOut&&T-q>S.fadeOut){gain.gain.setValueAtTime(1,n+T-q-S.fadeOut);gain.gain.linearRampToValueAtTime(0,n+T-q)}
  src.start(0,cur);startAt=n;startPos=cur;playing=true;icon();vids(x=>x.play().catch(()=>{}))}
function stop(){if(!playing)return;cur=now();playing=false;try{src.stop()}catch(e){}src=null;icon();vids(x=>x.pause())}
const now=()=>playing?Math.max(startPos,startPos+ac.currentTime-startAt-(ac.outputLatency||0)):cur;
const seek=t=>{const p=playing;stop();cur=clamp(t,0,audio?audio.duration:0);const s=scene();if(p)play();vids(x=>{if(x.duration)x.currentTime=cur%x.duration});if(s!==lastScene){lastScene=s;panel();timeline()}dirty=true};
let lastScene=null;
const vids=f=>{for(const m of media.values())if(m instanceof HTMLVideoElement)f(m)};
const icon=()=>{$('playico').setAttribute('d',playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M7 4v16l13-8z');$('play').setAttribute('aria-label',playing?'Pause':'Play')};
$('play').onclick=()=>playing?stop():play();
$('tostart').onclick=()=>seek(S.trim[0]);
$('song').onchange=e=>{const f=e.target.files[0];if(f)loadSong(f,f.name);e.target.value=''};

/* ---------- media ---------- */
// library photos load when a scene needs them; the preview uses a smaller copy, export uses the full file
const full=new Map(),loading=new Map();
const loadImg=u=>new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=j;i.src=u});
const small=i=>{const k=Math.min(1,1600/i.width),c=el('canvas',{width:Math.round(i.width*k),height:Math.round(i.height*k)}),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,c.width,c.height);return c};
function needPhotos(){const w=[];for(const s of S.scenes){const id=s.v.photo,P=VM.PHOTOS[id];if(s.v.bg!='photo'||!P)continue;for(const [k,u] of [['p:'+id,`photos/${id}.jpg`],...(P.fg?[['f:'+id,`photos/${id}-fg.webp`]]:[])]){if(media.has(k))continue;if(!loading.has(k))loading.set(k,loadImg(u).then(i=>{full.set(k,i);media.set(k,small(i));dirty=true}).catch(()=>{loading.delete(k);toast('That photo could not be loaded. Check your connection.')}));w.push(loading.get(k))}}return Promise.all(w)}
let mid=0;
async function addMedia(blob,name,id){
  const type=blob.type.startsWith('video')?'video':'image',url=URL.createObjectURL(blob);id=id||'m'+Date.now()+(mid++);let d;
  if(type=='video'){d=el('video',{src:url,muted:true,loop:true,playsInline:true,preload:'auto'});await new Promise((r,j)=>{d.onloadeddata=r;d.onerror=()=>j(new Error('video'))});d.onseeked=()=>dirty=true;if(playing)d.play()}
  else{const im=new Image();im.src=url;await im.decode();const k=Math.min(1,3840/Math.max(im.naturalWidth,im.naturalHeight));d=el('canvas',{width:Math.round(im.naturalWidth*k),height:Math.round(im.naturalHeight*k)});d.getContext('2d').drawImage(im,0,0,d.width,d.height)}
  media.set(id,d);mediaInfo.set(id,{blob,name,type});return id}
const NOVID='That video could not be opened. Use MP4 (H.264) or WebM.';
const pickFile=(accept,use)=>{const i=el('input',{type:'file',accept});i.onchange=async()=>{const f=i.files[0];if(!f)return;busy('Opening '+f.name);try{use(await addMedia(f,f.name));commit();panel();dirty=true}catch(e){toast(f.type.startsWith('video')?NOVID:'That picture could not be opened. Use PNG, JPG, WebP or SVG.')}busy('')};i.click()};
const pickMedia=(key,accept,after)=>{const i=el('input',{type:'file',accept});i.onchange=async()=>{const f=i.files[0];if(!f)return;try{v()[key]=await addMedia(f,f.name);after&&after();commit();panel();dirty=true}catch(e){toast('That file could not be opened.')}};i.click()};

/* ---------- stage ---------- */
const cv=$('cv'),R=new VM.Renderer(cv);let dirty=true;
function fitStage(){const st=$('stage'),w=st.clientWidth,h=st.clientHeight,[a,b]=VMExport.dims(S.ratio,720),k=Math.min(w/a,h/b),cw=Math.floor(a*k),ch=Math.floor(b*k);
  cv.style.width=cw+'px';cv.style.height=ch+'px';const d=Math.min(devicePixelRatio||1,2,1280/Math.max(cw,ch,1));cv.width=Math.max(2,Math.round(cw*d));cv.height=Math.max(2,Math.round(ch*d));dirty=true}
new ResizeObserver(()=>{fitStage();drawWave();dirty=true}).observe($('stage'));
function loop(){requestAnimationFrame(loop);if(!A||exporting)return;
  if(playing){const t=now();if(t>=S.trim[1]){stop();cur=S.trim[0];if(lastScene!==scene()){lastScene=scene();panel();timeline()}dirty=true}else{cur=t;dirty=true;const s=scene();if(s!==lastScene){lastScene=s;markScene()}}}
  if(!dirty)return;dirty=false;needPhotos();R.draw(S,A,cur,media,{mark:!APP});
  $('time').textContent=fmt(cur-S.trim[0])+' / '+fmt(S.trim[1]-S.trim[0]);$('head').style.left=cur/audio.duration*100+'%';
  if(playing&&zoom>1){const tl=$('tl'),x=cur/audio.duration*$('tlin').clientWidth;if(x<tl.scrollLeft||x>tl.scrollLeft+tl.clientWidth-40)tl.scrollLeft=x-60}}
let drag=null;
cv.onpointerdown=e=>{if(!A)return;const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*cv.width,y=(e.clientY-r.top)/r.height*cv.height,p=14*cv.width/r.width,inb=b=>b&&x>b[0]-p&&x<b[0]+b[2]+p&&y>b[1]-p&&y<b[1]+b[3]+p;
  drag={k:inb(R.hits.lyric)?'lyric':inb(R.hits.title)?'title':inb(R.hits.icon)?'icon':'shape',x,y,o:JSON.parse(JSON.stringify({t:[S.text.x,S.text.y],i:[S.icon.x,S.icon.y],l:S.lyr.y,s:R.at||[v().x,v().y]}))};cv.setPointerCapture(e.pointerId)};
cv.onpointermove=e=>{if(!drag)return;const r=cv.getBoundingClientRect(),dx=((e.clientX-r.left)/r.width*cv.width-drag.x)/cv.width,dy=((e.clientY-r.top)/r.height*cv.height-drag.y)/cv.height,sn=q=>Math.abs(q-.5)<.018?.5:clamp(q,.02,.98);
  if(drag.k=='title'){S.text.x=sn(drag.o.t[0]+dx);S.text.y=sn(drag.o.t[1]+dy)}else if(drag.k=='icon'){S.icon.x=sn(drag.o.i[0]+dx);S.icon.y=sn(drag.o.i[1]+dy)}else if(drag.k=='lyric')S.lyr.y=sn(drag.o.l+dy);else if(Math.abs(dx)+Math.abs(dy)>.004||!v().lock){v().lock=false;v().x=sn(drag.o.s[0]+dx);v().y=sn(drag.o.s[1]+dy)}dirty=true};
cv.onpointerup=cv.onpointercancel=()=>{if(drag){drag=null;commit()}};

/* ---------- timeline ---------- */
function drawWave(){if(!A)return;const c=$('wave'),d=Math.min(devicePixelRatio||1,2),w=c.clientWidth,h=c.clientHeight;c.width=Math.min(8000,w*d);c.height=h*d;const x=c.getContext('2d'),n=Math.floor(c.width/(4*d)),P=A.peaks;let mx=.01;for(const p of P)if(p>mx)mx=p;x.fillStyle='#8fe3cf';
  for(let i=0;i<n;i++){let m=0;const a=Math.floor(i/n*P.length),z=Math.max(a+1,Math.floor((i+1)/n*P.length));for(let j=a;j<z;j++)m=Math.max(m,P[j]);const q=Math.max(2*d,m/mx*h*d*.86);x.fillRect(i*c.width/n,(h*d-q)/2,2.6*d,q)}}
const pc=t=>t/audio.duration*100+'%', tx=e=>{const r=$('tlin').getBoundingClientRect();return clamp((e.clientX-r.left)/r.width)*audio.duration};
const slide=(node,mv,end)=>{node.onpointerdown=e=>{e.stopPropagation();e.preventDefault();node.focus();node.setPointerCapture(e.pointerId);const t=tx(e),d=mv(t,e);node.onpointermove=q=>{d(tx(q)-t);dirty=true};node.onpointerup=node.onpointercancel=()=>{node.onpointermove=node.onpointerup=node.onpointercancel=null;commit();end&&end()}}};
function markTrim(){$('trima').style.left=pc(S.trim[0]);$('trimb').style.left=pc(S.trim[1]);$('cuta').style.width=pc(S.trim[0]);$('cutb').style.width=pc(audio.duration-S.trim[1])}
const setTrim=(i,t)=>{S.trim[i]=i?clamp(t,S.trim[0]+1,audio.duration):clamp(t,0,S.trim[1]-1);markTrim();dirty=true};
[['trima',0],['trimb',1]].forEach(([id,i])=>{slide($(id),()=>{stop();const o=S.trim[i];return d=>setTrim(i,o+d)});$(id).onkeydown=e=>{const d={ArrowLeft:-.1,ArrowRight:.1}[e.key];if(d){e.preventDefault();e.stopPropagation();setTrim(i,S.trim[i]+d*(e.shiftKey?10:1));commit()}}});
const markScene=()=>[...$('rscenes').children].forEach((c,i)=>c.classList.toggle('on',S.scenes[i]===scene()));
const shapeName=k=>(SHAPES.find(s=>s[0]==k)||['',''])[1];
function timeline(){if(!A)return;$('tlin').style.width=zoom*100+'%';drawWave();markTrim();lastScene=scene();
  $('rscenes').replaceChildren(...S.scenes.map((s,i)=>{const e=S.scenes[i+1]?S.scenes[i+1].t:audio.duration,b=el('button',{class:'clip',onclick:()=>seek(s.t)},(S.scenes.length>1?'Scene '+(i+1)+', ':'')+shapeName(s.v.shape));b.style.left=pc(s.t);b.style.width=pc(e-s.t);return b}));markScene();
  const ly=$('rlyrics');ly.replaceChildren(...S.lyrics.map(q=>{const b=el('button',{class:'clip'},q.text.replace(/\n/g,' ')||'…',el('i'));const put=()=>{b.style.left=pc(q.s);b.style.width=pc(q.e-q.s)};put();
    slide(b,(t,e)=>{const o=[q.s,q.e],rs=e.target.tagName=='I';return d=>{if(rs)q.e=clamp(o[1]+d,q.s+.3,audio.duration);else{d=clamp(d,-o[0],audio.duration-o[1]);q.s=o[0]+d;q.e=o[1]+d}put()}},()=>{S.lyrics.sort((a,b)=>a.s-b.s);if(tab=='lyrics')panel()});b.onclick=()=>{if(tab!='lyrics'){tab='lyrics';panel()}};return b}));
  if(!S.lyrics.length)ly.append(el('span',{class:'hint'},'Lyrics appear here'))}
$('tlin').onpointerdown=e=>{if(!A||e.target.closest('.clip,.trim'))return;const p=playing;stop();seek(tx(e));const mv=q=>seek(tx(q)),up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(p)play()};if(e.pointerType=='mouse')addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)};
$('zin').onclick=()=>{zoom=Math.min(12,zoom*1.6);timeline();dirty=true};$('zout').onclick=()=>{zoom=Math.max(1,zoom/1.6);timeline();dirty=true};
$('ratio').append(...['16:9','9:16','1:1','4:5'].map(r=>el('button',{'aria-pressed':String(r==S.ratio),onclick:()=>{S.ratio=r;ratios();fitStage();commit()}},r)));
const ratios=()=>[...$('ratio').children].forEach(b=>b.setAttribute('aria-pressed',String(b.textContent==S.ratio)));

/* ---------- settings panels ---------- */
const bind=(o,k,inp,ev='input',read=x=>x.value)=>{inp.addEventListener(ev,()=>{o()[k]=read(inp);dirty=true});inp.addEventListener('change',commit);return inp};
const uid=(k)=>'f-'+k;
const range=(o,k,label,min,max,step=.01,show=x=>Math.round(x*100)+'%')=>{const out=el('output',{},show(o()[k])),i=el('input',{type:'range',id:uid(k+label.length),min,max,step});i.value=o()[k];bind(o,k,i,'input',x=>+x.value);i.addEventListener('input',()=>out.textContent=show(+i.value));return el('div',{class:'f'},el('label',{htmlFor:i.id},label),out,i)};
const check=(o,k,label,after)=>{const i=el('input',{type:'checkbox',id:uid(k+label.length),checked:!!o()[k]});bind(o,k,i,'input',x=>x.checked);if(after)i.addEventListener('change',after);return el('div',{class:'f'},el('label',{htmlFor:i.id},label),i)};
const text=(o,k,label,ph='')=>{const i=el('input',{type:'text',id:uid(k+label.length),placeholder:ph});i.value=o()[k];bind(o,k,i);return el('div',{class:'f'},el('label',{htmlFor:i.id},label),i)};
const colors=(o,list)=>el('div',{class:'cols'},...list.map(([k,l])=>{const i=el('input',{type:'color'});i.value=o()[k];bind(o,k,i);return el('label',{},i,l)}));
const select=(o,k,label,list,after)=>{const i=el('select',{id:uid(k+label.length)},...list.map(([id,n,a])=>el('option',{value:id},n+(a&&!APP?' (app)':''))));i.value=o()[k];
  i.onchange=()=>{const it=list.find(x=>x[0]==i.value);if(it[2]&&!APP){i.value=o()[k];return getApp(it[1])}o()[k]=i.value;dirty=true;commit();after&&after()};return el('div',{class:'f'},el('label',{htmlFor:i.id},label),i)};
const locked=(label)=>el('button',{class:'locked',onclick:()=>getApp(label)},label,lock());
const appOnly=(label,f)=>APP?f():locked(label);
const tiles=(list,pre,cur,pick)=>el('div',{class:'tiles'},...list.map(([id,n,a])=>{const L=a&&!APP;return el('button',{class:'tile'+(L?' lock':''),'aria-pressed':String(cur()==id),onclick:()=>L?getApp(n):pick(id)},el('img',{src:`thumbs/${pre}${id}.jpg`,alt:'',loading:'lazy'}),el('span',{},n,L?lock():null))}));
const h=t=>el('h2',{},t), p=t=>el('p',{},t), btn=(t,f,c='btn wide')=>el('button',{class:c,onclick:f},t);


let lookId='';
const applyLook=(vals,tx)=>{const o=v(),mine=['image','video'].includes(o.bg)&&media.has(o.bgm)?{bg:o.bg,bgm:o.bgm,dim:o.dim,blur:o.blur}:{};Object.assign(o,VM.V,{artm:o.artm,bgm:o.bgm,art:o.art},vals,mine);if(tx&&S.scenes.length==1||scene()===S.scenes[0]&&tx)Object.assign(S.text,tx);commit();timeline();panel();dirty=true};
/* panels are plain data: each returns the controls for one tab */
const slot=(title,hint,id,pick,clear)=>{const d=id&&media.get(id),i=id&&mediaInfo.get(id),pv=el('canvas',{width:176,height:99});if(d){const w=d.videoWidth||d.width,g=d.videoHeight||d.height,k=Math.min(176/w,99/g);pv.getContext('2d').drawImage(d,(176-w*k)/2,(99-g*k)/2,w*k,g*k)}
  return el('div',{class:'slot'},el('h2',{},title),d?el('div',{class:'has'},pv,el('span',{},i.name)):p(hint),el('div',{class:'pair'+(d?'':' one')},btn(d?'Replace':'Upload',pick,d?'btn':'btn main'),d?btn('Remove',clear):null))};
const PANELS={
looks:['Looks',()=>[tiles(LOOKS,'',()=>lookId,id=>{lookId=id;{const l=VM.LOOKS.find(l=>l.id==id);applyLook(l.v,l.tx)}}),
  h('Your own looks'),
  ...(APP?[]:[locked('Save looks you make')]),el('p',{class:'note'},'Library photos: Tim McCartney, Viktor Forgacs, Benjamin Voros, Jared Evans, Sean Afnan and others on Unsplash'+(APP?', NASA and Pexels':'')+'.')]],
files:['My files',()=>{const o=v(),I=()=>S.icon,isV=o.bg=='video',ups=['image','video'].includes(o.bg),drop=()=>{Object.assign(v(),{bg:'photo',bgm:null});commit();panel();dirty=true};
  return [slot('Background picture','PNG, JPG or WebP. It fills the whole video.',o.bg=='image'?o.bgm:null,()=>pickFile('image/*',id=>Object.assign(v(),{bg:'image',bgm:id})),drop),
  APP?slot('Background video','MP4 or WebM. It loops for the length of the song, without its own sound.',isV?o.bgm:null,()=>pickFile('video/mp4,video/webm,.mp4,.webm,.mov',id=>Object.assign(v(),{bg:'video',bgm:id})),drop):el('div',{class:'slot'},h('Background video'),locked('Upload a looping video')),
  ups&&o.bgm?range(v,'dim','Darken background',0,.9):null,ups&&!isV&&o.bgm?range(v,'blur','Blur background',0,1):null,
  slot('Icon or logo','A PNG with a see-through background works best. Drag it in the preview to move it.',I().m,()=>pickFile('image/*',id=>{S.icon.m=id}),()=>{S.icon.m=null;commit();panel();dirty=true}),
  ...(I().m?[range(I,'size','Icon size',.2,4),range(I,'pulse','Pulse on bass',0,4),range(I,'op','Visibility',.1,1),check(I,'round','Crop to a circle'),
    btn('Put inside the shape',()=>{const at=R.at||[.5,.5];S.icon.x=at[0];S.icon.y=Math.min(.95,at[1]);commit();dirty=true})]:[])]}],
shape:['Shape',()=>[tiles(SHAPES,'s-',()=>v().shape,id=>{v().shape=id;commit();timeline();panel();dirty=true}),
  h('Ink'),colors(v,[['c1','Main'],['c2','Second']]),select(v,'blend','Blend with the picture',BLENDS),
  h('Movement'),range(v,'react','Reaction to music',0,2.5),range(v,'size','Size',.3,2.5),range(v,'thick','Thickness',.3,2.4),range(v,'wide','Width',.2,1),range(v,'pulse','Pulse on bass',0,3),range(v,'spin','Spin',-2,2,.05,x=>x.toFixed(1)),range(v,'rot','Angle',-180,180,1,x=>x+'°'),check(v,'mirror','Reflection under bars'),
  h('Position'),v().bg=='photo'?check(v,'lock','Attach to the photo'):null,(VM.PHOTOS[v().photo]||{}).fg&&v().bg=='photo'?check(v,'depth','Put it behind the foreground'):null,
  btn('Centre the shape',()=>{Object.assign(v(),{x:.5,y:.5,lock:false});commit();panel();dirty=true}),
  h('Middle picture'),p('For Dial and Ring. Use your cover art or logo.'),btn(v().artm?'Change picture':'Choose cover or logo',()=>pickMedia('artm','image/*',()=>v().art=true)),
  v().artm?btn('Remove picture',()=>{v().artm=null;commit();panel();dirty=true}):null,v().artm?range(v,'artspin','Picture spin',-2,2,.05,x=>x.toFixed(1)):null]],
back:['Backdrop',()=>[select(v,'bg','Type',BGS,()=>{const o=v();if(o.bg=='image')pickMedia('bgm','image/*');if(o.bg=='video')pickMedia('bgm','video/*');panel()}),
  ...(['image','video'].includes(v().bg)?[btn('Choose '+v().bg,()=>pickMedia('bgm',v().bg+'/*'))]:[]),
  v().bg=='photo'?tiles(PHOTOS,'ph-',()=>v().photo,id=>{v().photo=id;v().lock=true;commit();panel();dirty=true}):null,
  ...(['photo','image'].includes(v().bg)?[h('Print'),check(v,'print','Two-ink print',panel),v().print?range(v,'dotsize','Dot size',.6,3):null,v().print?colors(v,[['b1','Paper'],['c1','Dark ink'],['c2','Light ink']]):null,v().print?null:range(v,'blur','Blur',0,1)]:[h('Colours'),v().bg!='video'?colors(v,v().bg=='flat'?[['b1','Colour']]:[['b1','Top'],['b2','Bottom']]):null]),
  h('Camera'),check(v,'drift','Slow drift'),range(v,'bgreact','Push in on beat',0,5),range(v,'lift','Exposure on beat',0,2),range(v,'dim','Darken',0,.9),range(v,'vig','Dark edges',0,1)]],
parts:['Particles',()=>[select(v,'part','Type',PARTS,panel),colors(v,[['pc','Colour']]),range(v,'pamt','Amount',.1,3),range(v,'pspd','Speed',.1,3)]],
fx:['Effects',()=>[...[['grain','Film grain'],['split','Colour split'],['flash','Beat flash'],['scan','Scan lines']].map(([k,l])=>appOnly(l,()=>range(v,k,l,0,k=='split'?2:1))),range(v,'glow','Soft glow',0,1.5),range(v,'shake','Beat shake',0,2),
  h('Start and end'),range(()=>S,'fadeIn','Fade in',0,5,.1,x=>x.toFixed(1)+' s'),range(()=>S,'fadeOut','Fade out',0,8,.1,x=>x.toFixed(1)+' s'),
  h('Scenes'),p('Split the video so the drop can switch to a different look. Settings change only the scene under the playhead.'),
  ...(APP?[]:[locked('Split into scenes')])]],
text:['Text',()=>{const T=()=>S.text;return [check(T,'show','Show title'),text(T,'title','Song title','Song title'),text(T,'artist','Artist','Artist name'),
  select(T,'font','Font',[...FONTS,...userFonts].map(f=>[f,f]),()=>dirty=true),fontBtn(),
  colors(T,[['color','Title'],['color2','Artist']]),range(T,'size','Size',.4,2.5),
  select(T,'align','Line up',[['center','Centre'],['left','Left'],['right','Right']],()=>{T().x={center:.5,left:.05,right:.95}[T().align];dirty=true;commit()}),p('Drag the title in the preview to move it.')]}],
lyrics:['Lyrics',()=>{const L=()=>S.lyr,ta=el('textarea',{'aria-label':'Lyrics, one line each',placeholder:'One line of lyrics per row'});
  const add=(list)=>{const room=APP?1e9:WEB_LINES-S.lyrics.length;if(list.length>room){list=list.slice(0,Math.max(0,room));getApp('Unlimited lyric lines')}S.lyrics.push(...list);S.lyrics.sort((a,b)=>a.s-b.s);if(list.length&&!playing)cur=list[0].s+.25;commit();timeline();panel();dirty=true};
  return [ta,el('div',{class:'stack'},btn('Add from playhead',()=>{const ls=ta.value.split('\n').map(x=>x.trim()).filter(Boolean);if(!ls.length)return toast('Type at least one line first.');let t=cur;add(ls.map(text=>{const s=Math.min(t,audio.duration-.5);t+=2.5;return {s,e:Math.min(t,audio.duration),text}}))}),
    ...(APP?[]:[locked('Tap in time with the song'),locked('Import LRC or SRT file')])),
  APP?null:p(`${S.lyrics.length} of ${WEB_LINES} lines used in the web version.`),
  h('Style'),select(L,'font','Font',[...FONTS,...userFonts].map(f=>[f,f])),colors(L,APP?[['color','Text'],['color2','Sweep']]:[['color','Text']]),range(L,'size','Size',.4,2.5),check(L,'box','Box behind text'),
  select(L,'anim','Animation',[['fade','Fade'],['pop','Pop',1],['rise','Rise',1],['sweep','Karaoke sweep',1]]),
  S.lyrics.length?h('Lines'):null,
  ...S.lyrics.map((q,i)=>{const t=el('input',{class:'num',type:'text','aria-label':'Line '+(i+1)});t.value=q.text;t.oninput=()=>{q.text=t.value;dirty=true};t.onchange=()=>{commit();timeline()};
    const tm=(k,l)=>{const n=el('input',{class:'num',type:'number',step:.1,min:0});n.value=q[k].toFixed(1);n.onchange=()=>{const x=clamp(+n.value||0,0,audio.duration);q[k]=k=='s'?Math.min(x,q.e-.3):Math.max(x,q.s+.3);commit();timeline();panel();dirty=true};return el('label',{},l,n)};
    return el('div',{class:'cue'},t,el('button',{class:'btn ic','aria-label':'Delete line',onclick:()=>{S.lyrics.splice(i,1);commit();timeline();panel();dirty=true}},'×'),el('div',{class:'pair'},tm('s','From'),tm('e','To')))})]}]
};
const userFonts=[];
const fontBtn=()=>{return locked('Add your own font')};
function panel(){$('tabs').replaceChildren(...Object.entries(PANELS).map(([k,[n]])=>el('button',{role:'tab','aria-selected':String(k==tab),onclick:e=>{tab=k;panel();$('panel').scrollTop=0}},n)));
  const P=$('panel'),y=P.scrollTop;P.replaceChildren(...PANELS[tab][1]().filter(Boolean));P.scrollTop=y;ratios();const s=$('tabs').querySelector('[aria-selected=true]');if(s&&innerWidth<=900){const t=$('tabs');t.scrollLeft=s.offsetLeft-t.clientWidth/2+s.clientWidth/2}}



/* ---------- dialogs ---------- */
function dialog(title,...k){const d=$('dlg');d.replaceChildren(el('h2',{},title),...k.filter(Boolean));if(!d.open)d.showModal()}
function getApp(what){dialog('Unlock it in the app',p((what?what+' is part of the':'This is the')+' free VizMusic app for Windows. The app adds:'),
  el('ul',{},...['1080p, 1440p and 4K export at up to 60 frames a second, with no VizMusic mark','9 more photos up to 4K, 4 more looks and 4 more shapes','Snow, out-of-focus lights and confetti','Scenes, so the drop can switch to a different look','Your own background video, colour split, beat flash, scan lines and film grain','Unlimited lyrics, tap timing, LRC and SRT import, karaoke sweep','Your own fonts, saved looks and project files','All four video shapes exported in one go'].map(x=>el('li',{},x))),
  el('div',{class:'acts'},onSite?btn('Download for Windows, 161 MB',e=>getZip(e.currentTarget),'btn hot'):el('a',{class:'btn hot',href:SITE,target:'_blank',rel:'noopener'},'Get it on haz33mn.is-a.dev'),btn('Keep editing',()=>$('dlg').close(),'btn')))}
const radios=(name,title,list,def,type='radio')=>el('fieldset',{},el('legend',{},title),el('div',{class:'opts'},...list.map(([val,l,a])=>a&&!APP?el('button',{type:'button',onclick:()=>getApp(l+' export')},l,lock()):el('label',{},el('input',{type,name,value:val,checked:[].concat(def).includes(val)}),l))));
$('export').onclick=()=>{if(!A)return;stop();
  if(!VMExport.supported())return dialog('Export needs a newer browser',p('Open VizMusic in a recent version of Chrome or Edge, or use the Windows app, to turn this into a video.'),el('div',{class:'acts'},btn('Close',()=>$('dlg').close(),'btn')));
  const f=el('form',{},
    APP?radios('ratio','Video shapes',[['16:9','16:9'],['9:16','9:16'],['1:1','1:1'],['4:5','4:5']],S.ratio,'checkbox'):null,
    radios('q','Size',[['480','480p'],['720','720p'],['1080','1080p',1],['1440','1440p',1],['2160','4K',1]],APP?'1080':'720'),
    radios('fps','Frames a second',[['24','24'],['30','30'],['60','60',1]],APP?'60':'30'),
    el('p',{class:'note'},'The video is made on this device and your song is never uploaded. Length: '+fmt(S.trim[1]-S.trim[0])+(APP?'.':', with a small VizMusic mark.')),
    el('div',{class:'acts'},el('button',{class:'btn hot',type:'submit'},'Start export'),btn('Cancel',()=>$('dlg').close(),'btn')));
  f.querySelectorAll('.acts .btn')[1].type='button';
  f.onsubmit=e=>{e.preventDefault();const d=new FormData(f);let rs=APP?d.getAll('ratio'):[S.ratio];if(!rs.length)return toast('Pick at least one video shape.');render(rs,+d.get('q'),+d.get('fps'))};
  dialog('Export video',f)};
const fname=(r,q)=>((S.text.title||songName.replace(/\.[^.]+$/,'')).replace(/[^\p{L}\p{N} _-]/gu,'').trim()||'VizMusic')+' '+r.replace(':','x')+' '+q+'p.mp4';
async function render(ratios,quality,fps){
  let sinks=null;
  const pv=el('canvas',{id:'pv'}),b=el('b'),st=el('p',{role:'status'},'Starting'),ab=new AbortController();exporting=true;
  dialog('Making your video',pv,el('div',{class:'bar'},b),st,el('div',{class:'acts'},btn('Cancel export',()=>ab.abort(),'btn')));
  const files=[];vids(x=>x.pause());await needPhotos();const xm=new Map([...media,...full]);
  try{for(let i=0;i<ratios.length;i++){const t0=performance.now(),nm=fname(ratios[i],quality);let sink=null;
      
      const res=await VMExport.run({state:S,analysis:A,audio,media:xm,ratio:ratios[i],quality,fps,mark:!APP,sink,signal:ab.signal,
        onFrame:(q,c)=>{const k=640/Math.max(c.width,c.height);if(pv.width!=Math.round(c.width*k)){pv.width=Math.round(c.width*k);pv.height=Math.round(c.height*k)}pv.getContext('2d').drawImage(c,0,0,pv.width,pv.height);b.style.width=q*100+'%';
          const el2=(performance.now()-t0)/1000,left=el2/q*(1-q);st.textContent=(ratios.length>1?`Video ${i+1} of ${ratios.length}: `:'')+Math.floor(q*100)+'%'+(q>.03&&q<1?', about '+fmt(left)+' left':'')}});
      
      files.push({nm,...res})}
    exporting=false;dirty=true;window.__last=files;
    
    const F=files[0],note=el('p',{role:'status'},(F.blob.size/1048576).toFixed(1)+' MB MP4, '+F.width+' × '+F.height+'.'),vd=el('video',{src:URL.createObjectURL(F.blob),controls:true,playsInline:true});vd.id='pv';
    dialog('Your video is ready',vd,note,el('div',{class:'acts'},btn('Save video',()=>saveBlob(F.blob,F.nm,note),'btn hot'),btn('Close',()=>$('dlg').close(),'btn')))}
  catch(e){exporting=false;dirty=true;
    if(e.name=='AbortError'){$('dlg').close();toast('Export cancelled')}else{console.error(e);dialog('The export stopped',p(e.message||'Something went wrong while encoding. Try a smaller size.'),el('div',{class:'acts'},btn('Close',()=>$('dlg').close(),'btn')))}}
}
let dl=null;if(window.claude&&claude.use)claude.use('downloads').then(x=>dl=x).catch(()=>{});
async function saveBlob(blob,nm,note){
  if(dl){try{await dl.save({filename:nm,data:blob});note.textContent='Saved.'}catch(e){note.textContent={declined:'Not saved. Press Save video to try again.',too_large:'This video is too large for this app to save. Try 480p or a shorter trim.',host_unavailable:'This app cannot save files. Open VizMusic in a browser to save the video.'}[e.code]||'Saving did not work here. Open VizMusic in Chrome or Edge and try again.'}return}
  const a=el('a',{href:URL.createObjectURL(blob),download:nm});document.body.append(a);a.click();a.remove()}
$('dlg').addEventListener('cancel',e=>{if(exporting)e.preventDefault()});

/* ---------- shortcuts and drops ---------- */
addEventListener('keydown',e=>{const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&e.target.type!='range';if($('dlg').open||typing)return;const k=e.key.toLowerCase(),m=e.ctrlKey||e.metaKey;
  if(m&&k=='z'){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click()}else if(m&&k=='y'){e.preventDefault();$('redo').click()}
  else if(k==' '&&e.target.tagName!='BUTTON'){e.preventDefault();$('play').click()}
  else if((k=='arrowleft'||k=='arrowright')&&e.target==document.body&&A){seek(cur+(k=='arrowleft'?-1:1)*(e.shiftKey?5:1))}});
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drop')});addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drop')});
addEventListener('drop',async e=>{e.preventDefault();document.body.classList.remove('drop');const f=e.dataTransfer.files[0];if(!f)return;
  if(f.type.startsWith('audio')||/\.(mp3|wav|flac|ogg|m4a)$/i.test(f.name))return loadSong(f,f.name);
  if(f.type.startsWith('image')||(f.type.startsWith('video')&&APP)){try{const o=v();o.bgm=await addMedia(f,f.name);o.bg=f.type.split('/')[0];commit();panel();dirty=true}catch(x){toast('That file could not be opened.')}}else if(f.type.startsWith('video'))getApp('A video backdrop');else toast('Drop a song or an image here.')});

/* ---------- start ---------- */
(async()=>{
  try{const j=JSON.parse(localStorage.getItem(KEY));if(j&&j.scenes&&j.scenes.length){const d=VM.newState();S={...d,...j,text:{...d.text,...j.text},icon:{...d.icon,...j.icon,m:null},lyr:{...d.lyr,...j.lyr},lyrics:[],scenes:[{t:0,v:{...VM.V,...j.scenes[0].v}}]};if(['image','video'].includes(S.scenes[0].v.bg))S.scenes[0].v.bg='photo'}}catch(e){}
  if(!S.text.title){S.text.title='Night Window';S.text.artist='Demo track'}
  syncUndo();panel();fitStage();
  await Promise.all(FONTS.map(f=>document.fonts.load(`${/Serif|Anton/.test(f)?400:f[0]=='B'?600:700} 40px "${f}"`,'Aáčž').catch(()=>{})));
  const T=await VM.demoTrack();if(!audio)await setAudio(T,'Demo track',true);cur=9.2;await needPhotos();snap=JSON.stringify(S);loop();dirty=true;window.__ready=true;
})();
if(!APP){const b=btn('Get the app',()=>getApp(),'btn');b.id='getapp';$('projbtns').append(b);if(location.hash=='#app')getApp()}
window.__vm={needPhotos,get S(){return S},get A(){return A},seek,panel,media};
})();

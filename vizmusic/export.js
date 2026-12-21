// Offline export: renders every frame and encodes with WebCodecs, so nothing is uploaded and no frames are dropped.
(function(){
'use strict';
const SIZES={'16:9':[16,9],'9:16':[9,16],'1:1':[1,1],'4:5':[4,5]};
const dims=(ratio,q)=>{const [a,b]=SIZES[ratio],k=q/Math.min(a,b);return [Math.round(a*k/2)*2,Math.round(b*k/2)*2]};
const supported=()=>'VideoEncoder' in window&&'AudioEncoder' in window;
const breathe=()=>new Promise(r=>{const m=new MessageChannel();m.port1.onmessage=()=>{m.port1.close();r()};m.port2.postMessage(0)}); // not throttled in background tabs
async function pickVideo(width,height,framerate,bitrate){
  const list=[['avc','avc1.640034'],['avc','avc1.640033'],['avc','avc1.64002a'],['avc','avc1.640028'],['avc','avc1.4d0028'],['avc','avc1.42002a'],['avc','avc1.42001f'],['vp9','vp09.00.51.08'],['av1','av01.0.12M.08']];
  for(const hw of ['prefer-hardware','no-preference'])for(const [m,codec] of list){if(hw[0]=='p'&&m!='avc')continue;
    const cfg={codec,width,height,framerate,bitrate,hardwareAcceleration:hw,latencyMode:'quality'};if(m=='avc')cfg.avc={format:'avc'};
    try{if((await VideoEncoder.isConfigSupported(cfg)).supported)return [m,cfg]}catch(e){}}
  throw new Error('This browser cannot encode video at that size. Try a smaller size, or use a recent Chrome or Edge.');
}
async function pickAudio(sampleRate){
  for(const [m,codec] of [['aac','mp4a.40.2'],['opus','opus']]){const cfg={codec,sampleRate,numberOfChannels:2,bitrate:codec=='opus'?192000:192000};
    try{if((await AudioEncoder.isConfigSupported(cfg)).supported)return [m,cfg]}catch(e){}}
  throw new Error('This browser cannot encode sound. Use a recent Chrome or Edge.');
}
// opts: state, analysis, audio(AudioBuffer), media, ratio, quality, fps, mark, sink?, onFrame, signal
async function run(o){
  const [W,H]=dims(o.ratio,o.quality),fps=o.fps,S=structuredClone(o.state);S.ratio=o.ratio;
  const [t0,t1]=S.trim,total=Math.max(1,Math.round((t1-t0)*fps)),buf=o.audio,sr=buf.sampleRate;
  const [vm,vc]=await pickVideo(W,H,fps,Math.round(W*H*fps*(o.rate||.16)));
  const [am,ac]=await pickAudio(sr);
  let writes=[],failed=null;const fail=e=>{failed=failed||e};
  const target=o.sink?new Mp4Muxer.StreamTarget({onData:(d,p)=>{writes.push(o.sink.write(d.slice(),p).catch(fail))},chunked:true,chunkSize:4<<20}):new Mp4Muxer.ArrayBufferTarget();
  const mux=new Mp4Muxer.Muxer({target,video:{codec:vm,width:W,height:H,frameRate:fps},audio:{codec:am,numberOfChannels:2,sampleRate:sr},fastStart:o.sink?false:'in-memory',firstTimestampBehavior:'offset'});
  const ve=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:fail}),ae=new AudioEncoder({output:(c,m)=>mux.addAudioChunk(c,m),error:fail});
  ve.configure(vc);ae.configure(ac);
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const r=new VM.Renderer(cv);
  const L=buf.getChannelData(0),Rr=buf.numberOfChannels>1?buf.getChannelData(1):L,a0=Math.round(t0*sr),aN=Math.round((total/fps)*sr);let ap=0;const step=4800;
  const audioTo=n=>{while(ap<Math.min(n,aN)){const k=Math.min(step,aN-ap),d=new Float32Array(k*2);
    for(let i=0;i<k;i++){const q=(ap+i)/sr,g=Math.min(1,S.fadeIn?q/S.fadeIn:1,S.fadeOut?(aN/sr-q)/S.fadeOut:1);d[i]=(L[a0+ap+i]||0)*g;d[k+i]=(Rr[a0+ap+i]||0)*g}
    const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:k,numberOfChannels:2,timestamp:Math.round(ap/sr*1e6),data:d});ae.encode(ad);ad.close();ap+=k}};
  let last=performance.now();
  try{
    for(let i=0;i<total;i++){
      if(o.signal&&o.signal.aborted)throw new DOMException('Cancelled','AbortError');if(failed)throw failed;
      const t=t0+i/fps;
      
      r.draw(S,o.analysis,t,o.media,{mark:o.mark});
      const f=new VideoFrame(cv,{timestamp:Math.round(i/fps*1e6),duration:Math.round(1e6/fps)});ve.encode(f,{keyFrame:i%(fps*2)==0});f.close();
      if(i%fps==0)audioTo((i/fps+1)*sr);
      while(ve.encodeQueueSize>5&&!failed)await breathe();
      if(performance.now()-last>60){o.onFrame&&o.onFrame((i+1)/total,cv);await breathe();last=performance.now()}
      if(writes.length>12){await Promise.all(writes);writes=[]}
    }
    audioTo(aN);await ve.flush();await ae.flush();if(failed)throw failed;
    mux.finalize();await Promise.all(writes);if(failed)throw failed;
    o.onFrame&&o.onFrame(1,cv);
    return {width:W,height:H,video:vm,audio:am,blob:o.sink?null:new Blob([target.buffer],{type:'video/mp4'})};
  }finally{try{ve.close()}catch(e){}try{ae.close()}catch(e){}}
}
window.VMExport={run,dims,supported};
})();

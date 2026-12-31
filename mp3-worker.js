'use strict';
// LAME is distributed unmodified as a separate LGPL library. See vendor/LAME-LICENSE.txt.
importScripts('./vendor/lame.min.js');
function wavInfo(buffer){
 const v=new DataView(buffer),tag=p=>String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3));
 if(v.byteLength<44||tag(0)!=='RIFF'||tag(8)!=='WAVE')throw Error('Invalid WAV');
 let fmt=null,data=null;
 for(let p=12;p+8<=v.byteLength;){
  const id=tag(p),size=v.getUint32(p+4,true),start=p+8;
  if(size>v.byteLength-start)throw Error('Truncated WAV');
  if(id==='fmt '&&size>=16){
   let format=v.getUint16(start,true);
   if(format===65534&&size>=40)format=v.getUint16(start+24,true);
   fmt={format,channels:v.getUint16(start+2,true),rate:v.getUint32(start+4,true),align:v.getUint16(start+12,true),bits:v.getUint16(start+14,true)};
  }else if(id==='data'&&!data)data={start,size};
  p=start+size+(size&1);
 }
 if(!fmt||!data||!data.size)throw Error('Missing audio');
 const {format,channels,rate,align,bits}=fmt;
 if((channels!==1&&channels!==2)||![8000,11025,12000,16000,22050,24000,32000,44100,48000].includes(rate))throw Error('Unsupported WAV channels or sample rate');
 if(!((format===1&&[8,16,24,32].includes(bits))||(format===3&&bits===32))||align!==channels*bits/8||data.size%align)throw Error('Unsupported PCM format');
 return {v,...fmt,...data,frames:data.size/align};
}
function encodeMp3(buffer,onProgress){
 const a=wavInfo(buffer),{v,format,channels,rate,align,bits,start,frames}=a;
 const encoder=new lamejs.Mp3Encoder(channels,rate,channels===1?(rate<16000?32:64):(rate<16000?48:96)),parts=[];
 const block=1152,left=new Int16Array(block),right=channels===2?new Int16Array(block):null,bytes=bits/8;
 function sample(p){
  if(format===3){const n=v.getFloat32(p,true);return Number.isFinite(n)?Math.max(-32768,Math.min(32767,Math.round(n*32768))):0}
  if(bits===8)return(v.getUint8(p)-128)*256;
  if(bits===16)return v.getInt16(p,true);
  if(bits===24)return((v.getUint8(p)|(v.getUint8(p+1)<<8)|(v.getInt8(p+2)<<16))>>8);
  return v.getInt32(p,true)>>16;
 }
 let last=-1;
 for(let i=0;i<frames;i+=block){
  const count=Math.min(block,frames-i);
  for(let j=0;j<count;j++){const p=start+(i+j)*align;left[j]=sample(p);if(right)right[j]=sample(p+bytes)}
  const chunk=right?encoder.encodeBuffer(left.subarray(0,count),right.subarray(0,count)):encoder.encodeBuffer(left.subarray(0,count));
  if(chunk.length)parts.push(new Uint8Array(chunk));
  const percent=Math.min(99,Math.floor((i+count)*100/frames));
  if(percent>=last+5){last=percent;onProgress(percent)}
 }
 const tail=encoder.flush();if(tail.length)parts.push(new Uint8Array(tail));
 if(!parts.length)throw Error('Empty MP3');
 return parts;
}
self.onmessage=async({data})=>{
 try{
  const buffer=await data.wav.arrayBuffer();
  const parts=encodeMp3(buffer,percent=>self.postMessage({type:'progress',percent}));
  const blob=new Blob(parts,{type:'audio/mpeg'});
  self.postMessage({type:'done',blob});
 }catch(_){self.postMessage({type:'error'})}
};

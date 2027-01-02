'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const responses=[],requests=[];
class Reader{
  readAsDataURL(blob){this.result='data:'+blob.type+';base64,AAAA';queueMicrotask(()=>this.onload())}
}
const ctx={window:{},Blob,FileReader:Reader,AbortController,setTimeout,clearTimeout,atob,console,fetch:async(url,opts)=>{
  requests.push({url,body:JSON.parse(opts.body)});
  const next=responses.shift();assert.notEqual(next,undefined,'Unexpected API request');
  return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:next}]}}]})}
}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../gemini.js'),'utf8'),ctx);
const api=ctx.window.PodcastGemini;
const input='1\n00:00:00,000 --> 00:00:02,000\nأهلاً\n\n2\n00:00:03,500 --> 00:00:05,000\nكيف الحال؟';
const translated='1\n00:00:00,000 --> 00:00:02,000\nHello\n\n2\n00:00:03,500 --> 00:00:05,000\nHow are you?';
const state={source:'معلومة '.repeat(1300),title:'اختبار',format:'duo',genre:'podcast',intent:'source',length:'long',delivery:'natural',tone:'gulf'};
(async()=>{
  const cues=api.parseSrt(input,5);
  assert.equal(cues.length,2);
  assert.equal(cues[1].start,3500);
  assert.equal(api.formatCaptions(cues,'srt').trim(),input);
  assert.match(api.formatCaptions(cues,'vtt'),/^WEBVTT\n\n00:00:00\.000 --> 00:00:02\.000/);
  assert.throws(()=>api.parseSrt(input.replace('00:00:03,500','00:00:01,500')),/توقيت/);
  assert.throws(()=>api.parseSrt(input,2),/توقيت/);
  assert.throws(()=>api.parseSrt('not a caption'),/غير صالح/);
  assert.equal(api.mediaMime({type:'video/mp4'}),'video/mp4');
  assert.equal(api.mediaMime({type:'audio/mp4'}),'audio/m4a');
  assert.equal(api.mediaMime({type:'',name:'video.mp4'}),'video/mp4');
  responses.push(input);
  const speech=await api.transcribe(new Blob(['data'],{type:'video/mp4'}),'fake',undefined,{mode:'timed',duration:5});
  assert.equal(speech.text,'أهلاً\nكيف الحال؟');
  assert.equal(speech.captions.trim(),input);
  assert.equal(requests.at(-1).body.contents[0].parts[1].inlineData.mimeType,'video/mp4');
  responses.push('المتحدث 1: مرحبًا');
  const plain=await api.transcribe(new Blob(['audio'],{type:'audio/mpeg'}),'fake');
  assert.equal(plain.text,'المتحدث 1: مرحبًا');assert.equal(plain.captions,'');
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/ميّز المتحدثين/);
  responses.push(translated);
  assert.equal((await api.translateText(input,'en','fake',undefined,{captions:true})).trim(),translated);
  responses.push(translated.replace('00:00:03,500','00:00:03,000'));
  await assert.rejects(()=>api.translateText(input,'en','fake',undefined,{captions:true}),/غيّر النموذج توقيت/);
  responses.push('Bonjour');
  assert.equal(await api.translateText('مرحبًا','fr','fake'), 'Bonjour');
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/ترجمة سياقية طبيعية/);
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/راجع الصياغة والنحو والإملاء/);
  const pre=requests.length;
  await assert.rejects(()=>api.translateText('x'.repeat(18001),'en','fake'),/18 ألف/);
  assert.equal(requests.length,pre);
  const duo='المقدّم 1: هل تشرح؟\nالمقدّم 2: نعم.\nهذا تابع لكلام الثاني.\nالمقدّم 1: شكرًا.';
  responses.push(duo);assert.equal(await api.writeEpisode(state,'fake'),duo);
  assert.deepEqual(Array.from(api.parseTurns(duo),x=>x.speaker),[1,2,1]);
  assert.match(api.parseTurns(duo)[1].text,/تابع/);
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/احفظ نسبة كل تجربة/);
  assert.equal(requests.at(-1).body.generationConfig.maxOutputTokens,6500);
  responses.push('نص غير منسوب.\nالمقدّم 2: خطأ.');
  await assert.rejects(()=>api.writeEpisode(state,'fake'),/لم ينتج النموذج حوارًا/);
  responses.push(duo);
  await api.writeEpisode({...state,genre:'documentary'},'fake');
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/لا حوارًا بينهما/);
  responses.push(duo);
  await api.writeEpisode({...state,source:'فكرة واحدة',intent:'creative'},'fake');
  assert.match(requests.at(-1).body.contents[0].parts[0].text,/1000–1650/);
  assert.equal(responses.length,0);
  console.log('PASS: caption parsing/validation, VTT, audio/video MIME, transcription, translation/timestamp preservation, podcast role handling, documentation and creative length; '+requests.length+' mocked requests and zero real network calls.');
})().catch(err=>{console.error(err);process.exitCode=1});

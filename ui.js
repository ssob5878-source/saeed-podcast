'use strict';
(()=>{
const $=id=>document.getElementById(id), $$=s=>Array.from(document.querySelectorAll(s)), KEY='saeed-podcast-studio-v16', LIB='saeed-podcast-library-v16';
const MAX=600000, blank=()=>({id:'',source:'',title:'',format:'solo',length:'medium',tone:'gulf',genre:'podcast',intent:'source',delivery:'natural',draft:'',captionText:'',captionEnabled:false,captionDuration:null,translation:'',translationLang:'en',translationKind:'text',translationBase:'',translationMode:'text',translationReviewed:null});
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
let state={...blank(),...read(KEY,{})}, library=read(LIB,[]);if(!Array.isArray(library))library=[];
let screen='home', timer, storageWarned=false, fileEpoch=0, busy=false;
let cloudKey='',cloudTask=null,sourceBlob=null,sourceUrl='',sourceRecorder=null,sourceStream=null,sourcePending=false,sourceTimer=0,aiAudio=null,aiAudioUrl='',aiAudioScript='',aiAudioTitle='';
function put(key,val){try{localStorage.setItem(key,JSON.stringify(val));return true}catch{if(!storageWarned){toast('تعذر الحفظ المحلي. يمكنك تنزيل نص الحلقة بدلًا منه.');storageWarned=true}return false}}
function persist(){clearTimeout(timer);put(KEY,state)}
function changed(){clearTimeout(timer);timer=setTimeout(persist,250)}
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),3500)}
function status(id,msg,type=''){const el=$(id);el.textContent=msg;el.className='status '+type;el.hidden=!msg}
function words(s){return (s.trim().match(/\S+/g)||[]).length}
function fmt(n){return new Intl.NumberFormat('ar').format(n)}
function safeTitle(){return (state.title.trim()||'حلقة جديدة').slice(0,120)}
function sourceCount(){$('source-count').textContent=fmt(words(state.source))+' كلمة · '+fmt(state.source.length)+' حرف';refreshTextTools()}
function editorCount(){let n=words(state.draft.replace(/^\s*المقد[ّ]?م\s*[12١٢]\s*[:：]/gmu,''));$('word-count').textContent=fmt(n)+' كلمة · '+fmt(state.draft.length)+' حرف';$('draft-limit').hidden=state.draft.length<=12000;$('duration-count').textContent=(n?fmt(Math.max(1,Math.round(n/125))):'0')+' دقيقة تقريبًا'}
function sync(){ $('source-text').value=state.source;$('episode-title').value=state.title;$('draft-title').value=state.title;$('draft').value=state.draft;for(const key of ['format','length','tone','genre','intent','delivery']){for(const input of $$('input[name="'+key+'"]'))input.checked=input.value===state[key]}sourceCount();editorCount();syncGenre();hydrateTextTools();$('resume').hidden=!(state.source.trim()||state.draft.trim());}
const genreNames={podcast:'بودكاست',story:'حكاية',poem:'إلقاء شعري',shila:'شيلة إلقائية',documentary:'وثائقي',lecture:'محاضرة',news:'تقرير صوتي',ad:'تعليق صوتي',debate:'وجهات نظر'};
function genreName(genre){return genreNames[genre]||genreNames.podcast}
function syncGenre(){
 const isPodcast=state.genre==='podcast';
 $('generate').textContent=isPodcast?'إنشاء مسودة محلية بدون إنترنت':'استخدام النص الأصلي دون تأليف';
 $('local-mode-hint').textContent=isPodcast?'الصياغة المحلية تنظّم جمل المصدر فقط: لا تضيف مقدمات أو خواتيم ولا تغيّر لهجته.':'التحويل الإبداعي يحتاج Gemini. يمكنك أيضًا نقل النص الأصلي كما هو دون إنترنت.';
 const creative=$$('input[name="intent"]').find(x=>x.value==='creative');const documentary=state.genre==='documentary',news=state.genre==='news';creative.disabled=news||!!cloudTask;
 const creativeLabel=creative.closest('label');creativeLabel.querySelector('b').textContent=documentary?'صياغة وثائقية إبداعية':'تأليف إبداعي';creativeLabel.querySelector('small').textContent=documentary?'أسلوب مشوّق دون اختلاق معلومات':'أضف أفكارًا أصلية';
 const soloLabel=document.querySelector('input[name=format][value=solo]').closest('label'),duoLabel=document.querySelector('input[name=format][value=duo]').closest('label');soloLabel.querySelector('b').textContent=documentary?'راوٍ واحد':'مقدّم واحد';duoLabel.querySelector('b').textContent=documentary?'راويان':'حوار ثنائي';duoLabel.querySelector('small').textContent=documentary?'تناوب في السرد الوثائقي':'تعاقب المقدّمين';
 if(news&&state.intent==='creative'){state.intent='source';$$('input[name="intent"]').forEach(x=>x.checked=x.value==='source')}const warn=$('genre-warning');const nonEdu=['poem','ad','story','debate','shila'].includes(state.genre);if(warn){warn.hidden=!nonEdu;if(nonEdu)warn.textContent='تنبيه قبل التوليد: «'+genreName(state.genre)+'» محتوى إنشائي/ترفيهي وليس تعليميًا. في وضع «من المصدر» يلتزم التوليد بنصك دون إضافات، أما التأليف الإبداعي فقد يضيف صياغات من عند النموذج. الإنتاج الصوتي إلقاء كلامي فقط — بلا غناء أو موسيقى.'}
}
function renderList(target,items,canDelete){const root=$(target);root.replaceChildren();if(!items.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='لا توجد حلقات محفوظة بعد.';root.append(empty);return}for(const episode of items){const el=document.createElement('div');el.className='episode';const info=document.createElement('div'),title=document.createElement('b'),meta=document.createElement('small');title.textContent=episode.title||'حلقة بدون عنوان';meta.textContent=genreName(episode.genre)+' · '+fmt(words(episode.draft||''))+' كلمة · '+new Date(episode.updated).toLocaleDateString('ar');info.append(title,meta);const actions=document.createElement('div');actions.className='episode-actions';let open=document.createElement('button');open.textContent='فتح';open.addEventListener('click',()=>{if(recording()||sourceRecording()||cloudTask){toast('أوقف التسجيل أو المعالجة أولًا.');return}if(state.id!==episode.id&&state.draft&&state.draft!==library.find(x=>x.id===state.id)?.draft&&!confirm('توجد مسودة حالية غير محفوظة في المكتبة. فتح الحلقة المحفوظة؟'))return;state={...blank(),...episode};sync();persist();go('editor')});actions.append(open);if(canDelete){const del=document.createElement('button');del.className='delete';del.textContent='حذف';del.addEventListener('click',()=>{if(!confirm('حذف هذه الحلقة من المكتبة؟'))return;const next=library.filter(x=>x.id!==episode.id);if(put(LIB,next)){library=next;if(state.id===episode.id){state.id='';persist()}renderLists();toast('حُذفت الحلقة من المكتبة.')}});actions.append(del)}el.append(info,actions);root.append(el)}}
function renderLists(){const sorted=[...library].sort((a,b)=>b.updated-a.updated);renderList('recent',sorted.slice(0,3),false);renderList('library-list',sorted,true);if(screen==='library')renderAudioLibrary()}
function validScreen(name){if(!['home','source','setup','editor','studio','library'].includes(name))return 'home';if((name==='editor'||name==='studio')&&!state.draft.trim())return state.source.trim()?'setup':'source';if(name==='setup'&&!state.source.trim())return 'source';return name}
function show(name){name=validScreen(name);if(screen==='studio'&&name!=='studio'){stopSpeech();$('ai-audio-player').pause();$('record-audio').pause()}if(screen==='source'&&name!=='source'){$('source-audio-player').pause();$('source-video-player').pause()}if(name!=='studio')$('audio-ready').hidden=true;if(screen==='editor'&&name!=='editor')$('snippet-player').pause();if(screen==='library'&&name!=='library')stopArchivePlayer();screen=name;$$('.screen').forEach(el=>el.hidden=el.id!==name);$$('.bottom-nav button').forEach(b=>{const active=b.dataset.go===name||(b.dataset.go==='source'&&['setup','editor','studio'].includes(name));b.classList.toggle('selected',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});if(name==='home'||name==='library'){renderLists();$('resume').hidden=!(state.source.trim()||state.draft.trim())}if(name==='studio'){prepareStudio();refreshAiAudio()}if(name==='setup')$('episode-title').value=state.title;window.scrollTo({top:0,behavior:'instant'})}
function go(name,replace=false){if(name!==screen&&(cloudTask||sourceRecording())){toast('أوقف التسجيل أو انتظر انتهاء المعالجة أولًا.');return}if(screen==='studio'&&name!=='studio'&&recording()){toast('أوقف التسجيل قبل مغادرة الاستوديو.');return}name=validScreen(name);persist();if(location.hash!=='#'+name){history[replace?'replaceState':'pushState'](null,'','#'+name)}show(name)}
window.addEventListener('popstate',()=>{if(cloudTask||sourceRecording()){history.pushState(null,'','#'+screen);toast('أوقف التسجيل أو المعالجة أولًا.');return}if(recording()&&screen==='studio'&&location.hash!=='#studio'){history.pushState(null,'','#studio');toast('أوقف التسجيل قبل مغادرة الاستوديو.');return}show(location.hash.slice(1))});
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.go)));
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();go('home')});
function scrollToInput(target,expectedScreen){requestAnimationFrame(()=>{if(screen!==expectedScreen)return;const el=document.querySelector(target);if(!el)return;el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})})}
function startProject(genre='podcast',scroll=false){
 if(recording()||sourceRecording()||cloudTask){toast('أوقف التسجيل أو المعالجة أولًا.');return}
 if((state.source.trim()||state.draft.trim()||sourceBlob)&&!confirm('بدء مشروع جديد؟ تأكد من حفظ المسودة الحالية في المكتبة.'))return;
 fileEpoch++;busy=false;clearSourceAudio();state=blank();state.genre=genre;state.format=genre==='debate'?'duo':'solo';
 if(genre==='story'||genre==='documentary')state.delivery='cinematic';
 if(genre==='news'||genre==='lecture')state.delivery='formal';
 $('file').value='';status('file-status','');status('source-error','');sync();go('source');if(scroll)scrollToInput('#source .panel','source');return true
}
$$('[data-action="new"]').forEach(b=>b.addEventListener('click',()=>startProject()));
$$('[data-genre]').forEach(b=>b.addEventListener('click',()=>startProject(b.dataset.genre,true)));
$('open-transcription').addEventListener('click',()=>{go('source');scrollToInput('#source .source-audio','source')});
$('resume').addEventListener('click',()=>go(state.draft.trim()?'editor':'source'));
$('source-text').addEventListener('input',e=>{state.source=e.target.value;sourceCount();status('source-error','');changed()});
$('episode-title').addEventListener('input',e=>{state.title=e.target.value;changed()});
$('draft-title').addEventListener('input',e=>{state.title=e.target.value;changed()});
$('draft').addEventListener('input',e=>{state.draft=e.target.value;editorCount();changed()});
$$('input[type=radio]').forEach(e=>e.addEventListener('change',()=>{if(e.checked){state[e.name]=e.value;if(e.name==='genre'){if(e.value==='debate')state.format='duo';else if(['poem','shila','news','ad','lecture','documentary'].includes(e.value))state.format='solo';$$('input[name=format]').forEach(x=>x.checked=x.value===state.format);if(e.value==='documentary'){state.delivery='cinematic';$$('input[name=delivery]').forEach(x=>x.checked=x.value===state.delivery)}syncGenre();if(e.value==='documentary')scrollToInput('#setup fieldset:has(input[name=intent])','setup')}changed()}}));
$('source-next').addEventListener('click',()=>{if(cloudTask||sourceRecording()){toast('انتظر انتهاء معالجة التسجيل.');return}if(busy){status('source-error','انتظر انتهاء قراءة الملف.','error');return}if(!state.source.trim()){status('source-error','أضف نصًا أولًا.','error');return}go('setup')});
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function filename(s){return s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').trim().slice(0,100)||'podcast'}
function splitSentences(source){return source.replace(/\r/g,'').replace(/^\s*#{1,6}\s*/gm,'').replace(/^\s*[-*•]\s+/gm,'').split(/\n+|(?<=[.!؟?؛])\s+/u).map(x=>x.trim()).filter(Boolean)}
function draftFromSource(){const source=state.source.trim();if(state.format==='duo'&&/^\s*المقد[ّ]?م\s*[12١٢]\s*[:：]/mu.test(source)&&gemini?.parseTurns(source).some(t=>t.speaker===2))return source;const chunks=splitSentences(source), limit={short:5,medium:12,long:24}[state.length]||12;let picked=chunks;if(chunks.length>limit){const freq=new Map();for(const w of source.toLowerCase().match(/[\p{L}]{4,}/gu)||[])freq.set(w,(freq.get(w)||0)+1);const scored=chunks.map((t,i)=>({t,i,score:(t.toLowerCase().match(/[\p{L}]{4,}/gu)||[]).reduce((a,w)=>a+Math.min(10,freq.get(w)||0),0)/Math.sqrt(Math.max(1,words(t)))}));const chosen=new Set([0]);scored.sort((a,b)=>b.score-a.score).forEach(x=>{if(chosen.size<limit)chosen.add(x.i)});picked=chunks.filter((_,i)=>chosen.has(i))}const speaker=(s,n)=>state.format==='duo'?'المقدّم '+n+': '+s:s;return picked.map((t,i)=>speaker(t,i%2+1)).join('\n\n')}
$('generate').addEventListener('click',()=>{if(cloudTask)return;if(!state.source.trim()){go('source');return}if(!state.title.trim()){state.title=splitSentences(state.source)[0]?.slice(0,72)||'حلقة جديدة'}if(state.draft.trim()&&!confirm('ستُستبدل المسودة الحالية. هل تتابع؟'))return;if(state.genre==='documentary'&&state.format==='duo'&&!gemini?.parseTurns(state.source).some(t=>t.speaker===2)){const parts=state.source.trim().split(/(?<=[.!؟?؛])\s+|\n+/u).filter(Boolean);if(parts.length<2){status('ai-draft-status','أضف فقرتين أو جملتين على الأقل للتناوب بين الراويين، أو اختر راوٍ واحد.','error');return}const middle=Math.ceil(parts.length/2);state.draft='المقدّم 1: '+parts.slice(0,middle).join('\n')+'\n\nالمقدّم 2: '+parts.slice(middle).join('\n')}else state.draft=state.genre==='podcast'?draftFromSource():state.source.trim();if(state.genre!=='podcast'){state.format=/^المقد[ّ]?م\s*[2٢]\s*:/mu.test(state.draft)?'duo':'solo'}sync();go('editor')});
$('save').addEventListener('click',()=>{if(!state.draft.trim()){status('edit-status','لا يوجد نص للحفظ.','error');return}const id=state.id||globalThis.crypto?.randomUUID?.()||Date.now().toString(36), item={...state,id,title:safeTitle(),updated:Date.now()};const next=[item,...library.filter(x=>x.id!==id)];if(put(LIB,next)){library=next;state.id=id;state.title=item.title;persist();renderLists();status('edit-status','تم حفظ الحلقة في المكتبة المحلية.','ok')}else status('edit-status','تعذر الحفظ. نزّل النص لحمايته.','error')});
$('download-text').addEventListener('click',()=>{if(!state.draft.trim()){status('edit-status','أضف نصًا قبل التنزيل.','error');return}download(new Blob(['\ufeff'+safeTitle()+'\n\n'+state.draft],{type:'text/plain;charset=utf-8'}),filename(safeTitle())+'.txt');status('edit-status','تم تجهيز ملف النص.','ok')});
$('studio-next').addEventListener('click',()=>{if(!state.draft.trim()){status('edit-status','أضف نصًا قبل الانتقال.','error');return}go('studio')});
let pdfModule;
async function pdfText(file){pdfModule??=import('./vendor/pdf.min.mjs');let p;try{p=await pdfModule}catch(e){pdfModule=null;throw new Error('تعذر تحميل قارئ PDF المحلي. اتصل بالإنترنت مرة واحدة ثم أعد المحاولة.')}p.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;const doc=await p.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,disableFontFace:true}).promise;try{const out=[];for(let i=1;i<=Math.min(doc.numPages,250);i++){const page=await doc.getPage(i),tc=await page.getTextContent();out.push(tc.items.map(x=>x.str!==undefined?x.str+(x.hasEOL?'\n':' '):'').join('').trim());if(out.join('\n').length>MAX)break}return out.join('\n\n')}finally{await doc.destroy()}}
async function pptxText(file){const buf=await file.arrayBuffer(),v=new DataView(buf),u=new Uint8Array(buf),len=u.length;let eoc=-1;for(let i=len-22;i>=Math.max(0,len-65557);i--){if(v.getUint32(i,true)===0x06054b50){eoc=i;break}}if(eoc<0)throw new Error('ملف PowerPoint غير صالح.');const count=v.getUint16(eoc+10,true);let pos=v.getUint32(eoc+16,true);const slides=[];const decoder=new TextDecoder();for(let i=0;i<count;i++){if(pos+46>len||v.getUint32(pos,true)!==0x02014b50)throw new Error('تعذر قراءة بنية الملف.');const method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),size=v.getUint32(pos+24,true),n=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),offset=v.getUint32(pos+42,true);const name=decoder.decode(u.subarray(pos+46,pos+46+n));const match=name.match(/^ppt\/slides\/slide(\d+)\.xml$/);if(match)slides.push({method,compressed,size,offset,number:+match[1]});pos+=46+n+extra+comment}let output=[];for(const s of slides.sort((a,b)=>a.number-b.number).slice(0,250)){if(s.size>5000000||s.offset+30>len||v.getUint32(s.offset,true)!==0x04034b50)throw new Error('ملف الشرائح غير مدعوم.');const begin=s.offset+30+v.getUint16(s.offset+26,true)+v.getUint16(s.offset+28,true);if(begin+s.compressed>len)throw new Error('ملف الشرائح تالف.');let bytes=u.subarray(begin,begin+s.compressed);if(s.method===8){if(!('DecompressionStream'in window))throw new Error('متصفحك لا يدعم قراءة PowerPoint محليًا. حدّثه.');const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const parts=[];let total=0;try{for(;;){const{done,value}=await reader.read();if(done)break;total+=value.length;if(total>5000000)throw new Error('شريحة كبيرة أكثر من الحد المدعوم.');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}bytes=new Uint8Array(await new Blob(parts).arrayBuffer())}else if(s.method!==0)throw new Error('طريقة ضغط غير مدعومة.');const doc=new DOMParser().parseFromString(decoder.decode(bytes),'application/xml');const text=Array.from(doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','t')).map(x=>x.textContent).join('\n');if(text.trim())output.push(text);if(output.join('\n').length>MAX)break}return output.join('\n\n')}
$('file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const epoch=++fileEpoch;busy=true;status('file-status','جارٍ استخراج نص '+file.name+'…');try{if(file.size>30*1024*1024)throw new Error('الحد الأقصى للملف 30 ميجابايت.');const ext=file.name.split('.').pop().toLowerCase();let text;if(['txt','md'].includes(ext))text=await file.text();else if(ext==='pdf')text=await pdfText(file);else if(ext==='pptx')text=await pptxText(file);else throw new Error('اختر ملف TXT أو MD أو PDF نصي أو PPTX.');if(epoch!==fileEpoch)return;if(!text.trim())throw new Error('لم يُعثر على نص قابل للاستخراج. الصور والملفات الممسوحة غير مدعومة.');state.source=text.slice(0,MAX);$('source-text').value=state.source;sourceCount();persist();status('file-status','تم استخراج '+fmt(words(state.source))+' كلمة من '+file.name+(text.length>MAX?' (تم الاقتصار على الحد المدعوم).':'.'),'ok')}catch(err){if(epoch===fileEpoch)status('file-status',err.message||'تعذر قراءة الملف.','error')}finally{if(epoch===fileEpoch){busy=false;e.target.value=''}}});
const synth=window.speechSynthesis;let voices=[],queue=[],line=0,token=0,playing=false,paused=false,utterance;
function voiceOptions(){if(!synth)return;voices=synth.getVoices().filter(v=>/^ar(?:[-_]|$)/i.test(v.lang)&&v.localService);for(const id of ['voice1','voice2']){const select=$(id),old=select.value;select.replaceChildren();if(!voices.length){const o=document.createElement('option');o.textContent='لا يوجد صوت عربي محلي';o.value='';select.append(o)}voices.forEach(v=>{const o=document.createElement('option');o.value=v.voiceURI;o.textContent=v.name+' ('+v.lang+')';select.append(o)});if(voices.some(v=>v.voiceURI===old))select.value=old;else if(id==='voice2'&&voices.length>1)select.selectedIndex=1;select.disabled=!voices.length}}
function refreshVoices(){voiceOptions();status('voice-status',voices.length?'تم العثور على '+fmt(voices.length)+' صوت عربي محلي.':'لا يوجد صوت عربي محلي متاح. أضف اللغة العربية في إعدادات تحويل النص إلى كلام بجهازك، ثم حدّث القائمة.',voices.length?'ok':'');$('refresh-voices').hidden=!synth;controls()}
function parseQueue(text){const result=[];let speaker=1;for(const para of text.split(/\n+/)){const m=para.match(/^\s*المقدّ?م\s*([12١٢])\s*[:：]\s*/);if(m)speaker=/[2٢]/.test(m[1])?2:1;let rest=(m?para.slice(m[0].length):para).trim();while(rest.length>200){let n=rest.lastIndexOf(' ',200);if(n<70)n=200;result.push({speaker,text:rest.slice(0,n).trim()});rest=rest.slice(n).trim()}if(rest)result.push({speaker,text:rest})}return result}
function controls(){const disabled=!voices.length||!queue.length||recording();$('play').disabled=disabled;$('prev-line').disabled=disabled||line===0;$('next-line').disabled=disabled||line>=queue.length-1;$('stop').disabled=!playing&&!paused;$('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'إيقاف مؤقت':'تشغيل');$('playing-wave').classList.toggle('playing',playing);$('play-state').textContent=playing?'يقرأ الآن':paused?'متوقف مؤقتًا':'متوقف';$('play-count').textContent=queue.length?fmt(line+1)+' / '+fmt(queue.length):'0 / 0';$('play-progress').style.width=(queue.length?((line+(playing?0:1))/queue.length)*100:0)+'%'}
function displayLine(){$('current-line').textContent=queue[line]?.text||'لا يوجد نص للقراءة.';controls()}
function stopSpeech(reset=false){token++;playing=paused=false;utterance=null;if(synth)synth.cancel();if(reset)line=0;displayLine()}
function speak(){if(!voices.length||!queue.length||recording())return;const part=queue[line];if(!part)return;const v=voices.find(x=>x.voiceURI===$(part.speaker===2?'voice2':'voice1').value)||voices[0];if(!v)return;const my=++token;const u=new SpeechSynthesisUtterance(part.text);utterance=u;u.voice=v;u.lang=v.lang;u.rate=Number($('rate').value);playing=true;paused=false;displayLine();u.onend=()=>{if(my!==token)return;if(line+1<queue.length){line++;speak()}else{playing=paused=false;utterance=null;displayLine();$('play-state').textContent='انتهت القراءة'}};u.onerror=e=>{if(my!==token)return;playing=paused=false;utterance=null;displayLine();status('voice-status','تعذرت القراءة من محرك الجهاز. جرّب صوتًا آخر أو أعد تشغيل قائمة الأصوات.','error')};try{synth.speak(u)}catch{stopSpeech();status('voice-status','تعذر تشغيل محرك القراءة.','error')}}
function prepareStudio(){stopSpeech(true);queue=parseQueue(state.draft);line=0;$('studio-title').textContent=safeTitle();$('voice2-wrap').hidden=state.format!=='duo'&&!queue.some(q=>q.speaker===2);$('record-script').textContent=state.draft;refreshVoices();displayLine();if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){$('record').disabled=true;status('record-status','التسجيل غير متاح في هذا المتصفح.')}controls()}
$('refresh-voices').addEventListener('click',refreshVoices);if(synth)synth.addEventListener('voiceschanged',refreshVoices);
$('play').addEventListener('click',()=>{if(playing){synth.pause();playing=false;paused=true;controls()}else if(paused){synth.resume();playing=true;paused=false;controls()}else{if(line===queue.length-1&&$('play-state').textContent==='انتهت القراءة')line=0;speak()}});
$('stop').addEventListener('click',()=>stopSpeech(true));
function skip(amount){const was=playing;stopSpeech();line=Math.max(0,Math.min(queue.length-1,line+amount));displayLine();if(was)speak()}
$('prev-line').addEventListener('click',()=>skip(-1));$('next-line').addEventListener('click',()=>skip(1));$('rate').addEventListener('input',()=>{$('rate-value').textContent=Number($('rate').value).toFixed(1)+'×';if(playing||paused){stopSpeech();toast('تم تغيير السرعة؛ اضغط تشغيل للمتابعة.')}});
for(const id of ['voice1','voice2'])$(id).addEventListener('change',()=>{if(playing||paused)stopSpeech()});
let recorder=null,stream=null,chunks=[],recordBlob=null,recordUrl='',recordPending=false,recordTimer,recordStart;
function recording(){return recordPending||recorder?.state==='recording'}
$('record').addEventListener('click',async()=>{if(recording()||cloudTask)return;if(recordBlob&&!confirm('استبدال التسجيل الحالي؟ نزّله أولًا إذا كنت تحتاج إليه.'))return;recordPending=true;$('record').disabled=true;status('record-status','جارٍ طلب إذن الميكروفون…');try{stopSpeech();stream=await navigator.mediaDevices.getUserMedia({audio:true});let mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported(x));recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>{clearInterval(recordTimer);stream?.getTracks().forEach(t=>t.stop());stream=null;const nextBlob=new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type||'audio/webm'});if(nextBlob.size){recordBlob=nextBlob;if(recordUrl)URL.revokeObjectURL(recordUrl);recordUrl=URL.createObjectURL(recordBlob);$('record-audio').src=recordUrl;$('record-audio').hidden=false;$('record-download').hidden=false;$('record-to-source').hidden=false;status('record-status','التسجيل جاهز. استمع إليه أو نزّله.','ok')}else status('record-status','لم يتم تسجيل صوت. أعد المحاولة.','error');recordPending=false;$('record').disabled=false;$('record-stop').disabled=true;document.querySelector('.rec-dot').classList.remove('active');controls()};recorder.onerror=()=>{status('record-status','حدث خطأ في التسجيل.','error');if(recorder.state==='recording')recorder.stop()};recorder.start(1000);recordPending=false;recordStart=Date.now();$('record-stop').disabled=false;document.querySelector('.rec-dot').classList.add('active');recordTimer=setInterval(()=>{const s=Math.floor((Date.now()-recordStart)/1000);status('record-status','جارٍ التسجيل · '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0'));if(s>=1800&&recorder.state==='recording')recorder.stop()},1000);status('record-status','بدأ التسجيل.');controls()}catch(err){stream?.getTracks().forEach(t=>t.stop());stream=null;recordPending=false;$('record').disabled=false;status('record-status','تعذر استخدام الميكروفون. تأكد من السماح له من إعدادات المتصفح.','error');controls()}});
$('record-stop').addEventListener('click',()=>{if(recorder?.state==='recording'){recordPending=true;recorder.stop();$('record-stop').disabled=true;status('record-status','جارٍ تجهيز التسجيل…')}});
$('record-download').addEventListener('click',()=>{if(!recordBlob)return;const type=recordBlob.type;const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':type.includes('wav')?'wav':'webm';download(recordBlob,filename(safeTitle())+'-recording.'+ext)});
window.addEventListener('beforeunload',e=>{persist();if(recording()||sourceRecording()||cloudTask||recordBlob||aiAudio||sourceBlob){e.preventDefault();e.returnValue=''}});
// Gemini is optional; the key stays in memory unless the user explicitly opts in to remembering it.
const gemini=window.PodcastGemini, cloudDialog=$('cloud-dialog');
const GEMINI_KEY_STORAGE='saeed-podcast-gemini-remember-v1';
let previousCloudFocus=null,rememberedKey=false;
function validCloudKey(key){return typeof key==='string'&&key.length>=20&&!/\s/.test(key)}
function restoreLocalGemini(){try{const data=JSON.parse(localStorage.getItem(GEMINI_KEY_STORAGE)||'null');if(data&&validCloudKey(data.key)&&data.free===true&&data.privacy===true){cloudKey=data.key;rememberedKey=true}}catch(_){}}
function showCloud(){if(cloudTask){toast('انتظر انتهاء الطلب أو ألغِه.');return}previousCloudFocus=document.activeElement;$('gemini-key').value='';$('free-confirm').checked=!!cloudKey;$('privacy-confirm').checked=!!cloudKey;$('remember-key').checked=cloudKey?rememberedKey:false;$('disconnect-cloud').hidden=!cloudKey;status('cloud-status',cloudKey?(rememberedKey?'المفتاح محفوظ على هذا المتصفح.':'المفتاح محفوظ لهذه الجلسة فقط.')+' اترك الحقل فارغًا للإبقاء عليه.':'');if(!cloudDialog.open)cloudDialog.showModal()}
function closeCloud(){if(cloudDialog.open)cloudDialog.close();$('gemini-key').value='';if(previousCloudFocus?.focus)previousCloudFocus.focus()}
function setCloudLabel(){$('cloud-label').textContent=cloudKey?'Gemini جاهز':'ربط Gemini';$('open-cloud').classList.toggle('connected',!!cloudKey)}
$('open-cloud').addEventListener('click',showCloud);$('close-cloud').addEventListener('click',closeCloud);
cloudDialog.addEventListener('close',()=>{$('gemini-key').value='';$('free-confirm').checked=false;$('privacy-confirm').checked=false});
$('connect-cloud').addEventListener('click',()=>{
 const key=$('gemini-key').value.trim().replace(/^["']+|["']+$/g,'').trim()||cloudKey;
 if(!key){status('cloud-status','الصق مفتاح API أولًا.','error');return}
 if(!validCloudKey(key)){status('cloud-status','صيغة المفتاح غير صحيحة. الصق المفتاح كاملًا من Google AI Studio دون مسافات أو علامات اقتباس، ثم جرّب «اختبار المفتاح».','error');return}
 if(!$('free-confirm').checked||!$('privacy-confirm').checked){status('cloud-status','أكد الخطة المجانية والموافقة على إرسال المحتوى المختار.','error');return}
 const remember=$('remember-key').checked;
 try{
  if(remember)localStorage.setItem(GEMINI_KEY_STORAGE,JSON.stringify({key,free:true,privacy:true}));
  else localStorage.removeItem(GEMINI_KEY_STORAGE);
  rememberedKey=remember;cloudKey=key;setCloudLabel();closeCloud();
  toast(rememberedKey?'تم حفظ المفتاح على هذا المتصفح.':'تم ربط المفتاح لهذه الجلسة فقط.');
 }catch(_){
  cloudKey=key;rememberedKey=false;setCloudLabel();$('disconnect-cloud').hidden=false;$('gemini-key').value='';
  status('cloud-status','تعذر تحديث تخزين المتصفح. المفتاح الحالي جاهز لهذه الجلسة فقط. إذا سبق حفظ مفتاح، امسح بيانات الموقع أو احذفه عند توفر التخزين.','error');
 }
});
$('disconnect-cloud').addEventListener('click',()=>{
 cloudKey='';rememberedKey=false;setCloudLabel();$('gemini-key').value='';
 try{localStorage.removeItem(GEMINI_KEY_STORAGE);closeCloud();toast('تم فصل Gemini وحذف المفتاح المحفوظ.')}
 catch(_){status('cloud-status','تم فصل Gemini عن الجلسة، لكن تعذر حذف المفتاح من التخزين. امسح بيانات الموقع من إعدادات المتصفح.','error')}
});
restoreLocalGemini();setCloudLabel();
function hasCloud(){if(cloudTask){toast('يوجد طلب قيد المعالجة.');return false}if(!gemini){toast('لم يتم تحميل موصل Gemini. حدّث التطبيق.');return false}if(!cloudKey){showCloud();return false}if(recording()||sourceRecording()){toast('أوقف التسجيل أولًا.');return false}if(navigator.onLine===false){toast('Gemini يحتاج إلى الإنترنت.');return false}return true}
function setCloudBusy(on,message){$('cloud-work').hidden=!on;document.body.dataset.cloudActive=String(on);$('cloud-work-message').textContent=message||'';for(const id of ['generate-ai','generate','generate-audio','generate-snippet','source-record','source-audio-file','record-to-source','record','source-next','file']){const el=$(id);if(on){el.dataset.cloudDisabled=String(el.disabled);el.disabled=true}else if(el.dataset.cloudDisabled!==undefined){el.disabled=el.dataset.cloudDisabled==='true';delete el.dataset.cloudDisabled}}$('transcribe').disabled=on||!sourceBlob||sourceRecording();$('source-text').readOnly=on;$('episode-title').readOnly=on;$('draft').readOnly=on;$('draft-title').readOnly=on;for(const e of $$('input[type=radio]'))e.disabled=on;for(const id of ['cloud-voice1','cloud-voice2','transcribe-mode','translation-mode','translation-lang'])$(id).disabled=on;$('caption-text').readOnly=on;$('translation-text').readOnly=on;refreshTextTools();if(!on)syncGenre()}
async function runCloud(statusId,message,action,onSuccess){
 const controller=new AbortController();cloudTask=controller;setCloudBusy(true,message);status(statusId,message);
 let result,ok=false;
 try{result=await action(cloudKey,controller.signal);if(controller.signal.aborted)throw new Error('تم إلغاء الطلب.');ok=true}catch(e){status(statusId,e.message||'تعذر إتمام الطلب.','error')}finally{cloudTask=null;setCloudBusy(false)}
 if(ok){try{onSuccess(result)}catch(e){status(statusId,e.message||'تعذر استخدام النتيجة.','error')}}
}
$('cancel-cloud').addEventListener('click',()=>{if(cloudTask){cloudTask.abort();$('cloud-work-message').textContent='جارٍ إلغاء الاتصال…'}})
function sourceRecording(){return sourcePending||sourceRecorder?.state==='recording'}
function sourcePreview(){return gemini?.mediaMime(sourceBlob||{})?.startsWith('video/')?$('source-video-player'):$('source-audio-player')}
function resetSourcePlayers(){for(const id of ['source-audio-player','source-video-player']){const player=$(id);player.pause();player.removeAttribute('src');player.load();player.hidden=true}}
function clearSourceAudio(){if(sourceRecording())return;resetSourcePlayers();if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl='';sourceBlob=null;$('source-audio-file').value='';$('source-download').hidden=true;$('transcribe').disabled=true;status('source-audio-status','لم يتم اختيار تسجيل.');status('transcribe-status','')}
function loadSourceAudio(blob){if(!blob?.size||blob.size>12*1024*1024){status('source-audio-status','الملف فارغ أو يتجاوز 12 ميجابايت.','error');return false}if(!gemini?.mediaMime(blob)){status('source-audio-status','صيغة الملف غير مدعومة.','error');return false}resetSourcePlayers();if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceBlob=blob;sourceUrl=URL.createObjectURL(blob);const player=sourcePreview();player.src=sourceUrl;player.hidden=false;$('source-download').hidden=false;$('transcribe').disabled=false;status('source-audio-status','تم اختيار التسجيل ('+Math.max(1,Math.round(blob.size/1024))+' KB).','ok');status('transcribe-status','');return true}
$('source-download').addEventListener('click',()=>{if(!sourceBlob)return;const ext={'audio/mpeg':'mp3','audio/m4a':'m4a','audio/wav':'wav','audio/webm':'webm','audio/ogg':'ogg','audio/aac':'aac','audio/flac':'flac','audio/opus':'opus','audio/aiff':'aiff','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'}[gemini.mediaMime(sourceBlob)]||'webm';download(sourceBlob,sourceBlob.name||filename(safeTitle())+'-source.'+ext)});
$('source-audio-file').addEventListener('change',e=>{const file=e.target.files[0];if(file&&!sourceRecording()&&!cloudTask)loadSourceAudio(file);e.target.value=''});
if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){$('source-record').disabled=true;status('source-audio-status','الميكروفون غير متاح هنا؛ يمكنك اختيار ملف صوتي.')}
$('source-record').addEventListener('click',async()=>{
 if(sourceRecording()||cloudTask||recording())return;
 if(sourceBlob&&!confirm('استبدال التسجيل الحالي بتسجيل جديد؟'))return;
 sourcePending=true;$('source-record').disabled=true;$('source-audio-file').disabled=true;$('transcribe').disabled=true;status('source-audio-status','جارٍ طلب إذن الميكروفون…');
 try{
  sourceStream=await navigator.mediaDevices.getUserMedia({audio:true});const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported(x));sourceRecorder=new MediaRecorder(sourceStream,type?{mimeType:type}:undefined);const parts=[];let bytes=0,failed=false,limited=false;
  sourceRecorder.ondataavailable=e=>{if(e.data.size){parts.push(e.data);bytes+=e.data.size;if(bytes>11.5*1024*1024&&sourceRecorder.state==='recording'){limited=true;sourcePending=true;sourceRecorder.stop()}}};
  sourceRecorder.onerror=()=>{failed=true;if(sourceRecorder.state==='recording')sourceRecorder.stop()};
  sourceRecorder.onstop=()=>{clearInterval(sourceTimer);sourceStream?.getTracks().forEach(t=>t.stop());sourceStream=null;sourcePending=false;$('source-record').disabled=false;$('source-record-stop').disabled=true;$('source-audio-file').disabled=false;$('source-rec-dot').classList.remove('active');if(!failed&&parts.length&&bytes<=12*1024*1024){const blob=new Blob(parts,{type:sourceRecorder.mimeType||parts[0].type||'audio/webm'});loadSourceAudio(blob);if(limited)status('source-audio-status','تم إيقاف التسجيل عند الحد المسموح. التسجيل جاهز للتفريغ.','ok')}else{status('source-audio-status','تعذر حفظ التسجيل. التسجيل السابق، إن وجد، لم يتغير.','error');$('transcribe').disabled=!sourceBlob}};
  sourceRecorder.start(1000);sourcePending=false;const start=Date.now();$('source-record-stop').disabled=false;$('source-rec-dot').classList.add('active');status('source-audio-status','جارٍ التسجيل…');
  sourceTimer=setInterval(()=>{const sec=Math.floor((Date.now()-start)/1000);status('source-audio-status','جارٍ التسجيل · '+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'));if(sec>=900&&sourceRecorder.state==='recording'){limited=true;sourcePending=true;sourceRecorder.stop()}},1000)
 }catch(e){sourceStream?.getTracks().forEach(t=>t.stop());sourceStream=null;sourcePending=false;$('source-record').disabled=false;$('source-audio-file').disabled=false;$('source-record-stop').disabled=true;$('transcribe').disabled=!sourceBlob;status('source-audio-status','تعذر استخدام الميكروفون. تحقق من الإذن أو اختر ملفًا.','error')}
});
$('source-record-stop').addEventListener('click',()=>{if(sourceRecorder?.state==='recording'){sourcePending=true;sourceRecorder.stop();$('source-record-stop').disabled=true;status('source-audio-status','جارٍ تجهيز التسجيل…')}});
$('transcribe').addEventListener('click',()=>{
 if(!sourceBlob||!hasCloud())return;
 if((state.source.trim()||state.captionText)&&!confirm('سيحل التفريغ الجديد محل نص المصدر ومقاطع التوقيت الحالية. نزّلها أولًا إذا احتجت إليها. متابعة؟'))return;
 const audio=sourceBlob,mode=$('transcribe-mode').value,duration=sourcePreview().duration;
 runCloud('transcribe-status','جارٍ تفريغ التسجيل عبر Gemini…',(key,signal)=>gemini.transcribe(audio,key,signal,{mode,duration}),result=>{
  state.source=result.text;state.captionText=result.captions;state.captionEnabled=!!result.captions;state.captionDuration=Number.isFinite(duration)?duration:null;
  sync();persist();status('transcribe-status','تم التفريغ. راجع النص والتوقيت إذا وُجد.','ok');$('source-text').scrollIntoView({block:'center',behavior:'smooth'})
 })
});
function translationInput(kind){return kind==='captions'?state.captionText:state.source}
function translationApproved(){
 const proof=state.translationReviewed;
 return !!(state.translation?.trim()&&proof?.version===1&&proof.text===state.translation&&proof.source===state.translationBase&&proof.kind===state.translationKind&&proof.lang===state.translationResultLang&&state.translationBase===translationInput(state.translationKind));
}
function requireReviewedTranslation(){
 if(!cloudTask&&translationApproved())return true;
 status('translation-status','لا يمكن التصدير قبل مراجعة الترجمة الحالية بنجاح.','error');return false
}
function markReviewed(result,source,kind,lang){
 state.translation=result;state.translationBase=source;state.translationKind=kind;state.translationResultLang=lang;
 state.translationReviewed={version:1,text:result,source,kind,lang};
 hydrateTextTools();persist();status('translation-status','اكتملت المراجعة اللغوية الآلية.','ok');toast('الترجمة جاهزة للتصدير.')
}
function hydrateTextTools(){
 $('caption-text').value=state.captionText||'';$('translation-text').value=state.translation||'';$('translation-lang').value=state.translationLang||'en';$('translation-mode').value=state.translationMode||'text';refreshTextTools()
}
function refreshTextTools(){
 const busy=!!cloudTask,hasText=!!state.source.trim(),hasCaptions=!!state.captionText;
 $('export-source').disabled=!hasText;$('print-source').disabled=!hasText;$('captions-card').hidden=!(hasCaptions||state.captionEnabled);$('export-srt').disabled=!hasCaptions;$('export-vtt').disabled=!hasCaptions;
 const mode=$('translation-mode');mode.querySelector('option[value=captions]').disabled=!hasCaptions;
 if(!hasCaptions&&mode.value==='captions'){mode.value='text';state.translationMode='text'}
 $('translate-source').disabled=busy||!translationInput(mode.value||'text')?.trim();
 $('translation-result').hidden=!state.translation;
 $('translated-captions').hidden=state.translationKind!=='captions';
 $('export-translation').hidden=state.translationKind==='captions';
 $('print-translation').hidden=state.translationKind==='captions';
 const approved=translationApproved(),current=state.translationBase===translationInput(state.translationKind);
 for(const id of ['export-translation','print-translation','export-translated-srt','export-translated-vtt'])$(id).disabled=busy||!approved;
 $('review-translation').disabled=busy||approved||!state.translation?.trim()||!current||!state.translationResultLang;
 $('translation-note').textContent=state.translation?(!current?'المصدر تغيّر. أعد الترجمة قبل التصدير.':approved?'اجتازت المراجعة الآلية؛ يُنصح بمراجعة بشرية للمحتوى الحساس.':'هذه مسودة غير معتمدة. راجعها آليًا قبل التصدير.'):'';

}
$('caption-text').addEventListener('input',e=>{state.captionText=e.target.value;status('caption-status','');refreshTextTools();changed()});
$('translation-text').addEventListener('input',e=>{state.translation=e.target.value;state.translationReviewed=null;refreshTextTools();changed()});
$('translation-lang').addEventListener('change',e=>{state.translationLang=e.target.value;changed()});
$('translation-mode').addEventListener('change',e=>{state.translationMode=e.target.value;refreshTextTools();changed()});
$('translate-source').addEventListener('click',()=>{
 const kind=$('translation-mode').value,lang=$('translation-lang').value,source=translationInput(kind);
 if(!source?.trim()||!hasCloud())return;
 if(state.translation&&state.translationBase===source&&state.translationKind===kind&&state.translationResultLang===lang){
  if(!confirm('الترجمة موجودة. هل تريد إعادة الترجمة والمراجعة بطلبين؟'))return
 }else if(state.translation&&!confirm('هل تريد استبدال الترجمة السابقة؟ احتفظ بنسخة من النص إن كانت مهمة.'))return;
 if(source.trim().length>18000){status('translation-status','حد الترجمة 18 ألف حرف لكل طلب؛ قسّم المادة.','error');return}
 if(kind==='captions'){try{gemini.parseSrt(source,state.captionDuration)}catch(e){status('translation-status',e.message,'error');return}}
 runCloud('translation-status','جارٍ ترجمة النص…',(key,signal)=>gemini.translateText(source,lang,key,signal,{captions:kind==='captions',onReview:()=>{status('translation-status','جارٍ تدقيق الترجمة ومطابقتها بالمصدر…');$('cloud-work-message').textContent='جارٍ التدقيق اللغوي…'}}),result=>markReviewed(result,source,kind,lang))
});
$('review-translation').addEventListener('click',()=>{
 const kind=state.translationKind,lang=state.translationResultLang,source=translationInput(kind),draft=state.translation;
 if(!draft?.trim()||state.translationBase!==source||!lang||translationApproved()||!hasCloud())return;
 runCloud('translation-status','جارٍ تدقيق الترجمة…',(key,signal)=>gemini.reviewTranslation(source,draft,lang,key,signal,{captions:kind==='captions'}),result=>markReviewed(result,source,kind,lang))
});
function exportText(text,suffix){if(text?.trim())download(new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}),filename(documentTitle(text,suffix.startsWith('translated-')?'الترجمة':'التفريغ'))+'-'+suffix+'.txt')}
// Keep the printable snapshot mounted until the user closes its preview.
let printReturnFocus=null;
function documentTitle(text,suffix){
 const explicit=state.title.trim();
 if(explicit&&explicit!=='حلقة جديدة')return explicit.slice(0,120);
 const first=text.trim().split(/\r?\n/)[0]?.trim();
 // A short standalone opening heading is useful; don't use an arbitrary sentence as a title.
 if(first&&first.length<=85&&text.trim().includes('\n')&&!/[.!?؟،؛:]$/.test(first)&&words(first)<=12)return first;
 return suffix==='الترجمة'?'ترجمة النص':'تفريغ النص';
}
function printText(text,suffix,lang=''){
 if(!text?.trim())return;
 const sheet=$('print-sheet'),content=$('print-text'),title=$('print-title');
 printReturnFocus=document.activeElement;
 title.textContent=documentTitle(text,suffix);title.dir='auto';
 const label=Array.from($('translation-lang').options).find(option=>option.value===lang)?.textContent;
 $('print-kind').textContent=suffix+(label?' · '+label:'');
 content.lang=label?lang:'ar';content.dir=['ar','ur'].includes(lang)?'rtl':label?'ltr':'auto';
 // Safe plain text; keep line and paragraph structure, and auto direction per paragraph.
 const paragraphs=text.trim().replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/);
 const fragment=document.createDocumentFragment();
 for(const value of paragraphs){const p=document.createElement('p');p.dir='auto';p.textContent=value;fragment.append(p)}
 content.replaceChildren(fragment);
 $('print-status').textContent='';sheet.hidden=false;document.body.classList.add('print-transcript');document.querySelector('.shell').inert=true;
 sheet.scrollTop=0;$('print-confirm').focus({preventScroll:true});
}
function closePrintPreview(){
 $('print-sheet').hidden=true;document.body.classList.remove('print-transcript');document.querySelector('.shell').inert=false;
 printReturnFocus?.focus({preventScroll:true});printReturnFocus=null;
}
$('print-close').addEventListener('click',closePrintPreview);
$('print-confirm').addEventListener('click',()=>{try{window.print()}catch(e){$('print-status').textContent='تعذرت الطباعة. افتح التطبيق في Chrome وحاول مرة أخرى.'}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('print-sheet').hidden){e.preventDefault();closePrintPreview()}});
function exportCaptions(text,format,translated=false){
 const statusId=translated?'translation-status':'caption-status';
 try{const cues=gemini.parseSrt(text,translated?undefined:state.captionDuration);download(new Blob([gemini.formatCaptions(cues,format)],{type:format==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8'}),filename(safeTitle())+(translated?'-translated-'+(state.translationResultLang||''):'-captions')+'.'+format);status(statusId,'تم تجهيز الملف.','ok')}
 catch(e){status(statusId,e.message,'error')}
}
$('export-source').addEventListener('click',()=>exportText(state.source,'transcript'));
$('print-source').addEventListener('click',()=>printText(state.source,'التفريغ'));
$('export-translation').addEventListener('click',()=>{if(requireReviewedTranslation())exportText(state.translation,'translated-'+(state.translationResultLang||''))});
$('print-translation').addEventListener('click',()=>{if(requireReviewedTranslation())printText(state.translation,'الترجمة',state.translationResultLang||'')});
for(const format of ['srt','vtt']){
 $('export-'+format).addEventListener('click',()=>exportCaptions(state.captionText,format));
 $('export-translated-'+format).addEventListener('click',()=>{if(requireReviewedTranslation())exportCaptions(state.translation,format,true)})
}
$('generate-ai').addEventListener('click',()=>{if(!state.source.trim()){go('source');return}if(!hasCloud())return;if(['poem','ad','story','debate','shila'].includes(state.genre)&&!confirm('تنبيه قبل التوليد: «'+genreName(state.genre)+'» محتوى إنشائي/ترفيهي. في وضع «من المصدر» يلتزم Gemini بنصك دون حشو أو إضافات، وفي التأليف الإبداعي قد يضيف صياغات من عنده. الإنتاج الصوتي إلقاء كلامي فقط، بلا غناء أو موسيقى. متابعة التوليد عبر Gemini؟'))return;if(state.draft.trim()&&!confirm('سيحل النص الجديد محل المسودة الحالية. متابعة؟'))return;if(!state.title.trim())state.title=splitSentences(state.source)[0]?.slice(0,72)||'حلقة جديدة';const snapshot={...state};runCloud('ai-draft-status','جارٍ تأليف الحلقة عبر Gemini…',(key,signal)=>gemini.writeEpisode(snapshot,key,signal),result=>{state.draft=result;sync();persist();status('ai-draft-status','تم تأليف الحلقة.','ok');go('editor');status('edit-status','تم إنشاء مسودة Gemini. راجعها قبل إنتاج الصوت.','ok')})});
function refreshAiAudio(){const duo=state.format==='duo'||gemini?.parseTurns(state.draft).some(t=>t.speaker===2);$('cloud-voice2-wrap').hidden=!duo;const documentary=state.genre==='documentary';document.querySelector('label[for=cloud-voice1]').textContent=documentary?(duo?'صوت الراوي الأول':'صوت الراوي'):(duo?'صوت السائل · المقدّم 1':'صوت المقدّم الأول');document.querySelector('label[for=cloud-voice2]').textContent=documentary?'صوت الراوي الثاني':'صوت الشارح · المقدّم 2';$('production-heading').textContent='إنتاج '+genreName(state.genre);$('cloud-studio-mode').textContent=duo?'صوتان طبيعيان · MP3 / WAV':'صوت طبيعي · MP3 / WAV';const visible=!!aiAudio&&aiAudioScript===state.draft;$('ai-audio-result').hidden=!visible;if(visible){status('ai-audio-status','الحلقة الصوتية جاهزة، نزّلها للحفاظ عليها.','ok')}else if(aiAudio){status('ai-audio-status','غيّرت نص الحلقة. ولّد الصوت مجددًا ليطابق المسودة الحالية.')}else status('ai-audio-status','')}
$('jump-audio').addEventListener('click',()=>{$('audio-ready').hidden=true;$('ai-audio-player').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('ai-audio-player').focus({preventScroll:true})});
$('dismiss-ready').addEventListener('click',()=>{$('audio-ready').hidden=true});
$('generate-audio').addEventListener('click',()=>{if(!hasCloud())return;const script=state.draft,title=safeTitle(),options={duo:state.format==='duo',voice1:$('cloud-voice1').value,voice2:$('cloud-voice2').value,tone:state.tone,genre:state.genre,delivery:state.delivery};if(aiAudio&&aiAudioScript===script&&!confirm('توليد نسخة صوتية جديدة؟ هذا يستخدم طلبًا إضافيًا من حصتك.'))return;$('audio-ready').hidden=true;stopSpeech();$('record-audio').pause();$('ai-audio-player').pause();runCloud('ai-audio-status','جارٍ إنتاج التسجيل الصوتي… قد يستغرق عدة دقائق.',(key,signal)=>gemini.produce(script,options,key,signal),blob=>{if(aiAudioUrl)URL.revokeObjectURL(aiAudioUrl);resetMp3();status('archive-status','');aiAudio=blob;measureWav(blob);aiAudioScript=script;aiAudioTitle=title;aiAudioUrl=URL.createObjectURL(blob);$('ai-audio-player').src=aiAudioUrl;window.podSync?.(aiAudioScript,{duo:options.duo||gemini.parseTurns(aiAudioScript).some(t=>t.speaker===2)});refreshAiAudio();$('audio-ready').hidden=false})});
let snippetBlob=null,snippetUrl='',snippetText='',snippetTitle='';
$('generate-snippet').addEventListener('click',()=>{
 const editor=$('draft'),script=editor.value.slice(editor.selectionStart,editor.selectionEnd).trim();
 if(!script){status('snippet-status','حدّد الكلمات أو الفقرات التي تريد توليدها داخل محرر النص.','error');return}
 if(script.length>4000){status('snippet-status','حدّد مقطعًا لا يتجاوز 4 آلاف حرف.','error');return}
 if(!hasCloud())return;
 if(snippetBlob&&!confirm('استبدال المقطع التجريبي السابق؟ نزّله أولًا إن كان مهمًا.'))return;
 const parsed=gemini.parseTurns(script),duo=parsed.some(x=>x.speaker===1)&&parsed.some(x=>x.speaker===2);
 const before=editor.value.slice(0,editor.selectionStart);const speakers=before.match(/^المقد[ّ]?م\s*[12١٢]\s*:/gmu)||[];
 const secondOnly=parsed.every(x=>x.speaker===2)||(!/^المقد[ّ]?م\s*[12١٢]\s*:/mu.test(script)&&/[2٢]/.test(speakers.at(-1)||''));
 const speech=duo?script:parsed.map(x=>x.text).join('\n\n');
 const options={duo,voice1:$(secondOnly?'cloud-voice2':'cloud-voice1').value,voice2:$('cloud-voice2').value,tone:state.tone,genre:state.genre,delivery:state.delivery};
 const title=safeTitle();$('snippet-player').pause();
 runCloud('snippet-status','جارٍ توليد المقطع المحدد…',(key,signal)=>gemini.produce(speech,options,key,signal),blob=>{
  if(snippetUrl)URL.revokeObjectURL(snippetUrl);snippetBlob=blob;snippetText=script;snippetTitle=title;snippetUrl=URL.createObjectURL(blob);$('snippet-player').src=snippetUrl;$('snippet-result').hidden=false;
  status('snippet-status','المقطع جاهز. التسجيل الكامل لم يتغير.','ok');
 });
});
$('snippet-download').addEventListener('click',()=>{if(snippetBlob)download(snippetBlob,filename(snippetTitle)+'-excerpt.wav')});
$('download-ai-audio').addEventListener('click',()=>{if(aiAudio&&aiAudioScript===state.draft)download(aiAudio,filename(aiAudioTitle)+'-podcast.wav')});
let mp3Worker=null,mp3Timer=null,mp3Cache=null,mp3Source=null;
function resetMp3(){
 if(mp3Worker)mp3Worker.terminate();mp3Worker=null;clearTimeout(mp3Timer);mp3Timer=null;mp3Cache=null;mp3Source=null;
 $('download-ai-mp3').disabled=false;$('download-ai-mp3').textContent='تنزيل MP3';status('mp3-status','');
}
$('download-ai-mp3').addEventListener('click',()=>{
 if(!aiAudio||aiAudioScript!==state.draft||mp3Worker)return;
 const source=aiAudio,name=filename(aiAudioTitle)+'-podcast.mp3',button=$('download-ai-mp3');
 if(mp3Cache&&mp3Source===source){download(mp3Cache,name);return}
 const fail=()=>{if(mp3Worker)mp3Worker.terminate();mp3Worker=null;clearTimeout(mp3Timer);mp3Timer=null;button.disabled=false;button.textContent='تنزيل MP3';status('mp3-status','تعذر تحويل الصوت إلى MP3 على هذا الجهاز. حاول مرة أخرى أو نزّل WAV.','error')};
 try{
  mp3Worker=new Worker('./mp3-worker.js?v=20.8');const job=mp3Worker;
  button.disabled=true;button.textContent='جارٍ التحويل…';status('mp3-status','يتم ضغط الصوت محليًا دون استهلاك حصة Gemini.');
  mp3Timer=setTimeout(()=>{if(mp3Worker===job)fail()},300000);
  job.onerror=()=>{if(mp3Worker===job)fail()};
  job.onmessage=({data})=>{
   if(mp3Worker!==job)return;
   if(data.type==='progress'){button.textContent='تحويل '+data.percent+'٪';return}
   if(data.type!=='done'||!data.blob?.size){fail();return}
   job.terminate();mp3Worker=null;clearTimeout(mp3Timer);mp3Timer=null;
   button.disabled=false;button.textContent='تنزيل MP3';
   if(aiAudio!==source||aiAudioScript!==state.draft){status('mp3-status','');return}
   mp3Cache=data.blob;mp3Source=source;
   status('mp3-status','ملف MP3 جاهز. إذا لم يبدأ التحميل، اضغط الزر مرة أخرى.','ok');
   download(mp3Cache,name);
  };
  job.postMessage({wav:source});
 }catch(_){fail()}
});

let archiveDbPromise=null,archiveUrl='',archiveEpoch=0;
function archiveDb(){
 if(!window.indexedDB)return Promise.reject(new Error('متصفحك لا يدعم حفظ التسجيلات محليًا.'));
 if(!archiveDbPromise)archiveDbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('saeed-podcast-audio-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('recordings',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('أغلق النسخ الأخرى من التطبيق.'));
 }).catch(e=>{archiveDbPromise=null;throw e});
 return archiveDbPromise;
}
async function archiveOp(mode,op){
 const db=await archiveDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings',mode),req=op(tx.objectStore('recordings'));
  tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error||req.error||new Error('تعذر الوصول إلى التخزين.'));
 });
}
function stopArchivePlayer(){const player=$('archive-player');player.pause();player.removeAttribute('src');player.hidden=true;if(archiveUrl)URL.revokeObjectURL(archiveUrl);archiveUrl=''}
async function renderAudioLibrary(){
 const epoch=++archiveEpoch,root=$('audio-library');root.textContent='جارٍ قراءة التسجيلات…';
 try{
  const items=await archiveOp('readonly',store=>store.getAll());if(epoch!==archiveEpoch||screen!=='library')return;
  root.replaceChildren();
  if(!items.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='لا توجد تسجيلات محفوظة بعد.';root.append(empty);return}
  for(const item of items.sort((a,b)=>b.created-a.created)){
   const row=document.createElement('div');row.className='episode archive-row';
   const info=document.createElement('div'),title=document.createElement('b'),meta=document.createElement('small'),actions=document.createElement('div');actions.className='episode-actions';
   title.textContent=item.title;meta.textContent=genreName(item.genre)+' · '+(item.blob.size/1048576).toFixed(1)+' MB · '+new Date(item.created).toLocaleDateString('ar');info.append(title,meta);
   const play=document.createElement('button');play.textContent='استماع';play.onclick=()=>{stopArchivePlayer();archiveUrl=URL.createObjectURL(item.blob);const player=$('archive-player');player.src=archiveUrl;player.hidden=false;player.play().catch(()=>{});player.scrollIntoView({block:'nearest'})};
   const dl=document.createElement('button');dl.textContent='WAV';dl.onclick=()=>download(item.blob,filename(item.title)+'-studio.wav');
   const del=document.createElement('button');del.className='delete';del.textContent='حذف';del.onclick=async()=>{if(!confirm('حذف التسجيل من مكتبة الجهاز؟'))return;try{await archiveOp('readwrite',store=>store.delete(item.id));stopArchivePlayer();renderAudioLibrary()}catch(e){toast('تعذر حذف التسجيل.')}};
   actions.append(play,dl,del);row.append(info,actions);root.append(row);
  }
 }catch(e){if(epoch===archiveEpoch&&screen==='library')root.textContent='تعذر فتح مكتبة الصوت المحلية. نزّل التسجيلات مباشرة لحفظها.'}
}
$('archive-audio').addEventListener('click',async()=>{
 if(!aiAudio||aiAudioScript!==state.draft)return;
 const b=$('archive-audio');b.disabled=true;
 const blob=aiAudio,title=aiAudioTitle,genre=state.genre;
 try{
  const id=globalThis.crypto?.randomUUID?.()||Date.now().toString(36);
  await archiveOp('readwrite',store=>store.put({id,title,genre,created:Date.now(),blob}));
  status('archive-status','تم حفظ نسخة من التسجيل على هذا الجهاز.','ok');
 }catch(e){status('archive-status','تعذر الحفظ المحلي؛ قد تكون مساحة الجهاز غير كافية. نزّل التسجيل مباشرة.','error')}
 finally{b.disabled=false}
});
$('record-to-source').addEventListener('click',()=>{if(!recordBlob||recording()||cloudTask)return;if(sourceBlob&&!confirm('استخدام هذا التسجيل بدل صوت المصدر الحالي؟'))return;if(loadSourceAudio(recordBlob)){go('source');toast('التسجيل جاهز. اضغط تفريغ الصوت إلى نص.')}});
// Sample the generated WAV directly, without rerouting or touching playback audio.
let measuredWave=null,waveFrame=0,waveVersion=0;
async function measureWav(blob){
 const version=++waveVersion;measuredWave=null;
 try{
  const v=new DataView(await blob.arrayBuffer());if(version!==waveVersion||v.byteLength<44)return;
  if(v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)return;
  let rate=0,channels=0,bits=0,codec=0,start=0,size=0;
  for(let i=12;i+8<=v.byteLength;){const tag=v.getUint32(i),n=v.getUint32(i+4,true),off=i+8;if(n>v.byteLength-off)break;if(tag===0x666d7420&&n>=16){codec=v.getUint16(off,true);channels=v.getUint16(off+2,true);rate=v.getUint32(off+4,true);bits=v.getUint16(off+14,true)}if(tag===0x64617461){start=off;size=n;break}i=off+n+(n%2)}
  if(codec!==1||bits!==16||channels<1||channels>8||rate<8000||rate>96000||!start||!size)return;
  const frames=Math.floor(size/(channels*2)),fps=25,step=Math.max(1,Math.round(rate/fps)),peaks=new Float32Array(Math.ceil(frames/step));
  for(let k=0;k<peaks.length;k++){let energy=0,n=0;const from=k*step,to=Math.min(frames,from+step),stride=Math.max(1,Math.floor((to-from)/96));for(let i=from;i<to;i+=stride){const amp=v.getInt16(start+i*channels*2,true)/32768;energy+=amp*amp;n++}peaks[k]=Math.min(1,Math.sqrt(energy/Math.max(1,n))*3.6)}
  if(version===waveVersion)measuredWave={peaks,fps};
 }catch(_){} // Unsupported WAV is still playable; use the ordinary animation.
}
function stopMeasuredWave(){
 cancelAnimationFrame(waveFrame);waveFrame=0;document.body.dataset.voiceActive='false';document.body.style.removeProperty('--audio-energy');$('ai-wave').classList.remove('playing','measured');
 for(const bar of $('ai-wave').children)bar.style.removeProperty('--level')
}
function tickMeasuredWave(){
 const player=$('ai-audio-player'),wave=$('ai-wave');if(player.paused||player.ended){stopMeasuredWave();return}
 const reading=measuredWave;document.body.dataset.voiceActive='true';
 if(reading){wave.classList.add('measured');const at=Math.floor(player.currentTime*reading.fps),level=reading.peaks[at]||0;document.body.style.setProperty('--audio-energy',level);
  [...wave.children].forEach((bar,i)=>{const value=reading.peaks[Math.max(0,at-2+i)]||0;bar.style.setProperty('--level',String(.18+.82*value))});
 }else wave.classList.remove('measured');
 waveFrame=requestAnimationFrame(tickMeasuredWave)
}
$('ai-audio-player').addEventListener('play',()=>{stopSpeech();$('record-audio').pause();$('snippet-player').pause();$('ai-wave').classList.add('playing');cancelAnimationFrame(waveFrame);tickMeasuredWave()});
for(const event of ['pause','ended','emptied'])$('ai-audio-player').addEventListener(event,stopMeasuredWave);
$('record-audio').addEventListener('play',()=>{$('ai-audio-player').pause();stopSpeech()});$('snippet-player').addEventListener('play',()=>{$('ai-audio-player').pause();$('record-audio').pause();stopSpeech()});

// Voice cloning via the optional local engine (Advanced, collapsed by default in the Studio).
const cloneState={blob:null};
function cloneEngineBase(){return (($('clone-engine-url')?.value||'').trim()||'http://127.0.0.1:7860').replace(/\/+$/,'')}
$('clone-check')?.addEventListener('click',async()=>{status('clone-status','جارٍ فحص اتصال المحرك المحلي…');try{const r=await fetch(cloneEngineBase()+'/health',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json().catch(()=>({}));status('clone-status','المحرك المحلي يعمل'+(j.engine?' ('+j.engine+')':'')+'.','ok')}catch(_){status('clone-status','تعذر الوصول إلى المحرك على '+cloneEngineBase()+'. شغّله أولًا من start-engine-windows.bat وتأكد من الرابط ومن أن التطبيق فُتح محليًا على الجهاز نفسه.','error')}});
$('clone-audio-file')?.addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>25*1024*1024){status('clone-status','العينة أكبر من 25 ميجابايت. اختر عينة أقصر (دقائق قليلة تكفي عادة).','error');return}cloneState.blob=f;status('clone-status','تم اختيار العينة: '+f.name+' ('+Math.max(1,Math.round(f.size/1024))+' KB).','ok')});
$('clone-generate')?.addEventListener('click',async()=>{
 if(recording()||sourceRecording()||cloudTask){status('clone-status','أوقف التسجيل أو المعالجة الحالية أولًا.','error');return}
 if(!cloneState.blob){status('clone-status','اختر ملف عينة الصوت أولًا.','error');return}
 if(!$('clone-consent').checked){status('clone-status','أكد أولًا أن العينة بصوتك أو لديك إذن صريح من صاحبها.','error');return}
 const ref=$('clone-ref-text').value.trim();if(!ref){status('clone-status','اكتب نص العينة كما قيل فيها حرفيًا.','error');return}
 if(!state.draft.trim()){status('clone-status','لا يوجد نص حلقة. أنشئ المسودة وعدّلها أولًا.','error');return}
 if(state.format==='duo'||gemini?.parseTurns(state.draft).some(t=>t.speaker===2)){status('clone-status','المحرك المحلي أحادي الصوت. حوّل الحلقة إلى «مقدّم واحد» للاستنساخ، أو استخدم صوتي Gemini للحوار الثنائي.','error');return}
 const btn=$('clone-generate');btn.disabled=true;status('clone-status','جارٍ التوليد بالمحرك المحلي… قد يستغرق وقتًا حسب قوة جهازك وحجم النص.');
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),600000);
 try{
  const fd=new FormData();fd.append('text',state.draft);fd.append('reference_text',ref);fd.append('reference_audio',cloneState.blob,cloneState.blob.name||'voice.wav');
  const res=await fetch(cloneEngineBase()+'/synthesize',{method:'POST',body:fd,signal:ctrl.signal});
  if(!res.ok){let m='HTTP '+res.status;try{const j=await res.json();m=String(j.detail||m)}catch(_){}throw new Error('رفض المحرك المحلي الطلب ('+m+'). تأكد أن المحرك يعمل وأن العينة ونصها سليمان.')}
  const blob=await res.blob();if(!blob.size)throw new Error('رجّع المحرك ملفًا فارغًا.');
  if(aiAudioUrl)URL.revokeObjectURL(aiAudioUrl);resetMp3();status('archive-status','');aiAudio=blob;measureWav(blob);aiAudioScript=state.draft;aiAudioTitle=safeTitle();aiAudioUrl=URL.createObjectURL(blob);$('ai-audio-player').src=aiAudioUrl;window.podSync?.(aiAudioScript,{duo:false});refreshAiAudio();status('clone-status','تم التوليد بصوت العينة. استمع إلى النتيجة ونزّلها من قسم إنتاج الصوت بالأعلى.','ok');
 }catch(e){const raw=String(e.message||'');const friendly=(raw==='Failed to fetch'||raw.includes('NetworkError'))?'تعذر الاتصال بالمحرك المحلي على '+cloneEngineBase()+'. شغّله أولًا من start-engine-windows.bat، وتأكد أن الرابط صحيح وأن التطبيق مفتوح محليًا على الجهاز نفسه (منع المتصفح للاتصال غير المشفر سبب شائع من GitHub Pages).':(e.message||'تعذر الاتصال بالمحرك المحلي. شغّله أولًا وتأكد من الرابط.');status('clone-status',ctrl.signal.aborted?'انتهت مهلة المحرك المحلي (10 دقائق). جرّب نصًا أقصر.':friendly,'error')}
 finally{clearTimeout(timer);btn.disabled=false}
});
$('test-cloud')?.addEventListener('click',async()=>{
 const key=$('gemini-key').value.trim().replace(/^["']+|["']+$/g,'').trim()||cloudKey;
 if(!key){status('cloud-status','الصق المفتاح أولًا ثم اضغط اختبار المفتاح.','error');return}
 if(!validCloudKey(key)){status('cloud-status','صيغة المفتاح غير صحيحة. المفتاح عادة أطول من 20 حرفًا وبدون أي مسافات.','error');return}
 if(!gemini){status('cloud-status','لم يتم تحميل موصل Gemini. حدّث التطبيق ثم أعد المحاولة.','error');return}
 status('cloud-status','جارٍ التحقق من المفتاح دون توليد أي محتوى…');
 try{await gemini.testKey(key);status('cloud-status','المفتاح صالح ويعمل. اضغط «حفظ المفتاح» للمتابعة.','ok')}catch(e){status('cloud-status',e.message,'error')}
});
sync();renderLists();go(location.hash.slice(1)||'home',true);
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline-state').textContent='جاهز دون إنترنت · V20.8'}).catch(()=>{$('offline-state').textContent='التخزين دون إنترنت غير متاح · V20.8'})}
})();


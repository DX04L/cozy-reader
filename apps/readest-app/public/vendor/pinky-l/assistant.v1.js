/* Pinky-L assistant v1. One instance per document. Site supplies model, voice and optional fixed explanation. */
(function(root){'use strict';
const template="<dialog id=\"explainDlg\" aria-labelledby=\"explainTitle\">\n<div class=\"helper-head\"><div class=\"pinky-heading\"><span id=\"pinkyHeader\" class=\"pinky-face\" aria-hidden=\"true\"><img src=\"\" alt=\"\"></span><div><small>Pinky-L 小老師</small><h2 id=\"explainTitle\"></h2></div></div><button id=\"explainClose\" type=\"button\" aria-label=\"關閉\">✕</button></div>\n<p id=\"helperContext\" hidden></p><label id=\"helperShare\" hidden><input id=\"helperShareCheck\" type=\"checkbox\"><span id=\"helperShareLabel\"></span></label>\n<div id=\"helperThread\" role=\"log\" aria-live=\"polite\"></div>\n<div class=\"helper-feedback\"><p id=\"explainHint\" role=\"status\"></p><button id=\"helperRetry\" type=\"button\" hidden>↻ 重試回答</button></div>\n<div class=\"helper-actions\"><button id=\"explainAI\" type=\"button\">AI 小老師</button><label for=\"translateLang\">翻譯</label><select id=\"translateLang\"><option value=\"en\">英文</option><option value=\"ja\">日文</option><option value=\"ko\">韓文</option></select><button id=\"translateGo\" type=\"button\">翻譯</button><button id=\"explainLogin\" type=\"button\" hidden>登入</button></div>\n<form id=\"helperForm\"><button id=\"helperMic\" type=\"button\" aria-label=\"開始語音提問\" aria-pressed=\"false\"><svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><rect x=\"9\" y=\"3\" width=\"6\" height=\"12\" rx=\"3\"/><path d=\"M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8\"/></svg><span class=\"mic-stop\" aria-hidden=\"true\">■</span></button><input id=\"helperInput\" maxlength=\"240\" placeholder=\"還有什麼想問的？\" autocomplete=\"off\" aria-label=\"追問\"><button id=\"helperSend\" type=\"submit\" aria-label=\"送出\">↑</button></form>\n<div id=\"micFeedback\" hidden role=\"status\"><span id=\"micDot\"></span><span id=\"micLabel\"></span><span id=\"micWave\" aria-hidden=\"true\"><i></i><i></i><i></i><i></i><i></i></span><span id=\"micTime\"></span><button id=\"micCancel\" type=\"button\">取消</button></div><p class=\"mic-note\">語音提問：按麥克風開始，再按一次轉文字（錄音送語音服務辨識）。</p><label class=\"helper-auto\"><input id=\"helperAuto\" type=\"checkbox\" checked> 自動朗讀回答</label>\n</dialog>\n<div id=\"selectionTool\" hidden data-no-lf-menu><button id=\"selectionAI\" class=\"pinky-action\" type=\"button\"><span id=\"pinkySelect\" class=\"pinky-face\" aria-hidden=\"true\"><img src=\"\" alt=\"\"></span><span>Pinky-L 小老師</span></button></div>";
function mount(options={}){
 if(typeof options.request!=='function')throw new TypeError('Pinky-L requires request adapter');
 if(document.querySelector('.pinky-engine'))throw new Error('Pinky-L already mounted');
 const host=document.createElement('div');host.className='pinky-engine';host.innerHTML=template;document.body.append(host);
 const presentation=options.presentation||{},name=presentation.name||'Pinky-L',role=options.role||'小幫手',label=presentation.label||name+' '+role,aiEnabled=options.aiEnabled!==false;
 host.querySelector('.pinky-heading small').textContent=label;host.querySelector('#selectionAI span:last-child').textContent=label;host.querySelector('#explainAI').textContent=presentation.explainLabel||'AI '+role;
 if(presentation.hideAvatar)host.classList.add('pinky-no-avatar');
 for(const img of host.querySelectorAll('.pinky-face img')){if(options.avatarUrl)img.src=options.avatarUrl;else img.remove()}
const $=id=>host.querySelector('#'+id);
const dlg=$('explainDlg'),title=$('explainTitle'),thread=$('helperThread'),hint=$('explainHint'),ai=$('explainAI'),login=$('explainLogin'),tool=$('selectionTool'),reading=options.selectionRoot||null,input=$('helperInput'),send=$('helperSend'),mic=$('helperMic'),auto=$('helperAuto'),translate=$('translateGo'),lang=$('translateLang');
const retryBtn=$('helperRetry'),contextLabel=$('helperContext'),shareLabel=$('helperShare'),shareCheck=$('helperShareCheck'),consent=options.selectionConsent;
 contextLabel.hidden=true;shareLabel.hidden=true;
 if(consent)$('helperShareLabel').textContent=consent.label||'分享選取的文字';
 if(presentation.layout==='side-panel')dlg.classList.add('pinky-side-panel');
 if(options.translationLanguage==='zh-TW'){const option=document.createElement('option');option.value='zh-TW';option.textContent='繁體中文';lang.prepend(option);lang.value='zh-TW'}
 if(!aiEnabled){ai.hidden=true;$('helperForm').hidden=true;host.querySelector('.mic-note').hidden=true}
const pinkySlots=[['pinkyHeader',dlg],['pinkySelect',tool]].map(([id,host])=>({el:$(id),host,face:null}));
let pinkyMood='',pinkyTalking=false;
function syncPinky(){
  if(!options.createFace||presentation.hideAvatar)return;
  for(const slot of pinkySlots){
    const visible=slot.host===dlg?dlg.open:!tool.hidden;
    if(!visible){if(slot.face?.el.isConnected)slot.face.el.remove();continue}
    if(!slot.face)slot.face=options.createFace({calmTalk:true});
    if(!slot.face.el.isConnected){slot.el.replaceChildren(slot.face.el);slot.face.wake()}
    slot.face.hold(pinkyMood);slot.face.talk(pinkyTalking);
  }
}
function updatePinky(mood,talking=pinkyTalking){pinkyMood=mood;pinkyTalking=talking;syncPinky()}
const pinkyWatch=new MutationObserver(syncPinky);pinkyWatch.observe(dlg,{attributes:true,attributeFilter:['open']});pinkyWatch.observe(tool,{attributes:true,attributeFilter:['hidden']});
syncPinky();

let chosen='',selection='',generation=0,request=null,history=[],busy=false,pending=null,recognition=null,voice=null,activeVoiceButton=null;
try{const pref=localStorage.getItem(options.preferenceKey||'pinky-l-auto');auto.checked=pref===null?options.defaultAutoRead!==false:pref!=='off'}catch(e){auto.checked=options.defaultAutoRead!==false}
auto.onchange=()=>{try{localStorage.setItem(options.preferenceKey||'pinky-l-auto',auto.checked?'on':'off')}catch(e){}if(!auto.checked)stopVoice()};
function stopVoice(){updatePinky(pinkyMood,false);if(voice){voice.pause();voice.onended=voice.onerror=null;voice=null}if(activeVoiceButton){activeVoiceButton.textContent='▶ 朗讀';activeVoiceButton=null}}
function speak(text,language='zh-TW',button=null){
 if(button&&activeVoiceButton===button){stopVoice();return}stopVoice();options.beforeAudio?.();
 if(!options.ttsUrl){hint.textContent='此處未設定語音播放。';return}const audio=new Audio(options.ttsUrl(text.slice(0,180),language));voice=audio;activeVoiceButton=button;if(button)button.textContent='■ 停止';
 audio.playbackRate=.9;audio.onplaying=()=>{if(voice===audio)updatePinky(pinkyMood,true)};audio.onended=()=>{if(voice===audio)stopVoice()};audio.onerror=()=>{if(voice===audio){stopVoice();hint.textContent='語音暫時無法播放，仍可閱讀文字。'}};
 audio.play().catch(()=>{if(voice===audio){stopVoice();hint.textContent='請按回答下方的朗讀按鈕播放。'}});
}
function message(role,text,language='zh-TW',remember=true){const box=document.createElement('div');box.className='helper-msg '+role;const p=document.createElement('div');p.textContent=text;box.append(p);if(role==='assistant'){const b=document.createElement('button');b.type='button';b.className='helper-read';b.textContent='▶ 朗讀';b.onclick=()=>speak(text,language,b);box.append(b)}thread.append(box);thread.scrollTop=thread.scrollHeight;if(remember){history.push({role,text});history=history.slice(-8)}return box}
function mayShare(){return !consent||!chosen||shareCheck.checked}
function firstMode(){return !aiEnabled||options.initialMode==='translate'?'translate':'explain'}
function setBusy(v){busy=v;updatePinky(v?'thinking':'');ai.disabled=v||!aiEnabled||!mayShare();translate.disabled=v||!mayShare()||(!!consent&&!chosen);send.disabled=v||!aiEnabled||!mayShare();mic.disabled=v||!aiEnabled||!mayShare()||!voiceSupported();retryBtn.hidden=v||!pending;retryBtn.disabled=v||!mayShare()}
function stopMic(){resetMic(true)}
function cancel(){generation++;request?.abort();request=null;stopVoice();stopMic();pending=null;setBusy(false)}
function show(word,initial=null,context={}){
 cancel();chosen=word;title.textContent=word||(consent?label:'');thread.replaceChildren();history=[];input.value='';hint.textContent='';login.hidden=true;tool.hidden=true;
 contextLabel.textContent=typeof context?.contextLabel==='string'?context.contextLabel:'';contextLabel.hidden=!contextLabel.textContent;
 shareLabel.hidden=!consent||!word;
 if(consent){try{shareCheck.checked=consent.get()===true}catch(e){shareCheck.checked=false}}
 setBusy(false);if(!dlg.open)dlg.showModal();const fixed=typeof initial==='string'?initial:null;
 if(fixed){message('assistant',fixed);hint.textContent=options.fixedLabel||(aiEnabled?'基本解釋 · 可以繼續追問':'AI 尚未開通 · 選取文字後可以翻譯')}
 else if(!mayShare())hint.textContent='已停止分享選字；勾選後才會傳送。';
 else if(!aiEnabled&&!word)hint.textContent='選取文字後可以翻譯；AI 尚未開通。';
 else ask(firstMode())
}
shareCheck.onchange=()=>{if(!consent)return;try{consent.set(shareCheck.checked)}catch(e){}cancel();if(shareCheck.checked&&chosen)ask(firstMode());else hint.textContent='已停止分享選字；勾選後才會傳送。';};
async function ask(mode,question='',retry=false){
 if(busy||!mayShare()||(!aiEnabled&&mode!=='translate')||(consent&&mode==='translate'&&!chosen))return;const token=++generation,word=chosen;stopVoice();stopMic();setBusy(true);login.hidden=true;hint.textContent=mode==='translate'&&(!aiEnabled||presentation.name)?'翻譯中…':name+' 正在想…';
 const task=retry&&pending?pending:{mode,question,context:history.slice(-6),language:lang.value};pending=task;const context=task.context;if(mode==='chat'&&!retry)message('user',question);

 let timeout;try{request=new AbortController();const controller=request;timeout=setTimeout(()=>controller.abort(),30000);const payload={word,mode,question,history:context,language:task.language};
 const data=await options.request(payload,{signal:controller.signal,retry});if(token!==generation)return;if(!data||typeof data.message!=='string'||!data.message.trim())throw Error('AI 暫時無法回答，請再試一次。')
 const language=mode==='translate'?({en:'en',ja:'ja',ko:'ko'}[task.language]||'zh-TW'):'zh-TW';
 const box=message('assistant',data.message,language);pending=null;hint.textContent=!aiEnabled?'翻譯完成 · AI 尚未開通':mode==='translate'&&presentation.name?'翻譯完成 · 有疑問可以繼續問 '+name:'AI 解說 · 有疑問可以繼續問 '+name;if(auto.checked)speak(data.message,language,box.querySelector('button'));
 }catch(e){if(token===generation){hint.textContent=e.name==='AbortError'?'等待回答逾時，請按重試回答。':e.message||'連線失敗，請重試。';if(options.signIn&&(e.status===401||e.status===403))login.hidden=false}}finally{clearTimeout(timeout);if(token===generation)setBusy(false)}
}
function selected(){const s=getSelection();if(!reading||!s||s.isCollapsed||!s.rangeCount||dlg.open){tool.hidden=true;return}const range=s.getRangeAt(0),word=s.toString().trim();if(!reading.contains(range.startContainer)||!reading.contains(range.endContainer)||!word||word.length>320){tool.hidden=true;return}selection=word;const rect=range.getBoundingClientRect();tool.hidden=false;tool.style.left=Math.max(90,Math.min(innerWidth-90,rect.left+rect.width/2))+'px';tool.style.top=Math.max(8,Math.min(innerHeight-52,rect.bottom+8))+'px'}
const listeners=new AbortController();const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
if(reading){listen(document,'selectionchange',selected);listen(document,'pointerup',()=>setTimeout(()=>{if(!listeners.signal.aborted)selected()},50));listen(window,'scroll',()=>{tool.hidden=true})}
$('selectionAI').addEventListener('pointerdown',e=>e.preventDefault());$('selectionAI').onclick=()=>{const w=selection;getSelection()?.removeAllRanges();if(w)show(w,options.lookup?.(w))};
retryBtn.onclick=()=>{if(pending&&!busy)ask(pending.mode,pending.question,true)};ai.onclick=()=>ask('explain');translate.onclick=()=>ask('translate');$('helperForm').onsubmit=e=>{e.preventDefault();const q=input.value.trim();if(q&&!busy&&!['starting','recording','processing'].includes(micState)){input.value='';ask('chat',q)}};
login.onclick=async()=>{const task=pending;try{await options.signIn?.();if(dlg.open&&task)ask(task.mode,task.question,true)}catch(e){hint.textContent='登入未完成，請再試一次。'}};
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
const micBox=$('micFeedback'),micLabel=$('micLabel'),micTime=$('micTime'),micCancel=$('micCancel'),bars=[...$('micWave').children];
let micState='idle',micEpoch=0,stream=null,recorder=null,ac=null,analyser=null,raf=0,recordTimer=0,sttAbort=null,startAt=0,heard=false;
function voiceSupported(){return !!((options.transcribe&&navigator.mediaDevices?.getUserMedia&&window.MediaRecorder)||Speech)}
function micUI(state,label=''){micState=state;updatePinky(busy?'thinking':state==='recording'?'listening':state==='processing'?'working':state==='error'?'error':'');micBox.hidden=state==='idle';micBox.dataset.state=state;micLabel.textContent=label;mic.setAttribute('aria-pressed',String(state==='recording'||state==='starting'));mic.setAttribute('aria-label',state==='recording'?'停止錄音並轉文字':state==='starting'?'取消啟動麥克風':'開始語音提問');micCancel.hidden=!['starting','recording','processing'].includes(state);micTime.textContent='';if(state!=='recording')bars.forEach(x=>x.style.height='3px')}
function releaseAudio(){clearTimeout(recordTimer);cancelAnimationFrame(raf);raf=0;stream?.getTracks().forEach(t=>t.stop());stream=null;if(ac){ac.close().catch(()=>{});ac=null}analyser=null}
function resetMic(hide){micEpoch++;sttAbort?.abort();sttAbort=null;if(recorder){recorder.onstop=null;recorder.onerror=null;try{if(recorder.state!=='inactive')recorder.stop()}catch{}recorder=null}if(recognition){const r=recognition;recognition=null;try{r.abort()}catch{}}releaseAudio();if(hide)micUI('idle')}
function micError(msg){resetMic(false);micUI('error',msg)}
function permissionMessage(e){return e?.name==='NotAllowedError'||e?.name==='SecurityError'?'麥克風權限未開啟，請在瀏覽器允許麥克風。':e?.name==='NotFoundError'?'找不到麥克風，請檢查裝置。':e?.name==='NotReadableError'?'麥克風可能被其他程式占用。':'無法啟動麥克風，請重新試一次。'}
function meter(epoch){if(epoch!==micEpoch||micState!=='recording')return;let level=0;if(analyser){const samples=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(samples);let sum=0;for(const n of samples)sum+=((n-128)/128)**2;level=Math.sqrt(sum/samples.length);if(level>.012){heard=true;micLabel.textContent='收到聲音 · 再按一次完成'}}bars.forEach((el,i)=>el.style.height=(3+Math.min(21,level*175)*[.5,.8,1,.75,.45][i])+'px');micTime.textContent=Math.floor((performance.now()-startAt)/1000)+'s';raf=requestAnimationFrame(()=>meter(epoch))}
async function transcribe(blob,epoch,mime){
 releaseAudio();recorder=null;if(epoch!==micEpoch)return;
 if(!blob.size||blob.size>750000){micError('錄音無效或太長，請再說一次。');return}
 micUI('processing','正在將語音轉成文字…');let timer;
 try{const ctrl=new AbortController();sttAbort=ctrl;timer=setTimeout(()=>ctrl.abort(),30000);
 const j=await options.transcribe(blob,{mime,signal:ctrl.signal});if(epoch!==micEpoch)return;if(!j.message?.trim()){micError('沒有辨識到文字，請靠近麥克風再說一次。');return}
 input.value=j.message.trim().slice(0,240);micUI('done','已辨識文字，確認後按送出。');input.focus();
 }catch(e){if(epoch===micEpoch)micError(e.name==='AbortError'?'語音辨識逾時，請再試一次。':e.message||'語音辨識失敗。')}finally{clearTimeout(timer);if(epoch===micEpoch)sttAbort=null}
}
function nativeSpeech(epoch){if(!Speech){micError('此瀏覽器不支援語音輸入，請使用文字。');return}const r=new Speech();recognition=r;r.lang='zh-TW';r.interimResults=true;r.continuous=false;let got=false;micUI('starting','正在啟動語音辨識…');r.onaudiostart=()=>{if(epoch!==micEpoch)return;micUI('recording','麥克風已就緒，請說話');startAt=performance.now();meter(epoch)};r.onsoundstart=()=>{if(epoch===micEpoch)micLabel.textContent='收到聲音 · 正在辨識'};r.onresult=e=>{if(epoch!==micEpoch)return;const t=Array.from(e.results).map(x=>x[0].transcript).join('');if(t){got=true;input.value=t.slice(0,240);micLabel.textContent='正在辨識文字…'}};r.onerror=e=>{if(epoch===micEpoch)micError(e.error==='not-allowed'?'請允許麥克風權限。':e.error==='no-speech'?'沒有收到語音，請再試。':'瀏覽器語音辨識失敗，請使用文字。')};r.onend=()=>{if(epoch!==micEpoch)return;recognition=null;releaseAudio();micUI(got?'done':'error',got?'已辨識文字，確認後按送出。':'沒有辨識到文字，請再試。')};try{r.start()}catch(e){micError(permissionMessage(e))}}
async function startMic(){
 if(busy||!aiEnabled||!mayShare())return;stopVoice();options.beforeAudio?.();resetMic(true);const epoch=micEpoch;
 if(!options.transcribe||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){nativeSpeech(epoch);return}
 micUI('starting','正在取得麥克風權限…');
 try{const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});if(epoch!==micEpoch){s.getTracks().forEach(t=>t.stop());return}stream=s;
 const type=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));if(!type){releaseAudio();nativeSpeech(epoch);return}
 const r=new MediaRecorder(s,{mimeType:type,audioBitsPerSecond:48000});recorder=r;const chunks=[];r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.onerror=()=>{if(epoch===micEpoch)micError('錄音失敗，請再試一次。')};
 r.onstop=()=>{if(epoch!==micEpoch)return;const mime=r.mimeType.split(';')[0];transcribe(new Blob(chunks,{type:mime}),epoch,mime==='audio/mp4'?'audio/m4a':mime)};
 try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){ac=new AC();analyser=ac.createAnalyser();analyser.fftSize=512;ac.createMediaStreamSource(s).connect(analyser);ac.resume().catch(()=>{})}}catch{}
 r.start();startAt=performance.now();heard=false;micUI('recording','正在收音 · 再按一次完成');meter(epoch);recordTimer=setTimeout(()=>{if(epoch===micEpoch&&r.state==='recording'){micUI('processing','正在轉換文字…');r.stop()}},20000);
 }catch(e){if(epoch===micEpoch)micError(permissionMessage(e))}
}
mic.disabled=!aiEnabled||!voiceSupported();if(mic.disabled)mic.title='此瀏覽器不支援語音輸入，請使用文字';
mic.onclick=()=>{if(micState==='starting'){resetMic(true);return}if(micState==='recording'){if(recorder?.state==='recording'){micUI('processing','正在轉換文字…');recorder.stop()}else if(recognition){micUI('processing','正在轉換文字…');try{recognition.stop()}catch{micError('請再試一次。')}}return}if(micState==='processing')return;startMic()};
micCancel.onclick=()=>resetMic(true);
listen(window,'pagehide',()=>{cancel()});
options.onExternalAudio?.(stopVoice);$('explainClose').onclick=()=>dlg.close();dlg.addEventListener('close',cancel);dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});
return {open:show,close:()=>{if(dlg.open)dlg.close()},stopAudio:stopVoice,destroy:()=>{cancel();listeners.abort();pinkyWatch.disconnect();host.remove()}};
}
root.PinkyLAssistant=Object.freeze({version:1,mount});
})(typeof window!=='undefined'?window:globalThis);
